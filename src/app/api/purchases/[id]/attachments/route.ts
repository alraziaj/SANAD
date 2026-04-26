import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import {
  extensionForMime,
  PURCHASE_ATTACHMENT_MAX_BYTES,
  PURCHASE_ATTACHMENT_MAX_PER_PURCHASE,
  isAllowedPurchaseAttachmentMime,
} from "@/backend/purchase-attachments/config";
import { purchaseAttachmentsUseS3, savePurchaseAttachment } from "@/backend/purchase-attachments/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: Params) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);
    const { id: purchaseId } = await context.params;
    if (!purchaseId?.trim()) {
      return NextResponse.json({ error: "معرّف المدفوعات مفقود." }, { status: 400 });
    }

    const purchase = await prisma.purchase.findFirst({
      where: { id: purchaseId.trim(), userId: ownerId },
      select: { id: true },
    });
    if (!purchase) {
      return NextResponse.json({ error: "المدفوعات غير موجودة." }, { status: 404 });
    }

    const count = await prisma.purchaseAttachment.count({
      where: { purchaseId: purchase.id, userId: ownerId },
    });
    if (count >= PURCHASE_ATTACHMENT_MAX_PER_PURCHASE) {
      return NextResponse.json(
        { error: `بلغت الحد الأقصى للمستندات المرافقة (${PURCHASE_ATTACHMENT_MAX_PER_PURCHASE} ملفات).` },
        { status: 400 },
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "لم يُرفع أي ملف." }, { status: 400 });
    }

    const mimeType = (file.type || "application/octet-stream").trim().toLowerCase();
    if (!isAllowedPurchaseAttachmentMime(mimeType)) {
      return NextResponse.json({ error: "يُسمح فقط بملفات PDF أو صور (JPEG، PNG، WebP)." }, { status: 400 });
    }

    if (file.size > PURCHASE_ATTACHMENT_MAX_BYTES) {
      return NextResponse.json(
        { error: `الملف أكبر من الحد المسموح (${Math.round(PURCHASE_ATTACHMENT_MAX_BYTES / (1024 * 1024))} ميجابايت لكل ملف).` },
        { status: 400 },
      );
    }

    const ext = extensionForMime(mimeType);
    if (!ext) return NextResponse.json({ error: "نوع الملف غير مدعوم." }, { status: 400 });

    const attachmentId = randomUUID();
    const storageKey = `${ownerId}/${purchase.id}/${attachmentId}${ext}`;
    const buf = Buffer.from(await file.arrayBuffer());
    await savePurchaseAttachment(storageKey, buf, mimeType);

    const originalName = file.name.trim().slice(0, 240) || `file${ext}`;

    try {
      const created = await prisma.purchaseAttachment.create({
        data: {
          id: attachmentId,
          purchaseId: purchase.id,
          userId: ownerId,
          originalName,
          mimeType,
          sizeBytes: file.size,
          storageKey,
        },
        select: { id: true, originalName: true, mimeType: true, sizeBytes: true, createdAt: true },
      });
      return NextResponse.json({
        success: true,
        attachment: created,
        storedIn: purchaseAttachmentsUseS3() ? "s3" : "local",
      });
    } catch (e) {
      throw e;
    }
  } catch (e) {
    if (e instanceof Error && e.message === "Unauthorized") {
      return NextResponse.json({ error: "غير مصرّح." }, { status: 401 });
    }
    const any = e as unknown as {
      name?: string;
      Code?: string;
      code?: string;
      $metadata?: { httpStatusCode?: number };
      message?: string;
    };
    const accessDenied =
      any?.name === "AccessDenied" ||
      any?.Code === "AccessDenied" ||
      any?.code === "AccessDenied" ||
      any?.$metadata?.httpStatusCode === 403 ||
      String(any?.message ?? "").includes("AccessDenied");
    if (accessDenied) {
      return NextResponse.json(
        {
          error:
            "تعذر رفع الملف إلى S3 بسبب صلاحيات AWS (AccessDenied). تأكد أن المستخدم/الدور لديه إذن s3:PutObject على مسار purchase-attachments داخل الـBucket.",
        },
        { status: 403 },
      );
    }
    console.error("[purchase attachment upload]", e);
    return NextResponse.json({ error: "تعذر حفظ الملف." }, { status: 500 });
  }
}

