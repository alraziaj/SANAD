"use client";

import { useEffect, useMemo, useState } from "react";
import { Archive, FileDown, FileSpreadsheet, FileText, FolderDown, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import type { DashboardStatsPayload } from "@/backend/actions/stats-actions";
import { StatsExcelExportDialog } from "@/components/dashboard/stats-excel-export-dialog";
import { AccountStatementDialog } from "@/components/dashboard/account-statement-dialog";
import { ZatcaWizardDialog } from "@/components/dashboard/zatca-wizard-dialog";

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

export function HomePageClient({ initialStats }: { initialStats: DashboardStatsPayload }) {
  const [excelOpen, setExcelOpen] = useState(false);
  const [taxOpen, setTaxOpen] = useState<"SAR" | "BHD" | false>(false);
  const [taxFrom, setTaxFrom] = useState(() => initialStats.range.startIso.slice(0, 10));
  const [taxTo, setTaxTo] = useState(() => initialStats.range.endIso.slice(0, 10));
  const [taxInvoicesScope, setTaxInvoicesScope] = useState<"ALL" | "PAID_ONLY">("ALL");
  const taxCurrency = taxOpen || "SAR";
  const [taxBusy, setTaxBusy] = useState(false);

  const [paymentsDocsOpen, setPaymentsDocsOpen] = useState(false);
  const [paymentsDocsFrom, setPaymentsDocsFrom] = useState(() => initialStats.range.startIso.slice(0, 10));
  const [paymentsDocsTo, setPaymentsDocsTo] = useState(() => initialStats.range.endIso.slice(0, 10));
  const [paymentsDocsBusy, setPaymentsDocsBusy] = useState(false);
  const [paymentsDocsSupplier, setPaymentsDocsSupplier] = useState<string>("ALL");
  const [paymentsDocsSuppliers, setPaymentsDocsSuppliers] = useState<string[]>([]);
  const [paymentsDocsSuppliersLoading, setPaymentsDocsSuppliersLoading] = useState(false);

  const [acctStmtOpen, setAcctStmtOpen] = useState(false);

  const [zatcaOpen, setZatcaOpen] = useState(false);

  const availableCurrencies = useMemo(() => {
    const s = new Set<string>(initialStats.availableCurrencies || []);
    // Ensure we always allow the two main targets.
    s.add("SAR");
    s.add("BHD");
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [initialStats.availableCurrencies]);

  useEffect(() => {
    if (!paymentsDocsOpen) return;
    if (paymentsDocsSuppliers.length > 0) return;
    let cancelled = false;
    setPaymentsDocsSuppliersLoading(true);
    fetch("/api/purchases/suppliers", { credentials: "include" })
      .then(async (res) => {
        const raw = await res.text().catch(() => "");
        let j: unknown = {};
        try {
          j = JSON.parse(raw) as unknown;
        } catch {
          j = {};
        }
        if (!res.ok) {
          const msg = (j as { error?: string })?.error;
          throw new Error(msg ?? `تعذر تحميل الجهات. (HTTP ${res.status})`);
        }
        const list = (j as { suppliers?: unknown })?.suppliers;
        const suppliers = Array.isArray(list) ? list.map((x) => String(x ?? "").trim()).filter(Boolean) : [];
        if (!cancelled) setPaymentsDocsSuppliers(suppliers);
      })
      .catch((e) => {
        if (!cancelled) toast.error(e instanceof Error ? e.message : "تعذر تحميل الجهات.");
      })
      .finally(() => {
        if (!cancelled) setPaymentsDocsSuppliersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [paymentsDocsOpen, paymentsDocsSuppliers.length]);

  async function downloadTaxReport() {
    if (!taxFrom || !taxTo) {
      toast.error("اختر الفترة (من / إلى).");
      return;
    }
    if (new Date(taxFrom) > new Date(taxTo)) {
      toast.error("تاريخ (إلى) يجب أن يكون بعد (من).");
      return;
    }
    const cur = (taxCurrency ?? "").trim().toUpperCase();
    if (!cur) {
      toast.error("اختر العملة.");
      return;
    }
    setTaxBusy(true);
    try {
      const qs = new URLSearchParams({
        from: taxFrom,
        to: taxTo,
        currency: cur,
        invoices: taxInvoicesScope,
      });
      const res = await fetch(`/api/reports/tax/pdf?${qs.toString()}`, { credentials: "include" });
      if (!res.ok) {
        const rawText = await res.text().catch(() => "");
        let msg: string | undefined;
        try {
          const j = JSON.parse(rawText) as { error?: string };
          msg = j?.error;
        } catch {
          msg = undefined;
        }
        toast.error(msg ?? `تعذر إصدار تقرير الضريبة. (HTTP ${res.status})`);
        return;
      }
      const blob = await res.blob();
      downloadBlob(blob, "تقرير الضريبة.pdf");
      toast.success("تم تنزيل تقرير الضريبة");
      setTaxOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر إصدار تقرير الضريبة.");
    } finally {
      setTaxBusy(false);
    }
  }

  async function downloadPaymentsDocs() {
    if (!paymentsDocsFrom || !paymentsDocsTo) {
      toast.error("اختر الفترة (من / إلى).");
      return;
    }
    if (new Date(paymentsDocsFrom) > new Date(paymentsDocsTo)) {
      toast.error("تاريخ (إلى) يجب أن يكون بعد (من).");
      return;
    }
    setPaymentsDocsBusy(true);
    try {
      const sup = (paymentsDocsSupplier ?? "").trim() || "ALL";
      const qs = new URLSearchParams({ from: paymentsDocsFrom, to: paymentsDocsTo, supplier: sup });
      const res = await fetch(`/api/purchases/attachments/download-all?${qs.toString()}`, { credentials: "include" });
      if (!res.ok) {
        const rawText = await res.text().catch(() => "");
        let msg: string | undefined;
        try {
          const j = JSON.parse(rawText) as { error?: string };
          msg = j?.error;
        } catch {
          msg = undefined;
        }
        toast.error(msg ?? `تعذر تنزيل المستندات. (HTTP ${res.status})`);
        return;
      }
      const blob = await res.blob();
      const filename =
        sup && sup !== "ALL" ? `مستندات المدفوعات - ${sup}.zip` : "مستندات المدفوعات.zip";
      downloadBlob(blob, filename);
      toast.success("تم تنزيل مستندات المدفوعات");
      setPaymentsDocsOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر تنزيل المستندات.");
    } finally {
      setPaymentsDocsBusy(false);
    }
  }

  return (
    <div className="mt-6 space-y-3">
      <div className="flex flex-wrap items-start gap-3">
        <button
          type="button"
          onClick={() => setTaxOpen("SAR")}
          className="group relative h-28 w-44 overflow-hidden rounded-lg bg-sky-600 p-3 text-right shadow-md transition hover:bg-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-300 sm:h-24 sm:w-40"
          aria-label="تقرير ضريبي - السعودية"
        >
          <div className="flex h-full flex-col justify-between">
            <FileText className="h-6 w-6 text-white/90" aria-hidden />
            <div>
              <div className="text-xs font-extrabold leading-snug tracking-tight text-white">تقرير ضريبي</div>
              <div className="mt-0.5 text-[10px] font-semibold text-sky-200">السعودية · SAR</div>
            </div>
          </div>
          <div className="pointer-events-none absolute -left-10 -top-10 h-24 w-24 rounded-full bg-white/15 blur-md transition group-hover:bg-white/20" />
        </button>

        <button
          type="button"
          onClick={() => setTaxOpen("BHD")}
          className="group relative h-28 w-44 overflow-hidden rounded-lg bg-sky-700 p-3 text-right shadow-md transition hover:bg-sky-800 focus:outline-none focus:ring-2 focus:ring-sky-300 sm:h-24 sm:w-40"
          aria-label="تقرير ضريبي - البحرين"
        >
          <div className="flex h-full flex-col justify-between">
            <FileText className="h-6 w-6 text-white/90" aria-hidden />
            <div>
              <div className="text-xs font-extrabold leading-snug tracking-tight text-white">تقرير ضريبي</div>
              <div className="mt-0.5 text-[10px] font-semibold text-sky-200">البحرين · BHD</div>
            </div>
          </div>
          <div className="pointer-events-none absolute -left-10 -top-10 h-24 w-24 rounded-full bg-white/15 blur-md transition group-hover:bg-white/20" />
        </button>

        <button
          type="button"
          onClick={() => setPaymentsDocsOpen(true)}
          className="group relative h-28 w-44 overflow-hidden rounded-lg bg-emerald-600 p-3 text-right shadow-md transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-300 sm:h-24 sm:w-40"
          aria-label="مستندات المدفوعات"
        >
          <div className="flex h-full flex-col justify-between">
            <FolderDown className="h-6 w-6 text-white/90" aria-hidden />
            <div className="text-xs font-extrabold leading-snug tracking-tight text-white">مستندات المدفوعات</div>
          </div>
          <div className="pointer-events-none absolute -left-10 -top-10 h-24 w-24 rounded-full bg-white/15 blur-md transition group-hover:bg-white/20" />
        </button>

        <button
          type="button"
          onClick={() => setExcelOpen(true)}
          className="group relative h-28 w-44 overflow-hidden rounded-lg bg-fuchsia-600 p-3 text-right shadow-md transition hover:bg-fuchsia-700 focus:outline-none focus:ring-2 focus:ring-fuchsia-300 sm:h-24 sm:w-40"
          aria-label="إصدار تقرير اكسل"
        >
          <div className="flex h-full flex-col justify-between">
            <FileSpreadsheet className="h-6 w-6 text-white/90" aria-hidden />
            <div className="text-xs font-extrabold leading-snug tracking-tight text-white">إصدار تقرير اكسل</div>
          </div>
          <div className="pointer-events-none absolute -left-10 -top-10 h-24 w-24 rounded-full bg-white/15 blur-md transition group-hover:bg-white/20" />
        </button>

        <button
          type="button"
          onClick={() => setAcctStmtOpen(true)}
          className="group relative h-28 w-44 overflow-hidden rounded-lg bg-amber-500 p-3 text-right shadow-md transition hover:bg-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-200 sm:h-24 sm:w-40"
          aria-label="كشف حساب"
        >
          <div className="flex h-full flex-col justify-between">
            <FileDown className="h-6 w-6 text-white/90" aria-hidden />
            <div className="text-xs font-extrabold leading-snug tracking-tight text-white">كشف حساب</div>
          </div>
          <div className="pointer-events-none absolute -left-10 -top-10 h-24 w-24 rounded-full bg-white/15 blur-md transition group-hover:bg-white/20" />
        </button>

        <button
          type="button"
          onClick={() => setZatcaOpen(true)}
          className="group relative h-28 w-44 overflow-hidden rounded-lg bg-brand-dark p-3 text-right shadow-md transition hover:bg-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-light sm:h-24 sm:w-40"
          aria-label="تحميل متطلبات الهيئة"
        >
          <div className="flex h-full flex-col justify-between">
            <Archive className="h-6 w-6 text-white/90" aria-hidden />
            <div className="text-xs font-extrabold leading-snug tracking-tight text-white">تحميل متطلبات الهيئة</div>
          </div>
          <div className="pointer-events-none absolute -left-10 -top-10 h-24 w-24 rounded-full bg-white/15 blur-md transition group-hover:bg-white/20" />
        </button>
      </div>

      <StatsExcelExportDialog
        open={excelOpen}
        onClose={() => setExcelOpen(false)}
        availableCurrencies={availableCurrencies}
        defaultCurrency={initialStats.currencyFilter || "ALL"}
        defaultPreset={"custom"}
        defaultCustomFrom={initialStats.range.startIso.slice(0, 10)}
        defaultCustomTo={initialStats.range.endIso.slice(0, 10)}
      />

      {taxOpen !== false ? (
        <div
          className="fixed inset-0 z-[2147483647] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tax-report-title"
          dir="rtl"
          lang="ar"
        >
          <button
            type="button"
            className="absolute inset-0 cursor-default bg-slate-900/55 backdrop-blur-[2px]"
            aria-label="إغلاق"
            onClick={() => setTaxOpen(false)}
          />
          <div
            className="relative z-10 w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-xl"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="tax-report-title" className="text-lg font-bold text-brand-dark">
                  تقرير ضريبي —{" "}
                  {taxOpen === "SAR" ? "مؤسسة التميز لاين · السعودية" : "التميز للتجارة · البحرين"}
                </h2>
                <p className="mt-1 text-sm text-gray-600">
                  اختر الفترة لتوليد ملف PDF لضريبة المخرجات/المدخلات والرصيد النهائي.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTaxOpen(false)}
                className="shrink-0 rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                aria-label="إغلاق"
                disabled={taxBusy}
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-sm font-medium text-gray-800">الفواتير</label>
                <select
                  value={taxInvoicesScope}
                  onChange={(e) => setTaxInvoicesScope(e.target.value === "PAID_ONLY" ? "PAID_ONLY" : "ALL")}
                  disabled={taxBusy}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
                >
                  <option value="ALL">جميع الفواتير (يشمل المسودات DINV)</option>
                  <option value="PAID_ONLY">المدفوعة فقط (المؤكدة)</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-800">من</label>
                <input
                  type="date"
                  value={taxFrom}
                  onChange={(e) => setTaxFrom(e.target.value)}
                  disabled={taxBusy}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-800">إلى</label>
                <input
                  type="date"
                  value={taxTo}
                  onChange={(e) => setTaxTo(e.target.value)}
                  disabled={taxBusy}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-sm font-medium text-gray-800">العملة</label>
                <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-semibold text-gray-700">
                  {taxOpen}
                  <span className="text-xs font-normal text-gray-400">
                    — {taxOpen === "SAR" ? "المملكة العربية السعودية" : "مملكة البحرين"}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-gray-200 pt-4">
              <button
                type="button"
                disabled={taxBusy}
                onClick={() => setTaxOpen(false)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={taxBusy}
                onClick={() => void downloadTaxReport()}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-50"
              >
                {taxBusy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                {taxBusy ? "جاري الإصدار…" : "تنزيل PDF"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {paymentsDocsOpen ? (
        <div
          className="fixed inset-0 z-[2147483647] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="payments-docs-title"
          dir="rtl"
          lang="ar"
        >
          <button
            type="button"
            className="absolute inset-0 cursor-default bg-slate-900/55 backdrop-blur-[2px]"
            aria-label="إغلاق"
            onClick={() => setPaymentsDocsOpen(false)}
          />
          <div className="relative z-10 w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="payments-docs-title" className="text-lg font-bold text-brand-dark">
                  مستندات المدفوعات
                </h2>
                <p className="mt-1 text-sm text-gray-600">اختر الفترة لتنزيل ملف ZIP يحتوي على كل المرفقات للمدفوعات.</p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentsDocsOpen(false)}
                className="shrink-0 rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                aria-label="إغلاق"
                disabled={paymentsDocsBusy}
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-sm font-medium text-gray-800">الجهة</label>
                <select
                  value={paymentsDocsSupplier}
                  onChange={(e) => setPaymentsDocsSupplier(e.target.value)}
                  disabled={paymentsDocsBusy || paymentsDocsSuppliersLoading}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 disabled:opacity-60"
                >
                  <option value="ALL">كل الجهات</option>
                  {paymentsDocsSuppliers.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-800">من</label>
                <input
                  type="date"
                  value={paymentsDocsFrom}
                  onChange={(e) => setPaymentsDocsFrom(e.target.value)}
                  disabled={paymentsDocsBusy}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-800">إلى</label>
                <input
                  type="date"
                  value={paymentsDocsTo}
                  onChange={(e) => setPaymentsDocsTo(e.target.value)}
                  disabled={paymentsDocsBusy}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
                />
              </div>
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-gray-200 pt-4">
              <button
                type="button"
                disabled={paymentsDocsBusy}
                onClick={() => setPaymentsDocsOpen(false)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={paymentsDocsBusy}
                onClick={() => void downloadPaymentsDocs()}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-50"
              >
                {paymentsDocsBusy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                {paymentsDocsBusy ? "جاري التجهيز…" : "تنزيل ZIP"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <ZatcaWizardDialog
        open={zatcaOpen}
        onClose={() => setZatcaOpen(false)}
        availableCurrencies={availableCurrencies}
      />

      <AccountStatementDialog
        open={acctStmtOpen}
        onClose={() => setAcctStmtOpen(false)}
      />
    </div>
  );
}

