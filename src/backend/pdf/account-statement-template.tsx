import React from "react";
import { Document, Image, Page, Text, View } from "@react-pdf/renderer";
import { colors, sharedStyles, formatCurrencyNumber, formatDate } from "./shared-styles";
import { publicImageDataUri } from "./pdf-assets";
import { sanitizeForPdfTextSafe as sanitizeForPdfText } from "./pdf-text-sanitize";
import { BiInlineLabel, BiInlineNotesTitle, BilingualKvRow } from "./pdf-bilingual";
import { RiyalIcon } from "./riyal-icon";
import { formatIbanGroups } from "./iban-qr";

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
  /** Selected currency for this statement (affects header + payment info). */
  currency: string;
  rows: AccountStatementRow[];
  totalsByCurrency: AccountStatementCurrencyTotal[];
  ibanQrDataUri?: string | null;
};

const colDate    = { width: "12%" };
const colInv     = { width: "22%" };
const colTotal   = { width: "18%", textAlign: "right" as const };
const colPaid    = { width: "18%", textAlign: "right" as const };
const colOut     = { width: "18%", textAlign: "right" as const };
const colStatus  = { width: "12%", textAlign: "center" as const };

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
  return <Text style={{ fontSize: 9, color: c, marginLeft: 2 }}>{cur}</Text>;
}

function MoneyCell({
  amount,
  currency,
  color,
  bold,
  size,
}: {
  amount: number;
  currency: string;
  color?: string;
  bold?: boolean;
  size?: number;
}) {
  const c = color ?? colors.text;
  const fs = size ?? 9;
  return (
    <View style={sharedStyles.moneyInline}>
      <CurrencyMark currency={currency} color={c} />
      <Text style={{ fontSize: fs, color: c, fontWeight: bold ? "bold" : "normal" }}>
        {fmtNumberOnly(amount, currency)}
      </Text>
    </View>
  );
}

function statusLabel(s: AccountStatementRow["status"]): { ar: string; en: string; color: string } {
  if (s === "PAID")    return { ar: "مدفوع",       en: "Paid",     color: colors.success };
  if (s === "PARTIAL") return { ar: "جزئي",         en: "Partial",  color: colors.accent  };
  return                      { ar: "غير مدفوع",   en: "Unpaid",   color: colors.danger  };
}

export function AccountStatementPdfTemplate({
  fromIso,
  toIso,
  client,
  statusFilter,
  currency,
  rows,
  totalsByCurrency,
  ibanQrDataUri = null,
}: Props) {
  const cur = (currency ?? "").toUpperCase();
  const isBahrain = cur === "BHD";
  const ksaLogoSrc = publicImageDataUri("Logo_formal_KSA.png") ?? "";
  const bhLogoSrc = publicImageDataUri("logo_formal_Bahrain.png") ?? "";

  const companyNameAr = isBahrain ? "التميز للتجارة العامة والخدمات اللوجستية" : "مؤسسة التميز لاين";
  const companyNameEn = isBahrain ? "Excellence for General Trading and Logistics" : "Al Tamayoz Line Est.";
  const companyEmail = "info@tamayozline.com";
  const companyPhone = isBahrain ? "+973 33800854 | +973 33300736" : "+966 538658447";
  const companyAddress = isBahrain ? "مملكة البحرين" : "المملكة العربية السعودية، الخبر · الدمام";
  const companyCr = isBahrain ? "رقم السجل التجاري: 82568-1" : "رقم السجل التجاري: 2050180876";
  const companyVat = isBahrain ? "الرقم الضريبي: 220015783200002" : "الرقم الضريبي: 312001104400003";

  return (
    <Document>
      {/* paddingBottom 70 gives the fixed footer enough clearance on every page */}
      <Page size="A4" style={[sharedStyles.page, { paddingBottom: 70 }]}>

        {/* ─── Header — identical layout to the KSA invoice ─── */}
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
              {(isBahrain ? bhLogoSrc : ksaLogoSrc) ? (
                <Image src={(isBahrain ? bhLogoSrc : ksaLogoSrc) || ""} style={sharedStyles.logoKsaCenter} />
              ) : null}
              <Text style={sharedStyles.taxInvoiceTitleKsaAr}>كشف حساب</Text>
              <Text style={sharedStyles.taxInvoiceTitleKsaEn}>Account Statement</Text>
              <View style={sharedStyles.titleAccentRuleKsa} />
            </View>
            {/* QR placeholder — keeps three-column symmetry with the invoice */}
            <View style={sharedStyles.headerKsaQrWrap} />
          </View>
        </View>

        {/* ─── Info row — mirrors invoice infoRow exactly ─── */}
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
            <BilingualKvRow labelEn="From"          labelAr="من"            value={formatDate(fromIso)} />
            <BilingualKvRow labelEn="To"            labelAr="إلى"           value={formatDate(toIso)} />
            <BilingualKvRow
              labelEn="Status filter"
              labelAr="الحالة"
              value={statusFilter === "paid" ? "Paid only — المدفوعة فقط" : "All — الكل"}
            />
            <BilingualKvRow labelEn="Issued on"     labelAr="تاريخ الإصدار" value={formatDate(new Date())} />
          </View>
        </View>

        {/* ─── Invoices table — uses invoice sharedStyles ─── */}
        <View style={sharedStyles.table}>

          {/* Bilingual column headers — fixed so they repeat at the top of every page the table spans */}
          <View style={sharedStyles.tableHeader} fixed>
            <View style={[sharedStyles.tableHeaderRow, sharedStyles.tableHeaderRowDivider]}>
              <Text style={[colDate,   sharedStyles.tableHeaderText]}>التاريخ</Text>
              <Text style={[colInv,    sharedStyles.tableHeaderText]}>رقم الفاتورة</Text>
              <Text style={[colTotal,  sharedStyles.tableHeaderText]}>الإجمالي</Text>
              <Text style={[colPaid,   sharedStyles.tableHeaderText]}>المدفوع</Text>
              <Text style={[colOut,    sharedStyles.tableHeaderText]}>المتبقي</Text>
              <Text style={[colStatus, sharedStyles.tableHeaderText]}>الحالة</Text>
            </View>
            <View style={sharedStyles.tableHeaderRow}>
              <Text style={[colDate,   sharedStyles.tableHeaderText]}>Date</Text>
              <Text style={[colInv,    sharedStyles.tableHeaderText]}>Invoice #</Text>
              <Text style={[colTotal,  sharedStyles.tableHeaderText]}>Total</Text>
              <Text style={[colPaid,   sharedStyles.tableHeaderText]}>Paid</Text>
              <Text style={[colOut,    sharedStyles.tableHeaderText]}>Outstanding</Text>
              <Text style={[colStatus, sharedStyles.tableHeaderText]}>Status</Text>
            </View>
          </View>

          {rows.length === 0 ? (
            <View style={sharedStyles.tableRow}>
              <Text style={{ width: "100%", textAlign: "center", fontSize: 9, color: colors.textLight }}>
                لا توجد فواتير ضمن الفترة المحددة. — No invoices found for the selected period.
              </Text>
            </View>
          ) : (
            rows.map((r, idx) => {
              const sl = statusLabel(r.status);
              return (
                <View
                  key={`${r.invoiceNumber}-${idx}`}
                  style={[sharedStyles.tableRow, idx % 2 === 1 ? sharedStyles.tableRowAlt : {}]}
                  wrap={false}
                >
                  <Text style={[colDate,  { fontSize: 9 }]}>{formatIsoDate(r.dateIso)}</Text>
                  <Text style={[colInv,   { fontSize: 9 }]}>{sanitizeForPdfText(r.invoiceNumber)}</Text>
                  {/* Money cells: flexDirection row + justifyContent flex-end pushes content to the right edge */}
                  <View style={{ width: colTotal.width, flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 2 }}>
                    <CurrencyMark currency={r.currency} />
                    <Text style={{ fontSize: 9 }}>{fmtNumberOnly(r.total, r.currency)}</Text>
                  </View>
                  <View style={{ width: colPaid.width, flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 2 }}>
                    <CurrencyMark currency={r.currency} color={colors.success} />
                    <Text style={{ fontSize: 9, color: colors.success }}>{fmtNumberOnly(r.paid, r.currency)}</Text>
                  </View>
                  <View style={{ width: colOut.width, flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 2 }}>
                    <CurrencyMark currency={r.currency} color={r.outstanding > 0 ? colors.danger : colors.text} />
                    <Text style={{ fontSize: 9, color: r.outstanding > 0 ? colors.danger : colors.text }}>
                      {fmtNumberOnly(r.outstanding, r.currency)}
                    </Text>
                  </View>
                  {/* Status: two lines (Arabic + English) matching dashboard labels */}
                  <View style={{ width: colStatus.width, flexDirection: "column", justifyContent: "center", alignItems: "center" }}>
                    <Text style={{ fontSize: 8, fontWeight: "bold", color: sl.color, textAlign: "center" }}>{sl.ar}</Text>
                    <Text style={{ fontSize: 7, fontWeight: "bold", color: sl.color, textAlign: "center" }}>{sl.en}</Text>
                  </View>
                </View>
              );
            })
          )}
        </View>

        {/* ─── Per-currency totals + payment info — identical layout to invoice ─── */}
        {totalsByCurrency.length > 0 ? (
          <View style={sharedStyles.totalsWithPaymentRow} wrap={false}>
            {/* Payment info block — copied from invoice SAR section */}
            <View style={[sharedStyles.notes, sharedStyles.paymentCardInline]} wrap={false}>
              <BiInlineNotesTitle en="Payment Information" ar="معلومات الدفع" />
              {isBahrain ? (
                <>
                  <View style={{ flexDirection: "row", flexWrap: "nowrap", marginBottom: 3 }}>
                    <Text style={sharedStyles.notesText}>بنك البحرين الإسلامي</Text>
                    <Text style={sharedStyles.notesText}> | </Text>
                    <Text style={[sharedStyles.notesText, { fontSize: 8 }]}>Bahrain Islamic Bank</Text>
                  </View>
                  <View style={{ flexDirection: "column", marginBottom: 3 }}>
                    <View style={{ flexDirection: "row", flexWrap: "nowrap" }}>
                      <Text style={sharedStyles.notesText}>Account name</Text>
                      <Text style={sharedStyles.notesText}> | </Text>
                      <Text style={sharedStyles.notesText}>اسم الحساب:</Text>
                    </View>
                    <Text style={[sharedStyles.notesText, { fontSize: 8, marginTop: 1 }]}>
                      {" "}
                      {sanitizeForPdfText("EXCELLENCE FOR GENRAL TRADE AND LOGISTICS SERVICE")}
                    </Text>
                  </View>
                  <View style={{ flexDirection: "row", flexWrap: "nowrap", marginBottom: 3 }}>
                    <Text style={sharedStyles.notesText}>IBAN</Text>
                    <Text style={sharedStyles.notesText}> | </Text>
                    <Text style={sharedStyles.notesText}>رقم الآيبان:</Text>
                    <Text style={[sharedStyles.notesText, { fontSize: 8 }]}> {formatIbanGroups("BH70BIB00100001297615")}</Text>
                  </View>
                  <View style={{ flexDirection: "row", flexWrap: "nowrap" }}>
                    <Text style={sharedStyles.notesText}>التميز</Text>
                    <Text style={sharedStyles.notesText}> | </Text>
                    <Text style={[sharedStyles.notesText, { fontSize: 8 }]}>Excellence</Text>
                  </View>
                </>
              ) : (
                <>
                  <View style={{ flexDirection: "row", flexWrap: "nowrap", marginBottom: 3 }}>
                    <Text style={sharedStyles.notesText}>البنك الأهلي السعودي</Text>
                    <Text style={sharedStyles.notesText}> | </Text>
                    <Text style={[sharedStyles.notesText, { fontSize: 8 }]}>SNB AlAhli Saudi National Bank</Text>
                  </View>
                  <View style={{ flexDirection: "row", flexWrap: "nowrap", marginBottom: 3 }}>
                    <Text style={sharedStyles.notesText}>Account No.</Text>
                    <Text style={sharedStyles.notesText}> | </Text>
                    <Text style={sharedStyles.notesText}>رقم الحساب:</Text>
                    <Text style={sharedStyles.notesText}> 05200000544410</Text>
                  </View>
                  <View style={{ flexDirection: "row", flexWrap: "nowrap", marginBottom: 3 }}>
                    <Text style={sharedStyles.notesText}>IBAN</Text>
                    <Text style={sharedStyles.notesText}> | </Text>
                    <Text style={sharedStyles.notesText}>رقم الآيبان:</Text>
                    <Text style={[sharedStyles.notesText, { fontSize: 8 }]}> {formatIbanGroups("SA1910000005200000544410")}</Text>
                  </View>
                  <View style={{ flexDirection: "row", flexWrap: "nowrap" }}>
                    <Text style={sharedStyles.notesText}>مؤسسة التميز لاين</Text>
                    <Text style={sharedStyles.notesText}> | </Text>
                    <Text style={[sharedStyles.notesText, { fontSize: 8 }]}>Al Tamayoz Line Est.</Text>
                  </View>
                </>
              )}
              {ibanQrDataUri ? (
                <View style={{ flexDirection: "row", justifyContent: "flex-end", marginTop: 6 }}>
                  <View style={{ alignItems: "center" }}>
                    {/* eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer Image has no alt */}
                    <Image src={ibanQrDataUri} style={{ width: 40, height: 40 }} />
                    <Text style={[sharedStyles.notesText, { fontSize: 6, marginTop: 1, textAlign: "center" }]}>Scan to copy IBAN</Text>
                    <Text style={[sharedStyles.notesText, { fontSize: 6, textAlign: "center" }]}>امسح لنسخ الآيبان</Text>
                  </View>
                </View>
              ) : null}
            </View>

            <View style={sharedStyles.totalsSection}>
              {totalsByCurrency.map((t, i) => {
                const isLast = i === totalsByCurrency.length - 1;
                return (
                  <View
                    key={t.currency}
                    style={[
                      { width: "100%", paddingBottom: isLast ? 0 : 10 },
                      i > 0 ? { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 } : {},
                    ]}
                  >
                    {/* Currency label */}
                    <View style={sharedStyles.totalRow}>
                      <Text style={{ fontSize: 8, color: colors.textLight, textAlign: "right", marginRight: 6 }}>
                        {(t.currency ?? "").toUpperCase()}
                      </Text>
                    </View>

                    <View style={sharedStyles.totalRow}>
                      <Text style={{ fontSize: 10, textAlign: "right", marginRight: 6 }}>
                        {"Total | الإجمالي:"}
                      </Text>
                      <View style={sharedStyles.totalValueBox}>
                        <MoneyCell amount={t.total} currency={t.currency} />
                      </View>
                    </View>

                    <View style={sharedStyles.totalRow}>
                      <Text style={{ fontSize: 10, textAlign: "right", marginRight: 6 }}>
                        {"Paid | المدفوع:"}
                      </Text>
                      <View style={sharedStyles.totalValueBox}>
                        <MoneyCell amount={t.paid} currency={t.currency} color={colors.success} />
                      </View>
                    </View>

                    <View style={[sharedStyles.totalRow, sharedStyles.totalFinal]}>
                      <Text style={[{ fontSize: 14, textAlign: "right", marginRight: 6 }, sharedStyles.totalFinal]}>
                        {"Outstanding | المتبقي:"}
                      </Text>
                      <View style={[sharedStyles.totalValueBox, sharedStyles.totalFinal]}>
                        <MoneyCell
                          amount={t.outstanding}
                          currency={t.currency}
                          color={t.outstanding > 0 ? colors.danger : colors.primary}
                          bold
                          size={14}
                        />
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* ─── Footer — matches invoice footer ─── */}
        <View style={sharedStyles.footerRow} fixed>
          <Text style={sharedStyles.footerLeft}>{sanitizeForPdfText("Account Statement | كشف حساب")}</Text>
          <Text style={sharedStyles.footerRight}>
            {sanitizeForPdfText(`${formatIsoDate(fromIso)} — ${formatIsoDate(toIso)}`)}
          </Text>
        </View>

      </Page>
    </Document>
  );
}
