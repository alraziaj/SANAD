import React from "react";
import { Document, Image, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import { colors, sharedStyles, formatDate, formatPdfNumber, formatCurrencyNumber } from "./shared-styles";
import type { Invoice, InvoiceItem, Client, CompanySettings, QuoteItem } from "@/generated/prisma";
import {
  isSarDomesticFreightRoute,
  isSarInternationalFreightRoute,
  pdfLineDescriptionForSarCrossBorder,
  ZATCA_ZERO_RATED_INTL_NOTE_EN,
  ZATCA_ZERO_RATED_INTL_NOTE_AR,
} from "@/frontend/sar-zatca-route";
import { publicImageDataUri } from "./pdf-assets";
import {
  BiInlineFooter,
  BiInlineLabel,
  BiInlineNotesTitle,
  BiInlineTotalColumn,
  BiInlineVatLabels,
  BilingualKvRow,
  BilingualRoutePoint,
} from "./pdf-bilingual";
import { sanitizeForPdfTextSafe as sanitizeForPdfText } from "./pdf-text-sanitize";
import { PdfMoney } from "./pdf-money";
import { formatIbanGroups } from "./iban-qr";

type InvoiceWithRelations = Invoice & {
  client: Client;
  items: InvoiceItem[];
  convertedFromQuote?: { items: QuoteItem[] } | null;
};

export type NoteQrEntry = { label: string; number: string; qrDataUri: string };

type Props = {
  invoice: InvoiceWithRelations;
  settings: CompanySettings | null;
  /** بيانات TLV ضمن QR — يُولَّد في مسار PDF للفواتير SAR فقط */
  zatcaQrDataUri?: string | null;
  /** QR للآيبان لتسهيل النسخ (بديل عملي داخل PDF) */
  ibanQrDataUri?: string | null;
  draft?: boolean;
  /** إشعارات دائن/مدين مرتبطة — كل إشعار يُعرض كـ QR قابل للمسح يفتح PDF الإشعار */
  noteQrs?: NoteQrEntry[];
  /** Generate a Purchase Order view from the invoice data. */
  variant?: "invoice" | "purchaseOrder";
  /** Append shipping receipts (sender/receiver) to the PDF. Default: false. */
  includeShippingReceipts?: boolean;
};

const receiptStyles = StyleSheet.create({
  page: {
    padding: 22,
    fontSize: 10,
    fontFamily: (sharedStyles.page as unknown as { fontFamily?: string }).fontFamily,
    color: colors.text,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 8,
  },
  headerTitles: {
    flexGrow: 1,
    flexBasis: 0,
  },
  titleAr: {
    fontSize: 18,
    fontWeight: "bold",
    color: colors.primary,
    textAlign: "right",
  },
  titleEn: {
    fontSize: 12,
    fontWeight: "bold",
    color: colors.primary,
    textAlign: "left",
    marginTop: 2,
  },
  badge: {
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: "#fffbeb",
    minWidth: 180,
  },
  badgeLine: {
    fontSize: 8.5,
    color: colors.textLight,
    marginBottom: 2,
  },
  mainBlock: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "white",
  },
  blockHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: "#eff6ff",
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  blockHeaderTitle: {
    fontSize: 12,
    fontWeight: "bold",
    color: colors.primary,
  },
  blockHeaderSub: {
    fontSize: 8.2,
    color: colors.textLight,
  },
  blockBody: {
    padding: 10,
  },
  twoColRow: {
    flexDirection: "row",
    gap: 10,
  },
  col: {
    flexGrow: 1,
    flexBasis: 0,
  },
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 10,
    backgroundColor: "white",
    marginBottom: 10,
  },
  cardTitle: {
    fontSize: 10,
    fontWeight: "bold",
    color: colors.primary,
    marginBottom: 6,
  },
  itemsParaBox: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: "#fde68a",
    borderRadius: 10,
    backgroundColor: "#fffbeb",
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  itemsParaTitle: {
    fontSize: 9,
    fontWeight: "bold",
    color: colors.primary,
    marginBottom: 4,
    textAlign: "right",
  },
  itemsParaText: {
    fontSize: 8.2,
    lineHeight: 1.25,
    color: colors.text,
    textAlign: "right",
  },
  kvRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 3,
  },
  kvLabel: {
    fontSize: 9,
    color: colors.textLight,
  },
  kvValue: {
    fontSize: 9,
    color: colors.text,
    fontWeight: "bold",
  },
  ackBox: {
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: 10,
    padding: 8,
    backgroundColor: "#eff6ff",
    marginTop: 8,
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
  sigRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },
  sigBox: {
    flexGrow: 1,
    flexBasis: 0,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 8,
    minHeight: 58,
    justifyContent: "space-between",
  },
  sigLabel: {
    fontSize: 9,
    color: colors.textLight,
  },
  sigLine: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: 18,
  },
  companyLogoWrap: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 8,
  },
  companyLogo: {
    width: 120,
    height: 36,
    objectFit: "contain",
  },
  footer: {
    position: "absolute",
    bottom: 18,
    left: 28,
    right: 28,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 6,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  footerText: {
    fontSize: 8,
    color: colors.textLight,
  },
});

function stripZatcaIntlNote(raw: string | null | undefined): string {
  const s = (raw ?? "").trim();
  if (!s) return "";
  // Remove the exact ZATCA international note block (EN/AR), plus surrounding blank lines.
  const lines = s.split(/\r?\n/).map((l) => l.trimEnd());
  const out: string[] = [];
  for (const line of lines) {
    const t = line.trim();
    if (!t) {
      out.push("");
      continue;
    }
    if (t === ZATCA_ZERO_RATED_INTL_NOTE_EN || t === ZATCA_ZERO_RATED_INTL_NOTE_AR) {
      continue;
    }
    out.push(line);
  }
  // Collapse excessive blank lines created by removal.
  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function InvoicePdfTemplate({
  invoice,
  settings,
  zatcaQrDataUri = null,
  ibanQrDataUri = null,
  draft = false,
  noteQrs,
  variant = "invoice",
  includeShippingReceipts = false,
}: Props) {
  const isPurchaseOrder = variant === "purchaseOrder";
  const isSaudi = (invoice.currency ?? "").toUpperCase() === "SAR";
  const isBahrain = (invoice.currency ?? "").toUpperCase() === "BHD";
  const isInternational = Boolean((invoice as unknown as { isInternational?: boolean }).isInternational);
  const isCommercialInvoice = isInternational && Number(invoice.taxRate ?? 0) === 0;
  const docType = ((invoice as unknown as { docType?: string }).docType ?? "STANDARD") as
    | "STANDARD"
    | "STORAGE"
    | "SHIPPING";
  const invPeriodFrom = (invoice as unknown as { periodFrom?: Date | string | null }).periodFrom ?? null;
  const invPeriodTo = (invoice as unknown as { periodTo?: Date | string | null }).periodTo ?? null;
  const invSenderPhone = (invoice as unknown as { senderPhone?: string | null }).senderPhone ?? null;
  const invReceiverName = (invoice as unknown as { receiverName?: string | null }).receiverName ?? null;
  const invReceiverPhone = (invoice as unknown as { receiverPhone?: string | null }).receiverPhone ?? null;
  const amountPaid = Number(invoice.amountPaid ?? 0) || 0;
  const totalAmount = Number(invoice.total ?? 0) || 0;
  const balanceDue = Math.max(0, totalAmount - amountPaid);
  const fullyPaid = amountPaid >= totalAmount - 1e-4;
  const paymentStatusAr =
    invoice.status === "CANCELLED"
      ? "مؤرشف"
      : fullyPaid
        ? "مدفوع"
        : amountPaid > 0
          ? "قيد التحصيل (مدفوع جزئياً)"
          : "قيد التحصيل";
  const paymentStatusEn =
    invoice.status === "CANCELLED"
      ? "Archived"
      : fullyPaid
        ? "Paid"
        : amountPaid > 0
          ? "Collecting (Partially Paid)"
          : "Collecting";
  const receiptCompanyNameAr = isBahrain ? "التميز للتجارة العامة والخدمات اللوجستية" : "مؤسسة التميز لاين";
  const receiptCompanyNameEn = isBahrain
    ? "Excellence for General Trading and Logistics"
    : "Al Tamayoz Line Est.";
  const receiptCompanyLogoSrc =
    (isBahrain ? publicImageDataUri("logo_formal_Bahrain.png") : publicImageDataUri("Logo_formal_KSA.png")) ?? "";
  const receiptFooterCompany = `${receiptCompanyNameAr} | ${receiptCompanyNameEn}`;
  const receiptAllItems = Array.isArray(invoice.items) ? invoice.items : [];
  const receiptMaxItems = 20; // hard cap to guarantee single-page receipts
  const receiptShown = receiptAllItems.slice(0, receiptMaxItems);
  const receiptMoreCount = Math.max(0, receiptAllItems.length - receiptShown.length);
  const receiptMid = Math.ceil(receiptShown.length / 2);
  const receiptItemsLeft = receiptShown.slice(0, receiptMid);
  const receiptItemsRight = receiptShown.slice(receiptMid);
  const itemsSummaryAr = sanitizeForPdfText(
    receiptShown
      .map((it) => {
        const desc = String(it.description ?? "").trim() || "—";
        const qty = formatPdfNumber(Number(it.quantity ?? 0), 0);
        return `${desc} - عدد(${qty})`;
      })
      .concat(receiptMoreCount > 0 ? [`+${receiptMoreCount} بنود أخرى`] : [])
      .join(" ، "),
  );
  const itemsSummaryEn = sanitizeForPdfText(
    receiptShown
      .map((it) => {
        const desc = String(it.description ?? "").trim() || "—";
        const qty = formatPdfNumber(Number(it.quantity ?? 0), 0);
        return `${desc} - Qty(${qty})`;
      })
      .concat(receiptMoreCount > 0 ? [`+${receiptMoreCount} more items`] : [])
      .join(", "),
  );
  const docTitleAr =
    variant === "purchaseOrder"
      ? "طلب شراء"
      : docType === "STORAGE"
        ? "فاتورة تخزين"
        : docType === "SHIPPING"
          ? "فاتورة شحن"
          : isCommercialInvoice
            ? "فاتورة تجارية"
            : "فاتورة ضريبية";
  const docTitleEn =
    variant === "purchaseOrder"
      ? "Purchase Order"
      : docType === "STORAGE"
        ? "Storage Invoice"
        : docType === "SHIPPING"
          ? "Shipping Invoice"
          : isCommercialInvoice
            ? "Commercial Invoice"
            : "Tax Invoice";
  const weightUnit = (settings as unknown as { internationalWeightUnit?: unknown })?.internationalWeightUnit;
  const intlUnit = typeof weightUnit === "string" && weightUnit.trim() ? weightUnit.trim() : "kg";
  const sarCrossBorder = isSaudi && isSarInternationalFreightRoute(invoice.fromCountry, invoice.toCountry);
  const sarDomestic = isSaudi && isSarDomesticFreightRoute(invoice.fromCountry, invoice.toCountry);
  const items = Array.isArray(invoice.items) ? invoice.items.filter(Boolean) : [];
  const itemDiscountTotal = items.reduce(
    (s, it) => s + (Number((it as unknown as { discount?: number | null }).discount ?? 0) || 0),
    0,
  );
  const discountTotal = itemDiscountTotal;
  const totalBeforeDiscount = items.reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0), 0);
  const hasAnyDiscountColumn = items.some(
    (it) =>
      (it as unknown as { discount?: number | null }).discount !== null &&
      (it as unknown as { discount?: number | null }).discount !== undefined,
  );
  const hasDiscountEffect = discountTotal > 0;
  const cleanedNotes = sanitizeForPdfText(stripZatcaIntlNote(invoice.notes));
  // Auto-line for partially-paid invoices: mirrors the payment-receipt
  // behavior so the remaining balance always surfaces in the Notes block.
  const partialNoteLine =
    !isPurchaseOrder && amountPaid > 0 && balanceDue > 1e-4
      ? `المتبقي: ${formatCurrencyNumber(balanceDue, invoice.currency)} ${invoice.currency}`
      : "";
  const ksaLogoSrc = publicImageDataUri("Logo_formal_KSA.png") ?? "";
  const bhLogoSrc = publicImageDataUri("logo_formal_Bahrain.png") ?? "";
  const companyNameAr = isBahrain ? "التميز للتجارة العامة والخدمات اللوجستية" : "مؤسسة التميز لاين";
  const companyNameEn = isBahrain ? "Excellence for General Trading and Logistics" : "Al Tamayoz Line Est.";
  const companyEmail = "info@tamayozline.com";
  const companyPhone = isBahrain ? "+973 33800854 | +973 33300736" : "+966 538658447";
  const companyAddress = isBahrain ? "مملكة البحرين" : "المملكة العربية السعودية، الخبر · الدمام";
  const companyCr = isBahrain ? "رقم السجل التجاري: 82568-1" : "رقم السجل التجاري: 2050180876";
  const companyVat = isBahrain ? "الرقم الضريبي: 220015783200002" : "الرقم الضريبي: 312001104400003";

  const companyNameStyle = [
    sharedStyles.companyName,
    isBahrain ? { fontSize: 16, marginBottom: 2 } : null,
  ];
  const companyDetailStyle = [
    sharedStyles.companyDetail,
    isBahrain ? { fontSize: 8, marginBottom: 1 } : null,
  ];

  const poRed = "#c1121f";
  const poBlack = "#111111";

  const paymentInfoBlock = !isPurchaseOrder && isSaudi ? (
    <View style={[sharedStyles.notes, sharedStyles.paymentCardInline]} wrap={false}>
      <BiInlineNotesTitle en="Payment Information" ar="معلومات الدفع" />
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
  ) : !isPurchaseOrder && isBahrain ? (
    <View style={[sharedStyles.notes, sharedStyles.paymentCardInline]} wrap={false}>
      <BiInlineNotesTitle en="Payment Information" ar="معلومات الدفع" />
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
      <View style={{ flexDirection: "column" }}>
        <View style={{ flexDirection: "row", flexWrap: "nowrap" }}>
          <Text style={sharedStyles.notesText}>IBAN</Text>
          <Text style={sharedStyles.notesText}> | </Text>
          <Text style={sharedStyles.notesText}>رقم الآيبان:</Text>
          <Text style={[sharedStyles.notesText, { fontSize: 8 }]}> {formatIbanGroups("BH70BIB00100001297615")}</Text>
        </View>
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
    </View>
  ) : !isPurchaseOrder && settings?.bankDetails ? (
    <View style={[sharedStyles.notes, sharedStyles.paymentCardInline]} wrap={false}>
      <BiInlineNotesTitle en="Payment Information" ar="معلومات الدفع" />
      <Text style={sharedStyles.notesText}>{sanitizeForPdfText(settings.bankDetails)}</Text>
    </View>
  ) : null;

  const vendorLines = (
    <>
      <Text style={[sharedStyles.infoValue, { fontWeight: 700, color: isPurchaseOrder ? poBlack : colors.primary }] as never}>
        {sanitizeForPdfText(companyNameAr)}
      </Text>
      <Text style={[sharedStyles.infoValue, { color: isPurchaseOrder ? poBlack : colors.textLight }] as never}>
        {sanitizeForPdfText(companyNameEn)}
      </Text>
    </>
  );

  const buyerClientLines = (
    <>
      <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(invoice.client.name)}</Text>
      {invoice.client.company ? (
        <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(invoice.client.company)}</Text>
      ) : null}
    </>
  );

  const purchaseOrderDetailsBlock = (
    <>
      <BilingualKvRow labelEn="Order date" labelAr="تاريخ الطلب" value={formatDate(invoice.issueDate)} />
      {isInternational ? (
        <BilingualKvRow
          labelEn={`Total weight (${intlUnit})`}
          labelAr={`الوزن الإجمالي (${intlUnit})`}
          value={String(invoice.totalWeight ?? 0)}
        />
      ) : null}
      {(isInternational || invoice.fromCountry || invoice.toCountry) ? (
        <>
          <BiInlineLabel en="Route" ar="المسار" />
          <BilingualRoutePoint
            labelEn="From"
            labelAr="من"
            city={sanitizeForPdfText(invoice.fromCity || "—")}
            country={sanitizeForPdfText(invoice.fromCountry || "—")}
          />
          <BilingualRoutePoint
            labelEn="To"
            labelAr="إلى"
            city={sanitizeForPdfText(invoice.toCity || "—")}
            country={sanitizeForPdfText(invoice.toCountry || "—")}
          />
        </>
      ) : null}
    </>
  );

  return (
    <Document>
      <Page size="A4" style={sharedStyles.page}>
        {draft ? (
          <>
            {/* Draft watermark (keep minimal to avoid textkit bidi/layout edge cases). */}
            <Text
              fixed
              style={{
                position: "absolute",
                top: "16%",
                right: "-25%",
                width: "150%",
                textAlign: "center",
                fontSize: 108,
                fontWeight: 800,
                color: "#ef4444",
                opacity: 0.16,
                transform: "rotate(45deg)",
                zIndex: 0,
                lineHeight: 0.9,
              }}
            >
              DRAFT
            </Text>
          </>
        ) : null}

        {/* Purchase Order header (match quote PO styling: no logo, centered title, red/black) */}
        {isPurchaseOrder ? (
          <View style={[sharedStyles.header, { paddingTop: 20 } as never]} fixed>
            <View style={{ flexDirection: "row", justifyContent: "center", width: "100%" }}>
              <View style={{ alignItems: "center", width: "100%", paddingTop: 2 }}>
                <Text style={[sharedStyles.title, { color: poBlack, textAlign: "center" } as never]}>
                  PURCHASE ORDER
                </Text>
                <Text style={[sharedStyles.titleAr, { color: poBlack, textAlign: "center" } as never]}>
                  طلب شراء
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "nowrap", alignItems: "baseline", marginTop: 2, justifyContent: "center", width: "100%" }}>
                  <Text style={sharedStyles.companyDetail}>PO Ref</Text>
                  <Text style={sharedStyles.companyDetail}> | </Text>
                  <Text style={sharedStyles.companyDetail}>مرجع طلب الشراء:</Text>
                  <Text style={sharedStyles.companyDetail}> {sanitizeForPdfText(invoice.invoiceNumber)}</Text>
                </View>
                <View style={[sharedStyles.titleAccentRule, { backgroundColor: poRed, alignSelf: "center" } as never]} />
              </View>
            </View>
          </View>
        ) : isSaudi ? (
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
                {/* eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer Image has no alt */}
                {ksaLogoSrc ? <Image src={ksaLogoSrc} style={sharedStyles.logoKsaCenter} /> : null}
                <Text style={sharedStyles.taxInvoiceTitleKsaAr}>{docTitleAr}</Text>
                <Text style={sharedStyles.taxInvoiceTitleKsaEn}>{docTitleEn}</Text>
                <View style={sharedStyles.titleAccentRuleKsa} />
              </View>
              <View style={sharedStyles.headerKsaQrWrap}>
                {zatcaQrDataUri ? (
                  /* eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer Image has no alt */
                  <Image src={zatcaQrDataUri} style={sharedStyles.headerKsaQr} />
                ) : null}
              </View>
            </View>
          </View>
        ) : (
          <View style={sharedStyles.header} fixed>
            <View style={sharedStyles.headerLogoCorner}>
              {/* eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer Image has no alt */}
              {(isBahrain ? bhLogoSrc : ksaLogoSrc) ? (
                <Image src={(isBahrain ? bhLogoSrc : ksaLogoSrc) || ""} style={sharedStyles.logoCompact} />
              ) : null}
            </View>
            <View style={sharedStyles.headerBody}>
              <View style={sharedStyles.headerLeftCol}>
                <Text style={companyNameStyle as never}>{companyNameAr}</Text>
                <Text style={companyDetailStyle as never}>{companyNameEn}</Text>
                <Text style={companyDetailStyle as never}>{companyAddress}</Text>
                <Text style={companyDetailStyle as never}>{companyPhone}</Text>
                <Text style={companyDetailStyle as never}>{companyEmail}</Text>
                <Text style={companyDetailStyle as never}>{companyCr}</Text>
                <Text style={companyDetailStyle as never}>{companyVat}</Text>
              </View>
              <View style={sharedStyles.headerTaxTitleCol}>
                <Text style={sharedStyles.taxInvoiceTitleAr}>{docTitleAr}</Text>
                <Text style={sharedStyles.taxInvoiceTitleEn}>{docTitleEn}</Text>
                <View style={sharedStyles.titleAccentRule} />
              </View>
            </View>
          </View>
        )}

        {/* Info blocks */}
        {isPurchaseOrder ? (
          <View style={sharedStyles.infoRow}>
            <View style={sharedStyles.infoBlock}>
              <BiInlineLabel en="Vendor" ar="المورد" />
              {vendorLines}
            </View>
            <View style={sharedStyles.infoBlock}>
              <BiInlineLabel en="Buyer" ar="المشتري" />
              {buyerClientLines}
              <View style={{ marginTop: 8 }}>
                <BiInlineLabel en="Order Details" ar="تفاصيل الطلب" />
              </View>
              {purchaseOrderDetailsBlock}
            </View>
          </View>
        ) : (
          <View style={sharedStyles.infoRow}>
            <View style={sharedStyles.infoBlock}>
              <BiInlineLabel en="Client Info" ar="معلومات العميل" />
              <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(invoice.client.name)}</Text>
              {invoice.client.company && (
                <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(invoice.client.company)}</Text>
              )}
              {invoice.client.address && (
                <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(invoice.client.address)}</Text>
              )}
              {invoice.client.city && (
                <Text style={sharedStyles.infoValue}>
                  {sanitizeForPdfText(invoice.client.city)}
                  {invoice.client.country ? `, ${sanitizeForPdfText(invoice.client.country)}` : ""}
                </Text>
              )}
              {invoice.client.email && (
                <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(invoice.client.email)}</Text>
              )}
              {invoice.client.taxId && (
                <BilingualKvRow
                  labelEn="Tax ID"
                  labelAr="الرقم الضريبي"
                  value={sanitizeForPdfText(invoice.client.taxId)}
                />
              )}
              {(isInternational || invoice.fromCountry || invoice.toCountry) && (
                <>
                  <BiInlineLabel en="Route" ar="المسار" />
                  <BilingualRoutePoint
                    labelEn="From"
                    labelAr="من"
                    city={sanitizeForPdfText(invoice.fromCity || "—")}
                    country={sanitizeForPdfText(invoice.fromCountry || "—")}
                  />
                  <BilingualRoutePoint
                    labelEn="To"
                    labelAr="إلى"
                    city={sanitizeForPdfText(invoice.toCity || "—")}
                    country={sanitizeForPdfText(invoice.toCountry || "—")}
                  />
                </>
              )}
            </View>
            <View style={sharedStyles.infoBlock}>
              <BiInlineLabel en="Invoice Details" ar="تفاصيل الفاتورة" />
              <BilingualKvRow
                labelEn="Invoice #"
                labelAr="رقم الفاتورة"
                value={sanitizeForPdfText(invoice.invoiceNumber)}
              />
              <BilingualKvRow
                labelEn="Issue date"
                labelAr="تاريخ الإصدار"
                value={formatDate(invoice.issueDate)}
              />
              {docType === "STORAGE" && invPeriodFrom ? (
                <BilingualKvRow
                  labelEn="Storage from"
                  labelAr="بداية التخزين"
                  value={formatDate(invPeriodFrom as Date)}
                />
              ) : null}
              {docType === "STORAGE" && invPeriodTo ? (
                <BilingualKvRow
                  labelEn="Storage to"
                  labelAr="نهاية التخزين"
                  value={formatDate(invPeriodTo as Date)}
                />
              ) : null}
              {docType === "SHIPPING" ? (
                <>
                  <BiInlineLabel en="Sender" ar="المُرسل" />
                  <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(invoice.client.name)}</Text>
                  {invSenderPhone ? (
                    <BilingualKvRow
                      labelEn="Sender phone"
                      labelAr="هاتف المُرسل"
                      value={sanitizeForPdfText(invSenderPhone)}
                    />
                  ) : (
                    <Text style={sharedStyles.infoValue}>— لا يوجد رقم للمُرسل —</Text>
                  )}
                  <BiInlineLabel en="Receiver" ar="المستلم" />
                  <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(invReceiverName ?? "—")}</Text>
                  {invReceiverPhone ? (
                    <BilingualKvRow
                      labelEn="Receiver phone"
                      labelAr="هاتف المستلم"
                      value={sanitizeForPdfText(invReceiverPhone)}
                    />
                  ) : null}
                </>
              ) : null}
            </View>
          </View>
        )}

        {/* Items Table */}
        <View style={sharedStyles.table}>
          <View style={[sharedStyles.tableHeader, ...(isPurchaseOrder ? [{ backgroundColor: poBlack }] : [])]}>
            <View
              style={[
                sharedStyles.tableHeaderRow,
                sharedStyles.tableHeaderRowDivider,
                ...(isPurchaseOrder ? [{ borderBottomColor: poRed }] : []),
              ]}
            >
              <Text style={[{ width: isInternational ? (hasAnyDiscountColumn ? "42%" : "45%") : hasAnyDiscountColumn ? "52%" : "55%" }, sharedStyles.tableHeaderText]}>الوصف</Text>
              {isInternational ? (
                <>
                  <Text style={[sharedStyles.colHs, sharedStyles.tableHeaderText]}>الرمز المنسق</Text>
                  <Text style={[sharedStyles.colOrigin, sharedStyles.tableHeaderText]}>أصل البضاعة</Text>
                </>
              ) : null}
              <Text style={[sharedStyles.colQty, sharedStyles.tableHeaderText]}>الكمية</Text>
              {hasAnyDiscountColumn ? <Text style={[{ width: "10%", textAlign: "right" }, sharedStyles.tableHeaderText]}>الخصم</Text> : null}
              <Text style={[sharedStyles.colPrice, sharedStyles.tableHeaderText]}>
                سعر الوحدة{isBahrain ? " (BHD)" : ""}
              </Text>
              <Text style={[sharedStyles.colTotal, sharedStyles.tableHeaderText]}>
                الإجمالي{isBahrain ? " (BHD)" : ""}
              </Text>
            </View>
            <View style={sharedStyles.tableHeaderRow}>
              <Text style={[{ width: isInternational ? (hasAnyDiscountColumn ? "42%" : "45%") : hasAnyDiscountColumn ? "52%" : "55%" }, sharedStyles.tableHeaderText]}>Description</Text>
              {isInternational ? (
                <>
                  <Text style={[sharedStyles.colHs, sharedStyles.tableHeaderText]}>HS Code</Text>
                  <Text style={[sharedStyles.colOrigin, sharedStyles.tableHeaderText]}>Origin</Text>
                </>
              ) : null}
              <Text style={[sharedStyles.colQty, sharedStyles.tableHeaderText]}>Qty</Text>
              {hasAnyDiscountColumn ? <Text style={[{ width: "10%", textAlign: "right" }, sharedStyles.tableHeaderText]}>Discount</Text> : null}
              <Text style={[sharedStyles.colPrice, sharedStyles.tableHeaderText]}>
                Unit Price{isBahrain ? " (BHD)" : ""}
              </Text>
              <Text style={[sharedStyles.colTotal, sharedStyles.tableHeaderText]}>
                Total{isBahrain ? " (BHD)" : ""}
              </Text>
            </View>
          </View>
          {items.map((item, index) => {
            const quoteItem = invoice.convertedFromQuote?.items?.[index];
            const hsRaw = item.hsCode?.trim() || quoteItem?.hsCode?.trim();
            const originRaw = item.origin?.trim() || quoteItem?.origin?.trim();
            const hs = hsRaw || "—";
            const origin = originRaw || "—";
            return (
            <View
              key={item.id ?? `${index}`}
              style={[
                sharedStyles.tableRow,
                index % 2 === 1 ? sharedStyles.tableRowAlt : {},
              ]}
            >
              <Text style={[{ width: isInternational ? (hasAnyDiscountColumn ? "42%" : "45%") : hasAnyDiscountColumn ? "52%" : "55%" } as never]}>
                {sanitizeForPdfText(
                  pdfLineDescriptionForSarCrossBorder(
                    item.description,
                    invoice.currency,
                    invoice.fromCountry,
                    invoice.toCountry,
                  ),
                )}
              </Text>
              {isInternational ? (
                <>
                  <Text style={sharedStyles.colHs}>{sanitizeForPdfText(hs)}</Text>
                  <Text style={sharedStyles.colOrigin}>{sanitizeForPdfText(origin)}</Text>
                </>
              ) : null}
              <Text style={sharedStyles.colQty as never}>{item.quantity}</Text>
              {hasAnyDiscountColumn ? (
                <View style={{ width: "10%", alignItems: "flex-end" }}>
                  <PdfMoney
                    amount={Number((item as unknown as { discount?: number | null }).discount ?? 0) || 0}
                    currency={invoice.currency}
                    isSaudi={isSaudi}
                    isBahrain={isBahrain}
                  />
                </View>
              ) : null}
              <View style={sharedStyles.colPriceBox}>
                <PdfMoney amount={item.unitPrice} currency={invoice.currency} isSaudi={isSaudi} isBahrain={isBahrain} />
              </View>
              <View style={sharedStyles.colTotalBox}>
                <PdfMoney amount={item.total} currency={invoice.currency} isSaudi={isSaudi} isBahrain={isBahrain} />
              </View>
            </View>
            );
          })}
          {isSaudi || isBahrain ? (
            <View style={sharedStyles.tableFooterSar} wrap={false}>
              <View style={{ flexDirection: "row", flexWrap: "nowrap", alignItems: "center" }}>
                <Text>Total quantity</Text>
                <Text> | </Text>
                <Text>مجموع الكميات:</Text>
                <Text>
                  {" "}
                  {formatPdfNumber(items.reduce((s, it) => s + (Number(it.quantity) || 0), 0))}
                </Text>
              </View>
              <View style={{ flexDirection: "row", flexWrap: "nowrap", alignItems: "center" }}>
                <Text style={{ textAlign: "right" }}>Total weight (kg)</Text>
                <Text style={{ textAlign: "right" }}> | </Text>
                <Text style={{ textAlign: "right" }}>الوزن الإجمالي (كجم):</Text>
                <Text style={{ textAlign: "right" }}> {formatPdfNumber(invoice.totalWeight)}</Text>
              </View>
            </View>
          ) : null}
        </View>

        {/* Totals + Payment (bottom row) */}
        <View style={sharedStyles.totalsWithPaymentRow}>
          {paymentInfoBlock ? paymentInfoBlock : <View style={{ flexGrow: 1, flexBasis: 0 }} />}
          <View style={sharedStyles.totalsSection}>
            {isPurchaseOrder ? (
              <>
                {hasDiscountEffect ? (
                  <>
                    <View style={sharedStyles.totalRow}>
                      <BiInlineTotalColumn en="Before discount:" ar="قبل الخصم:" />
                      <View style={sharedStyles.totalValueBox}>
                        <Text style={sharedStyles.totalValueStriked as never}>
                          {formatCurrencyNumber(totalBeforeDiscount, invoice.currency)}
                        </Text>
                      </View>
                    </View>
                    <View style={sharedStyles.totalRow}>
                      <BiInlineTotalColumn en="Discount:" ar="إجمالي الخصم:" />
                      <View style={sharedStyles.totalValueBox}>
                        <PdfMoney amount={discountTotal} currency={invoice.currency} isSaudi={isSaudi} isBahrain={isBahrain} />
                      </View>
                    </View>
                  </>
                ) : null}
                <View style={sharedStyles.totalRow}>
                  <BiInlineTotalColumn en="Subtotal:" ar="المجموع الفرعي:" />
                  <View style={sharedStyles.totalValueBox}>
                    <PdfMoney amount={invoice.subtotal} currency={invoice.currency} isSaudi={isSaudi} isBahrain={isBahrain} />
                  </View>
                </View>
                {invoice.taxRate > 0 ? (
                  <View style={sharedStyles.totalRow}>
                    <BiInlineVatLabels rate={invoice.taxRate} />
                    <View style={sharedStyles.totalValueBox}>
                      <PdfMoney amount={invoice.taxAmount} currency={invoice.currency} isSaudi={isSaudi} isBahrain={isBahrain} />
                    </View>
                  </View>
                ) : null}
                <View style={sharedStyles.totalRow}>
                  <BiInlineTotalColumn en="Total:" ar="الإجمالي:" final accentOverride={{ color: poRed }} />
                  <View style={[sharedStyles.totalValueBox, { borderTopWidth: 2, borderTopColor: poRed, paddingTop: 6 } as never]}>
                    <PdfMoney
                      amount={invoice.total}
                      currency={invoice.currency}
                      isSaudi={isSaudi}
                      isBahrain={isBahrain}
                      textStyle={[sharedStyles.totalFinal, { color: poRed, borderTopWidth: 0, paddingTop: 0 } as never]}
                      iconColor={poRed}
                      iconSize={14}
                      inlineStyle={sharedStyles.moneyInlineFinal}
                    />
                  </View>
                </View>
              </>
            ) : hasDiscountEffect ? (
              <>
                <View style={sharedStyles.totalRow}>
                  <BiInlineTotalColumn en="Before discount:" ar="قبل الخصم:" />
                  <View style={sharedStyles.totalValueBox}>
                    <Text style={sharedStyles.totalValueStriked as never}>
                      {formatCurrencyNumber(totalBeforeDiscount, invoice.currency)}
                    </Text>
                  </View>
                </View>
                <View style={sharedStyles.totalRow}>
                  <BiInlineTotalColumn en="Discount:" ar="إجمالي الخصم:" />
                  <View style={sharedStyles.totalValueBox}>
                    <PdfMoney amount={discountTotal} currency={invoice.currency} isSaudi={isSaudi} isBahrain={isBahrain} />
                  </View>
                </View>
                <View style={sharedStyles.totalRow}>
                  <BiInlineTotalColumn en="Subtotal:" ar="المجموع الفرعي:" />
                  <View style={sharedStyles.totalValueBox}>
                    <PdfMoney amount={invoice.subtotal} currency={invoice.currency} isSaudi={isSaudi} isBahrain={isBahrain} />
                  </View>
                </View>
              </>
            ) : (
              <View style={sharedStyles.totalRow}>
                <BiInlineTotalColumn en="Subtotal:" ar="المجموع الفرعي:" />
                <View style={sharedStyles.totalValueBox}>
                  <PdfMoney amount={invoice.subtotal} currency={invoice.currency} isSaudi={isSaudi} isBahrain={isBahrain} />
                </View>
              </View>
            )}

            {invoice.taxRate > 0 ? (
              <View style={sharedStyles.totalRow}>
                <BiInlineVatLabels rate={invoice.taxRate} />
                <View style={sharedStyles.totalValueBox}>
                  <PdfMoney amount={invoice.taxAmount} currency={invoice.currency} isSaudi={isSaudi} isBahrain={isBahrain} />
                </View>
              </View>
            ) : null}
            {!isPurchaseOrder ? (
              <>
                <View style={sharedStyles.totalRow}>
                  <BiInlineTotalColumn en="Amount Paid:" ar="المبلغ المدفوع:" />
                  <View style={sharedStyles.totalValueBox}>
                    <PdfMoney amount={invoice.amountPaid} currency={invoice.currency} isSaudi={isSaudi} isBahrain={isBahrain} />
                  </View>
                </View>
                <View style={sharedStyles.totalRow}>
                  <BiInlineTotalColumn en="Balance Due:" ar="المبلغ المتبقي:" />
                  <View style={sharedStyles.totalValueBox}>
                    <PdfMoney
                      amount={Math.max(0, invoice.total - invoice.amountPaid)}
                      currency={invoice.currency}
                      isSaudi={isSaudi}
                      isBahrain={isBahrain}
                    />
                  </View>
                </View>
                <View style={sharedStyles.totalRow}>
                  <BiInlineTotalColumn en="Total:" ar="الإجمالي:" final />
                  <View style={[sharedStyles.totalValueBox, sharedStyles.totalFinal]}>
                    <PdfMoney
                      amount={invoice.total}
                      currency={invoice.currency}
                      isSaudi={isSaudi}
                      isBahrain={isBahrain}
                      textStyle={sharedStyles.totalFinal}
                      iconColor={colors.primary}
                      iconSize={14}
                      inlineStyle={sharedStyles.moneyInlineFinal}
                    />
                  </View>
                </View>
              </>
            ) : null}
          </View>
        </View>

        {/* Notes */}
        {(cleanedNotes || partialNoteLine) && !isPurchaseOrder ? (
          <View style={sharedStyles.notes}>
            <BiInlineNotesTitle en="Notes" ar="ملاحظات" />
            {partialNoteLine ? (
              <Text style={sharedStyles.notesText}>{partialNoteLine}</Text>
            ) : null}
            {cleanedNotes ? (
              <Text style={sharedStyles.notesText}>{cleanedNotes}</Text>
            ) : null}
          </View>
        ) : null}

        {/* Linked credit/debit note QR codes */}
        {noteQrs && noteQrs.length > 0 && !isPurchaseOrder ? (
          <View style={{ marginTop: 14, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }} wrap={false}>
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 8, gap: 6 }}>
              <View style={{ width: 3, height: 12, backgroundColor: colors.accent, borderRadius: 1 }} />
              <Text style={{ fontSize: 9, fontWeight: "bold", color: colors.primary }}>
                {"الإشعارات المرتبطة | Linked Notes"}
              </Text>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
              {noteQrs.map((entry) => (
                <View key={entry.number} style={{ alignItems: "center", gap: 4 }}>
                  {/* eslint-disable-next-line jsx-a11y/alt-text */}
                  <Image src={entry.qrDataUri} style={{ width: 80, height: 80 }} />
                  <Text style={{ fontSize: 7, fontWeight: "bold", color: colors.primary, textAlign: "center" }}>
                    {entry.label}
                  </Text>
                  <Text style={{ fontSize: 7, color: colors.textLight, textAlign: "center" }}>
                    {entry.number}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* Footer */}
        <View style={sharedStyles.footerRow} fixed>
          <View style={{ flexDirection: "row", flexWrap: "nowrap", alignItems: "baseline" }}>
            <Text style={sharedStyles.footerLeft}>{isPurchaseOrder ? "PO Ref" : "Invoice #"}</Text>
            <Text style={sharedStyles.footerLeft}> | </Text>
            <Text style={sharedStyles.footerLeft}>
              {isPurchaseOrder ? "مرجع طلب الشراء:" : "رقم الفاتورة:"}
            </Text>
            <Text style={sharedStyles.footerLeft}> {sanitizeForPdfText(invoice.invoiceNumber)}</Text>
          </View>
          <BiInlineFooter en="Thank you for your business!" ar="شكرًا لتعاملكم معنا" />
        </View>
      </Page>

      {/* Shipping-only attachments: Sender/Receiver receipts (landscape, compact) */}
      {includeShippingReceipts && variant === "invoice" && docType === "SHIPPING" ? (
        <>
          <Page size="A4" orientation="landscape" style={receiptStyles.page}>
            <View style={receiptStyles.headerRow}>
              <View style={receiptStyles.headerTitles}>
                <Text style={receiptStyles.titleAr}>سند مرسل</Text>
                <Text style={receiptStyles.titleEn}>Sender Receipt</Text>
              </View>
              <View style={receiptStyles.badge}>
                <Text style={receiptStyles.badgeLine}>Invoice | الفاتورة: {sanitizeForPdfText(invoice.invoiceNumber)}</Text>
                <Text style={receiptStyles.badgeLine}>Date | التاريخ: {formatDate(invoice.issueDate)}</Text>
                <Text style={receiptStyles.badgeLine}>
                  Payment | الدفع: {paymentStatusEn} | {paymentStatusAr}
                </Text>
              </View>
            </View>

            <View style={receiptStyles.mainBlock} wrap={false}>
              <View style={receiptStyles.blockHeader}>
                <View>
                  <Text style={receiptStyles.blockHeaderTitle}>بيانات السند | Receipt Details</Text>
                  <Text style={receiptStyles.blockHeaderSub}>
                    {sanitizeForPdfText(receiptCompanyNameAr)} — {sanitizeForPdfText(receiptCompanyNameEn)}
                  </Text>
                </View>
                <View>
                  <Text style={receiptStyles.blockHeaderSub}>
                    {sanitizeForPdfText(invoice.fromCountry || "—")} → {sanitizeForPdfText(invoice.toCountry || "—")}
                  </Text>
                  <Text style={receiptStyles.blockHeaderSub}>
                    {"عدد البنود | Items:"} {formatPdfNumber(Number(invoice.totalItemQuantity ?? 0), 0)}{" "}
                    {" | الوزن | Weight:"} {formatPdfNumber(Number(invoice.totalWeight ?? 0))}
                  </Text>
                </View>
              </View>

              <View style={receiptStyles.blockBody}>
                <View style={receiptStyles.twoColRow} wrap={false}>
                  <View style={receiptStyles.col}>
                    <View style={[receiptStyles.card, { marginBottom: 8 } as never]}>
                      <Text style={receiptStyles.cardTitle}>Sender / Receiver</Text>
                      <View style={receiptStyles.kvRow}>
                        <Text style={receiptStyles.kvLabel}>المرسل | Sender</Text>
                        <Text style={receiptStyles.kvValue}>{sanitizeForPdfText(invoice.client.name)}</Text>
                      </View>
                      <View style={receiptStyles.kvRow}>
                        <Text style={receiptStyles.kvLabel}>هاتف | Phone</Text>
                        <Text style={receiptStyles.kvValue}>{sanitizeForPdfText(invSenderPhone ?? "—")}</Text>
                      </View>
                      <View style={[receiptStyles.kvRow, { marginTop: 3 } as never]}>
                        <Text style={receiptStyles.kvLabel}>المستلم | Receiver</Text>
                        <Text style={receiptStyles.kvValue}>{sanitizeForPdfText(invReceiverName ?? "—")}</Text>
                      </View>
                      <View style={receiptStyles.kvRow}>
                        <Text style={receiptStyles.kvLabel}>هاتف | Phone</Text>
                        <Text style={receiptStyles.kvValue}>{sanitizeForPdfText(invReceiverPhone ?? "—")}</Text>
                      </View>
                    </View>
                  </View>

                  <View style={receiptStyles.col}>
                    <View style={[receiptStyles.card, { marginBottom: 8 } as never]}>
                      <Text style={receiptStyles.cardTitle}>معلومات الشحنة والدفع | Shipment & Payment</Text>
                      <View style={receiptStyles.kvRow}>
                        <Text style={receiptStyles.kvLabel}>من | From</Text>
                        <Text style={receiptStyles.kvValue}>
                          {sanitizeForPdfText(invoice.fromCountry || "—")}
                          {invoice.fromCity ? ` - ${sanitizeForPdfText(invoice.fromCity)}` : ""}
                        </Text>
                      </View>
                      <View style={receiptStyles.kvRow}>
                        <Text style={receiptStyles.kvLabel}>إلى | To</Text>
                        <Text style={receiptStyles.kvValue}>
                          {sanitizeForPdfText(invoice.toCountry || "—")}
                          {invoice.toCity ? ` - ${sanitizeForPdfText(invoice.toCity)}` : ""}
                        </Text>
                      </View>
                      <View style={receiptStyles.kvRow}>
                        <Text style={receiptStyles.kvLabel}>الإجمالي | Total</Text>
                        <Text style={receiptStyles.kvValue}>{formatCurrencyNumber(totalAmount, invoice.currency)}</Text>
                      </View>
                      <View style={receiptStyles.kvRow}>
                        <Text style={receiptStyles.kvLabel}>المدفوع | Paid</Text>
                        <Text style={receiptStyles.kvValue}>{formatCurrencyNumber(amountPaid, invoice.currency)}</Text>
                      </View>
                      <View style={receiptStyles.kvRow}>
                        <Text style={receiptStyles.kvLabel}>المتبقي | Balance</Text>
                        <Text style={receiptStyles.kvValue}>{formatCurrencyNumber(balanceDue, invoice.currency)}</Text>
                      </View>
                    </View>
                  </View>
                </View>

                {/* Items as paragraph (capped to avoid extra pages) */}
                <View style={receiptStyles.itemsParaBox} wrap={false}>
                  <Text style={receiptStyles.itemsParaTitle}>البنود والكميات | Items & Qty</Text>
                  <Text style={receiptStyles.itemsParaText}>{itemsSummaryAr}</Text>
                  <Text style={[receiptStyles.itemsParaText, { marginTop: 2 } as never]}>{itemsSummaryEn}</Text>
                </View>

                <View style={receiptStyles.ackBox} wrap={false}>
              <Text style={receiptStyles.ackTitle}>إقرار وتعهد | Acknowledgment & Undertaking</Text>
              <View style={receiptStyles.ackCols}>
                <View style={receiptStyles.ackCol}>
                  <Text style={receiptStyles.ackText}>
                    {sanitizeForPdfText(
                      "إقرار وتعهد بالتالي: 1- استلام هذه البوليصة بمثابة القبول بما فيها. في حال فقدان أو تلف المواد لأسباب خارجة عن إرادة الشركة/المؤسسة تكون قيمة التعويض (10) أضعاف قيمة الشحن كحد أقصى. 2- الشركة غير مسؤولة عن البضائع الثمينة ما لم يتم الإفصاح عنها. 3- الشركة غير مسؤولة عن المواد القابلة للتلف أو الكسر ما لم يتم التأمين عليها. 4- يتحمل العميل تكاليف إرجاع أو تحويل المواد المرسلة كما يتحمل أيضاً رسوم التخزين في حال تأخير الاستلام أكثر من 15 يوم من وصولها. 5- المرسل والمرسل إليه مسؤولين عن أي محتوى تجرمه وزارة الداخلية. 7- في حالة وقوع حادث أو حريق، المؤسسة/الشركة غير مسؤولة عن التلفيات.",
                    )}
                  </Text>
                </View>
                <View style={receiptStyles.ackCol}>
                  <Text style={receiptStyles.ackText}>
                    {sanitizeForPdfText(
                      "Acknowledgment & undertaking: 1) Receipt of this waybill constitutes acceptance of its terms. In case of loss or damage beyond the company’s control, compensation is limited to a maximum of ten (10) times the shipping fee. 2) The company is not responsible for valuables unless declared. 3) The company is not responsible for perishable or fragile items unless insured. 4) The customer bears return/redirect costs and storage fees if collection is delayed more than 15 days from arrival. 5) The sender and receiver are responsible for any content prohibited by the Ministry of Interior. 7) In case of accident or fire, the company/institution is not responsible for damages.",
                    )}
                  </Text>
                </View>
              </View>
                </View>

                <View style={receiptStyles.sigRow} wrap={false}>
              <View style={receiptStyles.sigBox}>
                <Text style={receiptStyles.sigLabel}>توقيع المرسل | Sender signature</Text>
                <View style={receiptStyles.sigLine} />
              </View>
              <View style={receiptStyles.sigBox}>
                <Text style={receiptStyles.sigLabel}>ختم/شعار الشركة | Company stamp/logo</Text>
                {receiptCompanyLogoSrc ? (
                  <View style={receiptStyles.companyLogoWrap}>
                    {/* eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer Image has no alt */}
                    <Image src={receiptCompanyLogoSrc} style={receiptStyles.companyLogo} />
                  </View>
                ) : (
                  <View style={receiptStyles.sigLine} />
                )}
              </View>
                </View>
              </View>
            </View>

            <View style={receiptStyles.footer} fixed>
              <Text style={receiptStyles.footerText}>{sanitizeForPdfText(invoice.invoiceNumber)}</Text>
              <Text style={receiptStyles.footerText}>{sanitizeForPdfText(receiptFooterCompany)}</Text>
              <Text style={receiptStyles.footerText}>Page 2</Text>
            </View>
          </Page>

          <Page size="A4" orientation="landscape" style={receiptStyles.page}>
            <View style={receiptStyles.headerRow}>
              <View style={receiptStyles.headerTitles}>
                <Text style={receiptStyles.titleAr}>سند مستلم</Text>
                <Text style={receiptStyles.titleEn}>Receiver Receipt</Text>
              </View>
              <View style={receiptStyles.badge}>
                <Text style={receiptStyles.badgeLine}>Invoice | الفاتورة: {sanitizeForPdfText(invoice.invoiceNumber)}</Text>
                <Text style={receiptStyles.badgeLine}>Date | التاريخ: {formatDate(invoice.issueDate)}</Text>
                <Text style={receiptStyles.badgeLine}>
                  Payment | الدفع: {paymentStatusEn} | {paymentStatusAr}
                </Text>
              </View>
            </View>

            <View style={receiptStyles.mainBlock} wrap={false}>
              <View style={receiptStyles.blockHeader}>
                <View>
                  <Text style={receiptStyles.blockHeaderTitle}>بيانات السند | Receipt Details</Text>
                  <Text style={receiptStyles.blockHeaderSub}>
                    {sanitizeForPdfText(receiptCompanyNameAr)} — {sanitizeForPdfText(receiptCompanyNameEn)}
                  </Text>
                </View>
                <View>
                  <Text style={receiptStyles.blockHeaderSub}>
                    {sanitizeForPdfText(invoice.fromCountry || "—")} → {sanitizeForPdfText(invoice.toCountry || "—")}
                  </Text>
                  <Text style={receiptStyles.blockHeaderSub}>
                    {"عدد البنود | Items:"} {formatPdfNumber(Number(invoice.totalItemQuantity ?? 0), 0)}{" "}
                    {" | الوزن | Weight:"} {formatPdfNumber(Number(invoice.totalWeight ?? 0))}
                  </Text>
                </View>
              </View>

              <View style={receiptStyles.blockBody}>
                <View style={receiptStyles.twoColRow} wrap={false}>
                  <View style={receiptStyles.col}>
                    <View style={[receiptStyles.card, { marginBottom: 8 } as never]}>
                      <Text style={receiptStyles.cardTitle}>Receiver / Sender</Text>
                      <View style={receiptStyles.kvRow}>
                        <Text style={receiptStyles.kvLabel}>المستلم | Receiver</Text>
                        <Text style={receiptStyles.kvValue}>{sanitizeForPdfText(invReceiverName ?? "—")}</Text>
                      </View>
                      <View style={receiptStyles.kvRow}>
                        <Text style={receiptStyles.kvLabel}>هاتف | Phone</Text>
                        <Text style={receiptStyles.kvValue}>{sanitizeForPdfText(invReceiverPhone ?? "—")}</Text>
                      </View>
                      <View style={[receiptStyles.kvRow, { marginTop: 3 } as never]}>
                        <Text style={receiptStyles.kvLabel}>المرسل | Sender</Text>
                        <Text style={receiptStyles.kvValue}>{sanitizeForPdfText(invoice.client.name)}</Text>
                      </View>
                      <View style={receiptStyles.kvRow}>
                        <Text style={receiptStyles.kvLabel}>هاتف | Phone</Text>
                        <Text style={receiptStyles.kvValue}>{sanitizeForPdfText(invSenderPhone ?? "—")}</Text>
                      </View>
                    </View>
                  </View>

                  <View style={receiptStyles.col}>
                    <View style={[receiptStyles.card, { marginBottom: 8 } as never]}>
                      <Text style={receiptStyles.cardTitle}>معلومات الشحنة والدفع | Shipment & Payment</Text>
                      <View style={receiptStyles.kvRow}>
                        <Text style={receiptStyles.kvLabel}>من | From</Text>
                        <Text style={receiptStyles.kvValue}>
                          {sanitizeForPdfText(invoice.fromCountry || "—")}
                          {invoice.fromCity ? ` - ${sanitizeForPdfText(invoice.fromCity)}` : ""}
                        </Text>
                      </View>
                      <View style={receiptStyles.kvRow}>
                        <Text style={receiptStyles.kvLabel}>إلى | To</Text>
                        <Text style={receiptStyles.kvValue}>
                          {sanitizeForPdfText(invoice.toCountry || "—")}
                          {invoice.toCity ? ` - ${sanitizeForPdfText(invoice.toCity)}` : ""}
                        </Text>
                      </View>
                      <View style={receiptStyles.kvRow}>
                        <Text style={receiptStyles.kvLabel}>الإجمالي | Total</Text>
                        <Text style={receiptStyles.kvValue}>{formatCurrencyNumber(totalAmount, invoice.currency)}</Text>
                      </View>
                      <View style={receiptStyles.kvRow}>
                        <Text style={receiptStyles.kvLabel}>المدفوع | Paid</Text>
                        <Text style={receiptStyles.kvValue}>{formatCurrencyNumber(amountPaid, invoice.currency)}</Text>
                      </View>
                      <View style={receiptStyles.kvRow}>
                        <Text style={receiptStyles.kvLabel}>المتبقي | Balance</Text>
                        <Text style={receiptStyles.kvValue}>{formatCurrencyNumber(balanceDue, invoice.currency)}</Text>
                      </View>
                    </View>
                  </View>
                </View>

                {/* Items as paragraph (capped to avoid extra pages) */}
                <View style={receiptStyles.itemsParaBox} wrap={false}>
                  <Text style={receiptStyles.itemsParaTitle}>البنود والكميات | Items & Qty</Text>
                  <Text style={receiptStyles.itemsParaText}>{itemsSummaryAr}</Text>
                  <Text style={[receiptStyles.itemsParaText, { marginTop: 2 } as never]}>{itemsSummaryEn}</Text>
                </View>

                <View style={receiptStyles.ackBox} wrap={false}>
                  <Text style={receiptStyles.ackTitle}>إقرار وتعهد | Acknowledgment & Undertaking</Text>
                  <View style={receiptStyles.ackCols}>
                    <View style={receiptStyles.ackCol}>
                      <Text style={receiptStyles.ackText}>
                        {sanitizeForPdfText(
                          "إقرار وتعهد بالتالي. 1- استلام هذه البوليصة بمثابة القبول بما فيها. في حال فقدان أو تلف المواد لأسباب خارجة عن إرادة الشركة/المؤسسة تكون قيمة التعويض (10) أضعاف قيمة الشحن كحد أقصى. 2- الشركة غير مسؤولة عن البضائع الثمينة ما لم يتم الإفصاح عنها. 3- الشركة غير مسؤولة عن المواد القابلة للتلف أو الكسر ما لم يتم التأمين عليها. 4- يتحمل العميل تكاليف إرجاع أو تحويل المواد المرسلة كما يتحمل أيضاً رسوم التخزين في حال تأخير الاستلام أكثر من 15 يوم من وصولها. 5- المرسل والمرسل إليه مسؤولين عن أي محتوى تجرمه وزارة الداخلية. 7- في حالة وقوع حادث أو حريق، المؤسسة/الشركة غير مسؤولة عن التلفيات.",
                        )}
                      </Text>
                    </View>
                    <View style={receiptStyles.ackCol}>
                      <Text style={receiptStyles.ackText}>
                        {sanitizeForPdfText(
                          "Acknowledgment & undertaking: 1) Receipt of this waybill constitutes acceptance of its terms. In case of loss or damage beyond the company’s control, compensation is limited to a maximum of ten (10) times the shipping fee. 2) The company is not responsible for valuables unless declared. 3) The company is not responsible for perishable or fragile items unless insured. 4) The customer bears return/redirect costs and storage fees if collection is delayed more than 15 days from arrival. 5) The sender and receiver are responsible for any content prohibited by the Ministry of Interior. 7) In case of accident or fire, the company/institution is not responsible for damages.",
                        )}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={receiptStyles.sigRow} wrap={false}>
                  <View style={receiptStyles.sigBox}>
                    <Text style={receiptStyles.sigLabel}>توقيع المستلم | Receiver signature</Text>
                    <View style={receiptStyles.sigLine} />
                  </View>
                  <View style={receiptStyles.sigBox}>
                    <Text style={receiptStyles.sigLabel}>ختم/شعار الشركة | Company stamp/logo</Text>
                    {receiptCompanyLogoSrc ? (
                      <View style={receiptStyles.companyLogoWrap}>
                        {/* eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer Image has no alt */}
                        <Image src={receiptCompanyLogoSrc} style={receiptStyles.companyLogo} />
                      </View>
                    ) : (
                      <View style={receiptStyles.sigLine} />
                    )}
                  </View>
                </View>
              </View>
            </View>

            {/* (removed duplicated ack/signature block below mainBlock) */}
            <View style={receiptStyles.footer} fixed>
              <Text style={receiptStyles.footerText}>{sanitizeForPdfText(invoice.invoiceNumber)}</Text>
              <Text style={receiptStyles.footerText}>{sanitizeForPdfText(receiptFooterCompany)}</Text>
              <Text style={receiptStyles.footerText}>Page 3</Text>
            </View>
          </Page>
        </>
      ) : null}
    </Document>
  );
}
