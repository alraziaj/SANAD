import { InternalCompanyEntity } from "@/generated/prisma/enums";
import { interCompanySourceCurrency, internalCompanyCurrency } from "@/frontend/constants/internal-companies";

type CurrencyFilter = string;

export type InternalCompanyKey = "SAUDI" | "BAHRAIN";

/** Issuing entity on sales invoices (matches PDF header: BHD → Bahrain, otherwise Saudi). */
export function invoiceIssuingCompany(inv: { currency?: string | null }): InternalCompanyKey {
  return String(inv.currency ?? "").trim().toUpperCase() === "BHD" ? "BAHRAIN" : "SAUDI";
}

/**
 * Invoice filter for entity-scoped views (stats, reports):
 * - native currency invoices for that entity
 * - inter-company invoices billed to the linked internal client (other currency)
 */
export function invoiceEntityCurrencyWhere(currencyFilter: CurrencyFilter): Record<string, unknown> | null {
  const cur = (currencyFilter ?? "").trim().toUpperCase();
  if (!cur || cur === "ALL") return null;

  if (cur === "BHD") {
    return {
      OR: [
        { currency: "BHD" },
        {
          currency: interCompanySourceCurrency(InternalCompanyEntity.BAHRAIN),
          client: { linkedInternalCompany: InternalCompanyEntity.BAHRAIN },
        },
      ],
    };
  }

  if (cur === "SAR") {
    return {
      OR: [
        { currency: "SAR" },
        {
          currency: interCompanySourceCurrency(InternalCompanyEntity.SAUDI),
          client: { linkedInternalCompany: InternalCompanyEntity.SAUDI },
        },
      ],
    };
  }

  return { currency: cur };
}

/** Inter-company purchase rows for tax report (buyer entity perspective). */
export function interCompanyPurchaseInvoiceWhere(
  reportCurrency: string,
  ownerId: string,
  dateRange: { gte: Date; lte: Date },
  statusWhere: Record<string, unknown>,
): Record<string, unknown> | null {
  const cur = reportCurrency.trim().toUpperCase();
  let buyerEntity: InternalCompanyEntity | null = null;
  if (cur === internalCompanyCurrency(InternalCompanyEntity.BAHRAIN)) {
    buyerEntity = InternalCompanyEntity.BAHRAIN;
  } else if (cur === internalCompanyCurrency(InternalCompanyEntity.SAUDI)) {
    buyerEntity = InternalCompanyEntity.SAUDI;
  }
  if (!buyerEntity) return null;

  return {
    userId: ownerId,
    deletedAt: null,
    issueDate: dateRange,
    currency: interCompanySourceCurrency(buyerEntity),
    client: { linkedInternalCompany: buyerEntity },
    ...statusWhere,
  };
}
