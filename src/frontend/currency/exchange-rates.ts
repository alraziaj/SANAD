import { normalizeQuoteCurrencyCode } from "@/frontend/constants/quote-currencies";

/** Default when settings have no exchange config yet. */
export const DEFAULT_EXCHANGE_BASE_CURRENCY = "BHD";
export const DEFAULT_EXCHANGE_RATES: Record<string, number> = { SAR: 10 };

/**
 * `rates[code]` = how many units of `code` equal 1 unit of `baseCurrency`.
 * Example: base BHD, rates.SAR = 10 → 1 BHD = 10 SAR.
 */
export function parseCurrencyRates(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const code = normalizeQuoteCurrencyCode(key);
    if (!code) continue;
    const n = typeof value === "number" ? value : typeof value === "string" ? parseFloat(value) : NaN;
    if (Number.isFinite(n) && n > 0) out[code] = n;
  }
  return out;
}

export type ExchangeSettings = {
  baseCurrency: string;
  rates: Record<string, number>;
};

export function resolveExchangeSettings(
  statsBaseCurrency: unknown,
  currencyRates: unknown,
): ExchangeSettings {
  const baseCurrency = normalizeQuoteCurrencyCode(
    typeof statsBaseCurrency === "string" && statsBaseCurrency.trim()
      ? statsBaseCurrency
      : DEFAULT_EXCHANGE_BASE_CURRENCY,
  );
  const parsed = parseCurrencyRates(currencyRates);
  const rates =
    baseCurrency === DEFAULT_EXCHANGE_BASE_CURRENCY
      ? { ...DEFAULT_EXCHANGE_RATES, ...parsed }
      : { ...parsed };
  delete rates[baseCurrency];
  return { baseCurrency, rates };
}

export function convertCurrencyAmount(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  settings: ExchangeSettings,
): number | null {
  if (!Number.isFinite(amount)) return null;
  const from = normalizeQuoteCurrencyCode(fromCurrency);
  const to = normalizeQuoteCurrencyCode(toCurrency);
  const base = settings.baseCurrency;
  if (!from || !to) return null;
  if (from === to) return amount;

  const unitsPerBase = (code: string): number | null => {
    if (code === base) return 1;
    const r = settings.rates[code];
    return typeof r === "number" && Number.isFinite(r) && r > 0 ? r : null;
  };

  let inBase = amount;
  if (from !== base) {
    const r = unitsPerBase(from);
    if (r === null) return null;
    inBase = amount / r;
  }

  if (to === base) return inBase;
  const r = unitsPerBase(to);
  if (r === null) return null;
  return inBase * r;
}
