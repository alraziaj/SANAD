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
  const invoices = await prisma.invoice.findMany({
    where: { clientId: "bulk-client-001" },
    select: { invoiceNumber: true },
    orderBy: { invoiceNumber: "asc" },
  });
  invoices.forEach(i => console.log(i.invoiceNumber));
}
main().catch(console.error).finally(() => prisma.$disconnect());
