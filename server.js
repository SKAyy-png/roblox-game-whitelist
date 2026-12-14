require("dotenv").config();

const express = require("express");
const session = require("express-session");
const SQLiteStore = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");

const app = express();
const db = new SQLiteStore(process.env.DB_PATH || "data.sqlite");

const required = ["SESSION_SECRET", "ADMIN_USERNAME", "ADMIN_PASSWORD_HASH", "ROBLOX_API_KEY"];
for (const key of required) {
  if (!process.env[key] || process.env[key].includes("replace-with") ||
      process.env[key].includes("PASTE_")) {
    console.error(`Missing or placeholder environment variable: ${key}`);
    process.exit(1);
  }
}
if (process.env.SESSION_SECRET.length < 32 || process.env.ROBLOX_API_KEY.length < 32) {
  console.error("SESSION_SECRET and ROBLOX_API_KEY must each be at least 32 characters.");
  process.exit(1);
}

db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS games (
  universe_id TEXT PRIMARY KEY,
  game_name TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action TEXT NOT NULL,
  universe_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "https://cdn.jsdelivr.net"],
      imgSrc: ["'self'", "data:"]
    }
  }
}));
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: false, limit: "10kb" }));
app.use(session({
  name: "wl.sid",
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 1000 * 60 * 60 * 8
  }
}));
app.use("/assets", express.static(path.join(__dirname, "public")));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false });
const apiLimiter = rateLimit({ windowMs: 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false });

function requireLogin(req, res, next) {
  if (!req.session.admin) return res.status(401).json({ error: "Silakan login terlebih dahulu." });
  next();
}
function log(action, id = null) {
  db.prepare("INSERT INTO logs(action, universe_id) VALUES (?, ?)").run(action, id);
}
function validUniverseId(value) {
  return typeof value === "string" && /^[0-9]{1,25}$/.test(value);
}

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.get("/api/session", (req, res) => {
  res.json({ loggedIn: !!req.session.admin, username: req.session.admin || null });
});

app.post("/api/login", loginLimiter, async (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== "string" || typeof password !== "string" ||
      username !== process.env.ADMIN_USERNAME) {
    return res.status(401).json({ error: "Username atau password salah." });
  }
  const ok = await bcrypt.compare(password, process.env.ADMIN_PASSWORD_HASH);
  if (!ok) return res.status(401).json({ error: "Username atau password salah." });
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: "Gagal membuat sesi." });
    req.session.admin = username;
    res.json({ ok: true });
  });
});

app.post("/api/logout", requireLogin, (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get("/api/dashboard", requireLogin, (req, res) => {
  const games = db.prepare("SELECT universe_id, game_name, enabled, created_at FROM games ORDER BY created_at DESC").all();
  const logs = db.prepare("SELECT action, universe_id, created_at FROM logs ORDER BY id DESC LIMIT 30").all();
  res.json({
    games,
    logs,
    total: games.length,
    active: games.filter(g => g.enabled).length
  });
});

app.post("/api/games", requireLogin, (req, res) => {
  const { universeId, gameName } = req.body || {};
  if (!validUniverseId(universeId) || typeof gameName !== "string" ||
      !gameName.trim() || gameName.trim().length > 80) {
    return res.status(400).json({ error: "Universe ID harus angka dan nama game 1–80 karakter." });
  }
  try {
    db.prepare("INSERT INTO games(universe_id, game_name, enabled) VALUES (?, ?, 1)")
      .run(universeId, gameName.trim());
    log("GAME_ADDED", universeId);
    res.json({ ok: true });
  } catch {
    res.status(409).json({ error: "Universe ID tersebut sudah terdaftar." });
  }
});

app.patch("/api/games/:id", requireLogin, (req, res) => {
  const id = req.params.id;
  const { enabled } = req.body || {};
  if (!validUniverseId(id) || typeof enabled !== "boolean") {
    return res.status(400).json({ error: "Data tidak valid." });
  }
  const result = db.prepare("UPDATE games SET enabled = ? WHERE universe_id = ?").run(enabled ? 1 : 0, id);
  if (!result.changes) return res.status(404).json({ error: "Game tidak ditemukan." });
  log(enabled ? "GAME_ENABLED" : "GAME_DISABLED", id);
  res.json({ ok: true });
});

app.delete("/api/games/:id", requireLogin, (req, res) => {
  const id = req.params.id;
  if (!validUniverseId(id)) return res.status(400).json({ error: "Universe ID tidak valid." });
  const result = db.prepare("DELETE FROM games WHERE universe_id = ?").run(id);
  if (!result.changes) return res.status(404).json({ error: "Game tidak ditemukan." });
  log("GAME_DELETED", id);
  res.json({ ok: true });
});

// Roblox server-to-server endpoint. Never call this from a LocalScript.
app.post("/api/roblox/check", apiLimiter, (req, res) => {
  const key = req.get("x-whitelist-key") || "";
  if (key.length !== process.env.ROBLOX_API_KEY.length ||
      !require("crypto").timingSafeEqual(Buffer.from(key), Buffer.from(process.env.ROBLOX_API_KEY))) {
    return res.status(403).json({ authorized: false, error: "Invalid API key" });
  }
  const { universeId } = req.body || {};
  if (!validUniverseId(universeId)) return res.status(400).json({ authorized: false });
  const game = db.prepare("SELECT game_name FROM games WHERE universe_id = ? AND enabled = 1").get(universeId);
  res.json({ authorized: !!game, gameName: game?.game_name || null });
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Whitelist dashboard listening on port ${port}`));
