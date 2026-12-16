import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname } from "node:path";
import { read, dom } from "./html.mjs";
import { entries, origin, file, isCourse, course } from "./site.mjs";
import * as navigation from "./templates/navigation.mjs";
import { head } from "./templates/head.mjs";
import { assets } from "./assets.mjs";
import { indexPage } from "./generate-search.mjs";

const check = process.argv.includes("--check");
function output(path, value) {
  if (
    existsSync(path) &&
    (typeof value === "string"
      ? value === read(path)
      : value.equals(readFileSync(path)))
  )
    return;
  if (check) throw Error("Stale or missing " + path + ". Run npm run build.");
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, value);
}
const index = [];
for (const p of entries) {
  const path = file(p),
    source = read(path);
  const seen = new Set();
  const html = source.replace(
    /<!-- site:(\w+) -->[\s\S]*?<!-- \/site:\1 -->/g,
    (_, key) => {
      if (seen.has(key)) throw Error("Duplicate " + key + " in " + path);
      seen.add(key);
      const body = key === "head" ? head(p, source) : navigation[key](p);
      return `<!-- site:${key} -->\n${body}\n<!-- /site:${key} -->`;
    },
  );
  if (
    !seen.has("head") ||
    (isCourse(p) && !p.deck && !seen.has("header")) ||
    (p.lessons && !seen.has("outline")) ||
    (p === course && !seen.has("topics")) ||
    (p.name &&
      p.url !== "/a-level/" &&
      (!seen.has("rail") || !seen.has("footer"))) ||
    (p.topic?.lessons.includes(p) &&
      (!seen.has("lessons") || !seen.has("position") || !seen.has("sequence")))
  )
    throw Error("Missing template markers in " + path);
  output(path, html);
  if (isCourse(p)) index.push(indexPage(p, dom(html)));
}
output(course.url.slice(1) + "search-index.json", JSON.stringify(index) + "\n");
output(
  "sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map((p) => `  <url><loc>${origin + p.url}</loc></url>`).join("\n")}
</urlset>
`,
);
output(
  "robots.txt",
  `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`,
);
await assets(output);
console.log(
  `${entries.length} pages, ${index.length} course search entries. ` +
    (check ? "Generated files are current." : "Build complete."),
);
