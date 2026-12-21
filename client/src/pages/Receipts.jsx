import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useApp } from "../context";
import { inr, monthLabel, useApi } from "../lib";
import { DrawerHost, Empty, MonthBar, Slip } from "../components/ui";

export default function Receipts() {
  const { month, groups } = useApp();
  const [sp, setSp] = useSearchParams();
  const group = sp.get("group") || "";
  const review = sp.get("review") === "1";
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 250);
    return () => clearTimeout(t);
  }, [text]);

  const url = `/api/receipts?month=${month}${group ? `&group=${group}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
  const { data } = useApi(url);
  const rows = useMemo(() => (data || []).filter((r) => !review || r.status === "review"), [data, review]);
  const total = rows.reduce((n, r) => n + r.amount, 0);

  const setParam = (k, v) => {
    const next = new URLSearchParams(sp);
    if (v) next.set(k, v); else next.delete(k);
    setSp(next, { replace: true });
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Receipts</h1>
          <p className="sub">{rows.length} receipt{rows.length === 1 ? "" : "s"}, {inr(total)} in {monthLabel(month)}</p>
        </div>
        <MonthBar />
      </header>

      <div className="filters">
        <div className="field inline">
          <label htmlFor="f-group">Group</label>
          <select id="f-group" value={group} onChange={(e) => setParam("group", e.target.value)}>
            <option value="">All groups</option>
            <option value="none">No group</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.emoji} {g.name}</option>)}
          </select>
        </div>
        <div className="field inline grow">
          <label htmlFor="f-q">Search</label>
          <input id="f-q" type="search" placeholder="Shop or note" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <label className="check">
          <input type="checkbox" checked={review} onChange={(e) => setParam("review", e.target.checked ? "1" : "")} />
          Needs a look
        </label>
        <button className="btn" onClick={() => setOpen({})}>Add by hand</button>
      </div>

      {rows.length === 0 ? (
        <Empty title="No receipts match">Try another month, clear the filters, or add one.</Empty>
      ) : (
        <div className="slips">{rows.map((r) => <Slip key={r.id} r={r} onOpen={setOpen} />)}</div>
      )}
      <DrawerHost receipt={open} onClose={() => setOpen(null)} />
    </div>
  );
}
