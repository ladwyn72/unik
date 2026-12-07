import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
const dist = new URL("../dist/", import.meta.url);
const files = (await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile() && entry.name !== "service-worker.js")
  .map(entry => "/" + path.relative(fileURLToPath(dist), path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
  .sort();
const hash = createHash("sha256");
for (const file of files) {
  hash.update(file);
  hash.update(await readFile(new URL("." + file, dist)));
}
const template = await readFile(new URL("./service-worker.template.js", import.meta.url), "utf8");
hash.update(template);
const version = hash.digest("hex").slice(0, 16);
await writeFile(new URL("service-worker.js", dist), template
  .replace("__BUILD_CACHE__", JSON.stringify("unik-shell-" + version))
  .replace("__BUILD_FILES__", JSON.stringify(files)));
console.log("PWA built:", version, files.length, "static files");
