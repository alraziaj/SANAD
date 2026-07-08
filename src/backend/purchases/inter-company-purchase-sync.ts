import { prisma } from "@/backend/prisma";
import { generateNumber } from "@/backend/actions/numbering";
import { isUniqueConstraintError } from "@/backend/prisma-errors";
import { InvoiceStatus } from "@/generated/prisma/enums";
import { interCompanySellerLabelAr } from "@/frontend/constants/internal-companies";
import {
  resolvePurchaseCostCenterTag,
  getInternalCompanyClientIds,
} from "@/backend/purchases/cost-center";
import {
  buildLinkedPurchasePayloadFromExistingItems,
  linkedSalesInvoiceItemDescription,
} from "@/backend/purchases/linked-sales-invoice-item";

async function softDeleteInterCompanyPurchaseByInvoiceId(invoiceId: string) {
  await prisma.purchase.updateMany({
    where: { linkedSalesInvoiceId: invoiceId, deletedAt: null },
    data: { deletedAt: new Date() },
  });
}

async function updateInterCompanyPurchase(
  purchaseId: string,
  invoice: {
    clientId: string;
    issueDate: Date;
    currency: string;
    taxRate: number;
    subtotal: number;
    taxAmount: number;
    total: number;
    invoiceNumber: string;
  },
  supplierName: string,
) {
  const description = linkedSalesInvoiceItemDescription(invoice.invoiceNumber);
  const notes = `مرتبطة بفاتورة مبيعات ${invoice.invoiceNumber}`;

  await prisma.$transaction(async (tx) => {
    const existingItems = await tx.purchaseItem.findMany({
      where: { purchaseId },
      orderBy: { sortOrder: "asc" },
    });
    const existingPurchase = await tx.purchase.findUnique({
      where: { id: purchaseId },
      select: { taxRate: true },
    });
    const built = buildLinkedPurchasePayloadFromExistingItems({
      invoice: {
        invoiceNumber: invoice.invoiceNumber,
        subtotal: invoice.subtotal,
        taxAmount: invoice.taxAmount,
        total: invoice.total,
        taxRate: invoice.taxRate,
      },
      syncDescription: description,
      existingItems,
      existingTaxRate: existingPurchase?.taxRate ?? invoice.taxRate,
    });

    await tx.purchaseItem.deleteMany({ where: { purchaseId } });
    await tx.purchase.update({
      where: { id: purchaseId },
      data: {
        deletedAt: null,
        supplierName,
        clientId: invoice.clientId,
        issueDate: invoice.issueDate,
        currency: invoice.currency,
        paymentType: "PURCHASE_INVOICE",
        entryType: "DEBIT",
        taxRate: built.taxRate,
        subtotal: built.subtotal,
        taxAmount: built.taxAmount,
        total: built.total,
        notes,
        items: {
          create: built.items.map((item) => ({
            description: item.description,
            vatApplicable: item.vatApplicable,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            total: item.total,
            sortOrder: item.sortOrder,
          })),
        },
      },
    });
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

  const existing = await prisma.purchase.findFirst({
    where: { linkedSalesInvoiceId: invoiceId },
    select: { id: true, purchaseNumber: true, deletedAt: true },
  });

  if (existing) {
    await updateInterCompanyPurchase(existing.id, invoice, supplierName);
    return;
  }

  const description = linkedSalesInvoiceItemDescription(invoice.invoiceNumber);
  const notes = `مرتبطة بفاتورة مبيعات ${invoice.invoiceNumber}`;
  const purchaseNumber = await generateNumber("purchase", { tag });

  try {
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
  } catch (error) {
    if (isUniqueConstraintError(error, "linkedSalesInvoiceId")) {
      const raced = await prisma.purchase.findFirst({
        where: { linkedSalesInvoiceId: invoiceId },
        select: { id: true },
      });
      if (raced) {
        await updateInterCompanyPurchase(raced.id, invoice, supplierName);
        return;
      }
    }
    throw error;
  }
}

export async function removeInterCompanyPurchaseForInvoice(invoiceId: string) {
  await softDeleteInterCompanyPurchaseByInvoiceId(invoiceId);
}
