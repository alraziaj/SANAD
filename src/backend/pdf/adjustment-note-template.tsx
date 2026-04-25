import React from "react";
import { Document, Image, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import type { Client, CreditNote, CreditNoteItem, DebitNote, DebitNoteItem, Invoice } from "@/generated/prisma";
import { colors, sharedStyles, formatDate } from "./shared-styles";
import { publicImageDataUri } from "./pdf-assets";
import { sanitizeForPdfTextSafe as sanitizeForPdfText } from "./pdf-text-sanitize";
import { PdfMoney } from "./pdf-money";
import { BiInlineLabel, BilingualKvRow } from "./pdf-bilingual";

const tableStyles = StyleSheet.create({
  table: { marginTop: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 6, overflow: "hidden" },
  th: { backgroundColor: colors.headerBg, borderBottomWidth: 1, borderBottomColor: colors.border, padding: 6 },
  thText: { fontSize: 8, fontWeight: "bold", color: colors.text },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.border },
  td: { padding: 5, fontSize: 8, color: colors.text },
  tdAlt: { backgroundColor: colors.rowAlt },
  colDesc: { width: "32%" },
  colHs: { width: "12%" },
  colOrigin: { width: "12%" },
  colQty: { width: "10%", textAlign: "right" },
  colPrice: { width: "12%", textAlign: "right" },
  colDisc: { width: "10%", textAlign: "right" },
  colTot: { width: "12%", textAlign: "right" },
});

export type CreditNotePdfRow = CreditNote & {
  items: CreditNoteItem[];
  invoice: Invoice & { client: Client };
};

export type DebitNotePdfRow = DebitNote & {
  items: DebitNoteItem[];
  invoice: Invoice & { client: Client };
};

type Props = {
  variant: "credit" | "debit";
  note: CreditNotePdfRow | DebitNotePdfRow;
  zatcaQrDataUri: string | null;
};

export function AdjustmentNotePdfTemplate({ variant, note, zatcaQrDataUri }: Props) {
  const cur = (note.currency ?? "").toUpperCase();
  const isSaudi = cur === "SAR";
  const isBahrain = cur === "BHD";
  const inv = note.invoice;
  const isInternational = Boolean((inv as unknown as { isInternational?: boolean }).isInternational);
  const docNumber = variant === "credit" ? (note as CreditNotePdfRow).creditNoteNumber : (note as DebitNotePdfRow).debitNoteNumber;
  const docTitleAr = variant === "credit" ? "إشعار دائن" : "إشعار مدين";
  const docTitleEn = variant === "credit" ? "Credit Note" : "Debit Note";

  const ksaLogoSrc = publicImageDataUri("Logo_formal_KSA.png") ?? "";
  const bhLogoSrc = publicImageDataUri("logo_formal_Bahrain.png") ?? "";
  const companyNameAr = isBahrain ? "التميز للتجارة العامة والخدمات اللوجستية" : "مؤسسة التميز لاين";
  const companyNameEn = isBahrain ? "Excellence for General Trading and Logistics" : "Al Tamayoz Line Est.";
  const companyEmail = "info@tamayozline.com";
  const companyPhone = isBahrain ? "+973 33800854 | +973 33300736" : "+966 538658447";
  const companyAddress = isBahrain ? "مملكة البحرين" : "المملكة العربية السعودية، الخبر · الدمام";
  const companyCr = isBahrain ? "رقم السجل التجاري: 82568-1" : "رقم السجل التجاري: 2050180876";
  const companyVat = isBahrain ? "الرقم الضريبي: 220015783200002" : "الرقم الضريبي: 312001104400003";

  const items = [...note.items].sort((a, b) => a.sortOrder - b.sortOrder);
  const hasDiscountCol = items.some((it) => it.discount !== null && it.discount !== undefined);
  const colDescW = isInternational ? "26%" : hasDiscountCol ? "28%" : "34%";
  const colHsW = isInternational ? "11%" : "0%";
  const colOrW = isInternational ? "11%" : "0%";
  const colQtyW = "10%";
  const colPriceW = "12%";
  const colDiscW = hasDiscountCol ? "10%" : "0%";
  const colTotW = "12%";

  return (
    <Document>
      <Page size="A4" style={sharedStyles.page}>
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
                <Text style={sharedStyles.taxInvoiceTitleKsaAr}>{docTitleAr}</Text>
                <Text style={sharedStyles.taxInvoiceTitleKsaEn}>{docTitleEn}</Text>
                <View style={sharedStyles.titleAccentRuleKsa} />
              </View>
              <View style={sharedStyles.headerKsaQrWrap}>
                {zatcaQrDataUri ? <Image src={zatcaQrDataUri} style={sharedStyles.headerKsaQr} /> : null}
                {zatcaQrDataUri ? (
                  <Text style={{ fontSize: 7, fontWeight: "bold", color: colors.primary, textAlign: "center", marginTop: 3 }}>
                    {docTitleAr}
                  </Text>
                ) : null}
              </View>
            </View>
          </View>
        ) : (
          <View style={sharedStyles.header} fixed>
            <View style={sharedStyles.headerLogoCorner}>
              {(isBahrain ? bhLogoSrc : ksaLogoSrc) ? (
                <Image src={(isBahrain ? bhLogoSrc : ksaLogoSrc) || ""} style={sharedStyles.logoCompact} />
              ) : null}
            </View>
            <View style={sharedStyles.headerBody}>
              <View style={sharedStyles.headerLeftCol}>
                <Text style={sharedStyles.companyName}>{companyNameAr}</Text>
                <Text style={sharedStyles.companyDetail}>{companyNameEn}</Text>
                <Text style={sharedStyles.companyDetail}>{companyAddress}</Text>
                <Text style={sharedStyles.companyDetail}>{companyPhone}</Text>
                <Text style={sharedStyles.companyDetail}>{companyEmail}</Text>
                <Text style={sharedStyles.companyDetail}>{companyCr}</Text>
                <Text style={sharedStyles.companyDetail}>{companyVat}</Text>
              </View>
              <View style={sharedStyles.headerTaxTitleCol}>
                <Text style={sharedStyles.taxInvoiceTitleAr}>{docTitleAr}</Text>
                <Text style={sharedStyles.taxInvoiceTitleEn}>{docTitleEn}</Text>
                <View style={sharedStyles.titleAccentRule} />
              </View>
            </View>
          </View>
        )}

        <View style={sharedStyles.infoRow}>
          <View style={sharedStyles.infoBlock}>
            <BiInlineLabel en="Client" ar="العميل" />
            <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(inv.client.name)}</Text>
            {inv.client.company ? (
              <Text style={sharedStyles.infoValue}>{sanitizeForPdfText(inv.client.company)}</Text>
            ) : null}
          </View>
          <View style={sharedStyles.infoBlock}>
            <BiInlineLabel en="Note details" ar="تفاصيل الإشعار" />
            <BilingualKvRow labelEn="Note #" labelAr="رقم الإشعار" value={sanitizeForPdfText(docNumber)} />
            <BilingualKvRow labelEn="Issue date" labelAr="تاريخ الإصدار" value={formatDate(note.issueDate)} />
            <BilingualKvRow
              labelEn="Original invoice"
              labelAr="الفاتورة الأصلية"
              value={sanitizeForPdfText(inv.invoiceNumber)}
            />
            {note.reason ? (
              <BilingualKvRow labelEn="Reason" labelAr="السبب" value={sanitizeForPdfText(note.reason)} />
            ) : null}
          </View>
        </View>

        <View style={tableStyles.table}>
          <View style={[tableStyles.tr, tableStyles.th]}>
            <Text style={[tableStyles.colDesc, tableStyles.thText, { width: colDescW }]}>البيان</Text>
            {isInternational ? (
              <>
                <Text style={[tableStyles.colHs, tableStyles.thText, { width: colHsW }]}>HS</Text>
                <Text style={[tableStyles.colOrigin, tableStyles.thText, { width: colOrW }]}>المنشأ</Text>
              </>
            ) : null}
            <Text style={[tableStyles.colQty, tableStyles.thText, { width: colQtyW }]}>الكمية</Text>
            <Text style={[tableStyles.colPrice, tableStyles.thText, { width: colPriceW }]}>السعر</Text>
            {hasDiscountCol ? (
              <Text style={[tableStyles.colDisc, tableStyles.thText, { width: colDiscW }]}>الخصم</Text>
            ) : null}
            <Text style={[tableStyles.colTot, tableStyles.thText, { width: colTotW }]}>الإجمالي</Text>
          </View>
          {items.map((it, idx) => (
            <View key={it.id} style={[tableStyles.tr, idx % 2 === 1 ? tableStyles.tdAlt : {}]}>
              <Text style={[tableStyles.td, { width: colDescW }]}>{sanitizeForPdfText(it.description)}</Text>
              {isInternational ? (
                <>
                  <Text style={[tableStyles.td, { width: colHsW }]}>{sanitizeForPdfText(it.hsCode || "—")}</Text>
                  <Text style={[tableStyles.td, { width: colOrW }]}>{sanitizeForPdfText(it.origin || "—")}</Text>
                </>
              ) : null}
              <Text style={[tableStyles.td, { width: colQtyW }]}>{String(it.quantity)}</Text>
              <View style={[{ width: colPriceW, padding: 5, alignItems: "flex-end" }]}>
                <PdfMoney amount={it.unitPrice} currency={cur} isSaudi={isSaudi} isBahrain={isBahrain} />
              </View>
              {hasDiscountCol ? (
                <View style={[{ width: colDiscW, padding: 5, alignItems: "flex-end" }]}>
                  {it.discount != null && it.discount !== undefined ? (
                    <PdfMoney amount={Number(it.discount)} currency={cur} isSaudi={isSaudi} isBahrain={isBahrain} />
                  ) : (
                    <Text style={tableStyles.td}>—</Text>
                  )}
                </View>
              ) : null}
              <View style={[{ width: colTotW, padding: 5, alignItems: "flex-end" }]}>
                <PdfMoney amount={it.total} currency={cur} isSaudi={isSaudi} isBahrain={isBahrain} />
              </View>
            </View>
          ))}
        </View>

        <View style={{ marginTop: 14, alignItems: "flex-end" }}>
          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 12, marginBottom: 4 }}>
            <Text style={{ fontSize: 9, color: colors.text }}>المجموع الفرعي</Text>
            <PdfMoney amount={note.subtotal} currency={cur} isSaudi={isSaudi} isBahrain={isBahrain} />
          </View>
          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 12, marginBottom: 4 }}>
            <Text style={{ fontSize: 9, color: colors.text }}>
              الضريبة ({Number(note.taxRate).toFixed(2)}%)
            </Text>
            <PdfMoney amount={note.taxAmount} currency={cur} isSaudi={isSaudi} isBahrain={isBahrain} />
          </View>
          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 12 }}>
            <Text style={{ fontSize: 10, fontWeight: "bold", color: colors.primary }}>الإجمالي</Text>
            <PdfMoney amount={note.total} currency={cur} isSaudi={isSaudi} isBahrain={isBahrain} />
          </View>
        </View>
      </Page>
    </Document>
  );
}
