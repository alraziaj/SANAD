"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Download, FileSpreadsheet, FileText, Loader2, X } from "lucide-react";
import { toast } from "sonner";

// ─── Requirement definitions ──────────────────────────────────────────────────

type ReqFormat = "XLSX" | "PDF";

type Requirement = {
  id: string;
  num: string;
  title: string;
  format: ReqFormat;
  description: string;
  fields: string[];
  filename: (from: string, to: string) => string;
};

const REQUIREMENTS: Requirement[] = [
  {
    id: "purchases",
    num: "١",
    title: "بيان المشتريات المحلية الخاضعة للنسبة الأساسية (15%)",
    format: "XLSX",
    description:
      "بيان تفصيلي بجميع فواتير المشتريات المحلية الخاضعة لضريبة القيمة المضافة بنسبة 15%. يُستخرج تلقائياً من فواتير الشراء المسجَّلة في النظام.",
    fields: [
      "رقم الفاتورة", "تاريخ الفاتورة", "قيمة المشتريات",
      "ضريبة القيمة المضافة", "إجمالي الفاتورة", "اسم المورد",
      "رقم تسجيل المورد الضريبي", "نوعية المشتريات", "الكمية", "العملة",
    ],
    filename: (f, t) => `مشتريات_محلية_15%_${f}_${t}.xlsx`,
  },
  {
    id: "sales",
    num: "٢",
    title: "بيان المبيعات المحلية الخاضعة للنسبة الأساسية (15%)",
    format: "XLSX",
    description:
      "بيان تفصيلي بجميع فواتير المبيعات المحلية الخاضعة لضريبة القيمة المضافة بنسبة 15%. يُستخرج تلقائياً من الفواتير المسجَّلة في النظام.",
    fields: [
      "رقم الفاتورة", "تاريخ الفاتورة", "قيمة المبيعات",
      "ضريبة القيمة المضافة المحصلة", "إجمالي الفاتورة", "اسم العميل",
      "رقم تسجيل العميل الضريبي", "نوعية المبيعات", "الكمية",
      "حالة الفاتورة", "العملة",
    ],
    filename: (f, t) => `مبيعات_محلية_15%_${f}_${t}.xlsx`,
  },
  {
    id: "bank-statement",
    num: "٣",
    title: "كشف بنكي تفصيلي لجميع الحسابات البنكية",
    format: "PDF",
    description:
      "كشف بنكي مستخرج من سندات القبض الفعلية (التحصيلات) وفواتير الشراء (المدفوعات)، مرتَّب تصاعدياً بالتاريخ مع رصيد متراكم.",
    fields: [
      "التاريخ", "المرجع / رقم السند", "طريقة الدفع",
      "البيان", "مدين (قبض)", "دائن (دفع)", "الرصيد المتراكم",
    ],
    filename: (f, t) => `كشف_بنكي_${f}_${t}.pdf`,
  },
  {
    id: "trial-balance",
    num: "٤",
    title: "ميزان المراجعة",
    format: "XLSX",
    description:
      "ميزان مراجعة مشتق من بيانات النظام يشمل حسابات المبيعات والمشتريات وضريبة القيمة المضافة والذمم المدينة والنقدية. رصيد أول المدة يُدخل يدوياً.",
    fields: [
      "الحساب", "رصيد أول المدة",
      "إجمالي الحركة المدينة", "إجمالي الحركة الدائنة",
      "رصيد اخر المدة", "ملاحظات",
    ],
    filename: (f, t) => `ميزان_المراجعة_${f}_${t}.xlsx`,
  },
  {
    id: "deposits",
    num: "٥",
    title: "بيان الإيداعات البنكية",
    format: "XLSX",
    description:
      "بيان الإيداعات المستخرج من سندات القبض الفعلية مع طريقة الدفع ومرجع التحويل. الفواتير المسدَّدة التي ليس لها سند قبض تظهر بتنبيه للإكمال اليدوي.",
    fields: [
      "تاريخ الإيداع", "رقم السند", "رقم الفاتورة",
      "المبلغ", "طريقة الدفع", "مرجع التحويل", "البيان", "العملة",
    ],
    filename: (f, t) => `إيداعات_بنكية_${f}_${t}.xlsx`,
  },
  {
    id: "transfers",
    num: "٦",
    title: "بيان الحوالات البينية بين الحسابات البنكية",
    format: "XLSX",
    description:
      "جدول جاهز بالأعمدة المطلوبة للحوالات البينية. هذه البيانات لا تُسجَّل تلقائياً في النظام — يُرجى تعبئتها يدوياً من كشوفات البنك.",
    fields: [
      "المبلغ", "البنك المحول منه", "البنك المحول إليه",
      "تاريخ العملية", "البيان",
    ],
    filename: (f, t) => `حوالات_بينية_${f}_${t}.xlsx`,
  },
  {
    id: "receivables",
    num: "٧",
    title: "كشف حساب الذمم المدينة (حسابات العملاء)",
    format: "XLSX",
    description:
      "ملف يحتوي على ورقتين: «تفاصيل الفواتير» بكل فاتورة وحالتها ومبلغ التحصيل من سندات القبض الفعلية، و«ملخص العملاء» برصيد أول وآخر المدة لكل عميل.",
    fields: [
      "اسم العميل", "رقم التسجيل الضريبي", "رقم الفاتورة",
      "تاريخ الإصدار", "تاريخ الاستحقاق", "الإجمالي",
      "المحصَّل (سندات قبض فعلية)", "المتبقي (الذمة)", "الحالة",
    ],
    filename: (f, t) => `ذمم_مدينة_${f}_${t}.xlsx`,
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ─── Component ────────────────────────────────────────────────────────────────

type Props = {
  open: boolean;
  onClose: () => void;
  availableCurrencies: string[];
};

export function ZatcaWizardDialog({ open, onClose, availableCurrencies }: Props) {
  const [page, setPage] = useState(0);
  const [from, setFrom] = useState("2026-01-01");
  const [to, setTo] = useState("2026-03-31");
  const [currency, setCurrency] = useState("SAR");
  const [busy, setBusy] = useState(false);

  const total = REQUIREMENTS.length;
  const req = REQUIREMENTS[page]!;

  async function handleDownload() {
    if (!from || !to) { toast.error("اختر الفترة (من / إلى)."); return; }
    if (new Date(from) > new Date(to)) { toast.error("تاريخ (إلى) يجب أن يكون بعد (من)."); return; }
    setBusy(true);
    try {
      const qs = new URLSearchParams({ from, to, currency, report: req.id });
      const res = await fetch(`/api/zatca/compliance-download?${qs.toString()}`, { credentials: "include" });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        toast.error((j as { error?: string }).error ?? `تعذر التنزيل. (HTTP ${res.status})`);
        return;
      }
      const blob = await res.blob();
      downloadBlob(blob, req.filename(from, to));
      toast.success(`تم تنزيل: ${req.title}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر التنزيل.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  const isFirst = page === 0;
  const isLast = page === total - 1;

  return (
    <div
      className="fixed inset-0 z-[2147483647] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      dir="rtl"
      lang="ar"
    >
      {/* Backdrop */}
      <button
        type="button"
        className="absolute inset-0 cursor-default bg-slate-900/60 backdrop-blur-[2px]"
        aria-label="إغلاق"
        onClick={onClose}
      />

      {/* Navigation arrows — outside the card */}
      <button
        type="button"
        onClick={() => setPage((p) => Math.min(p + 1, total - 1))}
        disabled={isLast || busy}
        aria-label="التالي"
        className="absolute left-4 top-1/2 z-20 -translate-y-1/2 rounded-full bg-white p-3 shadow-lg transition hover:bg-teal-50 disabled:opacity-30 sm:left-8"
      >
        <ChevronLeft className="size-6 text-teal-700" />
      </button>
      <button
        type="button"
        onClick={() => setPage((p) => Math.max(p - 1, 0))}
        disabled={isFirst || busy}
        aria-label="السابق"
        className="absolute right-4 top-1/2 z-20 -translate-y-1/2 rounded-full bg-white p-3 shadow-lg transition hover:bg-teal-50 disabled:opacity-30 sm:right-8"
      >
        <ChevronRight className="size-6 text-teal-700" />
      </button>

      {/* Card */}
      <div
        className="relative z-10 mx-16 flex w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl sm:mx-24"
        style={{ maxHeight: "min(90dvh, 640px)" }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* ── Header ── */}
        <div className="flex items-center justify-between border-b border-gray-100 bg-teal-700 px-5 py-4 text-white">
          <div>
            <p className="text-xs font-medium text-teal-200">متطلبات هيئة الزكاة والضريبة والجمارك</p>
            <p className="mt-0.5 text-sm font-bold">
              {page + 1} من {total}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 hover:bg-teal-600"
            aria-label="إغلاق"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* ── Period settings (compact bar) ── */}
        <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 bg-gray-50 px-5 py-2.5 text-xs">
          <span className="font-medium text-gray-500">الإعدادات:</span>
          <label className="flex items-center gap-1 text-gray-700">
            من
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              disabled={busy}
              className="rounded border border-gray-300 px-1.5 py-0.5 text-xs focus:border-teal-500 focus:outline-none"
              dir="ltr"
            />
          </label>
          <label className="flex items-center gap-1 text-gray-700">
            إلى
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              disabled={busy}
              className="rounded border border-gray-300 px-1.5 py-0.5 text-xs focus:border-teal-500 focus:outline-none"
              dir="ltr"
            />
          </label>
          <label className="flex items-center gap-1 text-gray-700">
            العملة
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              disabled={busy}
              className="rounded border border-gray-300 px-1.5 py-0.5 text-xs focus:border-teal-500 focus:outline-none"
            >
              {availableCurrencies.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>

        {/* ── Page content ── */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {/* Requirement number + format badge */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-teal-700 text-base font-bold text-white">
                {req.num}
              </span>
              <h2 className="text-sm font-bold leading-snug text-gray-900">{req.title}</h2>
            </div>
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                req.format === "PDF"
                  ? "bg-red-100 text-red-700"
                  : "bg-emerald-100 text-emerald-700"
              }`}
            >
              {req.format === "PDF" ? (
                <span className="flex items-center gap-1"><FileText className="size-3" /> PDF</span>
              ) : (
                <span className="flex items-center gap-1"><FileSpreadsheet className="size-3" /> XLSX</span>
              )}
            </span>
          </div>

          {/* Description */}
          <p className="mt-3 text-sm leading-relaxed text-gray-600">{req.description}</p>

          {/* Fields */}
          <div className="mt-4">
            <p className="mb-2 text-xs font-semibold text-gray-500">الحقول المُدرجة في الملف</p>
            <div className="flex flex-wrap gap-1.5">
              {req.fields.map((field) => (
                <span
                  key={field}
                  className="rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-700"
                >
                  {field}
                </span>
              ))}
            </div>
          </div>

          {/* Manual-fill notice for transfers */}
          {req.id === "transfers" && (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
              ⚠️ يُرجى تعبئة هذا الملف يدوياً من كشوفات البنك — لا تُسجَّل الحوالات البينية في النظام.
            </div>
          )}
        </div>

        {/* ── Footer: download + dots ── */}
        <div className="border-t border-gray-100 px-5 py-4">
          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-sm font-bold text-white transition hover:bg-teal-800 disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Download className="size-4" />
            )}
            {busy ? "جاري إنشاء الملف…" : `تنزيل ${req.format} — ${req.title.split("(")[0]!.trim()}`}
          </button>

          {/* Page dots */}
          <div className="mt-3 flex justify-center gap-1.5">
            {REQUIREMENTS.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setPage(i)}
                className={`rounded-full transition-all ${
                  i === page
                    ? "h-2 w-5 bg-teal-700"
                    : "size-2 bg-gray-300 hover:bg-gray-400"
                }`}
                aria-label={`الصفحة ${i + 1}`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
