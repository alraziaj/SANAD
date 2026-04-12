/** Strip invisible / bidi control chars that can confuse @react-pdf/textkit layout. */
export function sanitizeForPdfText(raw: string | null | undefined): string {
  if (raw == null) return "";
  return raw
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[\u200b-\u200d\ufeff]/g, "");
}
