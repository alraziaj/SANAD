import React from "react";
import { Document, Image, Page, Text, View } from "@react-pdf/renderer";
import { sharedStyles, formatDate } from "./shared-styles";
import type { Quote, QuoteItem, Client, CompanySettings } from "@/generated/prisma";
import { publicImageDataUri } from "./pdf-assets";
import {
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

type QuoteWithRelations = Quote & {
  client: Client;
  items: QuoteItem[];
};

export type QuotePdfVariant = "quote" | "purchaseOrder";

type Props = {
  quote: QuoteWithRelations;
  settings: CompanySettings | null;
  /** طلب شراء: يعكس الأدوار — المشتري = العميل، المورد = شركتنا */
  variant?: QuotePdfVariant;
  draft?: boolean;
  /** QR للآيبان لتسهيل النسخ (بديل عملي داخل PDF) */
  ibanQrDataUri?: string | null;
};

export function QuotePdfTemplate({ quote, settings, variant = "quote", draft = false, ibanQrDataUri = null }: Props) {
  const isPurchaseOrder = variant === "purchaseOrder";
  const currencyUpper = (quote.currency ?? "").toUpperCase();
  const isSaudi = currencyUpper === "SAR";
  const isBahrain = currencyUpper === "BHD";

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

  const companyNameStyle = [
    sharedStyles.companyName,
    isBahrain ? { fontSize: 16, marginBottom: 2 } : null,
  ];
  const companyDetailStyle = [
    sharedStyles.companyDetail,
    isBahrain ? { fontSize: 8, marginBottom: 1 } : null,
  ];

  const isInternational = Boolean((quote as unknown as { isInternational?: boolean }).isInternational);
  const discountTotal = (quote.items ?? []).reduce((s, it) => s + (Number((it as unknown as { discount?: number | null }).discount ?? 0) || 0), 0);
  const hasAnyDiscountColumn = (quote.items ?? []).some(
    (it) => (it as unknown as { discount?: number | null }).discount !== null && (it as unknown as { discount?: number | null }).discount !== undefined,
  );
  const weightUnit = (settings as unknown as { internationalWeightUnit?: unknown })?.internationalWeightUnit;
  const intlUnit = typeof weightUnit === "string" && weightUnit.trim() ? weightUnit.trim() : "kg";

  const poRed = "#c1121f";
  const poBlack = "#111111";
  const paymentCardExtra = isPurchaseOrder ? { borderLeftColor: poRed } : {};

  const paymentInfoBlock = isSaudi ? (
    <View style={[sharedStyles.notes, sharedStyles.paymentCardInline, paymentCardExtra]} wrap={false}>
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
      {ibanQrDataUri ? (
        <View style={{ flexDirection: "row", justifyContent: "flex-end", marginTop: 2 }}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer Image has no alt */}
          <Image src={ibanQrDataUri} style={{ width: 52, height: 52 }} />
          <View style={{ width: 6 }} />
          <View style={{ justifyContent: "center" }}>
            <Text style={[sharedStyles.notesText, { fontSize: 7 }]}>Scan to copy IBAN</Text>
            <Text style={[sharedStyles.notesText, { fontSize: 7 }]}>امسح لنسخ الآيبان</Text>
          </View>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "nowrap" }}>
        <Text style={sharedStyles.notesText}>مؤسسة التميز لاين</Text>
      </View>
    </View>
  ) : isBahrain ? (
    <View style={[sharedStyles.notes, sharedStyles.paymentCardInline, paymentCardExtra]} wrap={false}>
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
          <View style={{ flexDirection: "row", justifyContent: "flex-end", marginTop: 2 }}>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer Image has no alt */}
            <Image src={ibanQrDataUri} style={{ width: 52, height: 52 }} />
            <View style={{ width: 6 }} />
            <View style={{ justifyContent: "center" }}>
              <Text style={[sharedStyles.notesText, { fontSize: 7 }]}>Scan to copy IBAN</Text>
              <Text style={[sharedStyles.notesText, { fontSize: 7 }]}>امسح لنسخ الآيبان</Text>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  ) : settings?.bankDetails ? (
    <View style={[sharedStyles.notes, sharedStyles.paymentCardInline, paymentCardExtra]} wrap={false}>
      <BiInlineNotesTitle en="Payment Information" ar="معلومات الدفع" />
      <Text style={sharedStyles.notesText}>{sanitizeForPdfText(settings.bankDetails)}</Text>
    </View>
  ) : null;

  const qDocType = ((quote as unknown as { docType?: string }).docType ?? "STANDARD") as
    | "STANDARD"
    | "STORAGE"
    | "SHIPPING";
  const qPeriodFrom = (quote as unknown as { periodFrom?: Date | string | null }).periodFrom ?? null;
  const qPeriodTo = (quote as unknown as { periodTo?: Date | string | null }).periodTo ?? null;
  const qSenderPhone = (quote as unknown as { senderPhone?: string | null }).senderPhone ?? null;
  const qReceiverName = (quote as unknown as { receiverName?: string | null }).receiverName ?? null;
  const qReceiverPhone = (quote as unknown as { receiverPhone?: string | null }).receiverPhone ?? null;
  const docTitleEn = isPurchaseOrder
    ? "PURCHASE ORDER"
    : qDocType === "STORAGE"
      ? "STORAGE QUOTATION"
      : qDocType === "SHIPPING"
        ? "SHIPPING QUOTATION"
        : "QUOTATION";
  const docTitleAr = isPurchaseOrder
    ? "طلب شراء"
    : qDocType === "STORAGE"
      ? "عرض سعر تخزين"
      : qDocType === "SHIPPING"
        ? "عرض سعر شحن"
        : "عرض سعر";
  const docRefLabel = isPurchaseOrder ? "PO Ref" : "Quote #";
  const docRefLabelAr = isPurchaseOrder ? "مرجع طلب الشراء" : "رقم العرض";

  const vendorNameStyle = [...companyNameStyle, ...(isPurchaseOrder ? [{ color: poBlack }] : [])];
  const vendorDetailMerged = [...companyDetailStyle, ...(isPurchaseOrder ? [{ color: poBlack }] : [])];

  const vendorLines = (
    <>
      <Text style={vendorNameStyle as never}>{companyNameAr}</Text>
      <Text style={vendorDetailMerged as never}>{companyNameEn}</Text>
      <Text style={vendorDetailMerged as never}>{companyAddress}</Text>
      <Text style={vendorDetailMerged as never}>{companyPhone}</Text>
      <Text style={vendorDetailMerged as never}>{companyEmail}</Text>
      <Text style={vendorDetailMerged as never}>{companyCr}</Text>
      <Text style={vendorDetailMerged as never}>{companyVat}</Text>
    </>
  );

  const buyerClientLines = (
    <>
      <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(quote.client.name)}</Text>
      {quote.client.company ? (
        <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(quote.client.company)}</Text>
      ) : null}
      {quote.client.address ? (
        <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(quote.client.address)}</Text>
      ) : null}
      {quote.client.city ? (
        <Text style={sharedStyles.infoValue}>
          {sanitizeForPdfText(quote.client.city)}
          {quote.client.country ? `, ${sanitizeForPdfText(quote.client.country)}` : ""}
        </Text>
      ) : null}
      {quote.client.email ? (
        <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(quote.client.email)}</Text>
      ) : null}
    </>
  );

  const quoteDetailsBlock = (
    <>
      <BilingualKvRow labelEn="Issue date" labelAr="تاريخ الإصدار" value={formatDate(quote.issueDate)} />
      <BilingualKvRow labelEn="Valid until" labelAr="صالح حتى" value={formatDate(quote.validUntil)} />
      {qDocType === "STORAGE" && qPeriodFrom ? (
        <BilingualKvRow
          labelEn="Storage from"
          labelAr="بداية التخزين"
          value={formatDate(qPeriodFrom as Date)}
        />
      ) : null}
      {qDocType === "STORAGE" && qPeriodTo ? (
        <BilingualKvRow
          labelEn="Storage to"
          labelAr="نهاية التخزين"
          value={formatDate(qPeriodTo as Date)}
        />
      ) : null}
      {qDocType === "SHIPPING" ? (
        <>
          <View style={{ marginTop: 4 }}>
            <BiInlineLabel en="Sender" ar="المُرسل" />
          </View>
          <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(quote.client.name)}</Text>
          {qSenderPhone ? (
            <BilingualKvRow
              labelEn="Sender phone"
              labelAr="هاتف المُرسل"
              value={sanitizeForPdfText(qSenderPhone)}
            />
          ) : (
            <Text style={sharedStyles.infoValue}>— لا يوجد رقم للمُرسل —</Text>
          )}
          <View style={{ marginTop: 4 }}>
            <BiInlineLabel en="Receiver" ar="المستلم" />
          </View>
          <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(qReceiverName ?? "—")}</Text>
          {qReceiverPhone ? (
            <BilingualKvRow
              labelEn="Receiver phone"
              labelAr="هاتف المستلم"
              value={sanitizeForPdfText(qReceiverPhone)}
            />
          ) : null}
        </>
      ) : null}
      {isInternational ? (
        <BilingualKvRow
          labelEn={`Total weight (${intlUnit})`}
          labelAr={`الوزن الإجمالي (${intlUnit})`}
          value={String(quote.totalWeight ?? 0)}
        />
      ) : null}
      {(isInternational || quote.fromCountry || quote.toCountry) && (
        <>
          <View style={{ marginTop: 4 }}>
            <BiInlineLabel en="Route" ar="المسار" />
          </View>
          <BilingualRoutePoint
            labelEn="From"
            labelAr="من"
            city={sanitizeForPdfText(quote.fromCity || "—")}
            country={sanitizeForPdfText(quote.fromCountry || "—")}
          />
          <BilingualRoutePoint
            labelEn="To"
            labelAr="إلى"
            city={sanitizeForPdfText(quote.toCity || "—")}
            country={sanitizeForPdfText(quote.toCountry || "—")}
          />
        </>
      )}
    </>
  );

  const purchaseOrderDetailsBlock = (
    <>
      <BilingualKvRow labelEn="Order date" labelAr="تاريخ الطلب" value={formatDate(quote.issueDate)} />
      {isInternational ? (
        <BilingualKvRow
          labelEn={`Total weight (${intlUnit})`}
          labelAr={`الوزن الإجمالي (${intlUnit})`}
          value={String(quote.totalWeight ?? 0)}
        />
      ) : null}
      {(isInternational || quote.fromCountry || quote.toCountry) && (
        <>
          <BiInlineLabel en="Route" ar="المسار" />
          <BilingualRoutePoint
            labelEn="From"
            labelAr="من"
            city={sanitizeForPdfText(quote.fromCity || "—")}
            country={sanitizeForPdfText(quote.fromCountry || "—")}
          />
          <BilingualRoutePoint
            labelEn="To"
            labelAr="إلى"
            city={sanitizeForPdfText(quote.toCity || "—")}
            country={sanitizeForPdfText(quote.toCountry || "—")}
          />
        </>
      )}
    </>
  );

  return (
    <Document>
      <Page
        size="A4"
        style={[sharedStyles.page, ...(isPurchaseOrder ? ([{ paddingTop: 130 }] as never[]) : [])]}
      >
        {draft ? (
          <>
            {/* Micro pattern (engraving-like) - visible mainly on zoom */}
            <View
              fixed
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                zIndex: 0,
                transform: "rotate(45deg)",
              }}
            >
              {Array.from({ length: 34 }).flatMap((_, row) =>
                Array.from({ length: 16 }).map((__, col) => (
                  <Text
                    key={`pat-${row}-${col}`}
                    style={{
                      position: "absolute",
                      top: -240 + row * 50,
                      left: -260 + col * 120 + (row % 2) * 40,
                      fontSize: 6,
                      fontWeight: 700,
                      color: "#ef4444",
                      opacity: 0.03,
                      letterSpacing: 1.1,
                    }}
                  >
                    DRAFT  مسودة
                  </Text>
                )),
              )}
            </View>

            {/* Main watermark */}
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
              {"DRAFT\nمسودة"}
            </Text>
          </>
        ) : null}

        <View style={sharedStyles.header} fixed>
          {!isPurchaseOrder ? (
            <View style={sharedStyles.headerLogoCorner}>
              {logoSrc ? (
                /* eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer Image has no alt */
                <Image src={logoSrc} style={sharedStyles.logoCompact} />
              ) : null}
            </View>
          ) : null}
          <View
            style={
              isPurchaseOrder
                ? {
                    flexDirection: "row",
                    justifyContent: "center",
                    alignItems: "flex-start",
                    width: "100%",
                    paddingRight: 0,
                  }
                : sharedStyles.headerBody
            }
          >
            {!isPurchaseOrder ? (
              <View style={sharedStyles.headerLeftCol}>
                <Text style={companyNameStyle as never}>{companyNameAr}</Text>
                <Text style={companyDetailStyle as never}>{companyNameEn}</Text>
                <Text style={companyDetailStyle as never}>{companyAddress}</Text>
                <Text style={companyDetailStyle as never}>{companyPhone}</Text>
                <Text style={companyDetailStyle as never}>{companyEmail}</Text>
              </View>
            ) : null}
            <View
              style={
                isPurchaseOrder
                  ? {
                      alignItems: "center",
                      width: "100%",
                      paddingTop: 2,
                    }
                  : sharedStyles.headerTaxTitleCol
              }
            >
              <Text
                style={[
                  sharedStyles.title,
                  isPurchaseOrder ? ({ color: poBlack, textAlign: "center" as const } as never) : {},
                ]}
              >
                {docTitleEn}
              </Text>
              <Text
                style={[
                  sharedStyles.titleAr,
                  isPurchaseOrder ? ({ color: poBlack, textAlign: "center" as const } as never) : {},
                ]}
              >
                {docTitleAr}
              </Text>
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "nowrap",
                  alignItems: "baseline",
                  marginTop: 2,
                  ...(isPurchaseOrder ? { justifyContent: "center", width: "100%" } : {}),
                }}
              >
                <Text style={sharedStyles.companyDetail}>{docRefLabel}</Text>
                <Text style={sharedStyles.companyDetail}> | </Text>
                <Text style={sharedStyles.companyDetail}>{docRefLabelAr}:</Text>
                <Text style={sharedStyles.companyDetail}> {quote.quoteNumber}</Text>
              </View>
              <View
                style={[
                  sharedStyles.titleAccentRule,
                  ...(isPurchaseOrder
                    ? ([{ backgroundColor: poRed, alignSelf: "center" as const }] as never[])
                    : []),
                ]}
              />
            </View>
          </View>
        </View>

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
              {buyerClientLines}
            </View>
            <View style={sharedStyles.infoBlock}>
              <BiInlineLabel en="Quote Details" ar="تفاصيل العرض" />
              {quoteDetailsBlock}
            </View>
          </View>
        )}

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
                {isBahrain ? `سعر الوحدة (${currencyUpper})` : "سعر الوحدة"}
              </Text>
              <Text style={[sharedStyles.colTotal, sharedStyles.tableHeaderText]}>
                {isBahrain ? `الإجمالي (${currencyUpper})` : "الإجمالي"}
              </Text>
            </View>
            <View style={sharedStyles.tableHeaderRow}>
              <Text style={[{ width: isInternational ? (hasAnyDiscountColumn ? "42%" : "45%") : hasAnyDiscountColumn ? "52%" : "55%" }, sharedStyles.tableHeaderText]}>
                Description
              </Text>
              {isInternational ? (
                <>
                  <Text style={[sharedStyles.colHs, sharedStyles.tableHeaderText]}>HS Code</Text>
                  <Text style={[sharedStyles.colOrigin, sharedStyles.tableHeaderText]}>Origin</Text>
                </>
              ) : null}
              <Text style={[sharedStyles.colQty, sharedStyles.tableHeaderText]}>Qty</Text>
              {hasAnyDiscountColumn ? <Text style={[{ width: "10%", textAlign: "right" }, sharedStyles.tableHeaderText]}>Discount</Text> : null}
              <Text style={[sharedStyles.colPrice, sharedStyles.tableHeaderText]}>
                {isBahrain ? `Unit Price (${currencyUpper})` : "Unit Price"}
              </Text>
              <Text style={[sharedStyles.colTotal, sharedStyles.tableHeaderText]}>
                {isBahrain ? `Total (${currencyUpper})` : "Total"}
              </Text>
            </View>
          </View>
          {quote.items.map((item, index) => (
            <View
              key={item.id}
              style={[sharedStyles.tableRow, index % 2 === 1 ? sharedStyles.tableRowAlt : {}]}
            >
              <Text style={[{ width: isInternational ? (hasAnyDiscountColumn ? "42%" : "45%") : hasAnyDiscountColumn ? "52%" : "55%" } as never]}>
                {sanitizeForPdfText(item.description)}
              </Text>
              {isInternational ? (
                <>
                  <Text style={sharedStyles.colHs}>{item.hsCode || "—"}</Text>
                  <Text style={sharedStyles.colOrigin}>{item.origin || "—"}</Text>
                </>
              ) : null}
              <Text style={sharedStyles.colQty as never}>{item.quantity}</Text>
              {hasAnyDiscountColumn ? (
                <View style={{ width: "10%", alignItems: "flex-end" }}>
                  <PdfMoney
                    amount={Number((item as unknown as { discount?: number | null }).discount ?? 0) || 0}
                    currency={quote.currency}
                    isSaudi={isSaudi}
                    isBahrain={isBahrain}
                  />
                </View>
              ) : null}
              <View style={sharedStyles.colPriceBox}>
                <PdfMoney
                  amount={item.unitPrice}
                  currency={quote.currency}
                  isSaudi={isSaudi}
                  isBahrain={isBahrain}
                />
              </View>
              <View style={sharedStyles.colTotalBox}>
                <PdfMoney
                  amount={item.total}
                  currency={quote.currency}
                  isSaudi={isSaudi}
                  isBahrain={isBahrain}
                />
              </View>
            </View>
          ))}
        </View>

        <View style={sharedStyles.totalsWithPaymentRow}>
          {!isPurchaseOrder && paymentInfoBlock ? (
            paymentInfoBlock
          ) : (
            <View style={{ flexGrow: 1, flexBasis: 0 }} />
          )}
          <View style={sharedStyles.totalsSection}>
            <View style={sharedStyles.totalRow}>
              <BiInlineTotalColumn en="Subtotal:" ar="المجموع الفرعي:" />
              <View style={sharedStyles.totalValueBox}>
                <PdfMoney amount={quote.subtotal} currency={quote.currency} isSaudi={isSaudi} isBahrain={isBahrain} />
              </View>
            </View>
            {quote.taxRate > 0 && (
              <View style={sharedStyles.totalRow}>
                <BiInlineVatLabels rate={quote.taxRate} />
                <View style={sharedStyles.totalValueBox}>
                  <PdfMoney amount={quote.taxAmount} currency={quote.currency} isSaudi={isSaudi} isBahrain={isBahrain} />
                </View>
              </View>
            )}
            {hasAnyDiscountColumn && discountTotal > 0 ? (
              <View style={sharedStyles.totalRow}>
                <BiInlineTotalColumn en="Discount:" ar="إجمالي الخصم:" />
                <View style={sharedStyles.totalValueBox}>
                  <PdfMoney amount={discountTotal} currency={quote.currency} isSaudi={isSaudi} isBahrain={isBahrain} />
                </View>
              </View>
            ) : null}
            <View style={sharedStyles.totalRow}>
              <BiInlineTotalColumn
                en="Total:"
                ar="الإجمالي:"
                final
                accentOverride={isPurchaseOrder ? { color: poRed } : undefined}
              />
              <View
                style={
                  isPurchaseOrder
                    ? [
                        sharedStyles.totalValueBox,
                        {
                          borderTopWidth: 2,
                          borderTopColor: poRed,
                          paddingTop: 6,
                        },
                      ]
                    : [sharedStyles.totalValueBox, sharedStyles.totalFinal]
                }
              >
                <PdfMoney
                  amount={quote.total}
                  currency={quote.currency}
                  isSaudi={isSaudi}
                  isBahrain={isBahrain}
                  textStyle={
                    isPurchaseOrder
                      ? [
                          sharedStyles.totalFinal,
                          {
                            color: poRed,
                            borderTopWidth: 0,
                            borderTopColor: "transparent",
                            paddingTop: 0,
                          },
                        ]
                      : sharedStyles.totalFinal
                  }
                  iconColor={isPurchaseOrder ? poRed : undefined}
                  iconSize={isPurchaseOrder ? 14 : undefined}
                />
              </View>
            </View>
          </View>
        </View>

        {quote.terms && (
          <View style={[sharedStyles.notes, ...(isPurchaseOrder ? [{ borderLeftColor: poRed }] : [])]}>
            <BiInlineNotesTitle en="Terms & Conditions" ar="الشروط والأحكام" />
            <Text style={sharedStyles.notesText}>{sanitizeForPdfText(quote.terms)}</Text>
          </View>
        )}

        {quote.notes && (
          <View style={[sharedStyles.notes, ...(isPurchaseOrder ? [{ borderLeftColor: poRed }] : [])]}>
            <BiInlineNotesTitle en="Notes" ar="ملاحظات" />
            <Text style={sharedStyles.notesText}>{sanitizeForPdfText(quote.notes)}</Text>
          </View>
        )}

        <View style={sharedStyles.footerRow} fixed>
          <View style={{ flexDirection: "row", flexWrap: "nowrap", alignItems: "baseline" }}>
            <Text style={sharedStyles.footerLeft}>{isPurchaseOrder ? "PO Ref" : "Quote #"}</Text>
            <Text style={sharedStyles.footerLeft}> | </Text>
            <Text style={sharedStyles.footerLeft}>
              {isPurchaseOrder ? "مرجع طلب الشراء" : "رقم العرض"}:
            </Text>
            <Text style={sharedStyles.footerLeft}> {quote.quoteNumber}</Text>
          </View>
          <Text style={sharedStyles.footerRight}>
            {isPurchaseOrder
              ? `This purchase order is valid until ${formatDate(quote.validUntil)}`
              : `This quotation is valid until ${formatDate(quote.validUntil)}`}
          </Text>
        </View>
      </Page>
    </Document>
  );
}
