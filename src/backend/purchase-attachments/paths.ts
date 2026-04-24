import path from "path";

/** جذر التخزين المحلي لمرفقات المشتريات. */
export const PURCHASE_ATTACHMENTS_UPLOAD_ROOT =
  process.env.PURCHASE_ATTACHMENTS_DIR?.trim() || path.join(process.cwd(), "uploads", "purchase-attachments");

export function fsPathForStorageKey(storageKey: string): string {
  return path.join(PURCHASE_ATTACHMENTS_UPLOAD_ROOT, storageKey);
}

