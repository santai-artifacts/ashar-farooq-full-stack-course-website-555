import { Database } from "bun:sqlite";

// Persist under ./data so the SQLite file survives restarts (mounted at
// /app/data in production).
const DB_PATH = process.env.DATABASE_URL || "./data/app.db";

// Ensure the parent directory exists before opening the database.
try {
  const dir = DB_PATH.slice(0, DB_PATH.lastIndexOf("/"));
  if (dir) {
    const fs = require("fs");
    fs.mkdirSync(dir, { recursive: true });
  }
} catch {}

const db = new Database(DB_PATH);
db.exec("PRAGMA journal_mode = WAL;");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    kerberos TEXT,
    year TEXT,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  -- Per-student progress: one row per (user, item). item_type is
  -- 'lecture' | 'pset' | 'quiz' | 'finger'. status is free-form
  -- (e.g. 'watched', 'submitted', 'done').
  CREATE TABLE IF NOT EXISTS progress (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    item_type TEXT NOT NULL,
    item_id TEXT NOT NULL,
    status TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, item_type, item_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

export default db;
