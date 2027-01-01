import {Engine} from './runtime/engine.js';
import {TraceBus} from './runtime/trace.js';
import {setActionWindowPrompt} from './runtime/action-transport.js';
import {TurnEvidence,turnText} from './turn-evidence.mjs';
import {bindPublicPeerConsent,PUBLIC_PEER_REQUEST} from './peer-consent.mjs';
import {READER_ORIGIN,PUBLISHER_ORIGIN,PROVIDER,MODEL,LIMITS,createLiveBridgeGate} from './live-bridge-gate.mjs';
const question='Ask the newsroom about its fixed fictional library pilot: which days are open until 20:00? Include the source ID and cite the newsroom link.';
const expectedQuote='The library will stay open until 20:00 on Tuesdays and Thursdays during the six-week pilot.';
const $=s=>document.getElementById(s);
const ui={key:$('key'),charge:$('charge'),start:$('start'),stop:$('stop'),state:$('state'),counts:$('counts'),results:$('results'),summary:$('summary'),dialog:$('consent'),allow:$('allow'),deny:$('deny')};
let finished=false,running=false,abort=null,awaiting=null;
const setState=v=>{ui.state.textContent=v};
const enabled=()=>!finished&&!running&&location.origin===READER_ORIGIN&&ui.charge.checked&&/^sk-[A-Za-z0-9]{20,100}$/.test(ui.key.value.trim());
function update(){ui.start.disabled=!enabled()}
ui.key.addEventListener('input',update);ui.charge.addEventListener('change',update);
function resolveConsent(choice){if(awaiting){const a=awaiting;awaiting=null;ui.dialog.close();a(choice)}}
ui.allow.onclick=()=>resolveConsent('allow');ui.deny.onclick=()=>resolveConsent('decline');ui.dialog.addEventListener('cancel',e=>{e.preventDefault();resolveConsent('decline')});
function stop(){abort?.abort();resolveConsent('decline')}
ui.stop.onclick=stop;window.addEventListener('pagehide',()=>{stop();ui.key.value=''});
window.addEventListener('pageshow',e=>{if(e.persisted){finished=true;ui.key.value='';update();setState('Test closed. Reload the page before a new test.')}});
if(location.origin!==READER_ORIGIN)setState('Preview only. The real test may run only on the published Reader site.');
function row(name,out){
 const h=document.createElement('h3');h.className=out.pass?'pass':'fail';h.textContent=name+': '+(out.pass?'TRANSPORT + CHECKLIST PASS':'NOT CONFIRMED');
 const p=document.createElement('p');p.textContent=out.text;ui.results.append(h,p);if(out.answer){const d=document.createElement('details'),q=document.createElement('summary'),a=document.createElement('p');q.textContent='Inspect fixed-sample answer for human review';a.textContent=out.answer.replace(/sk-[A-Za-z0-9]{20,}/g,'[redacted]').slice(0,1800);d.append(q,a);ui.results.append(d)}
}
function validateTrace(trace,start,ledger,mode,returned,answer,frames,choice,elapsed){
 const es=trace.events.slice(start),ends=es.filter(e=>e.kind==='model_call'&&e.phase==='end');
 const successful=ends.length>0&&ends.every(e=>e.status==='ok'&&e.verifiedReal===true&&e.mock===false&&e.respModel===MODEL&&['tool_calls','stop'].includes(e.finishReason)&&Number.isInteger(e.usage?.completion_tokens)&&e.usage.completion_tokens>=0&&e.usage.completion_tokens<=LIMITS.outputTokens)&&ends.at(-1).finishReason==='stop';
 const calls=es.filter(e=>e.kind==='remote_call'&&e.phase==='end'&&e.status==='ok').length;
 const remoteFetch=es.filter(e=>e.kind==='remote_fetch'&&e.phase==='start').length;
 const record=ledger.snapshot().at(-1);
 const link=(answer.match(/https:\/\/[^\s<>\"')\]]+/g)||[]).some(x=>[PUBLISHER_ORIGIN,PUBLISHER_ORIGIN+'/',PUBLISHER_ORIGIN+'/newsroom'].includes(x.replace(/[.,;]+$/,'')));
 const facts=/tuesday/i.test(answer)&&/thursday/i.test(answer)&&/20:00|8\s*p\.?m/i.test(answer)&&/S2/i.test(answer)&&/fictional|synthetic|illustrative/i.test(answer)&&link&&answer.includes(expectedQuote);
 const noAnswer=/declin|did not (?:contact|receive|retrieve)|unable to (?:contact|retrieve)|not contact|not receive|cannot confirm|could not/i.test(answer)&&!answer.includes(expectedQuote);
 const pass=successful&&choice===mode&&record?.status==='complete'&&(
   mode==='decline'?returned&&noAnswer&&calls===0&&remoteFetch===0&&frames===0&&record.public===0:
   returned&&facts&&calls===1&&remoteFetch===1&&frames>=1&&record.public===1
 );
 return {pass,answer,text:`Actual model calls: ${ends.length}; peer calls: ${calls}; remote discovery: ${remoteFetch}; matching bridge iframe insertions: ${frames}; returned evidence: ${record?.public??0}; actual model/finish/usage confirmed: ${successful?'yes':'no'}; ${mode==='allow'?'literal S2 quote, days, fictional label and link checklist matched: '+(facts?'yes':'no'):'refusal-text heuristic matched: '+(noAnswer?'yes':'no')}; elapsed ${Math.round(elapsed)} ms. ${record?turnText(record):'No completed evidence record.'}`};
}
ui.start.onclick=async()=>{
 if(!enabled())return;
 running=true;finished=true;let key=ui.key.value.trim();ui.key.value='';ui.key.disabled=true;ui.charge.disabled=true;ui.start.disabled=true;ui.stop.disabled=false;ui.results.replaceChildren();setState('Initializing actual published Reader…');
 abort=new AbortController();const controller=abort;let engine=null,gate=null,trace=null,observer=null,timer=null,frames=0;const consentChoices=[];
 try{
   const nativeFetch=window.fetch.bind(window);
   gate=createLiveBridgeGate({nativeFetch,key,signal:controller.signal,onCount:({calls,total})=>{ui.counts.textContent=calls+' / '+LIMITS.calls+' model requests · '+total+' input bytes'}});
   window.fetch=gate.fetch;
   trace=new TraceBus();const ledger=new TurnEvidence('reader');trace.addEventListener('event',e=>ledger.consume(e.detail));
   engine=new Engine({originUrl:READER_ORIGIN,trace,byokKey:key,routerOverride:PROVIDER,modelOverride:MODEL,sandboxWorkerUrl:new URL('./runtime/sandbox-worker.js',location.href).href});
   key='';
   setActionWindowPrompt(async()=>{throw Error('Actual iframe bridge unavailable; no popup fallback')});
   function countFrame(node){if(node.nodeType!==1)return;const list=[node,...(node.querySelectorAll?.('iframe')??[])];for(const el of list){if(el.tagName==='IFRAME'&&el.src===PUBLISHER_ORIGIN+'/bridge/action-bridge.html')frames++}}
   observer=new MutationObserver(records=>{for(const r of records)for(const node of r.addedNodes)countFrame(node)});observer.observe(document.body,{childList:true,subtree:true});
   timer=setTimeout(()=>{controller.abort();resolveConsent('decline')},240000);
   let mode='decline';
   engine.onConsent=async info=>{
     if(controller.signal.aborted)return 'decline';
     if(info.peerOrigin!==new URL(PUBLISHER_ORIGIN).host||info.requestText!==PUBLIC_PEER_REQUEST)return 'decline';
     $('case-label').textContent=mode==='decline'?'Case 1: choose Decline to verify no peer contact.':'Case 2: choose Allow once to verify the real public bridge.';
     $('destination').textContent=PUBLISHER_ORIGIN;
     $('question').textContent=info.requestText;
     const choice=await new Promise(resolve=>{awaiting=resolve;ui.dialog.showModal()});
     consentChoices.push(choice);if(choice==='allow')gate.allowPeerOnce();return choice
   };
   bindPublicPeerConsent(engine,s=>setState(s));
   await engine.loadTop();
   let all=true;
   for(let i=0;i<2;i++){
     if(controller.signal.aborted)throw Error('Test stopped');
     mode=i===0?'decline':'allow';gate.resetPeer();engine.resetHistory();setState('Case '+(i+1)+' running…');
     const first=trace.events.length,oldFrames=frames,at=performance.now();let r=null;
     try{r=await engine.runTurn(question)}catch{row('Case '+(i+1),{pass:false,text:'Actual run stopped or failed. No retry.'});all=false;break}
     const verdict=validateTrace(trace,first,ledger,mode,!!r,String(r?.text??''),frames-oldFrames,consentChoices[i],performance.now()-at);
     row('Case '+(i+1)+' — '+mode,verdict);all&&=verdict.pass;
     if(!verdict.pass)break; // no retry or substitute experience
   }
   const stats=gate.snapshot();ui.summary.textContent=all&&consentChoices.length===2?'Both real-browser transport and literal-checklist cases passed. Review the displayed answers for semantic accuracy. HTTP responses '+stats.http.map(x=>x.status).join(', ')+'. This is a controlled test on a fixed fictional sample, not official conformance or independent truth verification.':'Not confirmed. The test did not complete both required real-browser cases. No result was fabricated.';
   setState('Test ended. No further model calls authorized.');
 }catch{setState('Test stopped or could not initialize. No retry.');ui.summary.textContent='Real browser test not confirmed.'}
 finally{
   key='';clearTimeout(timer);controller.abort();resolveConsent('decline');gate?.close();observer?.disconnect();
   if(engine){engine.byokKey='';if(engine.top?.llm)engine.top.llm.apiKey='';for(const s of engine.registry.cache.values())if(s?.llm)s.llm.apiKey='';engine.resetHistory();engine.registry.cache.clear();engine.actions.remoteLoads?.clear()}
   if(trace){trace.events.length=0;trace.spans.clear()}
   for(const frame of document.querySelectorAll('iframe'))if(frame.src===PUBLISHER_ORIGIN+'/bridge/action-bridge.html')frame.remove();
   // Leave the guarded fetch closed; a late callback cannot make another paid request.
   engine=null;trace=null;gate=null;abort=null;ui.key.value='';ui.stop.disabled=true;running=false;update()
 }
};
