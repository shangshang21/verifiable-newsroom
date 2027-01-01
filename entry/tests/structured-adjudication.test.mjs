import {test} from "node:test";
import assert from "node:assert/strict";
import {Newsroom,restoreLocalState} from "../core.mjs";
import {createEditionEnvelope,verifyEditionEnvelope,validateEditionPayload} from "../edition-integrity.mjs";
const setup=()=>{
 const n=new Newsroom();n.setTopic("Synthetic example");n.addSource({title:"Record",url:"",text:"Trial lasts six weeks."});n.addClaim({claim:"Six weeks.",sourceId:"S1",quote:"six weeks"});n.addSource({title:"Lead",url:"https://reddit.com./tip",text:"Anonymous tip."});n.addIssue({kind:"needs-verification",description:"Check duration"});return n;
};
const why="I have compared the cited wording and decided how it should be treated.";
const reject=(n,input)=>{const before=n.getState();assert.equal(n.resolveIssue(n.state.issues[0].id,why,input).ok,false);assert.deepEqual(n.getState(),before)};
test("new human judgments fail closed on unknown, unpaired, forged or lead evidence",()=>{
 const n=setup();
 for(const a of [undefined,{verdict:"unknown",evidence:[]},{verdict:"supported",evidence:[]},{verdict:"contradicted",evidence:[{sourceId:"S9",quote:"six weeks"}]},{verdict:"not-established",evidence:[{sourceId:"S1",quote:"Six weeks"}]},{verdict:"supported",evidence:[{sourceId:"S2",quote:"Anonymous tip."}]},{verdict:"supported",evidence:[{sourceId:"S1",quote:"six weeks"},{sourceId:"S1",quote:"six weeks"}]}])reject(n,a);
 assert.equal(n.approve(n.state.version).ok,false);
 assert.equal(n.resolveIssue(n.state.issues[0].id,why,{verdict:"not-established",evidence:[]}).ok,true);
 assert.equal(n.approve(n.state.version).ok,true);
});
test("structured judgment is exact, copy-safe, restores without approval and exports in old envelope shape",async()=>{
 const n=setup(),a={verdict:"supported",evidence:[{sourceId:"S1",quote:"six weeks"}]};
 assert.equal(n.resolveIssue(n.state.issues[0].id,why,a).ok,true);
 a.evidence[0].quote="tampered";assert.equal(n.state.issues[0].adjudication.evidence[0].quote,"six weeks");
 assert.equal(n.approve(n.state.version).ok,true);
 const state=n.getState(),legacy=structuredClone(state);delete legacy.issues[0].adjudication;
 assert.equal(restoreLocalState(legacy).issues[0].resolution,why);
 assert.equal(restoreLocalState(state).approval,null);
 assert.deepEqual(restoreLocalState(state).issues[0].adjudication,n.state.issues[0].adjudication);
 const bad=structuredClone(state);bad.issues[0].adjudication.evidence[0].quote="made up";
 assert.equal(restoreLocalState(bad),null);
 const edition=n.exportEdition().edition;assert.equal((await verifyEditionEnvelope(await createEditionEnvelope(edition))).ok,true);
 const old=structuredClone(edition);delete old.issues[0].adjudication;
 assert.equal((await verifyEditionEnvelope(await createEditionEnvelope(old))).ok,true);
 edition.issues[0].adjudication.evidence[0].quote="made up";assert.equal(validateEditionPayload(edition).ok,false);
 n.setTopic("Edited");assert.equal(n.exportEdition().ok,false);
});
