import { NextRequest, NextResponse } from "next/server";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import React from "react";
import { prisma } from "@/backend/prisma";
import { ReceiptVoucherTemplate } from "@/backend/pdf/receipt-voucher-template";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
          transactionRef: "TRX-998877",
          notes: "Payment against invoice",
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
