// A bounded benchmark for the locally running development stack only.
import { performance } from "node:perf_hooks";
const base = "http://127.0.0.1:" + Number(process.env.HTTP_PORT || 3000);
const count = Math.min(
  5000,
  Math.max(1, Math.floor(Number(process.argv[2] || 500))),
);
const concurrency = Math.min(
  20,
  Math.max(1, Math.floor(Number(process.argv[3] || 10))),
);
if (!Number.isFinite(count) || !Number.isFinite(concurrency))
  throw Error("Use numeric arguments");
async function post(path, body, token) {
  const begin = performance.now();
  const response = await fetch(base + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Error("HTTP " + response.status);
  return { data: await response.json(), ms: performance.now() - begin };
}
const suffix = Date.now(),
  {
    data: { token },
  } = await post("/api/register", {
    username: "load_" + suffix,
    password: "benchmark-" + suffix,
  });
const { data: channel } = await post(
  "/api/channels",
  { name: "load_" + suffix, description: "Local benchmark" },
  token,
);
const durations = [];
let errors = 0,
  next = 0;
const start = performance.now();
await Promise.all(
  Array.from({ length: concurrency }, async () => {
    while (next < count) {
      const i = next++;
      try {
        const r = await post(
          "/api/channels/" + channel.id + "/messages",
          { body: "Benchmark message " + i },
          token,
        );
        durations.push(r.ms);
      } catch {
        errors++;
      }
    }
  }),
);
const seconds = (performance.now() - start) / 1000;
durations.sort((a, b) => a - b);
console.log(
  JSON.stringify(
    {
      requested: count,
      successful: durations.length,
      errors,
      seconds: +seconds.toFixed(2),
      messagesPerSecond: +(durations.length / seconds).toFixed(2),
      p50Ms: Math.round(durations[Math.floor(durations.length * 0.5)] || 0),
      p95Ms: Math.round(durations[Math.floor(durations.length * 0.95)] || 0),
    },
    null,
    2,
  ),
);
if (errors) process.exitCode = 1;
