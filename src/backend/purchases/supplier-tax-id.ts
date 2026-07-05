/** Normalize supplier display name for consistent lookup keys. */
export function normalizeSupplierName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

export function normalizeSupplierTaxId(tax: string | null | undefined): string | null {
  const v = (tax ?? "").trim();
  return v.length > 0 ? v : null;
}

type SupplierTaxRow = {
  supplierName: string;
  supplierTaxId?: string | null;
  issueDate?: Date | string | null;
};

/** Most recently recorded tax id wins per supplier name. */
export function buildSupplierTaxIdMap(rows: SupplierTaxRow[]): Map<string, string> {
  const sorted = [...rows].sort((a, b) => {
    const ta = new Date(a.issueDate ?? 0).getTime();
    const tb = new Date(b.issueDate ?? 0).getTime();
    return tb - ta;
  });
  const map = new Map<string, string>();
  for (const r of sorted) {
    const name = normalizeSupplierName(r.supplierName);
    const tax = normalizeSupplierTaxId(r.supplierTaxId);
    if (!name || !tax || map.has(name)) continue;
    map.set(name, tax);
  }
  return map;
}

export function resolveSupplierTaxIdFromMap(
  supplierName: string,
  explicit: string | null | undefined,
  map: Map<string, string>,
): string | null {
  const explicitNorm = normalizeSupplierTaxId(explicit);
  if (explicitNorm) return explicitNorm;
  return map.get(normalizeSupplierName(supplierName)) ?? null;
}
