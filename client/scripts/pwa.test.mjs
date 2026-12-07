import test from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import vm from "node:vm";
const dist = new URL("../dist/", import.meta.url);
test("manifest and icons exist with correct dimensions", async () => {
  const manifest = JSON.parse(await readFile(new URL("manifest.webmanifest", dist)));
  assert.equal(manifest.display, "standalone");
  for (const [name, size] of [["icon-192.png",192],["icon-512.png",512],["apple-touch-icon.png",180]]) {
    const png = await readFile(new URL("icons/" + name, dist));
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
  }
});
test("worker precaches only built files and ignores API, cross-origin and POST", async () => {
  const worker = await readFile(new URL("service-worker.js",dist),"utf8");
  const events = {};
  let cached;
  vm.runInNewContext(worker, {URL, Set, self:{location:{origin:"https://unik.test"},addEventListener:(name, fn)=>events[name]=fn},caches:{open:async()=>({addAll:async f=>{cached=f;}})}});
  let pending;
  events.install({waitUntil:p=>pending=p});
  await pending;
  assert.ok(cached.includes("/index.html"));
  assert.ok(cached.some(p=>p.startsWith("/assets/")&&p.endsWith(".js")));
  for(const file of cached) await access(new URL("."+file,dist));
  for(const request of [
    {url:"https://unik.test/api/channels",method:"GET"},
    {url:"https://unik.test/ws",method:"GET"},
    {url:"https://different.test/index.html",method:"GET"},
    {url:"https://unik.test/index.html",method:"POST"},
  ]) events.fetch({request,respondWith:()=>assert.fail("Non-static request intercepted")});
});
