const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
let window;
const config = () => path.join(app.getPath("userData"), "server.json");
function validate(value) {
  const url = new URL(value);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw Error("Invalid server");
  return url.origin;
}
function connect(value) {
  const server = validate(value);
  fs.writeFileSync(config(), JSON.stringify({ server }));
  window.loadURL(server);
}
app.whenReady().then(() => {
  window = new BrowserWindow({
    title: "Unik Chat",
    width: 1150,
    height: 760,
    minWidth: 420,
    minHeight: 580,
    backgroundColor: "#101621",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith("http://") && !url.startsWith("https://"))
      event.preventDefault();
  });
  const { Menu } = require("electron");
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "Unik",
        submenu: [
          {
            label: "Подключиться к серверу",
            click: () => window.loadFile("connect.html"),
          },
          { role: "reload" },
          { role: "quit" },
        ],
      },
    ]),
  );
  window.webContents.on("will-navigate", (event, url) => {
    if (url.startsWith("https://unik.invalid/connect?")) {
      event.preventDefault();
      try {
        connect(new URL(url).searchParams.get("server"));
      } catch {
        window.loadFile("connect.html");
      }
    }
  });
  window.webContents.on("did-fail-load", (_event, code) => {
    if (code !== -3) window.loadFile("connect.html");
  });
  try {
    connect(
      process.env.UNIK_SERVER_URL ||
        JSON.parse(fs.readFileSync(config())).server,
    );
  } catch {
    window.loadFile("connect.html");
  }
});
app.on("window-all-closed", () => app.quit());
