import { useEffect, useState } from "react";
import { api } from "./api";
import { useApp } from "./context";

export const inr = (n) =>
  "₹" + Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const monthLabel = (m) =>
  m === "all" ? "All time" : new Date(m + "-01T00:00:00").toLocaleDateString("en-IN", { month: "long", year: "numeric" });

export const shortMonth = (m) =>
  new Date(m + "-01T00:00:00").toLocaleDateString("en-IN", { month: "short", year: "2-digit" });

export const dayLabel = (d) =>
  new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export const currentMonth = () => new Date().toISOString().slice(0, 7);

export const shiftMonth = (m, delta) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1 + delta, 1)).toISOString().slice(0, 7);
};

export const daysInMonth = (m) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo, 0)).getUTCDate();
};

export const CATEGORIES = {
  components: { label: "Components", color: "#FFE14A" },
  food: { label: "Food", color: "#FF7A59" },
  travel: { label: "Travel", color: "#7AD7FF" },
  printing: { label: "Printing", color: "#C79BFF" },
  supplies: { label: "Supplies", color: "#3DDC97" },
  other: { label: "Other", color: "#BFC6FF" },
};

export const GROUP_COLORS = ["#FFE14A", "#FF7A59", "#3DDC97", "#7AD7FF", "#C79BFF", "#FF8FC7", "#FFB84A", "#9AE65A"];
export const EMOJIS = ["🎤", "🤖", "💻", "🔧", "🎨", "📚", "🏆", "🚀", "🎉", "🍕", "🚌", "🧪", "📡", "🎸", "⚡", "🌱"];

// Fetches a URL and refetches whenever `version` is bumped (after any save).
// Previous data stays on screen while the next response loads.
export function useApi(url) {
  const { version } = useApp();
  const [state, setState] = useState({ data: null, loading: true, error: null });
  useEffect(() => {
    if (!url) return undefined;
    let live = true;
    setState((s) => ({ ...s, loading: true }));
    api.get(url)
      .then((data) => live && setState({ data, loading: false, error: null }))
      .catch((e) => live && setState({ data: null, loading: false, error: e.message }));
    return () => { live = false; };
  }, [url, version]);
  return state;
}
