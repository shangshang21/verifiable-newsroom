import {test} from "node:test";
import assert from "node:assert/strict";
import {CaseArchive, CASE_ARCHIVE_KEY, MAX_CASE_SNAPSHOTS, MAX_CASE_ARCHIVE_BYTES, switchWorkingCase} from "../case-archive.mjs";
import {Newsroom, PUBLIC_EDITION} from "../core.mjs";
import {registerActions as registerBridgeActions} from "../bridge/bridge-actions.js";

const CURRENT="verifiable-newsroom-v1", TIME="2026-12-31T14:30:00.000Z";
function storage(){const data=new Map();return {getItem(key){return data.get(key)??null},setItem(key,value){data.set(key,String(value))},removeItem(key){data.delete(key)}}}
function fixture(title,word="Local evidence"){
  const desk=new Newsroom();
  assert.ok(desk.setTopic(title).ok);
  assert.ok(desk.addSource({title:"Private notice",text:word+" is a local source.",url:""}).ok);
  assert.ok(desk.addClaim({claim:word+" is listed.",sourceId:"S1",quote:word}).ok);
  return desk;
}
function setup(){const s=storage();return {s,archive:new CaseArchive(s,{now:()=>TIME})}}

test("snapshot is immutable, canonical and not an approval; own storage key only",()=>{
  const {s,archive}=setup();const desk=fixture("First case");
  assert.ok(desk.approve(desk.state.version).ok);
  // Deliberate extra fields simulate unrelated app state: archive whitelists.
  const input=desk.getState();
  input.providerKey="NEVER_STORE_KEY_SENTINEL";input.chatHistory=[{text:"NEVER_STORE_CHAT_SENTINEL"}];
  input.sources[0].credential="NEVER_STORE_EXTRA_SENTINEL";
  s.setItem("runtime-profile","DO_NOT_TOUCH");
  const saved=archive.capture(input);assert.ok(saved.ok);
  const raw=s.getItem(CASE_ARCHIVE_KEY);for(const tag of ["NEVER_STORE_KEY_SENTINEL","NEVER_STORE_CHAT_SENTINEL","NEVER_STORE_EXTRA_SENTINEL"])assert.ok(!raw.includes(tag));
  assert.equal(s.getItem("runtime-profile"),"DO_NOT_TOUCH");
  assert.equal(s.getItem(CURRENT),null);
  assert.equal(desk.state.approval.version,desk.state.version);
  const read=archive.get(saved.record.id);
  assert.equal(read.record.state.approval,null);
  assert.ok(read.record.state.events.some(e=>e.action==="approval"));
  // Mutations of both input and returned state cannot edit the stored copy.
  input.sources[0].text="overwritten";read.record.state.topic="overwritten";
  assert.equal(archive.get(saved.record.id).record.state.topic,"First case");
  assert.equal(archive.get(saved.record.id).record.state.sources[0].text,"Local evidence is a local source.");
  assert.equal(archive.capture(desk.getState()).existing,true);
  assert.equal(archive.list().total,1);
});

test("title/date search returns metadata only; distinct revisions and cases are independent",()=>{
  let now="2026-12-30T23:59:00.000Z"; const s=storage(),archive=new CaseArchive(s,{now:()=>now});
  const a=fixture("Harbor Case","ALPHA_PRIVATE_SENTINEL");
  const saveA=archive.capture(a.getState());assert.ok(saveA.ok);
  now=TIME;
  const b=fixture("Park Case","BETA_PRIVATE_SENTINEL");
  const saveB=archive.capture(b.getState());assert.ok(saveB.ok);
  a.setTopic("Harbor Case amended");
  const saveA2=archive.capture(a.getState());assert.ok(saveA2.ok);
  assert.notEqual(saveA2.record.id,saveB.record.id);
  assert.equal(archive.list("harbor").records.length,2);
  assert.deepEqual(archive.list("harbor 2026-12-30").records.map(r=>r.id),[saveA.record.id]);
  assert.deepEqual(archive.list("2026-12-31").records.map(r=>r.id),[saveA2.record.id,saveB.record.id]);
  assert.equal(archive.list("beta_private_sentinel").records.length,0);
  assert.ok(!JSON.stringify(archive.list()).includes("ALPHA_PRIVATE_SENTINEL"));
  assert.equal(archive.get(saveA.record.id).record.state.topic,"Harbor Case");
  assert.equal(archive.get(saveB.record.id).record.state.sources[0].text,"BETA_PRIVATE_SENTINEL is a local source.");
});

test("switch retains previous filed case, clears approval, and never merges sources or audit trails",()=>{
  const {s,archive}=setup(),old=fixture("Old investigation","ALPHA"),working=fixture("Current investigation","BETA");
  assert.ok(old.approve(old.state.version).ok);
  assert.ok(working.approve(working.state.version).ok);
  const saved=archive.capture(old.getState());
  s.setItem(CURRENT,JSON.stringify(working.getState()));
  const restored=switchWorkingCase({archive,storage:s,currentKey:CURRENT,desk:working,nextState:archive.get(saved.record.id).record.state});
  assert.ok(restored.ok);assert.equal(working.state.topic,"Old investigation");
  assert.equal(working.state.approval,null);assert.equal(working.exportEdition().ok,false);
  assert.ok(!JSON.stringify(working.getState()).includes("BETA"));
  assert.equal(JSON.parse(s.getItem(CURRENT)).approval,null);
  assert.equal(archive.list("current investigation").records.length,1);
  assert.ok(working.approve(working.state.version).ok);
  assert.ok(working.exportEdition().ok);
  const reset=switchWorkingCase({archive,storage:s,currentKey:CURRENT,desk:working,nextState:new Newsroom().getState()});
  assert.ok(reset.ok);assert.equal(working.getState().version,0);
  assert.equal(working.state.sources.length,0);
  assert.ok(archive.list("Old investigation").records.length>=1);
  assert.equal(JSON.parse(s.getItem(CURRENT)).topic,"");
});

test("storage failure or corrupt archive blocks replacement instead of losing current work",()=>{
  const {s,archive}=setup();const working=fixture("Must retain");
  s.setItem(CASE_ARCHIVE_KEY,"not valid JSON");
  const before=working.getState(),result=switchWorkingCase({archive,storage:s,currentKey:CURRENT,desk:working,nextState:new Newsroom().getState()});
  assert.equal(result.ok,false);assert.deepEqual(working.getState(),before);assert.equal(s.getItem(CASE_ARCHIVE_KEY),"not valid JSON");
  s.removeItem(CASE_ARCHIVE_KEY);
  const set=s.setItem;s.setItem=(key,data)=>{if(key===CASE_ARCHIVE_KEY)throw Error("QuotaExceededError");set(key,data)};
  assert.equal(switchWorkingCase({archive,storage:s,currentKey:CURRENT,desk:working,nextState:new Newsroom().getState()}).ok,false);
  assert.deepEqual(working.getState(),before);
  s.setItem=(key,data)=>{if(key===CURRENT)throw Error("QuotaExceededError");set(key,data)};
  assert.equal(switchWorkingCase({archive,storage:s,currentKey:CURRENT,desk:working,nextState:new Newsroom().getState()}).ok,false);
  assert.deepEqual(working.getState(),before);
  assert.equal(archive.list().total,1);
});

test("invalid or tampered saved evidence is not loaded; forged authority never survives",()=>{
  const {s,archive}=setup(),working=fixture("Must keep");
  const old=fixture("Other case"),saved=archive.capture(old.getState());
  const data=JSON.parse(s.getItem(CASE_ARCHIVE_KEY));
  data.snapshots[0].state.approval={version:data.snapshots[0].state.version,at:TIME};
  s.setItem(CASE_ARCHIVE_KEY,JSON.stringify(data));
  assert.equal(archive.get(saved.record.id).record.state.approval,null);
  data.snapshots[0].state.claims[0].quote="not in source";
  const corrupted=JSON.stringify(data);s.setItem(CASE_ARCHIVE_KEY,corrupted);
  assert.equal(archive.get(saved.record.id).ok,false);
  assert.equal(archive.capture(working.getState()).ok,false);
  assert.equal(s.getItem(CASE_ARCHIVE_KEY),corrupted);
  assert.equal(working.getState().topic,"Must keep");
  assert.equal(switchWorkingCase({archive,storage:s,currentKey:CURRENT,desk:working,nextState:data.snapshots[0].state}).ok,false);
});

test("bounded capacity does not evict history; explicit removal frees a slot only",()=>{
  const {s,archive}=setup();
  const ids=[];
  for(let i=0;i<MAX_CASE_SNAPSHOTS;i++)ids.push(archive.capture(fixture("Case "+i).getState()).record.id);
  const raw=s.getItem(CASE_ARCHIVE_KEY),overflow=archive.capture(fixture("Overflow").getState());
  assert.equal(overflow.ok,false);assert.equal(s.getItem(CASE_ARCHIVE_KEY),raw);
  assert.equal(archive.list().total,MAX_CASE_SNAPSHOTS);
  assert.ok(archive.remove(ids[0]).ok);
  assert.equal(archive.get(ids[0]).ok,false);
  assert.ok(archive.get(ids[1]).ok);
  assert.ok(archive.capture(fixture("Replacement").getState()).ok);
  assert.equal(archive.list().total,MAX_CASE_SNAPSHOTS);
});

test("aggregate storage byte budget is enforced without silent eviction",()=>{
  const {s,archive}=setup();let refusal=false;
  for(let i=0;i<MAX_CASE_SNAPSHOTS;i++){
    const desk=new Newsroom();
    assert.ok(desk.setTopic("Large "+i).ok);
    const excerpt="证".repeat(6000);
    assert.ok(desk.addSource({title:"Long CJK source",text:excerpt}).ok);
    for(let n=0;n<32;n++){
      const r=desk.addClaim({claim:"Distinct claim "+n,sourceId:"S1",quote:excerpt.slice(0,1000)});
      if(!r.ok)break;
    }
    const previous=s.getItem(CASE_ARCHIVE_KEY);
    const saved=archive.capture(desk.getState());
    if(!saved.ok){
      assert.equal(s.getItem(CASE_ARCHIVE_KEY),previous);
      assert.ok(archive.list().total<MAX_CASE_SNAPSHOTS);
      refusal=true;break;
    }
    assert.ok(new TextEncoder().encode(s.getItem(CASE_ARCHIVE_KEY)).length<=MAX_CASE_ARCHIVE_BYTES);
  }
  assert.equal(refusal,true);
});

test("empty desk is not archived and archive never enters peer bridge response",()=>{
  const {s,archive}=setup();
  assert.equal(archive.capture(new Newsroom().getState()).ok,false);
  assert.ok(archive.capture(fixture("SECRET_ARCHIVE_SENTINEL").getState()).ok);
  const actions=[];registerBridgeActions({register(a){actions.push(a)}});
  assert.equal(actions.length,1);
  const packet=actions[0].execute({});assert.deepEqual(packet,PUBLIC_EDITION);
  assert.ok(!JSON.stringify(packet).includes("SECRET_ARCHIVE_SENTINEL"));
  assert.ok(!JSON.stringify(packet).includes(CASE_ARCHIVE_KEY));
});

test("registered workspace read exposes only the active case, not saved snapshots",async()=>{
  const {s,archive}=setup();
  globalThis.document={addEventListener(){},getElementById(){return null}};
  globalThis.localStorage=s;
  const {workspace}=await import("../workspace.js");
  const {registerActions}=await import("../site-actions.js");
  assert.ok(archive.capture(fixture("HIDDEN_CASE_ARCHIVE_SENTINEL").getState()).ok);
  workspace.setTopic("Current visible selected case");
  const registered=[];registerActions({register:a=>registered.push(a)});
  assert.deepEqual(registered.map(a=>a.name).sort(),["flag_issue","link_claim","read_public_edition","read_workspace","record_topic"]);
  const visible=registered.find(a=>a.name==="read_workspace").execute({caseId:"ignored"});
  assert.equal(visible.topic,"Current visible selected case");
  assert.ok(!JSON.stringify(visible).includes("HIDDEN_CASE_ARCHIVE_SENTINEL"));
  assert.ok(!JSON.stringify(visible).includes("snapshots"));
});
