"use client";

import { updateSettings } from "@/backend/actions/settings-actions";
import type { Vehicle } from "@/generated/prisma/browser";
<<<<<<< HEAD
=======
import { QUOTE_CURRENCY_OPTIONS as CURRENCIES, normalizeQuoteCurrencyCode } from "@/frontend/constants/quote-currencies";
>>>>>>> refs/remotes/origin/main
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { SettingsResetSection } from "./settings-reset-section";
import { SettingsVehiclesSection } from "./settings-vehicles-section";

<<<<<<< HEAD
type SettingsTab = "countries" | "vehicles" | "reset";
=======
type SettingsTab = "countries" | "vat" | "stats" | "vehicles" | "reset";
>>>>>>> refs/remotes/origin/main

type Props = {
  initialCountries: string[];
  initialVehicles: Vehicle[];
<<<<<<< HEAD
};

const TABS: { id: SettingsTab; label: string }[] = [
  { id: "countries", label: "الدول المعتمدة" },
=======
  initialDefaultCurrency: string;
  initialVatPercent: number;
  initialStatsBaseCurrency: string;
  initialCurrencyRates: Record<string, unknown>;
};

function toFiniteNumber(value: unknown, fallback = 0) {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? parseFloat(value)
        : parseFloat(String(value));
  return Number.isFinite(n) ? n : fallback;
}

const TABS: { id: SettingsTab; label: string }[] = [
  { id: "countries", label: "الدول المعتمدة" },
  { id: "vat", label: "إعدادات الضريبة" },
  { id: "stats", label: "إعدادات الإحصائيات" },
>>>>>>> refs/remotes/origin/main
  { id: "vehicles", label: "المركبات والسائقون" },
  { id: "reset", label: "إعادة ضبط" },
];

<<<<<<< HEAD
export function SettingsPageClient({ initialCountries, initialVehicles }: Props) {
=======
export function SettingsPageClient({
  initialCountries,
  initialVehicles,
  initialDefaultCurrency,
  initialVatPercent,
  initialStatsBaseCurrency,
  initialCurrencyRates,
}: Props) {
>>>>>>> refs/remotes/origin/main
  const [activeTab, setActiveTab] = useState<SettingsTab>("countries");
  const [countries, setCountries] = useState<string[]>(() => [...initialCountries]);
  const [newCountry, setNewCountry] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
<<<<<<< HEAD
=======
  const [defaultCurrency, setDefaultCurrency] = useState(() => normalizeQuoteCurrencyCode(initialDefaultCurrency));
  const [vatPercent, setVatPercent] = useState(() => String(toFiniteNumber(initialVatPercent, 0)));
  const [statsBaseCurrency, setStatsBaseCurrency] = useState(() =>
    normalizeQuoteCurrencyCode(initialStatsBaseCurrency || initialDefaultCurrency),
  );
  const [rateRows, setRateRows] = useState<Array<{ code: string; rate: string }>>(() => {
    const entries = Object.entries(initialCurrencyRates ?? {});
    const rows = entries
      .map(([code, value]) => ({
        code: normalizeQuoteCurrencyCode(code),
        rate: String(toFiniteNumber(value, NaN)),
      }))
      .filter((r) => r.code && Number.isFinite(parseFloat(r.rate)) && parseFloat(r.rate) > 0);
    rows.sort((a, b) => a.code.localeCompare(b.code));
    return rows;
  });
>>>>>>> refs/remotes/origin/main

  useEffect(() => {
    setCountries([...initialCountries]);
  }, [initialCountries]);

<<<<<<< HEAD
=======
  useEffect(() => {
    setDefaultCurrency(normalizeQuoteCurrencyCode(initialDefaultCurrency));
    setVatPercent(String(toFiniteNumber(initialVatPercent, 0)));
    setStatsBaseCurrency(normalizeQuoteCurrencyCode(initialStatsBaseCurrency || initialDefaultCurrency));
    const entries = Object.entries(initialCurrencyRates ?? {});
    const rows = entries
      .map(([code, value]) => ({
        code: normalizeQuoteCurrencyCode(code),
        rate: String(toFiniteNumber(value, NaN)),
      }))
      .filter((r) => r.code && Number.isFinite(parseFloat(r.rate)) && parseFloat(r.rate) > 0);
    rows.sort((a, b) => a.code.localeCompare(b.code));
    setRateRows(rows);
  }, [initialDefaultCurrency, initialVatPercent, initialStatsBaseCurrency, initialCurrencyRates]);

>>>>>>> refs/remotes/origin/main
  function addCountry() {
    const t = newCountry.trim();
    if (!t) return;
    if (countries.includes(t)) {
      setMessage({ kind: "err", text: "هذه الدولة موجودة بالفعل في القائمة." });
      return;
    }
    setCountries((prev) => [...prev, t]);
    setNewCountry("");
    setMessage(null);
  }

  function removeCountry(name: string) {
    setCountries((prev) => prev.filter((c) => c !== name));
    setMessage(null);
  }

  async function handleSaveCountries() {
    setSaving(true);
    setMessage(null);
    try {
      const r = await updateSettings({ operatingCountries: countries });
      if (!r.success) {
        setMessage({ kind: "err", text: r.error });
        return;
      }
      setMessage({ kind: "ok", text: "تم حفظ الدول المعتمدة." });
    } finally {
      setSaving(false);
    }
  }

<<<<<<< HEAD
=======
  async function handleSaveVatSettings() {
    setSaving(true);
    setMessage(null);
    try {
      const tr = parseFloat(vatPercent);
      if (!Number.isFinite(tr) || tr < 0 || tr > 100) {
        setMessage({ kind: "err", text: "نسبة الضريبة غير صالحة (0 إلى 100)." });
        return;
      }
      const cur = normalizeQuoteCurrencyCode(defaultCurrency);
      const r = await updateSettings({ defaultCurrency: cur, defaultTaxRate: tr });
      if (!r.success) {
        setMessage({ kind: "err", text: r.error });
        return;
      }
      setDefaultCurrency(normalizeQuoteCurrencyCode(r.data.defaultCurrency));
      setVatPercent(String(toFiniteNumber(r.data.defaultTaxRate, 0)));
      setMessage({ kind: "ok", text: "تم حفظ إعدادات العملة والضريبة." });
    } finally {
      setSaving(false);
    }
  }

  function addRateRow() {
    setRateRows((prev) => [...prev, { code: "", rate: "" }]);
    setMessage(null);
  }

  function removeRateRow(index: number) {
    setRateRows((prev) => prev.filter((_, i) => i !== index));
    setMessage(null);
  }

  async function handleSaveStatsSettings() {
    setSaving(true);
    setMessage(null);
    try {
      const base = normalizeQuoteCurrencyCode(statsBaseCurrency);
      if (!base) {
        setMessage({ kind: "err", text: "اختر عملة أساسية للإحصائيات." });
        return;
      }
      const rates: Record<string, number> = {};
      for (const row of rateRows) {
        const code = normalizeQuoteCurrencyCode(row.code);
        if (!code) continue;
        if (code === base) continue;
        const r = parseFloat(row.rate);
        if (!Number.isFinite(r) || r <= 0) {
          setMessage({ kind: "err", text: `سعر الصرف غير صالح للعملة ${code}.` });
          return;
        }
        rates[code] = r;
      }
      const res = await updateSettings({ statsBaseCurrency: base, currencyRates: rates });
      if (!res.success) {
        setMessage({ kind: "err", text: res.error });
        return;
      }
      const savedBaseRaw = (res.data as unknown as { statsBaseCurrency?: unknown }).statsBaseCurrency;
      setStatsBaseCurrency(normalizeQuoteCurrencyCode(typeof savedBaseRaw === "string" ? savedBaseRaw : base));
      const savedRates =
        ((res.data as unknown as { currencyRates?: unknown }).currencyRates as Record<string, unknown> | undefined) ??
        {};
      const rows = Object.entries(savedRates)
        .map(([code, value]) => ({
          code: normalizeQuoteCurrencyCode(code),
          rate: String(toFiniteNumber(value, NaN)),
        }))
        .filter((r) => r.code && Number.isFinite(parseFloat(r.rate)) && parseFloat(r.rate) > 0);
      rows.sort((a, b) => a.code.localeCompare(b.code));
      setRateRows(rows);
      setMessage({ kind: "ok", text: "تم حفظ إعدادات الإحصائيات." });
    } finally {
      setSaving(false);
    }
  }

>>>>>>> refs/remotes/origin/main
  return (
    <div dir="rtl" lang="ar">
      <h1 className="text-2xl font-bold text-brand-dark">الإعدادات</h1>

      <div className="mt-6 flex flex-wrap gap-2 border-b border-gray-200 pb-4">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`inline-flex items-center justify-center rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === t.id
                ? "bg-brand-light text-white shadow-sm"
                : "bg-white text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {activeTab === "countries" ? (
          <section className="max-w-xl rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-brand-dark">الدول المعتمدة</h2>

            <div className="mt-4 flex flex-wrap gap-2">
              <input
                type="text"
                value={newCountry}
                onChange={(e) => setNewCountry(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCountry())}
                placeholder="مثال: المملكة العربية السعودية"
                className="min-w-[12rem] flex-1 rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
              />
              <button
                type="button"
                onClick={addCountry}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-light px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent"
              >
                <Plus className="h-4 w-4" aria-hidden />
                إضافة
              </button>
            </div>

            <ul className="mt-4 space-y-2">
              {countries.length === 0 ? (
                <li className="rounded-lg border border-dashed border-gray-200 bg-gray-50 px-3 py-4 text-center text-sm text-gray-500">
                  لا توجد دول بعد. أضف دولة واحدة على الأقل لتفعيل عروض الأسعار.
                </li>
              ) : (
                countries.map((c) => (
                  <li
                    key={c}
                    className="flex items-center justify-between gap-3 rounded-lg border border-gray-100 bg-gray-50/80 px-3 py-2.5"
                  >
                    <span className="text-sm font-medium text-gray-900">{c}</span>
                    <button
                      type="button"
                      onClick={() => removeCountry(c)}
                      className="rounded-md p-1.5 text-red-600 hover:bg-red-50"
                      aria-label={`حذف ${c}`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </li>
                ))
              )}
            </ul>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveCountries()}
                className="rounded-lg bg-brand-dark px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
              >
                {saving ? "جاري الحفظ…" : "حفظ الدول"}
              </button>
            </div>

            {message ? (
              <p
                className={`mt-3 text-sm ${message.kind === "ok" ? "text-emerald-700" : "text-red-600"}`}
                role={message.kind === "err" ? "alert" : undefined}
              >
                {message.text}
              </p>
            ) : null}
          </section>
        ) : null}

<<<<<<< HEAD
=======
        {activeTab === "vat" ? (
          <section className="max-w-xl rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-brand-dark">إعدادات الضريبة (VAT)</h2>
            <p className="mt-1 text-sm text-gray-600">
              يتم استخدام هذه القيم افتراضياً عند إنشاء فاتورة جديدة (يمكنك تعديلها لاحقاً لكل فاتورة).
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">العملة الافتراضية</label>
                <select
                  value={defaultCurrency}
                  onChange={(e) => setDefaultCurrency(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">نسبة الضريبة %</label>
                <input
                  inputMode="decimal"
                  value={vatPercent}
                  onChange={(e) => setVatPercent(e.target.value)}
                  placeholder="مثال: 15"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                />
                <p className="mt-1 text-xs text-gray-500">من 0 إلى 100</p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveVatSettings()}
                className="rounded-lg bg-brand-dark px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
              >
                {saving ? "جاري الحفظ…" : "حفظ الإعدادات"}
              </button>
            </div>

            {message ? (
              <p
                className={`mt-3 text-sm ${message.kind === "ok" ? "text-emerald-700" : "text-red-600"}`}
                role={message.kind === "err" ? "alert" : undefined}
              >
                {message.text}
              </p>
            ) : null}
          </section>
        ) : null}

        {activeTab === "stats" ? (
          <section className="max-w-2xl rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-brand-dark">إعدادات الإحصائيات</h2>
            <p className="mt-1 text-sm text-gray-600">
              اختر العملة الأساسية للإحصائيات، ثم أضف أسعار الصرف (مثال: 1 BHD = 10 SAR).
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">العملة الأساسية للإحصائيات</label>
                <select
                  value={statsBaseCurrency}
                  onChange={(e) => setStatsBaseCurrency(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-gray-200 bg-gray-50/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-gray-800">أسعار الصرف</p>
                <button
                  type="button"
                  onClick={addRateRow}
                  className="inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-gray-800 ring-1 ring-gray-200 hover:bg-gray-50"
                >
                  <Plus className="h-4 w-4" aria-hidden />
                  إضافة عملة
                </button>
              </div>

              <div className="mt-3 space-y-2">
                {rateRows.length === 0 ? (
                  <p className="text-sm text-gray-600">
                    لا توجد أسعار صرف بعد. أضف عملة واحدة على الأقل لعرض “الكل” في الإحصائيات بشكل صحيح.
                  </p>
                ) : (
                  rateRows.map((row, idx) => (
                    <div
                      key={`${idx}-${row.code}`}
                      className="grid gap-2 rounded-lg border border-gray-200 bg-white p-3 sm:grid-cols-[160px_1fr_auto]"
                    >
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-600">العملة</label>
                        <select
                          value={row.code}
                          onChange={(e) => {
                            const v = e.target.value;
                            setRateRows((prev) => prev.map((r, i) => (i === idx ? { ...r, code: v } : r)));
                          }}
                          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                        >
                          <option value="">— اختر —</option>
                          {CURRENCIES.filter((c) => c.code !== statsBaseCurrency).map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-600">
                          السعر (1 {row.code || "CUR"} = ? {statsBaseCurrency})
                        </label>
                        <input
                          inputMode="decimal"
                          value={row.rate}
                          onChange={(e) => {
                            const v = e.target.value;
                            setRateRows((prev) => prev.map((r, i) => (i === idx ? { ...r, rate: v } : r)));
                          }}
                          placeholder={`مثال: 10`}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                        />
                      </div>
                      <div className="flex items-end justify-end">
                        <button
                          type="button"
                          onClick={() => removeRateRow(idx)}
                          className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                          aria-label="حذف"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveStatsSettings()}
                  className="rounded-lg bg-brand-dark px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                >
                  {saving ? "جاري الحفظ…" : "حفظ إعدادات الإحصائيات"}
                </button>
              </div>
            </div>

            {message ? (
              <p
                className={`mt-3 text-sm ${message.kind === "ok" ? "text-emerald-700" : "text-red-600"}`}
                role={message.kind === "err" ? "alert" : undefined}
              >
                {message.text}
              </p>
            ) : null}
          </section>
        ) : null}

>>>>>>> refs/remotes/origin/main
        {activeTab === "vehicles" ? (
          <SettingsVehiclesSection initialVehicles={initialVehicles} approvedCountries={countries} />
        ) : null}

        {activeTab === "reset" ? (
          <SettingsResetSection
            onResetSuccess={() => {
              setCountries([]);
              setMessage(null);
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
