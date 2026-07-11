import React from "react";
import { Text, View } from "@react-pdf/renderer";
import { sanitizeForPdfTextSafe } from "./pdf-text-sanitize";

const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"] as const;
const ARABIC_LETTER_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

const LIST_LINE_RE = /^(\s*)(\d+)([.)])(\s*)(.+)$/;

function toArabicIndicDigits(num: string): string {
  return num.replace(/\d/g, (d) => ARABIC_DIGITS[parseInt(d, 10)] ?? d);
}

/**
 * Western full stops after Arabic text confuse @react-pdf/textkit bidi and wrap alone on the wrong side.
 * Arabic full stop (۔) stays attached at the visual end of RTL lines.
 */
function normalizeArabicPunctuation(text: string): string {
  return text.replace(
    new RegExp(`(${ARABIC_LETTER_RE.source}|\\))\\.`, "gu"),
    "$1۔",
  );
}

export function prepareArabicPdfLine(raw: string): string {
  return normalizeArabicPunctuation(sanitizeForPdfTextSafe(raw)) || " ";
}

type LineStyle = object;

/** One <Text> per line — splitting mixed LTR/Arabic into flex rows caused overlap in PDF. */
export function ArabicPdfTextLine({ line, style }: { line: string; style: LineStyle }) {
  const sanitized = sanitizeForPdfTextSafe(line);
  if (!sanitized.trim()) {
    return <Text style={style as never}> </Text>;
  }

  const listMatch = sanitized.match(LIST_LINE_RE);
  if (listMatch) {
    const [, , num, dot, sp2, rest] = listMatch;
    const marker = `${toArabicIndicDigits(num)}${dot}${sp2}`;
    return (
      <View
        style={{
          flexDirection: "row-reverse",
          alignItems: "flex-start",
          width: "100%",
        }}
      >
        <Text style={[style as never, { flexShrink: 0, textAlign: "right", paddingLeft: 4 }]}>
          {marker}
        </Text>
        <Text style={[style as never, { flex: 1, textAlign: "right" }]}>
          {prepareArabicPdfLine(rest)}
        </Text>
      </View>
    );
  }

  return (
    <Text style={[style as never, { textAlign: "right" }]}>
      {prepareArabicPdfLine(sanitized)}
    </Text>
  );
}
