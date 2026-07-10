"use server";

import { prisma } from "@/backend/prisma";
import { invoiceSchema } from "@/frontend/validations/invoice";
import {
  assignInvoiceTripSchema,
  updateInvoiceLogisticsRouteSchema,
} from "@/frontend/validations/shipment-trip";
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { canEditConfirmedInvoiceBody } from "@/backend/confirmed-invoice-edit-privilege";
import { generateNumber } from "./numbering";
import {
  removeInterCompanyPurchaseForInvoice,
  syncInterCompanyPurchaseForInvoice,
} from "@/backend/purchases/inter-company-purchase-sync";
import { isUniqueConstraintError } from "@/backend/prisma-errors";
import { InvoiceStatus, ShipmentTripStatus } from "@/generated/prisma";
import { isSarCurrency } from "@/frontend/sar-zatca-route";
import {
  isInvoiceFullyPaid,
  invoiceStatusAfterPayment,
  needsFinalInvoiceNumber,
  shouldIssueFinalInvoiceNumber,
  withFinalInvoiceNumber,
} from "@/backend/invoice-issue";
import {
  listPaidDraftInvoicesForUpgrade,
  upgradePaidDraftInvoices,
  type InvoiceIssueMeta,
} from "@/backend/invoice-draft-upgrade";
import {
  listInvoiceTagMismatchesForUpgrade,
  summarizeInvoiceTagMismatches,
  upgradeInvoiceTagMismatches,
} from "@/backend/invoice-tag-mismatch-upgrade";

const INVOICE_NUMBER_ALLOCATION_ATTEMPTS = 6;

async function resolveInvoiceStoreId(
  userId: string,
  raw: string | undefined,
): Promise<{ ok: true; storeId: string | null } | { ok: false; error: string }> {
  const id = (raw ?? "").trim();
  if (!id) return { ok: true, storeId: null };
  const st = await prisma.store.findFirst({ where: { id, userId } });
  if (!st) {
    return { ok: false, error: "المستودع المحدد غير موجود أو لا يخص حسابك." };
  }
  return { ok: true, storeId: st.id };
}

export async function checkOverdueInvoices() {
  const now = new Date();
  await prisma.invoice.updateMany({
    where: {
      deletedAt: null,
      dueDate: { lt: now },
      status: { in: [InvoiceStatus.SENT, InvoiceStatus.VIEWED, InvoiceStatus.PARTIALLY_PAID] },
    },
    data: { status: InvoiceStatus.OVERDUE },
  });
}

export async function getInvoices(params?: {
  status?: InvoiceStatus;
  clientId?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
  /** Only invoices created via «تحويل عرض سعر إلى فاتورة» (linked quote). */
  quoteConversionOnly?: boolean;
  /** Only invoices added manually (no linked quotation). */
  standaloneOnly?: boolean;
}) {
  const ownerId = await getOwnerUserId();
  await checkOverdueInvoices();

  const page = params?.page || 1;
  const limit = params?.limit || 10;
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = { userId: ownerId, deletedAt: null };
  if (params?.status) where.status = params.status;
  if (params?.clientId) where.clientId = params.clientId;
  if (params?.from || params?.to) {
    where.issueDate = {
      ...(params?.from ? { gte: new Date(params.from) } : {}),
      ...(params?.to ? { lte: new Date(params.to) } : {}),
    };
  }
  if (params?.quoteConversionOnly) {
    where.convertedFromQuote = { isNot: null };
  } else if (params?.standaloneOnly) {
    where.convertedFromQuote = null;
  }

  const [invoices, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      include: {
        client: true,
        items: true,
        installments: { orderBy: { sortOrder: "asc" } },
        convertedFromQuote: { select: { id: true, quoteNumber: true } },
        creditNotes: { select: { creditNoteNumber: true }, orderBy: { createdAt: "asc" } },
        debitNotes: { select: { debitNoteNumber: true }, orderBy: { createdAt: "asc" } },
        _count: { select: { attachments: true } },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.invoice.count({ where }),
  ]);

  return {
    success: true as const,
    data: {
      data: invoices,
      total,
      pages: Math.ceil(total / limit),
      page,
    },
  };
}

export async function getDeletedInvoices(params?: { limit?: number }) {
  const ownerId = await getOwnerUserId();
  const limit = params?.limit ?? 200;
  const rows = await prisma.invoice.findMany({
    where: { userId: ownerId, deletedAt: { not: null } },
    include: { client: true, _count: { select: { attachments: true } } },
    orderBy: { deletedAt: "desc" },
    take: limit,
  });
  return { success: true as const, data: rows };
}

export async function restoreInvoiceFromTrash(id: string) {
  const ownerId = await getOwnerUserId();
  const row = await prisma.invoice.findFirst({ where: { id, userId: ownerId } });
  if (!row) return { success: false as const, error: "الفاتورة غير موجودة." };
  if (!row.deletedAt) return { success: true as const };

  const numberType = row.status === InvoiceStatus.DRAFT ? ("draftInvoice" as const) : ("invoice" as const);
  const newInvoiceNumber = await generateNumber(numberType, {
    currency: row.currency,
    fillGaps: false,
  });

  await prisma.invoice.update({
    where: { id },
    data: { deletedAt: null, invoiceNumber: newInvoiceNumber },
  });
  await syncInterCompanyPurchaseForInvoice(id);
  return { success: true as const, data: { invoiceNumber: newInvoiceNumber } };
}

/** فواتير مع رحلة مرتبطة (صفحة الشحنات / اللوجستيات). */
export async function getInvoicesWithTripForLogistics(params?: { limit?: number }) {
  const ownerId = await getOwnerUserId();
  await checkOverdueInvoices();

  const limit = params?.limit ?? 80;
  const invoices = await prisma.invoice.findMany({
    where: { userId: ownerId, deletedAt: null },
    include: {
      client: true,
      trip: { include: { vehicle: true } },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return { success: true as const, data: invoices };
}

/** مطابقة مسار الفاتورة مع الرحلة: دولة المنطلق والوجهة فقط (المدن لا تُستخدم في الفلترة). */
function tripRouteMatchesInvoice(
  trip: { fromCountry: string; toCountry: string },
  inv: { fromCountry: string; toCountry: string },
): boolean {
  return trip.fromCountry === inv.fromCountry && trip.toCountry === inv.toCountry;
}

export async function assignInvoiceToTrip(data: unknown) {
  const ownerId = await getOwnerUserId();

  const parsed = assignInvoiceTripSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const { invoiceId, tripId } = parsed.data;

  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, userId: ownerId },
  });
  if (!invoice) {
    return { success: false as const, error: "الفاتورة غير موجودة." };
  }

  if (!invoice.fromCountry.trim() || !invoice.toCountry.trim()) {
    return {
      success: false as const,
      error: "أكمل مسار الفاتورة (من الدولة / إلى الدولة) قبل تعيين رحلة.",
    };
  }

  if (invoice.tripId) {
    const currentTrip = await prisma.shipmentTrip.findFirst({
      where: { id: invoice.tripId, userId: ownerId },
    });
    if (currentTrip?.status === ShipmentTripStatus.ARRIVED) {
      return {
        success: false as const,
        error: "لا يمكن تغيير تعيين الرحلة: الشحنة وصلت ضمن هذه الرحلة.",
      };
    }
  }

  if (tripId === null) {
    await prisma.invoice.update({
      where: { id: invoiceId },
      data: { tripId: null },
    });
    return { success: true as const };
  }

  const trip = await prisma.shipmentTrip.findFirst({
    where: { id: tripId, userId: ownerId },
  });
  if (!trip) {
    return { success: false as const, error: "الرحلة غير موجودة." };
  }

  if (!tripRouteMatchesInvoice(trip, invoice)) {
    return {
      success: false as const,
      error: "هذه الرحلة لا تطابق مسار الفاتورة (دولة المنطلق والوجهة).",
    };
  }

  if (trip.status !== ShipmentTripStatus.SCHEDULED && trip.status !== ShipmentTripStatus.POSTPONED) {
    return {
      success: false as const,
      error: "لا يمكن تعيين فاتورة إلا لرحلة مجدولة أو مؤجلة.",
    };
  }

  await prisma.invoice.update({
    where: { id: invoiceId },
    data: { tripId },
  });

  return { success: true as const };
}

/** تحديث مسار الشحن (من/إلى) من لوحة الشحنات — يعمل مع الفواتير المرسلة أيضاً. */
export async function updateInvoiceLogisticsRoute(data: unknown) {
  const ownerId = await getOwnerUserId();

  const parsed = updateInvoiceLogisticsRouteSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const { invoiceId, fromCountry, fromCity, toCountry, toCity } = parsed.data;

  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, userId: ownerId },
    include: { trip: true },
  });
  if (!invoice) {
    return { success: false as const, error: "الفاتورة غير موجودة." };
  }

  if (invoice.trip?.status === ShipmentTripStatus.ARRIVED) {
    return {
      success: false as const,
      error:
        "لا يمكن تعديل المسار بعد وصول الرحلة الحالية. استخدم «إضافة رحلة مواصلة» لوجبة شحن تالية.",
    };
  }

  const settings = await prisma.companySettings.findFirst();
  const allowed = new Set(parseOperatingCountries(settings?.operatingCountries));
  if (allowed.size > 0 && invoice.isInternational) {
    const fc = fromCountry.trim();
    const tc = toCountry.trim();
    if (!fc || !tc) {
      return {
        success: false as const,
        error: "أدخل من وإلى (الدولة) — القيم من القائمة المعتمدة في الإعدادات.",
      };
    }
    if (!allowed.has(fc) || !allowed.has(tc)) {
      return {
        success: false as const,
        error: "الدولة (من / إلى) يجب أن تكون من القائمة المعتمدة في الإعدادات.",
      };
    }
  }

  const newFc = fromCountry.trim();
  const newTc = toCountry.trim();
  let clearTrip = false;
  if (invoice.tripId && invoice.trip) {
    if (!tripRouteMatchesInvoice(invoice.trip, { fromCountry: newFc, toCountry: newTc })) {
      clearTrip = true;
    }
  }

  await prisma.invoice.update({
    where: { id: invoiceId },
    data: {
      fromCountry: newFc,
      fromCity: fromCity.trim(),
      toCountry: newTc,
      toCity: toCity.trim(),
      ...(clearTrip ? { tripId: null } : {}),
    },
  });

  return { success: true as const };
}

export async function getInvoice(id: string) {
  const ownerId = await getOwnerUserId();

  const invoice = await prisma.invoice.findFirst({
    where: { id, userId: ownerId, deletedAt: null },
    include: {
      client: true,
      items: { orderBy: { sortOrder: "asc" } },
      installments: { orderBy: { sortOrder: "asc" } },
    },
  });

  if (!invoice) {
    return { success: false as const, error: "Invoice not found" };
  }

  return { success: true as const, data: invoice };
}

export async function createInvoice(data: unknown) {
  const ownerId = await getOwnerUserId();

  const parsed = invoiceSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const {
    items,
    taxRate: parsedTaxRate,
    notes: parsedNotes,
    storeId: incomingStoreId,
    discountVat,
    ...invoiceRest
  } = parsed.data;

  const storeRes = await resolveInvoiceStoreId(ownerId, incomingStoreId);
  if (!storeRes.ok) {
    return { success: false as const, error: storeRes.error };
  }

  const settings = await prisma.companySettings.findFirst();
  const allowed = new Set(parseOperatingCountries(settings?.operatingCountries));
  /** الفواتير المحلية لا تتطلب دولاً؛ التحقق من القائمة المعتمدة للفواتير الدولية فقط. */
  if (allowed.size > 0 && invoiceRest.isInternational) {
    const fc = (invoiceRest.fromCountry ?? "").trim();
    const tc = (invoiceRest.toCountry ?? "").trim();
    if (!fc || !tc) {
      return {
        success: false as const,
        error: "أدخل من وإلى (الدولة) — القيم من القائمة المعتمدة في الإعدادات.",
      };
    }
    if (!allowed.has(fc) || !allowed.has(tc)) {
      return {
        success: false as const,
        error: "الدولة (من / إلى) يجب أن تكون من القائمة المعتمدة في الإعدادات.",
      };
    }
  }

  const trimmedRoute = {
    fromCountry: (invoiceRest.fromCountry ?? "").trim(),
    fromCity: (invoiceRest.fromCity ?? "").trim(),
    toCountry: (invoiceRest.toCountry ?? "").trim(),
    toCity: (invoiceRest.toCity ?? "").trim(),
  };

  const rate = Number.isFinite(parsedTaxRate) && parsedTaxRate >= 0 ? parsedTaxRate : 0;
  const beforeDiscount = items.reduce(
    (s, it) => s + (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0),
    0,
  );
  const itemDiscountTotal = items.reduce((s, it) => s + (Number(it.discount ?? 0) || 0), 0);
  const desiredTotal = Math.max(0, beforeDiscount - itemDiscountTotal);

  let itemsForWrite = items;
  let subtotal = items.reduce((sum, item) => {
    const discount = Number(item.discount ?? 0) || 0;
    return sum + Math.max(0, item.quantity * item.unitPrice - discount);
  }, 0);
  const isSar = isSarCurrency(invoiceRest.currency);
  const taxRateToUse = parsedTaxRate;
  const notesToUse = parsedNotes ?? null;
  // ZATCA note is rendered in the PDF (inline under totals) for SAR international route.
  let taxAmount = subtotal * (rate / 100);
  let total = subtotal + taxAmount;

  if (discountVat && rate > 0) {
    const subtotalNew = desiredTotal / (1 + rate / 100);
    const taxNew = desiredTotal - subtotalNew;
    const discountTarget = beforeDiscount - subtotalNew;
    const extraDiscountNeeded = Math.max(0, discountTarget - itemDiscountTotal);

    const baseRemaining = items.reduce((s, it) => {
      const base = (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0);
      const d0 = Number(it.discount ?? 0) || 0;
      return s + Math.max(0, base - d0);
    }, 0);

    itemsForWrite = items.map((it) => {
      const base = (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0);
      const d0 = Number(it.discount ?? 0) || 0;
      const rem = Math.max(0, base - d0);
      const share = baseRemaining > 0 ? rem / baseRemaining : 0;
      const add = extraDiscountNeeded * share;
      const d1 = Math.min(base, d0 + add);
      return { ...it, discount: d1 };
    });

    subtotal = itemsForWrite.reduce((sum, it) => {
      const base = (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0);
      const d = Number(it.discount ?? 0) || 0;
      return sum + Math.max(0, base - d);
    }, 0);

    taxAmount = taxNew;
    total = desiredTotal;
  }
  const totalItemQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalWeight = isSar || invoiceRest.isInternational ? Math.max(0, invoiceRest.totalWeight ?? 0) : 0;

  const { clientId, tripId: _tripId, ...invoiceScalarRest } = invoiceRest as typeof invoiceRest & {
    clientId: string;
    tripId?: string | null;
  };

  // Draft number should not consume official invoice numbering.
  for (let attempt = 0; attempt < INVOICE_NUMBER_ALLOCATION_ATTEMPTS; attempt++) {
    const invoiceNumber = await generateNumber("draftInvoice", { currency: invoiceRest.currency });
    try {
      const invoice = await prisma.invoice.create({
        data: {
          ...invoiceScalarRest,
          client: { connect: { id: clientId } },
          user: { connect: { id: ownerId } },
          ...(storeRes.storeId ? { store: { connect: { id: storeRes.storeId } } } : {}),
          taxRate: taxRateToUse,
          notes: notesToUse,
          ...trimmedRoute,
          totalWeight,
          totalItemQuantity,
          invoiceNumber,
          subtotal,
          taxAmount,
          total,
          discountVat,
          items: {
            create: itemsForWrite.map((item, index) => ({
              description: item.description,
              hsCode: (item.hsCode ?? "").trim(),
              origin: (item.origin ?? "").trim(),
              quantity: item.quantity,
              discount: item.discount ?? null,
              unitPrice: item.unitPrice,
              total: Math.max(0, item.quantity * item.unitPrice - (Number(item.discount ?? 0) || 0)),
              sortOrder: item.sortOrder ?? index,
            })),
          },
        },
        include: { client: true, items: true },
      });
      await syncInterCompanyPurchaseForInvoice(invoice.id);
      return { success: true as const, data: invoice };
    } catch (e) {
      if (isUniqueConstraintError(e, "invoiceNumber") && attempt < INVOICE_NUMBER_ALLOCATION_ATTEMPTS - 1) {
        continue;
      }
      if (isUniqueConstraintError(e, "invoiceNumber")) {
        return {
          success: false as const,
          error: "تعذر تخصيص رقم فاتورة فريد. أعد المحاولة بعد لحظات.",
        };
      }
      throw e;
    }
  }

  return {
    success: false as const,
    error: "تعذر تخصيص رقم فاتورة فريد. أعد المحاولة بعد لحظات.",
  };
}

export async function updateInvoice(id: string, data: unknown) {
  const ownerId = await getOwnerUserId();

  const existingInv = await prisma.invoice.findFirst({
    where: { id, userId: ownerId, deletedAt: null },
  });
  if (!existingInv) {
    return { success: false as const, error: "Invoice not found" };
  }
  if (existingInv.status === InvoiceStatus.CANCELLED) {
    return { success: false as const, error: "Cannot edit archived invoice" };
  }
  if (existingInv.status !== InvoiceStatus.DRAFT) {
    const session = await requireSession();
    if (!canEditConfirmedInvoiceBody(session.user.email)) {
      return {
        success: false as const,
        error: "يمكن تعديل بنود الفاتورة والحقول الأساسية في حالة المسودة فقط.",
      };
    }
  }
  // Draft invoices remain editable while collecting payments, but lock edits once fully paid.
  if (
    existingInv.status === InvoiceStatus.DRAFT &&
    existingInv.amountPaid >= existingInv.total - 1e-4
  ) {
    return {
      success: false as const,
      error: "لا يمكن تعديل الفاتورة بعد سدادها بالكامل. قم بتأكيدها لإصدار الرقم النهائي.",
    };
  }

  const parsed = invoiceSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  /** يسمح بتعديل تاريخ الإصدار للفواتير المسودة (غير المدفوعة بالكامل). */
  const {
    items,
    taxRate: parsedTaxRate,
    notes: parsedNotes,
    issueDate: parsedIssueDate,
    storeId: incomingStoreId,
    discountVat,
    ...invoiceRest
  } = parsed.data;

  const storeRes = await resolveInvoiceStoreId(ownerId, incomingStoreId);
  if (!storeRes.ok) {
    return { success: false as const, error: storeRes.error };
  }

  const settings = await prisma.companySettings.findFirst();
  const allowed = new Set(parseOperatingCountries(settings?.operatingCountries));
  if (allowed.size > 0 && invoiceRest.isInternational) {
    const fc = (invoiceRest.fromCountry ?? "").trim();
    const tc = (invoiceRest.toCountry ?? "").trim();
    if (!fc || !tc) {
      return {
        success: false as const,
        error: "أدخل من وإلى (الدولة) — القيم من القائمة المعتمدة في الإعدادات.",
      };
    }
    if (!allowed.has(fc) || !allowed.has(tc)) {
      return {
        success: false as const,
        error: "الدولة (من / إلى) يجب أن تكون من القائمة المعتمدة في الإعدادات.",
      };
    }
  }

  const trimmedRoute = {
    fromCountry: (invoiceRest.fromCountry ?? "").trim(),
    fromCity: (invoiceRest.fromCity ?? "").trim(),
    toCountry: (invoiceRest.toCountry ?? "").trim(),
    toCity: (invoiceRest.toCity ?? "").trim(),
  };

  const rate = Number.isFinite(parsedTaxRate) && parsedTaxRate >= 0 ? parsedTaxRate : 0;
  const beforeDiscount = items.reduce(
    (s, it) => s + (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0),
    0,
  );
  const itemDiscountTotal = items.reduce((s, it) => s + (Number(it.discount ?? 0) || 0), 0);
  const desiredTotal = Math.max(0, beforeDiscount - itemDiscountTotal);

  let itemsForWrite = items;
  let subtotal = items.reduce((sum, item) => {
    const discount = Number(item.discount ?? 0) || 0;
    return sum + Math.max(0, item.quantity * item.unitPrice - discount);
  }, 0);
  const isSar = isSarCurrency(invoiceRest.currency);
  const taxRateToUse = parsedTaxRate;
  const notesToUse = parsedNotes ?? null;
  // ZATCA note is rendered in the PDF (inline under totals) for SAR international route.
  let taxAmount = subtotal * (rate / 100);
  let total = subtotal + taxAmount;

  if (discountVat && rate > 0) {
    const subtotalNew = desiredTotal / (1 + rate / 100);
    const taxNew = desiredTotal - subtotalNew;
    const discountTarget = beforeDiscount - subtotalNew;
    const extraDiscountNeeded = Math.max(0, discountTarget - itemDiscountTotal);

    const baseRemaining = items.reduce((s, it) => {
      const base = (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0);
      const d0 = Number(it.discount ?? 0) || 0;
      return s + Math.max(0, base - d0);
    }, 0);

    itemsForWrite = items.map((it) => {
      const base = (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0);
      const d0 = Number(it.discount ?? 0) || 0;
      const rem = Math.max(0, base - d0);
      const share = baseRemaining > 0 ? rem / baseRemaining : 0;
      const add = extraDiscountNeeded * share;
      const d1 = Math.min(base, d0 + add);
      return { ...it, discount: d1 };
    });

    subtotal = itemsForWrite.reduce((sum, it) => {
      const base = (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0);
      const d = Number(it.discount ?? 0) || 0;
      return sum + Math.max(0, base - d);
    }, 0);

    taxAmount = taxNew;
    total = desiredTotal;
  }
  const totalItemQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalWeight = isSar || invoiceRest.isInternational ? Math.max(0, invoiceRest.totalWeight ?? 0) : 0;

  const { clientId, tripId: _tripId, ...invoiceScalarRest } = invoiceRest as typeof invoiceRest & {
    clientId: string;
    tripId?: string | null;
  };

  const invoice = await prisma.$transaction(async (tx) => {
    // Delete existing items
    await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });

    // Update invoice and create new items
    return tx.invoice.update({
      where: { id },
      data: {
        ...(parsedIssueDate ? { issueDate: parsedIssueDate } : {}),
        ...invoiceScalarRest,
        client: { connect: { id: clientId } },
        store: storeRes.storeId ? { connect: { id: storeRes.storeId } } : { disconnect: true },
        taxRate: taxRateToUse,
        notes: notesToUse,
        ...trimmedRoute,
        totalWeight,
        totalItemQuantity,
        subtotal,
        taxAmount,
        total,
        discountVat,
        items: {
          create: itemsForWrite.map((item, index) => ({
            description: item.description,
            hsCode: (item.hsCode ?? "").trim(),
            origin: (item.origin ?? "").trim(),
            quantity: item.quantity,
            discount: item.discount ?? null,
            unitPrice: item.unitPrice,
            total: Math.max(0, item.quantity * item.unitPrice - (Number(item.discount ?? 0) || 0)),
            sortOrder: item.sortOrder ?? index,
          })),
        },
      },
      include: { client: true, items: true },
    });
  });

  await syncInterCompanyPurchaseForInvoice(id);
  return { success: true as const, data: invoice };
}

export async function deleteInvoice(id: string) {
  const ownerId = await getOwnerUserId();

  const invoice = await prisma.invoice.findFirst({
    where: { id, userId: ownerId, deletedAt: null },
  });
  if (!invoice) {
    return { success: false as const, error: "Invoice not found" };
  }

  if (invoice.status === InvoiceStatus.CANCELLED) {
    return { success: false as const, error: "Cannot edit archived invoice" };
  }
  if (invoice.status !== InvoiceStatus.DRAFT) {
    const session = await requireSession();
    if (!canEditConfirmedInvoiceBody(session.user.email)) {
      return { success: false as const, error: "Only draft invoices can be deleted" };
    }
  }
  if (
    invoice.status === InvoiceStatus.DRAFT &&
    invoice.amountPaid >= invoice.total - 1e-4
  ) {
    return {
      success: false as const,
      error: "لا يمكن حذف فاتورة مدفوعة بالكامل",
    };
  }

  try {
    await prisma.invoice.update({ where: { id }, data: { deletedAt: new Date() } });
    await removeInterCompanyPurchaseForInvoice(id);
    return { success: true as const, data: { deleted: true } };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Failed to delete invoice";
    return { success: false as const, error: msg };
  }
}

/** Mark invoice مدفوع (full amount), مؤرشفة (cancelled) أو استعادة من الأرشيف. */
export async function setInvoiceSettlementStatus(id: string, target: "PAID" | "CANCELLED" | "RESTORE") {
  await requireSession();

  const inv = await prisma.invoice.findUnique({ where: { id } });
  if (!inv) {
    return { success: false as const, error: "Invoice not found" };
  }
  if (inv.status === InvoiceStatus.CANCELLED && target !== "RESTORE") {
    return { success: false as const, error: "Cannot change a cancelled invoice" };
  }
  if (inv.status === InvoiceStatus.PAID && target === "CANCELLED") {
    return { success: false as const, error: "Cannot cancel a paid invoice" };
  }

  if (target === "RESTORE") {
    if (inv.status !== InvoiceStatus.CANCELLED) {
      return { success: false as const, error: "Invoice is not archived" };
    }
    const newStatus =
      inv.amountPaid >= inv.total - 1e-4
        ? InvoiceStatus.PAID
        : inv.amountPaid > 0
          ? InvoiceStatus.PARTIALLY_PAID
          : InvoiceStatus.SENT;
    await prisma.invoice.update({
      where: { id },
      data: { status: newStatus },
    });
    await syncInterCompanyPurchaseForInvoice(id);
    return { success: true as const, data: { ok: true } };
  }

  if (target === "PAID") {
    const issued = shouldIssueFinalInvoiceNumber({
      invoiceNumber: inv.invoiceNumber,
      nextAmountPaid: inv.total,
      total: inv.total,
    });
    let invoiceIssue: InvoiceIssueMeta | null = null;
    await withFinalInvoiceNumber(issued, inv.currency, (finalInvoiceNumber) =>
      prisma.invoice.update({
        where: { id },
        data: {
          status: InvoiceStatus.PAID,
          amountPaid: inv.total,
          ...(finalInvoiceNumber ? { invoiceNumber: finalInvoiceNumber } : {}),
        },
      }).then((row) => {
        if (finalInvoiceNumber) {
          invoiceIssue = {
            invoiceId: row.id,
            oldInvoiceNumber: inv.invoiceNumber,
            newInvoiceNumber: row.invoiceNumber,
          };
        }
        return row;
      }),
    );
    await syncInterCompanyPurchaseForInvoice(id);
    return { success: true as const, data: { ok: true, invoiceIssue } };
  }

  await prisma.invoice.update({
    where: { id },
    data: { status: InvoiceStatus.CANCELLED },
  });
  await removeInterCompanyPurchaseForInvoice(id);
  return { success: true as const, data: { ok: true } };
}

export type InvoiceInstallmentInput = { dueDate: string; amount: number };

/**
 * تحديث الفاتورة: الاستحقاق، الملاحظات، خطة أقساط (تواريخ ومبالغ غير متساوية)،
 * تسجيل دفعة جزئية أو كاملة، أو إلغاء/أرشفة الفاتورة.
 */
export async function applyInvoiceUpdate(
  id: string,
  data: {
    dueDate: string;
    notes: string | null;
    installments: InvoiceInstallmentInput[];
    recordPaymentAmount: number;
    /** Optional: override the total amount paid (can decrease). */
    setAmountPaid?: number | null;
    cancelInvoice: boolean;
  },
) {
  await requireSession();

  const inv = await prisma.invoice.findUnique({ where: { id } });
  if (!inv) {
    return { success: false as const, error: "Invoice not found" };
  }
  if (inv.status === InvoiceStatus.CANCELLED) {
    return { success: false as const, error: "Cannot edit archived invoice" };
  }

  const due = new Date(data.dueDate);
  if (Number.isNaN(due.getTime())) {
    return { success: false as const, error: "Invalid due date" };
  }

  const paymentAmt = data.recordPaymentAmount;
  if (!Number.isFinite(paymentAmt) || paymentAmt < 0) {
    return { success: false as const, error: "Invalid payment amount" };
  }

  const setPaidRaw = data.setAmountPaid;
  const hasSetPaid = setPaidRaw !== null && setPaidRaw !== undefined;
  const setPaid = hasSetPaid ? Number(setPaidRaw) : null;
  if (hasSetPaid && (!Number.isFinite(setPaid) || (setPaid as number) < 0)) {
    return { success: false as const, error: "Invalid paid amount" };
  }
  if (hasSetPaid && (setPaid as number) > inv.total + 1e-4) {
    return { success: false as const, error: "Paid amount exceeds invoice total" };
  }

  if (data.cancelInvoice && paymentAmt > 0) {
    return { success: false as const, error: "Cannot record payment while cancelling" };
  }
  if (data.cancelInvoice && hasSetPaid) {
    return { success: false as const, error: "Cannot edit paid amount while cancelling" };
  }
  if (hasSetPaid && paymentAmt > 0) {
    return { success: false as const, error: "Cannot record payment while editing paid amount" };
  }

  for (const row of data.installments) {
    const d = new Date(row.dueDate);
    if (Number.isNaN(d.getTime())) {
      return { success: false as const, error: "Invalid installment date" };
    }
    if (!Number.isFinite(row.amount) || row.amount <= 0) {
      return { success: false as const, error: "Installment amount must be positive" };
    }
  }

  const basePaidForChecks = hasSetPaid ? (setPaid as number) : inv.amountPaid;
  const fullyPaid = inv.status === InvoiceStatus.PAID || basePaidForChecks >= inv.total - 1e-4;
  if (paymentAmt > 0 && fullyPaid) {
    return { success: false as const, error: "Invoice is already fully paid" };
  }

  if (paymentAmt > 0) {
    const remaining = Math.max(0, inv.total - basePaidForChecks);
    if (paymentAmt > remaining + 1e-4) {
      return { success: false as const, error: "Payment exceeds remaining balance" };
    }
    const newPaid = basePaidForChecks + paymentAmt;
    if (newPaid > inv.total + 1e-4) {
      return { success: false as const, error: "Payment exceeds invoice total" };
    }
  }

  if (data.cancelInvoice) {
    if (inv.status === InvoiceStatus.PAID) {
      return { success: false as const, error: "Cannot cancel a paid invoice" };
    }

    await prisma.$transaction(async (tx) => {
      await tx.invoiceInstallment.deleteMany({ where: { invoiceId: id } });
      if (data.installments.length > 0) {
        await tx.invoiceInstallment.createMany({
          data: data.installments.map((row, i) => ({
            invoiceId: id,
            dueDate: new Date(row.dueDate),
            amount: row.amount,
            sortOrder: i,
          })),
        });
      }
      await tx.invoice.update({
        where: { id },
        data: {
          dueDate: due,
          notes: data.notes,
          status: InvoiceStatus.CANCELLED,
        },
      });
    });
    await removeInterCompanyPurchaseForInvoice(id);
    return { success: true as const, data: { ok: true } };
  }

  // Resolve the next paid amount / status up front so a draft that becomes fully paid can be
  // auto-issued (final invoice number allocated) inside the transaction below.
  let nextAmountPaid: number | null = null;
  let nextStatus: InvoiceStatus | null = null;

  if (hasSetPaid) {
    const nextPaid = Math.max(0, Math.min(inv.total, setPaid as number));
    nextAmountPaid = nextPaid;
    if (isInvoiceFullyPaid(nextPaid, inv.total)) {
      nextStatus = InvoiceStatus.PAID;
    } else if (inv.status !== InvoiceStatus.DRAFT) {
      if (nextPaid > 0) nextStatus = InvoiceStatus.PARTIALLY_PAID;
      else if (inv.status === InvoiceStatus.PAID || inv.status === InvoiceStatus.PARTIALLY_PAID) nextStatus = InvoiceStatus.SENT;
    }
  }

  if (paymentAmt > 0) {
    const newPaid = basePaidForChecks + paymentAmt;
    nextAmountPaid = newPaid;
    nextStatus = invoiceStatusAfterPayment(inv.status, newPaid, inv.total);
  }

  const issued =
    nextStatus !== null &&
    shouldIssueFinalInvoiceNumber({
      invoiceNumber: inv.invoiceNumber,
      nextAmountPaid: nextAmountPaid ?? inv.amountPaid,
      total: inv.total,
    });
  let invoiceIssue: InvoiceIssueMeta | null = null;

  await withFinalInvoiceNumber(issued, inv.currency, (finalInvoiceNumber) =>
    prisma.$transaction(async (tx) => {
      await tx.invoiceInstallment.deleteMany({ where: { invoiceId: id } });
      if (data.installments.length > 0) {
        await tx.invoiceInstallment.createMany({
          data: data.installments.map((row, i) => ({
            invoiceId: id,
            dueDate: new Date(row.dueDate),
            amount: row.amount,
            sortOrder: i,
          })),
        });
      }

      const updateData: {
        dueDate: Date;
        notes: string | null;
        amountPaid?: number;
        status?: InvoiceStatus;
        invoiceNumber?: string;
      } = { dueDate: due, notes: data.notes };

      if (nextAmountPaid !== null) updateData.amountPaid = nextAmountPaid;
      if (nextStatus !== null) updateData.status = nextStatus;
      if (finalInvoiceNumber) updateData.invoiceNumber = finalInvoiceNumber;

      const updated = await tx.invoice.update({
        where: { id },
        data: updateData,
      });
      if (finalInvoiceNumber) {
        invoiceIssue = {
          invoiceId: updated.id,
          oldInvoiceNumber: inv.invoiceNumber,
          newInvoiceNumber: updated.invoiceNumber,
        };
      }
    }),
  );

  if (issued) {
    await syncInterCompanyPurchaseForInvoice(id);
  }

  return { success: true as const, data: { ok: true, invoiceIssue } };
}

export async function sendInvoice(
  id: string,
  options?: { skipPaymentCheck?: boolean },
) {
  await requireSession();

  try {
    const inv = await prisma.invoice.findUnique({ where: { id } });
    if (!inv) return { success: false as const, error: "Invoice not found" };
    if (inv.status === InvoiceStatus.CANCELLED) {
      return { success: false as const, error: "Cannot change a cancelled invoice" };
    }
    const fullyPaid = inv.amountPaid >= inv.total - 1e-4;
    if (!options?.skipPaymentCheck && !fullyPaid) {
      return { success: false as const, error: "Invoice must be fully paid before sending" };
    }
    const finalNumberNeeded = inv.status === InvoiceStatus.DRAFT;
    const nextStatus = fullyPaid ? InvoiceStatus.SENT : InvoiceStatus.PARTIALLY_PAID;

    if (!finalNumberNeeded) {
      const invoice = await prisma.invoice.update({
        where: { id },
        data: { status: nextStatus },
      });
      await syncInterCompanyPurchaseForInvoice(id);
      return { success: true as const, data: invoice };
    }

    for (let attempt = 0; attempt < INVOICE_NUMBER_ALLOCATION_ATTEMPTS; attempt++) {
      const finalInvoiceNumber = await generateNumber("invoice", { currency: inv.currency });
      try {
        const invoice = await prisma.invoice.update({
          where: { id },
          data: {
            status: nextStatus,
            invoiceNumber: finalInvoiceNumber,
          },
        });
        await syncInterCompanyPurchaseForInvoice(id);
        return { success: true as const, data: invoice };
      } catch (e) {
        if (isUniqueConstraintError(e, "invoiceNumber") && attempt < INVOICE_NUMBER_ALLOCATION_ATTEMPTS - 1) {
          continue;
        }
        if (isUniqueConstraintError(e, "invoiceNumber")) {
          return {
            success: false as const,
            error: "تعذر تخصيص رقم فاتورة نهائي فريد. أعد المحاولة بعد لحظات.",
          };
        }
        throw e;
      }
    }

    return {
      success: false as const,
      error: "تعذر تخصيص رقم فاتورة نهائي فريد. أعد المحاولة بعد لحظات.",
    };
  } catch {
    return { success: false as const, error: "Invoice not found" };
  }
}

export async function recordPayment(id: string, amount: number) {
  await requireSession();

  if (amount <= 0) {
    return { success: false as const, error: "Payment amount must be positive" };
  }

  const invoice = await prisma.invoice.findUnique({ where: { id } });
  if (!invoice) {
    return { success: false as const, error: "Invoice not found" };
  }
  if (invoice.status === InvoiceStatus.CANCELLED) {
    return { success: false as const, error: "Cannot record payment on archived invoice" };
  }
  if (invoice.status === InvoiceStatus.PAID || invoice.amountPaid >= invoice.total - 1e-4) {
    return { success: false as const, error: "Invoice is already fully paid" };
  }

  const remaining = Math.max(0, invoice.total - invoice.amountPaid);
  if (amount > remaining + 1e-4) {
    return { success: false as const, error: "Payment exceeds remaining balance" };
  }

  const newAmountPaid = invoice.amountPaid + amount;
  if (newAmountPaid > invoice.total + 1e-4) {
    return { success: false as const, error: "Payment exceeds invoice total" };
  }

  const newStatus = invoiceStatusAfterPayment(invoice.status, newAmountPaid, invoice.total);
  const issued = shouldIssueFinalInvoiceNumber({
    invoiceNumber: invoice.invoiceNumber,
    nextAmountPaid: newAmountPaid,
    total: invoice.total,
  });
  let invoiceIssue: InvoiceIssueMeta | null = null;

  const updated = await withFinalInvoiceNumber(issued, invoice.currency, (finalInvoiceNumber) =>
    prisma.invoice.update({
      where: { id },
      data: {
        amountPaid: newAmountPaid,
        status: newStatus,
        ...(finalInvoiceNumber ? { invoiceNumber: finalInvoiceNumber } : {}),
      },
    }).then((row) => {
      if (finalInvoiceNumber) {
        invoiceIssue = {
          invoiceId: row.id,
          oldInvoiceNumber: invoice.invoiceNumber,
          newInvoiceNumber: row.invoiceNumber,
        };
      }
      return row;
    }),
  );

  if (issued) {
    await syncInterCompanyPurchaseForInvoice(id);
  }

  return { success: true as const, data: updated, invoiceIssue };
}

export async function getPaidDraftInvoiceUpgradeSummary() {
  await requireSession();
  const ownerId = await getOwnerUserId();
  const rows = await listPaidDraftInvoicesForUpgrade(ownerId);
  return {
    success: true as const,
    data: {
      count: rows.length,
      invoices: rows.map((r) => ({
        id: r.id,
        invoiceNumber: r.invoiceNumber,
        issueDate: r.issueDate,
        currency: r.currency,
      })),
    },
  };
}

export async function upgradePaidDraftInvoicesAction() {
  await requireSession();
  const ownerId = await getOwnerUserId();
  const result = await upgradePaidDraftInvoices(ownerId);
  return { success: true as const, data: result };
}

export async function getInvoiceTagMismatchUpgradeSummary() {
  await requireSession();
  const ownerId = await getOwnerUserId();
  const rows = await listInvoiceTagMismatchesForUpgrade(ownerId);
  const summary = summarizeInvoiceTagMismatches(rows);
  return {
    success: true as const,
    data: {
      ...summary,
      invoices: rows.map((r) => ({
        id: r.id,
        invoiceNumber: r.invoiceNumber,
        issueDate: r.issueDate,
        currency: r.currency,
      })),
    },
  };
}

export async function upgradeInvoiceTagMismatchesAction() {
  await requireSession();
  const ownerId = await getOwnerUserId();
  const result = await upgradeInvoiceTagMismatches(ownerId);
  return { success: true as const, data: result };
}
