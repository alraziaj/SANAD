import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { getOwnerUserId } from "@/backend/auth-utils";
import { presignInvoiceAttachmentUrl, readInvoiceAttachment } from "@/backend/invoice-attachments/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; attachmentId: string }> };

export async function GET(request: NextRequest, context: Params) {
  try {
    const ownerId = await getOwnerUserId(request.headers);
    const { id: invoiceId, attachmentId } = await context.params;
    if (!invoiceId?.trim() || !attachmentId?.trim()) {
      return NextResponse.json({ error: "معرّف غير صالح." }, { status: 400 });
    }

    const row = await prisma.invoiceAttachment.findFirst({
      where: {
        id: attachmentId.trim(),
        invoiceId: invoiceId.trim(),
        userId: ownerId,
      },
    });
    if (!row) {
      return NextResponse.json({ error: "غير موجود." }, { status: 404 });
    }

    const download = request.nextUrl.searchParams.get("download") === "1";
    const encoded = encodeURIComponent(row.originalName.replace(/"/g, "_"));

    const presigned = await presignInvoiceAttachmentUrl({
      storageKey: row.storageKey,
      originalName: row.originalName,
      mimeType: row.mimeType,
      download,
    });
    if (presigned) {
      return NextResponse.redirect(presigned, { status: 302 });
    }

    const data = await readInvoiceAttachment(row.storageKey);

    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": row.mimeType || "application/octet-stream",
        "Content-Length": String(data.length),
        "Content-Disposition": download
          ? `attachment; filename*=UTF-8''${encoded}`
          : `inline; filename*=UTF-8''${encoded}`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (e) {
    if (e instanceof Error && e.message === "Unauthorized") {
      return NextResponse.json({ error: "غير مصرّح." }, { status: 401 });
    }
    console.error("[invoice attachment GET]", e);
    return NextResponse.json({ error: "تعذر قراءة الملف." }, { status: 500 });
  }
}
