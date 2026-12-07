import express from "express";
import cors from "cors";
import helmet from "helmet";
import pg from "pg";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { WebSocketServer, WebSocket } from "ws";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { makeSearch } from "./search.js";

const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32)
  throw new Error("JWT_SECRET must contain at least 32 characters");
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 20 });
await db.query(
  await readFile(new URL("./schema.sql", import.meta.url), "utf8"),
);
const search = makeSearch(db, process.env.ELASTICSEARCH_URL);
const app = express();
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(",") ?? false }));
app.use(express.json({ limit: "24kb" }));
const server = createServer(app);
const sockets = new WebSocketServer({ server, path: "/ws", maxPayload: 4096 });
const tokenFor = (user) =>
  jwt.sign({ id: user.id, username: user.username }, secret, {
    expiresIn: "7d",
    algorithm: "HS256",
  });
const verify = (token) => jwt.verify(token, secret, { algorithms: ["HS256"] });
const auth = (req, res, next) => {
  try {
    req.user = verify(req.headers.authorization?.split(" ")[1]);
    next();
  } catch {
    res.status(401).json({ error: "Войдите в аккаунт" });
  }
};
const fail = (res, status, error) => res.status(status).json({ error });
const idValid = (id) => typeof id === "string" && /^[1-9]\d{0,17}$/.test(id);
const account = (body) =>
  typeof body?.username === "string" &&
  /^[\p{L}\p{N}_]{3,32}$/u.test(body.username) &&
  typeof body.password === "string" &&
  body.password.length >= 8 &&
  Buffer.byteLength(body.password) <= 72;
const safeUser = ({ id, username }) => ({ id, username });
app.get("/api/health", async (_req, res) => {
  await db.query("SELECT 1");
  res.json({ status: "ok" });
});
app.post("/api/register", async (req, res) => {
  if (!account(req.body))
    return fail(res, 400, "Имя: 3–32 символа, пароль: от 8 символов");
  const { username, password } = req.body;
  const hash = await bcrypt.hash(password, 12);
  const result = await db.query(
    "INSERT INTO users(username,password_hash) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING id,username",
    [username, hash],
  );
  if (!result.rowCount) return fail(res, 409, "Имя уже занято");
  const user = result.rows[0];
  res.status(201).json({ user, token: tokenFor(user) });
});
app.post("/api/login", async (req, res) => {
  if (!account(req.body)) return fail(res, 400, "Проверьте имя и пароль");
  const result = await db.query("SELECT * FROM users WHERE username=$1", [
    req.body.username,
  ]);
  const user = result.rows[0];
  if (!user || !(await bcrypt.compare(req.body.password, user.password_hash)))
    return fail(res, 401, "Неверное имя или пароль");
  res.json({ user: safeUser(user), token: tokenFor(user) });
});
app.get("/api/me", auth, (req, res) => res.json(safeUser(req.user)));
app.get("/api/channels", auth, async (_req, res) => {
  const { rows } = await db.query(
    "SELECT c.*, m.body AS last_message,m.created_at AS last_at FROM channels c LEFT JOIN LATERAL (SELECT body,created_at FROM messages WHERE channel_id=c.id ORDER BY id DESC LIMIT 1) m ON true ORDER BY c.id",
  );
  res.json(rows);
});
app.post("/api/channels", auth, async (req, res) => {
  const name = req.body?.name?.trim?.(),
    description = req.body?.description ?? "";
  if (
    typeof name !== "string" ||
    !name ||
    name.length > 64 ||
    typeof description !== "string" ||
    description.length > 250
  )
    return fail(res, 400, "Некорректное название или описание");
  const { rows } = await db.query(
    "INSERT INTO channels(name,description) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING *",
    [name, description],
  );
  if (!rows.length) return fail(res, 409, "Канал уже существует");
  broadcast({ type: "channel", channel: rows[0] });
  res.status(201).json(rows[0]);
});
app.get("/api/channels/:id/messages", auth, async (req, res) => {
  const id = req.params.id,
    before = req.query.before;
  if (!idValid(id) || (before !== undefined && !idValid(before)))
    return fail(res, 400, "Некорректный ID");
  const { rows } = await db.query(
    "SELECT m.*,u.username FROM messages m JOIN users u ON u.id=m.user_id WHERE channel_id=$1 AND ($2::bigint IS NULL OR m.id<$2) ORDER BY m.id DESC LIMIT 50",
    [id, before ?? null],
  );
  res.json(rows.reverse());
});
app.post("/api/channels/:id/messages", auth, async (req, res) => {
  const id = req.params.id,
    body = req.body?.body;
  if (
    !idValid(id) ||
    typeof body !== "string" ||
    !body.trim() ||
    body.length > 4000
  )
    return fail(res, 400, "Сообщение должно содержать 1–4000 символов");
  const { rows } = await db.query(
    "INSERT INTO messages(channel_id,user_id,body) SELECT id,$2,$3 FROM channels WHERE id=$1 RETURNING *",
    [id, req.user.id, body.trim()],
  );
  if (!rows.length) return fail(res, 404, "Канал не найден");
  const message = { ...rows[0], username: req.user.username };
  broadcast({ type: "message", message });
  res.status(201).json(message);
});
app.get("/api/search", auth, async (req, res) => {
  const q = req.query.q;
  if (typeof q !== "string" || !q.trim() || q.length > 200)
    return fail(res, 400, "Введите поисковый запрос");
  res.json(await search(q));
});
function broadcast(event) {
  const data = JSON.stringify(event);
  for (const ws of sockets.clients)
    if (
      ws.readyState === WebSocket.OPEN &&
      ws.user &&
      ws.bufferedAmount < 1024 * 1024
    )
      ws.send(data);
}
sockets.on("connection", (ws) => {
  const timer = setTimeout(
    () => ws.close(1008, "Authentication required"),
    5000,
  );
  ws.on("message", (raw) => {
    if (ws.user) return;
    try {
      const data = JSON.parse(raw);
      ws.user = verify(data.token);
      clearTimeout(timer);
      ws.send(JSON.stringify({ type: "ready" }));
    } catch {
      ws.close(1008, "Invalid token");
    }
  });
  ws.on("close", () => clearTimeout(timer));
  ws.on("error", () => {});
  ws.alive = true;
  ws.on("pong", () => (ws.alive = true));
});
const heartbeat = setInterval(() => {
  for (const ws of sockets.clients) {
    if (!ws.alive) {
      ws.terminate();
      continue;
    }
    ws.alive = false;
    ws.ping();
  }
}, 30000);
heartbeat.unref();
if (process.env.STATIC_DIR) {
  app.use(express.static(process.env.STATIC_DIR, {
    setHeaders(res, file) {
      if (file.endsWith("service-worker.js") || file.endsWith("index.html") || file.endsWith("manifest.webmanifest")) {
        res.setHeader("Cache-Control", "no-cache");
      }
    },
  }));
  app.get("/", (_req, res) =>
    res.sendFile(path.resolve(process.env.STATIC_DIR, "index.html")),
  );
}
app.use((err, _req, res, _next) => {
  console.error(err.message);
  if (!res.headersSent)
    res
      .status(err.status === 400 ? 400 : 500)
      .json({ error: "Ошибка обработки запроса" });
});
server.listen(Number(process.env.PORT ?? 3000), "0.0.0.0", () =>
  console.log("Unik API ready"),
);
