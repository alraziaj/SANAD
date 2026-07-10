import { InternalCompanyEntity } from "@/generated/prisma/enums";
import { prisma } from "@/backend/prisma";

export type PurchaseCostCenterTag = "SA" | "BH";

/** Map tax-report currency to expected PUR-SA / PUR-BH cost center. */
export function reportCurrencyToPurchaseTag(currency: string): PurchaseCostCenterTag {
  return String(currency ?? "").trim().toUpperCase() === "BHD" ? "BH" : "SA";
}

/** Read PUR-SA / PUR-BH from purchase number when present. */
export function purchaseNumberCostCenterTag(
  purchaseNumber: string | null | undefined,
): PurchaseCostCenterTag | null {
  const m = String(purchaseNumber ?? "").match(/^PUR-(SA|BH)-/i);
  return m ? (m[1].toUpperCase() as PurchaseCostCenterTag) : null;
}

/** Whether a purchase row belongs in a currency-scoped tax report (BH vs SA cost center). */
export function purchaseBelongsToReportCurrency(
  purchase: {
    purchaseNumber?: string | null;
    clientId?: string | null;
    currency?: string | null;
    client?: { id?: string; linkedInternalCompany?: InternalCompanyEntity | null } | null;
  },
  reportCurrency: string,
  ids: InternalCompanyClientIds,
): boolean {
  const expected = reportCurrencyToPurchaseTag(reportCurrency);
  const fromNumber = purchaseNumberCostCenterTag(purchase.purchaseNumber);
  if (fromNumber) return fromNumber === expected;
  return resolvePurchaseCostCenterTag({ ...purchase, ...ids }) === expected;
}

export function internalEntityToPurchaseTag(entity: InternalCompanyEntity): PurchaseCostCenterTag {
  return entity === InternalCompanyEntity.BAHRAIN ? "BH" : "SA";
}

export type InternalCompanyClientIds = {
  saudiClientId: string;
  bahrainClientId: string;
};

export async function getInternalCompanyClientIds(): Promise<InternalCompanyClientIds> {
  const rows = await prisma.client.findMany({
    where: { linkedInternalCompany: { not: null } },
    select: { id: true, linkedInternalCompany: true },
  });
  let saudiClientId = "";
  let bahrainClientId = "";
  for (const row of rows) {
    if (row.linkedInternalCompany === InternalCompanyEntity.SAUDI) saudiClientId = row.id;
    if (row.linkedInternalCompany === InternalCompanyEntity.BAHRAIN) bahrainClientId = row.id;
  }
  return { saudiClientId, bahrainClientId };
}

/** Resolve PUR-SA / PUR-BH tag from cost center (client), not currency. */
export function resolvePurchaseCostCenterTag(input: {
  clientId?: string | null;
  client?: { id?: string; linkedInternalCompany?: InternalCompanyEntity | null } | null;
  currency?: string | null;
  saudiClientId?: string;
  bahrainClientId?: string;
}): PurchaseCostCenterTag {
  const linked = input.client?.linkedInternalCompany;
  if (linked === InternalCompanyEntity.SAUDI) return "SA";
  if (linked === InternalCompanyEntity.BAHRAIN) return "BH";

  const clientId = input.clientId ?? input.client?.id ?? "";
  if (clientId && input.saudiClientId && clientId === input.saudiClientId) return "SA";
  if (clientId && input.bahrainClientId && clientId === input.bahrainClientId) return "BH";

  // Legacy rows without cost center: infer from currency as last resort.
  return String(input.currency ?? "").trim().toUpperCase() === "BHD" ? "BH" : "SA";
}

export async function resolvePurchaseCostCenterTagForClient(
  clientId: string | null | undefined,
  currency: string,
): Promise<PurchaseCostCenterTag> {
  const ids = await getInternalCompanyClientIds();
  if (!clientId) {
    return resolvePurchaseCostCenterTag({ currency, ...ids });
  }
  const client = await prisma.client.findUnique({
    where: { id: clientId },
    select: { id: true, linkedInternalCompany: true },
  });
  return resolvePurchaseCostCenterTag({
    clientId,
    client,
    currency,
    ...ids,
  });
}
