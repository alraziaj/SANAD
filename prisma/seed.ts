import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { hashPassword } from "better-auth/crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, InvoiceStatus, QuoteStatus, ShipmentStatus, UserRole } from "../src/generated/prisma/client";

// Load `.env` from project root (one level above `prisma/`), not only from `process.cwd()`.
const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
loadEnv({ path: path.join(projectRoot, ".env") });

// Allow self-signed certificates (required for Supabase SSL in some environments)
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

// Use DATABASE_URL by default so seeded credentials match the app runtime DB.
// (If you use a pooler, DATABASE_URL and DIRECT_URL should still point to the same DB;
// but in some setups they differ across environments.)
const connectionString = (process.env.DATABASE_URL ?? process.env.DIRECT_URL ?? "").replace(/^postgres:\/\//, "postgresql://");
if (!connectionString) {
  throw new Error(
    "DATABASE_URL is not set. Run: npm.cmd run env:init — then edit .env with your real PostgreSQL URL (see .env.example).",
  );
}
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

function daysAgo(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
}

function daysFromNow(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
}

async function main() {
  console.log("Seeding database...");

  // Always ensure the main portal admin exists and reset its password (idempotent).
  // This runs even if the DB already has users (safe for prod).
  const portalEmail = "info@tamayozline.com";
  const portalPassword = "7130";
  const portalUser = await prisma.user.upsert({
    where: { email: portalEmail },
    update: {
      name: "Tamayoz Admin",
      emailVerified: true,
      role: UserRole.ADMIN,
    },
    create: {
      name: "Tamayoz Admin",
      email: portalEmail,
      emailVerified: true,
      role: UserRole.ADMIN,
    },
  });
  const existingPortalAccount = await prisma.account.findFirst({
    where: { providerId: "credential", accountId: portalUser.id },
    select: { id: true },
  });
  if (existingPortalAccount) {
    await prisma.account.update({
      where: { id: existingPortalAccount.id },
      data: { userId: portalUser.id, password: await hashPassword(portalPassword) },
    });
  } else {
    await prisma.account.create({
      data: {
        userId: portalUser.id,
        accountId: portalUser.id,
        providerId: "credential",
        password: await hashPassword(portalPassword),
      },
    });
  }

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

  // (Removed) demo portal user `test@gmail.com` — no longer allowed.

  // ─── Clients ─────────────────────────────────────────

  const clients = await Promise.all([
    prisma.client.create({
      data: {
        name: "Ahmed Al-Rashid",
        company: "Al-Rashid Trading Co.",
        email: "ahmed@alrashid.com",
        phone: "+966 50 123 4567",
        address: "King Fahd Road, Building 45",
        city: "Riyadh",
        country: "Saudi Arabia",
        taxId: "SA-123456789",
        notes: "Premium client, prefers SAR invoices",
      },
    }),
    prisma.client.create({
      data: {
        name: "Maria Santos",
        company: "Santos Import/Export LLC",
        email: "maria@santosllc.com",
        phone: "+1 305 555 0123",
        address: "8700 NW 36th St, Suite 120",
        city: "Miami",
        country: "USA",
        taxId: "US-987654321",
        notes: "Net 30 payment terms",
      },
    }),
    prisma.client.create({
      data: {
        name: "Chen Wei",
        company: "Pacific Star Logistics",
        email: "chen@pacificstar.cn",
        phone: "+86 21 1234 5678",
        address: "88 Century Avenue, Pudong",
        city: "Shanghai",
        country: "China",
        taxId: "CN-456789123",
      },
    }),
    prisma.client.create({
      data: {
        name: "Klaus Mueller",
        company: "Mueller & Söhne GmbH",
        email: "klaus@mueller-soehne.de",
        phone: "+49 89 123 456",
        address: "Maximilianstraße 22",
        city: "Munich",
        country: "Germany",
        taxId: "DE-321654987",
      },
    }),
    prisma.client.create({
      data: {
        name: "Fatima Hassan",
        company: "Gulf Shipping Solutions",
        email: "fatima@gulfshipping.ae",
        phone: "+971 4 555 6789",
        address: "Dubai Marina, Tower B, Floor 12",
        city: "Dubai",
        country: "UAE",
        taxId: "AE-789123456",
        notes: "Handles bulk shipments",
      },
    }),
    prisma.client.create({
      data: {
        name: "James Carter",
        company: "Carter & Associates",
        email: "james@carterassoc.co.uk",
        phone: "+44 20 7946 0958",
        address: "14 Lombard Street",
        city: "London",
        country: "UK",
        taxId: "GB-654321789",
      },
    }),
    prisma.client.create({
      data: {
        name: "Yuki Tanaka",
        company: "Tanaka Electronics",
        email: "yuki@tanaka-elec.jp",
        phone: "+81 3 1234 5678",
        address: "Shibuya 2-21-1",
        city: "Tokyo",
        country: "Japan",
      },
    }),
    prisma.client.create({
      data: {
        name: "Omar Benali",
        company: "Benali Freight Services",
        email: "omar@benalifreight.ma",
        phone: "+212 522 123 456",
        address: "Boulevard Zerktouni 88",
        city: "Casablanca",
        country: "Morocco",
      },
    }),
    prisma.client.create({
      data: {
        name: "Isabella Rossi",
        company: "Rossi Mediterranean Trade",
        email: "isabella@rossitrade.it",
        phone: "+39 02 1234 5678",
        address: "Via Montenapoleone 8",
        city: "Milan",
        country: "Italy",
        taxId: "IT-112233445",
      },
    }),
    prisma.client.create({
      data: {
        name: "David Park",
        company: "Park Industries Korea",
        email: "david@parkindustries.kr",
        phone: "+82 2 555 1234",
        address: "Gangnam-gu, Teheran-ro 152",
        city: "Seoul",
        country: "South Korea",
        taxId: "KR-998877665",
      },
    }),
    prisma.client.create({
      data: {
        name: "Amira Khalil",
        company: "Khalil & Partners",
        email: "amira@khalilpartners.eg",
        phone: "+20 2 2345 6789",
        address: "26th of July Corridor",
        city: "Cairo",
        country: "Egypt",
      },
    }),
    prisma.client.create({
      data: {
        name: "Lucas Fernandes",
        company: "Fernandes Commodities SA",
        email: "lucas@fernandes.com.br",
        phone: "+55 11 9876 5432",
        address: "Av Paulista 1578",
        city: "São Paulo",
        country: "Brazil",
        taxId: "BR-556677889",
      },
    }),
    prisma.client.create({
      data: {
        name: "Priya Sharma",
        company: "Sharma Global Exports",
        email: "priya@sharmaexports.in",
        phone: "+91 22 4567 8901",
        address: "Bandra Kurla Complex",
        city: "Mumbai",
        country: "India",
        taxId: "IN-334455667",
      },
    }),
    prisma.client.create({
      data: {
        name: "Erik Johansson",
        company: "Nordic Supply Chain AB",
        email: "erik@nordicsupply.se",
        phone: "+46 8 123 456",
        address: "Kungsgatan 44",
        city: "Stockholm",
        country: "Sweden",
      },
    }),
    prisma.client.create({
      data: {
        name: "Sophie Dubois",
        company: "Dubois Logistics France",
        email: "sophie@duboislogistics.fr",
        phone: "+33 1 23 45 67 89",
        address: "15 Rue du Commerce",
        city: "Paris",
        country: "France",
        taxId: "FR-778899001",
      },
    }),
  ]);

  // ─── Company Settings ───

  await prisma.companySettings.create({
    data: {
      name: "مؤسسة التميز لاين",
      address: "المملكة العربية السعودية، الخبر | الدمام",
      phone: "+966 538658447",
      email: "info@tamayozline.com",
      website: "tamayozline.com",
      taxId: "",
      bankDetails:
        "Bank: First National Bank\nAccount: 1234567890\nRouting: 021000021\nSWIFT: FNBAUS33",
      invoicePrefix: "INV",
      quotePrefix: "QT",
      shipmentPrefix: "SHP",
      tripPrefix: "TRP",
      nextInvoiceNumber: 31,
      nextQuoteNumber: 16,
      nextShipmentNumber: 26,
      nextTripNumber: 1,
      defaultCurrency: "USD",
      defaultTaxRate: 5,
    },
  });

  // ─── Invoices ────────────────────────────────────────

  const invoiceData = [
    { client: 0, number: "INV-2026-0001", status: InvoiceStatus.PAID, days: 150, amount: 12500, paid: 12500, items: [{ desc: "Sea Freight - Container 40ft", qty: 2, price: 4500 }, { desc: "Customs Clearance", qty: 1, price: 1500 }, { desc: "Insurance Premium", qty: 1, price: 2000 }] },
    { client: 1, number: "INV-2026-0002", status: InvoiceStatus.PAID, days: 140, amount: 8750, paid: 8750, items: [{ desc: "Air Freight - 500kg", qty: 1, price: 6250 }, { desc: "Handling Fee", qty: 1, price: 500 }, { desc: "Documentation", qty: 1, price: 2000 }] },
    { client: 2, number: "INV-2026-0003", status: InvoiceStatus.SENT, days: 30, amount: 45000, paid: 0, items: [{ desc: "Bulk Cargo Shipping - 20 tons", qty: 1, price: 35000 }, { desc: "Port Handling", qty: 2, price: 2500 }, { desc: "Customs Brokerage", qty: 1, price: 5000 }] },
    { client: 3, number: "INV-2026-0004", status: InvoiceStatus.SENT, days: 25, amount: 6200, paid: 0, items: [{ desc: "Warehouse Storage - 1 month", qty: 1, price: 3200 }, { desc: "Inventory Management", qty: 1, price: 1500 }, { desc: "Pick & Pack Service", qty: 1, price: 1500 }] },
    { client: 4, number: "INV-2026-0005", status: InvoiceStatus.PARTIALLY_PAID, days: 60, amount: 22000, paid: 11000, items: [{ desc: "Full Container Load (FCL)", qty: 3, price: 5500 }, { desc: "Terminal Handling", qty: 3, price: 800 }, { desc: "Bill of Lading", qty: 3, price: 350 }] },
    { client: 5, number: "INV-2026-0006", status: InvoiceStatus.OVERDUE, days: 90, amount: 15800, paid: 0, items: [{ desc: "LCL Shipment - 8 CBM", qty: 1, price: 9800 }, { desc: "Fumigation Certificate", qty: 1, price: 1200 }, { desc: "Origin Certificate", qty: 1, price: 800 }, { desc: "Freight Insurance", qty: 1, price: 4000 }] },
    { client: 6, number: "INV-2026-0007", status: InvoiceStatus.DRAFT, days: 5, amount: 3400, paid: 0, items: [{ desc: "Express Courier Service", qty: 10, price: 250 }, { desc: "Packaging Materials", qty: 1, price: 900 }] },
    { client: 7, number: "INV-2026-0008", status: InvoiceStatus.DRAFT, days: 2, amount: 28500, paid: 0, items: [{ desc: "Reefer Container 40ft", qty: 2, price: 11000 }, { desc: "Temperature Monitoring", qty: 2, price: 1250 }, { desc: "Phytosanitary Certificate", qty: 2, price: 1500 }] },
    { client: 0, number: "INV-2026-0009", status: InvoiceStatus.PAID, days: 120, amount: 9300, paid: 9300, items: [{ desc: "Land Transport - Riyadh to Jeddah", qty: 1, price: 5500 }, { desc: "Loading/Unloading", qty: 2, price: 900 }, { desc: "Transport Insurance", qty: 1, price: 2000 }] },
    { client: 1, number: "INV-2026-0010", status: InvoiceStatus.SENT, days: 15, amount: 18900, paid: 0, items: [{ desc: "Project Cargo Handling", qty: 1, price: 12000 }, { desc: "Crane Service", qty: 1, price: 4500 }, { desc: "Special Equipment", qty: 1, price: 2400 }] },
    { client: 8, number: "INV-2026-0011", status: InvoiceStatus.PAID, days: 100, amount: 7650, paid: 7650, items: [{ desc: "Mediterranean Route - LCL", qty: 1, price: 5150 }, { desc: "Port Fees", qty: 1, price: 1200 }, { desc: "Documentation Fee", qty: 1, price: 1300 }] },
    { client: 9, number: "INV-2026-0012", status: InvoiceStatus.CANCELLED, days: 80, amount: 5000, paid: 0, items: [{ desc: "Electronics Shipping", qty: 1, price: 3500 }, { desc: "Protective Packaging", qty: 1, price: 1500 }] },
    { client: 10, number: "INV-2026-0013", status: InvoiceStatus.PARTIALLY_PAID, days: 45, amount: 32000, paid: 16000, items: [{ desc: "Nile River Transport", qty: 1, price: 20000 }, { desc: "Loading at Port Said", qty: 1, price: 6000 }, { desc: "Customs & Duties", qty: 1, price: 6000 }] },
    { client: 11, number: "INV-2026-0014", status: InvoiceStatus.SENT, days: 20, amount: 14200, paid: 0, items: [{ desc: "Coffee Beans Shipment - 5 tons", qty: 1, price: 8200 }, { desc: "Quality Inspection", qty: 1, price: 2000 }, { desc: "Fumigation", qty: 1, price: 1500 }, { desc: "Export Documentation", qty: 1, price: 2500 }] },
    { client: 12, number: "INV-2026-0015", status: InvoiceStatus.OVERDUE, days: 70, amount: 41000, paid: 0, items: [{ desc: "Textile Export - Full Container", qty: 4, price: 8000 }, { desc: "Quality Certification", qty: 4, price: 750 }, { desc: "Port Charges", qty: 1, price: 5000 }] },
    { client: 13, number: "INV-2026-0016", status: InvoiceStatus.PAID, days: 110, amount: 6800, paid: 6800, items: [{ desc: "Nordic Express Delivery", qty: 1, price: 4800 }, { desc: "Cold Chain Management", qty: 1, price: 2000 }] },
    { client: 14, number: "INV-2026-0017", status: InvoiceStatus.VIEWED, days: 18, amount: 23500, paid: 0, items: [{ desc: "Wine Shipment - Temp Controlled", qty: 1, price: 15000 }, { desc: "Customs Clearance France", qty: 1, price: 3500 }, { desc: "Last Mile Delivery", qty: 1, price: 5000 }] },
    { client: 2, number: "INV-2026-0018", status: InvoiceStatus.PAID, days: 95, amount: 52000, paid: 52000, items: [{ desc: "Machinery Import - Heavy Lift", qty: 1, price: 40000 }, { desc: "Crane & Rigging", qty: 1, price: 8000 }, { desc: "Insurance - High Value", qty: 1, price: 4000 }] },
    { client: 4, number: "INV-2026-0019", status: InvoiceStatus.SENT, days: 10, amount: 16500, paid: 0, items: [{ desc: "Dubai to Jeddah FCL", qty: 2, price: 6000 }, { desc: "Terminal Charges", qty: 2, price: 1250 }, { desc: "Customs Processing", qty: 1, price: 1000 }] },
    { client: 3, number: "INV-2026-0020", status: InvoiceStatus.DRAFT, days: 1, amount: 9800, paid: 0, items: [{ desc: "European Road Freight", qty: 1, price: 7300 }, { desc: "Border Crossing Fees", qty: 1, price: 1500 }, { desc: "Documentation", qty: 1, price: 1000 }] },
    { client: 5, number: "INV-2026-0021", status: InvoiceStatus.PAID, days: 130, amount: 11200, paid: 11200, items: [{ desc: "UK Import Service", qty: 1, price: 8200 }, { desc: "VAT Processing", qty: 1, price: 1500 }, { desc: "Delivery to Warehouse", qty: 1, price: 1500 }] },
    { client: 7, number: "INV-2026-0022", status: InvoiceStatus.PARTIALLY_PAID, days: 55, amount: 19500, paid: 8000, items: [{ desc: "Morocco-Spain Ferry Cargo", qty: 1, price: 12000 }, { desc: "Cross-Border Paperwork", qty: 1, price: 3500 }, { desc: "Inland Transport", qty: 1, price: 4000 }] },
    { client: 6, number: "INV-2026-0023", status: InvoiceStatus.SENT, days: 8, amount: 27800, paid: 0, items: [{ desc: "Electronics Air Freight", qty: 1, price: 18000 }, { desc: "Anti-Static Packaging", qty: 1, price: 3800 }, { desc: "Express Customs", qty: 1, price: 3000 }, { desc: "Door-to-Door Service", qty: 1, price: 3000 }] },
    { client: 9, number: "INV-2026-0024", status: InvoiceStatus.PAID, days: 85, amount: 8900, paid: 8900, items: [{ desc: "Seoul-Houston Direct Ship", qty: 1, price: 6400 }, { desc: "Container Deposit", qty: 1, price: 1500 }, { desc: "Documentation Fee", qty: 1, price: 1000 }] },
    { client: 11, number: "INV-2026-0025", status: InvoiceStatus.OVERDUE, days: 65, amount: 35000, paid: 10000, items: [{ desc: "Agricultural Export - Bulk", qty: 1, price: 25000 }, { desc: "Phytosanitary Cert", qty: 1, price: 2000 }, { desc: "Port Storage 2 weeks", qty: 1, price: 4000 }, { desc: "Loading Supervision", qty: 1, price: 4000 }] },
    { client: 14, number: "INV-2026-0026", status: InvoiceStatus.PAID, days: 105, amount: 4500, paid: 4500, items: [{ desc: "Sample Shipment Express", qty: 5, price: 700 }, { desc: "Packing Service", qty: 1, price: 1000 }] },
    { client: 12, number: "INV-2026-0027", status: InvoiceStatus.SENT, days: 12, amount: 21000, paid: 0, items: [{ desc: "Auto Parts Container", qty: 2, price: 8500 }, { desc: "Fumigation", qty: 2, price: 1000 }, { desc: "Bill of Lading", qty: 2, price: 500 }] },
    { client: 10, number: "INV-2026-0028", status: InvoiceStatus.VIEWED, days: 22, amount: 13500, paid: 0, items: [{ desc: "Cairo-Alexandria Transport", qty: 1, price: 8000 }, { desc: "Warehouse Transfer", qty: 1, price: 3500 }, { desc: "Inventory Count", qty: 1, price: 2000 }] },
    { client: 8, number: "INV-2026-0029", status: InvoiceStatus.PAID, days: 75, amount: 17800, paid: 17800, items: [{ desc: "Italy-Dubai FCL", qty: 2, price: 7000 }, { desc: "Mediterranean Surcharge", qty: 1, price: 1800 }, { desc: "Insurance", qty: 1, price: 2000 }] },
    { client: 13, number: "INV-2026-0030", status: InvoiceStatus.DRAFT, days: 0, amount: 31000, paid: 0, items: [{ desc: "Scandinavian Distribution", qty: 1, price: 22000 }, { desc: "Multi-Stop Delivery", qty: 3, price: 2000 }, { desc: "Climate Control", qty: 1, price: 3000 }] },
  ];

  for (const inv of invoiceData) {
    const subtotal = inv.items.reduce((sum, item) => sum + item.qty * item.price, 0);
    const taxRate = 5;
    const taxAmount = subtotal * (taxRate / 100);
    const total = subtotal + taxAmount;

    await prisma.invoice.create({
      data: {
        invoiceNumber: inv.number,
        clientId: clients[inv.client].id,
        userId: admin.id,
        status: inv.status,
        issueDate: daysAgo(inv.days),
        dueDate: daysAgo(inv.days - 30),
        subtotal,
        taxRate,
        taxAmount,
        total,
        amountPaid: inv.paid > 0 ? Math.min(inv.paid * (1 + taxRate / 100), total) : 0,
        currency: "USD",
        items: {
          create: inv.items.map((item, idx) => ({
            description: item.desc,
            quantity: item.qty,
            unitPrice: item.price,
            total: item.qty * item.price,
            sortOrder: idx,
          })),
        },
      },
    });
  }

  // ─── Quotes ──────────────────────────────────────────

  const quoteData = [
    { client: 2, number: "QT-2026-0001", status: QuoteStatus.CONVERTED, days: 60, items: [{ desc: "Annual Freight Contract", qty: 12, price: 8000 }, { desc: "Dedicated Account Manager", qty: 1, price: 5000 }] },
    { client: 0, number: "QT-2026-0002", status: QuoteStatus.ACCEPTED, days: 40, items: [{ desc: "Riyadh Warehouse Lease - 6 months", qty: 6, price: 4500 }, { desc: "Security Service", qty: 6, price: 800 }] },
    { client: 5, number: "QT-2026-0003", status: QuoteStatus.SENT, days: 15, items: [{ desc: "UK-US Shipping Contract Q2", qty: 1, price: 45000 }, { desc: "Priority Processing", qty: 1, price: 5000 }] },
    { client: 1, number: "QT-2026-0004", status: QuoteStatus.SENT, days: 10, items: [{ desc: "Miami Port Services", qty: 1, price: 12000 }, { desc: "Bonded Warehouse", qty: 3, price: 3000 }, { desc: "Distribution Network", qty: 1, price: 8000 }] },
    { client: 4, number: "QT-2026-0005", status: QuoteStatus.DRAFT, days: 3, items: [{ desc: "Dubai-Riyadh Express Route", qty: 1, price: 15000 }, { desc: "Same Day Customs", qty: 1, price: 3000 }] },
    { client: 3, number: "QT-2026-0006", status: QuoteStatus.REJECTED, days: 50, items: [{ desc: "European Distribution Hub", qty: 1, price: 85000 }, { desc: "IT Integration", qty: 1, price: 15000 }] },
    { client: 8, number: "QT-2026-0007", status: QuoteStatus.EXPIRED, days: 90, items: [{ desc: "Mediterranean Route Package", qty: 1, price: 28000 }] },
    { client: 6, number: "QT-2026-0008", status: QuoteStatus.SENT, days: 7, items: [{ desc: "Electronics Supply Chain Solution", qty: 1, price: 55000 }, { desc: "Tracking System Setup", qty: 1, price: 8000 }, { desc: "Monthly Maintenance", qty: 12, price: 1200 }] },
    { client: 11, number: "QT-2026-0009", status: QuoteStatus.ACCEPTED, days: 35, items: [{ desc: "Coffee Export Season Contract", qty: 1, price: 72000 }, { desc: "Quality Control Service", qty: 12, price: 1500 }] },
    { client: 13, number: "QT-2026-0010", status: QuoteStatus.DRAFT, days: 1, items: [{ desc: "Nordic Cold Chain Solution", qty: 1, price: 42000 }, { desc: "Temperature IoT Sensors", qty: 20, price: 350 }] },
    { client: 12, number: "QT-2026-0011", status: QuoteStatus.SENT, days: 5, items: [{ desc: "India Export Services Annual", qty: 1, price: 95000 }, { desc: "Compliance Management", qty: 1, price: 12000 }] },
    { client: 9, number: "QT-2026-0012", status: QuoteStatus.CONVERTED, days: 55, items: [{ desc: "Korea-US Logistics Package", qty: 1, price: 38000 }, { desc: "Customs Brokerage Retainer", qty: 12, price: 2000 }] },
    { client: 7, number: "QT-2026-0013", status: QuoteStatus.ACCEPTED, days: 25, items: [{ desc: "North Africa Distribution", qty: 1, price: 33000 }, { desc: "Local Fleet Access", qty: 6, price: 4000 }] },
    { client: 14, number: "QT-2026-0014", status: QuoteStatus.SENT, days: 4, items: [{ desc: "French Wine Export Program", qty: 1, price: 62000 }, { desc: "Climate-Controlled Storage", qty: 6, price: 5000 }] },
    { client: 10, number: "QT-2026-0015", status: QuoteStatus.DRAFT, days: 0, items: [{ desc: "Egypt Import Facilitation", qty: 1, price: 48000 }, { desc: "Government Liaison", qty: 1, price: 8000 }] },
  ];

  for (const q of quoteData) {
    const subtotal = q.items.reduce((sum, item) => sum + item.qty * item.price, 0);
    const taxRate = 5;
    const taxAmount = subtotal * (taxRate / 100);
    const total = subtotal + taxAmount;
    const totalItemQuantity = q.items.reduce((sum, item) => sum + item.qty, 0);

    await prisma.quote.create({
      data: {
        quoteNumber: q.number,
        clientId: clients[q.client].id,
        userId: admin.id,
        status: q.status,
        issueDate: daysAgo(q.days),
        validUntil: daysAgo(q.days - 30),
        subtotal,
        taxRate,
        taxAmount,
        total,
        totalWeight: 0,
        totalItemQuantity,
        currency: "USD",
        terms: "Payment due within 30 days of acceptance. Prices valid for 30 days from quote date.",
        items: {
          create: q.items.map((item, idx) => ({
            description: item.desc,
            hsCode: null,
            origin: null,
            quantity: item.qty,
            unitPrice: item.price,
            total: item.qty * item.price,
            sortOrder: idx,
          })),
        },
      },
    });
  }

  // ─── Shipments ───────────────────────────────────────

  const shipmentData = [
    { client: 0, number: "SHP-2026-0001", status: ShipmentStatus.DELIVERED, days: 90, origin: "Houston, TX", dest: "Riyadh, SA", carrier: "Maersk", tracking: "MAEU1234567", history: [
      { status: ShipmentStatus.PENDING, days: 90, location: "Houston", notes: "Shipment created" },
      { status: ShipmentStatus.PICKED_UP, days: 88, location: "Houston Port", notes: "Container loaded" },
      { status: ShipmentStatus.IN_TRANSIT, days: 85, location: "Gulf of Mexico", notes: "Vessel departed" },
      { status: ShipmentStatus.OUT_FOR_DELIVERY, days: 62, location: "Jeddah Port", notes: "Cleared customs" },
      { status: ShipmentStatus.DELIVERED, days: 60, location: "Riyadh", notes: "Delivered to warehouse" },
    ]},
    { client: 1, number: "SHP-2026-0002", status: ShipmentStatus.DELIVERED, days: 75, origin: "Shanghai, CN", dest: "Miami, FL", carrier: "COSCO", tracking: "COSU9876543", history: [
      { status: ShipmentStatus.PENDING, days: 75, location: "Shanghai", notes: "Order received" },
      { status: ShipmentStatus.PICKED_UP, days: 73, location: "Shanghai Port", notes: "At terminal" },
      { status: ShipmentStatus.IN_TRANSIT, days: 70, location: "Pacific Ocean", notes: "En route" },
      { status: ShipmentStatus.DELIVERED, days: 48, location: "Miami", notes: "Delivered" },
    ]},
    { client: 2, number: "SHP-2026-0003", status: ShipmentStatus.IN_TRANSIT, days: 20, origin: "Houston, TX", dest: "Shanghai, CN", carrier: "Evergreen", tracking: "EGLV5551234", history: [
      { status: ShipmentStatus.PENDING, days: 20, location: "Houston", notes: "Booking confirmed" },
      { status: ShipmentStatus.PICKED_UP, days: 18, location: "Houston Port", notes: "Container gated in" },
      { status: ShipmentStatus.IN_TRANSIT, days: 15, location: "Pacific Ocean", notes: "Vessel MSC Bella" },
    ]},
    { client: 3, number: "SHP-2026-0004", status: ShipmentStatus.IN_TRANSIT, days: 12, origin: "Munich, DE", dest: "Houston, TX", carrier: "Hapag-Lloyd", tracking: "HLCU7773456", history: [
      { status: ShipmentStatus.PENDING, days: 12, location: "Munich", notes: "Pickup scheduled" },
      { status: ShipmentStatus.PICKED_UP, days: 10, location: "Hamburg Port", notes: "Container loaded" },
      { status: ShipmentStatus.IN_TRANSIT, days: 8, location: "North Atlantic", notes: "ETA 10 days" },
    ]},
    { client: 4, number: "SHP-2026-0005", status: ShipmentStatus.OUT_FOR_DELIVERY, days: 25, origin: "Dubai, AE", dest: "Riyadh, SA", carrier: "Aramex", tracking: "ARX8884567", history: [
      { status: ShipmentStatus.PENDING, days: 25, location: "Dubai", notes: "Shipment created" },
      { status: ShipmentStatus.PICKED_UP, days: 23, location: "Jebel Ali", notes: "Collected" },
      { status: ShipmentStatus.IN_TRANSIT, days: 22, location: "Abu Dhabi", notes: "Cross-border" },
      { status: ShipmentStatus.OUT_FOR_DELIVERY, days: 21, location: "Riyadh", notes: "With local driver" },
    ]},
    { client: 5, number: "SHP-2026-0006", status: ShipmentStatus.PENDING, days: 3, origin: "London, UK", dest: "New York, NY", carrier: "DHL", tracking: "DHL1112222", history: [
      { status: ShipmentStatus.PENDING, days: 3, location: "London", notes: "Awaiting pickup" },
    ]},
    { client: 6, number: "SHP-2026-0007", status: ShipmentStatus.PENDING, days: 1, origin: "Tokyo, JP", dest: "Los Angeles, CA", carrier: "FedEx", tracking: "FDX3334444", history: [
      { status: ShipmentStatus.PENDING, days: 1, location: "Tokyo", notes: "Label created" },
    ]},
    { client: 7, number: "SHP-2026-0008", status: ShipmentStatus.RETURNED, days: 45, origin: "Casablanca, MA", dest: "Houston, TX", carrier: "MSC", tracking: "MSCU5556789", history: [
      { status: ShipmentStatus.PENDING, days: 45, location: "Casablanca", notes: "Shipment booked" },
      { status: ShipmentStatus.PICKED_UP, days: 43, location: "Casablanca Port", notes: "Loaded" },
      { status: ShipmentStatus.IN_TRANSIT, days: 40, location: "Atlantic", notes: "Departed" },
      { status: ShipmentStatus.RETURNED, days: 30, location: "Casablanca Port", notes: "Returned - documentation issue" },
    ]},
    { client: 8, number: "SHP-2026-0009", status: ShipmentStatus.DELIVERED, days: 60, origin: "Milan, IT", dest: "Dubai, AE", carrier: "MSC", tracking: "MSCU6667890", history: [
      { status: ShipmentStatus.PENDING, days: 60, location: "Milan", notes: "Created" },
      { status: ShipmentStatus.PICKED_UP, days: 58, location: "Genoa Port", notes: "Loaded" },
      { status: ShipmentStatus.IN_TRANSIT, days: 55, location: "Mediterranean Sea", notes: "In transit" },
      { status: ShipmentStatus.OUT_FOR_DELIVERY, days: 40, location: "Dubai", notes: "At customs" },
      { status: ShipmentStatus.DELIVERED, days: 38, location: "Dubai Marina", notes: "Delivered to client" },
    ]},
    { client: 9, number: "SHP-2026-0010", status: ShipmentStatus.IN_TRANSIT, days: 8, origin: "Seoul, KR", dest: "Houston, TX", carrier: "Hyundai", tracking: "HDMU7778901", history: [
      { status: ShipmentStatus.PENDING, days: 8, location: "Seoul", notes: "Booked" },
      { status: ShipmentStatus.PICKED_UP, days: 6, location: "Busan Port", notes: "Container loaded" },
      { status: ShipmentStatus.IN_TRANSIT, days: 4, location: "Pacific Ocean", notes: "ETA 18 days" },
    ]},
    { client: 10, number: "SHP-2026-0011", status: ShipmentStatus.DELIVERED, days: 50, origin: "Houston, TX", dest: "Cairo, EG", carrier: "ZIM", tracking: "ZIMU8889012", history: [
      { status: ShipmentStatus.PENDING, days: 50, location: "Houston", notes: "Created" },
      { status: ShipmentStatus.PICKED_UP, days: 48, location: "Houston Port", notes: "Loaded" },
      { status: ShipmentStatus.IN_TRANSIT, days: 45, location: "Atlantic Ocean", notes: "Via Suez Canal" },
      { status: ShipmentStatus.DELIVERED, days: 25, location: "Port Said", notes: "Delivered" },
    ]},
    { client: 11, number: "SHP-2026-0012", status: ShipmentStatus.PICKED_UP, days: 2, origin: "São Paulo, BR", dest: "Houston, TX", carrier: "Hamburg Süd", tracking: "SUDU9990123", history: [
      { status: ShipmentStatus.PENDING, days: 2, location: "São Paulo", notes: "Shipment created" },
      { status: ShipmentStatus.PICKED_UP, days: 1, location: "Santos Port", notes: "Container at terminal" },
    ]},
    { client: 12, number: "SHP-2026-0013", status: ShipmentStatus.IN_TRANSIT, days: 14, origin: "Mumbai, IN", dest: "Houston, TX", carrier: "ONE", tracking: "ONEU1112345", history: [
      { status: ShipmentStatus.PENDING, days: 14, location: "Mumbai", notes: "Booking confirmed" },
      { status: ShipmentStatus.PICKED_UP, days: 12, location: "Nhava Sheva", notes: "Loaded" },
      { status: ShipmentStatus.IN_TRANSIT, days: 10, location: "Arabian Sea", notes: "Via Suez" },
    ]},
    { client: 13, number: "SHP-2026-0014", status: ShipmentStatus.DELIVERED, days: 40, origin: "Stockholm, SE", dest: "Houston, TX", carrier: "Wallenius", tracking: "WLWL2223456", history: [
      { status: ShipmentStatus.PENDING, days: 40, location: "Stockholm", notes: "Created" },
      { status: ShipmentStatus.PICKED_UP, days: 38, location: "Gothenburg", notes: "Loaded" },
      { status: ShipmentStatus.IN_TRANSIT, days: 35, location: "North Sea", notes: "Departed" },
      { status: ShipmentStatus.DELIVERED, days: 18, location: "Houston", notes: "Received at warehouse" },
    ]},
    { client: 14, number: "SHP-2026-0015", status: ShipmentStatus.PICKED_UP, days: 4, origin: "Paris, FR", dest: "Dubai, AE", carrier: "CMA CGM", tracking: "CMAU3334567", history: [
      { status: ShipmentStatus.PENDING, days: 4, location: "Paris", notes: "Shipment booked" },
      { status: ShipmentStatus.PICKED_UP, days: 2, location: "Le Havre", notes: "At port" },
    ]},
    { client: 0, number: "SHP-2026-0016", status: ShipmentStatus.IN_TRANSIT, days: 6, origin: "Riyadh, SA", dest: "Houston, TX", carrier: "Maersk", tracking: "MAEU4445678", history: [
      { status: ShipmentStatus.PENDING, days: 6, location: "Riyadh", notes: "Booked" },
      { status: ShipmentStatus.PICKED_UP, days: 5, location: "Jeddah Port", notes: "Loaded" },
      { status: ShipmentStatus.IN_TRANSIT, days: 3, location: "Red Sea", notes: "En route" },
    ]},
    { client: 1, number: "SHP-2026-0017", status: ShipmentStatus.PENDING, days: 0, origin: "Miami, FL", dest: "Bogotá, CO", carrier: "LATAM Cargo", tracking: "", history: [
      { status: ShipmentStatus.PENDING, days: 0, location: "Miami", notes: "Awaiting documents" },
    ]},
    { client: 4, number: "SHP-2026-0018", status: ShipmentStatus.DELIVERED, days: 55, origin: "Houston, TX", dest: "Dubai, AE", carrier: "Hapag-Lloyd", tracking: "HLCU5556789", history: [
      { status: ShipmentStatus.PENDING, days: 55, location: "Houston", notes: "Created" },
      { status: ShipmentStatus.PICKED_UP, days: 53, location: "Houston Port", notes: "Container loaded" },
      { status: ShipmentStatus.IN_TRANSIT, days: 50, location: "Atlantic", notes: "Via Suez" },
      { status: ShipmentStatus.OUT_FOR_DELIVERY, days: 30, location: "Jebel Ali", notes: "Customs cleared" },
      { status: ShipmentStatus.DELIVERED, days: 28, location: "Dubai", notes: "Delivered" },
    ]},
    { client: 2, number: "SHP-2026-0019", status: ShipmentStatus.CANCELLED, days: 30, origin: "Shanghai, CN", dest: "Houston, TX", carrier: "COSCO", tracking: "COSU6667890", history: [
      { status: ShipmentStatus.PENDING, days: 30, location: "Shanghai", notes: "Booked" },
      { status: ShipmentStatus.CANCELLED, days: 28, location: "Shanghai", notes: "Cancelled by client" },
    ]},
    { client: 3, number: "SHP-2026-0020", status: ShipmentStatus.DELIVERED, days: 70, origin: "Hamburg, DE", dest: "Houston, TX", carrier: "Hapag-Lloyd", tracking: "HLCU7778901", history: [
      { status: ShipmentStatus.PENDING, days: 70, location: "Hamburg", notes: "Created" },
      { status: ShipmentStatus.PICKED_UP, days: 68, location: "Hamburg Port", notes: "Loaded" },
      { status: ShipmentStatus.IN_TRANSIT, days: 65, location: "North Atlantic", notes: "Departed" },
      { status: ShipmentStatus.DELIVERED, days: 50, location: "Houston", notes: "Signed by receiver" },
    ]},
    { client: 6, number: "SHP-2026-0021", status: ShipmentStatus.IN_TRANSIT, days: 5, origin: "Tokyo, JP", dest: "Houston, TX", carrier: "NYK Line", tracking: "NYKU8889012", history: [
      { status: ShipmentStatus.PENDING, days: 5, location: "Tokyo", notes: "Booked" },
      { status: ShipmentStatus.PICKED_UP, days: 4, location: "Yokohama Port", notes: "Loaded" },
      { status: ShipmentStatus.IN_TRANSIT, days: 2, location: "Pacific Ocean", notes: "In transit" },
    ]},
    { client: 7, number: "SHP-2026-0022", status: ShipmentStatus.OUT_FOR_DELIVERY, days: 18, origin: "Casablanca, MA", dest: "Marseille, FR", carrier: "CMA CGM", tracking: "CMAU9990123", history: [
      { status: ShipmentStatus.PENDING, days: 18, location: "Casablanca", notes: "Created" },
      { status: ShipmentStatus.PICKED_UP, days: 16, location: "Casablanca Port", notes: "Loaded" },
      { status: ShipmentStatus.IN_TRANSIT, days: 14, location: "Western Mediterranean", notes: "In transit" },
      { status: ShipmentStatus.OUT_FOR_DELIVERY, days: 5, location: "Marseille", notes: "Out for delivery" },
    ]},
    { client: 5, number: "SHP-2026-0023", status: ShipmentStatus.DELIVERED, days: 35, origin: "Liverpool, UK", dest: "Houston, TX", carrier: "MSC", tracking: "MSCU1114567", history: [
      { status: ShipmentStatus.PENDING, days: 35, location: "Liverpool", notes: "Created" },
      { status: ShipmentStatus.PICKED_UP, days: 33, location: "Liverpool Port", notes: "Loaded" },
      { status: ShipmentStatus.IN_TRANSIT, days: 30, location: "Atlantic", notes: "Departed" },
      { status: ShipmentStatus.DELIVERED, days: 15, location: "Houston", notes: "Delivered" },
    ]},
    { client: 10, number: "SHP-2026-0024", status: ShipmentStatus.PENDING, days: 1, origin: "Cairo, EG", dest: "Houston, TX", carrier: "ZIM", tracking: "", history: [
      { status: ShipmentStatus.PENDING, days: 1, location: "Cairo", notes: "Booking confirmed" },
    ]},
    { client: 8, number: "SHP-2026-0025", status: ShipmentStatus.IN_TRANSIT, days: 10, origin: "Genoa, IT", dest: "Houston, TX", carrier: "MSC", tracking: "MSCU2225678", history: [
      { status: ShipmentStatus.PENDING, days: 10, location: "Milan", notes: "Created" },
      { status: ShipmentStatus.PICKED_UP, days: 8, location: "Genoa Port", notes: "Container loaded" },
      { status: ShipmentStatus.IN_TRANSIT, days: 6, location: "Mediterranean", notes: "Westbound via Gibraltar" },
    ]},
  ];

  for (const s of shipmentData) {
    await prisma.shipment.create({
      data: {
        shipmentNumber: s.number,
        clientId: clients[s.client].id,
        userId: admin.id,
        status: s.status,
        origin: s.origin,
        destination: s.dest,
        carrier: s.carrier,
        trackingNumber: s.tracking || null,
        weight: Math.floor(Math.random() * 10000) + 500,
        estimatedDelivery: daysFromNow(Math.floor(Math.random() * 30)),
        actualDelivery: s.status === ShipmentStatus.DELIVERED ? daysAgo(s.history[s.history.length - 1].days) : null,
        statusHistory: {
          create: s.history.map((h) => ({
            status: h.status,
            location: h.location,
            notes: h.notes,
            timestamp: daysAgo(h.days),
          })),
        },
      },
    });
  }

  console.log("Seed completed successfully!");
  console.log(
    `Created: 3 users, ${clients.length} clients, ${invoiceData.length} invoices, ${quoteData.length} quotes, ${shipmentData.length} shipments`,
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
