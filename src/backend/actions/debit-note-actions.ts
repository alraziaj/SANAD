"use server";

import { prisma } from "@/backend/prisma";
import { getOwnerUserId } from "@/backend/auth-utils";
import { createNoteFromInvoiceSchema } from "@/frontend/validations/credit-debit-note";
import { generateNumber } from "./numbering";
import {
  assertInvoiceEligibleForAdjustmentNotes,
  totalsFromLines,
} from "./note-from-invoice-shared";

export async function getDebitNotes(params?: { page?: number; limit?: number }) {
  const ownerId = await getOwnerUserId();
  const page = params?.page || 1;
  const limit = params?.limit || 50;
  const skip = (page - 1) * limit;

  const [rows, total] = await Promise.all([
    prisma.debitNote.findMany({
      where: { userId: ownerId },
      include: {
        invoice: { select: { id: true, invoiceNumber: true, client: { select: { name: true } } } },
        items: { orderBy: { sortOrder: "asc" } },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.debitNote.count({ where: { userId: ownerId } }),
  ]);

  return { success: true as const, data: { data: rows, total, pages: Math.ceil(total / limit), page } };
}

export async function getDebitNote(id: string) {
  const ownerId = await getOwnerUserId();
  const row = await prisma.debitNote.findFirst({
    where: { id, userId: ownerId },
    include: {
      invoice: {
        include: {
          client: true,
          items: { orderBy: { sortOrder: "asc" } },
        },
      },
      items: { orderBy: { sortOrder: "asc" } },
    },
  });
  if (!row) return { success: false as const, error: "إشعار المدين غير موجود." };
  return { success: true as const, data: row };
}

export async function createDebitNoteFromInvoice(data: unknown) {
  const ownerId = await getOwnerUserId();
  const parsed = createNoteFromInvoiceSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };
  }

  const { invoiceId, reason, issueDate: issueRaw, items } = parsed.data;
  const issueDate = issueRaw ? new Date(issueRaw as string | Date) : new Date();

  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, userId: ownerId, deletedAt: null },
    include: { items: { orderBy: { sortOrder: "asc" } } },
  });
  if (!invoice) return { success: false as const, error: "الفاتورة غير موجودة." };

  const gate = assertInvoiceEligibleForAdjustmentNotes(invoice);
  if (gate) return { success: false as const, error: gate };

  const lineCreates = items.map((it, idx) => {
    const discount = it.discount ?? null;
    const lineTotal = Math.max(0, it.quantity * it.unitPrice - (discount ?? 0));
    return {
      description: it.description.trim(),
      hsCode: (it.hsCode ?? "").trim(),
      origin: (it.origin ?? "").trim(),
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      discount: discount === null || discount === undefined ? null : discount,
      total: lineTotal,
      sortOrder: it.sortOrder ?? idx,
    };
  });

  const subtotal = lineCreates.reduce((s, l) => s + l.total, 0);
  const taxRate = Number.isFinite(invoice.taxRate) ? invoice.taxRate : 0;
  const { taxAmount, total } = totalsFromLines(subtotal, taxRate);

  const debitNoteNumber = await generateNumber("debitNote", { currency: invoice.currency });

  const row = await prisma.debitNote.create({
    data: {
      user: { connect: { id: ownerId } },
      invoice: { connect: { id: invoice.id } },
      debitNoteNumber,
      issueDate,
      currency: invoice.currency,
      taxRate,
      subtotal,
      taxAmount,
      total,
      reason: reason.trim(),
      items: { create: lineCreates },
    },
    include: {
      invoice: { include: { client: true } },
      items: { orderBy: { sortOrder: "asc" } },
    },
  });

  return { success: true as const, data: row };
}
