"use server";

import { prisma } from "@/backend/prisma";
import { requireSession } from "@/backend/auth-utils";
import { unlink } from "fs/promises";
import { fsPathForStorageKey } from "@/backend/invoice-attachments/paths";

export async function getInvoiceAttachments(invoiceId: string) {
  const session = await requireSession();

  const inv = await prisma.invoice.findFirst({
    where: { id: invoiceId, userId: session.user.id },
    select: { id: true },
  });
  if (!inv) {
    return { success: false as const, error: "الفاتورة غير موجودة." };
  }

  const rows = await prisma.invoiceAttachment.findMany({
    where: { invoiceId, userId: session.user.id },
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
  const session = await requireSession();

  const row = await prisma.invoiceAttachment.findFirst({
    where: {
      id: attachmentId,
      invoiceId,
      userId: session.user.id,
    },
  });
  if (!row) {
    return { success: false as const, error: "المستند غير موجود." };
  }

  await prisma.invoiceAttachment.delete({ where: { id: attachmentId } });

  try {
    await unlink(fsPathForStorageKey(row.storageKey));
  } catch {
    /* ملف مفقود من القرص — تجاهل */
  }

  return { success: true as const };
}
