"use client";

import {
  applyInvoiceUpdate,
  createInvoice,
  deleteInvoice,
  getInvoice,
  getInvoices,
  sendInvoice,
  setInvoiceSettlementStatus,
  updateInvoice,
} from "@/backend/actions/invoice-actions";
import { createCreditNoteFromInvoice } from "@/backend/actions/credit-note-actions";
import { createDebitNoteFromInvoice } from "@/backend/actions/debit-note-actions";
import { deleteInvoiceAttachment, getInvoiceAttachments } from "@/backend/actions/invoice-attachment-actions";
import { createClient } from "@/backend/actions/client-actions";
import type { Client, Invoice, InvoiceInstallment, InvoiceItem } from "@/generated/prisma/browser";
import { InvoiceStatus } from "@/generated/prisma/enums";
import { ConfirmLockActionDialog } from "@/components/dashboard/confirm-lock-action-dialog";
import { ConfirmedInvoiceEditWarningDialog } from "@/components/dashboard/confirmed-invoice-edit-warning-dialog";
import { ConfirmedInvoiceDeleteWarningDialog } from "@/components/dashboard/confirmed-invoice-delete-warning-dialog";
import { InvoiceEmailPreviewDialog } from "@/components/dashboard/invoice-email-preview-dialog";
import { InvoiceWhatsAppPreviewDialog } from "@/components/dashboard/invoice-whatsapp-preview-dialog";
import { ReceiptWhatsAppPreviewDialog } from "@/components/dashboard/receipt-whatsapp-preview-dialog";
import { InvoicePartialClaimDialog } from "@/components/dashboard/invoice-partial-claim-dialog";
import { PaymentReceiptDialog } from "@/components/dashboard/payment-receipt-dialog";
import { InvoiceBulkDialog } from "@/components/dashboard/invoice-bulk-dialog";
import { InvoiceUnpaidPdfDialog } from "@/components/dashboard/invoice-unpaid-pdf-dialog";
import { AccountStatementDialog } from "@/components/dashboard/account-statement-dialog";
import { ClientFilterCombobox } from "@/components/dashboard/client-filter-combobox";
import { ClientSearchCombobox } from "@/components/dashboard/client-search-combobox";
import { DashboardActionsMenu } from "@/components/dashboard/dashboard-actions-menu";
import { useDashboardModalOverlay } from "@/components/dashboard/dashboard-modal-context";
import { useDashboardTopbarActions } from "@/components/dashboard/dashboard-topbar-actions";
import { QUOTE_CURRENCY_OPTIONS as CURRENCIES } from "@/frontend/constants/quote-currencies";
import { formatDate, formatDecimal, formatNumber } from "@/frontend/format";
import { normalizeArabic } from "@/frontend/arabic-search";
import { onLineItemEnterKeyNavigate } from "@/frontend/line-item-enter-navigation";
import {
  INVOICE_ATTACHMENT_MAX_BYTES,
  INVOICE_ATTACHMENT_MAX_PER_INVOICE,
} from "@/backend/invoice-attachments/config";
import {
  Archive,
  Eye,
  FileDown,
  FileText,
  Loader2,
  Mail,
  MessageCircle,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Split,
  TrendingDown,
  TrendingUp,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createPortal } from "react-dom";

export type InvoiceListRow = Invoice & {
  client: Client;
  items: InvoiceItem[];
  installments: InvoiceInstallment[];
  convertedFromQuote: { id: string; quoteNumber: string } | null;
  creditNotes?: { creditNoteNumber: string }[];
  debitNotes?: { debitNoteNumber: string }[];
  _count?: { attachments: number };
};

type InvoiceSortKey =
  | "issue-newest"
  | "issue-oldest"
  | "number-desc"
  | "number-asc"
  | "due-newest"
  | "due-oldest"
  | "total-desc"
  | "paid-desc"
  | "paid-asc";

const INVOICE_SORT_KEYS: InvoiceSortKey[] = [
  "issue-newest",
  "issue-oldest",
  "number-desc",
  "number-asc",
  "due-newest",
  "due-oldest",
  "total-desc",
  "paid-desc",
  "paid-asc",
];

function invoiceNumberSortKey(invoiceNumber: string): { primary: number; secondary: string } | null {
  const s = String(invoiceNumber ?? "").trim();
  const tagged = s.match(/^INV-([A-Z]+)-(\d+)$/i);
  if (tagged) {
    return { primary: Number(tagged[2]), secondary: tagged[1].toUpperCase() };
  }
  const legacy = s.match(/^INV-(\d{4})-(\d+)$/i);
  if (legacy) {
    return { primary: Number(legacy[2]), secondary: legacy[1] };
  }
  return null;
}

function compareInvoiceNumbers(a: string, b: string, direction: "asc" | "desc"): number {
  const ka = invoiceNumberSortKey(a);
  const kb = invoiceNumberSortKey(b);
  if (ka === null && kb === null) {
    const cmp = a.localeCompare(b, "en", { numeric: true });
    return direction === "asc" ? cmp : -cmp;
  }
  if (ka === null) return 1;
  if (kb === null) return -1;
  const secCmp = ka.secondary.localeCompare(kb.secondary, "en");
  const cmp = secCmp !== 0 ? secCmp : ka.primary - kb.primary;
  return direction === "asc" ? cmp : -cmp;
}

function compareInvoiceRows(a: InvoiceListRow, b: InvoiceListRow, sortBy: InvoiceSortKey): number {
  switch (sortBy) {
    case "issue-oldest":
      return new Date(a.issueDate).getTime() - new Date(b.issueDate).getTime();
    case "number-desc":
      return compareInvoiceNumbers(a.invoiceNumber, b.invoiceNumber, "desc");
    case "number-asc":
      return compareInvoiceNumbers(a.invoiceNumber, b.invoiceNumber, "asc");
    case "due-newest":
      return new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime();
    case "due-oldest":
      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    case "total-desc":
      return (b.total ?? 0) - (a.total ?? 0);
    case "paid-desc":
      return (b.amountPaid ?? 0) - (a.amountPaid ?? 0);
    case "paid-asc":
      return (a.amountPaid ?? 0) - (b.amountPaid ?? 0);
    case "issue-newest":
    default:
      return new Date(b.issueDate).getTime() - new Date(a.issueDate).getTime();
  }
}

function InvoiceOutcomeStatusCell({ inv }: { inv: InvoiceListRow }) {
  const creditNotes = inv.creditNotes ?? [];
  const debitNotes = inv.debitNotes ?? [];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${outcomeBadgeClass(inv)}`}
      >
        {invoiceOutcomeLabelAr(inv)}
      </span>
      {creditNotes.map((n) => (
        <span
          key={`cn-${n.creditNoteNumber}`}
          className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-900 ring-1 ring-emerald-200/90"
        >
          إشعار دائن ·{" "}
          <span className="font-mono" dir="ltr" lang="en">
            {n.creditNoteNumber}
          </span>
        </span>
      ))}
      {debitNotes.map((n) => (
        <span
          key={`dn-${n.debitNoteNumber}`}
          className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-950 ring-1 ring-amber-200/90"
        >
          إشعار مدين ·{" "}
          <span className="font-mono" dir="ltr" lang="en">
            {n.debitNoteNumber}
          </span>
        </span>
      ))}
    </div>
  );
}

type ListScope = "from_quote" | "manual" | "all";

/** عرض مبسّط: مدفوع، متأخرة، ملغية، وباقي الحالات «قيد التحصيل». */
function invoiceOutcomeLabelAr(inv: { status: InvoiceStatus; amountPaid: number; total: number }): string {
  const fullyPaid = (inv.amountPaid ?? 0) >= (inv.total ?? 0) - 1e-4;
  if (fullyPaid) return "مدفوع";
  if (inv.status === InvoiceStatus.PAID) return "مدفوع";
  if (inv.status === InvoiceStatus.OVERDUE) return "متأخرة";
  if (inv.status === InvoiceStatus.CANCELLED) return "مؤرشفة";
  return "قيد التحصيل";
}

function docTypeLabelAr(t: string | null | undefined): string | null {
  if (t === "STORAGE") return "تخزين";
  if (t === "SHIPPING") return "شحن";
  return null;
}

function docTypeBadgeClass(t: string | null | undefined): string {
  if (t === "STORAGE") return "bg-amber-100 text-amber-900 ring-amber-200/80";
  if (t === "SHIPPING") return "bg-indigo-100 text-indigo-900 ring-indigo-200/80";
  return "bg-gray-100 text-gray-700 ring-gray-200/80";
}

function outcomeBadgeClass(inv: { status: InvoiceStatus; amountPaid: number; total: number }): string {
  const fullyPaid = (inv.amountPaid ?? 0) >= (inv.total ?? 0) - 1e-4;
  if (fullyPaid) return "bg-emerald-100 text-emerald-900 ring-emerald-200/80";
  if (inv.status === InvoiceStatus.PAID) return "bg-emerald-100 text-emerald-900 ring-emerald-200/80";
  if (inv.status === InvoiceStatus.OVERDUE) return "bg-red-100 text-red-900 ring-red-200/80";
  if (inv.status === InvoiceStatus.CANCELLED) return "bg-gray-200 text-gray-700 ring-gray-300/80";
  return "bg-sky-100 text-sky-900 ring-sky-200/80";
}

function invoiceUiErrorMessage(msg: string): string {
  const known: Record<string, string> = {
    "Invoice not found": "الفاتورة غير موجودة",
    Unauthorized: "انتهت الجلسة أو غير مصرّح. سجّل الدخول ثم أعد المحاولة.",
    "Failed to download PDF": "تعذر تنزيل ملف PDF",
    "Cannot edit archived invoice": "لا يمكن تعديل فاتورة مؤرشفة",
    "Invalid due date": "تاريخ الاستحقاق غير صالح",
    "Cannot change a cancelled invoice": "لا يمكن تعديل فاتورة ملغاة",
    "Cannot cancel a paid invoice": "لا يمكن إلغاء فاتورة مدفوعة",
    "Cannot record payment while cancelling": "لا يمكن تسجيل دفعة مع إلغاء الفاتورة في نفس الوقت",
    "Invalid payment amount": "مبلغ الدفعة غير صالح",
    "Invalid paid amount": "قيمة المدفوع غير صالحة",
    "Paid amount exceeds invoice total": "لا يمكن أن يتجاوز المدفوع إجمالي الفاتورة",
    "Cannot record payment while editing paid amount": "لا يمكن تسجيل دفعة جديدة أثناء تعديل المدفوع",
    "Cannot edit paid amount while cancelling": "لا يمكن تعديل المدفوع أثناء إلغاء الفاتورة",
    "Invalid installment date": "تاريخ أحد الأقساط غير صالح",
    "Installment amount must be positive": "يجب أن يكون مبلغ كل قسط أكبر من صفر",
    "Invoice is already fully paid": "الفاتورة مدفوعة بالكامل",
    "Payment exceeds invoice total": "لا يمكن أن يتجاوز مجموع المدفوعات إجمالي الفاتورة",
    "Payment exceeds remaining balance": "لا يمكن أن يتجاوز مبلغ الدفعة المبلغ المتبقي",
    "Cannot record payment on archived invoice": "لا يمكن تسجيل دفعة على فاتورة مؤرشفة",
    "Only draft invoices can be deleted": "يمكن حذف الفواتير المسودة فقط",
    "لا يمكن حذف فاتورة مدفوعة بالكامل": "لا يمكن حذف فاتورة مدفوعة بالكامل",
    "Failed to delete invoice": "تعذر حذف الفاتورة",
    "Invoice is not archived": "الفاتورة ليست مؤرشفة",
    "Invoice must be fully paid before sending": "لا يمكن الإرسال إلا بعد سداد الفاتورة بالكامل",
    "Invoice must be fully paid before PDF download": "لا يمكن تحميل PDF إلا بعد سداد الفاتورة بالكامل",
    "يمكن تعديل بنود الفاتورة والحقول الأساسية في حالة المسودة فقط.":
      "يمكن تعديل بنود الفاتورة والحقول الأساسية في حالة المسودة فقط.",
  };
  return known[msg] ?? msg;
}

async function downloadInvoicePdf(invoiceId: string, invoiceNumber: string): Promise<void> {
  const res = await fetch(`/api/invoices/${invoiceId}/pdf`, { credentials: "include" });
  if (!res.ok) {
    let msg = invoiceUiErrorMessage("Failed to download PDF");
    try {
      const j = (await res.json()) as { error?: string };
      if (j.error) msg = invoiceUiErrorMessage(j.error);
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${invoiceNumber}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function previewInvoicePdf(invoiceId: string, isPaid: boolean) {
  const url = isPaid
    ? `/api/invoices/${invoiceId}/pdf`
    : `/api/invoices/${invoiceId}/pdf?draft=1`;
  window.open(url, "_blank", "noopener,noreferrer");
}

async function downloadInvoicePurchaseOrderPdf(invoiceId: string, invoiceNumber: string): Promise<void> {
  const res = await fetch(`/api/invoices/${invoiceId}/purchase-order-pdf`, { credentials: "include" });
  if (!res.ok) {
    let msg = invoiceUiErrorMessage("Failed to download PDF");
    try {
      const j = (await res.json()) as { error?: string };
      if (j.error) msg = invoiceUiErrorMessage(j.error);
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const safe = invoiceNumber.replace(/[^\w.-]+/g, "_");
  a.download = `PO-${safe}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function fmtMoney(n: number, cur: string) {
  return `${formatDecimal(n, 2)} ${cur}`;
}

function formatAttachmentSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} ك.ب`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
}

function routeSegment(city: string | null | undefined, country: string | null | undefined): string {
  const c = city?.trim();
  const co = country?.trim();
  if (!co && !c) return "";
  if (!c) return co ?? "";
  if (!co) return c;
  return `${c}, ${co}`;
}

function formatInvoiceRoute(inv: InvoiceListRow): string {
  if (!inv.fromCountry?.trim() && !inv.toCountry?.trim()) return "—";
  return `${routeSegment(inv.fromCity, inv.fromCountry)} ← ${routeSegment(inv.toCity, inv.toCountry)}`;
}

type LineDraft = {
  key: string;
  description: string;
  hsCode: string;
  origin: string;
  quantity: string;
  discount: string;
  unitPrice: string;
};

function newLine(): LineDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    description: "",
    hsCode: "",
    origin: "",
    quantity: "1",
    discount: "",
    unitPrice: "",
  };
}

type AdjustmentLineDraft = {
  selected: boolean;
  key: string;
  description: string;
  hsCode: string;
  origin: string;
  quantity: string;
  unitPrice: string;
  discount: string;
};

type InstallmentDraft = {
  key: string;
  dueDate: string;
  amount: string;
};

function newInstallmentRow(): InstallmentDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    dueDate: new Date().toISOString().slice(0, 10),
    amount: "",
  };
}

type Props = {
  initialInvoices: InvoiceListRow[];
  initialListScope: ListScope;
  clients: Array<Pick<Client, "id" | "name" | "company" | "phone">>;
  generalClientId: string;
  operatingCountries: string[];
  defaultCurrency: string;
  defaultTaxRate: number;
  taxRatesByCurrency: Record<string, unknown>;
  internationalWeightRequired: boolean;
  internationalWeightUnit: string;
  /** null = admin/no restriction. string[] = allowed currency codes for this employee. */
  employeeCurrencies?: string[] | null;
  /** يسمح بتعديل بنود الفاتورة بعد التأكيد (غير المسودة) مع تحذير — حساب info@tamayozline.com فقط. */
  canEditConfirmedInvoiceBody?: boolean;
};

export function InvoicesPageClient({
  initialInvoices,
  initialListScope,
  clients: initialClients,
  generalClientId,
  operatingCountries,
  defaultCurrency,
  defaultTaxRate,
  taxRatesByCurrency,
  internationalWeightRequired,
  internationalWeightUnit,
  employeeCurrencies,
  canEditConfirmedInvoiceBody = false,
}: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setFullscreenModalOpen } = useDashboardModalOverlay();

  type HsMemoState = {
    byDesc: Record<string, { desc: string; hsCodes: string[]; lastHs?: string }>;
  };
  const HS_MEMO_KEY = "hs-memo:v1";
  const [hsMemo, setHsMemo] = useState<HsMemoState>({ byDesc: {} });

  function normDescKey(raw: string): string {
    return raw.trim().toLowerCase();
  }
  function normHs(raw: string): string {
    return raw.trim();
  }
  function loadHsMemo(): HsMemoState {
    try {
      const raw = typeof window !== "undefined" ? window.localStorage.getItem(HS_MEMO_KEY) : null;
      if (!raw) return { byDesc: {} };
      const parsed = JSON.parse(raw) as HsMemoState;
      if (!parsed || typeof parsed !== "object" || !parsed.byDesc || typeof parsed.byDesc !== "object") return { byDesc: {} };
      return parsed;
    } catch {
      return { byDesc: {} };
    }
  }
  function saveHsMemo(next: HsMemoState) {
    setHsMemo(next);
    try {
      if (typeof window !== "undefined") window.localStorage.setItem(HS_MEMO_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    // Load local memo first, then hydrate from historical DB items (once per browser).
    const local = loadHsMemo();
    saveHsMemo(local);

    fetch("/api/invoices/hs-catalog", { credentials: "include" })
      .then((r) => r.json())
      .then((j: unknown) => {
        const parsed = j as { success?: boolean; data?: Array<{ description?: string; hsCode?: string }> };
        if (!parsed?.success || !Array.isArray(parsed.data)) return;

        const merged: HsMemoState = { byDesc: { ...(local.byDesc ?? {}) } };
        for (const it of parsed.data) {
          const desc = String(it.description ?? "").trim();
          const hs = normHs(String(it.hsCode ?? ""));
          if (!desc || !hs) continue;
          const key = normDescKey(desc);
          const entry = merged.byDesc[key] ?? { desc, hsCodes: [], lastHs: undefined };
          const hsCodes = Array.isArray(entry.hsCodes) ? [...entry.hsCodes] : [];
          if (!hsCodes.includes(hs)) hsCodes.push(hs);
          // Keep lastHs as-is if it exists; otherwise use this.
          merged.byDesc[key] = { desc: entry.desc || desc, hsCodes: hsCodes.slice(0, 30), lastHs: entry.lastHs ?? hs };
        }

        saveHsMemo(merged);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function rememberHsPairs(items: Array<{ description: string; hsCode?: string | null }>) {
    const cur = hsMemo.byDesc;
    const updated: HsMemoState = { byDesc: { ...cur } };
    let changed = false;
    for (const it of items) {
      const desc = String(it.description ?? "").trim();
      const hs = normHs(String(it.hsCode ?? ""));
      if (!desc || !hs) continue;
      const key = normDescKey(desc);
      const entry = updated.byDesc[key] ?? { desc, hsCodes: [], lastHs: undefined };
      const hsCodes = Array.isArray(entry.hsCodes) ? [...entry.hsCodes] : [];
      if (!hsCodes.includes(hs)) hsCodes.unshift(hs);
      // keep small, most-recent-first
      const nextEntry = { desc: entry.desc || desc, hsCodes: hsCodes.slice(0, 30), lastHs: hs };
      updated.byDesc[key] = nextEntry;
      changed = true;
    }
    if (changed) saveHsMemo(updated);
  }

  const hsDescriptionOptions = useMemo(() => {
    return Object.values(hsMemo.byDesc)
      .map((e) => e.desc)
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, "ar"));
  }, [hsMemo.byDesc]);

  const hsAllCodeOptions = useMemo(() => {
    const s = new Set<string>();
    for (const e of Object.values(hsMemo.byDesc)) {
      for (const c of e.hsCodes ?? []) {
        const x = String(c ?? "").trim();
        if (x) s.add(x);
      }
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b, "en"));
  }, [hsMemo.byDesc]);
  const { setRight: setTopbarRight } = useDashboardTopbarActions();
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [invoices, setInvoices] = useState(initialInvoices);
  const [listScope, setListScope] = useState<ListScope>(initialListScope);
  const [filterCurrency, setFilterCurrency] = useState("");
  const [filterClientId, setFilterClientId] = useState("");
  const [filterDocType, setFilterDocType] = useState<"" | "STANDARD" | "STORAGE" | "SHIPPING">("");
  const [filterStatusGroup, setFilterStatusGroup] = useState<"" | "PAID" | "OVERDUE" | "CANCELLED" | "COLLECTING">(
    "",
  );
  const [filterSearch, setFilterSearch] = useState("");
  const [sortBy, setSortBy] = useState<InvoiceSortKey>("issue-newest");
  const [filtersVisible, setFiltersVisible] = useState(true);
  const toggleFilters = useCallback(() => {
    setFiltersVisible((v) => {
      if (v) {
        setFilterCurrency("");
        setFilterClientId("");
        setFilterDocType("");
        setFilterStatusGroup("");
        setFilterSearch("");
        setListScope("all");
      }
      return !v;
    });
  }, []);

  useEffect(() => {
    // Mobile topbar right action (same size as menu button).
    setTopbarRight(
      <button
        type="button"
        className="inline-flex size-11 items-center justify-center rounded-xl bg-white/10 text-white shadow-sm ring-1 ring-white/15 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35"
        onClick={toggleFilters}
        aria-label={filtersVisible ? "إخفاء التصفية" : "إظهار التصفية"}
        title={filtersVisible ? "إخفاء التصفية" : "إظهار التصفية"}
      >
        <Search className="h-5 w-5" aria-hidden />
      </button>,
    );
    return () => setTopbarRight(null);
  }, [filtersVisible, setTopbarRight, toggleFilters]);
  const [clients, setClients] = useState(() => [...initialClients]);
  const scopeEffectSkip = useRef(true);
  const scopeFetchGen = useRef(0);
  const [scopeListLoading, setScopeListLoading] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [addSaving, setAddSaving] = useState(false);
  const addSavingInFlightRef = useRef(false);
  const [addSaveConfirmOpen, setAddSaveConfirmOpen] = useState(false);
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [editingInvoiceNumber, setEditingInvoiceNumber] = useState<string | null>(null);
  const [unpaidPdfDialog, setUnpaidPdfDialog] = useState<InvoiceListRow | null>(null);
  const [lockDialog, setLockDialog] = useState<
    null | { kind: "send" | "pdf"; inv: InvoiceListRow; after: "send" | "whatsapp" | "pdf" }
  >(null);
  const [emailPreview, setEmailPreview] = useState<null | { inv: InvoiceListRow }>(null);
  // ── Account statement ────────────────────────────────────────
  const [acctStmtOpen, setAcctStmtOpen] = useState(false);
  // ── Bulk state ──────────────────────────────────────────────
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkClientId, setBulkClientId] = useState("");
  const [bulkDateFrom, setBulkDateFrom] = useState("");
  const [bulkDateTo, setBulkDateTo] = useState("");
  const [bulkStatusFilter, setBulkStatusFilter] = useState<"all" | "paid">("all");
  const [bulkSendMode, setBulkSendMode] = useState<"email" | "whatsapp" | null>(null);
  const [bulkDownloading, setBulkDownloading] = useState(false);
  const [emailSending, setEmailSending] = useState(false);
  const [whatsappPreview, setWhatsappPreview] = useState<null | { inv: InvoiceListRow }>(null);
  const [receiptWhatsappPreview, setReceiptWhatsappPreview] = useState<
    null | { inv: InvoiceListRow; kind: "sender" | "receiver" }
  >(null);
  const [clientId, setClientId] = useState(() => generalClientId || "");
  const [isInternational, setIsInternational] = useState(false);
  const [routeEnabled, setRouteEnabled] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddName, setQuickAddName] = useState("");
  const [quickAddContact, setQuickAddContact] = useState("");
  const [quickAddSaving, setQuickAddSaving] = useState(false);
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [currency, setCurrency] = useState<string>(defaultCurrency || CURRENCIES[0].code);
  const [taxRate, setTaxRate] = useState(() => {
    const cur = (defaultCurrency ?? "").trim().toUpperCase();
    const mapped = taxRatesByCurrency?.[cur];
    const n = typeof mapped === "number" ? mapped : parseFloat(String(mapped ?? ""));
    return String(Number.isFinite(n) ? n : Number.isFinite(defaultTaxRate) ? defaultTaxRate : 0);
  });
  const [notes, setNotes] = useState("");
  const [addFromCountry, setAddFromCountry] = useState("");
  const [addFromCity, setAddFromCity] = useState("");
  const [addToCountry, setAddToCountry] = useState("");
  const [addToCity, setAddToCity] = useState("");
  const [lines, setLines] = useState<LineDraft[]>(() => [newLine()]);
  /** كجم — يظهر ويُحفَظ مع العملة SAR فقط */
  const [addTotalWeightKg, setAddTotalWeightKg] = useState("");
  const [addInternationalWeight, setAddInternationalWeight] = useState("");
  /** نوع الفاتورة: STANDARD (افتراضي) | STORAGE (تخزين) | SHIPPING (شحن) */
  const [docType, setDocType] = useState<"STANDARD" | "STORAGE" | "SHIPPING">("STANDARD");
  const [periodFrom, setPeriodFrom] = useState("");
  const [periodTo, setPeriodTo] = useState("");
  const [senderPhone, setSenderPhone] = useState("");
  const [senderPhoneTouched, setSenderPhoneTouched] = useState(false);
  const [shippingClientRole, setShippingClientRole] = useState<"SENDER" | "RECEIVER">("RECEIVER");
  const [receiverName, setReceiverName] = useState("");
  const [receiverPhone, setReceiverPhone] = useState("");
  const [receiverTouched, setReceiverTouched] = useState(false);
  const [discountVatAsDiscount, setDiscountVatAsDiscount] = useState(false);

  const [rowBusy, setRowBusy] = useState<{
    id: string;
    kind: "send" | "download" | "downloadPo" | "archive" | "delete";
  } | null>(null);

  const [editTarget, setEditTarget] = useState<InvoiceListRow | null>(null);
  const [confirmedEditWarning, setConfirmedEditWarning] = useState<InvoiceListRow | null>(null);
  const [confirmedDeleteWarning, setConfirmedDeleteWarning] = useState<InvoiceListRow | null>(null);
  const [editDue, setEditDue] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editPaymentAmount, setEditPaymentAmount] = useState("");
  const [editPaidMode, setEditPaidMode] = useState(false);
  const [editPaidValue, setEditPaidValue] = useState("");
  const [editInstallments, setEditInstallments] = useState<InstallmentDraft[]>([]);
  const [editCancelInvoice, setEditCancelInvoice] = useState(false);
  const [editSaving, setEditSaving] = useState(false);

  const [attachmentsInvoice, setAttachmentsInvoice] = useState<InvoiceListRow | null>(null);
  const [attachmentRows, setAttachmentRows] = useState<
    Array<{
      id: string;
      originalName: string;
      mimeType: string;
      sizeBytes: number;
      createdAt: Date | string;
    }>
  >([]);
  const [attachmentsLoading, setAttachmentsLoading] = useState(false);
  const [attachmentsBusy, setAttachmentsBusy] = useState(false);
  const attachmentFileInputRef = useRef<HTMLInputElement>(null);

  const [adjustmentModal, setAdjustmentModal] = useState<null | { kind: "credit" | "debit"; invoice: InvoiceListRow }>(
    null,
  );
  const [adjustmentReason, setAdjustmentReason] = useState("");
  const [adjustmentIssueDate, setAdjustmentIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [adjustmentLines, setAdjustmentLines] = useState<AdjustmentLineDraft[]>([]);
  const [adjustmentSaving, setAdjustmentSaving] = useState(false);

  const [paymentReceiptTarget, setPaymentReceiptTarget] = useState<InvoiceListRow | null>(null);
  const [partialClaimTarget, setPartialClaimTarget] = useState<InvoiceListRow | null>(null);

  const invoiceActionIcon = "h-5 w-5 shrink-0";

  const attachmentPortalTarget =
    portalTarget ??
    (typeof document !== "undefined" ? document.body : null);

  useEffect(() => {
    setPortalTarget(document.getElementById("dashboard-modal-root") ?? document.body);
  }, []);

  useEffect(() => {
    if (searchParams.get("bulk") === "1") {
      setBulkMode(true);
      router.replace("/dashboard/invoices");
    }
  }, [searchParams, router]);

  const anyModalOpen =
    addOpen ||
    editTarget !== null ||
    attachmentsInvoice !== null ||
    adjustmentModal !== null ||
    confirmedEditWarning !== null ||
    confirmedDeleteWarning !== null ||
    unpaidPdfDialog !== null;

  useEffect(() => {
    setFullscreenModalOpen(anyModalOpen);
    if (anyModalOpen) document.documentElement.style.overflow = "hidden";
    else document.documentElement.style.overflow = "";
    return () => {
      document.documentElement.style.overflow = "";
      setFullscreenModalOpen(false);
    };
  }, [anyModalOpen, setFullscreenModalOpen]);

  const refreshList = useCallback(async (scope: ListScope) => {
    const params: {
      limit: number;
      quoteConversionOnly?: boolean;
      standaloneOnly?: boolean;
    } = { limit: 500 };
    if (scope === "from_quote") params.quoteConversionOnly = true;
    else if (scope === "manual") params.standaloneOnly = true;
    const r = await getInvoices(params);
    if (r.success) setInvoices(r.data.data as InvoiceListRow[]);
  }, []);

  async function openAttachmentsModal(inv: InvoiceListRow) {
    setAttachmentsInvoice(inv);
    setAttachmentsLoading(true);
    setAttachmentRows([]);
    const r = await getInvoiceAttachments(inv.id);
    setAttachmentsLoading(false);
    if (!r.success) {
      toast.error(r.error);
      setAttachmentsInvoice(null);
      return;
    }
    setAttachmentRows(r.data);
  }

  function closeAttachmentsModal() {
    setAttachmentsInvoice(null);
    setAttachmentRows([]);
  }

  async function uploadAttachmentFiles(files: FileList | null) {
    if (!attachmentsInvoice || !files?.length) return;
    const inv = attachmentsInvoice;
    let anyOk = false;
    for (const file of Array.from(files)) {
      if (file.size > INVOICE_ATTACHMENT_MAX_BYTES) {
        toast.error(
          `«${file.name}» أكبر من ${Math.round(INVOICE_ATTACHMENT_MAX_BYTES / (1024 * 1024))} ميجابايت لكل ملف.`,
        );
        continue;
      }
      setAttachmentsBusy(true);
      const fd = new FormData();
      fd.append("file", file);
      try {
        const res = await fetch(`/api/invoices/${inv.id}/attachments`, {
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
          setAttachmentRows((p) => [j.attachment!, ...p]);
          setInvoices((prev) =>
            prev.map((x) =>
              x.id === inv.id
                ? {
                    ...x,
                    _count: {
                      attachments: (x._count?.attachments ?? 0) + 1,
                    },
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
    router.refresh();
  }

  async function handleDeleteInvoiceAttachment(attId: string) {
    if (!attachmentsInvoice) return;
    setAttachmentsBusy(true);
    const r = await deleteInvoiceAttachment(attachmentsInvoice.id, attId);
    setAttachmentsBusy(false);
    if (!r.success) {
      toast.error(r.error);
      return;
    }
    setAttachmentRows((p) => p.filter((x) => x.id !== attId));
    setInvoices((prev) =>
      prev.map((x) =>
        x.id === attachmentsInvoice.id
          ? {
              ...x,
              _count: {
                attachments: Math.max(0, (x._count?.attachments ?? 0) - 1),
              },
            }
          : x,
      ),
    );
    toast.success("تم حذف المستند.");
    router.refresh();
  }

  /** Employee-restricted invoices (pre-filter by allowed currencies). */
  const employeeInvoices = useMemo(() => {
    if (!employeeCurrencies || employeeCurrencies.length === 0) return invoices;
    const allowed = new Set(employeeCurrencies.map((c) => c.toUpperCase()));
    return invoices.filter((inv) => allowed.has(String(inv.currency ?? "").trim().toUpperCase()));
  }, [invoices, employeeCurrencies]);

  const availableCurrencies = useMemo(() => {
    const set = new Set<string>();
    for (const inv of employeeInvoices) {
      const cur = String(inv.currency ?? "").trim().toUpperCase();
      if (cur) set.add(cur);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [employeeInvoices]);

  const allUniqueClients = useMemo(() => {
    const map = new Map<string, string>();
    for (const inv of employeeInvoices) {
      if (!map.has(inv.client.id)) map.set(inv.client.id, inv.client.name);
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [employeeInvoices]);

  const filteredInvoices = useMemo(() => {
    let result = employeeInvoices;
    if (filterCurrency) {
      const cur = filterCurrency.trim().toUpperCase();
      result = result.filter(
        (inv) => String(inv.currency ?? "").trim().toUpperCase() === cur,
      );
    }
    if (filterClientId) {
      result = result.filter((inv) => inv.client.id === filterClientId);
    }
    if (filterDocType) {
      result = result.filter((inv) => {
        const dt = ((inv as unknown as { docType?: string }).docType ?? "STANDARD").toUpperCase();
        return dt === filterDocType;
      });
    }
    if (filterStatusGroup) {
      result = result.filter((inv) => {
        if (filterStatusGroup === "PAID") return inv.status === InvoiceStatus.PAID;
        if (filterStatusGroup === "OVERDUE") return inv.status === InvoiceStatus.OVERDUE;
        if (filterStatusGroup === "CANCELLED") return inv.status === InvoiceStatus.CANCELLED;
        // COLLECTING: anything in-progress but not paid/archived
        return (
          inv.status === InvoiceStatus.SENT ||
          inv.status === InvoiceStatus.VIEWED ||
          inv.status === InvoiceStatus.PARTIALLY_PAID
        );
      });
    }
    if (filterSearch.trim()) {
      const q = normalizeArabic(filterSearch.trim());
      result = result.filter(
        (inv) =>
          normalizeArabic(inv.invoiceNumber).includes(q) ||
          normalizeArabic(inv.client.name).includes(q) ||
          normalizeArabic(inv.notes ?? "").includes(q),
      );
    }
    return [...result].sort((a, b) => compareInvoiceRows(a, b, sortBy));
  }, [filterCurrency, filterClientId, filterDocType, filterStatusGroup, filterSearch, employeeInvoices, sortBy]);

  const bulkFilteredInvoices = useMemo(() => {
    if (!bulkClientId) return [];
    return filteredInvoices.filter((inv) => {
      if (inv.client.id !== bulkClientId) return false;
      if (inv.status === InvoiceStatus.CANCELLED) return false;
      if (bulkStatusFilter === "paid" && inv.status !== InvoiceStatus.PAID) return false;
      if (bulkDateFrom && new Date(inv.issueDate) < new Date(bulkDateFrom)) return false;
      if (bulkDateTo) {
        const end = new Date(bulkDateTo);
        end.setHours(23, 59, 59, 999);
        if (new Date(inv.issueDate) > end) return false;
      }
      return true;
    });
  }, [filteredInvoices, bulkClientId, bulkStatusFilter, bulkDateFrom, bulkDateTo]);

  const bulkUniqueClients = useMemo(() => {
    const map = new Map<string, string>();
    for (const inv of filteredInvoices) {
      if (!map.has(inv.client.id)) map.set(inv.client.id, inv.client.name);
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [filteredInvoices]);

  async function handleBulkDownloadPdf() {
    if (!bulkFilteredInvoices.length) return;
    setBulkDownloading(true);
    try {
      const res = await fetch("/api/invoices/bulk-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ invoiceIds: bulkFilteredInvoices.map((inv) => inv.id) }),
      });
      if (!res.ok) { toast.error("تعذر توليد PDF"); return; }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${bulkFilteredInvoices[0]?.client?.name ?? "invoices"}_bulk.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch { toast.error("تعذر توليد PDF"); }
    finally { setBulkDownloading(false); }
  }

  useEffect(() => {
    if (scopeEffectSkip.current) {
      scopeEffectSkip.current = false;
      return;
    }
    const gen = ++scopeFetchGen.current;
    setScopeListLoading(true);
    void (async () => {
      try {
        await refreshList(listScope);
      } finally {
        if (scopeFetchGen.current === gen) {
          setScopeListLoading(false);
        }
      }
    })();
  }, [listScope, refreshList]);

  function openAddModal() {
    setAddSaveConfirmOpen(false);
    setEditingInvoiceId(null);
    setEditingInvoiceNumber(null);
    setClientId(generalClientId || "");
    setIsInternational(false);
    setRouteEnabled(false);
    setIssueDate(new Date().toISOString().slice(0, 10));
    setDueDate(new Date().toISOString().slice(0, 10));
    const cur = defaultCurrency || CURRENCIES[0].code;
    setCurrency(cur);
    const code = (cur ?? "").trim().toUpperCase();
    const mapped = taxRatesByCurrency?.[code];
    const n = typeof mapped === "number" ? mapped : parseFloat(String(mapped ?? ""));
    setTaxRate(String(Number.isFinite(n) ? n : Number.isFinite(defaultTaxRate) ? defaultTaxRate : 0));
    setNotes("");
    setAddFromCountry("");
    setAddFromCity("");
    setAddToCountry("");
    setAddToCity("");
    setLines([newLine()]);
    setAddTotalWeightKg("");
    setAddInternationalWeight("");
    setDocType("STANDARD");
    setPeriodFrom("");
    setPeriodTo("");
    setSenderPhone("");
    setSenderPhoneTouched(false);
    setShippingClientRole("RECEIVER");
    setReceiverName("");
    setReceiverPhone("");
    setReceiverTouched(false);
    setAddOpen(true);
  }

  function populateAddFormFromInvoice(inv: InvoiceListRow) {
    setClientId(inv.clientId);
    setIssueDate(new Date(inv.issueDate).toISOString().slice(0, 10));
    setDueDate(new Date(inv.dueDate).toISOString().slice(0, 10));
    setCurrency(inv.currency || defaultCurrency || CURRENCIES[0].code);
    setTaxRate(String(Number.isFinite(inv.taxRate) ? inv.taxRate : 0));
    setNotes(inv.notes ?? "");
    setIsInternational(inv.isInternational);
    const hasRoute = Boolean(
      inv.fromCountry?.trim() ||
        inv.toCountry?.trim() ||
        inv.fromCity?.trim() ||
        inv.toCity?.trim(),
    );
    setRouteEnabled(hasRoute);
    setAddFromCountry(inv.fromCountry ?? "");
    setAddFromCity(inv.fromCity ?? "");
    setAddToCountry(inv.toCountry ?? "");
    setAddToCity(inv.toCity ?? "");
    setLines(
      inv.items.length > 0
        ? [...inv.items]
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
    const sar = (inv.currency ?? "").trim().toUpperCase() === "SAR";
    if (inv.isInternational) {
      setAddInternationalWeight(String(inv.totalWeight ?? 0));
      setAddTotalWeightKg("");
    } else {
      setAddInternationalWeight("");
      setAddTotalWeightKg(sar ? String(inv.totalWeight ?? "") : "");
    }
    const invDocType = ((inv as unknown as { docType?: string }).docType ?? "STANDARD") as
      | "STANDARD"
      | "STORAGE"
      | "SHIPPING";
    setDocType(invDocType);
    const pf = (inv as unknown as { periodFrom?: Date | string | null }).periodFrom;
    const pt = (inv as unknown as { periodTo?: Date | string | null }).periodTo;
    setPeriodFrom(pf ? new Date(pf).toISOString().slice(0, 10) : "");
    setPeriodTo(pt ? new Date(pt).toISOString().slice(0, 10) : "");
    const invSenderPhone = ((inv as unknown as { senderPhone?: string | null }).senderPhone ?? "") as string;
    const invShippingRoleRaw = ((inv as unknown as { shippingClientRole?: string | null }).shippingClientRole ?? "") as string;
    const invReceiverName = ((inv as unknown as { receiverName?: string | null }).receiverName ?? "") as string;
    const invReceiverPhone = ((inv as unknown as { receiverPhone?: string | null }).receiverPhone ?? "") as string;
    setSenderPhone(invSenderPhone);
    setSenderPhoneTouched(Boolean(invSenderPhone));
    const inferredRole =
      invDocType === "SHIPPING"
        ? invShippingRoleRaw === "SENDER" || invShippingRoleRaw === "RECEIVER"
          ? (invShippingRoleRaw as "SENDER" | "RECEIVER")
          : invSenderPhone.trim()
            ? "SENDER"
            : "RECEIVER"
        : "RECEIVER";
    setShippingClientRole(inferredRole);
    setReceiverName(invReceiverName);
    setReceiverPhone(invReceiverPhone);
    setReceiverTouched(Boolean(invReceiverName || invReceiverPhone));
  }

  function canInvoiceBodyEdit(inv: InvoiceListRow): boolean {
    if (inv.status === InvoiceStatus.CANCELLED) return false;
    if (inv.status === InvoiceStatus.DRAFT) return true;
    return canEditConfirmedInvoiceBody;
  }

  function isConfirmedInvoiceBodyEdit(inv: InvoiceListRow): boolean {
    return (
      canEditConfirmedInvoiceBody &&
      inv.status !== InvoiceStatus.DRAFT &&
      inv.status !== InvoiceStatus.CANCELLED
    );
  }

  function openInvoiceFullEdit(inv: InvoiceListRow) {
    if (inv.status === InvoiceStatus.CANCELLED) return;
    if (!canInvoiceBodyEdit(inv)) {
      toast.error("يمكن تعديل بنود الفاتورة في المسودة فقط.");
      return;
    }
    setAddSaveConfirmOpen(false);
    populateAddFormFromInvoice(inv);
    setEditingInvoiceId(inv.id);
    setEditingInvoiceNumber(inv.invoiceNumber);
    setAddOpen(true);
  }

  function requestInvoiceFullEdit(inv: InvoiceListRow) {
    if (!canInvoiceBodyEdit(inv)) return;
    if (isConfirmedInvoiceBodyEdit(inv)) {
      setConfirmedEditWarning(inv);
      return;
    }
    openInvoiceFullEdit(inv);
  }

  function canInvoiceDelete(inv: InvoiceListRow): boolean {
    if (inv.status === InvoiceStatus.CANCELLED) return false;
    if (inv.status === InvoiceStatus.DRAFT) {
      if ((inv.amountPaid ?? 0) >= (inv.total ?? 0) - 1e-4) return false;
      return true;
    }
    return canEditConfirmedInvoiceBody;
  }

  function isConfirmedInvoiceDelete(inv: InvoiceListRow): boolean {
    return (
      canEditConfirmedInvoiceBody &&
      inv.status !== InvoiceStatus.DRAFT &&
      inv.status !== InvoiceStatus.CANCELLED
    );
  }

  async function runDeleteInvoice(inv: InvoiceListRow) {
    setRowBusy({ id: inv.id, kind: "delete" });
    try {
      const r = await deleteInvoice(inv.id);
      if (!r.success) {
        toast.error(invoiceUiErrorMessage(r.error));
        return;
      }
      toast.success("تم حذف الفاتورة");
      await refreshList(listScope);
    } finally {
      setRowBusy(null);
    }
  }

  function requestDeleteInvoice(inv: InvoiceListRow) {
    if (!canInvoiceDelete(inv)) return;
    if (isConfirmedInvoiceDelete(inv)) {
      setConfirmedDeleteWarning(inv);
      return;
    }
    if (!window.confirm(`حذف الفاتورة «${inv.invoiceNumber}»؟ سيتم نقلها إلى سلة المحذوفات.`)) return;
    void runDeleteInvoice(inv);
  }

  const selectedClient = clients.find((c) => c.id === clientId);
  const selectedClientPhone = (selectedClient?.phone ?? "").trim();

  /** عند اختيار العميل في وضع فاتورة الشحن: استنسخ هاتفه في حقل هاتف المُرسل
   *  ما لم يكن المستخدم قد عدّله يدوياً للعميل الحالي. */
  useEffect(() => {
    if (docType !== "SHIPPING") return;
    if (shippingClientRole === "SENDER") {
      if (senderPhoneTouched) return;
      setSenderPhone(selectedClientPhone);
      return;
    }
    // client is receiver (default)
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

  function validateAndBuildNewInvoice():
    | { ok: false; message: string }
    | {
        ok: true;
        payload: {
          isInternational: boolean;
          clientId: string;
          issueDate: string;
          dueDate: string;
          currency: string;
          taxRate: number;
          discountVat: boolean;
          notes: string | null;
          totalWeight: number;
          fromCountry: string;
          fromCity: string;
          toCountry: string;
          toCity: string;
          storeId?: string;
          docType: "STANDARD" | "STORAGE" | "SHIPPING";
          periodFrom: string | null;
          periodTo: string | null;
          senderPhone: string | null;
          shippingClientRole: "SENDER" | "RECEIVER" | null;
          receiverName: string | null;
          receiverPhone: string | null;
          items: {
            description: string;
            hsCode: string;
            origin: string;
            quantity: number;
            discount: number | null;
            unitPrice: number;
            total: number;
            sortOrder: number;
          }[];
        };
      } {
    if (!clientId) {
      return { ok: false, message: "اختر العميل" };
    }
    const tr = parseFloat(taxRate);
    if (!Number.isFinite(tr) || tr < 0 || tr > 100) {
      return { ok: false, message: "نسبة الضريبة غير صالحة" };
    }
    const items = lines
      .map((l, index) => {
        const q = parseFloat(l.quantity);
        const p = parseFloat(l.unitPrice);
        const d = parseFloat(l.discount);
        const qq = Number.isFinite(q) ? q : 0;
        const pp = Number.isFinite(p) ? p : 0;
        const ddRaw = Number.isFinite(d) ? Math.max(0, d) : 0;
        const discount = l.discount.trim() === "" ? null : ddRaw;
        return {
          description: l.description.trim(),
          hsCode: isInternational ? l.hsCode.trim() : "",
          origin: isInternational ? l.origin.trim() : "",
          quantity: qq,
          discount,
          unitPrice: pp,
          total: Math.max(0, qq * pp - (discount ?? 0)),
          sortOrder: index,
        };
      })
      .filter((it) => it.description.length > 0);
    if (items.length === 0 || items.some((it) => it.quantity <= 0)) {
      return { ok: false, message: "أضف بنداً واحداً على الأقل بكمية أكبر من صفر" };
    }
    if (isInternational && items.some((it) => !it.hsCode || !it.origin)) {
      return { ok: false, message: "اكمل HS Code وأصل البضاعة لكل بند في الفاتورة الدولية." };
    }
    /** الفواتير المحلية لا تلزم باختيار دول؛ المسار الاختياري لا يفرض الدول. */
    if (isInternational) {
      if (operatingCountries.length === 0) {
        return { ok: false, message: "أضف دولاً معتمدة من الإعدادات قبل إنشاء فاتورة دولية." };
      }
      if (!addFromCountry || !addToCountry) {
        return { ok: false, message: "اختر الدولة لـ «من» و«إلى» من القائمة المعتمدة في الإعدادات." };
      }
      if (addFromCountry === addToCountry) {
        return { ok: false, message: "الفاتورة الدولية يجب أن تكون لمسار دولي (من ≠ إلى)." };
      }
    }
    const isSar = currency.trim().toUpperCase() === "SAR";
    let totalWeightPayload = 0;
    if (isInternational) {
      const rawW = addInternationalWeight.trim().replace(",", ".");
      const w = rawW === "" ? 0 : Number.parseFloat(rawW);
      if (internationalWeightRequired && rawW === "") {
        return { ok: false, message: "الوزن الإجمالي مطلوب للفواتير الدولية." };
      }
      if (!Number.isFinite(w) || w < 0) {
        return { ok: false, message: `أدخل وزناً إجمالياً صالحاً (${internationalWeightUnit}).` };
      }
      totalWeightPayload = w;
    } else if (isSar) {
      const rawW = addTotalWeightKg.trim().replace(",", ".");
      const w = rawW === "" ? 0 : Number.parseFloat(rawW);
      if (!Number.isFinite(w) || w < 0) {
        return { ok: false, message: "أدخل وزناً إجمالياً صالحاً بالكيلوغرام (أو اتركه فارغاً للصفر)." };
      }
      totalWeightPayload = w;
    }
    if (docType === "STORAGE") {
      if (!periodFrom) return { ok: false, message: "أدخل بداية فترة التخزين." };
      if (!periodTo) return { ok: false, message: "أدخل نهاية فترة التخزين." };
      if (new Date(periodFrom) > new Date(periodTo)) {
        return { ok: false, message: "نهاية فترة التخزين يجب أن تكون بعد بدايتها." };
      }
    }
    if (docType === "SHIPPING") {
      if (!receiverName.trim()) return { ok: false, message: "أدخل اسم المستلم." };
    }
    return {
      ok: true,
      payload: {
        isInternational,
        clientId,
        issueDate,
        dueDate,
        currency,
        taxRate: tr,
        notes: notes.trim() || null,
        totalWeight: totalWeightPayload,
        fromCountry: isInternational || routeEnabled ? addFromCountry : "",
        fromCity: isInternational || routeEnabled ? addFromCity.trim() : "",
        toCountry: isInternational || routeEnabled ? addToCountry : "",
        toCity: isInternational || routeEnabled ? addToCity.trim() : "",
        docType,
        periodFrom: docType === "STORAGE" && periodFrom ? periodFrom : null,
        periodTo: docType === "STORAGE" && periodTo ? periodTo : null,
        senderPhone: docType === "SHIPPING" ? senderPhone.trim() || null : null,
        shippingClientRole: docType === "SHIPPING" ? shippingClientRole : null,
        receiverName: docType === "SHIPPING" ? receiverName.trim() || null : null,
        receiverPhone: docType === "SHIPPING" ? receiverPhone.trim() || null : null,
        discountVat: discountVatAsDiscount,
        items,
      },
    };
  }

  function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    const built = validateAndBuildNewInvoice();
    if (!built.ok) {
      toast.error(built.message);
      return;
    }
    setAddSaveConfirmOpen(true);
  }

  async function executeAddInvoiceSave() {
    if (addSavingInFlightRef.current) return;
    addSavingInFlightRef.current = true;
    setAddSaveConfirmOpen(false);
    const built = validateAndBuildNewInvoice();
    if (!built.ok) {
      toast.error(built.message);
      addSavingInFlightRef.current = false;
      return;
    }
    setAddSaving(true);
    try {
      if (editingInvoiceId) {
        const r = await updateInvoice(editingInvoiceId, built.payload);
        if (!r.success) {
          toast.error(invoiceUiErrorMessage(r.error));
          return;
        }
        toast.success("تم حفظ تعديلات الفاتورة");
        rememberHsPairs(built.payload.items);
      } else {
        const r = await createInvoice(built.payload);
        if (!r.success) {
          toast.error(r.error);
          return;
        }
        toast.success("تم حفظ الفاتورة");
        rememberHsPairs(built.payload.items);
      }
      setAddOpen(false);
      setAddSaveConfirmOpen(false);
      setEditingInvoiceId(null);
      setEditingInvoiceNumber(null);
      setListScope("all");
      await refreshList("all");
    } catch (err) {
      // Server-action threw (e.g. DB error, unique-constraint race, network) —
      // without this, the modal would stay open with no toast and the user
      // would see "nothing happens".
      console.error("Invoice save failed", err);
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "تعذر حفظ الفاتورة. تحقق من الاتصال وحاول مجدداً.";
      toast.error(msg);
    } finally {
      addSavingInFlightRef.current = false;
      setAddSaving(false);
    }
  }

  function isFullyPaid(inv: InvoiceListRow): boolean {
    return (inv.amountPaid ?? 0) >= (inv.total ?? 0) - 1e-4;
  }
  const sendDisabled = (inv: InvoiceListRow) => inv.status === InvoiceStatus.CANCELLED || !isFullyPaid(inv);

  function canCreateAdjustmentNote(inv: InvoiceListRow): boolean {
    if (inv.status === InvoiceStatus.CANCELLED) return false;
    if (inv.status === InvoiceStatus.DRAFT) return false;
    return isFullyPaid(inv);
  }

  function canPartialClaim(inv: InvoiceListRow): boolean {
    if (inv.status === InvoiceStatus.CANCELLED) return false;
    return inv.total > 1e-4;
  }

  function openAdjustmentModal(kind: "credit" | "debit", inv: InvoiceListRow) {
    if (!canCreateAdjustmentNote(inv)) {
      toast.error(
        "يمكن إنشاء إشعار دائن/مدين للفواتير المؤكَّدة والمدفوعة بالكامل فقط (ليست مسودة وغير مؤرشفة).",
      );
      return;
    }
    setAdjustmentReason("");
    setAdjustmentIssueDate(new Date().toISOString().slice(0, 10));
    setAdjustmentLines(
      inv.items.map((it) => ({
        selected: true,
        key: it.id,
        description: it.description,
        hsCode: it.hsCode ?? "",
        origin: it.origin ?? "",
        quantity: String(it.quantity),
        unitPrice: String(it.unitPrice),
        discount: it.discount != null && it.discount !== undefined ? String(it.discount) : "",
      })),
    );
    setAdjustmentModal({ kind, invoice: inv });
  }

  function closeAdjustmentModal() {
    setAdjustmentModal(null);
    setAdjustmentSaving(false);
  }

  async function submitAdjustmentNote() {
    if (!adjustmentModal) return;
    const selected = adjustmentLines.filter((l) => l.selected);
    if (selected.length === 0) {
      toast.error("اختر بنداً واحداً على الأقل.");
      return;
    }
    const reason = adjustmentReason.trim();
    if (!reason) {
      toast.error("سبب الإشعار مطلوب.");
      return;
    }
    const items = selected.map((l, i) => {
      const q = parseFloat(l.quantity);
      const p = parseFloat(l.unitPrice);
      const d =
        l.discount.trim() === "" || l.discount.trim() === "."
          ? null
          : parseFloat(l.discount);
      return {
        description: l.description.trim(),
        hsCode: l.hsCode.trim() || null,
        origin: l.origin.trim() || null,
        quantity: q,
        unitPrice: p,
        discount: d !== null && Number.isFinite(d) && d >= 0 ? d : null,
        sortOrder: i,
      };
    });
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!Number.isFinite(it.quantity) || it.quantity <= 0) {
        toast.error(`الكمية غير صالحة في البند ${i + 1}.`);
        return;
      }
      if (!Number.isFinite(it.unitPrice) || it.unitPrice < 0) {
        toast.error(`السعر غير صالح في البند ${i + 1}.`);
        return;
      }
    }
    setAdjustmentSaving(true);
    try {
      const payload = {
        invoiceId: adjustmentModal.invoice.id,
        reason,
        issueDate: new Date(adjustmentIssueDate).toISOString(),
        items,
      };
      const r =
        adjustmentModal.kind === "credit"
          ? await createCreditNoteFromInvoice(payload)
          : await createDebitNoteFromInvoice(payload);
      if (!r.success) {
        toast.error(invoiceUiErrorMessage(r.error));
        return;
      }
      toast.success(adjustmentModal.kind === "credit" ? "تم إنشاء إشعار الدائن" : "تم إنشاء إشعار المدين");
      closeAdjustmentModal();
      await refreshList(listScope);
    } finally {
      setAdjustmentSaving(false);
    }
  }

  function invoiceNeedsLockConfirm(inv: InvoiceListRow): boolean {
    return inv.status === InvoiceStatus.DRAFT;
  }

  function requestSendInvoice(inv: InvoiceListRow) {
    if (sendDisabled(inv)) {
      toast.error("لا يمكن إرسال الفاتورة النهائية إلا بعد اكتمال الدفع 100٪. يمكنك إرسالها كمسودة من «معاينة».");
      return;
    }
    if (invoiceNeedsLockConfirm(inv)) {
      setLockDialog({ kind: "send", inv, after: "send" });
      return;
    }
    void runSendInvoice(inv);
  }

  async function runSendInvoice(inv: InvoiceListRow) {
    setRowBusy({ id: inv.id, kind: "send" });
    try {
      const r = await sendInvoice(inv.id);
      if (!r.success) {
        toast.error(invoiceUiErrorMessage(r.error));
        return;
      }
      await refreshList(listScope);
      setEmailPreview({ inv });
    } finally {
      setRowBusy(null);
    }
  }

  async function handleEmailPreviewSend(payload: { name: string; email: string; subject: string; message: string }) {
    if (!emailPreview) return;
    const to = payload.email.trim();
    if (!to) {
      toast.error("أدخل البريد الإلكتروني للمستلم");
      return;
    }
    setEmailSending(true);
    try {
      const res = await fetch(`/api/invoices/${emailPreview.inv.id}/send-email`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to,
          name: payload.name,
          subject: payload.subject,
          message: payload.message,
        }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(j.error ?? "تعذر إرسال البريد الإلكتروني");
        return;
      }
      toast.success("تم إرسال البريد الإلكتروني");
      setEmailPreview(null);
      await refreshList(listScope);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر إرسال البريد الإلكتروني");
    } finally {
      setEmailSending(false);
    }
  }

  function requestWhatsApp(inv: InvoiceListRow) {
    if (sendDisabled(inv)) {
      toast.error("لا يمكن إرسال الفاتورة النهائية عبر واتساب إلا بعد اكتمال الدفع 100٪. يمكنك إرسالها كمسودة من «معاينة».");
      return;
    }
    if (invoiceNeedsLockConfirm(inv)) {
      setLockDialog({ kind: "send", inv, after: "whatsapp" });
      return;
    }
    setWhatsappPreview({ inv });
  }

  function requestReceiptWhatsApp(inv: InvoiceListRow, kind: "sender" | "receiver") {
    const docType = ((inv as unknown as { docType?: string }).docType ?? "STANDARD") as string;
    if (docType !== "SHIPPING") return;
    setReceiptWhatsappPreview({ inv, kind });
  }

  function handleWhatsAppSend(payload: { phone: string; message: string }) {
    if (!whatsappPreview) return;
    const digits = payload.phone.replace(/\D+/g, "");
    if (!digits) {
      toast.error("أدخل رقم واتساب صحيح");
      return;
    }
    const url = `https://wa.me/${digits}?text=${encodeURIComponent(payload.message)}`;
    if (typeof window !== "undefined") {
      window.open(url, "_blank", "noopener,noreferrer");
    }
    setWhatsappPreview(null);
  }

  function handleReceiptWhatsAppSend(payload: { phone: string; message: string }) {
    if (!receiptWhatsappPreview) return;
    const digits = payload.phone.replace(/\D+/g, "");
    if (!digits) {
      toast.error("أدخل رقم واتساب صحيح");
      return;
    }
    const url = `https://wa.me/${digits}?text=${encodeURIComponent(payload.message)}`;
    if (typeof window !== "undefined") {
      window.open(url, "_blank", "noopener,noreferrer");
    }
    setReceiptWhatsappPreview(null);
  }

  function requestDownloadPdf(inv: InvoiceListRow) {
    if (inv.status === InvoiceStatus.CANCELLED) return;
    if (!isFullyPaid(inv)) {
      setUnpaidPdfDialog(inv);
      return;
    }
    if (invoiceNeedsLockConfirm(inv)) {
      setLockDialog({ kind: "pdf", inv, after: "pdf" });
      return;
    }
    void runDownloadPdfPlain(inv);
  }

  async function confirmUnpaidInvoicePdfDownload(inv: InvoiceListRow) {
    setUnpaidPdfDialog(null);
    const wasDraft = invoiceNeedsLockConfirm(inv);
    setRowBusy({ id: inv.id, kind: "download" });
    try {
      let invoiceNumber = inv.invoiceNumber;
      if (wasDraft) {
        const r = await sendInvoice(inv.id, { skipPaymentCheck: true });
        if (!r.success) {
          toast.error(invoiceUiErrorMessage(r.error));
          return;
        }
        invoiceNumber = r.data.invoiceNumber;
        await refreshList(listScope);
      }
      await downloadInvoicePdf(inv.id, invoiceNumber);
      toast.success(wasDraft ? "تم تأكيد الفاتورة وتحميل الملف" : "تم تحميل PDF النهائي");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر تنزيل الملف");
    } finally {
      setRowBusy(null);
    }
  }

  /** تنزيل فقط — للفواتير غير المسودة أو بعد القفل. */
  async function runDownloadPdfPlain(inv: InvoiceListRow) {
    setRowBusy({ id: inv.id, kind: "download" });
    try {
      await downloadInvoicePdf(inv.id, inv.invoiceNumber);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر تنزيل الملف");
    } finally {
      setRowBusy(null);
    }
  }

  function requestDownloadPurchaseOrder(inv: InvoiceListRow) {
    void runDownloadPurchaseOrderPlain(inv);
  }

  async function runDownloadPurchaseOrderPlain(inv: InvoiceListRow) {
    setRowBusy({ id: inv.id, kind: "downloadPo" });
    try {
      await downloadInvoicePurchaseOrderPdf(inv.id, inv.invoiceNumber);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر تنزيل الملف");
    } finally {
      setRowBusy(null);
    }
  }

  /** مسودة: بعد التأكيد — إصدار الفاتورة ثم التحميل (قفل التعديل/الحذف). */
  async function confirmLockPdfAndIssue() {
    if (!lockDialog || lockDialog.kind !== "pdf") return;
    const inv = lockDialog.inv;
    setLockDialog(null);
    setRowBusy({ id: inv.id, kind: "download" });
    try {
      const r = await sendInvoice(inv.id);
      if (!r.success) {
        toast.error(invoiceUiErrorMessage(r.error));
        return;
      }
      await refreshList(listScope);
      await downloadInvoicePdf(inv.id, inv.invoiceNumber);
      toast.success("تم التحميل وإصدار الفاتورة");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر تنزيل الملف");
    } finally {
      setRowBusy(null);
    }
  }

  async function confirmLockSend() {
    if (!lockDialog || lockDialog.kind !== "send") return;
    const inv = lockDialog.inv;
    const after = lockDialog.after;
    setLockDialog(null);
    if (after === "send") {
      await runSendInvoice(inv);
      return;
    }
    // WhatsApp: issue first, then open WhatsApp preview (no email modal)
    setRowBusy({ id: inv.id, kind: "send" });
    try {
      const r = await sendInvoice(inv.id);
      if (!r.success) {
        toast.error(invoiceUiErrorMessage(r.error));
        return;
      }
      await refreshList(listScope);
      setWhatsappPreview({ inv });
    } finally {
      setRowBusy(null);
    }
  }

  function fillEditPaymentToRemaining() {
    if (!editTarget) return;
    if (editTarget.status === InvoiceStatus.PAID || editCancelInvoice) return;
    const remaining = Math.max(0, editTarget.total - editTarget.amountPaid);
    if (remaining <= 1e-4) {
      toast.info("الفاتورة مسددة بالكامل.");
      return;
    }
    setEditPaidMode(false);
    const rounded = Math.round(remaining * 100) / 100;
    setEditPaymentAmount(Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2));
  }

  function openEdit(inv: InvoiceListRow) {
    if (inv.status === InvoiceStatus.CANCELLED) return;
    setEditTarget(inv);
    setEditDue(new Date(inv.dueDate).toISOString().slice(0, 10));
    setEditNotes(inv.notes ?? "");
    setEditPaymentAmount("");
    setEditPaidMode(false);
    setEditPaidValue(String(inv.amountPaid ?? 0));
    setEditCancelInvoice(false);
    const inst = inv.installments ?? [];
    setEditInstallments(
      inst.length > 0
        ? inst.map((row) => ({
            key: row.id,
            dueDate: new Date(row.dueDate).toISOString().slice(0, 10),
            amount: String(row.amount),
          }))
        : [],
    );
  }

  const openInvoiceFromQueryHandled = useRef<string | null>(null);

  useEffect(() => {
    const openId = searchParams.get("open")?.trim();
    if (!openId || openInvoiceFromQueryHandled.current === openId) return;

    const run = async () => {
      openInvoiceFromQueryHandled.current = openId;
      const found = invoices.find((inv) => inv.id === openId);
      if (found) {
        openEdit(found);
        router.replace("/dashboard/invoices", { scroll: false });
        return;
      }
      const r = await getInvoice(openId);
      if (r.success) {
        openEdit(r.data as InvoiceListRow);
      } else {
        toast.error("الفاتورة غير موجودة.");
      }
      router.replace("/dashboard/invoices", { scroll: false });
    };

    void run();
  }, [searchParams, invoices, router]);

  async function handleEditSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;

    if (editCancelInvoice) {
      if (
        !window.confirm(
          "إرشفة وإلغاء هذه الفاتورة؟ لن تُحسب ضمن التحصيل النشط. يمكنك المتابعة؟",
        )
      ) {
        return;
      }
    }

    const installmentsPayload: { dueDate: string; amount: number }[] = [];
    for (const row of editInstallments) {
      const amtStr = row.amount.trim();
      const dateEmpty = !row.dueDate;
      const amtEmpty = !amtStr;
      if (dateEmpty && amtEmpty) continue;
      if (dateEmpty || amtEmpty) {
        toast.error("أكمل تاريخ الاستحقاق والمبلغ لكل قسط، أو احذف الصف الفارغ.");
        return;
      }
      const amt = parseFloat(amtStr.replace(",", "."));
      if (!Number.isFinite(amt) || amt <= 0) {
        toast.error("مبلغ كل قسط يجب أن يكون أكبر من صفر.");
        return;
      }
      installmentsPayload.push({ dueDate: row.dueDate, amount: amt });
    }

    const payStr = editPaymentAmount.trim();
    let recordPaymentAmount = 0;
    if (payStr) {
      recordPaymentAmount = parseFloat(payStr.replace(",", "."));
      if (!Number.isFinite(recordPaymentAmount) || recordPaymentAmount < 0) {
        toast.error("مبلغ الدفعة غير صالح.");
        return;
      }
      if (recordPaymentAmount === 0) {
        /* treat as no payment */
      }
    }

    if (editCancelInvoice && recordPaymentAmount > 0) {
      toast.error("لا يمكن تسجيل دفعة مع إلغاء الفاتورة.");
      return;
    }

    const paidStr = editPaidValue.trim();
    const wantsSetPaid = editPaidMode && paidStr !== "";
    let setAmountPaid: number | null = null;
    if (wantsSetPaid) {
      const n = parseFloat(paidStr.replace(",", "."));
      if (!Number.isFinite(n) || n < 0) {
        toast.error("قيمة المدفوع غير صالحة.");
        return;
      }
      if (n > editTarget.total + 1e-4) {
        toast.error("لا يمكن أن يتجاوز المدفوع إجمالي الفاتورة.");
        return;
      }
      setAmountPaid = n;
    }
    if (setAmountPaid !== null && recordPaymentAmount > 0) {
      toast.error("اختر إما تسجيل دفعة جديدة أو تعديل المدفوع (ليس كلاهما).");
      return;
    }
    if (editCancelInvoice && setAmountPaid !== null) {
      toast.error("لا يمكن تعديل المدفوع مع إلغاء الفاتورة.");
      return;
    }

    if (recordPaymentAmount > 0) {
      const remaining = Math.max(0, editTarget.total - editTarget.amountPaid);
      if (recordPaymentAmount > remaining + 1e-4) {
        toast.error("لا يمكن أن يتجاوز مبلغ الدفعة المبلغ المتبقي أو إجمالي الفاتورة.");
        return;
      }
    }

    setEditSaving(true);
    try {
      const r = await applyInvoiceUpdate(editTarget.id, {
        dueDate: editDue,
        notes: editNotes.trim() || null,
        installments: installmentsPayload,
        recordPaymentAmount,
        setAmountPaid,
        cancelInvoice: editCancelInvoice,
      });
      if (!r.success) {
        toast.error(invoiceUiErrorMessage(r.error));
        return;
      }
      toast.success("تم حفظ التعديلات");
      setEditTarget(null);
      await refreshList(listScope);
    } finally {
      setEditSaving(false);
    }
  }

  async function handleArchive(inv: InvoiceListRow) {
    if (inv.status === InvoiceStatus.PAID) return;
    const archived = inv.status === InvoiceStatus.CANCELLED;
    if (
      !window.confirm(
        archived
          ? `استعادة الفاتورة «${inv.invoiceNumber}» من الأرشيف؟`
          : `أرشفة الفاتورة «${inv.invoiceNumber}»؟`,
      )
    )
      return;
    setRowBusy({ id: inv.id, kind: "archive" });
    try {
      const r = await setInvoiceSettlementStatus(inv.id, archived ? "RESTORE" : "CANCELLED");
      if (!r.success) {
        alert(invoiceUiErrorMessage(r.error));
        return;
      }
      await refreshList(listScope);
    } finally {
      setRowBusy(null);
    }
  }


  const lineTotals = lines.map((l) => {
    const q = parseFloat(l.quantity);
    const p = parseFloat(l.unitPrice);
    const d = parseFloat(l.discount);
    const qq = Number.isFinite(q) ? q : 0;
    const pp = Number.isFinite(p) ? p : 0;
    const dd = Number.isFinite(d) ? Math.max(0, d) : 0;
    return Math.max(0, qq * pp - dd);
  });

  const lineBeforeDiscountTotals = lines.map((l) => {
    const q = parseFloat(l.quantity);
    const p = parseFloat(l.unitPrice);
    const qq = Number.isFinite(q) ? q : 0;
    const pp = Number.isFinite(p) ? p : 0;
    return Math.max(0, qq * pp);
  });

  const sumQty = lines.reduce((sum, l) => {
    const q = parseFloat(l.quantity);
    return sum + (Number.isFinite(q) ? q : 0);
  }, 0);
  const grandLineTotal = lineTotals.reduce((a, b) => a + b, 0);
  const totalDiscount = lines.reduce((acc, l) => {
    const d = parseFloat(l.discount);
    return acc + (Number.isFinite(d) ? Math.max(0, d) : 0);
  }, 0);
  const taxRateNum = parseFloat(taxRate);
  const rate = Number.isFinite(taxRateNum) && taxRateNum >= 0 ? taxRateNum : 0;
  const beforeDiscount = lineBeforeDiscountTotals.reduce((a, b) => a + b, 0);

  // Normal case: subtotal is sum of lines after discount.
  let addModalSubtotal = grandLineTotal;
  let addModalTaxAmount = addModalSubtotal * (rate / 100);
  let addModalGrandTotal = addModalSubtotal + addModalTaxAmount;
  let computedTotalDiscount = totalDiscount;

  // VAT discount (balanced): start from desired total, recompute subtotal & VAT backwards, then adjust discount total.
  if (discountVatAsDiscount && rate > 0) {
    const desiredTotal = Math.max(0, beforeDiscount - totalDiscount);
    const subtotalNew = desiredTotal / (1 + rate / 100);
    const taxNew = desiredTotal - subtotalNew;
    const discountNew = Math.max(0, beforeDiscount - subtotalNew);

    addModalSubtotal = subtotalNew;
    addModalTaxAmount = taxNew;
    addModalGrandTotal = desiredTotal;
    computedTotalDiscount = discountNew;
  }
  const isSar = currency.trim().toUpperCase() === "SAR";

  return (
    <div dir="rtl" lang="ar">
      <div className="sticky top-16 z-20 -mx-3 bg-gray-50/95 px-3 pb-3 pt-1 backdrop-blur md:static md:mx-0 md:bg-transparent md:px-0 md:pb-0 md:pt-0 md:backdrop-blur-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-brand-dark">الفواتير</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
            onClick={openAddModal}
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
            <FileText className="h-5 w-5" strokeWidth={2.25} />
          </span>
          <span className="relative inline-flex items-center gap-1.5 whitespace-nowrap">
            <Plus className="h-4 w-4 text-brand-light" strokeWidth={2.75} aria-hidden />
            إضافة فاتورة
          </span>
          </button>
          </div>
        </div>

        <div className="mt-3">
          {filtersVisible && (
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          {/* النوع (server-fetched scope) */}
          <select
            value={listScope}
            onChange={(e) => setListScope(e.target.value as ListScope)}
            disabled={scopeListLoading}
            className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 disabled:cursor-wait disabled:opacity-70 sm:h-9 sm:w-auto"
          >
            <option value="all">النوع: الكل</option>
            <option value="from_quote">من عرض محوّل</option>
            <option value="manual">يدوي</option>
          </select>
          {scopeListLoading && <Loader2 className="h-4 w-4 animate-spin text-gray-400" strokeWidth={2.5} aria-hidden />}

          {/* العملة */}
          <select
            value={filterCurrency}
            onChange={(e) => setFilterCurrency(e.target.value)}
            className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 sm:h-9 sm:w-auto"
          >
            <option value="">العملة: الكل</option>
            {availableCurrencies.map((cur) => (
              <option key={cur} value={cur}>{cur}</option>
            ))}
          </select>

          {/* العملاء */}
          <ClientFilterCombobox
            clients={allUniqueClients}
            value={filterClientId}
            onChange={setFilterClientId}
            emptyLabel="العملاء: الكل"
            className="w-full sm:w-auto"
          />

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

          {/* الحالة */}
          <select
            value={filterStatusGroup}
            onChange={(e) =>
              setFilterStatusGroup(
                e.target.value === "PAID" || e.target.value === "OVERDUE" || e.target.value === "CANCELLED" || e.target.value === "COLLECTING"
                  ? (e.target.value as typeof filterStatusGroup)
                  : "",
              )
            }
            className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 sm:h-9 sm:w-auto"
          >
            <option value="">الحالة: الكل</option>
            <option value="PAID">مدفوع</option>
            <option value="OVERDUE">متأخر</option>
            <option value="CANCELLED">مؤرشف</option>
            <option value="COLLECTING">قيد التحصيل</option>
          </select>

          {/* الترتيب */}
          <select
            value={sortBy}
            onChange={(e) => {
              const v = e.target.value;
              setSortBy(INVOICE_SORT_KEYS.includes(v as InvoiceSortKey) ? (v as InvoiceSortKey) : "issue-newest");
            }}
            className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 sm:h-9 sm:w-auto sm:min-w-[12rem]"
          >
            <option value="issue-newest">تاريخ الإصدار: الأحدث أولاً</option>
            <option value="issue-oldest">تاريخ الإصدار: الأقدم أولاً</option>
            <option value="number-desc">رقم الفاتورة: الأكبر أولاً</option>
            <option value="number-asc">رقم الفاتورة: الأصغر أولاً</option>
            <option value="due-newest">تاريخ الاستحقاق: الأحدث أولاً</option>
            <option value="due-oldest">تاريخ الاستحقاق: الأقدم أولاً</option>
            <option value="total-desc">الإجمالي: الأعلى أولاً</option>
            <option value="paid-desc">المدفوع: الأعلى أولاً</option>
            <option value="paid-asc">المدفوع: الأقل أولاً</option>
          </select>

          {/* البحث */}
          <div className="relative col-span-2 w-full sm:col-span-1 sm:flex-1 sm:min-w-[220px]">
            <Search className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={filterSearch}
              onChange={(e) => setFilterSearch(e.target.value)}
              placeholder="ابحث برقم الفاتورة أو اسم العميل أو الملاحظات…"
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
          )}
        </div>
      </div>

      {/* ── Inline bulk filter strip ── */}
      {bulkMode && (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="flex flex-wrap items-end gap-3">
            {/* Customer */}
            <div className="min-w-[160px] flex-1">
              <label className="block text-xs font-medium text-emerald-900 mb-1">العميل</label>
              <select
                value={bulkClientId}
                onChange={(e) => setBulkClientId(e.target.value)}
                className="h-10 w-full rounded-xl border border-emerald-200 bg-white px-3 text-sm text-gray-900 focus:border-emerald-500 focus:outline-none"
              >
                <option value="">— اختر عميلاً —</option>
                {bulkUniqueClients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            {/* Date from */}
            <div className="min-w-[130px]">
              <label className="block text-xs font-medium text-emerald-900 mb-1">من تاريخ</label>
              <input type="date" value={bulkDateFrom} onChange={(e) => setBulkDateFrom(e.target.value)}
                className="h-10 w-full rounded-xl border border-emerald-200 bg-white px-3 text-sm focus:border-emerald-500 focus:outline-none" dir="ltr" />
            </div>
            {/* Date to */}
            <div className="min-w-[130px]">
              <label className="block text-xs font-medium text-emerald-900 mb-1">إلى تاريخ</label>
              <input type="date" value={bulkDateTo} onChange={(e) => setBulkDateTo(e.target.value)}
                className="h-10 w-full rounded-xl border border-emerald-200 bg-white px-3 text-sm focus:border-emerald-500 focus:outline-none" dir="ltr" />
            </div>
            {/* Status filter pills */}
            <div>
              <label className="block text-xs font-medium text-emerald-900 mb-1">الحالة</label>
              <div className="flex gap-1.5">
                {(["all", "paid"] as const).map((opt) => (
                  <button key={opt} type="button" onClick={() => setBulkStatusFilter(opt)}
                    className={`h-10 rounded-xl px-3 text-sm font-medium transition-colors ${
                      bulkStatusFilter === opt
                        ? "bg-emerald-600 text-white"
                        : "bg-white text-gray-700 ring-1 ring-emerald-200 hover:bg-emerald-50"
                    }`}>
                    {opt === "all" ? "الكل" : "المدفوع فقط"}
                  </button>
                ))}
              </div>
            </div>
            {/* Close */}
            <button type="button" onClick={() => setBulkMode(false)}
              className="h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-500 hover:bg-gray-50">
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Result count hint */}
          {bulkClientId && (
            <p className="mt-3 text-xs text-emerald-800">
              {bulkFilteredInvoices.length === 0
                ? "لا توجد فواتير تطابق هذه التصفية"
                : `${bulkFilteredInvoices.length} فاتورة — إجمالي: ${bulkFilteredInvoices.reduce((s, i) => s + i.total, 0).toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${[...new Set(bulkFilteredInvoices.map((i) => i.currency ?? ""))].join(" / ")}`}
            </p>
          )}
        </div>
      )}

      {/* ── Bulk action bar (appears above the list when results exist) ── */}
      {bulkMode && bulkFilteredInvoices.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-600 px-5 py-3 shadow-md">
          <span className="text-sm font-semibold text-white">
            {bulkFilteredInvoices.length} فاتورة محددة
            {bulkFilteredInvoices.some((inv) => inv.status !== InvoiceStatus.PAID) && (
              <span className="mr-2 rounded-full bg-white/20 px-2 py-0.5 text-xs font-medium text-white">
                غير المدفوعة ستظهر كمسودة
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

      {/* Mobile: cards (each invoice = 1 card). Desktop: table. */}
      <div className="mt-6 md:hidden" aria-busy={scopeListLoading}>
        {filteredInvoices.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-10 text-center text-sm text-gray-600">
            لا توجد فواتير في هذا العرض. استخدم «تحويل إلى فاتورة» من عروض الأسعار، أو «إضافة فاتورة»، أو غيّر التصفية.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredInvoices.map((inv) => {
                const busySend = rowBusy?.id === inv.id && rowBusy?.kind === "send";
                const busyDl = rowBusy?.id === inv.id && rowBusy?.kind === "download";
                const busyPo = rowBusy?.id === inv.id && rowBusy?.kind === "downloadPo";
                const busyArch = rowBusy?.id === inv.id && rowBusy?.kind === "archive";
                const busyDel = rowBusy?.id === inv.id && rowBusy?.kind === "delete";
                const rowDisabled = busySend || busyDl || busyPo || busyArch || busyDel;
                const archived = inv.status === InvoiceStatus.CANCELLED;
                const paid = inv.status === InvoiceStatus.PAID;
                return (
                  <article
                    key={inv.id}
                    className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-gray-500">رقم الفاتورة</p>
                          <p className="truncate text-base font-bold text-brand-dark" dir="ltr" lang="en">
                            {inv.invoiceNumber}
                          </p>
                          {inv._count?.attachments ? (
                            <p className="mt-0.5 text-[11px] text-gray-500">
                              مرفقات: {inv._count.attachments}
                            </p>
                          ) : null}
                          <p className="mt-1 truncate text-sm text-gray-800">
                            {inv.client.name}
                          {inv.client.company?.trim() ? <span className="text-gray-500"> — {inv.client.company}</span> : null}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <InvoiceOutcomeStatusCell inv={inv} />
                        {docTypeLabelAr((inv as unknown as { docType?: string }).docType) ? (
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${docTypeBadgeClass((inv as unknown as { docType?: string }).docType)}`}
                          >
                            {docTypeLabelAr((inv as unknown as { docType?: string }).docType)}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                      <div className="rounded-xl bg-gray-50 px-3 py-2">
                        <p className="text-[11px] text-gray-500">تاريخ الإصدار</p>
                        <p className="font-semibold text-gray-900">{formatDate(inv.issueDate)}</p>
                      </div>
                      <div className="rounded-xl bg-gray-50 px-3 py-2">
                        <p className="text-[11px] text-gray-500">الاستحقاق</p>
                        <p className="font-semibold text-gray-900">{formatDate(inv.dueDate)}</p>
                      </div>
                      <div className="rounded-xl bg-gray-50 px-3 py-2">
                        <p className="text-[11px] text-gray-500">الإجمالي</p>
                        <p className="font-semibold tabular-nums text-gray-900" dir="ltr" lang="en">
                          {fmtMoney(inv.total, inv.currency)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-gray-50 px-3 py-2">
                        <p className="text-[11px] text-gray-500">المدفوع</p>
                        <p className="font-semibold tabular-nums text-gray-900" dir="ltr" lang="en">
                          {fmtMoney(inv.amountPaid, inv.currency)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 rounded-xl border border-gray-200 bg-white px-3 py-2">
                      <p className="text-[11px] text-gray-500">من ← إلى</p>
                      <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-gray-800">
                        {formatInvoiceRoute(inv)}
                      </p>
                      {inv.convertedFromQuote ? (
                        <p className="mt-1 text-[11px] text-gray-500">
                          من عرض:{" "}
                          <span className="font-mono text-[11px] text-brand-dark">
                            {inv.convertedFromQuote.quoteNumber}
                          </span>
                        </p>
                      ) : null}
                    </div>

                    <div className="mt-3 flex justify-start">
                      <DashboardActionsMenu
                        items={[
                          {
                            id: "preview",
                            label: "معاينة",
                            icon: <Eye className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />,
                            onClick: () => previewInvoicePdf(inv.id, inv.status === InvoiceStatus.PAID),
                            disabled: rowDisabled,
                          },
                          {
                            id: "edit-body",
                            label: "تعديل",
                            icon: (
                              <Pencil
                                className={`${invoiceActionIcon}${isConfirmedInvoiceBodyEdit(inv) ? " text-red-600" : ""}`}
                                strokeWidth={2.25}
                                aria-hidden
                              />
                            ),
                            onClick: () => requestInvoiceFullEdit(inv),
                            disabled: archived || rowDisabled || !canInvoiceBodyEdit(inv),
                            danger: isConfirmedInvoiceBodyEdit(inv),
                          },
                          {
                            id: "edit-settlement",
                            label: "تحديث",
                            icon: <RefreshCw className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />,
                            onClick: () => openEdit(inv),
                            disabled: archived || rowDisabled,
                          },
                          {
                            id: "add-payment",
                            label: "سند قبض",
                            icon: (
                              <FileText
                                className={invoiceActionIcon}
                                strokeWidth={2.25}
                                aria-hidden
                              />
                            ),
                            onClick: () => setPaymentReceiptTarget(inv),
                            disabled: archived || rowDisabled,
                          },
                          {
                            id: "partial-claim",
                            label: "تجزيئ الفاتورة / مطالبة جزء من فاتورة",
                            icon: <Split className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />,
                            onClick: () => setPartialClaimTarget(inv),
                            disabled: archived || rowDisabled || !canPartialClaim(inv),
                          },
                          {
                            id: "attachments",
                            label: "مستندات مرافقة",
                            icon: <Paperclip className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />,
                            onClick: () => void openAttachmentsModal(inv),
                            disabled: rowDisabled,
                          },
                          {
                            id: "mail",
                            label: "إرسال",
                            icon: busySend ? (
                              <Loader2 className={`${invoiceActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                            ) : (
                              <Mail className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />
                            ),
                            onClick: () => void requestSendInvoice(inv),
                            disabled: rowDisabled,
                          },
                          {
                            id: "whatsapp",
                            label: "إرسال عبر واتساب",
                            icon: (
                              <MessageCircle
                                className={`${invoiceActionIcon} text-emerald-600`}
                                strokeWidth={2.25}
                                aria-hidden
                              />
                            ),
                            onClick: () => requestWhatsApp(inv),
                            disabled: rowDisabled,
                          },
                          ...(((inv as unknown as { docType?: string }).docType ?? "STANDARD") === "SHIPPING"
                            ? [
                                {
                                  id: "wa-sender",
                                  label: "إرسال مستند المرسل",
                                  icon: (
                                    <MessageCircle
                                      className={`${invoiceActionIcon} text-emerald-600`}
                                      strokeWidth={2.25}
                                      aria-hidden
                                    />
                                  ),
                                  onClick: () => requestReceiptWhatsApp(inv, "sender"),
                                  disabled: rowDisabled,
                                },
                                {
                                  id: "wa-receiver",
                                  label: "إرسال مستند المستلم",
                                  icon: (
                                    <MessageCircle
                                      className={`${invoiceActionIcon} text-emerald-600`}
                                      strokeWidth={2.25}
                                      aria-hidden
                                    />
                                  ),
                                  onClick: () => requestReceiptWhatsApp(inv, "receiver"),
                                  disabled: rowDisabled,
                                },
                              ]
                            : []),
                          {
                            id: "pdf",
                            label: "تحميل PDF",
                            icon: busyDl ? (
                              <Loader2 className={`${invoiceActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                            ) : (
                              <FileDown className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />
                            ),
                            onClick: () => void requestDownloadPdf(inv),
                            disabled: rowDisabled,
                          },
                          {
                            id: "purchase-order-pdf",
                            label: "تحميل طلب شراء",
                            icon: busyPo ? (
                              <Loader2 className={`${invoiceActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                            ) : (
                              <FileDown className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />
                            ),
                            onClick: () => void requestDownloadPurchaseOrder(inv),
                            disabled: rowDisabled,
                          },
                          ...(canCreateAdjustmentNote(inv)
                            ? [
                                {
                                  id: "credit-note",
                                  label: "إشعار دائن (خصم)",
                                  icon: (
                                    <TrendingDown
                                      className={`${invoiceActionIcon} text-emerald-700`}
                                      strokeWidth={2.25}
                                      aria-hidden
                                    />
                                  ),
                                  onClick: () => openAdjustmentModal("credit", inv),
                                  disabled: rowDisabled,
                                },
                                {
                                  id: "debit-note",
                                  label: "إشعار مدين (رفع)",
                                  icon: (
                                    <TrendingUp
                                      className={`${invoiceActionIcon} text-amber-700`}
                                      strokeWidth={2.25}
                                      aria-hidden
                                    />
                                  ),
                                  onClick: () => openAdjustmentModal("debit", inv),
                                  disabled: rowDisabled,
                                },
                              ]
                            : []),
                          {
                            id: "archive",
                            label: archived ? "استعادة من الأرشيف" : "أرشفة",
                            icon: busyArch ? (
                              <Loader2 className={`${invoiceActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                            ) : (
                              <Archive className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />
                            ),
                            onClick: () => void handleArchive(inv),
                            disabled: paid || rowDisabled,
                          },
                          {
                            id: "delete",
                            label: "حذف",
                            icon: busyDel ? (
                              <Loader2 className={`${invoiceActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                            ) : (
                              <Trash2
                                className={`${invoiceActionIcon}${isConfirmedInvoiceDelete(inv) ? " text-red-600" : ""}`}
                                strokeWidth={2.25}
                                aria-hidden
                              />
                            ),
                            onClick: () => requestDeleteInvoice(inv),
                            disabled: rowDisabled || !canInvoiceDelete(inv),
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

      <div
        className="mt-6 hidden w-full min-w-0 overflow-x-hidden rounded-xl border border-gray-200 bg-white shadow-sm md:block"
        aria-busy={scopeListLoading}
      >
        <table className="w-full min-w-0 table-fixed divide-y divide-gray-200 text-sm [&_th]:break-words [&_td]:break-words">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">رقم الفاتورة</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">عرض السعر</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">تاريخ الإصدار</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الاستحقاق</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">العميل</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">من ← إلى</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الإجمالي</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">المدفوع</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الحالة</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الإجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filteredInvoices.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-gray-500">
                  لا توجد فواتير في هذا العرض. استخدم «تحويل إلى فاتورة» من عروض الأسعار، أو «إضافة فاتورة»، أو غيّر التصفية.
                </td>
              </tr>
            ) : (
              filteredInvoices.map((inv) => {
                const busySend = rowBusy?.id === inv.id && rowBusy?.kind === "send";
                const busyDl = rowBusy?.id === inv.id && rowBusy?.kind === "download";
                const busyPo = rowBusy?.id === inv.id && rowBusy?.kind === "downloadPo";
                const busyArch = rowBusy?.id === inv.id && rowBusy?.kind === "archive";
                const busyDel = rowBusy?.id === inv.id && rowBusy?.kind === "delete";
                const rowDisabled = busySend || busyDl || busyPo || busyArch || busyDel;
                const archived = inv.status === InvoiceStatus.CANCELLED;
                const paid = inv.status === InvoiceStatus.PAID;
                return (
                  <tr key={inv.id} className="hover:bg-gray-50/80">
                    <td className="px-4 py-3 font-medium text-brand-dark">
                      <div>{inv.invoiceNumber}</div>
                      {docTypeLabelAr((inv as unknown as { docType?: string }).docType) ? (
                        <span
                          className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${docTypeBadgeClass((inv as unknown as { docType?: string }).docType)}`}
                        >
                          {docTypeLabelAr((inv as unknown as { docType?: string }).docType)}
                        </span>
                      ) : null}
                      {inv._count?.attachments ? (
                        <div className="mt-0.5 text-[11px] font-normal text-gray-500">
                          مرفقات: {inv._count.attachments}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {inv.convertedFromQuote ? (
                        <span className="font-mono text-xs text-brand-dark">{inv.convertedFromQuote.quoteNumber}</span>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-gray-600">{formatDate(inv.issueDate)}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-gray-600">{formatDate(inv.dueDate)}</td>
                    <td className="px-4 py-3 text-gray-900">
                      <div className="font-medium">{inv.client.name}</div>
                      {inv.client.company?.trim() ? (
                        <div className="mt-0.5 text-xs text-gray-500">{inv.client.company}</div>
                      ) : null}
                    </td>
                    <td className="max-w-[14rem] px-4 py-3 text-xs leading-snug text-gray-700">
                      {formatInvoiceRoute(inv)}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-gray-900">{fmtMoney(inv.total, inv.currency)}</td>
                    <td className="px-4 py-3 tabular-nums text-gray-800">{fmtMoney(inv.amountPaid, inv.currency)}</td>
                    <td className="px-4 py-3">
                      <InvoiceOutcomeStatusCell inv={inv} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-start">
                        <DashboardActionsMenu
                          items={[
                            {
                              id: "preview",
                              label: "معاينة",
                              icon: <Eye className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />,
                              onClick: () => previewInvoicePdf(inv.id, inv.status === InvoiceStatus.PAID),
                              disabled: rowDisabled,
                            },
                            {
                              id: "edit-body",
                              label: "تعديل",
                              icon: (
                                <Pencil
                                  className={`${invoiceActionIcon}${isConfirmedInvoiceBodyEdit(inv) ? " text-red-600" : ""}`}
                                  strokeWidth={2.25}
                                  aria-hidden
                                />
                              ),
                              onClick: () => requestInvoiceFullEdit(inv),
                              disabled: archived || rowDisabled || !canInvoiceBodyEdit(inv),
                              danger: isConfirmedInvoiceBodyEdit(inv),
                            },
                            {
                              id: "edit-settlement",
                              label: "تحديث",
                              icon: <RefreshCw className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />,
                              onClick: () => openEdit(inv),
                              disabled: archived || rowDisabled,
                            },
                            {
                              id: "add-payment",
                              label: "سند قبض",
                              icon: (
                                <FileText
                                  className={invoiceActionIcon}
                                  strokeWidth={2.25}
                                  aria-hidden
                                />
                              ),
                              onClick: () => setPaymentReceiptTarget(inv),
                              disabled: archived || rowDisabled,
                            },
                            {
                              id: "partial-claim",
                              label: "تجزيئ الفاتورة / مطالبة جزء من فاتورة",
                              icon: <Split className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />,
                              onClick: () => setPartialClaimTarget(inv),
                              disabled: archived || rowDisabled || !canPartialClaim(inv),
                            },
                            {
                              id: "attachments",
                              label: "مستندات مرافقة",
                              icon: <Paperclip className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />,
                              onClick: () => void openAttachmentsModal(inv),
                              disabled: rowDisabled,
                            },
                            {
                              id: "mail",
                              label: "إرسال",
                              icon: busySend ? (
                                <Loader2 className={`${invoiceActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                              ) : (
                                <Mail className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />
                              ),
                              onClick: () => void requestSendInvoice(inv),
                              disabled: rowDisabled,
                            },
                            {
                              id: "whatsapp",
                              label: "إرسال عبر واتساب",
                              icon: (
                                <MessageCircle
                                  className={`${invoiceActionIcon} text-emerald-600`}
                                  strokeWidth={2.25}
                                  aria-hidden
                                />
                              ),
                              onClick: () => requestWhatsApp(inv),
                              disabled: rowDisabled,
                            },
                            ...(((inv as unknown as { docType?: string }).docType ?? "STANDARD") === "SHIPPING"
                              ? [
                                  {
                                    id: "wa-sender",
                                    label: "إرسال مستند المرسل",
                                    icon: (
                                      <MessageCircle
                                        className={`${invoiceActionIcon} text-emerald-600`}
                                        strokeWidth={2.25}
                                        aria-hidden
                                      />
                                    ),
                                    onClick: () => requestReceiptWhatsApp(inv, "sender"),
                                    disabled: rowDisabled,
                                  },
                                  {
                                    id: "wa-receiver",
                                    label: "إرسال مستند المستلم",
                                    icon: (
                                      <MessageCircle
                                        className={`${invoiceActionIcon} text-emerald-600`}
                                        strokeWidth={2.25}
                                        aria-hidden
                                      />
                                    ),
                                    onClick: () => requestReceiptWhatsApp(inv, "receiver"),
                                    disabled: rowDisabled,
                                  },
                                ]
                              : []),
                            {
                              id: "pdf",
                              label: "تحميل PDF",
                              icon: busyDl ? (
                                <Loader2 className={`${invoiceActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                              ) : (
                                <FileDown className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />
                              ),
                              onClick: () => void requestDownloadPdf(inv),
                              disabled: rowDisabled,
                            },
                            {
                              id: "purchase-order-pdf",
                              label: "تحميل طلب شراء",
                              icon: busyPo ? (
                                <Loader2 className={`${invoiceActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                              ) : (
                                <FileDown className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />
                              ),
                              onClick: () => void requestDownloadPurchaseOrder(inv),
                              disabled: rowDisabled,
                            },
                            ...(canCreateAdjustmentNote(inv)
                              ? [
                                  {
                                    id: "credit-note",
                                    label: "إشعار دائن (خصم)",
                                    icon: (
                                      <TrendingDown
                                        className={`${invoiceActionIcon} text-emerald-700`}
                                        strokeWidth={2.25}
                                        aria-hidden
                                      />
                                    ),
                                    onClick: () => openAdjustmentModal("credit", inv),
                                    disabled: rowDisabled,
                                  },
                                  {
                                    id: "debit-note",
                                    label: "إشعار مدين (رفع)",
                                    icon: (
                                      <TrendingUp
                                        className={`${invoiceActionIcon} text-amber-700`}
                                        strokeWidth={2.25}
                                        aria-hidden
                                      />
                                    ),
                                    onClick: () => openAdjustmentModal("debit", inv),
                                    disabled: rowDisabled,
                                  },
                                ]
                              : []),
                            {
                              id: "archive",
                              label: archived ? "استعادة من الأرشيف" : "أرشفة",
                              icon: busyArch ? (
                                <Loader2 className={`${invoiceActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                              ) : (
                                <Archive className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />
                              ),
                              onClick: () => void handleArchive(inv),
                              disabled: paid || rowDisabled,
                            },
                            {
                              id: "delete",
                              label: "حذف",
                              icon: busyDel ? (
                                <Loader2 className={`${invoiceActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                              ) : (
                                <Trash2
                                  className={`${invoiceActionIcon}${isConfirmedInvoiceDelete(inv) ? " text-red-600" : ""}`}
                                  strokeWidth={2.25}
                                  aria-hidden
                                />
                              ),
                              onClick: () => requestDeleteInvoice(inv),
                              disabled: rowDisabled || !canInvoiceDelete(inv),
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

      {adjustmentModal && portalTarget
        ? createPortal(
            <div
              className="fixed inset-0"
              style={{ zIndex: 2147483647 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="adjustment-note-title"
              dir="rtl"
              lang="ar"
            >
              <button
                type="button"
                className="absolute inset-0 cursor-default bg-slate-900/55 backdrop-blur-[2px]"
                aria-label="إغلاق"
                onClick={() => closeAdjustmentModal()}
              />
              <div className="fixed inset-0 z-10 overflow-y-auto overflow-x-hidden">
                <div className="flex min-h-[100dvh] justify-center px-4 py-6 sm:items-center sm:px-8 sm:py-10">
                  <div
                    className="relative my-auto w-full max-w-3xl rounded-2xl border border-gray-200 bg-white shadow-2xl"
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
                      <div>
                        <h2 id="adjustment-note-title" className="text-lg font-bold text-brand-dark">
                          {adjustmentModal.kind === "credit" ? "إشعار دائن (خصم)" : "إشعار مدين (رفع)"}
                        </h2>
                        <p className="mt-0.5 text-sm text-gray-600">
                          للفاتورة{" "}
                          <span className="font-mono font-semibold text-brand-dark">
                            {adjustmentModal.invoice.invoiceNumber}
                          </span>{" "}
                          — {adjustmentModal.invoice.client.name}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => closeAdjustmentModal()}
                        className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                        aria-label="إغلاق"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                    <div className="max-h-[min(80dvh,42rem)] space-y-4 overflow-y-auto px-6 py-5">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-800">سبب الإشعار</label>
                        <textarea
                          value={adjustmentReason}
                          onChange={(e) => setAdjustmentReason(e.target.value)}
                          rows={3}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
                          placeholder="مثال: خصم بسبب إرجاع جزئي، أو زيادة رسوم إضافية…"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-800">تاريخ الإصدار</label>
                        <input
                          type="date"
                          value={adjustmentIssueDate}
                          onChange={(e) => setAdjustmentIssueDate(e.target.value)}
                          className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-english"
                          dir="ltr"
                        />
                      </div>
                      <div className="overflow-x-auto rounded-xl border border-gray-200">
                        <table className="min-w-full divide-y divide-gray-100 text-xs">
                          <thead className="bg-gray-50">
                            <tr>
                              <th className="px-2 py-2 text-start font-semibold text-gray-700">✓</th>
                              <th className="px-2 py-2 text-start font-semibold text-gray-700">الوصف</th>
                              <th className="px-2 py-2 text-start font-semibold text-gray-700">كمية</th>
                              <th className="px-2 py-2 text-start font-semibold text-gray-700">سعر</th>
                              <th className="px-2 py-2 text-start font-semibold text-gray-700">خصم</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {adjustmentLines.map((line, idx) => (
                              <tr key={line.key} className="hover:bg-gray-50/80">
                                <td className="px-2 py-2 align-top">
                                  <input
                                    type="checkbox"
                                    checked={line.selected}
                                    onChange={(e) =>
                                      setAdjustmentLines((prev) =>
                                        prev.map((l, i) =>
                                          i === idx ? { ...l, selected: e.target.checked } : l,
                                        ),
                                      )
                                    }
                                    className="size-4 rounded border-gray-300"
                                  />
                                </td>
                                <td className="max-w-[12rem] px-2 py-2 align-top text-gray-900">
                                  <textarea
                                    value={line.description}
                                    onChange={(e) =>
                                      setAdjustmentLines((prev) =>
                                        prev.map((l, i) =>
                                          i === idx ? { ...l, description: e.target.value } : l,
                                        ),
                                      )
                                    }
                                    rows={2}
                                    className="w-full rounded border border-gray-200 px-2 py-1 text-xs"
                                  />
                                  {(line.hsCode || line.origin) && (
                                    <p className="mt-1 text-[10px] text-gray-500">
                                      HS {line.hsCode || "—"} · {line.origin || "—"}
                                    </p>
                                  )}
                                </td>
                                <td className="px-2 py-2 align-top">
                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    min={0}
                                    step="any"
                                    value={line.quantity}
                                    onChange={(e) =>
                                      setAdjustmentLines((prev) =>
                                        prev.map((l, i) =>
                                          i === idx ? { ...l, quantity: e.target.value } : l,
                                        ),
                                      )
                                    }
                                    className="w-20 rounded border border-gray-200 px-2 py-1 font-english text-xs"
                                    dir="ltr"
                                  />
                                </td>
                                <td className="px-2 py-2 align-top">
                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    min={0}
                                    step="any"
                                    value={line.unitPrice}
                                    onChange={(e) =>
                                      setAdjustmentLines((prev) =>
                                        prev.map((l, i) =>
                                          i === idx ? { ...l, unitPrice: e.target.value } : l,
                                        ),
                                      )
                                    }
                                    className="w-24 rounded border border-gray-200 px-2 py-1 font-english text-xs"
                                    dir="ltr"
                                  />
                                </td>
                                <td className="px-2 py-2 align-top">
                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    min={0}
                                    step="any"
                                    value={line.discount}
                                    onChange={(e) =>
                                      setAdjustmentLines((prev) =>
                                        prev.map((l, i) =>
                                          i === idx ? { ...l, discount: e.target.value } : l,
                                        ),
                                      )
                                    }
                                    className="w-24 rounded border border-gray-200 px-2 py-1 font-english text-xs"
                                    dir="ltr"
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="text-xs text-gray-500">
                        نسبة الضريبة المطبقة على الإشعار هي نفس نسبة الفاتورة الأصلية ({adjustmentModal.invoice.taxRate}
                        %).
                      </p>
                    </div>
                    <div className="flex flex-wrap justify-end gap-2 border-t border-gray-200 px-6 py-4">
                      <button
                        type="button"
                        onClick={() => closeAdjustmentModal()}
                        disabled={adjustmentSaving}
                        className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                      >
                        إلغاء
                      </button>
                      <button
                        type="button"
                        onClick={() => void submitAdjustmentNote()}
                        disabled={adjustmentSaving}
                        className="inline-flex items-center gap-2 rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-50"
                      >
                        {adjustmentSaving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                        {adjustmentSaving ? "جاري الحفظ…" : "إنشاء الإشعار"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>,
            portalTarget,
          )
        : null}

      {addOpen && portalTarget
        ? createPortal(
            <div
              className="fixed inset-0"
              style={{ zIndex: 2147483647 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="add-invoice-title"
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
                      <h2 id="add-invoice-title" className="text-lg font-bold text-brand-dark">
                        {editingInvoiceId && editingInvoiceNumber
                          ? `تعديل فاتورة ${editingInvoiceNumber}`
                          : docType === "STORAGE"
                            ? "إضافة فاتورة تخزين"
                            : docType === "SHIPPING"
                              ? "إضافة فاتورة شحن"
                              : "إضافة فاتورة"}
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          setAddSaveConfirmOpen(false);
                          setEditingInvoiceId(null);
                          setEditingInvoiceNumber(null);
                          setAddOpen(false);
                        }}
                        className="rounded-lg p-2 text-gray-500 transition-colors hover:bg-gray-100"
                        aria-label="إغلاق"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>

                    <form onSubmit={(e) => void handleAddSubmit(e)} className="flex min-h-0 flex-1 flex-col">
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
                                فاتورة (افتراضي)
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
                                فاتورة تخزين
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
                                فاتورة شحن
                              </button>
                            </div>
                            <p className="mt-2 text-xs text-gray-500">
                              التخزين: إدخال فترة من/إلى يدوياً. الشحن: المُرسل = العميل (هاتفه يُستنسخ تلقائياً، كل الحقول قابلة للتعديل).
                            </p>
                          </div>
                          <div className="sm:col-span-2">
                            <p className="text-sm font-semibold text-brand-dark">نوع الفاتورة</p>
                            <div className="mt-2 grid gap-2 sm:grid-cols-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setIsInternational(false);
                                  setRouteEnabled(false);
                                  setAddInternationalWeight("");
                                }}
                                className={`rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
                                  !isInternational
                                    ? "border-brand-light bg-brand-light/10 text-brand-dark"
                                    : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                                }`}
                              >
                                محلية
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setIsInternational(true);
                                  setRouteEnabled(true);
                                  setTaxRate("0");
                                }}
                                className={`rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
                                  isInternational
                                    ? "border-brand-light bg-brand-light/10 text-brand-dark"
                                    : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                                }`}
                              >
                                دولية
                              </button>
                            </div>
                            <p className="mt-2 text-xs text-gray-500">
                              الدولية: تتطلب HS Code وأصل البضاعة لكل بند، وتُظهر مسار الشحن. المحلية: بدون HS/Origin، والمسار اختياري.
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
                              type="number"
                              inputMode="decimal"
                              min={0}
                              max={100}
                              step="any"
                              value={taxRate}
                              onChange={(e) => setTaxRate(e.target.value)}
                              placeholder="مثال: 15"
                              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                              dir="ltr"
                              lang="en"
                            />
                          </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">تاريخ الفاتورة</label>
                        <input
                          type="date"
                          value={issueDate}
                          onChange={(e) => setIssueDate(e.target.value)}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                        />
                      </div>
                          <div className="sm:col-span-2">
                            <ClientSearchCombobox
                              id="invoice-client"
                              clients={clients}
                              value={clientId}
                              onChange={setClientId}
                              generalClientId={generalClientId}
                              required
                              onAddClient={() => {
                                setQuickAddName("");
                                setQuickAddContact("");
                                setQuickAddOpen(true);
                              }}
                            />
                          </div>
                          {quickAddOpen ? (
                            <div className="sm:col-span-2 rounded-xl border border-gray-200 bg-gray-50/60 p-4">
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
                            <label className="mb-1 block text-sm font-medium text-gray-700">تاريخ الاستحقاق</label>
                            <input
                              type="date"
                              value={dueDate}
                              onChange={(e) => setDueDate(e.target.value)}
                              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">ملاحظات (اختياري)</label>
                            <textarea
                              value={notes}
                              onChange={(e) => setNotes(e.target.value)}
                              rows={2}
                              className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            />
                          </div>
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
                              اختر ما إذا كان العميل هو المُرسل أو المستلم. افتراضياً العميل = المستلم.
                            </p>
                            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                              <div>
                                <label className="mb-1 block text-sm font-medium text-gray-700">العميل هو</label>
                                <select
                                  value={shippingClientRole}
                                  onChange={(e) => {
                                    const v = e.target.value === "SENDER" ? "SENDER" : "RECEIVER";
                                    setShippingClientRole(v);
                                    setSenderPhoneTouched(false);
                                    setReceiverTouched(false);
                                  }}
                                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                >
                                  <option value="RECEIVER">المستلم (افتراضي)</option>
                                  <option value="SENDER">المُرسل</option>
                                </select>
                              </div>
                              <div>
                                <label className="mb-1 block text-sm font-medium text-gray-700">
                                  {shippingClientRole === "SENDER" ? "المُرسل (العميل)" : "المستلم (العميل)"}
                                </label>
                                <input
                                  value={selectedClient?.company ? `${selectedClient.name} (${selectedClient.company})` : (selectedClient?.name ?? "—")}
                                  readOnly
                                  className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-gray-700"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-sm font-medium text-gray-700">
                                  {shippingClientRole === "SENDER" ? "هاتف المُرسل" : "هاتف المُرسل (غير العميل)"}
                                </label>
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
                                {shippingClientRole === "SENDER" ? (
                                  !selectedClientPhone ? (
                                    <p className="mt-1 text-xs text-amber-700">لا يوجد رقم تواصل محفوظ لهذا العميل.</p>
                                  ) : (
                                    <p className="mt-1 text-xs text-gray-500">تم استنساخ الرقم من ملف العميل — يمكنك تعديله.</p>
                                  )
                                ) : (
                                  <p className="mt-1 text-xs text-gray-500">أدخل رقم المُرسل يدوياً (العميل هنا هو المستلم).</p>
                                )}
                              </div>
                              <div>
                                <label className="mb-1 block text-sm font-medium text-gray-700">
                                  اسم المستلم{shippingClientRole === "RECEIVER" ? " (العميل)" : ""}
                                </label>
                                <input
                                  value={receiverName}
                                  onChange={(e) => {
                                    setReceiverTouched(true);
                                    setReceiverName(e.target.value);
                                  }}
                                  placeholder="اسم المستلم"
                                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                  required
                                  readOnly={shippingClientRole === "RECEIVER"}
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-sm font-medium text-gray-700">
                                  رقم تواصل المستلم{shippingClientRole === "RECEIVER" ? " (العميل)" : ""}
                                </label>
                                <input
                                  value={receiverPhone}
                                  onChange={(e) => {
                                    setReceiverTouched(true);
                                    setReceiverPhone(e.target.value);
                                  }}
                                  placeholder="+966…"
                                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                  dir="ltr"
                                  lang="en"
                                  readOnly={shippingClientRole === "RECEIVER" && Boolean(selectedClientPhone)}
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
                                    value={addFromCountry}
                                    onChange={(e) => setAddFromCountry(e.target.value)}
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
                                    value={addFromCity}
                                    onChange={(e) => setAddFromCity(e.target.value)}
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
                                    value={addToCountry}
                                    onChange={(e) => setAddToCountry(e.target.value)}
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
                                    value={addToCity}
                                    onChange={(e) => setAddToCity(e.target.value)}
                                    placeholder="مثال: الخبر"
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
                                      setAddFromCountry("");
                                      setAddFromCity("");
                                      setAddToCountry("");
                                      setAddToCity("");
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
                                        value={addFromCountry}
                                        onChange={(e) => setAddFromCountry(e.target.value)}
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
                                        value={addFromCity}
                                        onChange={(e) => setAddFromCity(e.target.value)}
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
                                        value={addToCountry}
                                        onChange={(e) => setAddToCountry(e.target.value)}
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
                                        value={addToCity}
                                        onChange={(e) => setAddToCity(e.target.value)}
                                        placeholder="مثال: الخبر"
                                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                      />
                                    </div>
                                  </div>
                                </div>
                              )
                            ) : (
                              <p className="mt-2 text-sm text-gray-600">المسار غير مطلوب للفاتورة المحلية.</p>
                            )}
                          </div>
                        )}

                        <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50/80 p-3">
                          <p className="text-sm font-medium text-gray-800">ملخص البنود</p>
                          <p className="mt-1 text-xs text-gray-600">
                            {!isSar ? (
                              <>
                                مجموع الكميات:{" "}
                                <span className="font-semibold tabular-nums">{formatNumber(sumQty)}</span>
                                {" — "}
                              </>
                            ) : null}
                            الإجمالي قبل الضريبة:{" "}
                            <span className="font-semibold tabular-nums">
                              {formatDecimal(grandLineTotal, 2)} {currency}
                            </span>
                            {computedTotalDiscount > 0 ? (
                              <>
                                {" — "}
                                إجمالي الخصم:{" "}
                                <span className="font-semibold tabular-nums">
                                  {formatDecimal(computedTotalDiscount, 2)} {currency}
                                </span>
                              </>
                            ) : null}
                            {" — "}
                            الضريبة:{" "}
                            <span className="font-semibold tabular-nums">
                              {formatDecimal(addModalTaxAmount, 2)} {currency}
                            </span>
                            {" — "}
                            الإجمالي شامل الضريبة:{" "}
                            <span className="font-semibold tabular-nums">
                              {formatDecimal(addModalGrandTotal, 2)} {currency}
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
                                <th className="w-14 px-1 py-2.5 text-center" aria-label="حذف" />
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
                                          prev.map((x) => {
                                            if (x.key !== line.key) return x;
                                            const nextDesc = v;
                                            const key = normDescKey(nextDesc);
                                            const lastHs = hsMemo.byDesc[key]?.lastHs;
                                            const shouldAutofill = isInternational && !x.hsCode.trim() && Boolean(lastHs);
                                            return shouldAutofill ? { ...x, description: nextDesc, hsCode: lastHs! } : { ...x, description: nextDesc };
                                          }),
                                        );
                                      }}
                                      onKeyDown={(e) =>
                                        onLineItemEnterKeyNavigate(e, idx, "description", lines.length, isInternational)
                                      }
                                      className="w-full min-w-0 rounded-md border border-gray-300 px-2 py-1.5 text-sm focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                      placeholder="وصف البند"
                                      list="invoice-hs-desc-list"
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
                                          list={`invoice-hs-code-${line.key}`}
                                        />
                                        <datalist id={`invoice-hs-code-${line.key}`}>
                                          {(hsMemo.byDesc[normDescKey(line.description)]?.hsCodes ?? hsAllCodeOptions).map((c) => (
                                            <option key={c} value={c} />
                                          ))}
                                        </datalist>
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
                                        setLines((prev) =>
                                          prev.map((x) => (x.key === line.key ? { ...x, unitPrice: v } : x)),
                                        );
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
                                        setLines((prev) =>
                                          prev.map((x) => (x.key === line.key ? { ...x, quantity: v } : x)),
                                        );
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
                                        setLines((prev) =>
                                          prev.map((x) => (x.key === line.key ? { ...x, discount: v } : x)),
                                        );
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
                                  <td colSpan={9} className="px-3 py-3">
                                    <div className="flex flex-wrap items-center justify-between gap-4 text-sm text-gray-900">
                                      <span className="font-semibold">
                                        مجموع الكميات:{" "}
                                        <span className="tabular-nums font-bold" dir="ltr" lang="en">
                                          {formatNumber(sumQty)}
                                        </span>
                                      </span>
                                      <span className="flex flex-wrap items-center gap-2">
                                        <label
                                          htmlFor="invoice-add-total-weight-kg"
                                          className="font-semibold whitespace-nowrap"
                                        >
                                          الوزن الإجمالي (كجم)
                                        </label>
                                        <input
                                          id="invoice-add-total-weight-kg"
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
                          <datalist id="invoice-hs-desc-list">
                            {hsDescriptionOptions.map((d) => (
                              <option key={d} value={d} />
                            ))}
                          </datalist>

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
                                          prev.map((x) => {
                                            if (x.key !== line.key) return x;
                                            const nextDesc = v;
                                            const key = normDescKey(nextDesc);
                                            const lastHs = hsMemo.byDesc[key]?.lastHs;
                                            const shouldAutofill = isInternational && !x.hsCode.trim() && Boolean(lastHs);
                                            return shouldAutofill ? { ...x, description: nextDesc, hsCode: lastHs! } : { ...x, description: nextDesc };
                                          }),
                                        );
                                      }}
                                      placeholder="وصف البند"
                                      className="w-full min-w-0 rounded-md border border-gray-300 px-2 py-1.5 text-sm focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                      list="invoice-hs-desc-list"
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
                                        list={`invoice-hs-code-${line.key}`}
                                      />
                                      <datalist id={`invoice-hs-code-${line.key}`}>
                                        {(hsMemo.byDesc[normDescKey(line.description)]?.hsCodes ?? hsAllCodeOptions).map((c) => (
                                          <option key={c} value={c} />
                                        ))}
                                      </datalist>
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

                        {isInternational ? (
                          <div className="rounded-lg border border-gray-200 bg-gray-50/60 p-4">
                            <label className="mb-1 block text-sm font-medium text-gray-700">
                              الوزن الإجمالي ({internationalWeightUnit})
                              {internationalWeightRequired ? <span className="text-red-500"> *</span> : null}
                            </label>
                            <input
                              type="number"
                              inputMode="decimal"
                              min={0}
                              step="any"
                              value={addInternationalWeight}
                              onChange={(e) => setAddInternationalWeight(e.target.value)}
                              placeholder="مثال: 1250.5"
                              required={internationalWeightRequired}
                              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                              dir="ltr"
                              lang="en"
                            />
                          </div>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => setLines((prev) => [...prev, newLine()])}
                          className="text-sm font-medium text-brand-light hover:underline"
                        >
                          + إضافة بند
                        </button>

                      </div>

                      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-gray-200 bg-white px-5 py-4">
                        <label className="inline-flex items-center gap-2 text-sm font-medium text-gray-700">
                          <input
                            type="checkbox"
                            checked={discountVatAsDiscount}
                            onChange={(e) => setDiscountVatAsDiscount(e.target.checked)}
                            className="size-4 rounded border-gray-300 text-brand-light focus:ring-brand-light/30"
                          />
                          خصم قيمة الضريبة من الإجمالي
                        </label>
                        <div className="flex flex-wrap justify-end gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setAddSaveConfirmOpen(false);
                            setEditingInvoiceId(null);
                            setEditingInvoiceNumber(null);
                            setAddOpen(false);
                          }}
                          className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                        >
                          إلغاء
                        </button>
                        <button
                          type="submit"
                          disabled={addSaving}
                          className="rounded-lg bg-brand-light px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                        >
                          {addSaving ? "جاري الحفظ…" : editingInvoiceId ? "حفظ التعديلات" : "حفظ"}
                        </button>
                        </div>
                      </div>
                    </form>
                    {addSaveConfirmOpen ? (
                      <div
                        className="absolute inset-0 z-[300] flex items-center justify-center rounded-2xl bg-slate-900/55 px-4 py-6"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="invoice-save-confirm-title"
                      >
                        <div
                          className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl"
                          onMouseDown={(e) => e.stopPropagation()}
                        >
                          <h3 id="invoice-save-confirm-title" className="text-lg font-semibold text-brand-dark">
                            تأكيد الحفظ
                          </h3>
                          <p className="mt-3 text-sm text-gray-700">هل أنت متأكد من بيانات الفاتورة؟</p>
                          <div className="mt-6 flex flex-wrap justify-end gap-2">
                            <button
                              type="button"
                              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                              onClick={() => setAddSaveConfirmOpen(false)}
                            >
                              إلغاء
                            </button>
                            <button
                              type="button"
                              disabled={addSaving}
                              className="rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                              onClick={() => void executeAddInvoiceSave()}
                            >
                              {addSaving ? "جاري الحفظ…" : "تأكيد الحفظ"}
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>,
            portalTarget,
          )
        : null}

      {editTarget && portalTarget
        ? createPortal(
            <div
              className="fixed inset-0"
              style={{ zIndex: 2147483647 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-invoice-title"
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
                <div className="flex min-h-[100dvh] justify-center px-4 py-6 sm:items-center sm:px-8 sm:py-10">
                  <div
                    className="relative my-auto w-full max-w-lg shrink-0 rounded-2xl border border-gray-200/80 bg-white shadow-2xl ring-1 ring-white/60 sm:my-4"
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between border-b border-gray-200 px-6 py-5">
                      <div>
                        <h2 id="edit-invoice-title" className="text-lg font-bold text-brand-dark">
                          تحديث الفاتورة
                        </h2>
                        <p className="mt-0.5 text-sm text-gray-600">{editTarget.invoiceNumber}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditTarget(null)}
                        className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                        aria-label="إغلاق"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                    <form onSubmit={(e) => void handleEditSave(e)} className="flex flex-col">
                      <div className="max-h-[min(70vh,32rem)] space-y-4 overflow-y-auto px-6 py-5">
                        <div
                          className="rounded-lg border border-stone-200 bg-stone-50/90 px-3 py-2.5 text-sm text-stone-800"
                          dir="ltr"
                          lang="en"
                        >
                          <div className="flex flex-wrap justify-between gap-2 tabular-nums">
                            <span>الإجمالي</span>
                            <span className="font-medium">
                              {fmtMoney(editTarget.total, editTarget.currency)}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap justify-between gap-2 tabular-nums">
                            <span>المدفوع</span>
                            <span className="flex items-center gap-2">
                              <span className="font-medium">{fmtMoney(editTarget.amountPaid, editTarget.currency)}</span>
                              <button
                                type="button"
                                onClick={() => setEditPaidMode((v) => !v)}
                                disabled={editTarget.status === InvoiceStatus.PAID || editCancelInvoice}
                                className="rounded-md border border-stone-200 bg-white px-2 py-0.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                {editPaidMode ? "إلغاء" : "تعديل"}
                              </button>
                            </span>
                          </div>
                          {editPaidMode ? (
                            <div className="mt-2 flex flex-wrap items-end justify-between gap-2">
                              <label className="text-xs font-medium text-stone-700">تعديل المدفوع</label>
                              <input
                                type="number"
                                inputMode="decimal"
                                min={0}
                                step="any"
                                value={editPaidValue}
                                onChange={(e) => setEditPaidValue(e.target.value)}
                                className="w-40 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                dir="ltr"
                                lang="en"
                              />
                            </div>
                          ) : null}
                          <div className="mt-1 flex flex-wrap justify-between gap-2 border-t border-stone-200/80 pt-1.5 tabular-nums">
                            <span>المتبقي</span>
                            <span className="font-semibold text-brand-dark">
                              {fmtMoney(
                                Math.max(0, editTarget.total - editTarget.amountPaid),
                                editTarget.currency,
                              )}
                            </span>
                          </div>
                        </div>
                        <div>
                          <label className="mb-1 block text-sm font-medium text-gray-700">تاريخ الاستحقاق</label>
                          <input
                            type="date"
                            value={editDue}
                            onChange={(e) => setEditDue(e.target.value)}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-sm font-medium text-gray-700">ملاحظات</label>
                          <textarea
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            rows={3}
                            className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-sm font-medium text-gray-700">
                            تسجيل دفعة الآن (اختياري)
                          </label>
                          <p className="mb-1.5 text-xs text-gray-500">
                            يمكن دفع جزء من المبلغ فقط؛ لا يلزم تسديد 100٪ دفعة واحدة. زر «تعيين كمدفوعة»
                            يملأ حقل الدفعة بمبلغ المتبقي فقط (مثلاً إن كانت مدفوعة 50٪ يُكمّل الـ 50٪ المتبقي).
                          </p>
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
                            <input
                              type="number"
                              inputMode="decimal"
                              min={0}
                              max={
                                editTarget.status === InvoiceStatus.PAID || editCancelInvoice
                                  ? undefined
                                  : Math.max(0, editTarget.total - editTarget.amountPaid)
                              }
                              step="any"
                              value={editPaymentAmount}
                              onChange={(e) => setEditPaymentAmount(e.target.value)}
                              disabled={
                                editTarget.status === InvoiceStatus.PAID ||
                                editCancelInvoice ||
                                editPaidMode
                              }
                              placeholder={`0 — ${editTarget.currency}`}
                              className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30 disabled:bg-gray-100 disabled:text-gray-500"
                              dir="ltr"
                              lang="en"
                            />
                            <button
                              type="button"
                              onClick={fillEditPaymentToRemaining}
                              disabled={
                                editTarget.status === InvoiceStatus.PAID ||
                                editCancelInvoice ||
                                editPaidMode ||
                                Math.max(0, editTarget.total - editTarget.amountPaid) <= 1e-4
                              }
                              className="inline-flex shrink-0 items-center justify-center rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              تعيين كمدفوعة
                            </button>
                          </div>
                          {editTarget.status === InvoiceStatus.PAID ? (
                            <p className="mt-1 text-xs text-gray-500">الفاتورة مسددة بالكامل.</p>
                          ) : editPaidMode ? (
                            <p className="mt-1 text-xs text-amber-700">
                              ألغِ «تعديل المدفوع» أولاً لاستخدام تعيين كمدفوعة أو حقل الدفعة.
                            </p>
                          ) : null}
                        </div>
                        <div className="space-y-2">
                          <div>
                            <p className="text-sm font-medium text-gray-800">خطة الأقساط (اختياري)</p>
                            <p className="text-xs text-gray-500">
                              جدولة دفعات حسب الشهور أو أي تواريخ؛ المبالغ يمكن أن تختلف بين كل دفعة.
                            </p>
                          </div>
                          {editInstallments.map((row) => (
                            <div
                              key={row.key}
                              className="flex flex-col gap-2 rounded-lg border border-gray-200 bg-gray-50/80 p-3 sm:flex-row sm:items-end"
                            >
                              <div className="min-w-0 flex-1">
                                <label className="mb-1 block text-xs font-medium text-gray-600">
                                  تاريخ الاستحقاق
                                </label>
                                <input
                                  type="date"
                                  value={row.dueDate}
                                  onChange={(e) =>
                                    setEditInstallments((prev) =>
                                      prev.map((x) =>
                                        x.key === row.key ? { ...x, dueDate: e.target.value } : x,
                                      ),
                                    )
                                  }
                                  className="w-full rounded-md border border-gray-300 px-2 py-2 text-sm text-gray-900"
                                />
                              </div>
                              <div className="w-full min-w-0 flex-1 sm:max-w-[9rem]">
                                <label className="mb-1 block text-xs font-medium text-gray-600">المبلغ</label>
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  min={0}
                                  step="any"
                                  value={row.amount}
                                  onChange={(e) =>
                                    setEditInstallments((prev) =>
                                      prev.map((x) =>
                                        x.key === row.key ? { ...x, amount: e.target.value } : x,
                                      ),
                                    )
                                  }
                                  placeholder="0"
                                  className="w-full rounded-md border border-gray-300 px-2 py-2 text-sm tabular-nums text-gray-900"
                                  dir="ltr"
                                  lang="en"
                                />
                              </div>
                              <button
                                type="button"
                                className="shrink-0 text-xs font-medium text-red-600 hover:underline sm:pb-2"
                                onClick={() =>
                                  setEditInstallments((prev) => prev.filter((x) => x.key !== row.key))
                                }
                              >
                                حذف
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => setEditInstallments((prev) => [...prev, newInstallmentRow()])}
                            className="text-sm font-medium text-brand-light hover:underline"
                          >
                            + إضافة قسط
                          </button>
                        </div>
                        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-amber-200/90 bg-amber-50/80 px-3 py-3">
                          <input
                            type="checkbox"
                            checked={editCancelInvoice}
                            disabled={editTarget.status === InvoiceStatus.PAID}
                            onChange={(e) => setEditCancelInvoice(e.target.checked)}
                            className="mt-1 size-4 rounded border-gray-300 text-amber-700 focus:ring-amber-500"
                          />
                          <span className="text-sm text-amber-950">
                            إلغاء وأرشفة الفاتورة (مؤرشفة — لا تُحسب قيد التحصيل النشط)
                            {editTarget.status === InvoiceStatus.PAID ? (
                              <span className="mt-1 block text-xs text-gray-600">
                                غير متاح للفاتورة المدفوعة بالكامل.
                              </span>
                            ) : null}
                          </span>
                        </label>
                      </div>
                      <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-gray-200 px-6 py-5">
                        <button
                          type="button"
                          onClick={() => setEditTarget(null)}
                          className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                        >
                          إلغاء
                        </button>
                        <button
                          type="submit"
                          disabled={editSaving}
                          className="rounded-lg bg-brand-light px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                        >
                          {editSaving ? "جاري الحفظ…" : "حفظ"}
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

      {attachmentsInvoice && attachmentPortalTarget
        ? createPortal(
            <div
              className="fixed inset-0 z-[2147483646] flex items-center justify-center p-4"
              style={{ zIndex: 2147483646 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="invoice-attachments-title"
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
                    <h3 id="invoice-attachments-title" className="text-lg font-semibold text-brand-dark">
                      مستندات مرافقة
                    </h3>
                    <p className="mt-1 font-mono text-sm text-gray-600" dir="ltr" lang="en">
                      {attachmentsInvoice.invoiceNumber}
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
                  صور أو PDF بسيطة مرافقة للفاتورة. الحد:{" "}
                  <strong>{Math.round(INVOICE_ATTACHMENT_MAX_BYTES / (1024 * 1024))} ميجابايت</strong> لكل ملف،
                  وإجمالي{" "}
                  <strong>{INVOICE_ATTACHMENT_MAX_PER_INVOICE}</strong> ملفات كحد أقصى. التخزين حالياً على
                  الخادم؛ يمكن لاحقاً ربط تخزين S3 دون تغيير واجهة الاستخدام.
                </p>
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
                      attachmentRows.length >= INVOICE_ATTACHMENT_MAX_PER_INVOICE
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
                    {attachmentRows.length} / {INVOICE_ATTACHMENT_MAX_PER_INVOICE}
                  </span>
                  {attachmentsInvoice && attachmentRows.length > 0 ? (
                    <a
                      href={`/api/invoices/${attachmentsInvoice.id}/attachments/download-all`}
                      className="inline-flex items-center rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                    >
                      تنزيل الكل
                    </a>
                  ) : null}
                </div>
                <div className="mt-5">
                  {attachmentsLoading ? (
                    <div className="flex justify-center py-10">
                      <Loader2 className="h-8 w-8 animate-spin text-brand-light" aria-hidden />
                    </div>
                  ) : attachmentRows.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-center text-sm text-gray-600">
                      لا توجد مرفقات بعد.
                    </p>
                  ) : (
                    <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
                      {attachmentRows.map((a) => (
                        <li
                          key={a.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-gray-900" title={a.originalName}>
                              {a.originalName}
                            </p>
                            <p className="text-[11px] text-gray-500">
                              {formatAttachmentSize(a.sizeBytes)} ·{" "}
                              {formatDate(typeof a.createdAt === "string" ? new Date(a.createdAt) : a.createdAt)}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <a
                              href={`/api/invoices/${attachmentsInvoice.id}/attachments/${a.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-medium text-brand-light hover:underline"
                            >
                              عرض
                            </a>
                            <a
                              href={`/api/invoices/${attachmentsInvoice.id}/attachments/${a.id}?download=1`}
                              className="text-xs font-medium text-gray-600 hover:underline"
                              download
                            >
                              تنزيل
                            </a>
                            <button
                              type="button"
                              onClick={() => void handleDeleteInvoiceAttachment(a.id)}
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
            attachmentPortalTarget,
          )
        : null}

      {confirmedEditWarning ? (
        <ConfirmedInvoiceEditWarningDialog
          open
          invoiceNumber={confirmedEditWarning.invoiceNumber}
          onCancel={() => setConfirmedEditWarning(null)}
          onContinue={() => {
            const inv = confirmedEditWarning;
            setConfirmedEditWarning(null);
            openInvoiceFullEdit(inv);
          }}
        />
      ) : null}

      {confirmedDeleteWarning ? (
        <ConfirmedInvoiceDeleteWarningDialog
          open
          invoiceNumber={confirmedDeleteWarning.invoiceNumber}
          busy={Boolean(rowBusy && rowBusy.id === confirmedDeleteWarning.id && rowBusy.kind === "delete")}
          showNoteSuggestions={canCreateAdjustmentNote(confirmedDeleteWarning)}
          onCancel={() => setConfirmedDeleteWarning(null)}
          onCreditNote={() => {
            const inv = confirmedDeleteWarning;
            setConfirmedDeleteWarning(null);
            openAdjustmentModal("credit", inv);
          }}
          onDebitNote={() => {
            const inv = confirmedDeleteWarning;
            setConfirmedDeleteWarning(null);
            openAdjustmentModal("debit", inv);
          }}
          onConfirmDelete={() => {
            const inv = confirmedDeleteWarning;
            setConfirmedDeleteWarning(null);
            void runDeleteInvoice(inv);
          }}
        />
      ) : null}

      {unpaidPdfDialog ? (
        <InvoiceUnpaidPdfDialog
          open
          invoiceNumber={unpaidPdfDialog.invoiceNumber}
          isDraft={unpaidPdfDialog.status === InvoiceStatus.DRAFT}
          confirmBusy={Boolean(
            rowBusy && rowBusy.id === unpaidPdfDialog.id && rowBusy.kind === "download",
          )}
          onCancel={() => {
            if (rowBusy?.id === unpaidPdfDialog.id && rowBusy.kind === "download") return;
            setUnpaidPdfDialog(null);
          }}
          onPreviewDraft={() => {
            const inv = unpaidPdfDialog;
            setUnpaidPdfDialog(null);
            previewInvoicePdf(inv.id, false);
          }}
          onConfirmAndDownload={() => void confirmUnpaidInvoicePdfDownload(unpaidPdfDialog)}
        />
      ) : null}

      {lockDialog ? (
        <ConfirmLockActionDialog
          open
          kind={lockDialog.kind}
          documentLabel="الفاتورة"
          busy={Boolean(rowBusy && rowBusy.id === lockDialog.inv.id)}
          onCancel={() => setLockDialog(null)}
          onEdit={() => {
            const inv = lockDialog.inv;
            setLockDialog(null);
            openInvoiceFullEdit(inv);
          }}
          onConfirm={() => {
            if (lockDialog.kind === "send") void confirmLockSend();
            else void confirmLockPdfAndIssue();
          }}
        />
      ) : null}

      {emailPreview ? (
        <InvoiceEmailPreviewDialog
          open
          clientName={emailPreview.inv.client.name}
          clientEmail={emailPreview.inv.client.email ?? ""}
          invoiceNumber={emailPreview.inv.invoiceNumber}
          previewUrl={`${typeof window !== "undefined" ? window.location.origin : ""}/invoice-view/${emailPreview.inv.id}`}
          sending={emailSending}
          onCancel={() => {
            if (emailSending) return;
            setEmailPreview(null);
          }}
          onSend={handleEmailPreviewSend}
        />
      ) : null}

      {whatsappPreview ? (() => {
        const c = whatsappPreview.inv.client as Client & { whatsapp?: string | null };
        const savedRaw = (c.whatsapp ?? c.phone ?? "").trim();
        return (
          <InvoiceWhatsAppPreviewDialog
            open
            clientName={whatsappPreview.inv.client.name}
            clientPhone={savedRaw}
            phoneIsSaved={savedRaw.length > 0}
            invoiceNumber={whatsappPreview.inv.invoiceNumber}
            previewUrl={`${typeof window !== "undefined" ? window.location.origin : ""}/invoice-view/${whatsappPreview.inv.id}`}
            onCancel={() => setWhatsappPreview(null)}
            onSend={handleWhatsAppSend}
          />
        );
      })() : null}

      {receiptWhatsappPreview ? (() => {
        const inv = receiptWhatsappPreview.inv;
        const kind = receiptWhatsappPreview.kind;
        const senderPhone = ((inv as unknown as { senderPhone?: string | null }).senderPhone ?? "").trim();
        const receiverPhone = ((inv as unknown as { receiverPhone?: string | null }).receiverPhone ?? "").trim();
        const receiverName = ((inv as unknown as { receiverName?: string | null }).receiverName ?? "").trim();
        const name = kind === "receiver" ? receiverName || "المستلم" : inv.client.name;
        const phone = kind === "receiver" ? receiverPhone : senderPhone;
        const phoneIsSaved = Boolean(phone);
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        const previewUrl = `${origin}/api/public/invoices/${inv.id}/receipts/pdf?kind=${kind}`;
        return (
          <ReceiptWhatsAppPreviewDialog
            open
            titleAr={kind === "sender" ? "إرسال سند المرسل" : "إرسال سند المستلم"}
            titleEn={kind === "sender" ? "Send Sender Receipt" : "Send Receiver Receipt"}
            personName={name}
            personPhone={phone}
            phoneIsSaved={phoneIsSaved}
            invoiceNumber={inv.invoiceNumber}
            previewUrl={previewUrl}
            onCancel={() => setReceiptWhatsappPreview(null)}
            onSend={handleReceiptWhatsAppSend}
          />
        );
      })() : null}

      {bulkSendMode && (
        <InvoiceBulkDialog
          open
          mode={bulkSendMode}
          invoices={bulkFilteredInvoices}
          onClose={() => setBulkSendMode(null)}
        />
      )}

      <AccountStatementDialog
        open={acctStmtOpen}
        onClose={() => setAcctStmtOpen(false)}
        clients={clients}
      />

      {partialClaimTarget ? (
        <InvoicePartialClaimDialog
          invoice={{
            id: partialClaimTarget.id,
            invoiceNumber: partialClaimTarget.invoiceNumber,
            total: partialClaimTarget.total,
            subtotal: partialClaimTarget.subtotal,
            taxAmount: partialClaimTarget.taxAmount,
            taxRate: partialClaimTarget.taxRate,
            amountPaid: partialClaimTarget.amountPaid,
            currency: partialClaimTarget.currency,
            client: {
              name: partialClaimTarget.client.name,
              company: partialClaimTarget.client.company,
            },
          }}
          onClose={() => setPartialClaimTarget(null)}
        />
      ) : null}

      {paymentReceiptTarget ? (
        <PaymentReceiptDialog
          invoice={{
            id: paymentReceiptTarget.id,
            invoiceNumber: paymentReceiptTarget.invoiceNumber,
            total: paymentReceiptTarget.total,
            amountPaid: paymentReceiptTarget.amountPaid,
            currency: paymentReceiptTarget.currency,
            client: {
              name: paymentReceiptTarget.client.name,
              company: paymentReceiptTarget.client.company,
            },
          }}
          onClose={() => setPaymentReceiptTarget(null)}
          onPaymentSaved={(newAmountPaid) => {
            setInvoices((prev) =>
              prev.map((inv) => {
                if (inv.id !== paymentReceiptTarget.id) return inv;
                const fullyPaid = newAmountPaid >= inv.total - 1e-4;
                return {
                  ...inv,
                  amountPaid: newAmountPaid,
                  status: fullyPaid
                    ? InvoiceStatus.PAID
                    : inv.status === InvoiceStatus.PAID
                      ? InvoiceStatus.PARTIALLY_PAID
                      : inv.status,
                };
              }),
            );
          }}
        />
      ) : null}
    </div>
  );
}
