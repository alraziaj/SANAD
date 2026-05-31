"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getDevBalanceState,
  getDevBalanceVersion,
  saveDevBalanceState,
} from "@/backend/actions/dev-balance-actions";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  FileText,
  LogOut,
  Menu,
  Plus,
  Settings as SettingsIcon,
  Wallet,
} from "lucide-react";

const DEV_USERNAME = "MuhannadxAhmed";
const DEV_PASSWORD = "Adminadmin1234";
const SESSION_KEY = "dev_balance_session";
const MONTHCARDS_KEY = "dev_balance_monthcards_v2";
const META_KEY = "dev_balance_meta_v2";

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
  /** Per-term paid state. Replaces the old card-wide monthlyPaid bulk flag —
   *  legacy data is migrated on load (monthlyPaid:true → every term paid:true). */
  paid: boolean;
  /** Pre-discount price. When set and greater than `price`, the UI shows the
   *  strike-through original next to the discounted amount. */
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
  month: string; // YYYY-MM
  monthlyAmount: number;
  monthlyDescription: string;
  monthlyPaid: boolean;
  approved: boolean; // when true, card is visible in the client wallet panel
  terms: MonthTerm[];
  yearly: YearlyItem[]; // optional annual fees (domains, hosting, SSL, etc.)
  oneTime: OneTimeItem[]; // optional one-off charges (setup fees, custom work)
  features: MonthFeature[];
};

const CLIENT_NAME = "ALTAMAYOZLINE";
const PROJECT_NAME = "Logistics website";

type Meta = {
  currency: string;
  hourlyRate: number;
  defaultMonthlyFee: number;
  clientBalance: number;
  /** When true, the client wallet panel mirrors the green top-up bar.
   *  Defaults to false so a fresh top-up isn't surfaced to the client until
   *  the dev approves it. */
  balanceApproved: boolean;
};

const DEFAULT_META: Meta = {
  currency: "SAR",
  hourlyRate: 100,
  defaultMonthlyFee: 500,
  clientBalance: 0,
  balanceApproved: false,
};

type DevView = "balance" | "invoice" | "settings";

function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function currentMonth() {
  return new Date().toISOString().slice(0, 7);
}

function nextMonth(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  // new Date(y, m, 1) → m here is 0-indexed, so passing the 1-indexed month yields the *next* month.
  const d = new Date(Date.UTC(y, m, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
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

function loadJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

/** Migrate any cards-shaped value (server JSON or legacy localStorage) into the
 *  current MonthCard shape: ensures approved/yearly/oneTime defaults and back-fills
 *  per-term `paid` from the now-legacy card-wide `monthlyPaid`. */
function migrateCards(input: unknown): MonthCard[] {
  if (!Array.isArray(input)) return [];
  return (input as MonthCard[]).map((c) => {
    const approved = c.approved ?? true;
    const yearly: YearlyItem[] = Array.isArray(c.yearly) ? c.yearly : [];
    const oneTime: OneTimeItem[] = Array.isArray(c.oneTime) ? c.oneTime : [];
    const hasTerms = Array.isArray(c.terms) && c.terms.length > 0;
    const migrateTerm = (t: MonthTerm): MonthTerm => ({
      ...t,
      paid: typeof t.paid === "boolean" ? t.paid : !!c.monthlyPaid,
    });
    if (hasTerms) {
      return {
        ...c,
        approved,
        yearly,
        oneTime,
        terms: c.terms.map(migrateTerm),
      };
    }
    const legacyAmount = Number(c.monthlyAmount) || 0;
    const terms: MonthTerm[] =
      legacyAmount > 0
        ? [
            {
              id: uid(),
              title: c.monthlyDescription || "Monthly subscription",
              price: legacyAmount,
              paid: !!c.monthlyPaid,
            },
          ]
        : [];
    return { ...c, terms, approved, yearly, oneTime };
  });
}

function loadMonthCardsFromLocalStorage(): MonthCard[] {
  return migrateCards(loadJson<unknown>(MONTHCARDS_KEY, []));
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

function termsTotal(card: MonthCard) {
  return (card.terms ?? []).reduce((s, t) => s + (Number(t.price) || 0), 0);
}

function yearlyTotal(card: MonthCard) {
  return (card.yearly ?? []).reduce((s, y) => s + (Number(y.price) || 0), 0);
}

function oneTimeTotal(card: MonthCard) {
  return (card.oneTime ?? []).reduce((s, o) => s + (Number(o.price) || 0), 0);
}

function cardTotal(card: MonthCard, rate: number) {
  const featuresTotal = card.features.reduce((s, f) => s + f.hours * rate, 0);
  const featuresUnpaid = card.features
    .filter((f) => !f.paid)
    .reduce((s, f) => s + f.hours * rate, 0);
  const monthlyTotal = termsTotal(card);
  const monthlyUnpaid = (card.terms ?? [])
    .filter((t) => !t.paid)
    .reduce((s, t) => s + (Number(t.price) || 0), 0);
  const yearlyT = yearlyTotal(card);
  const yearlyUnpaid = (card.yearly ?? [])
    .filter((y) => !y.paid)
    .reduce((s, y) => s + (Number(y.price) || 0), 0);
  const oneTimeT = oneTimeTotal(card);
  const oneTimeUnpaid = (card.oneTime ?? [])
    .filter((o) => !o.paid)
    .reduce((s, o) => s + (Number(o.price) || 0), 0);
  const total = featuresTotal + monthlyTotal + yearlyT + oneTimeT;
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
    fullyPaid,
    monthlyFullyPaid,
    monthlyTotal,
    yearlyTotal: yearlyT,
    oneTimeTotal: oneTimeT,
  };
}

/* ============================ Entry ==================================== */

export function DevClient() {
  const [authed, setAuthed] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const ok = window.sessionStorage.getItem(SESSION_KEY) === "1";
      setAuthed(ok);
      setHydrated(true);
    }
  }, []);

  function handleLogout() {
    window.sessionStorage.removeItem(SESSION_KEY);
    setAuthed(false);
  }

  if (!hydrated) return <div className="min-h-screen bg-gray-50" />;
  if (!authed) return <LoginScreen onSuccess={() => setAuthed(true)} />;
  return <DashboardShell onLogout={handleLogout} />;
}

/* ============================ Login ==================================== */

function LoginScreen({ onSuccess }: { onSuccess: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    setTimeout(() => {
      if (username === DEV_USERNAME && password === DEV_PASSWORD) {
        window.sessionStorage.setItem(SESSION_KEY, "1");
        onSuccess();
      } else {
        setError("Invalid username or password");
        setLoading(false);
      }
    }, 150);
  }

  return (
    <div
      className="relative flex min-h-screen flex-1 items-center justify-center bg-gradient-to-br from-[#f5f5f5] to-white px-4 py-16"
      dir="ltr"
    >
      <div className="w-full max-w-md rounded-2xl border border-gray-200/80 bg-white p-8 shadow-xl">
        <h1 className="mb-6 text-center text-2xl font-bold text-brand-dark">
          Dev Balance
        </h1>
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label htmlFor="dev-username" className="mb-1 block text-sm font-medium text-gray-700">
              Username
            </label>
            <input
              id="dev-username"
              name="username"
              type="text"
              autoComplete="username"
              required
              dir="ltr"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
            />
          </div>
          <div>
            <label htmlFor="dev-password" className="mb-1 block text-sm font-medium text-gray-700">
              Password
            </label>
            <input
              id="dev-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
            />
          </div>
          {error ? <p className="text-center text-sm text-red-600">{error}</p> : null}
          <button
            type="submit"
            disabled={loading}
            className="btn-crystal-pill btn-crystal-pill--blue w-full py-3 font-semibold disabled:opacity-60"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className="mt-6 text-center text-xs text-gray-500">
          Private developer access — credentials are required.
        </p>
      </div>
    </div>
  );
}

/* ============================ Shell ==================================== */

const DEV_NAV: { id: DevView; label: string; icon: typeof Wallet }[] = [
  { id: "balance", label: "Balance", icon: Wallet },
  { id: "invoice", label: "Invoice preview", icon: FileText },
];

function DashboardShell({ onLogout }: { onLogout: () => void }) {
  const [view, setView] = useState<DevView>("balance");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const [cards, setCards] = useState<MonthCard[]>([]);
  const [meta, setMeta] = useState<Meta>(DEFAULT_META);

  /* Sync with the server-side singleton so two devs see each other's edits.
   * - Initial fetch hydrates from DB; if the row is empty, push any local-storage
   *   legacy state up so we don't lose existing data on first server boot.
   * - Every state change is debounced and PUT back as a full snapshot
   *   (last-write-wins — fine for two trusted devs).
   * - A 5s polling loop pulls remote changes; we skip the pull while a local
   *   save is pending to avoid clobbering an in-flight edit. */
  const versionRef = useRef<number>(-1);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSyncedRef = useRef<{ cards: MonthCard[]; meta: Meta } | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const applyServerSnapshot = useCallback(
    (rawCards: unknown, rawMeta: unknown, version: number) => {
      const migrated = migrateCards(rawCards);
      const m: Meta = {
        ...DEFAULT_META,
        ...(rawMeta && typeof rawMeta === "object" ? (rawMeta as Partial<Meta>) : {}),
      };
      lastSyncedRef.current = { cards: migrated, meta: m };
      versionRef.current = version;
      setCards(migrated);
      setMeta(m);
    },
    [],
  );

  // Initial fetch (+ first-run migration from localStorage to server).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await getDevBalanceState();
      if (cancelled) return;
      if (r.success) {
        const cardsArr = Array.isArray(r.data.cards) ? r.data.cards : [];
        const metaObj =
          r.data.meta && typeof r.data.meta === "object"
            ? (r.data.meta as Partial<Meta>)
            : {};
        const serverIsEmpty =
          cardsArr.length === 0 && Object.keys(metaObj).length === 0;
        if (serverIsEmpty) {
          const legacyCards = loadMonthCardsFromLocalStorage();
          const legacyMetaRaw = loadJson<Partial<Meta>>(META_KEY, {});
          const hasLegacy =
            legacyCards.length > 0 || Object.keys(legacyMetaRaw).length > 0;
          if (hasLegacy) {
            const legacyMeta: Meta = { ...DEFAULT_META, ...legacyMetaRaw };
            const save = await saveDevBalanceState({
              cards: legacyCards,
              meta: legacyMeta,
            });
            if (!cancelled) {
              if (save.success) {
                applyServerSnapshot(legacyCards, legacyMeta, save.data.version);
              } else {
                applyServerSnapshot(cardsArr, metaObj, r.data.version);
              }
            }
          } else {
            applyServerSnapshot(cardsArr, metaObj, r.data.version);
          }
        } else {
          applyServerSnapshot(cardsArr, metaObj, r.data.version);
        }
      }
      if (!cancelled) setHydrated(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [applyServerSnapshot]);

  // Save on change (debounced 300ms), skipping pure re-renders of server data.
  useEffect(() => {
    if (!hydrated) return;
    const last = lastSyncedRef.current;
    if (last && last.cards === cards && last.meta === meta) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      const r = await saveDevBalanceState({ cards, meta });
      if (r.success) {
        versionRef.current = r.data.version;
        lastSyncedRef.current = { cards, meta };
      }
      saveTimerRef.current = null;
    }, 300);
  }, [cards, meta, hydrated]);

  // Poll every 5s for remote edits made by other devs.
  useEffect(() => {
    if (!hydrated) return;
    const id = setInterval(async () => {
      if (saveTimerRef.current) return;
      const v = await getDevBalanceVersion();
      if (!v.success) return;
      if (v.data.version > versionRef.current) {
        const full = await getDevBalanceState();
        if (!full.success) return;
        applyServerSnapshot(full.data.cards, full.data.meta, full.data.version);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [hydrated, applyServerSnapshot]);

  function exportJson() {
    const blob = new Blob([JSON.stringify({ meta, cards }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dev-balance-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="relative flex min-h-screen bg-brand-dark" dir="ltr" lang="en">
      {/* Desktop sidebar */}
      <aside
        className={`hidden h-screen flex-col border-e border-gray-200 bg-brand-dark text-white transition-[width,opacity] duration-200 ease-out md:fixed md:inset-y-0 md:start-0 md:flex ${
          sidebarOpen ? "w-60 opacity-100" : "w-0 overflow-hidden border-0 opacity-0"
        }`}
        aria-hidden={!sidebarOpen}
      >
        <div className="relative border-b border-white/10 px-3 py-4">
          <div className="relative mx-auto flex w-full items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-b from-white/10 via-white/[0.06] to-white/[0.03] px-4 py-3 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.55)] ring-1 ring-white/10 backdrop-blur-sm">
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent"
            />
            <div className="flex flex-col items-center">
              <span className="text-xs font-medium uppercase tracking-widest text-white/60">
                Developer
              </span>
              <span className="text-lg font-bold text-white">Dev Balance</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="absolute end-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-md text-white/70 hover:bg-white/10 hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-3">
          {DEV_NAV.map(({ id, label, icon: Icon }) => {
            const active = view === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setView(id)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-start text-sm font-medium transition-colors ${
                  active
                    ? "bg-brand-light text-white"
                    : "text-white/85 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-5 w-5 shrink-0 opacity-90" aria-hidden />
                {label}
              </button>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-3">
          <p className="mb-2 truncate px-1 text-xs text-white/60">{DEV_USERNAME}</p>
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-white/90 transition-colors hover:bg-white/10"
          >
            <LogOut className="h-5 w-5 shrink-0" aria-hidden />
            Sign out
          </button>
        </div>
      </aside>

      {/* Floating open-sidebar button (desktop, when collapsed) */}
      {!sidebarOpen ? (
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          aria-label="Open sidebar"
          title="Open sidebar"
          className="fixed start-3 top-3 z-40 hidden h-9 w-9 items-center justify-center rounded-lg border border-gray-300 bg-white text-brand-dark shadow-md hover:border-brand-light hover:bg-gray-50 md:inline-flex"
        >
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
      ) : null}

      {/* Main */}
      <main
        className={`min-h-screen min-w-0 flex-1 bg-gray-50 p-3 transition-[padding,margin] duration-200 sm:p-6 md:my-3 md:p-8 md:rounded-l-3xl md:shadow-[inset_1px_0_0_rgba(255,255,255,0.05)] ${
          sidebarOpen ? "md:ms-[15rem] md:ps-8" : "md:ms-12 md:ps-16"
        }`}
      >
        {/* Mobile top bar */}
        <div className="h-[calc(4rem+env(safe-area-inset-top))] md:hidden" aria-hidden />
        <div className="fixed start-0 end-0 top-0 z-30 border-b border-white/10 bg-brand-light px-3 pt-[env(safe-area-inset-top)] backdrop-blur md:hidden">
          <div className="flex h-16 items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              className="inline-flex size-11 items-center justify-center rounded-xl bg-white/10 text-white shadow-sm ring-1 ring-white/15 hover:bg-white/15"
            >
              <Menu className="h-5 w-5" aria-hidden />
            </button>
            <span className="text-base font-bold text-white">Dev Balance</span>
            <span className="size-11" aria-hidden />
          </div>
        </div>

        <div className="mx-auto min-w-0 max-w-6xl text-gray-900">
          {view === "balance" ? (
            <BalanceView
              cards={cards}
              meta={meta}
              setCards={setCards}
              setMeta={setMeta}
              onOpenSettings={() => setView("settings")}
              onExport={exportJson}
            />
          ) : null}
          {view === "invoice" ? <InvoiceView cards={cards} meta={meta} /> : null}
          {view === "settings" ? (
            <SettingsView
              meta={meta}
              setMeta={setMeta}
              onClose={() => setView("balance")}
            />
          ) : null}
        </div>
      </main>

      {/* Mobile nav drawer */}
      {mobileNavOpen ? (
        <div className="fixed inset-0 z-[2147483630] md:hidden" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-slate-950/55"
            style={{ backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)" }}
            onClick={() => setMobileNavOpen(false)}
            aria-hidden
          />
          <div className="absolute inset-0 overflow-y-auto bg-brand-dark text-white">
            <div className="border-b border-white/10 px-4 py-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-white/90">Menu</p>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close"
                  className="inline-flex size-10 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
                >
                  ×
                </button>
              </div>
              <p className="mt-2 truncate text-xs text-white/60">{DEV_USERNAME}</p>
            </div>
            <nav className="p-4">
              <div className="grid grid-cols-2 gap-3">
                {DEV_NAV.map(({ id, label, icon: Icon }) => {
                  const active = view === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setView(id);
                        setMobileNavOpen(false);
                      }}
                      className={`flex aspect-square flex-col items-center justify-center gap-2 rounded-2xl border p-4 text-center transition-colors ${
                        active
                          ? "border-white/20 bg-white/15 text-white"
                          : "border-white/10 bg-white/10 text-white/90 hover:bg-white/15 hover:text-white"
                      }`}
                    >
                      <span
                        className={`inline-flex size-12 items-center justify-center rounded-2xl ${
                          active ? "bg-brand-orange text-brand-dark" : "bg-white/10 text-white"
                        }`}
                        aria-hidden
                      >
                        <Icon className="h-6 w-6" />
                      </span>
                      <span className="text-sm font-semibold">{label}</span>
                    </button>
                  );
                })}
              </div>
            </nav>
            <div className="border-t border-white/10 p-4">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  onLogout();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/10 px-4 py-3 text-sm font-semibold text-white/90 hover:bg-white/15 hover:text-white"
              >
                <LogOut className="h-5 w-5 shrink-0" aria-hidden />
                Sign out
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ============================ Balance ================================== */

function BalanceView({
  cards,
  meta,
  setCards,
  setMeta,
  onOpenSettings,
  onExport,
}: {
  cards: MonthCard[];
  meta: Meta;
  setCards: React.Dispatch<React.SetStateAction<MonthCard[]>>;
  setMeta: React.Dispatch<React.SetStateAction<Meta>>;
  onOpenSettings: () => void;
  onExport: () => void;
}) {
  const totals = useMemo(() => {
    let total = 0;
    let unpaid = 0;
    let hours = 0;
    cards.forEach((c) => {
      const t = cardTotal(c, meta.hourlyRate);
      total += t.total;
      unpaid += t.unpaid;
      hours += t.hours;
    });
    return { total, unpaid, paid: total - unpaid, hours };
  }, [cards, meta.hourlyRate]);

  /** Apply a signed delta to client balance. Used by per-item paid toggles:
   *  ticking deducts (`-price`), unticking refunds (`+price`). Balance may go
   *  negative — that's accurate (the client owes more than they've topped up). */
  const adjustBalance = (delta: number) => {
    if (!Number.isFinite(delta) || delta === 0) return;
    setMeta((prev) => ({ ...prev, clientBalance: prev.clientBalance + delta }));
  };

  function addCard() {
    const used = new Set(cards.map((c) => c.month));
    let month = currentMonth();
    while (used.has(month)) {
      month = nextMonth(month);
    }
    const previous = cards[0];
    const inheritedTerms: MonthTerm[] =
      previous && Array.isArray(previous.terms) && previous.terms.length > 0
        ? previous.terms.map((t) => ({
            id: uid(),
            title: t.title,
            price: Number(t.price) || 0,
            paid: false,
          }))
        : meta.defaultMonthlyFee > 0
          ? [
              {
                id: uid(),
                title: "Monthly subscription",
                price: meta.defaultMonthlyFee,
                paid: false,
              },
            ]
          : [];
    const monthlyAmount = inheritedTerms.reduce(
      (s, t) => s + (Number(t.price) || 0),
      0,
    );
    setCards((prev) => [
      {
        id: uid(),
        month,
        monthlyAmount,
        monthlyDescription: "Monthly subscription",
        monthlyPaid: false,
        approved: false,
        terms: inheritedTerms,
        yearly: [],
        oneTime: [],
        features: [],
      },
      ...prev,
    ]);
  }

  function updateCard(id: string, patch: Partial<MonthCard>) {
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }

  function deleteCard(id: string) {
    if (!window.confirm("Delete this month card?")) return;
    setCards((prev) => prev.filter((c) => c.id !== id));
  }

  return (
    <div>
      {/* Status bar */}
      <div className="mb-6 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-brand-dark">Balance</h1>
          <p className="truncate text-sm text-gray-500">
            {PROJECT_NAME} • {CLIENT_NAME}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenSettings}
            title="Settings"
            aria-label="Settings"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 shadow-sm transition hover:border-brand-light hover:text-brand-dark"
          >
            <SettingsIcon className="h-4 w-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={onExport}
            title="Export JSON"
            aria-label="Export JSON"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 shadow-sm transition hover:border-brand-light hover:text-brand-dark"
          >
            <Download className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>

      {/* Client balance bar */}
      <div className="mb-6 overflow-hidden rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-medium uppercase tracking-widest text-emerald-700">
                Client balance
              </p>
              <button
                type="button"
                onClick={() =>
                  setMeta((m) => ({ ...m, balanceApproved: !m.balanceApproved }))
                }
                aria-pressed={meta.balanceApproved}
                title={
                  meta.balanceApproved
                    ? "Hide top-up bar from the client wallet"
                    : "Approve the top-up bar to show on the client wallet"
                }
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide transition ${
                  meta.balanceApproved
                    ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
                    : "bg-amber-50 text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"
                }`}
              >
                {meta.balanceApproved ? (
                  <>
                    <Eye className="h-3 w-3" aria-hidden />
                    Top-up on wallet
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3 w-3" aria-hidden />
                    Approve top-up
                  </>
                )}
              </button>
            </div>
            <p className="mt-1 text-3xl font-bold tabular-nums text-emerald-600 sm:text-4xl md:text-5xl">
              {formatMoney(meta.clientBalance, meta.currency)}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {totals.hours.toFixed(1)} h logged across {cards.length}{" "}
              {cards.length === 1 ? "month" : "months"}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3 text-right sm:flex sm:gap-6">
            <Stat label="Billed" value={formatMoney(totals.total, meta.currency)} />
            <Stat label="Paid" value={formatMoney(totals.paid, meta.currency)} positive />
            <Stat
              label="Owed"
              value={formatMoney(totals.unpaid, meta.currency)}
              negative={totals.unpaid > 0}
            />
          </div>
        </div>

        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-emerald-50">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 via-emerald-400 to-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.45)] transition-[width] duration-500"
            style={{
              width: `${meta.clientBalance > 0 ? 100 : 0}%`,
            }}
          />
        </div>
      </div>

      {/* Add month card */}
      <div className="mb-4">
        <button
          onClick={addCard}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand-dark px-4 py-2.5 text-sm font-semibold text-white shadow-md transition hover:bg-brand-accent"
        >
          <Plus className="h-4 w-4" aria-hidden />
          Add month
        </button>
      </div>

      {cards.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-12 text-center text-gray-500">
          <p className="text-lg">No months yet.</p>
          <p className="mt-1 text-sm">
            Click “Add month” to create a card for this month.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:gap-5 lg:grid-cols-2">
          {cards.map((c) => (
            <MonthCardView
              key={c.id}
              card={c}
              hourlyRate={meta.hourlyRate}
              currency={meta.currency}
              adjustBalance={adjustBalance}
              onChange={(patch) => updateCard(c.id, patch)}
              onDelete={() => deleteCard(c.id)}
            />
          ))}
        </div>
      )}

    </div>
  );
}

/* ============================ Month card =============================== */

function MonthCardView({
  card,
  hourlyRate,
  currency,
  adjustBalance,
  onChange,
  onDelete,
}: {
  card: MonthCard;
  hourlyRate: number;
  currency: string;
  adjustBalance: (delta: number) => void;
  onChange: (patch: Partial<MonthCard>) => void;
  onDelete: () => void;
}) {
  const t = cardTotal(card, hourlyRate);
  /* Local per-card collapse state. Mirrors the wallet panel's show/hide
   * details affordance. Sections (monthly / yearly / one-time / features)
   * are hidden when collapsed; the header and the total footer stay visible. */
  const [collapsed, setCollapsed] = useState(false);

  function addFeature() {
    onChange({
      features: [
        ...card.features,
        { id: uid(), title: "New feature", description: "", hours: 1, paid: false },
      ],
    });
  }

  function updateFeature(fid: string, patch: Partial<MonthFeature>) {
    onChange({
      features: card.features.map((f) => (f.id === fid ? { ...f, ...patch } : f)),
    });
  }

  /** Toggle paid for any item and adjust the client balance:
   *  ticking deducts the price, unticking refunds it. */
  function setTermPaid(tid: string, next: boolean) {
    const term = card.terms.find((x) => x.id === tid);
    if (!term || term.paid === next) return;
    adjustBalance(next ? -(Number(term.price) || 0) : Number(term.price) || 0);
    updateTerm(tid, { paid: next });
  }
  function setYearlyPaid(yid: string, next: boolean) {
    const y = (card.yearly ?? []).find((x) => x.id === yid);
    if (!y || y.paid === next) return;
    adjustBalance(next ? -(Number(y.price) || 0) : Number(y.price) || 0);
    updateYearly(yid, { paid: next });
  }
  function setOneTimePaid(oid: string, next: boolean) {
    const o = (card.oneTime ?? []).find((x) => x.id === oid);
    if (!o || o.paid === next) return;
    adjustBalance(next ? -(Number(o.price) || 0) : Number(o.price) || 0);
    updateOneTime(oid, { paid: next });
  }
  function setFeaturePaid(fid: string, next: boolean) {
    const f = card.features.find((x) => x.id === fid);
    if (!f || f.paid === next) return;
    const price = (Number(f.hours) || 0) * hourlyRate;
    adjustBalance(next ? -price : price);
    updateFeature(fid, { paid: next });
  }
  /** Bulk toggle all monthly terms paid/unpaid; deducts/refunds for each that flips. */
  function setAllMonthlyPaid(next: boolean) {
    let delta = 0;
    for (const term of card.terms ?? []) {
      if (term.paid === next) continue;
      const price = Number(term.price) || 0;
      delta += next ? -price : price;
    }
    if (delta !== 0) adjustBalance(delta);
    onChange({
      monthlyPaid: next,
      terms: (card.terms ?? []).map((t) => ({ ...t, paid: next })),
    });
  }

  function deleteFeature(fid: string) {
    onChange({ features: card.features.filter((f) => f.id !== fid) });
  }

  function addTerm() {
    onChange({
      terms: [
        ...(card.terms ?? []),
        { id: uid(), title: "", price: 0, paid: false },
      ],
    });
  }

  function updateTerm(tid: string, patch: Partial<MonthTerm>) {
    onChange({
      terms: (card.terms ?? []).map((t) => (t.id === tid ? { ...t, ...patch } : t)),
    });
  }

  function deleteTerm(tid: string) {
    onChange({ terms: (card.terms ?? []).filter((t) => t.id !== tid) });
  }

  function addYearly() {
    onChange({
      yearly: [
        ...(card.yearly ?? []),
        { id: uid(), title: "", price: 0, paid: false },
      ],
    });
  }

  function updateYearly(yid: string, patch: Partial<YearlyItem>) {
    onChange({
      yearly: (card.yearly ?? []).map((y) =>
        y.id === yid ? { ...y, ...patch } : y,
      ),
    });
  }

  function deleteYearly(yid: string) {
    onChange({ yearly: (card.yearly ?? []).filter((y) => y.id !== yid) });
  }

  function addOneTime() {
    onChange({
      oneTime: [
        ...(card.oneTime ?? []),
        { id: uid(), title: "", price: 0, paid: false },
      ],
    });
  }

  function updateOneTime(oid: string, patch: Partial<OneTimeItem>) {
    onChange({
      oneTime: (card.oneTime ?? []).map((o) =>
        o.id === oid ? { ...o, ...patch } : o,
      ),
    });
  }

  function deleteOneTime(oid: string) {
    onChange({ oneTime: (card.oneTime ?? []).filter((o) => o.id !== oid) });
  }

  return (
    <div
      className={`group relative rounded-2xl border bg-white p-2.5 shadow-sm transition-all duration-200 ease-out hover:-translate-y-1 hover:shadow-xl sm:p-5 ${
        t.fullyPaid
          ? "border-emerald-300 hover:border-emerald-500 hover:shadow-emerald-200/50"
          : "border-gray-200 hover:border-brand-light hover:shadow-brand-light/20"
      }`}
    >
      {/* Card header: month + delete */}
      <div className="mb-2 flex items-start justify-between gap-2 sm:mb-4 sm:gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <CalendarDays className="h-4 w-4 text-brand-dark sm:h-5 sm:w-5" aria-hidden />
            <h3 className="truncate text-base font-bold text-brand-dark sm:text-lg">
              {monthLabel(card.month)}
            </h3>
            {t.fullyPaid ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 sm:text-xs">
                <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
                Paid
              </span>
            ) : null}
          </div>
          <input
            type="month"
            value={card.month}
            onChange={(e) => onChange({ month: e.target.value })}
            className="mt-1 rounded-md border border-gray-200 bg-white px-2 py-0.5 text-xs text-gray-600 outline-none focus:border-brand-light focus:ring-2 focus:ring-brand-light/30 sm:mt-2 sm:py-1"
          />
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-expanded={!collapsed}
            title={collapsed ? "Show details" : "Hide details"}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-500 transition hover:border-brand-light hover:text-brand-dark"
          >
            {collapsed ? (
              <ChevronDown className="h-4 w-4" aria-hidden />
            ) : (
              <ChevronUp className="h-4 w-4" aria-hidden />
            )}
          </button>
          <button
            type="button"
            onClick={() => onChange({ approved: !card.approved })}
            aria-pressed={card.approved}
            title={
              card.approved
                ? "Hide from client wallet"
                : "Approve to show on client wallet"
            }
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide transition ${
              card.approved
                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
                : "bg-amber-50 text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"
            }`}
          >
            {card.approved ? (
              <>
                <Eye className="h-3 w-3" aria-hidden />
                On client wallet
              </>
            ) : (
              <>
                <EyeOff className="h-3 w-3" aria-hidden />
                Approve for wallet
              </>
            )}
          </button>
          <button
            onClick={onDelete}
            className="rounded-md p-1 text-gray-400 transition hover:bg-red-50 hover:text-red-600 sm:opacity-0 sm:group-hover:opacity-100"
            aria-label="Delete month"
            title="Delete month"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Monthly payment row */}
      {!collapsed ? (
        <>
      <div className="mb-2 rounded-xl border border-emerald-100 bg-emerald-50/40 p-3.5 sm:mb-4 sm:p-4">
        <div className="mb-2.5 flex items-center justify-between sm:mb-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
            Monthly payment
          </p>
          <PaidToggle
            paid={t.monthlyFullyPaid}
            onChange={setAllMonthlyPaid}
          />
        </div>
        {(card.terms ?? []).length === 0 ? (
          <p className="mb-2.5 rounded-md border border-dashed border-emerald-200 bg-white px-3 py-2 text-center text-xs text-gray-400">
            No terms yet.
          </p>
        ) : (
          <ul className="mb-2.5 space-y-1.5">
            {card.terms.map((term) => (
              <li
                key={term.id}
                className="rounded-md border border-emerald-100/60 bg-white/60 px-2 py-1.5"
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={term.paid}
                    onClick={() => setTermPaid(term.id, !term.paid)}
                    title={term.paid ? "Mark unpaid" : "Mark paid"}
                    className="shrink-0"
                  >
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-md border transition-all ${
                        term.paid
                          ? "border-emerald-500 bg-emerald-500 text-white shadow-[0_0_0_3px_rgba(16,185,129,0.15)]"
                          : "border-gray-300 bg-white text-transparent hover:border-emerald-400"
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
                    </span>
                  </button>
                  <input
                    value={term.title}
                    onChange={(e) => updateTerm(term.id, { title: e.target.value })}
                    placeholder="Term"
                    className="min-w-0 flex-1 rounded-md border border-gray-200 bg-white px-2 py-1.5 text-sm text-gray-700 outline-none focus:border-brand-light focus:ring-2 focus:ring-brand-light/30"
                  />
                  <button
                    type="button"
                    onClick={() => deleteTerm(term.id)}
                    aria-label="Delete term"
                    title="Delete term"
                    className="shrink-0 rounded-md p-1 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                  >
                    ✕
                  </button>
                </div>
                <div className="mt-1.5 flex items-center justify-end gap-2 ps-7">
                  <input
                    type="number"
                    inputMode="decimal"
                    dir="ltr"
                    lang="en"
                    value={term.originalPrice ?? ""}
                    step="any"
                    min={0}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const v = e.target.value;
                      updateTerm(term.id, {
                        originalPrice: v === "" ? undefined : Number(v) || 0,
                      });
                    }}
                    placeholder="Was"
                    title="Original price (before discount). Leave empty for no discount."
                    className="w-20 rounded-md border border-dashed border-gray-300 bg-white px-2 py-1 text-right text-xs tabular-nums text-gray-500 outline-none focus:border-brand-light focus:ring-2 focus:ring-brand-light/30"
                  />
                  <input
                    type="number"
                    inputMode="decimal"
                    dir="ltr"
                    lang="en"
                    value={term.price}
                    step="any"
                    min={0}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => updateTerm(term.id, { price: Number(e.target.value) || 0 })}
                    placeholder="0"
                    className="w-24 rounded-md border border-gray-300 bg-white px-2 py-1 text-right text-sm tabular-nums text-gray-900 outline-none focus:border-brand-light focus:ring-2 focus:ring-brand-light/30"
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          onClick={addTerm}
          className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-white px-2 py-1 text-xs text-emerald-700 transition hover:border-emerald-400 hover:text-emerald-800"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
          Add term
        </button>
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-emerald-100 pt-2.5">
          <p className="text-xs font-medium uppercase tracking-wide text-emerald-700">
            Monthly total
          </p>
          <p
            className={`text-base font-bold tabular-nums ${
              t.monthlyFullyPaid ? "text-gray-400 line-through" : "text-emerald-600"
            }`}
          >
            {formatMoney(termsTotal(card), currency)}
          </p>
        </div>
      </div>

      {/* Yearly payments row (optional) */}
      <div className="mb-2 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5 sm:mb-4 sm:p-4">
        <div className="mb-2.5 flex items-center justify-between sm:mb-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
            Yearly payments
            <span className="ms-1 text-[10px] font-normal lowercase text-indigo-500">
              (optional)
            </span>
          </p>
          <button
            type="button"
            onClick={addYearly}
            className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-white px-2 py-1 text-xs text-indigo-700 transition hover:border-indigo-400 hover:text-indigo-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add yearly
          </button>
        </div>
        {(card.yearly ?? []).length === 0 ? (
          <p className="rounded-md border border-dashed border-indigo-200 bg-white px-3 py-2 text-center text-xs text-gray-400">
            No yearly items.
          </p>
        ) : (
          <>
            <ul className="mb-2.5 space-y-1.5">
              {card.yearly.map((y) => (
                <li
                  key={y.id}
                  className="rounded-md border border-indigo-100/60 bg-white/60 px-2 py-1.5"
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={y.paid}
                      onClick={() => setYearlyPaid(y.id, !y.paid)}
                      title={y.paid ? "Mark unpaid" : "Mark paid"}
                      className="shrink-0"
                    >
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center rounded-md border transition-all ${
                          y.paid
                            ? "border-indigo-500 bg-indigo-500 text-white shadow-[0_0_0_3px_rgba(99,102,241,0.15)]"
                            : "border-gray-300 bg-white text-transparent hover:border-indigo-400"
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
                      </span>
                    </button>
                    <input
                      value={y.title}
                      onChange={(e) => updateYearly(y.id, { title: e.target.value })}
                      placeholder="e.g. Domain renewal"
                      className="min-w-0 flex-1 rounded-md border border-gray-200 bg-white px-2 py-1.5 text-sm text-gray-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-300/40"
                    />
                    <button
                      type="button"
                      onClick={() => deleteYearly(y.id)}
                      aria-label="Delete yearly"
                      title="Delete yearly"
                      className="shrink-0 rounded-md p-1 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="mt-1.5 flex items-center justify-end gap-2 ps-7">
                    <input
                      type="number"
                      inputMode="decimal"
                      dir="ltr"
                      lang="en"
                      value={y.originalPrice ?? ""}
                      step="any"
                      min={0}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => {
                        const v = e.target.value;
                        updateYearly(y.id, {
                          originalPrice: v === "" ? undefined : Number(v) || 0,
                        });
                      }}
                      placeholder="Was"
                      title="Original price (before discount). Leave empty for no discount."
                      className="w-20 rounded-md border border-dashed border-indigo-200 bg-white px-2 py-1 text-right text-xs tabular-nums text-gray-500 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-300/40"
                    />
                    <input
                      type="number"
                      inputMode="decimal"
                      dir="ltr"
                      lang="en"
                      value={y.price}
                      step="any"
                      min={0}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) =>
                        updateYearly(y.id, { price: Number(e.target.value) || 0 })
                      }
                      placeholder="0"
                      className="w-24 rounded-md border border-gray-300 bg-white px-2 py-1 text-right text-sm tabular-nums text-gray-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-300/40"
                    />
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-1 flex items-center justify-between gap-3 border-t border-indigo-100 pt-2.5">
              <p className="text-xs font-medium uppercase tracking-wide text-indigo-700">
                Yearly total
              </p>
              <p className="text-base font-bold tabular-nums text-indigo-700">
                {formatMoney(yearlyTotal(card), currency)}
              </p>
            </div>
          </>
        )}
      </div>

      {/* One-time payments row (optional) */}
      <div className="mb-2 rounded-xl border border-rose-100 bg-rose-50/40 p-3.5 sm:mb-4 sm:p-4">
        <div className="mb-2.5 flex items-center justify-between sm:mb-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-rose-700">
            One-time payments
            <span className="ms-1 text-[10px] font-normal lowercase text-rose-500">
              (optional)
            </span>
          </p>
          <button
            type="button"
            onClick={addOneTime}
            className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2 py-1 text-xs text-rose-700 transition hover:border-rose-400 hover:text-rose-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add one-time
          </button>
        </div>
        {(card.oneTime ?? []).length === 0 ? (
          <p className="rounded-md border border-dashed border-rose-200 bg-white px-3 py-2 text-center text-xs text-gray-400">
            No one-time items.
          </p>
        ) : (
          <>
            <ul className="mb-2.5 space-y-1.5">
              {card.oneTime.map((o) => (
                <li
                  key={o.id}
                  className="rounded-md border border-rose-100/60 bg-white/60 px-2 py-1.5"
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={o.paid}
                      onClick={() => setOneTimePaid(o.id, !o.paid)}
                      title={o.paid ? "Mark unpaid" : "Mark paid"}
                      className="shrink-0"
                    >
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center rounded-md border transition-all ${
                          o.paid
                            ? "border-rose-500 bg-rose-500 text-white shadow-[0_0_0_3px_rgba(244,63,94,0.15)]"
                            : "border-gray-300 bg-white text-transparent hover:border-rose-400"
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
                      </span>
                    </button>
                    <input
                      value={o.title}
                      onChange={(e) => updateOneTime(o.id, { title: e.target.value })}
                      placeholder="e.g. Setup fee"
                      className="min-w-0 flex-1 rounded-md border border-gray-200 bg-white px-2 py-1.5 text-sm text-gray-700 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-300/40"
                    />
                    <button
                      type="button"
                      onClick={() => deleteOneTime(o.id)}
                      aria-label="Delete one-time"
                      title="Delete one-time"
                      className="shrink-0 rounded-md p-1 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="mt-1.5 flex items-center justify-end gap-2 ps-7">
                    <input
                      type="number"
                      inputMode="decimal"
                      dir="ltr"
                      lang="en"
                      value={o.originalPrice ?? ""}
                      step="any"
                      min={0}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => {
                        const v = e.target.value;
                        updateOneTime(o.id, {
                          originalPrice: v === "" ? undefined : Number(v) || 0,
                        });
                      }}
                      placeholder="Was"
                      title="Original price (before discount). Leave empty for no discount."
                      className="w-20 rounded-md border border-dashed border-rose-200 bg-white px-2 py-1 text-right text-xs tabular-nums text-gray-500 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-300/40"
                    />
                    <input
                      type="number"
                      inputMode="decimal"
                      dir="ltr"
                      lang="en"
                      value={o.price}
                      step="any"
                      min={0}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) =>
                        updateOneTime(o.id, { price: Number(e.target.value) || 0 })
                      }
                      placeholder="0"
                      className="w-24 rounded-md border border-gray-300 bg-white px-2 py-1 text-right text-sm tabular-nums text-gray-900 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-300/40"
                    />
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-1 flex items-center justify-between gap-3 border-t border-rose-100 pt-2.5">
              <p className="text-xs font-medium uppercase tracking-wide text-rose-700">
                One-time total
              </p>
              <p className="text-base font-bold tabular-nums text-rose-700">
                {formatMoney(oneTimeTotal(card), currency)}
              </p>
            </div>
          </>
        )}
      </div>

      {/* Features list */}
      <div className="mb-2 sm:mb-4">
        <div className="mb-1.5 flex items-center justify-between gap-2 sm:mb-2">
          <p className="truncate text-xs font-semibold uppercase tracking-wide text-gray-500">
            Features ({formatMoney(hourlyRate, currency)}/h)
          </p>
          <button
            onClick={addFeature}
            className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 transition hover:border-brand-light hover:text-brand-dark"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add feature
          </button>
        </div>
        {card.features.length === 0 ? (
          <p className="rounded-md border border-dashed border-gray-200 bg-gray-50 px-3 py-2 text-center text-xs text-gray-400 sm:py-3">
            No features logged for this month.
          </p>
        ) : (
          <ul className="space-y-1.5 sm:space-y-2">
            {card.features.map((f) => (
              <FeatureRow
                key={f.id}
                feature={f}
                hourlyRate={hourlyRate}
                currency={currency}
                onChange={(patch) => updateFeature(f.id, patch)}
                onTogglePaid={() => setFeaturePaid(f.id, !f.paid)}
                onDelete={() => deleteFeature(f.id)}
              />
            ))}
          </ul>
        )}
      </div>
        </>
      ) : null}

      {/* Card footer: total + paid/owed breakdown */}
      <div className="flex items-center justify-between gap-3 border-t border-gray-100 pt-2 sm:pt-4">
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-widest text-gray-500">
            Card total
          </p>
          <p
            className={`text-lg font-bold tabular-nums sm:text-xl ${
              t.fullyPaid ? "text-gray-400 line-through" : "text-emerald-600"
            }`}
          >
            {formatMoney(t.total, currency)}
          </p>
          {!t.fullyPaid ? (
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs">
              {t.paid > 0 ? (
                <span className="text-emerald-700">
                  Paid:{" "}
                  <span className="font-semibold tabular-nums">
                    {formatMoney(t.paid, currency)}
                  </span>
                </span>
              ) : null}
              <span className="text-red-600">
                Owed:{" "}
                <span className="font-semibold tabular-nums">
                  {formatMoney(t.unpaid, currency)}
                </span>
              </span>
            </div>
          ) : null}
        </div>
        {t.fullyPaid ? (
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 sm:gap-2 sm:px-4 sm:py-2 sm:text-sm">
            <Check className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={3} aria-hidden />
            Fully paid
          </span>
        ) : t.paid > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-amber-700 sm:text-xs">
            Partial
          </span>
        ) : null}
      </div>
    </div>
  );
}

function FeatureRow({
  feature,
  hourlyRate,
  currency,
  onChange,
  onTogglePaid,
  onDelete,
}: {
  feature: MonthFeature;
  hourlyRate: number;
  currency: string;
  onChange: (patch: Partial<MonthFeature>) => void;
  onTogglePaid: () => void;
  onDelete: () => void;
}) {
  const subtotal = feature.hours * hourlyRate;
  return (
    <li
      className={`group/row rounded-lg border bg-white px-2.5 py-1.5 transition sm:px-3 sm:py-2.5 ${
        feature.paid ? "border-emerald-100" : "border-gray-200"
      }`}
    >
      {/* Top row: paid toggle + title + delete */}
      <div className="flex items-start gap-2">
        <button
          type="button"
          role="checkbox"
          aria-checked={feature.paid}
          onClick={onTogglePaid}
          className="mt-3 shrink-0"
          title={feature.paid ? "Mark unpaid" : "Mark paid"}
        >
          <span
            className={`inline-flex h-5 w-5 items-center justify-center rounded-md border transition-all ${
              feature.paid
                ? "border-emerald-500 bg-emerald-500 text-white shadow-[0_0_0_3px_rgba(16,185,129,0.15)]"
                : "border-gray-300 bg-white text-transparent hover:border-emerald-400"
            }`}
          >
            <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-medium uppercase tracking-wide text-gray-500">
            Title
          </p>
          <input
            value={feature.title}
            onChange={(e) => onChange({ title: e.target.value })}
            placeholder="Feature title"
            className="w-full bg-transparent text-sm font-semibold text-brand-dark outline-none placeholder:text-gray-300"
          />
        </div>
        <button
          onClick={onDelete}
          className="mt-2 shrink-0 rounded-md p-1 text-gray-400 transition hover:bg-red-50 hover:text-red-600 sm:opacity-0 sm:group-hover/row:opacity-100"
          aria-label="Delete feature"
          title="Delete"
        >
          ✕
        </button>
      </div>

      {/* Second row: hours + amount */}
      <div className="mt-1.5 flex items-center justify-between gap-2 ps-7 sm:mt-2">
        <div className="flex items-center gap-1">
          <input
            type="number"
            inputMode="decimal"
            dir="ltr"
            lang="en"
            value={feature.hours}
            step={0.25}
            min={0}
            onChange={(e) => onChange({ hours: Number(e.target.value) || 0 })}
            className="w-20 rounded-md border border-gray-200 bg-white px-2 py-1 text-right text-sm tabular-nums text-gray-900 outline-none focus:border-brand-light focus:ring-2 focus:ring-brand-light/30"
          />
          <span className="text-xs text-gray-400">h</span>
        </div>
        <p
          className={`text-right text-sm font-semibold tabular-nums ${
            feature.paid ? "text-gray-400 line-through" : "text-emerald-600"
          }`}
        >
          {formatMoney(subtotal, currency)}
        </p>
      </div>

      <input
        value={feature.description}
        onChange={(e) => onChange({ description: e.target.value })}
        placeholder="Notes (optional)"
        className="mt-1 w-full bg-transparent text-xs text-gray-500 outline-none placeholder:text-gray-300 sm:mt-2"
      />
    </li>
  );
}

/* ============================ Invoice ================================== */

function InvoiceView({ cards, meta }: { cards: MonthCard[]; meta: Meta }) {
  const unpaidCards = cards
    .map((c) => ({ card: c, totals: cardTotal(c, meta.hourlyRate) }))
    .filter((x) => !x.totals.fullyPaid);
  const grandTotal = unpaidCards.reduce((s, x) => s + x.totals.unpaid, 0);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-dark">Invoice preview</h1>
          <p className="text-sm text-gray-500">
            Unpaid items for {CLIENT_NAME}.
          </p>
        </div>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-lg bg-brand-dark px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:bg-brand-accent"
        >
          Print
        </button>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-widest text-gray-500">Project</p>
            <p className="text-lg font-semibold text-brand-dark">{PROJECT_NAME}</p>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-widest text-gray-500">Client</p>
            <p className="text-lg font-semibold text-brand-dark">{CLIENT_NAME}</p>
          </div>
        </div>

        {unpaidCards.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-gray-500">
            No unpaid items.
          </div>
        ) : (
          <>
            <div className="space-y-6">
              {unpaidCards.map(({ card, totals }) => (
                <div key={card.id} className="rounded-lg border border-gray-200 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-base font-semibold text-brand-dark">
                      {monthLabel(card.month)}
                    </h3>
                    <p className="text-sm font-semibold tabular-nums text-emerald-600">
                      {formatMoney(totals.unpaid, meta.currency)}
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <tbody className="divide-y divide-gray-100">
                      {(card.terms ?? [])
                        .filter((term) => !term.paid && term.price > 0)
                        .map((term) => (
                          <tr key={term.id}>
                            <td className="py-2 text-gray-700">
                              <span className="font-medium">
                                {term.title || "Monthly term"}
                              </span>
                            </td>
                            <td className="py-2 text-right tabular-nums text-gray-800">
                              <PriceWithDiscount
                                price={term.price}
                                originalPrice={term.originalPrice}
                                currency={meta.currency}
                              />
                            </td>
                          </tr>
                        ))}
                      {(card.yearly ?? [])
                        .filter((y) => !y.paid && (Number(y.price) || 0) > 0)
                        .map((y) => (
                          <tr key={y.id}>
                            <td className="py-2 text-gray-700">
                              <span className="font-medium">
                                {y.title || "Yearly item"}
                              </span>
                              <span className="text-xs text-indigo-600"> — yearly</span>
                            </td>
                            <td className="py-2 text-right tabular-nums text-gray-800">
                              <PriceWithDiscount
                                price={Number(y.price) || 0}
                                originalPrice={y.originalPrice}
                                currency={meta.currency}
                              />
                            </td>
                          </tr>
                        ))}
                      {(card.oneTime ?? [])
                        .filter((o) => !o.paid && (Number(o.price) || 0) > 0)
                        .map((o) => (
                          <tr key={o.id}>
                            <td className="py-2 text-gray-700">
                              <span className="font-medium">
                                {o.title || "One-time item"}
                              </span>
                              <span className="text-xs text-rose-600"> — one-time</span>
                            </td>
                            <td className="py-2 text-right tabular-nums text-gray-800">
                              <PriceWithDiscount
                                price={Number(o.price) || 0}
                                originalPrice={o.originalPrice}
                                currency={meta.currency}
                              />
                            </td>
                          </tr>
                        ))}
                      {card.features
                        .filter((f) => !f.paid)
                        .map((f) => (
                          <tr key={f.id}>
                            <td className="py-2 text-gray-700">
                              <span className="font-medium">{f.title}</span>
                              <span className="text-xs text-gray-500">
                                {" "}
                                — {f.hours}h × {formatMoney(meta.hourlyRate, meta.currency)}
                              </span>
                            </td>
                            <td className="py-2 text-right tabular-nums text-gray-800">
                              {formatMoney(f.hours * meta.hourlyRate, meta.currency)}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-6 flex items-center justify-between border-t border-gray-200 pt-4">
              <p className="text-sm font-semibold uppercase tracking-wide text-gray-600">
                Grand total
              </p>
              <p className="text-2xl font-bold tabular-nums text-emerald-600">
                {formatMoney(grandTotal, meta.currency)}
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ============================ Settings ================================= */

function SettingsView({
  meta,
  setMeta,
  onClose,
}: {
  meta: Meta;
  setMeta: React.Dispatch<React.SetStateAction<Meta>>;
  onClose: () => void;
}) {
  return (
    <div>
      <div className="mb-6 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-dark">Settings</h1>
          <p className="text-sm text-gray-500">
            Defaults used by the balance and invoice views.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close settings"
          title="Close"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 shadow-sm transition hover:border-brand-light hover:bg-gray-50 hover:text-brand-dark"
        >
          ✕
        </button>
      </div>
      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <SettingsFields meta={meta} setMeta={setMeta} />
      </div>
    </div>
  );
}

function SettingsFields({
  meta,
  setMeta,
}: {
  meta: Meta;
  setMeta: React.Dispatch<React.SetStateAction<Meta>>;
}) {
  const [topUp, setTopUp] = useState<string>("");

  function handleTopUp() {
    const n = Number(topUp);
    if (!Number.isFinite(n) || n <= 0) return;
    setMeta((prev) => ({ ...prev, clientBalance: prev.clientBalance + n }));
    setTopUp("");
  }

  return (
    <div className="space-y-5">
      {/* Top up section */}
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
            Top up client balance
          </p>
          <p className="text-xs tabular-nums text-gray-600">
            Current:{" "}
            <span className="font-semibold text-emerald-700">
              {formatMoney(meta.clientBalance, meta.currency)}
            </span>
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="number"
            inputMode="decimal"
            dir="ltr"
            lang="en"
            min={0}
            step={10}
            value={topUp}
            onChange={(e) => setTopUp(e.target.value)}
            placeholder="Amount client paid"
            className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/30"
            onKeyDown={(e) => {
              if (e.key === "Enter") handleTopUp();
            }}
          />
          <button
            type="button"
            onClick={handleTopUp}
            className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!topUp || Number(topUp) <= 0}
          >
            <Plus className="h-4 w-4" aria-hidden />
            Add to balance
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div>
        <p className="mb-1 block text-xs font-medium text-gray-600">Client</p>
        <p className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-semibold text-brand-dark">
          {CLIENT_NAME}
        </p>
      </div>
      <div>
        <p className="mb-1 block text-xs font-medium text-gray-600">Project</p>
        <p className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-semibold text-brand-dark">
          {PROJECT_NAME}
        </p>
      </div>
      <SettingsField
        label="Currency (3-letter code)"
        value={meta.currency}
        onChange={(v) => setMeta({ ...meta, currency: v.toUpperCase() })}
      />
      <SettingsField
        label="Hourly rate"
        value={String(meta.hourlyRate)}
        type="number"
        onChange={(v) => setMeta({ ...meta, hourlyRate: Number(v) || 0 })}
      />
      <SettingsField
        label="Default monthly fee"
        value={String(meta.defaultMonthlyFee)}
        type="number"
        onChange={(v) => setMeta({ ...meta, defaultMonthlyFee: Number(v) || 0 })}
      />
      <SettingsField
        label="Client balance (manual override)"
        value={String(meta.clientBalance)}
        type="number"
        onChange={(v) => setMeta({ ...meta, clientBalance: Number(v) || 0 })}
      />
      </div>
    </div>
  );
}

/* ============================ Atoms ==================================== */

function PriceWithDiscount({
  price,
  originalPrice,
  currency,
}: {
  price: number;
  originalPrice?: number;
  currency: string;
}) {
  const hasDiscount =
    typeof originalPrice === "number" && originalPrice > price;
  if (!hasDiscount) {
    return <span className="tabular-nums">{formatMoney(price, currency)}</span>;
  }
  return (
    <span className="inline-flex items-baseline gap-2 tabular-nums">
      <span className="text-xs text-gray-400 line-through">
        {formatMoney(originalPrice, currency)}
      </span>
      <span className="font-semibold text-emerald-600">
        {formatMoney(price, currency)}
      </span>
    </span>
  );
}

function Stat({
  label,
  value,
  positive,
  negative,
}: {
  label: string;
  value: string;
  positive?: boolean;
  negative?: boolean;
}) {
  return (
    <div>
      <p className="text-[10px] font-medium uppercase tracking-widest text-gray-500">{label}</p>
      <p
        className={`text-sm font-semibold tabular-nums sm:text-lg ${
          positive ? "text-emerald-600" : negative ? "text-red-600" : "text-gray-800"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function SettingsField({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
}) {
  const isNumeric = type === "number";
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-gray-600">{label}</label>
      <input
        type={type}
        {...(isNumeric ? { inputMode: "decimal" as const, dir: "ltr", lang: "en" } : {})}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-brand-light focus:ring-2 focus:ring-brand-light/30"
      />
    </div>
  );
}

function PaidToggle({
  paid,
  onChange,
}: {
  paid: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={paid}
      onClick={() => onChange(!paid)}
      className="group inline-flex items-center gap-2 text-xs font-medium outline-none"
    >
      <span
        className={`inline-flex h-5 w-5 items-center justify-center rounded-md border transition-all ${
          paid
            ? "border-emerald-500 bg-emerald-500 text-white shadow-[0_0_0_3px_rgba(16,185,129,0.15)]"
            : "border-gray-300 bg-white text-transparent group-hover:border-emerald-400"
        }`}
      >
        <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
      </span>
      <span className={paid ? "text-emerald-700" : "text-gray-600"}>
        {paid ? "Paid" : "Unpaid"}
      </span>
    </button>
  );
}
