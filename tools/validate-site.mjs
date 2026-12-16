import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { all, attr, read, dom, label, walk } from "./html.mjs";
import { entries, origin, file, isCourse } from "./site.mjs";

const paths = new Set(
  execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { encoding: "utf8" },
  )
    .split("\0")
    .filter(Boolean),
);
const docs = new Map(),
  titles = new Set(),
  descriptions = new Set();
for (const path of paths) {
  if (path.endsWith(".html") && !path.startsWith(".")) {
    const doc = dom(read(path));
    const ids = new Set(
      [...walk(doc)].map((n) => attr(n, "id")).filter(Boolean),
    );
    docs.set(path, { doc, ids });
    if (path.startsWith("courses/") && path.endsWith("index.html"))
      assert(
        entries.some((p) => file(p) === path),
        "Unregistered course page " + path,
      );
  }
}
for (const p of entries) {
  const path = file(p),
    { doc } = docs.get(path);
  const title = all(all(doc, "head")[0], "title"),
    description = all(doc, "meta").filter(
      (n) => attr(n, "name") === "description",
    );
  assert(
    title.length === 1 && label(title[0]) && !titles.has(label(title[0])),
    "Missing or duplicate title " + path,
  );
  titles.add(label(title[0]));
  assert(
    description.length === 1 &&
      p.description &&
      !descriptions.has(p.description),
    "Missing or duplicate description " + path,
  );
  descriptions.add(p.description);
  const canonical = all(doc, "link").filter(
    (n) => attr(n, "rel") === "canonical",
  );
  assert(
    canonical.length === 1 && attr(canonical[0], "href") === origin + p.url,
    "Canonical " + path,
  );
  if (isCourse(p) && !p.deck) {
    assert.equal(all(doc, "h1").length, 1, path);
    assert.equal(
      all(doc, "button").filter((n) => attr(n, "class") === "search-open")
        .length,
      1,
      path,
    );
  }
  if (p.topic?.lessons.includes(p)) {
    const nav = all(doc, "nav").find(
      (n) => attr(n, "aria-label") === "Lesson navigation",
    );
    assert(all(nav, "a").length >= 2, path);
  }
}
const graph = new Map();
let count = 0;
for (const [path, { doc }] of docs) {
  const links = new Set();
  graph.set(path, links);
  for (const el of walk(doc)) {
    const raw =
      attr(el, "href") ||
      attr(el, "src") ||
      (attr(el, "property") === "og:image" && attr(el, "content"));
    if (!raw) continue;
    const url = new URL(raw, origin + "/" + path);
    if (url.origin !== origin) continue;
    const dest =
      decodeURIComponent(url.pathname.slice(1)) +
      (url.pathname.endsWith("/") ? "index.html" : "");
    assert(paths.has(dest), path + " missing " + raw);
    if (el.tagName === "a") links.add(dest);
    const id = decodeURIComponent(url.hash.slice(1));
    if (id && docs.has(dest) && !docs.get(dest).ids.has(id)) {
      const router =
        ["a-level/index.html", "admin/index.html"].includes(dest) &&
        attr(el.parentNode, "id") === "navigation";
      const deck =
        id.startsWith("/") &&
        (dest.startsWith("slides/") ||
          dest.endsWith("regression-exercises.html"));
      assert(router || deck, path + " unresolved " + raw);
    }
    count++;
  }
}
const seen = new Set(["index.html"]);
for (const path of seen)
  for (const link of graph.get(path) || []) seen.add(link);
for (const p of entries) assert(seen.has(file(p)), "Unreachable " + p.url);
console.log(
  `${docs.size} HTML files, ${count} local references and ${titles.size} reachable public pages checked.`,
);
