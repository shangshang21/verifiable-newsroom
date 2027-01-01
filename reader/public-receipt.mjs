/** Portable client-generated receipt for an already received, synthetic public wire.
 * The digest checks only the recorded plain JSON values. No signatures, identities,
 * factual truth, event attestation, or provenance of a file are established.
 */
import { canonicalJSON, INTEGRITY_SCOPE, MAX_EDITION_BYTES } from "./edition-integrity.mjs";
export const PUBLIC_RECEIPT_SCHEMA="verifiable-newsroom.public-read-receipt.v1";
const PUBLIC_LABEL="Illustrative synthetic case · not real reporting";
const ACTION="read_public_edition";
const text=(value,max)=>typeof value==="string"&&value.trim().length>0&&value.length<=max;
const exactKeys=(value,keys)=>{
  if(!value||typeof value!=="object"||Array.isArray(value)||Object.getPrototypeOf(value)!==Object.prototype)return false;
  const descriptors=Object.getOwnPropertyDescriptors(value);
  return Reflect.ownKeys(descriptors).length===keys.length&&keys.every(key=>Object.hasOwn(descriptors,key)&&descriptors[key].enumerable&&Object.hasOwn(descriptors[key],"value"));
};
const validDigest=digest=>typeof digest==="string"&&/^[a-f0-9]{64}$/.test(digest);
const plainArray=(value,min,max)=>Array.isArray(value)&&Object.getPrototypeOf(value)===Array.prototype&&value.length>=min&&value.length<=max&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,i)=>Object.hasOwn(value,i)).every(Boolean);
const canonicalBytes=value=>new TextEncoder().encode(canonicalJSON(value));
const bad=reason=>({ok:false,reason,scope:INTEGRITY_SCOPE,authenticated:false});
function exactOrigin(value){
  if(typeof value!=="string"||value.length>300)return false;
  try {
    const url=new URL(value);
    return value===url.origin&&(["https:"].includes(url.protocol)||url.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(url.hostname));
  } catch{return false}
}
export function validatePublicPacket(packet){
  if(!exactKeys(packet,["title","label","note","sources","claims"])) throw Error("Unexpected public packet field.");
  if(!text(packet.title,200)||packet.label!==PUBLIC_LABEL||!text(packet.note,1000)||!plainArray(packet.sources,1,20)||!plainArray(packet.claims,1,40))throw Error("Invalid or non-fictional public packet.");
  const sources=new Map();
  for(const source of packet.sources){
    if(!exactKeys(source,["id","title","url","text"])||typeof source.id!=="string"||!/^S[1-9][0-9]{0,6}$/.test(source.id)||!text(source.title,200)||!text(source.text,4000)||source.url!==""||sources.has(source.id))throw Error("Invalid public source.");
    sources.set(source.id,source.text);
  }
  const links=new Set();
  for(const claim of packet.claims){
    if(!exactKeys(claim,["claim","sourceId","quote","status"])||!text(claim.claim,400)||!text(claim.quote,1000)||claim.status!=="evidence-linked"||!sources.get(claim.sourceId)?.includes(claim.quote))throw Error("Invalid evidence link.");
    const key=canonicalJSON([claim.claim,claim.sourceId,claim.quote]);
    if(links.has(key))throw Error("Duplicated evidence link.");
    links.add(key);
  }
  if(canonicalBytes(packet).length>MAX_EDITION_BYTES)throw Error("Public packet exceeds receipt size limit.");
  return packet;
}
export function quoteContext(sourceText,quote){
  if(!text(sourceText,4000)||!text(quote,1000))throw Error("Invalid quote context.");
  const start=sourceText.indexOf(quote);
  if(start===-1)throw Error("Quote not present in source.");
  return {before:sourceText.slice(0,start),match:quote,after:sourceText.slice(start+quote.length)};
}
function validateReceiptPayload(payload){
  if(!exactKeys(payload,["packet","request"]))throw Error("Missing or unexpected public receipt fields.");
  const {packet,request}=payload;
  validatePublicPacket(packet);
  if(!exactKeys(request,["destinationOrigin","action","args"])||!exactOrigin(request.destinationOrigin)||request.action!==ACTION||!exactKeys(request.args,[]))throw Error("Unexpected recorded public action scope.");
  const bytes=canonicalBytes(payload);
  if(bytes.length>MAX_EDITION_BYTES)throw Error("Public receipt exceeds the canonical payload limit.");
  return bytes;
}
async function sha256(bytes){
  if(!globalThis.crypto?.subtle)throw Error("SHA-256 is unavailable in this context. Use HTTPS or localhost.");
  return Array.from(new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256",bytes)),byte=>byte.toString(16).padStart(2,"0")).join("");
}
/** Snapshot the validated packet before the async digest. The exported receipt
 * contains the public response and a recorded action, not a visitor identifier,
 * timestamp, activity log, secret, or durable evidence of a network event.
 */
export async function createPublicReceipt({packet,origin}){
  const payload={packet,request:{destinationOrigin:origin,action:ACTION,args:{}}};
  const bytes=validateReceiptPayload(payload);
  const snapshot=JSON.parse(new TextDecoder().decode(bytes));
  return {...snapshot,integrity:{schema:PUBLIC_RECEIPT_SCHEMA,algorithm:"SHA-256",digest:await sha256(bytes)}};
}
export async function verifyPublicReceipt(envelope){
  try {
    if(!exactKeys(envelope,["packet","request","integrity"]))return bad("Missing or unexpected public receipt fields.");
    const {integrity,...payload}=envelope;
    if(!exactKeys(integrity,["schema","algorithm","digest"])||integrity.schema!==PUBLIC_RECEIPT_SCHEMA||integrity.algorithm!=="SHA-256"||!validDigest(integrity.digest))return bad("Malformed public receipt integrity record.");
    const bytes=validateReceiptPayload(payload);
    const digest=await sha256(bytes);
    if(digest!==integrity.digest)return bad("SHA-256 mismatch: the recorded public receipt values differ from the stated digest.");
    return {ok:true,digest,kind:"public-receipt",scope:INTEGRITY_SCOPE,authenticated:false,sourceCount:payload.packet.sources.length,claimCount:payload.packet.claims.length};
  }catch(error){return bad(String(error?.message||"Public receipt could not be verified.").slice(0,320))}
}
