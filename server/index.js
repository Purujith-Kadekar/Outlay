import express from "express";
import multer from "multer";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { db, ROOT, UPLOAD_DIR } from "./db.js";
import { runOcr } from "./ocr.js";
import { parseOcrText } from "./parse-ocr.js";
import { toInr } from "./fx.js";
import { CATEGORIES, guessCategory } from "./categories.js";

const PORT = Number(process.env.PORT || 4000);
const HOST = process.env.HOST || "127.0.0.1"; // local only; Docker sets 0.0.0.0

const app = express();
app.use(express.json());
app.use("/uploads", express.static(UPLOAD_DIR, { maxAge: "7d" }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, /^image\/(jpeg|png|webp)$/.test(file.mimetype)),
});

// ---------------------------------------------------------------- helpers
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const today = () => new Date().toISOString().slice(0, 10);
const round2 = (n) => Math.round(n * 100) / 100;

function filterSql({ month, group, q }) {
  const where = [];
  const params = [];
  if (month && month !== "all") {
    if (!MONTH_RE.test(month)) throw bad("Month must look like 2027-03, or 'all'.");
    where.push("substr(r.date,1,7) = ?");
    params.push(month);
  }
  if (group === "none") where.push("r.group_id IS NULL");
  else if (group) { where.push("r.group_id = ?"); params.push(Number(group)); }
  if (q) { where.push("(r.vendor LIKE ? OR r.note LIKE ?)"); params.push(`%${q}%`, `%${q}%`); }
  return { where: where.length ? "WHERE " + where.join(" AND ") : "", params };
}

const RECEIPT_SELECT = `
  SELECT r.*, g.name AS group_name, g.emoji AS group_emoji, g.color AS group_color
  FROM receipts r LEFT JOIN groups g ON g.id = r.group_id`;

function shape(row) {
  if (!row) return row;
  const { file_hash, ...rest } = row;
  return { ...rest, flags: JSON.parse(row.flags || "[]"), image_url: row.file ? `/uploads/${row.file}` : null };
}
const getReceipt = (id) => shape(db.prepare(`${RECEIPT_SELECT} WHERE r.id = ?`).get(id));

function receiptFields(b) {
  const out = {};
  if ("vendor" in b) out.vendor = String(b.vendor).trim().slice(0, 120) || "Unknown";
  if ("date" in b) {
    if (!DATE_RE.test(String(b.date))) throw bad("Date must look like 2027-03-14.");
    out.date = b.date;
  }
  if ("amount" in b) {
    const n = Number(b.amount);
    if (!Number.isFinite(n) || n < 0) throw bad("Amount must be a number, 0 or more.");
    out.amount = round2(n);
  }
  if ("category" in b) out.category = CATEGORIES.includes(b.category) ? b.category : "other";
  if ("note" in b) out.note = String(b.note || "").slice(0, 500);
  if ("group_id" in b) {
    const g = b.group_id === null || b.group_id === "" || b.group_id === undefined ? null : Number(b.group_id);
    if (g !== null && !db.prepare("SELECT 1 FROM groups WHERE id = ?").get(g)) throw bad("That group no longer exists.");
    out.group_id = g;
  }
  return out;
}

function groupFields(b) {
  const name = String(b.name || "").trim().slice(0, 60);
  if (!name) throw bad("Give the group a name.");
  const color = /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : "#FFE14A";
  const emoji = String(b.emoji || "🧾").slice(0, 8);
  let budget = null;
  if (b.budget !== null && b.budget !== "" && b.budget !== undefined) {
    budget = Number(b.budget);
    if (!Number.isFinite(budget) || budget <= 0) throw bad("Budget must be more than 0, or left empty.");
  }
  return { name, color, emoji, budget };
}

app.get("/api/info", (_req, res) => res.json({ engine: "tesseract.js", first_scan_download: true }));

// ----------------------------------------------------------------- groups
const GROUP_TOTALS = `
  SELECT g.*, COALESCE(SUM(r.amount), 0) AS total, COUNT(r.id) AS count,
         COALESCE(SUM(CASE WHEN substr(r.date,1,7) = @m THEN r.amount END), 0) AS month_total
  FROM groups g LEFT JOIN receipts r ON r.group_id = g.id`;

app.get("/api/groups", (req, res) => {
  const m = MONTH_RE.test(req.query.month || "") ? req.query.month : "";
  res.json(db.prepare(`${GROUP_TOTALS} GROUP BY g.id ORDER BY g.created_at DESC, g.id DESC`).all({ m }));
});

app.get("/api/groups/:id", (req, res) => {
  const group = db.prepare(`${GROUP_TOTALS} WHERE g.id = @id GROUP BY g.id`).get({ id: Number(req.params.id), m: "" });
  if (!group) throw bad("Group not found.", 404);
  const by_month = db.prepare(
    `SELECT substr(date,1,7) AS month, SUM(amount) AS total, COUNT(*) AS count
     FROM receipts WHERE group_id = ? GROUP BY month ORDER BY month DESC`
  ).all(group.id);
  res.json({ ...group, by_month });
});

app.post("/api/groups", (req, res) => {
  const f = groupFields(req.body);
  const info = db.prepare("INSERT INTO groups (name, emoji, color, budget) VALUES (@name,@emoji,@color,@budget)").run(f);
  res.status(201).json(db.prepare("SELECT * FROM groups WHERE id = ?").get(info.lastInsertRowid));
});

app.patch("/api/groups/:id", (req, res) => {
  const f = groupFields(req.body);
  const info = db.prepare("UPDATE groups SET name=@name, emoji=@emoji, color=@color, budget=@budget WHERE id=@id")
    .run({ ...f, id: Number(req.params.id) });
  if (!info.changes) throw bad("Group not found.", 404);
  res.json(db.prepare("SELECT * FROM groups WHERE id = ?").get(req.params.id));
});

app.delete("/api/groups/:id", (req, res) => {
  const id = Number(req.params.id);
  if (req.query.receipts === "delete") {
    const files = db.prepare("SELECT file FROM receipts WHERE group_id = ? AND file IS NOT NULL").all(id);
    db.prepare("DELETE FROM receipts WHERE group_id = ?").run(id);
    for (const { file } of files) fs.rm(path.join(UPLOAD_DIR, file), { force: true }, () => {});
  }
  db.prepare("DELETE FROM groups WHERE id = ?").run(id); // receipts left behind become "No group"
  res.json({ ok: true });
});

// --------------------------------------------------------------- receipts
app.get("/api/receipts", (req, res) => {
  const { where, params } = filterSql(req.query);
  const rows = db.prepare(`${RECEIPT_SELECT} ${where} ORDER BY r.date DESC, r.id DESC LIMIT 2000`).all(...params);
  res.json(rows.map(shape));
});

app.post("/api/receipts", (req, res) => {
  const f = receiptFields({ date: today(), category: "other", note: "", group_id: null, ...req.body });
  if (!f.vendor) f.vendor = "Unknown";
  const info = db.prepare(
    `INSERT INTO receipts (group_id, vendor, date, amount, category, note, status)
     VALUES (@group_id, @vendor, @date, @amount, @category, @note, 'ok')`
  ).run({ amount: 0, ...f });
  res.status(201).json(getReceipt(info.lastInsertRowid));
});

app.post("/api/receipts/upload", upload.single("file"), ah(async (req, res) => {
  if (!req.file) throw bad("Add a JPG, PNG or WebP photo of the receipt.");
  const buf = req.file.buffer;
  const hash = crypto.createHash("sha256").update(buf).digest("hex");

  const same = db.prepare("SELECT id, vendor, amount, date FROM receipts WHERE file_hash = ?").get(hash);
  if (same) {
    throw Object.assign(bad(`Already uploaded: ${same.vendor} on ${same.date}.`, 409), { receipt_id: same.id });
  }

  let group_id = null;
  if (req.body.group_id) {
    group_id = Number(req.body.group_id);
    if (!db.prepare("SELECT 1 FROM groups WHERE id = ?").get(group_id)) throw bad("That group no longer exists.");
  }

  const { text, error } = await runOcr(buf);
  const p = parseOcrText(text);
  const flags = [];
  if (error) flags.push("ocr_failed");
  if (!p.amount) flags.push("no_amount");
  if (!p.date) flags.push("no_date");

  const currency = p.currency || "INR";
  const fx = await toInr(p.amount || 0, currency);
  const amount = round2(fx.inr);
  if (currency !== "INR") flags.push("foreign_currency");

  const vendor = (p.vendor || "Unknown").slice(0, 120);
  const date = p.date || today();

  const twin = db.prepare(
    `SELECT id FROM receipts WHERE lower(vendor) = lower(?) AND date = ? AND abs(amount - ?) < 0.01`
  ).get(vendor, date, amount);
  if (twin && amount > 0) flags.push("possible_duplicate");

  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[req.file.mimetype];
  const file = `${Date.now()}-${hash.slice(0, 8)}.${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, file), buf);

  const needsReview = flags.some((f) => f !== "foreign_currency");
  const info = db.prepare(
    `INSERT INTO receipts (group_id, vendor, date, amount, currency, original_amount, fx_rate, category,
                           file, file_hash, ocr_text, status, flags)
     VALUES (@group_id,@vendor,@date,@amount,@currency,@original,@rate,@category,@file,@hash,@text,@status,@flags)`
  ).run({
    group_id, vendor, date, amount, currency,
    original: currency !== "INR" ? p.amount : null,
    rate: fx.rate,
    category: guessCategory(vendor, text),
    file, hash, text,
    status: needsReview ? "review" : "ok",
    flags: JSON.stringify(flags),
  });
  res.status(201).json(getReceipt(info.lastInsertRowid));
}));

app.patch("/api/receipts/:id", (req, res) => {
  const f = receiptFields(req.body);
  const keys = Object.keys(f);
  if (!keys.length) throw bad("Nothing to update.");
  const sets = keys.map((k) => `${k} = @${k}`).join(", ");
  // Saving an edit means a person has looked at it, so it no longer needs review.
  const info = db.prepare(`UPDATE receipts SET ${sets}, status = 'ok' WHERE id = @id`).run({ ...f, id: Number(req.params.id) });
  if (!info.changes) throw bad("Receipt not found.", 404);
  res.json(getReceipt(req.params.id));
});

app.delete("/api/receipts/:id", (req, res) => {
  const row = db.prepare("SELECT file FROM receipts WHERE id = ?").get(Number(req.params.id));
  if (!row) throw bad("Receipt not found.", 404);
  db.prepare("DELETE FROM receipts WHERE id = ?").run(Number(req.params.id));
  if (row.file) fs.rm(path.join(UPLOAD_DIR, row.file), { force: true }, () => {});
  res.json({ ok: true });
});

// ---------------------------------------------------------------- summary
app.get("/api/months", (_req, res) => {
  res.json(db.prepare(
    `SELECT substr(date,1,7) AS month, SUM(amount) AS total, COUNT(*) AS count
     FROM receipts GROUP BY month ORDER BY month DESC`
  ).all());
});

app.get("/api/summary", (req, res) => {
  const month = String(req.query.month || "all");
  const { where, params } = filterSql({ month });

  const totals = db.prepare(
    `SELECT COALESCE(SUM(amount),0) AS total, COUNT(*) AS count,
            COALESCE(SUM(status='review'),0) AS review FROM receipts r ${where}`
  ).get(...params);

  const groups = db.prepare(
    `SELECT g.id, COALESCE(g.name,'No group') AS name, COALESCE(g.emoji,'📥') AS emoji,
            COALESCE(g.color,'#BFC6FF') AS color, g.budget, SUM(r.amount) AS total, COUNT(*) AS count
     FROM receipts r LEFT JOIN groups g ON g.id = r.group_id ${where}
     GROUP BY r.group_id ORDER BY total DESC`
  ).all(...params);

  const categories = db.prepare(
    `SELECT category, SUM(amount) AS total, COUNT(*) AS count FROM receipts r ${where}
     GROUP BY category ORDER BY total DESC`
  ).all(...params);

  const daily = month === "all" ? [] : db.prepare(
    `SELECT date, SUM(amount) AS total FROM receipts r ${where} GROUP BY date ORDER BY date`
  ).all(...params);

  let prev_total = null;
  if (month !== "all") {
    const [y, m] = month.split("-").map(Number);
    const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
    const row = db.prepare("SELECT SUM(amount) AS t, COUNT(*) AS c FROM receipts WHERE substr(date,1,7) = ?").get(prev);
    if (row.c) prev_total = row.t;
  }
  res.json({ month, ...totals, groups, categories, daily, prev_total });
});

// -------------------------------------------------------------------- CSV
app.get("/api/report.csv", (req, res) => {
  const { where, params } = filterSql(req.query);
  const rows = db.prepare(`${RECEIPT_SELECT} ${where} ORDER BY r.date, r.id`).all(...params);
  const esc = (v) => {
    let s = String(v ?? "");
    if (/^[=+\-@]/.test(s)) s = "'" + s; // keep spreadsheets from running text as formulas
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [["Date", "Vendor", "Group", "Category", "Amount (INR)", "Note"].join(",")];
  let total = 0;
  for (const r of rows) {
    total += r.amount;
    lines.push([r.date, r.vendor, r.group_name || "No group", r.category, r.amount.toFixed(2), r.note].map(esc).join(","));
  }
  lines.push(["", "", "", "Total", round2(total).toFixed(2), ""].join(","));
  const label = req.query.month && req.query.month !== "all" ? req.query.month : "all-time";
  res.set({
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="outlay-${label}.csv"`,
  });
  res.send("\uFEFF" + lines.join("\r\n"));
});

// ------------------------------------------------- built client (npm start)
const dist = path.join(ROOT, "dist");
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api\/|uploads\/).*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

app.use("/api", (_req, _res, next) => next(bad("Unknown API route.", 404)));
app.use((err, _req, res, _next) => {
  if (err.code === "LIMIT_FILE_SIZE") err = bad("That photo is over 15 MB. Try a smaller one.");
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ error: err.status ? err.message : "Something went wrong on the server.", receipt_id: err.receipt_id });
});

app.listen(PORT, HOST, () => {
  console.log(`Outlay API on http://${HOST}:${PORT}`);
});
