import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft,
  Hash,
  Send,
  Search,
  Plus,
  LogOut,
  MessageCircle,
  Wifi,
  WifiOff,
  Settings,
  X,
} from "lucide-react";
import "./style.css";
import { bindMobileViewport } from "./mobile-viewport.js";

const isNative = window.Capacitor?.isNativePlatform?.() || false;
if (import.meta.env.PROD && !isNative && window.isSecureContext && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/service-worker.js").catch(console.warn);
  });
}

function InstallHint() {
  const [prompt, setPrompt] = useState(null);
  const [installed, setInstalled] = useState(
    window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true,
  );
  useEffect(() => {
    const capture = event => { event.preventDefault(); setPrompt(event); };
    const done = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", done);
    return () => {
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", done);
    };
  }, []);
  if (isNative || installed) return null;
  return <details className="install-hint">
    <summary>Установить приложение</summary>
    {prompt ? <button className="primary" onClick={async () => {
      await prompt.prompt(); await prompt.userChoice; setPrompt(null);
    }}>Добавить Unik Chat</button> :
      <p>На iPhone открой Safari → «Поделиться» → «На экран Домой» → «Добавить». На Android или ПК используй меню установки браузера.</p>}
    {!window.isSecureContext && <p>Для полноценной установки и офлайн-запуска нужен HTTPS.</p>}
  </details>;
}

const initialBase =
  localStorage.getItem("unik-server") || import.meta.env.VITE_API_URL || "";
const time = (value) =>
  new Date(value).toLocaleTimeString("ru", {
    hour: "2-digit",
    minute: "2-digit",
  });
const initials = (name) => name?.slice(0, 2).toUpperCase();
const merge = (a, b) =>
  [...new Map([...a, ...b].map((m) => [m.id, m])).values()].sort((a, b) =>
    BigInt(a.id) < BigInt(b.id) ? -1 : BigInt(a.id) > BigInt(b.id) ? 1 : 0,
  );
function App() {
  const [base, setBase] = useState(initialBase),
    [token, setToken] = useState(localStorage.getItem("unik-token") || ""),
    [user, setUser] = useState(null);
  const [channels, setChannels] = useState([]),
    [selected, setSelected] = useState(null),
    [messages, setMessages] = useState([]),
    [draft, setDraft] = useState("");
  const [error, setError] = useState(""),
    [connected, setConnected] = useState(false),
    [mode, setMode] = useState("login"),
    [username, setUsername] = useState(""),
    [password, setPassword] = useState("");
  const [mobileChat, setMobileChat] = useState(false),
    [modal, setModal] = useState(""),
    [channelName, setChannelName] = useState(""),
    [description, setDescription] = useState(""),
    [query, setQuery] = useState(""),
    [results, setResults] = useState(null),
    [busy, setBusy] = useState(false),
    [hasOlder, setHasOlder] = useState(false),
    [serverInput, setServerInput] = useState(base);
  const active = useRef(null),
    list = useRef(null),
    loadingMessages = useRef(0),
    scrollNext = useRef(true);
  active.current = selected;
  useEffect(() => bindMobileViewport(() => list.current), []);
  const api = async (url, options = {}) => {
    const res = await fetch(base + url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...options.headers,
      },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Ошибка сети");
    return data;
  };
  const problem = (e) =>
    setError(e.message || "Не удалось соединиться с сервером");
  const logout = () => {
    localStorage.removeItem("unik-token");
    setToken("");
    setUser(null);
    setChannels([]);
    setSelected(null);
    setMessages([]);
    setMobileChat(false);
    setError("");
  };
  async function login(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await api("/api/" + mode, {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      localStorage.setItem("unik-token", data.token);
      setToken(data.token);
      setUser(data.user);
      setPassword("");
    } catch (e) {
      problem(e);
    } finally {
      setBusy(false);
    }
  }
  async function refreshChannels() {
    const data = await api("/api/channels");
    setChannels(data);
    setSelected((s) => s ?? data[0]?.id ?? null);
  }
  async function refreshMessages(id) {
    if (!id) return;
    const generation = ++loadingMessages.current;
    try {
      const data = await api("/api/channels/" + id + "/messages");
      if (generation === loadingMessages.current && active.current === id) {
        setMessages((old) => merge(old, data));
        setHasOlder(data.length === 50);
      }
    } catch (e) {
      problem(e);
    }
  }
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    api("/api/me")
      .then((u) => {
        if (!cancelled) setUser(u);
      })
      .catch((e) => {
        if (!cancelled) problem(e);
      });
    refreshChannels().catch(problem);
    return () => {
      cancelled = true;
    };
  }, [token, base]);
  useEffect(() => {
    setMessages([]);
    setHasOlder(false);
    setError("");
    scrollNext.current = true;
    if (token && selected) refreshMessages(selected);
  }, [selected, token, base]);
  useEffect(() => {
    if (!token) return;
    let stop = false,
      ws,
      timer;
    function connect() {
      if (stop) return;
      const url = new URL(base || location.origin);
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      url.pathname = "/ws";
      ws = new WebSocket(url);
      ws.onopen = () => ws.send(JSON.stringify({ token }));
      ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.type === "ready") {
          setConnected(true);
          refreshChannels().catch(problem);
          refreshMessages(active.current);
        }
        if (data.type === "channel")
          setChannels((old) =>
            old.some((c) => c.id === data.channel.id)
              ? old
              : [...old, data.channel],
          );
        if (data.type === "message") {
          const m = data.message;
          setChannels((old) =>
            old.map((c) =>
              c.id === m.channel_id
                ? { ...c, last_message: m.body, last_at: m.created_at }
                : c,
            ),
          );
          if (active.current === m.channel_id) {
            scrollNext.current = true;
            setMessages((old) => merge(old, [m]));
          }
        }
      };
      ws.onclose = () => {
        setConnected(false);
        if (!stop) timer = setTimeout(connect, 2500);
      };
      ws.onerror = () => ws.close();
    }
    try {
      connect();
    } catch (e) {
      problem(e);
    }
    return () => {
      stop = true;
      clearTimeout(timer);
      ws?.close();
      setConnected(false);
    };
  }, [token, base]);
  useEffect(() => {
    if (scrollNext.current) {
      if (list.current) list.current.scrollTop = list.current.scrollHeight;
      scrollNext.current = false;
    }
  }, [messages]);
  async function send(e) {
    e.preventDefault();
    const body = draft.trim(),
      id = selected;
    if (!body || busy || !id) return;
    setBusy(true);
    setError("");
    try {
      const m = await api("/api/channels/" + id + "/messages", {
        method: "POST",
        body: JSON.stringify({ body }),
      });
      if (active.current === id) {
        scrollNext.current = true;
        setMessages((old) => merge(old, [m]));
      }
      setDraft("");
    } catch (e) {
      problem(e);
    } finally {
      setBusy(false);
    }
  }
  async function older() {
    if (!messages.length) return;
    const id = selected,
      prev = list.current?.scrollHeight;
    try {
      const data = await api(
        "/api/channels/" + id + "/messages?before=" + messages[0].id,
      );
      if (active.current !== id) return;
      setHasOlder(data.length === 50);
      setMessages((old) => merge(old, data));
      requestAnimationFrame(() => {
        if (list.current)
          list.current.scrollTop = list.current.scrollHeight - prev;
      });
    } catch (e) {
      problem(e);
    }
  }
  async function createChannel(e) {
    e.preventDefault();
    try {
      const channel = await api("/api/channels", {
        method: "POST",
        body: JSON.stringify({ name: channelName, description }),
      });
      setChannels((old) =>
        old.some((c) => c.id === channel.id) ? old : [...old, channel],
      );
      select(channel.id);
      setModal("");
      setChannelName("");
      setDescription("");
    } catch (e) {
      problem(e);
    }
  }
  function select(id) {
    setSelected(id);
    setMobileChat(true);
    setResults(null);
    setDraft("");
  }
  async function search(e) {
    e.preventDefault();
    try {
      setResults(await api("/api/search?q=" + encodeURIComponent(query)));
      setMobileChat(true);
    } catch (e) {
      problem(e);
    }
  }
  function saveServer(e) {
    e.preventDefault();
    try {
      const value = serverInput.trim().replace(/\/$/, "");
      if (value && !/^https?:\/\//.test(value))
        throw new Error("Укажите http:// или https://");
      if (value) new URL(value);
      localStorage.setItem("unik-server", value);
      setBase(value);
      setModal("");
      logout();
    } catch (e) {
      problem(e);
    }
  }
  const channel = channels.find((c) => c.id === selected);
  return (
    <>
      {!token || !user ? (
        <main className="auth">
          <section className="auth-card">
            <div className="logo">
              <MessageCircle size={24} /> unik<span> / chat</span>
            </div>
            <h1>{mode === "login" ? "С возвращением" : "Создай аккаунт"}</h1>
            <p>Один чат. Все твои устройства.</p>
            <form onSubmit={login}>
              <label>
                Имя пользователя
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  minLength={3}
                  maxLength={32}
                  placeholder="username"
                  autoComplete="username"
                />
              </label>
              <label>
                Пароль
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  placeholder="••••••••"
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                />
              </label>
              <button className="primary" disabled={busy}>
                {mode === "login" ? "Войти" : "Зарегистрироваться"}
              </button>
            </form>
            {error && <p className="error">{error}</p>}
            <button
              className="text-btn"
              onClick={() => {
                setMode(mode === "login" ? "register" : "login");
                setError("");
              }}
            >
              {mode === "login"
                ? "Нет аккаунта? Регистрация"
                : "Уже есть аккаунт? Войти"}
            </button>
            <button
              className="text-btn muted"
              onClick={() => {
                setServerInput(base);
                setModal("server");
              }}
            >
              <Settings size={15} /> Адрес сервера
            </button>
            <InstallHint />
          </section>
        </main>
      ) : (
        <main className={"shell " + (mobileChat ? "show-chat" : "")}>
          <aside className="sidebar">
            <div className="brand">
              <div className="logo">
                <MessageCircle size={23} /> unik<span> / chat</span>
              </div>
              <button
                className="icon"
                title="Сервер"
                onClick={() => {
                  setServerInput(base);
                  setModal("server");
                }}
              >
                <Settings size={19} />
              </button>
            </div>
            <InstallHint />
            <form className="search" onSubmit={search}>
              <Search size={18} />
              <input
                placeholder="Поиск сообщений"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </form>
            <div className="section-title">
              КАНАЛЫ{" "}
              <button
                className="icon"
                title="Создать канал"
                onClick={() => setModal("channel")}
              >
                <Plus size={19} />
              </button>
            </div>
            <nav>
              {channels.map((c) => (
                <button
                  key={c.id}
                  className={"channel " + (selected === c.id ? "active" : "")}
                  onClick={() => select(c.id)}
                >
                  <span className="channel-icon">
                    <Hash size={22} />
                  </span>
                  <span className="channel-copy">
                    <b>{c.name}</b>
                    <small>
                      {c.last_message || c.description || "Нет сообщений"}
                    </small>
                  </span>
                  {c.last_at && <time>{time(c.last_at)}</time>}
                </button>
              ))}
            </nav>
            <div className="profile">
              <div className="avatar">{initials(user.username)}</div>
              <div>
                <b>{user.username}</b>
                <small>{connected ? "В сети" : "Подключение…"}</small>
              </div>
              <button className="icon" title="Выйти" onClick={logout}>
                <LogOut size={19} />
              </button>
            </div>
          </aside>
          <section className="conversation">
            <header>
              <button
                className="icon back"
                onClick={() => {
                  setMobileChat(false);
                  setResults(null);
                }}
              >
                <ArrowLeft />
              </button>
              <div className="channel-icon">
                <Hash />
              </div>
              <div className="heading">
                <h2>
                  {results
                    ? "Результаты поиска"
                    : channel?.name || "Выберите канал"}
                </h2>
                <p>{results ? query : channel?.description || "Общий чат"}</p>
              </div>
              <span className="status">
                {connected ? <Wifi size={17} /> : <WifiOff size={17} />}
                <span>{connected ? "Online" : "Offline"}</span>
              </span>
            </header>
            {error && (
              <div className="error banner">
                {error}
                <button className="icon" onClick={() => setError("")}>
                  <X size={16} />
                </button>
              </div>
            )}
            <div className="message-list" ref={list}>
              {results ? (
                <>
                  <button className="text-btn" onClick={() => setResults(null)}>
                    ← Назад к чату
                  </button>
                  {results.length === 0 && (
                    <div className="empty">Ничего не найдено</div>
                  )}
                  {results.map((m) => (
                    <button
                      className="result"
                      key={m.id}
                      onClick={() => select(m.channel_id)}
                    >
                      <b>
                        #{m.channel_name} · {m.username}
                      </b>
                      <p>{m.body}</p>
                    </button>
                  ))}
                </>
              ) : (
                <>
                  {hasOlder && (
                    <button className="text-btn more" onClick={older}>
                      Загрузить предыдущие
                    </button>
                  )}
                  {!messages.length && (
                    <div className="empty">
                      <MessageCircle size={42} />
                      <h3>Начни разговор</h3>
                      <p>Отправь первое сообщение в канал.</p>
                    </div>
                  )}
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={
                        "message " + (m.user_id === user.id ? "own" : "")
                      }
                    >
                      <div className="avatar">{initials(m.username)}</div>
                      <div className="bubble">
                        <b>{m.username}</b>
                        <p>{m.body}</p>
                        <time>{time(m.created_at)}</time>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
            {!results && (
              <form className="composer" onSubmit={send}>
                <textarea
                  rows={1}
                  value={draft}
                  maxLength={4000}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Написать сообщение…"
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      send(e);
                    }
                  }}
                />
                <button
                  className="send"
                  type="submit"
                  disabled={!draft.trim() || busy || !selected}
                  title="Отправить"
                >
                  <Send size={22} />
                </button>
              </form>
            )}
          </section>
        </main>
      )}
      {modal && (
        <div className="overlay">
          <section className="dialog">
            <button className="icon close" onClick={() => setModal("")}>
              <X />
            </button>
            <h2>{modal === "channel" ? "Новый канал" : "Адрес сервера"}</h2>
            {modal === "channel" ? (
              <form onSubmit={createChannel}>
                <label>
                  Название
                  <input
                    autoFocus
                    required
                    maxLength={64}
                    value={channelName}
                    onChange={(e) => setChannelName(e.target.value)}
                  />
                </label>
                <label>
                  Описание
                  <input
                    maxLength={250}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </label>
                <button className="primary">Создать</button>
              </form>
            ) : (
              <form onSubmit={saveServer}>
                <label>
                  URL сервера
                  <input
                    placeholder="http://192.168.1.10:3000"
                    value={serverInput}
                    onChange={(e) => setServerInput(e.target.value)}
                  />
                </label>
                <p className="muted">Пустое значение — текущий веб-сервер.</p>
                <button className="primary">Сохранить</button>
              </form>
            )}
            {error && <p className="error">{error}</p>}
          </section>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
