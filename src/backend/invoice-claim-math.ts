export function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

export function proportionalClaimBreakdown(
  invoice: {
    subtotal: number;
    taxAmount: number;
    total: number;
    taxRate: number;
  },
  claimTotalInput: number,
): {
  claimSubtotal: number;
  claimTaxAmount: number;
  claimTotal: number;
  taxRate: number;
} {
  const claimTotal = roundMoney(claimTotalInput);
  if (!Number.isFinite(claimTotal) || claimTotal <= 0) {
    throw new Error("مبلغ المطالبة يجب أن يكون أكبر من صفر.");
  }
  if (!Number.isFinite(invoice.total) || invoice.total <= 0) {
    throw new Error("إجمالي الفاتورة غير صالح.");
  }

  const ratio = Math.min(1, claimTotal / invoice.total);
  const claimSubtotal = roundMoney(invoice.subtotal * ratio);
  const claimTaxAmount = roundMoney(invoice.taxAmount * ratio);

  return {
    claimSubtotal,
    claimTaxAmount,
    claimTotal: roundMoney(claimSubtotal + claimTaxAmount),
    taxRate: invoice.taxRate,
  };
}
