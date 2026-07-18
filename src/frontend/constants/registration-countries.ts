/** Countries offered on company registration — each maps to the account’s main currency. */
export type RegistrationCountry = {
  code: string;
  nameAr: string;
  nameEn: string;
  currency: string;
};

export const REGISTRATION_COUNTRIES: readonly RegistrationCountry[] = [
  { code: "SA", nameAr: "السعودية", nameEn: "Saudi", currency: "SAR" },
  { code: "BH", nameAr: "البحرين", nameEn: "Bahrain", currency: "BHD" },
  { code: "QA", nameAr: "قطر", nameEn: "Qatar", currency: "QAR" },
  { code: "KW", nameAr: "الكويت", nameEn: "Kuwait", currency: "KWD" },
  { code: "OM", nameAr: "عُمان", nameEn: "Oman", currency: "OMR" },
  { code: "AE", nameAr: "الإمارات", nameEn: "UAE", currency: "AED" },
  { code: "YE", nameAr: "اليمن", nameEn: "Yemen", currency: "YER" },
  { code: "EG", nameAr: "مصر", nameEn: "Egypt", currency: "EGP" },
  { code: "TR", nameAr: "تركيا", nameEn: "Turkey", currency: "TRY" },
  { code: "MY", nameAr: "ماليزيا", nameEn: "Malaysia", currency: "MYR" },
] as const;

export function registrationCountryByCode(code: string): RegistrationCountry | undefined {
  return REGISTRATION_COUNTRIES.find((c) => c.code === code);
}

export function currencyForRegistrationCountry(code: string): string {
  return registrationCountryByCode(code)?.currency ?? "SAR";
}
