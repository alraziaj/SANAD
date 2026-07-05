import { prisma } from "@/backend/prisma";
import { isUniqueConstraintError } from "@/backend/prisma-errors";
import type { Prisma } from "@/generated/prisma/client";
import { InvoiceStatus } from "@/generated/prisma/enums";
import {
  getInternalCompanyClientIds,
  resolvePurchaseCostCenterTag,
  type PurchaseCostCenterTag,
} from "@/backend/purchases/cost-center";
import { syncInterCompanyPurchaseForInvoice } from "@/backend/purchases/inter-company-purchase-sync";

const BACKFILL_FLAG = "__costCenterBackfillV1";
const BACKFILL_IN_PROGRESS = "__backfillInProgress";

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

function readBackfillInProgress(mapRaw: unknown): boolean {
  if (!mapRaw || typeof mapRaw !== "object" || Array.isArray(mapRaw)) return false;
  return (mapRaw as Record<string, unknown>)[BACKFILL_IN_PROGRESS] === true;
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

function buildTagMap(
  mapRaw: unknown,
  extra: Record<string, string | number | boolean>,
): Prisma.InputJsonValue {
  const counters = cleanCounterMap(mapRaw);
  return { SA: counters.SA, BH: counters.BH, ...extra };
}

async function countTmpActivePurchases(userId: string): Promise<number> {
  return prisma.purchase.count({
    where: { userId, deletedAt: null, purchaseNumber: { startsWith: "TMP-" } },
  });
}

/** Claim lock for recovery renumber (allowed even after backfill flag is set). */
async function tryClaimRenumberRecovery(settingsId: string): Promise<boolean> {
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    UPDATE "CompanySettings"
    SET "nextPurchaseNumberByTag" =
      COALESCE("nextPurchaseNumberByTag", '{}'::jsonb)
      || jsonb_build_object('__backfillInProgress', true)
    WHERE id = ${settingsId}
      AND COALESCE("nextPurchaseNumberByTag"->>'__backfillInProgress', 'false') <> 'true'
    RETURNING id
  `;
  return rows.length > 0;
}

/** Atomically claim the one-time backfill lock (safe under concurrent serverless requests). */
async function tryClaimBackfill(settingsId: string): Promise<boolean> {
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    UPDATE "CompanySettings"
    SET "nextPurchaseNumberByTag" =
      COALESCE("nextPurchaseNumberByTag", '{}'::jsonb)
      || jsonb_build_object('__backfillInProgress', true)
    WHERE id = ${settingsId}
      AND COALESCE("nextPurchaseNumberByTag"->>'__costCenterBackfillV1', 'false') <> 'true'
      AND COALESCE("nextPurchaseNumberByTag"->>'__backfillInProgress', 'false') <> 'true'
    RETURNING id
  `;
  return rows.length > 0;
}

async function markBackfillComplete(settingsId: string, prefix: string, userId: string) {
  const tmpLeft = await countTmpActivePurchases(userId);
  if (tmpLeft > 0) {
    throw new Error(`Renumber incomplete: ${tmpLeft} active purchases still have TMP numbers`);
  }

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

  const settings = await prisma.companySettings.findUnique({
    where: { id: settingsId },
    select: { nextPurchaseNumberByTag: true },
  });
  const existing = cleanCounterMap(settings?.nextPurchaseNumberByTag);
  await prisma.companySettings.update({
    where: { id: settingsId },
    data: {
      nextPurchaseNumberByTag: buildTagMap(settings?.nextPurchaseNumberByTag, {
        SA: Math.max(existing.SA, counters.SA),
        BH: Math.max(existing.BH, counters.BH),
        [BACKFILL_FLAG]: true,
        [BACKFILL_IN_PROGRESS]: false,
      }),
    },
  });
}

async function releaseBackfillClaim(settingsId: string) {
  const settings = await prisma.companySettings.findUnique({
    where: { id: settingsId },
    select: { nextPurchaseNumberByTag: true },
  });
  if (!settings) return;
  await prisma.companySettings.update({
    where: { id: settingsId },
    data: {
      nextPurchaseNumberByTag: buildTagMap(settings.nextPurchaseNumberByTag, {
        [BACKFILL_IN_PROGRESS]: false,
      }),
    },
  });
}

/** Create linked Purchase rows for inter-company sales invoices that do not have one yet. */
export async function syncAllMissingInterCompanyPurchases(userId: string) {
  const invoices = await prisma.invoice.findMany({
    where: {
      userId,
      deletedAt: null,
      status: { not: InvoiceStatus.CANCELLED },
      client: { linkedInternalCompany: { not: null } },
      OR: [
        { interCompanyPurchase: { is: null } },
        { interCompanyPurchase: { deletedAt: { not: null } } },
      ],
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

  const activePurchases = await prisma.purchase.findMany({
    where: { userId, deletedAt: null },
    include: { client: { select: { id: true, linkedInternalCompany: true } } },
    orderBy: [{ issueDate: "asc" }, { createdAt: "asc" }],
  });

  const byTag: Record<PurchaseCostCenterTag, typeof activePurchases> = { SA: [], BH: [] };
  for (const p of activePurchases) {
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

  await prisma.$transaction(
    async (tx) => {
      const allUserPurchases = await tx.purchase.findMany({
        where: { userId },
        select: { id: true },
      });
      for (const p of allUserPurchases) {
        await tx.purchase.update({
          where: { id: p.id },
          data: { purchaseNumber: `TMP-${p.id}` },
        });
      }
      for (const a of assignments) {
        await tx.purchase.update({
          where: { id: a.id },
          data: { purchaseNumber: a.purchaseNumber },
        });
      }
    },
    { maxWait: 10_000, timeout: 120_000 },
  );

  return assignments.length;
}

/** One-time renumber by cost center + sync inter-company purchases. */
export async function runPurchaseCostCenterBackfill(userId: string) {
  const settings = await prisma.companySettings.findFirst();
  if (!settings) throw new Error("CompanySettings not found");
  const prefix = settings.purchasePrefix ?? "PUR";

  const claimed = await tryClaimBackfill(settings.id);
  if (!claimed && !readBackfillInProgress(settings.nextPurchaseNumberByTag)) {
    if (readBackfillDone(settings.nextPurchaseNumberByTag)) {
      return { interCompanySynced: await syncAllMissingInterCompanyPurchases(userId), renumbered: 0 };
    }
    throw new Error("Could not claim purchase backfill lock");
  }

  try {
    const interCompanySynced = await syncAllMissingInterCompanyPurchases(userId);
    const renumbered = await renumberPurchasesByCostCenter(userId, prefix);
    await markBackfillComplete(settings.id, prefix, userId);
    return { interCompanySynced, renumbered };
  } catch (error) {
    await releaseBackfillClaim(settings.id);
    throw error;
  }
}

/** Runs on purchases page: sync missing inter-company rows; full renumber once per database. Never throws. */
export async function ensurePurchasesDataBackfill(userId: string) {
  try {
    const settings = await prisma.companySettings.findFirst();
    if (!settings) {
      return { interCompanySynced: 0, renumbered: 0, backfillSkipped: true as const, error: "no-settings" as const };
    }

    const interCompanySynced = await syncAllMissingInterCompanyPurchases(userId);
    const tmpCount = await countTmpActivePurchases(userId);
    const backfillDone = readBackfillDone(settings.nextPurchaseNumberByTag);

    if (backfillDone && tmpCount === 0) {
      return { interCompanySynced, renumbered: 0, backfillSkipped: true as const };
    }

    // Recover from a crashed serverless backfill (stale in-progress flag).
    if (readBackfillInProgress(settings.nextPurchaseNumberByTag)) {
      await releaseBackfillClaim(settings.id);
    }

    const claimed =
      tmpCount > 0 || backfillDone
        ? await tryClaimRenumberRecovery(settings.id)
        : await tryClaimBackfill(settings.id);
    if (!claimed) {
      return { interCompanySynced, renumbered: 0, backfillSkipped: true as const };
    }

    const prefix = settings.purchasePrefix ?? "PUR";
    try {
      const renumbered = await renumberPurchasesByCostCenter(userId, prefix);
      await markBackfillComplete(settings.id, prefix, userId);
      return { interCompanySynced, renumbered, backfillSkipped: false as const, recovered: tmpCount > 0 as boolean };
    } catch (error) {
      await releaseBackfillClaim(settings.id);
      console.error("[ensurePurchasesDataBackfill] renumber failed:", error);
      return { interCompanySynced, renumbered: 0, backfillSkipped: true as const, error: "renumber-failed" as const };
    }
  } catch (error) {
    console.error("[ensurePurchasesDataBackfill] failed:", error);
    return { interCompanySynced: 0, renumbered: 0, backfillSkipped: true as const, error: "failed" as const };
  }
}
