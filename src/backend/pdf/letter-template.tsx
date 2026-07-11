import React from "react";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { colors, formatDate, PDF_FONT_FAMILY } from "./shared-styles";
import { publicImageDataUri } from "./pdf-assets";
import { sanitizeForPdfTextSafe as sanitizeForPdfText } from "./pdf-text-sanitize";
import {
  ArabicLetterLine,
  ArabicLetterParagraph,
  gluePeriodsAfterArabic,
} from "./pdf-letter-arabic";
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
    paddingTop: 108,
    paddingBottom: 56,
    fontSize: FONT_SIZE,
    fontFamily: PDF_FONT_FAMILY,
    color: "#111827",
    lineHeight: 1.5,
  },
  header: {
    position: "absolute",
    top: 32,
    left: 40,
    right: 40,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  headerCompanyCol: {
    width: "40%",
    paddingRight: 8,
  },
  headerCompanyNameAr: {
    fontSize: 11,
    fontWeight: "bold",
    color: colors.primary,
    marginBottom: 1,
    lineHeight: 1.2,
  },
  headerCompanyNameEn: {
    fontSize: 8,
    color: colors.textLight,
    marginBottom: 2,
    lineHeight: 1.15,
  },
  headerMetaLine: {
    fontSize: 7.5,
    color: colors.textLight,
    marginBottom: 0.5,
    lineHeight: 1.15,
  },
  headerLogoCol: {
    width: "32%",
    alignItems: "center",
    paddingTop: 2,
  },
  logo: {
    width: 132,
    height: 42,
    objectFit: "contain",
  },
  headerQrCol: {
    width: 80,
    alignItems: "center",
  },
  qrStack: {
    width: 64,
    alignItems: "center",
  },
  qrImage: {
    width: 64,
    height: 64,
  },
  qrLetterNumber: {
    fontSize: 7.5,
    color: colors.textLight,
    marginTop: 3,
    textAlign: "center",
  },
  body: {
    marginTop: 4,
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
    marginTop: 16,
    marginBottom: 4,
    width: 200,
  },
  signatureLine: {
    fontSize: FONT_SIZE,
    marginBottom: 0,
    lineHeight: 1.35,
  },
  signatureRule: {
    marginTop: 4,
    borderBottomWidth: 1,
    borderBottomColor: "#9ca3af",
    width: "100%",
  },
  contactFooter: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
  },
  contactFooterAccent: {
    height: 3,
    backgroundColor: colors.accent,
  },
  contactFooterBody: {
    backgroundColor: colors.primary,
    paddingVertical: 7,
    paddingHorizontal: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  contactFooterPhone: {
    fontSize: 8,
    color: colors.white,
    textAlign: "left",
    width: "30%",
    lineHeight: 1.2,
  },
  contactFooterAddress: {
    fontSize: 8,
    color: colors.white,
    textAlign: "center",
    width: "40%",
    lineHeight: 1.2,
  },
  contactFooterEmail: {
    fontSize: 8,
    color: colors.white,
    textAlign: "right",
    width: "30%",
    lineHeight: 1.2,
  },
});

function textAlignForLanguage(language: LetterLanguage): "left" | "right" {
  return language === "EN" ? "left" : "right";
}

/** Arabic signatures sit left; English signatures sit right. */
function signatureAlignForLanguage(language: LetterLanguage): "left" | "right" {
  return language === "EN" ? "right" : "left";
}

function formatSignerLabel(name: string | null, position: string | null): string | null {
  const n = sanitizeForPdfText(name ?? "").trim();
  const p = sanitizeForPdfText(position ?? "").trim();
  if (n && p) return `${n}-${p}`;
  if (n) return n;
  if (p) return p;
  return null;
}

function renderMultilineText(
  raw: string | null | undefined,
  language: LetterLanguage,
  style: object,
  keyPrefix = "block",
) {
  const text = sanitizeForPdfText(raw ?? "");
  if (!text) return null;
  if (language === "AR") {
    return (
      <ArabicLetterParagraph
        text={text}
        style={style}
        blockStyle={letterStyles.paragraphBlock}
      />
    );
  }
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

function renderPdfText(
  raw: string | null | undefined,
  language: LetterLanguage,
  style: object,
  alignOverride?: "left" | "right" | "center",
) {
  const text = sanitizeForPdfText(raw ?? "");
  if (!text) return null;
  const align = alignOverride ?? textAlignForLanguage(language);
  if (language === "AR") {
    if (align === "center") {
      return (
        <Text style={[style as never, { textAlign: "center" }]}>
          {gluePeriodsAfterArabic(text)}
        </Text>
      );
    }
    if (text.includes("\n")) {
      return <ArabicLetterParagraph text={text} style={style} />;
    }
    return <ArabicLetterLine line={text} style={style} />;
  }
  return <Text style={[style as never, { textAlign: align }]}>{text}</Text>;
}

function LetterHeader({
  companyNameAr,
  companyNameEn,
  cr,
  vat,
  dateLabel,
  logoSrc,
  qrDataUri,
  letterNumber,
}: {
  companyNameAr: string;
  companyNameEn: string;
  cr: string;
  vat: string;
  dateLabel: string;
  logoSrc: string;
  qrDataUri?: string | null;
  letterNumber: string;
}) {
  return (
    <View style={letterStyles.header} fixed>
      <View style={letterStyles.headerRow}>
        <View style={letterStyles.headerCompanyCol}>
          <Text style={letterStyles.headerCompanyNameAr}>{companyNameAr}</Text>
          <Text style={letterStyles.headerCompanyNameEn}>{companyNameEn}</Text>
          <Text style={letterStyles.headerMetaLine}>{cr}</Text>
          <Text style={letterStyles.headerMetaLine}>{vat}</Text>
          <Text style={letterStyles.headerMetaLine}>{dateLabel}</Text>
        </View>
        <View style={letterStyles.headerLogoCol}>
          {logoSrc ? (
            // eslint-disable-next-line jsx-a11y/alt-text
            <Image src={logoSrc} style={letterStyles.logo} />
          ) : null}
        </View>
        <View style={letterStyles.headerQrCol}>
          <View style={letterStyles.qrStack}>
            {qrDataUri ? (
              // eslint-disable-next-line jsx-a11y/alt-text
              <Image src={qrDataUri} style={letterStyles.qrImage} />
            ) : null}
            <Text style={letterStyles.qrLetterNumber}>{letterNumber}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

function LetterContactFooter({
  address,
  phone,
  email,
}: {
  address: string;
  phone: string;
  email: string;
}) {
  return (
    <View style={letterStyles.contactFooter} fixed>
      <View style={letterStyles.contactFooterAccent} />
      <View style={letterStyles.contactFooterBody}>
        <Text style={letterStyles.contactFooterPhone}>{phone}</Text>
        <Text style={letterStyles.contactFooterAddress}>{address}</Text>
        <Text style={letterStyles.contactFooterEmail}>{email}</Text>
      </View>
    </View>
  );
}

type Props = {
  letter: LetterPdfData;
  qrDataUri?: string | null;
};

export function LetterPdfTemplate({ letter, qrDataUri = null }: Props) {
  const isSaudi = letter.companyEntity === "SAUDI";
  const isArabic = letter.language === "AR";
  const align = textAlignForLanguage(letter.language);

  const ksaLogoSrc = publicImageDataUri("Logo_formal_KSA.png") ?? "";
  const bhLogoSrc = publicImageDataUri("logo_formal_Bahrain.png") ?? "";

  const companyNameAr = isSaudi ? KSA_COMPANY_AR : BH_COMPANY_AR;
  const companyNameEn = isSaudi ? KSA_COMPANY_EN : BH_COMPANY_EN;
  const cr = isSaudi ? KSA_CR : BH_CR;
  const vat = isSaudi ? KSA_VAT : BH_VAT;
  const address = isSaudi ? KSA_ADDRESS : BH_ADDRESS;
  const phone = isSaudi ? KSA_PHONE : BH_PHONE;
  const logoSrc = isSaudi ? ksaLogoSrc : bhLogoSrc;

  const dateLabel = formatDate(letter.createdAt);
  const signerLabel = formatSignerLabel(letter.signerName, letter.signerPosition);
  const signatureAlign = signatureAlignForLanguage(letter.language);

  return (
    <Document>
      <Page size="A4" style={letterStyles.page}>
        <LetterHeader
          companyNameAr={companyNameAr}
          companyNameEn={companyNameEn}
          cr={cr}
          vat={vat}
          dateLabel={dateLabel}
          logoSrc={logoSrc}
          qrDataUri={qrDataUri}
          letterNumber={letter.letterNumber}
        />

        <View style={letterStyles.body}>
          {renderPdfText(letter.title, letter.language, letterStyles.title, "center")}

          {renderPdfText(letter.addressee, letter.language, letterStyles.addressee, align)}

          {letter.paragraphs.map((paragraph, idx) =>
            renderMultilineText(paragraph, letter.language, letterStyles.paragraphLine, `p-${idx}`),
          )}

          {letter.closing ? (
            isArabic ? (
              <ArabicLetterParagraph
                text={letter.closing}
                style={letterStyles.paragraphLine}
                blockStyle={letterStyles.closingBlock}
              />
            ) : (
              <View style={letterStyles.closingBlock}>
                {letter.closing.split(/\r?\n/).map((line, i) => (
                  <Text key={i} style={[letterStyles.paragraphLine, { textAlign: align }]}>
                    {sanitizeForPdfText(line) || " "}
                  </Text>
                ))}
              </View>
            )
          ) : null}

          {letter.includeSignature ? (
            <View
              style={[
                letterStyles.signatureBlock,
                { alignSelf: isArabic ? "flex-start" : "flex-end" },
              ]}
            >
              {signerLabel
                ? renderPdfText(signerLabel, letter.language, letterStyles.signatureLine, signatureAlign)
                : null}
              <View style={letterStyles.signatureRule} />
            </View>
          ) : null}
        </View>

        <LetterContactFooter address={address} phone={phone} email={SHARED_EMAIL} />
      </Page>
    </Document>
  );
}
