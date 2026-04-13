/** عملات مسموحة في نماذج عرض السعر / الفاتورة — يجب أن تطابق `value` خيارات الـ select. */
export const QUOTE_CURRENCY_OPTIONS: readonly { code: string; label: string }[] = [
  { code: "SAR", label: "SAR — ريال سعودي" },
  { code: "USD", label: "USD — دولار أمريكي" },
  { code: "BHD", label: "BHD — دينار بحريني" },
  { code: "EGP", label: "EGP — جنيه مصري" },
  { code: "AED", label: "AED — درهم إماراتي" },
  { code: "OMR", label: "OMR — ريال عماني" },
  { code: "QAR", label: "QAR — ريال قطري" },
  { code: "KWD", label: "KWD — دينار كويتي" },
  { code: "TRY", label: "TRY — ليرة تركية" },
  { code: "YER", label: "YER — ريال يمني" },
] as const;

const ALLOWED = new Set(QUOTE_CURRENCY_OPTIONS.map((c) => c.code));

/**
 * يضمن أن العملة موجودة في قائمة النموذج (تفادي حالة: إعدادات = USD وقائمة بدون USD → يظهر SAR ويُحفظ USD).
 */
export function normalizeQuoteCurrencyCode(code: string | undefined | null): string {
  const u = (code ?? "").trim().toUpperCase();
  if (u && ALLOWED.has(u)) return u;
  return "SAR";
}
