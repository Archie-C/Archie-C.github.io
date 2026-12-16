import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";

export async function serve(port = 0) {
  const types = {
    html: "text/html",
    css: "text/css",
    js: "text/javascript",
    mjs: "text/javascript",
    json: "application/json",
    svg: "image/svg+xml",
    png: "image/png",
    woff2: "font/woff2",
    wasm: "application/wasm",
    pdf: "application/pdf",
    xml: "application/xml",
    csv: "text/csv",
  };
  const server = createServer(async (req, res) => {
    try {
      const url = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      );
      const path = resolve("." + url + (url.endsWith("/") ? "index.html" : ""));
      if (!path.startsWith(process.cwd() + sep) || /(^|[\\/])\./.test(url))
        throw Error();
      const data = await readFile(path);
      res.setHeader(
        "Content-Type",
        types[extname(path).slice(1)] || "application/octet-stream",
      );
      res.end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((done) => server.listen(port, "127.0.0.1", done));
  return { server, origin: "http://127.0.0.1:" + server.address().port };
}
