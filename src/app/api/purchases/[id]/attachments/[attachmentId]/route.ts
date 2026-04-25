import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { getOwnerUserId } from "@/backend/auth-utils";
import { presignPurchaseAttachmentUrl, readPurchaseAttachment } from "@/backend/purchase-attachments/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; attachmentId: string }> };

export async function GET(request: NextRequest, context: Params) {
  try {
    const ownerId = await getOwnerUserId(request.headers);
    const { id: purchaseId, attachmentId } = await context.params;
    if (!purchaseId?.trim() || !attachmentId?.trim()) {
      return NextResponse.json({ error: "معرّف غير صالح." }, { status: 400 });
    }

    const row = await prisma.purchaseAttachment.findFirst({
      where: {
        id: attachmentId.trim(),
        purchaseId: purchaseId.trim(),
        userId: ownerId,
      },
    });
    if (!row) {
      return NextResponse.json({ error: "غير موجود." }, { status: 404 });
    }

    const download = request.nextUrl.searchParams.get("download") === "1";
    const encoded = encodeURIComponent(row.originalName.replace(/"/g, "_"));

    const presigned = await presignPurchaseAttachmentUrl({
      storageKey: row.storageKey,
      originalName: row.originalName,
      mimeType: row.mimeType,
      download,
    });
    if (presigned) {
      return NextResponse.redirect(presigned, { status: 302 });
    }

    const data = await readPurchaseAttachment(row.storageKey);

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
    console.error("[purchase attachment GET]", e);
    return NextResponse.json({ error: "تعذر قراءة الملف." }, { status: 500 });
  }
}

