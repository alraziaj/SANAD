/**
 * One-time backfill: create a سند قبض (PaymentReceipt) for every invoice that
 * was already paid (amountPaid > 0) before the receipt feature existed and has
 * no PaymentReceipt rows yet.
 *
 * Behavior:
 *   - One receipt per invoice, amount = invoice.amountPaid
 *   - paymentDate = invoice.updatedAt (best guess for when payment was recorded)
 *   - paymentMethod = BANK_TRANSFER (the app default)
 *   - notes = marker so these can be identified as backfilled
 *   - receiptNumber consumed from CompanySettings.nextReceiptNumber
 *   - Invoice status normalized to PAID (مدفوع) or PARTIALLY_PAID (جزئي)
 *     based on amountPaid vs total. DRAFT / CANCELLED are left alone.
 *
 * Run:  npm run db:backfill-receipts          (dry run — lists what would change)
 *       npm run db:backfill-receipts -- --apply   (actually writes)
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { InvoiceStatus } from "../src/generated/prisma/enums";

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

const APPLY = process.argv.includes("--apply");
const BACKFILL_NOTE = "سند قبض مُنشأ تلقائيًا (دفعة سابقة قبل تفعيل الميزة)";

async function main() {
  const candidates = await prisma.invoice.findMany({
    where: {
      amountPaid: { gt: 0 },
      paymentReceipts: { none: {} },
      deletedAt: null,
    },
    select: {
      id: true,
      invoiceNumber: true,
      clientId: true,
      userId: true,
      amountPaid: true,
      total: true,
      status: true,
      currency: true,
      updatedAt: true,
      issueDate: true,
    },
    orderBy: { updatedAt: "asc" },
  });

  function targetStatus(
    current: InvoiceStatus,
    paid: number,
    total: number,
  ): InvoiceStatus {
    if (current === InvoiceStatus.DRAFT || current === InvoiceStatus.CANCELLED) return current;
    if (paid >= total - 1e-4) return InvoiceStatus.PAID;
    return InvoiceStatus.PARTIALLY_PAID;
  }

  console.log(`Found ${candidates.length} invoice(s) to backfill.`);
  if (candidates.length === 0) {
    return;
  }

  for (const inv of candidates.slice(0, 20)) {
    const next = targetStatus(inv.status, inv.amountPaid, inv.total);
    const statusChange = next === inv.status ? "" : `  status ${inv.status} → ${next}`;
    console.log(
      `  - ${inv.invoiceNumber}  paid=${inv.amountPaid}/${inv.total} ${inv.currency}  date=${inv.updatedAt
        .toISOString()
        .slice(0, 10)}${statusChange}`,
    );
  }
  if (candidates.length > 20) {
    console.log(`  … and ${candidates.length - 20} more`);
  }

  if (!APPLY) {
    console.log("\nDry run only. Re-run with --apply to actually create receipts.");
    return;
  }

  let created = 0;
  let statusFixed = 0;
  for (const inv of candidates) {
    const next = targetStatus(inv.status, inv.amountPaid, inv.total);
    const { receipt, didFixStatus } = await prisma.$transaction(async (tx) => {
      const settings = await tx.companySettings.findFirst();
      if (!settings) throw new Error("CompanySettings row missing");

      const nextNumber = settings.nextReceiptNumber;
      await tx.companySettings.update({
        where: { id: settings.id },
        data: { nextReceiptNumber: nextNumber + 1 },
      });

      const paymentDate = inv.updatedAt ?? inv.issueDate ?? new Date();
      const year = paymentDate.getFullYear();
      const padded = String(nextNumber).padStart(4, "0");
      const receiptNumber = `${settings.receiptPrefix}-${year}-${padded}`;

      let didFix = false;
      if (next !== inv.status) {
        await tx.invoice.update({
          where: { id: inv.id },
          data: { status: next },
        });
        didFix = true;
      }

      const r = await tx.paymentReceipt.create({
        data: {
          receiptNumber,
          invoiceId: inv.id,
          clientId: inv.clientId,
          userId: inv.userId,
          amount: inv.amountPaid,
          currency: inv.currency,
          paymentMethod: "BANK_TRANSFER",
          transactionRef: null,
          paymentDate,
          notes: BACKFILL_NOTE,
        },
      });
      return { receipt: r, didFixStatus: didFix };
    });
    created += 1;
    if (didFixStatus) statusFixed += 1;
    const statusNote = didFixStatus ? `  (status → ${next})` : "";
    console.log(`  ✓ ${inv.invoiceNumber}  →  ${receipt.receiptNumber}${statusNote}`);
  }

  console.log(`\nCreated ${created} payment receipt(s).  Status normalized on ${statusFixed} invoice(s).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
