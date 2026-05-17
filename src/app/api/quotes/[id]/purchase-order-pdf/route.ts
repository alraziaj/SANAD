import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import { QuotePdfTemplate } from "@/backend/pdf/quote-template";
import React from "react";
import { generateIbanQrDataUri } from "@/backend/pdf/iban-qr";

function quoteIdFromRequestUrl(pathname: string): string | null {
  const m = pathname.match(/\/api\/quotes\/([^/]+)\/purchase-order-pdf\/?$/);
  const raw = m?.[1];
  if (!raw || raw === "purchase-order-pdf") return null;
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
  const quoteIdForLog = quoteIdFromRequestUrl(request.nextUrl.pathname);
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);

    let id = quoteIdFromRequestUrl(request.nextUrl.pathname);
    if (!id) {
      const p = await context.params;
      id = typeof p?.id === "string" ? p.id.trim() : "";
    }
    if (!id) {
      return NextResponse.json({ success: false, error: "Missing quote id" }, { status: 400 });
    }

    const quote = await prisma.quote.findFirst({
      where: { id, userId: ownerId, deletedAt: null },
      include: {
        client: true,
        items: { orderBy: { sortOrder: "asc" } },
      },
    });

    if (!quote) {
      return NextResponse.json({ success: false, error: "Quote not found" }, { status: 404 });
    }

    const settings = await prisma.companySettings.findFirst();
    const cur = (quote.currency ?? "").toUpperCase();
    const ibanForQr = cur === "SAR" ? "SA1910000005200000544410" : cur === "BHD" ? "BH70BIB00100001297615" : "";
    const ibanQrDataUri = ibanForQr ? await generateIbanQrDataUri(ibanForQr) : null;

    const buffer = await renderToBuffer(
      React.createElement(QuotePdfTemplate, {
        quote,
        settings,
        variant: "purchaseOrder",
        ibanQrDataUri,
      }) as React.ReactElement<React.ComponentProps<typeof Document>>
    );

    const safeName = `PO-${quote.quoteNumber.replace(/[^\w.-]+/g, "_")}.pdf`;
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeName}"`,
      },
    });
  } catch (error) {
    console.error("Purchase order PDF failed", {
      quoteId: quoteIdForLog ?? "(unknown)",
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
