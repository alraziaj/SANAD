import React from "react";
import { Document, Image, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import type { CompanySettings } from "@/generated/prisma";
import { colors, sharedStyles, formatDate } from "./shared-styles";
import { publicImageDataUri } from "./pdf-assets";
import { sanitizeForPdfTextSafe as sanitizeForPdfText } from "./pdf-text-sanitize";
import { BiInlineFooter } from "./pdf-bilingual";

export type InvoicePartialClaimPdfData = {
  invoiceNumber: string;
  claimDate: Date;
  currency: string;
  client: {
    name: string;
    company?: string | null;
    phone?: string | null;
    taxId?: string | null;
  };
  invoiceTotal: number;
  invoiceSubtotal: number;
  invoiceTaxAmount: number;
  taxRate: number;
  claimSubtotal: number;
  claimTaxAmount: number;
  claimTotal: number;
  totalClaimed: number;
  unclaimedBalance: number;
  amountPaid: number;
  balanceDue: number;
  notes?: string | null;
};

type Props = {
  data: InvoicePartialClaimPdfData;
  settings: CompanySettings | null;
};

const f = StyleSheet.create({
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
  fieldRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    marginBottom: 18,
  },
  fieldRowSplit: {
    flexDirection: "row",
    alignItems: "flex-end",
    marginBottom: 18,
    gap: 24,
  },
  cell: {
    flexDirection: "row",
    alignItems: "flex-end",
    flexGrow: 1,
    flexBasis: 0,
  },
  labelEn: { fontSize: 11, color: colors.text, flexShrink: 0 },
  labelEnFixed: { fontSize: 11, color: colors.text, flexShrink: 0 },
  valueWrapFilled: {
    flexGrow: 1,
    flexBasis: 0,
    marginHorizontal: 8,
    paddingHorizontal: 6,
    paddingTop: 12,
    paddingBottom: 3,
    minHeight: 16,
  },
  valueText: { fontSize: 11, color: colors.text, textAlign: "center" },
  valueAmount: {
    fontSize: 11,
    color: colors.primary,
    fontWeight: "bold",
    textAlign: "center",
  },
  labelAr: { fontSize: 11, color: colors.text, textAlign: "right", flexShrink: 0 },
  labelArFixed: { fontSize: 11, color: colors.text, textAlign: "right", flexShrink: 0 },
  notesWrapFilled: {
    flexGrow: 1,
    flexBasis: 0,
    marginHorizontal: 8,
    paddingHorizontal: 6,
    paddingTop: 12,
    paddingBottom: 3,
    minHeight: 16,
  },
  notesText: { fontSize: 11, color: colors.text, textAlign: "center" },
});

function fmtAmount(n: number, cur: string): string {
  return `${n.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;
}

function ClaimPageContent({ data, settings }: Props) {
  const cur = (data.currency ?? "USD").toUpperCase();
  const isBahrain = cur === "BHD";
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

  const nameValue = [data.client.name, data.client.company].filter(Boolean).join(" — ");
  const notesText = data.notes?.trim() ? sanitizeForPdfText(data.notes.trim()) : "-";

  function amountRow(en: string, ar: string, value: string, highlight = false) {
    return (
      <View style={f.fieldRow}>
        <Text style={f.labelEnFixed}>{en}:</Text>
        <View style={f.valueWrapFilled}>
          <Text style={highlight ? f.valueAmount : f.valueText}>{value}</Text>
        </View>
        <Text style={f.labelArFixed}>:{ar}</Text>
      </View>
    );
  }

  return (
    <>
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
            <Text style={sharedStyles.taxInvoiceTitleKsaAr}>مطالبة جزء من فاتورة</Text>
            <Text style={sharedStyles.taxInvoiceTitleKsaEn}>Partial Invoice Claim</Text>
            <View style={sharedStyles.titleAccentRuleKsa} />
          </View>
          <View style={{ width: "35%" }} />
        </View>
      </View>

      <View style={f.blurOuter}>
        <View style={f.blurPanel}>
          <View style={f.fieldRowSplit}>
            <View style={f.cell}>
              <Text style={f.labelEn}>Invoice #:</Text>
              <View style={f.valueWrapFilled}>
                <Text style={f.valueText}>{sanitizeForPdfText(data.invoiceNumber)}</Text>
              </View>
              <Text style={f.labelAr}>:رقم الفاتورة</Text>
            </View>
            <View style={f.cell}>
              <Text style={f.labelEn}>Date:</Text>
              <View style={f.valueWrapFilled}>
                <Text style={f.valueText}>{formatDate(data.claimDate)}</Text>
              </View>
              <Text style={f.labelAr}>:التاريخ</Text>
            </View>
          </View>

          <View style={f.fieldRow}>
            <Text style={f.labelEnFixed}>Client:</Text>
            <View style={f.valueWrapFilled}>
              <Text style={f.valueText}>{sanitizeForPdfText(nameValue)}</Text>
            </View>
            <Text style={f.labelArFixed}>:العميل</Text>
          </View>

          {amountRow("Original Invoice Total", "إجمالي الفاتورة الأصلي", fmtAmount(data.invoiceTotal, cur))}
          {amountRow("Claim Subtotal", "المبلغ قبل الضريبة", fmtAmount(data.claimSubtotal, cur))}
          {amountRow(
            `VAT (${data.taxRate}%)`,
            `الضريبة (${data.taxRate}%)`,
            fmtAmount(data.claimTaxAmount, cur),
          )}
          {amountRow("This Claim Total", "مبلغ هذه المطالبة", fmtAmount(data.claimTotal, cur), true)}
          {amountRow("Total Claimed", "إجمالي المطالبات", fmtAmount(data.totalClaimed, cur))}
          {amountRow("Unclaimed Balance", "المتبقي غير مطالب به", fmtAmount(data.unclaimedBalance, cur))}
          {amountRow("Amount Paid", "المدفوع على الفاتورة", fmtAmount(data.amountPaid, cur))}
          {amountRow("Balance Due", "المتبقي للتحصيل", fmtAmount(data.balanceDue, cur), true)}

          <View style={f.fieldRow}>
            <Text style={f.labelEnFixed}>Notes:</Text>
            <View style={data.notes?.trim() ? f.notesWrapFilled : f.valueWrapFilled}>
              <Text style={f.notesText}>{notesText}</Text>
            </View>
            <Text style={f.labelArFixed}>:ملاحظات</Text>
          </View>
        </View>
      </View>

      <View style={sharedStyles.footerRow} fixed>
        <View style={{ flexDirection: "row", flexWrap: "nowrap", alignItems: "baseline" }}>
          <Text style={sharedStyles.footerLeft}>Linked Invoice</Text>
          <Text style={sharedStyles.footerLeft}> | </Text>
          <Text style={sharedStyles.footerLeft}>الفاتورة المرتبطة:</Text>
          <Text style={sharedStyles.footerLeft}> {sanitizeForPdfText(data.invoiceNumber)}</Text>
        </View>
        <BiInlineFooter
          en="This document is a partial payment claim linked to the invoice above."
          ar="هذا المستند مطالبة بجزء من الفاتورة المرتبطة أعلاه"
        />
      </View>
    </>
  );
}

export function InvoicePartialClaimTemplate({ data, settings }: Props) {
  return (
    <Document>
      <Page size="A4" style={sharedStyles.page}>
        <ClaimPageContent data={data} settings={settings} />
      </Page>
    </Document>
  );
}
