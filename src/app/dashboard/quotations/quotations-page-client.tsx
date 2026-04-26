"use client";

import {
  convertToInvoice,
  createQuote,
  deleteQuote,
  getQuotes,
  sendQuote,
  updateQuote,
  updateQuoteStatus,
} from "@/backend/actions/quote-actions";
import { createClient } from "@/backend/actions/client-actions";
import type { Client, Quote, QuoteItem } from "@/generated/prisma/browser";
import { QuoteStatus } from "@/generated/prisma/enums";
import { ConfirmLockActionDialog } from "@/components/dashboard/confirm-lock-action-dialog";
import { DashboardActionsMenu } from "@/components/dashboard/dashboard-actions-menu";
import { QuoteBulkDialog } from "@/components/dashboard/quote-bulk-dialog";
import { AccountStatementDialog } from "@/components/dashboard/account-statement-dialog";
import { useDashboardModalOverlay } from "@/components/dashboard/dashboard-modal-context";
import { startDashboardRouteTransition } from "@/components/dashboard/dashboard-route-transition";
import { useDashboardTopbarActions } from "@/components/dashboard/dashboard-topbar-actions";
import { QUOTE_CURRENCY_OPTIONS, normalizeQuoteCurrencyCode } from "@/frontend/constants/quote-currencies";
import { formatDate, formatDecimal, formatNumber } from "@/frontend/format";
import { normalizeArabic } from "@/frontend/arabic-search";
import { onLineItemEnterKeyNavigate } from "@/frontend/line-item-enter-navigation";
import {
  ClipboardList,
  Eye,
  FileDown,
  FileText,
  Loader2,
  Mail,
  MessageCircle,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { QuotePrefillFromWebsiteOrder } from "@/frontend/types/quote-from-order";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type QuoteWithRelations = Quote & {
  client: Client;
  items: QuoteItem[];
};

const CURRENCIES = QUOTE_CURRENCY_OPTIONS;

type LineDraft = {
  key: string;
  description: string;
  hsCode: string;
  origin: string;
  unitPrice: string;
  quantity: string;
  discount: string;
};

function newLine(): LineDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    description: "",
    hsCode: "",
    origin: "",
    unitPrice: "",
    quantity: "1",
    discount: "",
  };
}

/** Status labels for quotations UI (Arabic). */
function statusLabelAr(s: QuoteStatus): string {
  switch (s) {
    case QuoteStatus.DRAFT:
      return "مسودة";
    case QuoteStatus.SENT:
      return "مُرسل";
    case QuoteStatus.ACCEPTED:
      return "مقبول";
    case QuoteStatus.REJECTED:
      return "مرفوض";
    case QuoteStatus.EXPIRED:
      return "منتهي";
    case QuoteStatus.CONVERTED:
      return "محول لفاتورة";
    default:
      return s;
  }
}

function quoteUiErrorMessage(msg: string): string {
  const known: Record<string, string> = {
    "Quote not found": "العرض غير موجود",
    "Converted quotations cannot change status":
      "لا يمكن تغيير حالة العروض المحوّلة إلى فاتورة هنا",
    "Failed to download PDF": "تعذر تنزيل ملف PDF",
    "Cannot delete a quotation that was converted to an invoice":
      "لا يمكن حذف عرض تم تحويله إلى فاتورة",
    "Quote has already been converted": "تم تحويل هذا العرض إلى فاتورة مسبقاً",
    "يمكن تعديل بنود عرض السعر والحقول الأساسية في حالة المسودة فقط.":
      "يمكن تعديل بنود عرض السعر والحقول الأساسية في حالة المسودة فقط.",
  };
  return known[msg] ?? msg;
}

const EDITABLE_STATUS_OPTIONS: QuoteStatus[] = [
  QuoteStatus.DRAFT,
  QuoteStatus.SENT,
  QuoteStatus.ACCEPTED,
  QuoteStatus.REJECTED,
  QuoteStatus.EXPIRED,
];

/** All statuses editable from the modal, plus «محول لفاتورة» (saving that option runs تحويل إلى فاتورة). */
const STATUS_EDIT_MODAL_OPTIONS: QuoteStatus[] = [...EDITABLE_STATUS_OPTIONS, QuoteStatus.CONVERTED];

async function downloadQuotePdf(quoteId: string, quoteNumber: string): Promise<void> {
  const res = await fetch(`/api/quotes/${quoteId}/pdf`, { credentials: "include" });
  if (!res.ok) {
    let msg = quoteUiErrorMessage("Failed to download PDF");
    try {
      const j = (await res.json()) as { error?: string };
      if (j.error) msg = quoteUiErrorMessage(j.error);
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${quoteNumber}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function previewQuotePdf(quoteId: string, isConfirmed: boolean) {
  const url = isConfirmed
    ? `/api/quotes/${quoteId}/pdf`
    : `/api/quotes/${quoteId}/pdf?draft=1`;
  window.open(url, "_blank", "noopener,noreferrer");
}

async function downloadQuotePurchaseOrderPdf(quoteId: string, quoteNumber: string): Promise<void> {
  const res = await fetch(`/api/quotes/${quoteId}/purchase-order-pdf`, { credentials: "include" });
  if (!res.ok) {
    let msg = quoteUiErrorMessage("Failed to download PDF");
    try {
      const j = (await res.json()) as { error?: string };
      if (j.error) msg = quoteUiErrorMessage(j.error);
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const safe = quoteNumber.replace(/[^\w.-]+/g, "_");
  a.download = `PO-${safe}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function fmtMoney(n: number, cur: string) {
  return `${formatDecimal(n, 2)} ${cur}`;
}

function routeSegment(city: string | null | undefined, country: string | null | undefined): string {
  const c = city?.trim();
  const co = country?.trim();
  if (!co && !c) return "";
  if (!c) return co ?? "";
  if (!co) return c;
  return `${c}, ${co}`;
}

function formatQuoteRoute(q: QuoteWithRelations): string {
  if (!q.fromCountry?.trim() && !q.toCountry?.trim()) return "—";
  return `${routeSegment(q.fromCity, q.fromCountry)} ← ${routeSegment(q.toCity, q.toCountry)}`;
}

type Props = {
  initialQuotes: QuoteWithRelations[];
  clients: Array<Pick<Client, "id" | "name" | "company" | "phone">>;
  generalClientId: string;
  operatingCountries: string[];
  defaultCurrency: string;
  defaultTaxRate: number;
  taxRatesByCurrency: Record<string, unknown>;
  internationalWeightRequired: boolean;
  internationalWeightUnit: string;
  quotePrefillFromOrder?: QuotePrefillFromWebsiteOrder | null;
  /** null = admin/no restriction. string[] = allowed currency codes for this employee. */
  employeeCurrencies?: string[] | null;
};

export function QuotationsPageClient({
  initialQuotes,
  clients: initialClients,
  generalClientId,
  operatingCountries,
  defaultCurrency,
  defaultTaxRate,
  taxRatesByCurrency,
  internationalWeightRequired,
  internationalWeightUnit,
  quotePrefillFromOrder = null,
  employeeCurrencies,
}: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setFullscreenModalOpen } = useDashboardModalOverlay();
  const { setRight: setTopbarRight } = useDashboardTopbarActions();
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [quotes, setQuotes] = useState(initialQuotes);
  const [filterCurrency, setFilterCurrency] = useState("");
  const [filterClientId, setFilterClientId] = useState("");
  const [filterDocType, setFilterDocType] = useState<"" | "STANDARD" | "STORAGE" | "SHIPPING">("");
  const [filterSearch, setFilterSearch] = useState("");
  const [filtersVisible, setFiltersVisible] = useState(true);
  useEffect(() => {
    setTopbarRight(
      <button
        type="button"
        className="inline-flex size-11 items-center justify-center rounded-xl bg-white/10 text-white shadow-sm ring-1 ring-white/15 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35"
        onClick={() => setFiltersVisible((v) => !v)}
        aria-label={filtersVisible ? "إخفاء التصفية" : "إظهار التصفية"}
        title={filtersVisible ? "إخفاء التصفية" : "إظهار التصفية"}
      >
        <Search className="h-5 w-5" aria-hidden />
      </button>,
    );
    return () => setTopbarRight(null);
  }, [filtersVisible, setTopbarRight]);
  const [clients, setClients] = useState(() => [...initialClients]);
  const [modalOpen, setModalOpen] = useState(false);
  // ── Account statement ────────────────────────────────────────
  const [acctStmtOpen, setAcctStmtOpen] = useState(false);
  // ── Bulk state ──────────────────────────────────────────────
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkClientId, setBulkClientId] = useState("");
  const [bulkDateFrom, setBulkDateFrom] = useState("");
  const [bulkDateTo, setBulkDateTo] = useState("");
  const [bulkStatusFilter, setBulkStatusFilter] = useState<"all" | "confirmed">("all");
  const [bulkSendMode, setBulkSendMode] = useState<"email" | "whatsapp" | null>(null);
  const [bulkDownloading, setBulkDownloading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusEdit, setStatusEdit] = useState<QuoteWithRelations | null>(null);
  const [nextQuoteStatus, setNextQuoteStatus] = useState<QuoteStatus>(QuoteStatus.DRAFT);
  const [statusSaving, setStatusSaving] = useState(false);
  const [statusFormError, setStatusFormError] = useState("");
  const [rowBusy, setRowBusy] = useState<{
    id: string;
    kind: "send" | "download" | "downloadPo" | "delete" | "convert";
  } | null>(null);

  const [currency, setCurrency] = useState<string>(() =>
    normalizeQuoteCurrencyCode(defaultCurrency || CURRENCIES[0].code),
  );
  const [taxRate, setTaxRate] = useState(() => {
    const cur = (defaultCurrency ?? "").trim().toUpperCase();
    const mapped = taxRatesByCurrency?.[cur];
    const n = typeof mapped === "number" ? mapped : parseFloat(String(mapped ?? ""));
    return String(Number.isFinite(n) ? n : Number.isFinite(defaultTaxRate) ? defaultTaxRate : 0);
  });
  const [clientId, setClientId] = useState(() => generalClientId || "");
  const [clientSearch, setClientSearch] = useState("");
  const [isInternational, setIsInternational] = useState(false);
  const [routeEnabled, setRouteEnabled] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddName, setQuickAddName] = useState("");
  const [quickAddContact, setQuickAddContact] = useState("");
  const [quickAddSaving, setQuickAddSaving] = useState(false);
  const [totalWeight, setTotalWeight] = useState("");
  const [addTotalWeightKg, setAddTotalWeightKg] = useState("");
  const [validUntil, setValidUntil] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });
  const [fromCountry, setFromCountry] = useState("");
  const [fromCity, setFromCity] = useState("");
  const [toCountry, setToCountry] = useState("");
  const [toCity, setToCity] = useState("");
  const [lines, setLines] = useState<LineDraft[]>(() => [newLine()]);
  const [docType, setDocType] = useState<"STANDARD" | "STORAGE" | "SHIPPING">("STANDARD");
  const [periodFrom, setPeriodFrom] = useState("");
  const [periodTo, setPeriodTo] = useState("");
  const [senderPhone, setSenderPhone] = useState("");
  const [senderPhoneTouched, setSenderPhoneTouched] = useState(false);
  const [shippingClientRole, setShippingClientRole] = useState<"SENDER" | "RECEIVER">("RECEIVER");
  const [receiverName, setReceiverName] = useState("");
  const [receiverPhone, setReceiverPhone] = useState("");
  const [receiverTouched, setReceiverTouched] = useState(false);
  const [pendingWebsiteOrderRequestId, setPendingWebsiteOrderRequestId] = useState<string | null>(null);
  const [editingQuoteId, setEditingQuoteId] = useState<string | null>(null);
  const [editingQuoteNumber, setEditingQuoteNumber] = useState<string | null>(null);
  const [lockDialog, setLockDialog] = useState<null | { kind: "send" | "pdf" | "po"; q: QuoteWithRelations }>(
    null,
  );
  const prefillAppliedRef = useRef<string | null>(null);

  useEffect(() => {
    setPortalTarget(document.getElementById("dashboard-modal-root") ?? document.body);
  }, []);

  useEffect(() => {
    if (searchParams.get("bulk") === "1") {
      setBulkMode(true);
      router.replace("/dashboard/quotations");
    }
  }, [searchParams, router]);

  /** Employee-restricted quotes (pre-filter by allowed currencies). */
  const employeeQuotes = useMemo(() => {
    if (!employeeCurrencies || employeeCurrencies.length === 0) return quotes;
    const allowed = new Set(employeeCurrencies.map((c) => c.toUpperCase()));
    return quotes.filter((q) => allowed.has(String(q.currency ?? "").trim().toUpperCase()));
  }, [quotes, employeeCurrencies]);

  const availableCurrencies = useMemo(() => {
    const set = new Set<string>();
    for (const q of employeeQuotes) {
      const cur = String(q.currency ?? "").trim().toUpperCase();
      if (cur) set.add(cur);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [employeeQuotes]);

  const allUniqueClients = useMemo(() => {
    const map = new Map<string, string>();
    for (const q of employeeQuotes) {
      if (!map.has(q.client.id)) map.set(q.client.id, q.client.name);
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [employeeQuotes]);

  const filteredQuotes = useMemo(() => {
    let result = employeeQuotes;
    if (filterCurrency) {
      const cur = filterCurrency.trim().toUpperCase();
      result = result.filter(
        (q) => String(q.currency ?? "").trim().toUpperCase() === cur,
      );
    }
    if (filterClientId) {
      result = result.filter((q) => q.client.id === filterClientId);
    }
    if (filterDocType) {
      result = result.filter((q) => {
        const dt = ((q as unknown as { docType?: string }).docType ?? "STANDARD").toUpperCase();
        return dt === filterDocType;
      });
    }
    if (filterSearch.trim()) {
      const sq = normalizeArabic(filterSearch.trim());
      result = result.filter(
        (q) =>
          normalizeArabic(q.quoteNumber).includes(sq) ||
          normalizeArabic(q.client.name).includes(sq) ||
          normalizeArabic(q.notes ?? "").includes(sq),
      );
    }
    return result;
  }, [filterCurrency, filterClientId, filterDocType, filterSearch, employeeQuotes]);

  const bulkFilteredQuotes = useMemo(() => {
    if (!bulkClientId) return [];
    return filteredQuotes.filter((q) => {
      if (q.client.id !== bulkClientId) return false;
      if (q.status === QuoteStatus.REJECTED || q.status === QuoteStatus.EXPIRED) return false;
      if (bulkStatusFilter === "confirmed" && q.status !== QuoteStatus.ACCEPTED && q.status !== QuoteStatus.CONVERTED) return false;
      if (bulkDateFrom && new Date(q.issueDate) < new Date(bulkDateFrom)) return false;
      if (bulkDateTo) {
        const end = new Date(bulkDateTo); end.setHours(23, 59, 59, 999);
        if (new Date(q.issueDate) > end) return false;
      }
      return true;
    });
  }, [filteredQuotes, bulkClientId, bulkStatusFilter, bulkDateFrom, bulkDateTo]);

  const bulkUniqueClients = useMemo(() => {
    const map = new Map<string, string>();
    for (const q of filteredQuotes) {
      if (!map.has(q.client.id)) map.set(q.client.id, q.client.name);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [filteredQuotes]);

  useEffect(() => {
    if (!quotePrefillFromOrder) return;
    const key = quotePrefillFromOrder.websiteOrderRequestId;
    if (prefillAppliedRef.current === key) return;
    prefillAppliedRef.current = key;

    setCurrency(normalizeQuoteCurrencyCode(quotePrefillFromOrder.currency));
    setTaxRate(String(Number.isFinite(quotePrefillFromOrder.taxRate) ? quotePrefillFromOrder.taxRate : 0));
    setClientId(quotePrefillFromOrder.clientId);
    setTotalWeight(quotePrefillFromOrder.totalWeight);
    setAddTotalWeightKg("");
    setValidUntil(quotePrefillFromOrder.validUntil);
    setFromCountry(quotePrefillFromOrder.fromCountry);
    setFromCity(quotePrefillFromOrder.fromCity);
    setToCountry(quotePrefillFromOrder.toCountry);
    setToCity(quotePrefillFromOrder.toCity);
    setIsInternational(true);
    setRouteEnabled(true);
    setDocType(quotePrefillFromOrder.docType ?? "SHIPPING");
    if (quotePrefillFromOrder.docType === "STORAGE") {
      setPeriodFrom(quotePrefillFromOrder.periodFrom ?? "");
      setPeriodTo(quotePrefillFromOrder.periodTo ?? "");
    } else {
      const role = quotePrefillFromOrder.shippingClientRole === "SENDER" ? "SENDER" : "RECEIVER";
      setShippingClientRole(role);
      setSenderPhone(quotePrefillFromOrder.senderPhone ?? "");
      setSenderPhoneTouched(Boolean(quotePrefillFromOrder.senderPhone));
      setReceiverName(quotePrefillFromOrder.receiverName ?? "");
      setReceiverPhone(quotePrefillFromOrder.receiverPhone ?? "");
      setReceiverTouched(Boolean(quotePrefillFromOrder.receiverName || quotePrefillFromOrder.receiverPhone));
    }
    setLines(
      quotePrefillFromOrder.lines.map((l) => ({
        ...newLine(),
        description: l.description,
        hsCode: l.hsCode,
        origin: l.origin,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        discount: "",
      })),
    );
    setPendingWebsiteOrderRequestId(key);
    setModalOpen(true);
    router.replace("/dashboard/quotations", { scroll: false });
  }, [quotePrefillFromOrder, router]);

  useEffect(() => {
    setFullscreenModalOpen(modalOpen);
    if (modalOpen) {
      document.documentElement.style.overflow = "hidden";
    } else {
      document.documentElement.style.overflow = "";
    }
    return () => {
      document.documentElement.style.overflow = "";
      setFullscreenModalOpen(false);
    };
  }, [modalOpen, setFullscreenModalOpen]);

  const sumQty = useMemo(
    () =>
      lines.reduce((acc, l) => {
        const q = parseFloat(l.quantity);
        return acc + (Number.isFinite(q) ? q : 0);
      }, 0),
    [lines],
  );

  const lineTotals = useMemo(
    () =>
      lines.map((l) => {
        const q = parseFloat(l.quantity);
        const p = parseFloat(l.unitPrice);
        const d = parseFloat(l.discount);
        const qq = Number.isFinite(q) ? q : 0;
        const pp = Number.isFinite(p) ? p : 0;
        const dd = Number.isFinite(d) ? Math.max(0, d) : 0;
        return Math.max(0, qq * pp - dd);
      }),
    [lines],
  );

  const grandLineTotal = useMemo(() => lineTotals.reduce((a, b) => a + b, 0), [lineTotals]);
  const totalDiscount = useMemo(
    () =>
      lines.reduce((acc, l) => {
        const d = parseFloat(l.discount);
        return acc + (Number.isFinite(d) ? Math.max(0, d) : 0);
      }, 0),
    [lines],
  );
  const taxAmount = useMemo(() => {
    const tr = parseFloat(taxRate);
    if (!Number.isFinite(tr) || tr <= 0) return 0;
    return grandLineTotal * (tr / 100);
  }, [grandLineTotal, taxRate]);
  const grandTotalWithTax = useMemo(() => grandLineTotal + taxAmount, [grandLineTotal, taxAmount]);
  const isSar = currency.trim().toUpperCase() === "SAR";

  async function refreshList() {
    const r = await getQuotes({ limit: 200 });
    if (r.success) setQuotes(r.data.data as QuoteWithRelations[]);
  }

  function resetForm() {
    const cur = normalizeQuoteCurrencyCode(defaultCurrency || CURRENCIES[0].code);
    setCurrency(cur);
    const code = (cur ?? "").trim().toUpperCase();
    const mapped = taxRatesByCurrency?.[code];
    const n = typeof mapped === "number" ? mapped : parseFloat(String(mapped ?? ""));
    setTaxRate(String(Number.isFinite(n) ? n : Number.isFinite(defaultTaxRate) ? defaultTaxRate : 0));
    setClientId(generalClientId || "");
    setClientSearch("");
    setIsInternational(false);
    setRouteEnabled(false);
    setTotalWeight("");
    setAddTotalWeightKg("");
    const d = new Date();
    d.setDate(d.getDate() + 30);
    setValidUntil(d.toISOString().slice(0, 10));
    setFromCountry("");
    setFromCity("");
    setToCountry("");
    setToCity("");
    setLines([newLine()]);
    setDocType("STANDARD");
    setPeriodFrom("");
    setPeriodTo("");
    setSenderPhone("");
    setSenderPhoneTouched(false);
    setReceiverName("");
    setReceiverPhone("");
    setPendingWebsiteOrderRequestId(null);
    setEditingQuoteId(null);
    setEditingQuoteNumber(null);
  }

  function populateFormFromQuote(q: QuoteWithRelations) {
    setCurrency(normalizeQuoteCurrencyCode(q.currency));
    setTaxRate(String(Number.isFinite(q.taxRate) ? q.taxRate : 0));
    setClientId(q.clientId);
    setIsInternational(q.isInternational);
    const hasRoute = Boolean(
      q.fromCountry?.trim() ||
        q.toCountry?.trim() ||
        q.fromCity?.trim() ||
        q.toCity?.trim(),
    );
    setRouteEnabled(hasRoute);
    const sar = normalizeQuoteCurrencyCode(q.currency).trim().toUpperCase() === "SAR";
    if (q.isInternational) {
      setTotalWeight(String(q.totalWeight ?? ""));
      setAddTotalWeightKg("");
    } else {
      setTotalWeight("");
      setAddTotalWeightKg(sar ? String(q.totalWeight ?? "") : "");
    }
    setValidUntil(new Date(q.validUntil).toISOString().slice(0, 10));
    setFromCountry(q.fromCountry ?? "");
    setFromCity(q.fromCity ?? "");
    setToCountry(q.toCountry ?? "");
    setToCity(q.toCity ?? "");
    setLines(
      q.items.length > 0
        ? [...q.items]
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((it) => ({
              key: it.id,
              description: it.description,
              hsCode: it.hsCode ?? "",
              origin: it.origin ?? "",
              quantity: String(it.quantity),
              unitPrice: String(it.unitPrice),
              discount: String(((it as unknown as { discount?: number | null }).discount ?? "") || ""),
            }))
        : [newLine()],
    );
    const qDocType = ((q as unknown as { docType?: string }).docType ?? "STANDARD") as
      | "STANDARD"
      | "STORAGE"
      | "SHIPPING";
    setDocType(qDocType);
    const pf = (q as unknown as { periodFrom?: Date | string | null }).periodFrom;
    const pt = (q as unknown as { periodTo?: Date | string | null }).periodTo;
    setPeriodFrom(pf ? new Date(pf).toISOString().slice(0, 10) : "");
    setPeriodTo(pt ? new Date(pt).toISOString().slice(0, 10) : "");
    const qSenderPhone = ((q as unknown as { senderPhone?: string | null }).senderPhone ?? "") as string;
    const qReceiverName = ((q as unknown as { receiverName?: string | null }).receiverName ?? "") as string;
    const qReceiverPhone = ((q as unknown as { receiverPhone?: string | null }).receiverPhone ?? "") as string;
    setSenderPhone(qSenderPhone);
    setSenderPhoneTouched(Boolean(qSenderPhone));
    setReceiverName(qReceiverName);
    setReceiverPhone(qReceiverPhone);
  }

  function openQuoteFullEdit(q: QuoteWithRelations) {
    if (q.status === QuoteStatus.CONVERTED) return;
    if (q.status !== QuoteStatus.DRAFT) {
      toast.error("يمكن تعديل بنود العرض في المسودة فقط.");
      return;
    }
    populateFormFromQuote(q);
    setEditingQuoteId(q.id);
    setEditingQuoteNumber(q.quoteNumber);
    setModalOpen(true);
  }

  function openModal() {
    resetForm();
    setModalOpen(true);
  }

  function closeQuoteModal() {
    setModalOpen(false);
    resetForm();
  }

  const filteredClients = clients.filter((c) => {
    const q = normalizeArabic(clientSearch.trim());
    if (!q) return true;
    return normalizeArabic(c.name ?? "").includes(q) || normalizeArabic(c.company ?? "").includes(q);
  });

  const selectedClient = clients.find((c) => c.id === clientId);
  const selectedClientPhone = (selectedClient?.phone ?? "").trim();

  useEffect(() => {
    if (docType !== "SHIPPING") return;
    if (shippingClientRole === "SENDER") {
      if (senderPhoneTouched) return;
      setSenderPhone(selectedClientPhone);
      return;
    }
    if (!senderPhoneTouched) setSenderPhone("");
    if (receiverTouched) return;
    const nm = (selectedClient?.name ?? "").trim();
    setReceiverName(nm);
    setReceiverPhone(selectedClientPhone);
  }, [
    docType,
    shippingClientRole,
    senderPhoneTouched,
    receiverTouched,
    selectedClientPhone,
    selectedClient?.name,
  ]);

  /** تغيير العميل = إعادة تعيين «عُدِّل يدوياً» كي يُستنسخ رقم العميل الجديد. */
  useEffect(() => {
    setSenderPhoneTouched(false);
    setReceiverTouched(false);
  }, [clientId]);

  async function handleQuickAddClient() {
    const name = quickAddName.trim();
    if (name.length < 2) {
      toast.error("اسم العميل يجب أن يكون حرفين على الأقل");
      return;
    }
    const contact = quickAddContact.trim();
    if (!contact) {
      toast.error("رقم التواصل مطلوب");
      return;
    }
    setQuickAddSaving(true);
    try {
      const r = await createClient({ name, phone: contact, whatsapp: contact });
      if (!r.success) {
        toast.error(r.error);
        return;
      }
      setClients((prev) => [
        { id: r.data.id, name: r.data.name, company: r.data.company ?? null, phone: r.data.phone ?? null },
        ...prev,
      ]);
      setClientId(r.data.id);
      setQuickAddOpen(false);
      setQuickAddName("");
      setQuickAddContact("");
    } finally {
      setQuickAddSaving(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!clientId) {
      toast.error("اختر العميل");
      return;
    }
    /** العروض المحلية لا تلزم باختيار دول؛ المسار الاختياري لا يفرض الدول. */
    if (isInternational) {
      if (operatingCountries.length === 0) {
        toast.error("أضف دولاً معتمدة من الإعدادات قبل إنشاء عرض سعر دولي.");
        return;
      }
      if (!fromCountry || !toCountry) {
        toast.error("اختر الدولة لـ «من» و«إلى» من القائمة المعتمدة.");
        return;
      }
      if (fromCountry === toCountry) {
        toast.error("العرض الدولي يجب أن يكون لمسار دولي (من ≠ إلى).");
        return;
      }
    }
    let w = 0;
    if (isInternational) {
      const parsedW = parseFloat(totalWeight);
      if (!Number.isFinite(parsedW) || parsedW < 0) {
        toast.error("أدخل الوزن الإجمالي (رقم صحيح أو عشري)");
        return;
      }
      if (internationalWeightRequired && totalWeight.trim() === "") {
        toast.error("الوزن الإجمالي مطلوب للعروض الدولية.");
        return;
      }
      w = Number.isFinite(parsedW) ? parsedW : 0;
    } else if (isSar) {
      const rawW = addTotalWeightKg.trim().replace(",", ".");
      const parsedW = rawW === "" ? 0 : Number.parseFloat(rawW);
      if (!Number.isFinite(parsedW) || parsedW < 0) {
        toast.error("أدخل وزناً إجمالياً صالحاً بالكيلوغرام (أو اتركه فارغاً للصفر).");
        return;
      }
      w = parsedW;
    }
    const tr = parseFloat(taxRate);
    if (!Number.isFinite(tr) || tr < 0 || tr > 100) {
      toast.error("نسبة الضريبة غير صالحة (0 إلى 100)");
      return;
    }
    const items = lines.map((l, i) => ({
      description: l.description.trim(),
      hsCode: isInternational ? l.hsCode.trim() : "",
      origin: isInternational ? l.origin.trim() : "",
      quantity: parseFloat(l.quantity),
      discount: l.discount.trim() === "" ? null : parseFloat(l.discount),
      unitPrice: parseFloat(l.unitPrice),
      sortOrder: i,
    }));
    for (const it of items) {
      if (!it.description) {
        toast.error("اكمل الوصف لكل سطر");
        return;
      }
      if (isInternational && (!it.hsCode || !it.origin)) {
        toast.error("اكمل الوصف ورمز HS وأصل البضاعة لكل سطر");
        return;
      }
      if (!Number.isFinite(it.quantity) || it.quantity <= 0) {
        toast.error("الكمية يجب أن تكون أكبر من صفر في كل سطر");
        return;
      }
      if (!Number.isFinite(it.unitPrice) || it.unitPrice < 0) {
        toast.error("سعر الوحدة غير صالح");
        return;
      }
      if (it.discount !== null && (!Number.isFinite(it.discount) || it.discount < 0)) {
        toast.error("قيمة الخصم غير صالحة");
        return;
      }
    }
    if (docType === "STORAGE") {
      if (!periodFrom) {
        toast.error("أدخل بداية فترة التخزين.");
        return;
      }
      if (!periodTo) {
        toast.error("أدخل نهاية فترة التخزين.");
        return;
      }
      if (new Date(periodFrom) > new Date(periodTo)) {
        toast.error("نهاية فترة التخزين يجب أن تكون بعد بدايتها.");
        return;
      }
    }
    if (docType === "SHIPPING") {
      if (!receiverName.trim()) {
        toast.error("أدخل اسم المستلم.");
        return;
      }
    }
    setSaving(true);
    try {
      const basePayload = {
        isInternational,
        clientId,
        currency: normalizeQuoteCurrencyCode(currency),
        validUntil: new Date(validUntil).toISOString(),
        taxRate: tr,
        totalWeight: w,
        fromCountry: isInternational || routeEnabled ? fromCountry : "",
        fromCity: isInternational || routeEnabled ? fromCity.trim() : "",
        toCountry: isInternational || routeEnabled ? toCountry : "",
        toCity: isInternational || routeEnabled ? toCity.trim() : "",
        notes: null,
        terms: null,
        docType,
        periodFrom: docType === "STORAGE" && periodFrom ? periodFrom : null,
        periodTo: docType === "STORAGE" && periodTo ? periodTo : null,
        senderPhone: docType === "SHIPPING" ? senderPhone.trim() || null : null,
        receiverName: docType === "SHIPPING" ? receiverName.trim() || null : null,
        receiverPhone: docType === "SHIPPING" ? receiverPhone.trim() || null : null,
        items,
      };
      const res = editingQuoteId
        ? await updateQuote(editingQuoteId, basePayload)
        : await createQuote({
            ...basePayload,
            ...(pendingWebsiteOrderRequestId
              ? { websiteOrderRequestId: pendingWebsiteOrderRequestId }
              : {}),
          });
      if (!res.success) {
        toast.error(quoteUiErrorMessage(res.error));
        return;
      }
      toast.success(editingQuoteId ? "تم حفظ تعديلات عرض السعر" : "تم حفظ عرض السعر");
      closeQuoteModal();
      await refreshList();
    } finally {
      setSaving(false);
    }
  }

  const statusSelectOptions =
    statusEdit?.status === QuoteStatus.CONVERTED
      ? [QuoteStatus.CONVERTED]
      : STATUS_EDIT_MODAL_OPTIONS;

  function openStatusEdit(q: QuoteWithRelations) {
    setStatusFormError("");
    setNextQuoteStatus(q.status);
    setStatusEdit(q);
  }

  async function handleSaveStatus() {
    if (!statusEdit || statusEdit.status === QuoteStatus.CONVERTED) return;
    setStatusSaving(true);
    setStatusFormError("");
    try {
      if (nextQuoteStatus === QuoteStatus.CONVERTED) {
        const r = await convertToInvoice(statusEdit.id);
        if (!r.success) {
          setStatusFormError(quoteUiErrorMessage(r.error));
          return;
        }
        setStatusEdit(null);
        await refreshList();
        startDashboardRouteTransition();
        router.push("/dashboard/invoices");
        router.refresh();
        return;
      }
      const r = await updateQuoteStatus(statusEdit.id, nextQuoteStatus);
      if (!r.success) {
        setStatusFormError(quoteUiErrorMessage(r.error));
        return;
      }
      setStatusEdit(null);
      await refreshList();
    } finally {
      setStatusSaving(false);
    }
  }

  function quoteNeedsLockConfirm(q: QuoteWithRelations): boolean {
    return q.status === QuoteStatus.DRAFT;
  }

  function requestSendQuote(q: QuoteWithRelations) {
    if (q.status === QuoteStatus.CONVERTED) return;
    if (quoteNeedsLockConfirm(q)) {
      setLockDialog({ kind: "send", q });
      return;
    }
    void runSendQuote(q);
  }

  async function runSendQuote(q: QuoteWithRelations) {
    setRowBusy({ id: q.id, kind: "send" });
    try {
      await sendQuote(q.id);
      await refreshList();
      await downloadQuotePdf(q.id, q.quoteNumber);
      const email = q.client.email?.trim();
      if (email) {
        const subj = encodeURIComponent(`عرض السعر ${q.quoteNumber}`);
        const body = encodeURIComponent(
          `السلام عليكم ${q.client.name}،\n\nنرفق لكم عرض السعر رقم ${q.quoteNumber} (يُرجى إرفاق ملف PDF الذي تم تنزيله من الجهاز).\n\nمع الشكر`,
        );
        window.location.href = `mailto:${email}?subject=${subj}&body=${body}`;
      } else {
        toast.success(
          "تم تعيين العرض كمرسلاً وتنزيل ملف PDF. أضف بريد العميل في السجل ليفتح البريد تلقائياً لاحقاً.",
        );
      }
    } catch (e) {
      toast.error(e instanceof Error ? quoteUiErrorMessage(e.message) : "تعذر الإرسال");
    } finally {
      setRowBusy(null);
    }
  }

  function requestDownloadQuote(q: QuoteWithRelations) {
    if (quoteNeedsLockConfirm(q)) {
      setLockDialog({ kind: "pdf", q });
      return;
    }
    void runDownloadQuotePlain(q);
  }

  async function runDownloadQuotePlain(q: QuoteWithRelations) {
    setRowBusy({ id: q.id, kind: "download" });
    try {
      await downloadQuotePdf(q.id, q.quoteNumber);
    } catch (e) {
      toast.error(e instanceof Error ? quoteUiErrorMessage(e.message) : "تعذر تنزيل الملف");
    } finally {
      setRowBusy(null);
    }
  }

  function requestDownloadPurchaseOrder(q: QuoteWithRelations) {
    if (quoteNeedsLockConfirm(q)) {
      setLockDialog({ kind: "po", q });
      return;
    }
    void runDownloadPurchaseOrderPlain(q);
  }

  async function runDownloadPurchaseOrderPlain(q: QuoteWithRelations) {
    setRowBusy({ id: q.id, kind: "downloadPo" });
    try {
      await downloadQuotePurchaseOrderPdf(q.id, q.quoteNumber);
    } catch (e) {
      toast.error(e instanceof Error ? quoteUiErrorMessage(e.message) : "تعذر تنزيل الملف");
    } finally {
      setRowBusy(null);
    }
  }

  async function confirmLockQuoteSend() {
    if (!lockDialog || lockDialog.kind !== "send") return;
    const q = lockDialog.q;
    setLockDialog(null);
    await runSendQuote(q);
  }

  async function confirmLockQuotePdf() {
    if (!lockDialog || lockDialog.kind !== "pdf") return;
    const q = lockDialog.q;
    setLockDialog(null);
    setRowBusy({ id: q.id, kind: "download" });
    try {
      await sendQuote(q.id);
      await refreshList();
      await downloadQuotePdf(q.id, q.quoteNumber);
      toast.success("تم التحميل وإصدار عرض السعر");
    } catch (e) {
      toast.error(e instanceof Error ? quoteUiErrorMessage(e.message) : "تعذر تنزيل الملف");
    } finally {
      setRowBusy(null);
    }
  }

  async function confirmLockQuotePo() {
    if (!lockDialog || lockDialog.kind !== "po") return;
    const q = lockDialog.q;
    setLockDialog(null);
    setRowBusy({ id: q.id, kind: "downloadPo" });
    try {
      await sendQuote(q.id);
      await refreshList();
      await downloadQuotePurchaseOrderPdf(q.id, q.quoteNumber);
      toast.success("تم التحميل وإصدار عرض السعر وتنزيل طلب الشراء");
    } catch (e) {
      toast.error(e instanceof Error ? quoteUiErrorMessage(e.message) : "تعذر تنزيل الملف");
    } finally {
      setRowBusy(null);
    }
  }

  async function handleConvertToInvoice(q: QuoteWithRelations) {
    if (q.status === QuoteStatus.CONVERTED) return;
    if (
      !window.confirm(
        `تحويل عرض السعر «${q.quoteNumber}» إلى فاتورة جديدة؟ سيتم إنشاء مسودة فاتورة وربطها بهذا العرض.`,
      )
    ) {
      return;
    }
    setRowBusy({ id: q.id, kind: "convert" });
    try {
      const r = await convertToInvoice(q.id);
      if (!r.success) {
        alert(quoteUiErrorMessage(r.error));
        return;
      }
      await refreshList();
      startDashboardRouteTransition();
      router.push("/dashboard/invoices");
      router.refresh();
    } finally {
      setRowBusy(null);
    }
  }

  async function handleDeleteQuote(q: QuoteWithRelations) {
    if (q.status === QuoteStatus.CONVERTED) {
      alert(quoteUiErrorMessage("Cannot delete a quotation that was converted to an invoice"));
      return;
    }
    if (!window.confirm(`حذف عرض السعر «${q.quoteNumber}» (${q.client.name})؟ لا يمكن التراجع.`)) {
      return;
    }
    setRowBusy({ id: q.id, kind: "delete" });
    try {
      const r = await deleteQuote(q.id);
      if (!r.success) {
        alert(quoteUiErrorMessage(r.error));
        return;
      }
      await refreshList();
    } finally {
      setRowBusy(null);
    }
  }

  /** Icons inherit button text color — tinted circle backgrounds keep glyphs visible even if solid fills fail. */
  async function handleBulkDownloadPdf() {
    if (!bulkFilteredQuotes.length) return;
    setBulkDownloading(true);
    try {
      const res = await fetch("/api/quotes/bulk-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ quoteIds: bulkFilteredQuotes.map((q) => q.id) }),
      });
      if (!res.ok) { toast.error("تعذر توليد PDF"); return; }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${bulkFilteredQuotes[0]?.client?.name ?? "quotes"}_bulk.pdf`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
    } catch { toast.error("تعذر توليد PDF"); }
    finally { setBulkDownloading(false); }
  }

  const quoteActionIcon = "h-5 w-5 shrink-0";

  return (
    <div dir="rtl" lang="ar">
      <div className="sticky top-16 z-20 -mx-3 bg-gray-50/95 px-3 pb-3 pt-1 backdrop-blur md:static md:mx-0 md:bg-transparent md:px-0 md:pb-0 md:pt-0 md:backdrop-blur-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-brand-dark">عروض الأسعار</h1>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <button
            type="button"
            onClick={() => setAcctStmtOpen(true)}
            className="inline-flex flex-1 items-center gap-2 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-brand-dark shadow-sm transition-[border-color,box-shadow,transform] hover:-translate-y-px hover:border-gray-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-light/35 focus-visible:ring-offset-2 sm:flex-none"
          >
            <span className="inline-flex size-9 items-center justify-center rounded-xl bg-brand-light text-white shadow-sm" aria-hidden>
              <FileDown className="h-4 w-4" strokeWidth={2.25} />
            </span>
            <span className="whitespace-nowrap">كشف حساب</span>
          </button>
          <button
            type="button"
            onClick={openModal}
            className="group relative inline-flex flex-1 items-center gap-3 overflow-hidden rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-brand-dark shadow-sm transition-[border-color,box-shadow,transform] hover:-translate-y-px hover:border-gray-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-light/35 focus-visible:ring-offset-2 sm:flex-none"
          >
          <span className="pointer-events-none absolute inset-y-0 start-0 w-12 bg-gray-50" aria-hidden />
          <span
            className="pointer-events-none absolute inset-y-2 start-11 border-e border-dashed border-gray-300"
            aria-hidden
          />
          <span
            className="pointer-events-none absolute start-11 top-0 size-4 -translate-y-1/2 rounded-full bg-gray-50 ring-1 ring-gray-200"
            aria-hidden
          />
          <span
            className="pointer-events-none absolute start-11 bottom-0 size-4 translate-y-1/2 rounded-full bg-gray-50 ring-1 ring-gray-200"
            aria-hidden
          />

          <span className="relative inline-flex size-9 items-center justify-center rounded-xl bg-brand-light text-white shadow-sm" aria-hidden>
            <Receipt className="h-5 w-5" strokeWidth={2.25} />
          </span>
          <span className="relative inline-flex items-center gap-1.5 whitespace-nowrap">
            <Plus className="h-4 w-4 text-brand-light" strokeWidth={2.75} aria-hidden />
            إضافة عرض سعر
          </span>
          </button>
          </div>
        </div>

        <div className="mt-3">
          {filtersVisible ? (
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              {/* العملة */}
              <select
                value={filterCurrency}
                onChange={(e) => setFilterCurrency(e.target.value)}
                className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 sm:h-9 sm:w-auto"
              >
                <option value="">العملة: الكل</option>
                {availableCurrencies.map((cur) => (
                  <option key={cur} value={cur}>
                    {cur}
                  </option>
                ))}
              </select>

              {/* العملاء */}
              <select
                value={filterClientId}
                onChange={(e) => setFilterClientId(e.target.value)}
                className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 sm:h-9 sm:w-auto"
              >
                <option value="">العملاء: الكل</option>
                {allUniqueClients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              {/* نوع المستند */}
              <select
                value={filterDocType}
                onChange={(e) => setFilterDocType(e.target.value as typeof filterDocType)}
                className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 sm:h-9 sm:w-auto"
              >
                <option value="">المستند: الكل</option>
                <option value="STANDARD">عادية</option>
                <option value="SHIPPING">شحن</option>
                <option value="STORAGE">تخزين</option>
              </select>

              {/* البحث */}
              <div className="relative col-span-2 w-full sm:col-span-1 sm:flex-1 sm:min-w-[220px]">
                <Search className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={filterSearch}
                  onChange={(e) => setFilterSearch(e.target.value)}
                  placeholder="ابحث برقم العرض أو اسم العميل أو الملاحظات…"
                  className="h-10 w-full rounded-xl border border-gray-300 bg-white pe-9 ps-9 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 sm:h-9"
                />
                {filterSearch && (
                  <button
                    type="button"
                    onClick={() => setFilterSearch("")}
                    className="absolute start-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    aria-label="مسح"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* ── Inline bulk filter strip ── */}
      {bulkMode && (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[160px] flex-1">
              <label className="block text-xs font-medium text-emerald-900 mb-1">العميل</label>
              <select value={bulkClientId} onChange={(e) => setBulkClientId(e.target.value)}
                className="h-10 w-full rounded-xl border border-emerald-200 bg-white px-3 text-sm text-gray-900 focus:border-emerald-500 focus:outline-none">
                <option value="">— اختر عميلاً —</option>
                {bulkUniqueClients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="min-w-[130px]">
              <label className="block text-xs font-medium text-emerald-900 mb-1">من تاريخ</label>
              <input type="date" value={bulkDateFrom} onChange={(e) => setBulkDateFrom(e.target.value)}
                className="h-10 w-full rounded-xl border border-emerald-200 bg-white px-3 text-sm focus:border-emerald-500 focus:outline-none" dir="ltr" />
            </div>
            <div className="min-w-[130px]">
              <label className="block text-xs font-medium text-emerald-900 mb-1">إلى تاريخ</label>
              <input type="date" value={bulkDateTo} onChange={(e) => setBulkDateTo(e.target.value)}
                className="h-10 w-full rounded-xl border border-emerald-200 bg-white px-3 text-sm focus:border-emerald-500 focus:outline-none" dir="ltr" />
            </div>
            <div>
              <label className="block text-xs font-medium text-emerald-900 mb-1">الحالة</label>
              <div className="flex gap-1.5">
                {(["all", "confirmed"] as const).map((opt) => (
                  <button key={opt} type="button" onClick={() => setBulkStatusFilter(opt)}
                    className={`h-10 rounded-xl px-3 text-sm font-medium transition-colors ${
                      bulkStatusFilter === opt ? "bg-emerald-600 text-white" : "bg-white text-gray-700 ring-1 ring-emerald-200 hover:bg-emerald-50"
                    }`}>
                    {opt === "all" ? "الكل" : "المؤكد فقط"}
                  </button>
                ))}
              </div>
            </div>
            <button type="button" onClick={() => setBulkMode(false)}
              className="h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-500 hover:bg-gray-50">
              <X className="h-4 w-4" />
            </button>
          </div>
          {bulkClientId && (
            <p className="mt-3 text-xs text-emerald-800">
              {bulkFilteredQuotes.length === 0
                ? "لا توجد عروض تطابق هذه التصفية"
                : `${bulkFilteredQuotes.length} عرض — إجمالي: ${bulkFilteredQuotes.reduce((s, q) => s + q.total, 0).toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${[...new Set(bulkFilteredQuotes.map((q) => q.currency ?? ""))].join(" / ")}`}
            </p>
          )}
        </div>
      )}

      {/* ── Bulk action bar ── */}
      {bulkMode && bulkFilteredQuotes.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-600 px-5 py-3 shadow-md">
          <span className="text-sm font-semibold text-white">
            {bulkFilteredQuotes.length} عرض محدد
            {bulkFilteredQuotes.some((q) => q.status !== QuoteStatus.ACCEPTED && q.status !== QuoteStatus.CONVERTED) && (
              <span className="mr-2 rounded-full bg-white/20 px-2 py-0.5 text-xs font-medium text-white">
                غير المؤكدة ستظهر كمسودة
              </span>
            )}
          </span>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={bulkDownloading} onClick={handleBulkDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/25 disabled:opacity-60">
              {bulkDownloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
              تحميل PDF
            </button>
            <button type="button" onClick={() => setBulkSendMode("whatsapp")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/25">
              <MessageCircle className="h-4 w-4" />
              واتساب
            </button>
            <button type="button" onClick={() => setBulkSendMode("email")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-50">
              <Mail className="h-4 w-4" />
              بريد إلكتروني
            </button>
          </div>
        </div>
      )}

      {/* Mobile: cards (each quote = 1 card). Desktop: table. */}
      <div className="mt-6 md:hidden">
        {filteredQuotes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-10 text-center text-sm text-gray-600">
            لا توجد عروض أسعار بعد. اضغط «إضافة عرض سعر» للبدء.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredQuotes.map((q) => {
                const busySend = rowBusy?.id === q.id && rowBusy.kind === "send";
                const busyDl = rowBusy?.id === q.id && rowBusy.kind === "download";
                const busyDlPo = rowBusy?.id === q.id && rowBusy.kind === "downloadPo";
                const busyDel = rowBusy?.id === q.id && rowBusy.kind === "delete";
                const busyConv = rowBusy?.id === q.id && rowBusy.kind === "convert";
                const rowActionsDisabled = busySend || busyDl || busyDlPo || busyDel || busyConv;
                const converted = q.status === QuoteStatus.CONVERTED;
                return (
                  <article
                    key={q.id}
                    className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-gray-500">رقم العرض</p>
                        <p className="truncate text-base font-bold text-brand-dark" dir="ltr" lang="en">
                          {q.quoteNumber}
                        </p>
                        <p className="mt-1 truncate text-sm text-gray-800">
                          {q.client.name}
                          {q.client.company?.trim() ? <span className="text-gray-500"> — {q.client.company}</span> : null}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-800">
                        {statusLabelAr(q.status)}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                      <div className="rounded-xl bg-gray-50 px-3 py-2">
                        <p className="text-[11px] text-gray-500">التاريخ</p>
                        <p className="font-semibold text-gray-900">{formatDate(q.issueDate)}</p>
                      </div>
                      <div className="rounded-xl bg-gray-50 px-3 py-2">
                        <p className="text-[11px] text-gray-500">الإجمالي</p>
                        <p className="font-semibold tabular-nums text-gray-900" dir="ltr" lang="en">
                          {fmtMoney(q.total, q.currency)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 rounded-xl border border-gray-200 bg-white px-3 py-2">
                      <p className="text-[11px] text-gray-500">من ← إلى</p>
                      <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-gray-800">
                        {formatQuoteRoute(q)}
                      </p>
                    </div>

                    <div className="mt-3 flex justify-start">
                      <DashboardActionsMenu
                        items={[
                          {
                            id: "preview",
                            label: "معاينة",
                            icon: <Eye className={quoteActionIcon} strokeWidth={2.25} aria-hidden />,
                            onClick: () => previewQuotePdf(q.id, q.status === QuoteStatus.ACCEPTED || q.status === QuoteStatus.CONVERTED),
                            disabled: rowActionsDisabled,
                          },
                          {
                            id: "edit-body",
                            label: "تعديل",
                            icon: <Pencil className={quoteActionIcon} strokeWidth={2.25} aria-hidden />,
                            onClick: () => openQuoteFullEdit(q),
                            disabled: converted || rowActionsDisabled || q.status !== QuoteStatus.DRAFT,
                          },
                          {
                            id: "status",
                            label: "تحديث",
                            icon: <RefreshCw className={quoteActionIcon} strokeWidth={2.25} aria-hidden />,
                            onClick: () => openStatusEdit(q),
                            disabled: converted || rowActionsDisabled,
                          },
                          {
                            id: "mail",
                            label: "إرسال",
                            icon: busySend ? (
                              <Loader2 className={`${quoteActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                            ) : (
                              <Mail className={quoteActionIcon} strokeWidth={2.25} aria-hidden />
                            ),
                            onClick: () => void requestSendQuote(q),
                            disabled: converted || rowActionsDisabled,
                          },
                          {
                            id: "pdf",
                            label: "تحميل PDF",
                            icon: busyDl ? (
                              <Loader2 className={`${quoteActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                            ) : (
                              <FileDown className={quoteActionIcon} strokeWidth={2.25} aria-hidden />
                            ),
                            onClick: () => void requestDownloadQuote(q),
                            disabled: rowActionsDisabled,
                          },
                          {
                            id: "purchase-order-pdf",
                            label: "تحميل طلب شراء",
                            icon: busyDlPo ? (
                              <Loader2 className={`${quoteActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                            ) : (
                              <ClipboardList className={quoteActionIcon} strokeWidth={2.25} aria-hidden />
                            ),
                            onClick: () => void requestDownloadPurchaseOrder(q),
                            disabled: rowActionsDisabled,
                          },
                          {
                            id: "convert",
                            label: "تحويل إلى فاتورة",
                            icon: busyConv ? (
                              <Loader2 className={`${quoteActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                            ) : (
                              <FileText className={quoteActionIcon} strokeWidth={2.25} aria-hidden />
                            ),
                            onClick: () => void handleConvertToInvoice(q),
                            disabled: converted || rowActionsDisabled,
                          },
                          {
                            id: "delete",
                            label: "حذف",
                            icon: busyDel ? (
                              <Loader2 className={`${quoteActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                            ) : (
                              <Trash2 className={quoteActionIcon} strokeWidth={2.25} aria-hidden />
                            ),
                            onClick: () => void handleDeleteQuote(q),
                            disabled: converted || rowActionsDisabled,
                            danger: true,
                          },
                        ]}
                      />
                    </div>
                  </article>
                );
              })}
          </div>
        )}
      </div>

      <div className="mt-6 hidden w-full min-w-0 overflow-x-hidden rounded-xl border border-gray-200 bg-white shadow-sm md:block">
        <table className="w-full min-w-0 table-fixed divide-y divide-gray-200 text-sm [&_th]:break-words [&_td]:break-words">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">رقم العرض</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">التاريخ</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">العميل</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">من ← إلى</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الإجمالي</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الحالة</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الإجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filteredQuotes.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-gray-500">
                  لا توجد عروض أسعار بعد. اضغط «إضافة عرض سعر» للبدء.
                </td>
              </tr>
            ) : (
              filteredQuotes.map((q) => {
                const busySend = rowBusy?.id === q.id && rowBusy.kind === "send";
                const busyDl = rowBusy?.id === q.id && rowBusy.kind === "download";
                const busyDlPo = rowBusy?.id === q.id && rowBusy.kind === "downloadPo";
                const busyDel = rowBusy?.id === q.id && rowBusy.kind === "delete";
                const busyConv = rowBusy?.id === q.id && rowBusy.kind === "convert";
                const rowActionsDisabled = busySend || busyDl || busyDlPo || busyDel || busyConv;
                return (
                  <tr key={q.id} className="hover:bg-gray-50/80">
                    <td className="px-4 py-3 font-medium text-brand-dark">{q.quoteNumber}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-gray-600">
                      {formatDate(q.issueDate)}
                    </td>
                    <td className="px-4 py-3 text-gray-900">
                      <div className="font-medium">{q.client.name}</div>
                      {q.client.company?.trim() ? (
                        <div className="mt-0.5 text-xs text-gray-500">{q.client.company}</div>
                      ) : null}
                    </td>
                    <td className="max-w-[14rem] px-4 py-3 text-xs leading-snug text-gray-700">
                      {formatQuoteRoute(q)}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-gray-900">
                      {fmtMoney(q.total, q.currency)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-800">
                        {statusLabelAr(q.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-start">
                        <DashboardActionsMenu
                          items={[
                            {
                              id: "preview",
                              label: "معاينة",
                              icon: <Eye className={quoteActionIcon} strokeWidth={2.25} aria-hidden />,
                              onClick: () => previewQuotePdf(q.id, q.status === QuoteStatus.ACCEPTED || q.status === QuoteStatus.CONVERTED),
                              disabled: rowActionsDisabled,
                            },
                            {
                              id: "edit-body",
                              label: "تعديل",
                              icon: <Pencil className={quoteActionIcon} strokeWidth={2.25} aria-hidden />,
                              onClick: () => openQuoteFullEdit(q),
                              disabled: q.status === QuoteStatus.CONVERTED || rowActionsDisabled || q.status !== QuoteStatus.DRAFT,
                            },
                            {
                              id: "status",
                              label: "تحديث",
                              icon: <RefreshCw className={quoteActionIcon} strokeWidth={2.25} aria-hidden />,
                              onClick: () => openStatusEdit(q),
                              disabled: q.status === QuoteStatus.CONVERTED || rowActionsDisabled,
                            },
                            {
                              id: "mail",
                              label: "إرسال",
                              icon: busySend ? (
                                <Loader2 className={`${quoteActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                              ) : (
                                <Mail className={quoteActionIcon} strokeWidth={2.25} aria-hidden />
                              ),
                              onClick: () => void requestSendQuote(q),
                              disabled: q.status === QuoteStatus.CONVERTED || rowActionsDisabled,
                            },
                            {
                              id: "pdf",
                              label: "تحميل PDF",
                              icon: busyDl ? (
                                <Loader2 className={`${quoteActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                              ) : (
                                <FileDown className={quoteActionIcon} strokeWidth={2.25} aria-hidden />
                              ),
                              onClick: () => void requestDownloadQuote(q),
                              disabled: rowActionsDisabled,
                            },
                            {
                              id: "purchase-order-pdf",
                              label: "تحميل طلب شراء",
                              icon: busyDlPo ? (
                                <Loader2 className={`${quoteActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                              ) : (
                                <ClipboardList className={quoteActionIcon} strokeWidth={2.25} aria-hidden />
                              ),
                              onClick: () => void requestDownloadPurchaseOrder(q),
                              disabled: rowActionsDisabled,
                            },
                            {
                              id: "convert",
                              label: "تحويل إلى فاتورة",
                              icon: busyConv ? (
                                <Loader2 className={`${quoteActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                              ) : (
                                <FileText className={quoteActionIcon} strokeWidth={2.25} aria-hidden />
                              ),
                              onClick: () => void handleConvertToInvoice(q),
                              disabled: q.status === QuoteStatus.CONVERTED || rowActionsDisabled,
                            },
                            {
                              id: "delete",
                              label: "حذف",
                              icon: busyDel ? (
                                <Loader2 className={`${quoteActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                              ) : (
                                <Trash2 className={quoteActionIcon} strokeWidth={2.25} aria-hidden />
                              ),
                              onClick: () => void handleDeleteQuote(q),
                              disabled: q.status === QuoteStatus.CONVERTED || rowActionsDisabled,
                              danger: true,
                            },
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {statusEdit && portalTarget
        ? createPortal(
            <div
              className="fixed inset-0"
              style={{ zIndex: 2147483647 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="quote-status-title"
              dir="rtl"
              lang="ar"
            >
              {/* No click-to-dismiss on the scrim — native `<select>` on Windows often fires synthetic clicks on layers below, which was closing the dialog. Close only via X / إلغاء / حفظ. */}
              <div
                className="fixed inset-0 z-0 cursor-default"
                style={{
                  backgroundColor: "rgba(15, 23, 42, 0.58)",
                  backdropFilter: "blur(12px) saturate(1.15)",
                  WebkitBackdropFilter: "blur(12px) saturate(1.15)",
                }}
                aria-hidden
              />
              <div className="fixed inset-0 z-10 flex items-center justify-center p-4">
                <div className="relative w-full max-w-md rounded-xl border border-gray-200 bg-white p-5 shadow-xl">
                <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3">
                  <div>
                    <h3 id="quote-status-title" className="text-lg font-semibold text-brand-dark">
                      تحديث الحالة
                    </h3>
                    <p className="mt-1 text-sm text-gray-600">{statusEdit.quoteNumber}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStatusEdit(null)}
                    className="shrink-0 rounded-lg p-2 text-gray-500 transition-colors hover:bg-gray-100"
                    aria-label="إغلاق"
                  >
                    <X className="h-5 w-5" aria-hidden />
                  </button>
                </div>
                <label htmlFor="quote-status-select" className="mt-4 block text-sm font-medium text-gray-700">
                  الحالة
                </label>
                <select
                  id="quote-status-select"
                  value={nextQuoteStatus}
                  onChange={(e) => setNextQuoteStatus(e.target.value as QuoteStatus)}
                  disabled={statusEdit.status === QuoteStatus.CONVERTED}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30 disabled:bg-gray-100"
                >
                  {statusSelectOptions.map((s) => (
                    <option key={s} value={s}>
                      {statusLabelAr(s)}
                    </option>
                  ))}
                </select>
                {statusEdit.status !== QuoteStatus.CONVERTED &&
                nextQuoteStatus === QuoteStatus.CONVERTED ? (
                  <p className="mt-2 text-xs text-amber-800/90">
                    عند الحفظ: إنشاء فاتورة مسودة من هذا العرض، وتعيين الحالة إلى «محول لفاتورة»، والانتقال إلى صفحة الفواتير.
                  </p>
                ) : null}
                {statusEdit.status === QuoteStatus.CONVERTED ? (
                  <p className="mt-2 text-xs text-gray-500">
                    العروض المحوّلة إلى فاتورة لا يمكن تعديل حالتها من هنا.
                  </p>
                ) : null}
                {statusFormError ? (
                  <p className="mt-2 text-sm text-red-600">{statusFormError}</p>
                ) : null}
                <div className="mt-6 flex justify-start gap-2">
                  <button
                    type="button"
                    onClick={() => setStatusEdit(null)}
                    className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    disabled={statusSaving || statusEdit.status === QuoteStatus.CONVERTED}
                    onClick={() => void handleSaveStatus()}
                    className="rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-50"
                  >
                    {statusSaving ? "جاري الحفظ…" : "حفظ"}
                  </button>
                </div>
                </div>
              </div>
            </div>,
            portalTarget,
          )
        : null}

      {modalOpen && portalTarget
        ? createPortal(
            <div
              className="fixed inset-0"
              style={{ zIndex: 2147483647 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="quotation-modal-title"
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
                <div className="flex min-h-[100dvh] justify-center p-3 sm:items-center sm:p-6">
                <div
                  className="relative my-auto flex w-full min-h-0 max-w-[min(1200px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-2xl shadow-slate-900/20 ring-1 ring-white/60 sm:my-4"
                  style={{ height: "min(92dvh, calc(100dvh - 1.5rem))" }}
                  onMouseDown={(e) => e.stopPropagation()}
                >
              <div className="flex shrink-0 items-center justify-between border-b border-gray-200 bg-gradient-to-l from-white to-gray-50/90 px-5 py-4">
                <h2 id="quotation-modal-title" className="text-lg font-bold text-brand-dark">
                  {editingQuoteId && editingQuoteNumber
                    ? `تعديل عرض السعر ${editingQuoteNumber}`
                    : docType === "STORAGE"
                      ? "عرض سعر تخزين جديد"
                      : docType === "SHIPPING"
                        ? "عرض سعر شحن جديد"
                        : "عرض سعر جديد"}
                </h2>
                <button
                  type="button"
                  onClick={closeQuoteModal}
                  className="rounded-lg p-2 text-gray-500 transition-colors hover:bg-gray-100"
                  aria-label="إغلاق"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form
                onSubmit={(e) => void handleSave(e)}
                className="flex min-h-0 flex-1 flex-col"
              >
                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5 sm:py-5 [scrollbar-gutter:stable]">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <p className="text-sm font-semibold text-brand-dark">نوع المستند</p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => setDocType("STANDARD")}
                      className={`rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
                        docType === "STANDARD"
                          ? "border-brand-light bg-brand-light/10 text-brand-dark"
                          : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      عرض سعر (افتراضي)
                    </button>
                    <button
                      type="button"
                      onClick={() => setDocType("STORAGE")}
                      className={`rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
                        docType === "STORAGE"
                          ? "border-brand-light bg-brand-light/10 text-brand-dark"
                          : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      عرض سعر تخزين
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDocType("SHIPPING");
                        setSenderPhoneTouched(false);
                      }}
                      className={`rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
                        docType === "SHIPPING"
                          ? "border-brand-light bg-brand-light/10 text-brand-dark"
                          : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      عرض سعر شحن
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-gray-500">
                    التخزين: فترة من/إلى. الشحن: المُرسل = العميل (هاتفه يُستنسخ تلقائياً، كل الحقول قابلة للتعديل).
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-sm font-semibold text-brand-dark">نوع العرض</p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsInternational(false);
                        setRouteEnabled(false);
                        setTotalWeight("");
                      }}
                      className={`rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
                        !isInternational
                          ? "border-brand-light bg-brand-light/10 text-brand-dark"
                          : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      محلي
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsInternational(true);
                        setRouteEnabled(true);
                        setTaxRate("0");
                        setAddTotalWeightKg("");
                      }}
                      className={`rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
                        isInternational
                          ? "border-brand-light bg-brand-light/10 text-brand-dark"
                          : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      دولي
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-gray-500">
                    الدولي: يُظهر HS Code وأصل البضاعة ومسار الشحن. المحلي: البنود بدون HS/Origin، والمسار اختياري.
                  </p>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">العملة</label>
                  <select
                    value={currency}
                    onChange={(e) => {
                      const next = e.target.value;
                      setCurrency(next);
                      const code = (next ?? "").trim().toUpperCase();
                      const mapped = taxRatesByCurrency?.[code];
                      const n = typeof mapped === "number" ? mapped : parseFloat(String(mapped ?? ""));
                      setTaxRate(String(Number.isFinite(n) ? n : 0));
                    }}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">نسبة الضريبة (VAT) %</label>
                  <input
                    inputMode="decimal"
                    value={taxRate}
                    onChange={(e) => setTaxRate(e.target.value)}
                    placeholder="مثال: 15"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">العميل</label>
                  <input
                    value={clientSearch}
                    onChange={(e) => setClientSearch(e.target.value)}
                    placeholder="ابحث بالاسم أو الشركة…"
                    className="mb-2 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                  />
                  <select
                    value={clientId}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === "__add__") {
                        setQuickAddName("");
                        setQuickAddContact("");
                        setQuickAddOpen(true);
                        return;
                      }
                      setClientId(v);
                    }}
                    required
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                  >
                    <option value={generalClientId}>عميل عام</option>
                    <option value="__add__">+ إضافة عميل</option>
                    <option value="" disabled>
                      — اختر العميل —
                    </option>
                    {filteredClients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.company ? `${c.name} (${c.company})` : c.name}
                      </option>
                    ))}
                  </select>
                </div>
                {quickAddOpen ? (
                  <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold text-gray-800">إضافة سريعة</p>
                      <button
                        type="button"
                        onClick={() => setQuickAddOpen(false)}
                        className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100"
                        aria-label="إغلاق"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">اسم العميل</label>
                        <input
                          value={quickAddName}
                          onChange={(e) => setQuickAddName(e.target.value)}
                          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          placeholder="مثال: شركة TAMZ"
                          required
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">رقم التواصل</label>
                        <input
                          value={quickAddContact}
                          onChange={(e) => setQuickAddContact(e.target.value)}
                          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          placeholder="+966…"
                          dir="ltr"
                          lang="en"
                          required
                        />
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleQuickAddClient()}
                        disabled={quickAddSaving}
                        className="rounded-lg bg-brand-dark px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                      >
                        {quickAddSaving ? "جاري الإضافة…" : "إضافة"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickAddOpen(false)}
                        className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                      >
                        إلغاء
                      </button>
                    </div>
                  </div>
                ) : null}
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">صالح حتى</label>
                  <input
                    type="date"
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                  />
                </div>
                {isInternational ? (
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      الوزن الإجمالي ({internationalWeightUnit})
                      {internationalWeightRequired ? <span className="text-red-500"> *</span> : null}
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      value={totalWeight}
                      onChange={(e) => setTotalWeight(e.target.value)}
                      placeholder="مثال: 1250.5"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                      required={internationalWeightRequired}
                    />
                    <p className="mt-1 text-xs text-gray-500">يظهر فقط للعروض الدولية.</p>
                  </div>
                ) : null}
              </div>

              {docType === "STORAGE" ? (
                <div className="rounded-lg border border-gray-200 bg-amber-50/40 p-4">
                  <p className="text-sm font-semibold text-brand-dark">فترة التخزين</p>
                  <p className="mt-1 text-xs text-gray-600">أدخل تواريخ بداية ونهاية الفترة يدوياً.</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">من تاريخ</label>
                      <input
                        type="date"
                        value={periodFrom}
                        onChange={(e) => setPeriodFrom(e.target.value)}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">إلى تاريخ</label>
                      <input
                        type="date"
                        value={periodTo}
                        onChange={(e) => setPeriodTo(e.target.value)}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                        required
                      />
                    </div>
                  </div>
                </div>
              ) : null}

              {docType === "SHIPPING" ? (
                <div className="rounded-lg border border-gray-200 bg-indigo-50/40 p-4">
                  <p className="text-sm font-semibold text-brand-dark">بيانات الشحن (المُرسل / المستلم)</p>
                  <p className="mt-1 text-xs text-gray-600">
                    المُرسل = العميل المختار أعلاه. يمكن تعديل جميع البيانات يدوياً.
                  </p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">المُرسل (العميل)</label>
                      <input
                        value={selectedClient?.company ? `${selectedClient.name} (${selectedClient.company})` : (selectedClient?.name ?? "—")}
                        readOnly
                        className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-gray-700"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">هاتف المُرسل</label>
                      <input
                        value={senderPhone}
                        onChange={(e) => {
                          setSenderPhoneTouched(true);
                          setSenderPhone(e.target.value);
                        }}
                        placeholder={selectedClientPhone ? "" : "لا يوجد رقم للمُرسل — أدخله يدوياً"}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                        dir="ltr"
                        lang="en"
                      />
                      {!selectedClientPhone ? (
                        <p className="mt-1 text-xs text-amber-700">لا يوجد رقم تواصل محفوظ لهذا العميل.</p>
                      ) : (
                        <p className="mt-1 text-xs text-gray-500">تم استنساخ الرقم من ملف العميل — يمكنك تعديله.</p>
                      )}
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">اسم المستلم</label>
                      <input
                        value={receiverName}
                        onChange={(e) => setReceiverName(e.target.value)}
                        placeholder="اسم المستلم"
                        className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">رقم تواصل المستلم</label>
                      <input
                        value={receiverPhone}
                        onChange={(e) => setReceiverPhone(e.target.value)}
                        placeholder="+966…"
                        className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                        dir="ltr"
                        lang="en"
                      />
                    </div>
                  </div>
                </div>
              ) : null}

              {isInternational ? (
                <div className="rounded-lg border border-gray-200 bg-sky-50/40 p-4">
                  <p className="text-sm font-semibold text-brand-dark">مسار الشحن (من / إلى)</p>
                  {operatingCountries.length === 0 ? (
                    <p className="mt-2 text-sm text-amber-800">
                      لا توجد دول معتمدة. افتح{" "}
                      <a href="/dashboard/settings" className="font-semibold underline hover:text-brand-dark">
                        الإعدادات
                      </a>{" "}
                      وأضف دولاً أولاً.
                    </p>
                  ) : (
                    <div className="mt-3 grid gap-4 sm:grid-cols-2">
                      <div className="space-y-3 rounded-md border border-white/80 bg-white/90 p-3 shadow-sm">
                        <p className="text-xs font-bold uppercase tracking-wide text-gray-500">من</p>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-gray-700">الدولة</label>
                          <select
                            value={fromCountry}
                            onChange={(e) => setFromCountry(e.target.value)}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          >
                            <option value="">— اختر الدولة —</option>
                            {operatingCountries.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-gray-700">
                            المدينة <span className="font-normal text-gray-500">(اختياري)</span>
                          </label>
                          <input
                            type="text"
                            value={fromCity}
                            onChange={(e) => setFromCity(e.target.value)}
                            placeholder="مثال: الرياض"
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          />
                        </div>
                      </div>
                      <div className="space-y-3 rounded-md border border-white/80 bg-white/90 p-3 shadow-sm">
                        <p className="text-xs font-bold uppercase tracking-wide text-gray-500">إلى</p>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-gray-700">الدولة</label>
                          <select
                            value={toCountry}
                            onChange={(e) => setToCountry(e.target.value)}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          >
                            <option value="">— اختر الدولة —</option>
                            {operatingCountries.map((c) => (
                              <option key={`to-${c}`} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-gray-700">
                            المدينة <span className="font-normal text-gray-500">(اختياري)</span>
                          </label>
                          <input
                            type="text"
                            value={toCity}
                            onChange={(e) => setToCity(e.target.value)}
                            placeholder="مثال: دبي"
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-lg border border-gray-200 bg-sky-50/40 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-brand-dark">مسار الشحن (اختياري)</p>
                    <button
                      type="button"
                      onClick={() => {
                        setRouteEnabled((v) => {
                          const next = !v;
                          if (!next) {
                            setFromCountry("");
                            setFromCity("");
                            setToCountry("");
                            setToCity("");
                          }
                          return next;
                        });
                      }}
                      className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                    >
                      {routeEnabled ? "إخفاء المسار" : "إضافة مسار"}
                    </button>
                  </div>
                  {routeEnabled ? (
                    operatingCountries.length === 0 ? (
                      <p className="mt-2 text-sm text-amber-800">
                        لا توجد دول معتمدة. افتح{" "}
                        <a href="/dashboard/settings" className="font-semibold underline hover:text-brand-dark">
                          الإعدادات
                        </a>{" "}
                        وأضف دولاً أولاً.
                      </p>
                    ) : (
                      <div className="mt-3 grid gap-4 sm:grid-cols-2">
                        <div className="space-y-3 rounded-md border border-white/80 bg-white/90 p-3 shadow-sm">
                          <p className="text-xs font-bold uppercase tracking-wide text-gray-500">من</p>
                          <div>
                            <label className="mb-1 block text-xs font-medium text-gray-700">الدولة</label>
                            <select
                              value={fromCountry}
                              onChange={(e) => setFromCountry(e.target.value)}
                              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            >
                              <option value="">— اختر الدولة —</option>
                              {operatingCountries.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-medium text-gray-700">
                              المدينة <span className="font-normal text-gray-500">(اختياري)</span>
                            </label>
                            <input
                              type="text"
                              value={fromCity}
                              onChange={(e) => setFromCity(e.target.value)}
                              placeholder="مثال: الرياض"
                              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            />
                          </div>
                        </div>
                        <div className="space-y-3 rounded-md border border-white/80 bg-white/90 p-3 shadow-sm">
                          <p className="text-xs font-bold uppercase tracking-wide text-gray-500">إلى</p>
                          <div>
                            <label className="mb-1 block text-xs font-medium text-gray-700">الدولة</label>
                            <select
                              value={toCountry}
                              onChange={(e) => setToCountry(e.target.value)}
                              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            >
                              <option value="">— اختر الدولة —</option>
                              {operatingCountries.map((c) => (
                                <option key={`to-${c}`} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-medium text-gray-700">
                              المدينة <span className="font-normal text-gray-500">(اختياري)</span>
                            </label>
                            <input
                              type="text"
                              value={toCity}
                              onChange={(e) => setToCity(e.target.value)}
                              placeholder="مثال: دبي"
                              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            />
                          </div>
                        </div>
                      </div>
                    )
                  ) : (
                    <p className="mt-2 text-sm text-gray-600">المسار غير مطلوب للعرض المحلي.</p>
                  )}
                </div>
              )}

              <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50/80 p-3">
                <p className="text-sm font-medium text-gray-800">بنود العرض</p>
                <p className="mt-1 text-xs text-gray-600">
                  مجموع الكميات:{" "}
                  <span className="font-semibold tabular-nums">{formatNumber(sumQty)}</span>
                  {" — "}
                  مجموع أسطر البنود:{" "}
                  <span className="font-semibold tabular-nums">
                    {formatDecimal(grandLineTotal, 2)} {currency}
                  </span>
                  {totalDiscount > 0 ? (
                    <>
                      {" — "}
                      إجمالي الخصم:{" "}
                      <span className="font-semibold tabular-nums">
                        {formatDecimal(totalDiscount, 2)} {currency}
                      </span>
                    </>
                  ) : null}
                  {" — "}
                  الضريبة:{" "}
                  <span className="font-semibold tabular-nums">
                    {formatDecimal(taxAmount, 2)} {currency}
                  </span>
                  {" — "}
                  الإجمالي شامل الضريبة:{" "}
                  <span className="font-semibold tabular-nums">
                    {formatDecimal(grandTotalWithTax, 2)} {currency}
                  </span>
                </p>
              </div>

              <div className="w-full min-w-0 max-w-full overflow-x-hidden rounded-xl border border-gray-200 bg-white shadow-inner">
                <table
                  lang="en"
                  className="hidden w-full min-w-0 table-fixed border-collapse text-sm [&_th]:break-words [&_td]:break-words sm:table"
                >
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50 text-xs font-semibold text-gray-700">
                      <th className="w-10 whitespace-nowrap px-2 py-2.5 text-center">#</th>
                      <th className="min-w-0 px-2 py-2.5 text-right break-words">الوصف</th>
                      {isInternational ? (
                        <>
                          <th className="w-40 whitespace-nowrap px-2 py-2.5 text-center">HS Code</th>
                          <th className="w-28 whitespace-nowrap px-2 py-2.5 text-right">أصل البضاعة</th>
                        </>
                      ) : null}
                      <th className="w-28 whitespace-nowrap px-2 py-2.5 text-center">سعر الوحدة</th>
                      <th className="w-24 whitespace-nowrap px-2 py-2.5 text-center">الكمية</th>
                      <th className="w-24 whitespace-nowrap px-2 py-2.5 text-center">الخصم</th>
                      <th className="w-32 whitespace-nowrap px-2 py-2.5 text-center">إجمالي البند</th>
                      <th className="w-14 px-1 py-2.5 text-center" aria-label="حذف">
                        {/* حذف */}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((line, idx) => (
                      <tr
                        key={line.key}
                        className="border-b border-gray-100 align-middle transition-colors odd:bg-white even:bg-gray-50/40 hover:bg-brand-light/[0.04]"
                      >
                        <td className="px-2 py-1.5 text-center text-xs font-medium text-gray-500">{idx + 1}</td>
                        <td className="px-2 py-1.5">
                          <input
                            value={line.description}
                            data-line-item-nav="description"
                            data-line-item-row={idx}
                            onChange={(e) => {
                              const v = e.target.value;
                              setLines((prev) =>
                                prev.map((x) => (x.key === line.key ? { ...x, description: v } : x)),
                              );
                            }}
                            onKeyDown={(e) =>
                              onLineItemEnterKeyNavigate(e, idx, "description", lines.length, isInternational)
                            }
                            className="w-full min-w-0 rounded-md border border-gray-300 px-2 py-1.5 text-sm focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                            placeholder="وصف البند"
                          />
                        </td>
                        {isInternational ? (
                          <>
                            <td className="px-2 py-1.5">
                              <input
                                value={line.hsCode}
                                data-line-item-nav="hsCode"
                                data-line-item-row={idx}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  setLines((prev) =>
                                    prev.map((x) => (x.key === line.key ? { ...x, hsCode: v } : x)),
                                  );
                                }}
                                onKeyDown={(e) =>
                                  onLineItemEnterKeyNavigate(e, idx, "hsCode", lines.length, isInternational)
                                }
                                className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                placeholder="8544.42"
                                dir="ltr"
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                value={line.origin}
                                data-line-item-nav="origin"
                                data-line-item-row={idx}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  setLines((prev) =>
                                    prev.map((x) => (x.key === line.key ? { ...x, origin: v } : x)),
                                  );
                                }}
                                onKeyDown={(e) =>
                                  onLineItemEnterKeyNavigate(e, idx, "origin", lines.length, isInternational)
                                }
                                className="w-full min-w-0 rounded-md border border-gray-300 px-2 py-1.5 text-sm focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                placeholder="الصين…"
                              />
                            </td>
                          </>
                        ) : null}
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step="any"
                            value={line.unitPrice}
                            data-line-item-nav="unitPrice"
                            data-line-item-row={idx}
                            onChange={(e) => {
                              const v = e.target.value;
                              setLines((prev) => prev.map((x) => (x.key === line.key ? { ...x, unitPrice: v } : x)));
                            }}
                            onKeyDown={(e) =>
                              onLineItemEnterKeyNavigate(e, idx, "unitPrice", lines.length, isInternational)
                            }
                            className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm tabular-nums focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                            dir="ltr"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step="any"
                            value={line.quantity}
                            data-line-item-nav="quantity"
                            data-line-item-row={idx}
                            onChange={(e) => {
                              const v = e.target.value;
                              setLines((prev) => prev.map((x) => (x.key === line.key ? { ...x, quantity: v } : x)));
                            }}
                            onKeyDown={(e) =>
                              onLineItemEnterKeyNavigate(e, idx, "quantity", lines.length, isInternational)
                            }
                            className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm tabular-nums focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                            dir="ltr"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step="any"
                            value={line.discount}
                            data-line-item-nav="discount"
                            data-line-item-row={idx}
                            onChange={(e) => {
                              const v = e.target.value;
                              setLines((prev) => prev.map((x) => (x.key === line.key ? { ...x, discount: v } : x)));
                            }}
                            onKeyDown={(e) =>
                              onLineItemEnterKeyNavigate(e, idx, "discount", lines.length, isInternational)
                            }
                            className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm tabular-nums focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                            dir="ltr"
                            placeholder="0"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <div
                            className="rounded-md border border-gray-200 bg-gray-100/80 px-2 py-1.5 text-center text-sm tabular-nums text-gray-900"
                            dir="ltr"
                          >
                            {formatDecimal(lineTotals[idx], 2)}{" "}
                            <span className="text-xs text-gray-600">{currency}</span>
                          </div>
                        </td>
                        <td className="px-1 py-1.5 text-center">
                          {lines.length > 1 ? (
                            <button
                              type="button"
                              className="inline-flex rounded-md p-1.5 text-red-600 hover:bg-red-50"
                              title="حذف السطر"
                              aria-label="حذف السطر"
                              onClick={() => setLines((prev) => prev.filter((x) => x.key !== line.key))}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          ) : (
                            <span className="inline-block w-8 text-center text-gray-300">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  {isSar && !isInternational ? (
                    <tfoot>
                      <tr className="border-t-2 border-brand-light/40 bg-gray-100/95">
                        <td colSpan={8} className="px-3 py-3">
                          <div className="flex flex-wrap items-center justify-between gap-4 text-sm text-gray-900">
                            <span className="font-semibold">
                              مجموع الكميات:{" "}
                              <span className="tabular-nums font-bold" dir="ltr" lang="en">
                                {formatNumber(sumQty)}
                              </span>
                            </span>
                            <span className="flex flex-wrap items-center gap-2">
                              <label
                                htmlFor="quote-add-total-weight-kg"
                                className="font-semibold whitespace-nowrap"
                              >
                                الوزن الإجمالي (كجم)
                              </label>
                              <input
                                id="quote-add-total-weight-kg"
                                type="number"
                                inputMode="decimal"
                                min={0}
                                step="any"
                                value={addTotalWeightKg}
                                onChange={(e) => setAddTotalWeightKg(e.target.value)}
                                placeholder="0"
                                className="w-32 rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm tabular-nums focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                dir="ltr"
                                lang="en"
                              />
                            </span>
                          </div>
                        </td>
                      </tr>
                    </tfoot>
                  ) : null}
                </table>

                <div className="space-y-3 p-3 sm:hidden">
                  {lines.map((line, idx) => (
                    <div
                      key={line.key}
                      className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm"
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-semibold text-gray-500">
                          بند #{idx + 1}
                        </span>
                        {lines.length > 1 ? (
                          <button
                            type="button"
                            className="inline-flex rounded-md p-1.5 text-red-600 hover:bg-red-50"
                            aria-label="حذف السطر"
                            title="حذف السطر"
                            onClick={() =>
                              setLines((prev) => prev.filter((x) => x.key !== line.key))
                            }
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        ) : null}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="col-span-2">
                          <label className="mb-1 block text-xs font-medium text-gray-700">
                            الوصف
                          </label>
                          <input
                            value={line.description}
                            onChange={(e) => {
                              const v = e.target.value;
                              setLines((prev) =>
                                prev.map((x) =>
                                  x.key === line.key ? { ...x, description: v } : x,
                                ),
                              );
                            }}
                            placeholder="وصف البند"
                            className="w-full min-w-0 rounded-md border border-gray-300 px-2 py-1.5 text-sm focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-gray-700">
                            سعر الوحدة
                          </label>
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step="any"
                            value={line.unitPrice}
                            onChange={(e) => {
                              const v = e.target.value;
                              setLines((prev) =>
                                prev.map((x) =>
                                  x.key === line.key ? { ...x, unitPrice: v } : x,
                                ),
                              );
                            }}
                            className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm tabular-nums focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                            dir="ltr"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-gray-700">
                            الكمية
                          </label>
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step="any"
                            value={line.quantity}
                            onChange={(e) => {
                              const v = e.target.value;
                              setLines((prev) =>
                                prev.map((x) =>
                                  x.key === line.key ? { ...x, quantity: v } : x,
                                ),
                              );
                            }}
                            className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm tabular-nums focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                            dir="ltr"
                          />
                        </div>
                        <div className="col-span-2">
                          <label className="mb-1 block text-xs font-medium text-gray-700">
                            إجمالي البند
                          </label>
                          <div
                            className="rounded-md border border-gray-200 bg-gray-100/80 px-2 py-1.5 text-center text-sm tabular-nums text-gray-900"
                            dir="ltr"
                          >
                            {formatDecimal(lineTotals[idx], 2)}{" "}
                            <span className="text-xs text-gray-600">{currency}</span>
                          </div>
                        </div>
                      </div>
                      {isInternational ? (
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          <div>
                            <label className="mb-1 block text-xs font-medium text-gray-700">
                              HS Code
                            </label>
                            <input
                              value={line.hsCode}
                              onChange={(e) => {
                                const v = e.target.value;
                                setLines((prev) =>
                                  prev.map((x) =>
                                    x.key === line.key ? { ...x, hsCode: v } : x,
                                  ),
                                );
                              }}
                              placeholder="8544.42"
                              className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                              dir="ltr"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-medium text-gray-700">
                              أصل البضاعة
                            </label>
                            <input
                              value={line.origin}
                              onChange={(e) => {
                                const v = e.target.value;
                                setLines((prev) =>
                                  prev.map((x) =>
                                    x.key === line.key ? { ...x, origin: v } : x,
                                  ),
                                );
                              }}
                              placeholder="الصين…"
                              className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                            />
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ))}
                  {isSar && !isInternational ? (
                    <div className="mt-2 rounded-xl border-t-2 border-brand-light/40 bg-gray-100/95 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-gray-900">
                        <span className="font-semibold">
                          مجموع الكميات:{" "}
                          <span className="tabular-nums font-bold" dir="ltr" lang="en">
                            {formatNumber(sumQty)}
                          </span>
                        </span>
                        <span className="flex flex-wrap items-center gap-2">
                          <label className="font-semibold whitespace-nowrap">
                            الوزن الإجمالي (كجم)
                          </label>
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step="any"
                            value={addTotalWeightKg}
                            onChange={(e) => setAddTotalWeightKg(e.target.value)}
                            placeholder="0"
                            className="w-24 rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm tabular-nums focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                            dir="ltr"
                            lang="en"
                          />
                        </span>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setLines((prev) => [...prev, newLine()])}
                className="text-sm font-medium text-brand-light hover:underline"
              >
                + إضافة بند
              </button>

                </div>

                <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-gray-200 bg-white px-5 py-4">
                  <button
                    type="button"
                    onClick={closeQuoteModal}
                    className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-brand-light px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                  >
                    {saving ? "جاري الحفظ…" : editingQuoteId ? "حفظ التعديلات" : "حفظ"}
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

      {lockDialog ? (
        <ConfirmLockActionDialog
          open
          kind={lockDialog.kind}
          documentLabel="عرض السعر"
          busy={Boolean(rowBusy && rowBusy.id === lockDialog.q.id)}
          onCancel={() => setLockDialog(null)}
          onEdit={() => {
            const q = lockDialog.q;
            setLockDialog(null);
            openQuoteFullEdit(q);
          }}
          onConfirm={() => {
            if (lockDialog.kind === "send") void confirmLockQuoteSend();
            else if (lockDialog.kind === "po") void confirmLockQuotePo();
            else void confirmLockQuotePdf();
          }}
        />
      ) : null}

      {bulkSendMode && (
        <QuoteBulkDialog
          open
          mode={bulkSendMode}
          quotes={bulkFilteredQuotes}
          onClose={() => setBulkSendMode(null)}
        />
      )}

      <AccountStatementDialog
        open={acctStmtOpen}
        onClose={() => setAcctStmtOpen(false)}
        clients={clients}
      />
    </div>
  );
}
