import { Link, NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { AppProvider, useApp } from "./context";
import Dashboard from "./pages/Dashboard";
import Groups from "./pages/Groups";
import GroupDetail from "./pages/GroupDetail";
import Upload from "./pages/Upload";
import Receipts from "./pages/Receipts";
import Report from "./pages/Report";

function Logo() {
  return (
    <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M7 3h18v26l-4.5-3.2L16 29l-4.5-3.2L7 29z" fill="#FFE14A" />
      <path d="M11 10h10M11 15h10M11 20h6" stroke="#0E1442" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function Shell() {
  const loc = useLocation();
  const { ready, offline } = useApp();
  const links = [["/", "Overview"], ["/groups", "Groups"], ["/receipts", "Receipts"], ["/report", "Report"]];

  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand"><Logo />Outlay</Link>
        <nav aria-label="Main">
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => (isActive ? "on" : "")}>{label}</NavLink>
          ))}
        </nav>
        <Link className="btn" to="/upload">Add receipts</Link>
      </header>

      {offline && (
        <div className="banner" role="alert">
          Can't reach the Outlay server. If you started it with <code>npm run dev</code>, check that the terminal is still running.
        </div>
      )}

      {ready && (
        <motion.main key={loc.pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
          <Routes location={loc}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/groups" element={<Groups />} />
            <Route path="/groups/:id" element={<GroupDetail />} />
            <Route path="/upload" element={<Upload />} />
            <Route path="/receipts" element={<Receipts />} />
            <Route path="/report" element={<Report />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </motion.main>
      )}
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
