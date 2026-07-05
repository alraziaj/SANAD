import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
loadEnv({ path: path.join(projectRoot, ".env") });
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

async function main() {
  const { PrismaPg } = await import("@prisma/adapter-pg");
  const { PrismaClient } = await import("../src/generated/prisma/client");
  const { runPurchaseCostCenterBackfill } = await import("../src/backend/purchases/purchase-number-backfill");

  const cs = (process.env.DATABASE_URL ?? "").replace(/^postgres:\/\//, "postgresql://");
  if (!cs) throw new Error("DATABASE_URL is not set in .env");

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: cs }) });

  try {
    const owner = await prisma.user.findFirst({
      where: { role: "ADMIN" },
      select: { id: true, email: true },
      orderBy: { createdAt: "asc" },
    });
    if (!owner) throw new Error("No admin user found");

    console.log(`Running purchase backfill for ${owner.email}...`);
    const result = await runPurchaseCostCenterBackfill(owner.id);
    console.log("Done:", result);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
