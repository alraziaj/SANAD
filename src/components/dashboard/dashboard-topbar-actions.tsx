 "use client";

import React, { createContext, useContext, useMemo, useState } from "react";

type Ctx = {
  right: React.ReactNode;
  setRight: (node: React.ReactNode) => void;
};

const DashboardTopbarActionsContext = createContext<Ctx | null>(null);

export function DashboardTopbarActionsProvider({ children }: { children: React.ReactNode }) {
  const [right, setRight] = useState<React.ReactNode>(null);
  const value = useMemo(() => ({ right, setRight }), [right]);
  return (
    <DashboardTopbarActionsContext.Provider value={value}>
      {children}
    </DashboardTopbarActionsContext.Provider>
  );
}

export function useDashboardTopbarActions() {
  const ctx = useContext(DashboardTopbarActionsContext);
  if (!ctx) {
    throw new Error("useDashboardTopbarActions must be used within DashboardTopbarActionsProvider");
  }
  return ctx;
}

