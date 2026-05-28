import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import React from "react";
import { ReceiptVoucherTemplate } from "@/backend/pdf/receipt-voucher-template";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: Params) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);

    const { id } = await context.params;
    if (!id) {
      return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }

    const receipt = await prisma.paymentReceipt.findFirst({
      where: { id, userId: ownerId },
      include: {
        invoice: { include: { client: true } },
        client: true,
      },
    });

    if (!receipt) {
      return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
    }

    // Compute historical remaining-balance immediately AFTER this receipt was
    // applied by summing all sibling receipts up to and including this one
    // (ordered by paymentDate, then createdAt as a stable tiebreaker).
    const siblings = await prisma.paymentReceipt.findMany({
      where: { invoiceId: receipt.invoiceId, userId: ownerId },
      orderBy: [{ paymentDate: "asc" }, { createdAt: "asc" }],
      select: { id: true, amount: true },
    });
    let cumulativePaid = 0;
    for (const r of siblings) {
      cumulativePaid += r.amount;
      if (r.id === receipt.id) break;
    }
    const remainingAfter = Math.max(0, receipt.invoice.total - cumulativePaid);

    const settings = await prisma.companySettings.findFirst();

    const buffer = await renderToBuffer(
      React.createElement(ReceiptVoucherTemplate, {
        data: {
          receiptLabel: receipt.receiptNumber,
          paymentDate: receipt.paymentDate,
          amount: receipt.amount,
          currency: receipt.currency,
          paymentMethod: receipt.paymentMethod,
          transactionRef: receipt.transactionRef,
          notes: receipt.notes,
          remainingAfter,
          invoice: {
            invoiceNumber: receipt.invoice.invoiceNumber,
            issueDate: receipt.invoice.issueDate,
            total: receipt.invoice.total,
            amountPaid: receipt.invoice.amountPaid,
          },
          client: {
            name: receipt.client.name,
            company: receipt.client.company,
            phone: receipt.client.phone,
            taxId: receipt.client.taxId,
          },
        },
        settings,
      }) as React.ReactElement<React.ComponentProps<typeof Document>>,
    );

    const safeName = encodeURIComponent(receipt.receiptNumber);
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
    console.error("[payment-receipt pdf]", e);
    return NextResponse.json({ error: "Failed to generate PDF" }, { status: 500 });
  }
}
