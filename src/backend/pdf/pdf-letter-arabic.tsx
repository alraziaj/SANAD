import React from "react";
import { Text, View } from "@react-pdf/renderer";

const ORDERED_LIST_RE = /^(\s*)(\d+)([.)])(\s*)(.+)$/;
const PARENS_SPLIT_RE = /(\([^)]*\))/g;

/** react-pdf bidi needs explicit direction — textAlign:right alone is not RTL. */
const RTL_TEXT = { textAlign: "right" as const, direction: "rtl" as const };
const LTR_TEXT = { textAlign: "left" as const, direction: "ltr" as const };
const RTL_CENTER_TEXT = { textAlign: "center" as const, direction: "rtl" as const };

function ArabicBodyText({ text, style }: { text: string; style: object }) {
  const parts = text.split(PARENS_SPLIT_RE).filter((p) => p.length > 0);

  if (parts.length <= 1) {
    return <Text style={[style as never, RTL_TEXT]}>{text || " "}</Text>;
  }

  return (
    <View
      style={{
        flexDirection: "row-reverse",
        flexWrap: "wrap",
        width: "100%",
        direction: "rtl",
        alignItems: "baseline",
      }}
    >
      {parts.map((part, i) => (
        <Text
          key={i}
          style={[style as never, part.startsWith("(") ? LTR_TEXT : RTL_TEXT]}
        >
          {part}
        </Text>
      ))}
    </View>
  );
}

/** Ordered-list marker on the right; body flows RTL. */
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
          direction: "rtl",
          marginBottom: 2,
        }}
      >
        <Text style={[style as never, LTR_TEXT, { flexShrink: 0, paddingLeft: 6 }]}>
          {marker}
        </Text>
        <View style={{ flex: 1, direction: "rtl" }}>
          <ArabicBodyText text={body} style={style} />
        </View>
      </View>
    );
  }

  return <ArabicBodyText text={trimmed} style={style} />;
}

/** Keep each stored paragraph intact — do not split on ". " (that created false paragraph breaks). */
export function ArabicLetterParagraph({
  text,
  style,
  blockStyle,
}: {
  text: string;
  style: object;
  blockStyle?: object;
}) {
  const lines = text.split(/\r?\n/);

  return (
    <View style={[blockStyle as never, { direction: "rtl" }]}>
      {lines.map((line, i) => (
        <ArabicLetterLine key={i} line={line} style={style} />
      ))}
    </View>
  );
}

export function ArabicLetterSingleText({
  text,
  style,
  center,
}: {
  text: string;
  style: object;
  center?: boolean;
}) {
  if (center) {
    return <Text style={[style as never, RTL_CENTER_TEXT]}>{text}</Text>;
  }
  if (text.includes("\n")) {
    return <ArabicLetterParagraph text={text} style={style} />;
  }
  return <ArabicLetterLine line={text} style={style} />;
}
