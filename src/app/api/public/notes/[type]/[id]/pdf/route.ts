import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import { AdjustmentNotePdfTemplate } from "@/backend/pdf/adjustment-note-template";
import { generateZatcaInvoiceQrDataUri } from "@/backend/pdf/zatca-qr";
import React from "react";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseParams(pathname: string): { type: string; id: string } | null {
  const m = pathname.match(/\/api\/public\/notes\/(credit|debit)\/([^/]+)\/pdf\/?$/);
  if (!m) return null;
  try {
    return { type: m[1], id: decodeURIComponent(m[2]) };
  } catch {
    return { type: m[1], id: m[2] };
  }
}

type Params = { params: Promise<{ type: string; id: string }> };

export async function GET(request: NextRequest, context: Params) {
  try {
    const parsed = parseParams(request.nextUrl.pathname);
    let type: string;
    let id: string;

    if (parsed) {
      type = parsed.type;
      id = parsed.id;
    } else {
      const p = await context.params;
      type = p?.type ?? "";
      id = typeof p?.id === "string" ? p.id.trim() : "";
    }

    if (!id || (type !== "credit" && type !== "debit")) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    if (type === "credit") {
      const note = await prisma.creditNote.findUnique({
        where: { id },
        include: {
          items: { orderBy: { sortOrder: "asc" } },
          invoice: { include: { client: true, items: { orderBy: { sortOrder: "asc" } } } },
        },
      });
      if (!note) return NextResponse.json({ error: "Not found" }, { status: 404 });

      const isSar = (note.currency ?? "").toUpperCase() === "SAR";
      const zatcaQrDataUri = isSar ? await generateZatcaInvoiceQrDataUri(note.invoice) : null;

      const buffer = await renderToBuffer(
        React.createElement(AdjustmentNotePdfTemplate, {
          variant: "credit",
          note,
          zatcaQrDataUri,
        }) as React.ReactElement<React.ComponentProps<typeof Document>>,
      );

      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="${encodeURIComponent(note.creditNoteNumber)}.pdf"`,
        },
      });
    } else {
      const note = await prisma.debitNote.findUnique({
        where: { id },
        include: {
          items: { orderBy: { sortOrder: "asc" } },
          invoice: { include: { client: true, items: { orderBy: { sortOrder: "asc" } } } },
        },
      });
      if (!note) return NextResponse.json({ error: "Not found" }, { status: 404 });

      const isSar = (note.currency ?? "").toUpperCase() === "SAR";
      const zatcaQrDataUri = isSar ? await generateZatcaInvoiceQrDataUri(note.invoice) : null;

      const buffer = await renderToBuffer(
        React.createElement(AdjustmentNotePdfTemplate, {
          variant: "debit",
          note,
          zatcaQrDataUri,
        }) as React.ReactElement<React.ComponentProps<typeof Document>>,
      );

      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="${encodeURIComponent(note.debitNoteNumber)}.pdf"`,
        },
      });
    }
  } catch (e) {
    console.error("[public note pdf]", e);
    return NextResponse.json({ error: "Failed to generate PDF" }, { status: 500 });
  }
}
