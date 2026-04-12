"use client";

import { useLocale } from "@/i18n/locale-context";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, MessageCircle, Plus, Sofa } from "lucide-react";

import { RegionMap } from "./region-map";


const HERO_IMAGES = [
  // Riyadh, KSA (skyline / landmark)
  "https://cdn.britannica.com/14/189714-050-0A674D18/Kingdom-Centre-Riyadh-Saudi-Arabia.jpg",
  // Manama, Bahrain (skyline / waterfront)
  "https://images.unsplash.com/photo-1548755212-2b46ee259868?auto=format&fit=crop&q=85&w=2400",
  // Giza, Egypt (pyramids)
  "/Giza%20Egypt.png",
] as const;

export function LandingPage() {
  const { messages: m } = useLocale();
  const faqs = m.faqs;
  const [showTop, setShowTop] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [heroIdx, setHeroIdx] = useState(0);
  const [flippedCards, setFlippedCards] = useState<Set<number>>(new Set());
  /** Touch / no-hover devices: flip by tap. Fine pointer: flip via CSS :hover only. */
  const [needsTapToFlip, setNeedsTapToFlip] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(hover: none)");
    const sync = () => setNeedsTapToFlip(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const toggleFlip = (index: number) => {
    setFlippedCards((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };
  const fabRef = useRef<HTMLDivElement>(null);
  const chatBodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 400);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (prefersReduced) return;
    const id = window.setInterval(() => {
      setHeroIdx((i) => (i + 1) % HERO_IMAGES.length);
    }, 2000);
    return () => window.clearInterval(id);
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

    // Track scroll direction so we only reverse animations when going up.
    let lastScrollY = window.scrollY;
    let scrollDir: "up" | "down" = "down";
    const onScrollDir = () => {
      const y = window.scrollY;
      if (y === lastScrollY) return;
      scrollDir = y > lastScrollY ? "down" : "up";
      lastScrollY = y;
    };
    window.addEventListener("scroll", onScrollDir, { passive: true });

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
            // Only revert the animation when the user is scrolling up.
            // Scrolling down past an element keeps it revealed so it doesn't
            // flash if the user scrolls back down.
            if (scrollDir === "up") {
              entry.target.classList.remove("is-visible");
            }
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -48px 0px" }
    );
    elements.forEach((el) => obs.observe(el));
    return () => {
      obs.disconnect();
      window.removeEventListener("scroll", onScrollDir);
    };
  }, []);

  // Auto-scroll the FAQ phone-chat body up and down on a loop, pausing on hover.
  useEffect(() => {
    const el = chatBodyRef.current;
    if (!el) return;

    let direction: 1 | -1 = 1;
    let paused = false;
    let pauseUntil = 0;

    const pause = () => {
      paused = true;
    };
    const resume = () => {
      paused = false;
    };
    el.addEventListener("mouseenter", pause);
    el.addEventListener("mouseleave", resume);
    el.addEventListener("touchstart", pause, { passive: true });
    el.addEventListener("touchend", resume);

    const tick = () => {
      if (paused || performance.now() < pauseUntil) return;
      const max = el.scrollHeight - el.clientHeight;
      if (max <= 1) return;
      el.scrollTop += direction * 0.6;
      if (el.scrollTop >= max - 0.5) {
        direction = -1;
        pauseUntil = performance.now() + 900;
      } else if (el.scrollTop <= 0.5) {
        direction = 1;
        pauseUntil = performance.now() + 900;
      }
    };

    const id = window.setInterval(tick, 16);
    return () => {
      window.clearInterval(id);
      el.removeEventListener("mouseenter", pause);
      el.removeEventListener("mouseleave", resume);
      el.removeEventListener("touchstart", pause);
      el.removeEventListener("touchend", resume);
    };
  }, [faqs.length]);

  return (
    <div className="overflow-x-hidden bg-gray-100 text-gray-900">

      {/* ── HERO ── */}
      <section className="relative min-h-svh overflow-hidden bg-brand-dark text-white supports-[min-height:100dvh]:min-h-[100dvh]">
        {/* Cross-fade hero background (cities) */}
        <div className="absolute inset-0">
          {HERO_IMAGES.map((src, idx) => (
            <Image
              key={src}
              src={src}
              alt=""
              fill
              priority={idx === 0}
              sizes="100vw"
              className={`object-cover transition-opacity duration-700 ease-out ${
                idx === heroIdx ? "opacity-100" : "opacity-0"
              }`}
            />
          ))}
        </div>
        {/* Dark brand overlay so foreground stays legible */}
        <div className="absolute inset-0 bg-brand-dark/75" aria-hidden />

        {/* Decorative dotted route lines */}
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox="0 0 1440 800"
          preserveAspectRatio="none"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden
        >
          <path
            d="M-40 200 Q360 100 720 220 T1480 180"
            stroke="white"
            strokeWidth="2"
            strokeDasharray="2 10"
            strokeLinecap="round"
            fill="none"
            opacity="0.35"
          />
          <path
            d="M-40 360 Q360 280 720 380 T1480 340"
            stroke="white"
            strokeWidth="2"
            strokeDasharray="2 10"
            strokeLinecap="round"
            fill="none"
            opacity="0.22"
          />
          <path
            d="M-40 540 Q360 460 720 560 T1480 520"
            stroke="white"
            strokeWidth="2"
            strokeDasharray="2 10"
            strokeLinecap="round"
            fill="none"
            opacity="0.18"
          />
        </svg>

        {/* Soft brand glow */}
        <div className="pointer-events-none absolute -top-32 end-[-10%] h-[520px] w-[520px] rounded-full bg-brand-orange/20 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-32 start-[-10%] h-[460px] w-[460px] rounded-full bg-brand-light/25 blur-3xl" aria-hidden />

        {/* Accent dots */}
        <div className="pointer-events-none absolute end-[18%] top-[20%] h-3 w-3 rounded-full bg-brand-orange" aria-hidden />
        <div className="pointer-events-none absolute end-[58%] top-[28%] h-2 w-2 animate-pulse rounded-full bg-white/80" aria-hidden />
        <div className="pointer-events-none absolute start-[12%] bottom-[22%] h-2.5 w-2.5 rounded-full bg-brand-orange/80" aria-hidden />
        <div className="pointer-events-none absolute start-[40%] top-[16%] h-1.5 w-1.5 animate-pulse rounded-full bg-white/60" aria-hidden />

        {/* Hero content — vertically centered; pt clears fixed nav */}
        <div className="relative z-10 mx-auto flex min-h-svh w-full max-w-7xl flex-col px-4 supports-[min-height:100dvh]:min-h-[100dvh] sm:px-6">
          <div className="flex flex-1 flex-col justify-center pb-14 pt-[calc(env(safe-area-inset-top)+5.5rem)] sm:pb-20 sm:pt-[calc(env(safe-area-inset-top)+5rem)] md:pb-24 lg:pt-[calc(env(safe-area-inset-top)+5.5rem)]">
            <div className="w-full max-w-3xl text-center lg:mx-0 lg:max-w-none lg:text-start">
              <h1
                className="hero-item mb-4 text-2xl font-extrabold leading-tight text-white drop-shadow-sm sm:mb-6 sm:text-4xl md:text-5xl lg:text-6xl"
                style={{ animationDelay: "0.32s" }}
              >
                {m.landing.heroSubtitle}
              </h1>
              <p
                className="hero-item mx-auto mb-6 max-w-xl text-sm leading-relaxed text-white/85 sm:mb-8 sm:text-base md:text-lg lg:mx-0"
                style={{ animationDelay: "0.5s" }}
              >
                {m.landing.heroDesc}
              </p>

              {/* Track bar — above quote CTA */}
              <form
                className="hero-item mx-auto mb-6 flex w-full max-w-sm items-center gap-2 rounded-full bg-white/10 p-1.5 ps-4 ring-1 ring-white/20 backdrop-blur sm:mb-8 sm:max-w-md sm:p-2 sm:ps-5 lg:mx-0 lg:justify-start"
                style={{ animationDelay: "0.62s" }}
                onSubmit={(e) => e.preventDefault()}
              >
                <input
                  type="text"
                  placeholder="TM-000000"
                  aria-label={m.landing.heroCta}
                  className="min-w-0 flex-1 bg-transparent text-sm text-white placeholder-white/50 outline-none"
                />
                <Link
                  href="/login"
                  className="cta-pulse btn-crystal-pill btn-crystal-pill--yellow shrink-0 px-4 py-1.5 text-xs font-semibold sm:px-5 sm:py-2 sm:text-sm"
                >
                  {m.landing.heroCta}
                </Link>
              </form>

              <div
                className="hero-item flex w-full max-w-sm justify-center sm:max-w-md lg:mx-0 lg:justify-start"
                style={{ animationDelay: "0.78s" }}
              >
                <Link
                  href="/order-request"
                  className="btn-crystal-pill btn-crystal-pill--yellow inline-flex w-full items-center justify-center gap-2 px-6 py-3 text-sm font-semibold sm:w-auto sm:px-8 sm:text-base"
                >
                  <MessageCircle className="h-5 w-5 shrink-0" strokeWidth={2.25} aria-hidden />
                  {m.landing.heroQuoteCta}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── SERVICES ── */}
      <section id="services" className="scroll-mt-24 bg-brand-dark py-10 sm:py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="anim-init mb-5 text-center sm:mb-8">
            <h2 className="mb-2 px-2 text-xl font-bold text-white sm:mb-4 sm:px-4 sm:text-2xl md:text-3xl lg:text-4xl">
              {m.landing.servicesTitleBefore}{" "}
              <span className="text-brand-orange">{m.landing.servicesTitleHighlight}</span>{" "}
              {m.landing.servicesTitleAfter}
            </h2>
          </div>
          <div className="anim-init mx-auto mb-6 max-w-4xl px-2 text-center sm:mb-10 sm:px-4" data-delay="80">
            <p className="text-xs leading-relaxed text-white/85 sm:text-sm md:text-base lg:text-lg">
              {m.landing.servicesIntro}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4 lg:gap-6">
            <div
              id="international-freight"
              className={`flip-card scroll-mt-24 h-44 sm:h-56 md:h-64 lg:h-72 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/90 focus-visible:ring-offset-2 focus-visible:ring-offset-brand-dark ${needsTapToFlip && flippedCards.has(0) ? "flipped" : ""} ${needsTapToFlip ? "cursor-pointer" : "cursor-default"}`}
              tabIndex={0}
              role={needsTapToFlip ? "button" : undefined}
              aria-pressed={needsTapToFlip ? flippedCards.has(0) : undefined}
              aria-label={needsTapToFlip ? m.landing.cardFreightTitle : undefined}
              onClick={needsTapToFlip ? () => toggleFlip(0) : undefined}
              onKeyDown={
                needsTapToFlip
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggleFlip(0);
                      }
                    }
                  : undefined
              }
            >
              <div className="flip-card-inner">
                <div className="flip-card-face flip-card-front p-3 text-center sm:p-4 md:p-6">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-light/15 ring-2 ring-brand-dark/10 sm:mb-4 sm:h-14 sm:w-14 md:h-16 md:w-16">
                    <svg className="h-6 w-6 text-brand-dark sm:h-7 sm:w-7 md:h-8 md:w-8" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z" />
                    </svg>
                  </div>
                  <h3 className="text-sm font-semibold text-brand-dark sm:text-base md:text-xl">{m.landing.cardFreightTitle}</h3>
                </div>
                <div className="flip-card-face flip-card-back bg-white p-4 text-center sm:p-5 md:p-6">
                  <h3 className="mb-2 text-sm font-semibold text-brand-dark sm:mb-3 sm:text-base md:text-lg">{m.landing.cardFreightTitle}</h3>
                  <p className="text-xs leading-relaxed text-gray-600 sm:text-sm">{m.landing.cardFreightDesc}</p>
                </div>
              </div>
            </div>
            <div
              id="tracking"
              className={`flip-card scroll-mt-24 h-44 sm:h-56 md:h-64 lg:h-72 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/90 focus-visible:ring-offset-2 focus-visible:ring-offset-brand-dark ${needsTapToFlip && flippedCards.has(1) ? "flipped" : ""} ${needsTapToFlip ? "cursor-pointer" : "cursor-default"}`}
              tabIndex={0}
              role={needsTapToFlip ? "button" : undefined}
              aria-pressed={needsTapToFlip ? flippedCards.has(1) : undefined}
              aria-label={needsTapToFlip ? m.landing.cardTrackingTitle : undefined}
              onClick={needsTapToFlip ? () => toggleFlip(1) : undefined}
              onKeyDown={
                needsTapToFlip
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggleFlip(1);
                      }
                    }
                  : undefined
              }
            >
              <div className="flip-card-inner">
                <div className="flip-card-face flip-card-front p-3 text-center sm:p-4 md:p-6">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-light/15 ring-2 ring-brand-dark/10 sm:mb-4 sm:h-14 sm:w-14 md:h-16 md:w-16">
                    <svg className="h-6 w-6 text-brand-dark sm:h-7 sm:w-7 md:h-8 md:w-8" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" />
                    </svg>
                  </div>
                  <h3 className="text-sm font-semibold text-brand-dark sm:text-base md:text-xl">{m.landing.cardTrackingTitle}</h3>
                </div>
                <div className="flip-card-face flip-card-back bg-white p-4 text-center sm:p-5 md:p-6">
                  <h3 className="mb-2 text-sm font-semibold text-brand-dark sm:mb-3 sm:text-base md:text-lg">{m.landing.cardTrackingTitle}</h3>
                  <p className="text-xs leading-relaxed text-gray-600 sm:text-sm">{m.landing.cardTrackingDesc}</p>
                </div>
              </div>
            </div>
            <div
              id="customs"
              className={`flip-card scroll-mt-24 h-44 sm:h-56 md:h-64 lg:h-72 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/90 focus-visible:ring-offset-2 focus-visible:ring-offset-brand-dark ${needsTapToFlip && flippedCards.has(2) ? "flipped" : ""} ${needsTapToFlip ? "cursor-pointer" : "cursor-default"}`}
              tabIndex={0}
              role={needsTapToFlip ? "button" : undefined}
              aria-pressed={needsTapToFlip ? flippedCards.has(2) : undefined}
              aria-label={needsTapToFlip ? m.landing.cardCustomsTitle : undefined}
              onClick={needsTapToFlip ? () => toggleFlip(2) : undefined}
              onKeyDown={
                needsTapToFlip
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggleFlip(2);
                      }
                    }
                  : undefined
              }
            >
              <div className="flip-card-inner">
                <div className="flip-card-face flip-card-front p-3 text-center sm:p-4 md:p-6">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-light/15 ring-2 ring-brand-dark/10 sm:mb-4 sm:h-14 sm:w-14 md:h-16 md:w-16">
                    <svg className="h-6 w-6 text-brand-dark sm:h-7 sm:w-7 md:h-8 md:w-8" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z" />
                    </svg>
                  </div>
                  <h3 className="text-sm font-semibold text-brand-dark sm:text-base md:text-xl">{m.landing.cardCustomsTitle}</h3>
                </div>
                <div className="flip-card-face flip-card-back bg-white p-4 text-center sm:p-5 md:p-6">
                  <h3 className="mb-2 text-sm font-semibold text-brand-dark sm:mb-3 sm:text-base md:text-lg">{m.landing.cardCustomsTitle}</h3>
                  <p className="text-xs leading-relaxed text-gray-600 sm:text-sm">{m.landing.cardCustomsDesc}</p>
                </div>
              </div>
            </div>
            <div
              id="furniture"
              className={`flip-card scroll-mt-24 h-44 sm:h-56 md:h-64 lg:h-72 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/90 focus-visible:ring-offset-2 focus-visible:ring-offset-brand-dark ${needsTapToFlip && flippedCards.has(3) ? "flipped" : ""} ${needsTapToFlip ? "cursor-pointer" : "cursor-default"}`}
              tabIndex={0}
              role={needsTapToFlip ? "button" : undefined}
              aria-pressed={needsTapToFlip ? flippedCards.has(3) : undefined}
              aria-label={needsTapToFlip ? m.landing.cardFurnitureTitle : undefined}
              onClick={needsTapToFlip ? () => toggleFlip(3) : undefined}
              onKeyDown={
                needsTapToFlip
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggleFlip(3);
                      }
                    }
                  : undefined
              }
            >
              <div className="flip-card-inner">
                <div className="flip-card-face flip-card-front p-3 text-center sm:p-4 md:p-6">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-light/15 ring-2 ring-brand-dark/10 sm:mb-4 sm:h-14 sm:w-14 md:h-16 md:w-16">
                    <Sofa className="h-6 w-6 text-brand-dark sm:h-7 sm:w-7 md:h-8 md:w-8" strokeWidth={2} aria-hidden />
                  </div>
                  <h3 className="text-sm font-semibold text-brand-dark sm:text-base md:text-xl">{m.landing.cardFurnitureTitle}</h3>
                </div>
                <div className="flip-card-face flip-card-back bg-white p-4 text-center sm:p-5 md:p-6">
                  <h3 className="mb-2 text-sm font-semibold text-brand-dark sm:mb-3 sm:text-base md:text-lg">{m.landing.cardFurnitureTitle}</h3>
                  <p className="text-xs leading-relaxed text-gray-600 sm:text-sm">{m.landing.cardFurnitureDesc}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── WHY CHOOSE US (full truck + bullets) ── */}
      <section id="about" className="scroll-mt-24 bg-gray-100 py-10 sm:py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="anim-init mb-8 text-center sm:mb-12">
            <h2 className="mb-4 text-2xl font-bold text-gray-800 sm:text-3xl md:text-4xl">
              {m.landing.whyChooseUsTitle}
            </h2>
          </div>
          <div className="grid grid-cols-1 items-center gap-8 sm:gap-10 lg:grid-cols-2 lg:gap-12 lg:gap-x-10">
            <div className="anim-init order-2 flex justify-center lg:order-1" data-delay="100">
              <div className="relative aspect-[4/3] w-full max-w-md sm:max-w-lg lg:max-w-xl">
                <Image
                  src="/Full%20Truck.png"
                  alt=""
                  fill
                  sizes="(max-width: 1024px) 100vw, 40vw"
                  priority={false}
                  className="object-contain object-center drop-shadow-xl"
                />
              </div>
            </div>
            <div className="order-1 space-y-3 sm:space-y-4 md:space-y-6 lg:order-2">
              {m.landing.featureBullets.map((title, idx) => (
                <div
                  key={idx}
                  className="anim-init flex items-start gap-3 rounded-xl bg-white p-3 shadow-md transition-all duration-300 hover:shadow-lg sm:gap-4 sm:p-4"
                  data-delay={String(idx * 100)}
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-orange sm:h-10 sm:w-10 md:h-12 md:w-12">
                    <span className="text-sm font-bold text-white sm:text-base md:text-lg">{idx + 1}</span>
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-gray-800 sm:text-base md:text-lg">{title}</h3>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Divider */}
      <div className="py-5 sm:py-6 md:py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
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

      {/* ── REGIONAL COVERAGE (GCC + Egypt) ── */}
      <section id="coverage" className="scroll-mt-24 bg-gray-100 py-10 sm:py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-col items-center gap-8 sm:gap-10 lg:flex-row lg:items-center lg:gap-12">
            <div className="anim-init w-full lg:w-1/2" data-delay="0">
              <RegionMap />
            </div>
            <div className="anim-init w-full text-center lg:w-1/2 lg:text-start" data-delay="120">
              <p className="mb-2 text-sm font-medium text-brand-orange sm:mb-3 sm:text-base md:text-lg">{m.landing.coverageKicker}</p>
              <h2 className="mb-4 text-2xl font-bold text-brand-dark sm:mb-6 sm:text-3xl md:text-4xl">
                {m.landing.coverageTitle}
              </h2>
              <p className="mb-6 text-sm leading-relaxed text-gray-700 sm:mb-8 sm:text-base md:text-lg">
                {m.landing.coverageDesc}
              </p>
              <Link
                href="/contact"
                className="btn-crystal-pill btn-crystal-pill--yellow inline-block px-6 py-3 text-sm font-semibold transition-transform duration-300 hover:scale-105 sm:px-8 sm:py-3.5 sm:text-base md:px-10 md:py-4 md:text-lg"
              >
                {m.landing.coverageContact}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── FAQ (phone chat style) ── */}
      <section className="bg-gray-100 py-10 sm:py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-col items-center gap-8 sm:gap-10 lg:flex-row lg:items-center lg:justify-between lg:gap-12 xl:gap-16">
            {/* Explicit width: `lg:w-auto` + child `w-full` collapsed to 0 in RTL flex, hiding the frame */}
            <div
              className="anim-init flex w-full max-w-[306px] shrink-0 justify-center sm:max-w-[320px] lg:w-[min(100%,340px)] lg:max-w-[340px] lg:justify-center"
              data-delay="0"
            >
              {/* Phone frame — locked to LTR so the chat layout (notch, status bar,
                  bubble sides) stays identical in Arabic and English. Each bubble's
                  text uses dir="auto" so Arabic content still renders RTL inside. */}
              <div dir="ltr" className="relative w-full">
                {/* Device frame image */}
                <div className="relative aspect-[9/19.5] w-full drop-shadow-2xl">
                  <Image
                    src="/iPhone_pro_17.png"
                    alt=""
                    fill
                    priority={false}
                    sizes="(max-width: 1024px) 360px, 420px"
                    className="pointer-events-none z-20 select-none object-contain"
                  />
                  {/* Screen area (tuned to sit inside the frame) */}
                  <div className="absolute left-[6.5%] right-[6.5%] top-[5.2%] bottom-[6.7%] z-10 flex flex-col overflow-hidden rounded-[2.2rem] bg-[#ECE5DD]">
                    {/* Status bar */}
                    <div className="flex items-center justify-between bg-brand-orange px-5 pt-3 pb-1 text-[11px] font-medium text-brand-dark">
                      <span>9:41</span>
                      <span className="flex items-center gap-1">
                        <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 20 20" aria-hidden>
                          <path d="M2 9a8 8 0 1116 0H2z" />
                        </svg>
                        <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 20 20" aria-hidden>
                          <path d="M2 4h16v12H2z" />
                        </svg>
                      </span>
                    </div>
                    {/* Chat header */}
                    <div className="flex items-center gap-3 bg-brand-orange px-4 pb-3 text-brand-dark">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-base font-bold text-brand-orange shadow-sm">
                        T
                      </div>
                      <div className="flex-1 text-left">
                        <p className="text-sm font-semibold leading-tight">Tamayoz</p>
                        <p className="text-[11px] opacity-80" dir="auto">{m.landing.faqKicker}</p>
                      </div>
                      <svg className="h-5 w-5 opacity-80" fill="currentColor" viewBox="0 0 20 20" aria-hidden>
                        <path d="M2 5a2 2 0 012-2h7a2 2 0 012 2v4a2 2 0 01-2 2H9l-4 4v-4H4a2 2 0 01-2-2V5z" />
                      </svg>
                    </div>
                    {/* Chat body (auto-scrolls up/down on a loop) */}
                    <div
                      ref={chatBodyRef}
                      className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#ECE5DD] px-3 py-4 scroll-smooth"
                    >
                      {faqs.map((f, i) => (
                        <div key={i} className="space-y-2">
                          {/* Customer question */}
                          <div className="flex justify-end">
                            <div className="max-w-[78%] rounded-2xl rounded-tr-sm bg-[#DCF8C6] px-3 py-2 text-[13px] leading-snug text-gray-800 shadow-sm">
                              <p dir="auto">{f.q}</p>
                              <span className="mt-1 block text-right text-[10px] text-gray-500">
                                {`10:${String(i * 2).padStart(2, "0")}`}
                              </span>
                            </div>
                          </div>
                          {/* Support reply */}
                          <div className="flex justify-start">
                            <div className="max-w-[82%] rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-[13px] leading-snug text-gray-800 shadow-sm">
                              <p dir="auto">{f.a}</p>
                              <span className="mt-1 block text-right text-[10px] text-gray-500">
                                {`10:${String(i * 2 + 1).padStart(2, "0")}`}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    {/* Input bar */}
                    <div className="flex items-center gap-2 border-t border-gray-200 bg-white px-3 py-2">
                      <div className="flex h-9 flex-1 items-center rounded-full bg-gray-100 px-4 text-[12px] text-gray-400" dir="auto">
                        {m.landing.faqContact}
                      </div>
                      <button
                        type="button"
                        aria-label={m.landing.faqContact}
                        className="btn-crystal-pill btn-crystal-pill--yellow flex h-9 w-9 items-center justify-center transition-transform hover:scale-105"
                      >
                        <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20" aria-hidden>
                          <path d="M2 10l16-7-7 16-2-7-7-2z" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="anim-init w-full max-w-xl text-center lg:max-w-none lg:flex-1 lg:text-start" data-delay="0">
              <p className="mb-3 text-base font-medium text-brand-orange sm:mb-4 sm:text-lg md:mb-6 md:text-xl">{m.landing.faqKicker}</p>
              <h2 className="mb-4 text-2xl font-bold text-brand-dark sm:mb-5 sm:text-3xl md:mb-6 md:text-4xl lg:text-5xl">
                {m.landing.faqTitleLine1}{" "}
                {m.landing.faqTitleHighlight}
              </h2>
              <h3 className="mb-5 text-xl font-bold text-brand-dark sm:mb-6 sm:text-2xl md:mb-8 lg:text-3xl">{m.landing.faqSubtitle}</h3>
              <p className="mb-6 text-sm leading-relaxed text-gray-700 sm:mb-8 sm:text-base md:mb-10 md:text-lg lg:text-xl">{m.landing.faqHelp}</p>
              <Link
                href="/contact"
                className="btn-crystal-pill btn-crystal-pill--yellow inline-block px-6 py-3 text-sm font-semibold transition-transform duration-300 hover:scale-105 sm:px-8 sm:py-3.5 sm:text-base md:px-10 md:py-4 md:text-lg"
              >
                {m.landing.faqContact}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section id="contact" className="scroll-mt-24 bg-brand-dark py-10 text-white sm:py-12 md:py-16">
        <div className="anim-init from-scale mx-auto max-w-7xl px-4 text-center sm:px-6">
          <h2 className="mb-3 text-2xl font-bold sm:mb-4 sm:text-3xl md:text-4xl">{m.landing.ctaTitle}</h2>
          <p className="mb-6 text-sm text-white/90 sm:mb-8 sm:text-base md:text-lg">{m.landing.ctaSub}</p>
          <div className="mx-auto max-w-2xl">
            <Link
              href="/order-request"
              className="cta-pulse btn-crystal-pill btn-crystal-pill--yellow inline-block px-8 py-3 text-sm font-semibold sm:px-10 sm:py-3.5 sm:text-base md:px-12 md:py-4 md:text-lg"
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
          className="fixed bottom-6 end-20 z-40 flex h-10 w-10 items-center justify-center text-white glass-btn glass-btn-primary sm:end-24 sm:h-12 sm:w-12"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label={m.aria.backToTop}
        >
          <ArrowUp className="h-5 w-5" strokeWidth={2.5} aria-hidden />
        </button>
      ) : null}

      {/* FAB */}
      <div className="fixed bottom-4 end-4 z-50 flex flex-col gap-2 sm:bottom-6 sm:end-6 sm:gap-3" ref={fabRef}>
        <Link
          href="/order-request"
          className="crystal-yellow flex h-11 w-11 items-center justify-center text-white sm:h-14 sm:w-14"
          aria-label={m.pages.orderRequest.heading}
        >
          <MessageCircle className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={2.25} aria-hidden />
        </Link>
        <button
          type="button"
          id="fab-toggle"
          className="crystal-yellow flex h-11 w-11 items-center justify-center text-white sm:h-14 sm:w-14"
          aria-expanded={fabOpen}
          aria-label={m.aria.quickActions}
          onClick={(e) => { e.stopPropagation(); setFabOpen((v) => !v); }}
        >
          <Plus className="h-6 w-6" strokeWidth={2.25} aria-hidden />
        </button>
        {fabOpen ? (
          <div className="absolute bottom-32 end-0 w-56 rounded-2xl bg-white/92 p-2 text-brand-dark shadow-2xl backdrop-blur-[18px]">
            <a
              href="https://wa.me/97333800854"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-black/5"
            >
              <svg viewBox="0 0 32 32" className="h-5 w-5 text-brand-light" fill="currentColor" aria-hidden>
                <path d="M19.11 17.64c-.27-.13-1.6-.79-1.85-.88-.25-.09-.44-.13-.62.13-.18.27-.71.88-.87 1.06-.16.18-.32.2-.59.07-.27-.13-1.13-.42-2.16-1.33-.8-.71-1.34-1.59-1.5-1.86-.16-.27-.02-.42.12-.55.12-.12.27-.32.41-.48.14-.16.18-.27.27-.44.09-.18.04-.33-.02-.46-.07-.13-.62-1.5-.85-2.05-.22-.53-.45-.46-.62-.46h-.53c-.18 0-.46.07-.7.33-.24.27-.92.9-.92 2.2s.95 2.56 1.09 2.74c.13.18 1.88 2.87 4.56 4.03.64.28 1.14.44 1.53.56.64.2 1.22.17 1.68.1.51-.08 1.6-.66 1.83-1.3.23-.64.23-1.19.16-1.3-.06-.11-.25-.18-.52-.31z" />
                <path d="M16.02 26.88h-.01a10.8 10.8 0 0 1-5.16-1.31l-.37-.22-3.84 1.01 1.03-3.74-.24-.38A10.78 10.78 0 0 1 5.8 16.02C5.8 10.03 10.66 5.2 16.65 5.2c2.9 0 5.62 1.13 7.67 3.2a10.75 10.75 0 0 1 3.15 7.64c0 5.98-4.85 10.84-10.84 10.84zM16.65 3A13.02 13.02 0 0 0 3.62 16.03c0 2.29.6 4.52 1.74 6.49L3.5 29l6.64-1.74a13.02 13.02 0 0 0 6.51 1.74h.01c7.18 0 13.03-5.83 13.03-12.99A12.96 12.96 0 0 0 25.9 6.83 12.99 12.99 0 0 0 16.65 3z" />
              </svg>
              <span>WhatsApp</span>
            </a>
            <Link href="/contact" className="block rounded-xl px-3 py-2 text-sm font-semibold hover:bg-black/5">
              {m.landing.faqContact}
            </Link>
            <Link href="/login" className="block rounded-xl px-3 py-2 text-sm font-semibold hover:bg-black/5">
              {m.nav.login}
            </Link>
          </div>
        ) : null}
      </div>

    </div>
  );
}
