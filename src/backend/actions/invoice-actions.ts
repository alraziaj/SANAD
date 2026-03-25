"use server";

import { prisma } from "@/backend/prisma";
import { invoiceSchema } from "@/frontend/validations/invoice";
import { requireSession } from "@/backend/auth-utils";
import { generateNumber } from "./numbering";
import { InvoiceStatus } from "@/generated/prisma";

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
}) {
  await requireSession();
  await checkOverdueInvoices();

  const page = params?.page || 1;
  const limit = params?.limit || 10;
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = {};
  if (params?.status) where.status = params.status;
  if (params?.clientId) where.clientId = params.clientId;
  if (params?.from || params?.to) {
    where.issueDate = {
      ...(params?.from ? { gte: new Date(params.from) } : {}),
      ...(params?.to ? { lte: new Date(params.to) } : {}),
    };
  }

  const [invoices, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      include: { client: true, items: true },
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

export async function getInvoice(id: string) {
  await requireSession();

  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: {
      client: true,
      items: { orderBy: { sortOrder: "asc" } },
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
    return { success: false as const, error: parsed.error.errors[0].message };
  }

  const { items, ...invoiceData } = parsed.data;

  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const taxAmount = subtotal * (invoiceData.taxRate / 100);
  const total = subtotal + taxAmount;

  const invoiceNumber = await generateNumber("invoice");

  const invoice = await prisma.invoice.create({
    data: {
      ...invoiceData,
      invoiceNumber,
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

  return { success: true as const, data: invoice };
}

export async function updateInvoice(id: string, data: unknown) {
  await requireSession();

  const parsed = invoiceSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.errors[0].message };
  }

  const { items, ...invoiceData } = parsed.data;

  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const taxAmount = subtotal * (invoiceData.taxRate / 100);
  const total = subtotal + taxAmount;

  const invoice = await prisma.$transaction(async (tx) => {
    // Delete existing items
    await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });

    // Update invoice and create new items
    return tx.invoice.update({
      where: { id },
      data: {
        ...invoiceData,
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

  return { success: true as const, data: invoice };
}

export async function deleteInvoice(id: string) {
  await requireSession();

  const invoice = await prisma.invoice.findUnique({ where: { id } });
  if (!invoice) {
    return { success: false as const, error: "Invoice not found" };
  }

  if (invoice.status !== InvoiceStatus.DRAFT) {
    return { success: false as const, error: "Only draft invoices can be deleted" };
  }

  await prisma.invoice.delete({ where: { id } });
  return { success: true as const, data: { deleted: true } };
}

export async function sendInvoice(id: string) {
  await requireSession();

  const invoice = await prisma.invoice.update({
    where: { id },
    data: {
      status: InvoiceStatus.SENT,
      issueDate: new Date(),
    },
  });

  return { success: true as const, data: invoice };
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

  const newAmountPaid = invoice.amountPaid + amount;
  const newStatus =
    newAmountPaid >= invoice.total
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
