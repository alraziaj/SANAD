/** الحساب الوحيد المسموح له بتعديل بنود الفاتورة بعد التأكيد (غير المسودة). */
export const CONFIRMED_INVOICE_BODY_EDIT_EMAIL = "info@tamayozline.com";

export function canEditConfirmedInvoiceBody(email: string | null | undefined): boolean {
  return (email ?? "").trim().toLowerCase() === CONFIRMED_INVOICE_BODY_EDIT_EMAIL.toLowerCase();
}
