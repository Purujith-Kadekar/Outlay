import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, animate, motion, useReducedMotion } from "framer-motion";
import { api } from "../api";
import { useApp } from "../context";
import { CATEGORIES, EMOJIS, GROUP_COLORS, dayLabel, inr, monthLabel, shiftMonth } from "../lib";

// ------------------------------------------------------------ small pieces
export function Counter({ value, className }) {
  const ref = useRef(null);
  const from = useRef(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (reduce) { el.textContent = inr(value); from.current = value; return undefined; }
    const ctl = animate(from.current, value, {
      duration: 0.9,
      ease: [0.2, 0.8, 0.2, 1],
      onUpdate: (v) => { el.textContent = inr(v); from.current = v; },
    });
    return () => ctl.stop();
  }, [value, reduce]);
  return <span ref={ref} className={className}>{inr(value)}</span>;
}

export function GroupChip({ name, emoji, color }) {
  return (
    <span className="chip">
      <i style={{ background: color }} />
      {emoji} {name}
    </span>
  );
}

export function Empty({ title, children }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}

const Chevron = ({ dir }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <path d={dir === "l" ? "M10 3 5 8l5 5" : "M6 3l5 5-5 5"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export function MonthBar() {
  const { month, setMonth, months } = useApp();
  const opts = new Set(months.map((m) => m.month));
  if (month !== "all") opts.add(month);
  const list = [...opts].sort().reverse();
  return (
    <div className="monthbar">
      <button className="icon-btn" aria-label="Previous month" disabled={month === "all"} onClick={() => setMonth(shiftMonth(month, -1))}>
        <Chevron dir="l" />
      </button>
      <label className="sr" htmlFor="month-select">Month</label>
      <select id="month-select" value={month} onChange={(e) => setMonth(e.target.value)}>
        {list.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
        <option value="all">All time</option>
      </select>
      <button className="icon-btn" aria-label="Next month" disabled={month === "all"} onClick={() => setMonth(shiftMonth(month, 1))}>
        <Chevron dir="r" />
      </button>
    </div>
  );
}

// One receipt as a paper slip. `fresh` plays the "printing" reveal for new arrivals.
export function Slip({ r, onOpen, fresh }) {
  const review = r.status === "review";
  return (
    <motion.button
      type="button"
      layout="position"
      className="slip paper"
      onClick={() => onOpen(r)}
      initial={fresh ? { clipPath: "inset(0 0 100% 0)" } : false}
      animate={{ clipPath: "inset(0 0 0% 0)" }}
      transition={{ duration: 0.5, ease: [0.3, 0.7, 0.2, 1] }}
    >
      <span className="slip-main">
        <b>{r.vendor}</b>
        <span className="slip-meta">
          <span>{dayLabel(r.date)}</span>
          {r.group_id && <GroupChip name={r.group_name} emoji={r.group_emoji} color={r.group_color} />}
          <span className="cat">{CATEGORIES[r.category]?.label || "Other"}</span>
        </span>
      </span>
      {review && <span className="stamp">Check</span>}
      <span className="slip-amt">{inr(r.amount)}</span>
    </motion.button>
  );
}

// -------------------------------------------------------------- modal/sheet
export function Modal({ onClose, title, side, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    // Move keyboard focus into the dialog unless a field already grabbed it.
    const el = ref.current;
    if (el && !el.contains(document.activeElement)) el.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <motion.div
      className="scrim"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        ref={ref}
        tabIndex={-1}
        className={`sheet paper ${side ? "side" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={side ? { x: "100%" } : { y: 24, opacity: 0, scale: 0.98 }}
        animate={side ? { x: 0 } : { y: 0, opacity: 1, scale: 1 }}
        exit={side ? { x: "100%" } : { y: 24, opacity: 0 }}
        transition={{ type: "spring", damping: 32, stiffness: 340 }}
      >
        {children}
      </motion.div>
    </motion.div>,
    document.body
  );
}

// --------------------------------------------------------------- group form
export function GroupModal({ group, onClose, onSaved }) {
  const { bump } = useApp();
  const [name, setName] = useState(group?.name || "");
  const [emoji, setEmoji] = useState(group?.emoji || EMOJIS[0]);
  const [color, setColor] = useState(group?.color || GROUP_COLORS[0]);
  const [budget, setBudget] = useState(group?.budget ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const body = { name, emoji, color, budget: budget === "" ? null : Number(budget) };
      const saved = group ? await api.patch(`/api/groups/${group.id}`, body) : await api.post("/api/groups", body);
      bump();
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <Modal title={group ? "Edit group" : "New group"} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <h2>{group ? "Edit group" : "New group"}</h2>
        <div className="field">
          <label htmlFor="g-name">Name</label>
          <input id="g-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Tech Summit" maxLength={60} autoFocus required />
        </div>
        <div className="field">
          <span className="label">Icon</span>
          <div className="emoji-grid" role="radiogroup" aria-label="Icon">
            {EMOJIS.map((em) => (
              <button type="button" key={em} role="radio" aria-checked={emoji === em} className={emoji === em ? "on" : ""} onClick={() => setEmoji(em)}>{em}</button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="label">Color</span>
          <div className="swatches" role="radiogroup" aria-label="Color">
            {GROUP_COLORS.map((c) => (
              <button type="button" key={c} role="radio" aria-checked={color === c} aria-label={c} className={color === c ? "on" : ""} style={{ background: c }} onClick={() => setColor(c)} />
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="g-budget">Budget in ₹ (optional)</label>
          <input id="g-budget" type="number" min="1" step="any" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="25000" />
        </div>
        {error && <p className="err" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn plain" onClick={onClose}>Cancel</button>
          <button className="btn dark" disabled={saving}>{saving ? "Saving…" : group ? "Save changes" : "Create group"}</button>
        </div>
      </form>
    </Modal>
  );
}

// ------------------------------------------------------------ receipt sheet
const FLAG_TEXT = {
  ocr_failed: "The text couldn't be read from this photo. Fill in the details below.",
  no_amount: "No total was found. Type it in below.",
  no_date: "No date was found, so today's date is filled in. Check it.",
  possible_duplicate: "Same shop, date and amount as another receipt. Delete one if it's a double.",
};

export function ReceiptDrawer({ receipt, onClose }) {
  const { groups, bump } = useApp();
  const isNew = !receipt.id;
  const [f, setF] = useState({
    vendor: receipt.vendor || "",
    date: receipt.date || new Date().toISOString().slice(0, 10),
    amount: receipt.amount ?? "",
    category: receipt.category || "other",
    group_id: receipt.group_id ?? "",
    note: receipt.note || "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = { ...f, amount: Number(f.amount || 0), group_id: f.group_id === "" ? null : Number(f.group_id) };
      if (isNew) await api.post("/api/receipts", body);
      else await api.patch(`/api/receipts/${receipt.id}`, body);
      bump();
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api.del(`/api/receipts/${receipt.id}`);
      bump();
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const fx = receipt.currency && receipt.currency !== "INR" && receipt.original_amount != null;

  return (
    <Modal side title={isNew ? "Add a receipt" : "Receipt"} onClose={onClose}>
      <form onSubmit={save} className="form drawer">
        <div className="drawer-head">
          <h2>{isNew ? "Add a receipt" : receipt.vendor}</h2>
          <button type="button" className="icon-btn dark" onClick={onClose} aria-label="Close">✕</button>
        </div>

        {receipt.image_url && (
          <a href={receipt.image_url} target="_blank" rel="noreferrer" className="receipt-img" title="Open full size">
            <img src={receipt.image_url} alt={`Photo of the receipt from ${receipt.vendor}`} />
          </a>
        )}

        {(receipt.flags || []).filter((x) => FLAG_TEXT[x]).map((x) => (
          <p key={x} className="flag">{FLAG_TEXT[x]}</p>
        ))}
        {fx && <p className="flag soft">Converted from {receipt.original_amount} {receipt.currency} at ₹{Number(receipt.fx_rate).toFixed(2)}. Edit the amount below if it's off.</p>}

        <div className="field">
          <label htmlFor="r-vendor">Shop</label>
          <input id="r-vendor" value={f.vendor} onChange={set("vendor")} required />
        </div>
        <div className="row2">
          <div className="field">
            <label htmlFor="r-amount">Amount (₹)</label>
            <input id="r-amount" type="number" min="0" step="0.01" inputMode="decimal" value={f.amount} onChange={set("amount")} required />
          </div>
          <div className="field">
            <label htmlFor="r-date">Date</label>
            <input id="r-date" type="date" value={f.date} onChange={set("date")} required />
          </div>
        </div>
        <div className="row2">
          <div className="field">
            <label htmlFor="r-group">Group</label>
            <select id="r-group" value={f.group_id} onChange={set("group_id")}>
              <option value="">No group</option>
              {groups.map((g) => <option key={g.id} value={g.id}>{g.emoji} {g.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="r-cat">Category</label>
            <select id="r-cat" value={f.category} onChange={set("category")}>
              {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="r-note">Note (optional)</label>
          <input id="r-note" value={f.note} onChange={set("note")} maxLength={500} />
        </div>

        {receipt.ocr_text && (
          <details className="ocr">
            <summary>Text read from the photo</summary>
            <pre>{receipt.ocr_text}</pre>
          </details>
        )}
        {error && <p className="err" role="alert">{error}</p>}

        <div className="form-actions">
          {!isNew && (
            confirmDelete
              ? <button type="button" className="btn danger" onClick={remove} disabled={busy}>Yes, delete it</button>
              : <button type="button" className="btn plain" onClick={() => setConfirmDelete(true)}>Delete</button>
          )}
          <span className="grow" />
          <button className="btn dark" disabled={busy}>{busy ? "Saving…" : isNew ? "Add receipt" : "Save changes"}</button>
        </div>
      </form>
    </Modal>
  );
}

// Convenience wrapper so pages can mount the drawer with one line.
export function DrawerHost({ receipt, onClose }) {
  return <AnimatePresence>{receipt && <ReceiptDrawer key={receipt.id ?? "new"} receipt={receipt} onClose={onClose} />}</AnimatePresence>;
}
