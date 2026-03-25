"use server";

import { prisma } from "@/backend/prisma";
import { quoteSchema } from "@/frontend/validations/quote";
import { requireSession } from "@/backend/auth-utils";
import { generateNumber } from "./numbering";
import { QuoteStatus, InvoiceStatus } from "@/generated/prisma";

export async function getQuotes(params?: {
  status?: QuoteStatus;
  clientId?: string;
  page?: number;
  limit?: number;
}) {
  await requireSession();

  const page = params?.page || 1;
  const limit = params?.limit || 10;
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = {};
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
  await requireSession();

  const quote = await prisma.quote.findUnique({
    where: { id },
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
    return { success: false as const, error: parsed.error.errors[0].message };
  }

  const { items, ...quoteData } = parsed.data;

  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const taxAmount = subtotal * (quoteData.taxRate / 100);
  const total = subtotal + taxAmount;

  const quoteNumber = await generateNumber("quote");

  const quote = await prisma.quote.create({
    data: {
      ...quoteData,
      quoteNumber,
      userId: session.user.id,
      subtotal,
      taxAmount,
      total,
      items: {
        create: items.map((item, index) => ({
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          total: item.quantity * item.unitPrice,
          sortOrder: item.sortOrder ?? index,
        })),
      },
    },
    include: { client: true, items: true },
  });

  return { success: true as const, data: quote };
}

export async function updateQuote(id: string, data: unknown) {
  await requireSession();

  const parsed = quoteSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.errors[0].message };
  }

  const { items, ...quoteData } = parsed.data;

  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const taxAmount = subtotal * (quoteData.taxRate / 100);
  const total = subtotal + taxAmount;

  const quote = await prisma.$transaction(async (tx) => {
    await tx.quoteItem.deleteMany({ where: { quoteId: id } });

    return tx.quote.update({
      where: { id },
      data: {
        ...quoteData,
        subtotal,
        taxAmount,
        total,
        items: {
          create: items.map((item, index) => ({
            description: item.description,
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
  await requireSession();

  const quote = await prisma.quote.findUnique({ where: { id } });
  if (!quote) {
    return { success: false as const, error: "Quote not found" };
  }

  if (quote.status !== QuoteStatus.DRAFT) {
    return { success: false as const, error: "Only draft quotes can be deleted" };
  }

  await prisma.quote.delete({ where: { id } });
  return { success: true as const, data: { deleted: true } };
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

  const invoiceNumber = await generateNumber("invoice");
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 30);

  const result = await prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.create({
      data: {
        invoiceNumber,
        clientId: quote.clientId,
        userId: session.user.id,
        status: InvoiceStatus.DRAFT,
        issueDate: new Date(),
        dueDate,
        subtotal: quote.subtotal,
        taxRate: quote.taxRate,
        taxAmount: quote.taxAmount,
        total: quote.total,
        currency: quote.currency,
        notes: quote.notes,
        items: {
          create: quote.items.map((item) => ({
            description: item.description,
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
