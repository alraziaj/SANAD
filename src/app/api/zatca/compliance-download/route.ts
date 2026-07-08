import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { getExchangeSettings } from "@/backend/exchange-settings";
import { interCompanyPurchaseInvoiceWhere } from "@/backend/internal-company";
import { linkedPurchaseExtraAmounts } from "@/backend/purchases/linked-sales-invoice-item";
import {
  interCompanySellerEntity,
  internalCompanyLabelAr,
} from "@/frontend/constants/internal-companies";
import {
  convertCurrencyAmount,
  type ExchangeSettings,
} from "@/frontend/currency/exchange-rates";
import JSZip from "jszip";
import * as XLSX from "xlsx";
import { InternalCompanyEntity, InvoiceStatus } from "@/generated/prisma/enums";
import {
  buildSupplierTaxIdMap,
  resolveSupplierTaxIdFromMap,
} from "@/backend/purchases/supplier-tax-id";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function safeMoney(n: unknown): number {
  if (typeof n === "number") return Number.isFinite(n) ? n : 0;
  if (typeof n === "string") { const x = Number(n); return Number.isFinite(x) ? x : 0; }
  if (n && typeof n === "object") {
    const a = n as { toNumber?: () => number; toString?: () => string };
    if (typeof a.toNumber === "function") { const x = a.toNumber(); return Number.isFinite(x) ? x : 0; }
    if (typeof a.toString === "function") { const x = Number(a.toString()); return Number.isFinite(x) ? x : 0; }
  }
  const x = Number(n); return Number.isFinite(x) ? x : 0;
}

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function fmt(n: number): string {
  return n.toFixed(2);
}

/** ZATCA import/export reports are SAR-only — convert foreign amounts using settings exchange rates. */
function convertToSar(amount: number, fromCurrency: string, exchange: ExchangeSettings | null): number {
  const from = String(fromCurrency ?? "SAR").trim().toUpperCase();
  if (from === "SAR") return amount;
  if (!exchange) return amount;
  return convertCurrencyAmount(amount, from, "SAR", exchange) ?? amount;
}

function xlsxBuffer(wb: XLSX.WorkBook): Buffer {
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

function makeSheet(
  rows: Record<string, string | number>[],
  colWidths: number[],
): XLSX.WorkSheet {
  const ws = XLSX.utils.json_to_sheet(rows, { skipHeader: false });
  ws["!cols"] = colWidths.map((w) => ({ wch: w }));
  return ws;
}

// ─── Demo data (used when ?demo=1) ────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeDemoData(currency: string): { invoices: any[]; purchases: any[]; paymentReceipts: any[] } {
  const d = (iso: string) => new Date(iso);
  const clientA = { id: "C-A", name: "محمد العلي", company: "شركة الواحة للتجارة", taxId: "300123456700003" };
  const clientB = { id: "C-B", name: "سارة الزهراني", company: "مؤسسة النخبة", taxId: "310987654300003" };
  const clientC = { id: "C-C", name: "أحمد الغامدي", company: "", taxId: "" };

  const invoices = [
    {
      id: "INV-1", invoiceNumber: "INV-2026-001", clientId: clientA.id, client: clientA,
      issueDate: d("2026-02-05"), dueDate: d("2026-03-05"),
      subtotal: 1000, taxRate: 15, taxAmount: 150, total: 1150,
      amountPaid: 1150, status: "PAID", currency,
      items: [{ quantity: 2 }, { quantity: 3 }],
    },
    {
      id: "INV-2", invoiceNumber: "INV-2026-002", clientId: clientB.id, client: clientB,
      issueDate: d("2026-02-18"), dueDate: d("2026-03-18"),
      subtotal: 4000, taxRate: 15, taxAmount: 600, total: 4600,
      amountPaid: 2000, status: "PARTIALLY_PAID", currency,
      items: [{ quantity: 10 }],
    },
    {
      id: "INV-3", invoiceNumber: "INV-2026-003", clientId: clientC.id, client: clientC,
      issueDate: d("2026-03-10"), dueDate: d("2026-04-10"),
      subtotal: 800, taxRate: 15, taxAmount: 120, total: 920,
      amountPaid: 0, status: "SENT", currency,
      items: [{ quantity: 1 }],
    },
    {
      id: "INV-4", invoiceNumber: "INV-2026-004", clientId: clientA.id, client: clientA,
      issueDate: d("2026-04-02"), dueDate: d("2026-05-02"),
      subtotal: 2500, taxRate: 15, taxAmount: 375, total: 2875,
      amountPaid: 0, status: "OVERDUE", currency,
      items: [{ quantity: 5 }, { quantity: 2 }],
    },
  ];

  const purchases = [
    {
      id: "P-1", purchaseNumber: "PUR-001",
      issueDate: d("2026-02-08"),
      subtotal: 600, taxRate: 15, taxAmount: 90, total: 690,
      supplierName: "مكتبة الرياض", paymentType: "PURCHASE",
      currency,
      items: [{ quantity: 4 }],
    },
    {
      id: "P-2", purchaseNumber: "PUR-002",
      issueDate: d("2026-03-15"),
      subtotal: 2000, taxRate: 15, taxAmount: 300, total: 2300,
      supplierName: "شركة المعدات الحديثة", paymentType: "PURCHASE",
      currency,
      items: [{ quantity: 1 }],
    },
    {
      id: "P-3", purchaseNumber: "PUR-003",
      issueDate: d("2026-03-22"),
      subtotal: 500, taxRate: 0, taxAmount: 0, total: 500,
      supplierName: "—", paymentType: "SALARIES",
      currency,
      items: [{ quantity: 1 }],
    },
  ];

  const paymentReceipts = [
    {
      id: "R-1", receiptNumber: "RCT-001", invoiceId: "INV-1", clientId: clientA.id,
      paymentDate: d("2026-02-20"), amount: 1150, paymentMethod: "BANK_TRANSFER",
      transactionRef: "TRX-998877", currency,
      invoice: { invoiceNumber: "INV-2026-001", clientId: clientA.id },
      client: { name: clientA.name, company: clientA.company },
    },
    {
      id: "R-2", receiptNumber: "RCT-002", invoiceId: "INV-2", clientId: clientB.id,
      paymentDate: d("2026-03-01"), amount: 2000, paymentMethod: "CASH",
      transactionRef: null, currency,
      invoice: { invoiceNumber: "INV-2026-002", clientId: clientB.id },
      client: { name: clientB.name, company: clientB.company },
    },
  ];

  return { invoices, purchases, paymentReceipts };
}

// ─── Main Handler ─────────────────────────────────────────────────────────────

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const isDemo = sp.get("demo") === "1";

    if (!isDemo) {
      await requireSession(request.headers);
    }
    const ownerId = isDemo ? "demo-user" : await getOwnerUserId(request.headers);

    const fromStr = (sp.get("from") ?? "2026-01-01").trim();
    const toStr = (sp.get("to") ?? "2026-03-31").trim();
    const currency = (sp.get("currency") ?? "SAR").trim().toUpperCase();
    const reportParam = (sp.get("report") ?? "").trim().toLowerCase();
    const openingBalanceRaw = sp.get("openingBalance") ?? "";
    const openingBalance = openingBalanceRaw ? Number(openingBalanceRaw) : 0;
    const hasOpeningBalance = Number.isFinite(openingBalance) && openingBalance !== 0;

    const start = new Date(fromStr);
    start.setHours(0, 0, 0, 0);
    const end = new Date(toStr);
    end.setHours(23, 59, 59, 999);

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return NextResponse.json({ error: "تاريخ غير صالح." }, { status: 400 });
    }
    if (start > end) {
      return NextResponse.json({ error: "تاريخ البداية يجب أن يكون قبل تاريخ النهاية." }, { status: 400 });
    }

    // ── Fetch data ────────────────────────────────────────────────────────────
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let invoices: any[], purchases: any[], linkedPurchases: any[], interCompanyLinkedPurchases: any[], paymentReceipts: any[];
    // International export/import are Saudi-only by ZATCA scope — locked to SAR data regardless of caller's currency.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let internationalInvoices: any[], internationalPurchases: any[], interCompanyImports: any[];

    if (isDemo) {
      const demo = makeDemoData(currency);
      invoices = demo.invoices;
      purchases = demo.purchases;
      linkedPurchases = [];
      interCompanyLinkedPurchases = [];
      paymentReceipts = demo.paymentReceipts;
      internationalInvoices = [];
      internationalPurchases = [];
      interCompanyImports = [];
    } else {
      const interCompanyImportWhere = interCompanyPurchaseInvoiceWhere(
        "SAR",
        ownerId,
        { gte: start, lte: end },
        { status: { not: InvoiceStatus.CANCELLED } },
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      [invoices, purchases, linkedPurchases, interCompanyLinkedPurchases, paymentReceipts, internationalInvoices, internationalPurchases, interCompanyImports] =
        await Promise.all([
        (prisma.invoice as any).findMany({
          where: {
            userId: ownerId,
            currency,
            issueDate: { gte: start, lte: end },
            status: { not: InvoiceStatus.CANCELLED },
            deletedAt: null,
          },
          include: {
            client: { select: { name: true, taxId: true, company: true } },
            items: { orderBy: { sortOrder: "asc" } },
          },
          orderBy: { issueDate: "asc" },
        }),
        (prisma.purchase as any).findMany({
          where: {
            userId: ownerId,
            currency,
            issueDate: { gte: start, lte: end },
            deletedAt: null,
            linkedSalesInvoiceId: null,
          },
          include: {
            items: { orderBy: { sortOrder: "asc" } },
          },
          orderBy: { issueDate: "asc" },
        }),
        (prisma.purchase as any).findMany({
          where: {
            userId: ownerId,
            currency,
            issueDate: { gte: start, lte: end },
            deletedAt: null,
            linkedSalesInvoiceId: { not: null },
          },
          include: {
            items: { orderBy: { sortOrder: "asc" } },
            linkedSalesInvoice: {
              select: { taxAmount: true, subtotal: true, total: true, taxRate: true },
            },
          },
          orderBy: { issueDate: "asc" },
        }),
        interCompanyImportWhere
          ? (prisma.purchase as any).findMany({
              where: {
                userId: ownerId,
                issueDate: { gte: start, lte: end },
                deletedAt: null,
                linkedSalesInvoiceId: { not: null },
                linkedSalesInvoice: interCompanyImportWhere,
              },
              include: {
                items: { orderBy: { sortOrder: "asc" } },
                linkedSalesInvoice: {
                  select: { taxAmount: true, subtotal: true, total: true, taxRate: true, currency: true },
                },
              },
              orderBy: { issueDate: "asc" },
            })
          : Promise.resolve([]),
        prisma.paymentReceipt.findMany({
          where: {
            userId: ownerId,
            currency,
            paymentDate: { gte: start, lte: end },
            invoice: { deletedAt: null },
          },
          include: {
            invoice: { select: { invoiceNumber: true, clientId: true } },
            client: { select: { name: true, company: true } },
          },
          orderBy: { paymentDate: "asc" },
        }),
        // Saudi exports — SAR-billed invoices flagged international (Saudi entity exporting)
        (prisma.invoice as any).findMany({
          where: {
            userId: ownerId,
            currency: "SAR",
            isInternational: true,
            issueDate: { gte: start, lte: end },
            status: { not: InvoiceStatus.CANCELLED },
            deletedAt: null,
          },
          include: {
            client: { select: { name: true, taxId: true, company: true } },
            items: { orderBy: { sortOrder: "asc" } },
          },
          orderBy: { issueDate: "asc" },
        }),
        // Saudi imports — customs declarations (canonical ZATCA import doc)
        (prisma.purchase as any).findMany({
          where: {
            userId: ownerId,
            paymentType: "CUSTOMS",
            issueDate: { gte: start, lte: end },
            deletedAt: null,
          },
          include: {
            items: { orderBy: { sortOrder: "asc" } },
          },
          orderBy: { issueDate: "asc" },
        }),
        // Saudi imports — inter-company (e.g. Bahrain entity → Saudi linked client, billed in BHD)
        interCompanyImportWhere
          ? (prisma.invoice as any).findMany({
              where: interCompanyImportWhere,
              include: {
                client: { select: { name: true, taxId: true, company: true } },
                items: { orderBy: { sortOrder: "asc" } },
              },
              orderBy: { issueDate: "asc" },
            })
          : Promise.resolve([]),
      ]);
    }

    const exchange: ExchangeSettings | null = isDemo ? null : await getExchangeSettings();

    const supplierTaxMap = isDemo
      ? new Map<string, string>()
      : buildSupplierTaxIdMap(
          await prisma.purchase.findMany({
            where: {
              userId: ownerId,
              deletedAt: null,
              supplierTaxId: { not: null },
              NOT: { supplierTaxId: "" },
            },
            select: { supplierName: true, supplierTaxId: true, issueDate: true },
            orderBy: { issueDate: "desc" },
          }),
        );

    function fmtSupplierTaxId(supplierName: string, raw: unknown): string {
      return (
        resolveSupplierTaxIdFromMap(
          supplierName,
          typeof raw === "string" ? raw : null,
          supplierTaxMap,
        ) ?? "—"
      );
    }

    // ─── Generate all file buffers ────────────────────────────────────────────

    // ── 1. Local Purchases 15% VAT ────────────────────────────────────────────
    const interCompanyLinkedPurchaseIds = new Set(
      interCompanyLinkedPurchases.map((p: { id?: string }) => String(p.id ?? "")),
    );

    const interCompanyLinkedExtraRows = interCompanyLinkedPurchases.flatMap((p: any) => {
      const inv = p.linkedSalesInvoice;
      if (!inv) return [];
      const { extraSubtotal, extraTax, extraTotal } = linkedPurchaseExtraAmounts(
        { subtotal: p.subtotal, taxAmount: p.taxAmount, total: p.total, items: p.items ?? [] },
        inv,
      );
      if (extraTax <= 0) return [];
      const invCur = String(p.currency ?? inv.currency ?? "SAR").trim().toUpperCase();
      const qty = (p.items as any[]).reduce((s: number, it: any) => s + safeMoney(it.quantity), 0);
      return [{
        issueDate: p.issueDate,
        purchaseNumber: p.purchaseNumber,
        supplierName: p.supplierName,
        supplierTaxId: p.supplierTaxId,
        taxRate: p.taxRate,
        subtotal: convertToSar(extraSubtotal, invCur, exchange),
        tax: convertToSar(extraTax, invCur, exchange),
        total: convertToSar(extraTotal, invCur, exchange),
        qty,
      }];
    });

    const linkedExtraPurchaseRows = linkedPurchases
      .filter((p: { id?: string }) => !interCompanyLinkedPurchaseIds.has(String(p.id ?? "")))
      .flatMap((p: any) => {
      const inv = p.linkedSalesInvoice;
      if (!inv) return [];
      const { extraSubtotal, extraTax, extraTotal } = linkedPurchaseExtraAmounts(
        { subtotal: p.subtotal, taxAmount: p.taxAmount, total: p.total, items: p.items ?? [] },
        inv,
      );
      if (extraTax <= 0) return [];
      const qty = (p.items as any[]).reduce((s: number, it: any) => s + safeMoney(it.quantity), 0);
      return [{
        purchase: p,
        extraSubtotal,
        extraTax,
        extraTotal,
        qty,
      }];
    });

    const purchaseRows = [
      ...purchases
      .filter((p) => safeMoney(p.taxRate) === 15 || safeMoney(p.taxAmount) > 0)
      .map((p) => {
        const subtotal = safeMoney(p.subtotal);
        const tax = safeMoney(p.taxAmount);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const qty = (p.items as any[]).reduce((s: number, it: any) => s + safeMoney(it.quantity), 0);
        const type = p.paymentType === "CUSTOMS" ? "جمارك"
          : p.paymentType === "SALARIES" ? "رواتب"
          : p.paymentType === "OTHER" ? "أخرى"
          : "فاتورة شراء";
        return {
          "رقم الفاتورة": p.purchaseNumber,
          "تاريخ الفاتورة": formatDate(p.issueDate),
          "قيمة المشتريات": fmt(subtotal),
          "ضريبة القيمة المضافة": fmt(tax),
          "إجمالي الفاتورة": fmt(safeMoney(p.total)),
          "اسم المورد": p.supplierName ?? "",
          "رقم التسجيل بضريبة القيمة المضافة": fmtSupplierTaxId(p.supplierName ?? "", p.supplierTaxId),
          "نوعية المشتريات": type,
          "كمية المشتريات": fmt(qty),
          "العملة": currency,
        };
      }),
      ...linkedExtraPurchaseRows.map(({ purchase: p, extraSubtotal, extraTax, extraTotal, qty }) => ({
        "رقم الفاتورة": `${p.purchaseNumber} (إضافات)`,
        "تاريخ الفاتورة": formatDate(p.issueDate),
        "قيمة المشتريات": fmt(extraSubtotal),
        "ضريبة القيمة المضافة": fmt(extraTax),
        "إجمالي الفاتورة": fmt(extraTotal),
        "اسم المورد": p.supplierName ?? "",
        "رقم التسجيل بضريبة القيمة المضافة": fmtSupplierTaxId(p.supplierName ?? "", p.supplierTaxId),
        "نوعية المشتريات": "إضافات — فاتورة مرتبطة",
        "كمية المشتريات": fmt(qty),
        "العملة": currency,
      })),
    ];

    const purchasesWb = XLSX.utils.book_new();
    const purchasesWs = makeSheet(purchaseRows.length > 0 ? purchaseRows : [
      {
        "رقم الفاتورة": "", "تاريخ الفاتورة": "", "قيمة المشتريات": "",
        "ضريبة القيمة المضافة": "", "إجمالي الفاتورة": "", "اسم المورد": "",
        "رقم التسجيل بضريبة القيمة المضافة": "", "نوعية المشتريات": "",
        "كمية المشتريات": "", "العملة": "",
      },
    ], [18, 16, 18, 22, 18, 25, 30, 18, 16, 10]);
    XLSX.utils.book_append_sheet(purchasesWb, purchasesWs, "مشتريات 15%");
    const purchasesBuf = xlsxBuffer(purchasesWb);

    // ── 2. Local Sales 15% VAT ────────────────────────────────────────────────
    const salesRows = invoices
      .filter((inv) => safeMoney(inv.taxRate) === 15 || safeMoney(inv.taxAmount) > 0)
      .map((inv) => {
        const subtotal = safeMoney(inv.subtotal);
        const tax = safeMoney(inv.taxAmount);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const qty = (inv.items as any[]).reduce((s: number, it: any) => s + safeMoney(it.quantity), 0);
        const clientName = inv.client?.company?.trim() || inv.client?.name || "";
        return {
          "رقم الفاتورة": inv.invoiceNumber,
          "تاريخ الفاتورة": formatDate(inv.issueDate),
          "قيمة المبيعات": fmt(subtotal),
          "ضريبة القيمة المضافة المحصلة": fmt(tax),
          "إجمالي الفاتورة": fmt(safeMoney(inv.total)),
          "اسم العميل": clientName,
          "رقم التسجيل بضريبة القيمة المضافة": inv.client?.taxId ?? "",
          "نوعية المبيعات": inv.docType === "STORAGE" ? "تخزين" : inv.docType === "SHIPPING" ? "شحن" : "خدمات / بضاعة",
          "كمية المبيعات": fmt(qty),
          "الوزن الإجمالي (كجم)": fmt(safeMoney(inv.totalWeight)),
          "العملة": currency,
          "حالة الفاتورة": inv.status,
        };
      });

    const salesWb = XLSX.utils.book_new();
    const salesWs = makeSheet(salesRows.length > 0 ? salesRows : [
      {
        "رقم الفاتورة": "", "تاريخ الفاتورة": "", "قيمة المبيعات": "",
        "ضريبة القيمة المضافة المحصلة": "", "إجمالي الفاتورة": "", "اسم العميل": "",
        "رقم التسجيل بضريبة القيمة المضافة": "", "نوعية المبيعات": "",
        "كمية المبيعات": "", "الوزن الإجمالي (كجم)": "", "العملة": "", "حالة الفاتورة": "",
      },
    ], [18, 16, 16, 26, 18, 25, 30, 18, 16, 18, 10, 16]);
    XLSX.utils.book_append_sheet(salesWb, salesWs, "مبيعات 15%");
    const salesBuf = xlsxBuffer(salesWb);

    // ── 3. Trial Balance ──────────────────────────────────────────────────────
    const totalSalesSubtotal = invoices.reduce((s, inv) => s + safeMoney(inv.subtotal), 0);
    const totalSalesTax = invoices.reduce((s, inv) => s + safeMoney(inv.taxAmount), 0);
    const totalSalesTotal = invoices.reduce((s, inv) => s + safeMoney(inv.total), 0);
    const totalCollected = invoices.reduce((s, inv) => s + safeMoney(inv.amountPaid), 0);
    const totalOutstanding = Math.max(0, totalSalesTotal - totalCollected);

    const linkedExtraPurchasesSubtotal = linkedExtraPurchaseRows.reduce((s, r) => s + r.extraSubtotal, 0)
      + interCompanyLinkedExtraRows.reduce((s, r) => s + r.subtotal, 0);
    const linkedExtraPurchasesTax = linkedExtraPurchaseRows.reduce((s, r) => s + r.extraTax, 0)
      + interCompanyLinkedExtraRows.reduce((s, r) => s + r.tax, 0);
    const linkedExtraPurchasesTotal = linkedExtraPurchaseRows.reduce((s, r) => s + r.extraTotal, 0)
      + interCompanyLinkedExtraRows.reduce((s, r) => s + r.total, 0);

    const totalPurchasesSubtotal = purchases.reduce((s, p) => s + safeMoney(p.subtotal), 0) + linkedExtraPurchasesSubtotal;
    const totalPurchasesTax = purchases.reduce((s, p) => s + safeMoney(p.taxAmount), 0) + linkedExtraPurchasesTax;
    const totalPurchasesTotal = purchases.reduce((s, p) => s + safeMoney(p.total), 0) + linkedExtraPurchasesTotal;

    const netVat = totalSalesTax - totalPurchasesTax;

    const trialBalanceRows = [
      {
        "الحساب": "المبيعات",
        "رصيد أول المدة": fmt(0),
        "إجمالي الحركة المدينة": fmt(0),
        "إجمالي الحركة الدائنة": fmt(totalSalesSubtotal),
        "رصيد اخر المدة": fmt(totalSalesSubtotal),
        "ملاحظات": "",
      },
      {
        "الحساب": "ضريبة القيمة المضافة - مخرجات (15%)",
        "رصيد أول المدة": fmt(0),
        "إجمالي الحركة المدينة": fmt(0),
        "إجمالي الحركة الدائنة": fmt(totalSalesTax),
        "رصيد اخر المدة": fmt(totalSalesTax),
        "ملاحظات": "",
      },
      {
        "الحساب": "المشتريات",
        "رصيد أول المدة": fmt(0),
        "إجمالي الحركة المدينة": fmt(totalPurchasesSubtotal),
        "إجمالي الحركة الدائنة": fmt(0),
        "رصيد اخر المدة": fmt(totalPurchasesSubtotal),
        "ملاحظات": "",
      },
      {
        "الحساب": "ضريبة القيمة المضافة - مدخلات (15%)",
        "رصيد أول المدة": fmt(0),
        "إجمالي الحركة المدينة": fmt(totalPurchasesTax),
        "إجمالي الحركة الدائنة": fmt(0),
        "رصيد اخر المدة": fmt(totalPurchasesTax),
        "ملاحظات": "",
      },
      {
        "الحساب": "الذمم المدينة (العملاء)",
        "رصيد أول المدة": fmt(0),
        "إجمالي الحركة المدينة": fmt(totalSalesTotal),
        "إجمالي الحركة الدائنة": fmt(totalCollected),
        "رصيد اخر المدة": fmt(totalOutstanding),
        "ملاحظات": "",
      },
      {
        "الحساب": "النقدية / البنك",
        "رصيد أول المدة": fmt(0),
        "إجمالي الحركة المدينة": fmt(totalCollected),
        "إجمالي الحركة الدائنة": fmt(totalPurchasesTotal),
        "رصيد اخر المدة": fmt(totalCollected - totalPurchasesTotal),
        "ملاحظات": "",
      },
      {
        "الحساب": "صافي ضريبة القيمة المضافة المستحقة / (المسترجعة)",
        "رصيد أول المدة": fmt(0),
        "إجمالي الحركة المدينة": fmt(netVat < 0 ? Math.abs(netVat) : 0),
        "إجمالي الحركة الدائنة": fmt(netVat > 0 ? netVat : 0),
        "رصيد اخر المدة": fmt(Math.abs(netVat)),
        "ملاحظات": netVat >= 0 ? "ضريبة مستحقة الدفع" : "ضريبة مستحقة الاسترداد",
      },
    ];

    // رصيد أول المدة — يُمرَّر من المستخدم أو يبقى صفراً
    const trialBalanceWithNote = hasOpeningBalance
      ? [
          {
            "الحساب": "رصيد أول المدة (مُدخَل)",
            "رصيد أول المدة": fmt(openingBalance),
            "إجمالي الحركة المدينة": "—",
            "إجمالي الحركة الدائنة": "—",
            "رصيد اخر المدة": fmt(openingBalance),
            "ملاحظات": "رصيد مُدخَل يدوياً",
          },
          ...trialBalanceRows,
        ]
      : [
          {
            "الحساب": "⚠️ رصيد أول المدة",
            "رصيد أول المدة": "أدخل يدوياً من النظام المحاسبي",
            "إجمالي الحركة المدينة": "—",
            "إجمالي الحركة الدائنة": "—",
            "رصيد اخر المدة": "—",
            "ملاحظات": "أدخل رصيد أول المدة في معالج الهيئة قبل التنزيل",
          },
          ...trialBalanceRows,
        ];

    const tbWb = XLSX.utils.book_new();
    const tbWs = makeSheet(trialBalanceWithNote, [38, 22, 26, 26, 20, 42]);
    XLSX.utils.book_append_sheet(tbWb, tbWs, "ميزان المراجعة");
    const trialBalanceBuf = xlsxBuffer(tbWb);

    // ── 4. Accounts Receivable ────────────────────────────────────────────────
    // تجميع مبالغ سندات القبض الفعلية لكل فاتورة
    const receiptsByInvoice = new Map<string, number>();
    for (const rcpt of paymentReceipts) {
      const prev = receiptsByInvoice.get(rcpt.invoiceId) ?? 0;
      receiptsByInvoice.set(rcpt.invoiceId, prev + safeMoney(rcpt.amount));
    }

    const INV_STATUS_AR: Record<string, string> = {
      DRAFT: "مسودة",
      SENT: "مرسلة",
      VIEWED: "تمت المشاهدة",
      PAID: "مدفوعة",
      PARTIALLY_PAID: "مدفوعة جزئياً",
      OVERDUE: "متأخرة",
      CANCELLED: "ملغاة",
    };

    // ورقة 1: تفاصيل فاتورة فاتورة (مطابق لما تراه في الموقع)
    const arDetailRows = invoices.map((inv: any) => {
      const clientName = inv.client?.company?.trim() || inv.client?.name || "";
      const total      = safeMoney(inv.total);
      const paid       = safeMoney(inv.amountPaid);
      const remaining  = Math.max(0, total - paid);
      const rcptTotal  = receiptsByInvoice.get(inv.id) ?? 0;
      return {
        "اسم العميل":                        clientName,
        "رقم التسجيل الضريبي للعميل":        inv.client?.taxId ?? "",
        "رقم الفاتورة":                       inv.invoiceNumber,
        "تاريخ الإصدار":                      formatDate(inv.issueDate),
        "تاريخ الاستحقاق":                    inv.dueDate ? formatDate(new Date(inv.dueDate)) : "",
        "إجمالي الفاتورة":                    fmt(total),
        "المحصَّل (سندات قبض فعلية)":         fmt(rcptTotal),
        "المحصَّل (مسجَّل في النظام)":         fmt(paid),
        "المتبقي (الذمة المدينة)":             fmt(remaining),
        "الحالة":                              INV_STATUS_AR[inv.status] ?? inv.status,
        "العملة":                              currency,
      };
    });

    // ورقة 2: ملخص لكل عميل
    const clientMap = new Map<string, { name: string; taxId: string; debit: number; credit: number }>();
    for (const inv of invoices) {
      const key  = inv.clientId;
      const name = inv.client?.company?.trim() || inv.client?.name || key;
      const taxId = inv.client?.taxId ?? "";
      const existing = clientMap.get(key) ?? { name, taxId, debit: 0, credit: 0 };
      existing.debit  += safeMoney(inv.total);
      existing.credit += safeMoney(inv.amountPaid);
      clientMap.set(key, existing);
    }

    const arSummaryRows = Array.from(clientMap.values()).map((c) => ({
      "اسم العميل":              c.name,
      "رقم التسجيل الضريبي":    c.taxId || "—",
      "رصيد أول المدة":         hasOpeningBalance ? fmt(openingBalance / Math.max(1, clientMap.size)) : "أدخل يدوياً",
      "الحركة المدينة (فواتير)": fmt(c.debit),
      "الحركة الدائنة (تحصيلات)": fmt(c.credit),
      "رصيد اخر المدة":          fmt(Math.max(0, c.debit - c.credit)),
      "العملة":                  currency,
    }));

    const arWb = XLSX.utils.book_new();

    const arDetailWs = makeSheet(
      arDetailRows.length > 0 ? arDetailRows : [
        {
          "اسم العميل": "", "رقم التسجيل الضريبي للعميل": "", "رقم الفاتورة": "",
          "تاريخ الإصدار": "", "تاريخ الاستحقاق": "", "إجمالي الفاتورة": "",
          "المحصَّل (سندات قبض فعلية)": "", "المحصَّل (مسجَّل في النظام)": "",
          "المتبقي (الذمة المدينة)": "", "الحالة": "", "العملة": "",
        },
      ],
      [28, 28, 18, 16, 16, 18, 28, 28, 24, 16, 10],
    );
    XLSX.utils.book_append_sheet(arWb, arDetailWs, "تفاصيل الفواتير");

    const arSummaryWs = makeSheet(
      arSummaryRows.length > 0 ? arSummaryRows : [
        {
          "اسم العميل": "", "رقم التسجيل الضريبي": "", "رصيد أول المدة": "",
          "الحركة المدينة (فواتير)": "", "الحركة الدائنة (تحصيلات)": "",
          "رصيد اخر المدة": "", "العملة": "",
        },
      ],
      [30, 24, 20, 24, 24, 20, 10],
    );
    XLSX.utils.book_append_sheet(arWb, arSummaryWs, "ملخص العملاء");

    const receivablesBuf = xlsxBuffer(arWb);

    // ── 5. International Sales (Exports) — standalone XLSX ────────────────────
    // يحترم نسبة الضريبة المسجَّلة على كل فاتورة (عادةً صفر للتصدير).
    const intlSalesRows = internationalInvoices.map((inv: any) => {
      const subtotal = safeMoney(inv.subtotal);
      const tax = safeMoney(inv.taxAmount);
      const qty = (inv.items as any[]).reduce((s: number, it: any) => s + safeMoney(it.quantity), 0);
      const clientName = inv.client?.company?.trim() || inv.client?.name || "";
      return {
        "رقم الفاتورة": inv.invoiceNumber,
        "تاريخ الفاتورة": formatDate(inv.issueDate),
        "قيمة المبيعات": fmt(subtotal),
        "ضريبة القيمة المضافة المحصلة": fmt(tax),
        "نسبة الضريبة %": fmt(safeMoney(inv.taxRate)),
        "إجمالي الفاتورة": fmt(safeMoney(inv.total)),
        "اسم العميل": clientName,
        "رقم التسجيل الضريبي": inv.client?.taxId ?? "",
        "دولة المصدر": inv.fromCountry ?? "",
        "دولة الوجهة": inv.toCountry ?? "",
        "كمية المبيعات": fmt(qty),
        "العملة": String(inv.currency ?? "").toUpperCase(),
        "حالة الفاتورة": inv.status,
      };
    });

    const intlSalesWb = XLSX.utils.book_new();
    const intlSalesWs = makeSheet(intlSalesRows.length > 0 ? intlSalesRows : [
      {
        "رقم الفاتورة": "", "تاريخ الفاتورة": "", "قيمة المبيعات": "",
        "ضريبة القيمة المضافة المحصلة": "", "نسبة الضريبة %": "",
        "إجمالي الفاتورة": "", "اسم العميل": "", "رقم التسجيل الضريبي": "",
        "دولة المصدر": "", "دولة الوجهة": "", "كمية المبيعات": "",
        "العملة": "", "حالة الفاتورة": "",
      },
    ], [18, 16, 16, 26, 14, 18, 25, 22, 16, 16, 16, 10, 16]);
    XLSX.utils.book_append_sheet(intlSalesWb, intlSalesWs, "تصدير");
    const intlSalesBuf = xlsxBuffer(intlSalesWb);

    // ── 6. International Purchases (Imports) — standalone XLSX ───────────────
    // يحترم نسبة الضريبة المسجَّلة على كل فاتورة مشتريات استيراد.
    const saudiImportSeller = internalCompanyLabelAr(
      interCompanySellerEntity(InternalCompanyEntity.SAUDI),
    );
    const customsImportRows = internationalPurchases.map((p: any) => {
      const invCur = String(p.currency ?? "SAR").trim().toUpperCase();
      const subtotal = convertToSar(safeMoney(p.subtotal), invCur, exchange);
      const tax = convertToSar(safeMoney(p.taxAmount), invCur, exchange);
      const total = convertToSar(safeMoney(p.total), invCur, exchange);
      const qty = (p.items as any[]).reduce((s: number, it: any) => s + safeMoney(it.quantity), 0);
      const type = p.paymentType === "CUSTOMS" ? "جمارك"
        : p.paymentType === "SALARIES" ? "رواتب"
        : p.paymentType === "OTHER" ? "أخرى"
        : "فاتورة استيراد";
      return {
        "رقم الفاتورة": p.purchaseNumber,
        "تاريخ الفاتورة": formatDate(p.issueDate),
        "قيمة المشتريات": fmt(subtotal),
        "ضريبة القيمة المضافة": fmt(tax),
        "نسبة الضريبة %": fmt(safeMoney(p.taxRate)),
        "إجمالي الفاتورة": fmt(total),
        "اسم المورد": p.supplierName ?? "",
        "رقم التسجيل الضريبي للمورد": fmtSupplierTaxId(p.supplierName ?? "", p.supplierTaxId),
        "نوعية المشتريات": type,
        "كمية المشتريات": fmt(qty),
        "العملة": "SAR",
      };
    });
    const interCompanyImportRows = interCompanyImports.map((inv: any) => {
      const invCur = String(inv.currency ?? "BHD").trim().toUpperCase();
      const subtotal = convertToSar(safeMoney(inv.subtotal), invCur, exchange);
      const tax = convertToSar(safeMoney(inv.taxAmount), invCur, exchange);
      const total = convertToSar(safeMoney(inv.total), invCur, exchange);
      const qty = (inv.items as any[]).reduce((s: number, it: any) => s + safeMoney(it.quantity), 0);
      return {
        "رقم الفاتورة": inv.invoiceNumber,
        "تاريخ الفاتورة": formatDate(inv.issueDate),
        "قيمة المشتريات": fmt(subtotal),
        "ضريبة القيمة المضافة": fmt(tax),
        "نسبة الضريبة %": fmt(safeMoney(inv.taxRate)),
        "إجمالي الفاتورة": fmt(total),
        "اسم المورد": saudiImportSeller,
        "رقم التسجيل الضريبي للمورد": "—",
        "نوعية المشتريات": "استيراد — شركة مرتبطة",
        "كمية المشتريات": fmt(qty),
        "العملة": "SAR",
      };
    });
    const intlPurchaseRows = [...customsImportRows, ...interCompanyImportRows, ...interCompanyLinkedExtraRows.map((p) => ({
      "رقم الفاتورة": `${p.purchaseNumber} (إضافات)`,
      "تاريخ الفاتورة": formatDate(p.issueDate),
      "قيمة المشتريات": fmt(p.subtotal),
      "ضريبة القيمة المضافة": fmt(p.tax),
      "نسبة الضريبة %": fmt(safeMoney(p.taxRate)),
      "إجمالي الفاتورة": fmt(p.total),
      "اسم المورد": p.supplierName ?? "",
      "رقم التسجيل الضريبي للمورد": fmtSupplierTaxId(p.supplierName ?? "", p.supplierTaxId),
      "نوعية المشتريات": "إضافات — استيراد شركة مرتبطة",
      "كمية المشتريات": fmt(p.qty),
      "العملة": "SAR",
    }))].sort((a, b) =>
      String(a["تاريخ الفاتورة"]).localeCompare(String(b["تاريخ الفاتورة"])),
    );

    const intlPurchasesWb = XLSX.utils.book_new();
    const intlPurchasesWs = makeSheet(intlPurchaseRows.length > 0 ? intlPurchaseRows : [
      {
        "رقم الفاتورة": "", "تاريخ الفاتورة": "", "قيمة المشتريات": "",
        "ضريبة القيمة المضافة": "", "نسبة الضريبة %": "", "إجمالي الفاتورة": "",
        "اسم المورد": "", "رقم التسجيل الضريبي للمورد": "",
        "نوعية المشتريات": "", "كمية المشتريات": "", "العملة": "",
      },
    ], [18, 16, 18, 22, 14, 18, 25, 30, 18, 16, 10]);
    XLSX.utils.book_append_sheet(intlPurchasesWb, intlPurchasesWs, "استيراد");
    const intlPurchasesBuf = xlsxBuffer(intlPurchasesWb);

    // ── Per-file download (report param) ──────────────────────────────────────
    const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    const singleFileMap: Record<string, [Buffer | Uint8Array, string, string]> = {
      "purchases":               [purchasesBuf,     XLSX_MIME, "مشتريات_محلية_15%.xlsx"],
      "sales":                   [salesBuf,         XLSX_MIME, "مبيعات_محلية_15%.xlsx"],
      "trial-balance":           [trialBalanceBuf,  XLSX_MIME, "ميزان_المراجعة.xlsx"],
      "receivables":             [receivablesBuf,   XLSX_MIME, "ذمم_مدينة.xlsx"],
      "international-sales":     [intlSalesBuf,     XLSX_MIME, "تصدير_دولي_سعودي.xlsx"],
      "international-purchases": [intlPurchasesBuf, XLSX_MIME, "استيراد_دولي_سعودي.xlsx"],
    };

    const asciiFallback: Record<string, string> = {
      "purchases":               "purchases-vat15.xlsx",
      "sales":                   "sales-vat15.xlsx",
      "trial-balance":           "trial-balance.xlsx",
      "receivables":             "receivables.xlsx",
      "international-sales":     "international-sales.xlsx",
      "international-purchases": "international-purchases.xlsx",
    };

    if (reportParam && reportParam !== "all") {
      const entry = singleFileMap[reportParam];
      if (entry) {
        const [buf, mime, name] = entry;
        const encodedName = encodeURIComponent(name);
        const fallback = asciiFallback[reportParam] ?? "report.xlsx";
        return new NextResponse(buf as unknown as BodyInit, {
          headers: {
            "Content-Type": mime,
            "Content-Disposition": `attachment; filename="${fallback}"; filename*=UTF-8''${encodedName}`,
            "Cache-Control": "private, no-cache",
          },
        });
      }
    }

    // ── Full ZIP ──────────────────────────────────────────────────────────────
    const zip = new JSZip();
    zip.file("1_مشتريات_محلية_15%.xlsx", purchasesBuf);
    zip.file("2_مبيعات_محلية_15%.xlsx", salesBuf);
    zip.file("3_ميزان_المراجعة.xlsx", trialBalanceBuf);
    zip.file("4_ذمم_مدينة.xlsx", receivablesBuf);
    zip.file("5_تصدير_دولي_سعودي.xlsx", intlSalesBuf);
    zip.file("6_استيراد_دولي_سعودي.xlsx", intlPurchasesBuf);

    const zipBuffer = await zip.generateAsync({
      type: "nodebuffer",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
    });

    const quarter = `${formatDate(start).slice(0, 7)}_${formatDate(end).slice(0, 7)}`;
    const encodedZipName = encodeURIComponent(`متطلبات_الهيئة_ZATCA_${quarter}.zip`);

    return new NextResponse(zipBuffer as unknown as BodyInit, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="zatca-compliance-${quarter}.zip"; filename*=UTF-8''${encodedZipName}`,
        "Cache-Control": "private, no-cache",
      },
    });
  } catch (e) {
    if (e instanceof Error && e.message === "Unauthorized") {
      return NextResponse.json({ error: "غير مصرّح." }, { status: 401 });
    }
    console.error("[zatca compliance download]", e);
    return NextResponse.json({ error: "تعذر إنشاء حزمة متطلبات الهيئة." }, { status: 500 });
  }
}
