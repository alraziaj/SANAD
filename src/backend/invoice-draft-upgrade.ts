import { prisma } from "@/backend/prisma";
import { syncInterCompanyPurchaseForInvoice } from "@/backend/purchases/inter-company-purchase-sync";
import { InvoiceStatus } from "@/generated/prisma";
import { isInvoiceFullyPaid, isDraftInvoiceNumber, withFinalInvoiceNumber } from "@/backend/invoice-issue";

export type InvoiceIssueMeta = {
  invoiceId: string;
  oldInvoiceNumber: string;
  newInvoiceNumber: string;
};

export function invoiceQualifiesForDraftUpgrade(inv: {
  invoiceNumber: string;
  amountPaid: number;
  total: number;
  status: InvoiceStatus;
  deletedAt?: Date | null;
}): boolean {
  if (inv.deletedAt) return false;
  if (inv.status === InvoiceStatus.CANCELLED) return false;
  if (!isDraftInvoiceNumber(inv.invoiceNumber)) return false;
  return isInvoiceFullyPaid(inv.amountPaid, inv.total);
}

export async function listPaidDraftInvoicesForUpgrade(ownerId: string) {
  const settings = await prisma.companySettings.findFirst({
    select: { draftInvoicePrefix: true },
  });
  const draftPrefix = (settings?.draftInvoicePrefix ?? "DINV").trim() || "DINV";

  const rows = await prisma.invoice.findMany({
    where: {
      userId: ownerId,
      deletedAt: null,
      status: { not: InvoiceStatus.CANCELLED },
      invoiceNumber: { startsWith: `${draftPrefix}-` },
    },
    select: {
      id: true,
      invoiceNumber: true,
      amountPaid: true,
      total: true,
      status: true,
      currency: true,
      issueDate: true,
      deletedAt: true,
    },
    orderBy: [{ issueDate: "asc" }, { invoiceNumber: "asc" }],
  });

  return rows.filter((inv) => invoiceQualifiesForDraftUpgrade(inv));
}

export async function upgradePaidDraftInvoices(ownerId: string): Promise<{
  upgraded: InvoiceIssueMeta[];
  count: number;
}> {
  const candidates = await listPaidDraftInvoicesForUpgrade(ownerId);
  const upgraded: InvoiceIssueMeta[] = [];

  for (const inv of candidates) {
    const oldInvoiceNumber = inv.invoiceNumber;
    const updated = await withFinalInvoiceNumber(true, inv.currency, (finalInvoiceNumber) =>
      prisma.invoice.update({
        where: { id: inv.id, userId: ownerId },
        data: {
          invoiceNumber: finalInvoiceNumber!,
          status: InvoiceStatus.PAID,
          amountPaid: inv.total,
        },
      }),
    );
    await syncInterCompanyPurchaseForInvoice(inv.id);
    upgraded.push({
      invoiceId: inv.id,
      oldInvoiceNumber,
      newInvoiceNumber: updated.invoiceNumber,
    });
  }

  return { upgraded, count: upgraded.length };
}
