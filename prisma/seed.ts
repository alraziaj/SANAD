import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { hashPassword } from "better-auth/crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, UserRole } from "../src/generated/prisma/client";

// Load `.env` from project root (one level above `prisma/`), not only from `process.cwd()`.
const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
loadEnv({ path: path.join(projectRoot, ".env") });

// Allow self-signed certificates (required for Supabase SSL in some environments)
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

// Prefer DIRECT_URL (bypasses pgbouncer which blocks some queries during seeding)
const connectionString = (process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "").replace(/^postgres:\/\//, "postgresql://");
if (!connectionString) {
  throw new Error(
    "DATABASE_URL is not set. Run: npm.cmd run env:init — then edit .env with your real PostgreSQL URL (see .env.example).",
  );
}
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

async function main() {
  console.log("Seeding database...");

  // Skip seeding if database already has users (production guard)
  const existingUsers = await prisma.user.count();
  if (existingUsers > 0) {
    console.log(`Database already has ${existingUsers} user(s) — skipping seed.`);
    return;
  }

  // Clean up
  await prisma.shipmentStatusHistory.deleteMany();
  await prisma.shipment.deleteMany();
  await prisma.invoiceItem.deleteMany();
  await prisma.invoiceInstallment.deleteMany();
  await prisma.quoteItem.deleteMany();
  await prisma.quote.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.client.deleteMany();
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.verification.deleteMany();
  await prisma.user.deleteMany();
  await prisma.companySettings.deleteMany();

  // ─── Users ───────────────────────────────────────────

  const admin = await prisma.user.create({
    data: {
      name: "Admin User",
      email: "admin@example.com",
      emailVerified: true,
      role: UserRole.ADMIN,
    },
  });

  const manager = await prisma.user.create({
    data: {
      name: "Sarah Manager",
      email: "sarah@example.com",
      emailVerified: true,
      role: UserRole.USER,
    },
  });

  const staff = await prisma.user.create({
    data: {
      name: "John Staff",
      email: "john@example.com",
      emailVerified: true,
      role: UserRole.USER,
    },
  });

  // Create accounts with password "password123" (hashed by Better Auth at runtime)
  for (const user of [admin, manager, staff]) {
    await prisma.account.create({
      data: {
        userId: user.id,
        accountId: user.id,
        providerId: "credential",
        password: await hashPassword("password123"),
      },
    });
  }

  const portalUser = await prisma.user.create({
    data: {
      name: "حساب تجريبي",
      email: "test@gmail.com",
      emailVerified: true,
      role: UserRole.ADMIN,
    },
  });

  await prisma.account.create({
    data: {
      userId: portalUser.id,
      accountId: portalUser.id,
      providerId: "credential",
      password: await hashPassword("0000"),
    },
  });

  // ─── Company Settings (no demo clients / invoices / quotes / shipments) ───

  await prisma.companySettings.create({
    data: {
      name: "Atlas Global Trading",
      address: "1200 Business Center Drive, Suite 500\nHouston, TX 77002",
      phone: "+1 713 555 0100",
      email: "info@atlasglobal.com",
      website: "www.atlasglobal.com",
      taxId: "US-TAX-88776655",
      bankDetails:
        "Bank: First National Bank\nAccount: 1234567890\nRouting: 021000021\nSWIFT: FNBAUS33",
      invoicePrefix: "INV",
      quotePrefix: "QT",
      shipmentPrefix: "SHP",
      tripPrefix: "TRP",
      nextInvoiceNumber: 1,
      nextQuoteNumber: 1,
      nextShipmentNumber: 1,
      nextTripNumber: 1,
      defaultCurrency: "USD",
      defaultTaxRate: 5,
    },
  });

  console.log("Seed completed successfully!");
  console.log(
    "Created: 4 users (portal test: test@gmail.com / 0000). No demo clients — add clients from the dashboard.",
  );
}

main()
  .catch((e) => {
    console.error("Seed failed:", JSON.stringify(e, null, 2));
    console.error("Cause:", JSON.stringify(e?.cause, null, 2));
    console.error("Message:", e?.message);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
