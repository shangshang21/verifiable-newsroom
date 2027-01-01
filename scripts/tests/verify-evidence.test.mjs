import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, readFile, symlink, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createPublicReceipt } from "../../reader/public-receipt.mjs";
import { canonicalJSON } from "../../reader/edition-integrity.mjs";
import { verifyLocalPacket } from "../verify-evidence.mjs";

const valid = new URL("../../entry/tests/fixtures/portable-edition-valid.json",import.meta.url);
const tampered = new URL("../../entry/tests/fixtures/portable-edition-tampered.json",import.meta.url);
const cli = fileURLToPath(new URL("../verify-evidence.mjs",import.meta.url));
const scope = "structure-and-integrity-only";
async function check(path, code, kind) {
  const out=await verifyLocalPacket(path);
  assert.equal(out.code,code);
  assert.equal(out.result.ok,code===0);
  assert.equal(out.result.authenticated,false);
  assert.equal(out.result.scope,scope);
  if(kind)assert.equal(out.result.kind,kind);
  return out.result;
}
test("public reviewed edition and tampered fixture use same verdict as Reader",async()=>{
  await check(fileURLToPath(valid),0,"reviewed-edition");
  await check(fileURLToPath(tampered),1);
});
test("public receipt and fail-closed packet inputs", async t=>{
  const dir=await mkdtemp(join(tmpdir(),"evidence-cli-"));
  t.after(()=>rm(dir,{force:true,recursive:true}));
  const path=join(dir,"packet.json");
  const save=async payload=>writeFile(path,payload);
  const packet={title:"Fictional example",label:"Illustrative synthetic case · not real reporting",note:"A fictional test only.",sources:[{id:"S1",title:"Example",url:"",text:"A fictional pilot lasts six weeks."}],claims:[{claim:"The pilot lasts six weeks.",sourceId:"S1",quote:"A fictional pilot lasts six weeks.",status:"evidence-linked"}]};
  const receipt=await createPublicReceipt({packet,origin:"https://example.test"});
  await save(JSON.stringify(receipt));
  const result=await check(path,0,"public-receipt");assert.equal(result.sourceCount,1);assert.equal(result.claimCount,1);
  await save(JSON.stringify({...receipt,request:{...receipt.request,destinationOrigin:"https://other.test"}}));await check(path,1);
  await save(JSON.stringify(packet));await check(path,1);
  await save('{"packet":{},"p\\u0061cket":{}}');await check(path,1);
  await save('{"__proto__":{}}');await check(path,1);
  await save(Buffer.from([0xff]));await check(path,1);
  await save("");await check(path,1);
  await save(Buffer.alloc(256*1024+1));await check(path,1);
  const edition=JSON.parse(await readFile(valid,"utf8"));
  const reordered=Object.fromEntries(Object.entries(edition).reverse());
  await save(JSON.stringify(reordered,null,4));await check(path,0);
  edition.topic="Modified fictional topic, independently rehashed";
  const {integrity,...payload}=edition;
  integrity.digest=Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(canonicalJSON(payload)))).toString("hex");
  await save(JSON.stringify(edition));await check(path,0);
  await save(JSON.stringify({...edition,extra:1}));await check(path,1);
  await check(join(dir,"missing.json"),2);
  await mkdir(join(dir,"directory"));await check(join(dir,"directory"),2);
  if(process.platform!=="win32"){const link=join(dir,"link");await symlink(path,link);await check(link,2);}
});
test("CLI exit codes, machine-readable output, and help",()=>{
  const ok=spawnSync(process.execPath,[cli,fileURLToPath(valid)],{encoding:"utf8"});
  assert.equal(ok.status,0);const verdict=JSON.parse(ok.stdout);assert.equal(verdict.ok,true);assert.equal(verdict.authenticated,false);assert.equal(verdict.kind,"reviewed-edition");assert.equal(ok.stderr,"");
  const rejected=spawnSync(process.execPath,[cli,fileURLToPath(tampered)],{encoding:"utf8"});
  assert.equal(rejected.status,1);assert.equal(JSON.parse(rejected.stdout).ok,false);
  const missing=spawnSync(process.execPath,[cli,fileURLToPath(valid)+".absent"],{encoding:"utf8"});
  assert.equal(missing.status,2);assert.equal(JSON.parse(missing.stdout).ok,false);
  const usage=spawnSync(process.execPath,[cli],{encoding:"utf8"});assert.equal(usage.status,2);assert.match(usage.stderr,/Usage:/);
  const help=spawnSync(process.execPath,[cli,"--help"],{encoding:"utf8"});assert.equal(help.status,0);assert.match(help.stdout,/no authenticity/);
});

test("symlinked script entrypoint does not silently succeed", {skip:process.platform==="win32"}, async t=>{
  const dir=await mkdtemp(join(tmpdir(),"evidence-cli-entry-"));
  t.after(()=>rm(dir,{force:true,recursive:true}));
  const alias=join(dir,"verify.mjs");
  await symlink(cli,alias);
  const result=spawnSync(process.execPath,[alias,fileURLToPath(tampered)],{encoding:"utf8"});
  assert.equal(result.status,1);
  assert.equal(JSON.parse(result.stdout).ok,false);
});
