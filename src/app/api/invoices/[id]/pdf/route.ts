import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import { InvoicePdfTemplate } from "@/backend/pdf/invoice-template";
import { generateZatcaInvoiceQrDataUri } from "@/backend/pdf/zatca-qr";
import React from "react";

/** Next 16 + Turbopack: `context.params` للمسارات المتداخلة أحياناً لا يعيد `id` بشكل موثوق — المسار نفسه مصدر الحقيقة. */
function invoiceIdFromRequestUrl(pathname: string): string | null {
  const m = pathname.match(/\/api\/invoices\/([^/]+)\/pdf\/?$/);
  const raw = m?.[1];
  if (!raw || raw === "pdf") return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

type Params = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: Params) {
  const invoiceIdForLog = invoiceIdFromRequestUrl(request.nextUrl.pathname);
  try {
    const draft = request.nextUrl.searchParams.get("draft") === "1";
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);

    let id = invoiceIdFromRequestUrl(request.nextUrl.pathname);
    if (!id) {
      const p = await context.params;
      id = typeof p?.id === "string" ? p.id.trim() : "";
    }
    if (!id) {
      return NextResponse.json({ success: false, error: "Missing invoice id" }, { status: 400 });
    }

    const invoice = await prisma.invoice.findFirst({
      where: { id, userId: ownerId },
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
      return NextResponse.json(
        { success: false, error: "Invoice not found" },
        { status: 404 }
      );
    }

    if (!draft && invoice.amountPaid < invoice.total - 1e-4) {
      return NextResponse.json(
        { success: false, error: "Invoice must be fully paid before PDF download" },
        { status: 403 },
      );
    }

    const settings = await prisma.companySettings.findFirst();

    const isSar = (invoice.currency ?? "").toUpperCase() === "SAR";
    const zatcaQrDataUri = !draft && isSar ? await generateZatcaInvoiceQrDataUri(invoice) : null;

    const buffer = await renderToBuffer(
      React.createElement(InvoicePdfTemplate, {
        invoice,
        settings,
        zatcaQrDataUri,
        draft,
      }) as React.ReactElement<React.ComponentProps<typeof Document>>
    );

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${draft ? "inline" : "attachment"}; filename="${invoice.invoiceNumber}.pdf"`,
      },
    });
  } catch (error) {
    console.error("Invoice PDF failed", {
      invoiceId: invoiceIdForLog ?? "(unknown)",
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  }
}
