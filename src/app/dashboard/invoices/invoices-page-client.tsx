"use client";

import {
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
import { InvoiceCollectionDialog } from "@/components/dashboard/payment-receipt-dialog";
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
  Search,
  Send,
  Split,
  TrendingDown,
  TrendingUp,
  Trash2,
  Wallet,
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
          Ø¥Ø´Ø¹Ø§Ø± Ø¯Ø§Ø¦Ù† Â·{" "}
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
          Ø¥Ø´Ø¹Ø§Ø± Ù…Ø¯ÙŠÙ† Â·{" "}
          <span className="font-mono" dir="ltr" lang="en">
            {n.debitNoteNumber}
          </span>
        </span>
      ))}
    </div>
  );
}

type ListScope = "from_quote" | "manual" | "all";

/** Ø¹Ø±Ø¶ Ù…Ø¨Ø³Ù‘Ø·: Ù…Ø¯ÙÙˆØ¹ØŒ Ù…ØªØ£Ø®Ø±Ø©ØŒ Ù…Ù„ØºÙŠØ©ØŒ ÙˆØ¨Ø§Ù‚ÙŠ Ø§Ù„Ø­Ø§Ù„Ø§Øª Â«Ù‚ÙŠØ¯ Ø§Ù„ØªØ­ØµÙŠÙ„Â». */
function invoiceOutcomeLabelAr(inv: { status: InvoiceStatus; amountPaid: number; total: number }): string {
  const fullyPaid = (inv.amountPaid ?? 0) >= (inv.total ?? 0) - 1e-4;
  if (fullyPaid) return "Ù…Ø¯ÙÙˆØ¹";
  if (inv.status === InvoiceStatus.PAID) return "Ù…Ø¯ÙÙˆØ¹";
  if (inv.status === InvoiceStatus.OVERDUE) return "Ù…ØªØ£Ø®Ø±Ø©";
  if (inv.status === InvoiceStatus.CANCELLED) return "Ù…Ø¤Ø±Ø´ÙØ©";
  return "Ù‚ÙŠØ¯ Ø§Ù„ØªØ­ØµÙŠÙ„";
}

function docTypeLabelAr(t: string | null | undefined): string | null {
  if (t === "STORAGE") return "ØªØ®Ø²ÙŠÙ†";
  if (t === "SHIPPING") return "Ø´Ø­Ù†";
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
    "Invoice not found": "Ø§Ù„ÙØ§ØªÙˆØ±Ø© ØºÙŠØ± Ù…ÙˆØ¬ÙˆØ¯Ø©",
    Unauthorized: "Ø§Ù†ØªÙ‡Øª Ø§Ù„Ø¬Ù„Ø³Ø© Ø£Ùˆ ØºÙŠØ± Ù…ØµØ±Ù‘Ø­. Ø³Ø¬Ù‘Ù„ Ø§Ù„Ø¯Ø®ÙˆÙ„ Ø«Ù… Ø£Ø¹Ø¯ Ø§Ù„Ù…Ø­Ø§ÙˆÙ„Ø©.",
    "Failed to download PDF": "ØªØ¹Ø°Ø± ØªÙ†Ø²ÙŠÙ„ Ù…Ù„Ù PDF",
    "Cannot edit archived invoice": "Ù„Ø§ ÙŠÙ…ÙƒÙ† ØªØ¹Ø¯ÙŠÙ„ ÙØ§ØªÙˆØ±Ø© Ù…Ø¤Ø±Ø´ÙØ©",
    "Invalid due date": "ØªØ§Ø±ÙŠØ® Ø§Ù„Ø§Ø³ØªØ­Ù‚Ø§Ù‚ ØºÙŠØ± ØµØ§Ù„Ø­",
    "Cannot change a cancelled invoice": "Ù„Ø§ ÙŠÙ…ÙƒÙ† ØªØ¹Ø¯ÙŠÙ„ ÙØ§ØªÙˆØ±Ø© Ù…Ù„ØºØ§Ø©",
    "Cannot cancel a paid invoice": "Ù„Ø§ ÙŠÙ…ÙƒÙ† Ø¥Ù„ØºØ§Ø¡ ÙØ§ØªÙˆØ±Ø© Ù…Ø¯ÙÙˆØ¹Ø©",
    "Cannot record payment while cancelling": "Ù„Ø§ ÙŠÙ…ÙƒÙ† ØªØ³Ø¬ÙŠÙ„ Ø¯ÙØ¹Ø© Ù…Ø¹ Ø¥Ù„ØºØ§Ø¡ Ø§Ù„ÙØ§ØªÙˆØ±Ø© ÙÙŠ Ù†ÙØ³ Ø§Ù„ÙˆÙ‚Øª",
    "Invalid payment amount": "Ù…Ø¨Ù„Øº Ø§Ù„Ø¯ÙØ¹Ø© ØºÙŠØ± ØµØ§Ù„Ø­",
    "Invalid paid amount": "Ù‚ÙŠÙ…Ø© Ø§Ù„Ù…Ø¯ÙÙˆØ¹ ØºÙŠØ± ØµØ§Ù„Ø­Ø©",
    "Paid amount exceeds invoice total": "Ù„Ø§ ÙŠÙ…ÙƒÙ† Ø£Ù† ÙŠØªØ¬Ø§ÙˆØ² Ø§Ù„Ù…Ø¯ÙÙˆØ¹ Ø¥Ø¬Ù…Ø§Ù„ÙŠ Ø§Ù„ÙØ§ØªÙˆØ±Ø©",
    "Cannot record payment while editing paid amount": "Ù„Ø§ ÙŠÙ…ÙƒÙ† ØªØ³Ø¬ÙŠÙ„ Ø¯ÙØ¹Ø© Ø¬Ø¯ÙŠØ¯Ø© Ø£Ø«Ù†Ø§Ø¡ ØªØ¹Ø¯ÙŠÙ„ Ø§Ù„Ù…Ø¯ÙÙˆØ¹",
    "Cannot edit paid amount while cancelling": "Ù„Ø§ ÙŠÙ…ÙƒÙ† ØªØ¹Ø¯ÙŠÙ„ Ø§Ù„Ù…Ø¯ÙÙˆØ¹ Ø£Ø«Ù†Ø§Ø¡ Ø¥Ù„ØºØ§Ø¡ Ø§Ù„ÙØ§ØªÙˆØ±Ø©",
    "Invalid installment date": "ØªØ§Ø±ÙŠØ® Ø£Ø­Ø¯ Ø§Ù„Ø£Ù‚Ø³Ø§Ø· ØºÙŠØ± ØµØ§Ù„Ø­",
    "Installment amount must be positive": "ÙŠØ¬Ø¨ Ø£Ù† ÙŠÙƒÙˆÙ† Ù…Ø¨Ù„Øº ÙƒÙ„ Ù‚Ø³Ø· Ø£ÙƒØ¨Ø± Ù…Ù† ØµÙØ±",
    "Invoice is already fully paid": "Ø§Ù„ÙØ§ØªÙˆØ±Ø© Ù…Ø¯ÙÙˆØ¹Ø© Ø¨Ø§Ù„ÙƒØ§Ù…Ù„",
    "Payment exceeds invoice total": "Ù„Ø§ ÙŠÙ…ÙƒÙ† Ø£Ù† ÙŠØªØ¬Ø§ÙˆØ² Ù…Ø¬Ù…ÙˆØ¹ Ø§Ù„Ù…Ø¯ÙÙˆØ¹Ø§Øª Ø¥Ø¬Ù…Ø§Ù„ÙŠ Ø§Ù„ÙØ§ØªÙˆØ±Ø©",
    "Payment exceeds remaining balance": "Ù„Ø§ ÙŠÙ…ÙƒÙ† Ø£Ù† ÙŠØªØ¬Ø§ÙˆØ² Ù…Ø¨Ù„Øº Ø§Ù„Ø¯ÙØ¹Ø© Ø§Ù„Ù…Ø¨Ù„Øº Ø§Ù„Ù…ØªØ¨Ù‚ÙŠ",
    "Cannot record payment on archived invoice": "Ù„Ø§ ÙŠÙ…ÙƒÙ† ØªØ³Ø¬ÙŠÙ„ Ø¯ÙØ¹Ø© Ø¹Ù„Ù‰ ÙØ§ØªÙˆØ±Ø© Ù…Ø¤Ø±Ø´ÙØ©",
    "Only draft invoices can be deleted": "ÙŠÙ…ÙƒÙ† Ø­Ø°Ù Ø§Ù„ÙÙˆØ§ØªÙŠØ± Ø§Ù„Ù…Ø³ÙˆØ¯Ø© ÙÙ‚Ø·",
    "Ù„Ø§ ÙŠÙ…ÙƒÙ† Ø­Ø°Ù ÙØ§ØªÙˆØ±Ø© Ù…Ø¯ÙÙˆØ¹Ø© Ø¨Ø§Ù„ÙƒØ§Ù…Ù„": "Ù„Ø§ ÙŠÙ…ÙƒÙ† Ø­Ø°Ù ÙØ§ØªÙˆØ±Ø© Ù…Ø¯ÙÙˆØ¹Ø© Ø¨Ø§Ù„ÙƒØ§Ù…Ù„",
    "Failed to delete invoice": "ØªØ¹Ø°Ø± Ø­Ø°Ù Ø§Ù„ÙØ§ØªÙˆØ±Ø©",
    "Invoice is not archived": "Ø§Ù„ÙØ§ØªÙˆØ±Ø© Ù„ÙŠØ³Øª Ù…Ø¤Ø±Ø´ÙØ©",
    "Invoice must be fully paid before sending": "Ù„Ø§ ÙŠÙ…ÙƒÙ† Ø§Ù„Ø¥Ø±Ø³Ø§Ù„ Ø¥Ù„Ø§ Ø¨Ø¹Ø¯ Ø³Ø¯Ø§Ø¯ Ø§Ù„ÙØ§ØªÙˆØ±Ø© Ø¨Ø§Ù„ÙƒØ§Ù…Ù„",
    "Invoice must be fully paid before PDF download": "Ù„Ø§ ÙŠÙ…ÙƒÙ† ØªØ­Ù…ÙŠÙ„ PDF Ø¥Ù„Ø§ Ø¨Ø¹Ø¯ Ø³Ø¯Ø§Ø¯ Ø§Ù„ÙØ§ØªÙˆØ±Ø© Ø¨Ø§Ù„ÙƒØ§Ù…Ù„",
    "ÙŠÙ…ÙƒÙ† ØªØ¹Ø¯ÙŠÙ„ Ø¨Ù†ÙˆØ¯ Ø§Ù„ÙØ§ØªÙˆØ±Ø© ÙˆØ§Ù„Ø­Ù‚ÙˆÙ„ Ø§Ù„Ø£Ø³Ø§Ø³ÙŠØ© ÙÙŠ Ø­Ø§Ù„Ø© Ø§Ù„Ù…Ø³ÙˆØ¯Ø© ÙÙ‚Ø·.":
      "ÙŠÙ…ÙƒÙ† ØªØ¹Ø¯ÙŠÙ„ Ø¨Ù†ÙˆØ¯ Ø§Ù„ÙØ§ØªÙˆØ±Ø© ÙˆØ§Ù„Ø­Ù‚ÙˆÙ„ Ø§Ù„Ø£Ø³Ø§Ø³ÙŠØ© ÙÙŠ Ø­Ø§Ù„Ø© Ø§Ù„Ù…Ø³ÙˆØ¯Ø© ÙÙ‚Ø·.",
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
  if (bytes < 1024) return `${bytes} Ø¨Ø§ÙŠØª`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ùƒ.Ø¨`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Ù….Ø¨`;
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
  if (!inv.fromCountry?.trim() && !inv.toCountry?.trim()) return "â€”";
  return `${routeSegment(inv.fromCity, inv.fromCountry)} â† ${routeSegment(inv.toCity, inv.toCountry)}`;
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
  /** ÙŠØ³Ù…Ø­ Ø¨ØªØ¹Ø¯ÙŠÙ„ Ø¨Ù†ÙˆØ¯ Ø§Ù„ÙØ§ØªÙˆØ±Ø© Ø¨Ø¹Ø¯ Ø§Ù„ØªØ£ÙƒÙŠØ¯ (ØºÙŠØ± Ø§Ù„Ù…Ø³ÙˆØ¯Ø©) Ù…Ø¹ ØªØ­Ø°ÙŠØ± â€” Ø­Ø³Ø§Ø¨ info@tamayozline.com ÙÙ‚Ø·. */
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
        aria-label={filtersVisible ? "Ø¥Ø®ÙØ§Ø¡ Ø§Ù„ØªØµÙÙŠØ©" : "Ø¥Ø¸Ù‡Ø§Ø± Ø§Ù„ØªØµÙÙŠØ©"}
        title={filtersVisible ? "Ø¥Ø®ÙØ§Ø¡ Ø§Ù„ØªØµÙÙŠØ©" : "Ø¥Ø¸Ù‡Ø§Ø± Ø§Ù„ØªØµÙÙŠØ©"}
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
  // â”€â”€ Account statement â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const [acctStmtOpen, setAcctStmtOpen] = useState(false);
  // â”€â”€ Bulk state â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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
  /** ÙƒØ¬Ù… â€” ÙŠØ¸Ù‡Ø± ÙˆÙŠÙØ­ÙÙŽØ¸ Ù…Ø¹ Ø§Ù„Ø¹Ù…Ù„Ø© SAR ÙÙ‚Ø· */
  const [addTotalWeightKg, setAddTotalWeightKg] = useState("");
  const [addInternationalWeight, setAddInternationalWeight] = useState("");
  /** Ù†ÙˆØ¹ Ø§Ù„ÙØ§ØªÙˆØ±Ø©: STANDARD (Ø§ÙØªØ±Ø§Ø¶ÙŠ) | STORAGE (ØªØ®Ø²ÙŠÙ†) | SHIPPING (Ø´Ø­Ù†) */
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

  const [collectionTarget, setCollectionTarget] = useState<InvoiceListRow | null>(null);
  const [confirmedEditWarning, setConfirmedEditWarning] = useState<InvoiceListRow | null>(null);
  const [confirmedDeleteWarning, setConfirmedDeleteWarning] = useState<InvoiceListRow | null>(null);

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
    collectionTarget !== null ||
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
          `Â«${file.name}Â» Ø£ÙƒØ¨Ø± Ù…Ù† ${Math.round(INVOICE_ATTACHMENT_MAX_BYTES / (1024 * 1024))} Ù…ÙŠØ¬Ø§Ø¨Ø§ÙŠØª Ù„ÙƒÙ„ Ù…Ù„Ù.`,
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
          toast.error(typeof j.error === "string" ? j.error : "ØªØ¹Ø°Ø± Ø±ÙØ¹ Ø§Ù„Ù…Ù„Ù.");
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
    if (anyOk) toast.success("ØªÙ… Ø±ÙØ¹ Ø§Ù„Ù…Ø³ØªÙ†Ø¯Ø§Øª Ø§Ù„Ù…Ø­Ø¯Ø¯Ø©.");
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
    toast.success("ØªÙ… Ø­Ø°Ù Ø§Ù„Ù…Ø³ØªÙ†Ø¯.");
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
      if (!res.ok) { toast.error("ØªØ¹Ø°Ø± ØªÙˆÙ„ÙŠØ¯ PDF"); return; }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${bulkFilteredInvoices[0]?.client?.name ?? "invoices"}_bulk.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch { toast.error("ØªØ¹Ø°Ø± ØªÙˆÙ„ÙŠØ¯ PDF"); }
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
      toast.error("ÙŠÙ…ÙƒÙ† ØªØ¹Ø¯ÙŠÙ„ Ø¨Ù†ÙˆØ¯ Ø§Ù„ÙØ§ØªÙˆØ±Ø© ÙÙŠ Ø§Ù„Ù…Ø³ÙˆØ¯Ø© ÙÙ‚Ø·.");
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
      toast.success("ØªÙ… Ø­Ø°Ù Ø§Ù„ÙØ§ØªÙˆØ±Ø©");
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
    if (!window.confirm(`Ø­Ø°Ù Ø§Ù„ÙØ§ØªÙˆØ±Ø© Â«${inv.invoiceNumber}Â»ØŸ Ø³ÙŠØªÙ… Ù†Ù‚Ù„Ù‡Ø§ Ø¥Ù„Ù‰ Ø³Ù„Ø© Ø§Ù„Ù…Ø­Ø°ÙˆÙØ§Øª.`)) return;
    void runDeleteInvoice(inv);
  }

  const selectedClient = clients.find((c) => c.id === clientId);
  const selectedClientPhone = (selectedClient?.phone ?? "").trim();

  /** Ø¹Ù†Ø¯ Ø§Ø®ØªÙŠØ§Ø± Ø§Ù„Ø¹Ù…ÙŠÙ„ ÙÙŠ ÙˆØ¶Ø¹ ÙØ§ØªÙˆØ±Ø© Ø§Ù„Ø´Ø­Ù†: Ø§Ø³ØªÙ†Ø³Ø® Ù‡Ø§ØªÙÙ‡ ÙÙŠ Ø­Ù‚Ù„ Ù‡Ø§ØªÙ Ø§Ù„Ù…ÙØ±Ø³Ù„
   *  Ù…Ø§ Ù„Ù… ÙŠÙƒÙ† Ø§Ù„Ù…Ø³ØªØ®Ø¯Ù… Ù‚Ø¯ Ø¹Ø¯Ù‘Ù„Ù‡ ÙŠØ¯ÙˆÙŠØ§Ù‹ Ù„Ù„Ø¹Ù…ÙŠÙ„ Ø§Ù„Ø­Ø§Ù„ÙŠ. */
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

  /** ØªØºÙŠÙŠØ± Ø§Ù„Ø¹Ù…ÙŠÙ„ = Ø¥Ø¹Ø§Ø¯Ø© ØªØ¹ÙŠÙŠÙ† Â«Ø¹ÙØ¯ÙÙ‘Ù„ ÙŠØ¯ÙˆÙŠØ§Ù‹Â» ÙƒÙŠ ÙŠÙØ³ØªÙ†Ø³Ø® Ø±Ù‚Ù… Ø§Ù„Ø¹Ù…ÙŠÙ„ Ø§Ù„Ø¬Ø¯ÙŠØ¯. */
  useEffect(() => {
    setSenderPhoneTouched(false);
    setReceiverTouched(false);
  }, [clientId]);

  async function handleQuickAddClient() {
    const name = quickAddName.trim();
    if (name.length < 2) {
      toast.error("Ø§Ø³Ù… Ø§Ù„Ø¹Ù…ÙŠÙ„ ÙŠØ¬Ø¨ Ø£Ù† ÙŠÙƒÙˆÙ† Ø­Ø±ÙÙŠÙ† Ø¹Ù„Ù‰ Ø§Ù„Ø£Ù‚Ù„");
      return;
    }
    const contact = quickAddContact.trim();
    if (!contact) {
      toast.error("Ø±Ù‚Ù… Ø§Ù„ØªÙˆØ§ØµÙ„ Ù…Ø·Ù„ÙˆØ¨");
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
      return { ok: false, message: "Ø§Ø®ØªØ± Ø§Ù„Ø¹Ù…ÙŠÙ„" };
    }
    const tr = parseFloat(taxRate);
    if (!Number.isFinite(tr) || tr < 0 || tr > 100) {
      return { ok: false, message: "Ù†Ø³Ø¨Ø© Ø§Ù„Ø¶Ø±ÙŠØ¨Ø© ØºÙŠØ± ØµØ§Ù„Ø­Ø©" };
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
      return { ok: false, message: "Ø£Ø¶Ù Ø¨Ù†Ø¯Ø§Ù‹ ÙˆØ§Ø­Ø¯Ø§Ù‹ Ø¹Ù„Ù‰ Ø§Ù„Ø£Ù‚Ù„ Ø¨ÙƒÙ…ÙŠØ© Ø£ÙƒØ¨Ø± Ù…Ù† ØµÙØ±" };
    }
    if (isInternational && items.some((it) => !it.hsCode || !it.origin)) {
      return { ok: false, message: "Ø§ÙƒÙ…Ù„ HS Code ÙˆØ£ØµÙ„ Ø§Ù„Ø¨Ø¶Ø§Ø¹Ø© Ù„ÙƒÙ„ Ø¨Ù†Ø¯ ÙÙŠ Ø§Ù„ÙØ§ØªÙˆØ±Ø© Ø§Ù„Ø¯ÙˆÙ„ÙŠØ©." };
    }
    /** Ø§Ù„ÙÙˆØ§ØªÙŠØ± Ø§Ù„Ù…Ø­Ù„ÙŠØ© Ù„Ø§ ØªÙ„Ø²Ù… Ø¨Ø§Ø®ØªÙŠØ§Ø± Ø¯ÙˆÙ„Ø› Ø§Ù„Ù…Ø³Ø§Ø± Ø§Ù„Ø§Ø®ØªÙŠØ§Ø±ÙŠ Ù„Ø§ ÙŠÙØ±Ø¶ Ø§Ù„Ø¯ÙˆÙ„. */
    if (isInternational) {
      if (operatingCountries.length === 0) {
        return { ok: false, message: "Ø£Ø¶Ù Ø¯ÙˆÙ„Ø§Ù‹ Ù…Ø¹ØªÙ…Ø¯Ø© Ù…Ù† Ø§Ù„Ø¥Ø¹Ø¯Ø§Ø¯Ø§Øª Ù‚Ø¨Ù„ Ø¥Ù†Ø´Ø§Ø¡ ÙØ§ØªÙˆØ±Ø© Ø¯ÙˆÙ„ÙŠØ©." };
      }
      if (!addFromCountry || !addToCountry) {
        return { ok: false, message: "Ø§Ø®ØªØ± Ø§Ù„Ø¯ÙˆÙ„Ø© Ù„Ù€ Â«Ù…Ù†Â» ÙˆÂ«Ø¥Ù„Ù‰Â» Ù…Ù† Ø§Ù„Ù‚Ø§Ø¦Ù…Ø© Ø§Ù„Ù…Ø¹ØªÙ…Ø¯Ø© ÙÙŠ Ø§Ù„Ø¥Ø¹Ø¯Ø§Ø¯Ø§Øª." };
      }
      if (addFromCountry === addToCountry) {
        return { ok: false, message: "Ø§Ù„ÙØ§ØªÙˆØ±Ø© Ø§Ù„Ø¯ÙˆÙ„ÙŠØ© ÙŠØ¬Ø¨ Ø£Ù† ØªÙƒÙˆÙ† Ù„Ù…Ø³Ø§Ø± Ø¯ÙˆÙ„ÙŠ (Ù…Ù† â‰  Ø¥Ù„Ù‰)." };
      }
    }
    const isSar = currency.trim().toUpperCase() === "SAR";
    let totalWeightPayload = 0;
    if (isInternational) {
      const rawW = addInternationalWeight.trim().replace(",", ".");
      const w = rawW === "" ? 0 : Number.parseFloat(rawW);
      if (internationalWeightRequired && rawW === "") {
        return { ok: false, message: "Ø§Ù„ÙˆØ²Ù† Ø§Ù„Ø¥Ø¬Ù…Ø§Ù„ÙŠ Ù…Ø·Ù„ÙˆØ¨ Ù„Ù„ÙÙˆØ§ØªÙŠØ± Ø§Ù„Ø¯ÙˆÙ„ÙŠØ©." };
      }
      if (!Number.isFinite(w) || w < 0) {
        return { ok: false, message: `Ø£Ø¯Ø®Ù„ ÙˆØ²Ù†Ø§Ù‹ Ø¥Ø¬Ù…Ø§Ù„ÙŠØ§Ù‹ ØµØ§Ù„Ø­Ø§Ù‹ (${internationalWeightUnit}).` };
      }
      totalWeightPayload = w;
    } else if (isSar) {
      const rawW = addTotalWeightKg.trim().replace(",", ".");
      const w = rawW === "" ? 0 : Number.parseFloat(rawW);
      if (!Number.isFinite(w) || w < 0) {
        return { ok: false, message: "Ø£Ø¯Ø®Ù„ ÙˆØ²Ù†Ø§Ù‹ Ø¥Ø¬Ù…Ø§Ù„ÙŠØ§Ù‹ ØµØ§Ù„Ø­Ø§Ù‹ Ø¨Ø§Ù„ÙƒÙŠÙ„ÙˆØºØ±Ø§Ù… (Ø£Ùˆ Ø§ØªØ±ÙƒÙ‡ ÙØ§Ø±ØºØ§Ù‹ Ù„Ù„ØµÙØ±)." };
      }
      totalWeightPayload = w;
    }
    if (docType === "STORAGE") {
      if (!periodFrom) return { ok: false, message: "Ø£Ø¯Ø®Ù„ Ø¨Ø¯Ø§ÙŠØ© ÙØªØ±Ø© Ø§Ù„ØªØ®Ø²ÙŠÙ†." };
      if (!periodTo) return { ok: false, message: "Ø£Ø¯Ø®Ù„ Ù†Ù‡Ø§ÙŠØ© ÙØªØ±Ø© Ø§Ù„ØªØ®Ø²ÙŠÙ†." };
      if (new Date(periodFrom) > new Date(periodTo)) {
        return { ok: false, message: "Ù†Ù‡Ø§ÙŠØ© ÙØªØ±Ø© Ø§Ù„ØªØ®Ø²ÙŠÙ† ÙŠØ¬Ø¨ Ø£Ù† ØªÙƒÙˆÙ† Ø¨Ø¹Ø¯ Ø¨Ø¯Ø§ÙŠØªÙ‡Ø§." };
      }
    }
    if (docType === "SHIPPING") {
      if (!receiverName.trim()) return { ok: false, message: "Ø£Ø¯Ø®Ù„ Ø§Ø³Ù… Ø§Ù„Ù…Ø³ØªÙ„Ù…." };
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
        toast.success("ØªÙ… Ø­ÙØ¸ ØªØ¹Ø¯ÙŠÙ„Ø§Øª Ø§Ù„ÙØ§ØªÙˆØ±Ø©");
        rememberHsPairs(built.payload.items);
      } else {
        const r = await createInvoice(built.payload);
        if (!r.success) {
          toast.error(r.error);
          return;
        }
        toast.success("ØªÙ… Ø­ÙØ¸ Ø§Ù„ÙØ§ØªÙˆØ±Ø©");
        rememberHsPairs(built.payload.items);
      }
      setAddOpen(false);
      setAddSaveConfirmOpen(false);
      setEditingInvoiceId(null);
      setEditingInvoiceNumber(null);
      setListScope("all");
      await refreshList("all");
    } catch (err) {
      // Server-action threw (e.g. DB error, unique-constraint race, network) â€”
      // without this, the modal would stay open with no toast and the user
      // would see "nothing happens".
      console.error("Invoice save failed", err);
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "ØªØ¹Ø°Ø± Ø­ÙØ¸ Ø§Ù„ÙØ§ØªÙˆØ±Ø©. ØªØ­Ù‚Ù‚ Ù…Ù† Ø§Ù„Ø§ØªØµØ§Ù„ ÙˆØ­Ø§ÙˆÙ„ Ù…Ø¬Ø¯Ø¯Ø§Ù‹.";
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
        "ÙŠÙ…ÙƒÙ† Ø¥Ù†Ø´Ø§Ø¡ Ø¥Ø´Ø¹Ø§Ø± Ø¯Ø§Ø¦Ù†/Ù…Ø¯ÙŠÙ† Ù„Ù„ÙÙˆØ§ØªÙŠØ± Ø§Ù„Ù…Ø¤ÙƒÙ‘ÙŽØ¯Ø© ÙˆØ§Ù„Ù…Ø¯ÙÙˆØ¹Ø© Ø¨Ø§Ù„ÙƒØ§Ù…Ù„ ÙÙ‚Ø· (Ù„ÙŠØ³Øª Ù…Ø³ÙˆØ¯Ø© ÙˆØºÙŠØ± Ù…Ø¤Ø±Ø´ÙØ©).",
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
      toast.error("Ø§Ø®ØªØ± Ø¨Ù†Ø¯Ø§Ù‹ ÙˆØ§Ø­Ø¯Ø§Ù‹ Ø¹Ù„Ù‰ Ø§Ù„Ø£Ù‚Ù„.");
      return;
    }
    const reason = adjustmentReason.trim();
    if (!reason) {
      toast.error("Ø³Ø¨Ø¨ Ø§Ù„Ø¥Ø´Ø¹Ø§Ø± Ù…Ø·Ù„ÙˆØ¨.");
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
        toast.error(`Ø§Ù„ÙƒÙ…ÙŠØ© ØºÙŠØ± ØµØ§Ù„Ø­Ø© ÙÙŠ Ø§Ù„Ø¨Ù†Ø¯ ${i + 1}.`);
        return;
      }
      if (!Number.isFinite(it.unitPrice) || it.unitPrice < 0) {
        toast.error(`Ø§Ù„Ø³Ø¹Ø± ØºÙŠØ± ØµØ§Ù„Ø­ ÙÙŠ Ø§Ù„Ø¨Ù†Ø¯ ${i + 1}.`);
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
      toast.success(adjustmentModal.kind === "credit" ? "ØªÙ… Ø¥Ù†Ø´Ø§Ø¡ Ø¥Ø´Ø¹Ø§Ø± Ø§Ù„Ø¯Ø§Ø¦Ù†" : "ØªÙ… Ø¥Ù†Ø´Ø§Ø¡ Ø¥Ø´Ø¹Ø§Ø± Ø§Ù„Ù…Ø¯ÙŠÙ†");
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
      toast.error("Ù„Ø§ ÙŠÙ…ÙƒÙ† Ø¥Ø±Ø³Ø§Ù„ Ø§Ù„ÙØ§ØªÙˆØ±Ø© Ø§Ù„Ù†Ù‡Ø§Ø¦ÙŠØ© Ø¥Ù„Ø§ Ø¨Ø¹Ø¯ Ø§ÙƒØªÙ…Ø§Ù„ Ø§Ù„Ø¯ÙØ¹ 100Ùª. ÙŠÙ…ÙƒÙ†Ùƒ Ø¥Ø±Ø³Ø§Ù„Ù‡Ø§ ÙƒÙ…Ø³ÙˆØ¯Ø© Ù…Ù† Â«Ù…Ø¹Ø§ÙŠÙ†Ø©Â».");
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
      toast.error("Ø£Ø¯Ø®Ù„ Ø§Ù„Ø¨Ø±ÙŠØ¯ Ø§Ù„Ø¥Ù„ÙƒØªØ±ÙˆÙ†ÙŠ Ù„Ù„Ù…Ø³ØªÙ„Ù…");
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
        toast.error(j.error ?? "ØªØ¹Ø°Ø± Ø¥Ø±Ø³Ø§Ù„ Ø§Ù„Ø¨Ø±ÙŠØ¯ Ø§Ù„Ø¥Ù„ÙƒØªØ±ÙˆÙ†ÙŠ");
        return;
      }
      toast.success("ØªÙ… Ø¥Ø±Ø³Ø§Ù„ Ø§Ù„Ø¨Ø±ÙŠØ¯ Ø§Ù„Ø¥Ù„ÙƒØªØ±ÙˆÙ†ÙŠ");
      setEmailPreview(null);
      await refreshList(listScope);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ØªØ¹Ø°Ø± Ø¥Ø±Ø³Ø§Ù„ Ø§Ù„Ø¨Ø±ÙŠØ¯ Ø§Ù„Ø¥Ù„ÙƒØªØ±ÙˆÙ†ÙŠ");
    } finally {
      setEmailSending(false);
    }
  }

  function requestWhatsApp(inv: InvoiceListRow) {
    if (sendDisabled(inv)) {
      toast.error("Ù„Ø§ ÙŠÙ…ÙƒÙ† Ø¥Ø±Ø³Ø§Ù„ Ø§Ù„ÙØ§ØªÙˆØ±Ø© Ø§Ù„Ù†Ù‡Ø§Ø¦ÙŠØ© Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨ Ø¥Ù„Ø§ Ø¨Ø¹Ø¯ Ø§ÙƒØªÙ…Ø§Ù„ Ø§Ù„Ø¯ÙØ¹ 100Ùª. ÙŠÙ…ÙƒÙ†Ùƒ Ø¥Ø±Ø³Ø§Ù„Ù‡Ø§ ÙƒÙ…Ø³ÙˆØ¯Ø© Ù…Ù† Â«Ù…Ø¹Ø§ÙŠÙ†Ø©Â».");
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
      toast.error("Ø£Ø¯Ø®Ù„ Ø±Ù‚Ù… ÙˆØ§ØªØ³Ø§Ø¨ ØµØ­ÙŠØ­");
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
      toast.error("Ø£Ø¯Ø®Ù„ Ø±Ù‚Ù… ÙˆØ§ØªØ³Ø§Ø¨ ØµØ­ÙŠØ­");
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
      toast.success(wasDraft ? "ØªÙ… ØªØ£ÙƒÙŠØ¯ Ø§Ù„ÙØ§ØªÙˆØ±Ø© ÙˆØªØ­Ù…ÙŠÙ„ Ø§Ù„Ù…Ù„Ù" : "ØªÙ… ØªØ­Ù…ÙŠÙ„ PDF Ø§Ù„Ù†Ù‡Ø§Ø¦ÙŠ");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ØªØ¹Ø°Ø± ØªÙ†Ø²ÙŠÙ„ Ø§Ù„Ù…Ù„Ù");
    } finally {
      setRowBusy(null);
    }
  }

  /** ØªÙ†Ø²ÙŠÙ„ ÙÙ‚Ø· â€” Ù„Ù„ÙÙˆØ§ØªÙŠØ± ØºÙŠØ± Ø§Ù„Ù…Ø³ÙˆØ¯Ø© Ø£Ùˆ Ø¨Ø¹Ø¯ Ø§Ù„Ù‚ÙÙ„. */
  async function runDownloadPdfPlain(inv: InvoiceListRow) {
    setRowBusy({ id: inv.id, kind: "download" });
    try {
      await downloadInvoicePdf(inv.id, inv.invoiceNumber);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ØªØ¹Ø°Ø± ØªÙ†Ø²ÙŠÙ„ Ø§Ù„Ù…Ù„Ù");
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
      toast.error(e instanceof Error ? e.message : "ØªØ¹Ø°Ø± ØªÙ†Ø²ÙŠÙ„ Ø§Ù„Ù…Ù„Ù");
    } finally {
      setRowBusy(null);
    }
  }

  /** Ù…Ø³ÙˆØ¯Ø©: Ø¨Ø¹Ø¯ Ø§Ù„ØªØ£ÙƒÙŠØ¯ â€” Ø¥ØµØ¯Ø§Ø± Ø§Ù„ÙØ§ØªÙˆØ±Ø© Ø«Ù… Ø§Ù„ØªØ­Ù…ÙŠÙ„ (Ù‚ÙÙ„ Ø§Ù„ØªØ¹Ø¯ÙŠÙ„/Ø§Ù„Ø­Ø°Ù). */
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
      toast.success("ØªÙ… Ø§Ù„ØªØ­Ù…ÙŠÙ„ ÙˆØ¥ØµØ¯Ø§Ø± Ø§Ù„ÙØ§ØªÙˆØ±Ø©");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ØªØ¹Ø°Ø± ØªÙ†Ø²ÙŠÙ„ Ø§Ù„Ù…Ù„Ù");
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

  function openCollection(inv: InvoiceListRow) {
    if (inv.status === InvoiceStatus.CANCELLED) return;
    setCollectionTarget(inv);
  }

  const openInvoiceFromQueryHandled = useRef<string | null>(null);

  useEffect(() => {
    const openId = searchParams.get("open")?.trim();
    if (!openId || openInvoiceFromQueryHandled.current === openId) return;

    const run = async () => {
      openInvoiceFromQueryHandled.current = openId;
      const found = invoices.find((inv) => inv.id === openId);
      if (found) {
        openCollection(found);
        router.replace("/dashboard/invoices", { scroll: false });
        return;
      }
      const r = await getInvoice(openId);
      if (r.success) {
        openCollection(r.data as InvoiceListRow);
      } else {
        toast.error("Ø§Ù„ÙØ§ØªÙˆØ±Ø© ØºÙŠØ± Ù…ÙˆØ¬ÙˆØ¯Ø©.");
      }
      router.replace("/dashboard/invoices", { scroll: false });
    };

    void run();
  }, [searchParams, invoices, router]);

  async function handleArchive(inv: InvoiceListRow) {
    if (inv.status === InvoiceStatus.PAID) return;
    const archived = inv.status === InvoiceStatus.CANCELLED;
    if (
      !window.confirm(
        archived
          ? `Ø§Ø³ØªØ¹Ø§Ø¯Ø© Ø§Ù„ÙØ§ØªÙˆØ±Ø© Â«${inv.invoiceNumber}Â» Ù…Ù† Ø§Ù„Ø£Ø±Ø´ÙŠÙØŸ`
          : `Ø£Ø±Ø´ÙØ© Ø§Ù„ÙØ§ØªÙˆØ±Ø© Â«${inv.invoiceNumber}Â»ØŸ`,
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
      <div className="sticky top-16 z-20 -mx-3 bg-gray-50/95 px-3 pb-3 pt-1 backdrop-blur lg:static lg:mx-0 lg:bg-transparent lg:px-0 lg:pb-0 lg:pt-0 lg:backdrop-blur-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-brand-dark">Ø§Ù„ÙÙˆØ§ØªÙŠØ±</h1>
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
            <span className="whitespace-nowrap">ÙƒØ´Ù Ø­Ø³Ø§Ø¨</span>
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
            Ø¥Ø¶Ø§ÙØ© ÙØ§ØªÙˆØ±Ø©
          </span>
          </button>
          </div>
        </div>

        <div className="mt-3">
          {filtersVisible && (
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          {/* Ø§Ù„Ù†ÙˆØ¹ (server-fetched scope) */}
          <select
            value={listScope}
            onChange={(e) => setListScope(e.target.value as ListScope)}
            disabled={scopeListLoading}
            className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 disabled:cursor-wait disabled:opacity-70 sm:h-9 sm:w-auto"
          >
            <option value="all">Ø§Ù„Ù†ÙˆØ¹: Ø§Ù„ÙƒÙ„</option>
            <option value="from_quote">Ù…Ù† Ø¹Ø±Ø¶ Ù…Ø­ÙˆÙ‘Ù„</option>
            <option value="manual">ÙŠØ¯ÙˆÙŠ</option>
          </select>
          {scopeListLoading && <Loader2 className="h-4 w-4 animate-spin text-gray-400" strokeWidth={2.5} aria-hidden />}

          {/* Ø§Ù„Ø¹Ù…Ù„Ø© */}
          <select
            value={filterCurrency}
            onChange={(e) => setFilterCurrency(e.target.value)}
            className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 sm:h-9 sm:w-auto"
          >
            <option value="">Ø§Ù„Ø¹Ù…Ù„Ø©: Ø§Ù„ÙƒÙ„</option>
            {availableCurrencies.map((cur) => (
              <option key={cur} value={cur}>{cur}</option>
            ))}
          </select>

          {/* Ø§Ù„Ø¹Ù…Ù„Ø§Ø¡ */}
          <ClientFilterCombobox
            clients={allUniqueClients}
            value={filterClientId}
            onChange={setFilterClientId}
            emptyLabel="Ø§Ù„Ø¹Ù…Ù„Ø§Ø¡: Ø§Ù„ÙƒÙ„"
            className="w-full sm:w-auto"
          />

          {/* Ù†ÙˆØ¹ Ø§Ù„Ù…Ø³ØªÙ†Ø¯ */}
          <select
            value={filterDocType}
            onChange={(e) => setFilterDocType(e.target.value as typeof filterDocType)}
            className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 sm:h-9 sm:w-auto"
          >
            <option value="">Ø§Ù„Ù…Ø³ØªÙ†Ø¯: Ø§Ù„ÙƒÙ„</option>
            <option value="STANDARD">Ø¹Ø§Ø¯ÙŠØ©</option>
            <option value="SHIPPING">Ø´Ø­Ù†</option>
            <option value="STORAGE">ØªØ®Ø²ÙŠÙ†</option>
          </select>

          {/* Ø§Ù„Ø­Ø§Ù„Ø© */}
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
            <option value="">Ø§Ù„Ø­Ø§Ù„Ø©: Ø§Ù„ÙƒÙ„</option>
            <option value="PAID">Ù…Ø¯ÙÙˆØ¹</option>
            <option value="OVERDUE">Ù…ØªØ£Ø®Ø±</option>
            <option value="CANCELLED">Ù…Ø¤Ø±Ø´Ù</option>
            <option value="COLLECTING">Ù‚ÙŠØ¯ Ø§Ù„ØªØ­ØµÙŠÙ„</option>
          </select>

          {/* Ø§Ù„ØªØ±ØªÙŠØ¨ */}
          <select
            value={sortBy}
            onChange={(e) => {
              const v = e.target.value;
              setSortBy(INVOICE_SORT_KEYS.includes(v as InvoiceSortKey) ? (v as InvoiceSortKey) : "issue-newest");
            }}
            className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 sm:h-9 sm:w-auto sm:min-w-[12rem]"
          >
            <option value="issue-newest">ØªØ§Ø±ÙŠØ® Ø§Ù„Ø¥ØµØ¯Ø§Ø±: Ø§Ù„Ø£Ø­Ø¯Ø« Ø£ÙˆÙ„Ø§Ù‹</option>
            <option value="issue-oldest">ØªØ§Ø±ÙŠØ® Ø§Ù„Ø¥ØµØ¯Ø§Ø±: Ø§Ù„Ø£Ù‚Ø¯Ù… Ø£ÙˆÙ„Ø§Ù‹</option>
            <option value="number-desc">Ø±Ù‚Ù… Ø§Ù„ÙØ§ØªÙˆØ±Ø©: Ø§Ù„Ø£ÙƒØ¨Ø± Ø£ÙˆÙ„Ø§Ù‹</option>
            <option value="number-asc">Ø±Ù‚Ù… Ø§Ù„ÙØ§ØªÙˆØ±Ø©: Ø§Ù„Ø£ØµØºØ± Ø£ÙˆÙ„Ø§Ù‹</option>
            <option value="due-newest">ØªØ§Ø±ÙŠØ® Ø§Ù„Ø§Ø³ØªØ­Ù‚Ø§Ù‚: Ø§Ù„Ø£Ø­Ø¯Ø« Ø£ÙˆÙ„Ø§Ù‹</option>
            <option value="due-oldest">ØªØ§Ø±ÙŠØ® Ø§Ù„Ø§Ø³ØªØ­Ù‚Ø§Ù‚: Ø§Ù„Ø£Ù‚Ø¯Ù… Ø£ÙˆÙ„Ø§Ù‹</option>
            <option value="total-desc">Ø§Ù„Ø¥Ø¬Ù…Ø§Ù„ÙŠ: Ø§Ù„Ø£Ø¹Ù„Ù‰ Ø£ÙˆÙ„Ø§Ù‹</option>
            <option value="paid-desc">Ø§Ù„Ù…Ø¯ÙÙˆØ¹: Ø§Ù„Ø£Ø¹Ù„Ù‰ Ø£ÙˆÙ„Ø§Ù‹</option>
            <option value="paid-asc">Ø§Ù„Ù…Ø¯ÙÙˆØ¹: Ø§Ù„Ø£Ù‚Ù„ Ø£ÙˆÙ„Ø§Ù‹</option>
          </select>

          {/* Ø§Ù„Ø¨Ø­Ø« */}
          <div className="relative col-span-2 w-full sm:col-span-1 sm:flex-1 sm:min-w-[220px]">
            <Search className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={filterSearch}
              onChange={(e) => setFilterSearch(e.target.value)}
              placeholder="Ø§Ø¨Ø­Ø« Ø¨Ø±Ù‚Ù… Ø§Ù„ÙØ§ØªÙˆØ±Ø© Ø£Ùˆ Ø§Ø³Ù… Ø§Ù„Ø¹Ù…ÙŠÙ„ Ø£Ùˆ Ø§Ù„Ù…Ù„Ø§Ø­Ø¸Ø§Øªâ€¦"
              className="h-10 w-full rounded-xl border border-gray-300 bg-white pe-9 ps-9 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 sm:h-9"
            />
            {filterSearch && (
              <button
                type="button"
                onClick={() => setFilterSearch("")}
                className="absolute start-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                aria-label="Ù…Ø³Ø­"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
            </div>
          )}
        </div>
      </div>

      {/* â”€â”€ Inline bulk filter strip â”€â”€ */}
      {bulkMode && (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="flex flex-wrap items-end gap-3">
            {/* Customer */}
            <div className="min-w-[160px] flex-1">
              <label className="block text-xs font-medium text-emerald-900 mb-1">Ø§Ù„Ø¹Ù…ÙŠÙ„</label>
              <select
                value={bulkClientId}
                onChange={(e) => setBulkClientId(e.target.value)}
                className="h-10 w-full rounded-xl border border-emerald-200 bg-white px-3 text-sm text-gray-900 focus:border-emerald-500 focus:outline-none"
              >
                <option value="">â€” Ø§Ø®ØªØ± Ø¹Ù…ÙŠÙ„Ø§Ù‹ â€”</option>
                {bulkUniqueClients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            {/* Date from */}
            <div className="min-w-[130px]">
              <label className="block text-xs font-medium text-emerald-900 mb-1">Ù…Ù† ØªØ§Ø±ÙŠØ®</label>
              <input type="date" value={bulkDateFrom} onChange={(e) => setBulkDateFrom(e.target.value)}
                className="h-10 w-full rounded-xl border border-emerald-200 bg-white px-3 text-sm focus:border-emerald-500 focus:outline-none" dir="ltr" />
            </div>
            {/* Date to */}
            <div className="min-w-[130px]">
              <label className="block text-xs font-medium text-emerald-900 mb-1">Ø¥Ù„Ù‰ ØªØ§Ø±ÙŠØ®</label>
              <input type="date" value={bulkDateTo} onChange={(e) => setBulkDateTo(e.target.value)}
                className="h-10 w-full rounded-xl border border-emerald-200 bg-white px-3 text-sm focus:border-emerald-500 focus:outline-none" dir="ltr" />
            </div>
            {/* Status filter pills */}
            <div>
              <label className="block text-xs font-medium text-emerald-900 mb-1">Ø§Ù„Ø­Ø§Ù„Ø©</label>
              <div className="flex gap-1.5">
                {(["all", "paid"] as const).map((opt) => (
                  <button key={opt} type="button" onClick={() => setBulkStatusFilter(opt)}
                    className={`h-10 rounded-xl px-3 text-sm font-medium transition-colors ${
                      bulkStatusFilter === opt
                        ? "bg-emerald-600 text-white"
                        : "bg-white text-gray-700 ring-1 ring-emerald-200 hover:bg-emerald-50"
                    }`}>
                    {opt === "all" ? "Ø§Ù„ÙƒÙ„" : "Ø§Ù„Ù…Ø¯ÙÙˆØ¹ ÙÙ‚Ø·"}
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
                ? "Ù„Ø§ ØªÙˆØ¬Ø¯ ÙÙˆØ§ØªÙŠØ± ØªØ·Ø§Ø¨Ù‚ Ù‡Ø°Ù‡ Ø§Ù„ØªØµÙÙŠØ©"
                : `${bulkFilteredInvoices.length} ÙØ§ØªÙˆØ±Ø© â€” Ø¥Ø¬Ù…Ø§Ù„ÙŠ: ${bulkFilteredInvoices.reduce((s, i) => s + i.total, 0).toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${[...new Set(bulkFilteredInvoices.map((i) => i.currency ?? ""))].join(" / ")}`}
            </p>
          )}
        </div>
      )}

      {/* â”€â”€ Bulk action bar (appears above the list when results exist) â”€â”€ */}
      {bulkMode && bulkFilteredInvoices.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-600 px-5 py-3 shadow-md">
          <span className="text-sm font-semibold text-white">
            {bulkFilteredInvoices.length} ÙØ§ØªÙˆØ±Ø© Ù…Ø­Ø¯Ø¯Ø©
            {bulkFilteredInvoices.some((inv) => inv.status !== InvoiceStatus.PAID) && (
              <span className="mr-2 rounded-full bg-white/20 px-2 py-0.5 text-xs font-medium text-white">
                ØºÙŠØ± Ø§Ù„Ù…Ø¯ÙÙˆØ¹Ø© Ø³ØªØ¸Ù‡Ø± ÙƒÙ…Ø³ÙˆØ¯Ø©
              </span>
            )}
          </span>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={bulkDownloading} onClick={handleBulkDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/25 disabled:opacity-60">
              {bulkDownloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
              ØªØ­Ù…ÙŠÙ„ PDF
            </button>
            <button type="button" onClick={() => setBulkSendMode("whatsapp")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/25">
              <MessageCircle className="h-4 w-4" />
              ÙˆØ§ØªØ³Ø§Ø¨
            </button>
            <button type="button" onClick={() => setBulkSendMode("email")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-50">
              <Mail className="h-4 w-4" />
              Ø¨Ø±ÙŠØ¯ Ø¥Ù„ÙƒØªØ±ÙˆÙ†ÙŠ
            </button>
          </div>
        </div>
      )}

      {/* Mobile: cards (each invoice = 1 card). Desktop: table. */}
      <div className="mt-6 lg:hidden" aria-busy={scopeListLoading}>
        {filteredInvoices.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-10 text-center text-sm text-gray-600">
            Ù„Ø§ ØªÙˆØ¬Ø¯ ÙÙˆØ§ØªÙŠØ± ÙÙŠ Ù‡Ø°Ø§ Ø§Ù„Ø¹Ø±Ø¶. Ø§Ø³ØªØ®Ø¯Ù… Â«ØªØ­ÙˆÙŠÙ„ Ø¥Ù„Ù‰ ÙØ§ØªÙˆØ±Ø©Â» Ù…Ù† Ø¹Ø±ÙˆØ¶ Ø§Ù„Ø£Ø³Ø¹Ø§Ø±ØŒ Ø£Ùˆ Â«Ø¥Ø¶Ø§ÙØ© ÙØ§ØªÙˆØ±Ø©Â»ØŒ Ø£Ùˆ ØºÙŠÙ‘Ø± Ø§Ù„ØªØµÙÙŠØ©.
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
                        <p className="text-xs text-gray-500">Ø±Ù‚Ù… Ø§Ù„ÙØ§ØªÙˆØ±Ø©</p>
                          <p className="truncate text-base font-bold text-brand-dark" dir="ltr" lang="en">
                            {inv.invoiceNumber}
                          </p>
                          {inv._count?.attachments ? (
                            <p className="mt-0.5 text-[11px] text-gray-500">
                              Ù…Ø±ÙÙ‚Ø§Øª: {inv._count.attachments}
                            </p>
                          ) : null}
                          <p className="mt-1 truncate text-sm text-gray-800">
                            {inv.client.name}
                          {inv.client.company?.trim() ? <span className="text-gray-500"> â€” {inv.client.company}</span> : null}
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
                        <p className="text-[11px] text-gray-500">ØªØ§Ø±ÙŠØ® Ø§Ù„Ø¥ØµØ¯Ø§Ø±</p>
                        <p className="font-semibold text-gray-900">{formatDate(inv.issueDate)}</p>
                      </div>
                      <div className="rounded-xl bg-gray-50 px-3 py-2">
                        <p className="text-[11px] text-gray-500">Ø§Ù„Ø§Ø³ØªØ­Ù‚Ø§Ù‚</p>
                        <p className="font-semibold text-gray-900">{formatDate(inv.dueDate)}</p>
                      </div>
                      <div className="rounded-xl bg-gray-50 px-3 py-2">
                        <p className="text-[11px] text-gray-500">Ø§Ù„Ø¥Ø¬Ù…Ø§Ù„ÙŠ</p>
                        <p className="font-semibold tabular-nums text-gray-900" dir="ltr" lang="en">
                          {fmtMoney(inv.total, inv.currency)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-gray-50 px-3 py-2">
                        <p className="text-[11px] text-gray-500">Ø§Ù„Ù…Ø¯ÙÙˆØ¹</p>
                        <p className="font-semibold tabular-nums text-gray-900" dir="ltr" lang="en">
                          {fmtMoney(inv.amountPaid, inv.currency)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 rounded-xl border border-gray-200 bg-white px-3 py-2">
                      <p className="text-[11px] text-gray-500">Ù…Ù† â† Ø¥Ù„Ù‰</p>
                      <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-gray-800">
                        {formatInvoiceRoute(inv)}
                      </p>
                      {inv.convertedFromQuote ? (
                        <p className="mt-1 text-[11px] text-gray-500">
                          Ù…Ù† Ø¹Ø±Ø¶:{" "}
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
                            label: "Ù…Ø¹Ø§ÙŠÙ†Ø©",
                            icon: <Eye className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />,
                            onClick: () => previewInvoicePdf(inv.id, inv.status === InvoiceStatus.PAID),
                            disabled: rowDisabled,
                          },
                          {
                            id: "edit-body",
                            label: "ØªØ¹Ø¯ÙŠÙ„",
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
                            id: "collection",
                            label: "Ø§Ù„ØªØ­ØµÙŠÙ„",
                            icon: <Wallet className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />,
                            onClick: () => openCollection(inv),
                            disabled: archived || rowDisabled,
                          },
                          {
                            id: "partial-claim",
                            label: "ØªØ¬Ø²ÙŠØ¦ Ø§Ù„ÙØ§ØªÙˆØ±Ø© / Ù…Ø·Ø§Ù„Ø¨Ø© Ø¬Ø²Ø¡ Ù…Ù† ÙØ§ØªÙˆØ±Ø©",
                            icon: <Split className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />,
                            onClick: () => setPartialClaimTarget(inv),
                            disabled: archived || rowDisabled || !canPartialClaim(inv),
                          },
                          {
                            id: "attachments",
                            label: "Ù…Ø³ØªÙ†Ø¯Ø§Øª Ù…Ø±Ø§ÙÙ‚Ø©",
                            icon: <Paperclip className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />,
                            onClick: () => void openAttachmentsModal(inv),
                            disabled: rowDisabled,
                          },
                          {
                            id: "mail",
                            label: "Ø¥Ø±Ø³Ø§Ù„",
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
                            label: "Ø¥Ø±Ø³Ø§Ù„ Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨",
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
                                  label: "Ø¥Ø±Ø³Ø§Ù„ Ù…Ø³ØªÙ†Ø¯ Ø§Ù„Ù…Ø±Ø³Ù„",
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
                                  label: "Ø¥Ø±Ø³Ø§Ù„ Ù…Ø³ØªÙ†Ø¯ Ø§Ù„Ù…Ø³ØªÙ„Ù…",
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
                            label: "ØªØ­Ù…ÙŠÙ„ PDF",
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
                            label: "ØªØ­Ù…ÙŠÙ„ Ø·Ù„Ø¨ Ø´Ø±Ø§Ø¡",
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
                                  label: "Ø¥Ø´Ø¹Ø§Ø± Ø¯Ø§Ø¦Ù† (Ø®ØµÙ…)",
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
                                  label: "Ø¥Ø´Ø¹Ø§Ø± Ù…Ø¯ÙŠÙ† (Ø±ÙØ¹)",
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
                            label: archived ? "Ø§Ø³ØªØ¹Ø§Ø¯Ø© Ù…Ù† Ø§Ù„Ø£Ø±Ø´ÙŠÙ" : "Ø£Ø±Ø´ÙØ©",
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
                            label: "Ø­Ø°Ù",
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
        className="mt-6 hidden w-full min-w-0 overflow-x-hidden rounded-xl border border-gray-200 bg-white shadow-sm lg:block"
        aria-busy={scopeListLoading}
      >
        <table className="w-full min-w-0 table-fixed divide-y divide-gray-200 text-sm [&_th]:break-words [&_td]:break-words">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">Ø±Ù‚Ù… Ø§Ù„ÙØ§ØªÙˆØ±Ø©</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">Ø¹Ø±Ø¶ Ø§Ù„Ø³Ø¹Ø±</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">ØªØ§Ø±ÙŠØ® Ø§Ù„Ø¥ØµØ¯Ø§Ø±</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">Ø§Ù„Ø§Ø³ØªØ­Ù‚Ø§Ù‚</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">Ø§Ù„Ø¹Ù…ÙŠÙ„</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">Ù…Ù† â† Ø¥Ù„Ù‰</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">Ø§Ù„Ø¥Ø¬Ù…Ø§Ù„ÙŠ</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">Ø§Ù„Ù…Ø¯ÙÙˆØ¹</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">Ø§Ù„Ø­Ø§Ù„Ø©</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">Ø§Ù„Ø¥Ø¬Ø±Ø§Ø¡Ø§Øª</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filteredInvoices.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-gray-500">
                  Ù„Ø§ ØªÙˆØ¬Ø¯ ÙÙˆØ§ØªÙŠØ± ÙÙŠ Ù‡Ø°Ø§ Ø§Ù„Ø¹Ø±Ø¶. Ø§Ø³ØªØ®Ø¯Ù… Â«ØªØ­ÙˆÙŠÙ„ Ø¥Ù„Ù‰ ÙØ§ØªÙˆØ±Ø©Â» Ù…Ù† Ø¹Ø±ÙˆØ¶ Ø§Ù„Ø£Ø³Ø¹Ø§Ø±ØŒ Ø£Ùˆ Â«Ø¥Ø¶Ø§ÙØ© ÙØ§ØªÙˆØ±Ø©Â»ØŒ Ø£Ùˆ ØºÙŠÙ‘Ø± Ø§Ù„ØªØµÙÙŠØ©.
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
                          Ù…Ø±ÙÙ‚Ø§Øª: {inv._count.attachments}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {inv.convertedFromQuote ? (
                        <span className="font-mono text-xs text-brand-dark">{inv.convertedFromQuote.quoteNumber}</span>
                      ) : (
                        <span className="text-gray-400">â€”</span>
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
                              label: "Ù…Ø¹Ø§ÙŠÙ†Ø©",
                              icon: <Eye className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />,
                              onClick: () => previewInvoicePdf(inv.id, inv.status === InvoiceStatus.PAID),
                              disabled: rowDisabled,
                            },
                            {
                              id: "edit-body",
                              label: "ØªØ¹Ø¯ÙŠÙ„",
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
                              id: "collection",
                              label: "Ø§Ù„ØªØ­ØµÙŠÙ„",
                              icon: <Wallet className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />,
                              onClick: () => openCollection(inv),
                              disabled: archived || rowDisabled,
                            },
                            {
                              id: "partial-claim",
                              label: "ØªØ¬Ø²ÙŠØ¦ Ø§Ù„ÙØ§ØªÙˆØ±Ø© / Ù…Ø·Ø§Ù„Ø¨Ø© Ø¬Ø²Ø¡ Ù…Ù† ÙØ§ØªÙˆØ±Ø©",
                              icon: <Split className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />,
                              onClick: () => setPartialClaimTarget(inv),
                              disabled: archived || rowDisabled || !canPartialClaim(inv),
                            },
                            {
                              id: "attachments",
                              label: "Ù…Ø³ØªÙ†Ø¯Ø§Øª Ù…Ø±Ø§ÙÙ‚Ø©",
                              icon: <Paperclip className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />,
                              onClick: () => void openAttachmentsModal(inv),
                              disabled: rowDisabled,
                            },
                            {
                              id: "mail",
                              label: "Ø¥Ø±Ø³Ø§Ù„",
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
                              label: "Ø¥Ø±Ø³Ø§Ù„ Ø¹Ø¨Ø± ÙˆØ§ØªØ³Ø§Ø¨",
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
                                    label: "Ø¥Ø±Ø³Ø§Ù„ Ù…Ø³ØªÙ†Ø¯ Ø§Ù„Ù…Ø±Ø³Ù„",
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
                                    label: "Ø¥Ø±Ø³Ø§Ù„ Ù…Ø³ØªÙ†Ø¯ Ø§Ù„Ù…Ø³ØªÙ„Ù…",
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
                              label: "ØªØ­Ù…ÙŠÙ„ PDF",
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
                              label: "ØªØ­Ù…ÙŠÙ„ Ø·Ù„Ø¨ Ø´Ø±Ø§Ø¡",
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
                                    label: "Ø¥Ø´Ø¹Ø§Ø± Ø¯Ø§Ø¦Ù† (Ø®ØµÙ…)",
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
                                    label: "Ø¥Ø´Ø¹Ø§Ø± Ù…Ø¯ÙŠÙ† (Ø±ÙØ¹)",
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
                              label: archived ? "Ø§Ø³ØªØ¹Ø§Ø¯Ø© Ù…Ù† Ø§Ù„Ø£Ø±Ø´ÙŠÙ" : "Ø£Ø±Ø´ÙØ©",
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
                              label: "Ø­Ø°Ù",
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
                aria-label="Ø¥ØºÙ„Ø§Ù‚"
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
                          {adjustmentModal.kind === "credit" ? "Ø¥Ø´Ø¹Ø§Ø± Ø¯Ø§Ø¦Ù† (Ø®ØµÙ…)" : "Ø¥Ø´Ø¹Ø§Ø± Ù…Ø¯ÙŠÙ† (Ø±ÙØ¹)"}
                        </h2>
                        <p className="mt-0.5 text-sm text-gray-600">
                          Ù„Ù„ÙØ§ØªÙˆØ±Ø©{" "}
                          <span className="font-mono font-semibold text-brand-dark">
                            {adjustmentModal.invoice.invoiceNumber}
                          </span>{" "}
                          â€” {adjustmentModal.invoice.client.name}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => closeAdjustmentModal()}
                        className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                        aria-label="Ø¥ØºÙ„Ø§Ù‚"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                    <div className="max-h-[min(80dvh,42rem)] space-y-4 overflow-y-auto px-6 py-5">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-800">Ø³Ø¨Ø¨ Ø§Ù„Ø¥Ø´Ø¹Ø§Ø±</label>
                        <textarea
                          value={adjustmentReason}
                          onChange={(e) => setAdjustmentReason(e.target.value)}
                          rows={3}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
                          placeholder="Ù…Ø«Ø§Ù„: Ø®ØµÙ… Ø¨Ø³Ø¨Ø¨ Ø¥Ø±Ø¬Ø§Ø¹ Ø¬Ø²Ø¦ÙŠØŒ Ø£Ùˆ Ø²ÙŠØ§Ø¯Ø© Ø±Ø³ÙˆÙ… Ø¥Ø¶Ø§ÙÙŠØ©â€¦"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-800">ØªØ§Ø±ÙŠØ® Ø§Ù„Ø¥ØµØ¯Ø§Ø±</label>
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
                              <th className="px-2 py-2 text-start font-semibold text-gray-700">âœ“</th>
                              <th className="px-2 py-2 text-start font-semibold text-gray-700">Ø§Ù„ÙˆØµÙ</th>
                              <th className="px-2 py-2 text-start font-semibold text-gray-700">ÙƒÙ…ÙŠØ©</th>
                              <th className="px-2 py-2 text-start font-semibold text-gray-700">Ø³Ø¹Ø±</th>
                              <th className="px-2 py-2 text-start font-semibold text-gray-700">Ø®ØµÙ…</th>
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
                                      HS {line.hsCode || "â€”"} Â· {line.origin || "â€”"}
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
                        Ù†Ø³Ø¨Ø© Ø§Ù„Ø¶Ø±ÙŠØ¨Ø© Ø§Ù„Ù…Ø·Ø¨Ù‚Ø© Ø¹Ù„Ù‰ Ø§Ù„Ø¥Ø´Ø¹Ø§Ø± Ù‡ÙŠ Ù†ÙØ³ Ù†Ø³Ø¨Ø© Ø§Ù„ÙØ§ØªÙˆØ±Ø© Ø§Ù„Ø£ØµÙ„ÙŠØ© ({adjustmentModal.invoice.taxRate}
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
                        Ø¥Ù„ØºØ§Ø¡
                      </button>
                      <button
                        type="button"
                        onClick={() => void submitAdjustmentNote()}
                        disabled={adjustmentSaving}
                        className="inline-flex items-center gap-2 rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-50"
                      >
                        {adjustmentSaving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                        {adjustmentSaving ? "Ø¬Ø§Ø±ÙŠ Ø§Ù„Ø­ÙØ¸â€¦" : "Ø¥Ù†Ø´Ø§Ø¡ Ø§Ù„Ø¥Ø´Ø¹Ø§Ø±"}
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
                          ? `ØªØ¹Ø¯ÙŠÙ„ ÙØ§ØªÙˆØ±Ø© ${editingInvoiceNumber}`
                          : docType === "STORAGE"
                            ? "Ø¥Ø¶Ø§ÙØ© ÙØ§ØªÙˆØ±Ø© ØªØ®Ø²ÙŠÙ†"
                            : docType === "SHIPPING"
                              ? "Ø¥Ø¶Ø§ÙØ© ÙØ§ØªÙˆØ±Ø© Ø´Ø­Ù†"
                              : "Ø¥Ø¶Ø§ÙØ© ÙØ§ØªÙˆØ±Ø©"}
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
                        aria-label="Ø¥ØºÙ„Ø§Ù‚"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>

                    <form onSubmit={(e) => void handleAddSubmit(e)} className="flex min-h-0 flex-1 flex-col">
                      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5 sm:py-5 [scrollbar-gutter:stable]">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="sm:col-span-2">
                            <p className="text-sm font-semibold text-brand-dark">Ù†ÙˆØ¹ Ø§Ù„Ù…Ø³ØªÙ†Ø¯</p>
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
                                ÙØ§ØªÙˆØ±Ø© (Ø§ÙØªØ±Ø§Ø¶ÙŠ)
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
                                ÙØ§ØªÙˆØ±Ø© ØªØ®Ø²ÙŠÙ†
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
                                ÙØ§ØªÙˆØ±Ø© Ø´Ø­Ù†
                              </button>
                            </div>
                            <p className="mt-2 text-xs text-gray-500">
                              Ø§Ù„ØªØ®Ø²ÙŠÙ†: Ø¥Ø¯Ø®Ø§Ù„ ÙØªØ±Ø© Ù…Ù†/Ø¥Ù„Ù‰ ÙŠØ¯ÙˆÙŠØ§Ù‹. Ø§Ù„Ø´Ø­Ù†: Ø§Ù„Ù…ÙØ±Ø³Ù„ = Ø§Ù„Ø¹Ù…ÙŠÙ„ (Ù‡Ø§ØªÙÙ‡ ÙŠÙØ³ØªÙ†Ø³Ø® ØªÙ„Ù‚Ø§Ø¦ÙŠØ§Ù‹ØŒ ÙƒÙ„ Ø§Ù„Ø­Ù‚ÙˆÙ„ Ù‚Ø§Ø¨Ù„Ø© Ù„Ù„ØªØ¹Ø¯ÙŠÙ„).
                            </p>
                          </div>
                          <div className="sm:col-span-2">
                            <p className="text-sm font-semibold text-brand-dark">Ù†ÙˆØ¹ Ø§Ù„ÙØ§ØªÙˆØ±Ø©</p>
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
                                Ù…Ø­Ù„ÙŠØ©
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
                                Ø¯ÙˆÙ„ÙŠØ©
                              </button>
                            </div>
                            <p className="mt-2 text-xs text-gray-500">
                              Ø§Ù„Ø¯ÙˆÙ„ÙŠØ©: ØªØªØ·Ù„Ø¨ HS Code ÙˆØ£ØµÙ„ Ø§Ù„Ø¨Ø¶Ø§Ø¹Ø© Ù„ÙƒÙ„ Ø¨Ù†Ø¯ØŒ ÙˆØªÙØ¸Ù‡Ø± Ù…Ø³Ø§Ø± Ø§Ù„Ø´Ø­Ù†. Ø§Ù„Ù…Ø­Ù„ÙŠØ©: Ø¨Ø¯ÙˆÙ† HS/OriginØŒ ÙˆØ§Ù„Ù…Ø³Ø§Ø± Ø§Ø®ØªÙŠØ§Ø±ÙŠ.
                            </p>
                          </div>
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">Ø§Ù„Ø¹Ù…Ù„Ø©</label>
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
                            <label className="mb-1 block text-sm font-medium text-gray-700">Ù†Ø³Ø¨Ø© Ø§Ù„Ø¶Ø±ÙŠØ¨Ø© (VAT) %</label>
                            <input
                              type="number"
                              inputMode="decimal"
                              min={0}
                              max={100}
                              step="any"
                              value={taxRate}
                              onChange={(e) => setTaxRate(e.target.value)}
                              placeholder="Ù…Ø«Ø§Ù„: 15"
                              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                              dir="ltr"
                              lang="en"
                            />
                          </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">ØªØ§Ø±ÙŠØ® Ø§Ù„ÙØ§ØªÙˆØ±Ø©</label>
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
                                <p className="text-sm font-semibold text-gray-800">Ø¥Ø¶Ø§ÙØ© Ø³Ø±ÙŠØ¹Ø©</p>
                                <button
                                  type="button"
                                  onClick={() => setQuickAddOpen(false)}
                                  className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100"
                                  aria-label="Ø¥ØºÙ„Ø§Ù‚"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </div>
                              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                <div>
                                  <label className="mb-1 block text-sm font-medium text-gray-700">Ø§Ø³Ù… Ø§Ù„Ø¹Ù…ÙŠÙ„</label>
                                  <input
                                    value={quickAddName}
                                    onChange={(e) => setQuickAddName(e.target.value)}
                                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                    placeholder="Ù…Ø«Ø§Ù„: Ø´Ø±ÙƒØ© TAMZ"
                                    required
                                  />
                                </div>
                                <div>
                                  <label className="mb-1 block text-sm font-medium text-gray-700">Ø±Ù‚Ù… Ø§Ù„ØªÙˆØ§ØµÙ„</label>
                                  <input
                                    value={quickAddContact}
                                    onChange={(e) => setQuickAddContact(e.target.value)}
                                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                    placeholder="+966â€¦"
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
                                  {quickAddSaving ? "Ø¬Ø§Ø±ÙŠ Ø§Ù„Ø¥Ø¶Ø§ÙØ©â€¦" : "Ø¥Ø¶Ø§ÙØ©"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setQuickAddOpen(false)}
                                  className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                                >
                                  Ø¥Ù„ØºØ§Ø¡
                                </button>
                              </div>
                            </div>
                          ) : null}
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">ØªØ§Ø±ÙŠØ® Ø§Ù„Ø§Ø³ØªØ­Ù‚Ø§Ù‚</label>
                            <input
                              type="date"
                              value={dueDate}
                              onChange={(e) => setDueDate(e.target.value)}
                              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">Ù…Ù„Ø§Ø­Ø¸Ø§Øª (Ø§Ø®ØªÙŠØ§Ø±ÙŠ)</label>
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
                            <p className="text-sm font-semibold text-brand-dark">ÙØªØ±Ø© Ø§Ù„ØªØ®Ø²ÙŠÙ†</p>
                            <p className="mt-1 text-xs text-gray-600">Ø£Ø¯Ø®Ù„ ØªÙˆØ§Ø±ÙŠØ® Ø¨Ø¯Ø§ÙŠØ© ÙˆÙ†Ù‡Ø§ÙŠØ© Ø§Ù„ÙØªØ±Ø© ÙŠØ¯ÙˆÙŠØ§Ù‹.</p>
                            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                              <div>
                                <label className="mb-1 block text-sm font-medium text-gray-700">Ù…Ù† ØªØ§Ø±ÙŠØ®</label>
                                <input
                                  type="date"
                                  value={periodFrom}
                                  onChange={(e) => setPeriodFrom(e.target.value)}
                                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                  required
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-sm font-medium text-gray-700">Ø¥Ù„Ù‰ ØªØ§Ø±ÙŠØ®</label>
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
                            <p className="text-sm font-semibold text-brand-dark">Ø¨ÙŠØ§Ù†Ø§Øª Ø§Ù„Ø´Ø­Ù† (Ø§Ù„Ù…ÙØ±Ø³Ù„ / Ø§Ù„Ù…Ø³ØªÙ„Ù…)</p>
                            <p className="mt-1 text-xs text-gray-600">
                              Ø§Ø®ØªØ± Ù…Ø§ Ø¥Ø°Ø§ ÙƒØ§Ù† Ø§Ù„Ø¹Ù…ÙŠÙ„ Ù‡Ùˆ Ø§Ù„Ù…ÙØ±Ø³Ù„ Ø£Ùˆ Ø§Ù„Ù…Ø³ØªÙ„Ù…. Ø§ÙØªØ±Ø§Ø¶ÙŠØ§Ù‹ Ø§Ù„Ø¹Ù…ÙŠÙ„ = Ø§Ù„Ù…Ø³ØªÙ„Ù….
                            </p>
                            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                              <div>
                                <label className="mb-1 block text-sm font-medium text-gray-700">Ø§Ù„Ø¹Ù…ÙŠÙ„ Ù‡Ùˆ</label>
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
                                  <option value="RECEIVER">Ø§Ù„Ù…Ø³ØªÙ„Ù… (Ø§ÙØªØ±Ø§Ø¶ÙŠ)</option>
                                  <option value="SENDER">Ø§Ù„Ù…ÙØ±Ø³Ù„</option>
                                </select>
                              </div>
                              <div>
                                <label className="mb-1 block text-sm font-medium text-gray-700">
                                  {shippingClientRole === "SENDER" ? "Ø§Ù„Ù…ÙØ±Ø³Ù„ (Ø§Ù„Ø¹Ù…ÙŠÙ„)" : "Ø§Ù„Ù…Ø³ØªÙ„Ù… (Ø§Ù„Ø¹Ù…ÙŠÙ„)"}
                                </label>
                                <input
                                  value={selectedClient?.company ? `${selectedClient.name} (${selectedClient.company})` : (selectedClient?.name ?? "â€”")}
                                  readOnly
                                  className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-gray-700"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-sm font-medium text-gray-700">
                                  {shippingClientRole === "SENDER" ? "Ù‡Ø§ØªÙ Ø§Ù„Ù…ÙØ±Ø³Ù„" : "Ù‡Ø§ØªÙ Ø§Ù„Ù…ÙØ±Ø³Ù„ (ØºÙŠØ± Ø§Ù„Ø¹Ù…ÙŠÙ„)"}
                                </label>
                                <input
                                  value={senderPhone}
                                  onChange={(e) => {
                                    setSenderPhoneTouched(true);
                                    setSenderPhone(e.target.value);
                                  }}
                                  placeholder={selectedClientPhone ? "" : "Ù„Ø§ ÙŠÙˆØ¬Ø¯ Ø±Ù‚Ù… Ù„Ù„Ù…ÙØ±Ø³Ù„ â€” Ø£Ø¯Ø®Ù„Ù‡ ÙŠØ¯ÙˆÙŠØ§Ù‹"}
                                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                  dir="ltr"
                                  lang="en"
                                />
                                {shippingClientRole === "SENDER" ? (
                                  !selectedClientPhone ? (
                                    <p className="mt-1 text-xs text-amber-700">Ù„Ø§ ÙŠÙˆØ¬Ø¯ Ø±Ù‚Ù… ØªÙˆØ§ØµÙ„ Ù…Ø­ÙÙˆØ¸ Ù„Ù‡Ø°Ø§ Ø§Ù„Ø¹Ù…ÙŠÙ„.</p>
                                  ) : (
                                    <p className="mt-1 text-xs text-gray-500">ØªÙ… Ø§Ø³ØªÙ†Ø³Ø§Ø® Ø§Ù„Ø±Ù‚Ù… Ù…Ù† Ù…Ù„Ù Ø§Ù„Ø¹Ù…ÙŠÙ„ â€” ÙŠÙ…ÙƒÙ†Ùƒ ØªØ¹Ø¯ÙŠÙ„Ù‡.</p>
                                  )
                                ) : (
                                  <p className="mt-1 text-xs text-gray-500">Ø£Ø¯Ø®Ù„ Ø±Ù‚Ù… Ø§Ù„Ù…ÙØ±Ø³Ù„ ÙŠØ¯ÙˆÙŠØ§Ù‹ (Ø§Ù„Ø¹Ù…ÙŠÙ„ Ù‡Ù†Ø§ Ù‡Ùˆ Ø§Ù„Ù…Ø³ØªÙ„Ù…).</p>
                                )}
                              </div>
                              <div>
                                <label className="mb-1 block text-sm font-medium text-gray-700">
                                  Ø§Ø³Ù… Ø§Ù„Ù…Ø³ØªÙ„Ù…{shippingClientRole === "RECEIVER" ? " (Ø§Ù„Ø¹Ù…ÙŠÙ„)" : ""}
                                </label>
                                <input
                                  value={receiverName}
                                  onChange={(e) => {
                                    setReceiverTouched(true);
                                    setReceiverName(e.target.value);
                                  }}
                                  placeholder="Ø§Ø³Ù… Ø§Ù„Ù…Ø³ØªÙ„Ù…"
                                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                  required
                                  readOnly={shippingClientRole === "RECEIVER"}
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-sm font-medium text-gray-700">
                                  Ø±Ù‚Ù… ØªÙˆØ§ØµÙ„ Ø§Ù„Ù…Ø³ØªÙ„Ù…{shippingClientRole === "RECEIVER" ? " (Ø§Ù„Ø¹Ù…ÙŠÙ„)" : ""}
                                </label>
                                <input
                                  value={receiverPhone}
                                  onChange={(e) => {
                                    setReceiverTouched(true);
                                    setReceiverPhone(e.target.value);
                                  }}
                                  placeholder="+966â€¦"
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
                            <p className="text-sm font-semibold text-brand-dark">Ù…Ø³Ø§Ø± Ø§Ù„Ø´Ø­Ù† (Ù…Ù† / Ø¥Ù„Ù‰)</p>
                            {operatingCountries.length === 0 ? (
                              <p className="mt-2 text-sm text-amber-800">
                                Ù„Ø§ ØªÙˆØ¬Ø¯ Ø¯ÙˆÙ„ Ù…Ø¹ØªÙ…Ø¯Ø©. Ø§ÙØªØ­{" "}
                                <a href="/dashboard/settings" className="font-semibold underline hover:text-brand-dark">
                                  Ø§Ù„Ø¥Ø¹Ø¯Ø§Ø¯Ø§Øª
                                </a>{" "}
                                ÙˆØ£Ø¶Ù Ø¯ÙˆÙ„Ø§Ù‹ Ø£ÙˆÙ„Ø§Ù‹.
                              </p>
                            ) : (
                              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                              <div className="space-y-3 rounded-md border border-white/80 bg-white/90 p-3 shadow-sm">
                                <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Ù…Ù†</p>
                                <div>
                                  <label className="mb-1 block text-xs font-medium text-gray-700">Ø§Ù„Ø¯ÙˆÙ„Ø©</label>
                                  <select
                                    value={addFromCountry}
                                    onChange={(e) => setAddFromCountry(e.target.value)}
                                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                  >
                                    <option value="">â€” Ø§Ø®ØªØ± Ø§Ù„Ø¯ÙˆÙ„Ø© â€”</option>
                                    {operatingCountries.map((c) => (
                                      <option key={c} value={c}>
                                        {c}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="mb-1 block text-xs font-medium text-gray-700">
                                    Ø§Ù„Ù…Ø¯ÙŠÙ†Ø© <span className="font-normal text-gray-500">(Ø§Ø®ØªÙŠØ§Ø±ÙŠ)</span>
                                  </label>
                                  <input
                                    type="text"
                                    value={addFromCity}
                                    onChange={(e) => setAddFromCity(e.target.value)}
                                    placeholder="Ù…Ø«Ø§Ù„: Ø§Ù„Ø±ÙŠØ§Ø¶"
                                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                  />
                                </div>
                              </div>
                              <div className="space-y-3 rounded-md border border-white/80 bg-white/90 p-3 shadow-sm">
                                <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Ø¥Ù„Ù‰</p>
                                <div>
                                  <label className="mb-1 block text-xs font-medium text-gray-700">Ø§Ù„Ø¯ÙˆÙ„Ø©</label>
                                  <select
                                    value={addToCountry}
                                    onChange={(e) => setAddToCountry(e.target.value)}
                                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                  >
                                    <option value="">â€” Ø§Ø®ØªØ± Ø§Ù„Ø¯ÙˆÙ„Ø© â€”</option>
                                    {operatingCountries.map((c) => (
                                      <option key={`to-${c}`} value={c}>
                                        {c}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="mb-1 block text-xs font-medium text-gray-700">
                                    Ø§Ù„Ù…Ø¯ÙŠÙ†Ø© <span className="font-normal text-gray-500">(Ø§Ø®ØªÙŠØ§Ø±ÙŠ)</span>
                                  </label>
                                  <input
                                    type="text"
                                    value={addToCity}
                                    onChange={(e) => setAddToCity(e.target.value)}
                                    placeholder="Ù…Ø«Ø§Ù„: Ø§Ù„Ø®Ø¨Ø±"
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
                              <p className="text-sm font-semibold text-brand-dark">Ù…Ø³Ø§Ø± Ø§Ù„Ø´Ø­Ù† (Ø§Ø®ØªÙŠØ§Ø±ÙŠ)</p>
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
                                {routeEnabled ? "Ø¥Ø®ÙØ§Ø¡ Ø§Ù„Ù…Ø³Ø§Ø±" : "Ø¥Ø¶Ø§ÙØ© Ù…Ø³Ø§Ø±"}
                              </button>
                            </div>
                            {routeEnabled ? (
                              operatingCountries.length === 0 ? (
                                <p className="mt-2 text-sm text-amber-800">
                                  Ù„Ø§ ØªÙˆØ¬Ø¯ Ø¯ÙˆÙ„ Ù…Ø¹ØªÙ…Ø¯Ø©. Ø§ÙØªØ­{" "}
                                  <a href="/dashboard/settings" className="font-semibold underline hover:text-brand-dark">
                                    Ø§Ù„Ø¥Ø¹Ø¯Ø§Ø¯Ø§Øª
                                  </a>{" "}
                                  ÙˆØ£Ø¶Ù Ø¯ÙˆÙ„Ø§Ù‹ Ø£ÙˆÙ„Ø§Ù‹.
                                </p>
                              ) : (
                                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                                  <div className="space-y-3 rounded-md border border-white/80 bg-white/90 p-3 shadow-sm">
                                    <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Ù…Ù†</p>
                                    <div>
                                      <label className="mb-1 block text-xs font-medium text-gray-700">Ø§Ù„Ø¯ÙˆÙ„Ø©</label>
                                      <select
                                        value={addFromCountry}
                                        onChange={(e) => setAddFromCountry(e.target.value)}
                                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                      >
                                        <option value="">â€” Ø§Ø®ØªØ± Ø§Ù„Ø¯ÙˆÙ„Ø© â€”</option>
                                        {operatingCountries.map((c) => (
                                          <option key={c} value={c}>
                                            {c}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    <div>
                                      <label className="mb-1 block text-xs font-medium text-gray-700">
                                        Ø§Ù„Ù…Ø¯ÙŠÙ†Ø© <span className="font-normal text-gray-500">(Ø§Ø®ØªÙŠØ§Ø±ÙŠ)</span>
                                      </label>
                                      <input
                                        type="text"
                                        value={addFromCity}
                                        onChange={(e) => setAddFromCity(e.target.value)}
                                        placeholder="Ù…Ø«Ø§Ù„: Ø§Ù„Ø±ÙŠØ§Ø¶"
                                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                      />
                                    </div>
                                  </div>
                                  <div className="space-y-3 rounded-md border border-white/80 bg-white/90 p-3 shadow-sm">
                                    <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Ø¥Ù„Ù‰</p>
                                    <div>
                                      <label className="mb-1 block text-xs font-medium text-gray-700">Ø§Ù„Ø¯ÙˆÙ„Ø©</label>
                                      <select
                                        value={addToCountry}
                                        onChange={(e) => setAddToCountry(e.target.value)}
                                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                      >
                                        <option value="">â€” Ø§Ø®ØªØ± Ø§Ù„Ø¯ÙˆÙ„Ø© â€”</option>
                                        {operatingCountries.map((c) => (
                                          <option key={`to-${c}`} value={c}>
                                            {c}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    <div>
                                      <label className="mb-1 block text-xs font-medium text-gray-700">
                                        Ø§Ù„Ù…Ø¯ÙŠÙ†Ø© <span className="font-normal text-gray-500">(Ø§Ø®ØªÙŠØ§Ø±ÙŠ)</span>
                                      </label>
                                      <input
                                        type="text"
                                        value={addToCity}
                                        onChange={(e) => setAddToCity(e.target.value)}
                                        placeholder="Ù…Ø«Ø§Ù„: Ø§Ù„Ø®Ø¨Ø±"
                                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                      />
                                    </div>
                                  </div>
                                </div>
                              )
                            ) : (
                              <p className="mt-2 text-sm text-gray-600">Ø§Ù„Ù…Ø³Ø§Ø± ØºÙŠØ± Ù…Ø·Ù„ÙˆØ¨ Ù„Ù„ÙØ§ØªÙˆØ±Ø© Ø§Ù„Ù…Ø­Ù„ÙŠØ©.</p>
                            )}
                          </div>
                        )}

                        <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50/80 p-3">
                          <p className="text-sm font-medium text-gray-800">Ù…Ù„Ø®Øµ Ø§Ù„Ø¨Ù†ÙˆØ¯</p>
                          <p className="mt-1 text-xs text-gray-600">
                            {!isSar ? (
                              <>
                                Ù…Ø¬Ù…ÙˆØ¹ Ø§Ù„ÙƒÙ…ÙŠØ§Øª:{" "}
                                <span className="font-semibold tabular-nums">{formatNumber(sumQty)}</span>
                                {" â€” "}
                              </>
                            ) : null}
                            Ø§Ù„Ø¥Ø¬Ù…Ø§Ù„ÙŠ Ù‚Ø¨Ù„ Ø§Ù„Ø¶Ø±ÙŠØ¨Ø©:{" "}
                            <span className="font-semibold tabular-nums">
                              {formatDecimal(grandLineTotal, 2)} {currency}
                            </span>
                            {computedTotalDiscount > 0 ? (
                              <>
                                {" â€” "}
                                Ø¥Ø¬Ù…Ø§Ù„ÙŠ Ø§Ù„Ø®ØµÙ…:{" "}
                                <span className="font-semibold tabular-nums">
                                  {formatDecimal(computedTotalDiscount, 2)} {currency}
                                </span>
                              </>
                            ) : null}
                            {" â€” "}
                            Ø§Ù„Ø¶Ø±ÙŠØ¨Ø©:{" "}
                            <span className="font-semibold tabular-nums">
                              {formatDecimal(addModalTaxAmount, 2)} {currency}
                            </span>
                            {" â€” "}
                            Ø§Ù„Ø¥Ø¬Ù…Ø§Ù„ÙŠ Ø´Ø§Ù…Ù„ Ø§Ù„Ø¶Ø±ÙŠØ¨Ø©:{" "}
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
                                <th className="min-w-0 px-2 py-2.5 text-right break-words">Ø§Ù„ÙˆØµÙ</th>
                      {isInternational ? (
                                  <>
                          <th className="w-40 whitespace-nowrap px-2 py-2.5 text-center">HS Code</th>
                          <th className="w-28 whitespace-nowrap px-2 py-2.5 text-right">Ø£ØµÙ„ Ø§Ù„Ø¨Ø¶Ø§Ø¹Ø©</th>
                                  </>
                                ) : null}
                                <th className="w-28 whitespace-nowrap px-2 py-2.5 text-center">Ø³Ø¹Ø± Ø§Ù„ÙˆØ­Ø¯Ø©</th>
                                <th className="w-24 whitespace-nowrap px-2 py-2.5 text-center">Ø§Ù„ÙƒÙ…ÙŠØ©</th>
                                <th className="w-24 whitespace-nowrap px-2 py-2.5 text-center">Ø§Ù„Ø®ØµÙ…</th>
                                <th className="w-32 whitespace-nowrap px-2 py-2.5 text-center">Ø¥Ø¬Ù…Ø§Ù„ÙŠ Ø§Ù„Ø¨Ù†Ø¯</th>
                                <th className="w-14 px-1 py-2.5 text-center" aria-label="Ø­Ø°Ù" />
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
                                      placeholder="ÙˆØµÙ Ø§Ù„Ø¨Ù†Ø¯"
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
                                          placeholder="Ø§Ù„ØµÙŠÙ†â€¦"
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
                                        title="Ø­Ø°Ù Ø§Ù„Ø³Ø·Ø±"
                                        aria-label="Ø­Ø°Ù Ø§Ù„Ø³Ø·Ø±"
                                        onClick={() => setLines((prev) => prev.filter((x) => x.key !== line.key))}
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    ) : (
                                      <span className="inline-block w-8 text-center text-gray-300">â€”</span>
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
                                        Ù…Ø¬Ù…ÙˆØ¹ Ø§Ù„ÙƒÙ…ÙŠØ§Øª:{" "}
                                        <span className="tabular-nums font-bold" dir="ltr" lang="en">
                                          {formatNumber(sumQty)}
                                        </span>
                                      </span>
                                      <span className="flex flex-wrap items-center gap-2">
                                        <label
                                          htmlFor="invoice-add-total-weight-kg"
                                          className="font-semibold whitespace-nowrap"
                                        >
                                          Ø§Ù„ÙˆØ²Ù† Ø§Ù„Ø¥Ø¬Ù…Ø§Ù„ÙŠ (ÙƒØ¬Ù…)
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
                                    Ø¨Ù†Ø¯ #{idx + 1}
                                  </span>
                                  {lines.length > 1 ? (
                                    <button
                                      type="button"
                                      className="inline-flex rounded-md p-1.5 text-red-600 hover:bg-red-50"
                                      aria-label="Ø­Ø°Ù Ø§Ù„Ø³Ø·Ø±"
                                      title="Ø­Ø°Ù Ø§Ù„Ø³Ø·Ø±"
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
                                      Ø§Ù„ÙˆØµÙ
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
                                      placeholder="ÙˆØµÙ Ø§Ù„Ø¨Ù†Ø¯"
                                      className="w-full min-w-0 rounded-md border border-gray-300 px-2 py-1.5 text-sm focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                      list="invoice-hs-desc-list"
                                    />
                                  </div>
                                  <div>
                                    <label className="mb-1 block text-xs font-medium text-gray-700">
                                      Ø³Ø¹Ø± Ø§Ù„ÙˆØ­Ø¯Ø©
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
                                      Ø§Ù„ÙƒÙ…ÙŠØ©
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
                                      Ø¥Ø¬Ù…Ø§Ù„ÙŠ Ø§Ù„Ø¨Ù†Ø¯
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
                                        Ø£ØµÙ„ Ø§Ù„Ø¨Ø¶Ø§Ø¹Ø©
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
                                        placeholder="Ø§Ù„ØµÙŠÙ†â€¦"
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
                                    Ù…Ø¬Ù…ÙˆØ¹ Ø§Ù„ÙƒÙ…ÙŠØ§Øª:{" "}
                                    <span className="tabular-nums font-bold" dir="ltr" lang="en">
                                      {formatNumber(sumQty)}
                                    </span>
                                  </span>
                                  <span className="flex flex-wrap items-center gap-2">
                                    <label className="font-semibold whitespace-nowrap">
                                      Ø§Ù„ÙˆØ²Ù† Ø§Ù„Ø¥Ø¬Ù…Ø§Ù„ÙŠ (ÙƒØ¬Ù…)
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
                              Ø§Ù„ÙˆØ²Ù† Ø§Ù„Ø¥Ø¬Ù…Ø§Ù„ÙŠ ({internationalWeightUnit})
                              {internationalWeightRequired ? <span className="text-red-500"> *</span> : null}
                            </label>
                            <input
                              type="number"
                              inputMode="decimal"
                              min={0}
                              step="any"
                              value={addInternationalWeight}
                              onChange={(e) => setAddInternationalWeight(e.target.value)}
                              placeholder="Ù…Ø«Ø§Ù„: 1250.5"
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
                          + Ø¥Ø¶Ø§ÙØ© Ø¨Ù†Ø¯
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
                          Ø®ØµÙ… Ù‚ÙŠÙ…Ø© Ø§Ù„Ø¶Ø±ÙŠØ¨Ø© Ù…Ù† Ø§Ù„Ø¥Ø¬Ù…Ø§Ù„ÙŠ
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
                          Ø¥Ù„ØºØ§Ø¡
                        </button>
                        <button
                          type="submit"
                          disabled={addSaving}
                          className="rounded-lg bg-brand-light px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                        >
                          {addSaving ? "Ø¬Ø§Ø±ÙŠ Ø§Ù„Ø­ÙØ¸â€¦" : editingInvoiceId ? "Ø­ÙØ¸ Ø§Ù„ØªØ¹Ø¯ÙŠÙ„Ø§Øª" : "Ø­ÙØ¸"}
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
                            ØªØ£ÙƒÙŠØ¯ Ø§Ù„Ø­ÙØ¸
                          </h3>
                          <p className="mt-3 text-sm text-gray-700">Ù‡Ù„ Ø£Ù†Øª Ù…ØªØ£ÙƒØ¯ Ù…Ù† Ø¨ÙŠØ§Ù†Ø§Øª Ø§Ù„ÙØ§ØªÙˆØ±Ø©ØŸ</p>
                          <div className="mt-6 flex flex-wrap justify-end gap-2">
                            <button
                              type="button"
                              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                              onClick={() => setAddSaveConfirmOpen(false)}
                            >
                              Ø¥Ù„ØºØ§Ø¡
                            </button>
                            <button
                              type="button"
                              disabled={addSaving}
                              className="rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                              onClick={() => void executeAddInvoiceSave()}
                            >
                              {addSaving ? "Ø¬Ø§Ø±ÙŠ Ø§Ù„Ø­ÙØ¸â€¦" : "ØªØ£ÙƒÙŠØ¯ Ø§Ù„Ø­ÙØ¸"}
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
                aria-label="Ø¥ØºÙ„Ø§Ù‚"
                onClick={closeAttachmentsModal}
              />
              <div className="relative z-10 max-h-[min(90vh,40rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 id="invoice-attachments-title" className="text-lg font-semibold text-brand-dark">
                      Ù…Ø³ØªÙ†Ø¯Ø§Øª Ù…Ø±Ø§ÙÙ‚Ø©
                    </h3>
                    <p className="mt-1 font-mono text-sm text-gray-600" dir="ltr" lang="en">
                      {attachmentsInvoice.invoiceNumber}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeAttachmentsModal}
                    className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                    aria-label="Ø¥ØºÙ„Ø§Ù‚"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <p className="mt-4 text-xs leading-relaxed text-gray-600">
                  ØµÙˆØ± Ø£Ùˆ PDF Ø¨Ø³ÙŠØ·Ø© Ù…Ø±Ø§ÙÙ‚Ø© Ù„Ù„ÙØ§ØªÙˆØ±Ø©. Ø§Ù„Ø­Ø¯:{" "}
                  <strong>{Math.round(INVOICE_ATTACHMENT_MAX_BYTES / (1024 * 1024))} Ù…ÙŠØ¬Ø§Ø¨Ø§ÙŠØª</strong> Ù„ÙƒÙ„ Ù…Ù„ÙØŒ
                  ÙˆØ¥Ø¬Ù…Ø§Ù„ÙŠ{" "}
                  <strong>{INVOICE_ATTACHMENT_MAX_PER_INVOICE}</strong> Ù…Ù„ÙØ§Øª ÙƒØ­Ø¯ Ø£Ù‚ØµÙ‰. Ø§Ù„ØªØ®Ø²ÙŠÙ† Ø­Ø§Ù„ÙŠØ§Ù‹ Ø¹Ù„Ù‰
                  Ø§Ù„Ø®Ø§Ø¯Ù…Ø› ÙŠÙ…ÙƒÙ† Ù„Ø§Ø­Ù‚Ø§Ù‹ Ø±Ø¨Ø· ØªØ®Ø²ÙŠÙ† S3 Ø¯ÙˆÙ† ØªØºÙŠÙŠØ± ÙˆØ§Ø¬Ù‡Ø© Ø§Ù„Ø§Ø³ØªØ®Ø¯Ø§Ù….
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
                    Ø¥Ø¶Ø§ÙØ© Ù…Ù„ÙØ§Øª
                  </button>
                  <span className="self-center text-xs text-gray-500">
                    {attachmentRows.length} / {INVOICE_ATTACHMENT_MAX_PER_INVOICE}
                  </span>
                  {attachmentsInvoice && attachmentRows.length > 0 ? (
                    <a
                      href={`/api/invoices/${attachmentsInvoice.id}/attachments/download-all`}
                      className="inline-flex items-center rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                    >
                      ØªÙ†Ø²ÙŠÙ„ Ø§Ù„ÙƒÙ„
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
                      Ù„Ø§ ØªÙˆØ¬Ø¯ Ù…Ø±ÙÙ‚Ø§Øª Ø¨Ø¹Ø¯.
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
                              {formatAttachmentSize(a.sizeBytes)} Â·{" "}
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
                              Ø¹Ø±Ø¶
                            </a>
                            <a
                              href={`/api/invoices/${attachmentsInvoice.id}/attachments/${a.id}?download=1`}
                              className="text-xs font-medium text-gray-600 hover:underline"
                              download
                            >
                              ØªÙ†Ø²ÙŠÙ„
                            </a>
                            <button
                              type="button"
                              onClick={() => void handleDeleteInvoiceAttachment(a.id)}
                              disabled={attachmentsBusy}
                              className="rounded p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50"
                              title="Ø­Ø°Ù"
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
          documentLabel="Ø§Ù„ÙØ§ØªÙˆØ±Ø©"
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
        const name = kind === "receiver" ? receiverName || "Ø§Ù„Ù…Ø³ØªÙ„Ù…" : inv.client.name;
        const phone = kind === "receiver" ? receiverPhone : senderPhone;
        const phoneIsSaved = Boolean(phone);
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        const previewUrl = `${origin}/api/public/invoices/${inv.id}/receipts/pdf?kind=${kind}`;
        return (
          <ReceiptWhatsAppPreviewDialog
            open
            titleAr={kind === "sender" ? "Ø¥Ø±Ø³Ø§Ù„ Ø³Ù†Ø¯ Ø§Ù„Ù…Ø±Ø³Ù„" : "Ø¥Ø±Ø³Ø§Ù„ Ø³Ù†Ø¯ Ø§Ù„Ù…Ø³ØªÙ„Ù…"}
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

      {collectionTarget ? (
        <InvoiceCollectionDialog
          invoice={{
            id: collectionTarget.id,
            invoiceNumber: collectionTarget.invoiceNumber,
            total: collectionTarget.total,
            amountPaid: collectionTarget.amountPaid,
            currency: collectionTarget.currency,
            dueDate: collectionTarget.dueDate,
            notes: collectionTarget.notes,
            status: collectionTarget.status,
            installments: collectionTarget.installments,
            client: {
              name: collectionTarget.client.name,
              company: collectionTarget.client.company,
            },
          }}
          onClose={() => setCollectionTarget(null)}
          onSaved={() => void refreshList(listScope)}
        />
      ) : null}
    </div>
  );
}
