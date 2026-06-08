import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import {
  getDashboardAccess,
  getOwnerUserId,
  requireSession,
} from "@/backend/auth-utils";
import { StoreMovementVoucherTemplate } from "@/backend/pdf/store-movement-voucher-template";
import type { StoreMovementVoucherKind } from "@/backend/pdf/store-movement-voucher-template";
import { StoreMovementStatus, UserRole } from "@/generated/prisma/enums";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import React from "react";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: Params) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);
    const access = await getDashboardAccess(request.headers);
    if (!access) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    if (!id) {
      return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }

    const kindParam = request.nextUrl.searchParams.get("kind");
    const kind: StoreMovementVoucherKind =
      kindParam === "dispense" ? "dispense" : "receive";

    const movement = await prisma.storeMovement.findFirst({
      where: { id, userId: ownerId },
      include: {
        store: { select: { name: true, country: true, city: true } },
        invoice: { select: { invoiceNumber: true } },
        keeper: { select: { name: true } },
        dispenser: { select: { name: true } },
        items: { orderBy: { sortOrder: "asc" } },
      },
    });

    if (!movement) {
      return NextResponse.json({ error: "Movement not found" }, { status: 404 });
    }

    if (
      access.role !== UserRole.ADMIN &&
      access.assignedStoreId &&
      access.assignedStoreId !== movement.storeId
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (movement.status === StoreMovementStatus.LINKED) {
      return NextResponse.json({ error: "Movement not received yet" }, { status: 400 });
    }

    if (kind === "dispense" && movement.status !== StoreMovementStatus.DISBURSED) {
      return NextResponse.json({ error: "Dispense voucher available after dispense only" }, { status: 400 });
    }

    const settings = await prisma.companySettings.findFirst();
    const documentNo =
      movement.invoice?.invoiceNumber ??
      `WH-${movement.id.slice(-8).toUpperCase()}`;

    const buffer = await renderToBuffer(
      React.createElement(StoreMovementVoucherTemplate, {
        data: {
          kind,
          documentNo,
          movementDate: movement.movementDate,
          dispensedAt: movement.updatedAt,
          clientName: movement.clientName,
          notes: movement.notes,
          store: movement.store,
          invoiceNumber: movement.invoice?.invoiceNumber ?? null,
          keeperName: movement.keeper?.name ?? null,
          dispenserName: movement.dispenser?.name ?? null,
          items: movement.items.map((it) => ({
            description: it.description,
            quantity: it.quantity,
          })),
        },
        settings,
      }) as React.ReactElement<React.ComponentProps<typeof Document>>,
    );

    const prefix = kind === "dispense" ? "goods-dispense" : "goods-receipt";
    const safeName = encodeURIComponent(`${prefix}-${documentNo}`);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${safeName}.pdf"`,
      },
    });
  } catch (e) {
    if (e instanceof Error && e.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("[store-movement pdf]", e);
    return NextResponse.json({ error: "Failed to generate PDF" }, { status: 500 });
  }
}
