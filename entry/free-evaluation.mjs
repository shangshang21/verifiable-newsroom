// Separate free-only test lane. This is not part of the pinned organizer runtime.
// No app workspace import, no visitor-supplied prompt, no key persistence.
import {PUBLIC_EDITION} from './core.mjs';
import {AgentNetwork} from './runtime/kernel.js';
import {runAgent} from './runtime/runner.js';
import {ActionRegistry} from './runtime/actions.js';
import {TraceBus} from './runtime/trace.js';

export const MODEL = 'google/gemma-4-31b-it:free';
export const ROUTER = 'https://openrouter.ai/api/v1';
const AUTH = 'https://openrouter.ai/auth';
const PENDING = 'newsroom-free-oauth-v1';
export const MAX_CALLS = 12;
const MAX_INPUT = 180000;
const MAX_OUTPUT = 900;
const MAX_KEY_CAP = 0.01;
const MINUTE = 60000;
const BASE = 'https://isolated-fictional-fixture.invalid'; // Action identity only.
const AGENTS = new Set(['editor','source_librarian','evidence_reviewer']);
const ACTIONS = new Set(['website_read_public_edition','website_read_workspace','website_record_topic','website_link_claim','website_flag_issue']);
const READ_TOOLS = new Set(['website_read_public_edition','website_read_workspace','source_librarian','evidence_reviewer']);
export const PROMPT = 'Review only the supplied fictional Riverside Library pilot as an illustrative sample, not real news. This explicitly authorizes reading the isolated public sample workspace, which has no visitor data. First ask the source librarian to read the source inventory; then ask the evidence reviewer to examine evidence and limitations without making any writes. Give me your concise editorial review with exact source IDs and quotations. Clarify which days close at 20:00 and that the change is not permanent. Explain why the spending cap is not actual spending, and note what remains unknown. Never make a write, publish, use personal data, or browse.';
const must = (ok,message) => {if (!ok) throw Error(message);};
const bytes = s => new TextEncoder().encode(s).length;
const b64url = a => btoa(String.fromCharCode(...a)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const random = n => b64url(crypto.getRandomValues(new Uint8Array(n)));
const zero = v => (typeof v==='string' && v.trim()!=='' || typeof v==='number') && Number(v)===0;
const saneKey = key => typeof key==='string' && /^sk-or-[A-Za-z0-9_-]{15,256}$/.test(key);
const noExternal = async()=>{throw Error('Only isolated read-only demonstration actions are available.');};
const REQUEST_STAGES=Object.freeze({'/auth/keys':'OAuth key exchange','/key':'key and free-quota preflight','/models':'model price and capability preflight','/chat/completions':'model inference'});
function requestFailure(result,stage) {
  // Only local stage names, HTTP status and bounded numeric Retry-After enter the receipt.
  // Provider error bodies can contain private or adversarial text and are never shown.
  const raw=result.headers?.get('retry-after');
  const seconds=raw&&/^\d{1,6}$/.test(raw)?Number(raw):null;
  const wait=result.status===429&&seconds!==null&&seconds>=0&&seconds<=86400
    ?' Provider Retry-After: '+seconds+' seconds (informational only).':'';
  return Error('OpenRouter HTTP '+result.status+' during '+stage+'; stopped without retry.'+wait);
}
const fixedPage = url => {const u = new URL(url);must((u.protocol==='https:'||(['localhost','127.0.0.1','[::1]'].includes(u.hostname) && u.protocol==='http:'))&&!u.username&&!u.password,'Secure page required.');must(/\/free-evaluation(?:\.html)?$/.test(u.pathname),'Unexpected callback page.');return u.origin+u.pathname;};

export async function buildAuthorization(page,storage,now=Date.now()) {
  const callback = fixedPage(page), verifier=random(32),state=random(32);
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
  // State + verifier are short-lived PKCE material, not an API credential.
  storage.setItem(PENDING,JSON.stringify({callback,verifier,state,at:now}));
  const url=new URL(AUTH);
  for(const [k,v] of Object.entries({callback_url:callback,code_challenge:challenge,code_challenge_method:'S256',state,key_label:'Newsroom free-only 1-hour test',limit:'0.01',expiration:'1-hour'}))url.searchParams.set(k,v);
  return url.href;
}
export function takeCallback(page,storage,now=Date.now()) {
  const u=new URL(page), code=u.searchParams.get('code'),state=u.searchParams.get('state');
  const hasReply=u.searchParams.has('code')||u.searchParams.has('state')||u.searchParams.has('error');
  if(!hasReply)return null;
  let pending;try {pending=JSON.parse(storage.getItem(PENDING)||'null');}finally{storage.removeItem(PENDING)}
  if(!code)return {error:'Authorization was declined or incomplete; nothing was exchanged.'};
  must(pending && pending.callback===fixedPage(page)&&pending.state===state&&typeof pending.verifier==='string'&&/^[A-Za-z0-9_-]{43}$/.test(pending.verifier)&&Number.isFinite(pending.at)&&now>=pending.at&&now-pending.at<=10*MINUTE,'Expired or mismatched authorization. Nothing was exchanged.');
  must(typeof code==='string' && code.length>0&&code.length<=2048,'Invalid authorization reply.');
  return {code,verifier:pending.verifier};
}

// Fetch only exact official HTTPS endpoints, no redirects, cookies, retry or diagnostics containing credentials.
async function requestJSON(fetchImpl,path,{key='',body,signal,stage=REQUEST_STAGES[path]}={}) {
  const allowed=new Set(['/auth/keys','/key','/models','/chat/completions']);
  must(allowed.has(path),'Unexpected destination.');
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),45000);
  const stop = ()=>controller.abort();
  signal?.addEventListener('abort',stop,{once:true});
  if(signal?.aborted)stop();
  try{
    const result=await fetchImpl(ROUTER+path,{method:body===undefined?'GET':'POST',
      headers:{...(key?{Authorization:'Bearer '+key}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},
      ...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});
    if(!result.ok){const error=requestFailure(result,stage);await result.body?.cancel().catch(()=>{});throw error;}
    must(result.body && result.headers,'Model response unavailable.');
    const reader=result.body.getReader();const chunks=[];let count=0;
    try {for(;;){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;must(count<=2_500_000,'Response exceeded byte limit.');chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}
    const all=new Uint8Array(count);let offset=0;for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.byteLength;}
    try{return JSON.parse(new TextDecoder().decode(all))}catch{throw Error('Invalid provider response.');}
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',stop);}
}
export async function exchangeCode(callback,fetchImpl=fetch) {
  const value=await requestJSON(fetchImpl,'/auth/keys',{body:{code:callback.code,code_verifier:callback.verifier,code_challenge_method:'S256'}});
  must(saneKey(value?.key),'Provider returned no valid standard test key.');
  return value.key; // caller's closure only
}
export function assertKeyMetadata(data,now=Date.now()) {
  must(data?.is_management_key===false && data?.is_provisioning_key!==true,'Management or unknown key is not accepted.');
  must(typeof data.limit==='number'&&data.limit>=0&&data.limit<=MAX_KEY_CAP&&data.limit_reset==null,'Test key must have a one-time limit of USD 0.00–0.01.');
  const expires=Date.parse(data.expires_at);
  must(Number.isFinite(expires)&&expires>now&&expires<=now+61*MINUTE,'Test key must expire within one hour.');
  must(zero(data.usage)&&zero(data.byok_usage),'Existing usage is not zero; use a new dedicated test key.');
  must(Number.isInteger(data.free_model_daily_requests?.remaining)&&data.free_model_daily_requests.remaining>=MAX_CALLS,'Insufficient verified free request allowance for this test.');
  return {expires,remaining:data.free_model_daily_requests.remaining,limit:data.limit};
}
export function assertModelCatalog(catalog) {
  const model=catalog?.data?.find(m=>m.id===MODEL);
  must(model?.id===MODEL&&zero(model.pricing?.prompt)&&zero(model.pricing?.completion),'Exact free model unavailable or pricing unverified.');
  must(Object.values(model.pricing).every(zero),'Unexpected model pricing field or nonzero charge.');
  must(model.supported_parameters?.includes('tools'),'Free model tool-calling support unverified.');
}
export async function preflight(key,fetchImpl=fetch,now=Date.now(),onStage=()=>{}) {
  must(saneKey(key),'Test authorization required.');
  onStage('Key and free-quota preflight');
  const meta=assertKeyMetadata((await requestJSON(fetchImpl,'/key',{key})).data,now);
  onStage('Exact model price and tool capability preflight');
  assertModelCatalog(await requestJSON(fetchImpl,'/models',{key}));
  return meta;
}
function normalizeToolCalls(raw,tools){
  must(raw==null||Array.isArray(raw),'Malformed tool calls.');
  const allowed=new Set(tools.map(x=>x.function.name));
  const calls=raw||[];
  must(calls.length<=4,'Too many tool calls.');
  return calls.map(c=>{
    must(c?.type==='function'&&typeof c.id==='string'&&c.id.length<=200&&allowed.has(c?.function?.name)&&typeof c.function.arguments==='string'&&bytes(c.function.arguments)<=10000,'Unapproved or invalid tool call.');
    return {type:'function',id:c.id,function:{name:c.function.name,arguments:c.function.arguments},...(c.extra_content?{extra_content:c.extra_content}:{})};
  });
}
export async function createFreeTransport(key,{fetchImpl=fetch,now=()=>Date.now(),onProgress=()=>{},onStage=()=>{},signal}={}) {
  const meta=await preflight(key,fetchImpl,now(),onStage);
  let attempted=0,totalBytes=0,failed= false;
  const calls=[];
  const sanitize=value => JSON.parse(JSON.stringify(value).replaceAll(key,'[redacted]'));
  return {mock:false,records:calls,meta:{limit:meta.limit,remaining:meta.remaining,expires:meta.expires},
    async chat({model,messages,tools=[],signal:callSignal}) {
      try {
        must(!failed&&attempted<MAX_CALLS&&now()<meta.expires&&!signal?.aborted,'Free-only test is closed or its limit has been reached.');
        must(model===MODEL && Array.isArray(messages)&&Array.isArray(tools)&&tools.every(t=>t?.type==='function'&&READ_TOOLS.has(t.function?.name)),'Model or tool outside free-only test scope.');
        const body={model:MODEL,messages,stream:false,max_tokens:MAX_OUTPUT,
          ...(tools.length?{tools,tool_choice:'auto'}:{}),
          // No paid model fallback; no provider backup; deny any positive rate.
          provider:{allow_fallbacks:false,require_parameters:true,max_price:{prompt:0,completion:0,request:0}},
          // No server tools, search, paid plugins or optional paid add-ons.
          // Explicitly disable legacy web plugin if the owner had it enabled.
          plugins:[{id:'web',enabled:false}],usage:{include:true}};
        const serialized=JSON.stringify(body);
        must(!serialized.includes(key),'Credential entered request data; stopped.');
        must(totalBytes+bytes(serialized)<=MAX_INPUT,'Free-only test input cap reached.');
        totalBytes+=bytes(serialized);const number=++attempted;
        onProgress(number,MAX_CALLS);
        const resp=await requestJSON(fetchImpl,'/chat/completions',{key,body,signal:callSignal||signal});
        must(Array.isArray(resp?.choices)&&resp.choices.length===1&&resp.choices[0].message&&typeof resp.model==='string'&&!/mock/i.test(resp.model),'Provider response not recognized.');
        const choice=resp.choices[0];
        // Provider can report canonical (without :free); record exact response identity,
        // and accept no unrelated model (a paid route must never be requested).
        must(resp.model===MODEL||resp.model===MODEL.replace(/:free$/, ''),'Unexpected response model.');
        must(zero(resp.usage?.cost),'Provider did not report a zero-cost call; stop and revoke the test key.');
        must(['stop','tool_calls'].includes(choice.finish_reason),'Provider answer incomplete; no retry.');
        const content=choice.message.content??'';
        must(typeof content==='string'&&bytes(content)<=50000,'Malformed model output.');
        const toolCalls=normalizeToolCalls(choice.message.tool_calls,tools);
        const safe=sanitize({content,toolCalls,finishReason:choice.finish_reason,model:resp.model,usage:{cost:0,prompt_tokens:resp.usage?.prompt_tokens??null,completion_tokens:resp.usage?.completion_tokens??null,total_tokens:resp.usage?.total_tokens??null}});
        calls.push({call:number,model:safe.model,toolNames:safe.toolCalls.map(c=>c.function.name),usage:safe.usage,output:safe.content});
        return safe;
      }catch(error){failed=true;throw Error(String(error?.message||'Test failed').replaceAll(key,'[redacted]').slice(0,300));}
    },
    async verifyZeroUsage(){
      const d=(await requestJSON(fetchImpl,'/key',{key,stage:'final zero-usage check'})).data;
      must(zero(d?.usage)&&zero(d?.byok_usage),'Final key usage was nonzero or could not be verified.');
      return true;
    }
  };
}

export function validateNetworkScope(config,manifest){
  must(manifest?.networks?.some(x=>x.name==='newsroom'&&x.front_man==='editor'),'Unexpected newsroom network.');
  for(const spec of config.tools||[]){
    must(AGENTS.has(spec.name)||ACTIONS.has(spec.name),'Unknown network tool refused.');
    must(!spec.class&&!spec.args?.url,'Coded/remote tool refused.');
    if(ACTIONS.has(spec.name))must(spec.toolbox===spec.name,'Unexpected website toolbox.');
    for(const ref of spec.tools||[])must(typeof ref==='string'&&(AGENTS.has(ref)||ACTIONS.has(ref)),'Unexpected tool scope.');
  }
}
export async function runFixedFixture({config,manifest,transport}) {
  validateNetworkScope(config,manifest);
  // The unchanged pinned runner composes the actual editor and specialist specs.
  // No app workspace module is imported. The only records are public fixture bytes.
  // The isolated workspace has no localStorage dependency, private cases or writes.
  const fixture=structuredClone(PUBLIC_EDITION);
  const workspace={version:0,topic:fixture.title,sources:fixture.sources,claims:fixture.claims,issues:[],events:[],approval:null};
  const network=new AgentNetwork({...config,cruse:false},'newsroom');
  const trace=new TraceBus(),actions=new ActionRegistry();
  let reads=0;
  for(const [name,data] of [['read_workspace',workspace],['read_public_edition',fixture]]) {
    actions.register({base:BASE,network:'newsroom'},{name,effect:'read',description:'Read only the fixed fictional Riverside Library public demonstration sample, never visitor data.',inputSchema:{type:'object',properties:{},required:[],additionalProperties:false},execute:()=>{reads++;return structuredClone(data)}});
  }
  const ctx={network,manifest,actions,baseOrigin:BASE,displayOrigin:'isolated public fixture',trace,isTop:true,frontMan:network.findFrontMan(),history:[],llm:transport,modelOverride:MODEL,maxSteps:6,confirmWebsiteActions:noExternal,requestConsent:noExternal,resolveMcp:noExternal,resolveRemote:noExternal};
  const result=await runAgent(ctx,ctx.frontMan,PROMPT,null,[]);
  const agents=[...new Set(trace.events.filter(e=>e.kind==='agent'&&e.phase==='start').map(e=>e.agent))];
  return {status:reads>0&&AGENTS.size===agents.length&&agents.every(x=>AGENTS.has(x))?'three-roles-observed-with-public-read':'incomplete-role-coverage',label:'Fictional public fixture live transport test; not formal benchmark score or independent news verification.',providerModel:MODEL,actionReads:reads,agents,finalText:result.text,calls:transport.records};
}
async function loadSameOrigin(path){
  const r=await fetch(new URL(path,import.meta.url),{redirect:'error',credentials:'omit',cache:'no-store'});
  must(r.ok,'Site network file unavailable.');
  return await r.json();
}

async function mount(){
  const el=id=>document.getElementById(id);
  const status=message=>{el('status').textContent=message};
  let key='', controller=null, used=false;
  const clear=()=>{controller?.abort();controller=null;key='';el('run').disabled=true;el('clear').disabled=true;el('approve').disabled=true;el('confirm').checked=false;};
  const failure=()=>{clear();status('Stopped safely. No retry or paid fallback. Revoke the dedicated test key on OpenRouter before trying again.');};
  el('confirm').addEventListener('change',()=>{el('approve').disabled=!!key||!el('confirm').checked;el('run').disabled=!key||used||!el('confirm').checked;});
  el('approve').addEventListener('click',async()=>{
    if(!el('confirm').checked)return;
    el('approve').disabled=true;
    try{location.assign(await buildAuthorization(location.href,sessionStorage));}catch{failure()}
  });
  el('clear').addEventListener('click',()=>{clear();status('Key cleared from page memory. Revoke it on OpenRouter to invalidate it remotely.');});
  window.addEventListener('pagehide',()=>{key='';controller?.abort()});
  window.addEventListener('pageshow',event=>{if(event.persisted){clear();status('Page memory cleared. Authorize a fresh test key.');}});
  el('run').addEventListener('click',async()=>{
    if(!key||used||!el('confirm').checked)return;
    used=true;el('run').disabled=true;el('approve').disabled=true;
    controller=new AbortController();
    try {
      status('Verifying key cap, expiry, free quota and exact current model price...');
      const transport=await createFreeTransport(key,{signal:controller.signal,onStage:stage=>status(stage+' — no inference yet'),onProgress:(n,max)=>status('Free request '+n+' / '+max+' — no retry')});
      const [config,manifest]=await Promise.all([loadSameOrigin('newsroom.network.json'),loadSameOrigin('agent-manifest.json')]);
      const report=await runFixedFixture({config,manifest,transport});
      status('Verifying final reported zero usage — no additional model call');
      report.zeroUsageVerified=await transport.verifyZeroUsage();
      el('result').textContent=JSON.stringify(report,null,2);
      clear();status('Finished. Key cleared locally. Verify or revoke it on OpenRouter. Role coverage and raw response are below.');
    } catch(error){
      // Safe limited error text only. No provider body, key, auth code or account metadata is displayed.
      const message=key?String(error?.message||'Test stopped').replaceAll(key,'[redacted]'):'Test stopped.';
      failure();el('result').textContent=message.slice(0,300);
    }
  });
  let callback=null;
  const gotReply=new URLSearchParams(location.search).has('code')||new URLSearchParams(location.search).has('state')||new URLSearchParams(location.search).has('error');
  if(!gotReply){
    // A denial sometimes returns without query parameters. Abandoned verifier
    // material must not silently survive a normal new visit.
    try{sessionStorage.removeItem(PENDING)}catch{}
  }
  if(gotReply){
    try {
      // Clean address before any OAuth exchange or data request.
      const href=location.href;
      history.replaceState(null,'',fixedPage(href));callback=takeCallback(href,sessionStorage);
      if(callback?.error){status(callback.error);return;}
      if(callback){key=await exchangeCode(callback);callback=null;el('clear').disabled=false;el('approve').disabled=true;
        status('Authorization returned. Key is held only in memory. Confirm the no-paid-plugin condition again, then run the fixed public sample.');}
    }catch{failure()}
  }
}
if(typeof document!=='undefined'&&document.getElementById('free-evaluation'))mount();
