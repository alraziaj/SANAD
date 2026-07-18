"use client";

import type { Locale } from "@/i18n/types";
import { useLocale } from "@/i18n/locale-context";
import { PUBLIC_ROUTE_TRANSITION_START } from "@/components/layout/public-route-loader";
import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

type LanguageSwitcherProps = {
  variant: "solid" | "transparent";
};

const LANG_OPTIONS: Locale[] = ["ar", "en", "tr"];

export function LanguageSwitcher({ variant }: LanguageSwitcherProps) {
  const { locale, messages, switchLocale } = useLocale();
  const solid = variant === "solid";
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const labels: Record<Locale, string> = {
    ar: messages.lang.ar,
    en: messages.lang.en,
    tr: messages.lang.tr,
  };

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  function applyLocale(next: Locale) {
    setOpen(false);
    if (next === locale) return;
    window.dispatchEvent(new Event(PUBLIC_ROUTE_TRANSITION_START));
    void switchLocale(next);
  }

  return (
    <div className="relative shrink-0" ref={rootRef}>
      <button
        type="button"
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 sm:py-2 sm:text-sm ${
          solid
            ? "border-black/10 bg-white/55 text-brand-dark shadow-sm backdrop-blur-xl hover:bg-white/80"
            : "border-white/50 bg-white/25 text-[var(--sanad-ink)] shadow-sm backdrop-blur-xl hover:bg-white/40"
        }`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Language"
        onClick={() => setOpen((v) => !v)}
      >
        <span>{labels[locale]}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 opacity-70 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>

      {open ? (
        <ul
          role="listbox"
          className="absolute end-0 top-[calc(100%+0.4rem)] z-[60] min-w-[9.5rem] overflow-hidden rounded-2xl border border-black/8 bg-white/90 py-1 shadow-xl backdrop-blur-xl"
        >
          {LANG_OPTIONS.map((code) => {
            const selected = code === locale;
            return (
              <li key={code} role="option" aria-selected={selected}>
                <button
                  type="button"
                  className={`flex w-full items-center px-3 py-2.5 text-start text-sm transition-colors ${
                    selected
                      ? "bg-brand-accent/10 font-semibold text-brand-accent"
                      : "text-[var(--sanad-ink)] hover:bg-black/5"
                  }`}
                  onClick={() => applyLocale(code)}
                >
                  {labels[code]}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
