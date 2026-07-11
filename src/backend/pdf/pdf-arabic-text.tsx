import React from "react";
import { Text, View } from "@react-pdf/renderer";
import { sanitizeForPdfTextSafe } from "./pdf-text-sanitize";

const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"] as const;

const LIST_LINE_RE = /^(\s*)(\d+)([.)])(\s*)(.+)$/;
const LTR_RUN_RE = /\([^)]*\)|[A-Za-z0-9@.+\-_/|:]+/g;

function toArabicIndicDigits(num: string): string {
  return num.replace(/\d/g, (d) => ARABIC_DIGITS[parseInt(d, 10)] ?? d);
}

type Segment = { text: string; ltr: boolean };

/** Split a line into Arabic and LTR islands — each island is its own <Text> (no bidi control chars). */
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

function ArabicMixedLine({ line, style }: { line: string; style: object }) {
  const segments = parseLineSegments(line);
  if (segments.length === 1 && !segments[0].ltr) {
    return (
      <Text style={[style as never, { textAlign: "right" }]}>{segments[0].text || " "}</Text>
    );
  }
  return (
    <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", width: "100%", alignItems: "baseline" }}>
      {segments.map((seg, i) => (
        <Text
          key={i}
          style={[style as never, { textAlign: seg.ltr ? "left" : "right" }]}
        >
          {seg.text}
        </Text>
      ))}
    </View>
  );
}

/** Sanitize only — never inject Unicode bidi controls (they render as garbage glyphs in Tajawal). */
export function prepareArabicPdfLine(raw: string): string {
  return sanitizeForPdfTextSafe(raw) || " ";
}

type LineStyle = object;

/** Render one Arabic line; list markers use a separate column so digits stay ordered. */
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
