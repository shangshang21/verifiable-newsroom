import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bindAmbience} from '../ambience.mjs';
function surface(reduce=false){
 const caption={children:[],append(x){this.children.push(x)}};
 const state={classes:{},layers:[],callback:null};
 const art={closest(){return{querySelector(){return caption}}},append(x){state.layers.push(x)},classList:{toggle(k,v){state.classes[k]=v}}};
 const doc={querySelector(){return art},createElement(){return{children:[],attrs:{},append(x){this.children.push(x)},setAttribute(k,v){this.attrs[k]=v},addEventListener(name,f){this[name]=f}}}};
 const media={matches:reduce,addEventListener(name,f){this[name]=f}};
 class IO{constructor(fn){state.callback=fn}observe(){}disconnect(){}}
 return {doc,win:{matchMedia:()=>media,IntersectionObserver:IO},state,caption,media};
}
test('weather is decorative, user-pausable, and stops outside viewport',()=>{
 const {doc,win,state,caption}=surface();
 bindAmbience(doc,win);
 const control=caption.children[0];
 assert.equal(state.layers[0].attrs['aria-hidden'],'true');
 assert.equal(state.classes['ambience-running'],true);
 control.click();
 assert.equal(state.classes['ambience-running'],false);
 control.click();
 assert.equal(state.classes['ambience-running'],true);
 state.callback([{isIntersecting:false}]);
 assert.equal(state.classes['ambience-running'],false);
 state.callback([{isIntersecting:true}]);
 assert.equal(state.classes['ambience-running'],true);
});
test('reduced motion disables decorative weather and prevents override',()=>{
 const {doc,win,state,caption}=surface(true);
 bindAmbience(doc,win);
 assert.equal(state.classes['ambience-running'],false);
 assert.equal(caption.children[0].disabled,true);
});
