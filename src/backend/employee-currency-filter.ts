import { UserRole } from "@/generated/prisma/client";
import type { DashboardAccess } from "./auth-utils";

/**
 * Resolves which currencies an employee is allowed to see based on their
 * `placeOfWork` countries and the admin's `countryCurrencyMap` from settings.
 *
 * - ADMIN → null (see everything)
 * - Employee with no placeOfWork → null (see everything, no restriction)
 * - Employee with placeOfWork → string[] of currency codes
 */
export function resolveEmployeeCurrencies(
  access: DashboardAccess,
  countryCurrencyMap: Record<string, string>,
): string[] | null {
  if (access.role === UserRole.ADMIN) return null;

  const pow = access.placeOfWork?.trim();
  if (!pow) return null;

  const countries = pow.split(",").map((s) => s.trim()).filter(Boolean);
  if (countries.length === 0) return null;

  const currencies = new Set<string>();
  for (const country of countries) {
    const cur = countryCurrencyMap[country];
    if (cur) currencies.add(cur.trim().toUpperCase());
  }

  return currencies.size > 0 ? Array.from(currencies) : null;
}

/**
 * Parse `countryCurrencyMap` from raw settings data.
 */
export function parseCountryCurrencyMap(settingsData: unknown): Record<string, string> {
  const raw = (settingsData as Record<string, unknown> | null)?.countryCurrencyMap;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, string>;
  }
  return {};
}
