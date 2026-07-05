export const LINKED_SALES_INVOICE_ITEM_PREFIX = "من المبيعات —";

export function linkedSalesInvoiceItemDescription(invoiceNumber: string): string {
  return `${LINKED_SALES_INVOICE_ITEM_PREFIX} ${invoiceNumber}`;
}

export function isLinkedSalesInvoiceSyncItem(description: string | null | undefined): boolean {
  return String(description ?? "").trim().startsWith(LINKED_SALES_INVOICE_ITEM_PREFIX);
}

export type PurchaseLineLike = { description: string; total: number; vatApplicable?: boolean };

export function extractUserNonVatLines(
  items: PurchaseLineLike[],
): Array<{ description: string; amount: number }> {
  return items
    .filter((x) => !isLinkedSalesInvoiceSyncItem(x.description))
    .map((x) => ({
      description: String(x.description ?? "").trim(),
      amount: Math.max(0, Number(x.total) || 0),
    }))
    .filter((x) => x.description && x.amount > 0);
}

export function sumUserNonVatTotal(items: PurchaseLineLike[]): number {
  return extractUserNonVatLines(items).reduce((s, l) => s + l.amount, 0);
}
