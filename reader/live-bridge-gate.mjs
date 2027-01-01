// A bounded transport for the dedicated, user-key-only live evaluation page.
// The regular Reader and pinned runtime are unchanged.
export const READER_ORIGIN='https://verifiable-reader-desk.mythic-apple-7097.chatgpt.site';
export const PUBLISHER_ORIGIN='https://verifiable-newsroom-lab.mythic-apple-7097.chatgpt.site';
export const PROVIDER='https://api.deepseek.com';
export const MODEL='deepseek-flash';
export const LIMITS=Object.freeze({calls:8,inputPerCall:24576,inputTotal:196608,outputTokens:1024,responseBytes:524288});
const endpoint=PROVIDER+'/chat/completions';
const own=new Set(['/agent-manifest.json','/reader.network.json','/links.json'].map(p=>READER_ORIGIN+p));
const peer=new Set(['/agent-manifest.json','/newsroom.network.json','/links.json'].map(p=>PUBLISHER_ORIGIN+p));
const knownTools=new Set(['website_read_newsroom_link','newsroom','website_read_public_edition','source_librarian','evidence_reviewer','render_cruse']);
const fields=new Set(['model','messages','stream','tools','tool_choice']);
const byteLength=s=>new TextEncoder().encode(s).length;
export function createLiveBridgeGate({nativeFetch,key,signal,onCount=()=>{}}){
 let calls=0,total=0,approved=false,closed=false;
 const stats=[];
 function stop(reason){closed=true;throw Error(reason)}
 async function guardedFetch(input,init={}){
  if(closed||signal.aborted)throw Error('Test closed');
  if(typeof input!=='string'&&!(input instanceof URL))return stop('Unexpected request input');
  const url=new URL(input,READER_ORIGIN+'/').href;
  const method=(init.method||'GET').toUpperCase(),h=new Headers(init.headers);
  const options={redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.any([signal,init.signal].filter(Boolean))};
  // The pinned runtime probes an optional provider site manifest. The official
  // endpoint is selected explicitly: no website-manifest probe is sent there.
  if(url===PROVIDER+'/agent-manifest.json'&&method==='GET'&&!h.has('authorization')&&!init.body)throw Error('Provider website manifest probe not made');
  if(method==='GET'&&(own.has(url)||(approved&&peer.has(url)))&&!init.body&&[...h].length===0){
   const r=await nativeFetch(url,{...options,method:'GET'});
   if(!r.ok)return stop('Public network asset unavailable');
   return r
  }
  if(url!==endpoint||method!=='POST'||h.get('authorization')!=='Bearer '+key||h.get('content-type')!=='application/json'||typeof init.body!=='string')return stop('Unexpected destination or authorization');
  let b;try{b=JSON.parse(init.body)}catch{return stop('Invalid model body')}
  if(!b||Object.keys(b).some(k=>!fields.has(k))||b.model!==MODEL||b.stream!==true||!Array.isArray(b.messages)||(b.tools!==undefined&&(!Array.isArray(b.tools)||b.tools.some(t=>t?.type!=='function'||!knownTools.has(t.function?.name)))))return stop('Model or tool outside bounded test');
  const payload=JSON.stringify({...b,max_tokens:LIMITS.outputTokens,thinking:{type:'disabled'},stream_options:{include_usage:true}}),size=byteLength(payload);
  if(!key||payload.includes(key)||calls>=LIMITS.calls||size>LIMITS.inputPerCall||total+size>LIMITS.inputTotal)return stop('Test request budget reached');
  calls++;total+=size;const rec={ordinal:calls,inputBytes:size,status:null};stats.push(rec);onCount({calls,total});
  try{
   const rsp=await nativeFetch(endpoint,{...options,method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:payload});rec.status=rsp.status;
   if(!rsp.ok){await rsp.body?.cancel().catch(()=>{});return stop('Provider HTTP '+rsp.status+'; no retry')}
   if(!rsp.body)return stop('Provider stream unavailable');
   let seen=0;
   const capped=rsp.body.pipeThrough(new TransformStream({transform(chunk,c){seen+=chunk.byteLength;if(seen>LIMITS.responseBytes){closed=true;c.error(Error('Provider response exceeded byte limit'));return}c.enqueue(chunk)}}));
   return new Response(capped,{status:rsp.status,statusText:rsp.statusText,headers:rsp.headers});
  }catch(e){closed=true;throw Error('Provider stream/request stopped; no retry')}
 }
 return {fetch:guardedFetch,allowPeerOnce(){approved=true},resetPeer(){approved=false},close(){closed=true;key='';approved=false},snapshot:()=>({calls,total,http:stats.map(x=>({...x}))})};
}
