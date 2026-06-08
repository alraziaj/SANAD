"use client";

import { useState } from "react";
import { Archive, ChevronLeft, ChevronRight, Download, FileSpreadsheet, FileText, Loader2, X } from "lucide-react";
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
      "الوزن الإجمالي", "حالة الفاتورة", "العملة",
    ],
    filename: (f, t) => `مبيعات_محلية_15%_${f}_${t}.xlsx`,
  },
  {
    id: "trial-balance",
    num: "٣",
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
    id: "receivables",
    num: "٤",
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
  {
    id: "international-sales",
    num: "٥",
    title: "دولي تصدير — مؤسسة التميز لاين · السعودية",
    format: "XLSX",
    description:
      "فواتير التصدير من المنشأة السعودية (بالريال السعودي ومُعلَّمة كدولية). يحترم نسبة الضريبة المسجَّلة على كل فاتورة (عادةً صفر — Zero-rated).",
    fields: [
      "رقم الفاتورة", "تاريخ الفاتورة", "قيمة المبيعات",
      "ضريبة القيمة المضافة المحصلة", "نسبة الضريبة %", "إجمالي الفاتورة",
      "اسم العميل", "رقم التسجيل الضريبي", "دولة المصدر", "دولة الوجهة",
      "كمية المبيعات", "العملة", "حالة الفاتورة",
    ],
    filename: (f, t) => `تصدير_دولي_سعودي_${f}_${t}.xlsx`,
  },
  {
    id: "international-purchases",
    num: "٦",
    title: "دولي استيراد — مؤسسة التميز لاين · السعودية",
    format: "XLSX",
    description:
      "فواتير الاستيراد للمنشأة السعودية بالريال (SAR): بيانات جمركية (نوع الدفع «جمارك») وفواتير الشركة المرتبطة من البحرين (BHD) مع تحويل المبالغ تلقائياً حسب أسعار الصرف في الإعدادات.",
    fields: [
      "رقم الفاتورة", "تاريخ الفاتورة", "قيمة المشتريات",
      "ضريبة القيمة المضافة", "نسبة الضريبة %", "إجمالي الفاتورة",
      "اسم المورد", "رقم التسجيل الضريبي للمورد",
      "نوعية المشتريات", "كمية المشتريات", "العملة",
    ],
    filename: (f, t) => `استيراد_دولي_سعودي_${f}_${t}.xlsx`,
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function toIsoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function defaultPeriod(): { from: string; to: string } {
  const today = new Date();
  const threeMonthsAgo = new Date(today);
  threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
  return { from: toIsoDate(threeMonthsAgo), to: toIsoDate(today) };
}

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
  demo?: boolean;
};

const SAUDI_ENTITY_NAME = "مؤسسة التميز لاين · السعودية";

export function ZatcaWizardDialog({ open, onClose, availableCurrencies, demo }: Props) {
  const [page, setPage] = useState(0);
  const initialPeriod = defaultPeriod();
  const [from, setFrom] = useState(initialPeriod.from);
  const [to, setTo] = useState(initialPeriod.to);
  // ZATCA is Saudi-only — currency is locked to SAR.
  const currency = "SAR";
  void availableCurrencies;
  const [busy, setBusy] = useState(false);
  // رصيد أول المدة — يُدخله المستخدم يدوياً لميزان المراجعة والذمم
  const [openingBalance, setOpeningBalance] = useState("");

  const total = REQUIREMENTS.length;
  const req = REQUIREMENTS[page]!;
  const needsOpeningBalance = req.id === "trial-balance" || req.id === "receivables";

  async function handleDownload() {
    if (!from || !to) { toast.error("اختر الفترة (من / إلى)."); return; }
    if (new Date(from) > new Date(to)) { toast.error("تاريخ (إلى) يجب أن يكون بعد (من)."); return; }
    setBusy(true);
    try {
      const params: Record<string, string> = { from, to, currency, report: req.id };
      if (demo) params.demo = "1";
      const ob = openingBalance.trim().replace(",", ".");
      if (ob && Number.isFinite(Number(ob))) params.openingBalance = ob;
      const qs = new URLSearchParams(params);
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

  async function handleDownloadAll() {
    if (!from || !to) { toast.error("اختر الفترة (من / إلى)."); return; }
    if (new Date(from) > new Date(to)) { toast.error("تاريخ (إلى) يجب أن يكون بعد (من)."); return; }
    setBusy(true);
    try {
      const params: Record<string, string> = { from, to, currency };
      if (demo) params.demo = "1";
      const ob = openingBalance.trim().replace(",", ".");
      if (ob && Number.isFinite(Number(ob))) params.openingBalance = ob;
      const qs = new URLSearchParams(params);
      const res = await fetch(`/api/zatca/compliance-download?${qs.toString()}`, { credentials: "include" });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        toast.error((j as { error?: string }).error ?? `تعذر التنزيل. (HTTP ${res.status})`);
        return;
      }
      const blob = await res.blob();
      downloadBlob(blob, `متطلبات_الهيئة_ZATCA_${from}_${to}.zip`);
      toast.success("تم تنزيل جميع المتطلبات في ملف ZIP واحد");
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
      className="fixed inset-0 z-[2147483647] flex items-center justify-center p-2 sm:p-4"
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

      {/* Navigation arrows — outside the card (desktop only) */}
      <button
        type="button"
        onClick={() => setPage((p) => Math.min(p + 1, total - 1))}
        disabled={isLast || busy}
        aria-label="التالي"
        className="absolute left-4 top-1/2 z-20 hidden -translate-y-1/2 rounded-full bg-white p-3 shadow-lg transition hover:bg-blue-50 disabled:opacity-30 sm:left-8 sm:block"
      >
        <ChevronLeft className="size-6 text-brand-dark" />
      </button>
      <button
        type="button"
        onClick={() => setPage((p) => Math.max(p - 1, 0))}
        disabled={isFirst || busy}
        aria-label="السابق"
        className="absolute right-4 top-1/2 z-20 hidden -translate-y-1/2 rounded-full bg-white p-3 shadow-lg transition hover:bg-blue-50 disabled:opacity-30 sm:right-8 sm:block"
      >
        <ChevronRight className="size-6 text-brand-dark" />
      </button>

      {/* Card */}
      <div
        className="relative z-10 mx-1 flex w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl sm:mx-24"
        style={{ maxHeight: "min(95dvh, 640px)" }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* ── Header ── */}
        <div className="flex items-center justify-between border-b border-gray-100 bg-brand-dark px-5 py-4 text-white">
          <div>
            <p className="text-xs font-medium text-blue-200">متطلبات هيئة الزكاة والضريبة والجمارك</p>
            <p className="mt-0.5 text-sm font-bold">{SAUDI_ENTITY_NAME}</p>
            <p className="mt-0.5 text-[11px] font-medium text-blue-100/90">
              {page + 1} من {total}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 hover:bg-brand-light"
            aria-label="إغلاق"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* ── Period settings (compact bar) ── */}
        <div className="grid grid-cols-2 gap-2 border-b border-gray-100 bg-gray-50 px-3 py-2.5 text-xs sm:flex sm:flex-wrap sm:items-center sm:gap-3 sm:px-5">
          <span className="col-span-2 font-medium text-gray-500 sm:col-auto">الفترة:</span>
          <label className="flex items-center gap-1 text-gray-700">
            من
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              disabled={busy}
              className="min-w-0 flex-1 rounded border border-gray-300 px-1.5 py-1 text-xs focus:border-brand-light focus:outline-none sm:flex-none"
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
              className="min-w-0 flex-1 rounded border border-gray-300 px-1.5 py-1 text-xs focus:border-brand-light focus:outline-none sm:flex-none"
              dir="ltr"
            />
          </label>
        </div>

        {/* ── Page content ── */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
          {/* Requirement number + format badge */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
            <div className="flex items-start gap-2 sm:items-center sm:gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-dark text-base font-bold text-white sm:size-10">
                {req.num}
              </span>
              <h2 className="text-sm font-bold leading-snug text-gray-900">{req.title}</h2>
            </div>
            <span
              className={`self-start shrink-0 rounded-full px-2.5 py-1 text-xs font-bold sm:self-auto ${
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

          {/* رصيد أول المدة — يظهر فقط في ميزان المراجعة والذمم */}
          {needsOpeningBalance && (
            <div className="mt-4 rounded-xl border border-brand-dark/20 bg-blue-50 p-3">
              <label className="mb-1.5 block text-xs font-semibold text-brand-dark">
                رصيد أول المدة (اختياري)
              </label>
              <p className="mb-2 text-[11px] text-gray-500">
                أدخل الرصيد الإجمالي المرحَّل من الفترة السابقة. لا يمكن استرداده تلقائياً من النظام.
              </p>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                disabled={busy}
                placeholder="0.00"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 disabled:opacity-60"
                dir="ltr"
              />
            </div>
          )}

        </div>

        {/* ── Footer: download + dots ── */}
        <div className="border-t border-gray-100 px-4 py-3 sm:px-5 sm:py-4">
          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-dark px-2 py-2.5 text-xs font-bold text-white transition hover:bg-brand-accent disabled:opacity-60 sm:text-sm"
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Download className="size-4" />
            )}
            <span className="line-clamp-1">
              {busy ? "جاري إنشاء الملف…" : `تنزيل ${req.format} — ${req.title.split("(")[0]!.trim()}`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleDownloadAll()}
            disabled={busy}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-brand-dark bg-white py-2.5 text-xs font-bold text-brand-dark transition hover:bg-blue-50 disabled:opacity-60 sm:text-sm"
          >
            <Archive className="size-4" />
            تنزيل جميع المتطلبات في ملف ZIP واحد
          </button>

          {/* Mobile nav row: prev — dots — next */}
          <div className="mt-3 flex items-center justify-between gap-2 sm:justify-center">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(p - 1, 0))}
              disabled={isFirst || busy}
              aria-label="السابق"
              className="rounded-full bg-gray-100 p-1.5 text-brand-dark transition hover:bg-blue-50 disabled:opacity-30 sm:hidden"
            >
              <ChevronRight className="size-4" />
            </button>

            <div className="flex flex-1 justify-center gap-1.5 sm:flex-none">
              {REQUIREMENTS.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setPage(i)}
                  className={`rounded-full transition-all ${
                    i === page
                      ? "h-2 w-5 bg-brand-dark"
                      : "size-2 bg-gray-300 hover:bg-gray-400"
                  }`}
                  aria-label={`الصفحة ${i + 1}`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => setPage((p) => Math.min(p + 1, total - 1))}
              disabled={isLast || busy}
              aria-label="التالي"
              className="rounded-full bg-gray-100 p-1.5 text-brand-dark transition hover:bg-blue-50 disabled:opacity-30 sm:hidden"
            >
              <ChevronLeft className="size-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
