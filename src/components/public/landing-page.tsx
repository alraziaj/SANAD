"use client";

import { useLocale } from "@/i18n/locale-context";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUp,
  FileText,
  Package,
  Receipt,
  Ship,
  Sparkles,
} from "lucide-react";

export function LandingPage() {
  const { messages: m, locale } = useLocale();
  const faqs = m.faqs;
  const [showTop, setShowTop] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 400);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const elements = document.querySelectorAll<HTMLElement>(".anim-init");
    const seen = new WeakSet<Element>();
    const timers = new Map<Element, ReturnType<typeof setTimeout>>();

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
            const delay = seen.has(entry.target)
              ? 0
              : Number((entry.target as HTMLElement).dataset.delay ?? 0);
            seen.add(entry.target);
            const t = setTimeout(() => entry.target.classList.add("is-visible"), delay);
            timers.set(entry.target, t);
          } else {
            const pending = timers.get(entry.target);
            if (pending !== undefined) clearTimeout(pending);
            if (scrollDir === "up") {
              entry.target.classList.remove("is-visible");
            }
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -48px 0px" },
    );
    elements.forEach((el) => obs.observe(el));
    return () => {
      obs.disconnect();
      window.removeEventListener("scroll", onScrollDir);
    };
  }, [locale]);

  const modules = [
    {
      title: m.landing.moduleSalesTitle,
      desc: m.landing.moduleSalesDesc,
      icon: Receipt,
      tint: "from-[rgba(41,191,18,0.2)] to-[rgba(171,255,79,0.15)]",
    },
    {
      title: m.landing.moduleInventoryTitle,
      desc: m.landing.moduleInventoryDesc,
      icon: Package,
      tint: "from-[rgba(8,189,189,0.22)] to-[rgba(171,255,79,0.12)]",
    },
    {
      title: m.landing.moduleShippingTitle,
      desc: m.landing.moduleShippingDesc,
      icon: Ship,
      tint: "from-[rgba(255,153,20,0.2)] to-[rgba(8,189,189,0.12)]",
    },
    {
      title: m.landing.moduleDocsTitle,
      desc: m.landing.moduleDocsDesc,
      icon: FileText,
      tint: "from-[rgba(242,27,63,0.12)] to-[rgba(41,191,18,0.12)]",
    },
  ] as const;

  const steps = [
    { title: m.landing.step1Title, desc: m.landing.step1Desc },
    { title: m.landing.step2Title, desc: m.landing.step2Desc },
    { title: m.landing.step3Title, desc: m.landing.step3Desc },
  ] as const;

  return (
    <div className="relative overflow-x-hidden text-[var(--sanad-ink)]">
      {/* Fixed liquid plane — seamless across all sections while scrolling */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
        <div className="absolute inset-0 bg-[var(--sanad-bg)]" />
        <div className="liquid-blob absolute -start-[18%] -top-[22%] h-[70vmax] w-[70vmax] rounded-full bg-[radial-gradient(circle_at_center,rgba(171,255,79,0.55)_0%,rgba(171,255,79,0.14)_45%,transparent_70%)] blur-3xl" />
        <div className="liquid-blob--alt absolute -end-[14%] top-[5%] h-[58vmax] w-[58vmax] rounded-full bg-[radial-gradient(circle_at_center,rgba(8,189,189,0.35)_0%,rgba(8,189,189,0.1)_50%,transparent_72%)] blur-3xl" />
        <div
          className="liquid-blob absolute bottom-[-10%] start-[20%] h-[50vmax] w-[50vmax] rounded-full bg-[radial-gradient(circle_at_center,rgba(41,191,18,0.22)_0%,transparent_68%)] blur-3xl"
          style={{ animationDelay: "-4s" }}
        />
      </div>

      {/* ── HERO ── */}
      <section className="relative min-h-svh overflow-hidden supports-[min-height:100dvh]:min-h-[100dvh]">
        <div className="relative z-10 mx-auto flex min-h-svh w-full max-w-7xl flex-col px-4 supports-[min-height:100dvh]:min-h-[100dvh] sm:px-6">
          <div className="flex flex-1 flex-col items-center justify-center pb-16 pt-[calc(env(safe-area-inset-top)+5.5rem)] text-center sm:pb-20">
            <div
              className="hero-item mb-6 flex flex-col items-center gap-3 sm:mb-8"
              style={{ animationDelay: "0.12s" }}
            >
              <Image
                src="/sanad-logo.png"
                alt=""
                width={220}
                height={220}
                priority
                className="h-20 w-auto object-contain drop-shadow-sm sm:h-28 md:h-32"
              />
              <h1 className="font-brand text-6xl leading-none sm:text-7xl md:text-8xl">
                {m.landing.brandName}
              </h1>
            </div>

            <p
              className="hero-item mb-3 max-w-2xl text-lg font-semibold text-[var(--sanad-ink)] sm:mb-4 sm:text-2xl md:text-3xl"
              style={{ animationDelay: "0.28s" }}
            >
              {m.landing.heroHeadline}
            </p>
            <p
              className="hero-item mx-auto mb-8 max-w-xl text-sm leading-relaxed text-[var(--sanad-ink)]/70 sm:mb-10 sm:text-base md:text-lg"
              style={{ animationDelay: "0.42s" }}
            >
              {m.landing.heroDesc}
            </p>

            <div
              className="hero-item flex w-full max-w-md flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center"
              style={{ animationDelay: "0.58s" }}
            >
              <Link
                href="/register"
                className="btn-crystal-pill btn-crystal-pill--green inline-flex items-center justify-center gap-2 px-8 py-3 text-sm font-semibold sm:text-base"
              >
                {m.landing.heroCtaPrimary}
                <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
              </Link>
              <Link
                href="/user"
                className="btn-crystal-pill btn-crystal-pill--outline-brand inline-flex items-center justify-center px-8 py-3 text-sm font-semibold sm:text-base"
              >
                {m.landing.heroCtaSecondary}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── MODULES ── */}
      <section id="features" className="scroll-mt-24 px-4 py-14 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-7xl">
          <div className="anim-init mb-4 text-center">
            <h2 className="text-2xl font-bold text-[var(--sanad-ink)] sm:text-3xl md:text-4xl">
              {m.landing.modulesTitle}
            </h2>
          </div>
          <p
            className="anim-init mx-auto mb-10 max-w-2xl text-center text-sm text-[var(--sanad-ink)]/70 sm:mb-14 sm:text-base"
            data-delay="80"
          >
            {m.landing.modulesIntro}
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
            {modules.map((mod, idx) => {
              const Icon = mod.icon;
              return (
                <div
                  key={mod.title}
                  className={`anim-init glass-surface rounded-3xl bg-gradient-to-br ${mod.tint} p-5 sm:p-6`}
                  data-delay={String(idx * 90)}
                >
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-white/55 ring-1 ring-white/60 backdrop-blur">
                    <Icon className="h-5 w-5 text-brand-accent" strokeWidth={2.25} aria-hidden />
                  </div>
                  <h3 className="mb-2 text-base font-semibold text-[var(--sanad-ink)] sm:text-lg">
                    {mod.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--sanad-ink)]/70">{mod.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── WHY ── */}
      <section id="why" className="scroll-mt-24 px-4 py-14 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-5xl">
          <div className="anim-init mb-8 text-center sm:mb-12">
            <h2 className="text-2xl font-bold text-[var(--sanad-ink)] sm:text-3xl md:text-4xl">
              {m.landing.whyChooseUsTitle}
            </h2>
          </div>
          <div className="space-y-3 sm:space-y-4">
            {m.landing.featureBullets.map((title, idx) => (
              <div
                key={idx}
                className="anim-init flex items-start gap-4 rounded-2xl border border-white/50 bg-white/45 p-4 shadow-[0_12px_40px_rgba(15,26,18,0.06)] backdrop-blur-xl sm:p-5"
                data-delay={String(idx * 80)}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-accent text-sm font-bold text-white sm:h-11 sm:w-11">
                  {idx + 1}
                </div>
                <p className="pt-1.5 text-sm font-medium text-[var(--sanad-ink)] sm:text-base">{title}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── STEPS ── */}
      <section className="px-4 py-14 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-7xl">
          <div className="anim-init mb-10 text-center sm:mb-14">
            <h2 className="text-2xl font-bold text-[var(--sanad-ink)] sm:text-3xl md:text-4xl">
              {m.landing.stepsTitle}
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {steps.map((step, idx) => (
              <div
                key={step.title}
                className="anim-init relative overflow-hidden rounded-3xl border border-white/55 bg-white/40 p-6 backdrop-blur-xl sm:p-8"
                data-delay={String(idx * 100)}
              >
                <span className="mb-4 block font-[family-name:var(--font-lalezar)] text-5xl text-brand-accent/35">
                  {idx + 1}
                </span>
                <h3 className="mb-2 text-lg font-semibold text-[var(--sanad-ink)]">{step.title}</h3>
                <p className="text-sm leading-relaxed text-[var(--sanad-ink)]/70">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section className="px-4 py-14 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-3xl">
          <div className="anim-init mb-3 text-center">
            <p className="mb-2 text-sm font-medium text-brand-light sm:text-base">{m.landing.faqKicker}</p>
            <h2 className="text-2xl font-bold text-[var(--sanad-ink)] sm:text-3xl md:text-4xl">
              {m.landing.faqTitle}
            </h2>
          </div>
          <p className="anim-init mb-8 text-center text-sm text-[var(--sanad-ink)]/70 sm:mb-10" data-delay="60">
            {m.landing.faqHelp}
          </p>

          <div className="space-y-3">
            {faqs.map((f, i) => {
              const open = openFaq === i;
              return (
                <div
                  key={i}
                  className="anim-init overflow-hidden rounded-2xl border border-white/55 bg-white/50 backdrop-blur-xl"
                  data-delay={String(i * 60)}
                >
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-3 px-4 py-4 text-start text-sm font-semibold text-[var(--sanad-ink)] sm:px-5 sm:text-base"
                    aria-expanded={open}
                    onClick={() => setOpenFaq(open ? null : i)}
                  >
                    <span>{f.q}</span>
                    <Sparkles
                      className={`h-4 w-4 shrink-0 text-brand-accent transition-transform ${open ? "rotate-45" : ""}`}
                      aria-hidden
                    />
                  </button>
                  {open ? (
                    <div className="border-t border-black/5 px-4 pb-4 text-sm leading-relaxed text-[var(--sanad-ink)]/70 sm:px-5">
                      {f.a}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="anim-init mt-8 text-center" data-delay="120">
            <Link
              href="/contact"
              className="btn-crystal-pill btn-crystal-pill--outline-brand inline-flex px-6 py-2.5 text-sm font-semibold"
            >
              {m.landing.faqContact}
            </Link>
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="px-4 pb-16 sm:px-6 sm:pb-24">
        <div className="anim-init from-scale relative mx-auto max-w-5xl overflow-hidden rounded-[2rem] border border-white/50 bg-gradient-to-br from-[rgba(41,191,18,0.85)] via-[rgba(8,189,189,0.75)] to-[rgba(171,255,79,0.55)] p-8 text-center text-white shadow-[0_24px_60px_rgba(15,26,18,0.15)] backdrop-blur-xl sm:p-12 md:p-14">
          <div
            className="liquid-blob pointer-events-none absolute -end-10 -top-10 h-40 w-40 rounded-full bg-white/20 blur-2xl"
            aria-hidden
          />
          <h2 className="relative mb-3 text-2xl font-bold sm:mb-4 sm:text-3xl md:text-4xl">
            {m.landing.ctaTitle}
          </h2>
          <p className="relative mx-auto mb-8 max-w-xl text-sm text-white/90 sm:text-base">
            {m.landing.ctaSub}
          </p>
          <Link
            href="/register"
            className="relative inline-flex items-center justify-center gap-2 rounded-full border border-white/45 bg-white/90 px-8 py-3 text-sm font-semibold text-[var(--sanad-green-deep)] shadow-lg backdrop-blur transition hover:bg-white sm:text-base"
          >
            {m.landing.ctaButton}
            <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
          </Link>
        </div>
      </section>

      {showTop ? (
        <button
          type="button"
          className="glass-btn glass-btn-primary fixed bottom-6 end-6 z-40 flex h-11 w-11 items-center justify-center text-[var(--sanad-ink)] sm:h-12 sm:w-12"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label={m.aria.backToTop}
        >
          <ArrowUp className="h-5 w-5" strokeWidth={2.5} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
