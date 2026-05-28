import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import React from "react";
import { ReceiptVoucherTemplate } from "@/backend/pdf/receipt-voucher-template";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

type Body = {
  amount: number;
  paymentMethod: string;
  transactionRef?: string;
  paymentDate: string;
  notes?: string;
};

export async function POST(request: NextRequest, context: Params) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);

    const { id } = await context.params;
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

    const body = (await request.json()) as Body;

    if (!Number.isFinite(body.amount) || body.amount <= 0) {
      return NextResponse.json({ error: "Invalid amount" }, { status: 400 });
    }

    const paymentDate = new Date(body.paymentDate);
    if (Number.isNaN(paymentDate.getTime())) {
      return NextResponse.json({ error: "Invalid payment date" }, { status: 400 });
    }

    const invoice = await prisma.invoice.findFirst({
      where: { id, userId: ownerId, deletedAt: null },
      include: { client: true },
    });

    if (!invoice) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });

    const settings = await prisma.companySettings.findFirst();

    // رقم مرجعي للسند بدون حفظ في قاعدة البيانات
    const dateTag = paymentDate.toISOString().slice(0, 10).replace(/-/g, "");
    const receiptLabel = `RCP-${invoice.invoiceNumber}-${dateTag}`;

    const buffer = await renderToBuffer(
      React.createElement(ReceiptVoucherTemplate, {
        data: {
          receiptLabel,
          paymentDate,
          amount: body.amount,
          currency: invoice.currency,
          paymentMethod: body.paymentMethod,
          transactionRef: body.transactionRef?.trim() || null,
          notes: body.notes?.trim() || null,
          // Draft receipt isn't saved yet — invoice.amountPaid reflects prior
          // receipts, so subtracting this draft's amount gives the post-receipt
          // remaining balance.
          remainingAfter: Math.max(0, invoice.total - invoice.amountPaid - body.amount),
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
        },
        settings,
      }) as React.ReactElement<React.ComponentProps<typeof Document>>,
    );

    const safeName = encodeURIComponent(receiptLabel);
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
    console.error("[receipt-pdf]", e);
    return NextResponse.json({ error: "Failed to generate PDF" }, { status: 500 });
  }
}
