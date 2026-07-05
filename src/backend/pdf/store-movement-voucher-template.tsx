import React from "react";
import { Document, Image, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import type { CompanySettings } from "@/generated/prisma";
import { colors, PDF_FONT_FAMILY, formatDate } from "./shared-styles";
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
  page: {
    paddingHorizontal: 26,
    paddingTop: 78,
    paddingBottom: 130,
    fontSize: 9,
    fontFamily: PDF_FONT_FAMILY,
    color: colors.text,
  },
  pageBody: {
    flexDirection: "column",
  },
  panel: {
    borderWidth: 1,
    borderColor: "#bfdbfe",
    borderRadius: 6,
    backgroundColor: "#f8fbff",
    padding: 6,
  },
  panelBottom: {
    position: "absolute",
    left: 26,
    right: 26,
    bottom: 34,
  },
  header: {
    position: "absolute",
    top: 18,
    left: 26,
    right: 26,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  headerSide: {
    width: "32%",
  },
  headerSideRight: {
    width: "32%",
    alignItems: "flex-end",
  },
  headerCenter: {
    width: "36%",
    alignItems: "center",
  },
  companyName: {
    fontSize: 9,
    fontWeight: "bold",
    color: colors.primary,
  },
  companyMeta: {
    fontSize: 6.8,
    color: colors.textLight,
    marginTop: 1,
  },
  logo: {
    width: 96,
    height: 30,
    objectFit: "contain",
  },
  titleAr: {
    fontSize: 9.5,
    fontWeight: "bold",
    color: colors.primary,
    textAlign: "center",
    marginTop: 2,
  },
  titleEn: {
    fontSize: 7.5,
    fontWeight: "bold",
    color: colors.primary,
    textAlign: "center",
    marginTop: 1,
  },
  titleRule: {
    marginTop: 3,
    height: 1.5,
    width: 72,
    backgroundColor: colors.accent,
    alignSelf: "center",
  },
  infoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
  },
  infoCell: {
    width: "48%",
    flexDirection: "row",
    alignItems: "baseline",
    gap: 3,
    marginBottom: 2,
  },
  infoCellFull: {
    width: "100%",
    flexDirection: "row",
    alignItems: "baseline",
    gap: 3,
    marginBottom: 2,
  },
  infoLabel: {
    fontSize: 7.2,
    color: colors.textLight,
    flexShrink: 0,
  },
  infoValue: {
    fontSize: 8.2,
    color: colors.text,
    flexGrow: 1,
  },
  notesBox: {
    marginTop: 4,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: "#bfdbfe",
    borderRadius: 4,
    backgroundColor: "#ffffff",
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  notesLabel: {
    fontSize: 7.5,
    fontWeight: "bold",
    color: colors.textLight,
    marginBottom: 2,
  },
  notesValue: {
    fontSize: 8.2,
    lineHeight: 1.2,
    color: colors.text,
  },
  table: {
    borderWidth: 1,
    borderColor: "#bfdbfe",
    borderRadius: 4,
    overflow: "hidden",
    marginBottom: 5,
  },
  tableHead: {
    flexDirection: "row",
    backgroundColor: "#dbeafe",
    borderBottomWidth: 1,
    borderBottomColor: "#bfdbfe",
    paddingVertical: 3,
    paddingHorizontal: 6,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
    paddingVertical: 2.5,
    paddingHorizontal: 6,
    minHeight: 14,
  },
  tableRowLast: {
    borderBottomWidth: 0,
  },
  colNo: { width: "7%", textAlign: "center" },
  colDesc: { width: "68%", textAlign: "right" },
  colQty: { width: "25%", textAlign: "center" },
  headText: {
    fontSize: 7.5,
    fontWeight: "bold",
    color: colors.text,
  },
  bodyText: {
    fontSize: 7.8,
    lineHeight: 1.15,
    color: colors.text,
  },
  ackBox: {
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: 6,
    padding: 5,
    backgroundColor: "#eff6ff",
  },
  ackTitle: {
    fontSize: 7.8,
    fontWeight: "bold",
    color: colors.primary,
    marginBottom: 3,
    textAlign: "center",
  },
  ackCols: {
    flexDirection: "row",
    gap: 6,
  },
  ackCol: {
    flexGrow: 1,
    flexBasis: 0,
  },
  ackText: {
    fontSize: 6.5,
    lineHeight: 1.1,
    color: colors.text,
  },
  signatureRow: {
    marginTop: 6,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  signatureBox: {
    flexGrow: 1,
    borderTopWidth: 1,
    borderTopColor: colors.text,
    borderStyle: "dotted",
    paddingTop: 4,
    minHeight: 28,
  },
  signatureLabel: {
    fontSize: 7.5,
    color: colors.text,
    textAlign: "center",
    marginTop: 2,
  },
  footerRow: {
    position: "absolute",
    bottom: 18,
    left: 26,
    right: 26,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    fontSize: 7,
    color: colors.textLight,
  },
  footerLeft: {
    fontSize: 7,
    color: colors.textLight,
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
    companyPhone: isBahrain ? "+973 33800854" : "+966 538658447",
    companyCr: isBahrain ? "CR: 82568-1" : "CR: 2050180876",
    companyVat: isBahrain ? "VAT: 220015783200002" : "VAT: 312001104400003",
  };
}

function tableDensity(itemCount: number) {
  if (itemCount > 18) {
    return {
      rowPad: 1.5,
      bodySize: 7,
      lineHeight: 1.08,
      headSize: 7,
      headPad: 2,
    };
  }
  if (itemCount > 10) {
    return {
      rowPad: 2,
      bodySize: 7.4,
      lineHeight: 1.12,
      headSize: 7.2,
      headPad: 2.5,
    };
  }
  return {
    rowPad: 2.5,
    bodySize: 7.8,
    lineHeight: 1.15,
    headSize: 7.5,
    headPad: 3,
  };
}

function VoucherPageContent({ data, settings }: Props) {
  const brand = companyBranding(data.store.country, settings);
  const isReceive = data.kind === "receive";
  const titleAr = isReceive ? "إيصال استلام بضائع" : "إيصال صرف بضائع";
  const titleEn = isReceive ? "Goods Receipt Voucher" : "Goods Dispense Voucher";
  const notesText = data.notes?.trim() ? sanitizeForPdfText(data.notes.trim()) : "-";
  const movementDate = isReceive ? data.movementDate : (data.dispensedAt ?? data.movementDate);
  const warehouseLabel = sanitizeForPdfText(`${data.store.name} — ${data.store.city}`);
  const density = tableDensity(data.items.length);

  return (
    <>
      <View style={f.header} fixed>
        <View style={f.headerRow}>
          <View style={f.headerSide}>
            <Text style={f.companyName}>{brand.companyNameAr}</Text>
            <Text style={f.companyMeta}>{brand.companyNameEn}</Text>
            <Text style={f.companyMeta}>
              {brand.companyPhone} · {brand.companyCr}
            </Text>
          </View>

          <View style={f.headerCenter}>
            {brand.logoSrc ? (
              /* eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer Image has no alt */
              <Image src={brand.logoSrc} style={f.logo} />
            ) : null}
            <Text style={f.titleAr}>{titleAr}</Text>
            <Text style={f.titleEn}>{titleEn}</Text>
            <View style={f.titleRule} />
          </View>

          <View style={f.headerSideRight}>
            <Text style={[f.companyMeta, { textAlign: "right" }]}>{brand.companyVat}</Text>
          </View>
        </View>
      </View>

      <View style={f.pageBody}>
        <View style={f.panel}>
          <View style={f.infoGrid}>
              <View style={f.infoCell}>
                <Text style={f.infoLabel}>Warehouse | المستودع:</Text>
                <Text style={f.infoValue}>{warehouseLabel}</Text>
              </View>
              <View style={f.infoCell}>
                <Text style={f.infoLabel}>Date | التاريخ:</Text>
                <Text style={f.infoValue}>{formatDate(movementDate)}</Text>
              </View>
              <View style={f.infoCell}>
                <Text style={f.infoLabel}>Client | العميل:</Text>
                <Text style={f.infoValue}>{sanitizeForPdfText(data.clientName)}</Text>
              </View>
              {data.invoiceNumber ? (
                <View style={f.infoCell}>
                  <Text style={f.infoLabel}>Invoice # | الفاتورة:</Text>
                  <Text style={f.infoValue}>{sanitizeForPdfText(data.invoiceNumber)}</Text>
                </View>
              ) : null}
            </View>

            {data.items.length > 0 ? (
              <View style={f.table}>
                <View style={[f.tableHead, { paddingVertical: density.headPad }]}>
                  <Text style={[f.headText, f.colNo, { fontSize: density.headSize }]}>#</Text>
                  <Text style={[f.headText, f.colDesc, { fontSize: density.headSize }]}>
                    Description | الوصف
                  </Text>
                  <Text style={[f.headText, f.colQty, { fontSize: density.headSize }]}>Qty | الكمية</Text>
                </View>
                {data.items.map((item, idx) => (
                  <View
                    key={`${idx}-${item.description}`}
                    style={[
                      f.tableRow,
                      { paddingVertical: density.rowPad },
                      idx === data.items.length - 1 ? f.tableRowLast : {},
                    ]}
                  >
                    <Text style={[f.bodyText, f.colNo, { fontSize: density.bodySize, lineHeight: density.lineHeight }]}>
                      {idx + 1}
                    </Text>
                    <Text style={[f.bodyText, f.colDesc, { fontSize: density.bodySize, lineHeight: density.lineHeight }]}>
                      {sanitizeForPdfText(item.description)}
                    </Text>
                    <Text style={[f.bodyText, f.colQty, { fontSize: density.bodySize, lineHeight: density.lineHeight }]}>
                      {item.quantity.toLocaleString("en", { maximumFractionDigits: 2 })}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <View style={f.infoCellFull}>
                <Text style={f.infoLabel}>Goods | البضائع:</Text>
                <Text style={f.infoValue}>
                  {data.invoiceNumber
                    ? sanitizeForPdfText(`As per invoice ${data.invoiceNumber}`)
                    : "-"}
                </Text>
              </View>
            )}

            <View style={f.notesBox}>
              <Text style={f.notesLabel}>Notes | ملاحظات</Text>
              <Text style={f.notesValue}>{notesText}</Text>
            </View>
        </View>
      </View>

      <View style={f.panelBottom} wrap={false}>
        <View style={f.ackBox}>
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

      <View style={f.footerRow} fixed>
        <View style={{ flexDirection: "row", flexWrap: "nowrap", alignItems: "baseline" }}>
          <Text style={f.footerLeft}>Document #</Text>
          <Text style={f.footerLeft}> | </Text>
          <Text style={f.footerLeft}>رقم المستند:</Text>
          <Text style={f.footerLeft}> {sanitizeForPdfText(data.documentNo)}</Text>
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
      <Page size="A4" style={f.page}>
        <VoucherPageContent data={data} settings={settings} />
      </Page>
    </Document>
  );
}
