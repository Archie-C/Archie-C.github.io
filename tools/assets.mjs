import { readFileSync } from "node:fs";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import woff from "wawoff2";
import { read, esc } from "./html.mjs";
import { pages, course, imageKey } from "./site.mjs";

export async function assets(output) {
  // Use one renderer across operating systems for byte-identical PNG checks.
  await initWasm(
    readFileSync(
      new URL(import.meta.resolve("@resvg/resvg-wasm/index_bg.wasm")),
    ),
  );
  const root = "design_system/fonts/";
  const styles = [];
  for (const [name, font, axis] of [
    ["inter", "Inter", "wght"],
    ["jetbrains-mono", "JetBrains Mono", "wght"],
    ["source-serif-4", "Source Serif 4", "standard"],
  ]) {
    const dir = "node_modules/@fontsource-variable/" + name + "/";
    output(root + name + "-LICENSE.txt", read(dir + "LICENSE"));
    for (const style of ["normal", "italic"]) {
      const css = read(
        dir + axis + (style === "normal" ? "" : "-italic") + ".css",
      );
      for (const rule of css.match(/@font-face\s*\{[^}]+\}/g)) {
        const file = rule.match(/files\/(.*?\.woff2)/)[1];
        if (!file.startsWith(name + "-latin-")) continue;
        output(root + file, readFileSync(dir + "files/" + file));
        styles.push(
          rule
            .replace("./files/", "./")
            .replace(/font-family: .*?;/, "font-family: '" + font + "';"),
        );
      }
    }
  }
  output(root + "local.css", styles.join("\n") + "\n");
  const fontBuffers = [];
  for (const name of ["inter", "jetbrains-mono"]) {
    const bytes = readFileSync(root + name + "-latin-wght-normal.woff2");
    fontBuffers.push(Uint8Array.from(await woff.decompress(bytes)));
  }
  for (const p of [...pages, course, ...course.topics]) {
    const section = p.number
      ? "DEEP LEARNING   /   " + p.number
      : "ARCHIE CARPENTER";
    const lines =
      p === course
        ? ["Machine Learning", "& Deep Learning"]
        : p.url === "/"
          ? ["Machine Learning", "Researcher & Educator"]
          : [p.title];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <rect width="1200" height="630" fill="#F6F1E7"/>
  <g fill="#4d3089" font-family="JetBrains Mono"><text x="78" y="115" font-size="56">a.c</text>
  <text x="1120" y="107" text-anchor="end" font-size="26">${section}</text></g>
  <path d="M80 164H1120M80 500H1120" stroke="#bdb097" stroke-width="2"/>
  <g font-family="Inter" fill="#15120B">${lines.map((line, i) => `<text x="76" y="${lines.length === 1 ? 360 : 305 + i * 102}" font-size="88">${esc(line)}</text>`).join("")}</g>
  <text x="80" y="566" font-family="JetBrains Mono" font-size="26" fill="#6b6149">Archie Carpenter   /   archie-c.github.io</text>
  </svg>`;
    const renderer = new Resvg(svg, {
      font: { fontBuffers, loadSystemFonts: false },
    });
    const image = renderer.render();
    output(
      "design_system/social/" + imageKey(p) + ".png",
      Buffer.from(image.asPng()),
    );
    image.free();
    renderer.free();
  }
}
