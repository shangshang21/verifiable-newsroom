import { PUBLIC_EDITION } from "../core.mjs";
export function registerActions(registry){
  registry.register({name:"read_public_edition",description:"Read the publicly displayed fictional sample edition only. No visitor data.",effect:"read",availability:"bridge",callerOrigins:["https://verifiable-reader-desk.mythic-apple-7097.chatgpt.site"],inputSchema:{type:"object",properties:{},required:[],additionalProperties:false},execute:()=>structuredClone(PUBLIC_EDITION)});
}
