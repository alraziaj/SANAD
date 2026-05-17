import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import { QuotePdfTemplate } from "@/backend/pdf/quote-template";
import { PDFDocument } from "pdf-lib";
import { QuoteStatus } from "@/generated/prisma/enums";
import React from "react";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  quoteIds: z.array(z.string().min(1)).min(1).max(100),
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

    const { quoteIds } = parsed.data;

    const quotes = await prisma.quote.findMany({
      where: { id: { in: quoteIds }, userId: ownerId, deletedAt: null },
      include: {
        client: true,
        items: { orderBy: { sortOrder: "asc" } },
      },
      orderBy: { issueDate: "asc" },
    });

    if (quotes.length === 0) {
      return NextResponse.json({ success: false, error: "No quotes found" }, { status: 404 });
    }

    const settings = await prisma.companySettings.findFirst();

    const pdfBuffers: Uint8Array[] = [];
    for (const quote of quotes) {
      // Accepted/converted quotes show as normal; everything else shows as draft
      const isConfirmed =
        quote.status === QuoteStatus.ACCEPTED || quote.status === QuoteStatus.CONVERTED;
      const draft = !isConfirmed;

      const buf = await renderToBuffer(
        React.createElement(QuotePdfTemplate, {
          quote,
          settings,
          draft,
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
    const clientName = quotes[0]?.client?.name ?? "quotes";
    const safeName = clientName.replace(/[^\w\u0600-\u06FF\s-]/g, "").trim().slice(0, 40) || "quotes";

    return new NextResponse(Buffer.from(mergedBytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeName}_quotes_bulk.pdf"`,
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    console.error("[quotes/bulk-pdf] failed", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 },
    );
  }
}
