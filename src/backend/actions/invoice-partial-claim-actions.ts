"use server";

import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { proportionalClaimBreakdown, roundMoney } from "@/backend/invoice-claim-math";
import { InvoiceStatus } from "@/generated/prisma/enums";
import { z } from "zod";

const createPartialClaimSchema = z.object({
  claimTotal: z.coerce.number().positive("أدخل مبلغ المطالبة."),
  claimDate: z.string().trim().min(1, "أدخل التاريخ."),
  notes: z.string().trim().optional().nullable(),
});

export type InvoicePartialClaimRow = {
  id: string;
  claimDate: string;
  claimTotal: number;
  claimSubtotal: number;
  claimTaxAmount: number;
  currency: string;
  notes: string | null;
  createdAt: string;
};

export async function listInvoicePartialClaims(invoiceId: string) {
  await requireSession();
  const ownerId = await getOwnerUserId();

  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, userId: ownerId, deletedAt: null },
    select: { id: true },
  });
  if (!invoice) return { success: false as const, error: "الفاتورة غير موجودة." };

  const rows = await prisma.invoicePartialClaim.findMany({
    where: { invoiceId },
    orderBy: [{ claimDate: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      claimDate: true,
      claimTotal: true,
      claimSubtotal: true,
      claimTaxAmount: true,
      currency: true,
      notes: true,
      createdAt: true,
    },
  });

  return {
    success: true as const,
    data: rows.map((r) => ({
      ...r,
      claimDate: r.claimDate.toISOString(),
      createdAt: r.createdAt.toISOString(),
    })) satisfies InvoicePartialClaimRow[],
  };
}

export async function createInvoicePartialClaim(invoiceId: string, data: unknown) {
  await requireSession();
  const ownerId = await getOwnerUserId();

  const parsed = createPartialClaimSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };
  }

  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, userId: ownerId, deletedAt: null },
    include: { client: true },
  });
  if (!invoice) return { success: false as const, error: "الفاتورة غير موجودة." };
  if (invoice.status === InvoiceStatus.CANCELLED) {
    return { success: false as const, error: "لا يمكن إنشاء مطالبة على فاتورة ملغاة." };
  }

  const claimedAgg = await prisma.invoicePartialClaim.aggregate({
    where: { invoiceId },
    _sum: { claimTotal: true },
  });
  const alreadyClaimed = claimedAgg._sum.claimTotal ?? 0;
  const maxClaim = roundMoney(Math.max(0, invoice.total - alreadyClaimed));

  if (maxClaim <= 1e-4) {
    return { success: false as const, error: "تمت مطالبة كامل مبلغ الفاتورة مسبقاً." };
  }

  const claimTotalInput = roundMoney(parsed.data.claimTotal);
  if (claimTotalInput > maxClaim + 1e-4) {
    return {
      success: false as const,
      error: `مبلغ المطالبة يتجاوز المتبقي المسموح (${maxClaim.toFixed(2)} ${invoice.currency}).`,
    };
  }
  if (claimTotalInput > invoice.total + 1e-4) {
    return { success: false as const, error: "مبلغ المطالبة لا يمكن أن يتجاوز إجمالي الفاتورة." };
  }

  const claimDate = new Date(parsed.data.claimDate);
  if (Number.isNaN(claimDate.getTime())) {
    return { success: false as const, error: "تاريخ غير صالح." };
  }

  let breakdown;
  try {
    breakdown = proportionalClaimBreakdown(invoice, claimTotalInput);
  } catch (e) {
    return {
      success: false as const,
      error: e instanceof Error ? e.message : "تعذر حساب مبالغ المطالبة.",
    };
  }

  const claim = await prisma.invoicePartialClaim.create({
    data: {
      invoiceId,
      clientId: invoice.clientId,
      userId: ownerId,
      claimDate,
      currency: invoice.currency,
      invoiceTotal: invoice.total,
      invoiceSubtotal: invoice.subtotal,
      invoiceTaxAmount: invoice.taxAmount,
      taxRate: invoice.taxRate,
      claimSubtotal: breakdown.claimSubtotal,
      claimTaxAmount: breakdown.claimTaxAmount,
      claimTotal: breakdown.claimTotal,
      notes: parsed.data.notes?.trim() || null,
    },
  });

  return { success: true as const, data: { id: claim.id } };
}

export async function getInvoicePartialClaimForPdf(claimId: string) {
  await requireSession();
  const ownerId = await getOwnerUserId();

  const claim = await prisma.invoicePartialClaim.findFirst({
    where: { id: claimId, userId: ownerId },
    include: {
      invoice: {
        select: {
          invoiceNumber: true,
          issueDate: true,
          total: true,
          subtotal: true,
          taxAmount: true,
          taxRate: true,
          amountPaid: true,
          currency: true,
        },
      },
      client: {
        select: { name: true, company: true, phone: true, taxId: true },
      },
    },
  });

  if (!claim) return { success: false as const, error: "المطالبة غير موجودة." };

  const claimedAgg = await prisma.invoicePartialClaim.aggregate({
    where: { invoiceId: claim.invoiceId },
    _sum: { claimTotal: true },
  });
  const totalClaimed = claimedAgg._sum.claimTotal ?? 0;
  const unclaimedBalance = roundMoney(Math.max(0, claim.invoice.total - totalClaimed));
  const balanceDue = roundMoney(Math.max(0, claim.invoice.total - claim.invoice.amountPaid));

  return {
    success: true as const,
    data: {
      claim,
      totalClaimed,
      unclaimedBalance,
      balanceDue,
    },
  };
}
