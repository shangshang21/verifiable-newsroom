// Keyless deterministic reader. Uses the official MessageChannel transport;
// not a simulated or inferred agent answer.
import { ActionBridgeClient } from "./runtime/action-transport.js";
import { NEWSROOM_BRIDGE, NEWSROOM_URL } from "./peer-config.js";

import { createPublicReceipt, quoteContext, validatePublicPacket } from "./public-receipt.mjs";
export { validatePublicPacket };

export async function readPublicEdition({consent,clientFactory=()=>new ActionBridgeClient(NEWSROOM_BRIDGE,"The Verifiable Newsroom"),requestId=()=>crypto.randomUUID()}={}){
  if(consent!==true) return {status:"declined"};
  const client=clientFactory();
  try {
    await client.connect();
    const catalog=await client.request("catalog");
    if(!Array.isArray(catalog)||catalog.length!==1||catalog[0].name!=="read_public_edition"||catalog[0].effect!=="read"||catalog[0].availability!=="bridge"||Object.keys(catalog[0].inputSchema?.properties||{}).length!==0||
      catalog[0].slyData?.reads?.length||catalog[0].slyData?.writes?.length) throw new Error("Unexpected peer action scope.");
    const packet=await client.request("execute",{name:"read_public_edition",args:{},requestId:requestId(),slyData:{}});
    return {status:"received",packet:validatePublicPacket(packet),origin:new URL(NEWSROOM_URL).origin};
  } finally { client.dispose(); }
}

if (typeof document!=="undefined") {
const button=document.getElementById("read-edition");
const dialog=document.getElementById("read-consent");
const status=document.getElementById("read-status");
const result=document.getElementById("read-result");
const confirm=document.getElementById("read-confirm");
const cancel=document.getElementById("read-cancel");
function append(tag,value,root=result,className=""){const el=document.createElement(tag);if(className)el.className=className;el.textContent=value;root.append(el);return el}
function reset(){result.replaceChildren();status.dataset.state="";}
function declined(){reset();status.textContent="Declined. No peer contact was made.";}
function downloadReceipt(receipt){
  const href=URL.createObjectURL(new Blob([JSON.stringify(receipt,null,2)+"\n"],{type:"application/json"}));
  const link=document.createElement("a");link.href=href;link.download="public-wire-receipt.json";document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(href),1000);
}
function renderPacket(packet,origin){
  append("span","RECEIVED PUBLIC PACKET",result,"label wire-result-kicker");
  append("h3",packet.title);
  append("p",packet.label,result,"wire-fiction");
  append("p",packet.note);
  const summary=append("div","",result,"wire-summary");
  append("span",`${packet.sources.length} source excerpts`,summary);
  append("span",`${packet.claims.length} exact quote links`,summary);
  append("p","Received from "+origin,result,"receipt-origin");
  append("h4","Evidence-linked claims");
  const sources=new Map(packet.sources.map(source=>[source.id,source]));
  for(const claim of packet.claims){
    const detail=append("details","",result,"claim-fold");
    append("summary",claim.claim,detail);
    const source=sources.get(claim.sourceId);
    append("p",source.id+" · "+source.title+" · EXACT QUOTE PRESENT",detail,"label");
    const context=quoteContext(source.text,claim.quote);
    const quoteBlock=append("blockquote","",detail,"quote-context");
    quoteBlock.append(document.createTextNode(context.before));
    append("mark",context.match,quoteBlock);
    quoteBlock.append(document.createTextNode(context.after));
    append("p","Highlighted words are in the received source. A matching quote does not prove the claim or its interpretation.",detail,"claim-limit");
  }
  const sourceFold=append("details","",result,"source-fold");
  append("summary",`Read all ${packet.sources.length} source excerpts`,sourceFold);
  for(const source of packet.sources){
    append("h4",source.id+" · "+source.title,sourceFold);
    const count=packet.claims.filter(c=>c.sourceId===source.id).length;
    append("span",count?`${count} linked claim${count===1?"":"s"}`:"No linked claim in this packet",sourceFold,"label");
    append("blockquote",source.text,sourceFold);
  }
  return append("section","",result,"wire-receipt");
}
async function renderReceipt(packet,origin,receiptPanel){
  append("div","LOCAL VERIFICATION RECEIPT",receiptPanel,"label");
  append("p","Preparing local SHA-256…",receiptPanel,"receipt-progress");
  const progress=receiptPanel.lastElementChild;
  try{
    const receipt=await createPublicReceipt({packet,origin});
    progress.textContent="Structure checked · exact quotations located · SHA-256 calculated locally.";
    append("code",receipt.integrity.digest,receiptPanel,"receipt-digest");
    append("p","This download records the public packet and requested action, not authenticated publisher identity, factual truth, or proof the read took place. Anyone can edit and rehash a receipt.",receiptPanel,"receipt-limit");
    const save=append("button","Download public receipt JSON",receiptPanel,"ink");save.type="button";
    save.addEventListener("click",()=>downloadReceipt(receipt));
    const check=append("a","Check a receipt locally ↗",receiptPanel,"text-link receipt-check-link");check.href="#package-check";
  }catch{progress.textContent="Public packet is readable, but a local integrity receipt could not be created. No file is offered.";}
}
button.addEventListener("click",()=>{reset();status.textContent="Awaiting your decision.";dialog.showModal();});
dialog.addEventListener("cancel",e=>{e.preventDefault();dialog.close();declined()});
cancel.addEventListener("click",()=>{dialog.close();declined()});
confirm.addEventListener("click",async()=>{
  dialog.close();button.disabled=true;reset();status.textContent="Reading the public packet…";
  try{
    const {packet,origin}=await readPublicEdition({consent:true});
    status.textContent="Received · one public read · "+origin;
    status.dataset.state="pass";
    const receiptPanel=renderPacket(packet,origin);
    await renderReceipt(packet,origin,receiptPanel);
  }catch(error){
    reset();status.dataset.state="fail";status.textContent="No verified packet received: "+String(error?.message||error).slice(0,300);
  }finally{button.disabled=false}
});
}
