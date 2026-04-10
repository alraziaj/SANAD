/**
 * تصنيف فواتير الريال (SAR) لأغراض العرض والضريبة:
 * - محلي: «من» و«إلى» نفس الدولة (كلاهما مُدخل) → ضريبة قياسية 15%.
 * - دولي: «من» و«إلى» دولتان مختلفتان → ضريبة 0% (توريد معفى بسعر الصفر للنقل الدولي).
 */

export const SAR_STANDARD_VAT_PERCENT = 15;

/** ملاحظة ZATCA للتوريد الدولي المعفى (إنجليزي + عربي). */
export const ZATCA_ZERO_RATED_INTL_NOTE_EN = "Zero-rated supply – International transport of goods";
export const ZATCA_ZERO_RATED_INTL_NOTE_AR = "توريد معفى بسعر الصفر – نقل دولي للبضائع";

export function isSarCurrency(currency: string | null | undefined): boolean {
  return (currency ?? "").trim().toUpperCase() === "SAR";
}

/** يتطلب كلا الحقلين غير الفارغين ومختلفين = مسار دولي عبر الحدود. */
export function isSarInternationalFreightRoute(fromCountry: string, toCountry: string): boolean {
  const f = (fromCountry ?? "").trim();
  const t = (toCountry ?? "").trim();
  return f.length > 0 && t.length > 0 && f !== t;
}

/** مسار محلي واضح: نفس الدولة في المنطلق والوجهة. */
export function isSarDomesticFreightRoute(fromCountry: string, toCountry: string): boolean {
  const f = (fromCountry ?? "").trim();
  const t = (toCountry ?? "").trim();
  return f.length > 0 && t.length > 0 && f === t;
}

/**
 * عند العملة SAR: إن وُجدت دولتا «من» و«إلى» يُرجَع معدل الضريبة المطبّق؛ وإلا null (لا نفرض منطقًا تلقائيًا).
 */
export function resolvedSarVatPercentForRoute(fromCountry: string, toCountry: string): number | null {
  if (isSarInternationalFreightRoute(fromCountry, toCountry)) return 0;
  if (isSarDomesticFreightRoute(fromCountry, toCountry)) return SAR_STANDARD_VAT_PERCENT;
  return null;
}

export function mergeInternationalZeroRatedNote(existing: string | null | undefined): string | null {
  const block = `${ZATCA_ZERO_RATED_INTL_NOTE_EN}\n${ZATCA_ZERO_RATED_INTL_NOTE_AR}`;
  const cur = (existing ?? "").trim();
  if (cur.includes(ZATCA_ZERO_RATED_INTL_NOTE_EN)) {
    return cur || null;
  }
  return cur ? `${cur}\n\n${block}` : block;
}

/** وصف البند في PDF للفواتير SAR الدولية فقط (لا يغيّر قاعدة البيانات). */
export function pdfLineDescriptionForSarCrossBorder(
  description: string,
  currency: string,
  fromCountry: string,
  toCountry: string,
): string {
  // لا نضيف عبارة النقل الدولي داخل الوصف حتى لا يتكسر النص داخل عمود الوصف.
  // يتم عرضها كسطر مستقل في صف ملخص SAR تحت الجدول.
  return description;
}
