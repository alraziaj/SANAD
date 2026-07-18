import { readCompanyLogo } from "@/backend/company-logos/storage";
import { prisma } from "@/backend/prisma";
import { publicImageDataUri } from "./pdf-assets";

export type CompanyLetterhead = {
  companyNameAr: string;
  companyNameEn: string;
  email: string;
  phone: string;
  mobile: string;
  address: string;
  nationalAddress: string;
  cr: string;
  vat: string;
  countryName: string;
  currency: string;
  logoDataUri: string | null;
};

function logoDataUriFromBuffer(buf: Buffer, storageKey: string): string {
  const ext = storageKey.split(".").pop()?.toLowerCase();
  const mime =
    ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  return `data:${mime};base64,${buf.toString("base64")}`;
}

/** Letterhead for PDFs/exports from the tenant CompanyProfile (no fixed Tamayoz branding). */
export async function resolveCompanyLetterhead(ownerId: string): Promise<CompanyLetterhead> {
  const profile = await prisma.companyProfile.findUnique({ where: { userId: ownerId } });

  let logoDataUri: string | null = null;
  if (profile?.logoStorageKey) {
    const buf = await readCompanyLogo(profile.logoStorageKey);
    if (buf) logoDataUri = logoDataUriFromBuffer(buf, profile.logoStorageKey);
  }
  if (!logoDataUri) {
    logoDataUri = publicImageDataUri("sanad-logo.png");
  }

  if (!profile) {
    return {
      companyNameAr: "SANAD",
      companyNameEn: "SANAD",
      email: "",
      phone: "",
      mobile: "",
      address: "",
      nationalAddress: "",
      cr: "",
      vat: "",
      countryName: "",
      currency: "SAR",
      logoDataUri,
    };
  }

  return {
    companyNameAr: profile.companyName,
    companyNameEn: profile.companyName,
    email: profile.email,
    phone: profile.phone,
    mobile: profile.mobile,
    address: profile.businessAddress,
    nationalAddress: profile.nationalAddress,
    cr: profile.commercialRegistration
      ? `رقم السجل التجاري: ${profile.commercialRegistration}`
      : "",
    vat: profile.taxNumber ? `الرقم الضريبي: ${profile.taxNumber}` : "",
    countryName: profile.countryName,
    currency: profile.currency,
    logoDataUri,
  };
}
