import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { api } from "../api";
import { useApp } from "../context";
import { inr, monthLabel, useApi } from "../lib";
import { Counter, DrawerHost, Empty, GroupModal, Modal, Slip } from "../components/ui";
import { Budget } from "./Groups";

export default function GroupDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { bump } = useApp();
  const g = useApi(`/api/groups/${id}`);
  const recs = useApi(`/api/receipts?group=${id}`);
  const [open, setOpen] = useState(null);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const grouped = useMemo(() => {
    const out = new Map();
    for (const r of recs.data || []) {
      const m = r.date.slice(0, 7);
      if (!out.has(m)) out.set(m, { month: m, total: 0, items: [] });
      const e = out.get(m);
      e.total += r.amount;
      e.items.push(r);
    }
    return [...out.values()];
  }, [recs.data]);

  if (g.error) return <div className="page"><Empty title="Group not found">It may have been deleted. <Link to="/groups" className="ulink">Back to groups</Link></Empty></div>;
  if (!g.data) return <div className="page" />;
  const group = g.data;
  const peak = Math.max(...group.by_month.map((m) => m.total), 1);

  async function remove(withReceipts) {
    await api.del(`/api/groups/${group.id}${withReceipts ? "?receipts=delete" : ""}`);
    bump();
    nav("/groups");
  }

  return (
    <div className="page">
      <Link to="/groups" className="back">‹ Groups</Link>
      <header className="gd-head">
        <span className="gd-emoji" style={{ background: group.color }}>{group.emoji}</span>
        <div>
          <h1>{group.name}</h1>
          <p className="sub">{group.count} receipt{group.count === 1 ? "" : "s"} in total</p>
        </div>
        <div className="gd-total"><small>Total</small><Counter value={group.total} className="big-num" /></div>
      </header>

      <div className="gd-actions">
        <Link className="btn" to={`/upload?group=${group.id}`}>Add receipts</Link>
        <a className="btn ghost" href={`/api/report.csv?group=${group.id}&month=all`}>Download CSV</a>
        <button className="btn ghost" onClick={() => setEditing(true)}>Edit group</button>
        <button className="btn ghost" onClick={() => setDeleting(true)}>Delete group</button>
      </div>

      {group.budget && <div className="gd-budget"><Budget total={group.total} budget={group.budget} /></div>}

      {group.by_month.length > 0 && (
        <section className="gd-months">
          <h2>By month</h2>
          {group.by_month.map((m, i) => (
            <div key={m.month} className="gm-row">
              <span>{monthLabel(m.month)}</span>
              <span className="bar"><motion.i style={{ background: group.color }} initial={{ width: 0 }} animate={{ width: `${(m.total / peak) * 100}%` }} transition={{ delay: i * 0.06, duration: 0.7, ease: "easeOut" }} /></span>
              <b>{inr(m.total)}</b>
            </div>
          ))}
        </section>
      )}

      <section>
        <h2>Receipts</h2>
        {grouped.length === 0 && <Empty title="No receipts in this group yet"><Link to={`/upload?group=${group.id}`} className="ulink">Upload the first one</Link></Empty>}
        {grouped.map((m) => (
          <div key={m.month} className="month-block">
            <div className="mb-head"><h3>{monthLabel(m.month)}</h3><span>{inr(m.total)}</span></div>
            <div className="slips">{m.items.map((r) => <Slip key={r.id} r={r} onOpen={setOpen} />)}</div>
          </div>
        ))}
      </section>

      <DrawerHost receipt={open} onClose={() => setOpen(null)} />
      <AnimatePresence>
        {editing && <GroupModal group={group} onClose={() => setEditing(false)} />}
        {deleting && (
          <Modal title="Delete group" onClose={() => setDeleting(false)}>
            <div className="form">
              <h2>Delete {group.name}?</h2>
              <p>This group has {group.count} receipt{group.count === 1 ? "" : "s"}. Choose what happens to them.</p>
              <div className="form-actions stack">
                <button className="btn dark" onClick={() => remove(false)}>Delete group, keep receipts</button>
                <button className="btn danger" onClick={() => remove(true)}>Delete group and its receipts</button>
                <button className="btn plain" onClick={() => setDeleting(false)}>Cancel</button>
              </div>
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
