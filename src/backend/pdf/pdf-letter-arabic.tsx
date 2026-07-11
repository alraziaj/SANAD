import React from "react";
import { Text, View } from "@react-pdf/renderer";

const ORDERED_LIST_RE = /^(\s*)(\d+)([.)])(\s*)(.+)$/;
const ARABIC_LETTER_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
const PARENS_SPLIT_RE = /(\([^)]*\))/g;
const NBSP = "\u00A0";

/** Keep ASCII full stops attached to Arabic words — no bidi control characters. */
export function gluePeriodsAfterArabic(text: string): string {
  return text
    .replace(new RegExp(`(${ARABIC_LETTER_RE.source})\\.`, "gu"), `$1${NBSP}.`)
    .replace(/\)\./g, `)${NBSP}.`);
}

function fixLeadingPeriodLines(lines: string[]): string[] {
  const out: string[] = [];
  for (const raw of lines) {
    const trimmed = raw.trimStart();
    if (trimmed.startsWith(".") && out.length > 0) {
      out[out.length - 1] = gluePeriodsAfterArabic(`${out[out.length - 1]}.`);
      const rest = trimmed.slice(1).trimStart();
      if (rest) out.push(rest);
    } else {
      out.push(raw);
    }
  }
  return out;
}

function splitSentences(line: string): string[] {
  const trimmed = line.trim();
  if (!trimmed || ORDERED_LIST_RE.test(trimmed)) return [line];

  if (!line.includes(". ")) return [line];

  const parts: string[] = [];
  let start = 0;
  for (let i = 0; i < line.length - 1; i++) {
    if (line[i] === "." && line[i + 1] === " ") {
      parts.push(line.slice(start, i + 1));
      start = i + 2;
      i++;
    }
  }
  const tail = line.slice(start);
  if (tail) parts.push(tail);
  return parts.length ? parts : [line];
}

function ArabicBodyText({ text, style }: { text: string; style: object }) {
  const prepared = gluePeriodsAfterArabic(text);
  const parts = prepared.split(PARENS_SPLIT_RE).filter((p) => p.length > 0);

  if (parts.length <= 1) {
    return <Text style={[style as never, { textAlign: "right" }]}>{prepared || " "}</Text>;
  }

  return (
    <View
      style={{
        flexDirection: "row-reverse",
        flexWrap: "wrap",
        width: "100%",
        alignItems: "baseline",
      }}
    >
      {parts.map((part, i) => (
        <Text
          key={i}
          style={[style as never, { textAlign: part.startsWith("(") ? "left" : "right" }]}
        >
          {part}
        </Text>
      ))}
    </View>
  );
}

/** One visual line — ordered-list marker pinned to the right (RTL). */
export function ArabicLetterLine({ line, style }: { line: string; style: object }) {
  const trimmed = line.trim();
  if (!trimmed) return <Text style={style as never}> </Text>;

  const list = trimmed.match(ORDERED_LIST_RE);
  if (list) {
    const [, , num, punct, sp, body] = list;
    const marker = `${num}${punct}${sp}`;
    return (
      <View
        style={{
          flexDirection: "row-reverse",
          alignItems: "flex-start",
          width: "100%",
          marginBottom: 2,
        }}
      >
        <Text style={[style as never, { flexShrink: 0, textAlign: "right", paddingLeft: 6 }]}>
          {marker}
        </Text>
        <View style={{ flex: 1 }}>
          <ArabicBodyText text={body} style={style} />
        </View>
      </View>
    );
  }

  return <ArabicBodyText text={trimmed} style={style} />;
}

/** Paragraph block — fixes orphan periods and keeps list numbers on the right. */
export function ArabicLetterParagraph({
  text,
  style,
  blockStyle,
}: {
  text: string;
  style: object;
  blockStyle?: object;
}) {
  const lines = fixLeadingPeriodLines(text.split(/\r?\n/));
  const blocks: string[] = [];
  for (const line of lines) {
    blocks.push(...splitSentences(line));
  }

  return (
    <View style={blockStyle as never}>
      {blocks.map((block, i) => (
        <ArabicLetterLine key={i} line={block} style={style} />
      ))}
    </View>
  );
}
