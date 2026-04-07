"use client";

import { LandingOrderChatForm } from "@/components/public/landing-order-chat-form";
import { useLocale } from "@/i18n/locale-context";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

const HERO_IMAGE =
  "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&q=85&w=2400";

function WorldMap() {
  return (
    <svg
      className="mx-auto h-80 w-full text-brand-light"
      viewBox="0 0 800 400"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <path d="M150 150 Q200 120 250 140 T350 160 Q400 140 450 150 T550 160 Q600 140 650 150" stroke="currentColor" strokeWidth="2" fill="none" opacity="0.6" />
      <path d="M100 200 Q150 180 200 200 T300 220 Q350 200 400 220 T500 200 Q550 220 600 200 T700 220" stroke="currentColor" strokeWidth="2" fill="none" opacity="0.6" />
      <path d="M120 250 Q170 230 220 250 T320 270 Q370 250 420 270 T520 250 Q570 270 620 250 T720 270" stroke="currentColor" strokeWidth="2" fill="none" opacity="0.6" />
      <path d="M350 200 Q380 180 400 200 T430 220 Q420 250 400 270 T370 290 Q350 280 340 260 T350 200" stroke="currentColor" strokeWidth="2" fill="none" opacity="0.4" />
      <path d="M450 150 Q470 140 480 150 T490 170 Q485 190 480 200 T470 210 Q460 200 450 190 T450 150" stroke="currentColor" strokeWidth="2" fill="none" opacity="0.4" />
      {[
        [200, 160], [280, 180], [360, 200], [420, 220], [480, 160],
        [520, 190], [580, 210], [640, 180], [300, 240], [380, 260],
        [460, 240], [540, 260], [620, 240],
      ].map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r="4" fill="white" opacity="0.8" />
      ))}
      <circle cx="120" cy="120" r="6" className="fill-brand-orange" />
    </svg>
  );
}

export function LandingPage() {
  const { messages: m } = useLocale();
  const testimonials = m.testimonials;
  const faqs = m.faqs;
  const [faqOpen, setFaqOpen] = useState<number | null>(null);
  const [ti, setTi] = useState(0);
  const [showTop, setShowTop] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const fabRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 400);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (fabRef.current && !fabRef.current.contains(e.target as Node)) setFabOpen(false);
    };
    document.addEventListener("click", onDoc);
    return () => document.removeEventListener("click", onDoc);
  }, []);

  useEffect(() => {
    const elements = document.querySelectorAll<HTMLElement>(".anim-init");
    const seen = new WeakSet<Element>();
    const timers = new Map<Element, ReturnType<typeof setTimeout>>();
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const delay = seen.has(entry.target) ? 0 : Number((entry.target as HTMLElement).dataset.delay ?? 0);
            seen.add(entry.target);
            const t = setTimeout(() => entry.target.classList.add("is-visible"), delay);
            timers.set(entry.target, t);
          } else {
            const pending = timers.get(entry.target);
            if (pending !== undefined) clearTimeout(pending);
            entry.target.classList.remove("is-visible");
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -48px 0px" }
    );
    elements.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, []);

  const toggleFaq = useCallback((i: number) => {
    setFaqOpen((v) => (v === i ? null : i));
  }, []);

  return (
    <div className="bg-gray-100 text-gray-900">

      {/* ── HERO ── */}
      <section className="relative min-h-svh overflow-hidden text-white">
        <Image src={HERO_IMAGE} alt="" fill priority sizes="100vw" className="object-cover" />
        <div className="absolute inset-0 bg-brand-dark/70" aria-hidden />
        <div className="pointer-events-none absolute inset-0 gradient-anim opacity-40 mix-blend-soft-light" aria-hidden />

        {/* Floating card — top-left (photo) */}
        <div
          className="hero-item pointer-events-none absolute start-[2%] top-[10%] hidden overflow-hidden rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.5)] ring-1 ring-white/20 xl:block"
          style={{ width: 200, height: 270, rotate: "-8deg", animationDelay: "0.05s" }}
          aria-hidden
        >
          <Image src={HERO_IMAGE} alt="" fill sizes="200px" className="object-cover object-left" />
          <div className="absolute inset-0 bg-brand-dark/30" />
        </div>

        {/* Floating card — top-right (stats) */}
        <div
          className="hero-item pointer-events-none absolute end-[2%] top-[10%] hidden overflow-hidden rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.5)] ring-1 ring-white/20 xl:block"
          style={{ width: 176, height: 210, rotate: "7deg", animationDelay: "0.12s" }}
          aria-hidden
        >
          <div className="flex h-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-brand-dark/90 to-brand-dark/70 p-5 backdrop-blur-sm">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-orange shadow-lg">
              <svg className="h-7 w-7 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="M3.5 18.49l6-6.01 4 4L22 6.92l-1.41-1.41-7.09 7.97-4-4L2 16.99z" />
              </svg>
            </div>
            <span className="text-2xl font-bold text-white">{m.landing.heroCardShipmentsCount}</span>
            <span className="text-center text-[10px] font-semibold uppercase tracking-widest text-brand-orange">{m.landing.heroCardShipmentsLabel}</span>
          </div>
        </div>

        {/* Floating card — bottom-left */}
        <div
          className="hero-item pointer-events-none absolute bottom-[18%] start-[2%] hidden overflow-hidden rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.5)] ring-1 ring-white/20 xl:block"
          style={{ width: 156, height: 200, rotate: "5deg", animationDelay: "0.2s" }}
          aria-hidden
        >
          <Image src={HERO_IMAGE} alt="" fill sizes="156px" className="object-cover object-right-bottom" />
          <div className="absolute inset-0 bg-gradient-to-t from-brand-dark/80 via-brand-dark/20 to-transparent" />
        </div>

        {/* Floating card — bottom-right (world) */}
        <div
          className="hero-item pointer-events-none absolute bottom-[18%] end-[2%] hidden overflow-hidden rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.5)] ring-1 ring-white/20 xl:block"
          style={{ width: 160, height: 190, rotate: "-5deg", animationDelay: "0.25s" }}
          aria-hidden
        >
          <div className="flex h-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-brand-light/80 to-brand-accent/80 p-5 backdrop-blur-sm">
            <svg className="h-12 w-12 text-white opacity-90" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z" />
            </svg>
            <span className="text-center text-[10px] font-semibold uppercase tracking-widest text-white">{m.landing.heroCardGlobalLabel}</span>
            <span className="text-xl font-bold text-white">{m.landing.heroCardGlobalCount}</span>
          </div>
        </div>

        {/* Accent dots */}
        <div className="pointer-events-none absolute end-[28%] bottom-[32%] h-2.5 w-2.5 rounded-full bg-brand-orange opacity-50" aria-hidden />
        <div className="pointer-events-none absolute end-[44%] top-[14%] h-1.5 w-1.5 animate-pulse rounded-full bg-white opacity-40" aria-hidden />

        {/* Hero content */}
        <div className="relative z-20 flex min-h-svh flex-col items-center justify-center px-6 pb-20 pt-24 text-center">
          <div className="max-w-3xl lg:mx-0 lg:max-w-2xl lg:text-start">
            <div className="hero-item mb-8 inline-block" style={{ animationDelay: "0.1s" }}>
              <span className="rounded-full bg-brand-light/95 px-6 py-2 text-sm font-medium text-white shadow-sm backdrop-blur-sm">
                {m.landing.heroBadge}
              </span>
            </div>
            <h2 className="hero-item mb-5 text-3xl font-semibold text-white drop-shadow-sm" style={{ animationDelay: "0.46s" }}>
              {m.landing.heroSubtitle}
            </h2>
            <p className="hero-item mb-10 text-lg leading-relaxed text-white/90" style={{ animationDelay: "0.6s" }}>
              {m.landing.heroDesc}
            </p>
            <div className="hero-item flex flex-wrap items-center justify-center gap-3 lg:justify-start" style={{ animationDelay: "0.76s" }}>
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-orange shadow-md">
                <svg className="h-6 w-6 text-white" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M8 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zM15 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z" />
                  <path d="M3 4a1 1 0 00-1 1v10a1 1 0 001 1h1.05a2.5 2.5 0 014.9 0H10a1 1 0 001-1V5a1 1 0 00-1-1H3zM14 7a1 1 0 00-1 1v6.05A2.5 2.5 0 0115.95 16H17a1 1 0 001-1v-5a1 1 0 00-.293-.707l-2-2A1 1 0 0015 7h-1z" />
                </svg>
              </div>
              <Link
                href="/login"
                className="cta-pulse rounded-lg bg-brand-light px-6 py-3 font-semibold text-white shadow-md transition-colors hover:bg-brand-accent"
              >
                {m.landing.heroCta}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── SERVICES ── */}
      <section id="services" className="scroll-mt-24 bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-3 sm:px-4">
          <div className="anim-init mb-6 text-center sm:mb-8">
            <h2 className="mb-3 px-4 text-2xl font-bold text-gray-800 sm:mb-4 sm:text-3xl md:text-4xl">
              {m.landing.servicesTitleBefore}{" "}
              <span className="relative">
                {m.landing.servicesTitleHighlight}
                <span className="title-line absolute bottom-0 start-0 end-0 h-1 rounded-full bg-brand-orange opacity-80 sm:h-2" />
              </span>{" "}
              {m.landing.servicesTitleAfter}
            </h2>
          </div>
          <div className="anim-init mx-auto mb-8 max-w-4xl px-4 text-center sm:mb-12" data-delay="80">
            <p className="text-sm leading-relaxed text-gray-700 sm:text-base md:text-lg">
              {m.landing.servicesIntro}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-2 md:gap-8 lg:grid-cols-4">
            <div id="shipping" className="anim-init scroll-mt-24 rounded-xl bg-white p-3 text-center shadow-lg transition-all duration-300 hover:-translate-y-2 hover:shadow-xl sm:p-4 md:p-6" data-delay="0">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-orange sm:mb-4 sm:h-14 sm:w-14 md:h-16 md:w-16">
                <svg className="h-6 w-6 text-white sm:h-7 sm:w-7 md:h-8 md:w-8" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm13.5-9l1.96 2.5H17V9.5h2.5zm-1.5 9c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z" />
                </svg>
              </div>
              <h3 className="mb-2 text-sm font-semibold text-brand-dark sm:mb-3 sm:text-base md:text-xl">{m.landing.cardShippingTitle}</h3>
              <p className="text-xs leading-relaxed text-gray-600 sm:text-sm">{m.landing.cardShippingDesc}</p>
            </div>
            <div id="warehousing" className="anim-init scroll-mt-24 rounded-xl bg-white p-3 text-center shadow-lg transition-all duration-300 hover:-translate-y-2 hover:shadow-xl sm:p-4 md:p-6" data-delay="120">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-orange sm:mb-4 sm:h-14 sm:w-14 md:h-16 md:w-16">
                <svg className="h-6 w-6 text-white sm:h-7 sm:w-7 md:h-8 md:w-8" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 3L2 12h3v8h6v-6h2v6h6v-8h3L12 3zm5 15h-2v-6H9v6H7v-7.81l5-4.5 5 4.5V18z" />
                </svg>
              </div>
              <h3 className="mb-2 text-sm font-semibold text-brand-dark sm:mb-3 sm:text-base md:text-xl">{m.landing.cardStorageTitle}</h3>
              <p className="text-xs leading-relaxed text-gray-600 sm:text-sm">{m.landing.cardStorageDesc}</p>
            </div>
            <div id="tracking" className="anim-init scroll-mt-24 rounded-xl bg-white p-3 text-center shadow-lg transition-all duration-300 hover:-translate-y-2 hover:shadow-xl sm:p-4 md:p-6" data-delay="240">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-orange sm:mb-4 sm:h-14 sm:w-14 md:h-16 md:w-16">
                <svg className="h-6 w-6 text-white sm:h-7 sm:w-7 md:h-8 md:w-8" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" />
                </svg>
              </div>
              <h3 className="mb-2 text-sm font-semibold text-brand-dark sm:mb-3 sm:text-base md:text-xl">{m.landing.cardTrackingTitle}</h3>
              <p className="text-xs leading-relaxed text-gray-600 sm:text-sm">{m.landing.cardTrackingDesc}</p>
            </div>
            <div className="anim-init rounded-xl bg-white p-3 text-center shadow-lg transition-all duration-300 hover:-translate-y-2 hover:shadow-xl sm:p-4 md:p-6" data-delay="360">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-orange sm:mb-4 sm:h-14 sm:w-14 md:h-16 md:w-16">
                <svg className="h-6 w-6 text-white sm:h-7 sm:w-7 md:h-8 md:w-8" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z" />
                </svg>
              </div>
              <h3 className="mb-2 text-sm font-semibold text-brand-dark sm:mb-3 sm:text-base md:text-xl">{m.landing.cardCustomsTitle}</h3>
              <p className="text-xs leading-relaxed text-gray-600 sm:text-sm">{m.landing.cardCustomsDesc}</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── FEATURES ── */}
      <section id="about" className="scroll-mt-24 bg-gray-100 py-16">
        <div className="mx-auto max-w-7xl px-4">
          <div className="anim-init mb-12 text-center">
            <h2 className="mb-4 text-4xl font-bold text-gray-800">
              {m.landing.featuresTitleBefore}{" "}
<<<<<<< HEAD
              <span className="font-english text-brand-orange">Tamayoz</span>
=======
              <span className="inline-flex translate-y-[0.1em] items-center justify-center">
                <Image
                  src="/al-tamayoz-logo.png"
                  alt="Al Tamayoz | التميز"
                  width={180}
                  height={60}
                  className="h-10 w-auto object-contain"
                />
              </span>
>>>>>>> refs/remotes/origin/main
              {m.landing.featuresTitleAfter ? ` ${m.landing.featuresTitleAfter}` : ""}
            </h2>
          </div>
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2">
            <div className="anim-init from-left text-center lg:text-start" data-delay="100">
              <div className="relative">
                <div className="anim-float mx-auto flex h-96 w-80 max-w-full items-center justify-center rounded-2xl bg-gradient-to-br from-brand-orange to-brand-orange-hover shadow-2xl transition-transform duration-500 hover:scale-105">
                  <svg className="h-48 w-48 text-white opacity-90" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
                  </svg>
                </div>
              </div>
            </div>
            <div className="space-y-6">
              {m.landing.featureBullets.map((title, idx) => (
                <div
                  key={idx}
                  className="anim-init from-right flex items-start gap-4 rounded-xl bg-white p-4 shadow-md transition-all duration-300 hover:shadow-lg"
                  data-delay={String(idx * 100)}
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-orange">
                    <span className="text-lg font-bold text-white">{idx + 1}</span>
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-800">{title}</h3>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── PARTNERS ── */}
      <section id="partners" className="scroll-mt-24 bg-brand-dark py-16">
        <div className="mx-auto max-w-7xl px-4">
          <div className="anim-init mb-4 text-center">
            <p className="text-lg font-medium text-brand-orange">{m.landing.partnersKicker}</p>
          </div>
          <div className="anim-init mb-16 text-center" data-delay="80">
            <h2 className="mb-4 text-4xl font-bold text-white">
              {m.landing.partnersTitleBefore}{" "}
              <span className="relative">
                {m.landing.partnersHighlight}
                <span className="absolute bottom-0 start-0 end-0 h-2 rounded-full bg-brand-orange opacity-80" />
              </span>{" "}
              {m.landing.partnersTitleAfter}
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-6 md:grid-cols-3 lg:grid-cols-6">
            <div className="anim-init cursor-pointer rounded-xl bg-white p-4 shadow-lg transition-all duration-500 hover:rotate-1 hover:scale-105 hover:shadow-xl" data-delay="0">
              <div className="mb-3 flex h-32 w-full items-center justify-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-blue-700">
                  <svg className="h-12 w-12 text-white" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm13.5-9l1.96 2.5H17V9.5h2.5zm-1.5 9c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z" />
                  </svg>
                </div>
              </div>
              <h3 className="text-center text-sm font-semibold text-brand-dark">{m.landing.partnerRoad}</h3>
            </div>
            <div className="anim-init cursor-pointer rounded-xl bg-white p-4 shadow-lg transition-all duration-500 hover:rotate-1 hover:scale-105 hover:shadow-xl" data-delay="80">
              <div className="mb-3 flex h-32 w-full items-center justify-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-lg bg-gradient-to-br from-green-500 to-green-700">
                  <svg className="h-12 w-12 text-white" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V21l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
                  </svg>
                </div>
              </div>
              <h3 className="text-center text-sm font-semibold text-brand-dark">{m.landing.partnerAir}</h3>
            </div>
            <div className="anim-init cursor-pointer rounded-xl bg-white p-4 shadow-lg transition-all duration-500 hover:rotate-1 hover:scale-105 hover:shadow-xl" data-delay="160">
              <div className="mb-3 flex h-32 w-full items-center justify-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-cyan-700">
                  <svg className="h-12 w-12 text-white" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M2.5 19h19l2-9H4.5l-2 9zm16.5-9h2L21 4H3l1.5 6h14.5z" />
                  </svg>
                </div>
              </div>
              <h3 className="text-center text-sm font-semibold text-brand-dark">{m.landing.partnerSea}</h3>
            </div>
            <div className="anim-init cursor-pointer rounded-xl bg-white p-4 shadow-lg transition-all duration-500 hover:rotate-1 hover:scale-105 hover:shadow-xl" data-delay="240">
              <div className="mb-3 flex h-32 w-full items-center justify-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-lg bg-gradient-to-br from-purple-500 to-purple-700">
                  <svg className="h-12 w-12 text-white" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" />
                  </svg>
                </div>
              </div>
              <h3 className="text-center text-sm font-semibold text-brand-dark">{m.landing.partnerSmart}</h3>
            </div>
            <div className="anim-init cursor-pointer rounded-xl bg-white p-4 shadow-lg transition-all duration-500 hover:rotate-1 hover:scale-105 hover:shadow-xl" data-delay="320">
              <div className="mb-3 flex h-32 w-full items-center justify-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 to-orange-700">
                  <svg className="h-12 w-12 text-white" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 3L2 12h3v8h6v-6h2v6h6v-8h3L12 3zm5 15h-2v-6H9v6H7v-7.81l5-4.5 5 4.5V18z" />
                  </svg>
                </div>
              </div>
              <h3 className="text-center text-sm font-semibold text-brand-dark">{m.landing.partnerWarehouses}</h3>
            </div>
            <div className="anim-init cursor-pointer rounded-xl bg-white p-4 shadow-lg transition-all duration-500 hover:rotate-1 hover:scale-105 hover:shadow-xl" data-delay="400">
              <div className="mb-3 flex h-32 w-full items-center justify-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-lg bg-gradient-to-br from-red-500 to-red-700">
                  <svg className="h-12 w-12 text-white" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z" />
                  </svg>
                </div>
              </div>
              <h3 className="text-center text-sm font-semibold text-brand-dark">{m.landing.partnerCustoms}</h3>
            </div>
          </div>
        </div>
      </section>

      {/* Divider */}
      <div className="py-8">
        <div className="mx-auto max-w-7xl px-4">
          <div className="relative">
            <div className="h-1 rounded-full bg-gradient-to-r from-transparent via-brand-orange to-transparent shadow-lg" />
            <div className="absolute start-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2">
              <div className="h-4 w-4 animate-pulse rounded-full bg-brand-orange shadow-lg" />
            </div>
            <div className="absolute start-1/4 top-1/2 flex -translate-x-1/2 -translate-y-1/2">
              <div className="h-2 w-2 rounded-full bg-brand-orange opacity-70" />
            </div>
            <div className="absolute end-1/4 top-1/2 flex translate-x-1/2 -translate-y-1/2">
              <div className="h-2 w-2 rounded-full bg-brand-orange opacity-70" />
            </div>
          </div>
        </div>
      </div>

      {/* ── FAQ ── */}
      <section className="bg-gray-100 py-16">
        <div className="mx-auto max-w-7xl px-4">
          <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-2">
            <div className="order-2 space-y-6 lg:order-1">
              {faqs.map((f, i) => {
                const open = faqOpen === i;
                return (
                  <div
                    key={i}
                    className="anim-init cursor-pointer rounded-xl bg-white p-5 shadow-lg transition-all duration-300 hover:shadow-xl"
                    data-delay={String(i * 80)}
                    onClick={() => toggleFaq(i)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggleFaq(i);
                      }
                    }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 text-start">
                        <h3 className="text-lg font-semibold text-gray-800">{f.q}</h3>
                        {open ? (
                          <p className="mt-3 border-t border-gray-200 pt-3 leading-relaxed text-gray-600">{f.a}</p>
                        ) : null}
                      </div>
                      <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${open ? "bg-brand-orange" : "bg-gray-300"}`}>
                        <svg
                          className={`h-4 w-4 transition-transform ${open ? "rotate-180 text-white" : "text-gray-600"}`}
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                        </svg>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="anim-init from-right order-1 text-center lg:order-2 lg:text-start" data-delay="0">
              <p className="mb-6 text-xl font-medium text-brand-orange">{m.landing.faqKicker}</p>
              <h2 className="mb-6 text-4xl font-bold text-brand-dark lg:text-5xl">
                {m.landing.faqTitleLine1}{" "}
                <span className="relative">
                  {m.landing.faqTitleHighlight}
                  <span className="absolute bottom-0 start-0 end-0 h-2 rounded-full bg-brand-orange opacity-80" />
                </span>
              </h2>
              <h3 className="mb-8 text-2xl font-bold text-brand-dark lg:text-3xl">{m.landing.faqSubtitle}</h3>
              <p className="mb-10 text-lg leading-relaxed text-gray-700 lg:text-xl">{m.landing.faqHelp}</p>
              <Link
                href="/contact"
                className="inline-block rounded-xl bg-brand-orange px-10 py-4 text-lg font-semibold text-brand-dark shadow-lg transition-all duration-300 hover:scale-105 hover:bg-brand-orange-hover hover:shadow-xl"
              >
                {m.landing.faqContact}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── TESTIMONIALS ── */}
      <section className="bg-gray-100 py-16">
        <div className="mx-auto max-w-7xl px-4">
          <div className="anim-init mb-12 text-center">
            <h2 className="mb-4 text-4xl font-bold text-brand-dark">{m.landing.testimonialsTitle}</h2>
            <p className="text-lg leading-relaxed text-gray-700">{m.landing.testimonialsSub}</p>
          </div>
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2">
            <div className="anim-init from-left relative text-center lg:text-start" data-delay="100">
              <button
                type="button"
                className="absolute start-0 top-1/2 z-10 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-brand-orange text-brand-dark transition-colors hover:bg-brand-orange-hover lg:flex"
                aria-label={m.aria.prevTestimonial}
                onClick={() => setTi((i) => (i - 1 + testimonials.length) % testimonials.length)}
              >
                <svg className="h-6 w-6" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
              </button>
              <button
                type="button"
                className="absolute end-0 top-1/2 z-10 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-brand-orange text-brand-dark transition-colors hover:bg-brand-orange-hover lg:flex"
                aria-label={m.aria.nextTestimonial}
                onClick={() => setTi((i) => (i + 1) % testimonials.length)}
              >
                <svg className="h-6 w-6" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
                </svg>
              </button>
              <div className="mx-auto max-w-md rounded-xl bg-white p-8 shadow-lg">
                <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-brand-light">
                  <svg className="h-10 w-10 text-white" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                  </svg>
                </div>
                <p className="mb-6 text-sm leading-relaxed text-gray-700">{testimonials[ti].text}</p>
                <h3 className="mb-2 text-lg font-bold uppercase tracking-wide text-gray-800">{testimonials[ti].name}</h3>
                <p className="text-sm font-medium text-brand-light">{testimonials[ti].country}</p>
              </div>
              <div className="mt-4 flex justify-center gap-4 lg:hidden">
                <button type="button" className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-orange text-brand-dark" onClick={() => setTi((i) => (i - 1 + testimonials.length) % testimonials.length)} aria-label={m.aria.prevTestimonial}>‹</button>
                <button type="button" className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-orange text-brand-dark" onClick={() => setTi((i) => (i + 1) % testimonials.length)} aria-label={m.aria.nextTestimonial}>›</button>
              </div>
            </div>
            <div className="anim-init from-right text-center lg:text-end" data-delay="200">
              <WorldMap />
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section id="contact" className="scroll-mt-24 bg-gradient-to-br from-brand-light to-brand-accent py-16 text-white">
        <div className="anim-init from-scale mx-auto max-w-7xl px-4 text-center">
          <h2 className="mb-4 text-4xl font-bold">{m.landing.ctaTitle}</h2>
          <p className="mb-8 text-lg text-white/90">{m.landing.ctaSub}</p>
          <div className="mx-auto max-w-2xl">
            <Link
              href="/contact"
              className="cta-pulse inline-block rounded-lg bg-brand-orange px-12 py-4 text-lg font-semibold text-brand-dark transition-colors hover:bg-brand-orange-hover"
            >
              {m.landing.ctaButton}
            </Link>
          </div>
        </div>
      </section>

      {/* Back to top */}
      {showTop ? (
        <button
          type="button"
          className="fixed bottom-[7.5rem] end-5 z-40 flex h-[50px] w-[50px] items-center justify-center rounded-full bg-brand-light text-lg text-white shadow-lg transition-all hover:-translate-y-0.5 hover:bg-brand-accent"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label={m.aria.backToTop}
        >
          ⬆
        </button>
      ) : null}

      {/* FAB */}
      <div className="fixed bottom-6 end-6 z-50" ref={fabRef}>
        <button
          type="button"
          id="fab-toggle"
          className={`flex h-16 w-16 items-center justify-center rounded-full bg-brand-orange text-white shadow-lg transition-all hover:scale-110 hover:shadow-xl focus:outline-none focus:ring-4 focus:ring-brand-orange/50 ${fabOpen ? "rotate-45" : ""}`}
          aria-expanded={fabOpen}
          aria-label={m.aria.quickActions}
          onClick={(e) => { e.stopPropagation(); setFabOpen((v) => !v); }}
        >
          <svg className="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
          </svg>
        </button>
        {fabOpen ? (
          <div className="absolute bottom-20 end-0 min-w-max space-y-3">
            <a href="tel:+905555555555" className="flex items-center whitespace-nowrap rounded-full bg-white px-4 py-3 text-gray-800 shadow-lg transition-all hover:scale-105 hover:text-orange-600">
              <span className="me-3 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-500 text-white">
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                </svg>
              </span>
              <span className="font-medium">{m.landing.fabCall}</span>
            </a>
            <a href="https://wa.me/905555555555" target="_blank" rel="noopener noreferrer" className="flex items-center whitespace-nowrap rounded-full bg-white px-4 py-3 text-gray-800 shadow-lg transition-all hover:scale-105 hover:text-green-600">
              <span className="me-3 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-500 text-white">
                <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893A11.821 11.821 0 0020.885 3.488" />
                </svg>
              </span>
              <span className="font-medium">{m.landing.fabWhatsapp}</span>
            </a>
            <a href="mailto:info@tamayoz.com" className="flex items-center whitespace-nowrap rounded-full bg-white px-4 py-3 text-gray-800 shadow-lg transition-all hover:scale-105 hover:text-blue-600">
              <span className="me-3 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-500 text-white">
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 4.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </span>
              <span className="font-medium">{m.landing.fabEmail}</span>
            </a>
            <Link
              href="/contact"
              className="flex items-center whitespace-nowrap rounded-full bg-gradient-to-r from-orange-400 to-orange-500 px-4 py-3 text-white shadow-lg transition-all hover:scale-105 hover:from-orange-500 hover:to-orange-600"
            >
              <span className="me-3 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20 text-white">
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
              </span>
              <span className="font-medium">{m.landing.fabRequest}</span>
            </Link>
          </div>
        ) : null}
      </div>

      <LandingOrderChatForm />
    </div>
  );
}
