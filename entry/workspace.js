import { Newsroom, PUBLIC_EDITION, restoreLocalState, sourceChannel, sourceCanLink, hasLeadClaims } from "./core.mjs";
import { createEditionEnvelope, canonicalJSON } from "./edition-integrity.mjs";
import { NASA_CASE } from "./public-test-sources.mjs";
import { bindCaseArchive } from "./case-archive-ui.mjs";
export const workspace = new Newsroom();
const key="verifiable-newsroom-v1";
let exportInProgress=false;
const channelLabel={primary:"PRIMARY RECORD DOMAIN",reporting:"NEWS REPORTING DOMAIN",lead:"COMMUNITY LEAD — NOT EVIDENCE",unclassified:"MANUAL SOURCE — REVIEW ORIGIN"};
const emptyCase = s => !s.topic&&!s.sources.length&&!s.claims.length&&!s.issues.length&&!s.events.length&&!s.approval&&!s.version;
export function startGuidedReview(desk) {
  if(!emptyCase(desk.state))return {ok:false,reason:"A working copy already exists. Save it and reset the desk before starting the challenge."};
  const draft=new Newsroom();
  const topic=draft.setTopic(PUBLIC_EDITION.title+" [fictional review challenge]");
  if(!topic.ok)return topic;
  for(const source of PUBLIC_EDITION.sources){const r=draft.addSource(source);if(!r.ok)return r}
  for(const claim of PUBLIC_EDITION.claims){const r=draft.addClaim(claim);if(!r.ok)return r}
  const issue=draft.addIssue({kind:"needs-verification",description:"Check that the proposed article describes a temporary trial rather than a permanent opening-hours change. Compare the first linked claim with the full board record; note why the wording is accurate or what must change.",sourceId:PUBLIC_EDITION.claims[0].sourceId,quote:PUBLIC_EDITION.claims[0].quote});
  if(!issue.ok)return issue;
  desk.state=draft.getState();return {ok:true};
}
/** Read-only starter sample seeded atomically into an empty working copy. */
export function startFictionalSample(desk) {
  if(!emptyCase(desk.state))return {ok:false,reason:"A working copy already exists. Save it and reset the desk before loading the sample."};
  const draft=new Newsroom();
  const topic=draft.setTopic(PUBLIC_EDITION.title+" [fictional sample]");
  if(!topic.ok)return topic;
  for(const source of PUBLIC_EDITION.sources){const r=draft.addSource(source);if(!r.ok)return r}
  for(const claim of PUBLIC_EDITION.claims){const r=draft.addClaim(claim);if(!r.ok)return r}
  desk.state=draft.getState();return {ok:true};
}
/** Hands-on historical exercise, not a generated report or a blind benchmark.
 * A misleading proposed angle is filed only as a review issue, never as a fact.
 * Every quotation below is a literal fragment of the existing dated sources.
 */
export function startHistoricalReview(desk) {
  if(!emptyCase(desk.state))return {ok:false,reason:"A working copy already exists. Save it and reset the desk before starting the historical exercise."};
  const draft=new Newsroom();
  const topic=draft.setTopic(NASA_CASE.title+" [historical review exercise]");
  if(!topic.ok)return topic;
  for(const source of NASA_CASE.sources){const r=draft.addSource(source);if(!r.ok)return r}
  const claims=[
    {claim:"Orion completed a parachute-assisted splashdown in the Pacific Ocean.",sourceId:"S2",quote:"completed a parachute-assisted splashdown in the Pacific Ocean"},
    {claim:"Orion spent 25.5 days in space before returning to Earth.",sourceId:"S3",quote:"Orion spent 25.5 days in space before returning to Earth"}
  ];
  for(const claim of claims){const r=draft.addClaim(claim);if(!r.ok)return r}
  const issue=draft.addIssue({kind:"contradiction",description:"An unverified proposed angle calls Artemis I a crewed Orion flight. Check the dated launch record S1. Would the source support that wording? Document your editorial decision and the exact evidence in your own words before approving the draft.",sourceId:"S1",quote:"carrying the uncrewed Orion spacecraft"});
  if(!issue.ok)return issue;
  const timingIssue=draft.addIssue({kind:"contradiction",description:"A second unverified proposed angle says Orion splashed down at 12:39 EST after 26 full days. Compare the splashdown record S2 with the mission timeline S3. Record what the cited sources support and what wording you would reject.",sourceId:"S2",quote:"12:40 EST"});
  if(!timingIssue.ok)return timingIssue;
  desk.state=draft.getState();return {ok:true};
}
export function guidedReviewStatus(s) {
  if(emptyCase(s))return "No case loaded.";
  const open=s.issues.filter(i=>i.status==="open").length;
  const gate=hasLeadClaims(s)||open?"RELEASE BLOCKED":!s.topic||!s.claims.length?"NOT READY FOR APPROVAL":s.approval?.version===s.version?"APPROVED LOCALLY":"HUMAN APPROVAL PENDING";
  return s.sources.length+" sources · "+s.claims.length+" linked claims · "+open+" open issue"+(open===1?"":"s")+" · "+gate;
}
/** The guide cards describe fixture starting conditions. This independent
 * summary reflects only the actual filed working copy, never the chosen route. */
export function currentWorkingCopyStatus(s,hasPendingText=false) {
  const status=emptyCase(s)?"no filed case loaded.":(s.topic||"Untitled investigation")+" · REV "+String(s.version).padStart(3,"0")+" · "+guidedReviewStatus(s);
  return "Current working copy: "+status+(hasPendingText?" Unsubmitted form text is not included in the filed record.":"");
}
export function hasPendingGuideText(s,doc=document) {
  const value=id=>doc.getElementById(id)?.value?.trim()||"";
  if(value("topic")&&value("topic")!==s.topic)return true;
  if(["source-title","source-url","source-text","claim-text","quote-text","issue-description","issue-quote","ns-input"].some(value))return true;
  return [...(doc.querySelectorAll?.(".resolve-issue-form textarea, .resolve-issue-form select")||[])].some(field=>field.value.trim());
}
/** Every starter route shares the same preflight. Pending form text and a
 * running agent turn are not part of an empty filed state and must not mix
 * with a newly seeded fixture. Keep the caller's feedback and wording. */
export function fixtureStartBlockReason(s,doc=document,purpose="loading a starter case") {
  if(!emptyCase(s))return "A working copy already exists. Save it and reset the desk before "+purpose+".";
  if(hasPendingGuideText(s,doc))return "Unsubmitted form text exists. Submit or clear it before "+purpose+".";
  if(doc.getElementById("ns-newchat")?.disabled||doc.querySelector?.('[data-live="running"]'))return "Wait for the running agent turn to finish before "+purpose+".";
  return "";
}
export function runFixtureStart(desk,start,purpose,doc=document) {
  const reason=fixtureStartBlockReason(desk.state,doc,purpose);
  return reason?{ok:false,reason}:start(desk);
}
export function updateGuideStatus(s=workspace.getState(),doc=document) {
  const target=doc.getElementById("guide-current-status");
  if(!target)return;
  const text=currentWorkingCopyStatus(s,hasPendingGuideText(s,doc));
  if(target.textContent!==text)target.textContent=text;
}
function clearGuideFeedback(){
  for(const id of ["guided-review-status","historical-review-status"]){if($(id))$(id).textContent="";}
}
const approvedPayload = s => ({topic:s.topic,claims:s.claims,sources:s.sources,issues:s.issues,approval:s.approval});
/** Export only the same still-approved local revision. Keep the synchronous core API;
 * it records a successful export only after the digest and final guard both pass.
 */
export async function prepareReviewedExport(desk,createEnvelope=createEditionEnvelope) {
  const initialState=desk.state,initialApproval=initialState.approval;
  if(!initialApproval||initialApproval.version!==initialState.version||initialState.issues.some(i=>i.status==="open")||hasLeadClaims(initialState))return {ok:false,reason:"Human approval is needed for this exact version."};
  const snapshot=approvedPayload(desk.getState());
  const snapshotJSON=canonicalJSON(snapshot);
  const changed=()=>desk.state!==initialState||desk.state.approval!==initialApproval||desk.state.version!==initialApproval.version||canonicalJSON(approvedPayload(desk.getState()))!==snapshotJSON;
  const stale=()=>({ok:false,reason:"The draft or its approval changed during checksum generation. Review and export again."});
  try {
    const envelope=await createEnvelope(snapshot);
    if(changed())return stale();
    let committed=false;
    return {ok:true,commit(){
      // Caller invokes synchronously just before the download click. A failed digest
      // or stale approval never leaves a misleading export entry in the journal.
      if(committed)return {ok:false,reason:"This prepared export was already used."};
      committed=true;
      if(changed())return stale();
      const recorded=desk.exportEdition();if(!recorded.ok)return recorded;
      return {ok:true,envelope};
    }};
  } catch(e){return {ok:false,reason:e instanceof Error?e.message:"Edition checksum generation failed."}}
}
try {const saved=restoreLocalState(JSON.parse(localStorage.getItem(key)||"null"));if(saved)workspace.state=saved;} catch{}
const $=id=>document.getElementById(id), el=(tag,text,klass)=>{let e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(klass)e.className=klass;return e;};
function notify(msg,tone="info"){const e=$("notice");if(e){e.textContent=msg;e.dataset.tone=tone;}}
function persist(){try{localStorage.setItem(key,JSON.stringify(workspace.getState()))}catch{}}
function fillSources(select,sources,allowBlank=false){
  if(!select)return;
  const previous=select.value;
  const options=sources.map(x=>{const e=el("option",x.id+" · "+x.title);e.value=x.id;return e});
  if(allowBlank){const blank=el("option","No citation yet");blank.value="";options.unshift(blank)}
  select.replaceChildren(...options);
  if(options.some(x=>x.value===previous))select.value=previous;
}
function renderArchive(){
  const s=workspace.getState(),search=($("archive-query")?.value||"").trim().toLowerCase();
  const terms=search.split(/\s+/).filter(Boolean);
  const matching=s.events.filter(e=>terms.every(t=>(String(e.seq).padStart(3,"0")+" "+e.at+" "+e.action+" "+e.detail).toLowerCase().includes(t))).reverse();
  if($("archive-count"))$("archive-count").textContent=`${matching.length} of ${s.events.length} retained entries · UTC timestamps`;
  const events=$("events");if(!events)return;
  events.replaceChildren(...matching.map(e=>{const li=el("li");const time=el("time",e.at.slice(0,16).replace("T"," ")+" UTC");time.dateTime=e.at;li.append(time,el("span",String(e.seq).padStart(3,"0")+" · "+e.detail));return li}));
  if(search&&!matching.length)events.append(el("li","No matching entries."));
}
/** Ephemeral, same-case presentation state only. Never written to the desk,
 * snapshots, model context or exports. */
let lastRenderedCase=null;
export function captureEditorUI(doc=document){
  const drafts=new Map(),sources=new Set();
  for(const form of doc.querySelectorAll("#review-issues .resolve-issue-form")){
    const issue=form.closest("[data-issue-id]")?.dataset.issueId;if(!issue)continue;
    const fields=new Map();for(const control of form.querySelectorAll("textarea,select"))if(control.id)fields.set(control.id,control.value);
    drafts.set(issue,fields);
  }
  for(const details of doc.querySelectorAll("#source-list details[open][data-source-id]"))sources.add(details.dataset.sourceId);
  const active=doc.activeElement;let focus=null;
  if(active?.id&&active.closest?.("#review-issues,#source-list,#claim-list")){
    focus={id:active.id};
    if(active.tagName==="TEXTAREA")focus.selection=[active.selectionStart,active.selectionEnd];
  }
  return {drafts,sources,focus};
}
export function restoreEditorUI(saved,doc=document){
  if(!saved)return;
  for(const [issue,fields] of saved.drafts){
    for(const [id,value] of fields){
      const control=doc.getElementById(id);
      if(control?.closest("[data-issue-id]")?.dataset.issueId!==issue)continue;
      if(control.tagName==="SELECT"&&![...control.options].some(o=>o.value===value))continue;
      control.value=value;
    }
  }
  for(const id of saved.sources){const details=doc.getElementById("source-details-"+id);if(details)details.open=true}
  if(saved.focus){const target=doc.getElementById(saved.focus.id);if(target){target.focus({preventScroll:true});if(saved.focus.selection&&target.setSelectionRange)target.setSelectionRange(...saved.focus.selection)}}
}
function focusTarget(id){$(id)?.focus({preventScroll:true})}
function jumpTo(section,heading){window.location.hash=section;focusTarget(heading)}
function renderIssues(s){
  const list=$("review-issues"),summary=$("issue-summary");if(!list||!summary)return;
  const open=s.issues.filter(x=>x.status==="open").length;
  summary.textContent=open?`${open} open review ${open===1?"issue":"issues"} — release blocked`:`${s.issues.length} issue${s.issues.length===1?"":"s"} recorded · no open blockers`;
  summary.dataset.status=open?"open":"clear";
  list.replaceChildren();
  for(const x of [...s.issues].reverse()){
    const d=el("article",undefined,"review-issue");d.dataset.status=x.status;d.dataset.issueId=x.id;d.id="review-"+x.id;d.tabIndex=-1;
    d.append(el("span",`${x.id} / ${x.kind==="contradiction"?"CONTRADICTION":"NEEDS VERIFICATION"} / ${x.status.toUpperCase()}`,"eyebrow"),el("p",x.description));
    const issueHeading=d.firstElementChild,issueDescription=d.lastElementChild;issueHeading.id="issue-label-"+x.id;issueDescription.id="issue-description-"+x.id;d.setAttribute("aria-labelledby",issueHeading.id+" "+issueDescription.id);
    if(x.sourceId){d.append(el("span",x.sourceId+" / REVIEW EVIDENCE","eyebrow"),el("blockquote",x.quote))}
    if(x.status==="open"){
      const f=el("form",undefined,"resolve-issue-form");f.setAttribute("aria-labelledby",issueHeading.id+" "+issueDescription.id);
      const field=(name,control,suffix)=>{const label=el("label",name);control.id="resolve-"+x.id+"-"+suffix;label.htmlFor=control.id;label.append(control);f.append(label);return control};
      const verdict=field("Human verdict",el("select"),"verdict");verdict.required=true;
      for(const [value,label] of [["","Choose a judgment"],["supported","Supported"],["contradicted","Contradicted"],["not-established","Not established"]]){const o=el("option",label);o.value=value;verdict.append(o)}
      f.append(el("p","Check the original source. Exact quote matching is not a truth check. Remove or narrow unsupported claims before approval.","muted"));
      const citation=(n)=>{
        const source=field("Evidence "+n+" · source",el("select"),"source-"+n);fillSources(source,s.sources,true);
        const quote=field("Evidence "+n+" · exact excerpt",el("textarea"),"quote-"+n);quote.maxLength=180;quote.rows=2;quote.placeholder="Copy exact words from selected source.";
        return {source,quote};
      };
      const first=citation(1),second=citation(2);
      f.append(el("p","Use up to two citations, 180 characters total. Only Not established may leave evidence blank; explain the gap.","muted"));
      const reason=field("Human rationale · decision and necessary edits",el("textarea"),"rationale");reason.maxLength=300;reason.minLength=10;reason.required=true;reason.rows=3;reason.placeholder="Why is this wording accepted, rejected, or not established?";
      const b=el("button","Record human judgment");b.type="submit";b.id="resolve-"+x.id+"-submit";b.setAttribute("aria-label","Record human judgment for "+x.id);f.append(b);
      f.addEventListener("submit",e=>{e.preventDefault();const evidence=[first,second].filter(v=>v.source.value||v.quote.value.trim()).map(v=>({sourceId:v.source.value,quote:v.quote.value}));const wasFocused=f.contains(document.activeElement);const r=workspace.resolveIssue(x.id,reason.value,{verdict:verdict.value,evidence});show(r);if(r.ok&&wasFocused)focusTarget("review-"+x.id)});d.append(f);
    }else{
      d.append(el("span","RESOLVED IN REV "+String(x.resolvedVersion).padStart(3,"0"),"eyebrow"));
      if(x.adjudication){
        d.append(el("strong","Human judgment: "+x.adjudication.verdict.replace("-"," ")));
        for(const cited of x.adjudication.evidence)d.append(el("span",cited.sourceId+" / JUDGMENT EVIDENCE","eyebrow"),el("blockquote",cited.quote));
        if(!x.adjudication.evidence.length)d.append(el("p","No qualifying source was recorded; human judgment only.","muted"));
      }else d.append(el("p","Legacy resolution · no structured verdict was recorded.","muted"));
      d.append(el("p",x.resolution));
    }
    list.append(d);
  }
  if(!s.issues.length)list.append(el("p","No review issues yet. Exact quotation alone does not prove a claim; record contradictory or missing evidence here.","muted"));
}
function syncIssueForm(){const kind=$("issue-kind"),source=$("issue-source"),quote=$("issue-quote");if(!kind||!source||!quote)return;const both=kind.value==="contradiction"||source.value!==""||quote.value.trim()!=="";source.required=both;quote.required=both;}
export function refresh(){
  if(!$("topic-status"))return;
  const saved=lastRenderedCase===workspace.state?captureEditorUI():null;lastRenderedCase=workspace.state;const s=workspace.getState();persist();
  clearGuideFeedback();
  $("topic-status").textContent=s.topic||"Untitled investigation";
  $("source-num").textContent=String(s.sources.length).padStart(2,"0");
  $("claim-num").textContent=String(s.claims.length).padStart(2,"0");
  $("version").textContent="REV "+String(s.version).padStart(3,"0");
  const open=s.issues.filter(x=>x.status==="open").length,leadClaims=hasLeadClaims(s);
  $("review-state").textContent=leadClaims?"LEAD CLAIMS — REVIEW BLOCKED":s.approval?"APPROVED LOCALLY":open?`${open} OPEN — REVIEW BLOCKED`:"HUMAN REVIEW PENDING";
  $("approve").disabled=!s.topic||!s.claims.length||open>0||leadClaims; $("export").disabled=exportInProgress||!s.approval||open>0||leadClaims;$("export-md").disabled=!s.approval||open>0||leadClaims;
  const sources=$("source-list"); sources.replaceChildren();
  for(const x of s.sources){const d=el("details");d.id="source-details-"+x.id;d.dataset.sourceId=x.id;const summary=el("summary",x.id+" / "+x.title);summary.id="source-summary-"+x.id;d.append(summary);d.append(el("p",x.text));const channel=sourceChannel(x.url),badge=el("span",channelLabel[channel],"channel-label "+channel);d.dataset.channel=channel;d.append(badge);if(x.url){const a=el("a",x.url);a.id="source-link-"+x.id;a.href=x.url;a.rel="noopener noreferrer";a.target="_blank";d.append(a)} sources.append(d);}
  if(!s.sources.length)sources.append(el("p","No sources yet. Add a source excerpt or load the clearly labelled sample.","muted"));
  fillSources($("claim-source"),s.sources.filter(sourceCanLink));fillSources($("issue-source"),s.sources,true);syncIssueForm();
  const claims=$("claim-list");claims.replaceChildren();
  for(const [i,c] of s.claims.entries()){const d=el("article",undefined,"claim");d.append(el("span",c.sourceId+" / EVIDENCE LINK","eyebrow"),el("h3",c.claim),el("blockquote",c.quote));let b=el("button","Remove");b.type="button";b.id="remove-claim-"+i;b.setAttribute("aria-label","Remove claim: "+c.claim+" ["+c.sourceId+"]");b.addEventListener("click",()=>{const wasFocused=document.activeElement===b;const r=workspace.removeClaim(i);refresh();if(r.ok&&wasFocused)focusTarget(workspace.state.claims.length?"remove-claim-"+Math.min(i,workspace.state.claims.length-1):"claim-heading")});d.append(b);claims.append(d)}
  if(!s.claims.length)claims.append(el("p","No linked claims yet. An exact source quotation is required.","muted"));
  const brief=$("brief-preview");brief.replaceChildren(el("h3",s.topic||"Untitled investigation"),el("p",s.approval?"Reviewed in this browser; not publicly published.":"Working draft — human review pending.","muted"));
  for(const c of s.claims)brief.append(el("p",c.claim+" ["+c.sourceId+"]"));
  if(s.claims.length){brief.append(el("h3","Sources"));const list=el("ul");for(const id of new Set(s.claims.map(x=>x.sourceId))){const source=s.sources.find(x=>x.id===id);const li=el("li",id+" — "+source.title);if(source.url){const a=el("a"," · Original source");a.href=source.url;a.target="_blank";a.rel="noopener noreferrer";li.append(a)}list.append(li)}brief.append(list)}
  renderIssues(s);renderArchive();restoreEditorUI(saved);
  if(leadClaims)brief.append(el("p","Community-lead claims must be removed and replaced with independently corroborated evidence before approval.","caution"));
  if(open)brief.append(el("p",`${open} unresolved review ${open===1?"issue blocks":"issues block"} this draft from release.`,"caution"));
  updateGuideStatus(s);
}
function show(result){notify(result.ok?"Saved in this browser.":result.reason,result.ok?"success":"error");if(result.ok)refresh()}
document.addEventListener("DOMContentLoaded",()=>{
  // Update the filed-record status when the user types or clears local fields,
  // without copying the unsubmitted text into the guide or changing the desk.
  document.addEventListener("input",()=>{updateGuideStatus();clearGuideFeedback()});
  document.addEventListener("change",()=>{updateGuideStatus();clearGuideFeedback()});
  document.addEventListener("reset",()=>queueMicrotask(()=>updateGuideStatus()));

  $("topic-form").addEventListener("submit",e=>{e.preventDefault();show(workspace.setTopic($("topic").value))});
  const syncSourceHint=()=>{
    const url=$("source-url").value.trim(),kind=sourceChannel(url),target=$("source-url-hint");
    target.textContent=!url?"Prefer the original dated page. Domain hints are not identity or fact verification.":kind==="lead"?"Community lead: you can file it for investigation, but it cannot be linked as factual evidence.":channelLabel[kind]+" · This domain hint does not verify the content.";
    target.dataset.channel=kind;
  };
  $("source-url").addEventListener("input",syncSourceHint);
  $("source-form").addEventListener("submit",e=>{e.preventDefault();const r=workspace.addSource({title:$("source-title").value,url:$("source-url").value,text:$("source-text").value});show(r);if(r.ok){e.target.reset();syncSourceHint()}});
  $("claim-form").addEventListener("submit",e=>{e.preventDefault();const r=workspace.addClaim({claim:$("claim-text").value,sourceId:$("claim-source").value,quote:$("quote-text").value});show(r);if(r.ok)e.target.reset()});
  $("issue-form")?.addEventListener("submit",e=>{e.preventDefault();const r=workspace.addIssue({kind:$("issue-kind").value,description:$("issue-description").value,sourceId:$("issue-source").value,quote:$("issue-quote").value});show(r);if(r.ok){e.target.reset();syncIssueForm()}});
  $("issue-kind")?.addEventListener("change",syncIssueForm);$("issue-source")?.addEventListener("change",syncIssueForm);$("issue-quote")?.addEventListener("input",syncIssueForm);
  $("archive-query")?.addEventListener("input",renderArchive);
  $("guided-review-start")?.addEventListener("click",()=>{const r=runFixtureStart(workspace,startGuidedReview,"starting the challenge");if(!r.ok){$("guided-review-status").textContent=r.reason;return}refresh();notify("Fictional review challenge loaded. The release is blocked until you resolve the recorded review issue.","success");jumpTo("claim-ledger","claim-heading")});
  $("sample").addEventListener("click",()=>{const r=runFixtureStart(workspace,startFictionalSample,"loading the sample");if(!r.ok){notify(r.reason,"error");return}refresh();notify("Loaded fictional sources and evidence links. Review them before approval.");});
  function loadHistoricalExercise(){
    const reportBlocked=reason=>{notify(reason,"error");if($("historical-review-status"))$("historical-review-status").textContent=reason};
    const r=runFixtureStart(workspace,startHistoricalReview,"starting the historical exercise");
    if(!r.ok){reportBlocked(r.reason);return}
    refresh();
    notify("Historical Artemis I exercise loaded from dated NASA excerpts. No model ran. Inspect S1–S3, then resolve the two proposed-angle review issues yourself.","success");
    jumpTo("source-book","source-heading");
    const firstSource=$("source-list")?.querySelector("details");if(firstSource)firstSource.open=true;
    $("source-heading")?.focus({preventScroll:true});
  }
  $("historical-review-start")?.addEventListener("click",loadHistoricalExercise);
  $("real-case").addEventListener("click",loadHistoricalExercise);
  $("approve").addEventListener("click",()=>{show(workspace.approve(workspace.state.version))});
  bindCaseArchive({workspace,refresh,notify,currentKey:key});
  $("export").addEventListener("click",async()=>{
    if(exportInProgress)return;
    exportInProgress=true;$("export").disabled=true;notify("Preparing the edition SHA-256 checksum locally…");
    try {
      const prepared=await prepareReviewedExport(workspace);
      if(!prepared.ok){notify(prepared.reason,"error");return}
      const r=prepared.commit();if(!r.ok){notify(r.reason,"error");return}
      const url=URL.createObjectURL(new Blob([JSON.stringify(r.envelope,null,2)],{type:"application/json"}));
      const a=el("a");a.href=url;a.download="reviewed-edition.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      notify("Reviewed local edition exported with SHA-256. Integrity only; not a signature or publication.","success");
    } catch {notify("The reviewed edition could not be downloaded.","error")}
    finally {exportInProgress=false;refresh()}
  });
  $("export-md").addEventListener("click",()=>{const r=workspace.exportEdition();if(!r.ok){notify(r.reason);return}const ed=r.edition;const plain=x=>String(x).replace(/[&<>]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;"})[m]).replace(/[\\`*_{}\[\]()#+.!|~-]/g,m=>"\\"+m);const md="# "+plain(ed.topic)+"\n\nReviewed locally; not published. Exact citation checks do not prove truth.\n\n"+ed.claims.map(c=>"- "+plain(c.claim)+" ["+c.sourceId+"]\n  > "+plain(c.quote).replace(/\n/g,"\n  > ")).join("\n\n")+"\n\n## Sources\n"+ed.sources.map(s=>"- "+s.id+": "+plain(s.title)+" "+plain(s.url)).join("\n")+"\n\n## Review record\n"+ed.issues.map(i=>"- "+i.id+" ("+i.kind+"): "+plain(i.description)+(i.sourceId?" ["+i.sourceId+"] — "+plain(i.quote):"")+"\n  Resolution: "+plain(i.resolution)+" (REV "+i.resolvedVersion+")"+(i.adjudication?"\n  Human judgment: "+i.adjudication.verdict+i.adjudication.evidence.map(e=>"\n  Evidence ["+e.sourceId+"]: "+plain(e.quote)).join(""):"\n  Legacy resolution; no structured verdict recorded.")).join("\n");const url=URL.createObjectURL(new Blob([md],{type:"text/markdown"}));const a=el("a");a.href=url;a.download="reviewed-brief.md";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);refresh();notify("Reviewed brief exported locally, not published.");});
  refresh();
})
