import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {Newsroom} from "../core.mjs";

globalThis.document={addEventListener(){},getElementById(){return null}};
globalThis.localStorage={getItem(){return null}};
const {startGuidedReview,startHistoricalReview,startFictionalSample,runFixtureStart,currentWorkingCopyStatus,hasPendingGuideText,updateGuideStatus}=await import("../workspace.js");
const html=await readFile(new URL("../index.html",import.meta.url),"utf8");

function makeGuide(){
  const nodes=new Map([
    ["guide-current-status",{textContent:""}],
    ["guided-review-expectation",{textContent:"At start: 3 sources · 2 linked claims · 1 open issue."}],
    ["historical-review-expectation",{textContent:"At start: 3 sources · 2 linked claims · 2 open issues."}],
    ["guided-review-status",{textContent:""}],
    ["historical-review-status",{textContent:""}]
  ]);
  const resolutionFields=[];
  let activeAgent=false;
  const doc={getElementById:id=>nodes.get(id),querySelectorAll:()=>resolutionFields,querySelector:selector=>selector==='[data-live="running"]'&&activeAgent?{}:null};
  return {nodes,doc,resolutionFields,setAgentRunning:value=>{activeAgent=value},current:()=>nodes.get("guide-current-status").textContent};
}
function checkExpectations(guide){
  assert.equal(guide.nodes.get("guided-review-expectation").textContent,"At start: 3 sources · 2 linked claims · 1 open issue.");
  assert.equal(guide.nodes.get("historical-review-expectation").textContent,"At start: 3 sources · 2 linked claims · 2 open issues.");
}
test("exercise cards have distinct immutable starting counts and a single current-copy status",()=>{
  assert.match(html,/id="guide-current-status" role="status"/);
  assert.match(html,/aria-describedby="guided-review-expectation"/);
  assert.match(html,/id="guided-review-expectation">At start: 3 sources · 2 linked claims · 1 open issue\.<\/p>/);
  assert.match(html,/aria-describedby="historical-review-expectation"/);
  assert.match(html,/id="historical-review-expectation">At start: 3 sources · 2 linked claims · 2 open issues\.<\/p>/);
  assert.doesNotMatch(html,/id="(?:guided|historical)-review-status" role="status">[^<]+/);
  const guide=makeGuide(),n=new Newsroom();
  updateGuideStatus(n.state,guide.doc);
  assert.equal(guide.current(),"Current working copy: no filed case loaded.");
  checkExpectations(guide);
});
test("one fictional exercise on the desk never becomes historical progress",()=>{
  const n=new Newsroom(),guide=makeGuide();
  assert.equal(startGuidedReview(n).ok,true);
  updateGuideStatus(n.state,guide.doc);
  assert.match(guide.current(),/Current working copy: .*\[fictional review challenge\].*REV 007 · 3 sources · 2 linked claims · 1 open issue · RELEASE BLOCKED/);
  assert.doesNotMatch(guide.current(),/Artemis|2 open issues/);
  checkExpectations(guide);
});
test("an Artemis exercise shows actual current state but never changes initial fixture expectations",()=>{
  const n=new Newsroom(),guide=makeGuide();
  assert.equal(startHistoricalReview(n).ok,true);
  updateGuideStatus(n.state,guide.doc);
  assert.match(guide.current(),/Current working copy: Artemis I.*REV 008 · 3 sources · 2 linked claims · 2 open issues · RELEASE BLOCKED/);
  assert.doesNotMatch(guide.current(),/fictional review challenge/);
  checkExpectations(guide);
  assert.equal(n.resolveIssue(n.state.issues[0].id,"The launch record identifies this as an uncrewed spacecraft.",{verdict:"contradicted",evidence:[{sourceId:"S1",quote:"carrying the uncrewed Orion spacecraft"}]}).ok,true);
  updateGuideStatus(n.state,guide.doc);
  assert.match(guide.current(),/1 open issue · RELEASE BLOCKED/);
  checkExpectations(guide);
  assert.equal(n.resolveIssue(n.state.issues[1].id,"The sources set the return time and actual mission duration.",{verdict:"contradicted",evidence:[{sourceId:"S2",quote:"12:40 EST"},{sourceId:"S3",quote:"25.5 days in space"}]}).ok,true);
  assert.equal(n.approve(n.state.version).ok,true);
  updateGuideStatus(n.state,guide.doc);
  assert.match(guide.current(),/0 open issues · APPROVED LOCALLY/);
  assert.equal(n.setTopic("Edited title after approval").ok,true);
  updateGuideStatus(n.state,guide.doc);
  assert.match(guide.current(),/Current working copy: Edited title after approval.*0 open issues · HUMAN APPROVAL PENDING/);
  assert.doesNotMatch(guide.current(),/APPROVED LOCALLY|Artemis I/);
  checkExpectations(guide);
});
test("typed but unfiled text is excluded from counts and never echoed into the guide",()=>{
  const n=new Newsroom(),guide=makeGuide(),before=n.getState();
  guide.nodes.set("topic",{value:"Unsubmitted editorial note"});
  assert.equal(hasPendingGuideText(n.state,guide.doc),true);
  updateGuideStatus(n.state,guide.doc);
  assert.match(guide.current(),/no filed case loaded\. Unsubmitted form text is not included in the filed record/);
  assert.doesNotMatch(guide.current(),/Unsubmitted editorial note/);
  assert.deepEqual(n.getState(),before);
  guide.nodes.get("topic").value="";
  updateGuideStatus(n.state,guide.doc);
  assert.doesNotMatch(guide.current(),/Unsubmitted form text/);
  assert.equal(n.setTopic("Filed title").ok,true);
  guide.nodes.get("topic").value="Filed title"; // submitted title input retains its value
  assert.equal(hasPendingGuideText(n.state,guide.doc),false);
  updateGuideStatus(n.state,guide.doc);
  assert.match(guide.current(),/Filed title.*0 sources · 0 linked claims · 0 open issues · NOT READY FOR APPROVAL/);
  guide.nodes.set("source-text",{value:"Unfiled source"});
  updateGuideStatus(n.state,guide.doc);
  assert.match(guide.current(),/0 sources.*Unsubmitted form text/);
  assert.doesNotMatch(guide.current(),/Unfiled source/);
  guide.nodes.get("source-text").value=""; // form reset
  guide.resolutionFields.push({value:"Unfiled review reason"});
  assert.equal(hasPendingGuideText(n.state,guide.doc),true);
  guide.resolutionFields[0].value="";
  assert.equal(hasPendingGuideText(n.state,guide.doc),false);
  assert.doesNotMatch(currentWorkingCopyStatus(n.state,false),/Unsubmitted form text/);
  checkExpectations(guide);
});


test("all starter entries refuse pending text, active-agent state and filed work; clear idle desks still load",()=>{
  const starters=[
    [startGuidedReview,"starting the challenge",1],
    [startFictionalSample,"loading the sample",0],
    [startHistoricalReview,"starting the historical exercise",2]
  ];
  for(const [start,purpose,issues] of starters){
    const n=new Newsroom(),guide=makeGuide(),before=n.getState();
    for(const id of ["topic","source-title","source-url","source-text","claim-text","quote-text","issue-description","issue-quote","ns-input"]){
      guide.nodes.set(id,{value:"Unsubmitted local text"});
      assert.match(runFixtureStart(n,start,purpose,guide.doc).reason,/Unsubmitted form text/);
      assert.deepEqual(n.getState(),before);
      assert.equal(guide.nodes.get(id).value,"Unsubmitted local text");
      guide.nodes.delete(id);
    }
    guide.resolutionFields.push({value:"Unsubmitted review"});
    assert.match(runFixtureStart(n,start,purpose,guide.doc).reason,/Unsubmitted form text/);
    assert.deepEqual(n.getState(),before);
    guide.resolutionFields.length=0;
    guide.nodes.set("ns-newchat",{disabled:true});
    assert.match(runFixtureStart(n,start,purpose,guide.doc).reason,/running agent turn/);
    assert.deepEqual(n.getState(),before);
    guide.nodes.get("ns-newchat").disabled=false;
    guide.setAgentRunning(true);
    assert.match(runFixtureStart(n,start,purpose,guide.doc).reason,/running agent turn/);
    assert.deepEqual(n.getState(),before);
    guide.setAgentRunning(false);
    const existing=new Newsroom();assert.equal(existing.setTopic("Already filed").ok,true);
    const filed=existing.getState();
    assert.match(runFixtureStart(existing,start,purpose,guide.doc).reason,/already exists/);
    assert.deepEqual(existing.getState(),filed);
    assert.equal(runFixtureStart(n,start,purpose,guide.doc).ok,true);
    assert.equal(n.state.sources.length,3);
    assert.equal(n.state.claims.length,2);
    assert.equal(n.state.issues.length,issues);
  }
});
