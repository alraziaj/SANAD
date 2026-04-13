"use client";

import { useLocale } from "@/i18n/locale-context";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { LanguageSwitcher } from "./language-switcher";
import { MobileNav } from "./mobile-nav";


export function PublicNavbar() {
  const { messages: m, locale } = useLocale();
  const navItems = useMemo(
    () => [
      { href: "/", label: m.nav.home },
      { href: "/about", label: m.nav.about },
      { href: "/services", label: m.nav.services },
      { href: "/contact", label: m.nav.contact },
    ],
    [locale, m.nav.about, m.nav.contact, m.nav.home, m.nav.services],
  );
  const pathname = usePathname();
  const isHome = pathname === "/";
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const barSolid = !isHome || scrolled;

  useEffect(() => {
    if (!isHome) return;
    const threshold = 24;
    const onScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop;
      setScrolled(y > threshold);
    };
    let ticking = false;
    const tick = () => {
      onScroll();
      ticking = false;
    };
    const handler = () => {
      if (!ticking) {
        requestAnimationFrame(tick);
        ticking = true;
      }
    };
    window.addEventListener("scroll", handler, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", handler);
  }, [isHome]);

  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      // When the navbar is transparent on the home hero, use a dark theme-color so the
      // mobile status bar blends with the hero image overlay (feels like one piece).
      meta.setAttribute("content", barSolid ? "#ffffff" : "#0b1220");
    }
  }, [barSolid]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  return (
    <>
      <nav
        className={`fixed start-0 end-0 top-0 z-50 pt-[env(safe-area-inset-top)] transition-[background-color,box-shadow,backdrop-filter,border-color] duration-300 ${
          barSolid
            ? "border-b border-black/10 bg-white/95 shadow-md backdrop-blur-[15px]"
            : "border-transparent bg-transparent shadow-none backdrop-blur-none"
        }`}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
          <Link href="/" className="transition-transform duration-300 hover:scale-105">
            <Image
              src="/al-tamayoz-logo.png"
              alt="Al Tamayoz | التميز"
              width={300}
              height={300}
              className={`h-[32px] w-auto object-contain sm:h-[40px] ${barSolid ? "" : "brightness-0 invert"}`}
              priority
            />
          </Link>

          <ul className="hidden items-center gap-6 md:flex">
            {navItems.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={`nav-link-underline rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    barSolid
                      ? "text-brand-dark hover:bg-brand-light/10 hover:text-brand-light"
                      : "text-white hover:bg-white/10 hover:text-brand-light"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            ))}
            <li className="flex items-center">
              <LanguageSwitcher variant={barSolid ? "solid" : "transparent"} />
            </li>
            <li>
              <Link
                href="/login"
                className="btn-crystal-pill btn-crystal-pill--blue px-5 py-2 text-sm font-semibold"
              >
                {m.nav.login}
              </Link>
            </li>
          </ul>

          <div className="flex items-center gap-2 md:hidden">
            <LanguageSwitcher variant={barSolid ? "solid" : "transparent"} />
            <button
              type="button"
              className={`mobile-menu-btn rounded-md p-2 ${
                barSolid ? "text-brand-dark hover:bg-black/5" : "text-white hover:bg-white/10"
              }`}
              aria-label={m.aria.openMenu}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(true)}
            >
              <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          </div>
        </div>
      </nav>

      <MobileNav key={locale} open={mobileOpen} onClose={() => setMobileOpen(false)} />
    </>
  );
}
