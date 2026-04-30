import React from "react";
import { Document, Image, Page, Text, View } from "@react-pdf/renderer";
import {
  colors,
  sharedStyles,
  formatDate,
  formatPdfNumber,
} from "./shared-styles";
import { publicImageDataUri } from "./pdf-assets";
import { sanitizeForPdfTextSafe as sanitizeForPdfText } from "./pdf-text-sanitize";
import {
  BiInlineLabel,
  BiInlineNotesTitle,
  BiInlineTotalColumn,
  BiInlineVatLabels,
  BilingualKvRow,
} from "./pdf-bilingual";
import { PdfMoney } from "./pdf-money";

export type PurchaseOrderPdfData = {
  id: string;
  poNumber: string;
  companyType: string;
  customCompanyName: string | null;
  supplierName: string;
  supplierPhone: string | null;
  supplierEmail: string | null;
  supplierAddress: string | null;
  supplierContact: string | null;
  currency: string;
  issueDate: Date | string;
  taxRate: number;
  subtotal: number;
  taxAmount: number;
  total: number;
  notes: string | null;
  items: Array<{
    id: string;
    description: string;
    quantity: number;
    unitPrice: number | null;
    total: number;
    sortOrder: number;
  }>;
};

const KSA_COMPANY_AR = "مؤسسة التميز لاين";
const KSA_COMPANY_EN = "Al Tamayoz Line Est.";
const KSA_PHONE = "+966 538658447";
const KSA_ADDRESS = "المملكة العربية السعودية، الخبر · الدمام";
const KSA_CR = "رقم السجل التجاري: 2050180876";
const KSA_VAT = "الرقم الضريبي: 312001104400003";

const BH_COMPANY_AR = "التميز للتجارة العامة والخدمات اللوجستية";
const BH_COMPANY_EN = "Excellence for General Trading and Logistics";
const BH_PHONE = "+973 33800854 | +973 33300736";
const BH_ADDRESS = "مملكة البحرين";
const BH_CR = "رقم السجل التجاري: 82568-1";
const BH_VAT = "الرقم الضريبي: 220015783200002";

const SHARED_EMAIL = "info@tamayozline.com";

export function PurchaseOrderPdfTemplate({ po }: { po: PurchaseOrderPdfData }) {
  const isSaudi = po.companyType === "SAUDI";
  const isBahrain = po.companyType === "BAHRAIN";
  const isCustom = po.companyType === "CUSTOM";

  const ksaLogoSrc = publicImageDataUri("Logo_formal_KSA.png") ?? "";
  const bhLogoSrc = publicImageDataUri("logo_formal_Bahrain.png") ?? "";

  const currency = (po.currency || "SAR").toUpperCase();
  const isSarCurrency = currency === "SAR";
  const isBhdCurrency = currency === "BHD";

  const items = Array.isArray(po.items) ? po.items : [];
  const hasAnyPrice = items.some(
    (it) => it.unitPrice !== null && it.unitPrice !== undefined,
  );

  const companyNameAr = isSaudi
    ? KSA_COMPANY_AR
    : isBahrain
      ? BH_COMPANY_AR
      : (po.customCompanyName ?? "");

  // Page padding — no header for custom company so less top space
  const pageStyle = isCustom
    ? ({ ...sharedStyles.page, paddingTop: 60 } as never)
    : sharedStyles.page;

  return (
    <Document>
      <Page size="A4" style={pageStyle}>
        {/* ── Header ── */}
        {isSaudi ? (
          <View style={sharedStyles.headerKsa} fixed>
            <View style={sharedStyles.headerKsaRow}>
              <View style={sharedStyles.headerKsaCompany}>
                <Text style={sharedStyles.companyNameKsaHeader}>{KSA_COMPANY_AR}</Text>
                <Text style={sharedStyles.companyDetail}>{KSA_COMPANY_EN}</Text>
                <Text style={sharedStyles.companyDetail}>{KSA_ADDRESS}</Text>
                <Text style={sharedStyles.companyDetail}>{KSA_PHONE}</Text>
                <Text style={sharedStyles.companyDetail}>{SHARED_EMAIL}</Text>
                <Text style={sharedStyles.companyDetail}>{KSA_CR}</Text>
                <Text style={sharedStyles.companyDetail}>{KSA_VAT}</Text>
              </View>
              <View style={sharedStyles.headerKsaCenter}>
                {ksaLogoSrc ? (
                  // eslint-disable-next-line jsx-a11y/alt-text
                  <Image src={ksaLogoSrc} style={sharedStyles.logoKsaCenter} />
                ) : null}
                <Text style={sharedStyles.taxInvoiceTitleKsaAr}>طلب شراء</Text>
                <Text style={sharedStyles.taxInvoiceTitleKsaEn}>Purchase Order</Text>
                <View style={sharedStyles.titleAccentRuleKsa} />
              </View>
              <View style={sharedStyles.headerKsaQrWrap} />
            </View>
          </View>
        ) : isBahrain ? (
          <View style={sharedStyles.header} fixed>
            <View style={sharedStyles.headerLogoCorner}>
              {bhLogoSrc ? (
                // eslint-disable-next-line jsx-a11y/alt-text
                <Image src={bhLogoSrc} style={sharedStyles.logoCompact} />
              ) : null}
            </View>
            <View style={sharedStyles.headerBody}>
              <View style={sharedStyles.headerLeftCol}>
                <Text
                  style={
                    [sharedStyles.companyName, { fontSize: 16, marginBottom: 2 }] as never
                  }
                >
                  {BH_COMPANY_AR}
                </Text>
                <Text
                  style={
                    [sharedStyles.companyDetail, { fontSize: 8, marginBottom: 1 }] as never
                  }
                >
                  {BH_COMPANY_EN}
                </Text>
                <Text
                  style={
                    [sharedStyles.companyDetail, { fontSize: 8, marginBottom: 1 }] as never
                  }
                >
                  {BH_ADDRESS}
                </Text>
                <Text
                  style={
                    [sharedStyles.companyDetail, { fontSize: 8, marginBottom: 1 }] as never
                  }
                >
                  {BH_PHONE}
                </Text>
                <Text
                  style={
                    [sharedStyles.companyDetail, { fontSize: 8, marginBottom: 1 }] as never
                  }
                >
                  {SHARED_EMAIL}
                </Text>
                <Text
                  style={
                    [sharedStyles.companyDetail, { fontSize: 8, marginBottom: 1 }] as never
                  }
                >
                  {BH_CR}
                </Text>
                <Text
                  style={
                    [sharedStyles.companyDetail, { fontSize: 8, marginBottom: 1 }] as never
                  }
                >
                  {BH_VAT}
                </Text>
              </View>
              <View style={sharedStyles.headerTaxTitleCol}>
                <Text style={sharedStyles.taxInvoiceTitleAr}>طلب شراء</Text>
                <Text style={sharedStyles.taxInvoiceTitleEn}>Purchase Order</Text>
                <View style={sharedStyles.titleAccentRule} />
              </View>
            </View>
          </View>
        ) : null /* custom: no header */}

        {/* ── Info blocks ── */}
        <View style={sharedStyles.infoRow}>
          {/* Left: Supplier */}
          <View style={sharedStyles.infoBlock}>
            <BiInlineLabel en="Supplier" ar="بيانات المورد" />
            <Text style={sharedStyles.infoValue}>
              {sanitizeForPdfText(po.supplierName)}
            </Text>
            {po.supplierPhone ? (
              <Text style={sharedStyles.infoValue}>
                {sanitizeForPdfText(po.supplierPhone)}
              </Text>
            ) : null}
            {po.supplierEmail ? (
              <Text style={sharedStyles.infoValue}>
                {sanitizeForPdfText(po.supplierEmail)}
              </Text>
            ) : null}
            {po.supplierAddress ? (
              <Text style={sharedStyles.infoValue}>
                {sanitizeForPdfText(po.supplierAddress)}
              </Text>
            ) : null}
            {po.supplierContact ? (
              <Text style={sharedStyles.infoValue}>
                {sanitizeForPdfText(po.supplierContact)}
              </Text>
            ) : null}
          </View>

          {/* Right: Order details + issuing company (for custom) */}
          <View style={sharedStyles.infoBlock}>
            {isCustom && companyNameAr ? (
              <>
                <BiInlineLabel en="Issued by" ar="الشركة المُصدِرة" />
                <Text style={sharedStyles.infoValue}>
                  {sanitizeForPdfText(companyNameAr)}
                </Text>
                <View style={{ marginTop: 8 }} />
              </>
            ) : null}
            <BiInlineLabel en="Order Details" ar="تفاصيل الطلب" />
            <BilingualKvRow
              labelEn="PO Number"
              labelAr="رقم طلب الشراء"
              value={sanitizeForPdfText(po.poNumber)}
            />
            <BilingualKvRow
              labelEn="Issue Date"
              labelAr="تاريخ الإصدار"
              value={formatDate(po.issueDate)}
            />
            <BilingualKvRow
              labelEn="Currency"
              labelAr="العملة"
              value={sanitizeForPdfText(currency)}
            />
          </View>
        </View>

        {/* ── Items Table ── */}
        <View style={sharedStyles.table}>
          <View style={sharedStyles.tableHeader} fixed>
            {/* Arabic header row */}
            <View style={[sharedStyles.tableHeaderRow, sharedStyles.tableHeaderRowDivider]}>
              <Text
                style={[
                  { width: hasAnyPrice ? "58%" : "82%" },
                  sharedStyles.tableHeaderText,
                ]}
              >
                الوصف
              </Text>
              <Text style={[sharedStyles.colQty, sharedStyles.tableHeaderText]}>الكمية</Text>
              {hasAnyPrice ? (
                <Text style={[sharedStyles.colPrice, sharedStyles.tableHeaderText]}>
                  سعر الوحدة
                </Text>
              ) : null}
              {hasAnyPrice ? (
                <Text style={[sharedStyles.colTotal, sharedStyles.tableHeaderText]}>
                  الإجمالي
                </Text>
              ) : null}
            </View>
            {/* English header row */}
            <View style={sharedStyles.tableHeaderRow}>
              <Text
                style={[
                  { width: hasAnyPrice ? "58%" : "82%" },
                  sharedStyles.tableHeaderText,
                ]}
              >
                Description
              </Text>
              <Text style={[sharedStyles.colQty, sharedStyles.tableHeaderText]}>Qty</Text>
              {hasAnyPrice ? (
                <Text style={[sharedStyles.colPrice, sharedStyles.tableHeaderText]}>
                  Unit Price
                </Text>
              ) : null}
              {hasAnyPrice ? (
                <Text style={[sharedStyles.colTotal, sharedStyles.tableHeaderText]}>
                  Total
                </Text>
              ) : null}
            </View>
          </View>

          {items.map((item, index) => (
            <View
              key={item.id}
              style={[
                sharedStyles.tableRow,
                index % 2 === 1 ? sharedStyles.tableRowAlt : {},
              ]}
              wrap={false}
            >
              <Text style={{ width: hasAnyPrice ? "58%" : "82%" } as never}>
                {sanitizeForPdfText(item.description)}
              </Text>
              <Text style={sharedStyles.colQty as never}>
                {formatPdfNumber(item.quantity, 0)}
              </Text>
              {hasAnyPrice ? (
                <View style={sharedStyles.colPriceBox}>
                  {item.unitPrice !== null && item.unitPrice !== undefined ? (
                    <PdfMoney
                      amount={item.unitPrice}
                      currency={currency}
                      isSaudi={isSarCurrency}
                      isBahrain={isBhdCurrency}
                    />
                  ) : (
                    <Text style={{ fontSize: 9, color: colors.textLight, textAlign: "right" }}>
                      —
                    </Text>
                  )}
                </View>
              ) : null}
              {hasAnyPrice ? (
                <View style={sharedStyles.colTotalBox}>
                  <PdfMoney
                    amount={item.total}
                    currency={currency}
                    isSaudi={isSarCurrency}
                    isBahrain={isBhdCurrency}
                  />
                </View>
              ) : null}
            </View>
          ))}
        </View>

        {/* ── Totals ── */}
        {hasAnyPrice ? (
          <View style={sharedStyles.totalsWithPaymentRow}>
            <View style={{ flexGrow: 1, flexBasis: 0 }} />
            <View style={sharedStyles.totalsSection}>
              <View style={sharedStyles.totalRow}>
                <BiInlineTotalColumn en="Subtotal:" ar="المجموع الفرعي:" />
                <View style={sharedStyles.totalValueBox}>
                  <PdfMoney
                    amount={po.subtotal}
                    currency={currency}
                    isSaudi={isSarCurrency}
                    isBahrain={isBhdCurrency}
                  />
                </View>
              </View>
              {po.taxRate > 0 ? (
                <View style={sharedStyles.totalRow}>
                  <BiInlineVatLabels rate={po.taxRate} />
                  <View style={sharedStyles.totalValueBox}>
                    <PdfMoney
                      amount={po.taxAmount}
                      currency={currency}
                      isSaudi={isSarCurrency}
                      isBahrain={isBhdCurrency}
                    />
                  </View>
                </View>
              ) : null}
              <View style={sharedStyles.totalRow}>
                <BiInlineTotalColumn en="Total:" ar="الإجمالي:" final />
                <View style={[sharedStyles.totalValueBox, sharedStyles.totalFinal]}>
                  <PdfMoney
                    amount={po.total}
                    currency={currency}
                    isSaudi={isSarCurrency}
                    isBahrain={isBhdCurrency}
                    textStyle={sharedStyles.totalFinal}
                    iconColor={colors.primary}
                    iconSize={14}
                    inlineStyle={sharedStyles.moneyInlineFinal}
                  />
                </View>
              </View>
            </View>
          </View>
        ) : null}

        {/* ── Notes ── */}
        {po.notes ? (
          <View style={sharedStyles.notes}>
            <BiInlineNotesTitle en="Notes" ar="ملاحظات" />
            <Text style={sharedStyles.notesText}>{sanitizeForPdfText(po.notes)}</Text>
          </View>
        ) : null}

        {/* ── Footer ── */}
        <View style={sharedStyles.footerRow} fixed>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "nowrap",
              alignItems: "baseline",
            }}
          >
            <Text style={sharedStyles.footerLeft}>PO #</Text>
            <Text style={sharedStyles.footerLeft}> | </Text>
            <Text style={sharedStyles.footerLeft}>رقم طلب الشراء: </Text>
            <Text style={sharedStyles.footerLeft}>{sanitizeForPdfText(po.poNumber)}</Text>
          </View>
          <Text style={sharedStyles.footerRight}>
            {sanitizeForPdfText(companyNameAr || "Purchase Order")}
          </Text>
        </View>
      </Page>
    </Document>
  );
}
