import test from "node:test";
import assert from "node:assert/strict";
import {verifyEditionFile,MAX_FILE_BYTES} from "../file-verify.mjs";
const SCOPE="structure-and-integrity-only";
const ok={ok:true,digest:"a".repeat(64),scope:SCOPE,authenticated:false};
function json(value){return new Blob([JSON.stringify(value)],{type:"application/json"})}

test("bounded valid JSON reaches verifier exactly once and result is whitelisted",async()=>{
  let calls=0;
  const envelope={data:{title:"<img src=x onerror=alert(1)>"},digest:"a".repeat(64)};
  const result=await verifyEditionFile(json(envelope),{verify:async incoming=>{
    calls++;assert.deepEqual(incoming,envelope);
    return {...ok,extra:"do not leak this"};
  }});
  assert.equal(calls,1);
  assert.deepEqual(result,ok);
});
test("oversize file is rejected without reading any contents or calling verifier",async()=>{
  let reads=0,checks=0;
  const result=await verifyEditionFile({size:MAX_FILE_BYTES+1,arrayBuffer(){reads++;throw Error()}},{verify(){checks++;throw Error()}});
  assert.equal(reads,0);assert.equal(checks,0);assert.equal(result.ok,false);
  assert.match(result.reason,/256 KiB/);
});
test("reject malformed UTF-8, unsafe keys, arrays, primitives and invalid JSON",async()=>{
  let checks=0;
  for(const blob of [new Blob([new Uint8Array([0xff])]),new Blob(['{"__proto__":{} }']),json([]),json(null),json(42),new Blob(["not JSON"])]){
    assert.equal((await verifyEditionFile(blob,{verify(){checks++;return ok}})).ok,false);
  }
  assert.equal(checks,0);
});
test("reject unexpected read size and missing file",async()=>{
  assert.equal((await verifyEditionFile(null)).ok,false);
  assert.equal((await verifyEditionFile({size:2,arrayBuffer:async()=>new ArrayBuffer(1)})).ok,false);
});
test("failure or verifier exception remains a failure; never claims authentication",async()=>{
  let result=await verifyEditionFile(json({}),{verify:()=>({ok:false,reason:"Digest mismatch",scope:SCOPE,authenticated:false})});
  assert.equal(result.ok,false);assert.equal(result.authenticated,false);assert.match(result.reason,/Digest mismatch/);
  assert.equal((await verifyEditionFile(json({}),{verify:()=>({...ok,authenticated:true})})).ok,false);
  assert.equal((await verifyEditionFile(json({}),{verify:()=>({...ok,digest:"not a digest"})})).ok,false);
  assert.equal((await verifyEditionFile(json({}),{verify:()=>{throw Error("test")}})).ok,false);
});

test("ambiguous duplicate keys and excessive nesting are rejected before verifier",async()=>{
  let checks=0;
  for(const raw of ['{"a":1,"a":2}','{"a":1,"\\u0061":2}', '['.repeat(25)+'0'+']'.repeat(25)]){
    const result=await verifyEditionFile(new Blob([raw]),{verify(){checks++;return ok}});assert.equal(result.ok,false);
  }
  assert.equal(checks,0);
});

test("reader integrity module is byte-identical to publisher module",async()=>{
  const {readFile}=await import("node:fs/promises");
  const both=await Promise.all([readFile(new URL("../edition-integrity.mjs",import.meta.url)),readFile(new URL("../../entry/edition-integrity.mjs",import.meta.url))]);
  assert.deepEqual(both[0],both[1],"Regenerate the reader's copied integrity module after publisher edits.");
});

test("actual newsroom reviewed export verifies locally; edits, legacy JSON and invalid scope fail",async()=>{
  const {Newsroom}=await import("../../entry/core.mjs");
  const {createEditionEnvelope}=await import("../../entry/edition-integrity.mjs");
  const n=new Newsroom();
  assert.equal(n.setTopic("Fictional local verification").ok,true);
  assert.equal(n.addSource({title:"Fixture",text:"The trial starts Tuesday.",url:""}).ok,true);
  assert.equal(n.addClaim({claim:"Trial starts Tuesday.",sourceId:"S1",quote:"The trial starts Tuesday."}).ok,true);
  assert.equal(n.approve(n.getState().version).ok,true);
  const exported=n.exportEdition();
  assert.equal(exported.ok,true);
  const envelope=await createEditionEnvelope(exported.edition);
  const good=await verifyEditionFile(new Blob([JSON.stringify(envelope,null,2)]));
  assert.deepEqual(good,{ok:true,digest:envelope.integrity.digest,scope:SCOPE,authenticated:false});
  const tampered=structuredClone(envelope);
  tampered.topic="Tampered topic";
  assert.equal((await verifyEditionFile(json(tampered))).ok,false);
  assert.equal((await verifyEditionFile(json(exported.edition))).ok,false);
  // Key order and formatting are deliberately outside the canonical hash.
  const reordered=Object.fromEntries(Object.entries(envelope).reverse());
  assert.deepEqual(await verifyEditionFile(json(reordered)),good);
  // A valid recalculated digest is NOT an identity signature or truth judgment.
  const rehashed=await createEditionEnvelope({...exported.edition,topic:"Edited and rehashed"});
  assert.equal((await verifyEditionFile(json(rehashed))).authenticated,false);
});

test("publisher's independent valid and tampered fixture bytes are recognized",async()=>{
  const {readFile}=await import("node:fs/promises");
  const fixture=new URL("../../entry/tests/fixtures/",import.meta.url);
  const valid=await readFile(new URL("portable-edition-valid.json",fixture));
  const tampered=await readFile(new URL("portable-edition-tampered.json",fixture));
  const correct=await verifyEditionFile(new Blob([valid]));
  assert.equal(correct.ok,true);
  assert.equal(correct.digest,"807e3bac45a5069394c3a2a04f5da21fab38d69d1762b2409ef684a69d2b1183");
  const wrong=await verifyEditionFile(new Blob([tampered]));
  assert.equal(wrong.ok,false);
  assert.match(wrong.reason,/SHA-256 mismatch/);
});
