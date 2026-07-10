"use client";

import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { Plus, Receipt, X, Paperclip, Loader2, Trash2, Pencil, TrendingDown, TrendingUp, FolderDown } from "lucide-react";
import { toast } from "sonner";
import type { Purchase } from "@/generated/prisma/browser";
import { InternalCompanyEntity } from "@/generated/prisma/enums";
import { QUOTE_CURRENCY_OPTIONS as CURRENCIES } from "@/frontend/constants/quote-currencies";
import { formatDate, formatDecimal } from "@/frontend/format";
import { useDashboardModalOverlay } from "@/components/dashboard/dashboard-modal-context";
import { DashboardActionsMenu, type DashboardActionMenuItem } from "@/components/dashboard/dashboard-actions-menu";
import { ClientSearchCombobox } from "@/components/dashboard/client-search-combobox";
import { createPurchase, updatePurchase, getPurchases, getInterCompanyPaymentMirrors, deletePurchase, peekNextPurchaseNumber, getDuplicatePurchaseResolutionSummary, keepDuplicatePurchaseAction, deleteDuplicatePurchaseAction, deleteDuplicatePurchaseAndTransferAttachmentsAction } from "@/backend/actions/purchase-actions";
import type { DuplicatePurchaseGroup } from "@/backend/purchases/purchase-duplicate-resolution";
import type { InterCompanyPaymentMirrorRow } from "@/backend/actions/purchase-actions";
import { buildSupplierTaxIdMap } from "@/backend/purchases/supplier-tax-id";
import { deletePurchaseAttachment, getPurchaseAttachments } from "@/backend/actions/purchase-attachment-actions";
import { createClient } from "@/backend/actions/client-actions";
import {
  PURCHASE_ATTACHMENT_MAX_BYTES,
  PURCHASE_ATTACHMENT_MAX_PER_PURCHASE,
} from "@/backend/purchase-attachments/config";
import { internalCompanyLabelAr } from "@/frontend/constants/internal-companies";
import {
  extractUserNonVatLines,
  extractUserTaxableExtra,
  isLinkedSalesInvoiceSyncItem,
} from "@/backend/purchases/linked-sales-invoice-item";
import {
  configuredCurrencyCodes,
  convertPurchaseAmount,
  costCenterCurrencyForCompany,
} from "@/backend/purchases/linked-purchase-display";
import { resolveExchangeSettings, type ExchangeSettings } from "@/frontend/currency/exchange-rates";
import {
  DuplicatePurchasesResolutionDialog,
  type DuplicatePurchaseAction,
} from "@/components/dashboard/duplicate-purchases-resolution-dialog";

type PurchaseWithRelations = Purchase & {
  linkedSalesInvoiceId?: string | null;
  linkedSalesInvoice?: {
    id: string;
    invoiceNumber: string;
    subtotal?: number;
    taxAmount?: number;
    total?: number;
    taxRate?: number;
    currency?: string;
  } | null;
  items: Array<{ id: string; description: string; total: number; vatApplicable: boolean; sortOrder: number }>;
  attachments: Array<{ id: string }>;
  client?: {
    id: string;
    name: string;
    company: string | null;
    phone: string | null;
    linkedInternalCompany?: InternalCompanyEntity | null;
  } | null;
};

type PaymentListRow = PurchaseWithRelations | InterCompanyPaymentMirrorRow;

function isInterCompanyMirror(row: PaymentListRow): row is InterCompanyPaymentMirrorRow {
  if ("isInterCompanyMirror" in row && row.isInterCompanyMirror === true) return true;
  return Boolean((row as PurchaseWithRelations).linkedSalesInvoiceId);
}

function linkedSalesInvoiceInfo(
  row: PaymentListRow,
): { id: string; number: string } | null {
  if ("isInterCompanyMirror" in row && row.isInterCompanyMirror === true) {
    return { id: row.linkedSalesInvoiceId, number: row.linkedSalesInvoiceNumber };
  }
  const purchase = row as PurchaseWithRelations;
  if (!purchase.linkedSalesInvoiceId) return null;
  return {
    id: purchase.linkedSalesInvoiceId,
    number: purchase.linkedSalesInvoice?.invoiceNumber ?? purchase.linkedSalesInvoiceId,
  };
}

function isLegacyInterCompanyMirrorRow(row: PaymentListRow): boolean {
  return "isInterCompanyMirror" in row && row.isInterCompanyMirror === true && row.id.startsWith("ic-");
}

function purchaseIdForAttachments(row: PaymentListRow): string | null {
  if (isLegacyInterCompanyMirrorRow(row)) return null;
  return row.id;
}

function attachmentCountForRow(row: PaymentListRow): number {
  const fileCount = isLegacyInterCompanyMirrorRow(row)
    ? 0
    : ((row as PurchaseWithRelations).attachments?.length ?? 0);
  return fileCount + (linkedSalesInvoiceInfo(row) ? 1 : 0);
}

function paymentTotalBreakdown(row: PaymentListRow): {
  invoiceAmount: number;
  extrasAmount: number;
  total: number;
  currency: string;
} | null {
  if (isLegacyInterCompanyMirrorRow(row) || !linkedSalesInvoiceInfo(row)) return null;
  const purchase = row as PurchaseWithRelations;
  const items = Array.isArray(purchase.items) ? purchase.items : [];
  const extras = extractUserNonVatLines(items);
  const extrasAmount = extras.reduce((s, l) => s + l.amount, 0);
  if (extrasAmount <= 0) return null;
  const total = Number(purchase.total) || 0;
  return {
    invoiceAmount: Math.max(0, total - extrasAmount),
    extrasAmount,
    total,
    currency: purchase.currency ?? "SAR",
  };
}

function fmtMoney(n: number, cur: string) {
  return `${formatDecimal(n, 2)} ${cur}`;
}

function DualMoneyText({
  amount,
  currency,
  originalAmount,
  originalCurrency,
}: {
  amount: number;
  currency: string;
  originalAmount?: number;
  originalCurrency?: string;
}) {
  const showSecondary =
    originalCurrency &&
    originalCurrency.trim().toUpperCase() !== currency.trim().toUpperCase() &&
    originalAmount != null &&
    Number.isFinite(originalAmount);
  return (
    <span className="inline-flex flex-col items-end gap-0.5 tabular-nums leading-snug">
      <span>{fmtMoney(amount, currency)}</span>
      {showSecondary ? (
        <span className="text-[10px] font-normal text-gray-500">{fmtMoney(originalAmount, originalCurrency)}</span>
      ) : null}
    </span>
  );
}

function CurrencyAmountInput({
  value,
  onChange,
  currency,
  disabled,
  placeholder,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  currency: string;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className="relative">
      <input
        type="number"
        inputMode="decimal"
        min={0}
        step="any"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        placeholder={placeholder}
        dir="ltr"
        className={
          className ??
          "w-full rounded-lg border border-gray-300 px-3 py-2.5 pe-14 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30 disabled:bg-gray-100 disabled:text-gray-500"
        }
      />
      <span
        className="pointer-events-none absolute inset-y-0 end-0 flex items-center pe-3 text-xs font-medium text-gray-500"
        dir="ltr"
        lang="en"
      >
        {currency}
      </span>
    </div>
  );
}

function paymentDisplayCurrencies(
  row: PaymentListRow,
  saudiClientId: string,
  bahrainClientId: string,
): { displayCurrency: string; storageCurrency: string } {
  const storageCurrency = String(row.currency ?? "SAR").trim().toUpperCase();
  const company = purchaseCompanyForRow(row, saudiClientId, bahrainClientId);
  const displayCurrency = costCenterCurrencyForCompany(company);
  return { displayCurrency, storageCurrency };
}

function PaymentTotalCell({
  row,
  exchange,
  saudiClientId,
  bahrainClientId,
}: {
  row: PaymentListRow;
  exchange: ExchangeSettings;
  saudiClientId: string;
  bahrainClientId: string;
}) {
  const linked = linkedSalesInvoiceInfo(row);
  const { displayCurrency, storageCurrency } = paymentDisplayCurrencies(row, saudiClientId, bahrainClientId);
  const total = Number(row.total) || 0;

  if (linked && displayCurrency !== storageCurrency) {
    const primaryTotal = convertPurchaseAmount(total, storageCurrency, displayCurrency, exchange);
    const breakdown = paymentTotalBreakdown(row);
    if (breakdown) {
      const invoicePrimary = convertPurchaseAmount(breakdown.invoiceAmount, storageCurrency, displayCurrency, exchange);
      const extrasPrimary = convertPurchaseAmount(breakdown.extrasAmount, storageCurrency, displayCurrency, exchange);
      return (
        <div className="flex flex-col gap-0.5 tabular-nums leading-snug">
          <DualMoneyText
            amount={invoicePrimary}
            currency={displayCurrency}
            originalAmount={breakdown.invoiceAmount}
            originalCurrency={storageCurrency}
          />
          <DualMoneyText
            amount={extrasPrimary}
            currency={displayCurrency}
            originalAmount={breakdown.extrasAmount}
            originalCurrency={storageCurrency}
          />
          <DualMoneyText
            amount={primaryTotal}
            currency={displayCurrency}
            originalAmount={total}
            originalCurrency={storageCurrency}
          />
        </div>
      );
    }
    return (
      <DualMoneyText
        amount={primaryTotal}
        currency={displayCurrency}
        originalAmount={total}
        originalCurrency={storageCurrency}
      />
    );
  }

  const breakdown = paymentTotalBreakdown(row);
  const currency = row.currency ?? "SAR";
  if (!breakdown) {
    return <span className="tabular-nums text-gray-900">{fmtMoney(total, currency)}</span>;
  }
  return (
    <div className="flex flex-col gap-0.5 tabular-nums leading-snug">
      <span className="text-[11px] text-gray-600">{fmtMoney(breakdown.invoiceAmount, breakdown.currency)}</span>
      <span className="text-[11px] text-gray-600">{fmtMoney(breakdown.extrasAmount, breakdown.currency)}</span>
      <span className="font-semibold text-gray-900">{fmtMoney(breakdown.total, breakdown.currency)}</span>
    </div>
  );
}

type PaymentType =
  | "PURCHASE_INVOICE"
  | "CUSTOMS"
  | "SALARIES"
  | "ELECTRICITY"
  | "INSURANCE"
  | "RENT"
  | "AUTHORITY_FEES"
  | "CLEARANCE_FEES"
  | "OTHER";
type EntryType = "DEBIT" | "CREDIT";

const PAYMENT_TYPE_AR: Record<PaymentType, string> = {
  PURCHASE_INVOICE: "فاتورة شراء",
  CUSTOMS: "جمارك",
  SALARIES: "رواتب",
  ELECTRICITY: "كهرباء",
  INSURANCE: "تأمين",
  RENT: "إيجار",
  AUTHORITY_FEES: "رسوم هيئة",
  CLEARANCE_FEES: "رسوم تخليص",
  OTHER: "أخرى",
};

const PAYMENT_TYPES = Object.keys(PAYMENT_TYPE_AR) as PaymentType[];

function parsePaymentType(raw: unknown): PaymentType {
  if (typeof raw === "string" && PAYMENT_TYPES.includes(raw as PaymentType)) return raw as PaymentType;
  return "PURCHASE_INVOICE";
}

type PurchaseSortKey = "date-newest" | "date-oldest" | "number-desc" | "number-asc";

function purchaseNumberSortValue(purchaseNumber: string): number | null {
  const m = String(purchaseNumber ?? "").trim().match(/^PUR-(SA|BH)-(\d+)$/i);
  if (!m) return null;
  const tagRank = m[1].toUpperCase() === "SA" ? 0 : 1;
  return tagRank * 1_000_000 + Number(m[2]);
}

function comparePurchaseNumbers(a: string, b: string, direction: "asc" | "desc"): number {
  const ka = purchaseNumberSortValue(a);
  const kb = purchaseNumberSortValue(b);
  if (ka === null && kb === null) {
    return a.localeCompare(b, "en", { numeric: true });
  }
  if (ka === null) return 1;
  if (kb === null) return -1;
  return direction === "asc" ? ka - kb : kb - ka;
}

type PurchaseSavePayload = {
  clientId: string | null;
  supplierName: string;
  supplierTaxId: string | null;
  issueDate: string;
  currency: string;
  paymentType: PaymentType;
  entryType: EntryType;
  taxRate: number;
  taxableInputMode: "INCLUSIVE_TOTAL" | "VAT_ONLY" | "NON_TAX_INVOICE";
  taxableAmount: number;
  nonVatLines: Array<{ description: string; amount: number }>;
  notes: string | null;
  purchaseNumberMode?: "keep" | "reassign";
};

function purchaseTagForClientId(
  targetClientId: string,
  currency: string,
  saudiClientId: string,
  bahrainClientId: string,
): "SA" | "BH" {
  const company = purchaseCompanyForRow(
    { clientId: targetClientId, currency } as PaymentListRow,
    saudiClientId,
    bahrainClientId,
  );
  return company === "BAHRAIN" ? "BH" : "SA";
}

function computeInclusiveTax(totalAmount: number, taxRate: number) {
  const total = Math.max(0, Number(totalAmount) || 0);
  const rate = Math.max(0, Number(taxRate) || 0);
  if (!Number.isFinite(total) || !Number.isFinite(rate) || total <= 0 || rate <= 0) {
    return { subtotal: total, taxAmount: 0, total };
  }
  const divisor = 1 + rate / 100;
  const subtotal = total / divisor;
  const taxAmount = total - subtotal;
  return { subtotal, taxAmount, total };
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

type PurchaseCompany = "SAUDI" | "BAHRAIN";

function purchaseCompanyForRow(
  row: PaymentListRow,
  saudiClientId: string,
  bahrainClientId: string,
): PurchaseCompany {
  const linked = (row.client as { linkedInternalCompany?: InternalCompanyEntity | null } | null | undefined)
    ?.linkedInternalCompany;
  if (linked === InternalCompanyEntity.SAUDI) return "SAUDI";
  if (linked === InternalCompanyEntity.BAHRAIN) return "BAHRAIN";
  const clientId = row.clientId ?? row.client?.id ?? "";
  if (clientId && clientId === saudiClientId) return "SAUDI";
  if (clientId && clientId === bahrainClientId) return "BAHRAIN";
  return String(row.currency ?? "").trim().toUpperCase() === "BHD" ? "BAHRAIN" : "SAUDI";
}

function purchaseCostCenterLabelForRow(
  row: PaymentListRow,
  saudiClientId: string,
  bahrainClientId: string,
): string {
  const company = purchaseCompanyForRow(row, saudiClientId, bahrainClientId);
  return internalCompanyLabelAr(
    company === "BAHRAIN" ? InternalCompanyEntity.BAHRAIN : InternalCompanyEntity.SAUDI,
  );
}

function paymentRowSurfaceClass(p: PaymentListRow, isDuplicate: boolean): string {
  if (isDuplicate) return "bg-amber-50/80 hover:bg-amber-100/70";
  if (isInterCompanyMirror(p)) return "bg-sky-50/40 hover:bg-sky-50/70";
  return "hover:bg-gray-50/80";
}

function paymentCardSurfaceClass(p: PaymentListRow, isDuplicate: boolean): string {
  if (isDuplicate) return "border-amber-300 bg-amber-50/70";
  if (isInterCompanyMirror(p)) return "border-sky-200";
  return "border-gray-200";
}

export function PurchasesPageClient({
  initialPurchases,
  initialInterCompanyMirrors,
  clients: initialClients,
  generalClientId,
  internalCompanyClients,
  defaultCurrency,
  defaultTaxRate,
  taxRatesByCurrency,
  statsBaseCurrency,
  currencyRates,
}: {
  initialPurchases: PurchaseWithRelations[];
  initialInterCompanyMirrors: InterCompanyPaymentMirrorRow[];
  clients: Array<{ id: string; name: string; company?: string | null; phone?: string | null }>;
  generalClientId: string;
  internalCompanyClients: Record<InternalCompanyEntity, { id: string; name: string }>;
  defaultCurrency: string;
  defaultTaxRate: number;
  taxRatesByCurrency: Record<string, unknown>;
  statsBaseCurrency: string;
  currencyRates: Record<string, unknown>;
}) {
  const saudiClientId = internalCompanyClients[InternalCompanyEntity.SAUDI]?.id ?? "";
  const bahrainClientId = internalCompanyClients[InternalCompanyEntity.BAHRAIN]?.id ?? "";
  const exchangeSettings = useMemo(
    () => resolveExchangeSettings(statsBaseCurrency, currencyRates),
    [statsBaseCurrency, currencyRates],
  );
  const configuredCurrencies = useMemo(
    () => configuredCurrencyCodes(taxRatesByCurrency),
    [taxRatesByCurrency],
  );
  const defaultCostCenterClientId =
    internalCompanyClients[InternalCompanyEntity.SAUDI]?.id || generalClientId || "";
  const router = useRouter();
  const { setFullscreenModalOpen } = useDashboardModalOverlay();
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [rows, setRows] = useState<PurchaseWithRelations[]>(initialPurchases);
  const [interCompanyRows, setInterCompanyRows] =
    useState<InterCompanyPaymentMirrorRow[]>(initialInterCompanyMirrors);

  const allRows = useMemo<PaymentListRow[]>(
    () => [...rows, ...interCompanyRows],
    [rows, interCompanyRows],
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingNumber, setEditingNumber] = useState<string | null>(null);
  const [editingLinkedSalesInvoice, setEditingLinkedSalesInvoice] = useState(false);
  const [editingLinkedInvoiceSnapshot, setEditingLinkedInvoiceSnapshot] = useState<{
    subtotal: number;
    taxAmount: number;
    total: number;
    currency: string;
    invoiceNumber: string;
  } | null>(null);
  const [editingOriginalClientId, setEditingOriginalClientId] = useState<string>("");
  const [costCenterRenumberModal, setCostCenterRenumberModal] = useState<{
    oldNumber: string;
    newNumber: string;
    payload: PurchaseSavePayload;
  } | null>(null);

  const [clients, setClients] = useState(() => [...initialClients]);
  const [clientId, setClientId] = useState(() => defaultCostCenterClientId);
  const [quickAddClientOpen, setQuickAddClientOpen] = useState(false);
  const [quickAddClientName, setQuickAddClientName] = useState("");
  const [quickAddClientSaving, setQuickAddClientSaving] = useState(false);

  const [supplierName, setSupplierName] = useState("");
  const [supplierTaxId, setSupplierTaxId] = useState("");
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [currency, setCurrency] = useState<string>(() => defaultCurrency || CURRENCIES[0].code);
  const [taxRate, setTaxRate] = useState(() => {
    const cur = (defaultCurrency ?? "").trim().toUpperCase();
    const mapped = taxRatesByCurrency?.[cur];
    const n = typeof mapped === "number" ? mapped : parseFloat(String(mapped ?? ""));
    return String(Number.isFinite(n) ? n : Number.isFinite(defaultTaxRate) ? defaultTaxRate : 0);
  });
  const [notes, setNotes] = useState("");
  const [paymentType, setPaymentType] = useState<PaymentType>("PURCHASE_INVOICE");
  const [entryType, setEntryType] = useState<EntryType>("DEBIT");
  const [taxableInputMode, setTaxableInputMode] = useState<"INCLUSIVE_TOTAL" | "VAT_ONLY" | "NON_TAX_INVOICE">(
    "INCLUSIVE_TOTAL",
  );
  const [taxableAmountRaw, setTaxableAmountRaw] = useState<string>("");
  const [nonVatLines, setNonVatLines] = useState<Array<{ description: string; amountRaw: string }>>([]);

  const [attachmentsPurchase, setAttachmentsPurchase] = useState<PaymentListRow | null>(null);
  const [attachmentRows, setAttachmentRows] = useState<
    Array<{ id: string; originalName: string; mimeType: string; sizeBytes: number; createdAt: Date | string }>
  >([]);
  const [attachmentsLoading, setAttachmentsLoading] = useState(false);
  const [attachmentsBusy, setAttachmentsBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const attachmentFileInputRef = useRef<HTMLInputElement>(null);
  const supplierTaxIdManualRef = useRef(false);

  const [exportOpen, setExportOpen] = useState(false);
  const [exportSupplier, setExportSupplier] = useState<string>("ALL");
  const [exportCompany, setExportCompany] = useState<"ALL" | "SAUDI" | "BAHRAIN">("ALL");
  const [exportFrom, setExportFrom] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [exportTo, setExportTo] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [exportBusy, setExportBusy] = useState(false);

  const [filterSupplier, setFilterSupplier] = useState("");
  const [filterCurrency, setFilterCurrency] = useState("");
  const [filterCompany, setFilterCompany] = useState<"" | PurchaseCompany>("");
  const [filterPaymentType, setFilterPaymentType] = useState<"" | PaymentType>("");
  const [sortBy, setSortBy] = useState<PurchaseSortKey>("date-newest");

  const [duplicateResolutionOpen, setDuplicateResolutionOpen] = useState(false);
  const [duplicateGroups, setDuplicateGroups] = useState<DuplicatePurchaseGroup[]>([]);
  const [duplicateActionBusyId, setDuplicateActionBusyId] = useState<string | null>(null);

  const duplicatePurchaseIds = useMemo(
    () => new Set(duplicateGroups.map((g) => g.duplicate.purchaseId)),
    [duplicateGroups],
  );
  const duplicateGroupByPurchaseId = useMemo(() => {
    const map = new Map<string, DuplicatePurchaseGroup>();
    for (const group of duplicateGroups) map.set(group.duplicate.purchaseId, group);
    return map;
  }, [duplicateGroups]);

  const refreshDuplicateSummary = useCallback(async () => {
    const r = await getDuplicatePurchaseResolutionSummary();
    if (r.success) setDuplicateGroups(r.data.groups);
    else setDuplicateGroups([]);
  }, []);

  useEffect(() => {
    void refreshDuplicateSummary();
  }, [refreshDuplicateSummary]);

  useEffect(() => {
    setPortalTarget(document.getElementById("dashboard-modal-root") ?? document.body);
  }, []);

  const anyModalOpen =
    modalOpen ||
    attachmentsPurchase !== null ||
    exportOpen ||
    costCenterRenumberModal !== null ||
    duplicateResolutionOpen;
  useEffect(() => {
    setFullscreenModalOpen(anyModalOpen);
    if (anyModalOpen) document.documentElement.style.overflow = "hidden";
    else document.documentElement.style.overflow = "";
    return () => {
      document.documentElement.style.overflow = "";
      setFullscreenModalOpen(false);
    };
  }, [anyModalOpen, setFullscreenModalOpen]);

  const taxableAmount = useMemo(() => {
    const raw = taxableAmountRaw.trim().replace(",", ".");
    if (!raw) return 0;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? Math.max(0, n) : 0;
  }, [taxableAmountRaw]);

  const nonVatTotal = useMemo(() => {
    return nonVatLines.reduce((s, l) => {
      const raw = (l.amountRaw ?? "").trim().replace(",", ".");
      const n = raw ? Number.parseFloat(raw) : 0;
      return s + (Number.isFinite(n) ? Math.max(0, n) : 0);
    }, 0);
  }, [nonVatLines]);

  const totals = useMemo(() => {
    const tr = parseFloat(taxRate);
    const rate = Number.isFinite(tr) ? Math.max(0, tr) : 0;
    if (taxableInputMode === "NON_TAX_INVOICE") {
      return { subtotal: nonVatTotal, taxAmount: 0, total: nonVatTotal };
    }
    if (taxableInputMode === "VAT_ONLY") {
      const taxAmount = taxableAmount;
      const subtotal = nonVatTotal;
      const total = taxAmount + nonVatTotal;
      return { subtotal, taxAmount, total };
    }
    const taxableCalc = computeInclusiveTax(taxableAmount, rate);
    return {
      subtotal: taxableCalc.subtotal + nonVatTotal,
      taxAmount: taxableCalc.taxAmount,
      total: taxableCalc.total + nonVatTotal,
    };
  }, [taxableAmount, taxableInputMode, taxRate, nonVatTotal]);

  const linkedDisplayTotals = useMemo(() => {
    if (!editingLinkedInvoiceSnapshot) return null;
    const storageCurrency = editingLinkedInvoiceSnapshot.currency;
    const conv = (n: number) => convertPurchaseAmount(n, storageCurrency, currency, exchangeSettings);
    const invoiceSubtotal = conv(editingLinkedInvoiceSnapshot.subtotal);
    const invoiceTaxAmount = conv(editingLinkedInvoiceSnapshot.taxAmount);
    const invoiceTotal = conv(editingLinkedInvoiceSnapshot.total);
    return {
      currency,
      storageCurrency,
      invoiceSubtotal,
      invoiceTaxAmount,
      invoiceTotal,
      invoiceSubtotalOriginal: editingLinkedInvoiceSnapshot.subtotal,
      invoiceTaxAmountOriginal: editingLinkedInvoiceSnapshot.taxAmount,
      invoiceTotalOriginal: editingLinkedInvoiceSnapshot.total,
      userExtraSubtotal: totals.subtotal,
      userExtraTax: totals.taxAmount,
      userExtraTotal: totals.total,
      subtotal: invoiceSubtotal + totals.subtotal,
      taxAmount: invoiceTaxAmount + totals.taxAmount,
      total: invoiceTotal + totals.total,
      totalOriginal:
        editingLinkedInvoiceSnapshot.total +
        convertPurchaseAmount(totals.total, currency, storageCurrency, exchangeSettings),
    };
  }, [editingLinkedInvoiceSnapshot, totals, currency, exchangeSettings]);

  const supplierNameSuggestions = useMemo(() => {
    const unique = new Set<string>();
    for (const r of allRows) {
      const n = String(r.supplierName ?? "").trim();
      if (n) unique.add(n);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, "ar"));
  }, [allRows]);

  const supplierTaxByName = useMemo(
    () =>
      buildSupplierTaxIdMap(
        rows.map((r) => ({
          supplierName: r.supplierName,
          supplierTaxId: (r as unknown as { supplierTaxId?: string | null }).supplierTaxId,
          issueDate: r.issueDate,
        })),
      ),
    [rows],
  );

  function applySupplierName(next: string, opts?: { forceTaxLookup?: boolean }) {
    setSupplierName(next);
    const trimmed = next.trim();
    if (!trimmed) return;
    if (opts?.forceTaxLookup || !supplierTaxIdManualRef.current) {
      const known = supplierTaxByName.get(trimmed);
      if (known) setSupplierTaxId(known);
    }
  }

  const exportSupplierOptions = useMemo(() => ["ALL", ...supplierNameSuggestions], [supplierNameSuggestions]);

  const availableCurrencies = useMemo(() => {
    const set = new Set<string>();
    for (const r of allRows) {
      const c = String(r.currency ?? "").trim().toUpperCase();
      if (c) set.add(c);
    }
    return Array.from(set).sort();
  }, [allRows]);

  const filteredRows = useMemo(() => {
    let list: PaymentListRow[] = allRows;
    if (filterSupplier) {
      list = list.filter((r) => r.supplierName === filterSupplier);
    }
    if (filterCurrency) {
      const cur = filterCurrency.trim().toUpperCase();
      list = list.filter((r) => String(r.currency ?? "").trim().toUpperCase() === cur);
    }
    if (filterCompany) {
      list = list.filter(
        (r) => purchaseCompanyForRow(r, saudiClientId, bahrainClientId) === filterCompany,
      );
    }
    if (filterPaymentType) {
      list = list.filter((r) => parsePaymentType((r as unknown as { paymentType?: unknown }).paymentType) === filterPaymentType);
    }
    return [...list].sort((a, b) => {
      if (sortBy === "number-desc") {
        return comparePurchaseNumbers(a.purchaseNumber, b.purchaseNumber, "desc");
      }
      if (sortBy === "number-asc") {
        return comparePurchaseNumbers(a.purchaseNumber, b.purchaseNumber, "asc");
      }
      const ta = new Date(a.issueDate).getTime();
      const tb = new Date(b.issueDate).getTime();
      return sortBy === "date-oldest" ? ta - tb : tb - ta;
    });
  }, [allRows, filterSupplier, filterCurrency, filterCompany, filterPaymentType, sortBy, saudiClientId, bahrainClientId]);

  const hasActiveFilters = Boolean(filterSupplier || filterCurrency || filterCompany || filterPaymentType);

  const costCenterPresetOptions = useMemo(
    () => [
      {
        id: internalCompanyClients[InternalCompanyEntity.SAUDI].id,
        label: "مدفوعات لـ(مؤسسة التميز لاين)",
      },
      {
        id: internalCompanyClients[InternalCompanyEntity.BAHRAIN].id,
        label: "مدفوعات لـ(التميز للتجارة العامة والخدمات اللوجستية)",
      },
    ],
    [internalCompanyClients],
  );

  async function downloadPaymentsAttachmentsZip() {
    if (!exportFrom || !exportTo) {
      toast.error("اختر الفترة (من / إلى).");
      return;
    }
    if (new Date(exportFrom) > new Date(exportTo)) {
      toast.error("تاريخ (إلى) يجب أن يكون بعد (من).");
      return;
    }
    setExportBusy(true);
    try {
      const qs = new URLSearchParams({
        from: exportFrom,
        to: exportTo,
        supplier: exportSupplier || "ALL",
        company: exportCompany || "ALL",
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
      const companyLabel =
        exportCompany === "SAUDI" ? "السعودية" : exportCompany === "BAHRAIN" ? "البحرين" : "";
      const supplierLabel = exportSupplier && exportSupplier !== "ALL" ? exportSupplier : "";
      const suffix = [companyLabel, supplierLabel].filter(Boolean).join(" - ");
      const filename = suffix ? `مستندات المدفوعات - ${suffix}.zip` : "مستندات المدفوعات.zip";
      downloadBlob(blob, filename);
      toast.success("تم تنزيل المستندات");
      setExportOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر تنزيل المستندات.");
    } finally {
      setExportBusy(false);
    }
  }

  async function refreshList() {
    const [r, ic] = await Promise.all([
      getPurchases({ limit: 200 }),
      getInterCompanyPaymentMirrors({ limit: 200 }),
    ]);
    if (r.success) setRows(r.data.data as PurchaseWithRelations[]);
    if (ic.success) setInterCompanyRows(ic.data);
  }

  async function handleDuplicateResolutionAction(
    group: DuplicatePurchaseGroup,
    action: DuplicatePurchaseAction,
  ) {
    if (action === "delete") {
      const ok = window.confirm(
        `حذف المدفوعات المكررة ${group.duplicate.purchaseNumber}؟ سيتم نقلها إلى المحذوفات.`,
      );
      if (!ok) return;
    }
    if (action === "delete_transfer") {
      const ok = window.confirm(
        `حذف ${group.duplicate.purchaseNumber} ونقل ${group.duplicate.attachmentCount} مرفق(ات) إلى ${group.linked.purchaseNumber}؟`,
      );
      if (!ok) return;
    }

    setDuplicateActionBusyId(group.duplicate.purchaseId);
    try {
      const result =
        action === "keep"
          ? await keepDuplicatePurchaseAction(group.duplicate.purchaseId)
          : action === "delete_transfer"
            ? await deleteDuplicatePurchaseAndTransferAttachmentsAction(
                group.duplicate.purchaseId,
                group.linked.purchaseId,
              )
            : await deleteDuplicatePurchaseAction(group.duplicate.purchaseId);

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      if (action === "keep") toast.success("تم الإبقاء على المدفوعات");
      else if (action === "delete_transfer") toast.success("تم الحذف ونقل المرفقات");
      else toast.success("تم حذف المدفوعات المكررة");

      await refreshList();
      await refreshDuplicateSummary();
    } finally {
      setDuplicateActionBusyId(null);
    }
  }

  async function keepDuplicateFromRow(purchaseId: string) {
    const group = duplicateGroupByPurchaseId.get(purchaseId);
    if (!group) return;
    await handleDuplicateResolutionAction(group, "keep");
  }

  async function requestDeletePurchase(p: PaymentListRow) {
    if (isLegacyInterCompanyMirrorRow(p) || linkedSalesInvoiceInfo(p)) return;
    const purchase = p as PurchaseWithRelations;
    const ok = window.confirm(`حذف المدفوعات ${purchase.purchaseNumber}؟ سيتم حذف المرفقات نهائياً.`);
    if (!ok) return;
    setDeletingId(purchase.id);
    try {
      const r = await deletePurchase(purchase.id);
      if (!r.success) {
        toast.error(r.error);
        return;
      }
      toast.success("تم حذف المدفوعات");
      await refreshList();
    } finally {
      setDeletingId(null);
    }
  }

  function resetForm() {
    setClientId(defaultCostCenterClientId);
    setQuickAddClientOpen(false);
    setQuickAddClientName("");
    setSupplierName("");
    setSupplierTaxId("");
    supplierTaxIdManualRef.current = false;
    setIssueDate(new Date().toISOString().slice(0, 10));
    setCurrency(defaultCurrency || CURRENCIES[0].code);
    const code = (defaultCurrency ?? "").trim().toUpperCase();
    const mapped = taxRatesByCurrency?.[code];
    const n = typeof mapped === "number" ? mapped : parseFloat(String(mapped ?? ""));
    setTaxRate(String(Number.isFinite(n) ? n : Number.isFinite(defaultTaxRate) ? defaultTaxRate : 0));
    setNotes("");
    setPaymentType("PURCHASE_INVOICE");
    setEntryType("DEBIT");
    setTaxableInputMode("INCLUSIVE_TOTAL");
    setTaxableAmountRaw("");
    setNonVatLines([]);
    setEditingId(null);
    setEditingNumber(null);
    setEditingLinkedSalesInvoice(false);
    setEditingLinkedInvoiceSnapshot(null);
    setEditingOriginalClientId("");
    setCostCenterRenumberModal(null);
  }

  function openAdd() {
    resetForm();
    setModalOpen(true);
  }

  function handleLinkedCurrencyChange(nextCurrency: string) {
    const prev = String(currency ?? "").trim().toUpperCase();
    const next = nextCurrency.trim().toUpperCase();
    if (prev === next) return;
    setCurrency(next);
    const conv = (n: number) => convertPurchaseAmount(n, prev, next, exchangeSettings);
    setTaxableAmountRaw((raw) => {
      const parsed = raw.trim().replace(",", ".");
      if (!parsed) return raw;
      const n = Number.parseFloat(parsed);
      if (!Number.isFinite(n) || n <= 0) return raw;
      return String(conv(n));
    });
    setNonVatLines((lines) =>
      lines.map((line) => {
        const parsed = String(line.amountRaw ?? "").trim().replace(",", ".");
        if (!parsed) return line;
        const n = Number.parseFloat(parsed);
        if (!Number.isFinite(n) || n <= 0) return line;
        return { ...line, amountRaw: String(conv(n)) };
      }),
    );
  }

  function openEdit(p: PaymentListRow) {
    if (isLegacyInterCompanyMirrorRow(p)) return;
    const purchase = p as PurchaseWithRelations;
    const isLinked = Boolean(purchase.linkedSalesInvoiceId);
    setEditingLinkedSalesInvoice(isLinked);
    setClientId((purchase as unknown as { clientId?: string | null }).clientId ?? defaultCostCenterClientId);
    const name = purchase.supplierName ?? "";
    const savedTax = (purchase as unknown as { supplierTaxId?: string | null }).supplierTaxId ?? "";
    setSupplierName(name);
    setSupplierTaxId(savedTax.trim() || supplierTaxByName.get(name.trim()) || "");
    supplierTaxIdManualRef.current = Boolean(savedTax.trim());
    setIssueDate(new Date(purchase.issueDate).toISOString().slice(0, 10));
    const storageCurrency = String(
      purchase.linkedSalesInvoice?.currency ?? purchase.currency ?? defaultCurrency,
    )
      .trim()
      .toUpperCase();
    if (isLinked) {
      const company = purchaseCompanyForRow(purchase, saudiClientId, bahrainClientId);
      const displayCurrency = costCenterCurrencyForCompany(company);
      const allowed = configuredCurrencies.includes(displayCurrency)
        ? displayCurrency
        : configuredCurrencies[0] ?? displayCurrency;
      setCurrency(allowed);
    } else {
      setCurrency(purchase.currency ?? defaultCurrency);
    }
    setTaxRate(String(Number.isFinite(purchase.taxRate) ? purchase.taxRate : 0));
    setNotes(purchase.notes ?? "");
    const pt = ((purchase as unknown as { paymentType?: string | null }).paymentType ?? "PURCHASE_INVOICE") as string;
    const et = ((purchase as unknown as { entryType?: string | null }).entryType ?? "DEBIT") as string;
    setPaymentType(
      pt === "CUSTOMS" ||
        pt === "SALARIES" ||
        pt === "ELECTRICITY" ||
        pt === "INSURANCE" ||
        pt === "RENT" ||
        pt === "AUTHORITY_FEES" ||
        pt === "CLEARANCE_FEES" ||
        pt === "OTHER"
        ? (pt as PaymentType)
        : "PURCHASE_INVOICE",
    );
    setEntryType(et === "CREDIT" ? "CREDIT" : "DEBIT");
    const items = Array.isArray(purchase.items) ? purchase.items : [];
    if (isLinked) {
      const linkedInv = purchase.linkedSalesInvoice;
      const userNonVat = extractUserNonVatLines(items);
      const userTaxable = extractUserTaxableExtra(items);
      const company = purchaseCompanyForRow(purchase, saudiClientId, bahrainClientId);
      const displayCurrency = costCenterCurrencyForCompany(company);
      const modalCurrency = configuredCurrencies.includes(displayCurrency)
        ? displayCurrency
        : configuredCurrencies[0] ?? displayCurrency;
      const toDisplay = (n: number) => convertPurchaseAmount(n, storageCurrency, modalCurrency, exchangeSettings);
      setEditingLinkedInvoiceSnapshot({
        subtotal: linkedInv?.subtotal ?? 0,
        taxAmount: linkedInv?.taxAmount ?? 0,
        total: linkedInv?.total ?? 0,
        currency: storageCurrency,
        invoiceNumber: linkedInv?.invoiceNumber ?? purchase.linkedSalesInvoiceId ?? "—",
      });
      if (userTaxable) {
        setTaxableInputMode(userTaxable.taxableInputMode);
        setTaxableAmountRaw(String(toDisplay(userTaxable.taxableAmount)));
      } else {
        setTaxableInputMode("INCLUSIVE_TOTAL");
        setTaxableAmountRaw("");
      }
      setNonVatLines(
        userNonVat.length > 0
          ? userNonVat.map((x) => ({
              description: x.description,
              amountRaw: String(toDisplay(x.amount)),
            }))
          : [],
      );
    } else {
      setEditingLinkedInvoiceSnapshot(null);
      const taxableLine = items.find((x) => x.vatApplicable && !isLinkedSalesInvoiceSyncItem(x.description));
      const nonVat = items.filter((x) => !isLinkedSalesInvoiceSyncItem(x.description) && !x.vatApplicable);
      const taxableTotal = Number.isFinite(taxableLine?.total as number)
        ? Number(taxableLine?.total)
        : Math.max(0, Number(purchase.total) || 0);
      setTaxableInputMode("INCLUSIVE_TOTAL");
      setTaxableAmountRaw(String(Math.max(0, taxableTotal)));
      setNonVatLines(
        nonVat.map((x) => ({
          description: String(x.description ?? "").trim(),
          amountRaw: String(Number.isFinite(x.total as number) ? x.total : 0),
        })),
      );
    }
    setEditingId(purchase.id);
    setEditingNumber(purchase.purchaseNumber);
    setEditingOriginalClientId(
      (purchase as unknown as { clientId?: string | null }).clientId ?? defaultCostCenterClientId,
    );
    setModalOpen(true);
  }

  async function persistPurchase(payload: PurchaseSavePayload) {
    setSaving(true);
    try {
      const r = editingId ? await updatePurchase(editingId, payload) : await createPurchase(payload);
      if (!r.success) {
        toast.error(r.error);
        return false;
      }
      toast.success(
        editingLinkedSalesInvoice
          ? "تم الحفظ"
          : editingId
            ? "تم حفظ تعديلات المدفوعات"
            : "تم حفظ المدفوعات",
      );
      setModalOpen(false);
      setCostCenterRenumberModal(null);
      resetForm();
      await refreshList();
      return true;
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const sup = supplierName.trim();
    if (!sup) {
      toast.error("أدخل اسم الجهة.");
      return;
    }
    const tr = parseFloat(taxRate);
    if (taxableInputMode === "INCLUSIVE_TOTAL") {
      if (!Number.isFinite(tr) || tr < 0 || tr > 100) {
        toast.error("نسبة الضريبة غير صالحة (0 إلى 100)");
        return;
      }
    }
    const hasAnyNonVat = nonVatLines.some((l) => String(l.description ?? "").trim() && (Number(l.amountRaw) || 0) > 0);
    if (taxableInputMode !== "NON_TAX_INVOICE") {
      if (!Number.isFinite(taxableAmount) || taxableAmount < 0) {
        toast.error("أدخل قيمة صحيحة للجزء الخاضع للضريبة.");
        return;
      }
    }
    if (taxableInputMode === "NON_TAX_INVOICE") {
      if (tr !== 0) setTaxRate("0");
      if (taxableAmountRaw !== "") setTaxableAmountRaw("");
    }
    if (!editingLinkedSalesInvoice) {
      if ((!Number.isFinite(totals.total) || totals.total <= 0) && !hasAnyNonVat) {
        toast.error("أدخل مبلغاً صحيحاً.");
        return;
      }
    }

    const storageCurrency = editingLinkedSalesInvoice
      ? String(editingLinkedInvoiceSnapshot?.currency ?? currency).trim().toUpperCase()
      : String(currency ?? "").trim().toUpperCase();
    const entryCurrency = String(currency ?? "").trim().toUpperCase();
    const toStorage = (n: number) =>
      editingLinkedSalesInvoice
        ? convertPurchaseAmount(n, entryCurrency, storageCurrency, exchangeSettings)
        : n;
    const effectiveTaxRate = taxableInputMode === "VAT_ONLY" ? 0 : tr;

    const payload: PurchaseSavePayload = {
        clientId: clientId || null,
        supplierName: sup,
        supplierTaxId: supplierTaxId.trim() || null,
        issueDate: new Date(issueDate).toISOString(),
        currency: storageCurrency,
        paymentType,
        entryType,
        taxRate: effectiveTaxRate,
        taxableInputMode,
        taxableAmount: toStorage(taxableAmount),
        nonVatLines: nonVatLines
          .map((l) => {
            const desc = String(l.description ?? "").trim();
            const raw = String(l.amountRaw ?? "").trim().replace(",", ".");
            const n = raw ? Number.parseFloat(raw) : 0;
            const amount = Number.isFinite(n) ? Math.max(0, n) : 0;
            return { description: desc, amount: toStorage(amount) };
          })
          .filter((x) => x.description && x.amount > 0),
        notes: notes.trim() || null,
      };

      if (editingId && editingOriginalClientId && !editingLinkedSalesInvoice) {
        const cur = String(currency ?? "").trim().toUpperCase();
        const oldTag = purchaseTagForClientId(editingOriginalClientId, cur, saudiClientId, bahrainClientId);
        const newTag = purchaseTagForClientId(clientId || editingOriginalClientId, cur, saudiClientId, bahrainClientId);
        if (editingOriginalClientId !== (clientId || "") && oldTag !== newTag) {
          const peek = await peekNextPurchaseNumber(clientId || null, cur);
          if (!peek.success) {
            toast.error("تعذر معاينة الرقم التسلسلي الجديد.");
            return;
          }
          setCostCenterRenumberModal({
            oldNumber: editingNumber ?? "—",
            newNumber: peek.data.purchaseNumber,
            payload,
          });
          return;
        }
      }

    await persistPurchase(payload);
  }

  async function confirmCostCenterRenumber(mode: "keep" | "reassign") {
    if (!costCenterRenumberModal) return;
    const payload = { ...costCenterRenumberModal.payload, purchaseNumberMode: mode };
    setCostCenterRenumberModal(null);
    await persistPurchase(payload);
  }

  async function quickAddClient() {
    const name = quickAddClientName.trim();
    if (!name) {
      toast.error("اكتب اسم العميل.");
      return;
    }
    setQuickAddClientSaving(true);
    try {
      const r = await createClient({ name });
      if (!r.success) {
        toast.error(r.error);
        return;
      }
      setClients((prev) => [r.data, ...prev]);
      setClientId(r.data.id);
      setQuickAddClientOpen(false);
      setQuickAddClientName("");
      toast.success("تمت إضافة العميل");
    } finally {
      setQuickAddClientSaving(false);
    }
  }

  async function openAttachmentsModal(p: PaymentListRow) {
    setAttachmentsPurchase(p);
    setAttachmentsLoading(true);
    setAttachmentRows([]);
    const purchaseId = purchaseIdForAttachments(p);
    if (purchaseId) {
      const r = await getPurchaseAttachments(purchaseId);
      setAttachmentsLoading(false);
      if (!r.success) {
        toast.error(r.error);
        setAttachmentsPurchase(null);
        return;
      }
      setAttachmentRows(r.data);
      return;
    }
    setAttachmentsLoading(false);
  }

  function closeAttachmentsModal() {
    setAttachmentsPurchase(null);
    setAttachmentRows([]);
  }

  async function uploadAttachmentFiles(files: FileList | null) {
    if (!attachmentsPurchase || !files?.length) return;
    const purchaseId = purchaseIdForAttachments(attachmentsPurchase);
    if (!purchaseId) return;
    let anyOk = false;
    for (const file of Array.from(files)) {
      if (file.size > PURCHASE_ATTACHMENT_MAX_BYTES) {
        toast.error(
          `«${file.name}» أكبر من ${Math.round(PURCHASE_ATTACHMENT_MAX_BYTES / (1024 * 1024))} ميجابايت لكل ملف.`,
        );
        continue;
      }
      setAttachmentsBusy(true);
      try {
        const fd = new FormData();
        fd.append("file", file);
        // eslint-disable-next-line no-await-in-loop
        const res = await fetch(`/api/purchases/${purchaseId}/attachments`, {
          method: "POST",
          body: fd,
          credentials: "include",
        });
        const j = (await res.json().catch(() => ({}))) as {
          error?: string;
          attachment?: {
            id: string;
            originalName: string;
            mimeType: string;
            sizeBytes: number;
            createdAt: string;
          };
        };
        if (!res.ok) {
          toast.error(typeof j.error === "string" ? j.error : "تعذر رفع الملف.");
          continue;
        }
        if (j.attachment) {
          anyOk = true;
          setAttachmentRows((prev) => [j.attachment!, ...prev]);
          setRows((prev) =>
            prev.map((x) =>
              x.id === purchaseId
                ? {
                    ...x,
                    attachments: [...(x.attachments ?? []), { id: j.attachment!.id }],
                  }
                : x,
            ),
          );
        }
      } finally {
        setAttachmentsBusy(false);
      }
    }
    if (attachmentFileInputRef.current) attachmentFileInputRef.current.value = "";
    if (anyOk) toast.success("تم رفع المستندات المحددة.");
    await refreshList();
  }

  async function removeAttachment(attId: string) {
    if (!attachmentsPurchase) return;
    const purchaseId = purchaseIdForAttachments(attachmentsPurchase);
    if (!purchaseId) return;
    if (!window.confirm("حذف هذا المستند؟")) return;
    setAttachmentsBusy(true);
    try {
      const r = await deletePurchaseAttachment(purchaseId, attId);
      if (!r.success) {
        toast.error(r.error);
        return;
      }
      setAttachmentRows((prev) => prev.filter((x) => x.id !== attId));
      await refreshList();
    } finally {
      setAttachmentsBusy(false);
    }
  }

  function paymentMenuItems(p: PaymentListRow) {
    const isDuplicate = duplicatePurchaseIds.has(p.id);
    const linked = linkedSalesInvoiceInfo(p);
    if (linked) {
      const purchase = p as PurchaseWithRelations;
      return [
        {
          id: "view-invoice",
          label: "عرض فاتورة المبيعات",
          icon: <Receipt className="h-5 w-5" strokeWidth={2.25} aria-hidden />,
          onClick: () =>
            window.open(`/dashboard/invoices?open=${linked.id}`, "_blank", "noopener,noreferrer"),
        },
        {
          id: "edit-extras",
          label: "تعديل",
          icon: <Pencil className="h-5 w-5" strokeWidth={2.25} aria-hidden />,
          onClick: () => openEdit(purchase),
        },
        {
          id: "attachments",
          label: "مستندات مرافقة",
          icon: <Paperclip className="h-5 w-5" strokeWidth={2.25} aria-hidden />,
          onClick: () => void openAttachmentsModal(p),
        },
      ];
    }
    const purchase = p as PurchaseWithRelations;
    const items: DashboardActionMenuItem[] = [
      {
        id: "edit",
        label: "تعديل",
        icon: <Pencil className="h-5 w-5" strokeWidth={2.25} aria-hidden />,
        onClick: () => openEdit(purchase),
      },
      {
        id: "attachments",
        label: "مستندات مرافقة",
        icon: <Paperclip className="h-5 w-5" strokeWidth={2.25} aria-hidden />,
        onClick: () => void openAttachmentsModal(purchase),
      },
    ];
    if (isDuplicate) {
      items.push({
        id: "keep-duplicate",
        label: duplicateActionBusyId === purchase.id ? "جاري الإبقاء…" : "إبقاء",
        icon: <Receipt className="h-5 w-5" strokeWidth={2.25} aria-hidden />,
        disabled: duplicateActionBusyId !== null,
        onClick: () => void keepDuplicateFromRow(purchase.id),
      });
    }
    items.push({
      id: "delete",
      label: deletingId === purchase.id ? "جاري الحذف…" : "حذف",
      icon: <Trash2 className="h-5 w-5" strokeWidth={2.25} aria-hidden />,
      danger: true,
      disabled: deletingId !== null,
      onClick: () => void requestDeletePurchase(purchase),
    });
    return items;
  }

  function linkedSalesInvoiceCell(p: PaymentListRow) {
    const linked = linkedSalesInvoiceInfo(p);
    if (!linked) {
      return <span className="text-gray-400">—</span>;
    }
    return (
      <Link
        href={`/dashboard/invoices?open=${linked.id}`}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-brand-light hover:underline"
        dir="ltr"
        lang="en"
      >
        {linked.number}
      </Link>
    );
  }

  const attachmentsModalLinked = attachmentsPurchase ? linkedSalesInvoiceInfo(attachmentsPurchase) : null;
  const attachmentsModalPurchaseId = attachmentsPurchase ? purchaseIdForAttachments(attachmentsPurchase) : null;
  const attachmentsModalLegacy = attachmentsPurchase ? isLegacyInterCompanyMirrorRow(attachmentsPurchase) : false;
  const attachmentsModalTotalCount = (attachmentsModalLinked ? 1 : 0) + attachmentRows.length;

  return (
    <div dir="rtl" lang="ar">
      <div className="sticky top-16 z-20 -mx-3 bg-gray-50/95 px-3 pb-3 pt-1 backdrop-blur lg:static lg:mx-0 lg:bg-transparent lg:px-0 lg:pb-0 lg:pt-0 lg:backdrop-blur-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-brand-dark">المدفوعات</h1>
              {duplicateGroups.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setDuplicateResolutionOpen(true)}
                  className="inline-flex size-9 items-center justify-center rounded-full bg-amber-100 text-amber-700 shadow-sm ring-1 ring-amber-300 transition hover:bg-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40"
                  title={`${duplicateGroups.length} فاتورة متكررة تحتاج مراجعة`}
                  aria-label={`${duplicateGroups.length} فاتورة متكررة تحتاج مراجعة`}
                >
                  <span className="text-lg font-bold leading-none" aria-hidden>
                    !
                  </span>
                </button>
              ) : null}
            </div>
            <p className="mt-1 text-sm text-gray-600">المشتريات، الجمارك، الرواتب، وغيرها.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="inline-flex items-center gap-2 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-brand-dark shadow-sm hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-light/35 focus-visible:ring-offset-2"
            >
              <FolderDown className="h-5 w-5 text-brand-light" aria-hidden />
              مستندات المدفوعات
            </button>
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-2 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-brand-dark shadow-sm hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-light/35 focus-visible:ring-offset-2"
            >
              <Receipt className="h-5 w-5 text-brand-light" strokeWidth={2.25} aria-hidden />
              إضافة مدفوعات
            </button>
          </div>
        </div>
        <div className="mt-3">
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <select
            value={filterSupplier}
            onChange={(e) => setFilterSupplier(e.target.value)}
            className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 sm:h-9 sm:w-auto sm:min-w-[10rem]"
          >
            <option value="">الجهة: الكل</option>
            {supplierNameSuggestions.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <select
            value={filterCurrency}
            onChange={(e) => setFilterCurrency(e.target.value)}
            className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 sm:h-9 sm:w-auto sm:min-w-[8rem]"
          >
            <option value="">العملة: الكل</option>
            {availableCurrencies.map((cur) => (
              <option key={cur} value={cur}>
                {cur}
              </option>
            ))}
          </select>
          <select
            value={filterCompany}
            onChange={(e) => {
              const v = e.target.value;
              setFilterCompany(v === "SAUDI" || v === "BAHRAIN" ? v : "");
            }}
            className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 sm:h-9 sm:w-auto sm:min-w-[12rem]"
          >
            <option value="">مركز التكلفة: الكل</option>
            <option value="SAUDI">مؤسسة التميز لاين (السعودية · SAR)</option>
            <option value="BAHRAIN">التميز للتجارة العامة والخدمات اللوجستية (البحرين · BHD)</option>
          </select>
          <select
            value={filterPaymentType}
            onChange={(e) =>
              setFilterPaymentType(
                e.target.value && PAYMENT_TYPES.includes(e.target.value as PaymentType)
                  ? (e.target.value as PaymentType)
                  : "",
              )
            }
            className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 sm:h-9 sm:w-auto sm:min-w-[9rem]"
          >
            <option value="">النوع: الكل</option>
            {PAYMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {PAYMENT_TYPE_AR[t]}
              </option>
            ))}
          </select>
          <select
            value={sortBy}
            onChange={(e) => {
              const v = e.target.value;
              setSortBy(
                v === "date-oldest" || v === "number-desc" || v === "number-asc" ? v : "date-newest",
              );
            }}
            className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 sm:h-9 sm:w-auto sm:min-w-[11rem]"
          >
            <option value="date-newest">التاريخ: الأحدث أولاً</option>
            <option value="date-oldest">التاريخ: الأقدم أولاً</option>
            <option value="number-desc">الرقم: الأكبر أولاً</option>
            <option value="number-asc">الرقم: الأصغر أولاً</option>
          </select>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={() => {
                setFilterSupplier("");
                setFilterCurrency("");
                setFilterCompany("");
                setFilterPaymentType("");
              }}
              className="col-span-2 h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 sm:col-span-1 sm:h-9 sm:w-auto"
            >
              مسح الفلاتر
            </button>
          ) : null}
          <p className="col-span-2 text-xs text-gray-500 sm:col-span-1 sm:ms-auto sm:w-auto sm:text-end">
            {filteredRows.length === allRows.length
              ? `${allRows.length} مدفوعة`
              : `${filteredRows.length} من ${allRows.length}`}
          </p>
          </div>
        </div>
      </div>

      {/* Mobile: cards (each payment = 1 card). Desktop: table. */}
      <div className="mt-6 lg:hidden">
        {allRows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-10 text-center text-sm text-gray-600">
            لا توجد مدفوعات بعد. اضغط «إضافة مدفوعات» للبدء.
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-10 text-center text-sm text-gray-600">
            لا توجد نتائج مطابقة للفلاتر المحددة.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredRows.map((p) => {
              const ptype = parsePaymentType((p as unknown as { paymentType?: unknown }).paymentType);
              const attachmentCount = attachmentCountForRow(p);
              const isDuplicate = duplicatePurchaseIds.has(p.id);
              return (
                <article
                  key={p.id}
                  className={`rounded-2xl border bg-white p-4 shadow-sm ${paymentCardSurfaceClass(p, isDuplicate)}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-gray-500">رقم المدفوعات</p>
                      <p className="truncate text-base font-bold text-brand-dark" dir="ltr" lang="en">
                        {p.purchaseNumber}
                      </p>
                      <p className="mt-1 truncate text-sm text-gray-800">{p.supplierName}</p>
                    </div>
                    <DashboardActionsMenu items={paymentMenuItems(p)} />
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <p className="text-[11px] text-gray-500">التاريخ</p>
                      <p className="text-gray-900">{formatDate(p.issueDate)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-gray-500">مركز التكلفة</p>
                      <p className="text-gray-900">
                        {purchaseCostCenterLabelForRow(p, saudiClientId, bahrainClientId)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-gray-500">فاتورة المبيعات المرتبطة</p>
                      <div className="text-gray-900">{linkedSalesInvoiceCell(p)}</div>
                    </div>
                    <div>
                      <p className="text-[11px] text-gray-500">النوع</p>
                      <p className="text-gray-900">{PAYMENT_TYPE_AR[ptype]}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-gray-500">الإجمالي</p>
                      <div className="text-gray-900">
                        <PaymentTotalCell
                          row={p}
                          exchange={exchangeSettings}
                          saudiClientId={saudiClientId}
                          bahrainClientId={bahrainClientId}
                        />
                      </div>
                    </div>
                    <div>
                      <p className="text-[11px] text-gray-500">المرفقات</p>
                      <p className="text-gray-900">{attachmentCount}</p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-6 hidden w-full min-w-0 overflow-x-hidden rounded-xl border border-gray-200 bg-white shadow-sm lg:block">
        <table className="w-full min-w-0 table-fixed divide-y divide-gray-200 text-sm [&_th]:break-words [&_td]:break-words">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">رقم</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">التاريخ</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">مركز التكلفة</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الجهة</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">فاتورة المبيعات المرتبطة</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">النوع</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الإجمالي</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">المرفقات</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الإجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {allRows.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-gray-500">
                  لا توجد مدفوعات بعد. اضغط «إضافة مدفوعات» للبدء.
                </td>
              </tr>
            ) : filteredRows.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-gray-500">
                  لا توجد نتائج مطابقة للفلاتر المحددة.
                </td>
              </tr>
            ) : (
              filteredRows.map((p) => {
                const isDuplicate = duplicatePurchaseIds.has(p.id);
                return (
                <tr
                  key={p.id}
                  className={paymentRowSurfaceClass(p, isDuplicate)}
                >
                  <td className="px-4 py-3 font-medium text-brand-dark" dir="ltr" lang="en">
                    {p.purchaseNumber}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-gray-600">{formatDate(p.issueDate)}</td>
                  <td className="px-4 py-3 text-gray-800">
                    {purchaseCostCenterLabelForRow(p, saudiClientId, bahrainClientId)}
                  </td>
                  <td className="px-4 py-3 text-gray-900">{p.supplierName}</td>
                  <td className="px-4 py-3">{linkedSalesInvoiceCell(p)}</td>
                  <td className="px-4 py-3 text-gray-900">
                    {PAYMENT_TYPE_AR[parsePaymentType((p as unknown as { paymentType?: unknown }).paymentType)]}
                  </td>
                  <td className="px-4 py-3">
                    <PaymentTotalCell
                      row={p}
                      exchange={exchangeSettings}
                      saudiClientId={saudiClientId}
                      bahrainClientId={bahrainClientId}
                    />
                  </td>
                  <td className="px-4 py-3 text-gray-600">{attachmentCountForRow(p)}</td>
                  <td className="px-4 py-3">
                    <DashboardActionsMenu items={paymentMenuItems(p)} />
                  </td>
                </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && portalTarget
        ? createPortal(
            <div
              className="fixed inset-0"
              style={{ zIndex: 2147483647 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="purchase-modal-title"
              dir="rtl"
              lang="ar"
            >
              <div
                className="fixed inset-0 z-0"
                style={{
                  backgroundColor: "rgba(15, 23, 42, 0.58)",
                  backdropFilter: "blur(12px) saturate(1.15)",
                  WebkitBackdropFilter: "blur(12px) saturate(1.15)",
                }}
                aria-hidden
              />
              <div className="fixed inset-0 z-10 overflow-y-auto overflow-x-hidden">
                <div className="flex min-h-[100dvh] items-center justify-center px-4 py-6 sm:px-8 sm:py-10">
                  <div
                    className="relative my-auto w-full max-w-3xl shrink-0 overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-2xl ring-1 ring-white/60"
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between border-b border-gray-200 px-6 py-5">
                      <div>
                        <h2 id="purchase-modal-title" className="text-lg font-bold text-brand-dark">
                          {editingLinkedSalesInvoice
                            ? "تعديل"
                            : editingId
                              ? "تعديل مدفوعات"
                              : "إضافة مدفوعات"}
                        </h2>
                        {editingNumber ? <p className="mt-0.5 text-sm text-gray-600">{editingNumber}</p> : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setModalOpen(false);
                          resetForm();
                        }}
                        className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                        aria-label="إغلاق"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                    <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col">
                      <div className="space-y-4 px-6 py-5">
                        {editingLinkedSalesInvoice && editingLinkedInvoiceSnapshot ? (
                          <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 text-sm text-sky-950">
                            <p className="font-semibold">مرتبطة بفاتورة مبيعات</p>
                            <p className="mt-1 text-xs leading-relaxed text-sky-900/90">
                              جزء فاتورة المبيعات{" "}
                              <span className="font-mono font-semibold" dir="ltr" lang="en">
                                {editingLinkedInvoiceSnapshot.invoiceNumber}
                              </span>{" "}
                              يُحدَّث تلقائياً من الفاتورة (للقراءة فقط). يمكنك أدناه إضافة بنود خاضعة للضريبة أو
                              بنود لا تدخل في الضريبة على جانب المدفوعات فقط.
                            </p>
                            <div className="mt-3 rounded-lg border border-sky-100 bg-white/80 p-3 text-xs text-gray-700">
                              <div className="flex justify-between gap-3">
                                <span>من فاتورة المبيعات</span>
                                {linkedDisplayTotals ? (
                                  <DualMoneyText
                                    amount={linkedDisplayTotals.invoiceTotal}
                                    currency={linkedDisplayTotals.currency}
                                    originalAmount={linkedDisplayTotals.invoiceTotalOriginal}
                                    originalCurrency={linkedDisplayTotals.storageCurrency}
                                  />
                                ) : (
                                  <span className="font-semibold tabular-nums">
                                    {fmtMoney(editingLinkedInvoiceSnapshot.total, editingLinkedInvoiceSnapshot.currency)}
                                  </span>
                                )}
                              </div>
                              {linkedDisplayTotals && linkedDisplayTotals.userExtraTotal > 0 ? (
                                <div className="mt-1 flex justify-between gap-3">
                                  <span>البنود الإضافية (مدفوعات)</span>
                                  <span className="font-semibold tabular-nums">
                                    {fmtMoney(linkedDisplayTotals.userExtraTotal, linkedDisplayTotals.currency)}
                                  </span>
                                </div>
                              ) : null}
                              {linkedDisplayTotals ? (
                                <div className="mt-2 flex justify-between gap-3 border-t border-sky-100 pt-2 font-semibold text-brand-dark">
                                  <span>الإجمالي بعد الحفظ</span>
                                  <DualMoneyText
                                    amount={linkedDisplayTotals.total}
                                    currency={linkedDisplayTotals.currency}
                                    originalAmount={linkedDisplayTotals.totalOriginal}
                                    originalCurrency={linkedDisplayTotals.storageCurrency}
                                  />
                                </div>
                              ) : null}
                            </div>
                          </div>
                        ) : null}

                        {editingLinkedSalesInvoice ? (
                          <div className="grid gap-4 sm:grid-cols-3">
                            <div>
                              <label className="mb-1 block text-sm font-medium text-gray-700">العملة</label>
                              <select
                                value={currency}
                                onChange={(e) => handleLinkedCurrencyChange(e.target.value)}
                                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                              >
                                {configuredCurrencies.map((code) => (
                                  <option key={code} value={code}>
                                    {code}
                                  </option>
                                ))}
                              </select>
                              <p className="mt-1 text-[11px] leading-relaxed text-gray-500">
                                الافتراضي: عملة مركز التكلفة. يمكنك التبديل بين العملات المعرّفة في الإعدادات فقط.
                              </p>
                            </div>
                          </div>
                        ) : null}

                        {!editingLinkedSalesInvoice ? (
                          <>
                        {/* Row 1 */}
                        <div className="grid gap-4 sm:grid-cols-3">
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">نوع المدفوع</label>
                            <select
                              value={paymentType}
                              onChange={(e) => setPaymentType(e.target.value as PaymentType)}
                              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            >
                              {Object.entries(PAYMENT_TYPE_AR).map(([k, label]) => (
                                <option key={k} value={k}>
                                  {label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">مدين / دائن</label>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => setEntryType("DEBIT")}
                                className={`inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold transition-colors ${
                                  entryType === "DEBIT"
                                    ? "border-red-200 bg-red-50 text-red-800 ring-1 ring-red-200/60"
                                    : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                                }`}
                              >
                                <TrendingDown className="h-4 w-4 text-red-600" aria-hidden />
                                مدين
                              </button>
                              <button
                                type="button"
                                onClick={() => setEntryType("CREDIT")}
                                className={`inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold transition-colors ${
                                  entryType === "CREDIT"
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/60"
                                    : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                                }`}
                              >
                                <TrendingUp className="h-4 w-4 text-emerald-600" aria-hidden />
                                دائن
                              </button>
                            </div>
                          </div>
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">العملة</label>
                            <select
                              value={currency}
                              onChange={(e) => {
                                const next = e.target.value;
                                setCurrency(next);
                                const code = next.trim().toUpperCase();
                                const mapped = taxRatesByCurrency?.[code];
                                const n = typeof mapped === "number" ? mapped : parseFloat(String(mapped ?? ""));
                                if (Number.isFinite(n)) setTaxRate(String(n));
                              }}
                              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            >
                              {CURRENCIES.map((c) => (
                                <option key={c.code} value={c.code}>
                                  {c.code}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* Row 2 */}
                        <div className="grid gap-4 sm:grid-cols-3">
                          <div>
                            <ClientSearchCombobox
                              id="purchase-cost-center"
                              label="مركز التكلفة"
                              clients={clients}
                              value={clientId}
                              onChange={setClientId}
                              presetOptions={costCenterPresetOptions}
                              addClientLabel="+ إضافة مركز تكلفة"
                              onAddClient={() => {
                                setQuickAddClientOpen(true);
                                setQuickAddClientName("");
                              }}
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">اسم الجهة</label>
                            <input
                              value={supplierName}
                              onChange={(e) => applySupplierName(e.target.value)}
                              onBlur={(e) => applySupplierName(e.target.value, { forceTaxLookup: true })}
                              list="payments-supplier-suggestions"
                              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                              placeholder="مثال: شركة..."
                            />
                            <datalist id="payments-supplier-suggestions">
                              {supplierNameSuggestions.map((n) => (
                                <option key={n} value={n} />
                              ))}
                            </datalist>
                          </div>
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">
                              الرقم الضريبي للمورد
                              <span className="mr-1 text-xs font-normal text-gray-400">(مطلوب لمتطلبات الهيئة)</span>
                            </label>
                            <input
                              value={supplierTaxId}
                              onChange={(e) => {
                                supplierTaxIdManualRef.current = true;
                                setSupplierTaxId(e.target.value);
                              }}
                              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                              placeholder="مثال: 300123456700003"
                              dir="ltr"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">التاريخ</label>
                            <input
                              type="date"
                              value={issueDate}
                              onChange={(e) => setIssueDate(e.target.value)}
                              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            />
                          </div>
                        </div>

                        {quickAddClientOpen ? (
                          <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-semibold text-brand-dark">إضافة عميل سريع</p>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!quickAddClientSaving) {
                                    setQuickAddClientOpen(false);
                                    setQuickAddClientName("");
                                  }
                                }}
                                className="rounded-lg px-2 py-1 text-sm font-semibold text-gray-700 hover:bg-white/60"
                                disabled={quickAddClientSaving}
                              >
                                إغلاق
                              </button>
                            </div>
                            <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
                              <input
                                value={quickAddClientName}
                                onChange={(e) => setQuickAddClientName(e.target.value)}
                                placeholder="اسم العميل"
                                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                              />
                              <button
                                type="button"
                                onClick={() => void quickAddClient()}
                                disabled={quickAddClientSaving}
                                className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                              >
                                {quickAddClientSaving ? "جاري الإضافة…" : "إضافة"}
                              </button>
                            </div>
                          </div>
                        ) : null}
                          </>
                        ) : null}

                        <div className="grid gap-4 sm:grid-cols-3">
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">طريقة إدخال الضريبة</label>
                            <select
                              value={taxableInputMode}
                              onChange={(e) =>
                                setTaxableInputMode(
                                  e.target.value === "VAT_ONLY"
                                    ? "VAT_ONLY"
                                    : e.target.value === "NON_TAX_INVOICE"
                                      ? "NON_TAX_INVOICE"
                                      : "INCLUSIVE_TOTAL",
                                )
                              }
                              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            >
                              <option value="INCLUSIVE_TOTAL">قيمة فاتورة (شامل الضريبة)</option>
                              <option value="VAT_ONLY">قيمة الضريبة فقط</option>
                              <option value="NON_TAX_INVOICE">فواتير غير ضريبية</option>
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">
                              {taxableInputMode === "VAT_ONLY" ? "قيمة الضريبة (VAT)" : "الجزء الخاضع للضريبة (شامل الضريبة)"}
                            </label>
                            <CurrencyAmountInput
                              value={taxableAmountRaw}
                              onChange={setTaxableAmountRaw}
                              currency={currency}
                              disabled={taxableInputMode === "NON_TAX_INVOICE"}
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">الضريبة (%)</label>
                            <input
                              type="number"
                              inputMode="decimal"
                              min={0}
                              max={100}
                              step="any"
                              value={taxRate}
                              onChange={(e) => setTaxRate(e.target.value)}
                              disabled={taxableInputMode === "NON_TAX_INVOICE" || taxableInputMode === "VAT_ONLY"}
                              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30 disabled:bg-gray-100 disabled:text-gray-500"
                              dir="ltr"
                            />
                          </div>
                          <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50/80 p-3 text-sm text-gray-700">
                            {editingLinkedSalesInvoice && linkedDisplayTotals ? (
                              <>
                                <div className="flex justify-between gap-3">
                                  <span>فاتورة المبيعات قبل الضريبة</span>
                                  <DualMoneyText
                                    amount={linkedDisplayTotals.invoiceSubtotal}
                                    currency={linkedDisplayTotals.currency}
                                    originalAmount={linkedDisplayTotals.invoiceSubtotalOriginal}
                                    originalCurrency={linkedDisplayTotals.storageCurrency}
                                  />
                                </div>
                                <div className="mt-1 flex justify-between gap-3">
                                  <span>ضريبة فاتورة المبيعات</span>
                                  <DualMoneyText
                                    amount={linkedDisplayTotals.invoiceTaxAmount}
                                    currency={linkedDisplayTotals.currency}
                                    originalAmount={linkedDisplayTotals.invoiceTaxAmountOriginal}
                                    originalCurrency={linkedDisplayTotals.storageCurrency}
                                  />
                                </div>
                                <div className="mt-1 flex justify-between gap-3">
                                  <span>ضريبة إضافية</span>
                                  <span className="font-semibold tabular-nums">
                                    {fmtMoney(totals.taxAmount, linkedDisplayTotals.currency)}
                                  </span>
                                </div>
                                <div className="mt-1 flex justify-between gap-3">
                                  <span>بنود غير ضريبية</span>
                                  <span className="font-semibold tabular-nums">
                                    {fmtMoney(nonVatTotal, linkedDisplayTotals.currency)}
                                  </span>
                                </div>
                              </>
                            ) : (
                              <>
                                <div className="flex justify-between">
                                  <span>{taxableInputMode === "VAT_ONLY" ? "رسوم أخرى" : "صافي قبل الضريبة"}</span>
                                  <span className="font-semibold tabular-nums">
                                    {fmtMoney(taxableInputMode === "VAT_ONLY" ? nonVatTotal : totals.subtotal, currency)}
                                  </span>
                                </div>
                                {taxableInputMode !== "VAT_ONLY" && nonVatTotal > 0 ? (
                                  <div className="mt-1 flex justify-between">
                                    <span>رسوم أخرى</span>
                                    <span className="font-semibold tabular-nums">{fmtMoney(nonVatTotal, currency)}</span>
                                  </div>
                                ) : null}
                                <div className="mt-1 flex justify-between">
                                  <span>الضريبة</span>
                                  <span className="font-semibold tabular-nums">{fmtMoney(totals.taxAmount, currency)}</span>
                                </div>
                                <div className="mt-1 flex justify-between border-t border-gray-200 pt-1">
                                  <span className="font-semibold text-brand-dark">الإجمالي</span>
                                  <span className="font-bold tabular-nums text-brand-dark">{fmtMoney(totals.total, currency)}</span>
                                </div>
                              </>
                            )}
                          </div>
                        </div>

                        <div
                          className={`rounded-xl border p-4 ${
                            editingLinkedSalesInvoice || taxableInputMode === "NON_TAX_INVOICE"
                              ? "border-emerald-200 bg-emerald-50/60"
                              : "border-gray-200 bg-white"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold text-brand-dark">بنود لا تدخل في الضريبة (اختياري)</p>
                              <p className="mt-0.5 text-xs text-gray-600">
                                أضف رسوم/شحن/جمارك… ليتم احتسابها في الإجمالي بدون التأثير على تقرير VAT.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setNonVatLines((prev) => [...prev, { description: "", amountRaw: "" }])}
                              className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                            >
                              + إضافة بند
                            </button>
                          </div>

                          {nonVatLines.length === 0 ? (
                            <p className="mt-3 rounded-lg border border-dashed border-gray-200 bg-gray-50 px-3 py-3 text-xs text-gray-600">
                              لا توجد بنود إضافية.
                            </p>
                          ) : (
                            <div className="mt-3 space-y-2">
                              {nonVatLines.map((l, idx) => (
                                <div key={idx} className="grid gap-2 sm:grid-cols-[1fr_180px_auto]">
                                  <input
                                    value={l.description}
                                    onChange={(e) =>
                                      setNonVatLines((prev) =>
                                        prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)),
                                      )
                                    }
                                    placeholder="مثال: شحن / جمارك / رسوم…"
                                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                  />
                                  <CurrencyAmountInput
                                    value={l.amountRaw}
                                    onChange={(next) =>
                                      setNonVatLines((prev) =>
                                        prev.map((x, i) => (i === idx ? { ...x, amountRaw: next } : x)),
                                      )
                                    }
                                    currency={currency}
                                    placeholder="0.00"
                                    className="w-full rounded-lg border border-gray-300 px-3 py-2 pe-14 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setNonVatLines((prev) => prev.filter((_, i) => i !== idx))}
                                    className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50"
                                    aria-label="حذف البند"
                                  >
                                    حذف
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                        {!editingLinkedSalesInvoice ? (
                          <>
                        <div>
                          <label className="mb-1 block text-sm font-medium text-gray-700">ملاحظات (اختياري)</label>
                          <textarea
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            rows={3}
                            className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          />
                        </div>

                        <div className="rounded-xl border border-gray-200 bg-amber-50/40 p-4">
                          <p className="text-sm font-semibold text-brand-dark">ملاحظة</p>
                          <p className="mt-1 text-xs text-gray-700">
                            سيتم إدراج <span className="font-semibold">VAT فقط</span> في تقرير الضريبة، بينما البنود غير الخاضعة لن تظهر هناك.
                          </p>
                        </div>
                          </>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-gray-200 bg-white px-6 py-4">
                        <button
                          type="button"
                          onClick={() => {
                            setModalOpen(false);
                            resetForm();
                          }}
                          className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                        >
                          إلغاء
                        </button>
                        <button
                          type="submit"
                          disabled={saving}
                          className="rounded-lg bg-brand-light px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                        >
                          {saving ? (
                            <span className="inline-flex items-center gap-2">
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                              جاري الحفظ…
                            </span>
                          ) : editingLinkedSalesInvoice ? (
                            "حفظ"
                          ) : editingId ? (
                            "حفظ التعديلات"
                          ) : (
                            "حفظ"
                          )}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </div>
            </div>,
            portalTarget,
          )
        : null}

      {costCenterRenumberModal && portalTarget
        ? createPortal(
            <div
              className="fixed inset-0"
              style={{ zIndex: 2147483647 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="cost-center-renumber-title"
              dir="rtl"
              lang="ar"
            >
              <div
                className="fixed inset-0 z-0"
                style={{
                  backgroundColor: "rgba(15, 23, 42, 0.58)",
                  backdropFilter: "blur(12px) saturate(1.15)",
                  WebkitBackdropFilter: "blur(12px) saturate(1.15)",
                }}
                aria-hidden
                onMouseDown={() => setCostCenterRenumberModal(null)}
              />
              <div className="fixed inset-0 z-10 flex items-center justify-center p-4">
                <div
                  className="relative w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl"
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <h2 id="cost-center-renumber-title" className="text-lg font-bold text-brand-dark">
                    تغيير مركز التكلفة
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-gray-700">
                    غيّرت مركز التكلفة. هل تريد الإبقاء على رقم المدفوعة الحالي أم إعطاءها الرقم التالي في
                    المركز الجديد؟
                  </p>
                  <div className="mt-4 space-y-2 rounded-xl bg-gray-50 px-4 py-3 text-sm">
                    <p className="text-gray-600">
                      الرقم الحالي:{" "}
                      <span className="font-semibold tabular-nums text-gray-900" dir="ltr" lang="en">
                        {costCenterRenumberModal.oldNumber}
                      </span>
                    </p>
                    <p className="text-gray-600">
                      الرقم التالي في المركز الجديد:{" "}
                      <span className="font-semibold tabular-nums text-brand-dark" dir="ltr" lang="en">
                        {costCenterRenumberModal.newNumber}
                      </span>
                    </p>
                  </div>
                  <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse sm:flex-wrap">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void confirmCostCenterRenumber("reassign")}
                      className="rounded-lg bg-brand-light px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                    >
                      استخدام {costCenterRenumberModal.newNumber}
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void confirmCostCenterRenumber("keep")}
                      className="rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-60"
                    >
                      الإبقاء على {costCenterRenumberModal.oldNumber}
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setCostCenterRenumberModal(null)}
                      className="rounded-lg px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-60"
                    >
                      إلغاء
                    </button>
                  </div>
                </div>
              </div>
            </div>,
            portalTarget,
          )
        : null}

      {exportOpen && portalTarget
        ? createPortal(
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
                onClick={() => setExportOpen(false)}
              />
              <div className="relative z-10 w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 id="payments-docs-title" className="text-lg font-bold text-brand-dark">
                      مستندات المدفوعات
                    </h2>
                    <p className="mt-1 text-sm text-gray-600">
                      اختر الشركة والجهة والفترة لتنزيل ملف ZIP يحتوي على المستندات المرافقة.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExportOpen(false)}
                    className="shrink-0 rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                    aria-label="إغلاق"
                    disabled={exportBusy}
                  >
                    <X className="size-5" />
                  </button>
                </div>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-sm font-medium text-gray-800">الشركة</label>
                    <select
                      value={exportCompany}
                      onChange={(e) => setExportCompany(e.target.value as "ALL" | "SAUDI" | "BAHRAIN")}
                      disabled={exportBusy}
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
                    >
                      <option value="ALL">كل الشركات</option>
                      <option value="SAUDI">مؤسسة التميز لاين (السعودية · SAR)</option>
                      <option value="BAHRAIN">التميز للتجارة العامة والخدمات اللوجستية (البحرين · BHD)</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-sm font-medium text-gray-800">الجهة</label>
                    <select
                      value={exportSupplier}
                      onChange={(e) => setExportSupplier(e.target.value)}
                      disabled={exportBusy}
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
                    >
                      <option value="ALL">كل الجهات</option>
                      {supplierNameSuggestions.map((n) => (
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
                      value={exportFrom}
                      onChange={(e) => setExportFrom(e.target.value)}
                      disabled={exportBusy}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-gray-800">إلى</label>
                    <input
                      type="date"
                      value={exportTo}
                      onChange={(e) => setExportTo(e.target.value)}
                      disabled={exportBusy}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
                    />
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-gray-200 pt-4">
                  <button
                    type="button"
                    disabled={exportBusy}
                    onClick={() => setExportOpen(false)}
                    className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    disabled={exportBusy}
                    onClick={() => void downloadPaymentsAttachmentsZip()}
                    className="inline-flex items-center gap-2 rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-50"
                  >
                    {exportBusy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                    {exportBusy ? "جاري التجهيز…" : "تنزيل ZIP"}
                  </button>
                </div>
              </div>
            </div>,
            portalTarget,
          )
        : null}

      {attachmentsPurchase && portalTarget
        ? createPortal(
            <div
              className="fixed inset-0 z-[2147483646] flex items-center justify-center p-4"
              style={{ zIndex: 2147483646 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="purchase-attachments-title"
              dir="rtl"
              lang="ar"
            >
              <button
                type="button"
                className="absolute inset-0 bg-black/45"
                aria-label="إغلاق"
                onClick={closeAttachmentsModal}
              />
              <div className="relative z-10 max-h-[min(90vh,40rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 id="purchase-attachments-title" className="text-lg font-semibold text-brand-dark">
                      مستندات مرافقة
                    </h3>
                    <p className="mt-1 font-mono text-sm text-gray-600" dir="ltr" lang="en">
                      {attachmentsPurchase.purchaseNumber}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeAttachmentsModal}
                    className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                    aria-label="إغلاق"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <p className="mt-4 text-xs leading-relaxed text-gray-600">
                  {attachmentsModalLinked
                    ? "تُدرج فاتورة المبيعات المرتبطة تلقائياً ضمن المستندات المرافقة. يمكنك إضافة ملفات إضافية عند توفر رقم مدفوعات فعلي."
                    : "صور أو PDF بسيطة مرافقة للمدفوعات. الحد: "}
                  {!attachmentsModalLinked ? (
                    <>
                      <strong>{Math.round(PURCHASE_ATTACHMENT_MAX_BYTES / (1024 * 1024))} ميجابايت</strong> لكل ملف،
                      وإجمالي <strong>{PURCHASE_ATTACHMENT_MAX_PER_PURCHASE}</strong> ملفات كحد أقصى.
                    </>
                  ) : null}
                </p>
                {!attachmentsModalLegacy ? (
                  <>
                    <input
                      ref={attachmentFileInputRef}
                      type="file"
                      multiple
                      accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
                      className="sr-only"
                      tabIndex={-1}
                      onChange={(e) => void uploadAttachmentFiles(e.target.files)}
                    />
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => attachmentFileInputRef.current?.click()}
                        disabled={
                          attachmentsBusy ||
                          attachmentsLoading ||
                          attachmentRows.length >= PURCHASE_ATTACHMENT_MAX_PER_PURCHASE
                        }
                        className="inline-flex items-center gap-2 rounded-lg bg-brand-dark px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-50"
                      >
                        {attachmentsBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                        ) : (
                          <Paperclip className="h-4 w-4" aria-hidden />
                        )}
                        إضافة ملفات
                      </button>
                      <span className="self-center text-xs text-gray-500">
                        {attachmentRows.length} / {PURCHASE_ATTACHMENT_MAX_PER_PURCHASE}
                      </span>
                      {attachmentsModalTotalCount > 0 ? (
                        attachmentsModalPurchaseId ? (
                          <a
                            href={`/api/purchases/${attachmentsModalPurchaseId}/attachments/download-all`}
                            className="inline-flex items-center rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                          >
                            تنزيل الكل
                          </a>
                        ) : attachmentsModalLinked ? (
                          <a
                            href={`/api/invoices/${attachmentsModalLinked.id}/pdf`}
                            className="inline-flex items-center rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                          >
                            تنزيل فاتورة المبيعات
                          </a>
                        ) : null
                      ) : null}
                    </div>
                  </>
                ) : attachmentsModalTotalCount > 0 && attachmentsModalLinked ? (
                  <div className="mt-4">
                    <a
                      href={`/api/invoices/${attachmentsModalLinked.id}/pdf`}
                      className="inline-flex items-center rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                    >
                      تنزيل فاتورة المبيعات
                    </a>
                  </div>
                ) : null}
                <div className="mt-5">
                  {attachmentsLoading ? (
                    <div className="flex justify-center py-10">
                      <Loader2 className="h-8 w-8 animate-spin text-brand-light" aria-hidden />
                    </div>
                  ) : attachmentsModalTotalCount === 0 ? (
                    <p className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-center text-sm text-gray-600">
                      لا توجد مستندات مرافقة بعد.
                    </p>
                  ) : (
                    <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
                      {attachmentsModalLinked ? (
                        <li className="flex flex-wrap items-center justify-between gap-2 bg-sky-50/50 px-3 py-2.5 text-sm">
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-gray-900" dir="ltr" lang="en">
                              فاتورة مبيعات {attachmentsModalLinked.number}
                            </p>
                            <p className="text-[11px] text-gray-500">مستند مرتبط تلقائياً</p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <a
                              href={`/api/invoices/${attachmentsModalLinked.id}/pdf`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-medium text-brand-light hover:underline"
                            >
                              عرض
                            </a>
                            <a
                              href={`/api/invoices/${attachmentsModalLinked.id}/pdf`}
                              className="text-xs font-medium text-gray-600 hover:underline"
                              download
                            >
                              تنزيل
                            </a>
                          </div>
                        </li>
                      ) : null}
                      {attachmentRows.map((att) => (
                        <li key={att.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-gray-900" title={att.originalName}>
                              {att.originalName}
                            </p>
                            <p className="text-[11px] text-gray-500">
                              {formatDate(typeof att.createdAt === "string" ? new Date(att.createdAt) : att.createdAt)}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <a
                              href={`/api/purchases/${attachmentsModalPurchaseId}/attachments/${att.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-medium text-brand-light hover:underline"
                            >
                              عرض
                            </a>
                            <a
                              href={`/api/purchases/${attachmentsModalPurchaseId}/attachments/${att.id}?download=1`}
                              className="text-xs font-medium text-gray-600 hover:underline"
                              download
                            >
                              تنزيل
                            </a>
                            <button
                              type="button"
                              onClick={() => void removeAttachment(att.id)}
                              disabled={attachmentsBusy}
                              className="rounded p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50"
                              title="حذف"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>,
            portalTarget,
          )
        : null}

      <DuplicatePurchasesResolutionDialog
        open={duplicateResolutionOpen}
        groups={duplicateGroups}
        busyId={duplicateActionBusyId}
        onAction={(group, action) => void handleDuplicateResolutionAction(group, action)}
        onClose={() => setDuplicateResolutionOpen(false)}
      />
    </div>
  );
}

