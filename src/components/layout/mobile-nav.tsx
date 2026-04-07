"use client";

import { useLocale } from "@/i18n/locale-context";
import Image from "next/image";
import Link from "next/link";
import { useMemo } from "react";

type MobileNavProps = {
  open: boolean;
  onClose: () => void;
};

export function MobileNav({ open, onClose }: MobileNavProps) {
  const { messages: m, locale } = useLocale();
  const items = useMemo(
    () => [
      { href: "/", label: m.nav.home },
      { href: "/about", label: m.nav.about },
      { href: "/services", label: m.nav.services },
      { href: "/contact", label: m.nav.contact },
      { href: "/login", label: m.nav.login },
    ],
    [locale, m.nav.about, m.nav.contact, m.nav.home, m.nav.login, m.nav.services],
  );

  return (
    <>
      <div
        className={`sidebar-overlay ${open ? "open" : ""}`}
        onClick={onClose}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        aria-hidden={!open}
        role="presentation"
      />
      <aside className={`sidebar-panel ${open ? "open" : ""}`} id="mobile-sidebar">
        <div className="relative border-b border-white/10 px-6 py-6 text-center">
          <button
            type="button"
            onClick={onClose}
            className="absolute end-4 top-4 rounded-md p-2 text-white hover:bg-white/10"
            aria-label={m.aria.closeMenu}
          >
            <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          <Image
            src="/al-tamayoz-logo.png"
            alt="Al Tamayoz | التميز"
<<<<<<< HEAD
            width={200}
            height={80}
            className="mx-auto h-16 w-auto object-contain brightness-0 invert"
=======
            width={480}
            height={180}
            className="mx-auto h-24 w-auto object-contain brightness-0 invert"
>>>>>>> refs/remotes/origin/main
          />
        </div>
        <nav className="py-4">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block border-b border-white/5 px-6 py-4 text-[1.1rem] text-white transition-colors hover:bg-white/10 hover:text-brand-orange"
              onClick={onClose}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </aside>
    </>
  );
}
