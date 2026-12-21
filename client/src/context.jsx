import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "./api";

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const thisMonth = () => new Date().toISOString().slice(0, 7);

export function AppProvider({ children }) {
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const [months, setMonths] = useState([]);
  const [groups, setGroups] = useState([]);
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const [month, setMonthState] = useState(() => localStorage.getItem("outlay.month"));

  useEffect(() => {
    let live = true;
    Promise.all([api.get("/api/months"), api.get("/api/groups")])
      .then(([m, g]) => {
        if (!live) return;
        setMonths(m);
        setGroups(g);
        setOffline(false);
        // First visit: open on the newest month that has receipts.
        setMonthState((cur) => cur || m[0]?.month || thisMonth());
        setReady(true);
      })
      .catch(() => {
        if (!live) return;
        setOffline(true);
        setMonthState((cur) => cur || thisMonth());
        setReady(true);
      });
    return () => { live = false; };
  }, [version]);

  const setMonth = (m) => {
    setMonthState(m);
    localStorage.setItem("outlay.month", m);
  };

  return (
    <Ctx.Provider value={{ month, setMonth, months, groups, version, bump, ready, offline }}>
      {children}
    </Ctx.Provider>
  );
}
