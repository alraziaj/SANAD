import { InternalCompanyEntity } from "@/generated/prisma/enums";

export const INTERNAL_COMPANY_OPTIONS: {
  value: InternalCompanyEntity;
  labelAr: string;
  currency: "BHD" | "SAR";
  countryAr: string;
}[] = [
  {
    value: InternalCompanyEntity.BAHRAIN,
    labelAr: "التميز للتجارة العامة والخدمات اللوجستية (البحرين · BHD)",
    currency: "BHD",
    countryAr: "البحرين",
  },
  {
    value: InternalCompanyEntity.SAUDI,
    labelAr: "مؤسسة التميز لاين (السعودية · SAR)",
    currency: "SAR",
    countryAr: "السعودية",
  },
];

export function internalCompanyLabelAr(entity: InternalCompanyEntity | null | undefined): string {
  if (!entity) return "";
  return INTERNAL_COMPANY_OPTIONS.find((o) => o.value === entity)?.labelAr ?? entity;
}

export function internalCompanyCurrency(entity: InternalCompanyEntity): "BHD" | "SAR" {
  return entity === InternalCompanyEntity.BAHRAIN ? "BHD" : "SAR";
}

/** Counterparty currency for inter-company invoices (seller entity → buyer entity). */
export function interCompanySourceCurrency(buyerEntity: InternalCompanyEntity): "BHD" | "SAR" {
  return buyerEntity === InternalCompanyEntity.BAHRAIN ? "SAR" : "BHD";
}

/** Seller entity when the linked client represents the buyer. */
export function interCompanySellerEntity(buyerEntity: InternalCompanyEntity): InternalCompanyEntity {
  return buyerEntity === InternalCompanyEntity.BAHRAIN
    ? InternalCompanyEntity.SAUDI
    : InternalCompanyEntity.BAHRAIN;
}

/** Arabic short name of the selling entity (counterparty on inter-company purchase rows). */
export function interCompanySellerLabelAr(buyerEntity: InternalCompanyEntity): string {
  const seller = interCompanySellerEntity(buyerEntity);
  const label = internalCompanyLabelAr(seller);
  const idx = label.indexOf(" (");
  return idx >= 0 ? label.slice(0, idx) : label;
}
