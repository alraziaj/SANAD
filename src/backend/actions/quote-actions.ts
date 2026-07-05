"use server";

import { prisma } from "@/backend/prisma";
import { quoteSchema } from "@/frontend/validations/quote";
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { generateNumber } from "./numbering";
import { isUniqueConstraintError } from "@/backend/prisma-errors";
import { QuoteStatus, InvoiceStatus } from "@/generated/prisma";
import { revalidatePath } from "next/cache";

const INVOICE_NUMBER_ALLOCATION_ATTEMPTS = 6;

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
  const ownerId = await getOwnerUserId();

  const page = params?.page || 1;
  const limit = params?.limit || 10;
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = { userId: ownerId, deletedAt: null };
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
  const ownerId = await getOwnerUserId();

  const quote = await prisma.quote.findFirst({
    where: { id, userId: ownerId, deletedAt: null },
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
  const ownerId = await getOwnerUserId();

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

  const subtotal = items.reduce((sum, item) => {
    const discount = Number(item.discount ?? 0) || 0;
    return sum + Math.max(0, item.quantity * item.unitPrice - discount);
  }, 0);
  const taxAmount = subtotal * (quoteData.taxRate / 100);
  const total = subtotal + taxAmount;
  const totalItemQuantity = items.reduce((sum, item) => sum + item.quantity, 0);

  const quoteNumber = await generateNumber("quote", { currency: quoteData.currency });

  const { clientId, convertedToInvoiceId: _convertedToInvoiceId, ...quoteScalarRest } = quoteData as typeof quoteData & {
    clientId: string;
    convertedToInvoiceId?: string | null;
  };

  const quote = await prisma.quote.create({
    data: {
      ...quoteScalarRest,
      quoteNumber,
      client: { connect: { id: clientId } },
      user: { connect: { id: ownerId } },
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
          discount: item.discount ?? null,
          unitPrice: item.unitPrice,
          total: Math.max(0, item.quantity * item.unitPrice - (Number(item.discount ?? 0) || 0)),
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
  const ownerId = await getOwnerUserId();

  const existingQ = await prisma.quote.findFirst({
    where: { id, userId: ownerId },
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

  const subtotal = items.reduce((sum, item) => {
    const discount = Number(item.discount ?? 0) || 0;
    return sum + Math.max(0, item.quantity * item.unitPrice - discount);
  }, 0);
  const taxAmount = subtotal * (quoteData.taxRate / 100);
  const total = subtotal + taxAmount;
  const totalItemQuantity = items.reduce((sum, item) => sum + item.quantity, 0);

  const { clientId, convertedToInvoiceId: _convertedToInvoiceId, ...quoteScalarRest } = quoteData as typeof quoteData & {
    clientId: string;
    convertedToInvoiceId?: string | null;
  };

  const quote = await prisma.$transaction(async (tx) => {
    await tx.quoteItem.deleteMany({ where: { quoteId: id } });

    return tx.quote.update({
      where: { id },
      data: {
        ...quoteScalarRest,
        client: { connect: { id: clientId } },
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

  return { success: true as const, data: quote };
}

export async function deleteQuote(id: string) {
  const ownerId = await getOwnerUserId();

  const quote = await prisma.quote.findFirst({
    where: { id, userId: ownerId, deletedAt: null },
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
    await prisma.quote.update({ where: { id }, data: { deletedAt: new Date() } });
    return { success: true as const, data: { deleted: true } };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Failed to delete quote";
    return { success: false as const, error: msg };
  }
}

export async function getDeletedQuotes(params?: { limit?: number }) {
  const ownerId = await getOwnerUserId();
  const limit = params?.limit ?? 200;
  const rows = await prisma.quote.findMany({
    where: { userId: ownerId, deletedAt: { not: null } },
    include: { client: true },
    orderBy: { deletedAt: "desc" },
    take: limit,
  });
  return { success: true as const, data: rows };
}

export async function restoreQuoteFromTrash(id: string) {
  const ownerId = await getOwnerUserId();
  const row = await prisma.quote.findFirst({ where: { id, userId: ownerId } });
  if (!row) return { success: false as const, error: "عرض السعر غير موجود." };
  if (!row.deletedAt) return { success: true as const };
  await prisma.quote.update({ where: { id }, data: { deletedAt: null } });
  return { success: true as const };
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
  const ownerId = await getOwnerUserId();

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

  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 30);

  const taxRate = quote.taxRate;
  const taxAmount = quote.taxAmount;
  const total = quote.total;
  const notes = quote.notes;
  // Don't inject the ZATCA zero-rated international note into invoice notes.
  // The PDF should not show this phrase (requested).

  for (let attempt = 0; attempt < INVOICE_NUMBER_ALLOCATION_ATTEMPTS; attempt++) {
    const invoiceNumber = await generateNumber("draftInvoice", { currency: quote.currency });
    try {
      const result = await prisma.$transaction(async (tx) => {
        const invoice = await tx.invoice.create({
          data: {
            invoiceNumber,
            client: { connect: { id: quote.clientId } },
            user: { connect: { id: ownerId } },
            status: InvoiceStatus.DRAFT,
            isInternational: quote.isInternational ?? false,
            // Preserve quote issue date on the draft; confirmation keeps the same issueDate.
            issueDate: quote.issueDate,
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
                discount: (item as unknown as { discount?: number | null }).discount ?? null,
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
