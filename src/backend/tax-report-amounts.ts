import { normalizeQuoteCurrencyCode } from "@/frontend/constants/quote-currencies";

function safeMoney(n: unknown): number {
  if (typeof n === "number") return Number.isFinite(n) ? n : 0;
  if (typeof n === "string") {
    const x = Number(n);
    return Number.isFinite(x) ? x : 0;
  }
  if (n && typeof n === "object") {
    const any = n as { toNumber?: () => number; toString?: () => string };
    if (typeof any.toNumber === "function") {
      const x = any.toNumber();
      return Number.isFinite(x) ? x : 0;
    }
    if (typeof any.toString === "function") {
      const x = Number(any.toString());
      return Number.isFinite(x) ? x : 0;
    }
  }
  const x = Number(n);
  return Number.isFinite(x) ? x : 0;
}

export type InvoiceVatSource = {
  taxAmount: unknown;
  subtotal?: unknown;
  total?: unknown;
  taxRate?: unknown;
  currency?: unknown;
};

/** Best-effort VAT amount on an invoice (before currency conversion). */
export function resolveInvoiceVatAmount(
  inv: InvoiceVatSource,
  taxRatesByCurrency?: Record<string, unknown>,
): number {
  const tax = safeMoney(inv.taxAmount);
  if (tax > 1e-9) return tax;

  const sub = safeMoney(inv.subtotal);
  const rate = safeMoney(inv.taxRate);
  if (sub > 0 && rate > 0) return (sub * rate) / 100;

  const total = safeMoney(inv.total);
  if (total > sub + 1e-9) return total - sub;

  const cur = normalizeQuoteCurrencyCode(String(inv.currency ?? ""));
  if (sub > 0 && cur && taxRatesByCurrency) {
    const raw = taxRatesByCurrency[cur];
    const settingsRate =
      typeof raw === "number" ? raw : typeof raw === "string" ? parseFloat(raw) : parseFloat(String(raw));
    if (Number.isFinite(settingsRate) && settingsRate > 0) {
      return (sub * settingsRate) / 100;
    }
  }

  return 0;
}

/** Amount to book as purchase debit in the entity tax report (VAT, else full total). */
export function resolveInterCompanyPurchaseDebitAmount(
  inv: InvoiceVatSource,
  taxRatesByCurrency?: Record<string, unknown>,
): number {
  const vat = resolveInvoiceVatAmount(inv, taxRatesByCurrency);
  if (vat > 1e-9) return vat;
  return safeMoney(inv.total);
}
