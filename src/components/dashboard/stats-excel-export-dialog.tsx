"use client";

import { exportStatsReportExcel } from "@/backend/actions/stats-export-actions";
import { getClientOptions } from "@/backend/actions/client-actions";
import type { StatsPeriodPreset } from "@/frontend/stats/dashboard-stats-range";
import { FileDown, Loader2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

const PRESETS: { id: StatsPeriodPreset; label: string }[] = [
  { id: "day", label: "اليوم" },
  { id: "week", label: "الأسبوع" },
  { id: "month", label: "الشهر" },
  { id: "year", label: "السنة" },
  { id: "custom", label: "مخصص (من — إلى)" },
];

function downloadBase64File(base64: string, mime: string, filename: string) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const blob = new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

type ClientOpt = { id: string; name: string; company: string | null };

type Props = {
  open: boolean;
  onClose: () => void;
  availableCurrencies: string[];
  /** "ALL" أو رمز عملة */
  defaultCurrency: string;
  defaultPreset: StatsPeriodPreset;
  defaultCustomFrom: string;
  defaultCustomTo: string;
};

export function StatsExcelExportDialog({
  open,
  onClose,
  availableCurrencies,
  defaultCurrency,
  defaultPreset,
  defaultCustomFrom,
  defaultCustomTo,
}: Props) {
  const [currency, setCurrency] = useState(defaultCurrency);
  const [docType, setDocType] = useState<"ALL" | "STANDARD" | "STORAGE" | "SHIPPING">("ALL");
  const [clientMode, setClientMode] = useState<"all" | "one">("all");
  const [clientId, setClientId] = useState("");
  const [periodMode, setPeriodMode] = useState<"all" | "range">("range");
  const [preset, setPreset] = useState<StatsPeriodPreset>(defaultPreset);
  const [customFrom, setCustomFrom] = useState(defaultCustomFrom);
  const [customTo, setCustomTo] = useState(defaultCustomTo);
  const [clients, setClients] = useState<ClientOpt[]>([]);
  const [clientsLoading, setClientsLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const loadClients = useCallback(async () => {
    setClientsLoading(true);
    try {
      const r = await getClientOptions({ limit: 500 });
      if (r.success) setClients(r.data);
    } catch {
      toast.error("تعذر تحميل قائمة العملاء");
    } finally {
      setClientsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setCurrency(defaultCurrency);
    setPreset(defaultPreset);
    setCustomFrom(defaultCustomFrom);
    setCustomTo(defaultCustomTo);
    setPeriodMode("range");
    setDocType("ALL");
    setClientMode("all");
    setClientId("");
    void loadClients();
  }, [open, defaultCurrency, defaultPreset, defaultCustomFrom, defaultCustomTo, loadClients]);

  async function handleExport() {
    setExporting(true);
    try {
      const r = await exportStatsReportExcel({
        currency,
        docType,
        clientMode,
        clientId: clientMode === "one" ? clientId : undefined,
        periodMode,
        preset,
        from: preset === "custom" ? customFrom : undefined,
        to: preset === "custom" ? customTo : undefined,
      });
      if (!r.success) {
        toast.error(r.error);
        return;
      }
      downloadBase64File(r.base64, r.mimeType, r.filename);
      toast.success("تم تنزيل ملف Excel");
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر التصدير");
    } finally {
      setExporting(false);
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[2147483647] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stats-excel-export-title"
      dir="rtl"
      lang="ar"
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default bg-slate-900/55 backdrop-blur-[2px]"
        aria-label="إغلاق"
        onClick={onClose}
      />
      <div
        className="relative z-10 max-h-[min(90dvh,calc(100dvh-2rem))] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="stats-excel-export-title" className="text-lg font-bold text-brand-dark">
              تصدير تقرير Excel
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-gray-600">
              نزّل كشوف الفواتير وعروض الأسعار حسب العملة والعميل والفترة. يتضمّن الملف ورقة «معلومات» توضح
              الفلاتر المستخدمة.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg p-2 text-gray-500 hover:bg-gray-100"
            aria-label="إغلاق"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-800">العملة</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              disabled={exporting}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
            >
              <option value="ALL">الكل (كل عملة في عمودها)</option>
              {availableCurrencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-800">نوع الفاتورة</label>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as typeof docType)}
              disabled={exporting}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
            >
              <option value="ALL">جميع الأنواع</option>
              <option value="STANDARD">فاتورة عادية</option>
              <option value="STORAGE">فاتورة تخزين</option>
              <option value="SHIPPING">فاتورة شحن</option>
            </select>
          </div>

          <div>
            <p className="mb-1.5 text-sm font-medium text-gray-800">العميل</p>
            <div className="flex flex-col gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                <input
                  type="radio"
                  name="client-scope"
                  checked={clientMode === "all"}
                  onChange={() => {
                    setClientMode("all");
                    setClientId("");
                  }}
                  disabled={exporting}
                  className="text-brand-light focus:ring-brand-light"
                />
                جميع العملاء
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                <input
                  type="radio"
                  name="client-scope"
                  checked={clientMode === "one"}
                  onChange={() => setClientMode("one")}
                  disabled={exporting}
                  className="text-brand-light focus:ring-brand-light"
                />
                عميل محدد
              </label>
            </div>
            {clientMode === "one" ? (
              <div className="mt-2">
                <select
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  disabled={exporting || clientsLoading}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
                >
                  <option value="">— اختر العميل —</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.company?.trim() ? ` — ${c.company}` : ""}
                    </option>
                  ))}
                </select>
                {clientsLoading ? (
                  <p className="mt-1 text-xs text-gray-500">جاري تحميل العملاء…</p>
                ) : null}
              </div>
            ) : null}
          </div>

          <div>
            <p className="mb-1.5 text-sm font-medium text-gray-800">الفترة الزمنية</p>
            <div className="flex flex-col gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                <input
                  type="radio"
                  name="period-mode"
                  checked={periodMode === "range"}
                  onChange={() => setPeriodMode("range")}
                  disabled={exporting}
                  className="text-brand-light focus:ring-brand-light"
                />
                فترة محددة (يوم / أسبوع / شهر / سنة / مخصص)
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                <input
                  type="radio"
                  name="period-mode"
                  checked={periodMode === "all"}
                  onChange={() => setPeriodMode("all")}
                  disabled={exporting}
                  className="text-brand-light focus:ring-brand-light"
                />
                كل المعاملات (بدون تقييد بالتاريخ)
              </label>
            </div>

            {periodMode === "range" ? (
              <div className="mt-3 space-y-2 rounded-xl border border-gray-200 bg-gray-50/80 p-3">
                <div className="flex flex-wrap gap-2">
                  {PRESETS.map(({ id, label }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPreset(id)}
                      disabled={exporting}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                        preset === id
                          ? "bg-brand-dark text-white"
                          : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {preset === "custom" ? (
                  <div className="mt-2 flex flex-wrap items-end gap-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-gray-600">من</label>
                      <input
                        type="date"
                        value={customFrom}
                        onChange={(e) => setCustomFrom(e.target.value)}
                        disabled={exporting}
                        className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm font-english"
                        dir="ltr"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-gray-600">إلى</label>
                      <input
                        type="date"
                        value={customTo}
                        onChange={(e) => setCustomTo(e.target.value)}
                        disabled={exporting}
                        className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm font-english"
                        dir="ltr"
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-gray-200 pt-4">
          <button
            type="button"
            disabled={exporting}
            onClick={onClose}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            إلغاء
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExport()}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-50"
          >
            {exporting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <FileDown className="size-4" aria-hidden />
            )}
            {exporting ? "جاري التنزيل…" : "تنزيل Excel"}
          </button>
        </div>
      </div>
    </div>
  );
}
