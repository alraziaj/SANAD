import React from "react";
import { Document, Image, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import { colors, sharedStyles, formatCurrencyNumber, formatDate } from "./shared-styles";
import { publicImageDataUri } from "./pdf-assets";
import { sanitizeForPdfTextSafe as sanitizeForPdfText } from "./pdf-text-sanitize";
import { BiInlineLabel, BilingualKvRow } from "./pdf-bilingual";
import { RiyalIcon } from "./riyal-icon";

export type AccountStatementRow = {
  dateIso: string;
  invoiceNumber: string;
  currency: string;
  total: number;
  paid: number;
  outstanding: number;
  status: "PAID" | "PARTIAL" | "UNPAID";
};

export type AccountStatementCurrencyTotal = {
  currency: string;
  total: number;
  paid: number;
  outstanding: number;
};

export type AccountStatementClient = {
  name: string;
  company?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  email?: string | null;
  phone?: string | null;
  taxId?: string | null;
};

type Props = {
  fromIso: string;
  toIso: string;
  client: AccountStatementClient | null;
  statusFilter: "all" | "paid";
  rows: AccountStatementRow[];
  totalsByCurrency: AccountStatementCurrencyTotal[];
};

const styles = StyleSheet.create({
  table: { marginTop: 6, borderWidth: 1, borderColor: colors.border, borderRadius: 6, overflow: "hidden" },
  th: { backgroundColor: colors.primary, padding: 6 },
  thText: { fontSize: 9, fontWeight: "bold", color: colors.accent },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.border },
  td: { padding: 6, fontSize: 9, color: colors.text },
  tdAlt: { backgroundColor: colors.rowAlt },
  colDate: { width: "12%" },
  colInv: { width: "20%" },
  colCur: { width: "8%", textAlign: "center" },
  colTotal: { width: "16%", textAlign: "right" },
  colPaid: { width: "16%", textAlign: "right" },
  colOut: { width: "16%", textAlign: "right" },
  colStatus: { width: "12%", textAlign: "center" },
  statusPaid: { color: colors.success, fontWeight: "bold" },
  statusPartial: { color: colors.accent, fontWeight: "bold" },
  statusUnpaid: { color: colors.danger, fontWeight: "bold" },
  summaryWrap: { marginTop: 14, alignItems: "flex-end" },
  summaryTable: { width: 340, borderWidth: 1, borderColor: colors.border, borderRadius: 6, overflow: "hidden" },
  summaryHead: { flexDirection: "row", backgroundColor: colors.primary, padding: 6 },
  summaryHeadText: { fontSize: 9, fontWeight: "bold", color: colors.accent },
  summaryRow: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.border, padding: 6 },
  summaryRowLast: { borderBottomWidth: 0 },
  summaryRowAlt: { backgroundColor: colors.rowAlt },
  sumColCur: { width: "16%", textAlign: "center" },
  sumColTotal: { width: "28%", textAlign: "right" },
  sumColPaid: { width: "28%", textAlign: "right" },
  sumColOut: { width: "28%", textAlign: "right" },
  summaryText: { fontSize: 9, color: colors.text },
  moneyInline: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end" },
  currencyIconText: { fontSize: 9, color: colors.text, marginLeft: 4 },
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
  if (cur === "SAR") return <RiyalIcon size={9} color={c} />;
  return <Text style={[styles.currencyIconText, { color: c }]}>{cur}</Text>;
}

function MoneyCell({ amount, currency, color }: { amount: number; currency: string; color?: string }) {
  const c = color ?? colors.text;
  return (
    <View style={styles.moneyInline}>
      <CurrencyMark currency={currency} color={c} />
      <Text style={[styles.summaryText, { color: c, fontWeight: "bold" }]}>{fmtNumberOnly(amount, currency)}</Text>
    </View>
  );
}

function statusLabel(s: AccountStatementRow["status"]): { ar: string; style: object } {
  if (s === "PAID") return { ar: "مدفوعة", style: styles.statusPaid };
  if (s === "PARTIAL") return { ar: "جزئية", style: styles.statusPartial };
  return { ar: "غير مدفوعة", style: styles.statusUnpaid };
}

export function AccountStatementPdfTemplate({
  fromIso,
  toIso,
  client,
  statusFilter,
  rows,
  totalsByCurrency,
}: Props) {
  const ksaLogoSrc = publicImageDataUri("Logo_formal_KSA.png") ?? "";

  const companyNameAr = "مؤسسة التميز لاين";
  const companyNameEn = "Al Tamayoz Line Est.";
  const companyEmail = "info@tamayozline.com";
  const companyPhone = "+966 538658447";
  const companyAddress = "المملكة العربية السعودية، الخبر · الدمام";
  const companyCr = "رقم السجل التجاري: 2050180876";
  const companyVat = "الرقم الضريبي: 312001104400003";

  return (
    <Document>
      <Page size="A4" style={sharedStyles.page}>
        <View style={sharedStyles.headerKsa} fixed>
          <View style={sharedStyles.headerKsaRow}>
            <View style={sharedStyles.headerKsaCompany}>
              <Text style={sharedStyles.companyNameKsaHeader}>{companyNameAr}</Text>
              <Text style={sharedStyles.companyDetail}>{companyNameEn}</Text>
              <Text style={sharedStyles.companyDetail}>{companyAddress}</Text>
              <Text style={sharedStyles.companyDetail}>{companyPhone}</Text>
              <Text style={sharedStyles.companyDetail}>{companyEmail}</Text>
              <Text style={sharedStyles.companyDetail}>{companyCr}</Text>
              <Text style={sharedStyles.companyDetail}>{companyVat}</Text>
            </View>
            <View style={sharedStyles.headerKsaCenter}>
              {ksaLogoSrc ? <Image src={ksaLogoSrc} style={sharedStyles.logoKsaCenter} /> : null}
              <Text style={sharedStyles.taxInvoiceTitleKsaAr}>كشف حساب</Text>
              <Text style={sharedStyles.taxInvoiceTitleKsaEn}>Account Statement</Text>
              <View style={sharedStyles.titleAccentRuleKsa} />
            </View>
            <View style={sharedStyles.headerKsaQrWrap} />
          </View>
        </View>

        {/* Statement Info — mirrors invoice's infoRow block */}
        <View style={sharedStyles.infoRow}>
          <View style={sharedStyles.infoBlock}>
            <BiInlineLabel en="Client Info" ar="معلومات العميل" />
            {client ? (
              <>
                <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(client.name)}</Text>
                {client.company ? (
                  <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(client.company)}</Text>
                ) : null}
                {client.address ? (
                  <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(client.address)}</Text>
                ) : null}
                {client.city ? (
                  <Text style={sharedStyles.infoValue}>
                    {sanitizeForPdfText(client.city)}
                    {client.country ? `, ${sanitizeForPdfText(client.country)}` : ""}
                  </Text>
                ) : null}
                {client.email ? (
                  <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(client.email)}</Text>
                ) : null}
                {client.phone ? (
                  <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(client.phone)}</Text>
                ) : null}
                {client.taxId ? (
                  <BilingualKvRow
                    labelEn="Tax ID"
                    labelAr="الرقم الضريبي"
                    value={sanitizeForPdfText(client.taxId)}
                  />
                ) : null}
              </>
            ) : (
              <Text style={sharedStyles.infoValue}>كل العملاء — All clients</Text>
            )}
          </View>
          <View style={sharedStyles.infoBlock}>
            <BiInlineLabel en="Statement Details" ar="تفاصيل كشف الحساب" />
            <BilingualKvRow
              labelEn="From"
              labelAr="من"
              value={formatDate(fromIso)}
            />
            <BilingualKvRow
              labelEn="To"
              labelAr="إلى"
              value={formatDate(toIso)}
            />
            <BilingualKvRow
              labelEn="Status filter"
              labelAr="الحالة"
              value={statusFilter === "paid" ? "Paid only — المدفوعة فقط" : "All — الكل"}
            />
            <BilingualKvRow
              labelEn="Issued on"
              labelAr="تاريخ الإصدار"
              value={formatDate(new Date())}
            />
          </View>
        </View>

        {/* Invoices table */}
        <View style={styles.table}>
          <View style={[styles.tr, styles.th]}>
            <Text style={[styles.colDate, styles.thText]}>التاريخ</Text>
            <Text style={[styles.colInv, styles.thText]}>رقم الفاتورة</Text>
            <Text style={[styles.colCur, styles.thText]}>العملة</Text>
            <Text style={[styles.colTotal, styles.thText]}>الإجمالي</Text>
            <Text style={[styles.colPaid, styles.thText]}>المدفوع</Text>
            <Text style={[styles.colOut, styles.thText]}>المتبقي</Text>
            <Text style={[styles.colStatus, styles.thText]}>الحالة</Text>
          </View>
          {rows.length === 0 ? (
            <View style={styles.tr}>
              <Text style={[styles.td, { width: "100%", textAlign: "center", color: colors.textLight }]}>
                لا توجد فواتير ضمن الفترة المحددة.
              </Text>
            </View>
          ) : (
            rows.map((r, idx) => {
              const sl = statusLabel(r.status);
              return (
                <View key={`${r.invoiceNumber}-${idx}`} style={idx % 2 === 1 ? [styles.tr, styles.tdAlt] : [styles.tr]}>
                  <Text style={[styles.colDate, styles.td]}>{formatIsoDate(r.dateIso)}</Text>
                  <Text style={[styles.colInv, styles.td]}>{sanitizeForPdfText(r.invoiceNumber)}</Text>
                  <Text style={[styles.colCur, styles.td]}>{(r.currency ?? "").toUpperCase()}</Text>
                  <Text style={[styles.colTotal, styles.td]}>{fmtNumberOnly(r.total, r.currency)}</Text>
                  <Text style={[styles.colPaid, styles.td]}>{fmtNumberOnly(r.paid, r.currency)}</Text>
                  <Text style={[styles.colOut, styles.td]}>{fmtNumberOnly(r.outstanding, r.currency)}</Text>
                  <Text style={[styles.colStatus, styles.td, sl.style]}>{sl.ar}</Text>
                </View>
              );
            })
          )}
        </View>

        {/* Per-currency totals */}
        {totalsByCurrency.length > 0 ? (
          <View style={styles.summaryWrap} wrap={false}>
            <View style={styles.summaryTable}>
              <View style={styles.summaryHead}>
                <Text style={[styles.sumColCur, styles.summaryHeadText]}>العملة</Text>
                <Text style={[styles.sumColTotal, styles.summaryHeadText]}>الإجمالي</Text>
                <Text style={[styles.sumColPaid, styles.summaryHeadText]}>المدفوع</Text>
                <Text style={[styles.sumColOut, styles.summaryHeadText]}>المتبقي</Text>
              </View>
              {totalsByCurrency.map((t, i) => {
                const last = i === totalsByCurrency.length - 1;
                const rowStyle = [
                  styles.summaryRow,
                  ...(i % 2 === 1 ? [styles.summaryRowAlt] : []),
                  ...(last ? [styles.summaryRowLast] : []),
                ];
                return (
                  <View key={t.currency} style={rowStyle}>
                    <Text style={[styles.sumColCur, styles.summaryText, { fontWeight: "bold" }]}>
                      {(t.currency ?? "").toUpperCase()}
                    </Text>
                    <View style={styles.sumColTotal}>
                      <MoneyCell amount={t.total} currency={t.currency} />
                    </View>
                    <View style={styles.sumColPaid}>
                      <MoneyCell amount={t.paid} currency={t.currency} color={colors.success} />
                    </View>
                    <View style={styles.sumColOut}>
                      <MoneyCell
                        amount={t.outstanding}
                        currency={t.currency}
                        color={t.outstanding > 0 ? colors.danger : colors.text}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        <View style={sharedStyles.footerRow} fixed>
          <Text style={sharedStyles.footerLeft}>{sanitizeForPdfText("Account Statement")}</Text>
          <Text style={sharedStyles.footerRight}>
            {sanitizeForPdfText(`المدة: ${formatIsoDate(fromIso)} — ${formatIsoDate(toIso)}`)}
          </Text>
        </View>
      </Page>
    </Document>
  );
}
