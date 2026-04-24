import type { Invoice } from "@/generated/prisma";
import { InvoiceStatus } from "@/generated/prisma";

const EPS = 1e-4;

export function isFullyPaid(inv: Pick<Invoice, "amountPaid" | "total">): boolean {
  return Number(inv.amountPaid ?? 0) >= Number(inv.total ?? 0) - EPS;
}

/** فاتورة مؤكَّدة ومكتملة الدفع — جاهزة لإصدار إشعار دائن/مدين */
export function assertInvoiceEligibleForAdjustmentNotes(inv: Invoice): string | null {
  if (inv.status === InvoiceStatus.CANCELLED) return "لا يمكن إنشاء إشعار لفاتورة ملغاة.";
  if (inv.status === InvoiceStatus.DRAFT) return "يجب تأكيد الفاتورة (إرسال أو تحميل PDF النهائي) قبل إنشاء الإشعار.";
  if (!isFullyPaid(inv)) return "يجب أن تكون الفاتورة مدفوعة بالكامل قبل إنشاء الإشعار.";
  return null;
}

export function totalsFromLines(subtotal: number, taxRate: number): { taxAmount: number; total: number } {
  const tr = Number.isFinite(taxRate) && taxRate >= 0 ? taxRate : 0;
  const taxAmount = subtotal * (tr / 100);
  return { taxAmount, total: subtotal + taxAmount };
}
