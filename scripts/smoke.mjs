import assert from "node:assert/strict";
const base = process.env.UNIK_URL || "http://127.0.0.1:3000";
async function api(path, body, token, status = 200) {
  const res = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  assert.equal(res.status, status, path);
  return res.json();
}
assert.equal((await api("/api/health")).status, "ok");
await api("/api/channels", null, null, 401);
const username = "test_" + Date.now(),
  password = "test-password-123";
const { token, user } = await api(
  "/api/register",
  { username, password },
  null,
  201,
);
assert.equal(
  (await api("/api/login", { username, password })).user.id,
  user.id,
);
const channels = await api("/api/channels", null, token);
assert.ok(channels.length);
const channel = await api(
  "/api/channels",
  { name: "test_" + Date.now(), description: "Integration test" },
  token,
  201,
);
const url = new URL(base);
url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
url.pathname = "/ws";
const socket = new WebSocket(url);
const ready = new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(Error("WebSocket timed out")), 5000);
  socket.addEventListener("open", () => socket.send(JSON.stringify({ token })));
  socket.addEventListener("message", (e) => {
    if (JSON.parse(e.data).type === "ready") {
      clearTimeout(timer);
      resolve();
    }
  });
  socket.addEventListener("error", () => reject(Error("WebSocket error")));
});
try {
  await ready;
  const body = "testmessage" + Date.now();
  const received = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("No realtime event")), 5000);
    socket.addEventListener("message", (e) => {
      const event = JSON.parse(e.data);
      if (event.type === "message" && event.message.body === body) {
        clearTimeout(timer);
        resolve(event.message);
      }
    });
  });
  const sent = await api(
    "/api/channels/" + channel.id + "/messages",
    { body },
    token,
    201,
  );
  assert.equal((await received).id, sent.id);
  const history = await api(
    "/api/channels/" + channel.id + "/messages",
    null,
    token,
  );
  assert.ok(history.some((m) => m.id === sent.id));
  let found = false;
  for (let i = 0; i < 8 && !found; i++) {
    const results = await api("/api/search?q=" + body, null, token);
    found = results.some((m) => m.id === sent.id);
    if (!found) await new Promise((r) => setTimeout(r, 1000));
  }
  assert.ok(found, "Search result");
  await api(
    "/api/channels/" + channel.id + "/messages",
    { body: " " },
    token,
    400,
  );
  console.log(
    "PASS: health, auth, channels, message persistence, realtime, search, validation",
  );
} finally {
  socket.close();
}
