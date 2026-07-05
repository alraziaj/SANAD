"use client";

import { useEffect, useMemo, useState } from "react";
import {
  FolderArchive,
  Landmark,
  Loader2,
  ScrollText,
  Sheet,
  ShieldCheck,
  X,
} from "lucide-react";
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
  const [paymentsDocsCompany, setPaymentsDocsCompany] = useState<"ALL" | "SAUDI" | "BAHRAIN">("ALL");
  const [paymentsDocsCostCenter, setPaymentsDocsCostCenter] = useState<string>("ALL");
  const [paymentsDocsGeneralClientId, setPaymentsDocsGeneralClientId] = useState<string>("");
  const [paymentsDocsGeneralLabels, setPaymentsDocsGeneralLabels] = useState<{
    ALL: string;
    SAUDI: string;
    BAHRAIN: string;
  } | null>(null);
  const [paymentsDocsCostCenters, setPaymentsDocsCostCenters] = useState<Array<{ id: string; label: string }>>([]);
  const [paymentsDocsCostCentersLoading, setPaymentsDocsCostCentersLoading] = useState(false);

  const [acctStmtOpen, setAcctStmtOpen] = useState(false);

  const [zatcaOpen, setZatcaOpen] = useState(false);

  const availableCurrencies = useMemo(() => {
    const s = new Set<string>(initialStats.availableCurrencies || []);
    // Ensure we always allow the two main targets.
    s.add("SAR");
    s.add("BHD");
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [initialStats.availableCurrencies]);

  // ZATCA is Saudi-only — hide the button unless the user actually has SAR data.
  const hasSaudiData = useMemo(
    () => (initialStats.availableCurrencies ?? []).some((c) => String(c).trim().toUpperCase() === "SAR"),
    [initialStats.availableCurrencies],
  );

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

  useEffect(() => {
    if (!paymentsDocsOpen) return;
    if (paymentsDocsCostCenters.length > 0 || paymentsDocsGeneralClientId) return;
    let cancelled = false;
    setPaymentsDocsCostCentersLoading(true);
    fetch("/api/purchases/cost-centers", { credentials: "include" })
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
          throw new Error(msg ?? `تعذر تحميل مراكز التكلفة. (HTTP ${res.status})`);
        }
        const data = j as {
          generalClientId?: string;
          generalLabels?: { ALL: string; SAUDI: string; BAHRAIN: string };
          costCenters?: Array<{ id: string; label: string }>;
        };
        if (!cancelled) {
          setPaymentsDocsGeneralClientId(String(data.generalClientId ?? ""));
          setPaymentsDocsGeneralLabels(data.generalLabels ?? null);
          setPaymentsDocsCostCenters(Array.isArray(data.costCenters) ? data.costCenters : []);
        }
      })
      .catch((e) => {
        if (!cancelled) toast.error(e instanceof Error ? e.message : "تعذر تحميل مراكز التكلفة.");
      })
      .finally(() => {
        if (!cancelled) setPaymentsDocsCostCentersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [paymentsDocsOpen, paymentsDocsCostCenters.length, paymentsDocsGeneralClientId]);

  const paymentsDocsGeneralCostCenterLabel = useMemo(() => {
    if (!paymentsDocsGeneralLabels) return "مدفوعات لـ(التميز — مركز التكلفة العام)";
    return paymentsDocsGeneralLabels[paymentsDocsCompany] ?? paymentsDocsGeneralLabels.ALL;
  }, [paymentsDocsGeneralLabels, paymentsDocsCompany]);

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
      const qs = new URLSearchParams({
        from: paymentsDocsFrom,
        to: paymentsDocsTo,
        supplier: sup,
        company: paymentsDocsCompany,
        costCenter: paymentsDocsCostCenter || "ALL",
      });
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
    <div className="mt-4 space-y-6 sm:mt-6">
      <section>
        <div className="me-auto w-full max-w-2xl">
          <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:gap-4">
          <ActionCard
            onClick={() => setTaxOpen("SAR")}
            icon={Landmark}
            accent="sky"
            title="تقرير ضريبي SAR"
            ariaLabel="تقرير ضريبي - السعودية"
          />
          <ActionCard
            onClick={() => setTaxOpen("BHD")}
            icon={Landmark}
            accent="sky"
            title="تقرير ضريبي BHD"
            ariaLabel="تقرير ضريبي - البحرين"
          />
          <ActionCard
            onClick={() => setPaymentsDocsOpen(true)}
            icon={FolderArchive}
            accent="sky"
            title="مستندات المدفوعات"
            ariaLabel="مستندات المدفوعات"
          />
          <ActionCard
            onClick={() => setExcelOpen(true)}
            icon={Sheet}
            accent="sky"
            title="إصدار تقرير اكسل"
            ariaLabel="إصدار تقرير اكسل"
          />
          <ActionCard
            onClick={() => setAcctStmtOpen(true)}
            icon={ScrollText}
            accent="sky"
            title="كشف حساب"
            ariaLabel="كشف حساب"
          />
          {hasSaudiData ? (
            <ActionCard
              onClick={() => setZatcaOpen(true)}
              icon={ShieldCheck}
              accent="sky"
              title="متطلبات الهيئة"
              ariaLabel="تحميل متطلبات الهيئة"
            />
          ) : null}
          </div>
        </div>
      </section>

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
                <p className="mt-1 text-sm text-gray-600">
                  اختر مركز التكلفة والجهة والفترة لتنزيل ملف ZIP يحتوي على المستندات المرافقة للمدفوعات.
                </p>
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
                <label className="mb-1.5 block text-sm font-medium text-gray-800">الشركة</label>
                <select
                  value={paymentsDocsCompany}
                  onChange={(e) => setPaymentsDocsCompany(e.target.value as "ALL" | "SAUDI" | "BAHRAIN")}
                  disabled={paymentsDocsBusy}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
                >
                  <option value="ALL">كل الشركات</option>
                  <option value="SAUDI">مؤسسة التميز لاين (السعودية · SAR)</option>
                  <option value="BAHRAIN">التميز للتجارة العامة والخدمات اللوجستية (البحرين · BHD)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-sm font-medium text-gray-800">مركز التكلفة</label>
                <select
                  value={paymentsDocsCostCenter}
                  onChange={(e) => setPaymentsDocsCostCenter(e.target.value)}
                  disabled={paymentsDocsBusy || paymentsDocsCostCentersLoading}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 disabled:opacity-60"
                >
                  <option value="ALL">كل مراكز التكلفة</option>
                  {paymentsDocsGeneralClientId ? (
                    <option value={paymentsDocsGeneralClientId}>{paymentsDocsGeneralCostCenterLabel}</option>
                  ) : null}
                  {paymentsDocsCostCenters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-sm font-medium text-gray-800">الجهة (المورد)</label>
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

type AccentKey = "sky" | "indigo" | "emerald" | "green" | "amber" | "violet";

const ACCENT_CLASSES: Record<AccentKey, { tile: string; hoverTile: string; border: string; ring: string; glow: string }> = {
  sky:     { tile: "bg-sky-50 text-sky-400 ring-sky-100",            hoverTile: "group-hover:bg-sky-100 group-hover:text-sky-500",         border: "border-sky-200 hover:border-sky-400",         ring: "focus-visible:ring-sky-200",     glow: "hover:shadow-[inset_0_1px_0_rgba(255,255,255,1),0_10px_20px_-6px_rgba(14,165,233,0.25),0_24px_40px_-12px_rgba(14,165,233,0.35)]" },
  indigo:  { tile: "bg-indigo-50 text-indigo-400 ring-indigo-100",   hoverTile: "group-hover:bg-indigo-100 group-hover:text-indigo-500",   border: "border-indigo-200 hover:border-indigo-400",   ring: "focus-visible:ring-indigo-200",  glow: "hover:shadow-[inset_0_1px_0_rgba(255,255,255,1),0_10px_20px_-6px_rgba(99,102,241,0.25),0_24px_40px_-12px_rgba(99,102,241,0.35)]" },
  emerald: { tile: "bg-emerald-50 text-emerald-400 ring-emerald-100", hoverTile: "group-hover:bg-emerald-100 group-hover:text-emerald-500", border: "border-emerald-200 hover:border-emerald-400", ring: "focus-visible:ring-emerald-200", glow: "hover:shadow-[inset_0_1px_0_rgba(255,255,255,1),0_10px_20px_-6px_rgba(16,185,129,0.25),0_24px_40px_-12px_rgba(16,185,129,0.35)]" },
  green:   { tile: "bg-green-50 text-green-400 ring-green-100",      hoverTile: "group-hover:bg-green-100 group-hover:text-green-500",     border: "border-green-200 hover:border-green-400",     ring: "focus-visible:ring-green-200",   glow: "hover:shadow-[inset_0_1px_0_rgba(255,255,255,1),0_10px_20px_-6px_rgba(34,197,94,0.25),0_24px_40px_-12px_rgba(34,197,94,0.35)]" },
  amber:   { tile: "bg-amber-50 text-amber-400 ring-amber-100",      hoverTile: "group-hover:bg-amber-100 group-hover:text-amber-500",     border: "border-amber-200 hover:border-amber-400",     ring: "focus-visible:ring-amber-200",   glow: "hover:shadow-[inset_0_1px_0_rgba(255,255,255,1),0_10px_20px_-6px_rgba(245,158,11,0.25),0_24px_40px_-12px_rgba(245,158,11,0.35)]" },
  violet:  { tile: "bg-violet-50 text-violet-400 ring-violet-100",   hoverTile: "group-hover:bg-violet-100 group-hover:text-violet-500",   border: "border-violet-200 hover:border-violet-400",   ring: "focus-visible:ring-violet-200",  glow: "hover:shadow-[inset_0_1px_0_rgba(255,255,255,1),0_10px_20px_-6px_rgba(139,92,246,0.25),0_24px_40px_-12px_rgba(139,92,246,0.35)]" },
};

function ActionCard({
  onClick,
  icon: Icon,
  accent,
  title,
  ariaLabel,
}: {
  onClick: () => void;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  accent: AccentKey;
  title: string;
  ariaLabel: string;
}) {
  const c = ACCENT_CLASSES[accent];
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={`group relative flex aspect-square w-full min-w-0 flex-col items-start justify-between gap-2 overflow-hidden rounded-xl border bg-gradient-to-b from-sky-50 to-sky-100/70 p-2.5 text-start shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_2px_4px_-2px_rgba(15,23,42,0.08),0_8px_20px_-8px_rgba(15,23,42,0.18)] transition-all duration-300 ease-out hover:-translate-y-1.5 hover:scale-[1.03] active:translate-y-0 active:scale-100 active:shadow-[inset_0_1px_2px_rgba(15,23,42,0.08),0_1px_2px_rgba(15,23,42,0.06)] focus:outline-none focus-visible:ring-2 sm:gap-4 sm:rounded-2xl sm:p-5 ${c.border} ${c.ring} ${c.glow}`}
    >
      <span
        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ring-1 transition-all duration-300 ease-out sm:h-12 sm:w-12 sm:rounded-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_2px_4px_-2px_rgba(15,23,42,0.12)] group-hover:-translate-y-0.5 group-hover:scale-110 group-hover:rotate-[-4deg] group-hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_6px_14px_-4px_rgba(15,23,42,0.22)] ${c.tile} ${c.hoverTile}`}
      >
        <Icon className="h-4 w-4 transition-transform duration-300 group-hover:scale-110 sm:h-[22px] sm:w-[22px]" aria-hidden />
      </span>
      <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-gray-900 drop-shadow-[0_1px_0_rgba(255,255,255,0.8)] sm:text-[15px] sm:leading-snug">{title}</p>
    </button>
  );
}

