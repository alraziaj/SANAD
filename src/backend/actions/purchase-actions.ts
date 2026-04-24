"use server";

import { prisma } from "@/backend/prisma";
import { getOwnerUserId } from "@/backend/auth-utils";
import { purchaseSchema } from "@/frontend/validations/purchase";
import { generateNumber } from "./numbering";
import { unlink } from "fs/promises";
import { fsPathForStorageKey } from "@/backend/purchase-attachments/paths";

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

  const { items, notes, ...rest } = parsed.data;
  const subtotal = items.reduce((s, it) => s + it.quantity * it.unitPrice, 0);
  const taxAmount = subtotal * (rest.taxRate / 100);
  const total = subtotal + taxAmount;

  const purchaseNumber = await generateNumber("purchase", { currency: rest.currency });

  const row = await prisma.purchase.create({
    data: {
      user: { connect: { id: ownerId } },
      purchaseNumber,
      supplierName: rest.supplierName.trim(),
      issueDate: rest.issueDate,
      currency: rest.currency,
      taxRate: rest.taxRate,
      notes: notes?.trim() || null,
      subtotal,
      taxAmount,
      total,
      items: {
        create: items.map((it, idx) => ({
          description: it.description.trim(),
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          total: it.quantity * it.unitPrice,
          sortOrder: it.sortOrder ?? idx,
        })),
      },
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

  const { items, notes, ...rest } = parsed.data;
  const subtotal = items.reduce((s, it) => s + it.quantity * it.unitPrice, 0);
  const taxAmount = subtotal * (rest.taxRate / 100);
  const total = subtotal + taxAmount;

  const row = await prisma.$transaction(async (tx) => {
    await tx.purchaseItem.deleteMany({ where: { purchaseId: id } });
    return tx.purchase.update({
      where: { id },
      data: {
        supplierName: rest.supplierName.trim(),
        issueDate: rest.issueDate,
        currency: rest.currency,
        taxRate: rest.taxRate,
        notes: notes?.trim() || null,
        subtotal,
        taxAmount,
        total,
        items: {
          create: items.map((it, idx) => ({
            description: it.description.trim(),
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            total: it.quantity * it.unitPrice,
            sortOrder: it.sortOrder ?? idx,
          })),
        },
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

