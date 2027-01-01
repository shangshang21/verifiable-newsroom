import {validAdjudication} from "./edition-integrity.mjs";
export const PUBLIC_EDITION = Object.freeze({
  title: "The fictional Riverside Library pilot",
  label: "Illustrative synthetic case · not real reporting",
  note: "These independently authored fictional source excerpts illustrate evidence linking. No claim concerns a real institution.",
  sources: [
    {id:"S1", title:"Library board meeting (fictional)", url:"", text:"The Riverside Library board approved a six-week evening-hours pilot. The pilot begins on 6 January. The board did not approve a permanent change."},
    {id:"S2", title:"Staff announcement (fictional)", url:"", text:"The library will stay open until 20:00 on Tuesdays and Thursdays during the six-week pilot. Regular hours apply on other days."},
    {id:"S3", title:"Budget memo (fictional)", url:"", text:"The pilot has a spending ceiling of 2,400 fictional currency units. Actual spending and attendance will be reviewed after the pilot."}
  ],
  claims: [
    {claim:"The board approved a six-week trial, not a permanent change.",sourceId:"S1",quote:"The Riverside Library board approved a six-week evening-hours pilot. The pilot begins on 6 January. The board did not approve a permanent change.",status:"evidence-linked"},
    {claim:"Tuesday and Thursday closing time is 20:00 during the trial.",sourceId:"S2",quote:"The library will stay open until 20:00 on Tuesdays and Thursdays during the six-week pilot.",status:"evidence-linked"}
  ]
});
const clone=v=>structuredClone(v);
const str=(v,max)=>typeof v==="string"&&v.trim().length>0&&v.length<=max;
const fail=reason=>({ok:false,reason});
const safeURL=u=>{if(u==="")return true;if(typeof u!=="string"||u.length>2048)return false;try{const v=new URL(u);return ["https:","http:"].includes(v.protocol)&&!v.username&&!v.password}catch{return false}};
// A domain hint is not proof of authorship, identity, or truth. Only known community
// hosts are restricted as tips; a user can still file the lead and an open review issue.
export const sourceChannel=url=>{
  if(!url)return "unclassified";
  let host;
  try{host=new URL(url).hostname.toLowerCase().replace(/\.$/,"")}catch{return "unclassified"}
  const on=domain=>host===domain||host.endsWith("."+domain);
  if(["reddit.com","redd.it","redditmedia.com"].some(on))return "lead";
  if(["gov.uk","nasa.gov","bls.gov","sec.gov","ons.gov.uk"].some(on))return "primary";
  if(["reuters.com","apnews.com"].some(on))return "reporting";
  return "unclassified";
};
export const sourceCanLink=source=>sourceChannel(source?.url)!=="lead";
export const hasLeadClaims=state=>state.claims.some(c=>!sourceCanLink(state.sources.find(s=>s.id===c.sourceId)));
const wireBytes=v=>new TextEncoder().encode(JSON.stringify(v)).length;
// Reserve worst-case JSON-escaped bytes for each human resolution, so an open issue
// cannot exhaust the remaining case capacity and prevent its own resolution.
const fitsCase=state=>wireBytes({...state,events:[],approval:null})+3200*state.issues.filter(x=>x.status==="open").length<=51000;
const trimEvents=state=>{
  state.events=state.events.slice(-200);
  while(state.events.length>1&&wireBytes(state)>62000)state.events.shift();
};
const ISSUE_KINDS=new Set(["contradiction","needs-verification"]);
const issueLinkValid=(kind,sourceId,quote,sources)=>{
  if(sourceId===""&&quote==="")return kind==="needs-verification";
  return typeof sourceId==="string"&&str(quote,1000)&&sources.some(x=>x.id===sourceId&&x.text.includes(quote));
};
const issueValid=(x,sources,version)=>{
  if(!x||!ISSUE_KINDS.has(x.kind)||!str(x.description,300)||!Number.isInteger(x.createdVersion)||x.createdVersion<1||x.createdVersion>version||x.id!=="I"+x.createdVersion||!issueLinkValid(x.kind,x.sourceId,x.quote,sources))return false;
  if(x.status==="open")return x.resolution===""&&x.resolvedVersion===null&&!Object.hasOwn(x,"adjudication");
  if(Object.hasOwn(x,"adjudication")&&(!validAdjudication(x.adjudication,sources)||!str(x.resolution,300)))return false;
  return x.status==="resolved"&&str(x.resolution,500)&&x.resolution.trim().length>=10&&Number.isInteger(x.resolvedVersion)&&x.resolvedVersion>x.createdVersion&&x.resolvedVersion<=version;
};
export function restoreLocalState(raw){
  if(!raw||typeof raw!=="object"||!Number.isInteger(raw.version)||raw.version<0||raw.version>1000000||
    typeof raw.topic!=="string"||raw.topic.length>180||!Array.isArray(raw.sources)||raw.sources.length>24||
    !Array.isArray(raw.claims)||raw.claims.length>32||!Array.isArray(raw.events)||raw.events.length>1000)return null;
  const issues=raw.issues===undefined?[]:raw.issues; // migrate cycle-01 local data
  if(!Array.isArray(issues)||issues.length>24)return null;
  const ids=new Set();
  if(raw.sources.reduce((n,x)=>n+(typeof x?.text==="string"?x.text.length:1000000),0)>10500)return null;
  for(const s of raw.sources){if(!s||typeof s.id!=="string"||!/^S[1-9][0-9]{0,6}$/.test(s.id)||ids.has(s.id)||!str(s.title,120)||!str(s.text,6000)||!safeURL(s.url))return null;ids.add(s.id)}
  for(const c of raw.claims){if(!c||!str(c.claim,400)||!str(c.quote,1000)||c.status!=="evidence-linked"||!raw.sources.find(s=>s.id===c.sourceId)?.text.includes(c.quote))return null}
  const issueIds=new Set();
  for(const issue of issues){if(!issueValid(issue,raw.sources,raw.version)||issueIds.has(issue.id))return null;issueIds.add(issue.id)}
  const events=raw.events.filter(e=>e&&typeof e.seq==="number"&&Number.isInteger(e.seq)&&e.seq>=0&&e.seq<=raw.version&&str(e.detail,200)&&str(e.action,40)&&str(e.at,60)).slice(-200);
  // Approval is intentionally session-local; localStorage does not establish authorized human identity.
  const restored={version:raw.version,topic:raw.topic,sources:raw.sources.map(({id,title,url,text})=>({id,title,url,text})),claims:raw.claims.map(({claim,sourceId,quote,status})=>({claim,sourceId,quote,status})),issues:issues.map(({id,kind,description,sourceId,quote,status,resolution,createdVersion,resolvedVersion,adjudication})=>({id,kind,description,sourceId,quote,status,resolution,createdVersion,resolvedVersion,...(adjudication?{adjudication:clone(adjudication)}:{})})),events:events.map(({seq,action,detail,at})=>({seq,action,detail,at})),approval:null};
  return new TextEncoder().encode(JSON.stringify(restored)).length<=63500?restored:null;
}
export class Newsroom {
  constructor(initial={}) {
    this.state={version:0,topic:"",sources:[],claims:[],issues:[],events:[],approval:null,...initial};
  }
  getState(){return clone(this.state)}
  record(action,detail){this.state.version++;this.state.approval=null;this.state.events.push({seq:this.state.version,action,detail,at:new Date().toISOString()});trimEvents(this.state);return {ok:true,version:this.state.version}}
  setTopic(topic){if(!str(topic,180))return fail("Enter a topic of 1–180 characters.");this.state.topic=topic.trim();return this.record("topic",("Topic updated — "+this.state.topic).slice(0,200))}
  addSource(input) {
    if(!input||typeof input!=="object"||Array.isArray(input))return fail("Invalid source.");const {title,url="",text}=input;
    if(!str(title,120)||!str(text,6000)||!safeURL(url))return fail("Provide a title, a 1–6000 character excerpt and an optional HTTP(S) URL.");
    if(this.state.sources.reduce((n,s)=>n+s.text.length,0)+text.trim().length>10500)return fail("Source excerpts exceed the local case limit of 10,500 characters; split the investigation.");
    if(this.state.sources.length>=24)return fail("24 sources maximum per local case.");
    const id="S"+(this.state.sources.reduce((n,s)=>Math.max(n,Number(s.id.slice(1))||0),0)+1);
    const source={id,title:title.trim(),url,text:text.trim()};if(!fitsCase({...this.state,sources:[...this.state.sources,source]}))return fail("The case is too large for reliable agent tool responses. Start a second investigation.");this.state.sources.push(source);return {...this.record("source",(id+" added — "+source.title).slice(0,200)),id}
  }
  addClaim(input){
    if(!input||typeof input!=="object"||Array.isArray(input))return fail("Invalid claim.");const {claim,sourceId,quote}=input;
    if(!str(claim,400)||!str(quote,1000))return fail("Provide a claim and exact supporting quotation.");
    if(this.state.claims.length>=32)return fail("32 claims maximum per local case.");
    const source=this.state.sources.find(x=>x.id===sourceId);
    if(!source||!source.text.includes(quote))return fail("The exact quotation was not found in that source. No claim was recorded.");
    if(!sourceCanLink(source))return fail("Community leads are not eligible evidence. Find and file an independent source before linking this claim.");
    if(this.state.claims.some(c=>c.claim===claim.trim()&&c.sourceId===sourceId&&c.quote===quote))return fail("This evidence link already exists.");
    const draft={claim:claim.trim(),sourceId,quote,status:"evidence-linked"};if(!fitsCase({...this.state,claims:[...this.state.claims,draft]}))return fail("The case is too large for reliable agent tool responses. Start a second investigation.");this.state.claims.push(draft);return this.record("claim",(sourceId+" quote linked — "+draft.claim).slice(0,200))
  }
  removeClaim(index){if(!Number.isInteger(index)||index<0||index>=this.state.claims.length)return fail("Claim not found.");const [removed]=this.state.claims.splice(index,1);return this.record("review",("Claim removed — "+removed.claim).slice(0,200))}
  addIssue(input){
    if(!input||typeof input!=="object"||Array.isArray(input))return fail("Invalid review issue.");
    const {kind,description,sourceId="",quote=""}=input;
    if(!ISSUE_KINDS.has(kind)||!str(description,300))return fail("Choose a review issue and describe the question in 1–300 characters.");
    if(!issueLinkValid(kind,sourceId,quote,this.state.sources))return fail(kind==="contradiction"?"A contradiction requires an exact quotation from an existing source.":"Supply both the source ID and exact quote, or leave both empty.");
    if(this.state.issues.length>=24)return fail("24 review issues maximum per case.");
    if(this.state.issues.some(x=>x.status==="open"&&x.kind===kind&&x.description===description.trim()&&x.sourceId===sourceId&&x.quote===quote))return fail("This review issue is already open.");
    const createdVersion=this.state.version+1,id="I"+createdVersion;
    const issue={id,kind,description:description.trim(),sourceId,quote,status:"open",resolution:"",createdVersion,resolvedVersion:null};
    if(!fitsCase({...this.state,issues:[...this.state.issues,issue]}))return fail("The case is too large for reliable agent tool responses. Start a second investigation.");
    this.state.issues.push(issue);
    return {...this.record("issue",(id+" opened: "+kind+" — "+issue.description).slice(0,200)),id};
  }
  resolveIssue(id,resolution,adjudication){
    const issue=this.state.issues.find(x=>x.id===id&&x.status==="open");
    if(!issue)return fail("Open issue not found.");
    if(!str(resolution,300)||resolution.trim().length<10)return fail("Document your human judgment and any necessary edits in 10–300 characters.");
    if(!validAdjudication(adjudication,this.state.sources))return fail("Choose a verdict and cite exact excerpt(s) from the selected sources (180 characters total). Only Not established can be recorded without a citation.");
    const resolved={...issue,status:"resolved",resolution:resolution.trim(),adjudication:clone(adjudication),resolvedVersion:this.state.version+1};
    if(wireBytes({...this.state,events:[],approval:null,issues:this.state.issues.map(x=>x===issue?resolved:x)})>59000)return fail("This case is too large to record the resolution safely.");
    Object.assign(issue,resolved);return this.record("resolution",(id+" human judgment: "+adjudication.verdict+" — "+resolved.resolution).slice(0,200));
  }
  approve(expectedVersion){
    if(expectedVersion!==this.state.version)return fail("The draft changed. Review again.");
    if(!this.state.topic||!this.state.claims.length)return fail("Add a topic and at least one evidence-linked claim.");
    if(this.state.issues.some(x=>x.status==="open"))return fail("Resolve all open review issues before approving this revision.");
    if(hasLeadClaims(this.state))return fail("Remove claims linked to community leads and link independently corroborated sources before approval.");
    this.state.approval={version:expectedVersion,at:new Date().toISOString()};this.state.events.push({seq:this.state.version,action:"approval",detail:"Human approved this exact revision locally",at:this.state.approval.at});trimEvents(this.state);return {ok:true,approval:clone(this.state.approval)}
  }
  exportEdition(){if(!this.state.approval||this.state.approval.version!==this.state.version||this.state.issues.some(x=>x.status==="open")||hasLeadClaims(this.state))return fail("Human approval is needed for this exact version.");this.state.events.push({seq:this.state.version,action:"export",detail:"Reviewed edition exported locally",at:new Date().toISOString()});trimEvents(this.state);return {ok:true,edition:clone({topic:this.state.topic,claims:this.state.claims,sources:this.state.sources,issues:this.state.issues,approval:this.state.approval})}}
}
