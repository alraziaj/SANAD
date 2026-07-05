import { prisma } from "@/backend/prisma";
import { InvoiceStatus } from "@/generated/prisma/enums";
import {
  getInternalCompanyClientIds,
  resolvePurchaseCostCenterTag,
  type PurchaseCostCenterTag,
} from "@/backend/purchases/cost-center";
import { syncInterCompanyPurchaseForInvoice } from "@/backend/purchases/inter-company-purchase-sync";

const BACKFILL_FLAG = "__costCenterBackfillV1";

function parsePurchasePrefix(prefix: string, purchaseNumber: string): { tag: PurchaseCostCenterTag; seq: number } | null {
  const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-(SA|BH)-(\\d+)$`);
  const m = purchaseNumber.match(re);
  if (!m) return null;
  return { tag: m[1] as PurchaseCostCenterTag, seq: Number(m[2]) };
}

function readBackfillDone(mapRaw: unknown): boolean {
  if (!mapRaw || typeof mapRaw !== "object" || Array.isArray(mapRaw)) return false;
  return (mapRaw as Record<string, unknown>)[BACKFILL_FLAG] === true;
}

function cleanCounterMap(mapRaw: unknown): Record<PurchaseCostCenterTag, number> {
  const map =
    mapRaw && typeof mapRaw === "object" && !Array.isArray(mapRaw)
      ? (mapRaw as Record<string, unknown>)
      : {};
  const sa = Number(map.SA);
  const bh = Number(map.BH);
  return {
    SA: Number.isFinite(sa) && sa > 0 ? sa : 1,
    BH: Number.isFinite(bh) && bh > 0 ? bh : 1,
  };
}

/** Create linked Purchase rows for inter-company sales invoices that do not have one yet. */
export async function syncAllMissingInterCompanyPurchases(userId: string) {
  const invoices = await prisma.invoice.findMany({
    where: {
      userId,
      deletedAt: null,
      status: { not: InvoiceStatus.CANCELLED },
      client: { linkedInternalCompany: { not: null } },
      NOT: {
        interCompanyPurchase: {
          deletedAt: null,
        },
      },
    },
    select: { id: true },
  });

  let synced = 0;
  for (const inv of invoices) {
    await syncInterCompanyPurchaseForInvoice(inv.id);
    synced++;
  }
  return synced;
}

async function renumberPurchasesByCostCenter(userId: string, prefix: string) {
  const ids = await getInternalCompanyClientIds();
  const purchases = await prisma.purchase.findMany({
    where: { userId, deletedAt: null },
    include: { client: { select: { id: true, linkedInternalCompany: true } } },
    orderBy: [{ issueDate: "asc" }, { createdAt: "asc" }],
  });

  const byTag: Record<PurchaseCostCenterTag, typeof purchases> = { SA: [], BH: [] };
  for (const p of purchases) {
    const tag = resolvePurchaseCostCenterTag({
      clientId: p.clientId,
      client: p.client,
      currency: p.currency,
      ...ids,
    });
    byTag[tag].push(p);
  }

  const assignments: Array<{ id: string; purchaseNumber: string }> = [];
  for (const tag of ["SA", "BH"] as const) {
    let seq = 1;
    for (const p of byTag[tag]) {
      assignments.push({
        id: p.id,
        purchaseNumber: `${prefix}-${tag}-${String(seq++).padStart(5, "0")}`,
      });
    }
  }

  for (const a of assignments) {
    await prisma.purchase.update({
      where: { id: a.id },
      data: { purchaseNumber: `TMP-${a.id}` },
    });
  }
  for (const a of assignments) {
    await prisma.purchase.update({
      where: { id: a.id },
      data: { purchaseNumber: a.purchaseNumber },
    });
  }

  return assignments.length;
}

async function updatePurchaseCounters(prefix: string) {
  const settings = await prisma.companySettings.findFirst();
  if (!settings) return;

  const all = await prisma.purchase.findMany({
    where: { deletedAt: null },
    select: { purchaseNumber: true },
  });
  const counters: Record<PurchaseCostCenterTag, number> = { SA: 1, BH: 1 };
  for (const row of all) {
    const parsed = parsePurchasePrefix(prefix, row.purchaseNumber);
    if (!parsed) continue;
    counters[parsed.tag] = Math.max(counters[parsed.tag], parsed.seq + 1);
  }

  const existing = cleanCounterMap(settings.nextPurchaseNumberByTag);
  await prisma.companySettings.update({
    where: { id: settings.id },
    data: {
      nextPurchaseNumberByTag: {
        SA: Math.max(existing.SA, counters.SA),
        BH: Math.max(existing.BH, counters.BH),
        [BACKFILL_FLAG]: true,
      },
    },
  });
}

/** One-time renumber by cost center + sync inter-company purchases. Safe to skip after flag is set. */
export async function runPurchaseCostCenterBackfill(userId: string) {
  const settings = await prisma.companySettings.findFirst();
  const prefix = settings?.purchasePrefix ?? "PUR";

  const interCompanySynced = await syncAllMissingInterCompanyPurchases(userId);
  const renumbered = await renumberPurchasesByCostCenter(userId, prefix);
  await updatePurchaseCounters(prefix);

  return { interCompanySynced, renumbered };
}

/** Runs on purchases page: sync missing inter-company rows; full renumber once per database. */
export async function ensurePurchasesDataBackfill(userId: string) {
  const settings = await prisma.companySettings.findFirst();
  const alreadyDone = readBackfillDone(settings?.nextPurchaseNumberByTag);

  const interCompanySynced = await syncAllMissingInterCompanyPurchases(userId);

  if (alreadyDone) {
    return { interCompanySynced, renumbered: 0, backfillSkipped: true as const };
  }

  const prefix = settings?.purchasePrefix ?? "PUR";
  const renumbered = await renumberPurchasesByCostCenter(userId, prefix);
  await updatePurchaseCounters(prefix);

  return { interCompanySynced, renumbered, backfillSkipped: false as const };
}
