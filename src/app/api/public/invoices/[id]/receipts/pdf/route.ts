import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import { InvoicePdfTemplate } from "@/backend/pdf/invoice-template";
import { generateZatcaInvoiceQrDataUri } from "@/backend/pdf/zatca-qr";
import { generateIbanQrDataUri } from "@/backend/pdf/iban-qr";
import { PDFDocument } from "pdf-lib";
import React from "react";

type Params = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function pickReceiptPageIndex(kind: string): number | null {
  const k = (kind ?? "").trim().toLowerCase();
  if (k === "sender") return 1; // page 2 (0-based) in the combined invoice PDF
  if (k === "receiver") return 2; // page 3 (0-based) in the combined invoice PDF
  return null;
}

export async function GET(request: NextRequest, context: Params) {
  try {
    const p = await context.params;
    const id = typeof p?.id === "string" ? p.id.trim() : "";
    if (!id) return NextResponse.json({ success: false, error: "Missing invoice id" }, { status: 400 });

    const kind = request.nextUrl.searchParams.get("kind") ?? "";
    const pageIndex = pickReceiptPageIndex(kind);
    if (pageIndex === null) {
      return NextResponse.json(
        { success: false, error: "Missing or invalid receipt kind (sender|receiver)" },
        { status: 400 },
      );
    }

    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: {
        client: true,
        items: { orderBy: { sortOrder: "asc" } },
        convertedFromQuote: {
          select: {
            id: true,
            quoteNumber: true,
            items: { orderBy: { sortOrder: "asc" } },
          },
        },
      },
    });

    if (!invoice) {
      return NextResponse.json({ success: false, error: "Invoice not found" }, { status: 404 });
    }

    const docType = ((invoice as unknown as { docType?: string }).docType ?? "STANDARD") as string;
    if (docType !== "SHIPPING") {
      return NextResponse.json({ success: false, error: "Receipts are available for shipping invoices only" }, { status: 404 });
    }

    const settings = await prisma.companySettings.findFirst();
    const cur = (invoice.currency ?? "").toUpperCase();
    const zatcaQrDataUri = cur === "SAR" ? await generateZatcaInvoiceQrDataUri(invoice) : null;
    const ibanForQr = cur === "SAR" ? "SA1910000005200000544410" : cur === "BHD" ? "BH70BIB00100001297615" : "";
    const ibanQrDataUri = ibanForQr ? await generateIbanQrDataUri(ibanForQr) : null;

    const buffer = await renderToBuffer(
      React.createElement(InvoicePdfTemplate, {
        invoice,
        settings,
        zatcaQrDataUri,
        ibanQrDataUri,
        includeShippingReceipts: true,
      }) as React.ReactElement<React.ComponentProps<typeof Document>>,
    );

    const src = await PDFDocument.load(new Uint8Array(buffer));
    const totalPages = src.getPageCount();
    if (pageIndex >= totalPages) {
      return NextResponse.json({ success: false, error: "Receipt page not found" }, { status: 404 });
    }

    const out = await PDFDocument.create();
    const [page] = await out.copyPages(src, [pageIndex]);
    out.addPage(page);
    const outBytes = await out.save();

    const filename = `${invoice.invoiceNumber}-${kind === "sender" ? "sender-receipt" : "receiver-receipt"}.pdf`;
    return new NextResponse(Buffer.from(outBytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error("Public Invoice Receipt PDF failed", {
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 },
    );
  }
}

