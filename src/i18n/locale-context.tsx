"use client";

import type { Locale } from "@/i18n/types";
import { createContext, useCallback, useContext, useMemo } from "react";
import { dictionaries } from "./dictionaries";
import type { Messages } from "./dictionaries/dictionary-types";

type LocaleContextValue = {
  locale: Locale;
  messages: Messages;
  switchLocale: (locale: Locale) => Promise<void>;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: React.ReactNode;
}) {
  const messages = useMemo(() => dictionaries[initialLocale], [initialLocale]);

  const switchLocale = useCallback(async (next: Locale) => {
    if (next === initialLocale) return;
    await fetch("/api/locale", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ locale: next }),
    });
    window.location.reload();
  }, [initialLocale]);

  const value = useMemo(
    () => ({
      locale: initialLocale,
      messages,
      switchLocale,
    }),
    [initialLocale, messages, switchLocale],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error("useLocale must be used within LocaleProvider");
  }
  return ctx;
}
