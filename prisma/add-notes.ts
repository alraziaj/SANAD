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
  const admin = await prisma.user.findFirst({ where: { email: "info@tamayozline.com" } });
  if (!admin) throw new Error("Admin not found");

  const settings = await prisma.companySettings.findFirst();
  if (!settings) throw new Error("Settings not found");

  let cnNum = settings.nextCreditNoteNumber;
  let dnNum = settings.nextDebitNoteNumber;

  // Get some of our bulk invoices
  const invoices = await prisma.invoice.findMany({
    where: { clientId: "bulk-client-001", userId: admin.id },
    select: { id: true, invoiceNumber: true, subtotal: true, taxRate: true, currency: true },
    orderBy: { invoiceNumber: "asc" },
  });

  console.log(`Found ${invoices.length} invoices. Adding credit & debit notes...\n`);

  // We'll attach notes to these specific invoices
  const creditNotes = [
    {
      invoice: invoices.find(i => i.invoiceNumber === "INV-2026-0031")!,
      reason: "خصم متفق عليه على خدمة الشحن البحري",
      items: [
        { desc: "خصم خدمة الشحن البحري - حاوية 40 قدم", qty: 1, price: 800 },
        { desc: "تخفيض رسوم المناولة", qty: 1, price: 200 },
      ],
    },
    {
      invoice: invoices.find(i => i.invoiceNumber === "INV-2026-0033")!,
      reason: "إرجاع مبالغ مقابل خدمات تخزين غير مستخدمة",
      items: [
        { desc: "استرداد رسوم التخزين - شهر كامل", qty: 1, price: 1900 },
      ],
    },
    {
      invoice: invoices.find(i => i.invoiceNumber === "INV-2026-0036")!,
      reason: "تعديل فاتورة - تخفيض بسبب تأخر التسليم",
      items: [
        { desc: "خصم تأخير التسليم", qty: 1, price: 1500 },
        { desc: "تعويض عن الأضرار الطفيفة", qty: 1, price: 500 },
      ],
    },
    {
      invoice: invoices.find(i => i.invoiceNumber === "INV-2026-0042")!,
      reason: "خصم على العقد السنوي للشحن",
      items: [
        { desc: "خصم ولاء العميل - عقد سنوي", qty: 1, price: 2000 },
        { desc: "تخفيض رسوم مدير الحساب", qty: 3, price: 250 },
      ],
    },
    {
      invoice: invoices.find(i => i.invoiceNumber === "INV-2026-0046")!,
      reason: "تصحيح مبالغ زائدة في الفاتورة",
      items: [
        { desc: "تصحيح رسوم الشحن الجوي", qty: 1, price: 1200 },
      ],
    },
  ];

  const debitNotes = [
    {
      invoice: invoices.find(i => i.invoiceNumber === "INV-2026-0034")!,
      reason: "رسوم إضافية بسبب زيادة وزن الشحنة",
      items: [
        { desc: "فرق وزن الشحنة - 500 كغ إضافي", qty: 1, price: 950 },
        { desc: "رسوم تعامل إضافية", qty: 1, price: 300 },
      ],
    },
    {
      invoice: invoices.find(i => i.invoiceNumber === "INV-2026-0037")!,
      reason: "رسوم إضافية لخدمة الرافعة الثقيلة غير المخططة",
      items: [
        { desc: "ساعات إضافية - رافعة ثقيلة", qty: 4, price: 800 },
        { desc: "معدات خاصة إضافية", qty: 1, price: 1200 },
      ],
    },
    {
      invoice: invoices.find(i => i.invoiceNumber === "INV-2026-0040")!,
      reason: "رسوم وقود إضافية بسبب تغيير المسار",
      items: [
        { desc: "فرق رسوم الوقود", qty: 1, price: 650 },
        { desc: "رسوم التأخير في الميناء", qty: 2, price: 200 },
      ],
    },
    {
      invoice: invoices.find(i => i.invoiceNumber === "INV-2026-0049")!,
      reason: "رسوم خدمات طارئة خارج نطاق العقد",
      items: [
        { desc: "خدمة التوصيل الطارئ - عطلة نهاية الأسبوع", qty: 2, price: 900 },
        { desc: "رسوم الدخول الليلي للميناء", qty: 1, price: 450 },
      ],
    },
    {
      invoice: invoices.find(i => i.invoiceNumber === "INV-2026-0051")!,
      reason: "تكاليف إضافية لنقل المعدات الثقيلة",
      items: [
        { desc: "تصاريح نقل إضافية", qty: 1, price: 800 },
        { desc: "مرافقة أمنية", qty: 1, price: 1200 },
        { desc: "رسوم الطريق السريع", qty: 1, price: 350 },
      ],
    },
  ];

  // Create credit notes
  for (const cn of creditNotes) {
    if (!cn.invoice) { console.warn("Skipping credit note — invoice not found"); continue; }
    const subtotal = cn.items.reduce((s, i) => s + i.qty * i.price, 0);
    const taxRate = cn.invoice.taxRate;
    const taxAmount = subtotal * (taxRate / 100);
    const total = subtotal + taxAmount;
    const number = `CN-2026-${String(cnNum++).padStart(4, "0")}`;

    await prisma.creditNote.create({
      data: {
        creditNoteNumber: number,
        invoiceId: cn.invoice.id,
        userId: admin.id,
        currency: cn.invoice.currency,
        taxRate,
        subtotal,
        taxAmount,
        total,
        reason: cn.reason,
        items: {
          create: cn.items.map((item, idx) => ({
            description: item.desc,
            quantity: item.qty,
            unitPrice: item.price,
            total: item.qty * item.price,
            sortOrder: idx,
          })),
        },
      },
    });
    console.log(`✓ اشعار دائن  ${number} → ${cn.invoice.invoiceNumber} — ${cn.invoice.currency} ${total.toLocaleString()}`);
  }

  // Create debit notes
  for (const dn of debitNotes) {
    if (!dn.invoice) { console.warn("Skipping debit note — invoice not found"); continue; }
    const subtotal = dn.items.reduce((s, i) => s + i.qty * i.price, 0);
    const taxRate = dn.invoice.taxRate;
    const taxAmount = subtotal * (taxRate / 100);
    const total = subtotal + taxAmount;
    const number = `DN-2026-${String(dnNum++).padStart(4, "0")}`;

    await prisma.debitNote.create({
      data: {
        debitNoteNumber: number,
        invoiceId: dn.invoice.id,
        userId: admin.id,
        currency: dn.invoice.currency,
        taxRate,
        subtotal,
        taxAmount,
        total,
        reason: dn.reason,
        items: {
          create: dn.items.map((item, idx) => ({
            description: item.desc,
            quantity: item.qty,
            unitPrice: item.price,
            total: item.qty * item.price,
            sortOrder: idx,
          })),
        },
      },
    });
    console.log(`✓ اشعار مدين  ${number} → ${dn.invoice.invoiceNumber} — ${dn.invoice.currency} ${total.toLocaleString()}`);
  }

  // Update numbering in settings
  await prisma.companySettings.update({
    where: { id: settings.id },
    data: { nextCreditNoteNumber: cnNum, nextDebitNoteNumber: dnNum },
  });

  console.log(`\nDone! Created ${creditNotes.length} اشعارات دائن and ${debitNotes.length} اشعارات مدين.`);
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
