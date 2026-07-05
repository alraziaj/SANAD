import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { InternalCompanyEntity } from "../src/generated/prisma/enums";
import { interCompanySellerLabelAr } from "../src/frontend/constants/internal-companies";

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
loadEnv({ path: path.join(projectRoot, ".env") });
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

const cs = (process.env.DATABASE_URL ?? "").replace(/^postgres:\/\//, "postgresql://");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: cs }) });

type Tag = "SA" | "BH";

function resolveTag(
  row: {
    clientId: string | null;
    currency: string;
    client: { id: string; linkedInternalCompany: InternalCompanyEntity | null } | null;
  },
  ids: { saudiClientId: string; bahrainClientId: string },
): Tag {
  const linked = row.client?.linkedInternalCompany;
  if (linked === InternalCompanyEntity.SAUDI) return "SA";
  if (linked === InternalCompanyEntity.BAHRAIN) return "BH";
  const clientId = row.clientId ?? row.client?.id ?? "";
  if (clientId && clientId === ids.saudiClientId) return "SA";
  if (clientId && clientId === ids.bahrainClientId) return "BH";
  return String(row.currency ?? "").trim().toUpperCase() === "BHD" ? "BH" : "SA";
}

function parsePurchasePrefix(prefix: string, purchaseNumber: string): { tag: Tag; seq: number } | null {
  const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-(SA|BH)-(\\d+)$`);
  const m = purchaseNumber.match(re);
  if (!m) return null;
  return { tag: m[1] as Tag, seq: Number(m[2]) };
}

async function getInternalIds() {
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

async function renumberPurchases(prefix: string, ids: { saudiClientId: string; bahrainClientId: string }) {
  const purchases = await prisma.purchase.findMany({
    where: { deletedAt: null },
    include: { client: { select: { id: true, linkedInternalCompany: true } } },
    orderBy: [{ issueDate: "asc" }, { createdAt: "asc" }],
  });

  const byTag: Record<Tag, typeof purchases> = { SA: [], BH: [] };
  for (const p of purchases) {
    byTag[resolveTag(p, ids)].push(p);
  }

  const assignments: Array<{ id: string; purchaseNumber: string; tag: Tag; seq: number }> = [];
  const nextByTag: Record<Tag, number> = { SA: 1, BH: 1 };

  for (const tag of ["SA", "BH"] as const) {
    for (const p of byTag[tag]) {
      const seq = nextByTag[tag]++;
      assignments.push({
        id: p.id,
        tag,
        seq,
        purchaseNumber: `${prefix}-${tag}-${String(seq).padStart(5, "0")}`,
      });
    }
  }

  console.log(`Renumbering ${assignments.length} purchases by cost center...`);

  // Phase 1: temporary numbers to avoid unique collisions.
  for (const a of assignments) {
    await prisma.purchase.update({
      where: { id: a.id },
      data: { purchaseNumber: `TMP-${a.id}` },
    });
  }

  // Phase 2: final numbers.
  for (const a of assignments) {
    await prisma.purchase.update({
      where: { id: a.id },
      data: { purchaseNumber: a.purchaseNumber },
    });
  }

  return nextByTag;
}

async function syncInterCompanyPurchases(ids: { saudiClientId: string; bahrainClientId: string }, prefix: string) {
  const invoices = await prisma.invoice.findMany({
    where: {
      deletedAt: null,
      status: { not: "CANCELLED" },
      client: { linkedInternalCompany: { not: null } },
    },
    include: {
      client: { select: { id: true, linkedInternalCompany: true } },
    },
    orderBy: [{ issueDate: "asc" }, { createdAt: "asc" }],
  });

  let created = 0;
  let updated = 0;

  for (const inv of invoices) {
    const buyerEntity = inv.client?.linkedInternalCompany;
    if (!buyerEntity) continue;

    const tag = resolveTag(
      { clientId: inv.clientId, currency: inv.currency, client: inv.client },
      ids,
    );

    const existing = await prisma.purchase.findFirst({
      where: { linkedSalesInvoiceId: inv.id },
    });

    const supplierName = interCompanySellerLabelAr(buyerEntity);

    const base = {
      supplierName,
      clientId: inv.clientId,
      issueDate: inv.issueDate,
      currency: inv.currency,
      paymentType: "PURCHASE_INVOICE",
      entryType: "DEBIT",
      taxRate: inv.taxRate,
      subtotal: inv.subtotal,
      taxAmount: inv.taxAmount,
      total: inv.total,
      notes: `مرتبطة بفاتورة مبيعات ${inv.invoiceNumber}`,
      deletedAt: null as Date | null,
    };

    if (existing) {
      await prisma.purchase.update({
        where: { id: existing.id },
        data: base,
      });
      updated++;
      continue;
    }

    // Assign next number for tag from current max in DB.
    const rows = await prisma.purchase.findMany({
      where: { deletedAt: null, purchaseNumber: { startsWith: `${prefix}-${tag}-` } },
      select: { purchaseNumber: true },
    });
    let maxSeq = 0;
    for (const r of rows) {
      const parsed = parsePurchasePrefix(prefix, r.purchaseNumber);
      if (parsed?.tag === tag) maxSeq = Math.max(maxSeq, parsed.seq);
    }
    const seq = maxSeq + 1;
    const purchaseNumber = `${prefix}-${tag}-${String(seq).padStart(5, "0")}`;

    await prisma.purchase.create({
      data: {
        userId: inv.userId,
        purchaseNumber,
        linkedSalesInvoiceId: inv.id,
        ...base,
        items: {
          create: [
            {
              description: `من المبيعات — ${inv.invoiceNumber}`,
              vatApplicable: inv.taxRate > 0,
              quantity: 1,
              unitPrice: inv.subtotal,
              total: inv.subtotal,
              sortOrder: 0,
            },
          ],
        },
      },
    });
    created++;
  }

  console.log(`Inter-company purchases: ${created} created, ${updated} updated.`);
}

async function main() {
  const settings = await prisma.companySettings.findFirst();
  const prefix = settings?.purchasePrefix ?? "PUR";

  const ids = await getInternalIds();
  const nextByTag = await renumberPurchases(prefix, ids);
  await syncInterCompanyPurchases(ids, prefix);

  // Recompute counters after inter-company sync.
  const all = await prisma.purchase.findMany({
    where: { deletedAt: null },
    select: { purchaseNumber: true },
  });
  const counters: Record<Tag, number> = { SA: 1, BH: 1 };
  for (const row of all) {
    const parsed = parsePurchasePrefix(prefix, row.purchaseNumber);
    if (!parsed) continue;
    counters[parsed.tag] = Math.max(counters[parsed.tag], parsed.seq + 1);
  }

  if (settings) {
    await prisma.companySettings.update({
      where: { id: settings.id },
      data: {
        nextPurchaseNumberByTag: {
          SA: Math.max(nextByTag.SA, counters.SA),
          BH: Math.max(nextByTag.BH, counters.BH),
        },
      },
    });
  }

  console.log("Done. Next purchase numbers:", counters);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
