"use server";

import { prisma } from "@/backend/prisma";
import { getOwnerUserId } from "@/backend/auth-utils";
import { purchaseSchema } from "@/frontend/validations/purchase";
import { generateNumber } from "./numbering";
import { unlink } from "fs/promises";
import { fsPathForStorageKey } from "@/backend/purchase-attachments/paths";

function computeInclusiveTax(totalAmount: number, taxRate: number): { subtotal: number; taxAmount: number; total: number } {
  const total = Math.max(0, Number(totalAmount) || 0);
  const rate = Math.max(0, Number(taxRate) || 0);
  if (!Number.isFinite(total) || !Number.isFinite(rate) || total <= 0 || rate <= 0) {
    return { subtotal: total, taxAmount: 0, total };
  }
  const divisor = 1 + rate / 100;
  const subtotal = total / divisor;
  const taxAmount = total - subtotal;
  return { subtotal, taxAmount, total };
}

export async function getPurchases(params?: { page?: number; limit?: number }) {
  const ownerId = await getOwnerUserId();
  const page = params?.page || 1;
  const limit = params?.limit || 50;
  const skip = (page - 1) * limit;

  const [rows, total] = await Promise.all([
    prisma.purchase.findMany({
      where: { userId: ownerId },
      include: { items: { orderBy: { sortOrder: "asc" } }, attachments: true },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.purchase.count({ where: { userId: ownerId } }),
  ]);

  return { success: true as const, data: { data: rows, total, pages: Math.ceil(total / limit), page } };
}

export async function getPurchase(id: string) {
  const ownerId = await getOwnerUserId();
  const row = await prisma.purchase.findFirst({
    where: { id, userId: ownerId },
    include: { items: { orderBy: { sortOrder: "asc" } }, attachments: true },
  });
  if (!row) return { success: false as const, error: "Purchase not found" };
  return { success: true as const, data: row };
}

export async function createPurchase(data: unknown) {
  const ownerId = await getOwnerUserId();
  const parsed = purchaseSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const { notes, totalAmount, ...rest } = parsed.data;
  const calc = computeInclusiveTax(totalAmount, rest.taxRate);

  const purchaseNumber = await generateNumber("purchase", { currency: rest.currency });

  const row = await prisma.purchase.create({
    data: {
      user: { connect: { id: ownerId } },
      purchaseNumber,
      supplierName: rest.supplierName.trim(),
      issueDate: rest.issueDate,
      currency: rest.currency,
      paymentType: rest.paymentType,
      entryType: rest.entryType,
      taxRate: rest.taxRate,
      notes: notes?.trim() || null,
      subtotal: calc.subtotal,
      taxAmount: calc.taxAmount,
      total: calc.total,
      items: { create: [] },
    },
    include: { items: true, attachments: true },
  });

  return { success: true as const, data: row };
}

export async function updatePurchase(id: string, data: unknown) {
  const ownerId = await getOwnerUserId();
  const existing = await prisma.purchase.findFirst({ where: { id, userId: ownerId }, select: { id: true } });
  if (!existing) return { success: false as const, error: "Purchase not found" };

  const parsed = purchaseSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const { notes, totalAmount, ...rest } = parsed.data;
  const calc = computeInclusiveTax(totalAmount, rest.taxRate);

  const row = await prisma.$transaction(async (tx) => {
    await tx.purchaseItem.deleteMany({ where: { purchaseId: id } });
    return tx.purchase.update({
      where: { id },
      data: {
        supplierName: rest.supplierName.trim(),
        issueDate: rest.issueDate,
        currency: rest.currency,
        paymentType: rest.paymentType,
        entryType: rest.entryType,
        taxRate: rest.taxRate,
        notes: notes?.trim() || null,
        subtotal: calc.subtotal,
        taxAmount: calc.taxAmount,
        total: calc.total,
        items: { create: [] },
      },
      include: { items: true, attachments: true },
    });
  });

  return { success: true as const, data: row };
}

export async function deletePurchase(id: string) {
  const ownerId = await getOwnerUserId();
  const existing = await prisma.purchase.findFirst({
    where: { id, userId: ownerId },
    include: { attachments: true },
  });
  if (!existing) return { success: false as const, error: "فاتورة الشراء غير موجودة." };

  // Delete DB rows first; then best-effort delete files.
  await prisma.$transaction(async (tx) => {
    await tx.purchaseAttachment.deleteMany({ where: { purchaseId: id, userId: ownerId } });
    await tx.purchaseItem.deleteMany({ where: { purchaseId: id } });
    await tx.purchase.delete({ where: { id } });
  });

  for (const att of existing.attachments ?? []) {
    const storageKey = (att as unknown as { storageKey?: string | null }).storageKey;
    if (!storageKey) continue;
    try {
      await unlink(fsPathForStorageKey(storageKey));
    } catch {
      /* ignore */
    }
  }

  return { success: true as const };
}

