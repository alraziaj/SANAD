import { prisma } from "@/backend/prisma";
import { requireSession } from "@/backend/auth-utils";
import { notFound } from "next/navigation";
import { InvoicePreviewClient, type PreviewInvoice } from "./invoice-preview-client";

export const dynamic = "force-dynamic";

export default async function InvoicePreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const { id } = await params;

  const invoice = await prisma.invoice.findFirst({
    where: { id, userId: session.user.id },
    include: {
      client: true,
      items: { orderBy: { sortOrder: "asc" } },
      installments: { orderBy: { sortOrder: "asc" } },
      convertedFromQuote: { select: { id: true, quoteNumber: true } },
    },
  });

  if (!invoice) notFound();

  const data: PreviewInvoice = {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    status: invoice.status,
    currency: invoice.currency,
    subtotal: invoice.subtotal,
    taxRate: invoice.taxRate,
    taxAmount: invoice.taxAmount,
    total: invoice.total,
    amountPaid: invoice.amountPaid,
    issueDate: invoice.issueDate.toISOString(),
    dueDate: invoice.dueDate.toISOString(),
    notes: invoice.notes ?? null,
    fromCountry: invoice.fromCountry,
    fromCity: invoice.fromCity,
    toCountry: invoice.toCountry,
    toCity: invoice.toCity,
    client: {
      name: invoice.client.name,
      company: invoice.client.company ?? null,
      email: invoice.client.email ?? null,
      phone: invoice.client.phone ?? null,
    },
    items: invoice.items.map((it) => ({
      id: it.id,
      description: it.description,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      total: it.total,
    })),
    installments: invoice.installments.map((ins) => ({
      id: ins.id,
      dueDate: ins.dueDate.toISOString(),
      amount: ins.amount,
    })),
    convertedFromQuote: invoice.convertedFromQuote
      ? { id: invoice.convertedFromQuote.id, quoteNumber: invoice.convertedFromQuote.quoteNumber }
      : null,
  };

  return <InvoicePreviewClient invoice={data} />;
}
