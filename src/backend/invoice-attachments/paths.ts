import path from "path";

/** جذر التخزين المحلي — لاحقاً يُستبدل برفع S3 مع الإبقاء على `storageKey` كمفتاح كائن. */
export const INVOICE_ATTACHMENTS_UPLOAD_ROOT =
  process.env.INVOICE_ATTACHMENTS_DIR?.trim() || path.join(process.cwd(), "uploads", "invoice-attachments");

export function fsPathForStorageKey(storageKey: string): string {
  return path.join(INVOICE_ATTACHMENTS_UPLOAD_ROOT, storageKey);
}
