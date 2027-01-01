// Render the same-origin, fixed public specimen before visitors meet the agents.
// This module never imports or reads local workspace state.
const target = document.getElementById("public-wire-content");
const el = (name, text, className) => {
  const node = document.createElement(name);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};
async function renderPublicWire() {
  if (!target) return;
  try {
    const response = await fetch(new URL("./public-edition.json", import.meta.url));
    if (!response.ok) throw new Error("Packet unavailable");
    const packet = await response.json();
    if (!Array.isArray(packet.sources) || !Array.isArray(packet.claims)) throw new Error("Invalid packet");
    const title = el("h3", packet.title);
    const label = el("p", packet.label, "wire-warning");
    const note = el("p", packet.note, "wire-note");
    const claimList = el("div", undefined, "wire-claims");
    for (const claim of packet.claims) {
      const line = el("article");
      line.append(el("span", claim.sourceId, "wire-index"), el("p", claim.claim));
      const evidence = el("details");
      evidence.append(el("summary", "Read exact linked wording"), el("blockquote", claim.quote));
      line.append(evidence);
      claimList.append(line);
    }
    const sourceBook = el("details", undefined, "wire-sources");
    sourceBook.append(el("summary", "Read all " + packet.sources.length + " shared source excerpts"));
    for (const source of packet.sources) {
      const record = el("section");
      record.append(el("h4", source.id + " / " + source.title), el("p", source.text));
      if (source.url) {
        const link = el("p", source.url);
        record.append(link);
      }
      sourceBook.append(record);
    }
    target.replaceChildren(title, label, note, claimList, sourceBook);
  } catch {
    target.replaceChildren(el("p", "The public packet could not load. Use the exact shared packet link above.", "muted"));
  }
}
renderPublicWire();
