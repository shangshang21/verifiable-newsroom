import { NEWSROOM_URL, NEWSROOM_NETWORK } from "./peer-config.js";
export function registerActions(registry) {
  registry.register({
    name: "read_newsroom_link",
    description: "Read the published link and scope for the newsroom's public fictional evidence packet, without contacting the peer.",
    effect: "read", availability:"local-only",
    inputSchema:{type:"object",properties:{},required:[],additionalProperties:false},
    execute:()=>({name:"The Verifiable Newsroom",site:NEWSROOM_URL,network:NEWSROOM_NETWORK,scope:"Fixed fictional example only; no local drafts, no visitor data, no writes."})
  });
}
