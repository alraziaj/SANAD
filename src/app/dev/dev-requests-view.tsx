"use client";

import {
  approveCompanyRegistration,
  declineCompanyRegistration,
  listCompanyRegistrations,
  type CompanyRegistrationRow,
} from "@/backend/actions/company-registration-actions";
import { CompanyRegistrationStatus } from "@/generated/prisma/browser";
import { Check, Copy, Loader2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type Filter = CompanyRegistrationStatus | "ALL";

export function DevRequestsView() {
  const [filter, setFilter] = useState<Filter>("PENDING");
  const [rows, setRows] = useState<CompanyRegistrationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [creds, setCreds] = useState<{
    id: string;
    username: string;
    password: string;
    link: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const r = await listCompanyRegistrations(filter);
    if (r.success) setRows(r.data);
    else setError("تعذّر تحميل الطلبات");
    setLoading(false);
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onApprove(id: string) {
    setBusyId(id);
    setError("");
    const r = await approveCompanyRegistration(id);
    setBusyId(null);
    if (!r.success) {
      setError(r.error);
      return;
    }
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    setCreds({
      id,
      username: r.credentials.username,
      password: r.credentials.password,
      link: `${origin}${r.credentials.loginPath}`,
    });
    await load();
  }

  async function onDecline(id: string) {
    const reason = window.prompt("سبب الرفض (اختياري):") ?? undefined;
    setBusyId(id);
    setError("");
    const r = await declineCompanyRegistration(id, reason);
    setBusyId(null);
    if (!r.success) {
      setError(r.error);
      return;
    }
    await load();
  }

  async function copyLink() {
    if (!creds) return;
    try {
      await navigator.clipboard.writeText(creds.link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("تعذّر النسخ");
    }
  }

  const filters: { id: Filter; label: string }[] = [
    { id: "PENDING", label: "قيد المراجعة" },
    { id: "APPROVED", label: "مقبول" },
    { id: "DECLINED", label: "مرفوض" },
    { id: "ALL", label: "الكل" },
  ];

  return (
    <div className="space-y-6" dir="rtl">
      <div>
        <h1 className="text-2xl font-bold text-brand-dark">طلبات الانضمام</h1>
        <p className="mt-1 text-sm text-gray-600">مراجعة طلبات الشركات والموافقة أو الرفض</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
              filter === f.id
                ? "bg-brand-accent text-white"
                : "bg-white text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      {creds ? (
        <div className="rounded-2xl border border-brand-accent/30 bg-brand-accent/5 p-4">
          <p className="mb-2 text-sm font-semibold text-brand-dark">تم إنشاء الحساب</p>
          <p className="text-sm text-gray-700">
            اسم المستخدم: <span dir="ltr" className="font-mono font-semibold">{creds.username}</span>
          </p>
          <p className="text-sm text-gray-700">
            كلمة المرور: <span dir="ltr" className="font-mono font-semibold">{creds.password}</span>
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code dir="ltr" className="rounded-lg bg-white px-3 py-2 text-xs text-gray-800 ring-1 ring-gray-200">
              {creds.link}
            </code>
            <button
              type="button"
              onClick={() => void copyLink()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-accent px-3 py-2 text-xs font-semibold text-white"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "تم النسخ" : "نسخ رابط لوحة التحكم"}
            </button>
          </div>
        </div>
      ) : null}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" /> جاري التحميل…
        </div>
      ) : rows.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-sm text-gray-500 ring-1 ring-gray-200">لا توجد طلبات.</p>
      ) : (
        <ul className="space-y-4">
          {rows.map((r) => (
            <li key={r.id} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-gray-200">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-brand-dark">{r.companyName}</h2>
                  <p className="text-xs text-gray-500">
                    {new Date(r.createdAt).toLocaleString("ar")} · {r.status}
                  </p>
                </div>
                {r.status === "PENDING" ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => void onApprove(r.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-brand-accent px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
                    >
                      {busyId === r.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                      موافقة
                    </button>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => void onDecline(r.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
                    >
                      <X className="h-3.5 w-3.5" />
                      رفض
                    </button>
                  </div>
                ) : r.status === "APPROVED" ? (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-3 py-2 text-xs font-semibold text-white"
                    onClick={() => {
                      const origin = window.location.origin;
                      const u = r.username || r.phone;
                      const link = `${origin}/user?u=${encodeURIComponent(u)}`;
                      void navigator.clipboard.writeText(link);
                      setCreds({
                        id: r.id,
                        username: u,
                        password: `${u}1234`,
                        link,
                      });
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    نسخ رابط /user
                  </button>
                ) : null}
              </div>
              <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                    <Field label="الدولة" value={`${r.countryName} (${r.currency})`} />
                    <Field label="اسم المستخدم" value={r.username} ltr />
                    <Field label="الرقم الضريبي" value={r.taxNumber} />
                <Field label="السجل التجاري" value={r.commercialRegistration} />
                <Field label="عنوان النشاط" value={r.businessAddress} />
                <Field label="العنوان الوطني" value={r.nationalAddress} />
                <Field label="رقم الهاتف" value={r.phone} ltr />
                <Field label="الجوال" value={r.mobile} ltr />
                <Field label="البريد" value={r.email} ltr />
                <Field label="نوع النشاط" value={r.businessType} />
                {r.declineReason ? <Field label="سبب الرفض" value={r.declineReason} /> : null}
              </dl>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Field({ label, value, ltr }: { label: string; value: string; ltr?: boolean }) {
  return (
    <div className="rounded-xl bg-gray-50 px-3 py-2">
      <dt className="text-[11px] font-medium text-gray-500">{label}</dt>
      <dd className="mt-0.5 font-medium text-gray-900" dir={ltr ? "ltr" : undefined}>
        {value}
      </dd>
    </div>
  );
}
