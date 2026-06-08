/** Internal placeholder when an employee has no real email (DB requires unique email). */
export function employeeFallbackEmail(username: string, adminId: string): string {
  const base =
    username
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "_")
      .slice(0, 48) || "employee";
  return `${base}+${adminId.slice(-12)}@employees.local`;
}

export function isPlaceholderEmployeeEmail(email: string | null | undefined): boolean {
  return Boolean(email?.trim().toLowerCase().endsWith("@employees.local"));
}

export function resolveEmployeeEmail(
  inputEmail: string | null | undefined,
  username: string,
  adminId: string,
): string {
  const trimmed = inputEmail?.trim();
  if (trimmed) return trimmed.toLowerCase();
  return employeeFallbackEmail(username, adminId);
}
