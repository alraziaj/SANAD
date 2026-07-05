import { prisma } from "@/backend/prisma";
import { generateNumber } from "@/backend/actions/numbering";
import { InvoiceStatus } from "@/generated/prisma/enums";
import { interCompanySellerLabelAr } from "@/frontend/constants/internal-companies";
import {
  resolvePurchaseCostCenterTag,
  getInternalCompanyClientIds,
} from "@/backend/purchases/cost-center";

async function softDeleteInterCompanyPurchaseByInvoiceId(invoiceId: string) {
  await prisma.purchase.updateMany({
    where: { linkedSalesInvoiceId: invoiceId, deletedAt: null },
    data: { deletedAt: new Date() },
  });
}

/** Create or update a Purchase row mirroring an inter-company sales invoice. */
export async function syncInterCompanyPurchaseForInvoice(invoiceId: string) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      client: { select: { id: true, linkedInternalCompany: true } },
    },
  });

  if (!invoice || invoice.deletedAt || invoice.status === InvoiceStatus.CANCELLED) {
    await softDeleteInterCompanyPurchaseByInvoiceId(invoiceId);
    return;
  }

  const buyerEntity = invoice.client?.linkedInternalCompany;
  if (!buyerEntity) {
    await softDeleteInterCompanyPurchaseByInvoiceId(invoiceId);
    return;
  }

  const ids = await getInternalCompanyClientIds();
  const tag = resolvePurchaseCostCenterTag({
    clientId: invoice.clientId,
    client: invoice.client,
    currency: invoice.currency,
    ...ids,
  });

  const supplierName = interCompanySellerLabelAr(buyerEntity);
  const description = `من المبيعات — ${invoice.invoiceNumber}`;
  const notes = `مرتبطة بفاتورة مبيعات ${invoice.invoiceNumber}`;

  const existing = await prisma.purchase.findFirst({
    where: { linkedSalesInvoiceId: invoiceId },
    select: { id: true, purchaseNumber: true, deletedAt: true },
  });

  if (existing) {
    await prisma.$transaction(async (tx) => {
      await tx.purchaseItem.deleteMany({ where: { purchaseId: existing.id } });
      await tx.purchase.update({
        where: { id: existing.id },
        data: {
          deletedAt: null,
          supplierName,
          clientId: invoice.clientId,
          issueDate: invoice.issueDate,
          currency: invoice.currency,
          paymentType: "PURCHASE_INVOICE",
          entryType: "DEBIT",
          taxRate: invoice.taxRate,
          subtotal: invoice.subtotal,
          taxAmount: invoice.taxAmount,
          total: invoice.total,
          notes,
          items: {
            create: [
              {
                description,
                vatApplicable: invoice.taxRate > 0,
                quantity: 1,
                unitPrice: invoice.subtotal,
                total: invoice.subtotal,
                sortOrder: 0,
              },
            ],
          },
        },
      });
    });
    return;
  }

  const purchaseNumber = await generateNumber("purchase", { tag });
  await prisma.purchase.create({
    data: {
      userId: invoice.userId,
      purchaseNumber,
      linkedSalesInvoiceId: invoiceId,
      supplierName,
      clientId: invoice.clientId,
      issueDate: invoice.issueDate,
      currency: invoice.currency,
      paymentType: "PURCHASE_INVOICE",
      entryType: "DEBIT",
      taxRate: invoice.taxRate,
      subtotal: invoice.subtotal,
      taxAmount: invoice.taxAmount,
      total: invoice.total,
      notes,
      items: {
        create: [
          {
            description,
            vatApplicable: invoice.taxRate > 0,
            quantity: 1,
            unitPrice: invoice.subtotal,
            total: invoice.subtotal,
            sortOrder: 0,
          },
        ],
      },
    },
  });
}

export async function removeInterCompanyPurchaseForInvoice(invoiceId: string) {
  await softDeleteInterCompanyPurchaseByInvoiceId(invoiceId);
}
