import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Newsroom} from '../core.mjs';
import {canonicalJSON,validateEditionPayload,createEditionEnvelope,verifyEditionEnvelope,EDITION_SCHEMA} from '../edition-integrity.mjs';

globalThis.document={addEventListener(){},getElementById(){return null}};
globalThis.localStorage={getItem(){return null}};
const {prepareReviewedExport}=await import('../workspace.js');
function approvedDesk(){
 const n=new Newsroom();
 n.setTopic('Fictional library test case 📰');
 n.addSource({title:'Invented minutes',text:'The fictional pilot lasts six weeks. The launch is not permanent.',url:''});
 n.addClaim({claim:'The pilot lasts six weeks.',sourceId:'S1',quote:'The fictional pilot lasts six weeks.'});
 const {id}=n.addIssue({kind:'contradiction',description:'Check permanence.',sourceId:'S1',quote:'The launch is not permanent.'});
 n.resolveIssue(id,'Reviewed the record; removed any claim of permanence.',{verdict:'contradicted',evidence:[{sourceId:'S1',quote:'The launch is not permanent.'}]});
 assert.equal(n.approve(n.getState().version).ok,true);
 return n;
}
function payload(){return approvedDesk().exportEdition().edition;}
const independentDigest=body=>createHash('sha256').update(canonicalJSON(body),'utf8').digest('hex');

test('canonical JSON sorts object keys and preserves arrays, text and Unicode distinctions',()=>{
 const a={z:[3,1,2],b:{y:'冬📰',a:0},a:true};
 assert.equal(canonicalJSON(a),'{"a":true,"b":{"a":0,"y":"冬📰"},"z":[3,1,2]}');
 assert.equal(canonicalJSON({a:true,b:{a:0,y:'冬📰'},z:[3,1,2]}),canonicalJSON(a));
 assert.notEqual(canonicalJSON(['é']),canonicalJSON(['e\u0301']));
 assert.notEqual(canonicalJSON([1,2]),canonicalJSON([2,1]));
 const loop={};loop.x=loop;
 for(const value of [undefined,NaN,Infinity,loop,new Date(),[,,],{a:undefined},{get a(){throw Error('must not run')}}])assert.throws(()=>canonicalJSON(value));
});

test('reviewed packet retains original fields and has independently cross-checked SHA-256',async()=>{
 const p=payload();assert.equal(validateEditionPayload(p).ok,true);
 const envelope=await createEditionEnvelope(p);
 const {integrity,...rest}=envelope;
 assert.deepEqual(rest,p);assert.equal(integrity.schema,EDITION_SCHEMA);assert.equal(integrity.algorithm,'SHA-256');
 assert.equal(integrity.digest,independentDigest(p));
 const result=await verifyEditionEnvelope(JSON.parse(JSON.stringify(envelope,null,4)));
 assert.deepEqual(result,{ok:true,digest:integrity.digest,scope:'structure-and-integrity-only',authenticated:false});
 const reordered=Object.fromEntries(Object.entries(envelope).reverse());
 assert.equal((await verifyEditionEnvelope(reordered)).ok,true);
});

test('one-character content edit and incorrect digest both fail checksum',async()=>{
 const e=await createEditionEnvelope(payload());
 const tampered=structuredClone(e);tampered.topic=tampered.topic.replace('test','best');
 let r=await verifyEditionEnvelope(tampered);assert.equal(r.ok,false);assert.match(r.reason,/SHA-256 mismatch/);
 const wrongDigest={...e,integrity:{...e.integrity,digest:'0'.repeat(64)}};
 r=await verifyEditionEnvelope(wrongDigest);assert.equal(r.ok,false);assert.match(r.reason,/SHA-256 mismatch/);
 assert.equal((await verifyEditionEnvelope({...e,integrity:{...e.integrity,algorithm:'MD5'}})).ok,false);
 assert.equal((await verifyEditionEnvelope({...e,integrity:{...e.integrity,digest:'xyz'}})).ok,false);
});

test('well-formed digest recomputed after editing can verify integrity but never identity, truth or authenticity',async()=>{
 const e=await createEditionEnvelope(payload()); const {integrity,...p}=e;
 p.topic='Deliberately altered title';
 p.claims[0].claim='The fictional pilot is permanent.'; // exact quote still intact, semantics deliberately false
 const recomputed={...p,integrity:{...integrity,digest:independentDigest(p)}};
 assert.notEqual(recomputed.integrity.digest,e.integrity.digest);
 const r=await verifyEditionEnvelope(recomputed);
 assert.equal(r.ok,true);
 assert.equal(r.authenticated,false);
 assert.equal(r.scope,'structure-and-integrity-only');
 assert.ok(!('truthVerified' in r));
});

test('invalid structure, missing approval, unresolved issue, unsafe citation and extraneous fields are refused even with correct digest',async()=>{
 const p=payload();
 const issue=p.issues[0];
 for(const invalid of [
  {...p,claims:[]}, {...p,approval:null}, {...p,approval:{...p.approval,version:1}},
  {...p,approval:{...p.approval,at:'2026-02-31T00:00:00.000Z'}},
  {...p,sources:[p.sources[0],p.sources[0]]}, {...p,claims:[p.claims[0],p.claims[0]]},
  {...p,sources:[{...p.sources[0],url:'https://user:password@example.com'}]},
  {...p,sources:[{...p.sources[0],url:'javascript:alert(1)'}]},
  {...p,claims:[{...p.claims[0],quote:'Made-up quote'}]},
  {...p,claims:[{...p.claims[0],sourceId:'S99'}]},
  {...p,issues:[{...issue,status:'open',resolution:'',resolvedVersion:null}]},
  {...p,issues:[{...issue,resolution:'short'}]},
  {...p,issues:[{...issue,quote:'Missing counterevidence'}]},
  {...p,issues:[{...issue,resolvedVersion:p.approval.version+1}]},
  {...p,issues:[issue,issue]}, {...p,sources:[{...p.sources[0],hidden:'private'}]}, {...p,hidden:'private'},
 ]){
  const check=validateEditionPayload(invalid);assert.equal(check.ok,false,JSON.stringify(invalid));
  await assert.rejects(()=>createEditionEnvelope(invalid));
  const result=await verifyEditionEnvelope({...invalid,integrity:{schema:EDITION_SCHEMA,algorithm:'SHA-256',digest:independentDigest(invalid)}});
  assert.equal(result.ok,false);
 }
 assert.equal((await verifyEditionEnvelope(p)).ok,false);
});

test('the asynchronous digest hashes an independent snapshot',async()=>{
 const p=payload();const title=p.topic;const pending=createEditionEnvelope(p);p.topic='mutated before digest completion';
 const e=await pending;assert.equal(e.topic,title);assert.equal((await verifyEditionEnvelope(e)).ok,true);
});

test('workspace export blocks mutation while digest pending, preserves core API and logs only committed exports',async()=>{
 const desk=approvedDesk();
 const initial=desk.getState();const normal=await prepareReviewedExport(desk);
 assert.equal(normal.ok,true);assert.deepEqual(desk.getState(),initial);
 const result=normal.commit();assert.equal(result.ok,true);assert.equal((await verifyEditionEnvelope(result.envelope)).ok,true);
 assert.equal(normal.commit().ok,false);assert.equal(desk.getState().events.at(-1).action,'export');
 const n=approvedDesk();let release;const delay=new Promise(resolve=>{release=resolve});
 const pending=prepareReviewedExport(n,async p=>{await delay;return createEditionEnvelope(p)});
 n.setTopic('changed');release();const stale=await pending;
 assert.equal(stale.ok,false);assert.match(stale.reason,/changed/);assert.equal(n.getState().events.at(-1).action,'topic');
 assert.equal((await prepareReviewedExport(n)).ok,false);
 // Also check mutations occurring after calculation and before synchronous commit.
 const n2=approvedDesk(); const ready=await prepareReviewedExport(n2);
 const rev=n2.getState().version;n2.approve(rev);
 assert.equal(ready.commit().ok,false);assert.equal(n2.getState().events.at(-1).action,'approval');
 // Reset/reconstitute identical bytes and revision; state identity still invalidates.
 const n3=approvedDesk();const same=await prepareReviewedExport(n3);n3.state=structuredClone(n3.state);
 assert.equal(same.commit().ok,false);assert.equal(n3.getState().events.at(-1).action,'approval');
});
