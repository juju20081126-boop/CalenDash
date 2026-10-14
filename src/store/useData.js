import { createContext, useContext } from "react";

// Lives apart from dataStore.jsx so that file only exports components (keeps fast refresh working).
export const DataContext = createContext(null);

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData must be used inside DataProvider");
  return ctx;
}
