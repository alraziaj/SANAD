import { computePurchaseTotals, safePurchaseNumber, type PurchaseTotalsItem } from "@/backend/purchases/purchase-totals";

export const LINKED_SALES_INVOICE_ITEM_PREFIX = "من المبيعات —";

export function linkedSalesInvoiceItemDescription(invoiceNumber: string): string {
  return `${LINKED_SALES_INVOICE_ITEM_PREFIX} ${invoiceNumber}`;
}

export function isLinkedSalesInvoiceSyncItem(description: string | null | undefined): boolean {
  return String(description ?? "").trim().startsWith(LINKED_SALES_INVOICE_ITEM_PREFIX);
}

/** Parse sales invoice number from a synced purchase line or notes. */
export function extractReferencedSalesInvoiceNumber(input: {
  notes?: string | null;
  items?: Array<{ description?: string | null }>;
}): string | null {
  for (const item of input.items ?? []) {
    const desc = String(item.description ?? "").trim();
    if (!isLinkedSalesInvoiceSyncItem(desc)) continue;
    const num = desc.slice(LINKED_SALES_INVOICE_ITEM_PREFIX.length).trim();
    if (num) return num;
  }
  const notes = String(input.notes ?? "").trim();
  const notesMatch = notes.match(/مرتبطة بفاتورة مبيعات\s+(\S+)/);
  if (notesMatch?.[1]) return notesMatch[1];
  return null;
}

export type PurchaseLineLike = { description: string; total: number; vatApplicable?: boolean };

export function extractUserNonVatLines(
  items: PurchaseLineLike[],
): Array<{ description: string; amount: number }> {
  return items
    .filter((x) => !isLinkedSalesInvoiceSyncItem(x.description) && !x.vatApplicable)
    .map((x) => ({
      description: String(x.description ?? "").trim(),
      amount: Math.max(0, Number(x.total) || 0),
    }))
    .filter((x) => x.description && x.amount > 0);
}

export function sumUserNonVatTotal(items: PurchaseLineLike[]): number {
  return extractUserNonVatLines(items).reduce((s, l) => s + l.amount, 0);
}

export function extractUserTaxableExtra(items: PurchaseLineLike[]): {
  taxableInputMode: "INCLUSIVE_TOTAL" | "VAT_ONLY";
  taxableAmount: number;
} | null {
  const line = items.find((x) => !isLinkedSalesInvoiceSyncItem(x.description) && x.vatApplicable);
  if (!line) return null;
  const amount = Math.max(0, Number(line.total) || 0);
  if (amount <= 0) return null;
  const desc = String(line.description ?? "");
  return {
    taxableInputMode: desc.includes("ضريبة فقط") ? "VAT_ONLY" : "INCLUSIVE_TOTAL",
    taxableAmount: amount,
  };
}

export type LinkedInvoiceAmounts = {
  invoiceNumber: string;
  subtotal: number;
  taxAmount: number;
  total: number;
  taxRate: number;
};

export function buildLinkedPurchasePayload(args: {
  invoice: LinkedInvoiceAmounts;
  syncDescription: string;
  userTaxRate: number;
  taxableInputMode?: "INCLUSIVE_TOTAL" | "VAT_ONLY" | "NON_TAX_INVOICE";
  taxableAmount?: number;
  nonVatLines?: Array<{ description: string; amount: number }>;
}) {
  const userComputed = computePurchaseTotals({
    taxRate: args.userTaxRate,
    taxableInputMode: args.taxableInputMode,
    taxableAmount: args.taxableAmount,
    nonVatLines: args.nonVatLines,
  });

  const hasUserTaxable =
    (args.taxableInputMode === "VAT_ONLY" || args.taxableInputMode === "INCLUSIVE_TOTAL") &&
    (userComputed.taxAmount > 0 || userComputed.taxableTotal > 0);

  const items: PurchaseTotalsItem[] = [
    {
      description: args.syncDescription,
      vatApplicable: args.invoice.taxRate > 0,
      quantity: 1,
      unitPrice: args.invoice.subtotal,
      total: args.invoice.subtotal,
      sortOrder: 0,
    },
    ...userComputed.itemsToCreate.map((item, idx) => ({
      ...item,
      sortOrder: idx + 1,
    })),
  ];

  return {
    subtotal: args.invoice.subtotal + userComputed.subtotal,
    taxAmount: args.invoice.taxAmount + userComputed.taxAmount,
    total: args.invoice.total + userComputed.total,
    taxRate: hasUserTaxable ? args.userTaxRate : args.invoice.taxRate,
    items,
  };
}

export function buildLinkedPurchasePayloadFromExistingItems(args: {
  invoice: LinkedInvoiceAmounts;
  syncDescription: string;
  existingItems: PurchaseLineLike[];
  existingTaxRate: number;
}) {
  const userNonVat = extractUserNonVatLines(args.existingItems);
  const userTaxable = extractUserTaxableExtra(args.existingItems);

  return buildLinkedPurchasePayload({
    invoice: args.invoice,
    syncDescription: args.syncDescription,
    userTaxRate: userTaxable ? args.existingTaxRate : args.invoice.taxRate,
    taxableInputMode: userTaxable?.taxableInputMode ?? "NON_TAX_INVOICE",
    taxableAmount: userTaxable?.taxableAmount ?? 0,
    nonVatLines: userNonVat,
  });
}

export function linkedPurchaseExtraTaxAmount(
  purchaseTaxAmount: number,
  invoiceTaxAmount: number,
): number {
  return Math.max(0, (Number(purchaseTaxAmount) || 0) - (Number(invoiceTaxAmount) || 0));
}

export function linkedPurchaseExtraAmounts(
  purchase: { subtotal: unknown; taxAmount: unknown; total: unknown; items: PurchaseLineLike[] },
  invoice: { subtotal: unknown; taxAmount: unknown; total: unknown },
) {
  const invSub = safePurchaseNumber(invoice.subtotal);
  const invTax = safePurchaseNumber(invoice.taxAmount);
  const invTotal = safePurchaseNumber(invoice.total);
  const nonVat = sumUserNonVatTotal(purchase.items);
  const extraTax = linkedPurchaseExtraTaxAmount(safePurchaseNumber(purchase.taxAmount), invTax);
  const extraSubtotal = Math.max(0, safePurchaseNumber(purchase.subtotal) - invSub - nonVat);
  const extraTotal = Math.max(0, safePurchaseNumber(purchase.total) - invTotal);
  return { extraSubtotal, extraTax, extraTotal };
}
