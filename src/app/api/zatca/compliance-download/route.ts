import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import JSZip from "jszip";
import * as XLSX from "xlsx";
import { renderToBuffer, Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import React from "react";
import { InvoiceStatus } from "@/generated/prisma/enums";
import { PDF_FONT_FAMILY } from "@/backend/pdf/shared-styles";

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

// ─── PDF Bank Statement Template ─────────────────────────────────────────────

const pdfStyles = StyleSheet.create({
  page: { fontFamily: PDF_FONT_FAMILY, fontSize: 9, padding: 30 },
  title: { fontSize: 14, fontWeight: "bold", textAlign: "center", marginBottom: 4 },
  subtitle: { fontSize: 10, textAlign: "center", marginBottom: 16, color: "#555" },
  table: { width: "100%" },
  headerRow: { flexDirection: "row-reverse", backgroundColor: "#1e3a5f", color: "white" },
  row: { flexDirection: "row-reverse", borderBottomWidth: 0.5, borderColor: "#ddd" },
  rowAlt: { flexDirection: "row-reverse", backgroundColor: "#f7f9fc", borderBottomWidth: 0.5, borderColor: "#ddd" },
  cell: { padding: 4, textAlign: "right" },
  headerCell: { padding: 4, textAlign: "right", color: "white", fontWeight: "bold" },
  totalsRow: { flexDirection: "row-reverse", backgroundColor: "#e8f0fe", borderTopWidth: 1, borderColor: "#1e3a5f" },
  notice: { marginTop: 20, fontSize: 8, color: "#888", textAlign: "center" },
});

type BankRow = { date: string; ref: string; method: string; details: string; debit: number; credit: number; balance: number };

function BankStatementPdf({
  fromIso, toIso, currency, rows, totals,
}: {
  fromIso: string; toIso: string; currency: string;
  rows: BankRow[];
  totals: { debit: number; credit: number; balance: number };
}) {
  const cDate = { width: "13%" };
  const cRef  = { width: "14%" };
  const cMeth = { width: "11%" };
  const cDesc = { width: "30%" };
  const cNum  = { width: "10.66%" };
  return (
    React.createElement(Document, null,
      React.createElement(Page, { size: "A4", orientation: "landscape", style: pdfStyles.page },
        React.createElement(Text, { style: pdfStyles.title }, "كشف بنكي تفصيلي"),
        React.createElement(Text, { style: pdfStyles.subtitle },
          `الفترة: ${fromIso} — ${toIso}   |   العملة: ${currency}`
        ),
        React.createElement(View, { style: pdfStyles.table },
          React.createElement(View, { style: pdfStyles.headerRow },
            React.createElement(Text, { style: { ...pdfStyles.headerCell, ...cDate } }, "التاريخ"),
            React.createElement(Text, { style: { ...pdfStyles.headerCell, ...cRef } }, "المرجع"),
            React.createElement(Text, { style: { ...pdfStyles.headerCell, ...cMeth } }, "طريقة الدفع"),
            React.createElement(Text, { style: { ...pdfStyles.headerCell, ...cDesc } }, "البيان"),
            React.createElement(Text, { style: { ...pdfStyles.headerCell, ...cNum } }, "مدين"),
            React.createElement(Text, { style: { ...pdfStyles.headerCell, ...cNum } }, "دائن"),
            React.createElement(Text, { style: { ...pdfStyles.headerCell, ...cNum } }, "الرصيد"),
          ),
          ...rows.map((r, i) =>
            React.createElement(View, { key: i, style: i % 2 === 0 ? pdfStyles.row : pdfStyles.rowAlt },
              React.createElement(Text, { style: { ...pdfStyles.cell, ...cDate } }, r.date),
              React.createElement(Text, { style: { ...pdfStyles.cell, ...cRef } }, r.ref),
              React.createElement(Text, { style: { ...pdfStyles.cell, ...cMeth } }, r.method),
              React.createElement(Text, { style: { ...pdfStyles.cell, ...cDesc } }, r.details),
              React.createElement(Text, { style: { ...pdfStyles.cell, ...cNum } }, r.debit > 0 ? fmt(r.debit) : ""),
              React.createElement(Text, { style: { ...pdfStyles.cell, ...cNum } }, r.credit > 0 ? fmt(r.credit) : ""),
              React.createElement(Text, { style: { ...pdfStyles.cell, ...cNum } }, fmt(r.balance)),
            )
          ),
          React.createElement(View, { style: pdfStyles.totalsRow },
            React.createElement(Text, { style: { ...pdfStyles.cell, width: "68%", fontWeight: "bold" } }, "الإجمالي"),
            React.createElement(Text, { style: { ...pdfStyles.cell, ...cNum, fontWeight: "bold" } }, fmt(totals.debit)),
            React.createElement(Text, { style: { ...pdfStyles.cell, ...cNum, fontWeight: "bold" } }, fmt(totals.credit)),
            React.createElement(Text, { style: { ...pdfStyles.cell, ...cNum, fontWeight: "bold" } }, fmt(totals.balance)),
          ),
        ),
        React.createElement(Text, { style: pdfStyles.notice },
          "* التحصيلات مستخرجة من سندات القبض الفعلية. المدفوعات من فواتير الشراء. رصيد أول المدة يُدخل يدوياً."
        ),
      )
    )
  );
}

// ─── Main Handler ─────────────────────────────────────────────────────────────

export async function GET(request: NextRequest) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);

    const sp = request.nextUrl.searchParams;
    const fromStr = (sp.get("from") ?? "2026-01-01").trim();
    const toStr = (sp.get("to") ?? "2026-03-31").trim();
    const currency = (sp.get("currency") ?? "SAR").trim().toUpperCase();
    const reportParam = (sp.get("report") ?? "").trim().toLowerCase();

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
    const [invoices, purchases, paymentReceipts]: [any[], any[], any[]] = await Promise.all([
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
        },
        include: {
          items: { orderBy: { sortOrder: "asc" } },
        },
        orderBy: { issueDate: "asc" },
      }),
      // سندات القبض خلال الفترة — للإيداعات البنكية والكشف البنكي
      prisma.paymentReceipt.findMany({
        where: {
          userId: ownerId,
          currency,
          paymentDate: { gte: start, lte: end },
        },
        include: {
          invoice: { select: { invoiceNumber: true, clientId: true } },
          client: { select: { name: true, company: true } },
        },
        orderBy: { paymentDate: "asc" },
      }),
    ]);

    // ─── Generate all file buffers ────────────────────────────────────────────

    // ── 1. Local Purchases 15% VAT ────────────────────────────────────────────
    // ملاحظة: رقم ضريبة المورد غير مخزَّن في النظام — يُملأ يدوياً
    const purchaseRows = purchases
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
          "رقم التسجيل بضريبة القيمة المضافة": "⚠️ أدخل يدوياً",
          "نوعية المشتريات": type,
          "كمية المشتريات": fmt(qty),
          "العملة": currency,
        };
      });

    const purchasesWb = XLSX.utils.book_new();
    const purchasesWs = makeSheet(purchaseRows.length > 0 ? purchaseRows : [
      {
        "رقم الفاتورة": "", "تاريخ الفاتورة": "", "قيمة المشتريات": "",
        "ضريبة القيمة المضافة": "", "إجمالي الفاتورة": "", "اسم المورد": "",
        "رقم التسجيل بضريبة القيمة المضافة": "⚠️ أدخل يدوياً", "نوعية المشتريات": "",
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
          "نوعية المبيعات": "خدمات / بضاعة",
          "كمية المبيعات": fmt(qty),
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
        "كمية المبيعات": "", "العملة": "", "حالة الفاتورة": "",
      },
    ], [18, 16, 16, 26, 18, 25, 30, 18, 16, 10, 16]);
    XLSX.utils.book_append_sheet(salesWb, salesWs, "مبيعات 15%");
    const salesBuf = xlsxBuffer(salesWb);

    // ── 3. Bank Statement PDF ─────────────────────────────────────────────────
    // التحصيلات: من سندات القبض الفعلية (تاريخ الدفع الحقيقي + مرجع الحوالة)
    // المشتريات: من فواتير الشراء (لا يوجد سند صرف منفصل في النظام)
    // رصيد أول المدة: لا يمكن استرداده من النظام — يبدأ من صفر
    const bankRows: BankRow[] = [];
    let runningBalance = 0;
    const allTxns: Array<{ date: Date; ref: string; method: string; details: string; debit: number; credit: number }> = [];

    const methodLabel = (m: string) =>
      m === "CASH" ? "نقدًا"
      : m === "BANK_TRANSFER" ? "تحويل بنكي"
      : m === "CHECK" ? "شيك"
      : m === "CARD" ? "بطاقة"
      : "أخرى";

    const bankReceiptInvoiceIds = new Set(paymentReceipts.map((r: any) => r.invoiceId));

    // تحصيلات من سندات القبض الفعلية
    for (const rcpt of paymentReceipts) {
      const clientName = rcpt.client?.company?.trim() || rcpt.client?.name || "عميل";
      const ref = rcpt.transactionRef
        ? `${rcpt.invoice?.invoiceNumber ?? ""} / ${rcpt.transactionRef}`
        : (rcpt.invoice?.invoiceNumber ?? rcpt.receiptNumber);
      allTxns.push({
        date: new Date(rcpt.paymentDate),
        ref: String(ref),
        method: methodLabel(rcpt.paymentMethod),
        details: `تحصيل — ${clientName} (${rcpt.receiptNumber})`,
        debit: safeMoney(rcpt.amount),
        credit: 0,
      });
    }

    // تحصيلات من الفواتير المدفوعة التي ليس لها سند قبض (fallback)
    for (const inv of invoices) {
      const paid = safeMoney(inv.amountPaid);
      if (paid <= 0 || bankReceiptInvoiceIds.has(inv.id)) continue;
      const clientName = inv.client?.company?.trim() || inv.client?.name || "عميل";
      allTxns.push({
        date: inv.issueDate,
        ref: String(inv.invoiceNumber),
        method: "غير محدد",
        details: `تحصيل — ${clientName}`,
        debit: paid,
        credit: 0,
      });
    }

    // مدفوعات من فواتير الشراء
    for (const p of purchases) {
      const total = safeMoney(p.total);
      allTxns.push({
        date: p.issueDate,
        ref: String(p.purchaseNumber),
        method: "تحويل بنكي",
        details: `دفع — ${p.supplierName ?? "مورد"}`,
        debit: 0,
        credit: total,
      });
    }
    allTxns.sort((a, b) => a.date.getTime() - b.date.getTime());

    let totalBankDebit = 0;
    let totalBankCredit = 0;
    for (const t of allTxns) {
      totalBankDebit += t.debit;
      totalBankCredit += t.credit;
      runningBalance += t.debit - t.credit;
      bankRows.push({
        date: formatDate(t.date),
        ref: t.ref,
        method: t.method,
        details: t.details,
        debit: t.debit,
        credit: t.credit,
        balance: runningBalance,
      });
    }

    const bankPdfBuffer = await renderToBuffer(
      React.createElement(BankStatementPdf, {
        fromIso: formatDate(start),
        toIso: formatDate(end),
        currency,
        rows: bankRows,
        totals: { debit: totalBankDebit, credit: totalBankCredit, balance: runningBalance },
      }) as Parameters<typeof renderToBuffer>[0],
    );
    // bankPdfBuffer already declared above

    // ── 4. Trial Balance ──────────────────────────────────────────────────────
    const totalSalesSubtotal = invoices.reduce((s, inv) => s + safeMoney(inv.subtotal), 0);
    const totalSalesTax = invoices.reduce((s, inv) => s + safeMoney(inv.taxAmount), 0);
    const totalSalesTotal = invoices.reduce((s, inv) => s + safeMoney(inv.total), 0);
    const totalCollected = invoices.reduce((s, inv) => s + safeMoney(inv.amountPaid), 0);
    const totalOutstanding = Math.max(0, totalSalesTotal - totalCollected);

    const totalPurchasesSubtotal = purchases.reduce((s, p) => s + safeMoney(p.subtotal), 0);
    const totalPurchasesTax = purchases.reduce((s, p) => s + safeMoney(p.taxAmount), 0);
    const totalPurchasesTotal = purchases.reduce((s, p) => s + safeMoney(p.total), 0);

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

    // إضافة صف تنبيه: رصيد أول المدة لا يمكن استرداده تلقائياً من النظام
    const trialBalanceWithNote = [
      {
        "الحساب": "⚠️ تنبيه: رصيد أول المدة",
        "رصيد أول المدة": "غير متاح من النظام",
        "إجمالي الحركة المدينة": "—",
        "إجمالي الحركة الدائنة": "—",
        "رصيد اخر المدة": "—",
        "ملاحظات": "يُرجى إدخال أرصدة أول المدة من السجلات المحاسبية يدوياً",
      },
      ...trialBalanceRows,
    ];

    const tbWb = XLSX.utils.book_new();
    const tbWs = makeSheet(trialBalanceWithNote, [38, 22, 26, 26, 20, 42]);
    XLSX.utils.book_append_sheet(tbWb, tbWs, "ميزان المراجعة");
    const trialBalanceBuf = xlsxBuffer(tbWb);

    // ── 5. Bank Deposits ──────────────────────────────────────────────────────
    const receiptInvoiceIds = new Set(paymentReceipts.map((r: any) => r.invoiceId));

    // صفوف من سندات القبض الفعلية
    const depositsFromReceipts = paymentReceipts.map((rcpt: any) => {
      const clientName = rcpt.client?.company?.trim() || rcpt.client?.name || "";
      return {
        "تاريخ الإيداع": formatDate(new Date(rcpt.paymentDate)),
        "رقم السند": rcpt.receiptNumber,
        "رقم الفاتورة": rcpt.invoice?.invoiceNumber ?? "",
        "المبلغ": fmt(safeMoney(rcpt.amount)),
        "طريقة الدفع": methodLabel(rcpt.paymentMethod),
        "مرجع التحويل": rcpt.transactionRef ?? "",
        "البيان": `تحصيل فاتورة — ${clientName}`,
        "العملة": currency,
      };
    });

    // فواتير مدفوعة ليس لها سند قبض — تُسجَّل بتاريخ الفاتورة (fallback)
    const depositsFromInvoicesFallback = invoices
      .filter((inv: any) => safeMoney(inv.amountPaid) > 0 && !receiptInvoiceIds.has(inv.id))
      .map((inv: any) => {
        const clientName = inv.client?.company?.trim() || inv.client?.name || "";
        return {
          "تاريخ الإيداع": formatDate(inv.issueDate),
          "رقم السند": "⚠️ لا يوجد سند قبض",
          "رقم الفاتورة": inv.invoiceNumber,
          "المبلغ": fmt(safeMoney(inv.amountPaid)),
          "طريقة الدفع": "⚠️ غير محدد",
          "مرجع التحويل": "⚠️ أدخل يدوياً",
          "البيان": `تحصيل فاتورة — ${clientName}`,
          "العملة": currency,
        };
      });

    const depositsRows = [...depositsFromReceipts, ...depositsFromInvoicesFallback]
      .sort((a, b) => a["تاريخ الإيداع"].localeCompare(b["تاريخ الإيداع"]));

    const depositsWb = XLSX.utils.book_new();
    const depositsWs = makeSheet(depositsRows.length > 0 ? depositsRows : [
      {
        "تاريخ الإيداع": "", "رقم السند": "", "رقم الفاتورة": "",
        "المبلغ": "", "طريقة الدفع": "", "مرجع التحويل": "", "البيان": "", "العملة": "",
      },
    ], [14, 18, 16, 12, 14, 20, 40, 10]);
    XLSX.utils.book_append_sheet(depositsWb, depositsWs, "إيداعات بنكية");
    const depositsBuf = xlsxBuffer(depositsWb);

    // ── 6. Inter-Account Transfers ────────────────────────────────────────────
    // ⚠️ لا يمكن استرداد الحوالات البينية من النظام — تُسجَّل يدوياً
    const transfersWb = XLSX.utils.book_new();
    const transfersWs = makeSheet([
      {
        "⚠️ ملاحظة": "هذا الملف لا يمكن توليده تلقائياً من النظام",
        "السبب": "الحوالات البينية بين الحسابات البنكية لا تُسجَّل في منصة الفواتير",
        "الإجراء المطلوب": "يُرجى إدخال بيانات الحوالات يدوياً من كشوف البنك مباشرةً",
        "المبلغ": "",
        "البنك المحول منه": "",
        "البنك المحول إليه": "",
        "تاريخ العملية": "",
        "البيان": "",
      },
    ], [38, 50, 45, 14, 22, 22, 16, 35]);
    XLSX.utils.book_append_sheet(transfersWb, transfersWs, "حوالات بينية");
    const transfersBuf = xlsxBuffer(transfersWb);

    // ── 7. Accounts Receivable ─────────────────────────────────────────────────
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
      "رصيد أول المدة":         "أدخل يدوياً",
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

    // ── Per-file download (report param) ──────────────────────────────────────
    const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    const singleFileMap: Record<string, [Buffer | Uint8Array, string, string]> = {
      "purchases":      [purchasesBuf,    XLSX_MIME,         "مشتريات_محلية_15%.xlsx"],
      "sales":          [salesBuf,        XLSX_MIME,         "مبيعات_محلية_15%.xlsx"],
      "bank-statement": [bankPdfBuffer,   "application/pdf", "كشف_بنكي.pdf"],
      "trial-balance":  [trialBalanceBuf, XLSX_MIME,         "ميزان_المراجعة.xlsx"],
      "deposits":       [depositsBuf,     XLSX_MIME,         "إيداعات_بنكية.xlsx"],
      "transfers":      [transfersBuf,    XLSX_MIME,         "حوالات_بينية.xlsx"],
      "receivables":    [receivablesBuf,  XLSX_MIME,         "ذمم_مدينة.xlsx"],
    };

    if (reportParam && reportParam !== "all") {
      const entry = singleFileMap[reportParam];
      if (entry) {
        const [buf, mime, name] = entry;
        const encodedName = encodeURIComponent(name);
        return new NextResponse(buf as unknown as BodyInit, {
          headers: {
            "Content-Type": mime,
            "Content-Disposition": `attachment; filename="${name}"; filename*=UTF-8''${encodedName}`,
            "Cache-Control": "private, no-cache",
          },
        });
      }
    }

    // ── Full ZIP ──────────────────────────────────────────────────────────────
    const zip = new JSZip();
    zip.file("1_مشتريات_محلية_15%.xlsx", purchasesBuf);
    zip.file("2_مبيعات_محلية_15%.xlsx", salesBuf);
    zip.file("3_كشف_بنكي.pdf", bankPdfBuffer);
    zip.file("4_ميزان_المراجعة.xlsx", trialBalanceBuf);
    zip.file("5_إيداعات_بنكية.xlsx", depositsBuf);
    zip.file("6_حوالات_بينية.xlsx", transfersBuf);
    zip.file("7_ذمم_مدينة.xlsx", receivablesBuf);

    const zipBuffer = await zip.generateAsync({
      type: "nodebuffer",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
    });

    const quarter = `${formatDate(start).slice(0, 7)}_${formatDate(end).slice(0, 7)}`;
    const filename = encodeURIComponent(`متطلبات_الهيئة_ZATCA_${quarter}.zip`);

    return new NextResponse(zipBuffer as unknown as BodyInit, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="zatca-compliance.zip"; filename*=UTF-8''${filename}`,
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
