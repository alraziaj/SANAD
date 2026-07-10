import { InvoiceStatus } from "@/generated/prisma";
import { generateNumber } from "@/backend/actions/numbering";
import { isUniqueConstraintError } from "@/backend/prisma-errors";

/** Tolerance used for "fully paid" float comparisons across the invoice payment paths. */
export const PAID_EPSILON = 1e-4;

const INVOICE_NUMBER_ALLOCATION_ATTEMPTS = 6;

export function isDraftInvoiceNumber(invoiceNumber: string | null | undefined): boolean {
  const s = String(invoiceNumber ?? "").trim().toUpperCase();
  return s.startsWith("DINV-");
}

export function isInvoiceFullyPaid(amountPaid: number, total: number): boolean {
  return amountPaid >= total - PAID_EPSILON;
}

/**
 * A fully paid invoice still on DINV should receive a final INV number — including legacy
 * rows that were marked paid before auto-issue existed.
 */
export function shouldIssueFinalInvoiceNumber(args: {
  invoiceNumber: string;
  nextAmountPaid: number;
  total: number;
}): boolean {
  return isDraftInvoiceNumber(args.invoiceNumber) && isInvoiceFullyPaid(args.nextAmountPaid, args.total);
}

/**
 * Status an invoice should take once a payment brings its paid amount to `newAmountPaid`.
 *
 * A fully paid invoice is auto-issued as PAID — including draft invoices, which previously
 * stayed DRAFT until confirmed manually. A draft that is only partially paid stays DRAFT.
 */
export function invoiceStatusAfterPayment(
  currentStatus: InvoiceStatus,
  newAmountPaid: number,
  total: number,
): InvoiceStatus {
  if (isInvoiceFullyPaid(newAmountPaid, total)) return InvoiceStatus.PAID;
  if (currentStatus === InvoiceStatus.DRAFT) return InvoiceStatus.DRAFT;
  return InvoiceStatus.PARTIALLY_PAID;
}

/** A draft leaving DRAFT must have its final (non-draft) invoice number allocated. */
export function needsFinalInvoiceNumber(
  currentStatus: InvoiceStatus,
  nextStatus: InvoiceStatus,
): boolean {
  return currentStatus === InvoiceStatus.DRAFT && nextStatus !== InvoiceStatus.DRAFT;
}

/**
 * Run `apply` with a freshly allocated final invoice number when `needsNumber` is true,
 * retrying on the rare unique-number collision. When `needsNumber` is false, `apply` runs
 * once with `null` (no final number required).
 */
export async function withFinalInvoiceNumber<T>(
  needsNumber: boolean,
  currency: string,
  apply: (finalInvoiceNumber: string | null) => Promise<T>,
): Promise<T> {
  if (!needsNumber) return apply(null);
  for (let attempt = 0; attempt < INVOICE_NUMBER_ALLOCATION_ATTEMPTS; attempt++) {
    const finalInvoiceNumber = await generateNumber("invoice", { currency });
    try {
      return await apply(finalInvoiceNumber);
    } catch (e) {
      if (
        isUniqueConstraintError(e, "invoiceNumber") &&
        attempt < INVOICE_NUMBER_ALLOCATION_ATTEMPTS - 1
      ) {
        continue;
      }
      throw e;
    }
  }
  throw new Error("تعذر تخصيص رقم فاتورة نهائي فريد. أعد المحاولة بعد لحظات.");
}
