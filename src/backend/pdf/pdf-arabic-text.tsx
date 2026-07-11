import React from "react";
import { Text, View } from "@react-pdf/renderer";
import { sanitizeForPdfTextSafe } from "./pdf-text-sanitize";

/** Unicode bidi controls — @react-pdf/textkit has no real RTL mode. */
const RLI = "\u2067";
const PDI = "\u2069";
const RLM = "\u200F";
const LRI = "\u2066";

const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"] as const;

const LIST_LINE_RE = /^(\s*)(\d+)([.)])(\s*)(.+)$/;

function toArabicIndicDigits(num: string): string {
  return num.replace(/\d/g, (d) => ARABIC_DIGITS[parseInt(d, 10)] ?? d);
}

/** Wrap Latin/parenthetical islands so they do not flip the whole line LTR. */
function isolateLtrRuns(line: string): string {
  return line.replace(/\([^)]*\)/g, (m) => `${LRI}${m}${PDI}`);
}

/**
 * Prepare a single Arabic line for PDF textkit:
 * - RTL isolate wrapper
 * - Arabic-Indic list markers (١. instead of 1.)
 * - RLM before trailing punctuation so periods stay at sentence end
 */
export function prepareArabicPdfLine(raw: string): string {
  const line = sanitizeForPdfTextSafe(raw);
  if (!line.trim()) return line || " ";

  let body = line;
  let prefix = "";

  const listMatch = body.match(LIST_LINE_RE);
  if (listMatch) {
    const [, sp, num, dot, sp2, rest] = listMatch;
    prefix = `${sp}${toArabicIndicDigits(num)}${dot}${sp2}`;
    body = rest;
  }

  body = isolateLtrRuns(body);
  body = body.replace(/([.!?،؛:]+)(\s*)$/, `${RLM}$1$2`);

  const combined = prefix ? `${prefix}${body}` : body;
  return `${RLI}${combined}${PDI}`;
}

type LineStyle = object;

/** Render one Arabic line with list-marker layout when the line starts with 1. / 2. etc. */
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
        <Text style={[style as never, { flexShrink: 0, textAlign: "right", marginHorizontal: 2 }]}>
          {`${RLI}${marker}${PDI}`}
        </Text>
        <Text style={[style as never, { flex: 1, textAlign: "right" }]}>{prepareArabicPdfLine(rest)}</Text>
      </View>
    );
  }

  return (
    <Text style={[style as never, { textAlign: "right" }]}>{prepareArabicPdfLine(sanitized)}</Text>
  );
}
