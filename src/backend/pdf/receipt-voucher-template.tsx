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
  /** Remaining invoice balance immediately after this receipt was applied.
   *  Used to render the auto "المتبقي: ..." line for old receipts whose
   *  saved `notes` predate the dialog's auto-fill feature. */
  remainingAfter?: number;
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
    marginBottom: 22,
  },
  fieldRowSplit: {
    flexDirection: "row",
    alignItems: "flex-end",
    marginBottom: 22,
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
    flexShrink: 0,
  },
  labelEnFixed: {
    fontSize: 11,
    color: colors.text,
    flexShrink: 0,
  },
  valueWrap: {
    flexGrow: 1,
    flexBasis: 0,
    marginHorizontal: 8,
    borderBottomWidth: 0.8,
    borderBottomColor: colors.text,
    borderStyle: "dotted",
    paddingHorizontal: 6,
    paddingTop: 14,
    paddingBottom: 3,
    minHeight: 16,
  },
  valueWrapFilled: {
    flexGrow: 1,
    flexBasis: 0,
    marginHorizontal: 8,
    paddingHorizontal: 6,
    paddingTop: 14,
    paddingBottom: 3,
    minHeight: 16,
  },
  valueText: {
    fontSize: 11,
    color: colors.text,
    textAlign: "center",
  },
  valueAmount: {
    fontSize: 11,
    color: colors.primary,
    fontWeight: "bold",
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
  notesWrap: {
    flexGrow: 1,
    flexBasis: 0,
    marginHorizontal: 8,
    borderBottomWidth: 0.8,
    borderBottomColor: colors.text,
    borderStyle: "dotted",
    paddingHorizontal: 6,
    paddingTop: 14,
    paddingBottom: 3,
    minHeight: 16,
  },
  notesWrapFilled: {
    flexGrow: 1,
    flexBasis: 0,
    marginHorizontal: 8,
    paddingHorizontal: 6,
    paddingTop: 14,
    paddingBottom: 3,
    minHeight: 16,
  },
  notesText: {
    fontSize: 11,
    color: colors.text,
    textAlign: "center",
  },
});

function fmtAmount(n: number, cur: string): string {
  return `${n.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;
}

const METHOD_LABEL_AR: Record<string, string> = {
  CASH: "نقدًا",
  BANK_TRANSFER: "تحويل بنكي",
  CHECK: "شيك",
  CARD: "بطاقة",
  OTHER: "أخرى",
};
const METHOD_LABEL_EN: Record<string, string> = {
  CASH: "Cash",
  BANK_TRANSFER: "Bank Transfer",
  CHECK: "Check",
  CARD: "Card",
  OTHER: "Other",
};

function ReceiptPageContent({ data, settings }: Props) {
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
  const methodEn = METHOD_LABEL_EN[data.paymentMethod] ?? data.paymentMethod;
  const methodAr = METHOD_LABEL_AR[data.paymentMethod] ?? data.paymentMethod;
  const methodText = sanitizeForPdfText(`${methodEn} / ${methodAr}`);
  // Receipts created via the dialog auto-fill (commit 3f4b701) saved
  // "المتبقي: ..." into `notes`. Now that the remaining balance has its own
  // dedicated row, treat that legacy machine-text as not-real notes so the
  // Notes row stays clean.
  const notesIsAutoFill = data.notes ? /^المتبقي:\s/.test(data.notes.trim()) : false;
  const realNotes = notesIsAutoFill ? null : data.notes;
  const notesText = realNotes ? sanitizeForPdfText(realNotes) : "-";
  const hasPartial = (data.remainingAfter ?? 0) > 1e-4;
  // Just the money — e.g. "180.00 BHD" — no "المتبقي:" prefix in the middle.
  const remainingValue = hasPartial ? fmtAmount(data.remainingAfter ?? 0, cur) : "";

  return (
    <>
      {/* Header */}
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

      {/* Body */}
      <View style={f.blurOuter}>
        <View style={f.blurPanel}>
          <View style={f.body}>
            <View style={f.fieldRowSplit}>
              <View style={f.cell}>
                <Text style={f.labelEn}>Invoice #:</Text>
                <View style={f.valueWrapFilled}>
                  <Text style={f.valueText}>{sanitizeForPdfText(invoice.invoiceNumber)}</Text>
                </View>
                <Text style={f.labelAr}>:رقم الفاتورة</Text>
              </View>
              <View style={f.cell}>
                <Text style={f.labelEn}>Date:</Text>
                <View style={f.valueWrapFilled}>
                  <Text style={f.valueText}>{formatDate(data.paymentDate)}</Text>
                </View>
                <Text style={f.labelAr}>:التاريخ</Text>
              </View>
            </View>

            <View style={f.fieldRow}>
              <Text style={f.labelEnFixed}>Received From Mr:</Text>
              <View style={f.valueWrapFilled}>
                <Text style={f.valueText}>{sanitizeForPdfText(nameValue)}</Text>
              </View>
              <Text style={f.labelArFixed}>:استلمنا من السيد</Text>
            </View>

            <View style={f.fieldRow}>
              <Text style={f.labelEnFixed}>Amount:</Text>
              <View style={f.valueWrapFilled}>
                <Text style={f.valueAmount}>{amountValue}</Text>
              </View>
              <Text style={f.labelArFixed}>:مبلغ وقدره</Text>
            </View>

            <View style={f.fieldRow}>
              <Text style={f.labelEnFixed}>Method:</Text>
              <View style={f.valueWrapFilled}>
                <Text style={f.valueText}>{methodText}</Text>
              </View>
              <Text style={f.labelArFixed}>:طريقة الدفع</Text>
            </View>

            {hasPartial ? (
              <View style={f.fieldRow}>
                <Text style={f.labelEnFixed}>Remaining:</Text>
                <View style={f.valueWrapFilled}>
                  <Text style={f.valueAmount}>{remainingValue}</Text>
                </View>
                <Text style={f.labelArFixed}>:المتبقي</Text>
              </View>
            ) : null}

            <View style={f.fieldRow}>
              <Text style={f.labelEnFixed}>Notes:</Text>
              <View style={realNotes ? f.notesWrapFilled : f.notesWrap}>
                <Text style={f.notesText}>{realNotes ? notesText : ""}</Text>
              </View>
              <Text style={f.labelArFixed}>:ملاحظات</Text>
            </View>

          </View>
        </View>
      </View>

      {/* Footer */}
      <View style={sharedStyles.footerRow} fixed>
        <View style={{ flexDirection: "row", flexWrap: "nowrap", alignItems: "baseline" }}>
          <Text style={sharedStyles.footerLeft}>Receipt #</Text>
          <Text style={sharedStyles.footerLeft}> | </Text>
          <Text style={sharedStyles.footerLeft}>رقم السند:</Text>
          <Text style={sharedStyles.footerLeft}> {sanitizeForPdfText(data.receiptLabel)}</Text>
        </View>
        <BiInlineFooter en="Thank you for your business!" ar="شكرًا لتعاملكم معنا" />
      </View>
    </>
  );
}

export function ReceiptVoucherTemplate({ data, settings }: Props) {
  return (
    <Document>
      <Page size="A4" style={sharedStyles.page}>
        <ReceiptPageContent data={data} settings={settings} />
      </Page>
    </Document>
  );
}

export function CombinedReceiptVouchersTemplate({
  items,
  settings,
}: {
  items: ReceiptVoucherData[];
  settings: CompanySettings | null;
}) {
  return (
    <Document>
      {items.map((data, idx) => (
        <Page key={`${data.receiptLabel}-${idx}`} size="A4" style={sharedStyles.page}>
          <ReceiptPageContent data={data} settings={settings} />
        </Page>
      ))}
    </Document>
  );
}
