import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import React from "react";
import { AdjustmentNotePdfTemplate } from "@/backend/pdf/adjustment-note-template";
import { generateZatcaQrDataUri } from "@/backend/pdf/zatca-qr";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function creditNoteIdFromRequestUrl(pathname: string): string | null {
  const m = pathname.match(/\/api\/credit-notes\/([^/]+)\/pdf\/?$/);
  const raw = m?.[1];
  if (!raw || raw === "pdf") return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

type Params = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: Params) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);

    let id = creditNoteIdFromRequestUrl(request.nextUrl.pathname);
    if (!id) {
      const p = await context.params;
      id = typeof p?.id === "string" ? p.id.trim() : "";
    }
    if (!id) {
      return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }

    const note = await prisma.creditNote.findFirst({
      where: { id, userId: ownerId },
      include: {
        items: { orderBy: { sortOrder: "asc" } },
        invoice: { include: { client: true } },
      },
    });

    if (!note) {
      return NextResponse.json({ error: "Credit note not found" }, { status: 404 });
    }

    const isSar = (note.currency ?? "").toUpperCase() === "SAR";
    const zatcaQrDataUri = isSar
      ? await generateZatcaQrDataUri({
          currency: note.currency ?? "SAR",
          issueDate: note.issueDate,
          total: Number(note.total),
          taxAmount: Number(note.taxAmount),
          documentNumber: note.creditNoteNumber,
        })
      : null;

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
        "Content-Disposition": `attachment; filename="${encodeURIComponent(note.creditNoteNumber)}.pdf"`,
      },
    });
  } catch (e) {
    if (e instanceof Error && e.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("[credit-note pdf]", e);
    return NextResponse.json({ error: "Failed to generate PDF" }, { status: 500 });
  }
}
