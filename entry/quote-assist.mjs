import { sourceCanLink } from "./core.mjs";
// Fast, literal source selection. This only pre-fills the draft claim form;
// linking a claim still requires a person to submit it through the core guard.
export function exactQuoteCandidate(text,selected=""){
 if(typeof text!=="string"||typeof selected!=="string")return null;
 if(selected.trim()&&selected.length<=1000&&text.includes(selected))return selected;
 if(!selected.trim()&&text.trim()&&text.length<=1000)return text;
 return null;
}
export function bindQuoteAssist(workspace,doc=document){
 const list=doc.getElementById("source-list");if(!list)return;
 let selection=null;
 const report=text=>{const notice=doc.getElementById("notice");if(notice)notice.textContent=text;};
 const capture=()=>{
   const sel=doc.getSelection?.();
   if(!sel||sel.isCollapsed)return;
   const parent=sel.anchorNode?.parentElement;
   const para=parent?.closest("p");
   if(para&&list.contains(para)&&para.contains(sel.focusNode))selection={para,text:sel.toString()};
   else selection=null;
 };
 doc.addEventListener("selectionchange",capture);
 function reconcile(){
   const sources=workspace.getState().sources;
   const details=Array.from(list.querySelectorAll(":scope > details"));
   details.forEach((item,index)=>{
     if(item.querySelector(".literal-quote-button"))return;
     const source=sources[index],para=item.querySelector("p");
     if(!source||!sourceCanLink(source)||!para||para.textContent!==source.text)return;
     const btn=doc.createElement("button");
     btn.type="button";btn.className="literal-quote-button";
     btn.textContent=source.text.length<=1000?"Use exact excerpt":"Use selected wording";
     btn.addEventListener("click",()=>{
       // Resolve against current state, never a stale or user-modified DOM value.
       const current=workspace.getState().sources.find(x=>x.id===source.id);
       const picked=selection?.para===para?selection.text:"";
       if(!current||!sourceCanLink(current)){report("Community leads need an independent source before linking.");return;}
       const quote=exactQuoteCandidate(current?.text,picked);
       if(!quote){report("Select up to 1,000 exact characters inside this source, then use the wording.");return;}
       const input=doc.getElementById("quote-text"),select=doc.getElementById("claim-source"),form=doc.getElementById("claim-form");
       if(!input||!select||!form)return;
       // Keep a different in-progress quote rather than silently overwriting it.
       if(input.value&&input.value!==quote){report("Clear the existing quotation before replacing it with another source excerpt.");input.focus();return;}
       const fold=form.closest("details");if(fold)fold.open=true;
       select.value=current.id;input.value=quote;
       report("Copied exact source text into the claim form. Review and submit the claim yourself.");
       doc.getElementById("claim-text")?.focus();
     });
     item.append(btn);
   });
 }
 const observer=new MutationObserver(reconcile);
 observer.observe(list,{childList:true});
 reconcile();
 return ()=>{observer.disconnect();doc.removeEventListener("selectionchange",capture)};
}
