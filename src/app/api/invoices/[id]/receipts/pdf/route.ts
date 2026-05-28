import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import React from "react";
import { CombinedReceiptVouchersTemplate } from "@/backend/pdf/receipt-voucher-template";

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

    const invoice = await prisma.invoice.findFirst({
      where: { id, userId: ownerId, deletedAt: null },
      include: { client: true },
    });
    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    const receipts = await prisma.paymentReceipt.findMany({
      where: { invoiceId: id, userId: ownerId },
      orderBy: [{ paymentDate: "asc" }, { createdAt: "asc" }],
    });
    if (receipts.length === 0) {
      return NextResponse.json({ error: "No receipts to combine" }, { status: 404 });
    }

    const settings = await prisma.companySettings.findFirst();

    let cumulativePaid = 0;
    const items = receipts.map((r) => {
      cumulativePaid += r.amount;
      return {
      receiptLabel: r.receiptNumber,
      paymentDate: r.paymentDate,
      amount: r.amount,
      currency: r.currency,
      paymentMethod: r.paymentMethod,
      transactionRef: r.transactionRef,
      notes: r.notes,
      remainingAfter: Math.max(0, invoice.total - cumulativePaid),
      invoice: {
        invoiceNumber: invoice.invoiceNumber,
        issueDate: invoice.issueDate,
        total: invoice.total,
        amountPaid: invoice.amountPaid,
      },
      client: {
        name: invoice.client.name,
        company: invoice.client.company,
        phone: invoice.client.phone,
        taxId: invoice.client.taxId,
      },
      };
    });

    const buffer = await renderToBuffer(
      React.createElement(CombinedReceiptVouchersTemplate, {
        items,
        settings,
      }) as React.ReactElement<React.ComponentProps<typeof Document>>,
    );

    const safeName = encodeURIComponent(`receipts-${invoice.invoiceNumber}`);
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
    console.error("[combined receipts pdf]", e);
    return NextResponse.json({ error: "Failed to generate PDF" }, { status: 500 });
  }
}
