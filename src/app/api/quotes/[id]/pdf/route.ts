import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession } from "@/backend/auth-utils";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import { QuotePdfTemplate } from "@/backend/pdf/quote-template";
import React from "react";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    await requireSession();
    const { id } = await params;

    const quote = await prisma.quote.findUnique({
      where: { id },
      include: {
        client: true,
        items: { orderBy: { sortOrder: "asc" } },
      },
    });

    if (!quote) {
      return NextResponse.json({ success: false, error: "Quote not found" }, { status: 404 });
    }

    const settings = await prisma.companySettings.findFirst();

    const buffer = await renderToBuffer(
      React.createElement(QuotePdfTemplate, { quote, settings }) as React.ReactElement<
        React.ComponentProps<typeof Document>
      >
    );

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${quote.quoteNumber}.pdf"`,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  }
}
