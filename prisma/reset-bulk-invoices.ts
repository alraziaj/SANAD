import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, InvoiceStatus } from "../src/generated/prisma/client";

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
loadEnv({ path: path.join(projectRoot, ".env") });
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
const cs = (process.env.DATABASE_URL ?? "").replace(/^postgres:\/\//, "postgresql://");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: cs }) });

function daysAgo(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
}

function normalizeTag(currency: string): string {
  return currency.trim().toUpperCase().slice(0, 2);
}

function makeNumber(prefix: string, tag: string, num: number): string {
  return `${prefix}-${tag}-${String(num).padStart(5, "0")}`;
}

async function main() {
  const admin = await prisma.user.findFirst({ where: { email: "info@tamayozline.com" } });
  if (!admin) throw new Error("Admin not found");

  // ── 1. Delete old notes and invoices ──────────────────────────────────────
  const oldInvoices = await prisma.invoice.findMany({
    where: { clientId: "bulk-client-001" },
    select: { id: true, invoiceNumber: true },
  });

  if (oldInvoices.length) {
    const ids = oldInvoices.map(i => i.id);
    await prisma.creditNote.deleteMany({ where: { invoiceId: { in: ids } } });
    await prisma.debitNote.deleteMany({ where: { invoiceId: { in: ids } } });
    await prisma.invoiceItem.deleteMany({ where: { invoiceId: { in: ids } } });
    await prisma.invoice.deleteMany({ where: { id: { in: ids } } });
    console.log(`Deleted ${oldInvoices.length} old invoices + their notes`);
  }

  // ── 2. Read settings and compute next numbers ──────────────────────────────
  const settings = await prisma.companySettings.findFirst();
  if (!settings) throw new Error("Settings not found");

  const currency = "SAR";
  const tag = normalizeTag(currency);
  const invPrefix = settings.invoicePrefix;   // e.g. "INV"
  const cnPrefix  = settings.creditNotePrefix; // e.g. "CN"
  const dnPrefix  = settings.debitNotePrefix;  // e.g. "DN"

  const invMap  = (settings.nextInvoiceNumberByTag as Record<string, number> | null) ?? {};
  const cnMap   = (settings.nextCreditNoteNumberByTag as Record<string, number> | null) ?? {};
  const dnMap   = (settings.nextDebitNoteNumberByTag as Record<string, number> | null) ?? {};

  let invNum = invMap[tag] && invMap[tag] > 0 ? invMap[tag] : 1;
  let cnNum  = cnMap[tag]  && cnMap[tag]  > 0 ? cnMap[tag]  : 1;
  let dnNum  = dnMap[tag]  && dnMap[tag]  > 0 ? dnMap[tag]  : 1;

  // ── 3. Invoice definitions ─────────────────────────────────────────────────
  const invoiceDefs: Array<{
    status: InvoiceStatus;
    issueDay: number;
    dueOffset: number;
    paid: number;
    items: Array<{ desc: string; qty: number; price: number }>;
  }> = [
    // PAID
    { status: InvoiceStatus.PAID, issueDay: 180, dueOffset: 30, paid: 1, items: [{ desc: "Sea Freight - 40ft Container", qty: 2, price: 5500 }, { desc: "Customs Clearance", qty: 1, price: 1800 }, { desc: "Port Handling", qty: 1, price: 900 }] },
    { status: InvoiceStatus.PAID, issueDay: 165, dueOffset: 30, paid: 1, items: [{ desc: "Air Freight - 800kg", qty: 1, price: 9200 }, { desc: "Express Customs", qty: 1, price: 1400 }] },
    { status: InvoiceStatus.PAID, issueDay: 150, dueOffset: 30, paid: 1, items: [{ desc: "Warehouse Storage - 2 months", qty: 2, price: 3800 }, { desc: "Inventory Management", qty: 1, price: 1200 }, { desc: "Pick & Pack", qty: 200, price: 12 }] },
    { status: InvoiceStatus.PAID, issueDay: 135, dueOffset: 30, paid: 1, items: [{ desc: "Land Transport Riyadh–Jeddah", qty: 3, price: 2800 }, { desc: "Loading/Unloading", qty: 3, price: 500 }] },
    { status: InvoiceStatus.PAID, issueDay: 120, dueOffset: 30, paid: 1, items: [{ desc: "LCL Shipment - 12 CBM", qty: 1, price: 7500 }, { desc: "Fumigation Certificate", qty: 1, price: 850 }, { desc: "Origin Certificate", qty: 1, price: 650 }] },
    { status: InvoiceStatus.PAID, issueDay: 110, dueOffset: 30, paid: 1, items: [{ desc: "Full Container Load (FCL) - 20ft", qty: 4, price: 3900 }, { desc: "Terminal Handling", qty: 4, price: 420 }, { desc: "Bill of Lading", qty: 4, price: 280 }] },
    { status: InvoiceStatus.PAID, issueDay: 95, dueOffset: 30, paid: 1, items: [{ desc: "Project Cargo Handling - Heavy Lift", qty: 1, price: 14500 }, { desc: "Crane Service", qty: 1, price: 5200 }, { desc: "Rigging & Lashing", qty: 1, price: 2300 }] },
    { status: InvoiceStatus.PAID, issueDay: 85, dueOffset: 30, paid: 1, items: [{ desc: "Reefer Container 40ft", qty: 2, price: 8900 }, { desc: "Temperature Monitoring", qty: 2, price: 1100 }, { desc: "Phytosanitary Certificate", qty: 2, price: 700 }] },
    { status: InvoiceStatus.PAID, issueDay: 75, dueOffset: 30, paid: 1, items: [{ desc: "Customs Brokerage Service", qty: 1, price: 3200 }, { desc: "Documentation Fee", qty: 1, price: 800 }, { desc: "Inspection Fee", qty: 1, price: 600 }] },
    { status: InvoiceStatus.PAID, issueDay: 65, dueOffset: 30, paid: 1, items: [{ desc: "Riyadh–Dammam Express Delivery", qty: 5, price: 1500 }, { desc: "Packaging Materials", qty: 1, price: 1800 }] },
    { status: InvoiceStatus.PAID, issueDay: 58, dueOffset: 30, paid: 1, items: [{ desc: "Import Duty Processing", qty: 1, price: 4500 }, { desc: "VAT Filing", qty: 1, price: 1200 }, { desc: "Compliance Consulting", qty: 1, price: 2800 }] },
    { status: InvoiceStatus.PAID, issueDay: 50, dueOffset: 30, paid: 1, items: [{ desc: "Annual Freight Contract Q1", qty: 1, price: 32000 }, { desc: "Dedicated Account Manager", qty: 3, price: 1500 }] },
    // PARTIALLY_PAID
    { status: InvoiceStatus.PARTIALLY_PAID, issueDay: 10, dueOffset: 30, paid: 0.5, items: [{ desc: "Bulk Cargo - 30 tons", qty: 1, price: 28000 }, { desc: "Loading Supervision", qty: 1, price: 3500 }, { desc: "Port Storage - 1 week", qty: 1, price: 2200 }] },
    { status: InvoiceStatus.PARTIALLY_PAID, issueDay: 8, dueOffset: 30, paid: 0.4, items: [{ desc: "Sea Freight FCL 40ft x3", qty: 3, price: 6200 }, { desc: "Terminal Charges", qty: 3, price: 550 }, { desc: "Customs Processing", qty: 1, price: 1800 }] },
    { status: InvoiceStatus.PARTIALLY_PAID, issueDay: 6, dueOffset: 30, paid: 0.6, items: [{ desc: "Warehouse Services - Q2 Retainer", qty: 1, price: 18000 }, { desc: "Forklift Rental", qty: 30, price: 250 }] },
    // OVERDUE
    { status: InvoiceStatus.OVERDUE, issueDay: 90, dueOffset: 30, paid: 0, items: [{ desc: "Air Freight - 1200kg Urgent", qty: 1, price: 16500 }, { desc: "Express Customs Clearance", qty: 1, price: 2400 }, { desc: "Insurance Premium", qty: 1, price: 1800 }] },
    { status: InvoiceStatus.OVERDUE, issueDay: 75, dueOffset: 30, paid: 0, items: [{ desc: "Container Demurrage Charges", qty: 15, price: 400 }, { desc: "Late Storage Fees", qty: 15, price: 180 }] },
    { status: InvoiceStatus.OVERDUE, issueDay: 62, dueOffset: 30, paid: 0, items: [{ desc: "International Road Freight KSA–UAE", qty: 2, price: 5800 }, { desc: "Border Crossing Fees", qty: 2, price: 850 }, { desc: "Documentation", qty: 1, price: 600 }] },
    // SENT
    { status: InvoiceStatus.SENT, issueDay: 20, dueOffset: 30, paid: 0, items: [{ desc: "Monthly Logistics Retainer - May", qty: 1, price: 12000 }, { desc: "Ad-hoc Pickup Services", qty: 8, price: 650 }] },
    { status: InvoiceStatus.SENT, issueDay: 15, dueOffset: 30, paid: 0, items: [{ desc: "LCL Shipment - 18 CBM", qty: 1, price: 9800 }, { desc: "Fumigation", qty: 1, price: 750 }, { desc: "Port Fees", qty: 1, price: 1100 }] },
    { status: InvoiceStatus.SENT, issueDay: 10, dueOffset: 30, paid: 0, items: [{ desc: "Heavy Equipment Transport", qty: 1, price: 22000 }, { desc: "Crane Hire", qty: 1, price: 6500 }, { desc: "Permit Fees", qty: 1, price: 1500 }] },
    { status: InvoiceStatus.SENT, issueDay: 7, dueOffset: 30, paid: 0, items: [{ desc: "Customs Brokerage - Import", qty: 1, price: 4200 }, { desc: "VAT Processing", qty: 1, price: 1100 }, { desc: "Compliance Review", qty: 1, price: 1800 }] },
    // VIEWED
    { status: InvoiceStatus.VIEWED, issueDay: 12, dueOffset: 30, paid: 0, items: [{ desc: "Sea Freight 20ft Container", qty: 2, price: 4100 }, { desc: "Port Handling", qty: 2, price: 480 }, { desc: "Insurance", qty: 1, price: 1200 }] },
    { status: InvoiceStatus.VIEWED, issueDay: 5, dueOffset: 30, paid: 0, items: [{ desc: "Warehouse Storage - June", qty: 1, price: 3600 }, { desc: "Inventory Count Service", qty: 1, price: 900 }] },
    // DRAFT
    { status: InvoiceStatus.DRAFT, issueDay: 2, dueOffset: 30, paid: 0, items: [{ desc: "Air Freight - Electronics 600kg", qty: 1, price: 11000 }, { desc: "Anti-Static Packaging", qty: 1, price: 2200 }, { desc: "Express Customs", qty: 1, price: 1800 }] },
    { status: InvoiceStatus.DRAFT, issueDay: 1, dueOffset: 30, paid: 0, items: [{ desc: "Annual Contract Renewal - H2 2026", qty: 1, price: 48000 }, { desc: "Priority Lane Access", qty: 6, price: 2500 }, { desc: "Dedicated Operations Team", qty: 6, price: 3000 }] },
  ];

  // ── 4. Create invoices ─────────────────────────────────────────────────────
  const createdInvoices: { id: string; invoiceNumber: string; taxRate: number }[] = [];

  for (const def of invoiceDefs) {
    const number = makeNumber(invPrefix, tag, invNum++);
    const subtotal = def.items.reduce((s, i) => s + i.qty * i.price, 0);
    const taxRate = 15;
    const taxAmount = subtotal * (taxRate / 100);
    const total = subtotal + taxAmount;
    const amountPaid = def.paid > 0 ? total * def.paid : 0;
    const issueDate = daysAgo(def.issueDay);
    const dueDate = new Date(issueDate);
    dueDate.setDate(dueDate.getDate() + def.dueOffset);

    const inv = await prisma.invoice.create({
      data: {
        invoiceNumber: number,
        clientId: "bulk-client-001",
        userId: admin.id,
        status: def.status,
        issueDate,
        dueDate,
        subtotal,
        taxRate,
        taxAmount,
        total,
        amountPaid,
        currency,
        items: {
          create: def.items.map((item, idx) => ({
            description: item.desc,
            quantity: item.qty,
            unitPrice: item.price,
            total: item.qty * item.price,
            sortOrder: idx,
          })),
        },
      },
    });

    createdInvoices.push({ id: inv.id, invoiceNumber: number, taxRate });
    console.log(`  ${number} [${def.status}]`);
  }

  // ── 5. Credit notes ────────────────────────────────────────────────────────
  const cnDefs = [
    { invIdx: 0,  reason: "خصم متفق عليه على خدمة الشحن البحري",         items: [{ desc: "خصم خدمة الشحن البحري - حاوية 40 قدم", qty: 1, price: 800 }, { desc: "تخفيض رسوم المناولة", qty: 1, price: 200 }] },
    { invIdx: 2,  reason: "إرجاع مبالغ مقابل خدمات تخزين غير مستخدمة",  items: [{ desc: "استرداد رسوم التخزين - شهر كامل", qty: 1, price: 1900 }] },
    { invIdx: 5,  reason: "تعديل فاتورة - تخفيض بسبب تأخر التسليم",      items: [{ desc: "خصم تأخير التسليم", qty: 1, price: 1500 }, { desc: "تعويض عن الأضرار الطفيفة", qty: 1, price: 500 }] },
    { invIdx: 11, reason: "خصم على العقد السنوي للشحن",                   items: [{ desc: "خصم ولاء العميل - عقد سنوي", qty: 1, price: 2000 }, { desc: "تخفيض رسوم مدير الحساب", qty: 3, price: 250 }] },
    { invIdx: 15, reason: "تصحيح مبالغ زائدة في الفاتورة",               items: [{ desc: "تصحيح رسوم الشحن الجوي", qty: 1, price: 1200 }] },
  ];

  for (const cn of cnDefs) {
    const inv = createdInvoices[cn.invIdx];
    const subtotal = cn.items.reduce((s, i) => s + i.qty * i.price, 0);
    const taxAmount = subtotal * (inv.taxRate / 100);
    const total = subtotal + taxAmount;
    const number = makeNumber(cnPrefix, tag, cnNum++);
    await prisma.creditNote.create({
      data: {
        creditNoteNumber: number,
        invoiceId: inv.id,
        userId: admin.id,
        currency,
        taxRate: inv.taxRate,
        subtotal, taxAmount, total,
        reason: cn.reason,
        items: { create: cn.items.map((item, idx) => ({ description: item.desc, quantity: item.qty, unitPrice: item.price, total: item.qty * item.price, sortOrder: idx })) },
      },
    });
    console.log(`  اشعار دائن ${number} → ${inv.invoiceNumber}`);
  }

  // ── 6. Debit notes ─────────────────────────────────────────────────────────
  const dnDefs = [
    { invIdx: 3,  reason: "رسوم إضافية بسبب زيادة وزن الشحنة",             items: [{ desc: "فرق وزن الشحنة - 500 كغ إضافي", qty: 1, price: 950 }, { desc: "رسوم تعامل إضافية", qty: 1, price: 300 }] },
    { invIdx: 6,  reason: "رسوم إضافية لخدمة الرافعة الثقيلة",             items: [{ desc: "ساعات إضافية - رافعة ثقيلة", qty: 4, price: 800 }, { desc: "معدات خاصة إضافية", qty: 1, price: 1200 }] },
    { invIdx: 9,  reason: "رسوم وقود إضافية بسبب تغيير المسار",            items: [{ desc: "فرق رسوم الوقود", qty: 1, price: 650 }, { desc: "رسوم التأخير في الميناء", qty: 2, price: 200 }] },
    { invIdx: 18, reason: "رسوم خدمات طارئة خارج نطاق العقد",              items: [{ desc: "خدمة التوصيل الطارئ - عطلة نهاية الأسبوع", qty: 2, price: 900 }, { desc: "رسوم الدخول الليلي للميناء", qty: 1, price: 450 }] },
    { invIdx: 20, reason: "تكاليف إضافية لنقل المعدات الثقيلة",            items: [{ desc: "تصاريح نقل إضافية", qty: 1, price: 800 }, { desc: "مرافقة أمنية", qty: 1, price: 1200 }, { desc: "رسوم الطريق السريع", qty: 1, price: 350 }] },
  ];

  for (const dn of dnDefs) {
    const inv = createdInvoices[dn.invIdx];
    const subtotal = dn.items.reduce((s, i) => s + i.qty * i.price, 0);
    const taxAmount = subtotal * (inv.taxRate / 100);
    const total = subtotal + taxAmount;
    const number = makeNumber(dnPrefix, tag, dnNum++);
    await prisma.debitNote.create({
      data: {
        debitNoteNumber: number,
        invoiceId: inv.id,
        userId: admin.id,
        currency,
        taxRate: inv.taxRate,
        subtotal, taxAmount, total,
        reason: dn.reason,
        items: { create: dn.items.map((item, idx) => ({ description: item.desc, quantity: item.qty, unitPrice: item.price, total: item.qty * item.price, sortOrder: idx })) },
      },
    });
    console.log(`  اشعار مدين ${number} → ${inv.invoiceNumber}`);
  }

  // ── 7. Save updated counters back to settings ─────────────────────────────
  const newInvMap  = { ...invMap,  [tag]: invNum };
  const newCnMap   = { ...cnMap,   [tag]: cnNum  };
  const newDnMap   = { ...dnMap,   [tag]: dnNum  };

  await prisma.companySettings.update({
    where: { id: settings.id },
    data: {
      nextInvoiceNumberByTag:   newInvMap,
      nextCreditNoteNumberByTag: newCnMap,
      nextDebitNoteNumberByTag:  newDnMap,
    },
  });

  console.log(`\nDone! Created ${invoiceDefs.length} invoices, ${cnDefs.length} اشعارات دائن, ${dnDefs.length} اشعارات مدين.`);
}

main().catch(e => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
