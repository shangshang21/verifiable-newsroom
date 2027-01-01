import { workspace } from "./workspace.js";
import { bindQuoteAssist } from "./quote-assist.mjs";
import { bindEditorialLiveLedger } from "./live-ledger.mjs";
import { bindTurnEvidence } from "./turn-evidence.mjs";
import { bindAmbience } from "./ambience.mjs";
async function run(){
 const status=document.querySelector("#assistant-status");
 try {
   const {boot}=await import("./runtime/index.js");
   const {engine,trace}=await boot("#agent-app",{originUrl:new URL("./",import.meta.url).href,sandboxWorkerUrl:new URL("./runtime/sandbox-worker.js",import.meta.url).href});
   bindEditorialLiveLedger(trace);
   bindTurnEvidence(trace,"newsroom");
   status.textContent=engine.byokKey?"Agent network connected.":"Agent runtime loaded. Connect your own supported model key in settings; the manual desk works without a key.";
 }catch(e){status.textContent="Agent runtime unavailable. The evidence desk remains usable.";document.getElementById("turn-evidence-status").textContent="Agent evidence status unavailable.";console.error(e)}
}
document.addEventListener("DOMContentLoaded",()=>{bindQuoteAssist(workspace);bindAmbience()});
run();
