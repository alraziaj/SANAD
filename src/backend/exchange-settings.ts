import { prisma } from "@/backend/prisma";
import { resolveExchangeSettings, type ExchangeSettings } from "@/frontend/currency/exchange-rates";

export async function getExchangeSettings(): Promise<ExchangeSettings> {
  const settings = await prisma.companySettings.findFirst({
    select: { statsBaseCurrency: true, currencyRates: true },
  });
  return resolveExchangeSettings(settings?.statsBaseCurrency, settings?.currencyRates);
}
