import {test} from 'node:test';
import assert from 'node:assert/strict';
import { Newsroom, PUBLIC_EDITION } from '../core.mjs';
globalThis.document={addEventListener(){},getElementById(){return null}};
globalThis.localStorage={getItem(){return null}};
const {startGuidedReview,guidedReviewStatus,prepareReviewedExport}=await import('../workspace.js');

test('first-visit challenge is a real human review gate with linked fixture evidence',async()=>{
  const n=new Newsroom();
  assert.equal(guidedReviewStatus(n.state),'No case loaded.');
  assert.equal(startGuidedReview(n).ok,true);
  const s=n.state;
  assert.equal(s.version,7);
  assert.equal(s.sources.length,3);assert.equal(s.claims.length,2);
  assert.equal(s.issues.length,1);assert.equal(s.issues[0].status,'open');
  assert.equal(s.issues[0].quote,PUBLIC_EDITION.claims[0].quote);
  assert.match(guidedReviewStatus(s),/RELEASE BLOCKED/);
  assert.equal(n.approve(s.version).ok,false);
  assert.equal((await prepareReviewedExport(n)).ok,false);
  assert.equal(n.resolveIssue(s.issues[0].id,'too short').ok,false);
  assert.equal(n.resolveIssue(s.issues[0].id,'Reviewed the board minutes; the proposed claim explicitly distinguishes a trial from permanent hours.').ok,true);
  assert.match(guidedReviewStatus(s),/HUMAN APPROVAL PENDING/);
  assert.equal(n.approve(s.version).ok,true);
  assert.match(guidedReviewStatus(s),/APPROVED LOCALLY/);
  const ready=await prepareReviewedExport(n);
  assert.equal(ready.ok,true);assert.equal(ready.commit().ok,true);
});
test('challenge will never overwrite existing work, including title-only cases',()=>{
  const n=new Newsroom();n.setTopic('Already in progress');
  const old=n.getState();assert.equal(startGuidedReview(n).ok,false);
  assert.deepEqual(n.getState(),old);
});
