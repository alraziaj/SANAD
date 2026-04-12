/** عملات مسموحة في نماذج عرض السعر / الفاتورة — يجب أن تطابق `value` خيارات الـ select. */
export const QUOTE_CURRENCY_OPTIONS: readonly { code: string; label: string }[] = [
  { code: "SAR", label: "SAR — ريال سعودي" },
  { code: "USD", label: "USD — دولار أمريكي" },
  { code: "EUR", label: "EUR — يورو" },
  { code: "BHD", label: "BHD — دينار بحريني" },
  { code: "EGP", label: "EGP — جنيه مصري" },
  { code: "AED", label: "AED — درهم إماراتي" },
  { code: "OMR", label: "OMR — ريال عماني" },
  { code: "QAR", label: "QAR — ريال قطري" },
  { code: "KWD", label: "KWD — دينار كويتي" },
] as const;

const ALLOWED = new Set(QUOTE_CURRENCY_OPTIONS.map((c) => c.code));

/**
 * Maps operating-country names (Arabic or English) to their default currency code.
 * Used to auto-filter invoices by an employee's place-of-work currency.
 */
export const COUNTRY_CURRENCY_MAP: Record<string, string> = {
  "السعودية": "SAR",
  "المملكة العربية السعودية": "SAR",
  "Saudi Arabia": "SAR",
  "البحرين": "BHD",
  "Bahrain": "BHD",
  "مصر": "EGP",
  "Egypt": "EGP",
  "الإمارات": "AED",
  "الإمارات العربية المتحدة": "AED",
  "UAE": "AED",
  "United Arab Emirates": "AED",
  "عمان": "OMR",
  "سلطنة عمان": "OMR",
  "Oman": "OMR",
  "قطر": "QAR",
  "Qatar": "QAR",
  "الكويت": "KWD",
  "Kuwait": "KWD",
  "أمريكا": "USD",
  "الولايات المتحدة": "USD",
  "USA": "USD",
  "United States": "USD",
};

/** Resolve a country name to its currency code, or null if not mapped. */
export function countryCurrencyCode(country: string | null | undefined): string | null {
  const t = (country ?? "").trim();
  if (!t) return null;
  return COUNTRY_CURRENCY_MAP[t] ?? null;
}

/**
 * يضمن أن العملة موجودة في قائمة النموذج (تفادي حالة: إعدادات = USD وقائمة بدون USD → يظهر SAR ويُحفظ USD).
 */
export function normalizeQuoteCurrencyCode(code: string | undefined | null): string {
  const u = (code ?? "").trim().toUpperCase();
  if (u && ALLOWED.has(u)) return u;
  return "SAR";
}
