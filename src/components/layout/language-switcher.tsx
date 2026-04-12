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
    "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors sm:px-3.5 sm:py-2 sm:text-sm " +
    (solid
      ? "text-brand-dark hover:bg-brand-light/10 hover:text-brand-light"
      : "text-white hover:bg-white/12 hover:text-white");

  return (
    <div
      className={`flex shrink-0 items-center gap-0.5 rounded-full border p-1 ${
        solid
          ? "border-gray-200/80 bg-white/55 shadow-sm backdrop-blur-xl"
          : "border-white/35 bg-white/12 backdrop-blur-xl"
      }`}
      role="group"
      aria-label="Language"
    >
      <button
        type="button"
        className={`${baseBtn} ${locale === "ar" ? (solid ? "border border-gray-200/60 bg-white/90 shadow-sm backdrop-blur-md" : "border border-white/35 bg-white/28 shadow-sm backdrop-blur-md") : ""}`}
        onClick={() => applyLocale("ar")}
      >
        {messages.lang.ar}
      </button>
      <button
        type="button"
        className={`${baseBtn} ${locale === "en" ? (solid ? "border border-gray-200/60 bg-white/90 shadow-sm backdrop-blur-md" : "border border-white/35 bg-white/28 shadow-sm backdrop-blur-md") : ""}`}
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
