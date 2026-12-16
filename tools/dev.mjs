import { watch } from "node:fs";
import { spawnSync } from "node:child_process";
import { serve } from "./server.mjs";

function build() {
  return spawnSync(process.execPath, ["tools/generate-site.mjs"], {
    stdio: "inherit",
  }).status;
}
if (build()) process.exit(1);
const { origin } = await serve(Number(process.env.PORT || 8000));
console.log("Preview at " + origin);
let timer;
watch(".", { recursive: true }, (_, path) => {
  if (!path) return;
  const name = path.replaceAll("\\", "/");
  if (
    !/^(tools\/.*\.(json|mjs)|((courses|contact|cv|research|projects|a-level|slides)\/.*)?index\.html)$/.test(
      name,
    ) ||
    name.includes("node_modules")
  )
    return;
  clearTimeout(timer);
  timer = setTimeout(build, 300);
});
