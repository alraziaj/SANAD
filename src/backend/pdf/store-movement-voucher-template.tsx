import React from "react";
import { Document, Image, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import type { CompanySettings } from "@/generated/prisma";
import { colors, sharedStyles, formatDate } from "./shared-styles";
import { publicImageDataUri } from "./pdf-assets";
import { sanitizeForPdfTextSafe as sanitizeForPdfText } from "./pdf-text-sanitize";
import { BiInlineFooter } from "./pdf-bilingual";
import { LOGISTICS_ACK_TERMS_AR, LOGISTICS_ACK_TERMS_EN } from "./pdf-acknowledgment-terms";

export type StoreMovementVoucherKind = "receive" | "dispense";

export type StoreMovementVoucherData = {
  kind: StoreMovementVoucherKind;
  documentNo: string;
  movementDate: Date;
  dispensedAt?: Date | null;
  clientName: string;
  notes?: string | null;
  store: { name: string; country: string; city: string };
  invoiceNumber?: string | null;
  keeperName?: string | null;
  dispenserName?: string | null;
  items: Array<{ description: string; quantity: number }>;
};

type Props = {
  data: StoreMovementVoucherData;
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
  labelEn: {
    fontSize: 11,
    color: colors.text,
    flexShrink: 0,
  },
  labelEnFixed: {
    fontSize: 11,
    color: colors.text,
    flexShrink: 0,
  },
  valueWrapFilled: {
    flexGrow: 1,
    flexBasis: 0,
    marginHorizontal: 8,
    paddingHorizontal: 6,
    paddingTop: 12,
    paddingBottom: 3,
    minHeight: 16,
  },
  valueText: {
    fontSize: 11,
    color: colors.text,
    textAlign: "center",
  },
  labelAr: {
    fontSize: 11,
    color: colors.text,
    textAlign: "right",
    flexShrink: 0,
  },
  labelArFixed: {
    fontSize: 11,
    color: colors.text,
    textAlign: "right",
    flexShrink: 0,
  },
  table: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#bfdbfe",
    borderRadius: 8,
    overflow: "hidden",
  },
  tableHead: {
    flexDirection: "row",
    backgroundColor: "#dbeafe",
    borderBottomWidth: 1,
    borderBottomColor: "#bfdbfe",
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  colNo: { width: "8%", textAlign: "center" },
  colDesc: { width: "62%", textAlign: "center" },
  colQty: { width: "30%", textAlign: "center" },
  headText: {
    fontSize: 10,
    fontWeight: "bold",
    color: colors.text,
  },
  bodyText: {
    fontSize: 10,
    color: colors.text,
  },
  signatureRow: {
    marginTop: 28,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 24,
  },
  signatureBox: {
    flexGrow: 1,
    borderTopWidth: 1,
    borderTopColor: colors.text,
    borderStyle: "dotted",
    paddingTop: 8,
    minHeight: 48,
  },
  signatureLabel: {
    fontSize: 10,
    color: colors.text,
    textAlign: "center",
    marginTop: 4,
  },
  ackBox: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: 10,
    padding: 8,
    backgroundColor: "#eff6ff",
  },
  ackTitle: {
    fontSize: 10,
    fontWeight: "bold",
    color: colors.primary,
    marginBottom: 6,
    textAlign: "center",
  },
  ackCols: {
    flexDirection: "row",
    gap: 10,
  },
  ackCol: {
    flexGrow: 1,
    flexBasis: 0,
  },
  ackText: {
    fontSize: 7.4,
    lineHeight: 1.22,
    color: colors.text,
  },
});

function companyBranding(country: string, settings: CompanySettings | null) {
  const isBahrain = country.trim() === "البحرين";
  const logoSrc =
    publicImageDataUri(isBahrain ? "logo_formal_Bahrain.png" : "Logo_formal_KSA.png") ?? "";
  return {
    isBahrain,
    logoSrc,
    companyNameAr: isBahrain
      ? "التميز للتجارة العامة والخدمات اللوجستية"
      : "مؤسسة التميز لاين",
    companyNameEn: isBahrain
      ? "Excellence for General Trading and Logistics"
      : "Al Tamayoz Line Est.",
    companyEmail: settings?.email || "info@tamayozline.com",
    companyPhone: isBahrain ? "+973 33800854 | +973 33300736" : "+966 538658447",
    companyAddress: isBahrain
      ? "مملكة البحرين"
      : "المملكة العربية السعودية، الخبر · الدمام",
    companyCr: isBahrain
      ? "رقم السجل التجاري: 82568-1"
      : "رقم السجل التجاري: 2050180876",
    companyVat: isBahrain
      ? "الرقم الضريبي: 220015783200002"
      : "الرقم الضريبي: 312001104400003",
  };
}

function VoucherPageContent({ data, settings }: Props) {
  const brand = companyBranding(data.store.country, settings);
  const isReceive = data.kind === "receive";
  const titleAr = isReceive ? "إيصال استلام بضائع" : "إيصال صرف بضائع";
  const titleEn = isReceive ? "Goods Receipt Voucher" : "Goods Dispense Voucher";
  const notesText = data.notes?.trim() ? sanitizeForPdfText(data.notes.trim()) : "-";

  return (
    <>
      <View style={sharedStyles.headerKsa} fixed>
        <View style={sharedStyles.headerKsaRow}>
          <View style={[sharedStyles.headerKsaCompany, { width: "35%" }] as never}>
            <Text style={sharedStyles.companyNameKsaHeader}>{brand.companyNameAr}</Text>
            <Text style={sharedStyles.companyDetail}>{brand.companyNameEn}</Text>
            <Text style={sharedStyles.companyDetail}>{brand.companyAddress}</Text>
            <Text style={sharedStyles.companyDetail}>{brand.companyPhone}</Text>
            <Text style={sharedStyles.companyDetail}>{brand.companyEmail}</Text>
            <Text style={sharedStyles.companyDetail}>{brand.companyCr}</Text>
            <Text style={sharedStyles.companyDetail}>{brand.companyVat}</Text>
          </View>

          <View style={[sharedStyles.headerKsaCenter, { width: "30%" }] as never}>
            {brand.logoSrc ? (
              /* eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer Image has no alt */
              <Image
                src={brand.logoSrc}
                style={[sharedStyles.logoKsaCenter, { marginLeft: 18 }] as never}
              />
            ) : null}
            <Text style={sharedStyles.taxInvoiceTitleKsaAr}>{titleAr}</Text>
            <Text style={sharedStyles.taxInvoiceTitleKsaEn}>{titleEn}</Text>
            <View style={sharedStyles.titleAccentRuleKsa} />
          </View>

          <View style={{ width: "35%" }} />
        </View>
      </View>

      <View style={f.blurOuter}>
        <View style={f.blurPanel}>
          <View style={f.fieldRowSplit}>
            <View style={f.cell}>
              <Text style={f.labelEn}>Warehouse:</Text>
              <View style={f.valueWrapFilled}>
                <Text style={f.valueText}>
                  {sanitizeForPdfText(`${data.store.name} — ${data.store.city}`)}
                </Text>
              </View>
              <Text style={f.labelAr}>:المستودع</Text>
            </View>
            <View style={f.cell}>
              <Text style={f.labelEn}>Date:</Text>
              <View style={f.valueWrapFilled}>
                <Text style={f.valueText}>
                  {formatDate(isReceive ? data.movementDate : (data.dispensedAt ?? data.movementDate))}
                </Text>
              </View>
              <Text style={f.labelAr}>:التاريخ</Text>
            </View>
          </View>

          <View style={f.fieldRow}>
            <Text style={f.labelEnFixed}>Client:</Text>
            <View style={f.valueWrapFilled}>
              <Text style={f.valueText}>{sanitizeForPdfText(data.clientName)}</Text>
            </View>
            <Text style={f.labelArFixed}>:العميل</Text>
          </View>

          {data.invoiceNumber ? (
            <View style={f.fieldRow}>
              <Text style={f.labelEnFixed}>Invoice #:</Text>
              <View style={f.valueWrapFilled}>
                <Text style={f.valueText}>{sanitizeForPdfText(data.invoiceNumber)}</Text>
              </View>
              <Text style={f.labelArFixed}>:رقم الفاتورة</Text>
            </View>
          ) : null}

          {data.items.length > 0 ? (
            <View style={f.table}>
              <View style={f.tableHead}>
                <Text style={[f.headText, f.colNo]}>#</Text>
                <Text style={[f.headText, f.colDesc]}>Description | الوصف</Text>
                <Text style={[f.headText, f.colQty]}>Qty | الكمية</Text>
              </View>
              {data.items.map((item, idx) => (
                <View key={`${idx}-${item.description}`} style={f.tableRow}>
                  <Text style={[f.bodyText, f.colNo]}>{idx + 1}</Text>
                  <Text style={[f.bodyText, f.colDesc]}>{sanitizeForPdfText(item.description)}</Text>
                  <Text style={[f.bodyText, f.colQty]}>
                    {item.quantity.toLocaleString("en", { maximumFractionDigits: 2 })}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <View style={f.fieldRow}>
              <Text style={f.labelEnFixed}>Goods:</Text>
              <View style={f.valueWrapFilled}>
                <Text style={f.valueText}>
                  {data.invoiceNumber
                    ? sanitizeForPdfText(`As per invoice ${data.invoiceNumber}`)
                    : "-"}
                </Text>
              </View>
              <Text style={f.labelArFixed}>:البضائع</Text>
            </View>
          )}

          <View style={[f.fieldRow, { marginTop: 12 }]}>
            <Text style={f.labelEnFixed}>Notes:</Text>
            <View style={f.valueWrapFilled}>
              <Text style={f.valueText}>{notesText}</Text>
            </View>
            <Text style={f.labelArFixed}>:ملاحظات</Text>
          </View>

          <View style={f.ackBox} wrap={false}>
            <Text style={f.ackTitle}>إقرار وتعهد | Acknowledgment & Undertaking</Text>
            <View style={f.ackCols}>
              <View style={f.ackCol}>
                <Text style={f.ackText}>{sanitizeForPdfText(LOGISTICS_ACK_TERMS_AR)}</Text>
              </View>
              <View style={f.ackCol}>
                <Text style={f.ackText}>{sanitizeForPdfText(LOGISTICS_ACK_TERMS_EN)}</Text>
              </View>
            </View>
          </View>

          <View style={f.signatureRow}>
            <View style={f.signatureBox}>
              <Text style={f.signatureLabel}>
                Warehouse Keeper | أمين المستودع
                {data.keeperName ? `\n${sanitizeForPdfText(data.keeperName)}` : ""}
              </Text>
            </View>
            {isReceive ? (
              <View style={f.signatureBox}>
                <Text style={f.signatureLabel}>Client Signature | توقيع العميل</Text>
              </View>
            ) : (
              <View style={f.signatureBox}>
                <Text style={f.signatureLabel}>
                  Dispensed By | المصرف
                  {data.dispenserName ? `\n${sanitizeForPdfText(data.dispenserName)}` : ""}
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>

      <View style={sharedStyles.footerRow} fixed>
        <View style={{ flexDirection: "row", flexWrap: "nowrap", alignItems: "baseline" }}>
          <Text style={sharedStyles.footerLeft}>Document #</Text>
          <Text style={sharedStyles.footerLeft}> | </Text>
          <Text style={sharedStyles.footerLeft}>رقم المستند:</Text>
          <Text style={sharedStyles.footerLeft}> {sanitizeForPdfText(data.documentNo)}</Text>
        </View>
        <BiInlineFooter
          en="This document confirms warehouse goods movement."
          ar="هذا المستند يؤكد حركة البضائع في المستودع"
        />
      </View>
    </>
  );
}

export function StoreMovementVoucherTemplate({ data, settings }: Props) {
  return (
    <Document>
      <Page size="A4" style={sharedStyles.page}>
        <VoucherPageContent data={data} settings={settings} />
      </Page>
    </Document>
  );
}
