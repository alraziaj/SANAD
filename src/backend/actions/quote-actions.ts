"use server";

import { prisma } from "@/backend/prisma";
import { quoteSchema } from "@/frontend/validations/quote";
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import { requireSession } from "@/backend/auth-utils";
import { generateNumber } from "./numbering";
import { QuoteStatus, InvoiceStatus } from "@/generated/prisma";
import { revalidatePath } from "next/cache";
import {
  isSarCurrency,
  mergeInternationalZeroRatedNote,
  resolvedSarVatPercentForRoute,
} from "@/frontend/sar-zatca-route";

async function validateQuoteCountriesAgainstSettings(
  isInternational: boolean,
  fromCountry: string,
  toCountry: string,
) {
  /** العروض المحلية لا تتطلب دولاً؛ التحقق للعروض الدولية فقط. */
  if (!isInternational) {
    return { ok: true as const };
  }
  const settings = await prisma.companySettings.findFirst();
  const allowed = new Set(parseOperatingCountries(settings?.operatingCountries));
  if (allowed.size === 0) {
    return {
      ok: false as const,
      error:
        "أضف دولة واحدة على الأقل في الإعدادات ← «الدول المعتمدة» قبل إنشاء أو تعديل عرض سعر دولي.",
    };
  }
  const f = fromCountry.trim();
  const t = toCountry.trim();
  if (!f || !t) {
    return {
      ok: false as const,
      error: "أدخل من وإلى (الدولة) — القيم من القائمة المعتمدة في الإعدادات.",
    };
  }
  if (!allowed.has(f) || !allowed.has(t)) {
    return {
      ok: false as const,
      error: "الدولة (من / إلى) يجب اختيارها من القائمة المعتمدة في الإعدادات.",
    };
  }
  return { ok: true as const };
}

export async function getQuotes(params?: {
  status?: QuoteStatus;
  clientId?: string;
  page?: number;
  limit?: number;
}) {
  const session = await requireSession();

  const page = params?.page || 1;
  const limit = params?.limit || 10;
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = { userId: session.user.id };
  if (params?.status) where.status = params.status;
  if (params?.clientId) where.clientId = params.clientId;

  const [quotes, total] = await Promise.all([
    prisma.quote.findMany({
      where,
      include: { client: true, items: true },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.quote.count({ where }),
  ]);

  return {
    success: true as const,
    data: { data: quotes, total, pages: Math.ceil(total / limit), page },
  };
}

export async function getQuote(id: string) {
  const session = await requireSession();

  const quote = await prisma.quote.findFirst({
    where: { id, userId: session.user.id },
    include: {
      client: true,
      items: { orderBy: { sortOrder: "asc" } },
    },
  });

  if (!quote) {
    return { success: false as const, error: "Quote not found" };
  }

  return { success: true as const, data: quote };
}

export async function createQuote(data: unknown) {
  const session = await requireSession();

  const parsed = quoteSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const countryCheck = await validateQuoteCountriesAgainstSettings(
    parsed.data.isInternational,
    parsed.data.fromCountry,
    parsed.data.toCountry,
  );
  if (!countryCheck.ok) {
    return { success: false as const, error: countryCheck.error };
  }

  const { items, websiteOrderRequestId, ...rest } = parsed.data;
  const quoteData = {
    ...rest,
    fromCountry: rest.fromCountry.trim(),
    fromCity: rest.fromCity.trim(),
    toCountry: rest.toCountry.trim(),
    toCity: rest.toCity.trim(),
  };

  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const taxAmount = subtotal * (quoteData.taxRate / 100);
  const total = subtotal + taxAmount;
  const totalItemQuantity = items.reduce((sum, item) => sum + item.quantity, 0);

  const quoteNumber = await generateNumber("quote", { currency: quoteData.currency });

  const quote = await prisma.quote.create({
    data: {
      ...quoteData,
      quoteNumber,
      userId: session.user.id,
      subtotal,
      taxAmount,
      total,
      totalItemQuantity,
      items: {
        create: items.map((item, index) => ({
          description: item.description,
          hsCode: item.hsCode,
          origin: item.origin,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          total: item.quantity * item.unitPrice,
          sortOrder: item.sortOrder ?? index,
        })),
      },
    },
    include: { client: true, items: true },
  });

  if (websiteOrderRequestId) {
    await prisma.websiteOrderRequest.updateMany({
      where: { id: websiteOrderRequestId, status: "NEW" },
      data: { status: "CONVERTED" },
    });
    revalidatePath("/dashboard/orders");
  }
  revalidatePath("/dashboard/quotations");

  return { success: true as const, data: quote };
}

export async function updateQuote(id: string, data: unknown) {
  const session = await requireSession();

  const existingQ = await prisma.quote.findFirst({
    where: { id, userId: session.user.id },
  });
  if (!existingQ) {
    return { success: false as const, error: "Quote not found" };
  }
  if (existingQ.status !== QuoteStatus.DRAFT) {
    return {
      success: false as const,
      error: "يمكن تعديل بنود عرض السعر والحقول الأساسية في حالة المسودة فقط.",
    };
  }

  const parsed = quoteSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const countryCheck = await validateQuoteCountriesAgainstSettings(
    parsed.data.isInternational,
    parsed.data.fromCountry,
    parsed.data.toCountry,
  );
  if (!countryCheck.ok) {
    return { success: false as const, error: countryCheck.error };
  }

  const { items, ...rest } = parsed.data;
  const quoteData = {
    ...rest,
    fromCountry: rest.fromCountry.trim(),
    fromCity: rest.fromCity.trim(),
    toCountry: rest.toCountry.trim(),
    toCity: rest.toCity.trim(),
  };

  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const taxAmount = subtotal * (quoteData.taxRate / 100);
  const total = subtotal + taxAmount;
  const totalItemQuantity = items.reduce((sum, item) => sum + item.quantity, 0);

  const quote = await prisma.$transaction(async (tx) => {
    await tx.quoteItem.deleteMany({ where: { quoteId: id } });

    return tx.quote.update({
      where: { id },
      data: {
        ...quoteData,
        subtotal,
        taxAmount,
        total,
        totalItemQuantity,
        items: {
          create: items.map((item, index) => ({
            description: item.description,
            hsCode: item.hsCode,
            origin: item.origin,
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

  return { success: true as const, data: quote };
}

export async function deleteQuote(id: string) {
  const session = await requireSession();

  const quote = await prisma.quote.findFirst({
    where: { id, userId: session.user.id },
  });
  if (!quote) {
    return { success: false as const, error: "Quote not found" };
  }

  if (quote.status === QuoteStatus.CONVERTED) {
    return {
      success: false as const,
      error: "Cannot delete a quotation that was converted to an invoice",
    };
  }

  try {
    await prisma.quote.delete({ where: { id } });
    return { success: true as const, data: { deleted: true } };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Failed to delete quote";
    return { success: false as const, error: msg };
  }
}

export async function sendQuote(id: string) {
  await requireSession();

  const quote = await prisma.quote.update({
    where: { id },
    data: {
      status: QuoteStatus.SENT,
      issueDate: new Date(),
    },
  });

  return { success: true as const, data: quote };
}

export async function updateQuoteStatus(id: string, status: QuoteStatus) {
  await requireSession();

  const existing = await prisma.quote.findUnique({ where: { id } });
  if (!existing) {
    return { success: false as const, error: "Quote not found" };
  }
  if (existing.status === QuoteStatus.CONVERTED && status !== QuoteStatus.CONVERTED) {
    return { success: false as const, error: "Converted quotations cannot change status" };
  }

  const quote = await prisma.quote.update({
    where: { id },
    data: { status },
  });

  return { success: true as const, data: quote };
}

export async function convertToInvoice(quoteId: string) {
  const session = await requireSession();

  const quote = await prisma.quote.findUnique({
    where: { id: quoteId },
    include: { items: { orderBy: { sortOrder: "asc" } } },
  });

  if (!quote) {
    return { success: false as const, error: "Quote not found" };
  }

  if (quote.status === QuoteStatus.CONVERTED) {
    return { success: false as const, error: "Quote has already been converted" };
  }

  const invoiceNumber = await generateNumber("invoice", { currency: quote.currency });
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 30);

  const isSar = isSarCurrency(quote.currency);
  const taxRate = quote.taxRate;
  const taxAmount = quote.taxAmount;
  const total = quote.total;
  let notes = quote.notes;
  const routeTax = resolvedSarVatPercentForRoute(
    (quote.fromCountry ?? "").trim(),
    (quote.toCountry ?? "").trim(),
  );
  if (isSar && routeTax === 0) {
    notes = mergeInternationalZeroRatedNote(notes);
  }

  const result = await prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.create({
      data: {
        invoiceNumber,
        clientId: quote.clientId,
        userId: session.user.id,
        status: InvoiceStatus.SENT,
        isInternational: quote.isInternational ?? false,
        issueDate: new Date(),
        dueDate,
        subtotal: quote.subtotal,
        taxRate,
        taxAmount,
        total,
        currency: quote.currency,
        notes,
        fromCountry: quote.fromCountry,
        fromCity: quote.fromCity,
        toCountry: quote.toCountry,
        toCity: quote.toCity,
        totalWeight: String(quote.currency ?? "").toUpperCase() === "SAR" ? quote.totalWeight : 0,
        totalItemQuantity: quote.items.reduce((s, it) => s + it.quantity, 0),
        items: {
          create: quote.items.map((item) => ({
            description: item.description,
            hsCode: item.hsCode?.trim() ?? "",
            origin: item.origin?.trim() ?? "",
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            total: item.total,
            sortOrder: item.sortOrder,
          })),
        },
      },
      include: { client: true, items: true },
    });

    await tx.quote.update({
      where: { id: quoteId },
      data: {
        status: QuoteStatus.CONVERTED,
        convertedToInvoiceId: invoice.id,
      },
    });

    return invoice;
  });

  return { success: true as const, data: result };
}
