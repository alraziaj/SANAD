import React from "react";
import { Document, Image, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import type { CompanySettings } from "@/generated/prisma";
import { colors, sharedStyles, formatDate } from "./shared-styles";
import { publicImageDataUri } from "./pdf-assets";
import { sanitizeForPdfTextSafe as sanitizeForPdfText } from "./pdf-text-sanitize";
import { BiInlineLabel, BilingualKvRow } from "./pdf-bilingual";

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

const s = StyleSheet.create({
  // Signature
  sigRow: {
    flexDirection: "row",
    gap: 14,
    marginTop: 24,
  },
  sigBox: {
    flexGrow: 1,
    flexBasis: 0,
    borderTopWidth: 1.5,
    borderTopColor: colors.border,
    paddingTop: 7,
    alignItems: "center",
    minHeight: 48,
  },
  sigLabel: {
    fontSize: 8.5,
    color: colors.textLight,
    textAlign: "center",
  },
  stamp: {
    position: "absolute",
    bottom: 36,
    right: 40,
    fontSize: 7,
    color: colors.textLight,
    textAlign: "right",
  },
});

function fmtAmount(n: number, cur: string): string {
  return `${n.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;
}

function paymentMethodLabel(method: string): { ar: string; en: string } {
  const map: Record<string, { ar: string; en: string }> = {
    CASH: { ar: "نقدًا", en: "Cash" },
    BANK_TRANSFER: { ar: "تحويل بنكي", en: "Bank Transfer" },
    CHECK: { ar: "شيك", en: "Cheque" },
    CARD: { ar: "بطاقة", en: "Card" },
    OTHER: { ar: "أخرى", en: "Other" },
  };
  return map[method] ?? { ar: method, en: method };
}

export function ReceiptVoucherTemplate({ data, settings }: Props) {
  const cur = (data.currency ?? "USD").toUpperCase();
  const isSaudi = cur === "SAR";
  const isBahrain = cur === "BHD";

  const { invoice, client } = data;
  const method = paymentMethodLabel(data.paymentMethod);

  const ksaLogoSrc = publicImageDataUri("Logo_formal_KSA.png") ?? "";
  const bhLogoSrc = publicImageDataUri("logo_formal_Bahrain.png") ?? "";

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

  // Build field values
  const clientValue = [client.name, client.company].filter(Boolean).join(" — ");
  const amountValue = fmtAmount(data.amount, cur);
  const paymentValue = `${method.ar} / ${method.en}${data.transactionRef ? `  ·  ${data.transactionRef}` : ""}`;
  const beingValue = [
    `فاتورة رقم ${invoice.invoiceNumber}`,
    data.notes?.trim() || null,
  ]
    .filter(Boolean)
    .join("  ·  ");

  return (
    <Document>
      <Page size="A4" style={sharedStyles.page}>
        {/* ─── Header (same as invoices) ─── */}
        {isSaudi ? (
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
                {ksaLogoSrc ? (
                  <Image src={ksaLogoSrc} style={sharedStyles.logoKsaCenter} />
                ) : null}
                <Text style={sharedStyles.taxInvoiceTitleKsaAr}>سند قبض</Text>
                <Text style={sharedStyles.taxInvoiceTitleKsaEn}>Receipt Voucher</Text>
                <View style={sharedStyles.titleAccentRuleKsa} />
              </View>
              <View style={sharedStyles.headerKsaQrWrap} />
            </View>
          </View>
        ) : (
          <View style={sharedStyles.header} fixed>
            <View style={sharedStyles.headerLogoCorner}>
              {(isBahrain ? bhLogoSrc : ksaLogoSrc) ? (
                <Image
                  src={(isBahrain ? bhLogoSrc : ksaLogoSrc) || ""}
                  style={sharedStyles.logoCompact}
                />
              ) : null}
            </View>
            <View style={sharedStyles.headerBody}>
              <View style={sharedStyles.headerLeftCol}>
                <Text style={[sharedStyles.companyName, isBahrain ? { fontSize: 16, marginBottom: 2 } : null] as never}>{companyNameAr}</Text>
                <Text style={[sharedStyles.companyDetail, isBahrain ? { fontSize: 8, marginBottom: 1 } : null] as never}>{companyNameEn}</Text>
                <Text style={[sharedStyles.companyDetail, isBahrain ? { fontSize: 8, marginBottom: 1 } : null] as never}>{companyAddress}</Text>
                <Text style={[sharedStyles.companyDetail, isBahrain ? { fontSize: 8, marginBottom: 1 } : null] as never}>{companyPhone}</Text>
                <Text style={[sharedStyles.companyDetail, isBahrain ? { fontSize: 8, marginBottom: 1 } : null] as never}>{companyEmail}</Text>
                <Text style={[sharedStyles.companyDetail, isBahrain ? { fontSize: 8, marginBottom: 1 } : null] as never}>{companyCr}</Text>
                <Text style={[sharedStyles.companyDetail, isBahrain ? { fontSize: 8, marginBottom: 1 } : null] as never}>{companyVat}</Text>
              </View>
              <View style={sharedStyles.headerTaxTitleCol}>
                <Text style={sharedStyles.taxInvoiceTitleAr}>سند قبض</Text>
                <Text style={sharedStyles.taxInvoiceTitleEn}>Receipt Voucher</Text>
                <View style={sharedStyles.titleAccentRule} />
              </View>
            </View>
          </View>
        )}

        {/* ─── Info Row (same layout as invoice — everything in two side-by-side columns) ─── */}
        <View style={sharedStyles.infoRow}>
          {/* Left: client info */}
          <View style={sharedStyles.infoBlock}>
            <BiInlineLabel en="Client Info" ar="معلومات العميل" />
            <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(client.name)}</Text>
            {client.company ? (
              <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(client.company)}</Text>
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
          </View>

          {/* Right: all receipt details + payment info */}
          <View style={sharedStyles.infoBlock}>
            <BiInlineLabel en="Receipt Details" ar="تفاصيل السند" />
            <BilingualKvRow
              labelEn="Receipt #"
              labelAr="رقم السند"
              value={sanitizeForPdfText(data.receiptLabel)}
            />
            <BilingualKvRow
              labelEn="Payment date"
              labelAr="تاريخ الدفع"
              value={formatDate(data.paymentDate)}
            />
            <BilingualKvRow
              labelEn="Invoice #"
              labelAr="رقم الفاتورة"
              value={sanitizeForPdfText(invoice.invoiceNumber)}
            />
            <BilingualKvRow
              labelEn="Invoice date"
              labelAr="تاريخ الفاتورة"
              value={formatDate(invoice.issueDate)}
            />
            <BilingualKvRow
              labelEn="Amount"
              labelAr="المبلغ المستلم"
              value={amountValue}
            />
            <BilingualKvRow
              labelEn="Payment method"
              labelAr="طريقة الدفع"
              value={sanitizeForPdfText(paymentValue)}
            />
            {data.transactionRef ? (
              <BilingualKvRow
                labelEn="Transaction ref"
                labelAr="المرجع"
                value={sanitizeForPdfText(data.transactionRef)}
              />
            ) : null}
            <BilingualKvRow
              labelEn="Being"
              labelAr="وذلك مقابل"
              value={sanitizeForPdfText(beingValue)}
            />
          </View>
        </View>

        {/* ─── Footer stamp ─── */}
        <Text style={s.stamp}>
          {`${data.receiptLabel} • ${formatDate(data.paymentDate)}`}
        </Text>
      </Page>
    </Document>
  );
}
