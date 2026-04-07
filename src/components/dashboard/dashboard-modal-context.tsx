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
<<<<<<< HEAD
    throw new Error("useDashboardModalOverlay must be used within DashboardModalProvider");
=======
    // Be resilient in case a page is rendered outside the dashboard shell (or during transitional renders).
    // A missing provider should not crash the entire dashboard route.
    return {
      fullscreenModalOpen: false,
      setFullscreenModalOpen: () => {},
    } satisfies DashboardModalContextValue;
>>>>>>> refs/remotes/origin/main
  }
  return ctx;
}
