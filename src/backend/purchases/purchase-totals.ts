export function safePurchaseNumber(n: unknown): number {
  const x = typeof n === "number" ? n : typeof n === "string" ? Number(n) : Number(n);
  return Number.isFinite(x) ? x : 0;
}

export function computeInclusiveTax(
  totalAmount: number,
  taxRate: number,
): { subtotal: number; taxAmount: number; total: number } {
  const total = Math.max(0, Number(totalAmount) || 0);
  const rate = Math.max(0, Number(taxRate) || 0);
  if (!Number.isFinite(total) || !Number.isFinite(rate) || total <= 0 || rate <= 0) {
    return { subtotal: total, taxAmount: 0, total };
  }
  const divisor = 1 + rate / 100;
  const subtotal = total / divisor;
  const taxAmount = total - subtotal;
  return { subtotal, taxAmount, total };
}

export type PurchaseTotalsItem = {
  description: string;
  vatApplicable: boolean;
  quantity: number;
  unitPrice: number;
  total: number;
  sortOrder: number;
};

export function computePurchaseTotals(input: {
  taxRate: number;
  taxableInputMode?: "INCLUSIVE_TOTAL" | "VAT_ONLY" | "NON_TAX_INVOICE";
  taxableAmount?: number;
  totalAmount?: number;
  nonVatLines?: Array<{ description: string; amount: number }>;
}): {
  subtotal: number;
  taxAmount: number;
  total: number;
  taxableBase: number;
  taxableTotal: number;
  nonVatTotal: number;
  itemsToCreate: PurchaseTotalsItem[];
} {
  const rate = Math.max(0, safePurchaseNumber(input.taxRate));
  const nonVat = Array.isArray(input.nonVatLines) ? input.nonVatLines : [];
  const nonVatTotal = nonVat.reduce((s, l) => s + Math.max(0, safePurchaseNumber(l.amount)), 0);

  let taxableTotal = 0;
  let taxableBase = 0;
  let taxAmount = 0;

  const mode = input.taxableInputMode;
  const hasNewMode = mode === "INCLUSIVE_TOTAL" || mode === "VAT_ONLY" || mode === "NON_TAX_INVOICE";
  if (hasNewMode) {
    const entered = Math.max(0, safePurchaseNumber(input.taxableAmount));
    if (mode === "NON_TAX_INVOICE") {
      taxableBase = 0;
      taxAmount = 0;
      taxableTotal = 0;
    } else if (mode === "VAT_ONLY") {
      taxAmount = rate > 0 ? entered : 0;
      taxableBase = 0;
      taxableTotal = taxAmount;
    } else {
      taxableTotal = entered;
      const calc = computeInclusiveTax(taxableTotal, rate);
      taxableBase = calc.subtotal;
      taxAmount = calc.taxAmount;
    }
  } else {
    const totalAmount = Math.max(0, safePurchaseNumber(input.totalAmount));
    taxableTotal = totalAmount;
    const calc = computeInclusiveTax(totalAmount, rate);
    taxableBase = calc.subtotal;
    taxAmount = calc.taxAmount;
  }

  const subtotal = Math.max(0, taxableBase + nonVatTotal);
  const total = Math.max(0, taxableTotal + nonVatTotal);

  const itemsToCreate: PurchaseTotalsItem[] = [];

  if (taxableTotal > 0 || taxAmount > 0) {
    itemsToCreate.push({
      description: mode === "VAT_ONLY" ? "VAT (ضريبة فقط)" : "Taxable (خاضع للضريبة)",
      vatApplicable: true,
      quantity: 1,
      unitPrice: taxableTotal,
      total: taxableTotal,
      sortOrder: 0,
    });
  }

  let idx = 1;
  for (const l of nonVat) {
    const desc = String(l.description ?? "").trim();
    const amt = Math.max(0, safePurchaseNumber(l.amount));
    if (!desc || amt <= 0) continue;
    itemsToCreate.push({
      description: desc,
      vatApplicable: false,
      quantity: 1,
      unitPrice: amt,
      total: amt,
      sortOrder: idx++,
    });
  }

  return { subtotal, taxAmount, total, taxableBase, taxableTotal, nonVatTotal, itemsToCreate };
}
