import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession } from "@/backend/auth-utils";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import { InvoicePdfTemplate } from "@/backend/pdf/invoice-template";
import React from "react";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    await requireSession();
    const { id } = await params;

    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: {
        client: true,
        items: { orderBy: { sortOrder: "asc" } },
      },
    });

    if (!invoice) {
      return NextResponse.json(
        { success: false, error: "Invoice not found" },
        { status: 404 }
      );
    }

    const settings = await prisma.companySettings.findFirst();

    const buffer = await renderToBuffer(
      React.createElement(InvoicePdfTemplate, { invoice, settings }) as React.ReactElement<
        React.ComponentProps<typeof Document>
      >
    );

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${invoice.invoiceNumber}.pdf"`,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  }
}
