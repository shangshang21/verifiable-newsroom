import {NEWSROOM_URL} from './peer-config.js';
export const PUBLIC_PEER_REQUEST='Return the fixed fictional public edition with source IDs, exact quotes and claims.';
const peerHost=new URL(NEWSROOM_URL).host;
export function bindPublicPeerConsent(engine,report=()=>{}){
 const attempted=new WeakSet();
 engine.consent?.delete(peerHost);
 const announce=s=>{try{report(s)}catch{}};
 engine.requestConsent=async(info,composition)=>{
  if(!composition||typeof composition!=='object'||attempted.has(composition)){announce('Additional or unscoped peer request blocked. No contact made for it.');throw Error('Additional or unscoped peer request blocked; no contact made.')}
  attempted.add(composition);
  if(info?.kind!=='network'||info.peerOrigin!==peerHost||info.requestText!==PUBLIC_PEER_REQUEST||info.requestText.length>=140){announce('Peer request blocked: only the displayed fixed public question is permitted. No contact made.');throw Error('Peer request blocked by fixed public request policy; no contact made.')}
  if(typeof engine.askVisitor!=='function'||typeof engine.onConsent!=='function'){announce('Consent unavailable. No peer contact made.');throw Error('Consent unavailable; no peer contact made.')}
  return engine.askVisitor(async()=>{
   // The pinned runtime's generic consent can cache "always" or default to allow.
   // This public-only site explicitly asks once each turn, using the runtime queue.
   if(typeof engine.onConsent!=='function'){announce('Consent unavailable. No peer contact made.');throw Error('Consent unavailable; no peer contact made.')}
   const safe={kind:'network',peerOrigin:peerHost,peerLabel:'The Verifiable Newsroom — public sample',requestText:PUBLIC_PEER_REQUEST,est:{totalTokens:Math.round((PUBLIC_PEER_REQUEST.length+300)/4)*2}};
   announce('Waiting for one-time approval of the fixed public request.');
   let choice;try{choice=await engine.onConsent(safe)}catch{announce('Consent failed. No peer contact made.');throw Error('Consent unavailable; no peer contact made.')}
   if(choice==='allow'||choice==='always'){announce('One-time public read approved. Awaiting the evidence action record.');return 'allow'}
   announce('Public read declined. No peer contact made.');return 'decline'
  },composition);
 };
}
