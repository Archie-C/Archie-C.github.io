import { attr, clean, all, has, label } from "./html.mjs";
export function indexPage(p, doc) {
  const sections = [];
  let section = { heading: "", id: "", text: p.description };
  sections.push(section);
  function visit(n) {
    const tag = n.tagName;
    if (
      [
        "style",
        "script",
        "nav",
        "aside",
        "dialog",
        "svg",
        "pre",
        "button",
        "input",
        "select",
        "textarea",
        "template",
        "footer",
        "h1",
      ].includes(tag) ||
      has(n, "crumb") ||
      has(n, "skip-site") ||
      has(n, "endbar") ||
      has(n, "topbar") ||
      has(n, "course-topbar")
    )
      return;
    if (["h2", "h3", "h4"].includes(tag)) {
      section = {
        heading: label(n),
        id: attr(n, "id") || attr(n.parentNode, "id") || "",
        text: "",
      };
      sections.push(section);
      return;
    }
    if (n.nodeName === "#text") section.text += " " + n.value;
    for (const child of n.childNodes || []) visit(child);
  }
  visit(all(doc, "body")[0]);
  return {
    url: p.url,
    title: (p.number && p.topic ? p.number + " · " : "") + p.title,
    topic: p.topic?.title || "Deep Learning",
    ...(p.deck ? { deck: true } : {}),
    sections: sections.map((s) => [s.heading, s.id, clean(s.text)]),
  };
}
