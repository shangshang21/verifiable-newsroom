import {test} from 'node:test';
import assert from 'node:assert/strict';
import { Newsroom, PUBLIC_EDITION } from '../core.mjs';
import { NASA_CASE } from '../public-test-sources.mjs';
globalThis.document={addEventListener(){},getElementById(){return null}};
globalThis.localStorage={getItem(){return null}};
const {startGuidedReview,startHistoricalReview,guidedReviewStatus,prepareReviewedExport}=await import('../workspace.js');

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
  assert.equal(n.resolveIssue(s.issues[0].id,'Reviewed the board minutes; the proposed claim explicitly distinguishes a trial from permanent hours.',{verdict:'supported',evidence:[{sourceId:'S1',quote:'The board did not approve a permanent change.'}]}).ok,true);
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

test('historical challenge preserves exact dated sources and requires human judgment about a misleading proposed angle',async()=>{
  const n=new Newsroom(),publicBefore=structuredClone(PUBLIC_EDITION);
  assert.equal(startHistoricalReview(n).ok,true);
  const s=n.state;
  assert.match(s.topic,/Artemis I.*historical review exercise/);
  assert.equal(s.version,8);
  assert.deepEqual(s.sources.map(({id,...source})=>source),NASA_CASE.sources);
  assert.equal(s.claims.length,2);
  assert.ok(s.claims.every(c=>s.sources.find(x=>x.id===c.sourceId)?.text.includes(c.quote)));
  assert.ok(s.claims.every(c=>!c.claim.includes('crewed')));
  assert.equal(s.issues.length,2);
  const issue=s.issues[0],timingIssue=s.issues[1];
  assert.equal(issue.status,'open');
  assert.equal(issue.kind,'contradiction');
  assert.equal(issue.sourceId,'S1');
  assert.equal(issue.quote,'carrying the uncrewed Orion spacecraft');
  assert.ok(s.sources[0].text.includes(issue.quote));
  assert.match(issue.description,/unverified proposed angle/);
  assert.equal(timingIssue.sourceId,'S2');
  assert.equal(timingIssue.quote,'12:40 EST');
  assert.match(timingIssue.description,/26 full days/);
  assert.ok(s.sources[1].text.includes(timingIssue.quote));
  assert.match(guidedReviewStatus(s),/RELEASE BLOCKED/);
  assert.equal(n.approve(s.version).ok,false);
  assert.equal((await prepareReviewedExport(n)).ok,false);
  assert.equal(n.resolveIssue(issue.id,'No').ok,false);
  assert.equal(n.resolveIssue(issue.id,'Reject the proposed angle: S1 calls Orion uncrewed, so the source contradicts a crewed flight.',{verdict:'contradicted',evidence:[{sourceId:'S1',quote:issue.quote}]}).ok,true);
  assert.equal(n.approve(s.version).ok,false);
  assert.equal((await prepareReviewedExport(n)).ok,false);
  assert.equal(n.resolveIssue(timingIssue.id,'Reject the proposed timing: S2 says 12:40 EST and S3 says 25.5 days in space, not 26 full days.',{verdict:'contradicted',evidence:[{sourceId:'S2',quote:'12:40 EST'},{sourceId:'S3',quote:'25.5 days in space'}]}).ok,true);
  assert.equal(n.approve(s.version).ok,true);
  const prepared=await prepareReviewedExport(n);
  assert.equal(prepared.ok,true);
  assert.equal(prepared.commit().ok,true);
  assert.equal(prepared.commit().ok,false);
  assert.equal(n.setTopic(s.topic+' edited').ok,true);
  assert.equal((await prepareReviewedExport(n)).ok,false);
  assert.deepEqual(PUBLIC_EDITION,publicBefore);
});
test('historical exercise refuses to overwrite title-only, source-only or previous challenge work',()=>{
  const cases=[new Newsroom(),new Newsroom(),new Newsroom(),new Newsroom()];
  cases[0].setTopic('Already researching');
  cases[1].addSource(NASA_CASE.sources[0]);
  startGuidedReview(cases[2]);
  startHistoricalReview(cases[3]);
  for(const n of cases){
    const before=n.getState();
    assert.equal(startHistoricalReview(n).ok,false);
    assert.deepEqual(n.getState(),before);
  }
});
