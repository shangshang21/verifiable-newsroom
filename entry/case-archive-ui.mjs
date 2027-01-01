import { CaseArchive, switchWorkingCase, MAX_CASE_SNAPSHOTS } from "./case-archive.mjs";
import { Newsroom } from "./core.mjs";
const NOTICE_KEY="verifiable-newsroom-case-notice-v1";
const getStorage=()=>{try{return globalThis.localStorage}catch{return null}};

/** Human-only case UI. It does not register actions with the agent runtime.
 * Reload on switch, so neither old conversation nor live agent trace is
 * mislabeled as the restored case; the provider profile is not accessed.
 */
export function bindCaseArchive({workspace,refresh,notify,currentKey,doc=document}){
  const $=id=>doc.getElementById(id);
  if(!$("case-list"))return;
  const archive=new CaseArchive(getStorage());
  const list=$("case-list"),query=$("case-query"),status=$("case-archive-status"),count=$("case-archive-count");
  const el=(tag,text,klass)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;if(klass)e.className=klass;return e};
  const report=(text,tone="info")=>{status.textContent=text;status.dataset.tone=tone;notify(text,tone)};
  const activeAgent=()=>Boolean($("ns-newchat")?.disabled||doc.querySelector('[data-live="running"]'));
  const pendingForm=({includeChat=false}={})=>{
    const topic=$("topic");
    if(topic?.value.trim()&&topic.value.trim()!==workspace.getState().topic)return true;
    const fields=["source-title","source-url","source-text","claim-text","quote-text","issue-description","issue-quote"];
    if(includeChat)fields.push("ns-input");
    if(fields.some(id=>$(id)?.value.trim()))return true;
    return [...doc.querySelectorAll(".resolve-issue-form textarea, .resolve-issue-form select")].some(field=>field.value.trim());
  };
  function canOperate(switching=false){
    if(activeAgent()){report("Wait for the running agent turn to finish before saving or changing cases.","error");return false}
    if(pendingForm({includeChat:switching})){
      report("Unsubmitted form text is not a filed record. Submit or clear it before "+(switching?"changing cases.":"saving this snapshot."),"error");return false;
    }
    return true;
  }
  function render(){
    const result=archive.list(query.value);
    list.replaceChildren();
    if(!result.ok){report(result.reason,"error");count.textContent="Archive unavailable";return}
    count.textContent=`${result.records.length} matching · ${result.total} of ${MAX_CASE_SNAPSHOTS} saved`;
    if(!result.records.length){list.append(el("li",query.value.trim()?"No snapshots match this search.":"No cases saved yet.","muted"));return}
    for(const record of result.records){
      const item=el("li",undefined,"case-record");
      const head=el("div",undefined,"case-record-head");
      const date=el("time",record.savedAt.slice(0,16).replace("T"," ")+" UTC");date.dateTime=record.savedAt;
      head.append(date,el("span","REV "+String(record.version).padStart(3,"0")));
      item.append(head,el("h4",record.title),el("p",`${record.sources} sources · ${record.claims} claims · ${record.openIssues} open review issues`));
      const actions=el("div",undefined,"case-record-actions"),open=el("button","Open saved case"),remove=el("button","Remove snapshot");
      open.type="button";remove.type="button";open.setAttribute("aria-label","Open saved case: "+record.title+" (revision "+record.version+")");remove.setAttribute("aria-label","Remove snapshot: "+record.title+" (revision "+record.version+")");open.dataset.caseId=record.id;remove.dataset.caseId=record.id;
      open.addEventListener("click",()=>{
        if(!canOperate(true))return;
        const selected=archive.get(record.id);
        if(!selected.ok){report(selected.reason,"error");render();return}
        if(!confirm("Open this saved snapshot? The current filed case will be saved first if needed. The assistant conversation will reset (it is not archived), and fresh human approval will be required."))return;
        moveTo(selected.record.state,"Saved case opened. Approval is cleared; review the restored revision again.");
      });
      remove.addEventListener("click",()=>{
        if(!confirm("Permanently remove this local saved snapshot? Your current working case will not be changed."))return;
        const removed=archive.remove(record.id);report(removed.ok?"Local snapshot removed.":removed.reason,removed.ok?"success":"error");render();if(removed.ok)query.focus();
      });
      actions.append(open,remove);item.append(actions);list.append(item);
    }
  }
  function save(){
    if(!canOperate())return;
    const saved=archive.capture(workspace.getState());
    report(saved.ok?(saved.existing?"This revision is already saved in the case archive.":"Working case saved as a local snapshot. No approval is carried into it."):saved.reason,saved.ok?"success":"error");
    render();
  }
  function moveTo(nextState,message){
    const switched=switchWorkingCase({archive,storage:getStorage(),currentKey,desk:workspace,nextState});
    if(!switched.ok){report(switched.reason,"error");render();return}
    // Persisted and read back successfully. Reload so agent state and its old
    // conversation cannot migrate between cases. Only a one-time notice is
    // stored in sessionStorage; this contains no manuscript or credentials.
    try{sessionStorage.setItem(NOTICE_KEY,message)}catch{}
    report(message,"success");
    try{refresh()}finally{
      try{window.history.replaceState(null,"","#desk")}finally{window.location.reload()}
    }
  }
  $("save-case").addEventListener("click",save);
  $("save-case-from-archive").addEventListener("click",save);
  query.addEventListener("input",render);
  $("reset").addEventListener("click",()=>{
    if(!canOperate(true))return;
    if(!confirm("Start a blank working case? The current filed case will be saved to the local archive first if needed. The assistant conversation will reset (it is not archived). Existing snapshots are not deleted."))return;
    moveTo(new Newsroom().getState(),"Started a blank case. Previously filed work remains in the local archive.");
  });
  // Reload from another tab's archive change, without touching other browser keys.
  window.addEventListener("storage",event=>{if(event.key===archive.key||event.key===null)render()});
  render();
  try{const message=sessionStorage.getItem(NOTICE_KEY);if(message){sessionStorage.removeItem(NOTICE_KEY);report(message,"success")}}catch{}
}
