"use client";

import { updateSettings } from "@/backend/actions/settings-actions";
import { changeOwnPassword } from "@/backend/actions/company-registration-actions";
import type { EmployeeListRow } from "@/backend/actions/employee-actions";
import type { Vehicle } from "@/generated/prisma/browser";
import { QUOTE_CURRENCY_OPTIONS as CURRENCIES, normalizeQuoteCurrencyCode } from "@/frontend/constants/quote-currencies";
import { DEFAULT_EXCHANGE_RATES } from "@/frontend/currency/exchange-rates";
import { PREDEFINED_COUNTRIES } from "@/frontend/constants/predefined-countries";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { SettingsCompanyInfoSection } from "./settings-company-info-section";
import { SettingsResetSection } from "./settings-reset-section";
import { SettingsStoresSection } from "./settings-stores-section";
import { SettingsVehiclesSection } from "./settings-vehicles-section";
import { EmployeesPageClient } from "@/app/dashboard/employees/employees-page-client";
import type { Store } from "@/generated/prisma/browser";

type SettingsTab =
  | "company"
  | "countries"
  | "vat"
  | "stats"
  | "vehicles"
  | "stores"
  | "employees"
  | "password"
  | "reset";

type Props = {
  initialCountries: string[];
  initialCountryCurrencyMap: Record<string, string>;
  initialVehicles: Vehicle[];
  initialStores: Store[];
  initialDefaultCurrency: string;
  initialVatPercent: number;
  initialTaxRatesByCurrency: Record<string, unknown>;
  initialInternationalWeightRequired: boolean;
  initialInternationalWeightUnit: string;
  initialStatsBaseCurrency: string;
  initialCurrencyRates: Record<string, unknown>;
  isAdmin: boolean;
  initialEmployees: EmployeeListRow[];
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

function buildRateRows(baseCurrency: string, rawRates: Record<string, unknown> | undefined) {
  const base = normalizeQuoteCurrencyCode(baseCurrency);
  const rows = Object.entries(rawRates ?? {})
    .map(([code, value]) => ({
      code: normalizeQuoteCurrencyCode(code),
      rate: String(toFiniteNumber(value, NaN)),
    }))
    .filter((r) => r.code && r.code !== base && Number.isFinite(parseFloat(r.rate)) && parseFloat(r.rate) > 0);
  rows.sort((a, b) => a.code.localeCompare(b.code));
  if (rows.length === 0 && base === "BHD" && DEFAULT_EXCHANGE_RATES.SAR) {
    return [{ code: "SAR", rate: String(DEFAULT_EXCHANGE_RATES.SAR) }];
  }
  return rows;
}

const BASE_TABS: { id: SettingsTab; label: string }[] = [
  { id: "company", label: "معلومات الشركة" },
  { id: "countries", label: "الدول المعتمدة" },
  { id: "vat", label: "إعدادات الضريبة" },
  { id: "stats", label: "العملة وأسعار الصرف" },
  { id: "vehicles", label: "المركبات والسائقون" },
  { id: "stores", label: "المستودعات" },
  { id: "password", label: "تغيير كلمة المرور" },
  { id: "reset", label: "إعادة ضبط" },
];

const EMPLOYEES_TAB: { id: SettingsTab; label: string } = { id: "employees", label: "الموظفون" };

export function SettingsPageClient({
  initialCountries,
  initialCountryCurrencyMap,
  initialVehicles,
  initialStores,
  initialDefaultCurrency,
  initialVatPercent,
  initialTaxRatesByCurrency,
  initialInternationalWeightRequired,
  initialInternationalWeightUnit,
  initialStatsBaseCurrency,
  initialCurrencyRates,
  isAdmin,
  initialEmployees,
}: Props) {
  const TABS = isAdmin
    ? [...BASE_TABS.slice(0, 6), EMPLOYEES_TAB, ...BASE_TABS.slice(6)]
    : BASE_TABS;
  const [activeTab, setActiveTab] = useState<SettingsTab>("company");
  /** Toggle map: country name → active */
  const [countryActive, setCountryActive] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    const activeSet = new Set(initialCountries);
    for (const c of PREDEFINED_COUNTRIES) {
      map[c.name] = activeSet.has(c.name);
    }
    return map;
  });
  /** Currency map: country name → currency code */
  const [countryCurrency, setCountryCurrency] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const c of PREDEFINED_COUNTRIES) {
      map[c.name] = initialCountryCurrencyMap[c.name] || c.defaultCurrency;
    }
    return map;
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [defaultCurrency, setDefaultCurrency] = useState(() => normalizeQuoteCurrencyCode(initialDefaultCurrency));
  const [vatPercent, setVatPercent] = useState(() => String(toFiniteNumber(initialVatPercent, 0)));
  const [vatRows, setVatRows] = useState<Array<{ code: string; rate: string }>>(() => {
    const entries = Object.entries(initialTaxRatesByCurrency ?? {});
    const rows = entries
      .map(([code, value]) => ({
        code: normalizeQuoteCurrencyCode(code),
        rate: String(toFiniteNumber(value, NaN)),
      }))
      .filter((r) => r.code && Number.isFinite(parseFloat(r.rate)) && parseFloat(r.rate) >= 0);
    rows.sort((a, b) => a.code.localeCompare(b.code));
    return rows;
  });
  const [intlWeightRequired, setIntlWeightRequired] = useState(() => Boolean(initialInternationalWeightRequired));
  const [intlWeightUnit, setIntlWeightUnit] = useState(() => String(initialInternationalWeightUnit || "kg"));
  const [statsBaseCurrency, setStatsBaseCurrency] = useState(() =>
    normalizeQuoteCurrencyCode(initialStatsBaseCurrency || initialDefaultCurrency),
  );
  const [rateRows, setRateRows] = useState<Array<{ code: string; rate: string }>>(() =>
    buildRateRows(initialStatsBaseCurrency || initialDefaultCurrency, initialCurrencyRates),
  );

  /** Derived list of active country names (for vehicles/employees sections). */
  const countries = PREDEFINED_COUNTRIES.filter((c) => countryActive[c.name]).map((c) => c.name);

  useEffect(() => {
    const activeSet = new Set(initialCountries);
    setCountryActive((prev) => {
      const next: Record<string, boolean> = {};
      for (const c of PREDEFINED_COUNTRIES) next[c.name] = activeSet.has(c.name);
      return next;
    });
  }, [initialCountries]);

  useEffect(() => {
    setCountryCurrency((prev) => {
      const next: Record<string, string> = {};
      for (const c of PREDEFINED_COUNTRIES) {
        next[c.name] = initialCountryCurrencyMap[c.name] || prev[c.name] || c.defaultCurrency;
      }
      return next;
    });
  }, [initialCountryCurrencyMap]);

  useEffect(() => {
    setDefaultCurrency(normalizeQuoteCurrencyCode(initialDefaultCurrency));
    setVatPercent(String(toFiniteNumber(initialVatPercent, 0)));
    const vatEntries = Object.entries(initialTaxRatesByCurrency ?? {});
    const vatRowsNext = vatEntries
      .map(([code, value]) => ({
        code: normalizeQuoteCurrencyCode(code),
        rate: String(toFiniteNumber(value, NaN)),
      }))
      .filter((r) => r.code && Number.isFinite(parseFloat(r.rate)) && parseFloat(r.rate) >= 0);
    vatRowsNext.sort((a, b) => a.code.localeCompare(b.code));
    setVatRows(vatRowsNext);
    setIntlWeightRequired(Boolean(initialInternationalWeightRequired));
    setIntlWeightUnit(String(initialInternationalWeightUnit || "kg"));
    setStatsBaseCurrency(normalizeQuoteCurrencyCode(initialStatsBaseCurrency || initialDefaultCurrency));
    setRateRows(buildRateRows(initialStatsBaseCurrency || initialDefaultCurrency, initialCurrencyRates));
  }, [initialDefaultCurrency, initialVatPercent, initialStatsBaseCurrency, initialCurrencyRates]);

  function toggleCountry(name: string) {
    setCountryActive((prev) => ({ ...prev, [name]: !prev[name] }));
    setMessage(null);
  }

  function setCountryCurrencyCode(name: string, code: string) {
    setCountryCurrency((prev) => ({ ...prev, [name]: code }));
    setMessage(null);
  }

  async function handleSaveCountries() {
    setSaving(true);
    setMessage(null);
    try {
      const activeNames = PREDEFINED_COUNTRIES
        .filter((c) => countryActive[c.name])
        .map((c) => c.name);
      const currencyMap: Record<string, string> = {};
      for (const c of PREDEFINED_COUNTRIES) {
        currencyMap[c.name] = countryCurrency[c.name] || c.defaultCurrency;
      }
      const r = await updateSettings({
        operatingCountries: activeNames,
        countryCurrencyMap: currencyMap,
      });
      if (!r.success) {
        setMessage({ kind: "err", text: r.error });
        return;
      }
      setMessage({ kind: "ok", text: "تم حفظ الدول المعتمدة." });
    } finally {
      setSaving(false);
    }
  }

  function addVatRow() {
    setVatRows((prev) => [...prev, { code: "", rate: "" }]);
    setMessage(null);
  }

  function removeVatRow(index: number) {
    setVatRows((prev) => prev.filter((_, i) => i !== index));
    setMessage(null);
  }

  async function handleSaveVatSettings() {
    setSaving(true);
    setMessage(null);
    try {
      const cur = normalizeQuoteCurrencyCode(defaultCurrency);
      const tr = parseFloat(vatPercent);
      if (!Number.isFinite(tr) || tr < 0 || tr > 100) {
        setMessage({ kind: "err", text: "نسبة الضريبة غير صالحة (0 إلى 100)." });
        return;
      }
      const taxRatesByCurrency: Record<string, number> = {};
      for (const row of vatRows) {
        const code = normalizeQuoteCurrencyCode(row.code);
        if (!code) continue;
        const r = parseFloat(row.rate);
        if (!Number.isFinite(r) || r < 0 || r > 100) {
          setMessage({ kind: "err", text: `نسبة ضريبة غير صالحة للعملة ${code} (0 إلى 100).` });
          return;
        }
        taxRatesByCurrency[code] = r;
      }
      // Keep legacy fields (defaultCurrency/defaultTaxRate) in sync for older code paths.
      taxRatesByCurrency[cur] = tr;

      const unit = intlWeightUnit.trim() || "kg";
      const r = await updateSettings({
        defaultCurrency: cur,
        defaultTaxRate: tr,
        taxRatesByCurrency,
        internationalWeightRequired: intlWeightRequired,
        internationalWeightUnit: unit,
      });
      if (!r.success) {
        setMessage({ kind: "err", text: r.error });
        return;
      }
      setDefaultCurrency(normalizeQuoteCurrencyCode(r.data.defaultCurrency));
      setVatPercent(String(toFiniteNumber(r.data.defaultTaxRate, 0)));
      const savedVat =
        ((r.data as unknown as { taxRatesByCurrency?: unknown }).taxRatesByCurrency as Record<string, unknown> | undefined) ??
        taxRatesByCurrency;
      const savedRows = Object.entries(savedVat)
        .map(([code, value]) => ({
          code: normalizeQuoteCurrencyCode(code),
          rate: String(toFiniteNumber(value, NaN)),
        }))
        .filter((row) => row.code && Number.isFinite(parseFloat(row.rate)) && parseFloat(row.rate) >= 0);
      savedRows.sort((a, b) => a.code.localeCompare(b.code));
      setVatRows(savedRows);
      setIntlWeightRequired(
        Boolean((r.data as unknown as { internationalWeightRequired?: unknown }).internationalWeightRequired ?? intlWeightRequired),
      );
      const savedUnitRaw = (r.data as unknown as { internationalWeightUnit?: unknown }).internationalWeightUnit;
      setIntlWeightUnit(
        typeof savedUnitRaw === "string" && savedUnitRaw.trim() ? savedUnitRaw.trim() : unit,
      );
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
      setMessage({ kind: "ok", text: "تم حفظ إعدادات العملة وأسعار الصرف." });
    } finally {
      setSaving(false);
    }
  }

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
        {activeTab === "company" ? <SettingsCompanyInfoSection /> : null}

        {activeTab === "countries" ? (
          <section className="max-w-2xl rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-brand-dark">الدول المعتمدة</h2>
            <p className="mt-1 text-sm text-gray-600">
              فعّل الدول التي تعمل بها واختر العملة لكل دولة.
            </p>

            {/* Gulf countries */}
            <div className="mt-5">
              <h3 className="text-sm font-semibold text-gray-700">دول الخليج</h3>
              <div className="mt-2 space-y-2">
                {PREDEFINED_COUNTRIES.filter((c) => c.group === "gulf").map((c) => (
                  <div
                    key={c.name}
                    className={`flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 transition-colors ${
                      countryActive[c.name]
                        ? "border-brand-light/40 bg-brand-light/5"
                        : "border-gray-200 bg-gray-50/60"
                    }`}
                  >
                    {/* Toggle */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={!!countryActive[c.name]}
                      onClick={() => toggleCountry(c.name)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                        countryActive[c.name] ? "bg-brand-light" : "bg-gray-300"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                          countryActive[c.name] ? "-translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>

                    {/* Country name */}
                    <span className="min-w-[5rem] text-sm font-medium text-gray-900">{c.name}</span>

                    {/* Currency dropdown */}
                    <select
                      value={countryCurrency[c.name] || c.defaultCurrency}
                      onChange={(e) => setCountryCurrencyCode(c.name, e.target.value)}
                      className="h-9 rounded-lg border border-gray-300 bg-white px-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
                    >
                      {CURRENCIES.map((cur) => (
                        <option key={cur.code} value={cur.code}>
                          {cur.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            {/* Other countries */}
            <div className="mt-5">
              <h3 className="text-sm font-semibold text-gray-700">دول أخرى</h3>
              <div className="mt-2 space-y-2">
                {PREDEFINED_COUNTRIES.filter((c) => c.group === "other").map((c) => (
                  <div
                    key={c.name}
                    className={`flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 transition-colors ${
                      countryActive[c.name]
                        ? "border-brand-light/40 bg-brand-light/5"
                        : "border-gray-200 bg-gray-50/60"
                    }`}
                  >
                    <button
                      type="button"
                      role="switch"
                      aria-checked={!!countryActive[c.name]}
                      onClick={() => toggleCountry(c.name)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                        countryActive[c.name] ? "bg-brand-light" : "bg-gray-300"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                          countryActive[c.name] ? "-translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                    <span className="min-w-[5rem] text-sm font-medium text-gray-900">{c.name}</span>
                    <select
                      value={countryCurrency[c.name] || c.defaultCurrency}
                      onChange={(e) => setCountryCurrencyCode(c.name, e.target.value)}
                      className="h-9 rounded-lg border border-gray-300 bg-white px-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
                    >
                      {CURRENCIES.map((cur) => (
                        <option key={cur.code} value={cur.code}>
                          {cur.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveCountries()}
                className="rounded-lg bg-brand-dark px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
              >
                {saving ? "جاري الحفظ…" : "حفظ التغييرات"}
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

            <div className="mt-5 rounded-xl border border-gray-200 bg-gray-50/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-gray-800">ضريبة لكل عملة</p>
                <button
                  type="button"
                  onClick={addVatRow}
                  className="inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-gray-800 ring-1 ring-gray-200 hover:bg-gray-50"
                >
                  <Plus className="h-4 w-4" aria-hidden />
                  إضافة عملة
                </button>
              </div>

              <div className="mt-3 space-y-2">
                {vatRows.length === 0 ? (
                  <p className="text-sm text-gray-600">لا توجد عملات إضافية بعد.</p>
                ) : (
                  vatRows.map((row, idx) => (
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
                            setVatRows((prev) => prev.map((x, i) => (i === idx ? { ...x, code: v } : x)));
                          }}
                          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                        >
                          <option value="">— اختر —</option>
                          {CURRENCIES.map((c) => (
                            <option key={`${idx}-${c.code}`} value={c.code}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-600">نسبة الضريبة %</label>
                        <input
                          inputMode="decimal"
                          value={row.rate}
                          onChange={(e) => {
                            const v = e.target.value;
                            setVatRows((prev) => prev.map((x, i) => (i === idx ? { ...x, rate: v } : x)));
                          }}
                          placeholder="0 - 100"
                          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                        />
                      </div>
                      <div className="flex items-end justify-end">
                        <button
                          type="button"
                          onClick={() => removeVatRow(idx)}
                          className="inline-flex items-center justify-center rounded-lg p-2 text-red-600 hover:bg-red-50"
                          aria-label="حذف"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-gray-200 bg-gray-50/60 p-4">
              <p className="text-sm font-semibold text-gray-800">إعدادات الوزن (للشحنات الدولية)</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900">
                  <input
                    type="checkbox"
                    checked={intlWeightRequired}
                    onChange={(e) => setIntlWeightRequired(e.target.checked)}
                  />
                  <span>إلزام إدخال الوزن الإجمالي عند اختيار “دولي”</span>
                </label>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600">وحدة الوزن</label>
                  <input
                    value={intlWeightUnit}
                    onChange={(e) => setIntlWeightUnit(e.target.value)}
                    placeholder="kg"
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                    dir="ltr"
                    lang="en"
                  />
                </div>
              </div>
              <p className="mt-2 text-xs text-gray-500">
                يتم استخدام الوحدة في المودال والـ PDF. مثال: kg / كجم.
              </p>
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
            <h2 className="text-lg font-semibold text-brand-dark">العملة وأسعار الصرف</h2>
            <p className="mt-1 text-sm text-gray-600">
              اختر العملة الأساسية، ثم حدّد سعر صرف العملات الأخرى مقابلها (مثال: 1 BHD = 10 SAR).
              تُستخدم هذه الأسعار في الإحصائيات وتقارير الضريبة عند تحويل فواتير بعملة مختلفة.
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">العملة الأساسية</label>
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
                          السعر (1 {statsBaseCurrency} = ? {row.code || "…"})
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

        {activeTab === "stores" ? (
          <SettingsStoresSection initialStores={initialStores} approvedCountries={countries} />
        ) : null}

        {activeTab === "vehicles" ? (
          <SettingsVehiclesSection initialVehicles={initialVehicles} approvedCountries={countries} />
        ) : null}

        {activeTab === "employees" && isAdmin ? (
          <EmployeesPageClient
            initialEmployees={initialEmployees}
            operatingCountries={countries}
            stores={initialStores}
          />
        ) : null}

        {activeTab === "password" ? <ChangePasswordSection /> : null}

        {activeTab === "reset" ? (
          <SettingsResetSection
            onResetSuccess={() => {
              const reset: Record<string, boolean> = {};
              for (const c of PREDEFINED_COUNTRIES) reset[c.name] = false;
              setCountryActive(reset);
              setMessage(null);
            }}
          />
        ) : null}
      </div>
    </div>
  );
}

function ChangePasswordSection() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    if (newPassword !== confirm) {
      setErr("كلمتا المرور غير متطابقتين.");
      return;
    }
    setBusy(true);
    const r = await changeOwnPassword({ currentPassword, newPassword });
    setBusy(false);
    if (!r.success) {
      setErr(r.error);
      return;
    }
    setMsg("تم تغيير كلمة المرور بنجاح.");
    setCurrentPassword("");
    setNewPassword("");
    setConfirm("");
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-md space-y-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-bold text-brand-dark">تغيير كلمة المرور</h2>
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">كلمة المرور الحالية</label>
        <input
          type="password"
          required
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-3 py-2"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">كلمة المرور الجديدة</label>
        <input
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-3 py-2"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">تأكيد كلمة المرور</label>
        <input
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-3 py-2"
        />
      </div>
      {err ? <p className="text-sm text-red-600">{err}</p> : null}
      {msg ? <p className="text-sm text-green-700">{msg}</p> : null}
      <button
        type="submit"
        disabled={busy}
        className="btn-crystal-pill btn-crystal-pill--green w-full py-2.5 text-sm font-semibold disabled:opacity-60"
      >
        {busy ? "جاري الحفظ…" : "حفظ"}
      </button>
    </form>
  );
}
