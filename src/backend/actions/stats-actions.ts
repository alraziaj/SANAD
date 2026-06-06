"use server";

import { prisma } from "@/backend/prisma";
import { getOwnerUserId } from "@/backend/auth-utils";
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import { normalizeQuoteCurrencyCode } from "@/frontend/constants/quote-currencies";
import { resolveStatsRange } from "@/frontend/stats/dashboard-stats-range";
import { invoiceEntityCurrencyWhere } from "@/backend/internal-company";
import { InvoiceStatus, QuoteStatus } from "@/generated/prisma/enums";
import {
  differenceInCalendarDays,
  eachDayOfInterval,
  eachMonthOfInterval,
  endOfDay,
  endOfMonth,
  format,
  startOfDay,
  startOfMonth,
} from "date-fns";
import { z } from "zod";

const querySchema = z.object({
  preset: z.enum(["day", "week", "month", "year", "custom"]),
  from: z.string().optional(),
  to: z.string().optional(),
  /** "ALL" أو كود عملة مثل SAR/BHD... */
  currency: z.string().optional(),
});

export type DashboardStatsPayload = {
  range: { startIso: string; endIso: string };
  /** عملة العرض الحالية (قد تكون base أو عملة الفلتر) */
  displayCurrency: string;
  /** العملة الأساسية عند عرض "الكل" */
  statsBaseCurrency: string;
  /** فلتر العملة الحالي: "ALL" أو كود عملة */
  currencyFilter: string;
  /** العملات الموجودة ضمن الفواتير في الفترة */
  availableCurrencies: string[];
  /** عملات مفقود لها سعر صرف عند عرض "ALL" */
  missingRates: string[];
  /** طلبات الموقع (كل الحالات) ضمن الفترة */
  websiteOrdersCount: number;
  /** عملاء جدد بتاريخ الإنشاء ضمن الفترة */
  newClientsCount: number;
  /** إجمالي العملاء في النظام (لقطة) */
  totalClientsCount: number;
  /** مركبات المستخدم (لقطة) */
  vehiclesCount: number;
  /** عدد الدول المعتمدة في الإعدادات */
  operatingCountriesCount: number;
  /** دول ظهرت في مسارات الفواتير/عروض الأسعار ضمن الفترة (مميزة) */
  activeRouteCountriesCount: number;
  /** فواتير (غير مؤرشفة) صادرة ضمن الفترة — issueDate */
  invoicesCount: number;
  /** إجمالي ومدفوع حسب فلتر العملة/التحويل */
  invoiceTotal: number;
  invoicePaid: number;
  paymentProgressPercent: number;
  /** عروض أسعار منشأة ضمن الفترة — createdAt */
  quotesTotalInPeriod: number;
  quotesDraft: number;
  quotesSent: number;
  quotesPending: number;
  quotesAccepted: number;
  quotesRejected: number;
  quotesConverted: number;
  quotesExpired: number;
  shipmentsCount: number;
  tripsCount: number;
  storesCount: number;
  chartQuotesByStatus: { status: string; label: string; value: number; fill: string }[];
  chartRevenueTrend: { key: string; label: string; total: number; paid: number }[];
};

const QUOTE_CHART_COLORS: Record<string, string> = {
  [QuoteStatus.DRAFT]: "#94a3b8",
  [QuoteStatus.SENT]: "#38bdf8",
  [QuoteStatus.ACCEPTED]: "#22c55e",
  [QuoteStatus.REJECTED]: "#ef4444",
  [QuoteStatus.EXPIRED]: "#f97316",
  [QuoteStatus.CONVERTED]: "#0058ab",
};

const QUOTE_LABEL_AR: Record<string, string> = {
  [QuoteStatus.DRAFT]: "مسودة",
  [QuoteStatus.SENT]: "مرسل",
  [QuoteStatus.ACCEPTED]: "مقبول",
  [QuoteStatus.REJECTED]: "مرفوض",
  [QuoteStatus.EXPIRED]: "منتهي",
  [QuoteStatus.CONVERTED]: "محوّل لفاتورة",
};

function buildRevenueTrend(
  start: Date,
  end: Date,
  rows: { issueDate: Date; total: number; amountPaid: number }[],
): { key: string; label: string; total: number; paid: number }[] {
  const span = differenceInCalendarDays(end, start) + 1;
  const monthly = span > 62;

  if (monthly) {
    const months = eachMonthOfInterval({ start, end });
    return months.map((m) => {
      const ms = startOfMonth(m);
      const me = endOfMonth(m);
      let total = 0;
      let paid = 0;
      for (const r of rows) {
        const d = r.issueDate;
        if (d >= start && d <= end && d >= ms && d <= me) {
          total += r.total;
          paid += r.amountPaid;
        }
      }
      return {
        key: format(m, "yyyy-MM"),
        label: format(m, "MMM yy"),
        total,
        paid,
      };
    });
  }

  const days = eachDayOfInterval({ start, end });
  return days.map((d) => {
    const ds = startOfDay(d);
    const de = endOfDay(d);
    let total = 0;
    let paid = 0;
    for (const r of rows) {
      if (r.issueDate >= ds && r.issueDate <= de) {
        total += r.total;
        paid += r.amountPaid;
      }
    }
    return {
      key: format(d, "yyyy-MM-dd"),
      label: format(d, "d MMM"),
      total,
      paid,
    };
  });
}

export async function getDashboardStats(raw: unknown) {
  const userId = await getOwnerUserId();
  const parsed = querySchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false as const, error: "بيانات الفترة غير صالحة." };
  }

  const { preset, from, to, currency } = parsed.data;
  const range = resolveStatsRange(preset, new Date(), from, to);
  if ("error" in range) {
    return { success: false as const, error: range.error };
  }

  const { start, end } = range;

  const dateWhere = { gte: start, lte: end };

  const settings = await prisma.companySettings.findFirst();
  const statsBaseRaw = (settings as unknown as { statsBaseCurrency?: unknown } | null)?.statsBaseCurrency;
  const statsBaseCurrency = normalizeQuoteCurrencyCode(
    typeof statsBaseRaw === "string" ? statsBaseRaw : settings?.defaultCurrency,
  );
  const currencyRates =
    ((settings as unknown as { currencyRates?: unknown })?.currencyRates as Record<string, unknown> | undefined) ?? {};
  const operatingCountries = parseOperatingCountries(settings?.operatingCountries);
  const currencyFilter = normalizeQuoteCurrencyCode(currency) || "ALL";
  const entityCurrencyWhere = invoiceEntityCurrencyWhere(currencyFilter);

  const invoiceBaseWhere = {
    userId,
    issueDate: dateWhere,
    status: { not: InvoiceStatus.CANCELLED },
    deletedAt: null,
    ...(entityCurrencyWhere ?? (currencyFilter !== "ALL" ? { currency: currencyFilter } : {})),
  };

  const [
    websiteOrdersCount,
    newClientsCount,
    totalClientsCount,
    vehiclesCount,
    storesCount,
    quoteGroups,
    invoicesForAgg,
    invoicesForTrend,
    invoiceCurrencyGroups,
    shipmentsCount,
    tripsCount,
    quoteRoutes,
    invoiceRoutes,
  ] = await Promise.all([
    typeof prisma.websiteOrderRequest?.count === "function"
      ? prisma.websiteOrderRequest.count({ where: { createdAt: dateWhere } })
      : Promise.resolve(0),
    prisma.client.count({ where: { createdAt: dateWhere } }),
    prisma.client.count(),
    prisma.vehicle.count({ where: { userId } }),
    prisma.store.count({ where: { userId } }),
    prisma.quote.groupBy({
      by: ["status"],
      where: { userId, createdAt: dateWhere, deletedAt: null },
      _count: { id: true },
    }),
    prisma.invoice.findMany({
      where: invoiceBaseWhere,
      select: { currency: true, total: true, amountPaid: true },
    }),
    prisma.invoice.findMany({
      where: invoiceBaseWhere,
      select: { issueDate: true, currency: true, total: true, amountPaid: true },
    }),
    prisma.invoice.groupBy({
      by: ["currency"],
      where: invoiceBaseWhere,
      _count: { id: true },
    }),
    prisma.shipment.count({ where: { userId, createdAt: dateWhere } }),
    prisma.shipmentTrip.count({
      where: { userId, tripDate: dateWhere },
    }),
    prisma.quote.findMany({
      where: { userId, createdAt: dateWhere, deletedAt: null },
      select: { fromCountry: true, toCountry: true },
    }),
    prisma.invoice.findMany({
      where: invoiceBaseWhere,
      select: { fromCountry: true, toCountry: true },
    }),
  ]);

  const quoteMap = new Map<string, number>();
  for (const g of quoteGroups) {
    quoteMap.set(g.status, g._count.id);
  }

  const quotesDraft = quoteMap.get(QuoteStatus.DRAFT) ?? 0;
  const quotesSent = quoteMap.get(QuoteStatus.SENT) ?? 0;
  const quotesAccepted = quoteMap.get(QuoteStatus.ACCEPTED) ?? 0;
  const quotesRejected = quoteMap.get(QuoteStatus.REJECTED) ?? 0;
  const quotesConverted = quoteMap.get(QuoteStatus.CONVERTED) ?? 0;
  const quotesExpired = quoteMap.get(QuoteStatus.EXPIRED) ?? 0;
  const quotesPending = quotesDraft + quotesSent;
  const quotesTotalInPeriod = quoteGroups.reduce((a, g) => a + g._count.id, 0);

  const availableCurrencies = invoiceCurrencyGroups
    .map((g) => normalizeQuoteCurrencyCode(g.currency))
    .filter(Boolean)
    .sort();

  function rateToBase(code: string): number | null {
    if (!code) return null;
    if (code === statsBaseCurrency) return 1;
    const raw = currencyRates[code];
    const n = typeof raw === "number" ? raw : typeof raw === "string" ? parseFloat(raw) : parseFloat(String(raw));
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  const missingRatesSet = new Set<string>();
  function convertMaybe(amount: number, code: string): number {
    if (currencyFilter !== "ALL") return amount; // display in that currency
    const r = rateToBase(code);
    if (r == null) {
      if (code && code !== statsBaseCurrency) missingRatesSet.add(code);
      return 0;
    }
    return amount * r;
  }

  let invoiceTotal = 0;
  let invoicePaid = 0;
  for (const inv of invoicesForAgg) {
    const code = normalizeQuoteCurrencyCode(inv.currency);
    invoiceTotal += convertMaybe(inv.total ?? 0, code);
    invoicePaid += convertMaybe(inv.amountPaid ?? 0, code);
  }
  const invoicesCount = invoicesForAgg.length;
  const paymentProgressPercent =
    invoiceTotal > 0
      ? Math.min(100, Math.round((invoicePaid / invoiceTotal) * 1000) / 10)
      : 0;

  const chartQuotesByStatus = (
    [
      QuoteStatus.DRAFT,
      QuoteStatus.SENT,
      QuoteStatus.ACCEPTED,
      QuoteStatus.REJECTED,
      QuoteStatus.EXPIRED,
      QuoteStatus.CONVERTED,
    ] as const
  )
    .map((status) => ({
      status,
      label: QUOTE_LABEL_AR[status] ?? status,
      value: quoteMap.get(status) ?? 0,
      fill: QUOTE_CHART_COLORS[status] ?? "#64748b",
    }))
    .filter((x) => x.value > 0);

  const chartRevenueTrend = buildRevenueTrend(
    start,
    end,
    invoicesForTrend.map((r) => {
      const code = normalizeQuoteCurrencyCode(r.currency);
      return {
        issueDate: r.issueDate,
        total: convertMaybe(r.total ?? 0, code),
        amountPaid: convertMaybe(r.amountPaid ?? 0, code),
      };
    }),
  );

  const routeCountrySet = new Set<string>();
  for (const r of quoteRoutes) {
    const a = r.fromCountry?.trim();
    const b = r.toCountry?.trim();
    if (a) routeCountrySet.add(a);
    if (b) routeCountrySet.add(b);
  }
  for (const r of invoiceRoutes) {
    const a = r.fromCountry?.trim();
    const b = r.toCountry?.trim();
    if (a) routeCountrySet.add(a);
    if (b) routeCountrySet.add(b);
  }
  const activeRouteCountriesCount = routeCountrySet.size;

  const data: DashboardStatsPayload = {
    range: { startIso: start.toISOString(), endIso: end.toISOString() },
    displayCurrency: currencyFilter === "ALL" ? statsBaseCurrency : currencyFilter,
    statsBaseCurrency,
    currencyFilter,
    availableCurrencies,
    missingRates: [...missingRatesSet].sort(),
    websiteOrdersCount,
    newClientsCount,
    totalClientsCount,
    vehiclesCount,
    operatingCountriesCount: operatingCountries.length,
    activeRouteCountriesCount,
    invoicesCount,
    invoiceTotal,
    invoicePaid,
    paymentProgressPercent,
    quotesTotalInPeriod,
    quotesDraft,
    quotesSent,
    quotesPending,
    quotesAccepted,
    quotesRejected,
    quotesConverted,
    quotesExpired,
    shipmentsCount,
    tripsCount,
    storesCount,
    chartQuotesByStatus,
    chartRevenueTrend,
  };

  return { success: true as const, data };
}
