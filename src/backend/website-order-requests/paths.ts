import path from "path";

export const WEBSITE_ORDER_REQUESTS_UPLOAD_ROOT =
  process.env.WEBSITE_ORDER_UPLOADS_DIR?.trim() ||
  path.join(process.cwd(), "uploads", "website-order-requests");

export function fsPathForOrderImageKey(storageKey: string): string {
  return path.join(WEBSITE_ORDER_REQUESTS_UPLOAD_ROOT, storageKey);
}
