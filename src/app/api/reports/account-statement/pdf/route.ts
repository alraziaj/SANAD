import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import { InvoicePdfTemplate, type NoteQrEntry } from "@/backend/pdf/invoice-template";
import { generateZatcaInvoiceQrDataUri } from "@/backend/pdf/zatca-qr";
import { generateIbanQrDataUri } from "@/backend/pdf/iban-qr";
import { PDFDocument } from "pdf-lib";
import { InvoiceStatus } from "@/generated/prisma/enums";
import React from "react";
import QRCode from "qrcode";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseDateParam(v: string | null): Date | null {
  const s = (v ?? "").trim();
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function GET(request: NextRequest) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);
    const sp = request.nextUrl.searchParams;
    const clientId = (sp.get("clientId") ?? "").trim();
    const from = parseDateParam(sp.get("from"));
    const to = parseDateParam(sp.get("to"));
    const status = (sp.get("status") ?? "all").trim();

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

    const statusFilter =
      status === "paid"
        ? { status: InvoiceStatus.PAID }
        : { status: { not: InvoiceStatus.CANCELLED } };

    const invoices = await prisma.invoice.findMany({
      where: {
        userId: ownerId,
        issueDate: { gte: start, lte: end },
        ...(clientId ? { clientId } : {}),
        ...statusFilter,
      },
      include: {
        client: true,
        items: { orderBy: { sortOrder: "asc" } },
        convertedFromQuote: {
          select: { id: true, quoteNumber: true, items: { orderBy: { sortOrder: "asc" } } },
        },
        creditNotes: { select: { id: true, creditNoteNumber: true } },
        debitNotes: { select: { id: true, debitNoteNumber: true } },
      },
      orderBy: { issueDate: "asc" },
    });

    if (invoices.length === 0) {
      return NextResponse.json({ error: "لا توجد فواتير في هذه الفترة." }, { status: 404 });
    }

    const settings = await prisma.companySettings.findFirst();
    const origin = request.nextUrl.origin;
    const noteQrOpts = { errorCorrectionLevel: "M" as const, type: "image/png" as const, width: 120, margin: 1 };

    const pdfBuffers: Uint8Array[] = [];
    for (const invoice of invoices) {
      const isPaid = invoice.status === InvoiceStatus.PAID;
      const draft = !isPaid;
      const currency = (invoice.currency ?? "").toUpperCase();
      const isSar = currency === "SAR";
      const isBhd = currency === "BHD";
      const zatcaQrDataUri = !draft && isSar ? await generateZatcaInvoiceQrDataUri(invoice) : null;
      const ibanForQr = isSar
        ? "SA1910000005200000544410"
        : isBhd
          ? "BH70BIB00100001297615"
          : "";
      const ibanQrDataUri = ibanForQr ? await generateIbanQrDataUri(ibanForQr) : null;

      const noteQrs: NoteQrEntry[] = [];
      if (!draft) {
        for (const cn of invoice.creditNotes ?? []) {
          const url = `${origin}/api/public/notes/credit/${cn.id}/pdf`;
          const qrDataUri = await QRCode.toDataURL(url, noteQrOpts).catch(() => null);
          if (qrDataUri) noteQrs.push({ label: "إشعار دائن | Credit Note", number: cn.creditNoteNumber, qrDataUri });
        }
        for (const dn of invoice.debitNotes ?? []) {
          const url = `${origin}/api/public/notes/debit/${dn.id}/pdf`;
          const qrDataUri = await QRCode.toDataURL(url, noteQrOpts).catch(() => null);
          if (qrDataUri) noteQrs.push({ label: "إشعار مدين | Debit Note", number: dn.debitNoteNumber, qrDataUri });
        }
      }

      const buf = await renderToBuffer(
        React.createElement(InvoicePdfTemplate, {
          invoice,
          settings,
          zatcaQrDataUri,
          ibanQrDataUri,
          draft,
          noteQrs: noteQrs.length > 0 ? noteQrs : undefined,
        }) as React.ReactElement<React.ComponentProps<typeof Document>>,
      );
      pdfBuffers.push(new Uint8Array(buf));
    }

    const merged = await PDFDocument.create();
    for (const buf of pdfBuffers) {
      const src = await PDFDocument.load(buf);
      const pages = await merged.copyPages(src, src.getPageIndices());
      for (const page of pages) merged.addPage(page);
    }

    const mergedBytes = await merged.save();
    const clientName = invoices[0]?.client?.name ?? "عميل";
    const safeName = clientName.replace(/[^\w\u0600-\u06FF\s-]/g, "").trim().slice(0, 40) || "كشف-حساب";

    return new NextResponse(Buffer.from(mergedBytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="account-statement.pdf"; filename*=UTF-8''${encodeURIComponent(`${safeName}_كشف-حساب.pdf`)}`,
      },
    });
  } catch (e) {
    if (e instanceof Error && e.message === "Unauthorized") {
      return NextResponse.json({ error: "غير مصرّح." }, { status: 401 });
    }
    console.error("[account-statement pdf]", e);
    return NextResponse.json({ error: "تعذر إصدار كشف الحساب." }, { status: 500 });
  }
}
