import { restoreLocalState } from "./core.mjs";

export const CASE_ARCHIVE_KEY="verifiable-newsroom-cases-v1";
export const MAX_CASE_SNAPSHOTS=12;
export const MAX_CASE_ARCHIVE_BYTES=512*1024;
const bytes=value=>new TextEncoder().encode(value).length;
const failure=reason=>({ok:false,reason});
const keyPattern=/^C[0-9]{17}-[0-9]{1,2}$/;
const normalize=raw=>{try{return restoreLocalState(raw)}catch{return null}};
const hasCase=state=>Boolean(state.version||state.topic.trim()||state.sources.length||state.claims.length||state.issues.length||state.events.length);
const validTime=time=>{if(typeof time!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(time))return false;try{return new Date(time).toISOString()===time}catch{return false}};
const toJson=state=>JSON.stringify(state);
const equal=(a,b)=>toJson(a)===toJson(b);
const summarize=record=>({id:record.id,savedAt:record.savedAt,title:record.state.topic||"Untitled investigation",version:record.state.version,sources:record.state.sources.length,claims:record.state.claims.length,issues:record.state.issues.length,openIssues:record.state.issues.filter(i=>i.status==="open").length});

/**
 * User-only local case snapshots. No fetch, model context, or bridge integration.
 * Reads only the dedicated key and stores only the fields accepted by core's
 * restoreLocalState (which always clears authority to approve/export).
 * No silent eviction or recovery overwrite when storage is full or corrupt.
 */
export class CaseArchive {
  constructor(storage,{key=CASE_ARCHIVE_KEY,now=()=>new Date().toISOString()}={}){this.storage=storage;this.key=key;this.now=now;}
  read(){
    try {
      const raw=this.storage.getItem(this.key);
      if(raw===null)return {ok:true,raw,snapshots:[]};
      if(typeof raw!=="string"||bytes(raw)>MAX_CASE_ARCHIVE_BYTES)return failure("Local case archive exceeds its size limit. No records were changed.");
      const parsed=JSON.parse(raw);
      if(!parsed||parsed.schema!==1||!Array.isArray(parsed.snapshots)||parsed.snapshots.length>MAX_CASE_SNAPSHOTS)return failure("Local case archive is unreadable. No records were changed.");
      const ids=new Set(),snapshots=[];
      for(const item of parsed.snapshots){
        if(!item||typeof item.id!=="string"||!keyPattern.test(item.id)||ids.has(item.id)||!validTime(item.savedAt))return failure("A local snapshot has invalid metadata. No records were changed.");
        const state=normalize(item.state);
        if(!state||!hasCase(state))return failure("A local snapshot failed core validation. No records were changed.");
        ids.add(item.id);snapshots.push({id:item.id,savedAt:item.savedAt,state});
      }
      return {ok:true,raw,snapshots};
    }catch{return failure("Local case archive could not be read. Browser storage may be unavailable or damaged. No records were changed.")}
  }
  write(previous,snapshots){
    const data=toJson({schema:1,snapshots});
    if(snapshots.length>MAX_CASE_SNAPSHOTS||bytes(data)>MAX_CASE_ARCHIVE_BYTES)return failure("Archive is full (12 snapshots / 512 KiB). Remove a no-longer-needed snapshot before saving. No records were changed.");
    try {
      if(this.storage.getItem(this.key)!==previous)return failure("The archive changed in another tab. Refresh the archive before trying again.");
      this.storage.setItem(this.key,data);
      if(this.storage.getItem(this.key)!==data)return failure("Could not confirm the archive save. Check the saved cases before continuing.");
      return {ok:true};
    }catch{return failure("Could not save the local archive. Browser storage may be full or unavailable. Your working case was not replaced.")}
  }
  list(query=""){
    const result=this.read();if(!result.ok)return result;
    const terms=String(query).trim().toLowerCase().split(/\s+/).filter(Boolean);
    const records=result.snapshots.map(summarize).reverse().filter(record=>terms.every(term=>(record.title+" "+record.savedAt+" "+record.savedAt.slice(0,16).replace("T"," ")+" UTC").toLowerCase().includes(term)));
    return {ok:true,total:result.snapshots.length,records};
  }
  get(id){
    const result=this.read();if(!result.ok)return result;
    const record=result.snapshots.find(item=>item.id===id);
    return record?{ok:true,record}:{...failure("That local snapshot is no longer available.")};
  }
  capture(raw,{allowEmpty=false}={}){
    const state=normalize(raw);
    if(!state)return failure("The working case failed core validation. It was not archived or replaced.");
    if(!hasCase(state))return allowEmpty?{ok:true,empty:true}:failure("File a case title, source or claim before saving a snapshot.");
    const current=this.read();if(!current.ok)return current;
    // Approval is null in the normalized state. The historical approval event,
    // if present, remains as an audit entry; it never grants export permission.
    const existing=current.snapshots.find(record=>equal(record.state,state));
    if(existing)return {ok:true,existing:true,record:summarize(existing)};
    const savedAt=this.now();if(!validTime(savedAt))return failure("Could not establish a valid local snapshot time.");
    let suffix=0,id;
    do{id="C"+savedAt.replace(/\D/g,"")+"-"+suffix++}while(current.snapshots.some(item=>item.id===id));
    const record={id,savedAt,state};
    const written=this.write(current.raw,[...current.snapshots,record]);if(!written.ok)return written;
    return {ok:true,existing:false,record:summarize(record)};
  }
  remove(id){
    const current=this.read();if(!current.ok)return current;
    if(!current.snapshots.some(record=>record.id===id))return failure("That local snapshot is no longer available.");
    return this.write(current.raw,current.snapshots.filter(record=>record.id!==id));
  }
}

/**
 * Save-before-switch with the same current-workspace storage key already used
 * by the desk. The caller has obtained explicit HUMAN confirmation and checked
 * draft input/agent state. Only adopt the replacement after writing and reading
 * it back successfully; the prior filed work is always retained in an archive.
 */
export function switchWorkingCase({archive,storage,currentKey,desk,nextState}){
  const next=normalize(nextState);
  if(!next)return failure("The selected case failed core validation. The working case was not replaced.");
  const saved=archive.capture(desk.getState(),{allowEmpty:true});
  if(!saved.ok)return saved;
  try{
    const data=toJson(next);
    storage.setItem(currentKey,data);
    if(storage.getItem(currentKey)!==data)return failure("Could not confirm the replacement. The previous case remains saved in the local archive.");
  }catch{return failure("Could not write the replacement to browser storage. The prior case is not replaced.")}
  desk.state=next;
  return {ok:true,saved};
}
