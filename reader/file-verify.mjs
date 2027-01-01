// Local-only evidence package verification. No network requests, uploads,
// persistence, executable document parsing or HTML interpolation.
import { EDITION_SCHEMA, verifyEditionEnvelope } from "./edition-integrity.mjs";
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
export async function verifyEditionFile(file,{verify=defaultVerify,includeEdition=false}={}){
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
      // Display only a successfully validated, actual reviewed edition—not data
      // from a custom/test verifier or a public receipt. Keep legacy return shape.
      if(includeEdition&&verify===defaultVerify&&envelope.integrity?.schema===EDITION_SCHEMA){
        const {topic,claims,sources,issues,approval}=envelope;
        return {...checked,edition:{topic,claims,sources,issues,approval}};
      }
      return checked;
    }
    if(result?.ok===false&&typeof result.reason==="string"){
      // The reason is always displayed as text, never interpreted as markup.
      return fail(result.reason.slice(0,320));
    }
    return fail("The verifier did not return the expected structure-and-integrity result.");
  }catch{return fail("Verification could not complete. No valid integrity result was obtained.")}
}

// Render verified data as inert text only. Source URLs are shown, not visited.
export function renderReviewedEdition(root,edition,doc=document){
  root.replaceChildren();
  const el=(tag,text,cls)=>{const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node};
  const heading=(text)=>root.append(el("h3",text));
  const disclosure=(label)=>{const d=el("details",undefined,"source-fold");d.append(el("summary",label));root.append(d);return d};
  const sources=new Map(edition.sources.map(s=>[s.id,s]));
  function citation(parent,sourceId,quote){
    const src=sources.get(sourceId);if(!src)return;
    parent.append(el("p",sourceId+" / "+src.title,"label"));
    const box=el("blockquote",undefined,"quote-context");
    const at=src.text.indexOf(quote);
    if(at<0){box.textContent=src.text;}
    else{
      box.append(doc.createTextNode(src.text.slice(0,at)));
      box.append(el("mark",quote));
      box.append(doc.createTextNode(src.text.slice(at+quote.length)));
    }
    parent.append(box);
  }
  root.append(el("p","LOCAL REVIEWED EDITION / MANUALLY CHOSEN FILE","label"),
    el("h3",edition.topic),el("p","Recorded local approval: REV "+edition.approval.version+" · "+edition.approval.at),
    el("p","This file records a human decision. A matching digest does not establish truth, publisher identity or that approval actually occurred.","claim-limit"));
  heading("Claims and exact quotation context");
  for(const c of edition.claims){const d=disclosure(c.claim);citation(d,c.sourceId,c.quote);}
  heading("Sources");
  for(const src of edition.sources){const d=disclosure(src.id+" / "+src.title);d.append(el("p",src.url||"No source URL recorded.","receipt-origin"),el("p",src.text));}
  heading("Review record");
  if(!edition.issues.length)root.append(el("p","No review issues were recorded in this edition."));
  const labels={supported:"Supported",contradicted:"Contradicted","not-established":"Not established"};
  for(const issue of edition.issues){
    const d=disclosure(issue.id+" / "+issue.kind+": "+issue.description);
    d.append(el("p","Recorded resolution · REV "+issue.resolvedVersion,"label"),el("p",issue.resolution));
    if(issue.sourceId)citation(d,issue.sourceId,issue.quote);
    if(issue.adjudication){
      d.append(el("p","HUMAN JUDGMENT: "+labels[issue.adjudication.verdict],"label"));
      for(const e of issue.adjudication.evidence)citation(d,e.sourceId,e.quote);
      if(!issue.adjudication.evidence.length)d.append(el("p","No qualifying evidence recorded; human judgment only.","claim-limit"));
    }else d.append(el("p","Legacy resolution: no structured verdict recorded.","claim-limit"));
  }
}

if(typeof document!=="undefined"){
  const choose=document.getElementById("package-file");
  const status=document.getElementById("package-status");
  const receipt=document.getElementById("package-receipt");
  const digest=document.getElementById("package-digest");
  const kind=document.getElementById("package-kind");
  const observation=document.getElementById("package-observation");
  const view=document.getElementById("reviewed-edition");
  const clear=document.getElementById("package-clear");
  let generation=0;
  const reset=()=>{
    receipt.hidden=true;digest.textContent="";observation.hidden=true;observation.textContent="";
    status.dataset.state="";view.hidden=true;view.replaceChildren();clear.hidden=true;
  };
  clear.addEventListener("click",()=>{
    generation++;choose.value="";reset();status.textContent="Local file cleared.";choose.focus();
  });
  choose.addEventListener("change",async()=>{
    const current=++generation;
    const file=choose.files?.[0];
    // Do not retain the file selection; the same file can be checked again.
    choose.value="";
    reset();
    if(!file){status.textContent="No file selected.";return;}
    status.textContent="Checking locally…";clear.hidden=false;
    const result=await verifyEditionFile(file,{includeEdition:true});
    if(current!==generation)return;
    if(result.ok){
      status.dataset.state="pass";
      const isPublic=result.kind==="public-receipt";
      status.textContent=isPublic?"Public receipt structure and SHA-256 integrity match.":"Structure and SHA-256 integrity match.";
      kind.textContent=isPublic?"PUBLIC READ RECEIPT":"LOCAL CHECK RECEIPT";
      if(isPublic){observation.textContent=`Recorded public packet: ${result.sourceCount} source excerpts and ${result.claimCount} exact quote links. A file cannot attest that the read occurred.`;observation.hidden=false;}
      digest.textContent=result.digest;
      receipt.hidden=false;
      if(result.edition){renderReviewedEdition(view,result.edition);view.hidden=false;}
    }else{
      status.dataset.state="fail";
      status.textContent="Not verified: "+result.reason;
    }
  });
}
