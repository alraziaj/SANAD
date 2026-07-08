"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Image from "next/image";
import { CalendarDays, Check, ChevronDown, ChevronUp, Copy, Wallet, X } from "lucide-react";
import {
  getDevBalanceState,
  getDevBalanceVersion,
  saveDevBalanceState,
} from "@/backend/actions/dev-balance-actions";

const BENEFIT_NUMBER = "34499104";

/** Benefit lockup — public/benefit-logo.png (600×300, 2:1 ratio).
 *  Rendered at native aspect ratio (no cropping) with rounded corners. */
function BenefitLogo({ size = 40 }: { size?: number }) {
  return (
    <div
      style={{ width: size * 2, height: size }}
      className="overflow-hidden rounded-lg"
    >
      <Image
        src="/benefit-logo.png"
        alt="Benefit"
        width={size * 2}
        height={size}
        quality={100}
        className="h-full w-full object-contain"
        priority
      />
    </div>
  );
}

/* Shapes mirror src/app/dev/dev-client.tsx exactly. The state is fetched from
   the shared DB singleton via dev-balance-actions, with 5-second polling while
   the panel is open so two devs see each other's edits. */

type MonthFeature = {
  id: string;
  title: string;
  description: string;
  hours: number;
  paid: boolean;
};
type MonthTerm = {
  id: string;
  title: string;
  price: number;
  /** Per-term paid state (mirrors the new checkbox on /dev). Legacy cards are
   *  migrated in loadCards using the card-wide monthlyPaid flag. */
  paid: boolean;
  /** Pre-discount price. When present and > `price`, displayed as strike-through next to `price`. */
  originalPrice?: number;
};
type YearlyItem = {
  id: string;
  title: string;
  price: number;
  paid: boolean;
  originalPrice?: number;
};
type OneTimeItem = {
  id: string;
  title: string;
  price: number;
  paid: boolean;
  originalPrice?: number;
};
type MonthCard = {
  id: string;
  month: string;
  monthlyAmount: number;
  monthlyDescription: string;
  monthlyPaid: boolean;
  /** Set on the /dev page. Cards without an explicit `false` are treated as approved
   *  so pre-existing cards from before the approval gate keep showing. */
  approved?: boolean;
  terms: MonthTerm[];
  yearly?: YearlyItem[];
  oneTime?: OneTimeItem[];
  features: MonthFeature[];
};
type Meta = {
  currency: string;
  hourlyRate: number;
  defaultMonthlyFee: number;
  clientBalance: number;
  /** Set on /dev. Mirrors the green top-up bar onto the client wallet when true. */
  balanceApproved?: boolean;
};

const DEFAULT_META: Meta = {
  currency: "SAR",
  hourlyRate: 100,
  defaultMonthlyFee: 500,
  clientBalance: 0,
  balanceApproved: false,
};

/** Mirror /dev's per-term paid migration so legacy DB rows still render correctly. */
function migrateCardsForWallet(input: unknown): MonthCard[] {
  if (!Array.isArray(input)) return [];
  return (input as MonthCard[]).map((c) => ({
    ...c,
    terms: Array.isArray(c.terms)
      ? c.terms.map((t) => ({
          ...t,
          paid: typeof t.paid === "boolean" ? t.paid : !!c.monthlyPaid,
        }))
      : [],
  }));
}

function termsTotal(card: MonthCard) {
  return (card.terms ?? []).reduce((s, t) => s + (Number(t.price) || 0), 0);
}

function yearlyTotal(card: MonthCard) {
  return (card.yearly ?? []).reduce((s, y) => s + (Number(y.price) || 0), 0);
}

function oneTimeTotal(card: MonthCard) {
  return (card.oneTime ?? []).reduce((s, o) => s + (Number(o.price) || 0), 0);
}

function monthLabel(ym: string) {
  if (!ym) return "";
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function PriceWithDiscount({
  price,
  originalPrice,
  currency,
  paid,
}: {
  price: number;
  originalPrice?: number;
  currency: string;
  paid?: boolean;
}) {
  const hasDiscount =
    typeof originalPrice === "number" && originalPrice > price;
  if (!hasDiscount) {
    return (
      <span
        className={`tabular-nums ${paid ? "text-gray-400 line-through" : ""}`}
      >
        {formatMoney(price, currency)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-baseline gap-1.5 tabular-nums">
      <span className="text-[10px] text-gray-400 line-through">
        {formatMoney(originalPrice, currency)}
      </span>
      <span
        className={`font-semibold ${
          paid ? "text-gray-400 line-through" : "text-emerald-600"
        }`}
      >
        {formatMoney(price, currency)}
      </span>
    </span>
  );
}

function formatMoney(n: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 3,
      maximumFractionDigits: 3,
    }).format(n);
  } catch {
    return `${n.toFixed(3)} ${currency}`;
  }
}

function summarize(card: MonthCard, rate: number) {
  const featuresTotal = card.features.reduce((s, f) => s + f.hours * rate, 0);
  const featuresUnpaid = card.features
    .filter((f) => !f.paid)
    .reduce((s, f) => s + f.hours * rate, 0);
  const monthly = termsTotal(card);
  const monthlyUnpaid = (card.terms ?? [])
    .filter((t) => !t.paid)
    .reduce((s, t) => s + (Number(t.price) || 0), 0);
  const yearly = yearlyTotal(card);
  const yearlyUnpaid = (card.yearly ?? [])
    .filter((y) => !y.paid)
    .reduce((s, y) => s + (Number(y.price) || 0), 0);
  const oneTime = oneTimeTotal(card);
  const oneTimeUnpaid = (card.oneTime ?? [])
    .filter((o) => !o.paid)
    .reduce((s, o) => s + (Number(o.price) || 0), 0);
  const total = featuresTotal + monthly + yearly + oneTime;
  const unpaid = featuresUnpaid + monthlyUnpaid + yearlyUnpaid + oneTimeUnpaid;
  const paid = total - unpaid;
  const hours = card.features.reduce((s, f) => s + f.hours, 0);
  const monthlyFullyPaid =
    (card.terms ?? []).length === 0
      ? card.monthlyPaid
      : (card.terms ?? []).every((t) => t.paid);
  const fullyPaid =
    monthlyFullyPaid &&
    card.features.every((f) => f.paid) &&
    (card.yearly ?? []).every((y) => y.paid) &&
    (card.oneTime ?? []).every((o) => o.paid);
  return {
    total,
    unpaid,
    paid,
    hours,
    monthly,
    yearly,
    oneTime,
    fullyPaid,
    monthlyFullyPaid,
  };
}

/* ============================ Context ================================== */

const WalletCtx = createContext<{ open: () => void; showNegativeAlert: boolean } | null>(null);

export function useWallet() {
  const ctx = useContext(WalletCtx);
  if (!ctx) throw new Error("useWallet must be used inside <WalletProvider>");
  return ctx;
}

function WalletNegativeBadge() {
  return (
    <span
      className="wallet-negative-badge pointer-events-none absolute -top-1 -end-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white"
      aria-hidden
    >
      1
    </span>
  );
}

/* Mobile trigger button — call <WalletTrigger /> inside the mobile topbar.
   Styled to fit a brand-light topbar. */
export function WalletTrigger() {
  const { open, showNegativeAlert } = useWallet();
  return (
    <button
      type="button"
      onClick={open}
      className="relative inline-flex size-11 items-center justify-center rounded-xl bg-white/10 text-white shadow-sm ring-1 ring-white/15 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35"
      aria-label={showNegativeAlert ? "فتح الرصيد — تنبيه رصيد سالب" : "فتح الرصيد"}
      title={showNegativeAlert ? "رصيد سالب — اضغط للعرض" : "الرصيد"}
    >
      <Wallet className="h-5 w-5" aria-hidden />
      {showNegativeAlert ? <WalletNegativeBadge /> : null}
    </button>
  );
}

/* ============================ Provider / Panel ========================= */

export function WalletProvider({
  children,
  role,
}: {
  children: React.ReactNode;
  /** Wallet is admin-only. Non-admins get pass-through children with no trigger,
   *  no floating button, no panel — and no context, so any stray `useWallet()`
   *  call outside an admin gate will fail loudly instead of silently leaking. */
  role?: "ADMIN" | "USER";
}) {
  if (role !== "ADMIN") return <>{children}</>;
  return <WalletProviderImpl>{children}</WalletProviderImpl>;
}

function WalletProviderImpl({ children }: { children: React.ReactNode }) {
  const [panelMounted, setPanelMounted] = useState(false);
  const [panelClosing, setPanelClosing] = useState(false);
  const [cards, setCards] = useState<MonthCard[]>([]);
  const [meta, setMeta] = useState<Meta>(DEFAULT_META);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  // Cards start collapsed — only month + total are shown until the user opens one.
  const [openCardIds, setOpenCardIds] = useState<Set<string>>(new Set());
  const toggleCardOpen = (id: string) =>
    setOpenCardIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  async function copyNumber(id: string) {
    try {
      await navigator.clipboard.writeText(BENEFIT_NUMBER);
      setCopiedId(id);
      setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1500);
    } catch {
      /* ignore */
    }
  }

  const versionRef = useRef<number>(-1);

  const refresh = useCallback(async () => {
    const r = await getDevBalanceState();
    if (!r.success) return;
    const cardsArr = Array.isArray(r.data.cards) ? r.data.cards : [];
    const metaObj =
      r.data.meta && typeof r.data.meta === "object"
        ? (r.data.meta as Partial<Meta>)
        : {};
    setCards(migrateCardsForWallet(cardsArr));
    setMeta({ ...DEFAULT_META, ...metaObj });
    versionRef.current = r.data.version;
  }, []);

  // Keep balance in sync for the badge and panel (faster poll while open).
  useEffect(() => {
    void refresh();
    const id = setInterval(async () => {
      const v = await getDevBalanceVersion();
      if (!v.success) return;
      if (v.data.version > versionRef.current) void refresh();
    }, panelMounted && !panelClosing ? 1000 : 5000);
    return () => clearInterval(id);
  }, [panelMounted, panelClosing, refresh]);

  const openPanel = useCallback(() => {
    setPanelClosing(false);
    setPanelMounted(true);
  }, []);

  const closePanel = useCallback(() => {
    setPanelClosing(true);
    window.setTimeout(() => {
      setPanelMounted(false);
      setPanelClosing(false);
    }, 320);
  }, []);

  useEffect(() => {
    if (!panelMounted) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePanel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panelMounted, closePanel]);

  async function payCard(id: string) {
    // Compute how much will newly be marked paid so we can deduct it from the
    // client balance to stay in sync with /dev's per-item tick behavior.
    const target = cards.find((c) => c.id === id);
    if (!target) return;
    const s = summarize(target, meta.hourlyRate);
    const unpaidAmount = s.unpaid;

    const nextCards = cards.map((c) =>
      c.id === id
        ? {
            ...c,
            monthlyPaid: true,
            terms: (c.terms ?? []).map((t) => ({ ...t, paid: true })),
            features: c.features.map((f) => ({ ...f, paid: true })),
            yearly: (c.yearly ?? []).map((y) => ({ ...y, paid: true })),
            oneTime: (c.oneTime ?? []).map((o) => ({ ...o, paid: true })),
          }
        : c,
    );
    const nextMeta =
      unpaidAmount > 0
        ? { ...meta, clientBalance: meta.clientBalance - unpaidAmount }
        : meta;

    setCards(nextCards);
    setMeta(nextMeta);

    const r = await saveDevBalanceState({ cards: nextCards, meta: nextMeta });
    if (r.success) versionRef.current = r.data.version;
  }

  const sorted = useMemo(
    () =>
      [...cards]
        .filter((c) => c.approved !== false)
        .sort((a, b) => b.month.localeCompare(a.month)),
    [cards],
  );

  const showNegativeAlert = meta.clientBalance < 0;
  const clientBalanceNegative = meta.clientBalance < 0;
  const clientBalancePositive = meta.clientBalance > 0;

  const ctxValue = useMemo(
    () => ({ open: openPanel, showNegativeAlert }),
    [openPanel, showNegativeAlert],
  );

  return (
    <WalletCtx.Provider value={ctxValue}>
      {children}

      {/* Floating wallet button — always visible for admins (mobile topbar also has WalletTrigger). */}
      <button
        type="button"
        onClick={openPanel}
        className="crystal-yellow fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-4 z-[2147483648] inline-flex h-11 w-11 items-center justify-center text-brand-dark shadow-lg ring-2 ring-white/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-dark/35 sm:left-20"
        aria-label={showNegativeAlert ? "فتح الرصيد — تنبيه رصيد سالب" : "فتح الرصيد"}
        title={showNegativeAlert ? "رصيد سالب — اضغط للعرض" : "الرصيد"}
      >
        <Wallet className="h-5 w-5" strokeWidth={2.25} aria-hidden />
        {showNegativeAlert ? <WalletNegativeBadge /> : null}
      </button>

      {panelMounted ? (
        <div
          className={`wallet-panel-backdrop fixed inset-0 z-[2147483649] flex items-stretch justify-end bg-black/40 backdrop-blur-sm ${
            panelClosing ? "wallet-panel-backdrop--closing" : ""
          }`}
          role="dialog"
          aria-modal="true"
          aria-label="الرصيد"
          onClick={closePanel}
        >
          <aside
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className={`wallet-panel-sheet flex h-full w-full max-w-md flex-col overflow-hidden bg-gray-50 shadow-2xl ${
              panelClosing ? "wallet-panel-sheet--closing" : ""
            }`}
          >
            <header className="flex items-center justify-between border-b border-gray-200 bg-white px-5 py-4">
              <div className="flex items-center gap-2">
                <Wallet className="h-5 w-5 text-emerald-600" />
                <h2 className="text-lg font-bold text-gray-900">الرصيد</h2>
              </div>
              <button
                type="button"
                onClick={closePanel}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-700"
                aria-label="إغلاق"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {/* Client balance bar — mirrors /dev's green bar, shown only after the dev approves the top-up. */}
              {meta.balanceApproved ? (
                <div
                  className={`overflow-hidden rounded-2xl border bg-white p-4 shadow-sm sm:p-5 ${
                    clientBalanceNegative ? "border-red-200" : "border-emerald-200"
                  }`}
                >
                  <p
                    className={`text-[10px] font-semibold uppercase tracking-widest sm:text-[11px] ${
                      clientBalanceNegative ? "text-red-700" : "text-emerald-700"
                    }`}
                  >
                    رصيد العميل
                  </p>
                  <p
                    className={`mt-1 text-2xl font-bold tabular-nums sm:text-3xl md:text-4xl ${
                      clientBalanceNegative ? "text-red-600" : "text-emerald-600"
                    }`}
                  >
                    {formatMoney(meta.clientBalance, meta.currency)}
                  </p>
                  <div
                    className={`mt-3 h-2 w-full overflow-hidden rounded-full ${
                      clientBalanceNegative ? "bg-red-50" : "bg-emerald-50"
                    }`}
                  >
                    <div
                      className={`h-full transition-[width] duration-500 ${
                        clientBalanceNegative
                          ? "bg-gradient-to-r from-red-500 via-red-400 to-red-300 shadow-[0_0_12px_rgba(239,68,68,0.45)]"
                          : "bg-gradient-to-r from-emerald-500 via-emerald-400 to-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.45)]"
                      }`}
                      style={{ width: `${clientBalancePositive || clientBalanceNegative ? 100 : 0}%` }}
                    />
                  </div>
                </div>
              ) : null}

              {sorted.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
                  لا توجد فواتير حالياً.
                </div>
              ) : (
                sorted.map((card) => {
                  const s = summarize(card, meta.hourlyRate);
                  const isOpen = openCardIds.has(card.id);
                  return (
                    <article
                      key={card.id}
                      className={`group rounded-2xl border bg-white p-4 shadow-sm transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-lg ${
                        s.fullyPaid
                          ? "border-emerald-300 hover:border-emerald-500 hover:shadow-emerald-200/50"
                          : "border-gray-200 hover:border-brand-light hover:shadow-brand-light/20"
                      }`}
                    >
                      {/* Header: month + paid badge */}
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CalendarDays className="h-4 w-4 text-brand-dark" aria-hidden />
                          <h3 className="text-base font-bold text-brand-dark">
                            {monthLabel(card.month)}
                          </h3>
                          {s.fullyPaid ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                              <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
                              مدفوع
                            </span>
                          ) : null}
                        </div>
                      </div>

                      {/* Collapsed view — month is in the header above; show only the total here. */}
                      {!isOpen ? (
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-[10px] font-medium uppercase tracking-widest text-gray-500">
                            إجمالي الفاتورة
                          </p>
                          <p
                            className={`text-lg font-bold tabular-nums ${
                              s.fullyPaid ? "text-gray-400 line-through" : "text-emerald-600"
                            }`}
                          >
                            {formatMoney(s.total, meta.currency)}
                          </p>
                        </div>
                      ) : null}

                      {isOpen ? (
                      <>
                      {/* Monthly payment box (terms + monthly total) */}
                      <div className="mb-3 rounded-xl border border-emerald-100 bg-emerald-50/40 p-3">
                        <div className="mb-2 flex items-center justify-between">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                            الاشتراك الشهري
                          </p>
                          {s.monthlyFullyPaid ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-200/60 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                              <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
                              مدفوع
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                              غير مدفوع
                            </span>
                          )}
                        </div>
                        {(card.terms ?? []).length === 0 ? (
                          <p className="rounded-md border border-dashed border-emerald-200 bg-white px-2 py-1.5 text-center text-[11px] text-gray-400">
                            لا توجد بنود.
                          </p>
                        ) : (
                          <ul className="space-y-1 text-sm">
                            {card.terms.map((term) => (
                              <li
                                key={term.id}
                                className="flex items-center justify-between gap-2 rounded-md bg-white/70 px-2 py-1"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <span
                                    className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-md border ${
                                      term.paid
                                        ? "border-emerald-500 bg-emerald-500 text-white"
                                        : "border-gray-300 bg-white text-transparent"
                                    }`}
                                    aria-label={term.paid ? "مدفوع" : "غير مدفوع"}
                                  >
                                    <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
                                  </span>
                                  <span className="min-w-0 flex-1 break-words text-gray-700">
                                    {term.title || "—"}
                                  </span>
                                </div>
                                <PriceWithDiscount
                                  price={Number(term.price) || 0}
                                  originalPrice={term.originalPrice}
                                  currency={meta.currency}
                                  paid={term.paid}
                                />
                              </li>
                            ))}
                          </ul>
                        )}
                        <div className="mt-2 flex items-center justify-between border-t border-emerald-100 pt-2">
                          <p className="text-[11px] font-medium uppercase tracking-wide text-emerald-700">
                            مجموع الشهري
                          </p>
                          <p
                            className={`text-sm font-bold tabular-nums ${
                              s.monthlyFullyPaid ? "text-gray-400 line-through" : "text-emerald-600"
                            }`}
                          >
                            {formatMoney(s.monthly, meta.currency)}
                          </p>
                        </div>
                      </div>

                      {/* Yearly payments (optional — only render when the dev added any) */}
                      {(card.yearly ?? []).length > 0 ? (
                        <div className="mb-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3">
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-indigo-700">
                            المدفوعات السنوية
                          </p>
                          <ul className="space-y-1 text-sm">
                            {card.yearly!.map((y) => (
                              <li
                                key={y.id}
                                className="flex items-center justify-between gap-2 rounded-md bg-white/70 px-2 py-1"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <span
                                    className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-md border ${
                                      y.paid
                                        ? "border-indigo-500 bg-indigo-500 text-white"
                                        : "border-gray-300 bg-white text-transparent"
                                    }`}
                                    aria-label={y.paid ? "مدفوع" : "غير مدفوع"}
                                  >
                                    <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
                                  </span>
                                  <span className="min-w-0 flex-1 break-words text-gray-700">{y.title || "—"}</span>
                                </div>
                                <PriceWithDiscount
                                  price={Number(y.price) || 0}
                                  originalPrice={y.originalPrice}
                                  currency={meta.currency}
                                  paid={y.paid}
                                />
                              </li>
                            ))}
                          </ul>
                          <div className="mt-2 flex items-center justify-between border-t border-indigo-100 pt-2">
                            <p className="text-[11px] font-medium uppercase tracking-wide text-indigo-700">
                              مجموع السنوي
                            </p>
                            <p className="text-sm font-bold tabular-nums text-indigo-700">
                              {formatMoney(s.yearly, meta.currency)}
                            </p>
                          </div>
                        </div>
                      ) : null}

                      {/* One-time payments (optional — only render when the dev added any) */}
                      {(card.oneTime ?? []).length > 0 ? (
                        <div className="mb-3 rounded-xl border border-rose-100 bg-rose-50/40 p-3">
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-rose-700">
                            مدفوعات لمرة واحدة
                          </p>
                          <ul className="space-y-1 text-sm">
                            {card.oneTime!.map((o) => (
                              <li
                                key={o.id}
                                className="flex items-center justify-between gap-2 rounded-md bg-white/70 px-2 py-1"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <span
                                    className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-md border ${
                                      o.paid
                                        ? "border-rose-500 bg-rose-500 text-white"
                                        : "border-gray-300 bg-white text-transparent"
                                    }`}
                                    aria-label={o.paid ? "مدفوع" : "غير مدفوع"}
                                  >
                                    <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
                                  </span>
                                  <span className="min-w-0 flex-1 break-words text-gray-700">{o.title || "—"}</span>
                                </div>
                                <PriceWithDiscount
                                  price={Number(o.price) || 0}
                                  originalPrice={o.originalPrice}
                                  currency={meta.currency}
                                  paid={o.paid}
                                />
                              </li>
                            ))}
                          </ul>
                          <div className="mt-2 flex items-center justify-between border-t border-rose-100 pt-2">
                            <p className="text-[11px] font-medium uppercase tracking-wide text-rose-700">
                              مجموع لمرة واحدة
                            </p>
                            <p className="text-sm font-bold tabular-nums text-rose-700">
                              {formatMoney(s.oneTime, meta.currency)}
                            </p>
                          </div>
                        </div>
                      ) : null}

                      {/* Features list */}
                      <div className="mb-3">
                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                          الإضافات ({formatMoney(meta.hourlyRate, meta.currency)}/h)
                        </p>
                        {card.features.length === 0 ? (
                          <p className="rounded-md border border-dashed border-gray-200 bg-gray-50 px-2 py-1.5 text-center text-[11px] text-gray-400">
                            لا توجد إضافات لهذا الشهر.
                          </p>
                        ) : (
                          <ul className="space-y-1.5">
                            {card.features.map((f) => {
                              const subtotal = f.hours * meta.hourlyRate;
                              return (
                                <li
                                  key={f.id}
                                  className={`rounded-lg border bg-white px-2.5 py-2 ${
                                    f.paid ? "border-emerald-100" : "border-gray-200"
                                  }`}
                                >
                                  <div className="flex items-start gap-2">
                                    <span
                                      className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-md border ${
                                        f.paid
                                          ? "border-emerald-500 bg-emerald-500 text-white"
                                          : "border-gray-300 bg-white text-transparent"
                                      }`}
                                      aria-label={f.paid ? "مدفوع" : "غير مدفوع"}
                                    >
                                      <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <p className="break-words text-sm font-semibold text-brand-dark">
                                        {f.title || "—"}
                                      </p>
                                      {f.description ? (
                                        <p className="break-words text-[11px] text-gray-500">
                                          {f.description}
                                        </p>
                                      ) : null}
                                    </div>
                                  </div>
                                  <div className="mt-1.5 flex items-center justify-between gap-2 ps-6 text-xs">
                                    <span className="tabular-nums text-gray-500">
                                      {f.hours} h
                                    </span>
                                    <span
                                      className={`text-sm font-semibold tabular-nums ${
                                        f.paid ? "text-gray-400 line-through" : "text-emerald-600"
                                      }`}
                                    >
                                      {formatMoney(subtotal, meta.currency)}
                                    </span>
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>

                      {/* Footer: card total + paid/owed breakdown */}
                      <div className="flex items-center justify-between gap-3 border-t border-gray-100 pt-3">
                        <div className="min-w-0">
                          <p className="text-[10px] font-medium uppercase tracking-widest text-gray-500">
                            إجمالي الفاتورة
                          </p>
                          <p
                            className={`text-lg font-bold tabular-nums ${
                              s.fullyPaid ? "text-gray-400 line-through" : "text-emerald-600"
                            }`}
                          >
                            {formatMoney(s.total, meta.currency)}
                          </p>
                          {!s.fullyPaid ? (
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px]">
                              {s.paid > 0 ? (
                                <span className="text-emerald-700">
                                  مدفوع:{" "}
                                  <span className="font-semibold tabular-nums">
                                    {formatMoney(s.paid, meta.currency)}
                                  </span>
                                </span>
                              ) : null}
                              <span className="text-red-600">
                                متبقي:{" "}
                                <span className="font-semibold tabular-nums">
                                  {formatMoney(s.unpaid, meta.currency)}
                                </span>
                              </span>
                            </div>
                          ) : null}
                        </div>
                        {s.fullyPaid ? (
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700">
                            <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
                            مدفوعة بالكامل
                          </span>
                        ) : s.paid > 0 ? (
                          <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                            جزئي
                          </span>
                        ) : null}
                      </div>

                      {!s.fullyPaid ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedId((id) => (id === card.id ? null : card.id))
                            }
                            aria-expanded={expandedId === card.id}
                            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-dark px-4 py-2.5 text-sm font-semibold text-white shadow-md transition hover:-translate-y-0.5 hover:bg-brand-accent hover:shadow-lg"
                          >
                            <Wallet className="h-4 w-4" />
                            {expandedId === card.id ? "إخفاء بيانات الدفع" : "ادفع الآن"}
                          </button>

                          <div
                            className={`grid overflow-hidden transition-[grid-template-rows,opacity] duration-500 ease-out ${
                              expandedId === card.id
                                ? "mt-3 grid-rows-[1fr] opacity-100"
                                : "grid-rows-[0fr] opacity-0"
                            }`}
                            aria-hidden={expandedId !== card.id}
                          >
                            <div className="min-h-0 overflow-hidden">
                              <div className="space-y-3 rounded-xl border border-red-200 bg-red-50/70 p-3.5">
                                <p className="text-xs font-semibold text-red-900">
                                  ادفع إلى هذا الرقم عبر تطبيق Benefit
                                </p>
                                <div className="flex items-center justify-between gap-3 rounded-lg bg-white p-3 shadow-sm">
                                  <div className="flex items-center gap-3">
                                    <BenefitLogo size={40} />
                                    <div dir="ltr" className="text-left">
                                      <p className="text-[10px] uppercase tracking-wide text-gray-500">
                                        Benefit
                                      </p>
                                      <p className="font-mono text-lg font-bold text-gray-900">
                                        {BENEFIT_NUMBER}
                                      </p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => copyNumber(card.id)}
                                    className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 transition hover:border-red-300 hover:text-red-700"
                                  >
                                    {copiedId === card.id ? (
                                      <>
                                        <Check className="h-3 w-3 text-emerald-600" />
                                        تم النسخ
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="h-3 w-3" />
                                        نسخ
                                      </>
                                    )}
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    payCard(card.id);
                                    setExpandedId(null);
                                  }}
                                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 transition hover:border-red-400 hover:bg-red-50"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  تم الدفع
                                </button>
                              </div>
                            </div>
                          </div>
                        </>
                      ) : null}
                      </>
                      ) : null}

                      {/* Toggle: collapse/expand the whole card. Always visible at the very bottom. */}
                      <button
                        type="button"
                        onClick={() => toggleCardOpen(card.id)}
                        aria-expanded={isOpen}
                        className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-600 transition hover:border-brand-light hover:bg-gray-50 hover:text-brand-dark"
                      >
                        {isOpen ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" />
                            إخفاء التفاصيل
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" />
                            عرض التفاصيل
                          </>
                        )}
                      </button>
                    </article>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      ) : null}
    </WalletCtx.Provider>
  );
}
