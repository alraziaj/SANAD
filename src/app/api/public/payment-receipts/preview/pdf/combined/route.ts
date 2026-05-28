import { NextRequest, NextResponse } from "next/server";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import React from "react";
import { prisma } from "@/backend/prisma";
import { CombinedReceiptVouchersTemplate } from "@/backend/pdf/receipt-voucher-template";
import type { ReceiptVoucherData } from "@/backend/pdf/receipt-voucher-template";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PreviewItem = {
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

function toData(it: PreviewItem): ReceiptVoucherData {
  const total = Number(it.invoice?.total ?? 0);
  const amountPaid = Number(it.invoice?.amountPaid ?? 0);
  const amount = Number(it.amount ?? 0);
  const remainingAfter =
    typeof it.remainingAfter === "number"
      ? Math.max(0, it.remainingAfter)
      : Math.max(0, total - amountPaid - amount);
  return {
    receiptLabel: it.receiptLabel ?? "RV-PREVIEW",
    paymentDate: it.paymentDate ? new Date(it.paymentDate) : new Date(),
    amount,
    currency: (it.currency ?? "USD").toUpperCase(),
    paymentMethod: it.paymentMethod ?? "BANK_TRANSFER",
    transactionRef: it.transactionRef ?? null,
    notes: it.notes ?? null,
    remainingAfter,
    invoice: {
      invoiceNumber: it.invoice?.invoiceNumber ?? "INV-PREVIEW",
      issueDate: it.invoice?.issueDate ? new Date(it.invoice.issueDate) : new Date(),
      total,
      amountPaid,
    },
    client: {
      name: it.client?.name ?? "Preview Client",
      company: it.client?.company ?? null,
      phone: it.client?.phone ?? null,
      taxId: it.client?.taxId ?? null,
    },
  };
}

export async function GET(request: NextRequest) {
  try {
    const currencyParam = (request.nextUrl.searchParams.get("currency") ?? "USD")
      .toUpperCase()
      .trim();
    const currency = ["SAR", "BHD", "USD"].includes(currencyParam) ? currencyParam : "USD";

    const settings = await prisma.companySettings.findFirst().catch(() => null);

    const invoiceCtx = {
      invoiceNumber: "INV-DEMO-0042",
      issueDate: new Date("2026-04-15"),
      total: 1000,
      amountPaid: 1000,
    };
    const client = {
      name: "محمد أحمد",
      company: "Acme Trading Co.",
      phone: "+966 53 865 8447",
      taxId: "300123456700003",
    };

    const sample: PreviewItem[] = [
      {
        receiptLabel: "RCP-DEMO-0001",
        paymentDate: "2026-05-01",
        amount: 400,
        currency,
        paymentMethod: "BANK_TRANSFER",
        transactionRef: null,
        notes: null,
        remainingAfter: 600,
        invoice: { ...invoiceCtx, issueDate: invoiceCtx.issueDate.toISOString() },
        client,
      },
      {
        receiptLabel: "RCP-DEMO-0002",
        paymentDate: "2026-05-08",
        amount: 350,
        currency,
        paymentMethod: "CASH",
        transactionRef: null,
        notes: null,
        remainingAfter: 250,
        invoice: { ...invoiceCtx, issueDate: invoiceCtx.issueDate.toISOString() },
        client,
      },
      {
        receiptLabel: "RCP-DEMO-0003",
        paymentDate: "2026-05-13",
        amount: 250,
        currency,
        paymentMethod: "CHECK",
        transactionRef: null,
        notes: null,
        remainingAfter: 0,
        invoice: { ...invoiceCtx, issueDate: invoiceCtx.issueDate.toISOString() },
        client,
      },
    ];

    const buffer = await renderToBuffer(
      React.createElement(CombinedReceiptVouchersTemplate, {
        items: sample.map(toData),
        settings,
      }) as React.ReactElement<React.ComponentProps<typeof Document>>,
    );

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="receipts-combined-preview-${currency}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[combined preview pdf GET]", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { items?: PreviewItem[] };
    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json(
        { success: false, error: "items array required" },
        { status: 400 },
      );
    }

    const settings = await prisma.companySettings.findFirst().catch(() => null);
    const items = body.items.map(toData);

    const buffer = await renderToBuffer(
      React.createElement(CombinedReceiptVouchersTemplate, {
        items,
        settings,
      }) as React.ReactElement<React.ComponentProps<typeof Document>>,
    );

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="receipts-combined.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[payment-receipt combined preview pdf]", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 },
    );
  }
}
