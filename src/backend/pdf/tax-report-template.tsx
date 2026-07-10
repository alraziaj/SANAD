import React from "react";
import { Document, Image, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import { colors, sharedStyles, formatCurrencyNumber } from "./shared-styles";
import { publicImageDataUri } from "./pdf-assets";
import { sanitizeForPdfTextSafe as sanitizeForPdfText } from "./pdf-text-sanitize";
import { RiyalIcon } from "./riyal-icon";
import type { TaxReportRow } from "@/backend/reports/build-tax-report";

export type { TaxReportRow };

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
  table: { marginTop: 16, borderWidth: 1, borderColor: colors.border, borderRadius: 6 },
  th: { backgroundColor: colors.primary, borderBottomWidth: 1, borderBottomColor: colors.border, padding: 6 },
  thText: { fontSize: 9, fontWeight: "bold", color: colors.accent },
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
  summaryLabelCell: { width: "66%", padding: 7, backgroundColor: colors.primary },
  summaryValueCell: { width: "34%", padding: 7, backgroundColor: colors.white, alignItems: "flex-end" },
  summaryLabelText: { fontSize: 9, fontWeight: "bold", color: colors.accent, textAlign: "right" },
  summaryValueText: { fontSize: 9, fontWeight: "bold", color: colors.text, textAlign: "right" },
  thCurrencySuffix: { fontSize: 9, fontWeight: "bold", color: colors.accent, marginLeft: 4 },
  currencyIcon: { width: 10, height: 10, objectFit: "contain", marginLeft: 4 },
  moneyInline: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end" },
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

function CurrencyMark({ currency, color }: { currency: string; color?: string }) {
  const cur = (currency ?? "").toUpperCase();
  const c = color ?? colors.text;
  if (cur === "SAR") {
    // Rendering SVGs as <Image> is unreliable in React-PDF; use inline icon paths instead.
    return <RiyalIcon size={10} color={c} />;
  }
  return <Text style={[styles.thCurrencySuffix, { color: c }]}>{cur}</Text>;
}

function MoneyWithCurrency({ amount, currency, color }: { amount: number; currency: string; color?: string }) {
  const c = color ?? colors.text;
  return (
    <View style={styles.moneyInline}>
      <CurrencyMark currency={currency} color={c} />
      <Text style={[styles.summaryValueText, { color: c }]}>{fmtNumberOnly(amount, currency)}</Text>
    </View>
  );
}

export function TaxReportPdfTemplate({ currency, fromIso, toIso, rows, totals }: Props) {
  const cur = (currency ?? "").toUpperCase();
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

  // Reserve space for fixed header/footer so rows are not clipped at page breaks.
  const pageStyle = { ...sharedStyles.page, paddingTop: 220, paddingBottom: 56 };

  return (
    <Document>
      <Page size="A4" style={pageStyle}>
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
          <View style={[styles.tr, styles.th]} fixed>
            <Text style={[styles.colDate, styles.thText]}>التاريخ</Text>
            <Text style={[styles.colRef, styles.thText]}>الرقم المرجعي</Text>
            <Text style={[styles.colDetails, styles.thText]}>التفاصيل</Text>
            <View style={[styles.colDebit, styles.thInline]}>
              <Text style={styles.thText}>مدين</Text>
              <CurrencyMark currency={cur} color={colors.accent} />
            </View>
            <View style={[styles.colCredit, styles.thInline]}>
              <Text style={styles.thText}>دائن</Text>
              <CurrencyMark currency={cur} color={colors.accent} />
            </View>
            <View style={[styles.colBalance, styles.thInline]}>
              <Text style={styles.thText}>الرصيد</Text>
              <CurrencyMark currency={cur} color={colors.accent} />
            </View>
          </View>
          {rows.length === 0 ? (
            <View style={styles.tr} wrap={false}>
              <Text style={[styles.td, { width: "100%", textAlign: "center", color: colors.textLight }]}>
                لا توجد عمليات ضمن الفترة المحددة.
              </Text>
            </View>
          ) : (
            rows.map((r, idx) => (
              <View
                key={`${r.ref}-${idx}`}
                style={idx % 2 === 1 ? [styles.tr, styles.tdAlt] : [styles.tr]}
                wrap={false}
                minPresenceAhead={24}
              >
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

        <View style={styles.summaryWrap} wrap={false}>
          <View style={styles.summaryTable}>
            <View style={styles.summaryRow}>
              <View style={styles.summaryLabelCell}>
                <Text style={styles.summaryLabelText}>إجمالي العمليات (مدين)</Text>
              </View>
              <View style={styles.summaryValueCell}>
                <MoneyWithCurrency amount={totals.debit} currency={cur} />
              </View>
            </View>
            <View style={styles.summaryRow}>
              <View style={styles.summaryLabelCell}>
                <Text style={styles.summaryLabelText}>إجمالي العمليات (دائن)</Text>
              </View>
              <View style={styles.summaryValueCell}>
                <MoneyWithCurrency amount={totals.credit} currency={cur} />
              </View>
            </View>
            <View style={styles.summaryRow}>
              <View style={styles.summaryLabelCell}>
                <Text style={styles.summaryLabelText}>الرصيد النهائي (مدين - دائن)</Text>
              </View>
              <View style={styles.summaryValueCell}>
                <MoneyWithCurrency amount={totals.balance} currency={cur} />
              </View>
            </View>
            <View style={styles.summaryRow}>
              <View style={styles.summaryLabelCell}>
                <Text style={styles.summaryLabelText}>الضريبة المستحقة للدفع</Text>
              </View>
              <View style={styles.summaryValueCell}>
                <MoneyWithCurrency amount={totals.payable} currency={cur} color={colors.danger} />
              </View>
            </View>
            <View style={[styles.summaryRow, styles.summaryRowLast]}>
              <View style={styles.summaryLabelCell}>
                <Text style={styles.summaryLabelText}>الضريبة المستحقة للاسترداد</Text>
              </View>
              <View style={styles.summaryValueCell}>
                <MoneyWithCurrency amount={totals.refundable} currency={cur} color={colors.success} />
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

