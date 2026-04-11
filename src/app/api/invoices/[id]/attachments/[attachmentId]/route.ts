import { NextRequest, NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { prisma } from "@/backend/prisma";
import { requireSession } from "@/backend/auth-utils";
import { fsPathForStorageKey } from "@/backend/invoice-attachments/paths";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; attachmentId: string }> };

export async function GET(request: NextRequest, context: Params) {
  try {
    const session = await requireSession(request.headers);
    const { id: invoiceId, attachmentId } = await context.params;
    if (!invoiceId?.trim() || !attachmentId?.trim()) {
      return NextResponse.json({ error: "معرّف غير صالح." }, { status: 400 });
    }

    const row = await prisma.invoiceAttachment.findFirst({
      where: {
        id: attachmentId.trim(),
        invoiceId: invoiceId.trim(),
        userId: session.user.id,
      },
    });
    if (!row) {
      return NextResponse.json({ error: "غير موجود." }, { status: 404 });
    }

    const fullPath = fsPathForStorageKey(row.storageKey);
    const data = await readFile(fullPath);

    const download = request.nextUrl.searchParams.get("download") === "1";
    const encoded = encodeURIComponent(row.originalName.replace(/"/g, "_"));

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
