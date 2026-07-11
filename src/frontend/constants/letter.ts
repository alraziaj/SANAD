/** Default addressee line for official letters (Arabic). */
export const DEFAULT_LETTER_ADDRESSEE = "إلى من يهمه الأمر";

/** Company entity → numbering tag (matches invoice/purchase style). */
export function letterNumberTag(companyEntity: "SAUDI" | "BAHRAIN"): "SA" | "BH" {
  return companyEntity === "BAHRAIN" ? "BH" : "SA";
}
