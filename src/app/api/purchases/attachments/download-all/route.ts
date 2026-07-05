import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { buildInvoicePdfForOwner } from "@/backend/invoices/build-invoice-pdf-buffer";
import { readPurchaseAttachment } from "@/backend/purchase-attachments/storage";
import JSZip from "jszip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeName(name: string): string {
  return String(name || "file")
    .replace(/[\\/:*?"<>|]+/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
}

function parseDateParam(v: string | null): Date | null {
  const s = (v ?? "").trim();
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Company a payment belongs to: the linked internal company when set, else inferred from currency. */
function purchaseCompany(currency: string | null, linked: string | null): "SAUDI" | "BAHRAIN" {
  if (linked === "SAUDI" || linked === "BAHRAIN") return linked;
  return String(currency ?? "").trim().toUpperCase() === "BHD" ? "BAHRAIN" : "SAUDI";
}

export async function GET(request: NextRequest) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);
    const sp = request.nextUrl.searchParams;

    const from = parseDateParam(sp.get("from"));
    const to = parseDateParam(sp.get("to"));
    const supplier = (sp.get("supplier") ?? "").trim();
    const companyParam = (sp.get("company") ?? "ALL").trim().toUpperCase();
    const wantCompany = companyParam === "SAUDI" || companyParam === "BAHRAIN" ? companyParam : null;

    if (!from || !to) {
      return NextResponse.json({ error: "اختر الفترة (من / إلى)." }, { status: 400 });
    }
    if (from > to) {
      return NextResponse.json({ error: "تاريخ (إلى) يجب أن يكون بعد (من)." }, { status: 400 });
    }

    const start = new Date(from);
    start.setHours(0, 0, 0, 0);
    const end = new Date(to);
    end.setHours(23, 59, 59, 999);

    const allPurchases = await prisma.purchase.findMany({
      where: {
        userId: ownerId,
        deletedAt: null,
        issueDate: { gte: start, lte: end },
        ...(supplier && supplier !== "ALL" ? { supplierName: supplier } : {}),
      },
      select: {
        id: true,
        purchaseNumber: true,
        supplierName: true,
        issueDate: true,
        currency: true,
        linkedSalesInvoiceId: true,
        linkedSalesInvoice: { select: { invoiceNumber: true } },
        client: { select: { linkedInternalCompany: true } },
      },
      orderBy: [{ issueDate: "asc" }, { purchaseNumber: "asc" }],
    });

    const purchases = wantCompany
      ? allPurchases.filter(
          (p) => purchaseCompany(p.currency, p.client?.linkedInternalCompany ?? null) === wantCompany,
        )
      : allPurchases;

    if (purchases.length === 0) {
      return NextResponse.json({ error: "لا توجد مدفوعات ضمن الفترة المحددة." }, { status: 404 });
    }

    const purchaseIds = purchases.map((p) => p.id);
    const attachments = await prisma.purchaseAttachment.findMany({
      where: { userId: ownerId, purchaseId: { in: purchaseIds } },
      orderBy: [{ purchaseId: "asc" }, { createdAt: "asc" }],
      select: { purchaseId: true, originalName: true, storageKey: true },
    });

    const byPurchase = new Map<string, Array<(typeof attachments)[number]>>();
    for (const a of attachments) {
      const list = byPurchase.get(a.purchaseId) ?? [];
      list.push(a);
      byPurchase.set(a.purchaseId, list);
    }

    const zip = new JSZip();
    let filesAdded = 0;
    const origin = request.nextUrl.origin;

    for (const p of purchases) {
      const list = byPurchase.get(p.id) ?? [];
      const hasLinkedInvoice = Boolean(p.linkedSalesInvoiceId);
      if (!list.length && !hasLinkedInvoice) continue;

      const folderName = safeName(p.purchaseNumber || p.id);
      const folder = zip.folder(folderName);
      if (!folder) continue;

      const used = new Map<string, number>();

      if (p.linkedSalesInvoiceId) {
        // eslint-disable-next-line no-await-in-loop
        const invoicePdf = await buildInvoicePdfForOwner(p.linkedSalesInvoiceId, ownerId, { origin });
        if (invoicePdf) {
          const invoiceName = safeName(
            `فاتورة-مبيعات-${p.linkedSalesInvoice?.invoiceNumber ?? invoicePdf.filename.replace(/\.pdf$/i, "")}.pdf`,
          );
          folder.file(invoiceName, invoicePdf.buffer);
          used.set(invoiceName, 1);
          filesAdded += 1;
        }
      }

      for (const r of list) {
        // eslint-disable-next-line no-await-in-loop
        const buf = await readPurchaseAttachment(r.storageKey);
        const base = safeName(r.originalName);
        const count = (used.get(base) ?? 0) + 1;
        used.set(base, count);
        const finalName = count === 1 ? base : base.replace(/(\.[^.]*)?$/, ` (${count})$1`);
        folder.file(finalName, buf);
        filesAdded += 1;
      }
    }

    if (filesAdded === 0) {
      return NextResponse.json({ error: "لا توجد مستندات مرافقة ضمن الفترة المحددة." }, { status: 404 });
    }

    const out = await zip.generateAsync({
      type: "nodebuffer",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
    });

    const companyLabel = wantCompany === "SAUDI" ? "السعودية" : wantCompany === "BAHRAIN" ? "البحرين" : "";
    const supplierLabel = supplier && supplier !== "ALL" ? supplier : "";
    const suffix = [companyLabel, supplierLabel].filter(Boolean).join(" - ");
    const baseName = suffix ? `مستندات المدفوعات - ${suffix}` : "مستندات المدفوعات";
    const filename = `${safeName(baseName)} (${start.toISOString().slice(0, 10)} إلى ${end.toISOString().slice(0, 10)}).zip`;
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
    console.error("[payments attachments export]", e);
    return NextResponse.json({ error: "تعذر تجهيز الملف." }, { status: 500 });
  }
}

