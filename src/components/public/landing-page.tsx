"use client";

import { useLocale } from "@/i18n/locale-context";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, MessageCircle, Minus, Plus } from "lucide-react";

import { RegionMap } from "./region-map";

const MID_LOGO_SIZES = [
  { cls: "h-[30px]", label: "30×21" },
  { cls: "h-[40px]", label: "40×28" },
  { cls: "h-[50px]", label: "50×36" },
  { cls: "h-[60px]", label: "60×43" },
  { cls: "h-[80px]", label: "80×57" },
  { cls: "h-[100px]", label: "100×71" },
  { cls: "h-[120px]", label: "120×85" },
  { cls: "h-[140px]", label: "140×99" },
] as const;

const HERO_IMAGES = [
  // Riyadh, KSA (skyline / landmark)
  "https://cdn.britannica.com/14/189714-050-0A674D18/Kingdom-Centre-Riyadh-Saudi-Arabia.jpg",
  // Manama, Bahrain (skyline / waterfront)
  "https://images.unsplash.com/photo-1548755212-2b46ee259868?auto=format&fit=crop&q=85&w=2400",
  // Giza, Egypt (pyramids)
  "/Giza%20Egypt.png",
] as const;

/**
 * Maps each testimonial country name (in English or Arabic, as written in the
 * dictionaries) to its ISO 3166-1 alpha-2 code. The code is used to look up the
 * matching flag image from flagcdn.com so the country label can show that
 * country's flag as its background.
 */
const COUNTRY_CODE_BY_NAME: Record<string, string> = {
  // English
  Egypt: "eg",
  Morocco: "ma",
  UAE: "ae",
  "United Arab Emirates": "ae",
  Lebanon: "lb",
  Iraq: "iq",
  Algeria: "dz",
  Tunisia: "tn",
  // Arabic
  "مصر": "eg",
  "المغرب": "ma",
  "الإمارات": "ae",
  "لبنان": "lb",
  "العراق": "iq",
  "الجزائر": "dz",
  "تونس": "tn",
};


export function LandingPage() {
  const { messages: m } = useLocale();
  const testimonials = m.testimonials;
  const faqs = m.faqs;
  const [ti, setTi] = useState(0);
  const [showTop, setShowTop] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [heroIdx, setHeroIdx] = useState(0);
  const [flippedCards, setFlippedCards] = useState<Set<number>>(new Set());
  const [midLogoSize, setMidLogoSize] = useState(2);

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
      <section className="relative min-h-svh overflow-hidden text-white">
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

        {/* Hero content */}
        <div className="relative z-10 mx-auto flex min-h-svh max-w-7xl flex-col items-center gap-6 px-4 pb-10 pt-24 sm:gap-8 sm:px-6 sm:pb-16 sm:pt-28 lg:flex-row lg:gap-12 lg:pt-32">
          {/* Left: text */}
          <div className="flex-1 text-center lg:text-start">
            <div className="hero-item mb-4 inline-block sm:mb-6" style={{ animationDelay: "0.1s" }}>
              <span className="glass-btn glass-pill inline-flex px-4 py-1.5 text-xs font-medium text-white sm:px-5 sm:py-2 sm:text-sm">
                {m.landing.heroBadge}
              </span>
            </div>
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


            {/* Track / CTA bar */}
            <form
              className="hero-item mx-auto flex w-full max-w-sm items-center gap-2 rounded-full bg-white/10 p-1.5 ps-4 ring-1 ring-white/20 backdrop-blur sm:max-w-md sm:p-2 sm:ps-5 lg:mx-0"
              style={{ animationDelay: "0.78s" }}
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
                className="cta-pulse shrink-0 rounded-full bg-brand-orange px-4 py-1.5 text-xs font-semibold text-brand-dark transition-colors hover:bg-brand-orange-hover sm:px-5 sm:py-2 sm:text-sm"
              >
                {m.landing.heroCta}
              </Link>
            </form>

            {/* Mobile-only truck under tracking bar */}
            <div className="hero-item mt-6 lg:hidden" style={{ animationDelay: "0.9s" }}>
              <div className="relative mx-auto aspect-[4/3] w-full max-w-[260px] sm:max-w-xs">
                <Image
                  src="/Full%20Truck.png"
                  alt=""
                  fill
                  sizes="260px"
                  className="object-contain drop-shadow-2xl"
                />
              </div>
            </div>
          </div>

          {/* Right: truck illustration (desktop only) */}
          <div
            className="hero-item relative hidden flex-1 lg:block"
            style={{ animationDelay: "0.4s" }}
          >
            <div className="relative mx-auto aspect-[4/3] w-full max-w-xl">
              <Image
                src="/Full%20Truck.png"
                alt=""
                fill
                priority
                sizes="45vw"
                className="object-contain drop-shadow-2xl"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ── SERVICES ── */}
      <section id="services" className="scroll-mt-24 bg-white py-10 sm:py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="anim-init mb-5 text-center sm:mb-8">
            <h2 className="mb-2 px-2 text-xl font-bold text-gray-800 sm:mb-4 sm:px-4 sm:text-2xl md:text-3xl lg:text-4xl">
              {m.landing.servicesTitleBefore}{" "}
              {m.landing.servicesTitleHighlight}{" "}
              {m.landing.servicesTitleAfter}
            </h2>
          </div>
          <div className="anim-init mx-auto mb-6 max-w-4xl px-2 text-center sm:mb-10 sm:px-4" data-delay="80">
            <p className="text-xs leading-relaxed text-gray-700 sm:text-sm md:text-base lg:text-lg">
              {m.landing.servicesIntro}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 md:gap-6 lg:grid-cols-4 lg:gap-8">
            <div id="shipping" className={`flip-card scroll-mt-24 cursor-pointer h-44 sm:h-56 md:h-64 lg:h-72${flippedCards.has(0) ? " flipped" : ""}`} tabIndex={0} onClick={() => toggleFlip(0)}>
              <div className="flip-card-inner">
                <div className="flip-card-face flip-card-front p-3 text-center sm:p-4 md:p-6">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-orange sm:mb-4 sm:h-14 sm:w-14 md:h-16 md:w-16">
                    <svg className="h-6 w-6 text-white sm:h-7 sm:w-7 md:h-8 md:w-8" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm13.5-9l1.96 2.5H17V9.5h2.5zm-1.5 9c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z" />
                    </svg>
                  </div>
                  <h3 className="text-sm font-semibold text-brand-dark sm:text-base md:text-xl">{m.landing.cardShippingTitle}</h3>
                </div>
                <div className="flip-card-face flip-card-back p-4 text-center sm:p-5 md:p-6">
                  <h3 className="mb-2 text-sm font-semibold sm:mb-3 sm:text-base md:text-lg">{m.landing.cardShippingTitle}</h3>
                  <p className="text-xs leading-relaxed text-white/90 sm:text-sm">{m.landing.cardShippingDesc}</p>
                </div>
              </div>
            </div>
            <div id="warehousing" className={`flip-card scroll-mt-24 cursor-pointer h-44 sm:h-56 md:h-64 lg:h-72${flippedCards.has(1) ? " flipped" : ""}`} tabIndex={0} onClick={() => toggleFlip(1)}>
              <div className="flip-card-inner">
                <div className="flip-card-face flip-card-front p-3 text-center sm:p-4 md:p-6">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-orange sm:mb-4 sm:h-14 sm:w-14 md:h-16 md:w-16">
                    <svg className="h-6 w-6 text-white sm:h-7 sm:w-7 md:h-8 md:w-8" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12 3L2 12h3v8h6v-6h2v6h6v-8h3L12 3zm5 15h-2v-6H9v6H7v-7.81l5-4.5 5 4.5V18z" />
                    </svg>
                  </div>
                  <h3 className="text-sm font-semibold text-brand-dark sm:text-base md:text-xl">{m.landing.cardStorageTitle}</h3>
                </div>
                <div className="flip-card-face flip-card-back p-4 text-center sm:p-5 md:p-6">
                  <h3 className="mb-2 text-sm font-semibold sm:mb-3 sm:text-base md:text-lg">{m.landing.cardStorageTitle}</h3>
                  <p className="text-xs leading-relaxed text-white/90 sm:text-sm">{m.landing.cardStorageDesc}</p>
                </div>
              </div>
            </div>
            <div id="tracking" className={`flip-card scroll-mt-24 cursor-pointer h-44 sm:h-56 md:h-64 lg:h-72${flippedCards.has(2) ? " flipped" : ""}`} tabIndex={0} onClick={() => toggleFlip(2)}>
              <div className="flip-card-inner">
                <div className="flip-card-face flip-card-front p-3 text-center sm:p-4 md:p-6">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-orange sm:mb-4 sm:h-14 sm:w-14 md:h-16 md:w-16">
                    <svg className="h-6 w-6 text-white sm:h-7 sm:w-7 md:h-8 md:w-8" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" />
                    </svg>
                  </div>
                  <h3 className="text-sm font-semibold text-brand-dark sm:text-base md:text-xl">{m.landing.cardTrackingTitle}</h3>
                </div>
                <div className="flip-card-face flip-card-back p-4 text-center sm:p-5 md:p-6">
                  <h3 className="mb-2 text-sm font-semibold sm:mb-3 sm:text-base md:text-lg">{m.landing.cardTrackingTitle}</h3>
                  <p className="text-xs leading-relaxed text-white/90 sm:text-sm">{m.landing.cardTrackingDesc}</p>
                </div>
              </div>
            </div>
            <div className={`flip-card cursor-pointer h-44 sm:h-56 md:h-64 lg:h-72${flippedCards.has(3) ? " flipped" : ""}`} tabIndex={0} onClick={() => toggleFlip(3)}>
              <div className="flip-card-inner">
                <div className="flip-card-face flip-card-front p-3 text-center sm:p-4 md:p-6">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-orange sm:mb-4 sm:h-14 sm:w-14 md:h-16 md:w-16">
                    <svg className="h-6 w-6 text-white sm:h-7 sm:w-7 md:h-8 md:w-8" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z" />
                    </svg>
                  </div>
                  <h3 className="text-sm font-semibold text-brand-dark sm:text-base md:text-xl">{m.landing.cardCustomsTitle}</h3>
                </div>
                <div className="flip-card-face flip-card-back p-4 text-center sm:p-5 md:p-6">
                  <h3 className="mb-2 text-sm font-semibold sm:mb-3 sm:text-base md:text-lg">{m.landing.cardCustomsTitle}</h3>
                  <p className="text-xs leading-relaxed text-white/90 sm:text-sm">{m.landing.cardCustomsDesc}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── FEATURES ── */}
      <section id="about" className="scroll-mt-24 bg-gray-100 py-10 sm:py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="anim-init mb-8 text-center sm:mb-12">
            <h2 className="mb-4 text-2xl font-bold text-gray-800 sm:text-3xl md:text-4xl">
              {m.landing.featuresTitleBefore}{" "}
              <span className="inline-flex translate-y-[0.1em] items-center justify-center align-middle">
                <Image
                  src="/al-tamayoz-logo.png"
                  alt="Al Tamayoz | التميز"
                  width={2481}
                  height={3508}
                  priority
                  className="h-[30px] w-auto object-contain sm:h-[140px] md:h-[180px] lg:h-[220px]"
                />
              </span>
              {m.landing.featuresTitleAfter ? ` ${m.landing.featuresTitleAfter}` : ""}
            </h2>
          </div>
          <div className="grid grid-cols-1 items-center gap-8 sm:gap-10 lg:grid-cols-2 lg:gap-12">
            <div className="anim-init from-left text-center lg:text-start" data-delay="100">
              {/* Half-truck artwork: slides in from the right and sticks to page edge */}
              <div className="relative mx-auto h-48 w-full max-w-full overflow-hidden sm:h-64 md:h-80 lg:h-96 lg:overflow-visible">
                <div className="anim-init  pointer-events-none absolute -end-4 top-1/2 w-[320px] max-w-none -translate-y-1/2 sm:-end-8 sm:w-[420px] md:w-[520px] lg:-end-28 lg:w-[720px]">
                  <Image
                    src="/Truck.png"
                    alt=""
                    width={1536}
                    height={768}
                    priority={false}
                    className="h-auto w-full object-contain drop-shadow-xl"
                  />
                </div>
              </div>
            </div>
            <div className="space-y-3 sm:space-y-4 md:space-y-6">
              {m.landing.featureBullets.map((title, idx) => (
                <div
                  key={idx}
                  className="anim-init  flex items-start gap-3 rounded-xl bg-white p-3 shadow-md transition-all duration-300 hover:shadow-lg sm:gap-4 sm:p-4"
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

      {/* ── PARTNERS ── */}
      <section id="partners" className="scroll-mt-24 bg-brand-dark py-10 sm:py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="anim-init mb-3 text-center sm:mb-4">
            <p className="text-sm font-medium text-brand-orange sm:text-base md:text-lg">{m.landing.partnersKicker}</p>
          </div>
          <div className="anim-init mb-8 text-center sm:mb-12 md:mb-16" data-delay="80">
            <h2 className="mb-4 text-2xl font-bold text-white sm:text-3xl md:text-4xl">
              {m.landing.partnersTitleBefore}{" "}
              {m.landing.partnersHighlight}{" "}
              {m.landing.partnersTitleAfter}
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:gap-6 lg:grid-cols-6">
            <div className="anim-init cursor-pointer rounded-2xl bg-brand-orange/80 p-3 shadow-lg backdrop-blur-[18px] transition-all duration-300 hover:scale-[1.03] hover:shadow-xl sm:rounded-3xl sm:p-4" data-delay="0">
              <div className="mb-2 flex h-20 w-full items-center justify-center sm:mb-3 sm:h-24 md:h-32">
                <div className="crystal-yellow flex h-14 w-14 items-center justify-center rounded-2xl sm:h-16 sm:w-16 sm:rounded-3xl md:h-20 md:w-20">
                  <svg className="h-8 w-8 text-brand-light sm:h-10 sm:w-10 md:h-12 md:w-12" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm13.5-9l1.96 2.5H17V9.5h2.5zm-1.5 9c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z" />
                  </svg>
                </div>
              </div>
              <h3 className="text-center text-xs font-semibold text-brand-dark sm:text-sm">{m.landing.partnerRoad}</h3>
            </div>
            <div className="anim-init cursor-pointer rounded-2xl bg-brand-orange/80 p-3 shadow-lg backdrop-blur-[18px] transition-all duration-300 hover:scale-[1.03] hover:shadow-xl sm:rounded-3xl sm:p-4" data-delay="80">
              <div className="mb-2 flex h-20 w-full items-center justify-center sm:mb-3 sm:h-24 md:h-32">
                <div className="crystal-yellow flex h-14 w-14 items-center justify-center rounded-2xl sm:h-16 sm:w-16 sm:rounded-3xl md:h-20 md:w-20">
                  <svg className="h-8 w-8 text-brand-light sm:h-10 sm:w-10 md:h-12 md:w-12" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V21l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
                  </svg>
                </div>
              </div>
              <h3 className="text-center text-xs font-semibold text-brand-dark sm:text-sm">{m.landing.partnerAir}</h3>
            </div>
            <div className="anim-init cursor-pointer rounded-2xl bg-brand-orange/80 p-3 shadow-lg backdrop-blur-[18px] transition-all duration-300 hover:scale-[1.03] hover:shadow-xl sm:rounded-3xl sm:p-4" data-delay="160">
              <div className="mb-2 flex h-20 w-full items-center justify-center sm:mb-3 sm:h-24 md:h-32">
                <div className="crystal-yellow flex h-14 w-14 items-center justify-center rounded-2xl sm:h-16 sm:w-16 sm:rounded-3xl md:h-20 md:w-20">
                  <svg className="h-8 w-8 text-brand-light sm:h-10 sm:w-10 md:h-12 md:w-12" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M2.5 19h19l2-9H4.5l-2 9zm16.5-9h2L21 4H3l1.5 6h14.5z" />
                  </svg>
                </div>
              </div>
              <h3 className="text-center text-xs font-semibold text-brand-dark sm:text-sm">{m.landing.partnerSea}</h3>
            </div>
            <div className="anim-init cursor-pointer rounded-2xl bg-brand-orange/80 p-3 shadow-lg backdrop-blur-[18px] transition-all duration-300 hover:scale-[1.03] hover:shadow-xl sm:rounded-3xl sm:p-4" data-delay="240">
              <div className="mb-2 flex h-20 w-full items-center justify-center sm:mb-3 sm:h-24 md:h-32">
                <div className="crystal-yellow flex h-14 w-14 items-center justify-center rounded-2xl sm:h-16 sm:w-16 sm:rounded-3xl md:h-20 md:w-20">
                  <svg className="h-8 w-8 text-brand-light sm:h-10 sm:w-10 md:h-12 md:w-12" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" />
                  </svg>
                </div>
              </div>
              <h3 className="text-center text-xs font-semibold text-brand-dark sm:text-sm">{m.landing.partnerSmart}</h3>
            </div>
            <div className="anim-init cursor-pointer rounded-2xl bg-brand-orange/80 p-3 shadow-lg backdrop-blur-[18px] transition-all duration-300 hover:scale-[1.03] hover:shadow-xl sm:rounded-3xl sm:p-4" data-delay="320">
              <div className="mb-2 flex h-20 w-full items-center justify-center sm:mb-3 sm:h-24 md:h-32">
                <div className="crystal-yellow flex h-14 w-14 items-center justify-center rounded-2xl sm:h-16 sm:w-16 sm:rounded-3xl md:h-20 md:w-20">
                  <svg className="h-8 w-8 text-brand-light sm:h-10 sm:w-10 md:h-12 md:w-12" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 3L2 12h3v8h6v-6h2v6h6v-8h3L12 3zm5 15h-2v-6H9v6H7v-7.81l5-4.5 5 4.5V18z" />
                  </svg>
                </div>
              </div>
              <h3 className="text-center text-xs font-semibold text-brand-dark sm:text-sm">{m.landing.partnerWarehouses}</h3>
            </div>
            <div className="anim-init cursor-pointer rounded-2xl bg-brand-orange/80 p-3 shadow-lg backdrop-blur-[18px] transition-all duration-300 hover:scale-[1.03] hover:shadow-xl sm:rounded-3xl sm:p-4" data-delay="400">
              <div className="mb-2 flex h-20 w-full items-center justify-center sm:mb-3 sm:h-24 md:h-32">
                <div className="crystal-yellow flex h-14 w-14 items-center justify-center rounded-2xl sm:h-16 sm:w-16 sm:rounded-3xl md:h-20 md:w-20">
                  <svg className="h-8 w-8 text-brand-light sm:h-10 sm:w-10 md:h-12 md:w-12" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z" />
                  </svg>
                </div>
              </div>
              <h3 className="text-center text-xs font-semibold text-brand-dark sm:text-sm">{m.landing.partnerCustoms}</h3>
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
                className="inline-block rounded-xl bg-brand-orange px-6 py-3 text-sm font-semibold text-brand-dark shadow-lg transition-all duration-300 hover:scale-105 hover:bg-brand-orange-hover hover:shadow-xl sm:px-8 sm:py-3.5 sm:text-base md:px-10 md:py-4 md:text-lg"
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
          <div className="flex flex-col items-center gap-8 sm:gap-10 lg:gap-12">
            <div className="anim-init flex w-full justify-center" data-delay="0">
              {/* Phone frame — locked to LTR so the chat layout (notch, status bar,
                  bubble sides) stays identical in Arabic and English. Each bubble's
                  text uses dir="auto" so Arabic content still renders RTL inside. */}
              <div dir="ltr" className="relative mx-auto w-full max-w-[260px] sm:max-w-[280px] md:max-w-[306px]">
                {/* Device frame image */}
                <div className="relative aspect-[9/19.5] w-full drop-shadow-2xl">
                  <Image
                    src="/iPhone_air_frame.png"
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
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-orange text-brand-dark shadow-sm transition-transform hover:scale-105"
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
            <div className="anim-init  text-center" data-delay="0">
              <p className="mb-3 text-base font-medium text-brand-orange sm:mb-4 sm:text-lg md:mb-6 md:text-xl">{m.landing.faqKicker}</p>
              <h2 className="mb-4 text-2xl font-bold text-brand-dark sm:mb-5 sm:text-3xl md:mb-6 md:text-4xl lg:text-5xl">
                {m.landing.faqTitleLine1}{" "}
                {m.landing.faqTitleHighlight}
              </h2>
              <h3 className="mb-5 text-xl font-bold text-brand-dark sm:mb-6 sm:text-2xl md:mb-8 lg:text-3xl">{m.landing.faqSubtitle}</h3>
              <p className="mb-6 text-sm leading-relaxed text-gray-700 sm:mb-8 sm:text-base md:mb-10 md:text-lg lg:text-xl">{m.landing.faqHelp}</p>
              <Link
                href="/contact"
                className="inline-block rounded-xl bg-brand-orange px-6 py-3 text-sm font-semibold text-brand-dark shadow-lg transition-all duration-300 hover:scale-105 hover:bg-brand-orange-hover hover:shadow-xl sm:px-8 sm:py-3.5 sm:text-base md:px-10 md:py-4 md:text-lg"
              >
                {m.landing.faqContact}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── TESTIMONIALS ── */}
      <section className="bg-gray-100 py-10 sm:py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="anim-init mb-8 text-center sm:mb-10 md:mb-12">
            <h2 className="mb-3 text-2xl font-bold text-brand-dark sm:mb-4 sm:text-3xl md:text-4xl">{m.landing.testimonialsTitle}</h2>
            <p className="text-sm leading-relaxed text-gray-700 sm:text-base md:text-lg">{m.landing.testimonialsSub}</p>
          </div>
          <div className="anim-init relative mx-auto max-w-2xl text-center" data-delay="100">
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
            <div className="mx-auto max-w-sm rounded-xl bg-white p-5 shadow-lg sm:max-w-md sm:p-6 md:p-8">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-brand-light sm:mb-5 sm:h-14 sm:w-14 md:mb-6 md:h-16 md:w-16">
                <svg className="h-7 w-7 text-white sm:h-8 sm:w-8 md:h-10 md:w-10" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                </svg>
              </div>
              <p className="mb-4 text-xs leading-relaxed text-gray-700 sm:mb-5 sm:text-sm md:mb-6">{testimonials[ti].text}</p>
              <h3 className="mb-2 text-base font-bold uppercase tracking-wide text-gray-800 sm:text-lg">{testimonials[ti].name}</h3>
              {(() => {
                const country = testimonials[ti].country;
                const code = COUNTRY_CODE_BY_NAME[country];
                if (!code) {
                  return (
                    <p className="text-sm font-medium text-brand-light">{country}</p>
                  );
                }
                return (
                  <div className="relative mx-auto flex h-11 w-fit min-w-[160px] items-center justify-center overflow-hidden rounded-full px-6 shadow-md ring-1 ring-black/20">
                    {/* Country flag image (the "background") */}
                    <img
                      src={`/flags/${code}.png`}
                      alt=""
                      aria-hidden
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                    {/* Dark overlay for text contrast */}
                    <span
                      className="absolute inset-0 bg-black/40"
                      aria-hidden
                    />
                    {/* Country label */}
                    <span
                      className="relative z-10 text-sm font-bold uppercase tracking-wide text-white"
                      style={{ textShadow: "0 1px 2px rgba(0,0,0,0.75)" }}
                    >
                      {country}
                    </span>
                  </div>
                );
              })()}
            </div>
            <div className="mt-4 flex justify-center gap-3 lg:hidden">
              <button type="button" className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-orange text-lg font-bold text-brand-dark transition-colors hover:bg-brand-orange-hover sm:h-12 sm:w-12" onClick={() => setTi((i) => (i - 1 + testimonials.length) % testimonials.length)} aria-label={m.aria.prevTestimonial}>‹</button>
              <button type="button" className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-orange text-lg font-bold text-brand-dark transition-colors hover:bg-brand-orange-hover sm:h-12 sm:w-12" onClick={() => setTi((i) => (i + 1) % testimonials.length)} aria-label={m.aria.nextTestimonial}>›</button>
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
              href="/contact"
              className="cta-pulse inline-block rounded-lg bg-brand-orange px-8 py-3 text-sm font-semibold text-brand-dark transition-colors hover:bg-brand-orange-hover sm:px-10 sm:py-3.5 sm:text-base md:px-12 md:py-4 md:text-lg"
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
