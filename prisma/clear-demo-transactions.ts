/**
 * Removes all clients and related invoices, quotes, and shipments (demo / seed data).
 * Preserves users, sessions, company settings (counters reset to 1), vehicles, trips, etc.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
loadEnv({ path: path.join(projectRoot, ".env") });

const connectionString = (process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "").replace(
  /^postgres:\/\//,
  "postgresql://",
);
if (!connectionString) {
  throw new Error("DATABASE_URL is not set.");
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

async function main() {
  const deleted = await prisma.$transaction(async (tx) => {
    const h = await tx.shipmentStatusHistory.deleteMany();
    const s = await tx.shipment.deleteMany();
    const qi = await tx.quoteItem.deleteMany();
    const q = await tx.quote.deleteMany();
    const ii = await tx.invoiceItem.deleteMany();
    const inst = await tx.invoiceInstallment.deleteMany();
    const inv = await tx.invoice.deleteMany();
    const c = await tx.client.deleteMany();
    return {
      shipmentStatusHistory: h.count,
      shipments: s.count,
      quoteItems: qi.count,
      quotes: q.count,
      invoiceItems: ii.count,
      installments: inst.count,
      invoices: inv.count,
      clients: c.count,
    };
  });

  await prisma.companySettings.updateMany({
    data: {
      nextInvoiceNumber: 1,
      nextInvoiceNumberByTag: {},
      draftInvoicePrefix: "DINV",
      nextDraftInvoiceNumber: 1,
      nextDraftInvoiceNumberByTag: {},
      nextQuoteNumber: 1,
      nextQuoteNumberByTag: {},
      nextShipmentNumber: 1,
      nextTripNumber: 1,
      nextPurchaseNumber: 1,
      nextPurchaseNumberByTag: {},
      nextCreditNoteNumber: 1,
      nextCreditNoteNumberByTag: {},
      nextDebitNoteNumber: 1,
      nextDebitNoteNumberByTag: {},
    },
  });

  console.log("Cleared demo business data:", deleted);
  console.log("Company numbering reset to 1 for invoices, quotes, shipments, trips.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
