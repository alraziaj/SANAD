"use client";

import { useLocale } from "@/i18n/locale-context";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Minus, Plus } from "lucide-react";

const FOOTER_LOGO_SIZES = [
  { cls: "h-[40px]", label: "40×15" },
  { cls: "h-[60px]", label: "60×23" },
  { cls: "h-[80px]", label: "80×30" },
  { cls: "h-[100px]", label: "100×38" },
  { cls: "h-[120px]", label: "120×45" },
] as const;

export function PublicFooter() {
  const { messages: m } = useLocale();
  const f = m.footer;
  const year = new Date().getFullYear();
  const pathname = usePathname();
  const isLanding = pathname === "/";
  const [footerLogoSize, setFooterLogoSize] = useState(1);

  return (
    <footer className="bg-brand-dark py-8 text-white sm:py-10 md:py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid grid-cols-2 gap-6 text-center lg:text-start sm:gap-8 md:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-1">
            <h4 className="mb-2 text-sm font-semibold text-brand-orange sm:mb-3 sm:text-base md:mb-4 md:text-lg">{f.shipping}</h4>
            <ul className="space-y-1.5 text-xs sm:space-y-2 sm:text-sm">
              <li>
                <Link href="/services" className="transition-colors hover:text-brand-light">
                  {f.road}
                </Link>
              </li>
              <li>
                <Link href="/services" className="transition-colors hover:text-brand-light">
                  {f.air}
                </Link>
              </li>
              <li>
                <Link href="/services" className="transition-colors hover:text-brand-light">
                  {f.sea}
                </Link>
              </li>
              <li>
                <Link href="/services" className="transition-colors hover:text-brand-light">
                  {f.tracking}
                </Link>
              </li>
              <li>
                <Link href="/services" className="transition-colors hover:text-brand-light">
                  {f.storageServices}
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-1">
            <h4 className="mb-2 text-sm font-semibold text-brand-orange sm:mb-3 sm:text-base md:mb-4 md:text-lg">{f.logistics}</h4>
            <ul className="space-y-1.5 text-xs sm:space-y-2 sm:text-sm">
              <li>
                <Link href="/services" className="transition-colors hover:text-brand-light">
                  {f.customs}
                </Link>
              </li>
              <li>
                <Link href="/services" className="transition-colors hover:text-brand-light">
                  {f.warehouseMgmt}
                </Link>
              </li>
              <li>
                <Link href="/services" className="transition-colors hover:text-brand-light">
                  {f.localDistribution}
                </Link>
              </li>
              <li>
                <Link href="/services" className="transition-colors hover:text-brand-light">
                  {f.packaging}
                </Link>
              </li>
              <li>
                <Link href="/services" className="transition-colors hover:text-brand-light">
                  {f.customServices}
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-1">
            <h4 className="mb-2 text-sm font-semibold text-brand-orange sm:mb-3 sm:text-base md:mb-4 md:text-lg">{f.featuredLinks}</h4>
            <ul className="space-y-1.5 text-xs sm:space-y-2 sm:text-sm">
              <li>
                <Link href="/about" className="transition-colors hover:text-brand-light">
                  {m.nav.about}
                </Link>
              </li>
              <li>
                <Link href="/services" className="transition-colors hover:text-brand-light">
                  {m.nav.services}
                </Link>
              </li>
              <li>
                <Link href="/#partners" className="transition-colors hover:text-brand-light">
                  {f.partners}
                </Link>
              </li>
              <li>
                <Link href="/services" className="transition-colors hover:text-brand-light">
                  {f.trackShipment}
                </Link>
              </li>
              <li>
                <Link href="/contact" className="transition-colors hover:text-brand-light">
                  {m.nav.contact}
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-1">
            <h4 className="mb-2 text-sm font-semibold text-brand-orange sm:mb-3 sm:text-base md:mb-4 md:text-lg">{f.stayInTouch}</h4>
            <div className="space-y-2 text-xs sm:space-y-3 sm:text-sm">
              <div className="flex items-center justify-center lg:justify-start gap-2">
                <span className="text-brand-orange">◎</span>
                <span>{f.region}</span>
              </div>
              <div className="flex items-center justify-center lg:justify-start gap-2">
                <span className="text-brand-orange">☎</span>
                <span dir="ltr">0090XXXXXXXXXX</span>
              </div>
              <div className="flex items-center justify-center lg:justify-start gap-2">
                <span className="text-brand-orange">✉</span>
                <a href="mailto:info@tamayozline.com" className="hover:text-brand-light">
                  info@tamayozline.com
                </a>
              </div>
            </div>
            <div className="mt-4 flex justify-center lg:justify-start gap-3">
              <a
                href="#"
                className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-orange text-brand-dark transition-colors hover:bg-brand-orange-hover"
                aria-label={m.aria.youtube}
              >
                <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.03 3.808 12 3.808 12 3.808s-7.03 0-9.377.242A3.017 3.017 0 0 0 .502 6.186C.26 8.533.26 12 .26 12s0 3.467.242 5.814a3.016 3.016 0 0 0 2.122 2.136c2.347.242 9.377.242 9.377.242s7.03 0 9.377-.242a3.015 3.015 0 0 0 2.122-2.136C23.74 15.467 23.74 12 23.74 12s0-3.467-.242-5.814zM9.609 15.601V8.408l6.266 3.604z" />
                </svg>
              </a>
              <a
                href="#"
                className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-orange text-brand-dark transition-colors hover:bg-brand-orange-hover"
                aria-label={m.aria.instagram}
              >
                <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                </svg>
              </a>
              <a
                href="#"
                className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-orange text-brand-dark transition-colors hover:bg-brand-orange-hover"
                aria-label={m.aria.facebook}
              >
                <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                </svg>
              </a>
            </div>
          </div>

          <div className="col-span-2 lg:col-span-2">
            <div className="mb-3 sm:mb-4">
              <Image
                src={isLanding ? "/Logo-Ar&En-White.png" : "/al-tamayoz-logo.png"}
                alt="Al Tamayoz | التميز"
                width={600}
                height={225}
                className="mx-auto w-auto object-contain brightness-0 invert h-[40px] sm:h-[110px] md:h-[150px]"
              />
            </div>
            <p className="text-xs leading-relaxed text-white/90 sm:text-sm text-center">{f.blurb}</p>
          </div>
        </div>

        <div className="mt-6 pt-6 text-center text-xs sm:mt-8 sm:pt-8 sm:text-sm">
          <p>
            © {year} Tamayoz. {f.copyright}
          </p>
        </div>
      </div>
    </footer>
  );
}
