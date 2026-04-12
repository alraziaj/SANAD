"use server";

import { prisma } from "@/backend/prisma";
import { invoiceSchema } from "@/frontend/validations/invoice";
import {
  assignInvoiceTripSchema,
  updateInvoiceLogisticsRouteSchema,
} from "@/frontend/validations/shipment-trip";
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import { requireSession } from "@/backend/auth-utils";
import { generateNumber } from "./numbering";
import { InvoiceStatus, ShipmentTripStatus } from "@/generated/prisma";
import { isSarCurrency } from "@/frontend/sar-zatca-route";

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
  const session = await requireSession();
  await checkOverdueInvoices();

  const page = params?.page || 1;
  const limit = params?.limit || 10;
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = { userId: session.user.id };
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

/** فواتير مع رحلة مرتبطة (صفحة الشحنات / اللوجستيات). */
export async function getInvoicesWithTripForLogistics(params?: { limit?: number }) {
  const session = await requireSession();
  await checkOverdueInvoices();

  const limit = params?.limit ?? 80;
  const invoices = await prisma.invoice.findMany({
    where: { userId: session.user.id },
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
  const session = await requireSession();

  const parsed = assignInvoiceTripSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const { invoiceId, tripId } = parsed.data;

  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, userId: session.user.id },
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
      where: { id: invoice.tripId, userId: session.user.id },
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
    where: { id: tripId, userId: session.user.id },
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
  const session = await requireSession();

  const parsed = updateInvoiceLogisticsRouteSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const { invoiceId, fromCountry, fromCity, toCountry, toCity } = parsed.data;

  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, userId: session.user.id },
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
  const session = await requireSession();

  const invoice = await prisma.invoice.findFirst({
    where: { id, userId: session.user.id },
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
  const session = await requireSession();

  const parsed = invoiceSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const { items, taxRate: parsedTaxRate, notes: parsedNotes, storeId: incomingStoreId, ...invoiceRest } =
    parsed.data;

  const storeRes = await resolveInvoiceStoreId(session.user.id, incomingStoreId);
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

  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const isSar = isSarCurrency(invoiceRest.currency);
  const taxRateToUse = parsedTaxRate;
  const notesToUse = parsedNotes ?? null;
  // ZATCA note is rendered in the PDF (inline under totals) for SAR international route.
  const taxAmount = subtotal * (taxRateToUse / 100);
  const total = subtotal + taxAmount;
  const totalItemQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalWeight = isSar || invoiceRest.isInternational ? Math.max(0, invoiceRest.totalWeight ?? 0) : 0;

  const invoiceNumber = await generateNumber("invoice", { currency: invoiceRest.currency });

  const invoice = await prisma.invoice.create({
    data: {
      ...invoiceRest,
      storeId: storeRes.storeId,
      taxRate: taxRateToUse,
      notes: notesToUse,
      ...trimmedRoute,
      totalWeight,
      totalItemQuantity,
      invoiceNumber,
      userId: session.user.id,
      subtotal,
      taxAmount,
      total,
      items: {
        create: items.map((item, index) => ({
          description: item.description,
          hsCode: (item.hsCode ?? "").trim(),
          origin: (item.origin ?? "").trim(),
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          total: item.quantity * item.unitPrice,
          sortOrder: item.sortOrder ?? index,
        })),
      },
    },
    include: { client: true, items: true },
  });

  return { success: true as const, data: invoice };
}

export async function updateInvoice(id: string, data: unknown) {
  const session = await requireSession();

  const existingInv = await prisma.invoice.findFirst({
    where: { id, userId: session.user.id },
  });
  if (!existingInv) {
    return { success: false as const, error: "Invoice not found" };
  }
  if (existingInv.status !== InvoiceStatus.DRAFT) {
    return {
      success: false as const,
      error: "يمكن تعديل بنود الفاتورة والحقول الأساسية في حالة المسودة فقط.",
    };
  }

  const parsed = invoiceSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  /** لا نغيّر تاريخ الإصدار من نموذج التعديل — يُحدَّد عند الإرسال. */
  const {
    items,
    taxRate: parsedTaxRate,
    notes: parsedNotes,
    issueDate: _omitIssue,
    storeId: incomingStoreId,
    ...invoiceRest
  } = parsed.data;

  const storeRes = await resolveInvoiceStoreId(session.user.id, incomingStoreId);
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

  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const isSar = isSarCurrency(invoiceRest.currency);
  const taxRateToUse = parsedTaxRate;
  const notesToUse = parsedNotes ?? null;
  // ZATCA note is rendered in the PDF (inline under totals) for SAR international route.
  const taxAmount = subtotal * (taxRateToUse / 100);
  const total = subtotal + taxAmount;
  const totalItemQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalWeight = isSar || invoiceRest.isInternational ? Math.max(0, invoiceRest.totalWeight ?? 0) : 0;

  const invoice = await prisma.$transaction(async (tx) => {
    // Delete existing items
    await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });

    // Update invoice and create new items
    return tx.invoice.update({
      where: { id },
      data: {
        ...invoiceRest,
        storeId: storeRes.storeId,
        taxRate: taxRateToUse,
        notes: notesToUse,
        ...trimmedRoute,
        totalWeight,
        totalItemQuantity,
        subtotal,
        taxAmount,
        total,
        items: {
          create: items.map((item, index) => ({
            description: item.description,
            hsCode: (item.hsCode ?? "").trim(),
            origin: (item.origin ?? "").trim(),
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            total: item.quantity * item.unitPrice,
            sortOrder: item.sortOrder ?? index,
          })),
        },
      },
      include: { client: true, items: true },
    });
  });

  return { success: true as const, data: invoice };
}

export async function deleteInvoice(id: string) {
  const session = await requireSession();

  const invoice = await prisma.invoice.findFirst({
    where: { id, userId: session.user.id },
  });
  if (!invoice) {
    return { success: false as const, error: "Invoice not found" };
  }

  if (invoice.status !== InvoiceStatus.DRAFT) {
    return { success: false as const, error: "Only draft invoices can be deleted" };
  }

  try {
    await prisma.invoice.delete({ where: { id } });
    return { success: true as const, data: { deleted: true } };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Failed to delete invoice";
    return { success: false as const, error: msg };
  }
}

/** Mark invoice مدفوع (full amount) or ملغية. */
export async function setInvoiceSettlementStatus(id: string, target: "PAID" | "CANCELLED") {
  await requireSession();

  const inv = await prisma.invoice.findUnique({ where: { id } });
  if (!inv) {
    return { success: false as const, error: "Invoice not found" };
  }
  if (inv.status === InvoiceStatus.CANCELLED) {
    return { success: false as const, error: "Cannot change a cancelled invoice" };
  }
  if (inv.status === InvoiceStatus.PAID && target === "CANCELLED") {
    return { success: false as const, error: "Cannot cancel a paid invoice" };
  }

  if (target === "PAID") {
    await prisma.invoice.update({
      where: { id },
      data: { status: InvoiceStatus.PAID, amountPaid: inv.total },
    });
    return { success: true as const, data: { ok: true } };
  }

  await prisma.invoice.update({
    where: { id },
    data: { status: InvoiceStatus.CANCELLED },
  });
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

  if (data.cancelInvoice && paymentAmt > 0) {
    return { success: false as const, error: "Cannot record payment while cancelling" };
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

  const fullyPaid =
    inv.status === InvoiceStatus.PAID || inv.amountPaid >= inv.total - 1e-4;
  if (paymentAmt > 0 && fullyPaid) {
    return { success: false as const, error: "Invoice is already fully paid" };
  }

  if (paymentAmt > 0) {
    const newPaid = inv.amountPaid + paymentAmt;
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
    return { success: true as const, data: { ok: true } };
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

    const updateData: {
      dueDate: Date;
      notes: string | null;
      amountPaid?: number;
      status?: InvoiceStatus;
    } = { dueDate: due, notes: data.notes };

    if (paymentAmt > 0) {
      const newPaid = inv.amountPaid + paymentAmt;
      updateData.amountPaid = newPaid;
      updateData.status = newPaid >= inv.total - 1e-4 ? InvoiceStatus.PAID : InvoiceStatus.PARTIALLY_PAID;
    }

    await tx.invoice.update({
      where: { id },
      data: updateData,
    });
  });

  return { success: true as const, data: { ok: true } };
}

export async function sendInvoice(id: string) {
  await requireSession();

  try {
    const invoice = await prisma.invoice.update({
      where: { id },
      data: {
        status: InvoiceStatus.SENT,
        issueDate: new Date(),
      },
    });
    return { success: true as const, data: invoice };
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

  const newAmountPaid = invoice.amountPaid + amount;
  if (newAmountPaid > invoice.total + 1e-4) {
    return { success: false as const, error: "Payment exceeds invoice total" };
  }

  const newStatus =
    newAmountPaid >= invoice.total - 1e-4
      ? InvoiceStatus.PAID
      : InvoiceStatus.PARTIALLY_PAID;

  const updated = await prisma.invoice.update({
    where: { id },
    data: {
      amountPaid: newAmountPaid,
      status: newStatus,
    },
  });

  return { success: true as const, data: updated };
}
