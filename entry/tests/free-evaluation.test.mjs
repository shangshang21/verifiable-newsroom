import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {MODEL,ROUTER,MAX_CALLS,PROMPT,buildAuthorization,takeCallback,exchangeCode,assertKeyMetadata,assertModelCatalog,createFreeTransport,runFixedFixture,validateNetworkScope} from '../free-evaluation.mjs';

const key=['sk','or','fictional','unit_test_only_123456789'].join('-'); // synthetic, never sent externally.
const now=Date.parse('2027-01-01T01:00:00Z');
const meta={is_management_key:false,is_provisioning_key:false,limit:0.01,limit_reset:null,usage:0,byok_usage:0,free_model_daily_requests:{remaining:30},expires_at:new Date(now+3600000).toISOString()};
const catalog={data:[{id:MODEL,pricing:{prompt:'0',completion:'0',request:'0'},supported_parameters:['tools']}]};
const response=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}});
const fixturePage='https://example.invalid/free-evaluation.html';
const storage=()=>{const data=new Map();return {setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k)??null,removeItem:k=>data.delete(k),data}};
const completion=(m={content:'fictional answer'},extra={})=>({model:MODEL,choices:[{message:m,finish_reason:m.tool_calls?'tool_calls':'stop'}],usage:{cost:0,prompt_tokens:100,completion_tokens:10,total_tokens:110},...extra});
const routeStub=(responder=()=>response(completion()))=>{
  let hits=[];return {hits,fetchImpl:async(url,opts)=>{
    assert.ok(url.startsWith(ROUTER+'/'));assert.equal(opts.redirect,'error');assert.equal(opts.credentials,'omit');
    const path=url.slice(ROUTER.length);hits.push({path,body:opts.body?JSON.parse(opts.body):null});
    assert.ok(!url.includes(key));assert.equal(opts.headers.Authorization,'Bearer '+key);
    if(path==='/key')return response({data:meta});
    if(path==='/models')return response(catalog);
    if(path==='/chat/completions')return responder(hits.at(-1).body);
    throw Error('unexpected route');
  }};
};
test('PKCE authorization cap, state, expiry and only temporary verifier stored',async()=>{
  const st=storage();
  const url=new URL(await buildAuthorization(fixturePage,st,now));
  assert.equal(url.origin,'https://openrouter.ai');assert.equal(url.pathname,'/auth');
  assert.equal(url.searchParams.get('limit'),'0.01');assert.equal(url.searchParams.get('expiration'),'1-hour');
  assert.equal(url.searchParams.get('callback_url'),fixturePage);
  assert.equal(url.searchParams.get('code_challenge_method'),'S256');assert.equal(st.data.size,1);
  assert.ok(!JSON.stringify([...st.data]).includes(key));
  const cb=takeCallback(fixturePage+'?code=fakecode&state='+url.searchParams.get('state'),st,now+1000);
  assert.equal(cb.code,'fakecode');assert.match(cb.verifier,/^[A-Za-z0-9_-]{43}$/);assert.equal(st.data.size,0);
  await assert.rejects(async()=>takeCallback(fixturePage+'?code=fakecode&state='+url.searchParams.get('state'),st,now+2000),/mismatched/);
});
test('OAuth invalid state, expiry and decline fail closed',async()=>{
  const st=storage();const u=new URL(await buildAuthorization(fixturePage,st,now));
  assert.throws(()=>takeCallback(fixturePage+'?code=fakecode&state=wrong',st,now+1000),/mismatched/);
  assert.equal(st.data.size,0);await buildAuthorization(fixturePage,st,now);
  assert.throws(()=>takeCallback(fixturePage+'?code=fakecode&state='+u.searchParams.get('state'),st,now+700000),/Expired/);
  await buildAuthorization(fixturePage,st,now);assert.ok(takeCallback(fixturePage+'?error=denied',st,now+1000).error);assert.equal(st.data.size,0);
});
test('exchange is one exact official endpoint, no key/codes in URL',async()=>{
  const result=await exchangeCode({code:'fakecode',verifier:'fakeverifier'},async(url,opts)=>{
    assert.equal(url,ROUTER+'/auth/keys');assert.equal(opts.redirect,'error');assert.equal(opts.credentials,'omit');
    assert.equal(opts.headers.Authorization,undefined);
    assert.equal(JSON.parse(opts.body).code_challenge_method,'S256');return response({key});
  });assert.equal(result,key);
});
test('key metadata rejects unknown, management, unpaid allowance, unlimited or existing spend',()=>{
  assert.doesNotThrow(()=>assertKeyMetadata(meta,now));assert.doesNotThrow(()=>assertKeyMetadata({...meta,limit:0},now));
  for(const change of [{limit:null},{limit:.02},{limit_reset:'daily'},{expires_at:null},{expires_at:new Date(now+7200000).toISOString()},{is_management_key:true},{usage:.001},{byok_usage:.01},{free_model_daily_requests:{remaining:11}}])assert.throws(()=>assertKeyMetadata({...meta,...change},now));
});
test('exact model and zero pricing required',()=>{
  assert.doesNotThrow(()=>assertModelCatalog(catalog));
  for(const change of [{id:MODEL.replace(':free','')},{pricing:{prompt:'0',completion:'0.1'}},{pricing:{prompt:'0',completion:'0',request:'-1'}},{supported_parameters:[]}])assert.throws(()=>assertModelCatalog({data:[{...catalog.data[0],...change}]}));
});
test('free transport pins model, price, exact request destination and no fallback',async()=>{
  const stub=routeStub();const t=await createFreeTransport(key,{...stub,now:()=>now});
  const answer=await t.chat({model:MODEL,messages:[{role:'user',content:'fictional test'}]});
  assert.equal(answer.model,MODEL);const body=stub.hits.at(-1).body;
  assert.equal(body.model,MODEL);assert.equal(body.models,undefined);assert.equal(body.provider.allow_fallbacks,false);
  assert.deepEqual(body.provider.max_price,{prompt:0,completion:0,request:0});
  assert.deepEqual(body.plugins,[{id:'web',enabled:false}]);assert.equal(body.tools,undefined);
  assert.ok(!JSON.stringify(t.records).includes(key));assert.equal(await t.verifyZeroUsage(),true);
});
test('paid model, unknown tool and key-in-prompt block before model call',async()=>{
  for(const input of [{model:'paid',messages:[]},{model:MODEL,messages:[],tools:[{type:'function',function:{name:'unknown'}}]},{model:MODEL,messages:[{role:'user',content:key}]}]){
    const stub=routeStub();const t=await createFreeTransport(key,{...stub,now:()=>now});
    await assert.rejects(t.chat(input));assert.equal(stub.hits.filter(r=>r.path==='/chat/completions').length,0);
  }
});
test('HTTP 429, nonzero or missing cost stop all later requests, no retry',async()=>{
  for(const reply of [response({},429),response(completion(undefined,{usage:{cost:.001}})),response(completion(undefined,{usage:{}}))]){
    const stub=routeStub(()=>reply);const t=await createFreeTransport(key,{...stub,now:()=>now});
    await assert.rejects(t.chat({model:MODEL,messages:[]}));await assert.rejects(t.chat({model:MODEL,messages:[]}));
    assert.equal(stub.hits.filter(r=>r.path==='/chat/completions').length,1);
  }
});
test('12 calls maximum with explicit free remaining allowance',async()=>{
  const stub=routeStub();const t=await createFreeTransport(key,{...stub,now:()=>now});
  for(let i=0;i<MAX_CALLS;i++)await t.chat({model:MODEL,messages:[]});
  await assert.rejects(t.chat({model:MODEL,messages:[]}));
  assert.equal(stub.hits.filter(r=>r.path==='/chat/completions').length,MAX_CALLS);
});
test('actual pinned runner: all three local agents, two isolated reads and no write tools',async()=>{
  const config=JSON.parse(await fs.readFile(new URL('../newsroom.network.json',import.meta.url),'utf8'));
  const manifest=JSON.parse(await fs.readFile(new URL('../agent-manifest.json',import.meta.url),'utf8'));
  validateNetworkScope(config,manifest);
  const scripted=[['source_librarian',{request:'Read the public fixture source inventory.'}],['website_read_workspace',{}],['','S1 reports a six-week pilot.'],['evidence_reviewer',{request:'Review fictional evidence without writes.'}],['website_read_workspace',{}],['','S2 reports Tuesday and Thursday until 20:00. Budget cap is not actual spending.'],['','Fictional case; S1, S2, S3.']];
  const hits=[];
  const transport={records:[],async chat({model,messages,tools}){
    assert.equal(model,MODEL);assert.ok(!tools.some(t=>/record_topic|link_claim|flag_issue|publish|approve/.test(t.function.name)));
    const [name,value]=scripted[hits.length];hits.push(name);
    return name?{content:'',toolCalls:[{id:'fake-'+hits.length,type:'function',function:{name,arguments:JSON.stringify(value)}}]}:{content:value,toolCalls:[]};
  }};
  const report=await runFixedFixture({config,manifest,transport});
  assert.equal(report.status,'three-roles-observed-with-public-read');assert.equal(report.actionReads,2);assert.equal(hits.length,7);assert.ok(PROMPT.includes('fictional'));
  assert.throws(()=>validateNetworkScope({...config,tools:[...config.tools,{name:'external',class:'unsafe'}]},manifest));
});

test('HTTP 429 preflight identifies the failed stage without exposing body or attempting inference',async()=>{
  for(const [failPath,expected,expectedPaths] of [
    ['/key','key and free-quota preflight',['/key']],
    ['/models','model price and capability preflight',['/key','/models']]
  ]){
    const paths=[],stages=[];
    const mock=async(url,opt)=>{
      const path=url.slice(ROUTER.length);paths.push(path);
      assert.equal(opt.redirect,'error');
      if(path===failPath)return new Response(JSON.stringify({error:'credential '+key+' malicious diagnostic'}),{status:429,headers:{'Retry-After':'120'}});
      if(path==='/key')return response({data:meta});
      throw Error('unexpected network request');
    };
    await assert.rejects(createFreeTransport(key,{fetchImpl:mock,now:()=>now,onStage:s=>stages.push(s)}),error=>{
      assert.ok(error.message.includes('OpenRouter HTTP 429 during '+expected));
      assert.ok(error.message.includes('Retry-After: 120 seconds (informational only)'));
      assert.ok(!error.message.includes(key)&&!error.message.includes('malicious'));
      return true;
    });
    assert.deepEqual(paths,expectedPaths);assert.equal(stages.length,expectedPaths.length);
  }
});
test('inference and final usage failure are distinct and untrusted Retry-After text is discarded',async()=>{
  let reads=0,attempts=0;
  const mock=async(url,opts)=>{
    const p=url.slice(ROUTER.length);
    if(p==='/key'){reads++;return reads===1?response({data:meta}):new Response('secret '+key,{status:429,headers:{'Retry-After':'sensitive-'+key}});}
    if(p==='/models')return response(catalog);
    attempts++;return new Response('untrusted '+key,{status:429,headers:{'Retry-After':'999999'}});
  };
  const transport=await createFreeTransport(key,{fetchImpl:mock,now:()=>now});
  await assert.rejects(transport.chat({model:MODEL,messages:[]}),e=>e.message.includes('during model inference')&&!e.message.includes('999999')&&!e.message.includes(key));
  await assert.rejects(transport.chat({model:MODEL,messages:[]}));
  assert.equal(attempts,1);
  await assert.rejects(transport.verifyZeroUsage(),e=>e.message.includes('during final zero-usage check')&&!e.message.includes(key)&&!e.message.includes('sensitive'));
});
