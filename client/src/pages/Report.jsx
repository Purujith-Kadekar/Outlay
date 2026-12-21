import { useMemo } from "react";
import { useApp } from "../context";
import { CATEGORIES, dayLabel, inr, monthLabel, useApi } from "../lib";
import { MonthBar } from "../components/ui";

export default function Report() {
  const { month } = useApp();
  const recs = useApi(`/api/receipts?month=${month}`);
  const sum = useApi(`/api/summary?month=${month}`);

  const sections = useMemo(() => {
    const map = new Map();
    for (const r of recs.data || []) {
      const key = r.group_id ?? "none";
      if (!map.has(key)) map.set(key, { key, name: r.group_name || "No group", emoji: r.group_emoji || "📥", total: 0, items: [] });
      const s = map.get(key);
      s.total += r.amount;
      s.items.push(r);
    }
    return [...map.values()].sort((a, b) => b.total - a.total);
  }, [recs.data]);

  const s = sum.data;
  const generated = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="page">
      <header className="page-head no-print">
        <div>
          <h1>Report</h1>
          <p className="sub">A clean summary you can save as a PDF or open in a spreadsheet.</p>
        </div>
        <MonthBar />
      </header>

      <div className="report-actions no-print">
        <button className="btn" onClick={() => window.print()}>Print or save as PDF</button>
        <a className="btn ghost" href={`/api/report.csv?month=${month}`}>Download CSV</a>
      </div>

      {s && (
        <article className="report paper">
          <header className="r-head">
            <div>
              <h1>Expense report</h1>
              <p>{monthLabel(month)}</p>
            </div>
            <div className="r-total"><small>Total spent</small><b>{inr(s.total)}</b></div>
          </header>

          {s.count === 0 ? <p>No receipts in this period.</p> : (
            <>
              <section>
                <h2>By group</h2>
                <table>
                  <thead><tr><th>Group</th><th className="num">Receipts</th><th className="num">Total</th><th className="num">Share</th></tr></thead>
                  <tbody>
                    {s.groups.map((g) => (
                      <tr key={g.id ?? "none"}>
                        <td>{g.emoji} {g.name}</td>
                        <td className="num">{g.count}</td>
                        <td className="num">{inr(g.total)}</td>
                        <td className="num">{s.total ? Math.round((g.total / s.total) * 100) : 0}%</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot><tr><td>Total</td><td className="num">{s.count}</td><td className="num">{inr(s.total)}</td><td /></tr></tfoot>
                </table>
              </section>

              {sections.map((g) => (
                <section key={g.key} className="r-group">
                  <h2>{g.emoji} {g.name}<span>{inr(g.total)}</span></h2>
                  <table>
                    <thead><tr><th>Date</th><th>Shop</th><th>Category</th><th className="num">Amount</th></tr></thead>
                    <tbody>
                      {[...g.items].reverse().map((r) => (
                        <tr key={r.id}>
                          <td>{dayLabel(r.date)}</td>
                          <td>{r.vendor}{r.note ? <small> {r.note}</small> : null}</td>
                          <td>{CATEGORIES[r.category]?.label || "Other"}</td>
                          <td className="num">{inr(r.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              ))}

              <section>
                <h2>By category</h2>
                <table>
                  <tbody>
                    {s.categories.map((c) => (
                      <tr key={c.category}><td>{CATEGORIES[c.category]?.label || "Other"}</td><td className="num">{inr(c.total)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </>
          )}
          <footer className="r-foot">Generated {generated} by Outlay. All amounts in INR.</footer>
        </article>
      )}
    </div>
  );
}
