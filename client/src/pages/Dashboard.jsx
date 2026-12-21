import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { useApp } from "../context";
import { CATEGORIES, daysInMonth, inr, monthLabel, shiftMonth, shortMonth, useApi } from "../lib";
import { Counter, DrawerHost, Empty, MonthBar, Slip } from "../components/ui";

function ChartTip({ active, payload, label, fmtLabel }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="tip">
      <b>{fmtLabel ? fmtLabel(label, payload[0]) : payload[0].name}</b>
      <span>{inr(payload[0].value)}</span>
    </div>
  );
}

function Tape({ sum, month }) {
  const diff = sum.prev_total != null ? sum.total - sum.prev_total : null;
  return (
    <div className="tape-wrap">
      <motion.section
        key={month}
        className="tape"
        aria-label={`Total for ${monthLabel(month)}`}
        initial={{ clipPath: "inset(0 0 100% 0)" }}
        animate={{ clipPath: "inset(0 0 0% 0)" }}
        transition={{ duration: 0.9, ease: [0.3, 0.7, 0.2, 1] }}
      >
        <div className="tape-body paper">
        <header className="tape-head">
          <h2>{monthLabel(month)}</h2>
          <span>{sum.count} receipt{sum.count === 1 ? "" : "s"}</span>
        </header>

        <div className="tape-lines">
          {sum.groups.map((g, i) => {
            const share = sum.total ? (g.total / sum.total) * 100 : 0;
            const to = g.id ? `/groups/${g.id}` : "/receipts?group=none";
            return (
              <motion.div key={g.id ?? "none"} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.08 }}>
                <Link to={to} className="tape-line">
                  <span className="tl-name"><i style={{ background: g.color }} />{g.emoji} {g.name}</span>
                  <span className="tl-dots" aria-hidden="true" />
                  <span className="tl-amt">{inr(g.total)}</span>
                </Link>
                <div className="tl-sub">
                  <span>{g.count} receipt{g.count === 1 ? "" : "s"}, {Math.round(share)}%</span>
                  <span className="bar"><motion.i style={{ background: g.color }} initial={{ width: 0 }} animate={{ width: `${share}%` }} transition={{ delay: 0.5 + i * 0.08, duration: 0.7, ease: "easeOut" }} /></span>
                </div>
              </motion.div>
            );
          })}
        </div>

        <div className="tape-total">
          <span>Total</span>
          <Counter value={sum.total} className="big" />
        </div>
        {diff !== null && (
          <p className="tape-diff">
            {diff === 0 ? "Same as" : `${inr(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than`} {monthLabel(shiftMonth(month, -1))}
          </p>
        )}
        </div>
        <div className="zig" aria-hidden="true" />
      </motion.section>
    </div>
  );
}

export default function Dashboard() {
  const { month, months } = useApp();
  const sum = useApi(`/api/summary?month=${month}`);
  const recent = useApi(`/api/receipts?month=${month}`);
  const [open, setOpen] = useState(null);

  const bars = useMemo(() => {
    if (!sum.data) return [];
    if (month === "all") return [...months].reverse().map((m) => ({ key: m.month, label: shortMonth(m.month), total: m.total }));
    const byDay = Object.fromEntries(sum.data.daily.map((d) => [d.date, d.total]));
    return Array.from({ length: daysInMonth(month) }, (_, i) => {
      const day = String(i + 1).padStart(2, "0");
      return { key: `${month}-${day}`, label: String(i + 1), total: byDay[`${month}-${day}`] || 0 };
    });
  }, [sum.data, month, months]);

  const s = sum.data;
  const cats = (s?.categories || []).map((c) => ({ ...c, name: CATEGORIES[c.category]?.label || "Other", fill: CATEGORIES[c.category]?.color || "#BFC6FF" }));

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Overview</h1>
          {s?.review > 0 && (
            <p className="sub"><Link to="/receipts?review=1" className="ulink">{s.review} receipt{s.review === 1 ? " needs" : "s need"} a look</Link></p>
          )}
        </div>
        <MonthBar />
      </header>

      {s && s.count === 0 ? (
        <Empty title={`Nothing in ${monthLabel(month)} yet`}>
          Add receipts, or pick another month above. <Link to="/upload" className="ulink">Add receipts</Link>
        </Empty>
      ) : s && (
        <div className="dash">
          <Tape sum={s} month={month} />

          <div className="dash-side">
            <section>
              <h2>Where it went</h2>
              <div className="donut-row">
                <div className="donut">
                  <ResponsiveContainer width="100%" height={190}>
                    <PieChart>
                      <Pie data={cats} dataKey="total" nameKey="name" innerRadius={52} outerRadius={86} paddingAngle={2} stroke="none" animationDuration={800}>
                        {cats.map((c) => <Cell key={c.category} fill={c.fill} />)}
                      </Pie>
                      <Tooltip content={<ChartTip />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="legend">
                  {cats.map((c) => (
                    <li key={c.category}><i style={{ background: c.fill }} />{c.name}<b>{inr(c.total)}</b></li>
                  ))}
                </ul>
              </div>
            </section>

            <section>
              <h2>{month === "all" ? "Month by month" : "Day by day"}</h2>
              <ResponsiveContainer width="100%" height={150}>
                <BarChart data={bars} margin={{ top: 6, right: 0, left: 0, bottom: 0 }}>
                  <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "rgba(255,255,255,.35)" }} tick={{ fill: "rgba(255,255,255,.75)", fontSize: 11 }} interval={month === "all" ? 0 : 2} />
                  <Tooltip cursor={{ fill: "rgba(255,255,255,.1)" }} content={<ChartTip fmtLabel={(l, p) => (month === "all" ? l : `${l} ${monthLabel(month).split(" ")[0]}`)} />} />
                  <Bar dataKey="total" fill="#FFE14A" radius={[3, 3, 0, 0]} animationDuration={800} />
                </BarChart>
              </ResponsiveContainer>
            </section>

            <section>
              <div className="sec-head">
                <h2>Latest receipts</h2>
                <Link to="/receipts" className="ulink">See all</Link>
              </div>
              <div className="slips">
                {(recent.data || []).slice(0, 5).map((r) => <Slip key={r.id} r={r} onOpen={setOpen} />)}
              </div>
            </section>
          </div>
        </div>
      )}
      <DrawerHost receipt={open} onClose={() => setOpen(null)} />
    </div>
  );
}
