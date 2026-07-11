import React from "react";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatDate, sharedStyles } from "./shared-styles";
import { publicImageDataUri } from "./pdf-assets";
import { sanitizeForPdfTextSafe as sanitizeForPdfText } from "./pdf-text-sanitize";
import { PDF_FONT_FAMILY } from "./shared-styles";
import type { InternalCompanyEntity, LetterLanguage } from "@/generated/prisma/client";

export type LetterPdfData = {
  id: string;
  letterNumber: string;
  language: LetterLanguage;
  companyEntity: InternalCompanyEntity;
  addressee: string;
  title: string;
  paragraphs: string[];
  closing: string | null;
  includeSignature: boolean;
  signerName: string | null;
  signerPosition: string | null;
  createdAt: Date | string;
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

const FONT_SIZE = 12;

const letterStyles = StyleSheet.create({
  page: {
    padding: 40,
    paddingTop: 168,
    paddingBottom: 72,
    fontSize: FONT_SIZE,
    fontFamily: PDF_FONT_FAMILY,
    color: "#111827",
    lineHeight: 1.5,
  },
  body: {
    marginTop: 8,
  },
  letterNumber: {
    fontSize: 10,
    color: "#6b7280",
    textAlign: "center",
    marginBottom: 8,
  },
  title: {
    fontSize: FONT_SIZE,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 20,
  },
  addressee: {
    fontSize: FONT_SIZE,
    marginBottom: 16,
  },
  paragraphBlock: {
    marginBottom: 14,
  },
  paragraphLine: {
    fontSize: FONT_SIZE,
  },
  closingBlock: {
    marginTop: 8,
    marginBottom: 20,
  },
  signatureBlock: {
    marginTop: 24,
    marginBottom: 8,
  },
  signatureLine: {
    fontSize: FONT_SIZE,
    marginBottom: 4,
  },
  signatureRule: {
    marginTop: 28,
    borderBottomWidth: 1,
    borderBottomColor: "#9ca3af",
    width: 180,
  },
  footer: {
    position: "absolute",
    bottom: 28,
    left: 40,
    right: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  qrWrap: {
    alignItems: "flex-end",
  },
  qrImage: {
    width: 72,
    height: 72,
  },
  qrCaption: {
    fontSize: 8,
    color: "#6b7280",
    marginTop: 4,
    textAlign: "right",
  },
  dateLine: {
    fontSize: FONT_SIZE,
    color: "#4b5563",
  },
});

function textAlignForLanguage(language: LetterLanguage): "left" | "right" {
  return language === "EN" ? "left" : "right";
}

function renderMultilineText(
  raw: string | null | undefined,
  language: LetterLanguage,
  style: object,
  keyPrefix = "block",
) {
  const text = sanitizeForPdfText(raw ?? "");
  if (!text) return null;
  const align = textAlignForLanguage(language);
  const lines = text.split(/\r?\n/);
  return (
    <View key={keyPrefix} style={letterStyles.paragraphBlock}>
      {lines.map((line, i) => (
        <Text key={i} style={[style as never, { textAlign: align }]}>
          {line || " "}
        </Text>
      ))}
    </View>
  );
}

type Props = {
  letter: LetterPdfData;
  qrDataUri?: string | null;
};

export function LetterPdfTemplate({ letter, qrDataUri = null }: Props) {
  const isSaudi = letter.companyEntity === "SAUDI";
  const isBahrain = letter.companyEntity === "BAHRAIN";
  const isArabic = letter.language === "AR";
  const align = textAlignForLanguage(letter.language);

  const ksaLogoSrc = publicImageDataUri("Logo_formal_KSA.png") ?? "";
  const bhLogoSrc = publicImageDataUri("logo_formal_Bahrain.png") ?? "";

  const dateLabel = formatDate(letter.createdAt);

  return (
    <Document>
      <Page size="A4" style={letterStyles.page}>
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
                <Text style={[sharedStyles.companyName, { fontSize: 16, marginBottom: 2 }] as never}>
                  {BH_COMPANY_AR}
                </Text>
                <Text style={[sharedStyles.companyDetail, { fontSize: 8, marginBottom: 1 }] as never}>
                  {BH_COMPANY_EN}
                </Text>
                <Text style={[sharedStyles.companyDetail, { fontSize: 8, marginBottom: 1 }] as never}>
                  {BH_ADDRESS}
                </Text>
                <Text style={[sharedStyles.companyDetail, { fontSize: 8, marginBottom: 1 }] as never}>
                  {BH_PHONE}
                </Text>
                <Text style={[sharedStyles.companyDetail, { fontSize: 8, marginBottom: 1 }] as never}>
                  {SHARED_EMAIL}
                </Text>
                <Text style={[sharedStyles.companyDetail, { fontSize: 8, marginBottom: 1 }] as never}>
                  {BH_CR}
                </Text>
                <Text style={[sharedStyles.companyDetail, { fontSize: 8, marginBottom: 1 }] as never}>
                  {BH_VAT}
                </Text>
              </View>
            </View>
          </View>
        ) : null}

        <View style={letterStyles.body}>
          <Text style={letterStyles.letterNumber}>{letter.letterNumber}</Text>
          <Text style={letterStyles.title}>{sanitizeForPdfText(letter.title)}</Text>

          <Text style={[letterStyles.addressee, { textAlign: align }]}>
            {sanitizeForPdfText(letter.addressee)}
          </Text>

          {letter.paragraphs.map((paragraph, idx) =>
            renderMultilineText(paragraph, letter.language, letterStyles.paragraphLine, `p-${idx}`),
          )}

          {letter.closing ? (
            <View style={letterStyles.closingBlock}>
              {letter.closing.split(/\r?\n/).map((line, i) => (
                <Text key={i} style={[letterStyles.paragraphLine, { textAlign: align }]}>
                  {sanitizeForPdfText(line) || " "}
                </Text>
              ))}
            </View>
          ) : null}

          {letter.includeSignature ? (
            <View style={letterStyles.signatureBlock}>
              {letter.signerName ? (
                <Text style={[letterStyles.signatureLine, { textAlign: align }]}>
                  {sanitizeForPdfText(letter.signerName)}
                </Text>
              ) : null}
              {letter.signerPosition ? (
                <Text style={[letterStyles.signatureLine, { textAlign: align }]}>
                  {sanitizeForPdfText(letter.signerPosition)}
                </Text>
              ) : null}
              <View
                style={[
                  letterStyles.signatureRule,
                  { alignSelf: isArabic ? "flex-end" : "flex-start" },
                ]}
              />
            </View>
          ) : null}
        </View>

        <View style={letterStyles.footer} fixed>
          <Text style={[letterStyles.dateLine, { textAlign: align }]}>{dateLabel}</Text>
          {qrDataUri ? (
            <View style={letterStyles.qrWrap}>
              {/* eslint-disable-next-line jsx-a11y/alt-text */}
              <Image src={qrDataUri} style={letterStyles.qrImage} />
              <Text style={letterStyles.qrCaption}>
                {isArabic ? "تحقق من الخطاب" : "Verify letter"}
              </Text>
            </View>
          ) : null}
        </View>
      </Page>
    </Document>
  );
}
