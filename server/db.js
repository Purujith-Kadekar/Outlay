// SQLite lives in ./data/outlay.db and is created on first run.
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DATA_DIR = process.env.OUTLAY_DATA || path.join(ROOT, "data");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const db = new Database(path.join(DATA_DIR, "outlay.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS groups (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  emoji      TEXT NOT NULL DEFAULT '🧾',
  color      TEXT NOT NULL DEFAULT '#FFE14A',
  budget     REAL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS receipts (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id        INTEGER REFERENCES groups(id) ON DELETE SET NULL,
  vendor          TEXT NOT NULL DEFAULT 'Unknown',
  date            TEXT NOT NULL,              -- YYYY-MM-DD
  amount          REAL NOT NULL DEFAULT 0,    -- always INR
  currency        TEXT NOT NULL DEFAULT 'INR',
  original_amount REAL,
  fx_rate         REAL,
  category        TEXT NOT NULL DEFAULT 'other',
  note            TEXT NOT NULL DEFAULT '',
  file            TEXT,
  file_hash       TEXT,
  ocr_text        TEXT,
  status          TEXT NOT NULL DEFAULT 'ok', -- 'ok' | 'review'
  flags           TEXT NOT NULL DEFAULT '[]',
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_receipts_date  ON receipts(date);
CREATE INDEX IF NOT EXISTS idx_receipts_group ON receipts(group_id);
CREATE INDEX IF NOT EXISTS idx_receipts_hash  ON receipts(file_hash);
`);
