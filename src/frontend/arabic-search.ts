// Normalize a string for case- and Arabic-form-insensitive substring search.
// Folds common Arabic letter variants so e.g. "أحمد" matches "احمد",
// "محمّد" matches "محمد", and "علي" matches "على".
export function normalizeArabic(input: string): string {
  if (!input) return "";
  return input
    // tashkeel (harakat) U+064B–U+065F + superscript alef U+0670
    .replace(/[ً-ٰٟ]/g, "")
    // tatweel
    .replace(/ـ/g, "")
    // alif variants → bare alif
    .replace(/[آأإٱ]/g, "ا")
    // alif maqsura → ya
    .replace(/ى/g, "ي")
    // ta marbuta → ha (common search-fold)
    .replace(/ة/g, "ه")
    // hamza on waw / ya → bare waw / ya
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .toLowerCase();
}
