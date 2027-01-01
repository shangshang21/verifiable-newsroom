/** Portable reviewed-edition envelope. A checksum is NEVER a signature, identity,
 * verified publication history, or evidence of semantic truth. The digest covers
 * canonical payload values, not raw file bytes or JSON whitespace / key order.
 */
export const EDITION_SCHEMA = "verifiable-newsroom.edition.v1";
export const INTEGRITY_SCOPE = "structure-and-integrity-only";
export const MAX_EDITION_BYTES = 65536;
const PAYLOAD_KEYS = ["topic", "claims", "sources", "issues", "approval"];
const SOURCE_KEYS = ["id", "title", "url", "text"];
const CLAIM_KEYS = ["claim", "sourceId", "quote", "status"];
const ISSUE_KEYS = ["id", "kind", "description", "sourceId", "quote", "status", "resolution", "createdVersion", "resolvedVersion"];
const APPROVAL_KEYS = ["version", "at"];
const INTEGRITY_KEYS = ["schema", "algorithm", "digest"];
const good = extra => ({ok: true, ...extra, scope: INTEGRITY_SCOPE, authenticated: false});
const bad = reason => ({ok: false, reason, scope: INTEGRITY_SCOPE, authenticated: false});
const hasKeys = (obj, keys) => {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
  const proto = Object.getPrototypeOf(obj);
  if (proto !== Object.prototype && proto !== null) return false;
  const descriptors = Object.getOwnPropertyDescriptors(obj);
  const own = Reflect.ownKeys(descriptors);
  return own.length === keys.length && keys.every(key => Object.hasOwn(descriptors,key) && descriptors[key].enumerable && Object.hasOwn(descriptors[key],"value"));
};
function plainArray(v, max, min=0) {
  if (!Array.isArray(v) || Object.getPrototypeOf(v)!==Array.prototype || v.length < min || v.length > max) return false;
  const descriptors=Object.getOwnPropertyDescriptors(v);
  return Reflect.ownKeys(descriptors).length===v.length+1 && Array.from({length:v.length},(_,i)=>String(i)).every(key=>Object.hasOwn(descriptors,key)&&descriptors[key].enumerable&&Object.hasOwn(descriptors[key],"value"));
}
const bounded = (v,max,min=1) => typeof v === "string" && v.length <= max && v.trim().length >= min;
const validVersion = v => Number.isInteger(v) && v >= 1 && v <= 1000000;
const validURL = u => {
  if (u === "") return true;
  if (typeof u !== "string" || u.length > 2048) return false;
  try {const v=new URL(u);return ["https:","http:"].includes(v.protocol)&&!v.username&&!v.password} catch {return false}
};
const validDate = s => typeof s === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString()===s;

/** Canonical JSON: UTF-16 code-unit ordering of object keys; array order retained;
 * ECMAScript JSON string/number encodings; UTF-8 bytes. No Unicode normalization,
 * custom toJSON, getters, sparse arrays, cycles, non-finite numbers or extensions.
 * This is the documented v1 edition profile, not a claim of RFC 8785 compliance.
 */
export function canonicalJSON(value) {
  const seen=new Set();
  const emit=(v,depth)=>{
    if (depth>16) throw Error("Canonical JSON nesting limit exceeded.");
    if (v === null || typeof v === "boolean" || typeof v === "string") return JSON.stringify(v);
    if (typeof v === "number" && Number.isFinite(v)) return JSON.stringify(v);
    if (typeof v !== "object" || seen.has(v)) throw Error("Not a canonical JSON value.");
    seen.add(v);
    let result;
    if (Array.isArray(v)) {
      if (!plainArray(v,1000)) throw Error("Non-JSON array.");
      result="["+v.map(x=>emit(x,depth+1)).join(",")+"]";
    } else {
      const keys=Reflect.ownKeys(v);
      if (keys.some(k=>typeof k!=="string") || keys.length>1000 || !hasKeys(v,keys)) throw Error("Non-JSON object.");
      result="{"+keys.sort().map(k=>JSON.stringify(k)+":"+emit(v[k],depth+1)).join(",")+"}";
    }
    seen.delete(v);return result;
  };
  return emit(value,0);
}
/** Human judgments, not machine-verified semantic truth. */
export function validAdjudication(a,sources) {
  if(!hasKeys(a,["verdict","evidence"])||!["supported","contradicted","not-established"].includes(a.verdict)||!plainArray(a.evidence,2))return false;
  if(a.verdict!=="not-established"&&!a.evidence.length)return false;
  let chars=0;const seen=new Set();
  for(const e of a.evidence){
    if(!hasKeys(e,["sourceId","quote"])||!bounded(e.quote,180)||typeof e.sourceId!=="string")return false;
    const source=sources.find(s=>s.id===e.sourceId);
    if(!source?.text.includes(e.quote))return false;
    if(a.verdict!=="not-established"&&source.url){let host;try{host=new URL(source.url).hostname.toLowerCase().replace(/\.$/,"")}catch{return false}if(["reddit.com","redd.it","redditmedia.com"].some(d=>host===d||host.endsWith("."+d)))return false}
    const key=JSON.stringify([e.sourceId,e.quote]);if(seen.has(key))return false;seen.add(key);chars+=e.quote.length;
  }
  return chars<=180;
}
export function validateEditionPayload(edition) {
  try {
    if (!hasKeys(edition,PAYLOAD_KEYS)) return bad("Unexpected or missing edition fields.");
    const {topic,claims,sources,issues,approval}=edition;
    if (!bounded(topic,180)) return bad("Invalid case topic.");
    if (!hasKeys(approval,APPROVAL_KEYS)||!validVersion(approval.version)||!validDate(approval.at))return bad("Invalid local approval record.");
    if (!plainArray(sources,24,1)||!plainArray(claims,32,1)||!plainArray(issues,24))return bad("Invalid source, claim or review issue collection.");
    const sourceMap=new Map();let totalExcerpt=0;
    for (const source of sources) {
      if (!hasKeys(source,SOURCE_KEYS)||typeof source.id!=="string"||!/^S[1-9][0-9]{0,6}$/.test(source.id)||sourceMap.has(source.id)||!bounded(source.title,120)||!bounded(source.text,6000)||!validURL(source.url))return bad("Invalid, duplicated or unsafe source.");
      sourceMap.set(source.id,source.text);totalExcerpt+=source.text.length;
    }
    // The current desk always records one revision for title, each source and claim,
    // opening/closing each issue. Imported claims do not become genuine history.
    if (totalExcerpt>10500||approval.version<1+sources.length+claims.length+2*issues.length)return bad("Edition exceeds excerpt limits or has inconsistent revision counts.");
    const exactQuote=(sourceId,quote)=>typeof sourceId==="string"&&bounded(quote,1000)&&Boolean(sourceMap.get(sourceId)?.includes(quote));
    const claimKeys=new Set();
    for (const c of claims) {
      if (!hasKeys(c,CLAIM_KEYS)||!bounded(c.claim,400)||c.status!=="evidence-linked"||!exactQuote(c.sourceId,c.quote))return bad("Claim is missing a valid exact source quotation.");
      const key=canonicalJSON([c.claim.trim(),c.sourceId,c.quote]);
      if(claimKeys.has(key))return bad("Duplicated evidence link.");claimKeys.add(key);
    }
    const issueIds=new Set(), issueRevisions=new Set();
    for (const i of issues) {
      if (!(hasKeys(i,ISSUE_KEYS)||hasKeys(i,[...ISSUE_KEYS,"adjudication"]))||!validVersion(i.createdVersion)||!validVersion(i.resolvedVersion)||i.createdVersion>=i.resolvedVersion||i.resolvedVersion>approval.version||i.id!=="I"+i.createdVersion||issueIds.has(i.id)||issueRevisions.has(i.createdVersion)||issueRevisions.has(i.resolvedVersion))return bad("Invalid or duplicated review issue revision.");
      if (!['contradiction','needs-verification'].includes(i.kind)||!bounded(i.description,300)||i.status!=="resolved"||!bounded(i.resolution,500,10))return bad("Every review issue must have a recorded resolution before export.");
      if (!(i.kind==="needs-verification"&&i.sourceId===""&&i.quote==="")&&!exactQuote(i.sourceId,i.quote))return bad("Review issue cites missing or inexact evidence.");
      if (Object.hasOwn(i,"adjudication")&&(!bounded(i.resolution,300,10)||!validAdjudication(i.adjudication,sources)))return bad("Invalid human evidence judgment or inexact judgment citation.");
      issueIds.add(i.id);issueRevisions.add(i.createdVersion);issueRevisions.add(i.resolvedVersion);
    }
    if (new TextEncoder().encode(canonicalJSON(edition)).length>MAX_EDITION_BYTES)return bad("Edition exceeds the maximum portable packet size.");
    return good();
  } catch {return bad("Edition could not be interpreted as plain JSON data.")}
}
async function calculateDigest(payload) {
  if (!globalThis.crypto?.subtle) throw Error("SHA-256 is unavailable in this context. Use HTTPS or localhost.");
  const bytes=new TextEncoder().encode(canonicalJSON(payload));
  const digest=await globalThis.crypto.subtle.digest("SHA-256",bytes);
  return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
}
export async function createEditionEnvelope(edition) {
  const checked=validateEditionPayload(edition);if(!checked.ok)throw Error(checked.reason);
  // Snapshot before the async digest. Callers cannot change the hashed payload.
  const payload=JSON.parse(canonicalJSON(edition));
  const digest=await calculateDigest(payload);
  return {...payload,integrity:{schema:EDITION_SCHEMA,algorithm:"SHA-256",digest}};
}
export async function verifyEditionEnvelope(envelope) {
  try {
    if (!hasKeys(envelope,[...PAYLOAD_KEYS,"integrity"]))return bad("Missing or unexpected envelope fields. Legacy JSON has no checksum.");
    const {integrity,...payload}=envelope;
    if (!hasKeys(integrity,INTEGRITY_KEYS)||integrity.schema!==EDITION_SCHEMA||integrity.algorithm!=="SHA-256"||typeof integrity.digest!=="string"||!/^([0-9a-f]{64})$/.test(integrity.digest))return bad("Unsupported or malformed integrity record.");
    const checked=validateEditionPayload(payload);if(!checked.ok)return checked;
    const expected=integrity.digest;
    const digest=await calculateDigest(payload);
    if(digest!==expected)return bad("SHA-256 mismatch: these edition values differ from the stated digest.");
    return good({digest});
  } catch {return bad("Checksum could not be verified. SHA-256 requires a secure context.")}
}
