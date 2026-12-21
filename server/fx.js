// Foreign receipts are converted to INR once, at upload, and the rate is stored.
const FALLBACK = { USD: 83, EUR: 90.5, GBP: 105.5, JPY: 0.55, AED: 22.6, AUD: 54.5, CAD: 61, SGD: 62 };
let cache = { at: 0, rates: null };

async function liveRates() {
  if (cache.rates && Date.now() - cache.at < 3_600_000) return cache.rates;
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 3000);
    const r = await fetch("https://open.er-api.com/v6/latest/INR", { signal: ctl.signal });
    clearTimeout(timer);
    if (!r.ok) return null;
    const j = await r.json();
    const rates = {};
    for (const [code, perInr] of Object.entries(j.rates || {})) if (perInr > 0) rates[code] = 1 / perInr;
    cache = { at: Date.now(), rates };
    return rates;
  } catch {
    return null; // offline: fall back to the static table
  }
}

export async function toInr(amount, currency) {
  if (!currency || currency === "INR") return { inr: amount, rate: null, source: "inr" };
  const live = await liveRates();
  const rate = live?.[currency] ?? FALLBACK[currency];
  if (!rate) return { inr: amount, rate: null, source: "unknown" };
  return { inr: Math.round(amount * rate * 100) / 100, rate, source: live?.[currency] ? "live" : "fallback" };
}
