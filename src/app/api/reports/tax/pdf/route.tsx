import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { renderToBuffer } from "@react-pdf/renderer";
import React from "react";
import { TaxReportPdfTemplate } from "@/backend/pdf/tax-report-template";
import { interCompanyPurchaseInvoiceWhere } from "@/backend/internal-company";
import {
  linkedPurchaseExtraTaxAmount,
} from "@/backend/purchases/linked-sales-invoice-item";
import { getExchangeSettings } from "@/backend/exchange-settings";
import { convertCurrencyAmount } from "@/frontend/currency/exchange-rates";
import { InvoiceStatus } from "@/generated/prisma/enums";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseDateParam(v: string | null): Date | null {
  const s = (v ?? "").trim();
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Avoid NaN from Prisma Decimal / bad data — @react-pdf text layout can crash if Intl emits "nan" glyphs. */
function safeMoney(n: unknown): number {
  if (typeof n === "number") return Number.isFinite(n) ? n : 0;
  if (typeof n === "string") {
    const x = Number(n);
    return Number.isFinite(x) ? x : 0;
  }
  if (n && typeof n === "object") {
    const any = n as { toNumber?: () => number; toString?: () => string; valueOf?: () => unknown };
    if (typeof any.toNumber === "function") {
      const x = any.toNumber();
      return Number.isFinite(x) ? x : 0;
    }
    if (typeof any.valueOf === "function") {
      const v = any.valueOf();
      const x = typeof v === "number" ? v : Number(v);
      if (Number.isFinite(x)) return x;
    }
    if (typeof any.toString === "function") {
      const x = Number(any.toString());
      return Number.isFinite(x) ? x : 0;
    }
  }
  const x = Number(n);
  return Number.isFinite(x) ? x : 0;
}

function invoiceTaxAmount(inv: {
  taxAmount: unknown;
  subtotal?: unknown;
  total?: unknown;
  taxRate?: unknown;
}): number {
  const tax = safeMoney(inv.taxAmount);
  if (tax > 0) return tax;
  const sub = safeMoney(inv.subtotal);
  const rate = safeMoney(inv.taxRate);
  if (sub > 0 && rate > 0) return (sub * rate) / 100;
  const total = safeMoney(inv.total);
  if (total > sub && sub > 0) return total - sub;
  return 0;
}

export async function GET(request: NextRequest) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);
    const sp = request.nextUrl.searchParams;
    const from = parseDateParam(sp.get("from"));
    const to = parseDateParam(sp.get("to"));
    const currency = (sp.get("currency") ?? "").trim().toUpperCase();
    const invoicesScopeRaw = (sp.get("invoices") ?? "ALL").trim().toUpperCase();
    const invoicesScope = invoicesScopeRaw === "PAID_ONLY" ? "PAID_ONLY" : "ALL";
    if (!from || !to) {
      return NextResponse.json({ error: "اختر الفترة (من / إلى)." }, { status: 400 });
    }
    if (!currency) {
      return NextResponse.json({ error: "اختر العملة." }, { status: 400 });
    }
    if (from > to) {
      return NextResponse.json({ error: "تاريخ (إلى) يجب أن يكون بعد (من)." }, { status: 400 });
    }

    const start = new Date(from);
    start.setHours(0, 0, 0, 0);
    const end = new Date(to);
    end.setHours(23, 59, 59, 999);

    const statusWhere =
      invoicesScope === "PAID_ONLY"
        ? { status: InvoiceStatus.PAID }
        : { status: { not: InvoiceStatus.CANCELLED } };

    const interCompanyWhere = interCompanyPurchaseInvoiceWhere(
      currency,
      ownerId,
      { gte: start, lte: end },
      statusWhere,
    );
    const exchange = await getExchangeSettings();

    const [sales, purchases, linkedPurchases, creditNotes, debitNotes, interCompanyPurchases] = await Promise.all([
      prisma.invoice.findMany({
        where: {
          userId: ownerId,
          currency,
          issueDate: { gte: start, lte: end },
          deletedAt: null,
          ...statusWhere,
        },
        select: {
          issueDate: true,
          invoiceNumber: true,
          taxAmount: true,
          client: { select: { name: true } },
        },
        orderBy: { issueDate: "asc" },
      }),
      prisma.purchase.findMany({
        where: { userId: ownerId, currency, issueDate: { gte: start, lte: end }, deletedAt: null, linkedSalesInvoiceId: null },
        select: {
          issueDate: true,
          purchaseNumber: true,
          taxAmount: true,
          supplierName: true,
          entryType: true,
          paymentType: true,
        },
        orderBy: { issueDate: "asc" },
      }),
      prisma.purchase.findMany({
        where: {
          userId: ownerId,
          issueDate: { gte: start, lte: end },
          deletedAt: null,
          linkedSalesInvoiceId: { not: null },
          OR: [
            { currency },
            ...(interCompanyWhere ? [{ linkedSalesInvoice: interCompanyWhere }] : []),
          ],
        },
        select: {
          issueDate: true,
          purchaseNumber: true,
          taxAmount: true,
          currency: true,
          supplierName: true,
          entryType: true,
          linkedSalesInvoiceId: true,
          items: { select: { description: true, total: true, vatApplicable: true } },
          linkedSalesInvoice: {
            select: { taxAmount: true, subtotal: true, total: true, taxRate: true },
          },
        },
        orderBy: { issueDate: "asc" },
      }),
      prisma.creditNote.findMany({
        where: {
          userId: ownerId,
          currency,
          issueDate: { gte: start, lte: end },
          invoice: { deletedAt: null },
        },
        select: {
          issueDate: true,
          creditNoteNumber: true,
          taxAmount: true,
          invoice: { select: { invoiceNumber: true } },
        },
        orderBy: { issueDate: "asc" },
      }),
      prisma.debitNote.findMany({
        where: {
          userId: ownerId,
          currency,
          issueDate: { gte: start, lte: end },
          invoice: { deletedAt: null },
        },
        select: {
          issueDate: true,
          debitNoteNumber: true,
          taxAmount: true,
          invoice: { select: { invoiceNumber: true } },
        },
        orderBy: { issueDate: "asc" },
      }),
      interCompanyWhere
        ? prisma.invoice.findMany({
            where: interCompanyWhere,
            select: {
              id: true,
              issueDate: true,
              invoiceNumber: true,
              taxAmount: true,
              subtotal: true,
              total: true,
              taxRate: true,
              currency: true,
              client: { select: { name: true } },
            },
            orderBy: { issueDate: "asc" },
          })
        : Promise.resolve([]),
    ]);

    const interCompanyInvoiceIds = new Set(
      interCompanyPurchases.map((inv) => inv.id),
    );
    const interCompanyInvoiceIdsWithPurchase = new Set(
      linkedPurchases
        .map((p) => p.linkedSalesInvoiceId)
        .filter((id): id is string => Boolean(id && interCompanyInvoiceIds.has(id))),
    );

    const entries: Array<{ date: Date; ref: string; details: string; debit: number; credit: number }> = [];
    for (const inv of sales) {
      const tax = safeMoney(inv.taxAmount);
      entries.push({
        date: inv.issueDate,
        ref: String(inv.invoiceNumber ?? ""),
        details: `فاتورة بيع لـ ${inv.client?.name ?? "عميل"}`,
        debit: 0,
        credit: Math.max(0, tax),
      });
    }
    for (const p of purchases) {
      const tax = safeMoney(p.taxAmount);
      const entryType = String((p as unknown as { entryType?: string | null }).entryType ?? "DEBIT").toUpperCase();
      const paymentType = String((p as unknown as { paymentType?: string | null }).paymentType ?? "").trim();
      const typeAr =
        paymentType === "CUSTOMS"
          ? "جمارك"
          : paymentType === "SALARIES"
            ? "رواتب"
            : paymentType === "OTHER"
              ? "أخرى"
              : "فاتورة شراء";
      entries.push({
        date: p.issueDate,
        ref: String(p.purchaseNumber ?? ""),
        details: `${typeAr} — ${p.supplierName ?? "—"}`,
        debit: entryType === "CREDIT" ? 0 : Math.max(0, tax),
        credit: entryType === "CREDIT" ? Math.max(0, tax) : 0,
      });
    }
    for (const inv of interCompanyPurchases) {
      if (interCompanyInvoiceIdsWithPurchase.has(inv.id)) continue;
      const taxSource = invoiceTaxAmount(inv);
      const invCur = String(inv.currency ?? "").trim().toUpperCase();
      const taxConverted =
        convertCurrencyAmount(taxSource, invCur, currency, exchange) ?? taxSource;
      entries.push({
        date: inv.issueDate,
        ref: String(inv.invoiceNumber ?? ""),
        details: `فاتورة شراء — ${inv.client?.name ?? "—"}`,
        debit: Math.max(0, safeMoney(taxConverted)),
        credit: 0,
      });
    }
    for (const p of linkedPurchases) {
      const inv = p.linkedSalesInvoice;
      if (!inv) continue;
      const entryType = String((p as unknown as { entryType?: string | null }).entryType ?? "DEBIT").toUpperCase();
      const purchaseCur = String((p as { currency?: string }).currency ?? currency).trim().toUpperCase();

      if (p.linkedSalesInvoiceId && interCompanyInvoiceIds.has(p.linkedSalesInvoiceId)) {
        const tax = safeMoney(p.taxAmount);
        if (tax <= 0) continue;
        const taxConverted = convertCurrencyAmount(tax, purchaseCur, currency, exchange) ?? tax;
        entries.push({
          date: p.issueDate,
          ref: String(p.purchaseNumber ?? ""),
          details: `فاتورة شراء — ${p.supplierName ?? "—"}`,
          debit: entryType === "CREDIT" ? 0 : Math.max(0, safeMoney(taxConverted)),
          credit: entryType === "CREDIT" ? Math.max(0, safeMoney(taxConverted)) : 0,
        });
        continue;
      }

      const invTax = invoiceTaxAmount(inv);
      const extraTax = linkedPurchaseExtraTaxAmount(safeMoney(p.taxAmount), invTax);
      if (extraTax <= 0) continue;
      const extraTaxConverted = convertCurrencyAmount(extraTax, purchaseCur, currency, exchange) ?? extraTax;
      entries.push({
        date: p.issueDate,
        ref: String(p.purchaseNumber ?? ""),
        details: `إضافات شراء — ${p.supplierName ?? "—"}`,
        debit: entryType === "CREDIT" ? 0 : Math.max(0, safeMoney(extraTaxConverted)),
        credit: entryType === "CREDIT" ? Math.max(0, safeMoney(extraTaxConverted)) : 0,
      });
    }
    for (const cn of creditNotes) {
      const tax = safeMoney(cn.taxAmount);
      entries.push({
        date: cn.issueDate,
        ref: String(cn.creditNoteNumber ?? ""),
        details: `إشعار دائن للفاتورة رقم ${cn.invoice?.invoiceNumber ?? "—"}`,
        debit: Math.max(0, tax),
        credit: 0,
      });
    }
    for (const dn of debitNotes) {
      const tax = safeMoney(dn.taxAmount);
      entries.push({
        date: dn.issueDate,
        ref: String(dn.debitNoteNumber ?? ""),
        details: `إشعار مدين للفاتورة رقم ${dn.invoice?.invoiceNumber ?? "—"}`,
        debit: 0,
        credit: Math.max(0, tax),
      });
    }

    entries.sort((a, b) => {
      const d = a.date.getTime() - b.date.getTime();
      if (d !== 0) return d;
      return a.ref.localeCompare(b.ref);
    });

    let running = 0;
    let totalDebit = 0;
    let totalCredit = 0;
    const rows = entries.map((e) => {
      const debit = safeMoney(e.debit);
      const credit = safeMoney(e.credit);
      totalDebit += debit;
      totalCredit += credit;
      running = safeMoney(running + debit - credit);
      return {
        dateIso: e.date.toISOString(),
        ref: e.ref,
        details: e.details,
        debit,
        credit,
        balance: running,
      };
    });

    const payable = Math.max(0, safeMoney(totalCredit - totalDebit));
    const refundable = Math.max(0, safeMoney(totalDebit - totalCredit));

    const buffer = await renderToBuffer(
      <TaxReportPdfTemplate
        currency={currency}
        fromIso={start.toISOString()}
        toIso={end.toISOString()}
        rows={rows}
        totals={{
          debit: safeMoney(totalDebit),
          credit: safeMoney(totalCredit),
          balance: safeMoney(totalDebit - totalCredit),
          payable,
          refundable,
        }}
      />,
    );

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="tax-report-${currency}.pdf"`,
      },
    });
  } catch (e) {
    if (e instanceof Error && e.message === "Unauthorized") {
      return NextResponse.json({ error: "غير مصرّح." }, { status: 401 });
    }
    console.error("[tax report pdf]", e);
    return NextResponse.json({ error: "تعذر إصدار تقرير الضريبة." }, { status: 500 });
  }
}
