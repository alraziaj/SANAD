import React from "react";
import { Document, Image, Page, Text, View } from "@react-pdf/renderer";
import { sharedStyles, formatCurrency, formatCurrencyNumber, formatDate } from "./shared-styles";
import type { Quote, QuoteItem, Client, CompanySettings } from "@/generated/prisma";
import { publicImageDataUri } from "./pdf-assets";
import { RiyalIcon } from "./riyal-icon";

type QuoteWithRelations = Quote & {
  client: Client;
  items: QuoteItem[];
};

type Props = {
  quote: QuoteWithRelations;
  settings: CompanySettings | null;
};

function Money({
  amount,
  currency,
  isSaudi,
  textStyle,
}: {
  amount: number;
  currency: string;
  isSaudi: boolean;
  textStyle?: unknown;
}) {
  if (isSaudi) {
    return (
      <View style={sharedStyles.moneyInline}>
        <RiyalIcon size={10} />
        <Text style={textStyle as never}>{formatCurrencyNumber(amount, "SAR")}</Text>
      </View>
    );
  }
  return <Text style={textStyle as never}>{formatCurrency(amount, currency)}</Text>;
}

export function QuotePdfTemplate({ quote, settings }: Props) {
  const companyNameAr = "مؤسسة التميز لاين";
  const companyNameEn = "Al Tamayoz Line Est.";
  const companyEmail = "info@tamayozline.com";
  const companyPhone = "+966 538658447";
  const companyAddress = "المملكة العربية السعودية، الخبر | الدمام";
  const ksaLogoSrc = publicImageDataUri("Logo_formal_KSA.png") ?? "";
  const t = (en: string, ar: string) => `${en} | ${ar}`;
  const isSaudi = (quote.currency ?? "").toUpperCase() === "SAR";
  const isInternational = Boolean((quote as unknown as { isInternational?: boolean }).isInternational);
  const weightUnit = (settings as unknown as { internationalWeightUnit?: unknown })?.internationalWeightUnit;
  const intlUnit = typeof weightUnit === "string" && weightUnit.trim() ? weightUnit.trim() : "kg";

  const paymentInfoBlock = settings?.bankDetails ? (
    <View style={[sharedStyles.notes, sharedStyles.paymentCardInline]} wrap={false}>
      <Text style={sharedStyles.notesTitle}>{t("Payment Information", "معلومات الدفع")}</Text>
      <Text style={sharedStyles.notesText}>{settings.bankDetails}</Text>
    </View>
  ) : null;

  return (
    <Document>
      <Page size="A4" style={sharedStyles.page}>
        {/* Fixed header (repeats on every page) */}
        <View style={sharedStyles.header} fixed>
          <View>
            <Text style={sharedStyles.companyName}>{companyNameAr}</Text>
            <Text style={sharedStyles.companyDetail}>{companyNameEn}</Text>
            <Text style={sharedStyles.companyDetail}>{companyAddress}</Text>
            <Text style={sharedStyles.companyDetail}>{companyPhone}</Text>
            <Text style={sharedStyles.companyDetail}>{companyEmail}</Text>
          </View>
          <View style={sharedStyles.headerRight}>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer Image has no alt */}
            {ksaLogoSrc ? <Image src={ksaLogoSrc} style={sharedStyles.logo} /> : null}
            <View style={sharedStyles.docMetaBlock}>
              <Text style={sharedStyles.title}>QUOTATION</Text>
              <Text style={sharedStyles.titleAr}>عرض سعر</Text>
              <Text style={sharedStyles.companyDetail}>Quote #: {quote.quoteNumber}</Text>
              <View style={sharedStyles.titleAccentRule} />
            </View>
          </View>
        </View>

        {/* Quote Info */}
        <View style={sharedStyles.infoRow}>
          <View style={sharedStyles.infoBlock}>
            <Text style={sharedStyles.infoLabel}>{t("Client Info", "معلومات العميل")}</Text>
            <Text style={sharedStyles.infoValue}>{quote.client.name}</Text>
            {quote.client.company && (
              <Text style={sharedStyles.infoValue}>{quote.client.company}</Text>
            )}
            {quote.client.address && (
              <Text style={sharedStyles.infoValue}>{quote.client.address}</Text>
            )}
            {quote.client.city && (
              <Text style={sharedStyles.infoValue}>
                {quote.client.city}
                {quote.client.country ? `, ${quote.client.country}` : ""}
              </Text>
            )}
            {quote.client.email && (
              <Text style={sharedStyles.infoValue}>{quote.client.email}</Text>
            )}
          </View>
          <View style={sharedStyles.infoBlock}>
            <Text style={sharedStyles.infoLabel}>Quote Details</Text>
            <Text style={sharedStyles.infoValue}>
              Issue Date: {formatDate(quote.issueDate)}
            </Text>
            <Text style={sharedStyles.infoValue}>
              Valid Until: {formatDate(quote.validUntil)}
            </Text>
            {isInternational ? (
              <>
                <Text style={sharedStyles.infoValue}>
                  Total weight ({intlUnit}): {String(quote.totalWeight ?? 0)}
                </Text>
                <Text style={sharedStyles.infoValue}>
                  الوزن الإجمالي ({intlUnit}): {String(quote.totalWeight ?? 0)}
                </Text>
              </>
            ) : null}
            {(isInternational || quote.fromCountry || quote.toCountry) && (
              <>
                <Text style={[sharedStyles.infoLabel, { marginTop: 6 }]}>Route</Text>
                <Text style={sharedStyles.infoValue}>
                  From: {quote.fromCity || "—"}, {quote.fromCountry || "—"}
                </Text>
                <Text style={sharedStyles.infoValue}>
                  To: {quote.toCity || "—"}, {quote.toCountry || "—"}
                </Text>
              </>
            )}
          </View>
        </View>

        {/* Items Table */}
        <View style={sharedStyles.table}>
          <View style={sharedStyles.tableHeader}>
            <View style={[sharedStyles.tableHeaderRow, sharedStyles.tableHeaderRowDivider]}>
              <Text style={[{ width: isInternational ? "45%" : "55%" }, sharedStyles.tableHeaderText]}>الوصف</Text>
              {isInternational ? (
                <>
                  <Text style={[sharedStyles.colHs, sharedStyles.tableHeaderText]}>الرمز المنسق</Text>
                  <Text style={[sharedStyles.colOrigin, sharedStyles.tableHeaderText]}>أصل البضاعة</Text>
                </>
              ) : null}
              <Text style={[sharedStyles.colQty, sharedStyles.tableHeaderText]}>الكمية</Text>
              <Text style={[sharedStyles.colPrice, sharedStyles.tableHeaderText]}>سعر الوحدة</Text>
              <Text style={[sharedStyles.colTotal, sharedStyles.tableHeaderText]}>الإجمالي</Text>
            </View>
            <View style={sharedStyles.tableHeaderRow}>
              <Text style={[{ width: isInternational ? "45%" : "55%" }, sharedStyles.tableHeaderText]}>Description</Text>
              {isInternational ? (
                <>
                  <Text style={[sharedStyles.colHs, sharedStyles.tableHeaderText]}>HS Code</Text>
                  <Text style={[sharedStyles.colOrigin, sharedStyles.tableHeaderText]}>Origin</Text>
                </>
              ) : null}
              <Text style={[sharedStyles.colQty, sharedStyles.tableHeaderText]}>Qty</Text>
              <Text style={[sharedStyles.colPrice, sharedStyles.tableHeaderText]}>Unit Price</Text>
              <Text style={[sharedStyles.colTotal, sharedStyles.tableHeaderText]}>Total</Text>
            </View>
          </View>
          {quote.items.map((item, index) => (
            <View
              key={item.id}
              style={[
                sharedStyles.tableRow,
                index % 2 === 1 ? sharedStyles.tableRowAlt : {},
              ]}
            >
              <Text style={[{ width: isInternational ? "45%" : "55%" } as never]}>{item.description}</Text>
              {isInternational ? (
                <>
                  <Text style={sharedStyles.colHs}>{item.hsCode || "—"}</Text>
                  <Text style={sharedStyles.colOrigin}>{item.origin || "—"}</Text>
                </>
              ) : null}
              <Text style={sharedStyles.colQty as never}>{item.quantity}</Text>
              <View style={sharedStyles.colPriceBox}>
                <Money amount={item.unitPrice} currency={quote.currency} isSaudi={isSaudi} />
              </View>
              <View style={sharedStyles.colTotalBox}>
                <Money amount={item.total} currency={quote.currency} isSaudi={isSaudi} />
              </View>
            </View>
          ))}
        </View>

        {/* Totals + Payment (bottom row) */}
        <View style={sharedStyles.totalsWithPaymentRow}>
          {paymentInfoBlock ? paymentInfoBlock : <View style={{ flexGrow: 1, flexBasis: 0 }} />}
          <View style={sharedStyles.totalsSection}>
            <View style={sharedStyles.totalRow}>
              <Text style={sharedStyles.totalLabel}>Subtotal:</Text>
              <View style={sharedStyles.totalValueBox}>
                <Money amount={quote.subtotal} currency={quote.currency} isSaudi={isSaudi} />
              </View>
            </View>
            {quote.taxRate > 0 && (
              <View style={sharedStyles.totalRow}>
                <Text style={sharedStyles.totalLabel}>
                  VAT ({quote.taxRate}%):
                </Text>
                <View style={sharedStyles.totalValueBox}>
                  <Money amount={quote.taxAmount} currency={quote.currency} isSaudi={isSaudi} />
                </View>
              </View>
            )}
            <View style={sharedStyles.totalRow}>
              <Text style={[sharedStyles.totalLabel, sharedStyles.totalFinal]}>
                Total:
              </Text>
              <View style={[sharedStyles.totalValueBox, sharedStyles.totalFinal]}>
                <Money
                  amount={quote.total}
                  currency={quote.currency}
                  isSaudi={isSaudi}
                  textStyle={sharedStyles.totalFinal}
                />
              </View>
            </View>
          </View>
        </View>

        {/* Terms */}
        {quote.terms && (
          <View style={sharedStyles.notes}>
            <Text style={sharedStyles.notesTitle}>Terms & Conditions</Text>
            <Text style={sharedStyles.notesText}>{quote.terms}</Text>
          </View>
        )}

        {/* Notes */}
        {quote.notes && (
          <View style={sharedStyles.notes}>
            <Text style={sharedStyles.notesTitle}>Notes</Text>
            <Text style={sharedStyles.notesText}>{quote.notes}</Text>
          </View>
        )}

        {/* Footer */}
        <View style={sharedStyles.footerRow} fixed>
          <Text style={sharedStyles.footerLeft}>Quote #: {quote.quoteNumber}</Text>
          <Text style={sharedStyles.footerRight}>
            This quotation is valid until {formatDate(quote.validUntil)}
          </Text>
        </View>
      </Page>
    </Document>
  );
}
