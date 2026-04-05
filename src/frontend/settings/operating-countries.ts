/** Parse `CompanySettings.operatingCountries` JSON (array of strings). */
export function parseOperatingCountries(value: unknown): string[] {
  if (value == null) return [];
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const x of value) {
    if (typeof x === "string") {
      const t = x.trim();
      if (t) out.push(t);
    }
  }
  return out;
}
