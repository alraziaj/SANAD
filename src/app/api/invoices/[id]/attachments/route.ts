import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import {
  extensionForMime,
  INVOICE_ATTACHMENT_MAX_BYTES,
  INVOICE_ATTACHMENT_MAX_PER_INVOICE,
  isAllowedInvoiceAttachmentMime,
} from "@/backend/invoice-attachments/config";
import { saveInvoiceAttachment } from "@/backend/invoice-attachments/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Params = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: Params) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);
    const { id: invoiceId } = await context.params;
    if (!invoiceId?.trim()) {
      return NextResponse.json({ error: "معرّف الفاتورة مفقود." }, { status: 400 });
    }

    const invoice = await prisma.invoice.findFirst({
      where: { id: invoiceId.trim(), userId: ownerId, deletedAt: null },
      select: { id: true },
    });
    if (!invoice) {
      return NextResponse.json({ error: "الفاتورة غير موجودة." }, { status: 404 });
    }

    const count = await prisma.invoiceAttachment.count({
      where: { invoiceId: invoice.id, userId: ownerId },
    });
    if (count >= INVOICE_ATTACHMENT_MAX_PER_INVOICE) {
      return NextResponse.json(
        {
          error: `بلغت الحد الأقصى للمستندات المرافقة (${INVOICE_ATTACHMENT_MAX_PER_INVOICE} ملفات).`,
        },
        { status: 400 },
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "لم يُرفع أي ملف." }, { status: 400 });
    }

    const mimeType = (file.type || "application/octet-stream").trim().toLowerCase();
    if (!isAllowedInvoiceAttachmentMime(mimeType)) {
      return NextResponse.json(
        { error: "يُسمح فقط بملفات PDF أو صور (JPEG، PNG، WebP)." },
        { status: 400 },
      );
    }

    if (file.size > INVOICE_ATTACHMENT_MAX_BYTES) {
      return NextResponse.json(
        { error: `الملف أكبر من الحد المسموح (${Math.round(INVOICE_ATTACHMENT_MAX_BYTES / (1024 * 1024))} ميجابايت لكل ملف).` },
        { status: 400 },
      );
    }

    const ext = extensionForMime(mimeType);
    if (!ext) {
      return NextResponse.json({ error: "نوع الملف غير مدعوم." }, { status: 400 });
    }

    const attachmentId = randomUUID();
    const storageKey = `${ownerId}/${invoice.id}/${attachmentId}${ext}`;

    const buf = Buffer.from(await file.arrayBuffer());
    await saveInvoiceAttachment(storageKey, buf, mimeType);

    const originalName = file.name.trim().slice(0, 240) || `file${ext}`;

    try {
      const created = await prisma.invoiceAttachment.create({
        data: {
          id: attachmentId,
          invoiceId: invoice.id,
          userId: ownerId,
          originalName,
          mimeType,
          sizeBytes: file.size,
          storageKey,
        },
        select: {
          id: true,
          originalName: true,
          mimeType: true,
          sizeBytes: true,
          createdAt: true,
        },
      });
      return NextResponse.json({ success: true, attachment: created });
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
            "تعذر رفع الملف إلى S3 بسبب صلاحيات AWS (AccessDenied). تأكد أن المستخدم/الدور لديه إذن s3:PutObject على مسار invoice-attachments داخل الـBucket.",
        },
        { status: 403 },
      );
    }
    console.error("[invoice attachment upload]", e);
    return NextResponse.json({ error: "تعذر حفظ الملف." }, { status: 500 });
  }
}
