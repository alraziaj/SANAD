/** حدود مستندات المشتريات المرافقة (صور / PDF بسيطة). */
export const PURCHASE_ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024; // 5 ميجابايت لكل ملف
export const PURCHASE_ATTACHMENT_MAX_PER_PURCHASE = 15;

export const PURCHASE_ATTACHMENT_ALLOWED_MIME = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export function isAllowedPurchaseAttachmentMime(mime: string): boolean {
  return PURCHASE_ATTACHMENT_ALLOWED_MIME.has(mime.trim().toLowerCase());
}

export function extensionForMime(mime: string): string {
  switch (mime.trim().toLowerCase()) {
    case "application/pdf":
      return ".pdf";
    case "image/jpeg":
      return ".jpg";
    case "image/png":
      return ".png";
    case "image/webp":
      return ".webp";
    default:
      return "";
  }
}

