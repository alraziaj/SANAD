import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
loadEnv({ path: path.join(projectRoot, ".env") });
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
const cs = (process.env.DATABASE_URL ?? "").replace(/^postgres:\/\//, "postgresql://");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: cs }) });

async function main() {
  const credits = await prisma.creditNote.findMany({
    include: { invoice: { select: { invoiceNumber: true } } },
    orderBy: { creditNoteNumber: "asc" },
  });
  const debits = await prisma.debitNote.findMany({
    include: { invoice: { select: { invoiceNumber: true } } },
    orderBy: { debitNoteNumber: "asc" },
  });

  console.log("=== اشعارات دائن ===");
  credits.forEach(c => console.log(`  ${c.creditNoteNumber} → ${c.invoice.invoiceNumber} | SAR ${c.total}`));

  console.log("\n=== اشعارات مدين ===");
  debits.forEach(d => console.log(`  ${d.debitNoteNumber} → ${d.invoice.invoiceNumber} | SAR ${d.total}`));

  console.log("\n=== All invoices (bulk client) ===");
  const invoices = await prisma.invoice.findMany({
    where: { clientId: "bulk-client-001" },
    select: { invoiceNumber: true, status: true },
    orderBy: { invoiceNumber: "asc" },
  });
  invoices.forEach(i => console.log(`  ${i.invoiceNumber} [${i.status}]`));
}

main().catch(console.error).finally(() => prisma.$disconnect());
