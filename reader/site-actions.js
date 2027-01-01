import { NEWSROOM_URL, NEWSROOM_NETWORK } from "./peer-config.js";
import { PUBLIC_PEER_REQUEST } from "./peer-consent.mjs";
export function registerActions(registry) {
  registry.register({
    name: "read_newsroom_link",
    description: "Read the published link, scope and exact allowed request string for the fixed fictional packet, without contacting the peer.",
    effect: "read", availability:"local-only",
    inputSchema:{type:"object",properties:{},required:[],additionalProperties:false},
    execute:()=>({name:"The Verifiable Newsroom",site:NEWSROOM_URL,network:NEWSROOM_NETWORK,scope:"Fixed fictional example only; no local drafts, no visitor data, no writes.",request:PUBLIC_PEER_REQUEST})
  });
}
