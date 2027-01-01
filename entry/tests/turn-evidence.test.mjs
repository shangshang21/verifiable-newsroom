import test from 'node:test';
import assert from 'node:assert/strict';
import {TurnEvidence,turnText} from '../turn-evidence.mjs';
import {TraceBus} from '../runtime/trace.js';
import {ActionRegistry} from '../runtime/actions.js';
import {registerActions} from '../bridge/bridge-actions.js';
import {Newsroom} from '../core.mjs';
import {readFile} from 'node:fs/promises';
const base='https://verifiable-newsroom-lab.mythic-apple-7097.chatgpt.site',origin=new URL(base).host;
const scope={base,network:'newsroom'};
function harness(site='newsroom'){
 const ledger=new TurnEvidence(site),trace=new TraceBus();
 trace.addEventListener('event',e=>ledger.consume(e.detail));
 const run=()=>trace.start('run',{origin});
 const agent=r=>trace.start('agent',{parent:r,origin,agent:'editor'});
 const model=(parent,opts={})=>{const s=trace.start('model_call',{parent,origin,mock:false});trace.end(s,{verifiedReal:true,mock:false,toolCalls:[],...opts})};
 const tool=(parent,preview,opts={})=>{const s=trace.start('tool',{parent,origin,tool:'website_read_public_edition',toolKind:'website',...opts});trace.end(s,{resultPreview:preview})};
 const finish=(r,a,status='ok')=>{trace.end(a);trace.end(r,{status});return ledger.snapshot().at(-1)};
 return{ledger,trace,run,agent,model,tool,finish};
}
const registry=new ActionRegistry();
registerActions({register(d){registry.register(scope,d,d.execute)}});
registry.register(scope,{name:'read_workspace',description:'Read workspace',effect:'read',inputSchema:{type:'object',properties:{},required:[],additionalProperties:false}},()=>new Newsroom().getState());
async function receipt(name){let ref=base+'/newsroom#'+name;let plan=registry.prepare({kind:'action',action:ref,arguments:{}});let result=await registry.execute(plan,async()=>true,'01234567-89ab-4cde-8fab-0123456789ab');return JSON.stringify(result[0]).slice(0,240)}
test('actual pinned registry receipt prefix displays public and workspace result; no truth claim',async()=>{
 const h=harness(),r=h.run(),a=h.agent(r);h.model(a);
 h.tool(a,await receipt('read_public_edition'));h.tool(a,await receipt('read_workspace'),{tool:'website_read_workspace'});
 const out=h.finish(r,a);assert.equal(out.public,1);assert.equal(out.workspace,1);assert.equal(out.attempted,2);
 assert.match(turnText(out),/Public fictional evidence returned · Local workspace evidence returned/);
 assert.match(turnText(out),/does not establish truth or answer accuracy/);
});
test('Qwen empirical shape: real model returns invented read with no actual tool, status warns',()=>{
 const h=harness(),r=h.run(),a=h.agent(r);h.model(a,{toolCalls:[]});
 h.trace.note('agent_result',{parent:a,text:'I read it, Monday to Friday.'});
 const out=h.finish(r,a);assert.equal(out.public,0);assert.equal(out.attempted,0);
 assert.match(turnText(out),/No successful evidence read was confirmed/);assert.ok(!JSON.stringify(out).includes('Monday'));
});
test('malformed, cancelled, unknown, wrong origin and nonwebsite results never prove success',async()=>{
 const valid=await receipt('read_public_edition');
 for(const [p,o] of [[valid.slice(0,80),{}],[valid.replace('"succeeded"','"cancelled"'),{}],[valid.replace('"succeeded"','"unknown"'),{}],[valid,{origin:'example.invalid'}],[valid,{toolKind:'remote network'}],[valid,{tool:'website_link_claim'}],[valid.replace('Riverside','Other'),{}]]){
  const h=harness(),r=h.run(),a=h.agent(r);h.model(a);h.tool(a,p,o);const out=h.finish(r,a);assert.equal(out.public,0);assert.match(turnText(out),/do not treat the answer as verified/);
 }
});
test('mock or uncertain model status never looks verified; Reader cannot count workspace',async()=>{
 const v=await receipt('read_public_edition'), w=await receipt('read_workspace');
 for(const [site,m,p,o] of [['newsroom',{mock:true},v,{}],['newsroom',{verifiedReal:false},v,{}],['reader',{},w,{tool:'website_read_workspace'}]]){
  const h=harness(site),r=h.run(),a=h.agent(r);h.model(a,m);h.tool(a,p,o);const out=h.finish(r,a);
  assert.match(turnText(out),/Test mode|unconfirmed|No successful evidence read/);
 }
});
test('run ancestry, overlapping turns and stale end never attribute old reads to current turn',async()=>{
 const h=harness(),r1=h.run(),a1=h.agent(r1),r2=h.run(),a2=h.agent(r2);
 h.model(a1);h.model(a2);h.tool(a1,await receipt('read_public_edition'));h.finish(r1,a1);
 // An old span event is stale; and a model's tool_call listing isn't an action.
 h.trace.note('tool_result',{parent:a1,tool:'website_read_public_edition',preview:'private text'});
 const out=h.finish(r2,a2);assert.equal(out.public,0);
 assert.equal(h.ledger.snapshot()[0].public,1);
 assert.match(turnText(out),/No successful evidence read/);
 assert.equal(h.ledger.consume({kind:'run',phase:'start',id:r1,parent:null}),false);
});
test('late duplicate tool endings and failed run do not create false pass',async()=>{
 const h=harness(),r=h.run(),a=h.agent(r);h.model(a);
 const id=h.trace.start('tool',{parent:a,origin,tool:'website_read_public_edition',toolKind:'website'});
 h.trace.end(id,{resultPreview:await receipt('read_public_edition')});
 h.trace.end(id,{resultPreview:await receipt('read_public_edition')});
 const out=h.finish(r,a,'error');assert.equal(out.public,1);assert.match(turnText(out),/Turn failed/);
});
test('identical Newsroom and Reader event modules preserve same evidence-status policy',async()=>{
 assert.deepEqual(await readFile(new URL('../turn-evidence.mjs',import.meta.url)),await readFile(new URL('../../reader/turn-evidence.mjs',import.meta.url)));
});
test('Reader only counts a verified peer read when the entire return path succeeds',async()=>{
 const p=await receipt('read_public_edition');
 for(const fail of [null,'publisher-agent','remote-call','remote-tool','reader-agent','wrong-peer','wrong-network','direct-read','wrong-tool-kind']){
  const h=harness('reader'),r=h.run(),a=h.agent(r);h.model(a);
  if(fail==='direct-read'){h.tool(a,p);const out=h.finish(r,a);assert.equal(out.public,0);continue}
  const t=h.trace.start('tool',{parent:a,origin:'verifiable-reader-desk.mythic-apple-7097.chatgpt.site',tool:'newsroom',toolKind:fail==='wrong-tool-kind'?'MCP':'remote network'});
  const c=h.trace.start('remote_call',{parent:t,peerOrigin:fail==='wrong-peer'?'other.invalid':origin,network:fail==='wrong-network'?'other':'newsroom'});
  const b=h.agent(c);h.model(b);h.tool(b,p);
  assert.equal(h.ledger.snapshot().at(-1).public,0,'no credit before the read returns');
  h.trace.end(b,{status:fail==='publisher-agent'?'error':'ok'});
  h.trace.end(c,{status:fail==='remote-call'?'error':'ok'});
  h.trace.end(t,{status:fail==='remote-tool'?'error':'ok'});
  h.trace.end(a,{status:fail==='reader-agent'?'error':'ok'});
  h.trace.end(r);const out=h.ledger.snapshot().at(-1);
  assert.equal(out.public,fail===null?1:0,String(fail));
  assert.match(turnText(out),fail===null?/Public fictional evidence returned/:/no successful return was independently confirmed/);
 }
});
