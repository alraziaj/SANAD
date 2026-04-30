import { NextRequest, NextResponse } from "next/server";
import { getOwnerUserId, requireSession } from "@/backend/auth-utils";
import { prisma } from "@/backend/prisma";
import { renderToBuffer } from "@react-pdf/renderer";
import React from "react";
import { PurchaseOrderPdfTemplate } from "@/backend/pdf/purchase-order-template";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);
    const { id } = await context.params;

    if (!id) {
      return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }

    const po = await prisma.purchaseOrder.findFirst({
      where: { id, userId: ownerId, deletedAt: null },
      include: { items: { orderBy: { sortOrder: "asc" } } },
    });

    if (!po) {
      return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
    }

    const buffer = await renderToBuffer(
      React.createElement(PurchaseOrderPdfTemplate, { po: po as never }) as never,
    );
    const bytes = new Uint8Array(buffer as unknown as Uint8Array);

    const safeName = po.poNumber.replace(/[^\w.-]+/g, "_");
    return new NextResponse(bytes as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeName}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    console.error("[purchase-orders/pdf]", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
