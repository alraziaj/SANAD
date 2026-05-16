"use server";

import { prisma } from "@/backend/prisma";
import { getOwnerUserId } from "@/backend/auth-utils";
import { normalizeQuoteCurrencyCode } from "@/frontend/constants/quote-currencies";
import { resolveStatsRange } from "@/frontend/stats/dashboard-stats-range";
import type { StatsPeriodPreset } from "@/frontend/stats/dashboard-stats-range";
import { InvoiceStatus, QuoteStatus } from "@/generated/prisma/enums";
import { format } from "date-fns";
import { z } from "zod";
import * as XLSX from "xlsx";

const exportSchema = z.object({
  currency: z.string(),
  docType: z.enum(["ALL", "STANDARD", "STORAGE", "SHIPPING"]).default("ALL"),
  clientMode: z.enum(["all", "one"]),
  clientId: z.string().optional(),
  periodMode: z.enum(["all", "range"]),
  preset: z.enum(["day", "week", "month", "year", "custom"]),
  from: z.string().optional(),
  to: z.string().optional(),
});

const INVOICE_STATUS_AR: Record<InvoiceStatus, string> = {
  [InvoiceStatus.DRAFT]: "مسودة",
  [InvoiceStatus.SENT]: "مرسلة",
  [InvoiceStatus.VIEWED]: "تمت المشاهدة",
  [InvoiceStatus.PAID]: "مدفوعة",
  [InvoiceStatus.PARTIALLY_PAID]: "مدفوعة جزئياً",
  [InvoiceStatus.OVERDUE]: "متأخرة",
  [InvoiceStatus.CANCELLED]: "ملغاة",
};

const QUOTE_STATUS_AR: Record<QuoteStatus, string> = {
  [QuoteStatus.DRAFT]: "مسودة",
  [QuoteStatus.SENT]: "مرسل",
  [QuoteStatus.ACCEPTED]: "مقبول",
  [QuoteStatus.REJECTED]: "مرفوض",
  [QuoteStatus.EXPIRED]: "منتهي",
  [QuoteStatus.CONVERTED]: "محوّل لفاتورة",
};

export async function exportStatsReportExcel(raw: unknown) {
  const userId = await getOwnerUserId();
  const parsed = exportSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false as const, error: "بيانات التصدير غير صالحة." };
  }

  const { currency, docType, clientMode, clientId, periodMode, preset, from, to } = parsed.data;

  if (clientMode === "one") {
    const id = clientId?.trim();
    if (!id) {
      return { success: false as const, error: "اختر العميل." };
    }
    const c = await prisma.client.findUnique({ where: { id } });
    if (!c) {
      return { success: false as const, error: "العميل غير موجود." };
    }
  }

  const curRaw = (currency ?? "").trim().toUpperCase();
  const currencyNorm = curRaw === "ALL" ? "ALL" : normalizeQuoteCurrencyCode(currency);

  let rangeLabel = "كل المعاملات (بدون تقييد بالتاريخ)";
  let dateWhereInvoice: { gte: Date; lte: Date } | undefined;
  let dateWhereQuote: { gte: Date; lte: Date } | undefined;

  if (periodMode === "range") {
    if (preset === "custom") {
      if (!from?.trim() || !to?.trim()) {
        return { success: false as const, error: "حدّد تاريخ البداية والنهاية." };
      }
    }
    const range = resolveStatsRange(preset as StatsPeriodPreset, new Date(), from, to);
    if ("error" in range) {
      return { success: false as const, error: range.error };
    }
    dateWhereInvoice = { gte: range.start, lte: range.end };
    dateWhereQuote = { gte: range.start, lte: range.end };
    rangeLabel = `${format(range.start, "yyyy-MM-dd")} – ${format(range.end, "yyyy-MM-dd")}`;
  }

  const invoiceWhere = {
    userId,
    status: { not: InvoiceStatus.CANCELLED },
    deletedAt: null,
    ...(dateWhereInvoice ? { issueDate: dateWhereInvoice } : {}),
    ...(currencyNorm !== "ALL" ? { currency: currencyNorm } : {}),
    ...(clientMode === "one" && clientId?.trim() ? { clientId: clientId.trim() } : {}),
    ...(docType !== "ALL" ? { docType } : {}),
  };

  const quoteWhere = {
    userId,
    deletedAt: null,
    ...(dateWhereQuote ? { createdAt: dateWhereQuote } : {}),
    ...(currencyNorm !== "ALL" ? { currency: currencyNorm } : {}),
    ...(clientMode === "one" && clientId?.trim() ? { clientId: clientId.trim() } : {}),
  };

  const [invoices, quotes, settings] = await Promise.all([
    prisma.invoice.findMany({
      where: invoiceWhere,
      orderBy: { issueDate: "desc" },
      include: {
        client: { select: { name: true, company: true } },
      },
    }),
    prisma.quote.findMany({
      where: quoteWhere,
      orderBy: { createdAt: "desc" },
      include: {
        client: { select: { name: true, company: true } },
      },
    }),
    prisma.companySettings.findFirst(),
  ]);

  const baseCurrency =
    normalizeQuoteCurrencyCode(
      (settings as unknown as { statsBaseCurrency?: string } | null)?.statsBaseCurrency ??
        settings?.defaultCurrency,
    ) || "SAR";

  const currencyNote =
    currencyNorm === "ALL"
      ? `كل العملات (العمود «العملة» يوضح عملة كل سطر؛ العملة المرجعية في لوحة الإحصائيات: ${baseCurrency})`
      : `العملة: ${currencyNorm}`;

  const clientNote = clientMode === "all" ? "جميع العملاء" : `عميل محدد`;

  const docTypeNoteMap: Record<string, string> = {
    ALL: "جميع الأنواع",
    STANDARD: "فاتورة عادية",
    STORAGE: "فاتورة تخزين",
    SHIPPING: "فاتورة شحن",
  };
  const docTypeNote = docTypeNoteMap[docType] ?? docType;

  const metaRows = [
    ["تقرير لوحة الإحصائيات"],
    ["الفترة", rangeLabel],
    ["العملاء", clientNote],
    ["العملة", currencyNote],
    ["نوع الفاتورة", docTypeNote],
    ["تاريخ التصدير", format(new Date(), "yyyy-MM-dd HH:mm")],
    [],
  ];

  const DOC_TYPE_AR: Record<string, string> = {
    STANDARD: "فاتورة عادية",
    STORAGE: "فاتورة تخزين",
    SHIPPING: "فاتورة شحن",
  };

  const invoiceRows = invoices.map((inv) => {
    const remaining = (inv.total ?? 0) - (inv.amountPaid ?? 0);
    const docTypeRaw = (inv as unknown as { docType?: string }).docType ?? "STANDARD";
    const docTypeAr = DOC_TYPE_AR[docTypeRaw] ?? docTypeRaw;
    const scope = inv.isInternational ? "دولية" : "محلية";
    return {
      "رقم الفاتورة": inv.invoiceNumber,
      "نوع الفاتورة": `${docTypeAr} — ${scope}`,
      "تاريخ الإصدار": format(inv.issueDate, "yyyy-MM-dd"),
      "العميل": inv.client.name,
      "الشركة": inv.client.company?.trim() ?? "",
      العملة: inv.currency,
      الإجمالي: inv.total,
      المدفوع: inv.amountPaid,
      المتبقي: remaining,
      الحالة: INVOICE_STATUS_AR[inv.status] ?? inv.status,
      "من (دولة)": inv.fromCountry?.trim() ?? "",
      "إلى (دولة)": inv.toCountry?.trim() ?? "",
    };
  });

  const quoteRows = quotes.map((q) => ({
    "رقم العرض": q.quoteNumber,
    "تاريخ الإنشاء": format(q.createdAt, "yyyy-MM-dd"),
    "صالح حتى": format(q.validUntil, "yyyy-MM-dd"),
    "العميل": q.client.name,
    "الشركة": q.client.company?.trim() ?? "",
    العملة: q.currency,
    الإجمالي: q.total,
    الحالة: QUOTE_STATUS_AR[q.status] ?? q.status,
    دولي: q.isInternational ? "نعم" : "لا",
  }));

  const wb = XLSX.utils.book_new();

  const wsMeta = XLSX.utils.aoa_to_sheet(metaRows);
  XLSX.utils.book_append_sheet(wb, wsMeta, "معلومات");

  if (invoiceRows.length > 0) {
    const wsInv = XLSX.utils.json_to_sheet(invoiceRows);
    XLSX.utils.book_append_sheet(wb, wsInv, "الفواتير");
  } else {
    const wsInv = XLSX.utils.aoa_to_sheet([["لا توجد فواتير مطابقة للفلاتر."]]);
    XLSX.utils.book_append_sheet(wb, wsInv, "الفواتير");
  }

  if (quoteRows.length > 0) {
    const wsQ = XLSX.utils.json_to_sheet(quoteRows);
    XLSX.utils.book_append_sheet(wb, wsQ, "عروض الأسعار");
  } else {
    const wsQ = XLSX.utils.aoa_to_sheet([["لا توجد عروض أسعار مطابقة للفلاتر."]]);
    XLSX.utils.book_append_sheet(wb, wsQ, "عروض الأسعار");
  }

  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  const base64 = Buffer.from(buf).toString("base64");
  const filename = `dashboard-report-${format(new Date(), "yyyyMMdd-HHmmss")}.xlsx`;

  return {
    success: true as const,
    filename,
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    base64,
  };
}
