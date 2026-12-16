import { parse } from "parse5";
import { readFileSync } from "node:fs";
export const read = (path) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");
export const dom = (html) => parse(html, { sourceCodeLocationInfo: true });
export function* walk(node) {
  yield node;
  for (const child of node.childNodes || []) yield* walk(child);
}
export const all = (node, tag) =>
  [...walk(node)].filter((n) => n.tagName === tag);
export const attr = (node, key) =>
  node?.attrs?.find((a) => a.name === key)?.value;
export const has = (node, name) =>
  attr(node, "class")?.split(/\s+/).includes(name);
export const clean = (s) => s.replace(/\s+/g, " ").trim();
export function content(node) {
  if (
    !node ||
    [
      "style",
      "script",
      "svg",
      "nav",
      "aside",
      "pre",
      "button",
      "select",
      "footer",
      "dialog",
      "template",
    ].includes(node.tagName)
  )
    return "";
  return node.value ?? (node.childNodes || []).map(content).join("");
}
export const label = (n) => clean(content(n)).replace(/\.$/, "");
export const esc = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
