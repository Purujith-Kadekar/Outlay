/**
 * OCR text parser. Direct port of lambda/parse_ocr.py.
 *
 * This file is engine-agnostic: it consumes raw text, so swapping
 * EasyOCR for Tesseract.js changes nothing here. That is the whole
 * reason the OCR migration is tractable — the hard part of receipt
 * parsing was never the OCR call, it was this.
 *
 * Three behaviours below are bug fixes with real history. Preserve them:
 *
 *   AMOUNT — line-based, bottom-up. Receipts print the grand total near
 *     the bottom, above smaller components. Scanning bottom-up hits
 *     "Grand Total" before "Total" before "Sub Total", even though all
 *     three contain the substring "total". The naive version ran one
 *     regex over the whole text and took the FIRST match, which matched
 *     the "Total" inside "Sub Total" and reported the pre-tax subtotal.
 *
 *   DATE — day-first (DD/MM/YYYY), because Indian receipts print
 *     day-first, with a month-first fallback only when day-first is
 *     impossible (first number > 12). The naive version tried MM/DD
 *     first, so "07/09/2026" (7 September) was stored as 9 July —
 *     filing the expense in the wrong month, which is why the budget and
 *     income-vs-spent charts never moved even though the receipt showed
 *     up in the expense list.
 *
 *   CURRENCY — detected and recorded, not stripped. The naive version
 *     removed the symbol without noting which one it was, so a $4.86
 *     receipt was displayed as ₹4.86.
 *
 * One JavaScript-specific note. Python's `re` and JS `RegExp` differ on
 * lookbehind support and on what `\b` means next to non-ASCII. The date
 * boundary guard below uses lookbehind, which Node has supported since
 * v8.3 — fine on the Node 20+ runtime this deploys to, but it is the one
 * construct here that would break on an older JS target.
 */

// ---------------------------------------------------------------------------
// Currency detection
// ---------------------------------------------------------------------------

const CURRENCY_MARKERS = [
  ["INR", [/₹/g, /\brs\.?\s*\d/gi, /\binr\.?\s*\d/gi, /\brupees\b/gi]],
  ["USD", [/\$\s*\d/g, /\busd\.?\s*\d/gi, /\bdollars?\b/gi]],
  ["EUR", [/€\s*\d/g, /\beur\.?\s*\d/gi, /\beuros?\b/gi]],
  ["GBP", [/£\s*\d/g, /\bgbp\.?\s*\d/gi, /\bpounds?\b/gi]],
  ["JPY", [/¥\s*\d/g, /\bjpy\.?\s*\d/gi, /\byen\b/gi]],
];

const DEFAULT_CURRENCY = "INR";

export function detectCurrency(text) {
  if (!text) return DEFAULT_CURRENCY;
  let bestCode = null;
  let bestScore = 0;
  for (const [code, patterns] of CURRENCY_MARKERS) {
    let score = 0;
    for (const p of patterns) score += (text.match(p) || []).length;
    if (score > bestScore) {
      bestCode = code;
      bestScore = score;
    }
  }
  return bestCode || DEFAULT_CURRENCY;
}

// ---------------------------------------------------------------------------
// Amount parsing
// ---------------------------------------------------------------------------

/**
 * Convert an amount string to a number.
 *
 * Comma disambiguation when the token has commas but no dot:
 *   '1,234'     -> grouping comma  -> 1234
 *   '1,23,499'  -> Indian grouping -> 123499
 *   '3,84'      -> decimal comma   -> 3.84   (European receipts)
 * Rule: exactly one comma followed by 1-2 digits is a decimal comma;
 * anything else is grouping and gets stripped.
 */
export function parseAmount(raw) {
  if (raw === null || raw === undefined) return 0;
  let cleaned = String(raw)
    .replace(/[₹$€£¥]/g, "")
    .replace(/Rs\.?/gi, "")
    .replace(/INR|USD|EUR|GBP/gi, "")
    .replace(/\/-/g, "")
    .trim();

  if (cleaned.includes(",") && !cleaned.includes(".")) {
    const idx = cleaned.indexOf(",");
    const head = cleaned.slice(0, idx);
    const tail = cleaned.slice(idx + 1);
    const rest = tail.replace(/,/g, "");
    const isDigits = (s) => s.length > 0 && /^\d+$/.test(s);
    if ((tail.length === 1 || tail.length === 2) && isDigits(head) && isDigits(rest)) {
      cleaned = `${head}.${rest}`;
    }
  }
  cleaned = cleaned.replace(/,/g, "");
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

// ---------------------------------------------------------------------------
// Date normalisation — day-first with month-first fallback
// ---------------------------------------------------------------------------

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function validDmy(day, month, year) {
  if (!(year >= 2000 && year <= 2100)) return false;
  if (!(month >= 1 && month <= 12)) return false;
  if (!(day >= 1 && day <= DAYS_IN_MONTH[month - 1])) return false;
  // Reject Feb 30; allow Feb 29 only on leap years.
  if (month === 2 && day === 29) {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    if (!leap) return false;
  }
  return true;
}

function expandYear(y) {
  if (y >= 100) return y;
  return y <= 68 ? 2000 + y : 1900 + y;
}

const pad = (n, w) => String(n).padStart(w, "0");

export function normaliseDate(raw) {
  if (!raw) return null;
  const token = String(raw).trim();
  const parts = token.split(/[-/.]/);

  if (parts.length !== 3 || !parts.every((p) => /^\d+$/.test(p))) {
    // Fall back to a couple of explicit formats for anything unusual.
    const m = token.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) {
      const [, y, mo, d] = m.map(Number);
      if (validDmy(d, mo, y)) return `${pad(y, 4)}-${pad(mo, 2)}-${pad(d, 2)}`;
    }
    return null;
  }

  const [a, b, c] = parts.map(Number);

  // ISO-style: 4-digit leading component is unambiguous.
  if (parts[0].length === 4) {
    const year = expandYear(a);
    if (validDmy(c, b, year)) return `${pad(year, 4)}-${pad(b, 2)}-${pad(c, 2)}`;
    return null;
  }

  // Day-first (Indian default): DD/MM/[YY]YY
  let year = expandYear(c);
  if (validDmy(a, b, year)) return `${pad(year, 4)}-${pad(b, 2)}-${pad(a, 2)}`;

  // Month-first fallback (US): MM/DD/[YY]YY
  if (validDmy(b, a, year)) return `${pad(year, 4)}-${pad(a, 2)}-${pad(b, 2)}`;

  return null;
}

// ---------------------------------------------------------------------------
// Extraction
// ---------------------------------------------------------------------------

// Tier 1: strongest "this is the final payable amount" keywords.
const TOTAL_TIER1 =
  /grand\s*total|net\s*payable|amount\s*payable|total\s*payable|total\s*due|balance\s*due|net\s*total|amount\s*due|net\s*amount|total\s*amount|\btendered\b/i;
// Tier 2: weaker keywords — only consulted when no tier-1 line exists.
const TOTAL_TIER2 = /\btotal\b|\bamount\b|\bamt\b|\bpayable\b/i;

// Lines that must NEVER be treated as the grand total.
const NON_TOTAL_LINE =
  /sub[\s-]*total|taxable|cgst|sgst|igst|\bgst\b|\bvat\b|service\s*tax|round(?:ing)?\s*off|\bchange\b|\bcash\b|total\s*(?:items?|qty|quantity|pcs|pieces|count|bill)|(?:items?|qty|quantity)\s*total|sav(?:ings?|ed)|\bpoints\b|\bdiscount\b|tender\s*amount|in\s*words|previous|balance\s*forward|due\s*amount\s*words/i;

const NUMBER_TOKEN = /\d[\d,]*(?:\.\d+)?/g;

const CURRENCY_AMOUNT =
  /(?:rs\.?|₹|inr|usd|\$|eur|€|gbp|£|jpy|¥)\s*([\d,]+(?:\.\d+)?)/gi;

// Boundary guards reject tokens embedded in longer digit runs — invoice
// numbers like "26-09-2026-4417" and phone numbers like "91-98765-43210",
// which a naive first-match regex happily mistook for dates.
const DATE_TOKEN =
  /(?<![\d\-/.])(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})(?![\d\-/.])/g;

const DATE_CONTEXT =
  /\bdate[d]?\b|\bdt\b|bill\s*date|invoice\s*date|\bbill\s*no\b|\binvoice\s*no\b|\breceipt\b|\bcounter\b/i;

const INVOICE_TOKEN =
  /(?:invoice|bill|receipt|inv|order)\s*(?:no\.?|number|#|:)\s*([A-Z0-9][A-Z0-9\-/_.]{0,19})/i;

const GSTIN_TOKEN = /\b(\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]{3})\b/i;

function matchAll(text, re) {
  // Fresh lastIndex each call — a module-level /g regex is stateful, and
  // reusing one across calls silently skips matches on every other call.
  const out = [];
  const r = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  let m;
  while ((m = r.exec(text)) !== null) {
    out.push(m);
    if (m.index === r.lastIndex) r.lastIndex += 1;
  }
  return out;
}

function extractAmount(lines, text) {
  for (const tier of [TOTAL_TIER1, TOTAL_TIER2]) {
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      const line = lines[i];
      if (NON_TOTAL_LINE.test(line)) continue;
      if (!tier.test(line)) continue;
      // Take the LARGEST number on the line: the total is the biggest
      // number on its own row, and this survives trailing noise like
      // "TOTAL 105.00 (5% GST INCL.)".
      const values = matchAll(line, NUMBER_TOKEN)
        .map((m) => parseAmount(m[0]))
        .filter((v) => v > 0);
      if (values.length) return Math.max(...values);
    }
  }

  // Fallback 1: largest currency-marked amount anywhere in the text.
  const marked = matchAll(text, CURRENCY_AMOUNT)
    .map((m) => parseAmount(m[1]))
    .filter((v) => v > 0);
  if (marked.length) return Math.max(...marked);

  // Fallback 2: largest number among the last few lines. Tighter than
  // "largest number anywhere", which would return a header phone number.
  const tail = lines.filter((l) => l.trim()).slice(-3);
  const tailValues = [];
  for (const line of tail) {
    for (const m of matchAll(line, NUMBER_TOKEN)) {
      const v = parseAmount(m[0]);
      if (v > 0) tailValues.push(v);
    }
  }
  if (tailValues.length) return Math.max(...tailValues);

  return 0;
}

function extractDate(lines, text) {
  // Keyword-context lines first: a real "Date: 03/09/2026" beats an
  // invoice number that merely looks date-ish.
  for (const line of lines) {
    if (!DATE_CONTEXT.test(line)) continue;
    for (const m of matchAll(line, DATE_TOKEN)) {
      const d = normaliseDate(m[0]);
      if (d) return d;
    }
  }
  for (const m of matchAll(text, DATE_TOKEN)) {
    const d = normaliseDate(m[0]);
    if (d) return d;
  }
  return null;
}

const isAlpha = (ch) => /[a-z]/i.test(ch);

/**
 * Extract { vendor, amount, date, currency, invoice_number, gstin } from
 * raw OCR text. Fields that cannot be parsed are null (amount -> 0), and
 * the ingest handler substitutes defaults.
 */
export function parseOcrText(text) {
  if (!text) {
    return {
      vendor: null,
      amount: 0,
      date: null,
      currency: null,
      invoice_number: null,
      gstin: null,
    };
  }

  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  // Vendor: first line that is mostly letters and not a date or a bare number.
  let vendor = null;
  for (const line of lines) {
    const alphaCount = [...line].filter(isAlpha).length;
    const alphaRatio = alphaCount / Math.max(line.length, 1);
    if (alphaRatio < 0.4) continue;
    if (/\d{2,4}[-/.]\d{1,2}[-/.]\d{2,4}/.test(line)) continue;
    if (/^[\d\s.,]+$/.test(line)) continue;
    vendor = line;
    break;
  }
  if (vendor === null && lines.length) vendor = lines[0];

  const invoiceMatch = text.match(INVOICE_TOKEN);
  const gstinMatch = text.match(GSTIN_TOKEN);

  return {
    vendor: (vendor || "").trim() || null,
    amount: extractAmount(lines, text),
    date: extractDate(lines, text),
    currency: detectCurrency(text),
    invoice_number: invoiceMatch ? invoiceMatch[1].toUpperCase() : null,
    gstin: gstinMatch ? gstinMatch[1].toUpperCase() : null,
  };
}

