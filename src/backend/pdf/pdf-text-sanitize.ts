/** Strip invisible / bidi control chars that can confuse @react-pdf/textkit layout. */
export function sanitizeForPdfText(raw: string | null | undefined): string {
  if (raw == null) return "";
  return raw
    .normalize("NFC")
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[\u200b-\u200d\ufeff\u2060]/g, "")
    .replace(/\u06D4/g, ".")
    .replace(/[\u2013\u2014\u2212]/g, "-");
}

/**
 * React-PDF textkit can crash when encountering characters missing from the active font
 * (most often emoji / astral symbols). This removes surrogate pairs so the PDF render
 * never hard-fails on unsupported glyphs.
 */
export function sanitizeForPdfTextSafe(raw: string | null | undefined): string {
  const s = sanitizeForPdfText(raw);
  // Strip UTF-16 surrogate halves (covers most emoji/astral symbols).
  return s.replace(/[\uD800-\uDFFF]/g, "");
}
