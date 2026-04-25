import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, InvoiceStatus } from "../src/generated/prisma/client";

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
loadEnv({ path: path.join(projectRoot, ".env") });
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

const connectionString = (process.env.DATABASE_URL ?? process.env.DIRECT_URL ?? "").replace(/^postgres:\/\//, "postgresql://");
if (!connectionString) throw new Error("DATABASE_URL is not set.");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

function daysAgo(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
}

async function main() {
  // Get admin user
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN" } });
  if (!admin) throw new Error("No admin user found.");

  // Create the fake customer
  const customer = await prisma.client.upsert({
    where: { id: "bulk-client-001" },
    update: {},
    create: {
      id: "bulk-client-001",
      name: "Mohammed Al-Harbi",
      company: "Al-Harbi Trading & Logistics Co.",
      email: "m.alharbi@alharbi-trading.sa",
      phone: "+966 55 987 6543",
      address: "King Abdullah Road, Al-Olaya District, Building 12",
      city: "Riyadh",
      country: "Saudi Arabia",
      taxId: "SA-300-987-654-1",
      notes: "Key account — prefers SAR invoices. Net 45 payment terms.",
    },
  });

  console.log(`Customer: ${customer.name} (${customer.id})`);

  // Get current highest invoice number from settings
  const settings = await prisma.companySettings.findFirst();
  const prefix = settings?.invoicePrefix ?? "INV";
  const tag = "SA"; // SAR -> SA
  const byTag = (settings?.nextInvoiceNumberByTag as Record<string, number> | null) ?? {};
  let nextNum = byTag[tag] && byTag[tag] > 0 ? byTag[tag] : 1;

  const invoices: Array<{
    number: string;
    status: InvoiceStatus;
    issueDay: number;
    dueOffset: number; // days after issue
    items: Array<{ desc: string; qty: number; price: number }>;
    paid: number;
  }> = [
    // PAID invoices
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.PAID, issueDay: 180, dueOffset: 30, paid: 1, items: [{ desc: "Sea Freight - 40ft Container", qty: 2, price: 5500 }, { desc: "Customs Clearance", qty: 1, price: 1800 }, { desc: "Port Handling", qty: 1, price: 900 }] },
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.PAID, issueDay: 165, dueOffset: 30, paid: 1, items: [{ desc: "Air Freight - 800kg", qty: 1, price: 9200 }, { desc: "Express Customs", qty: 1, price: 1400 }] },
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.PAID, issueDay: 150, dueOffset: 30, paid: 1, items: [{ desc: "Warehouse Storage - 2 months", qty: 2, price: 3800 }, { desc: "Inventory Management", qty: 1, price: 1200 }, { desc: "Pick & Pack", qty: 200, price: 12 }] },
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.PAID, issueDay: 135, dueOffset: 30, paid: 1, items: [{ desc: "Land Transport Riyadh–Jeddah", qty: 3, price: 2800 }, { desc: "Loading/Unloading", qty: 3, price: 500 }] },
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.PAID, issueDay: 120, dueOffset: 30, paid: 1, items: [{ desc: "LCL Shipment - 12 CBM", qty: 1, price: 7500 }, { desc: "Fumigation Certificate", qty: 1, price: 850 }, { desc: "Origin Certificate", qty: 1, price: 650 }] },
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.PAID, issueDay: 110, dueOffset: 30, paid: 1, items: [{ desc: "Full Container Load (FCL) - 20ft", qty: 4, price: 3900 }, { desc: "Terminal Handling", qty: 4, price: 420 }, { desc: "Bill of Lading", qty: 4, price: 280 }] },
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.PAID, issueDay: 95, dueOffset: 30, paid: 1, items: [{ desc: "Project Cargo Handling - Heavy Lift", qty: 1, price: 14500 }, { desc: "Crane Service", qty: 1, price: 5200 }, { desc: "Rigging & Lashing", qty: 1, price: 2300 }] },
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.PAID, issueDay: 85, dueOffset: 30, paid: 1, items: [{ desc: "Reefer Container 40ft", qty: 2, price: 8900 }, { desc: "Temperature Monitoring", qty: 2, price: 1100 }, { desc: "Phytosanitary Certificate", qty: 2, price: 700 }] },
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.PAID, issueDay: 75, dueOffset: 30, paid: 1, items: [{ desc: "Customs Brokerage Service", qty: 1, price: 3200 }, { desc: "Documentation Fee", qty: 1, price: 800 }, { desc: "Inspection Fee", qty: 1, price: 600 }] },
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.PAID, issueDay: 65, dueOffset: 30, paid: 1, items: [{ desc: "Riyadh–Dammam Express Delivery", qty: 5, price: 1500 }, { desc: "Packaging Materials", qty: 1, price: 1800 }] },
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.PAID, issueDay: 58, dueOffset: 30, paid: 1, items: [{ desc: "Import Duty Processing", qty: 1, price: 4500 }, { desc: "VAT Filing", qty: 1, price: 1200 }, { desc: "Compliance Consulting", qty: 1, price: 2800 }] },
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.PAID, issueDay: 50, dueOffset: 30, paid: 1, items: [{ desc: "Annual Freight Contract Q1", qty: 1, price: 32000 }, { desc: "Dedicated Account Manager", qty: 3, price: 1500 }] },

    // PARTIALLY_PAID invoices
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.PARTIALLY_PAID, issueDay: 45, dueOffset: 30, paid: 0.5, items: [{ desc: "Bulk Cargo - 30 tons", qty: 1, price: 28000 }, { desc: "Loading Supervision", qty: 1, price: 3500 }, { desc: "Port Storage - 1 week", qty: 1, price: 2200 }] },
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.PARTIALLY_PAID, issueDay: 38, dueOffset: 30, paid: 0.4, items: [{ desc: "Sea Freight FCL 40ft x3", qty: 3, price: 6200 }, { desc: "Terminal Charges", qty: 3, price: 550 }, { desc: "Customs Processing", qty: 1, price: 1800 }] },
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.PARTIALLY_PAID, issueDay: 32, dueOffset: 30, paid: 0.6, items: [{ desc: "Warehouse Services - Q2 Retainer", qty: 1, price: 18000 }, { desc: "Forklift Rental", qty: 30, price: 250 }] },

    // OVERDUE invoices
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.OVERDUE, issueDay: 90, dueOffset: 30, paid: 0, items: [{ desc: "Air Freight - 1200kg Urgent", qty: 1, price: 16500 }, { desc: "Express Customs Clearance", qty: 1, price: 2400 }, { desc: "Insurance Premium", qty: 1, price: 1800 }] },
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.OVERDUE, issueDay: 75, dueOffset: 30, paid: 0, items: [{ desc: "Container Demurrage Charges", qty: 15, price: 400 }, { desc: "Late Storage Fees", qty: 15, price: 180 }] },
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.OVERDUE, issueDay: 62, dueOffset: 30, paid: 0, items: [{ desc: "International Road Freight KSA–UAE", qty: 2, price: 5800 }, { desc: "Border Crossing Fees", qty: 2, price: 850 }, { desc: "Documentation", qty: 1, price: 600 }] },

    // SENT invoices (unpaid, within terms)
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.SENT, issueDay: 20, dueOffset: 30, paid: 0, items: [{ desc: "Monthly Logistics Retainer - May", qty: 1, price: 12000 }, { desc: "Ad-hoc Pickup Services", qty: 8, price: 650 }] },
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.SENT, issueDay: 15, dueOffset: 30, paid: 0, items: [{ desc: "LCL Shipment - 18 CBM", qty: 1, price: 9800 }, { desc: "Fumigation", qty: 1, price: 750 }, { desc: "Port Fees", qty: 1, price: 1100 }] },
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.SENT, issueDay: 10, dueOffset: 30, paid: 0, items: [{ desc: "Heavy Equipment Transport", qty: 1, price: 22000 }, { desc: "Crane Hire", qty: 1, price: 6500 }, { desc: "Permit Fees", qty: 1, price: 1500 }] },
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.SENT, issueDay: 7, dueOffset: 30, paid: 0, items: [{ desc: "Customs Brokerage - Import", qty: 1, price: 4200 }, { desc: "VAT Processing", qty: 1, price: 1100 }, { desc: "Compliance Review", qty: 1, price: 1800 }] },

    // VIEWED invoices
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.VIEWED, issueDay: 12, dueOffset: 30, paid: 0, items: [{ desc: "Sea Freight 20ft Container", qty: 2, price: 4100 }, { desc: "Port Handling", qty: 2, price: 480 }, { desc: "Insurance", qty: 1, price: 1200 }] },
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.VIEWED, issueDay: 5, dueOffset: 30, paid: 0, items: [{ desc: "Warehouse Storage - June", qty: 1, price: 3600 }, { desc: "Inventory Count Service", qty: 1, price: 900 }] },

    // DRAFT invoices
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.DRAFT, issueDay: 2, dueOffset: 30, paid: 0, items: [{ desc: "Air Freight - Electronics 600kg", qty: 1, price: 11000 }, { desc: "Anti-Static Packaging", qty: 1, price: 2200 }, { desc: "Express Customs", qty: 1, price: 1800 }] },
    { number: `${prefix}-${tag}-${String(nextNum++).padStart(5,"0")}`, status: InvoiceStatus.DRAFT, issueDay: 1, dueOffset: 30, paid: 0, items: [{ desc: "Annual Contract Renewal - H2 2026", qty: 1, price: 48000 }, { desc: "Priority Lane Access", qty: 6, price: 2500 }, { desc: "Dedicated Operations Team", qty: 6, price: 3000 }] },
  ];

  let created = 0;
  for (const inv of invoices) {
    const subtotal = inv.items.reduce((sum, i) => sum + i.qty * i.price, 0);
    const taxRate = 15;
    const taxAmount = subtotal * (taxRate / 100);
    const total = subtotal + taxAmount;
    const amountPaid = inv.paid > 0 ? total * inv.paid : 0;
    const issueDate = daysAgo(inv.issueDay);
    const dueDate = new Date(issueDate);
    dueDate.setDate(dueDate.getDate() + inv.dueOffset);

    // Skip if already exists
    const exists = await prisma.invoice.findUnique({ where: { invoiceNumber: inv.number } });
    if (exists) { console.log(`  Skipping ${inv.number} (exists)`); continue; }

    await prisma.invoice.create({
      data: {
        invoiceNumber: inv.number,
        clientId: customer.id,
        userId: admin.id,
        status: inv.status,
        issueDate,
        dueDate,
        subtotal,
        taxRate,
        taxAmount,
        total,
        amountPaid,
        currency: "SAR",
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
    console.log(`  Created ${inv.number} [${inv.status}] — SAR ${total.toLocaleString()}`);
    created++;
  }

  // Update nextInvoiceNumberByTag in settings
  if (settings) {
    await prisma.companySettings.update({
      where: { id: settings.id },
      data: { nextInvoiceNumberByTag: { ...byTag, [tag]: nextNum } },
    });
  }

  console.log(`\nDone! Created ${created} invoices for ${customer.name}.`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
