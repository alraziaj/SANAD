import path from "node:path";

export const COMPANY_LOGOS_UPLOAD_ROOT =
  process.env.COMPANY_LOGOS_UPLOAD_DIR?.trim() ||
  path.join(process.cwd(), "uploads", "company-logos");

export function fsPathForCompanyLogoKey(storageKey: string) {
  return path.join(COMPANY_LOGOS_UPLOAD_ROOT, storageKey);
}
