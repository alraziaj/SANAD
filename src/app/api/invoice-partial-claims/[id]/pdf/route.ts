import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { getInvoicePartialClaimForPdf } from "@/backend/actions/invoice-partial-claim-actions";
import { InvoicePartialClaimTemplate } from "@/backend/pdf/invoice-partial-claim-template";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import React from "react";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: Params) {
  try {
    const { id } = await context.params;
    if (!id) {
      return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }

    const res = await getInvoicePartialClaimForPdf(id);
    if (!res.success) {
      return NextResponse.json({ error: res.error }, { status: 404 });
    }

    const { claim, totalClaimed, unclaimedBalance, balanceDue } = res.data;
    const settings = await prisma.companySettings.findFirst();

    const buffer = await renderToBuffer(
      React.createElement(InvoicePartialClaimTemplate, {
        data: {
          invoiceNumber: claim.invoice.invoiceNumber,
          claimDate: claim.claimDate,
          currency: claim.currency,
          client: claim.client,
          invoiceTotal: claim.invoiceTotal,
          invoiceSubtotal: claim.invoiceSubtotal,
          invoiceTaxAmount: claim.invoiceTaxAmount,
          taxRate: claim.taxRate,
          claimSubtotal: claim.claimSubtotal,
          claimTaxAmount: claim.claimTaxAmount,
          claimTotal: claim.claimTotal,
          totalClaimed,
          unclaimedBalance,
          amountPaid: claim.invoice.amountPaid,
          balanceDue,
          notes: claim.notes,
        },
        settings,
      }) as React.ReactElement<React.ComponentProps<typeof Document>>,
    );

    const safeName = encodeURIComponent(
      `claim-${claim.invoice.invoiceNumber}-${claim.claimDate.toISOString().slice(0, 10)}`,
    );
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
    console.error("[invoice-partial-claim pdf]", e);
    return NextResponse.json({ error: "Failed to generate PDF" }, { status: 500 });
  }
}
