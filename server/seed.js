// npm run seed: fills the database with demo groups and receipts so you can
// see the UI with data in it. Skips if you already have receipts.
import { db } from "./db.js";

if (db.prepare("SELECT COUNT(*) AS n FROM receipts").get().n && !process.argv.includes("--force")) {
  console.log("Database already has receipts. Run `npm run seed -- --force` to add demo data anyway.");
  process.exit(0);
}

const g = db.prepare("INSERT INTO groups (name, emoji, color, budget) VALUES (?,?,?,?)");
const ids = {
  summit: g.run("Tech Summit", "🎤", "#FFE14A", 25000).lastInsertRowid,
  robo: g.run("Robotics Club", "🤖", "#7AD7FF", 12000).lastInsertRowid,
  hack: g.run("Hack Night", "💻", "#FF7A59", null).lastInsertRowid,
};

const now = new Date();
const day = (monthsAgo, d) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, d)).toISOString().slice(0, 10);

const rows = [
  [ids.summit, "Sri Balaji Flex & Prints", 0, 3, 4200, "printing"],
  [ids.summit, "Mehta Caterers", 0, 8, 9650.5, "food"],
  [ids.summit, "Robu Electronics", 0, 9, 2380, "components"],
  [ids.summit, "Ola Cabs", 0, 11, 612, "travel"],
  [ids.summit, "Anand Stationers", 0, 5, 745.25, "supplies"],
  [ids.robo, "Sunrom Electronics", 0, 4, 3890, "components"],
  [ids.robo, "Evelta Robotics", 0, 12, 2150, "components"],
  [ids.hack, "Domino's Pizza", 0, 6, 1798, "food"],
  [ids.hack, "Cafe Coffee Day", 0, 6, 540, "food"],
  [null, "Campus Xerox", 0, 2, 86, "printing"],
  [ids.summit, "Mehta Caterers", 1, 21, 6100, "food"],
  [ids.summit, "Rapido", 1, 18, 244, "travel"],
  [ids.robo, "Robu Electronics", 1, 10, 5420.75, "components"],
  [ids.robo, "Anand Stationers", 1, 15, 390, "supplies"],
  [ids.hack, "Swiggy", 1, 27, 2210, "food"],
  [null, "Campus Xerox", 1, 7, 120, "printing"],
  [ids.robo, "Evelta Robotics", 2, 14, 4725, "components"],
  [ids.hack, "Zomato", 2, 22, 1640, "food"],
  [ids.summit, "Sri Balaji Flex & Prints", 2, 25, 1800, "printing"],
];

const ins = db.prepare(
  "INSERT INTO receipts (group_id, vendor, date, amount, category, status) VALUES (?,?,?,?,?, 'ok')"
);
db.transaction(() => { for (const [gid, v, mAgo, d, amt, cat] of rows) ins.run(gid, v, day(mAgo, d), amt, cat); })();
console.log(`Added 3 groups and ${rows.length} receipts.`);
