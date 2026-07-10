import { prisma } from "@/backend/prisma";
import {
  PURCHASE_ATTACHMENT_MAX_PER_PURCHASE,
} from "@/backend/purchase-attachments/config";
import { extractReferencedSalesInvoiceNumber } from "@/backend/purchases/linked-sales-invoice-item";

export type DuplicatePurchaseSide = {
  purchaseId: string;
  purchaseNumber: string;
  subtotal: number;
  total: number;
  attachmentCount: number;
  currency: string;
};

export type DuplicatePurchaseGroup = {
  invoiceId: string;
  invoiceNumber: string;
  duplicate: DuplicatePurchaseSide;
  linked: DuplicatePurchaseSide;
};

function safeNum(n: unknown): number {
  const x = Number(n);
  return Number.isFinite(x) ? x : 0;
}

function purchaseAttachmentCount(
  attachments: Array<{ id: string }>,
  includeLinkedSalesInvoice: boolean,
): number {
  return attachments.length + (includeLinkedSalesInvoice ? 1 : 0);
}

export async function listDuplicatePurchaseGroups(ownerId: string): Promise<DuplicatePurchaseGroup[]> {
  const [linkedPurchases, standalonePurchases, invoicesByNumber] = await Promise.all([
    prisma.purchase.findMany({
      where: {
        userId: ownerId,
        deletedAt: null,
        duplicateKeptAt: null,
        linkedSalesInvoiceId: { not: null },
      },
      select: {
        id: true,
        purchaseNumber: true,
        subtotal: true,
        total: true,
        currency: true,
        linkedSalesInvoiceId: true,
        attachments: { select: { id: true } },
        linkedSalesInvoice: {
          select: { id: true, invoiceNumber: true },
        },
      },
    }),
    prisma.purchase.findMany({
      where: {
        userId: ownerId,
        deletedAt: null,
        duplicateKeptAt: null,
        linkedSalesInvoiceId: null,
      },
      select: {
        id: true,
        purchaseNumber: true,
        subtotal: true,
        total: true,
        currency: true,
        notes: true,
        items: { select: { description: true } },
        attachments: { select: { id: true } },
      },
    }),
    prisma.invoice.findMany({
      where: { userId: ownerId, deletedAt: null },
      select: { id: true, invoiceNumber: true },
    }),
  ]);

  const linkedByInvoiceId = new Map(
    linkedPurchases
      .filter((p) => p.linkedSalesInvoiceId)
      .map((p) => [p.linkedSalesInvoiceId!, p] as const),
  );
  const invoiceIdByNumber = new Map(
    invoicesByNumber.map((inv) => [inv.invoiceNumber.trim().toUpperCase(), inv.id] as const),
  );

  const groups: DuplicatePurchaseGroup[] = [];
  const seenDuplicateIds = new Set<string>();

  for (const duplicate of standalonePurchases) {
    const refNumber = extractReferencedSalesInvoiceNumber(duplicate);
    if (!refNumber) continue;

    const invoiceId = invoiceIdByNumber.get(refNumber.trim().toUpperCase());
    if (!invoiceId) continue;

    const linked = linkedByInvoiceId.get(invoiceId);
    if (!linked) continue;
    if (seenDuplicateIds.has(duplicate.id)) continue;
    seenDuplicateIds.add(duplicate.id);

    const invoiceNumber = linked.linkedSalesInvoice?.invoiceNumber ?? refNumber;
    groups.push({
      invoiceId,
      invoiceNumber,
      duplicate: {
        purchaseId: duplicate.id,
        purchaseNumber: duplicate.purchaseNumber,
        subtotal: safeNum(duplicate.subtotal),
        total: safeNum(duplicate.total),
        attachmentCount: purchaseAttachmentCount(duplicate.attachments, false),
        currency: String(duplicate.currency ?? "SAR").trim().toUpperCase(),
      },
      linked: {
        purchaseId: linked.id,
        purchaseNumber: linked.purchaseNumber,
        subtotal: safeNum(linked.subtotal),
        total: safeNum(linked.total),
        attachmentCount: purchaseAttachmentCount(linked.attachments, true),
        currency: String(linked.currency ?? "SAR").trim().toUpperCase(),
      },
    });
  }

  groups.sort((a, b) => a.invoiceNumber.localeCompare(b.invoiceNumber));
  return groups;
}

export async function keepDuplicatePurchase(ownerId: string, duplicatePurchaseId: string) {
  const row = await prisma.purchase.findFirst({
    where: {
      id: duplicatePurchaseId,
      userId: ownerId,
      deletedAt: null,
      linkedSalesInvoiceId: null,
    },
    select: { id: true },
  });
  if (!row) return { success: false as const, error: "المدفوعات غير موجودة أو غير مؤهلة." };

  await prisma.purchase.update({
    where: { id: duplicatePurchaseId },
    data: { duplicateKeptAt: new Date() },
  });
  return { success: true as const };
}

export async function deleteDuplicatePurchase(ownerId: string, duplicatePurchaseId: string) {
  const existing = await prisma.purchase.findFirst({
    where: {
      id: duplicatePurchaseId,
      userId: ownerId,
      deletedAt: null,
      linkedSalesInvoiceId: null,
    },
    select: { id: true },
  });
  if (!existing) return { success: false as const, error: "المدفوعات غير موجودة أو غير مؤهلة." };

  await prisma.purchase.update({
    where: { id: duplicatePurchaseId },
    data: { deletedAt: new Date() },
  });
  return { success: true as const };
}

export async function deleteDuplicatePurchaseAndTransferAttachments(
  ownerId: string,
  duplicatePurchaseId: string,
  linkedPurchaseId: string,
) {
  const [duplicate, linked] = await Promise.all([
    prisma.purchase.findFirst({
      where: {
        id: duplicatePurchaseId,
        userId: ownerId,
        deletedAt: null,
        linkedSalesInvoiceId: null,
      },
      include: { attachments: true },
    }),
    prisma.purchase.findFirst({
      where: {
        id: linkedPurchaseId,
        userId: ownerId,
        deletedAt: null,
        linkedSalesInvoiceId: { not: null },
      },
      include: { attachments: true },
    }),
  ]);

  if (!duplicate) return { success: false as const, error: "المدفوعات المكررة غير موجودة." };
  if (!linked) return { success: false as const, error: "المدفوعات المرتبطة غير موجودة." };

  const targetCount = linked.attachments.length + 1;
  const incoming = duplicate.attachments.length;
  if (targetCount + incoming > PURCHASE_ATTACHMENT_MAX_PER_PURCHASE) {
    return {
      success: false as const,
      error: `تجاوز حد المرفقات (${PURCHASE_ATTACHMENT_MAX_PER_PURCHASE}) على المدفوعات المرتبطة.`,
    };
  }

  await prisma.$transaction(async (tx) => {
    if (duplicate.attachments.length > 0) {
      await tx.purchaseAttachment.updateMany({
        where: { purchaseId: duplicate.id, userId: ownerId },
        data: { purchaseId: linked.id },
      });
    }
    await tx.purchase.update({
      where: { id: duplicate.id },
      data: { deletedAt: new Date() },
    });
  });

  return { success: true as const, transferred: incoming };
}
