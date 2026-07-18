"use client";

import {
  getCompanyProfile,
  type CompanyProfileDto,
} from "@/backend/actions/company-registration-actions";
import { registrationCountryByCode } from "@/frontend/constants/registration-countries";
import Image from "next/image";
import { useEffect, useState } from "react";

export function SettingsCompanyInfoSection() {
  const [profile, setProfile] = useState<CompanyProfileDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await getCompanyProfile();
      if (cancelled) return;
      if (r.success && r.data) setProfile(r.data);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function onLogoChange(file: File | null) {
    if (!file) return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    const fd = new FormData();
    fd.set("file", file);
    const res = await fetch("/api/company-logo", { method: "POST", body: fd, credentials: "include" });
    const j = (await res.json().catch(() => ({}))) as { error?: string; logoUrl?: string };
    setBusy(false);
    if (!res.ok) {
      setErr(j.error ?? "تعذّر رفع الشعار.");
      return;
    }
    const logoUrl = j.logoUrl ?? `/api/company-logo?t=${Date.now()}`;
    setProfile((p) => (p ? { ...p, logoUrl } : p));
    setMsg("تم تحديث الشعار.");
  }

  async function onLogoRemove() {
    setBusy(true);
    setErr(null);
    const res = await fetch("/api/company-logo", { method: "DELETE", credentials: "include" });
    setBusy(false);
    if (!res.ok) {
      setErr("تعذّر حذف الشعار.");
      return;
    }
    setProfile((p) => (p ? { ...p, logoUrl: null } : p));
    setMsg("تم حذف الشعار.");
  }

  if (loading) {
    return <p className="text-sm text-gray-500">جاري التحميل…</p>;
  }

  if (!profile) {
    return (
      <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        لا توجد معلومات شركة مرتبطة بهذا الحساب بعد.
      </p>
    );
  }

  const country = registrationCountryByCode(profile.countryCode);
  const rows: { label: string; value: string; ltr?: boolean }[] = [
    { label: "اسم الشركة", value: profile.companyName },
    { label: "اسم المستخدم", value: profile.username, ltr: true },
    { label: "الدولة", value: country?.nameAr ?? profile.countryName },
    { label: "العملة الرئيسية", value: profile.currency, ltr: true },
    { label: "الرقم الضريبي", value: profile.taxNumber, ltr: true },
    { label: "السجل التجاري", value: profile.commercialRegistration, ltr: true },
    { label: "عنوان النشاط", value: profile.businessAddress },
    { label: "العنوان الوطني", value: profile.nationalAddress },
    { label: "رقم الهاتف", value: profile.phone, ltr: true },
    { label: "رقم الجوال", value: profile.mobile, ltr: true },
    { label: "البريد الإلكتروني", value: profile.email, ltr: true },
    { label: "نوع النشاط", value: profile.businessType },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-5 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
      <div>
        <h2 className="text-lg font-bold text-brand-dark">معلومات الشركة</h2>
        <p className="mt-1 text-sm text-gray-500">
          عرض بيانات التسجيل فقط. يمكن تعديل الشعار من هنا.
        </p>
      </div>

      <div className="rounded-xl border border-gray-100 bg-gray-50/80 p-4">
        <p className="mb-3 text-xs font-medium text-gray-500">شعار الشركة</p>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            {profile.logoUrl ? (
              <Image
                src={profile.logoUrl}
                alt="شعار الشركة"
                width={112}
                height={112}
                className="h-full w-full object-contain p-2"
                unoptimized
              />
            ) : (
              <span className="px-2 text-center text-[11px] text-gray-400">لا يوجد شعار</span>
            )}
          </div>
          <div className="flex w-full max-w-xs flex-col gap-2">
            <label
              className={`inline-flex cursor-pointer items-center justify-center rounded-lg bg-brand-dark px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-accent ${
                busy ? "pointer-events-none opacity-60" : ""
              }`}
            >
              رفع شعار
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                disabled={busy}
                onChange={(e) => void onLogoChange(e.target.files?.[0] ?? null)}
              />
            </label>
            {profile.logoUrl ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onLogoRemove()}
                className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-white px-5 py-2.5 text-sm font-semibold text-red-700 transition-colors hover:border-red-300 hover:bg-red-50 disabled:opacity-60"
              >
                حذف الشعار
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <dl className="divide-y divide-gray-100 rounded-xl border border-gray-100 bg-gray-50/80">
        {rows.map((row) => (
          <div key={row.label} className="grid gap-1 px-4 py-3 sm:grid-cols-[10rem_1fr] sm:items-center">
            <dt className="text-xs font-medium text-gray-500">{row.label}</dt>
            <dd
              className="text-sm font-semibold text-gray-900"
              dir={row.ltr ? "ltr" : undefined}
            >
              {row.value || "—"}
            </dd>
          </div>
        ))}
      </dl>

      {err ? <p className="text-sm text-red-600">{err}</p> : null}
      {msg ? <p className="text-sm text-green-700">{msg}</p> : null}
    </div>
  );
}
