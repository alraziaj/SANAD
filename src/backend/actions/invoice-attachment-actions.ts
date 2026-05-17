"use server";

import { prisma } from "@/backend/prisma";
import { getOwnerUserId } from "@/backend/auth-utils";
import { deleteInvoiceAttachmentFile } from "@/backend/invoice-attachments/storage";

export async function getInvoiceAttachments(invoiceId: string) {
  const ownerId = await getOwnerUserId();

  const inv = await prisma.invoice.findFirst({
    where: { id: invoiceId, userId: ownerId, deletedAt: null },
    select: { id: true },
  });
  if (!inv) {
    return { success: false as const, error: "الفاتورة غير موجودة." };
  }

  const rows = await prisma.invoiceAttachment.findMany({
    where: { invoiceId, userId: ownerId },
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

export async function deleteInvoiceAttachment(invoiceId: string, attachmentId: string) {
  const ownerId = await getOwnerUserId();

  const row = await prisma.invoiceAttachment.findFirst({
    where: {
      id: attachmentId,
      invoiceId,
      userId: ownerId,
    },
  });
  if (!row) {
    return { success: false as const, error: "المستند غير موجود." };
  }

  await prisma.invoiceAttachment.delete({ where: { id: attachmentId } });

  await deleteInvoiceAttachmentFile(row.storageKey);

  return { success: true as const };
}
