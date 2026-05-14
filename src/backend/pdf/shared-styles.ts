import { Font, StyleSheet } from "@react-pdf/renderer";
import fs from "node:fs";
import path from "node:path";

/**
 * Register an Arabic-capable font for server-side PDF rendering.
 *
 * We strongly prefer a local font file (no network) because remote font fetches
 * can fail in some environments and manifest as "Unknown font format".
 */
function registerArabicFont(): boolean {
  // Prefer the bundled Tajawal — it ships proper Arabic shaping/ligature tables.
  // Arial on Windows crashes @react-pdf/textkit on certain Arabic letter clusters
  // (e.g. anything ending in جع, فع, …), so we use Tajawal everywhere by default.
  const tajawalRegular = path.join(process.cwd(), "public", "fonts", "Tajawal-Regular.ttf");
  const tajawalBold = path.join(process.cwd(), "public", "fonts", "Tajawal-Bold.ttf");
  if (fs.existsSync(tajawalRegular)) {
    Font.register({
      family: "PdfArabic",
      fonts: [
        { src: tajawalRegular, fontWeight: "normal" },
        ...(fs.existsSync(tajawalBold) ? [{ src: tajawalBold, fontWeight: "bold" as const }] : []),
      ],
    });
    return true;
  }

  // Last-resort fallback to Windows fonts if the bundled file is missing for some reason.
  if (process.platform === "win32") {
    const winDir = process.env.WINDIR ?? "C:\\Windows";
    const arial = path.join(winDir, "Fonts", "arial.ttf");
    const arialBold = path.join(winDir, "Fonts", "arialbd.ttf");
    const tahoma = path.join(winDir, "Fonts", "tahoma.ttf");

    if (fs.existsSync(arial) && fs.existsSync(arialBold)) {
      Font.register({
        family: "PdfArabic",
        fonts: [
          { src: arial, fontWeight: "normal" },
          { src: arialBold, fontWeight: "bold" },
        ],
      });
      return true;
    }
    if (fs.existsSync(tahoma)) {
      Font.register({
        family: "PdfArabic",
        fonts: [{ src: tahoma, fontWeight: "normal" }],
      });
      return true;
    }
  }

  return false;
}

const HAS_ARABIC_FONT = registerArabicFont();
export const PDF_FONT_FAMILY = HAS_ARABIC_FONT ? "PdfArabic" : "Helvetica";

/** Whole words only — reduces @react-pdf/textkit bidi edge cases with Arabic. */
Font.registerHyphenationCallback((word: string) => [word]);

export const colors = {
  primary: "#214083",
  accent: "#f5c516",
  white: "#ffffff",
  text: "#111827",
  textLight: "#4b5563",
  success: "#16a34a",
  danger: "#dc2626",
  border: "#e0e0e0",
  headerBg: "#f3f4f6",
  rowAlt: "#f9fafb",
};

export const sharedStyles = StyleSheet.create({
  page: {
    padding: 40,
    paddingTop: 168,
    fontSize: 10,
    fontFamily: PDF_FONT_FAMILY,
    color: colors.text,
  },
  header: {
    position: "absolute",
    top: 40,
    left: 40,
    right: 40,
    minHeight: 88,
  },
  /** Logo pinned to top-right; keep body text clear via `headerBody` paddingRight */
  headerLogoCorner: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 188,
    height: 58,
    zIndex: 1,
  },
  logoCompact: {
    width: 188,
    height: 58,
    objectFit: "contain",
  },
  logo: {
    width: 280,
    height: 88,
    objectFit: "contain",
    marginBottom: 8,
  },
  headerBody: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingRight: 200,
    width: "100%",
  },
  headerLeftCol: {
    width: "54%",
    paddingRight: 8,
  },
  headerTaxTitleCol: {
    flexGrow: 1,
    maxWidth: 220,
    alignItems: "flex-end",
    paddingTop: 2,
  },
  taxInvoiceTitleAr: {
    fontSize: 15,
    fontWeight: "bold",
    color: colors.primary,
    textAlign: "right",
  },
  taxInvoiceTitleEn: {
    fontSize: 12,
    fontWeight: "bold",
    color: colors.primary,
    textAlign: "right",
    marginTop: 3,
  },
  headerRight: {
    alignItems: "flex-end",
  },
  /** فاتورة سعودية: معلومات يسار | لوقو + عنوان ضريبي صغير وسط | QR يمين */
  headerKsa: {
    position: "absolute",
    top: 36,
    left: 40,
    right: 40,
  },
  headerKsaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  headerKsaCompany: {
    width: "38%",
    paddingRight: 6,
  },
  companyNameKsaHeader: {
    fontSize: 12,
    fontWeight: "bold",
    color: colors.primary,
    marginBottom: 3,
  },
  headerKsaCenter: {
    width: "34%",
    alignItems: "center",
  },
  logoKsaCenter: {
    width: 148,
    height: 46,
    objectFit: "contain",
  },
  taxInvoiceTitleKsaAr: {
    fontSize: 10,
    fontWeight: "bold",
    color: colors.primary,
    marginTop: 5,
    textAlign: "center",
  },
  taxInvoiceTitleKsaEn: {
    fontSize: 8,
    fontWeight: "bold",
    color: colors.primary,
    marginTop: 2,
    textAlign: "center",
  },
  titleAccentRuleKsa: {
    width: 88,
    height: 2,
    backgroundColor: colors.accent,
    marginTop: 4,
    alignSelf: "center",
  },
  headerKsaQrWrap: {
    width: 80,
    alignItems: "flex-end",
  },
  headerKsaQr: {
    width: 76,
    height: 76,
  },
  docMetaBlock: {
    alignItems: "flex-end",
    marginTop: 2,
  },
  companyName: {
    fontSize: 22,
    fontWeight: "bold",
    color: colors.primary,
    marginBottom: 4,
  },
  companyDetail: {
    fontSize: 9,
    color: colors.textLight,
    marginBottom: 2,
  },
  title: {
    fontSize: 16,
    fontWeight: "bold",
    color: colors.primary,
    textAlign: "right",
  },
  titleAr: {
    fontSize: 16,
    fontWeight: "bold",
    color: colors.primary,
    textAlign: "right",
  },
  titleAccentRule: {
    width: 120,
    height: 3,
    backgroundColor: colors.accent,
    marginTop: 6,
    borderRadius: 2,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 4,
    marginBottom: 12,
  },
  infoBlock: {
    width: "49%",
  },
  infoLabel: {
    fontSize: 8,
    fontWeight: "bold",
    color: colors.textLight,
    /** No uppercase: applying uppercase to Arabic breaks @react-pdf/textkit bidi (glyph id undefined). */
    marginBottom: 4,
  },
  infoValue: {
    fontSize: 10,
    marginBottom: 2,
  },
  table: {
    marginTop: 6,
    marginBottom: 14,
  },
  /** Wrapper: two stacked rows (Arabic + English) */
  tableHeader: {
    backgroundColor: colors.primary,
    color: colors.white,
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: 6,
  },
  tableHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 3,
  },
  tableHeaderRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.accent,
    marginBottom: 2,
    paddingBottom: 4,
  },
  tableHeaderText: {
    fontSize: 8,
    fontWeight: "bold",
    color: colors.white,
  },
  tableRow: {
    flexDirection: "row",
    padding: 8,
    fontSize: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tableRowAlt: {
    backgroundColor: colors.rowAlt,
  },
  /** صف تحت جدول البنود (SAR): مجموع كميات + وزن إجمالي */
  tableFooterSar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 8,
    backgroundColor: colors.headerBg,
    borderTopWidth: 2,
    borderTopColor: colors.primary,
    fontSize: 9,
    fontWeight: "bold",
  },
  tableFooterSarIntlNote: {
    flexGrow: 1,
    paddingHorizontal: 10,
    textAlign: "center",
    fontSize: 9,
    fontWeight: "bold",
  },
  colDescription: { width: "45%" },
  colHs: { width: "14%", textAlign: "center" },
  // Add a little inner spacing so HS/Origin don't visually touch.
  colOrigin: { width: "16%", paddingLeft: 6 },
  // Qty column can be narrower; free space for HS/Origin readability.
  colQty: { width: "6%", textAlign: "center" },
  colPrice: { width: "15%", textAlign: "right" },
  colTotal: { width: "15%", textAlign: "right" },
  colPriceBox: { width: "15%", alignItems: "flex-end" },
  colTotalBox: { width: "15%", alignItems: "flex-end" },
  totalsSection: {
    alignItems: "flex-end",
    marginTop: 10,
  },
  totalsWithPaymentRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 16,
    marginTop: 14,
  },
  paymentCardInline: {
    flexGrow: 1,
    flexBasis: 0,
    marginTop: 0,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    alignSelf: "flex-end",
    paddingVertical: 4,
    minWidth: 0,
  },
  /** Bilingual total labels (EN | AR) — no fixed width; use inside a compact row only */
  totalLabelInline: {
    fontSize: 10,
    textAlign: "right",
  },
  totalLabel: {
    fontSize: 10,
    textAlign: "right",
  },
  totalValue: {
    width: 120,
    textAlign: "right",
    fontSize: 10,
  },
  totalValueBox: {
    width: 120,
    alignItems: "flex-end",
  },
  totalValueStriked: {
    width: 120,
    textAlign: "right",
    fontSize: 10,
    color: colors.textLight,
    textDecoration: "line-through",
  },
  moneyInline: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 3,
  },
  moneyInlineFinal: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 6,
  },
  riyalIcon: {
    width: 10,
    height: 10,
    objectFit: "contain",
  },
  totalFinal: {
    fontWeight: "bold",
    fontSize: 14,
    color: colors.primary,
    borderTopWidth: 2,
    borderTopColor: colors.primary,
    paddingTop: 6,
  },
  notes: {
    marginTop: 30,
    padding: 15,
    backgroundColor: colors.headerBg,
    borderRadius: 4,
    borderLeftWidth: 4,
    borderLeftColor: colors.accent,
  },
  notesTitle: {
    fontSize: 10,
    fontWeight: "bold",
    marginBottom: 4,
  },
  notesText: {
    fontSize: 9,
    color: colors.textLight,
    lineHeight: 1.5,
  },
  footer: {
    position: "absolute",
    bottom: 30,
    left: 40,
    right: 40,
    textAlign: "center",
    fontSize: 8,
    color: colors.textLight,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 10,
  },
  footerRow: {
    position: "absolute",
    bottom: 30,
    left: 40,
    right: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    fontSize: 8,
    color: colors.textLight,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 10,
  },
  sarIntlNoteInline: {
    marginTop: 6,
    fontSize: 8,
    color: colors.textLight,
    lineHeight: 1.2,
  },
  footerLeft: {
    fontSize: 8,
    color: colors.textLight,
    textAlign: "left",
  },
  footerRight: {
    fontSize: 8,
    color: colors.textLight,
    textAlign: "right",
  },
});

function finiteNumber(n: number): number {
  return Number.isFinite(n) ? n : 0;
}

export function formatCurrency(amount: number, currency: string = "USD"): string {
  const safe = finiteNumber(Number(amount));
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).format(safe);
  } catch {
    return String(safe);
  }
}

/** Currency string without the currency label/symbol (used when we render a custom icon). */
export function formatCurrencyNumber(amount: number, currency: string = "USD"): string {
  const safe = finiteNumber(Number(amount));
  try {
    const parts = new Intl.NumberFormat("en-US", { style: "currency", currency }).formatToParts(safe);
    return parts
      .filter((p) => p.type !== "currency" && p.type !== "nan")
      .map((p) => p.value)
      .join("")
      .trim();
  } catch {
    return String(safe);
  }
}

export function formatDate(date: Date | string): string {
  return new Date(date).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function formatPdfNumber(n: number, maxFractionDigits = 4): string {
  const safe = finiteNumber(Number(n));
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  }).format(safe);
}
