import React from "react";
import { Document, Image, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import { colors, sharedStyles, formatCurrencyNumber } from "./shared-styles";
import { publicImageDataUri } from "./pdf-assets";
import { sanitizeForPdfText } from "./pdf-text-sanitize";

export type TaxReportRow = {
  dateIso: string;
  ref: string;
  details: string;
  debit: number;
  credit: number;
  balance: number;
};

type Props = {
  currency: string;
  fromIso: string;
  toIso: string;
  rows: TaxReportRow[];
  totals: { debit: number; credit: number; balance: number; payable: number; refundable: number };
};

const styles = StyleSheet.create({
  title: { fontSize: 15, fontWeight: "bold", color: colors.primary, textAlign: "right" },
  titleEn: { fontSize: 10, fontWeight: "bold", color: colors.primary, textAlign: "right", marginTop: 3 },
  periodLine: { fontSize: 9, color: colors.textLight, textAlign: "right", marginTop: 4 },
  table: { marginTop: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 6, overflow: "hidden" },
  th: { backgroundColor: colors.headerBg, borderBottomWidth: 1, borderBottomColor: colors.border, padding: 6 },
  thText: { fontSize: 9, fontWeight: "bold", color: colors.text },
  /** Avoid `gap` here — Yoga + Next/Turbopack bundles have triggered layout/reconciler bugs. */
  thInline: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end" },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.border },
  td: { padding: 6, fontSize: 9, color: colors.text },
  tdAlt: { backgroundColor: colors.rowAlt },
  colDate: { width: "12%" },
  colRef: { width: "16%" },
  colDetails: { width: "38%" },
  colDebit: { width: "11%", textAlign: "right" },
  colCredit: { width: "11%", textAlign: "right" },
  colBalance: { width: "12%", textAlign: "right" },
  summaryWrap: { marginTop: 12, alignItems: "flex-end" },
  summaryTable: { width: 260, borderWidth: 1, borderColor: colors.border, borderRadius: 6, overflow: "hidden" },
  summaryRow: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.border },
  summaryRowLast: { borderBottomWidth: 0 },
  summaryLabelCell: { width: "66%", padding: 7, backgroundColor: colors.headerBg },
  summaryValueCell: { width: "34%", padding: 7, backgroundColor: colors.white, alignItems: "flex-end" },
  summaryLabelText: { fontSize: 9, fontWeight: "bold", color: colors.text, textAlign: "right" },
  summaryValueText: { fontSize: 9, fontWeight: "bold", color: colors.text, textAlign: "right" },
  thCurrencySuffix: { fontSize: 9, fontWeight: "bold", color: colors.text, marginLeft: 4 },
});

function formatIsoDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
    return d.toISOString().slice(0, 10);
  } catch {
    return iso.slice(0, 10);
  }
}

function fmtNumberOnly(amount: number, currency: string): string {
  return formatCurrencyNumber(Number(amount ?? 0) || 0, currency);
}

export function TaxReportPdfTemplate({ currency, fromIso, toIso, rows, totals }: Props) {
  const cur = (currency ?? "").toUpperCase();
  const isSaudi = cur === "SAR";
  const isBahrain = cur === "BHD";
  const ksaLogoSrc = publicImageDataUri("Logo_formal_KSA.png") ?? "";
  const bhLogoSrc = publicImageDataUri("logo_formal_Bahrain.png") ?? "";
  const logoSrc = isBahrain ? bhLogoSrc : ksaLogoSrc;

  const companyNameAr = isBahrain ? "التميز للتجارة العامة والخدمات اللوجستية" : "مؤسسة التميز لاين";
  const companyNameEn = isBahrain
    ? "Excellence for General Trading and Logistics"
    : "Al Tamayoz Line Est.";
  const companyEmail = "info@tamayozline.com";
  const companyPhone = isBahrain ? "+973 33800854 | +973 33300736" : "+966 538658447";
  const companyAddress = isBahrain ? "مملكة البحرين" : "المملكة العربية السعودية، الخبر · الدمام";
  const companyCr = isBahrain ? "رقم السجل التجاري: 82568-1" : "رقم السجل التجاري: 2050180876";
  const companyVat = isBahrain ? "الرقم الضريبي: 220015783200002" : "الرقم الضريبي: 312001104400003";

  return (
    <Document>
      <Page size="A4" style={sharedStyles.page}>
        <View style={sharedStyles.header} fixed>
          <View style={sharedStyles.headerLogoCorner}>
            {logoSrc ? <Image src={logoSrc} style={sharedStyles.logoCompact} /> : null}
          </View>
          <View style={sharedStyles.headerBody}>
            <View style={sharedStyles.headerLeftCol}>
              <Text style={sharedStyles.companyName}>{companyNameAr}</Text>
              <Text style={sharedStyles.companyDetail}>{companyNameEn}</Text>
              <Text style={sharedStyles.companyDetail}>{companyAddress}</Text>
              <Text style={sharedStyles.companyDetail}>{companyPhone}</Text>
              <Text style={sharedStyles.companyDetail}>{companyEmail}</Text>
              <Text style={sharedStyles.companyDetail}>{companyCr}</Text>
              <Text style={sharedStyles.companyDetail}>{companyVat}</Text>
              <Text style={[sharedStyles.companyDetail, { marginTop: 6, fontWeight: "bold" }]}>
                {sanitizeForPdfText(`من ${formatIsoDate(fromIso)} إلى ${formatIsoDate(toIso)}`)}
              </Text>
            </View>
            <View style={sharedStyles.headerTaxTitleCol}>
              <Text style={styles.title}>تقرير الضريبة</Text>
              <Text style={styles.titleEn}>VAT Report</Text>
              <View style={sharedStyles.titleAccentRule} />
            </View>
          </View>
        </View>

        <View style={styles.table}>
          <View style={[styles.tr, styles.th]}>
            <Text style={[styles.colDate, styles.thText]}>التاريخ</Text>
            <Text style={[styles.colRef, styles.thText]}>الرقم المرجعي</Text>
            <Text style={[styles.colDetails, styles.thText]}>التفاصيل</Text>
            <View style={[styles.colDebit, styles.thInline]}>
              <Text style={styles.thText}>مدين</Text>
              <Text style={styles.thCurrencySuffix}>{isSaudi ? "ر.س" : cur}</Text>
            </View>
            <View style={[styles.colCredit, styles.thInline]}>
              <Text style={styles.thText}>دائن</Text>
              <Text style={styles.thCurrencySuffix}>{isSaudi ? "ر.س" : cur}</Text>
            </View>
            <View style={[styles.colBalance, styles.thInline]}>
              <Text style={styles.thText}>الرصيد</Text>
              <Text style={styles.thCurrencySuffix}>{isSaudi ? "ر.س" : cur}</Text>
            </View>
          </View>
          {rows.length === 0 ? (
            <View style={styles.tr}>
              <Text style={[styles.td, { width: "100%", textAlign: "center", color: colors.textLight }]}>
                لا توجد عمليات ضمن الفترة المحددة.
              </Text>
            </View>
          ) : (
            rows.map((r, idx) => (
              <View key={`${r.ref}-${idx}`} style={idx % 2 === 1 ? [styles.tr, styles.tdAlt] : [styles.tr]}>
                <Text style={[styles.colDate, styles.td]}>{formatIsoDate(r.dateIso)}</Text>
                <Text style={[styles.colRef, styles.td]}>{sanitizeForPdfText(r.ref)}</Text>
                <Text style={[styles.colDetails, styles.td]}>{sanitizeForPdfText(r.details)}</Text>
                <Text style={[styles.colDebit, styles.td]}>{fmtNumberOnly(r.debit, cur)}</Text>
                <Text style={[styles.colCredit, styles.td]}>{fmtNumberOnly(r.credit, cur)}</Text>
                <Text style={[styles.colBalance, styles.td]}>{fmtNumberOnly(r.balance, cur)}</Text>
              </View>
            ))
          )}
        </View>

        <View style={styles.summaryWrap}>
          <View style={styles.summaryTable}>
            <View style={styles.summaryRow}>
              <View style={styles.summaryLabelCell}>
                <Text style={styles.summaryLabelText}>إجمالي العمليات (مدين)</Text>
              </View>
              <View style={styles.summaryValueCell}>
                <Text style={styles.summaryValueText}>{fmtNumberOnly(totals.debit, cur)}</Text>
              </View>
            </View>
            <View style={styles.summaryRow}>
              <View style={styles.summaryLabelCell}>
                <Text style={styles.summaryLabelText}>إجمالي العمليات (دائن)</Text>
              </View>
              <View style={styles.summaryValueCell}>
                <Text style={styles.summaryValueText}>{fmtNumberOnly(totals.credit, cur)}</Text>
              </View>
            </View>
            <View style={styles.summaryRow}>
              <View style={styles.summaryLabelCell}>
                <Text style={styles.summaryLabelText}>الرصيد النهائي (مدين - دائن)</Text>
              </View>
              <View style={styles.summaryValueCell}>
                <Text style={styles.summaryValueText}>{fmtNumberOnly(totals.balance, cur)}</Text>
              </View>
            </View>
            <View style={styles.summaryRow}>
              <View style={styles.summaryLabelCell}>
                <Text style={styles.summaryLabelText}>الضريبة المستحقة للدفع</Text>
              </View>
              <View style={styles.summaryValueCell}>
                <Text style={styles.summaryValueText}>{fmtNumberOnly(totals.payable, cur)}</Text>
              </View>
            </View>
            <View style={[styles.summaryRow, styles.summaryRowLast]}>
              <View style={styles.summaryLabelCell}>
                <Text style={styles.summaryLabelText}>الضريبة المستحقة للاسترداد</Text>
              </View>
              <View style={styles.summaryValueCell}>
                <Text style={styles.summaryValueText}>{fmtNumberOnly(totals.refundable, cur)}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={sharedStyles.footerRow} fixed>
          <Text style={sharedStyles.footerLeft}>{sanitizeForPdfText("Tax Report")}</Text>
          <Text style={sharedStyles.footerRight}>
            {sanitizeForPdfText(`المدة: ${formatIsoDate(fromIso)} — ${formatIsoDate(toIso)}`)}
          </Text>
        </View>
      </Page>
    </Document>
  );
}

