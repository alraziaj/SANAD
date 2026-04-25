"use client";

import { useMemo, useState } from "react";
import { FileDown, FileSpreadsheet, FileText, FolderDown, Loader2, Send, X } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import type { DashboardStatsPayload } from "@/backend/actions/stats-actions";
import { StatsExcelExportDialog } from "@/components/dashboard/stats-excel-export-dialog";
import { AccountStatementDialog } from "@/components/dashboard/account-statement-dialog";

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
  const router = useRouter();
  const [excelOpen, setExcelOpen] = useState(false);
  const [taxOpen, setTaxOpen] = useState(false);
  const [taxFrom, setTaxFrom] = useState(() => initialStats.range.startIso.slice(0, 10));
  const [taxTo, setTaxTo] = useState(() => initialStats.range.endIso.slice(0, 10));
  const [taxCurrency, setTaxCurrency] = useState<string>(() => {
    const prefers = initialStats.availableCurrencies?.[0];
    return prefers || "SAR";
  });
  const [taxBusy, setTaxBusy] = useState(false);

  const [paymentsDocsOpen, setPaymentsDocsOpen] = useState(false);
  const [paymentsDocsFrom, setPaymentsDocsFrom] = useState(() => initialStats.range.startIso.slice(0, 10));
  const [paymentsDocsTo, setPaymentsDocsTo] = useState(() => initialStats.range.endIso.slice(0, 10));
  const [paymentsDocsBusy, setPaymentsDocsBusy] = useState(false);

  const [acctStmtOpen, setAcctStmtOpen] = useState(false);

  const availableCurrencies = useMemo(() => {
    const s = new Set<string>(initialStats.availableCurrencies || []);
    // Ensure we always allow the two main targets.
    s.add("SAR");
    s.add("BHD");
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [initialStats.availableCurrencies]);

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
      const qs = new URLSearchParams({ from: taxFrom, to: taxTo, currency: cur });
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
      const qs = new URLSearchParams({ from: paymentsDocsFrom, to: paymentsDocsTo, supplier: "ALL" });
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
      downloadBlob(blob, "مستندات المدفوعات.zip");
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
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTaxOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-brand-dark shadow-sm hover:bg-gray-50"
        >
          <FileText className="h-5 w-5 text-brand-light" aria-hidden />
          إصدار تقرير ضريبي
        </button>

        <button
          type="button"
          onClick={() => setPaymentsDocsOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-brand-dark shadow-sm hover:bg-gray-50"
        >
          <FolderDown className="h-5 w-5 text-brand-light" aria-hidden />
          مستندات المدفوعات
        </button>

        <button
          type="button"
          onClick={() => setExcelOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-brand-dark shadow-sm hover:bg-gray-50"
        >
          <FileSpreadsheet className="h-5 w-5 text-brand-light" aria-hidden />
          إصدار تقرير اكسل
        </button>

        <button
          type="button"
          onClick={() => setAcctStmtOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-brand-dark shadow-sm hover:bg-gray-50"
        >
          <FileDown className="h-5 w-5 text-brand-light" aria-hidden />
          كشف حساب
        </button>

        <button
          type="button"
          onClick={() => router.push("/dashboard/invoices?bulk=1")}
          className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 shadow-sm hover:bg-emerald-100"
        >
          <Send className="h-5 w-5 text-emerald-600" aria-hidden />
          إرسال مجمع - فواتير
        </button>

        <button
          type="button"
          onClick={() => router.push("/dashboard/quotations?bulk=1")}
          className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 shadow-sm hover:bg-emerald-100"
        >
          <Send className="h-5 w-5 text-emerald-600" aria-hidden />
          إرسال مجمع - عروض أسعار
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

      {taxOpen ? (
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
                  إصدار تقرير ضريبي
                </h2>
                <p className="mt-1 text-sm text-gray-600">
                  اختر الفترة والعملة لتوليد ملف PDF يحتوي على ضريبة المخرجات/المدخلات والرصيد النهائي.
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
                <select
                  value={taxCurrency}
                  onChange={(e) => setTaxCurrency(e.target.value)}
                  disabled={taxBusy}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
                >
                  {availableCurrencies.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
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

      <AccountStatementDialog
        open={acctStmtOpen}
        onClose={() => setAcctStmtOpen(false)}
      />
    </div>
  );
}

