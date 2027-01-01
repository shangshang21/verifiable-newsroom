// Runtime event metadata only. No prompts, answer text, private evidence, tool
// results, or previews are retained here. A receipt proves an action returned,
// not that the model used it correctly or that its claims are true.
const publisher='https://verifiable-newsroom-lab.mythic-apple-7097.chatgpt.site';
const host=new URL(publisher).host;
const readNames=Object.freeze({website_read_public_edition:'public',website_read_workspace:'workspace'});
function readKind(e,site){
 if(e.toolKind!=='website'||e.origin!==host||!Object.hasOwn(readNames,e.tool))return null;
 const kind=readNames[e.tool];return kind==='workspace'&&site!=='newsroom'?null:kind;
}
function confirmedRead(e,site){
 if(e.kind!=='tool'||e.phase!=='end'||e.status!=='ok')return null;
 const kind=readKind(e,site);if(!kind)return null;
 const ref=publisher+'/newsroom#'+e.tool.slice(8);
 const prefix='{"action":'+JSON.stringify(ref)+',"requestId":"';
 const s=e.resultPreview;if(typeof s!=='string'||!s.startsWith(prefix))return null;
 // The pinned runtime serializes ActionRegistry receipts into a 240-character
 // trace preview. Read only the exact structural receipt prefix and expected
 // result shape; unknown schema or partial/malformed preview fails closed.
 const tail=s.slice(prefix.length);
 const m=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:0","status":"succeeded","result":\{/.exec(tail);
 if(!m)return null;
 const payload=tail.slice(m[0].length);
 return (kind==='public'?payload.startsWith('"title":"The fictional Riverside Library pilot"'):/^"version":[0-9]+,/.test(payload))?kind:null;
}
export class TurnEvidence {
 constructor(site){if(!['newsroom','reader'].includes(site))throw Error('Unknown site');this.site=site;this.runs=new Map();this.spans=new Map();this.next=0;this.done=[];this.seenRuns=new Set()}
 forget(id){this.runs.delete(id);for(const [key,value] of this.spans)if(value.run===id)this.spans.delete(key)}
 consume(e){
  if(!e||typeof e.id!=='string')return false;
  if(e.kind==='run'&&e.phase==='start'&&e.parent==null&&!this.seenRuns.has(e.id)){
   if(this.runs.size>=8)this.forget(this.runs.keys().next().value);
   this.seenRuns.add(e.id);if(this.seenRuns.size>32)this.seenRuns.delete(this.seenRuns.values().next().value);
   this.runs.set(e.id,{ordinal:++this.next,model:0,unconfirmed:false,mock:false,attempted:0,public:0,workspace:0,status:'running'});
   this.spans.set(e.id,{run:e.id,kind:'run'});return true;
  }
  if(e.phase==='start'&&this.spans.has(e.parent)&&!this.spans.has(e.id)){
   const p=this.spans.get(e.parent),r=this.runs.get(p.run);if(!r)return false;
   // Never retain arbitrary model-supplied text; only known tool category and
   // trusted host flags. Parent/span IDs originate from runtime, not model text.
   const knownPeer=e.kind==='remote_call'&&e.peerOrigin===host&&e.network==='newsroom'&&p.kind==='tool'&&p.remoteTool===true;
   this.spans.set(e.id,{run:p.run,kind:e.kind,read:readKind(e,this.site),parent:e.parent,
     peer:p.peer===true||knownPeer,remoteTool:e.kind==='tool'&&e.toolKind==='remote network',pending:0});
   if(e.kind==='model_call'&&e.mock===true){r.mock=true;return true}
   if(e.kind==='tool'&&readKind(e,this.site)){r.attempted++;return true}
   return false;
  }
  if(e.phase!=='end')return false;
  const s=this.spans.get(e.id);if(!s||s.kind!==e.kind)return false;
  const r=this.runs.get(s.run);if(!r)return false;
  if(e.kind==='run'){
   r.status=e.status==='ok'?'complete':'failed';this.done.push({...r});
   this.done=this.done.slice(-8);this.forget(s.run);return true;
  }
  if(e.kind==='model_call'){
   r.mock ||= e.mock===true||e.routeKind==='mock'||e.routeKind==='browser-mock';
   if(e.status==='ok'&&e.verifiedReal===true&&!r.mock)r.model++;else if(e.status==='ok')r.unconfirmed=true;
  }
  if(e.kind==='tool'&&s.read&&e.parent===s.parent&&s.read===confirmedRead(e,this.site)){
   if(this.site==='newsroom')r[s.read]++;
   else if(s.peer===true&&s.read==='public')s.pending++;
  }
  // Reader evidence is not delivered merely because a remote agent read it.
  // Carry receipt counts only through successful, parent-matching ancestors.
  // The peer call, its containing remote tool and the top agent must all return.
  if(this.site==='reader'&&s.pending&&e.status==='ok'&&e.parent===s.parent){
   const parent=this.spans.get(s.parent);
   if(parent?.run===s.run){if(parent.kind==='run')r.public+=s.pending;else parent.pending+=s.pending}
  }
  this.spans.delete(e.id);return true;
 }
 snapshot(){return [...this.done,...this.runs.values()].map(r=>({...r})).sort((a,b)=>a.ordinal-b.ordinal)}
}
export function turnText(r){
 if(r.mock)return 'Test mode · not a live evidence check.';
 if(r.status==='running')return 'Evidence check in progress — no verification claim yet.';
 if(r.status!=='complete')return 'Turn failed — do not treat its answer as verified.';
 if(!r.model||r.unconfirmed)return 'Live model status unconfirmed — do not treat the answer as verified.';
 if(!r.public&&!r.workspace)return r.attempted?'Evidence action requested, but no successful return was independently confirmed — do not treat the answer as verified.':'No successful evidence read was confirmed in this turn — do not treat the answer as verified.';
 return [r.public?'Public fictional evidence returned':null,r.workspace?'Local workspace evidence returned':null].filter(Boolean).join(' · ')+' — human review still required; this does not establish truth or answer accuracy.';
}
export function bindTurnEvidence(trace,site,doc=document){
 const root=doc.getElementById('turn-evidence-status');if(!root)return;
 const ledger=new TurnEvidence(site);
 const draw=()=>{
  root.replaceChildren();
  const rows=ledger.snapshot();if(!rows.length){root.textContent='No conversation turn yet.';return}
  for(const r of rows.slice(-8)){
   const p=doc.createElement('p');p.textContent='Turn '+r.ordinal+' · '+turnText(r);root.append(p);
  }
 };
 const on=e=>{if(ledger.consume(e.detail))draw()};
 trace.addEventListener('event',on);draw();
 return {ledger,disconnect:()=>trace.removeEventListener('event',on)};
}
