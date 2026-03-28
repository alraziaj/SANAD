"use client";

import { updateSettings } from "@/backend/actions/settings-actions";
import type { Vehicle } from "@/generated/prisma/browser";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { SettingsResetSection } from "./settings-reset-section";
import { SettingsVehiclesSection } from "./settings-vehicles-section";

type SettingsTab = "countries" | "vehicles" | "reset";

type Props = {
  initialCountries: string[];
  initialVehicles: Vehicle[];
};

const TABS: { id: SettingsTab; label: string }[] = [
  { id: "countries", label: "الدول المعتمدة" },
  { id: "vehicles", label: "المركبات والسائقون" },
  { id: "reset", label: "إعادة ضبط" },
];

export function SettingsPageClient({ initialCountries, initialVehicles }: Props) {
  const [activeTab, setActiveTab] = useState<SettingsTab>("countries");
  const [countries, setCountries] = useState<string[]>(() => [...initialCountries]);
  const [newCountry, setNewCountry] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    setCountries([...initialCountries]);
  }, [initialCountries]);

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
