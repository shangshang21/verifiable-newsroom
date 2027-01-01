import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveBridgeGate,READER_ORIGIN,PUBLISHER_ORIGIN,PROVIDER,MODEL,LIMITS} from '../live-bridge-gate.mjs';
const demo='synthetic-key-never-usable';
const endpoint=PROVIDER+'/chat/completions';
function harness(responseFactory=()=>new Response('data: [DONE]\n',{status:200})){
 const requests=[],controller=new AbortController();
 const gate=createLiveBridgeGate({key:demo,signal:controller.signal,nativeFetch:async(url,init)=>{requests.push({url,init});return responseFactory(url,init)}});
 return{gate,requests,controller}
}
function post(body={model:MODEL,stream:true,messages:[{role:'user',content:'fixed public test'}],tools:[{type:'function',function:{name:'website_read_newsroom_link'}}]}){
 return {method:'POST',headers:{Authorization:'Bearer '+demo,'Content-Type':'application/json'},body:JSON.stringify(body)}
}
test('only exact local assets and consent-authorized publisher public assets, no provider manifest probe',async()=>{
 const h=harness();
 const local=READER_ORIGIN+'/agent-manifest.json',pub=PUBLISHER_ORIGIN+'/newsroom.network.json';
 await h.gate.fetch(local,{credentials:'omit'});await assert.rejects(h.gate.fetch(PROVIDER+'/agent-manifest.json',{credentials:'omit'}),/probe/);
 assert.equal(h.requests.length,1);h.gate.allowPeerOnce();await h.gate.fetch(pub);assert.equal(h.requests.length,2);
 assert.equal(h.requests[1].init.credentials,'omit');assert.equal(h.requests[1].init.redirect,'error');assert.equal(h.requests[1].init.referrerPolicy,'no-referrer');
 h.gate.resetPeer();await assert.rejects(h.gate.fetch(pub),/Unexpected/);assert.equal(h.requests.length,2);
});
test('bounded provider envelope, no alternate origin/auth/header leakage',async()=>{
 const h=harness();const init=post();init.headers['X-Untrusted']='no';
 await h.gate.fetch(endpoint,init);const q=h.requests[0];const body=JSON.parse(q.init.body);
 assert.equal(body.thinking.type,'disabled');assert.equal(body.max_tokens,1024);
 assert.equal(body.stream_options.include_usage,true);assert.equal(q.init.headers.Authorization,'Bearer '+demo);
 assert.deepEqual(Object.keys(q.init.headers).sort(),['Authorization','Content-Type']);assert.equal(q.init.redirect,'error');
 assert.equal(h.gate.snapshot().calls,1);assert.equal(h.gate.snapshot().http[0].status,200);
 for(const invalid of [
  h=>h.gate.fetch(endpoint+'?q=x',post()),h=>h.gate.fetch('https://example.invalid/chat/completions',post()),
  h=>h.gate.fetch(READER_ORIGIN+'/agent-manifest.json',{headers:{Authorization:'Bearer '+demo}}),
  h=>h.gate.fetch(endpoint,post({model:MODEL,stream:true,messages:[{role:'user',content:demo}]})),
  h=>h.gate.fetch(endpoint,post({model:MODEL,stream:true,messages:[],tools:[{type:'function',function:{name:'website_read_workspace'}}]})),
  h=>h.gate.fetch(endpoint,post({model:MODEL,stream:true,messages:[],max_tokens:99999})),
  h=>h.gate.fetch(endpoint,post({model:'other',stream:true,messages:[]})),
 ]){const x=harness();await assert.rejects(invalid(x));assert.equal(x.requests.length,0)}
});
test('request limit, per-request bytes, abort and closed gate stop before real fetch',async()=>{
 const h=harness();for(let i=0;i<LIMITS.calls;i++)await h.gate.fetch(endpoint,post());
 await assert.rejects(h.gate.fetch(endpoint,post()),/budget/);assert.equal(h.requests.length,8);
 const longer=harness();await assert.rejects(longer.gate.fetch(endpoint,post({model:MODEL,stream:true,messages:[{role:'user',content:'a'.repeat(LIMITS.inputPerCall)}]})),/budget/);assert.equal(longer.requests.length,0);
 for(const x of [harness(),harness()]){if(x===undefined)continue;x.gate.close();await assert.rejects(x.gate.fetch(endpoint,post()),/closed/);assert.equal(x.requests.length,0)}
 const abort=harness();abort.controller.abort();await assert.rejects(abort.gate.fetch(endpoint,post()),/closed/);
});
test('HTTP errors, failed network and oversized synthetic stream fail closed; no retries',async()=>{
 const h=harness(()=>new Response('test',{status:429}));await assert.rejects(h.gate.fetch(endpoint,post()),/stopped/);await assert.rejects(h.gate.fetch(endpoint,post()),/closed/);assert.equal(h.requests.length,1);
 const n=harness(()=>{throw Error('simulated failure')});await assert.rejects(n.gate.fetch(endpoint,post()),/stopped/);assert.equal(n.requests.length,1);
 const big=harness(()=>new Response(new Uint8Array(LIMITS.responseBytes+1)));const response=await big.gate.fetch(endpoint,post());await assert.rejects(response.arrayBuffer(),/limit/);await assert.rejects(big.gate.fetch(endpoint,post()),/closed/);
});
