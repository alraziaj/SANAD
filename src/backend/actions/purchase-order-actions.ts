"use server";

import { prisma } from "@/backend/prisma";
import { getOwnerUserId } from "@/backend/auth-utils";
import { generateNumber } from "./numbering";

export type PoLineInput = {
  description: string;
  quantity: number;
  unitPrice: number | null;
  sortOrder: number;
};

export type CreatePurchaseOrderInput = {
  companyType: "SAUDI" | "BAHRAIN" | "CUSTOM";
  customCompanyName?: string;
  supplierName: string;
  supplierPhone?: string;
  supplierEmail?: string;
  supplierAddress?: string;
  supplierContact?: string;
  currency: string;
  issueDate: string;
  taxRate: number;
  notes?: string;
  items: PoLineInput[];
};

function safeNum(n: unknown): number {
  const x = typeof n === "number" ? n : Number(n);
  return Number.isFinite(x) ? x : 0;
}

function computeTotals(
  items: PoLineInput[],
  taxRate: number,
): { subtotal: number; taxAmount: number; total: number } {
  const subtotal = items.reduce((s, it) => {
    const qty = Math.max(0, safeNum(it.quantity));
    const price = it.unitPrice !== null && it.unitPrice !== undefined ? Math.max(0, safeNum(it.unitPrice)) : 0;
    return s + qty * price;
  }, 0);
  const rate = Math.max(0, safeNum(taxRate));
  const taxAmount = (subtotal * rate) / 100;
  return { subtotal, taxAmount, total: subtotal + taxAmount };
}

function buildItemsCreate(items: PoLineInput[]) {
  return items
    .filter((it) => it.description.trim())
    .map((it, i) => {
      const qty = Math.max(0, safeNum(it.quantity));
      const price =
        it.unitPrice !== null && it.unitPrice !== undefined ? Math.max(0, safeNum(it.unitPrice)) : null;
      return {
        description: it.description.trim(),
        quantity: qty,
        unitPrice: price,
        total: qty * (price ?? 0),
        sortOrder: i,
      };
    });
}

export async function createPurchaseOrder(input: CreatePurchaseOrderInput) {
  try {
    const userId = await getOwnerUserId();
    const currency = (input.currency || "SAR").trim().toUpperCase();
    const poNumber = await generateNumber("purchaseOrder", { currency });
    const { subtotal, taxAmount, total } = computeTotals(input.items, input.taxRate);

    const po = await prisma.purchaseOrder.create({
      data: {
        poNumber,
        userId,
        companyType: input.companyType,
        customCompanyName: input.customCompanyName?.trim() || null,
        supplierName: input.supplierName.trim(),
        supplierPhone: input.supplierPhone?.trim() || null,
        supplierEmail: input.supplierEmail?.trim() || null,
        supplierAddress: input.supplierAddress?.trim() || null,
        supplierContact: input.supplierContact?.trim() || null,
        currency,
        issueDate: new Date(input.issueDate),
        taxRate: safeNum(input.taxRate),
        subtotal,
        taxAmount,
        total,
        notes: input.notes?.trim() || null,
        items: { create: buildItemsCreate(input.items) },
      },
      include: { items: { orderBy: { sortOrder: "asc" } } },
    });

    return { success: true as const, data: po };
  } catch (e) {
    return { success: false as const, error: (e as Error).message };
  }
}

export async function updatePurchaseOrder(id: string, input: CreatePurchaseOrderInput) {
  try {
    const userId = await getOwnerUserId();
    const { subtotal, taxAmount, total } = computeTotals(input.items, input.taxRate);

    await prisma.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: id } });

    const po = await prisma.purchaseOrder.update({
      where: { id, userId },
      data: {
        companyType: input.companyType,
        customCompanyName: input.customCompanyName?.trim() || null,
        supplierName: input.supplierName.trim(),
        supplierPhone: input.supplierPhone?.trim() || null,
        supplierEmail: input.supplierEmail?.trim() || null,
        supplierAddress: input.supplierAddress?.trim() || null,
        supplierContact: input.supplierContact?.trim() || null,
        currency: (input.currency || "SAR").trim().toUpperCase(),
        issueDate: new Date(input.issueDate),
        taxRate: safeNum(input.taxRate),
        subtotal,
        taxAmount,
        total,
        notes: input.notes?.trim() || null,
        items: { create: buildItemsCreate(input.items) },
      },
      include: { items: { orderBy: { sortOrder: "asc" } } },
    });

    return { success: true as const, data: po };
  } catch (e) {
    return { success: false as const, error: (e as Error).message };
  }
}

export async function getPurchaseOrders(opts: { limit?: number } = {}) {
  try {
    const userId = await getOwnerUserId();
    const pos = await prisma.purchaseOrder.findMany({
      where: { userId, deletedAt: null },
      include: { items: { orderBy: { sortOrder: "asc" } } },
      orderBy: { createdAt: "desc" },
      take: opts.limit ?? 200,
    });
    return { success: true as const, data: { data: pos } };
  } catch (e) {
    return { success: false as const, error: (e as Error).message };
  }
}

export async function deletePurchaseOrder(id: string) {
  try {
    const userId = await getOwnerUserId();
    await prisma.purchaseOrder.update({
      where: { id, userId },
      data: { deletedAt: new Date() },
    });
    return { success: true as const };
  } catch (e) {
    return { success: false as const, error: (e as Error).message };
  }
}
