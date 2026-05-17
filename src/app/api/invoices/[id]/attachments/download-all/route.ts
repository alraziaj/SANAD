import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { readInvoiceAttachment } from "@/backend/invoice-attachments/storage";
import JSZip from "jszip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

function safeName(name: string): string {
  return String(name || "file")
    .replace(/[\\/:*?"<>|]+/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
}

export async function GET(request: NextRequest, context: Params) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);
    const { id: invoiceId } = await context.params;
    if (!invoiceId?.trim()) {
      return NextResponse.json({ error: "معرّف الفاتورة مفقود." }, { status: 400 });
    }

    const inv = await prisma.invoice.findFirst({
      where: { id: invoiceId.trim(), userId: ownerId, deletedAt: null },
      select: { id: true, invoiceNumber: true },
    });
    if (!inv) return NextResponse.json({ error: "الفاتورة غير موجودة." }, { status: 404 });

    const rows = await prisma.invoiceAttachment.findMany({
      where: { invoiceId: inv.id, userId: ownerId },
      orderBy: { createdAt: "asc" },
      select: { id: true, originalName: true, storageKey: true },
    });
    if (rows.length === 0) {
      return NextResponse.json({ error: "لا توجد مرفقات." }, { status: 404 });
    }

    const zip = new JSZip();
    const used = new Map<string, number>();
    for (const r of rows) {
      const buf = await readInvoiceAttachment(r.storageKey);
      const base = safeName(r.originalName);
      const ext = base.includes(".") ? "" : "";
      const rawName = `${base}${ext}`;
      const count = (used.get(rawName) ?? 0) + 1;
      used.set(rawName, count);
      const finalName = count === 1 ? rawName : rawName.replace(/(\.[^.]*)?$/, ` (${count})$1`);
      zip.file(finalName, buf);
    }

    const out = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } });
    const filename = `${safeName(inv.invoiceNumber)}-attachments.zip`;
    const encoded = encodeURIComponent(filename);
    return new NextResponse(out as unknown as BodyInit, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename*=UTF-8''${encoded}`,
        "Cache-Control": "private, max-age=0, no-cache",
      },
    });
  } catch (e) {
    if (e instanceof Error && e.message === "Unauthorized") {
      return NextResponse.json({ error: "غير مصرّح." }, { status: 401 });
    }
    console.error("[invoice attachments download-all]", e);
    return NextResponse.json({ error: "تعذر تجهيز الملف." }, { status: 500 });
  }
}

