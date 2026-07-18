/** Login username rules: letters/digits only, no spaces or underscores, min 3. */
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 32;
export const USERNAME_PATTERN = /^[a-zA-Z0-9]+$/;

export function normalizeUsername(raw: string): string {
  return raw.trim();
}

export function isValidUsername(raw: string): boolean {
  const u = normalizeUsername(raw);
  return (
    u.length >= USERNAME_MIN_LENGTH &&
    u.length <= USERNAME_MAX_LENGTH &&
    USERNAME_PATTERN.test(u)
  );
}

/** Suggest a plain alphanumeric username from the company name. */
export function suggestUsernameFromCompanyName(companyName: string): string {
  const latin = companyName.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
  let base = latin;
  if (base.length < USERNAME_MIN_LENGTH) {
    const digits = Date.now().toString(36).replace(/[^a-z0-9]/g, "").slice(-5);
    base = `co${digits}`;
  }
  return base.slice(0, USERNAME_MAX_LENGTH);
}
