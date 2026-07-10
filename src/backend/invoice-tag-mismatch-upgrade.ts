import { prisma } from "@/backend/prisma";
import { generateNumber } from "@/backend/actions/numbering";
import { isUniqueConstraintError } from "@/backend/prisma-errors";
import { syncInterCompanyPurchaseForInvoice } from "@/backend/purchases/inter-company-purchase-sync";
import { InvoiceStatus } from "@/generated/prisma";
import type { InvoiceIssueMeta } from "@/backend/invoice-draft-upgrade";

const RENUMBER_ATTEMPTS = 6;

export type InvoiceTagCode = "SA" | "BH";

export function parseTaggedInvoiceCode(invoiceNumber: string | null | undefined): InvoiceTagCode | null {
  const m = String(invoiceNumber ?? "")
    .trim()
    .toUpperCase()
    .match(/^(?:DINV|INV)-(SA|BH)-\d+$/);
  return m ? (m[1] as InvoiceTagCode) : null;
}

/** Country tag implied by invoice currency (BHD → BH, otherwise SA). */
export function expectedInvoiceCodeForCurrency(currency: string | null | undefined): InvoiceTagCode {
  return String(currency ?? "").trim().toUpperCase() === "BHD" ? "BH" : "SA";
}

export function invoiceNumberKind(invoiceNumber: string): "invoice" | "draftInvoice" {
  return String(invoiceNumber ?? "").trim().toUpperCase().startsWith("DINV")
    ? "draftInvoice"
    : "invoice";
}

export function invoiceHasTagMismatch(inv: {
  invoiceNumber: string;
  currency: string;
  status: InvoiceStatus;
  deletedAt?: Date | null;
}): boolean {
  if (inv.deletedAt) return false;
  if (inv.status === InvoiceStatus.CANCELLED) return false;
  const tag = parseTaggedInvoiceCode(inv.invoiceNumber);
  if (!tag) return false;
  return tag !== expectedInvoiceCodeForCurrency(inv.currency);
}

export type InvoiceTagMismatchSummary = {
  count: number;
  toBhCount: number;
  toSaCount: number;
};

export async function listInvoiceTagMismatchesForUpgrade(ownerId: string) {
  const rows = await prisma.invoice.findMany({
    where: {
      userId: ownerId,
      deletedAt: null,
      status: { not: InvoiceStatus.CANCELLED },
      OR: [{ invoiceNumber: { startsWith: "INV-" } }, { invoiceNumber: { startsWith: "DINV-" } }],
    },
    select: {
      id: true,
      invoiceNumber: true,
      currency: true,
      status: true,
      issueDate: true,
      deletedAt: true,
    },
    orderBy: [{ issueDate: "asc" }, { invoiceNumber: "asc" }],
  });

  return rows.filter((inv) => invoiceHasTagMismatch(inv));
}

export function summarizeInvoiceTagMismatches(
  rows: Array<{ currency: string }>,
): InvoiceTagMismatchSummary {
  let toBhCount = 0;
  let toSaCount = 0;
  for (const inv of rows) {
    const expected = expectedInvoiceCodeForCurrency(inv.currency);
    if (expected === "BH") toBhCount++;
    else toSaCount++;
  }
  return { count: rows.length, toBhCount, toSaCount };
}

async function renumberInvoiceToExpectedTag(
  inv: { id: string; invoiceNumber: string; currency: string },
  ownerId: string,
): Promise<InvoiceIssueMeta> {
  const oldInvoiceNumber = inv.invoiceNumber;
  const kind = invoiceNumberKind(oldInvoiceNumber);

  for (let attempt = 0; attempt < RENUMBER_ATTEMPTS; attempt++) {
    const newInvoiceNumber = await generateNumber(kind, {
      currency: inv.currency,
      fillGaps: true,
    });
    try {
      const updated = await prisma.invoice.update({
        where: { id: inv.id, userId: ownerId },
        data: { invoiceNumber: newInvoiceNumber },
      });
      await syncInterCompanyPurchaseForInvoice(inv.id);
      return {
        invoiceId: updated.id,
        oldInvoiceNumber,
        newInvoiceNumber: updated.invoiceNumber,
      };
    } catch (e) {
      if (isUniqueConstraintError(e, "invoiceNumber") && attempt < RENUMBER_ATTEMPTS - 1) {
        continue;
      }
      throw e;
    }
  }

  throw new Error("تعذر إعادة ترقيم الفاتورة. أعد المحاولة بعد لحظات.");
}

export async function upgradeInvoiceTagMismatches(ownerId: string): Promise<{
  upgraded: InvoiceIssueMeta[];
  count: number;
  summary: InvoiceTagMismatchSummary;
}> {
  const candidates = await listInvoiceTagMismatchesForUpgrade(ownerId);
  const summary = summarizeInvoiceTagMismatches(candidates);
  const upgraded: InvoiceIssueMeta[] = [];

  for (const inv of candidates) {
    upgraded.push(await renumberInvoiceToExpectedTag(inv, ownerId));
  }

  return { upgraded, count: upgraded.length, summary };
}
