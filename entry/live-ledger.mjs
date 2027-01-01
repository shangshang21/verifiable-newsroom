// A visual projection of real runtime metadata. No model input, output, key,
// tool arguments or trace previews leave this in-memory state.
const ROLES=Object.freeze({source_librarian:'sources',evidence_reviewer:'claims',editor:'editor'});
const initial=()=>Object.fromEntries(Object.values(ROLES).map(role=>[role,{state:'idle',active:0,returns:0,errors:0,test:false}]));
export class EditorialLiveLedger {
  constructor(){this.roles=initial();this.agentSpans=new Map();}
  consume(event){
    if(!event||typeof event!=='object')return false;
    if(event.kind==='agent'&&event.network==='newsroom'&&Object.hasOwn(ROLES,event.agent)){
      const role=ROLES[event.agent], state=this.roles[role];
      if(event.phase==='start'&&!this.agentSpans.has(event.id)){
        this.agentSpans.set(event.id,{role,test:false});
        if(state.active===0)state.test=false;
        state.active++;
        state.state='running';
        return true;
      }
      if(event.phase==='end'){
        const pending=this.agentSpans.get(event.id);
        if(!pending)return false;
        this.agentSpans.delete(event.id);
        state.active=Math.max(0,state.active-1);
        state.test ||= pending.test;
        const returned=event.status==='ok';
        if(returned)state.returns++;else state.errors++;
        state.state=state.active?'running':returned?'returned':'error';
        return true;
      }
    }
    if(event.kind==='model_call'&&(event.mock===true||event.routeKind==='browser-mock')){
      const owner=this.agentSpans.get(event.parent);
      if(owner&&!owner.test){
        owner.test=true;
        this.roles[owner.role].test=true;
        return true;
      }
    }
    return false;
  }
  snapshot(){return structuredClone(this.roles);}
}
export function bindEditorialLiveLedger(trace,doc=document){
  const ledger=new EditorialLiveLedger(),nodes={};
  for(const role of Object.values(ROLES)){
    const step=doc.querySelector('[data-step="'+role+'"]');
    if(!step)continue;
    const label=doc.createElement('span');
    label.className='agent-live-state';
    label.setAttribute('role','status');
    const ref=step.querySelector('.step-state');
    if(ref)ref.after(label);else step.append(label);
    nodes[role]={step,label};
  }
  const paint=()=>{
    for(const [role,data] of Object.entries(ledger.snapshot())){
      if(!nodes[role])continue;
      const {step,label}=nodes[role];
      step.dataset.live=data.state;
      const msg={idle:'Agent not called',running:'Agent working',returned:'Agent returned · review output',error:'Agent stopped · inspect result'}[data.state];
      label.textContent=(data.test?'Test mode · ':'')+msg;
    }
  };
  const sync=e=>{if(ledger.consume(e.detail))paint()};
  trace?.addEventListener('event',sync);
  paint();
  return {ledger,disconnect:()=>trace?.removeEventListener('event',sync)};
}
