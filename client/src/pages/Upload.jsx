import { useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { api } from "../api";
import { useApp } from "../context";
import { dayLabel, inr, monthLabel, useApi } from "../lib";
import { Counter, DrawerHost, GroupModal } from "../components/ui";

const OK_TYPE = /^image\/(jpeg|png|webp)$/;
let seq = 0;

export default function Upload() {
  const { groups, bump, month, setMonth } = useApp();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const [groupId, setGroupId] = useState(sp.get("group") || "");
  const [items, setItems] = useState([]);
  const [drag, setDrag] = useState(false);
  const [skipped, setSkipped] = useState(0);
  const [open, setOpen] = useState(null);
  const [newGroup, setNewGroup] = useState(false);
  const info = useApi("/api/info");
  const input = useRef(null);
  const queue = useRef([]);
  const running = useRef(false);

  const patch = (id, p) => setItems((s) => s.map((i) => (i.id === id ? { ...i, ...p } : i)));

  async function run() {
    if (running.current) return;
    running.current = true;
    while (queue.current.length) {
      const it = queue.current.shift();
      patch(it.id, { state: "reading" });
      try {
        patch(it.id, { state: "done", receipt: await api.upload(it.file, it.groupId) });
      } catch (e) {
        patch(it.id, { state: "error", error: e.message });
      }
    }
    running.current = false;
    bump();
  }

  function add(fileList) {
    const all = [...fileList];
    const files = all.filter((f) => OK_TYPE.test(f.type));
    setSkipped(all.length - files.length);
    if (!files.length) return;
    const fresh = files.map((file) => ({ id: ++seq, file, preview: URL.createObjectURL(file), state: "queued", groupId }));
    setItems((s) => [...fresh, ...s]);
    queue.current.push(...fresh);
    run();
  }

  const done = items.filter((i) => i.state === "done");
  const added = done.reduce((n, i) => n + i.receipt.amount, 0);
  const review = done.filter((i) => i.receipt.status === "review").length;
  const active = items.some((i) => i.state === "queued" || i.state === "reading");
  const otherMonth = useMemo(() => {
    const ms = [...new Set(done.map((i) => i.receipt.date.slice(0, 7)))];
    return month !== "all" && ms.length && !ms.includes(month) ? ms[0] : null;
  }, [done, month]);
  const target = groups.find((g) => String(g.id) === String(groupId));

  return (
    <div className="page narrow">
      <header className="page-head">
        <div>
          <h1>Add receipts</h1>
          <p className="sub">Drop in as many photos as you like. Each one is read and filed into the group you pick.</p>
        </div>
      </header>

      <div className="up-group">
        <div className="field inline">
          <label htmlFor="up-group">Put them in</label>
          <select id="up-group" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
            <option value="">No group</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.emoji} {g.name}</option>)}
          </select>
        </div>
        <button className="btn ghost" onClick={() => setNewGroup(true)}>New group</button>
      </div>

      <div
        className={`slot ${drag ? "over" : ""}`}
        role="button"
        tabIndex={0}
        aria-label="Choose receipt photos"
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), input.current?.click())}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
      >
        <span className="slot-mouth" aria-hidden="true" />
        <b>{drag ? "Let go to scan" : "Drop receipt photos here"}</b>
        <span>or click to choose files. JPG, PNG or WebP.</span>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      </div>
      {info.data?.first_scan_download && <p className="hint">The first scan downloads about 10 MB of language data. After that, scanning works offline.</p>}
      {skipped > 0 && <p className="err">{skipped} file{skipped === 1 ? " was" : "s were"} skipped. Only JPG, PNG and WebP photos work for now.</p>}

      {items.length > 0 && (
        <div className="up-summary" aria-live="polite">
          <div>
            <b>{done.length} of {items.length} read</b>
            {review > 0 && <span className="stamp">{review} to check</span>}
          </div>
          <div className="up-sum-amt">
            <Counter value={added} /> {target ? `added to ${target.name}` : "added"}
          </div>
          {!active && otherMonth && (
            <button className="btn ghost" onClick={() => { setMonth(otherMonth); nav("/"); }}>Jump to {monthLabel(otherMonth)}</button>
          )}
        </div>
      )}

      <ul className="jobs">
        <AnimatePresence initial={false}>
          {items.map((it) => (
            <motion.li key={it.id} layout="position" className="job paper" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
              <div className="thumb">
                <img src={it.preview} alt="" />
                {it.state === "reading" && <span className="scan" />}
              </div>
              <div className="job-body">
                {it.state === "queued" && <span className="muted">Waiting for its turn</span>}
                {it.state === "reading" && <span className="muted pulse">Reading {it.file.name}</span>}
                {it.state === "error" && <span className="err">{it.error}</span>}
                {it.state === "done" && (
                  <>
                    <b>{it.receipt.vendor}</b>
                    <span className="muted">{dayLabel(it.receipt.date)}</span>
                  </>
                )}
              </div>
              {it.state === "done" && (
                <>
                  {it.receipt.status === "review" && <span className="stamp">Check</span>}
                  <span className="slip-amt">{inr(it.receipt.amount)}</span>
                  <button className="btn dark sm" onClick={() => setOpen(it.receipt)}>{it.receipt.status === "review" ? "Fix details" : "Edit"}</button>
                </>
              )}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      <DrawerHost receipt={open} onClose={() => { setOpen(null); setItems((s) => [...s]); }} />
      <AnimatePresence>{newGroup && <GroupModal onClose={() => setNewGroup(false)} onSaved={(g) => setGroupId(String(g.id))} />}</AnimatePresence>
    </div>
  );
}
