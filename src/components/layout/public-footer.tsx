"use client";

import { useLocale } from "@/i18n/locale-context";
import Link from "next/link";
import Image from "next/image";

export function PublicFooter() {
  const { messages: m } = useLocale();
  const f = m.footer;
  const year = new Date().getFullYear();

  return (
    <footer className="relative overflow-hidden border-t border-black/5 bg-[var(--sanad-green-deep)] py-10 text-white sm:py-12 md:py-14">
      <div
        className="pointer-events-none absolute -start-20 top-0 h-64 w-64 rounded-full bg-[var(--sanad-bg-secondary)]/20 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -end-16 bottom-0 h-56 w-56 rounded-full bg-[var(--sanad-teal)]/25 blur-3xl"
        aria-hidden
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid grid-cols-2 gap-8 text-center sm:gap-10 lg:grid-cols-4 lg:text-start">
          <div>
            <h4 className="mb-3 text-sm font-semibold text-[var(--sanad-bg-secondary)] sm:text-base">
              {f.shipping}
            </h4>
            <ul className="space-y-2 text-xs text-white/85 sm:text-sm">
              <li>
                <Link href="/services" className="transition-colors hover:text-white">
                  {f.road}
                </Link>
              </li>
              <li>
                <Link href="/services" className="transition-colors hover:text-white">
                  {f.tracking}
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="mb-3 text-sm font-semibold text-[var(--sanad-bg-secondary)] sm:text-base">
              {f.logistics}
            </h4>
            <ul className="space-y-2 text-xs text-white/85 sm:text-sm">
              <li>
                <Link href="/services" className="transition-colors hover:text-white">
                  {f.customs}
                </Link>
              </li>
              <li>
                <Link href="/services" className="transition-colors hover:text-white">
                  {f.packaging}
                </Link>
              </li>
              <li>
                <Link href="/services" className="transition-colors hover:text-white">
                  {f.customServices}
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="mb-3 text-sm font-semibold text-[var(--sanad-bg-secondary)] sm:text-base">
              {f.featuredLinks}
            </h4>
            <ul className="space-y-2 text-xs text-white/85 sm:text-sm">
              <li>
                <Link href="/about" className="transition-colors hover:text-white">
                  {m.nav.about}
                </Link>
              </li>
              <li>
                <Link href="/services" className="transition-colors hover:text-white">
                  {m.nav.services}
                </Link>
              </li>
              <li>
                <Link href="/#why" className="transition-colors hover:text-white">
                  {f.partners}
                </Link>
              </li>
              <li>
                <Link href="/contact" className="transition-colors hover:text-white">
                  {m.nav.contact}
                </Link>
              </li>
              <li>
                <Link href="/user" className="transition-colors hover:text-white">
                  {m.nav.login}
                </Link>
              </li>
            </ul>
          </div>

          <div className="col-span-2 lg:col-span-1">
            <div className="mb-3 flex flex-col items-center gap-2 lg:items-start">
              <Image
                src="/sanad-logo.png"
                alt="SANAD"
                width={120}
                height={120}
                className="h-12 w-auto object-contain brightness-0 invert sm:h-14"
              />
              <span className="font-brand font-brand-on-dark text-2xl">{m.landing.brandName}</span>
            </div>
            <p className="text-xs leading-relaxed text-white/85 sm:text-sm">{f.blurb}</p>
            <p className="mt-3 text-xs text-white/60">{f.region}</p>
          </div>
        </div>

        <div className="mt-8 border-t border-white/15 pt-6 text-center text-xs text-white/70 sm:mt-10 sm:text-sm">
          <p>
            © {year} SANAD. {f.copyright}
          </p>
        </div>
      </div>
    </footer>
  );
}
