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
  const users = await prisma.user.findMany({ select: { id: true, email: true, role: true } });
  console.log("All users:");
  users.forEach(u => console.log(`  ${u.role} | ${u.email} | ${u.id}`));

  const portalAdmin = users.find(u => u.email === "info@tamayozline.com");
  if (!portalAdmin) throw new Error("info@tamayozline.com not found!");

  // Find invoices owned by a different user that belong to our bulk client
  const wrongInvoices = await prisma.invoice.findMany({
    where: { clientId: "bulk-client-001", userId: { not: portalAdmin.id } },
    select: { id: true, invoiceNumber: true, userId: true },
  });

  console.log(`\nInvoices with wrong owner: ${wrongInvoices.length}`);
  wrongInvoices.forEach(i => console.log(`  ${i.invoiceNumber} — userId: ${i.userId}`));

  if (wrongInvoices.length > 0) {
    const result = await prisma.invoice.updateMany({
      where: { clientId: "bulk-client-001", userId: { not: portalAdmin.id } },
      data: { userId: portalAdmin.id },
    });
    console.log(`\nFixed ${result.count} invoices → now owned by ${portalAdmin.email}`);
  } else {
    console.log("\nAll invoices already have the correct owner.");
  }

  // Also fix the client ownership if there's a userId field
  const client = await prisma.client.findUnique({ where: { id: "bulk-client-001" } });
  console.log(`\nClient: ${client?.name}`);
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
