import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { setImmediate } from "node:timers/promises";

class Element {
  constructor(nodeName) { this.nodeName = nodeName; this.parts = []; this.className = ""; this.value = ""; }
  set textContent(value) { this.value = String(value); this.parts = []; }
  get textContent() { return this.value + this.parts.map(child => child.textContent).join(" "); }
  append(...parts) { this.parts.push(...parts); }
  replaceChildren(...parts) { this.parts = parts; this.value = ""; }
}
const packet = JSON.parse(await readFile(new URL("../public-edition.json", import.meta.url),"utf8"));
test("public wire renders exact fixed packet, without touching local draft", async () => {
  const container = new Element("div");
  const previousDocument = globalThis.document, previousFetch = globalThis.fetch;
  const storageDescriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  let requested;
  try {
    globalThis.document = {
      getElementById(id) { assert.equal(id, "public-wire-content"); return container; },
      createElement(name) { return new Element(name); }
    };
    globalThis.fetch = async url => { requested = url; return {ok:true, json:async()=>structuredClone(packet)}; };
    Object.defineProperty(globalThis, "localStorage", {get() {throw Error("public wire must not read localStorage");}, configurable:true});
    await import("../public-wire.js");
    await setImmediate();
    assert.equal(requested.href, new URL("../public-edition.json", import.meta.url).href);
    for (const string of [packet.title, packet.label, packet.note,
      ...packet.claims.flatMap(c=>[c.claim,c.quote,c.sourceId]),
      ...packet.sources.flatMap(s=>[s.title,s.text,s.id])]) {
      assert.ok(container.textContent.includes(string),"Missing public packet wording: "+string);
    }
    assert.ok(container.parts.some(e=>e.className==="wire-warning"));
    assert.ok(!container.textContent.includes("Loading fixed packet"));
  } finally {
    globalThis.document = previousDocument;
    globalThis.fetch = previousFetch;
    if(storageDescriptor) Object.defineProperty(globalThis,"localStorage",storageDescriptor);
    else delete globalThis.localStorage;
  }
});
test("public wire fails closed with a direct packet link fallback", async()=>{
  const container = new Element("div");
  const previousDocument = globalThis.document, previousFetch = globalThis.fetch;
  try {
    globalThis.document = {getElementById:()=>container,createElement:name=>new Element(name)};
    globalThis.fetch=async()=>{throw new Error("offline");};
    // The query avoids ESM cache only for this independent test invocation.
    await import("../public-wire.js?offline");
    await setImmediate();
    assert.match(container.textContent,/could not load/i);
    assert.ok(!container.textContent.includes(packet.title));
  } finally {
    globalThis.document = previousDocument;
    globalThis.fetch = previousFetch;
  }
});
