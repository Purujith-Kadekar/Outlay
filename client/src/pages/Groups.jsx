import { useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useApp } from "../context";
import { inr, monthLabel } from "../lib";
import { Counter, Empty, GroupModal } from "../components/ui";

export function Budget({ total, budget }) {
  if (!budget) return null;
  const pct = Math.min(100, (total / budget) * 100);
  const over = total > budget;
  return (
    <div className="budget">
      <span className="bar"><motion.i className={over ? "over" : ""} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8, ease: "easeOut" }} /></span>
      <small>{over ? `${inr(total - budget)} over the ${inr(budget)} budget` : `${inr(budget - total)} left of ${inr(budget)}`}</small>
    </div>
  );
}

export default function Groups() {
  const { groups, month } = useApp();
  const [creating, setCreating] = useState(false);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Groups</h1>
          <p className="sub">One per project or event. Upload its receipts and see its total.</p>
        </div>
        <button className="btn" onClick={() => setCreating(true)}>New group</button>
      </header>

      {groups.length === 0 ? (
        <Empty title="No groups yet">
          Make one for each project or event, like "Tech Summit". <button className="ulink" onClick={() => setCreating(true)}>Create your first group</button>
        </Empty>
      ) : (
        <div className="gtags">
          {groups.map((g) => (
            <Link key={g.id} to={`/groups/${g.id}`} className="gtag paper" style={{ "--c": g.color }}>
              <span className="gtag-top"><span className="gtag-emoji">{g.emoji}</span><b>{g.name}</b></span>
              <Counter value={g.total} className="gtag-total" />
              <small>{g.count} receipt{g.count === 1 ? "" : "s"} in total</small>
              {month !== "all" && <small>{g.month_total ? `${inr(g.month_total)} in ${monthLabel(month)}` : `Nothing in ${monthLabel(month)}`}</small>}
              <Budget total={g.total} budget={g.budget} />
            </Link>
          ))}
        </div>
      )}
      <AnimatePresence>{creating && <GroupModal onClose={() => setCreating(false)} />}</AnimatePresence>
    </div>
  );
}
