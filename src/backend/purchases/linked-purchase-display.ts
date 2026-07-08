import { InternalCompanyEntity } from "@/generated/prisma/enums";
import { internalCompanyCurrency } from "@/frontend/constants/internal-companies";
import {
  convertCurrencyAmount,
  type ExchangeSettings,
} from "@/frontend/currency/exchange-rates";

export function costCenterCurrencyForCompany(company: "SAUDI" | "BAHRAIN"): "BHD" | "SAR" {
  return internalCompanyCurrency(
    company === "BAHRAIN" ? InternalCompanyEntity.BAHRAIN : InternalCompanyEntity.SAUDI,
  );
}

export function configuredCurrencyCodes(taxRatesByCurrency: Record<string, unknown>): string[] {
  const codes = Object.keys(taxRatesByCurrency ?? {})
    .map((code) => code.trim().toUpperCase())
    .filter(Boolean);
  return [...new Set(codes)].sort((a, b) => a.localeCompare(b, "en"));
}

export function convertPurchaseAmount(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  exchange: ExchangeSettings,
): number {
  const from = fromCurrency.trim().toUpperCase();
  const to = toCurrency.trim().toUpperCase();
  if (!Number.isFinite(amount)) return 0;
  if (from === to) return amount;
  const converted = convertCurrencyAmount(amount, from, to, exchange);
  return converted ?? amount;
}
