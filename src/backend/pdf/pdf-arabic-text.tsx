import React from "react";
import { Text, View } from "@react-pdf/renderer";
import { sanitizeForPdfTextSafe } from "./pdf-text-sanitize";

const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"] as const;
const ARABIC_LETTER_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
const ORPHAN_PUNCT_ONLY_RE = /^[.!?،؛:]+$/;

const LIST_LINE_RE = /^(\s*)(\d+)([.)])(\s*)(.+)$/;
/** LTR islands only — must start with a letter/digit (never a lone period). */
const LTR_RUN_RE = /\([^)]*\)|\+?[A-Za-z0-9][A-Za-z0-9@+\-_/|:]*/g;

/** Invisible tie so @react-pdf/textkit keeps punctuation on the same wrapped line. */
const WJ = "\u2060";

function toArabicIndicDigits(num: string): string {
  return num.replace(/\d/g, (d) => ARABIC_DIGITS[parseInt(d, 10)] ?? d);
}

/**
 * Keep sentence-ending punctuation glued to the preceding Arabic word during line wrap.
 * Word joiner (U+2060) is invisible in Tajawal — unlike RLI/RLM which rendered as garbage.
 */
export function glueArabicTrailingPunctuation(text: string): string {
  return text.replace(
    new RegExp(`(${ARABIC_LETTER_RE.source})([.!?،؛:])(\\s*)$`, "u"),
    `$1${WJ}$2$3`,
  );
}

type Segment = { text: string; ltr: boolean };

function parseLineSegments(line: string): Segment[] {
  const segments: Segment[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  LTR_RUN_RE.lastIndex = 0;
  while ((match = LTR_RUN_RE.exec(line)) !== null) {
    if (match.index > last) {
      segments.push({ text: line.slice(last, match.index), ltr: false });
    }
    segments.push({ text: match[0], ltr: true });
    last = match.index + match[0].length;
  }
  if (last < line.length) {
    segments.push({ text: line.slice(last), ltr: false });
  }
  if (segments.length === 0) {
    segments.push({ text: line, ltr: false });
  }
  return segments;
}

/** Merge punctuation-only LTR shards back into the preceding Arabic segment. */
function normalizeSegments(segments: Segment[]): Segment[] {
  const out: Segment[] = [];
  for (const seg of segments) {
    if (seg.ltr && ORPHAN_PUNCT_ONLY_RE.test(seg.text) && out.length > 0 && !out[out.length - 1].ltr) {
      out[out.length - 1].text += seg.text;
      continue;
    }
    out.push({ ...seg });
  }
  return out;
}

function hasMeaningfulLtr(segments: Segment[]): boolean {
  return segments.some((s) => s.ltr && !ORPHAN_PUNCT_ONLY_RE.test(s.text));
}

function ArabicMixedLine({ line, style }: { line: string; style: object }) {
  const segments = normalizeSegments(parseLineSegments(line));

  if (!hasMeaningfulLtr(segments)) {
    const plain = glueArabicTrailingPunctuation(segments.map((s) => s.text).join(""));
    return (
      <Text style={[style as never, { textAlign: "right" }]}>{plain || " "}</Text>
    );
  }

  return (
    <View style={{ flexDirection: "row-reverse", flexWrap: "nowrap", width: "100%", alignItems: "baseline" }}>
      {segments.map((seg, i) => (
        <Text
          key={i}
          style={[style as never, { textAlign: seg.ltr ? "left" : "right" }]}
        >
          {seg.ltr ? seg.text : glueArabicTrailingPunctuation(seg.text)}
        </Text>
      ))}
    </View>
  );
}

export function prepareArabicPdfLine(raw: string): string {
  return glueArabicTrailingPunctuation(sanitizeForPdfTextSafe(raw)) || " ";
}

type LineStyle = object;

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
          {marker}
        </Text>
        <View style={{ flex: 1 }}>
          <ArabicMixedLine line={rest} style={style} />
        </View>
      </View>
    );
  }

  return <ArabicMixedLine line={sanitized} style={style} />;
}
