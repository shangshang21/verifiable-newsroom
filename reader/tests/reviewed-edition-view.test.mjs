import test from "node:test";
import assert from "node:assert/strict";
import {Newsroom} from "../../entry/core.mjs";
import {createEditionEnvelope} from "../edition-integrity.mjs";
import {verifyEditionFile,renderReviewedEdition} from "../file-verify.mjs";
const json=x=>new Blob([JSON.stringify(x)],{type:"application/json"});
async function fixture(){
 const n=new Newsroom();
 n.setTopic("<img src=x onerror=alert(1)> Historical fixture");
 n.addSource({title:"Primary record",text:"A real test quote. Extra source context.",url:"https://example.org/record"});
 n.addClaim({claim:"Claim under review.",sourceId:"S1",quote:"A real test quote."});
 const i=n.addIssue({kind:"contradiction",description:"Check the alternative claim",sourceId:"S1",quote:"A real test quote."});
 assert.equal(i.ok,true);
 let state=n.getState();const id=state.issues[0].id;
 assert.equal(n.resolveIssue(id,"The primary record contradicts the proposed alternative.",{verdict:"contradicted",evidence:[{sourceId:"S1",quote:"A real test quote."}]}).ok,true);
 assert.equal(n.approve(n.getState().version).ok,true);
 return createEditionEnvelope(n.exportEdition().edition);
}
test("validated local edition is returned only when requested and passed actual checker",async()=>{
 const env=await fixture();const out=await verifyEditionFile(json(env),{includeEdition:true});
 assert.equal(out.ok,true);
 assert.equal(out.edition.topic,env.topic);
 assert.equal(out.edition.issues[0].adjudication.verdict,"contradicted");
 assert.equal(out.edition.sources[0].text,"A real test quote. Extra source context.");
 assert.equal((await verifyEditionFile(json(env))).edition,undefined);
 assert.equal((await verifyEditionFile(json(env),{includeEdition:true,verify:()=>({ok:true,digest:"a".repeat(64),scope:"structure-and-integrity-only",authenticated:false})})).edition,undefined);
 env.topic="Tampering";
 const bad=await verifyEditionFile(json(env),{includeEdition:true});
 assert.equal(bad.ok,false);assert.equal(bad.edition,undefined);
});
test("verified edition renders sources, citations and verdict only as inert text",async()=>{
 const {edition}=await verifyEditionFile(json(await fixture()),{includeEdition:true});
 const node=tag=>({tag,textContent:"",children:[],append(...args){this.children.push(...args)},replaceChildren(){this.children=[]}});
 const doc={createElement:node,createTextNode:text=>({tag:"#text",textContent:text,children:[]})};
 let root=node("article");renderReviewedEdition(root,edition,doc);
 const flatten=n=>[n,...n.children.flatMap(flatten)];
 const all=flatten(root);
 assert.ok(all.some(x=>x.tag==="mark"&&x.textContent==="A real test quote."));
 assert.ok(all.some(x=>x.tag==="p"&&x.textContent==="HUMAN JUDGMENT: Contradicted"));
 assert.ok(all.some(x=>x.textContent.includes("<img src=x")));
 assert.equal(all.some(x=>x.tag==="img"||x.tag==="a"||x.tag==="script"),false);
 assert.ok(all.some(x=>x.textContent.includes("Extra source context.")));
});

test("clear or replacement invalidates a late file-read result",async()=>{
 const env=await fixture(),valid=json(env);
 const node=tag=>({tag,textContent:"",children:[],hidden:true,value:"",dataset:{},listeners:{},
   append(...args){this.children.push(...args)},replaceChildren(){this.children=[]},
   addEventListener(type,fn){this.listeners[type]=fn},focus(){this.focused=true}});
 const elements=new Map(["package-file","package-status","package-receipt","package-digest","package-kind","package-observation","reviewed-edition","package-clear"].map(id=>[id,node(id)]));
 const doc={getElementById:id=>elements.get(id),createElement:node,createTextNode:text=>({tag:"#text",textContent:text,children:[]})};
 globalThis.document=doc;
 try{
  await import("../file-verify.mjs?race-fixture");
  const choose=elements.get("package-file"), clear=elements.get("package-clear"), view=elements.get("reviewed-edition"),status=elements.get("package-status");
  function pending(){let resolve;const file={size:valid.size,arrayBuffer:()=>new Promise(r=>{resolve=r})};return{file,finish:async()=>resolve(await valid.arrayBuffer())}}
  const a=pending();choose.files=[a.file];const aRun=choose.listeners.change();
  clear.listeners.click();await a.finish();await aRun;
  assert.equal(view.hidden,true);assert.deepEqual(view.children,[]);assert.equal(status.textContent,"Local file cleared.");
  choose.files=[valid];await choose.listeners.change();assert.equal(view.hidden,false);
  const b=pending();choose.files=[b.file];const bRun=choose.listeners.change();
  choose.files=[new Blob(["not JSON"])];await choose.listeners.change();await b.finish();await bRun;
  assert.equal(view.hidden,true);assert.deepEqual(view.children,[]);assert.equal(status.dataset.state,"fail");
 } finally {delete globalThis.document;}
});
