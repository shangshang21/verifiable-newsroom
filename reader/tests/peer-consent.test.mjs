import test from 'node:test';
import assert from 'node:assert/strict';
import {PUBLIC_PEER_REQUEST,bindPublicPeerConsent} from '../peer-consent.mjs';
import {NEWSROOM_URL} from '../peer-config.js';
const peerOrigin=new URL(NEWSROOM_URL).host;
const info={kind:'network',peerOrigin,requestText:PUBLIC_PEER_REQUEST};
function fake(choice='allow'){
 let asks=0,cards=0,shown=null;const notices=[];
 const e={consent:new Map([[peerOrigin,'always']]),onConsent:async val=>{cards++;shown=val;return choice},askVisitor:async cb=>{asks++;return cb()}};
 bindPublicPeerConsent(e,x=>notices.push(x));return{e,notices,counts:()=>({asks,cards,shown})}
}
test('valid fixed question always displays full request and demands one-time consent',async()=>{
 const h=fake('always');assert.equal(h.e.consent.has(peerOrigin),false);
 const comp={};assert.equal(await h.e.requestConsent(info,comp),'allow');
 assert.equal(h.counts().shown.requestText,PUBLIC_PEER_REQUEST);assert.equal(h.e.consent.has(peerOrigin),false);
 await assert.rejects(h.e.requestConsent(info,comp),/Additional/);
 assert.equal(await h.e.requestConsent(info,{}),'allow');assert.equal(h.counts().cards,2);
});
test('any noncanonical request, origin, type or missing composition fails closed before showing card',async()=>{
 const h=fake();for(const bad of [
 {...info,requestText:'a'.repeat(191)},{...info,requestText:'a'.repeat(139)},{...info,requestText:PUBLIC_PEER_REQUEST+' '},{...info,requestText:PUBLIC_PEER_REQUEST+'\u200b'},{...info,requestText:'A private short question'},{...info,peerOrigin:'example.invalid'},{...info,kind:'mcp'}
 ]) {const comp={};await assert.rejects(h.e.requestConsent(bad,comp),/blocked/);await assert.rejects(h.e.requestConsent(info,comp),/Additional/)}
 await assert.rejects(h.e.requestConsent(info,null),/Additional/);assert.equal(h.counts().cards,0);assert.equal(h.counts().asks,0);
 assert.ok(!h.notices.join(' ').includes('A private short question'));
});
test('decline never allows retry in the same composition and missing or rejected UI fails closed',async()=>{
 const h=fake('decline'),c={};assert.equal(await h.e.requestConsent(info,c),'decline');await assert.rejects(h.e.requestConsent(info,c),/Additional/);assert.equal(h.counts().cards,1);
 const missing=fake();missing.e.onConsent=null;await assert.rejects(missing.e.requestConsent(info,{}),/unavailable/);
 const rejecting=fake();rejecting.e.onConsent=async()=>{throw Error('internal')};await assert.rejects(rejecting.e.requestConsent(info,{}),/unavailable/);
});
