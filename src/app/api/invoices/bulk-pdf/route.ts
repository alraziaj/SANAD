import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import { InvoicePdfTemplate } from "@/backend/pdf/invoice-template";
import { generateZatcaInvoiceQrDataUri } from "@/backend/pdf/zatca-qr";
import { PDFDocument } from "pdf-lib";
import { InvoiceStatus } from "@/generated/prisma/enums";
import React from "react";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  invoiceIds: z.array(z.string().min(1)).min(1).max(100),
});

export async function POST(request: NextRequest) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
    }

    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: "Invalid fields" }, { status: 400 });
    }

    const { invoiceIds } = parsed.data;

    const invoices = await prisma.invoice.findMany({
      where: { id: { in: invoiceIds }, userId: ownerId, deletedAt: null },
      include: {
        client: true,
        items: { orderBy: { sortOrder: "asc" } },
        convertedFromQuote: {
          select: { id: true, quoteNumber: true, items: { orderBy: { sortOrder: "asc" } } },
        },
      },
      orderBy: { issueDate: "asc" },
    });

    if (invoices.length === 0) {
      return NextResponse.json({ success: false, error: "No invoices found" }, { status: 404 });
    }

    const settings = await prisma.companySettings.findFirst();

    // Generate each invoice as its own PDF buffer, then merge
    const pdfBuffers: Uint8Array[] = [];

    for (const invoice of invoices) {
      const isPaid = invoice.status === InvoiceStatus.PAID;
      const draft = !isPaid;
      const isSar = (invoice.currency ?? "").toUpperCase() === "SAR";
      const zatcaQrDataUri = !draft && isSar ? await generateZatcaInvoiceQrDataUri(invoice) : null;

      const buf = await renderToBuffer(
        React.createElement(InvoicePdfTemplate, {
          invoice,
          settings,
          zatcaQrDataUri,
          draft,
        }) as React.ReactElement<React.ComponentProps<typeof Document>>,
      );

      pdfBuffers.push(new Uint8Array(buf));
    }

    // Merge all PDFs into one using pdf-lib
    const merged = await PDFDocument.create();
    for (const buf of pdfBuffers) {
      const src = await PDFDocument.load(buf);
      const pages = await merged.copyPages(src, src.getPageIndices());
      for (const page of pages) merged.addPage(page);
    }

    const mergedBytes = await merged.save();

    const clientName = invoices[0]?.client?.name ?? "invoices";
    const safeName = clientName.replace(/[^\w\u0600-\u06FF\s-]/g, "").trim().slice(0, 40) || "invoices";

    return new NextResponse(Buffer.from(mergedBytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeName}_bulk.pdf"`,
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    console.error("[bulk-pdf] failed", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 },
    );
  }
}
