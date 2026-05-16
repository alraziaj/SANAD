"use server";

import { prisma } from "@/backend/prisma";
import { getOwnerUserId } from "@/backend/auth-utils";
import { deletePurchaseAttachmentFile } from "@/backend/purchase-attachments/storage";

export async function getPurchaseAttachments(purchaseId: string) {
  const ownerId = await getOwnerUserId();

  const row = await prisma.purchase.findFirst({
    where: { id: purchaseId, userId: ownerId, deletedAt: null },
    select: { id: true },
  });
  if (!row) {
    return { success: false as const, error: "المدفوعات غير موجودة." };
  }

  const rows = await prisma.purchaseAttachment.findMany({
    where: { purchaseId, userId: ownerId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      originalName: true,
      mimeType: true,
      sizeBytes: true,
      createdAt: true,
    },
  });

  return { success: true as const, data: rows };
}

export async function deletePurchaseAttachment(purchaseId: string, attachmentId: string) {
  const ownerId = await getOwnerUserId();

  const row = await prisma.purchaseAttachment.findFirst({
    where: { id: attachmentId, purchaseId, userId: ownerId },
  });
  if (!row) {
    return { success: false as const, error: "المستند غير موجود." };
  }

  await prisma.purchaseAttachment.delete({ where: { id: attachmentId } });

  await deletePurchaseAttachmentFile(row.storageKey);

  return { success: true as const };
}

