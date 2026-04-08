"use client";

import type { Locale } from "@/i18n/types";
import { useLocale } from "@/i18n/locale-context";
import { PUBLIC_ROUTE_TRANSITION_START } from "@/components/layout/public-route-loader";

type LanguageSwitcherProps = {
  variant: "solid" | "transparent";
};

export function LanguageSwitcher({ variant }: LanguageSwitcherProps) {
  const { locale, messages, switchLocale } = useLocale();
  const solid = variant === "solid";
  const baseBtn =
    "rounded-md px-2 py-1 text-xs font-semibold transition-colors sm:text-sm " +
    (solid
      ? "text-brand-dark hover:bg-brand-light/15 hover:text-brand-light"
      : "text-white hover:bg-white/15 hover:text-white");

  return (
    <div
      className={`flex shrink-0 items-center gap-1 rounded-lg p-0.5 ${solid ? "bg-gray-100/90" : "bg-white/15"}`}
      role="group"
      aria-label="Language"
    >
      <button
        type="button"
        className={`${baseBtn} ${locale === "ar" ? (solid ? "bg-white shadow-sm" : "bg-white/25") : ""}`}
        onClick={() => applyLocale("ar")}
      >
        {messages.lang.ar}
      </button>
      <button
        type="button"
        className={`${baseBtn} ${locale === "en" ? (solid ? "bg-white shadow-sm" : "bg-white/25") : ""}`}
        onClick={() => applyLocale("en")}
      >
        {messages.lang.en}
      </button>
    </div>
  );

  function applyLocale(next: Locale) {
    window.dispatchEvent(new Event(PUBLIC_ROUTE_TRANSITION_START));
    void switchLocale(next);
  }
}
