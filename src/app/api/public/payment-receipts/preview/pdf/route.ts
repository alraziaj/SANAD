import { NextRequest, NextResponse } from "next/server";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import React from "react";
import { prisma } from "@/backend/prisma";
import { ReceiptVoucherTemplate } from "@/backend/pdf/receipt-voucher-template";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PreviewPayload = {
  receiptLabel?: string;
  paymentDate?: string;
  amount?: number;
  currency?: string;
  paymentMethod?: string;
  transactionRef?: string | null;
  notes?: string | null;
  remainingAfter?: number;
  invoice?: {
    invoiceNumber?: string;
    issueDate?: string;
    total?: number;
    amountPaid?: number;
  };
  client?: {
    name?: string;
    company?: string | null;
    phone?: string | null;
    taxId?: string | null;
  };
};

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as PreviewPayload;
    const settings = await prisma.companySettings.findFirst().catch(() => null);

    const previewTotal = Number(body.invoice?.total ?? 0);
    const previewAmountPaid = Number(body.invoice?.amountPaid ?? 0);
    const previewAmount = Number(body.amount ?? 0);
    const previewRemainingAfter =
      typeof body.remainingAfter === "number"
        ? Math.max(0, body.remainingAfter)
        : Math.max(0, previewTotal - previewAmountPaid - previewAmount);

    const buffer = await renderToBuffer(
      React.createElement(ReceiptVoucherTemplate, {
        data: {
          receiptLabel: body.receiptLabel ?? "RV-PREVIEW",
          paymentDate: body.paymentDate ? new Date(body.paymentDate) : new Date(),
          amount: previewAmount,
          currency: (body.currency ?? "USD").toUpperCase(),
          paymentMethod: body.paymentMethod ?? "BANK_TRANSFER",
          transactionRef: body.transactionRef ?? null,
          notes: body.notes ?? null,
          remainingAfter: previewRemainingAfter,
          invoice: {
            invoiceNumber: body.invoice?.invoiceNumber ?? "INV-PREVIEW",
            issueDate: body.invoice?.issueDate ? new Date(body.invoice.issueDate) : new Date(),
            total: previewTotal,
            amountPaid: previewAmountPaid,
          },
          client: {
            name: body.client?.name ?? "Preview Client",
            company: body.client?.company ?? null,
            phone: body.client?.phone ?? null,
            taxId: body.client?.taxId ?? null,
          },
        },
        settings,
      }) as React.ReactElement<React.ComponentProps<typeof Document>>,
    );

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${body.receiptLabel ?? "receipt-preview"}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[payment-receipt preview pdf POST]", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 },
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const currencyParam = (request.nextUrl.searchParams.get("currency") ?? "SAR")
      .toUpperCase()
      .trim();
    const currency = ["SAR", "BHD", "USD"].includes(currencyParam) ? currencyParam : "SAR";

    const settings = await prisma.companySettings.findFirst().catch(() => null);

    const buffer = await renderToBuffer(
      React.createElement(ReceiptVoucherTemplate, {
        data: {
          receiptLabel: "RV-2026-00042",
          paymentDate: new Date("2026-04-30"),
          amount: 1265.5,
          currency,
          paymentMethod: "BANK_TRANSFER",
          transactionRef: null,
          notes: "Payment against invoice",
          remainingAfter: 1264.5,
          invoice: {
            invoiceNumber: "INV-000123",
            issueDate: new Date("2026-04-15"),
            total: 2530.0,
            amountPaid: 1265.5,
          },
          client: {
            name: "محمد أحمد",
            company: "Acme Trading Co.",
            phone: "+966 53 865 8447",
            taxId: "300123456700003",
          },
        },
        settings,
      }) as React.ReactElement<React.ComponentProps<typeof Document>>,
    );

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="receipt-voucher-preview-${currency}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[payment-receipt preview pdf]", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 },
    );
  }
}
