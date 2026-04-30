import React from "react";
import { Document, Image, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import type { CompanySettings } from "@/generated/prisma";
import { colors, sharedStyles, formatDate } from "./shared-styles";
import { publicImageDataUri } from "./pdf-assets";
import { sanitizeForPdfTextSafe as sanitizeForPdfText } from "./pdf-text-sanitize";
import { BiInlineFooter } from "./pdf-bilingual";

export type ReceiptVoucherData = {
  receiptLabel: string;
  paymentDate: Date;
  amount: number;
  currency: string;
  paymentMethod: string;
  transactionRef?: string | null;
  notes?: string | null;
  invoice: {
    invoiceNumber: string;
    issueDate: Date;
    total: number;
    amountPaid: number;
  };
  client: {
    name: string;
    company?: string | null;
    phone?: string | null;
    taxId?: string | null;
  };
};

type Props = {
  data: ReceiptVoucherData;
  settings: CompanySettings | null;
};

const f = StyleSheet.create({
  // ─── Blue blur panel wrapping the body ────────────────────────────────
  blurOuter: {
    marginTop: 12,
    marginBottom: 18,
    backgroundColor: "#dbeafe",
    borderRadius: 22,
    padding: 5,
  },
  blurPanel: {
    backgroundColor: "#eff6ff",
    borderWidth: 1,
    borderColor: "#bfdbfe",
    borderRadius: 18,
    paddingVertical: 24,
    paddingHorizontal: 24,
  },
  body: {
    marginTop: 0,
  },
  fieldRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    marginBottom: 28,
  },
  fieldRowSplit: {
    flexDirection: "row",
    alignItems: "flex-end",
    marginBottom: 28,
    gap: 28,
  },
  cell: {
    flexDirection: "row",
    alignItems: "flex-end",
    flexGrow: 1,
    flexBasis: 0,
  },
  labelEn: {
    fontSize: 11,
    color: colors.text,
  },
  labelEnFixed: {
    width: 130,
    fontSize: 11,
    color: colors.text,
  },
  valueWrap: {
    flexGrow: 1,
    flexBasis: 0,
    marginHorizontal: 8,
    borderBottomWidth: 0.8,
    borderBottomColor: colors.text,
    borderStyle: "dotted",
    paddingHorizontal: 6,
    paddingBottom: 3,
    minHeight: 16,
  },
  valueText: {
    fontSize: 11,
    color: colors.text,
  },
  valueAmount: {
    fontSize: 12,
    color: colors.primary,
    fontWeight: "bold",
  },
  labelAr: {
    fontSize: 11,
    color: colors.text,
    textAlign: "right",
  },
  labelArFixed: {
    width: 130,
    fontSize: 11,
    color: colors.text,
    textAlign: "right",
  },
});

function fmtAmount(n: number, cur: string): string {
  return `${n.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;
}

export function ReceiptVoucherTemplate({ data, settings }: Props) {
  const cur = (data.currency ?? "USD").toUpperCase();
  const isBahrain = cur === "BHD";

  const { invoice, client } = data;

  const logoSrc =
    publicImageDataUri(isBahrain ? "logo_formal_Bahrain.png" : "Logo_formal_KSA.png") ?? "";

  const companyNameAr = isBahrain
    ? "التميز للتجارة العامة والخدمات اللوجستية"
    : "مؤسسة التميز لاين";
  const companyNameEn = isBahrain
    ? "Excellence for General Trading and Logistics"
    : "Al Tamayoz Line Est.";
  const companyEmail = settings?.email || "info@tamayozline.com";
  const companyPhone = isBahrain ? "+973 33800854 | +973 33300736" : "+966 538658447";
  const companyAddress = isBahrain
    ? "مملكة البحرين"
    : "المملكة العربية السعودية، الخبر · الدمام";
  const companyCr = isBahrain
    ? "رقم السجل التجاري: 82568-1"
    : "رقم السجل التجاري: 2050180876";
  const companyVat = isBahrain
    ? "الرقم الضريبي: 220015783200002"
    : "الرقم الضريبي: 312001104400003";

  const nameValue = [client.name, client.company].filter(Boolean).join(" — ");
  const amountValue = fmtAmount(data.amount, cur);

  return (
    <Document>
      <Page size="A4" style={sharedStyles.page}>
        {/* ─── Header: company info | centered logo + title | balanced empty side ─── */}
        <View style={sharedStyles.headerKsa} fixed>
          <View style={sharedStyles.headerKsaRow}>
            <View style={[sharedStyles.headerKsaCompany, { width: "35%" }] as never}>
              <Text style={sharedStyles.companyNameKsaHeader}>{companyNameAr}</Text>
              <Text style={sharedStyles.companyDetail}>{companyNameEn}</Text>
              <Text style={sharedStyles.companyDetail}>{companyAddress}</Text>
              <Text style={sharedStyles.companyDetail}>{companyPhone}</Text>
              <Text style={sharedStyles.companyDetail}>{companyEmail}</Text>
              <Text style={sharedStyles.companyDetail}>{companyCr}</Text>
              <Text style={sharedStyles.companyDetail}>{companyVat}</Text>
            </View>

            <View style={[sharedStyles.headerKsaCenter, { width: "30%" }] as never}>
              {logoSrc ? (
                /* eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer Image has no alt */
                <Image
                  src={logoSrc}
                  style={[sharedStyles.logoKsaCenter, { marginLeft: 18 }] as never}
                />
              ) : null}
              <Text style={sharedStyles.taxInvoiceTitleKsaAr}>سند قبض</Text>
              <Text style={sharedStyles.taxInvoiceTitleKsaEn}>Receipt Voucher</Text>
              <View style={sharedStyles.titleAccentRuleKsa} />
            </View>

            <View style={{ width: "35%" }} />
          </View>
        </View>

        {/* ─── Body: 4 voucher fields inside a blue blur box ─── */}
        <View style={f.blurOuter}>
          <View style={f.blurPanel}>
            <View style={f.body}>
              {/* Invoice # + Date */}
              <View style={f.fieldRowSplit}>
                <View style={f.cell}>
                  <Text style={f.labelEn}>Invoice #:</Text>
                  <View style={f.valueWrap}>
                    <Text style={f.valueText}>{sanitizeForPdfText(invoice.invoiceNumber)}</Text>
                  </View>
                  <Text style={f.labelAr}>:رقم الفاتورة</Text>
                </View>
                <View style={f.cell}>
                  <Text style={f.labelEn}>Date:</Text>
                  <View style={f.valueWrap}>
                    <Text style={f.valueText}>{formatDate(data.paymentDate)}</Text>
                  </View>
                  <Text style={f.labelAr}>:التاريخ</Text>
                </View>
              </View>

              {/* Received From Mr (name) */}
              <View style={f.fieldRow}>
                <Text style={f.labelEnFixed}>Received From Mr:</Text>
                <View style={f.valueWrap}>
                  <Text style={f.valueText}>{sanitizeForPdfText(nameValue)}</Text>
                </View>
                <Text style={f.labelArFixed}>:استلمنا من السيد</Text>
              </View>

              {/* Amount */}
              <View style={f.fieldRow}>
                <Text style={f.labelEnFixed}>Amount:</Text>
                <View style={f.valueWrap}>
                  <Text style={f.valueAmount}>{amountValue}</Text>
                </View>
                <Text style={f.labelArFixed}>:مبلغ وقدره</Text>
              </View>
            </View>
          </View>
        </View>

        {/* ─── Footer (exact copy of invoice template) ─── */}
        <View style={sharedStyles.footerRow} fixed>
          <View style={{ flexDirection: "row", flexWrap: "nowrap", alignItems: "baseline" }}>
            <Text style={sharedStyles.footerLeft}>Receipt #</Text>
            <Text style={sharedStyles.footerLeft}> | </Text>
            <Text style={sharedStyles.footerLeft}>رقم السند:</Text>
            <Text style={sharedStyles.footerLeft}> {sanitizeForPdfText(data.receiptLabel)}</Text>
          </View>
          <BiInlineFooter en="Thank you for your business!" ar="شكرًا لتعاملكم معنا" />
        </View>
      </Page>
    </Document>
  );
}
