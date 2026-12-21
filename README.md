# Outlay

Snap receipts, file them under a project or event, and see each group's total in the monthly summary.
Everything runs on your machine: a SQLite database, local OCR, no accounts, no cloud.

## What it does

- **Groups**: create one per project or event ("Tech Summit", "Robotics Club"). Each has a running total, an optional budget and a month-by-month breakdown.
- **Upload many receipts at once**: drop a pile of photos, pick the group, and each one is read (shop, date, total) and filed.
- **Monthly overview**: the month's total laid out as a receipt tape, with every group's sum on its own line, plus category and day-by-day charts.
- **Check before you trust**: anything the scanner wasn't sure about is stamped "Check". Fix it in one click.
- **Monthly report**: a clean page to print or save as PDF, and a CSV download for spreadsheets.
- Spots exact duplicate photos and same shop/date/amount repeats. Foreign currency receipts are converted to INR when uploaded.

## Run it

Needs [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev
```

Open <http://localhost:5173>. That one command starts the API and the web app together.
The database (`data/outlay.db`) is created on first run. Want to see it with data in it first?

```bash
npm run seed
```

The first receipt scan downloads about 10 MB of OCR language data into `data/tessdata`, then scanning works offline.

### Or with Docker

```bash
docker compose up --build
```

Open <http://localhost:4000>. Your data lives in a Docker volume called `outlay-data`.

### Without the dev server

```bash
npm run build
npm start        # serves the built app and the API on http://localhost:4000
```

## Where things are

```
server/   Express API, SQLite (better-sqlite3), OCR (Tesseract.js) and the receipt parser
client/   React + Vite app (framer-motion, recharts)
data/     your database and receipt photos (git-ignored)
```

## Notes

- Photos must be JPG, PNG or WebP. Phone photos in HEIC format need converting first.
- OCR is the weak spot on faded or crumpled thermal receipts. That's why every low-confidence read is flagged and editable.
- The server only listens on `127.0.0.1` by default. There is no login, so don't expose it to a network you don't trust.
- Back up by copying the `data/` folder.
