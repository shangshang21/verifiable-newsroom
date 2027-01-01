// Generated exclusively from the approved release-prep manifest and bytes.
// No bindings, network request, database or application endpoint needed.
const assets = new Map([
/* ASSETS */
]);
const publicCors = new Set(/* PUBLIC_CORS */);
const sandboxCsp = /* SANDBOX_CSP */;
const aliases = new Map([
  ["/", "/index.html"],
  ["/bridge/action-bridge", "/bridge/action-bridge.html"],
  ["/free-evaluation", "/free-evaluation.html"],
]);

function textResponse(request, status, text, extra = {}) {
  return new Response(request.method === "HEAD" ? null : text, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
      ...extra,
    },
  });
}

export default {
  async fetch(request) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return textResponse(request, 405, "Method Not Allowed", { Allow: "GET, HEAD" });
    }
    const path = new URL(request.url).pathname;
    const key = aliases.get(path) || path;
    const asset = assets.get(key);
    if (!asset) return textResponse(request, 404, "Not Found");

    const [type, length, binary, content] = asset;
    const headers = new Headers({
      "Content-Type": type,
      "Content-Length": String(length),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-cache",
    });
    if (publicCors.has(key)) headers.set("Access-Control-Allow-Origin", "*");
    if (key === "/runtime/sandbox-worker.js") {
      headers.set("Content-Security-Policy", sandboxCsp);
    }
    if (key === "/free-evaluation.html") {
      headers.set("Cache-Control", "no-store");
      headers.set("Referrer-Policy", "no-referrer");
      headers.set("Content-Security-Policy", "default-src 'none'; script-src 'self'; connect-src 'self' https://openrouter.ai; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'");
    }
    // No global frame restriction: consent bridge must be embeddable.
    // Never interpret request Origin, body, or arbitrary paths to grant access.
    const body = request.method === "HEAD" ? null
      : binary ? Uint8Array.from(atob(content), ch => ch.charCodeAt(0)) : content;
    return new Response(body, { status: 200, headers });
  },
};
