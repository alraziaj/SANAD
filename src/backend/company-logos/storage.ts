import { promises as fs } from "node:fs";
import path from "node:path";
import { COMPANY_LOGOS_UPLOAD_ROOT, fsPathForCompanyLogoKey } from "./paths";

export async function saveCompanyLogo(
  storageKey: string,
  data: Buffer,
): Promise<void> {
  const full = fsPathForCompanyLogoKey(storageKey);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, data);
}

export async function readCompanyLogo(storageKey: string): Promise<Buffer | null> {
  try {
    return await fs.readFile(fsPathForCompanyLogoKey(storageKey));
  } catch {
    return null;
  }
}

export async function deleteCompanyLogo(storageKey: string): Promise<void> {
  try {
    await fs.unlink(fsPathForCompanyLogoKey(storageKey));
  } catch {
    /* ignore */
  }
}

export { COMPANY_LOGOS_UPLOAD_ROOT };
