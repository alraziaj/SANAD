/**
 * الدول المعتمدة المعرّفة مسبقاً — مجمّعة حسب المنطقة.
 * كل دولة لها عملة افتراضية يمكن للمسؤول تغييرها من الإعدادات.
 */
export type PredefinedCountry = {
  name: string;
  defaultCurrency: string;
  group: "gulf" | "other";
};

export const PREDEFINED_COUNTRIES: readonly PredefinedCountry[] = [
  // دول الخليج
  { name: "السعودية", defaultCurrency: "SAR", group: "gulf" },
  { name: "البحرين", defaultCurrency: "BHD", group: "gulf" },
  { name: "الإمارات", defaultCurrency: "AED", group: "gulf" },
  { name: "عمان", defaultCurrency: "OMR", group: "gulf" },
  { name: "قطر", defaultCurrency: "QAR", group: "gulf" },
  { name: "الكويت", defaultCurrency: "KWD", group: "gulf" },
  // دول أخرى
  { name: "مصر", defaultCurrency: "EGP", group: "other" },
  { name: "تركيا", defaultCurrency: "TRY", group: "other" },
  { name: "اليمن", defaultCurrency: "YER", group: "other" },
] as const;

export const PREDEFINED_COUNTRY_NAMES = PREDEFINED_COUNTRIES.map((c) => c.name);

/** Lookup default currency for a predefined country name. */
export function defaultCurrencyForCountry(name: string): string {
  const found = PREDEFINED_COUNTRIES.find((c) => c.name === name);
  return found?.defaultCurrency ?? "SAR";
}
