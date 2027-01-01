import {test} from 'node:test';import assert from 'node:assert/strict';
globalThis.document={addEventListener(){},getElementById(){return null}};
globalThis.localStorage={getItem(){return null}};
const {captureEditorUI,restoreEditorUI}=await import('../workspace.js');
function field(id,issue,value,tagName='TEXTAREA',options=[]){return {id,value,tagName,options:options.map(value=>({value})),selectionStart:2,selectionEnd:4,closest:()=>({dataset:{issueId:issue}}),focus(o){this.focused=o},setSelectionRange(a,b){this.selection=[a,b]}}}
test('captures two issue drafts and source disclosures, restores only still-present same issue controls',()=>{
 const original=[field('resolve-I7-rationale','I7','Submitted rationale'),field('resolve-I8-verdict','I8','contradicted','SELECT',['','contradicted']),field('resolve-I8-source-1','I8','S2','SELECT',['','S2']),field('resolve-I8-quote-1','I8','12:40 EST'),field('resolve-I8-rationale','I8','Unsubmitted private rationale')];
 const source={dataset:{sourceId:'S1'}};const forms=[{closest:()=>({dataset:{issueId:'I7'}}),querySelectorAll:()=>original.slice(0,1)},{closest:()=>({dataset:{issueId:'I8'}}),querySelectorAll:()=>original.slice(1)}];
 const saved=captureEditorUI({activeElement:original[4],querySelectorAll:s=>s.includes('details')?[source]:forms});
 const restored=[field('resolve-I8-verdict','I8','','SELECT',['','contradicted']),field('resolve-I8-source-1','I8','','SELECT',['','S2']),field('resolve-I8-quote-1','I8',''),field('resolve-I8-rationale','I8','')];
 const disclosure={open:false};const map=new Map(restored.map(e=>[e.id,e]));map.set('source-details-S1',disclosure);restoreEditorUI(saved,{getElementById:id=>map.get(id)});
 assert.deepEqual(restored.map(x=>x.value),['contradicted','S2','12:40 EST','Unsubmitted private rationale']);assert.equal(disclosure.open,true);assert.deepEqual(restored[3].focused,{preventScroll:true});assert.deepEqual(restored[3].selection,[2,4]);
 const invalid=field('resolve-I8-source-1','I8','','SELECT',['','S3']);restoreEditorUI(saved,{getElementById:id=>id===invalid.id?invalid:null});assert.equal(invalid.value,'');
 const wrong=field('resolve-I8-rationale','I9','');restoreEditorUI(saved,{getElementById:id=>id===wrong.id?wrong:null});assert.equal(wrong.value,'');
});
