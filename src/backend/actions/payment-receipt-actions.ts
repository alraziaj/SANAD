"use server";

import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { generateNumber } from "./numbering";
import { InvoiceStatus } from "@/generated/prisma";
import { syncInterCompanyPurchaseForInvoice } from "@/backend/purchases/inter-company-purchase-sync";
import {
  invoiceStatusAfterPayment,
  shouldIssueFinalInvoiceNumber,
  withFinalInvoiceNumber,
} from "@/backend/invoice-issue";
import type { InvoiceIssueMeta } from "@/backend/invoice-draft-upgrade";

export type PaymentMethod = "CASH" | "BANK_TRANSFER" | "CHECK" | "CARD" | "OTHER";

export async function createPaymentReceipt(
  invoiceId: string,
  data: {
    amount: number;
    paymentMethod: PaymentMethod;
    transactionRef?: string;
    paymentDate: string;
    notes?: string;
  },
) {
  await requireSession();
  const ownerId = await getOwnerUserId();

  if (!Number.isFinite(data.amount) || data.amount <= 0) {
    return { success: false as const, error: "Payment amount must be positive" };
  }

  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: { client: true },
  });

  if (!invoice) return { success: false as const, error: "Invoice not found" };
  if (invoice.userId !== ownerId) return { success: false as const, error: "Unauthorized" };
  if (invoice.status === InvoiceStatus.CANCELLED) {
    return { success: false as const, error: "Cannot record payment on archived invoice" };
  }

  const receiptedAgg = await prisma.paymentReceipt.aggregate({
    where: { invoiceId },
    _sum: { amount: true },
  });
  const receiptedAmount = receiptedAgg._sum.amount ?? 0;
  const undocumented = Math.max(0, invoice.amountPaid - receiptedAmount);
  const remaining = Math.max(0, invoice.total - invoice.amountPaid);
  const cap = undocumented + remaining;

  if (cap <= 1e-4) {
    return { success: false as const, error: "All payments already documented" };
  }
  if (data.amount > cap + 1e-4) {
    return { success: false as const, error: "Payment exceeds remaining balance" };
  }

  const paymentDate = new Date(data.paymentDate);
  if (Number.isNaN(paymentDate.getTime())) {
    return { success: false as const, error: "Invalid payment date" };
  }

  const receiptNumber = await generateNumber("receipt");
  const newPaymentPortion = Math.max(0, data.amount - undocumented);
  const newAmountPaid = invoice.amountPaid + newPaymentPortion;
  const newStatus = invoiceStatusAfterPayment(invoice.status, newAmountPaid, invoice.total);
  const issued = shouldIssueFinalInvoiceNumber({
    invoiceNumber: invoice.invoiceNumber,
    nextAmountPaid: newAmountPaid,
    total: invoice.total,
  });
  let invoiceIssue: InvoiceIssueMeta | null = null;

  const receipt = await withFinalInvoiceNumber(issued, invoice.currency, (finalInvoiceNumber) =>
    prisma.$transaction(async (tx) => {
      const needsInvoiceUpdate =
        newAmountPaid !== invoice.amountPaid ||
        newStatus !== invoice.status ||
        Boolean(finalInvoiceNumber);
      if (needsInvoiceUpdate) {
        await tx.invoice.update({
          where: { id: invoiceId },
          data: {
            amountPaid: newAmountPaid,
            status: newStatus,
            ...(finalInvoiceNumber ? { invoiceNumber: finalInvoiceNumber } : {}),
          },
        });
        if (finalInvoiceNumber) {
          invoiceIssue = {
            invoiceId,
            oldInvoiceNumber: invoice.invoiceNumber,
            newInvoiceNumber: finalInvoiceNumber,
          };
        }
      }

      return tx.paymentReceipt.create({
        data: {
          receiptNumber,
          invoiceId,
          clientId: invoice.clientId,
          userId: ownerId,
          amount: data.amount,
          currency: invoice.currency,
          paymentMethod: data.paymentMethod,
          transactionRef: data.transactionRef?.trim() || null,
          paymentDate,
          notes: data.notes?.trim() || null,
        },
      });
    }),
  );

  if (issued) {
    await syncInterCompanyPurchaseForInvoice(invoiceId);
  }

  return { success: true as const, data: receipt, invoiceIssue };
}

export async function createPaymentReceiptsBatch(
  invoiceId: string,
  items: Array<{
    amount: number;
    paymentMethod: PaymentMethod;
    transactionRef?: string;
    paymentDate: string;
    notes?: string;
  }>,
) {
  await requireSession();
  const ownerId = await getOwnerUserId();

  if (!Array.isArray(items) || items.length === 0) {
    return { success: false as const, error: "No receipt items provided" };
  }
  if (items.length > 20) {
    return { success: false as const, error: "Too many splits (max 20)" };
  }

  const parsed: Array<{
    amount: number;
    paymentMethod: PaymentMethod;
    transactionRef: string | null;
    paymentDate: Date;
    notes: string | null;
  }> = [];

  for (const item of items) {
    if (!Number.isFinite(item.amount) || item.amount <= 0) {
      return { success: false as const, error: "Each split amount must be positive" };
    }
    const paymentDate = new Date(item.paymentDate);
    if (Number.isNaN(paymentDate.getTime())) {
      return { success: false as const, error: "Invalid payment date" };
    }
    parsed.push({
      amount: item.amount,
      paymentMethod: item.paymentMethod,
      transactionRef: item.transactionRef?.trim() || null,
      paymentDate,
      notes: item.notes?.trim() || null,
    });
  }

  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: { client: true },
  });

  if (!invoice) return { success: false as const, error: "Invoice not found" };
  if (invoice.userId !== ownerId) return { success: false as const, error: "Unauthorized" };
  if (invoice.status === InvoiceStatus.CANCELLED) {
    return { success: false as const, error: "Cannot record payment on archived invoice" };
  }

  const receiptedAgg = await prisma.paymentReceipt.aggregate({
    where: { invoiceId },
    _sum: { amount: true },
  });
  const receiptedAmount = receiptedAgg._sum.amount ?? 0;
  const undocumented = Math.max(0, invoice.amountPaid - receiptedAmount);
  const remaining = Math.max(0, invoice.total - invoice.amountPaid);
  const cap = undocumented + remaining;

  if (cap <= 1e-4) {
    return { success: false as const, error: "All payments already documented" };
  }

  const totalAmount = parsed.reduce((s, p) => s + p.amount, 0);
  if (totalAmount > cap + 1e-4) {
    return { success: false as const, error: "Total split exceeds remaining balance" };
  }

  // generateNumber runs its own transaction; reserve all numbers up front to avoid nesting.
  const receiptNumbers: string[] = [];
  for (let i = 0; i < parsed.length; i++) {
    receiptNumbers.push(await generateNumber("receipt"));
  }

  const newPaymentPortion = Math.max(0, totalAmount - undocumented);
  const newAmountPaid = invoice.amountPaid + newPaymentPortion;
  const newStatus = invoiceStatusAfterPayment(invoice.status, newAmountPaid, invoice.total);
  const issued = shouldIssueFinalInvoiceNumber({
    invoiceNumber: invoice.invoiceNumber,
    nextAmountPaid: newAmountPaid,
    total: invoice.total,
  });
  let invoiceIssue: InvoiceIssueMeta | null = null;

  const receipts = await withFinalInvoiceNumber(issued, invoice.currency, (finalInvoiceNumber) =>
    prisma.$transaction(async (tx) => {
      const needsInvoiceUpdate =
        newAmountPaid !== invoice.amountPaid ||
        newStatus !== invoice.status ||
        Boolean(finalInvoiceNumber);
      if (needsInvoiceUpdate) {
        await tx.invoice.update({
          where: { id: invoiceId },
          data: {
            amountPaid: newAmountPaid,
            status: newStatus,
            ...(finalInvoiceNumber ? { invoiceNumber: finalInvoiceNumber } : {}),
          },
        });
        if (finalInvoiceNumber) {
          invoiceIssue = {
            invoiceId,
            oldInvoiceNumber: invoice.invoiceNumber,
            newInvoiceNumber: finalInvoiceNumber,
          };
        }
      }

      const created = [];
      for (let i = 0; i < parsed.length; i++) {
        const p = parsed[i];
        const r = await tx.paymentReceipt.create({
          data: {
            receiptNumber: receiptNumbers[i],
            invoiceId,
            clientId: invoice.clientId,
            userId: ownerId,
            amount: p.amount,
            currency: invoice.currency,
            paymentMethod: p.paymentMethod,
            transactionRef: p.transactionRef,
            paymentDate: p.paymentDate,
            notes: p.notes,
          },
        });
        created.push(r);
      }
      return created;
    }),
  );

  if (issued) {
    await syncInterCompanyPurchaseForInvoice(invoiceId);
  }

  return { success: true as const, data: receipts, invoiceIssue };
}

export async function getPaymentReceipts(invoiceId: string) {
  await requireSession();
  const ownerId = await getOwnerUserId();

  const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!invoice || invoice.userId !== ownerId) {
    return { success: false as const, error: "Invoice not found" };
  }

  const receipts = await prisma.paymentReceipt.findMany({
    where: { invoiceId },
    orderBy: [{ paymentDate: "asc" }, { createdAt: "asc" }],
  });

  return { success: true as const, data: receipts };
}

export async function getPaymentReceiptForPdf(id: string) {
  await requireSession();
  const ownerId = await getOwnerUserId();

  const receipt = await prisma.paymentReceipt.findUnique({
    where: { id },
    include: {
      invoice: {
        include: { client: true },
      },
      client: true,
    },
  });

  if (!receipt) return { success: false as const, error: "Receipt not found" };
  if (receipt.userId !== ownerId) return { success: false as const, error: "Unauthorized" };

  const settings = await prisma.companySettings.findFirst();

  return { success: true as const, data: { receipt, settings } };
}

export async function updatePaymentReceipt(
  receiptId: string,
  data: {
    paymentMethod?: PaymentMethod;
    paymentDate?: string;
    notes?: string | null;
  },
) {
  await requireSession();
  const ownerId = await getOwnerUserId();

  const receipt = await prisma.paymentReceipt.findUnique({
    where: { id: receiptId },
    include: { invoice: true },
  });

  if (!receipt) return { success: false as const, error: "Receipt not found" };
  if (receipt.userId !== ownerId) return { success: false as const, error: "Unauthorized" };
  if (receipt.invoice.status === InvoiceStatus.CANCELLED) {
    return { success: false as const, error: "Cannot edit receipt on archived invoice" };
  }

  const patch: {
    paymentMethod?: PaymentMethod;
    paymentDate?: Date;
    notes?: string | null;
  } = {};

  if (data.paymentMethod !== undefined) {
    patch.paymentMethod = data.paymentMethod;
  }

  if (data.paymentDate !== undefined) {
    const paymentDate = new Date(data.paymentDate);
    if (Number.isNaN(paymentDate.getTime())) {
      return { success: false as const, error: "Invalid payment date" };
    }
    patch.paymentDate = paymentDate;
  }

  if (data.notes !== undefined) {
    patch.notes = data.notes?.trim() || null;
  }

  if (Object.keys(patch).length === 0) {
    return { success: false as const, error: "No changes provided" };
  }

  const updated = await prisma.paymentReceipt.update({
    where: { id: receiptId },
    data: patch,
  });

  return { success: true as const, data: updated };
}
