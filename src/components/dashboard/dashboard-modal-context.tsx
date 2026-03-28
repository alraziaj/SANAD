"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";

type DashboardModalContextValue = {
  fullscreenModalOpen: boolean;
  setFullscreenModalOpen: (value: boolean) => void;
};

const DashboardModalContext = createContext<DashboardModalContextValue | null>(null);

export function DashboardModalProvider({ children }: { children: React.ReactNode }) {
  const [fullscreenModalOpen, setFullscreenModalOpenState] = useState(false);
  const setFullscreenModalOpen = useCallback((value: boolean) => {
    setFullscreenModalOpenState(value);
  }, []);

  const value = useMemo(
    () => ({ fullscreenModalOpen, setFullscreenModalOpen }),
    [fullscreenModalOpen, setFullscreenModalOpen],
  );

  return <DashboardModalContext.Provider value={value}>{children}</DashboardModalContext.Provider>;
}

export function useDashboardModalOverlay() {
  const ctx = useContext(DashboardModalContext);
  if (!ctx) {
    throw new Error("useDashboardModalOverlay must be used within DashboardModalProvider");
  }
  return ctx;
}
