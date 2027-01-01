// Local-only evidence package verification. No network requests, uploads,
// persistence, executable document parsing or HTML interpolation.
import { verifyEditionEnvelope } from "./edition-integrity.mjs";
import { PUBLIC_RECEIPT_SCHEMA, verifyPublicReceipt } from "./public-receipt.mjs";
export const MAX_FILE_BYTES=256*1024;
const SCOPE="structure-and-integrity-only";
const fail=reason=>({ok:false,reason,scope:SCOPE,authenticated:false});
const validDigest=value=>typeof value==="string"&&/^[a-f0-9]{64}$/i.test(value);
const defaultVerify=envelope=>envelope?.integrity?.schema===PUBLIC_RECEIPT_SCHEMA?verifyPublicReceipt(envelope):verifyEditionEnvelope(envelope);

// JSON.parse silently accepts duplicate object keys. Reject that ambiguity before
// verification, including escaped spellings of the same key. This scanner only
// checks structure, key uniqueness and depth; JSON.parse remains the JSON parser.
function rejectAmbiguousJSON(text){
  let pos=0;
  const whitespace=()=>{while(pos<text.length&&/^[\x20\t\r\n]$/.test(text[pos]))pos++};
  const fail=()=>{throw Error("Ambiguous or invalid JSON")};
  function string(){
    if(text[pos]!=='"')fail();
    const start=pos++;
    while(pos<text.length){
      if(text[pos]==='\\'){pos+=2;continue;}
      if(text[pos++]==='"')return JSON.parse(text.slice(start,pos));
    }
    fail();
  }
  function value(depth){
    if(depth>20)fail();
    whitespace();
    if(text[pos]==='{'){
      pos++;whitespace();const keys=new Set();
      if(text[pos]==='}'){pos++;return;}
      for(;;){
        whitespace();const key=string();
        if(keys.has(key))fail();keys.add(key);
        whitespace();if(text[pos++]!==':')fail();
        value(depth+1);whitespace();const end=text[pos++];
        if(end==='}')return;if(end!==',')fail();
      }
    }
    if(text[pos]==='['){
      pos++;whitespace();if(text[pos]===']'){pos++;return;}
      for(;;){
        value(depth+1);whitespace();const end=text[pos++];
        if(end===']')return;if(end!==',')fail();
      }
    }
    if(text[pos]==='"'){string();return;}
    const start=pos;
    while(pos<text.length&&!/[\x20\t\r\n,}\]]/.test(text[pos]))pos++;
    if(pos===start)fail();
  }
  value(0);whitespace();if(pos!==text.length)fail();
}
/** Read exactly one bounded local Blob and verify its parsed JSON envelope. */
export async function verifyEditionFile(file,{verify=defaultVerify}={}){
  if(!file||typeof file.arrayBuffer!=="function"||!Number.isSafeInteger(file.size)||file.size<=0)return fail("Choose a nonempty JSON evidence package.");
  if(file.size>MAX_FILE_BYTES)return fail("File exceeds the 256 KiB file limit. No contents were read.");
  let buffer;
  try {buffer=await file.arrayBuffer();}
  catch{return fail("This file could not be read locally.")}
  if(!(buffer instanceof ArrayBuffer)||buffer.byteLength!==file.size||buffer.byteLength>MAX_FILE_BYTES)return fail("Unexpected local file size.");
  let envelope;
  try{
    const text=new TextDecoder("utf-8",{fatal:true}).decode(buffer);
    rejectAmbiguousJSON(text);
    envelope=JSON.parse(text,(key,value)=>{
      if(key==="__proto__"||key==="prototype"||key==="constructor")throw new Error("Unsafe key");
      return value;
    });
  }catch{return fail("File is not a supported UTF-8 JSON evidence package.")}
  if(!envelope||typeof envelope!=="object"||Array.isArray(envelope))return fail("A JSON evidence envelope object is required.");
  try{
    const result=await verify(envelope);
    if(result?.ok===true&&result.scope===SCOPE&&result.authenticated===false&&validDigest(result.digest)){
      const checked={ok:true,digest:result.digest.toLowerCase(),scope:SCOPE,authenticated:false};
      if(result.kind==="public-receipt"&&Number.isInteger(result.sourceCount)&&result.sourceCount>=1&&result.sourceCount<=20&&Number.isInteger(result.claimCount)&&result.claimCount>=1&&result.claimCount<=40){return {...checked,kind:result.kind,sourceCount:result.sourceCount,claimCount:result.claimCount}}
      return checked;
    }
    if(result?.ok===false&&typeof result.reason==="string"){
      // The reason is always displayed as text, never interpreted as markup.
      return fail(result.reason.slice(0,320));
    }
    return fail("The verifier did not return the expected structure-and-integrity result.");
  }catch{return fail("Verification could not complete. No valid integrity result was obtained.")}
}

if(typeof document!=="undefined"){
  const choose=document.getElementById("package-file");
  const status=document.getElementById("package-status");
  const receipt=document.getElementById("package-receipt");
  const digest=document.getElementById("package-digest");
  const kind=document.getElementById("package-kind");
  const observation=document.getElementById("package-observation");
  let generation=0;
  choose.addEventListener("change",async()=>{
    const current=++generation;
    const file=choose.files?.[0];
    // Do not retain the file selection; the same file can be checked again.
    choose.value="";
    receipt.hidden=true;
    digest.textContent="";
    observation.hidden=true;
    observation.textContent="";
    status.dataset.state="";
    if(!file){status.textContent="No file selected.";return;}
    status.textContent="Checking locally…";
    const result=await verifyEditionFile(file);
    if(current!==generation)return;
    if(result.ok){
      status.dataset.state="pass";
      const isPublic=result.kind==="public-receipt";
      status.textContent=isPublic?"Public receipt structure and SHA-256 integrity match.":"Structure and SHA-256 integrity match.";
      kind.textContent=isPublic?"PUBLIC READ RECEIPT":"LOCAL CHECK RECEIPT";
      if(isPublic){observation.textContent=`Recorded public packet: ${result.sourceCount} source excerpts and ${result.claimCount} exact quote links. A file cannot attest that the read occurred.`;observation.hidden=false;}
      digest.textContent=result.digest;
      receipt.hidden=false;
    }else{
      status.dataset.state="fail";
      status.textContent="Not verified: "+result.reason;
    }
  });
}
