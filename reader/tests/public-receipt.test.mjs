import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createPublicReceipt,verifyPublicReceipt,quoteContext,validatePublicPacket,PUBLIC_RECEIPT_SCHEMA} from "../public-receipt.mjs";
import {verifyEditionFile} from "../file-verify.mjs";
const packet=JSON.parse(await readFile(new URL("../../entry/public-edition.json",import.meta.url),"utf8"));
const origin="http://127.0.0.1:8081";
const fresh=()=>createPublicReceipt({packet:structuredClone(packet),origin});
const jsonFile=value=>new Blob([JSON.stringify(value)]);
test("portable receipt snapshots only public response and exact empty read",async()=>{
 const original=structuredClone(packet);
 const making=createPublicReceipt({packet:original,origin});
 original.sources[0].text="changed afterward";
 const receipt=await making;
 assert.deepEqual(receipt.packet,packet);
 assert.deepEqual(receipt.request,{destinationOrigin:origin,action:"read_public_edition",args:{}});
 assert.deepEqual(Object.keys(receipt).sort(),["integrity","packet","request"]);
 assert.equal(receipt.integrity.schema,PUBLIC_RECEIPT_SCHEMA);
 assert.deepEqual(await verifyPublicReceipt(receipt),{ok:true,digest:receipt.integrity.digest,kind:"public-receipt",scope:"structure-and-integrity-only",authenticated:false,sourceCount:3,claimCount:2});
});
test("formatting and object-key order don't change hash",async()=>{
 const receipt=await fresh();
 const reordered={integrity:receipt.integrity,request:{args:{},action:receipt.request.action,destinationOrigin:origin},packet:receipt.packet};
 assert.deepEqual(await verifyPublicReceipt(reordered),await verifyPublicReceipt(receipt));
 assert.equal((await fresh()).integrity.digest,receipt.integrity.digest);
});
test("packet edits, origin edits, private action or nonempty arguments fail",async()=>{
 for(const mutate of [
  r=>r.packet.title="Modified fictional title",
  r=>r.request.destinationOrigin="https://example.com",
  r=>r.request.action="read_workspace",
  r=>r.request.args={private:"no"},
  r=>r.request.destinationOrigin="https://example.com/path"
 ]){
  const r=await fresh();mutate(r);assert.equal((await verifyPublicReceipt(r)).ok,false);
 }
});
test("a rehashed change can pass structure but never authenticates",async()=>{
 const sample=structuredClone(packet);sample.title="A different fictional heading";
 const receipt=await createPublicReceipt({packet:sample,origin});
 const checked=await verifyPublicReceipt(receipt);
 assert.equal(checked.ok,true);
 assert.equal(checked.authenticated,false);
 assert.notEqual(receipt.integrity.digest,(await fresh()).integrity.digest);
});
test("source and link validation prevents ambiguous, private, or non-fictional fields",()=>{
 for(const mutate of [
  p=>p.sources=[],
  p=>p.label="Verified news",
  p=>p.sources.push(p.sources[0]),
  p=>p.claims.push(p.claims[0]),
  p=>p.sources[0].url="https://example.com",
  p=>p.sources[0].privateData="unrequested",
  p=>p.claims[0].quote="absent",
  p=>p.claims[0].sourceId="S900"
 ]){
  const p=structuredClone(packet);mutate(p);assert.throws(()=>validatePublicPacket(p));
 }
});
test("quote context preserves unquoted source information",()=>{
 const claim=packet.claims[1];
 const context=quoteContext(packet.sources[1].text,claim.quote);
 assert.equal(context.match,claim.quote);
 assert.match(context.after,/Regular hours apply on other days/);
 assert.equal(context.before+context.match+context.after,packet.sources[1].text);
 assert.throws(()=>quoteContext("text","missing"));
});
test("local file checker recognizes receipt, rejects edits, duplicate and unsafe keys",async()=>{
 const receipt=await fresh();
 assert.equal((await verifyEditionFile(jsonFile(receipt))).kind,"public-receipt");
 const tampered=structuredClone(receipt);tampered.packet.note="Edited fictional sample";
 assert.equal((await verifyEditionFile(jsonFile(tampered))).ok,false);
 const raw=JSON.stringify(receipt);
 const ambiguous=raw.replace('"packet":','"request":{},"packet":');
 assert.equal((await verifyEditionFile(new Blob([ambiguous]))).ok,false);
 assert.equal((await verifyEditionFile(new Blob([raw.replace('"packet":','"__proto__":{},"packet":')]))).ok,false);
});
