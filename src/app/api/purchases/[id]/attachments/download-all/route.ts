import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { buildInvoicePdfForOwner } from "@/backend/invoices/build-invoice-pdf-buffer";
import { readPurchaseAttachment } from "@/backend/purchase-attachments/storage";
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
    const { id: purchaseId } = await context.params;
    if (!purchaseId?.trim()) {
      return NextResponse.json({ error: "معرّف المدفوعات مفقود." }, { status: 400 });
    }

    const p = await prisma.purchase.findFirst({
      where: { id: purchaseId.trim(), userId: ownerId, deletedAt: null },
      select: {
        id: true,
        purchaseNumber: true,
        linkedSalesInvoiceId: true,
        linkedSalesInvoice: { select: { invoiceNumber: true } },
      },
    });
    if (!p) return NextResponse.json({ error: "غير موجود." }, { status: 404 });

    const rows = await prisma.purchaseAttachment.findMany({
      where: { purchaseId: p.id, userId: ownerId },
      orderBy: { createdAt: "asc" },
      select: { id: true, originalName: true, storageKey: true },
    });

    const zip = new JSZip();
    const used = new Map<string, number>();
    let filesAdded = 0;

    if (p.linkedSalesInvoiceId) {
      const invoicePdf = await buildInvoicePdfForOwner(p.linkedSalesInvoiceId, ownerId, {
        origin: request.nextUrl.origin,
      });
      if (invoicePdf) {
        const invoiceName = safeName(
          `فاتورة-مبيعات-${p.linkedSalesInvoice?.invoiceNumber ?? invoicePdf.filename.replace(/\.pdf$/i, "")}.pdf`,
        );
        zip.file(invoiceName, invoicePdf.buffer);
        used.set(invoiceName, 1);
        filesAdded += 1;
      }
    }

    if (rows.length === 0 && filesAdded === 0) {
      return NextResponse.json({ error: "لا توجد مرفقات." }, { status: 404 });
    }

    for (const r of rows) {
      const buf = await readPurchaseAttachment(r.storageKey);
      const base = safeName(r.originalName);
      const rawName = base;
      const count = (used.get(rawName) ?? 0) + 1;
      used.set(rawName, count);
      const finalName = count === 1 ? rawName : rawName.replace(/(\.[^.]*)?$/, ` (${count})$1`);
      zip.file(finalName, buf);
      filesAdded += 1;
    }

    if (filesAdded === 0) {
      return NextResponse.json({ error: "لا توجد مرفقات." }, { status: 404 });
    }

    const out = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } });
    const filename = `${safeName(p.purchaseNumber)}-attachments.zip`;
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
    console.error("[purchase attachments download-all]", e);
    return NextResponse.json({ error: "تعذر تجهيز الملف." }, { status: 500 });
  }
}

