import { prisma } from "@/backend/prisma";
import { interCompanyPurchaseInvoiceWhere } from "@/backend/internal-company";
import {
  getInternalCompanyClientIds,
  purchaseBelongsToReportCurrency,
  reportCurrencyToPurchaseTag,
} from "@/backend/purchases/cost-center";
import { getExchangeSettings } from "@/backend/exchange-settings";
import { convertCurrencyAmount } from "@/frontend/currency/exchange-rates";
import { InvoiceStatus } from "@/generated/prisma/enums";

export type TaxReportRow = {
  dateIso: string;
  ref: string;
  details: string;
  debit: number;
  credit: number;
  balance: number;
};

export type TaxReportTotals = {
  debit: number;
  credit: number;
  balance: number;
  payable: number;
  refundable: number;
};

export type TaxReportPayload = {
  currency: string;
  fromIso: string;
  toIso: string;
  rows: TaxReportRow[];
  totals: TaxReportTotals;
};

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

export type BuildTaxReportInput = {
  ownerId: string;
  from: Date;
  to: Date;
  currency: string;
  invoicesScope: "ALL" | "PAID_ONLY";
};

export async function buildTaxReport(input: BuildTaxReportInput): Promise<TaxReportPayload> {
  const { ownerId, from, to, invoicesScope } = input;
  const currency = input.currency.trim().toUpperCase();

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

  const reportTag = reportCurrencyToPurchaseTag(currency);
  const purchaseTagPrefix = `PUR-${reportTag}-`;

  const [exchange, internalIds, sales, purchasesRaw, linkedPurchasesRaw, creditNotes, debitNotes, interCompanyPurchases] =
    await Promise.all([
      getExchangeSettings(),
      getInternalCompanyClientIds(),
      prisma.invoice.findMany({
        where: {
          userId: ownerId,
          currency,
          issueDate: { gte: start, lte: end },
          deletedAt: null,
          ...statusWhere,
        },
        select: {
          id: true,
          issueDate: true,
          invoiceNumber: true,
          taxAmount: true,
          client: { select: { name: true } },
        },
        orderBy: { issueDate: "asc" },
      }),
      prisma.purchase.findMany({
        where: {
          userId: ownerId,
          issueDate: { gte: start, lte: end },
          deletedAt: null,
          linkedSalesInvoiceId: null,
          OR: [
            { purchaseNumber: { startsWith: purchaseTagPrefix } },
            {
              AND: [
                { NOT: { purchaseNumber: { startsWith: "PUR-" } } },
                { currency },
              ],
            },
          ],
        },
        select: {
          issueDate: true,
          purchaseNumber: true,
          taxAmount: true,
          currency: true,
          supplierName: true,
          entryType: true,
          paymentType: true,
          clientId: true,
          client: { select: { id: true, linkedInternalCompany: true } },
        },
        orderBy: { issueDate: "asc" },
      }),
      prisma.purchase.findMany({
        where: {
          userId: ownerId,
          issueDate: { gte: start, lte: end },
          deletedAt: null,
          linkedSalesInvoiceId: { not: null },
        },
        select: {
          issueDate: true,
          purchaseNumber: true,
          taxAmount: true,
          currency: true,
          supplierName: true,
          entryType: true,
          paymentType: true,
          clientId: true,
          linkedSalesInvoiceId: true,
          client: { select: { id: true, linkedInternalCompany: true } },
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

  const purchases = purchasesRaw.filter((p) =>
    purchaseBelongsToReportCurrency(p, currency, internalIds),
  );
  const linkedPurchases = linkedPurchasesRaw.filter((p) =>
    purchaseBelongsToReportCurrency(p, currency, internalIds),
  );

  const interCompanyInvoiceIds = new Set(interCompanyPurchases.map((inv) => inv.id));
  const interCompanyInvoiceIdsWithPurchase = new Set(
    linkedPurchases
      .map((p) => p.linkedSalesInvoiceId)
      .filter((id): id is string => Boolean(id && interCompanyInvoiceIds.has(id))),
  );

  const salesInvoiceIdsWithLinkedPurchase = new Set(
    linkedPurchases
      .map((p) => p.linkedSalesInvoiceId)
      .filter((id): id is string => Boolean(id)),
  );

  const entries: Array<{ date: Date; ref: string; details: string; debit: number; credit: number }> = [];

  for (const inv of sales) {
    if (salesInvoiceIdsWithLinkedPurchase.has(inv.id)) continue;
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
    const purchaseCur = String(p.currency ?? currency).trim().toUpperCase();
    const taxConverted = convertCurrencyAmount(tax, purchaseCur, currency, exchange) ?? tax;
    const entryType = String(p.entryType ?? "DEBIT").toUpperCase();
    const paymentType = String(p.paymentType ?? "").trim();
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
      debit: entryType === "CREDIT" ? 0 : Math.max(0, safeMoney(taxConverted)),
      credit: entryType === "CREDIT" ? Math.max(0, safeMoney(taxConverted)) : 0,
    });
  }

  for (const inv of interCompanyPurchases) {
    if (interCompanyInvoiceIdsWithPurchase.has(inv.id)) continue;
    const taxSource = invoiceTaxAmount(inv);
    const invCur = String(inv.currency ?? "").trim().toUpperCase();
    const taxConverted = convertCurrencyAmount(taxSource, invCur, currency, exchange) ?? taxSource;
    entries.push({
      date: inv.issueDate,
      ref: String(inv.invoiceNumber ?? ""),
      details: `فاتورة شراء — ${inv.client?.name ?? "—"}`,
      debit: Math.max(0, safeMoney(taxConverted)),
      credit: 0,
    });
  }

  for (const p of linkedPurchases) {
    const entryType = String(p.entryType ?? "DEBIT").toUpperCase();
    const purchaseCur = String(p.currency ?? currency).trim().toUpperCase();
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

  return {
    currency,
    fromIso: start.toISOString(),
    toIso: end.toISOString(),
    rows,
    totals: {
      debit: safeMoney(totalDebit),
      credit: safeMoney(totalCredit),
      balance: safeMoney(totalDebit - totalCredit),
      payable,
      refundable,
    },
  };
}
