import React from "react";
import { Text, View } from "@react-pdf/renderer";
import { colors, sharedStyles } from "./shared-styles";

/**
 * EN | AR on one visual line — each part is its own <Text> (no mixed bidi in one string).
 * Separator: |. Table column titles stay two-row; use this for body labels only.
 */
export function BiInlineLabel({ en, ar }: { en: string; ar: string }) {
  return (
    <View
      style={{ flexDirection: "row", flexWrap: "nowrap", alignItems: "baseline", marginBottom: 5 }}
      wrap={false}
    >
      <Text style={[sharedStyles.infoLabel, { textTransform: "uppercase" }]}>{en}</Text>
      <Text style={[sharedStyles.infoLabel, { marginHorizontal: 5, fontWeight: "bold" }]}>|</Text>
      <Text style={[sharedStyles.infoLabel, { textTransform: "none" }]}>{ar}</Text>
    </View>
  );
}

export function BiInlineNotesTitle({ en, ar }: { en: string; ar: string }) {
  return (
    <View
      style={{ flexDirection: "row", flexWrap: "nowrap", alignItems: "baseline", marginBottom: 6 }}
      wrap={false}
    >
      <Text style={sharedStyles.notesTitle}>{en}</Text>
      <Text style={[sharedStyles.notesTitle, { marginHorizontal: 6, fontWeight: "bold" }]}>|</Text>
      <Text style={sharedStyles.notesTitle}>{ar}</Text>
    </View>
  );
}

export function BiInlineTotalColumn({
  en,
  ar,
  final,
  accentOverride,
}: {
  en: string;
  ar: string;
  final?: boolean;
  /** e.g. PO theme: `{ color: '#c1121f' }` merged after `totalFinal` when `final` */
  accentOverride?: object;
}) {
  const finalTone = final
    ? [
        {
          fontWeight: "bold" as const,
          fontSize: 14,
          color: colors.primary,
        },
        accentOverride,
      ].filter(Boolean)
    : [];
  const segmentStyle = [sharedStyles.totalLabelInline, ...finalTone] as never;
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "nowrap",
        alignItems: "center",
        marginRight: 8,
      }}
      wrap={false}
    >
      <Text style={segmentStyle}>{en}</Text>
      <Text style={[segmentStyle, { marginHorizontal: 2, fontWeight: "bold" }]}>|</Text>
      <Text style={segmentStyle}>{ar}</Text>
    </View>
  );
}

export function BiInlineVatLabels({ rate }: { rate: number }) {
  const segmentStyle = sharedStyles.totalLabelInline as never;
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "nowrap",
        alignItems: "center",
        marginRight: 8,
      }}
      wrap={false}
    >
      <Text style={segmentStyle}>VAT ({rate}%)</Text>
      <Text style={[segmentStyle, { marginHorizontal: 2, fontWeight: "bold" }]}>|</Text>
      <Text style={segmentStyle}>ضريبة ({rate}%)</Text>
    </View>
  );
}

export function BiInlineFooter({ en, ar }: { en: string; ar: string }) {
  return (
    <View
      style={{ flexDirection: "row", flexWrap: "nowrap", justifyContent: "flex-end", alignItems: "baseline" }}
    >
      <Text style={sharedStyles.footerRight}>{en}</Text>
      <Text style={[sharedStyles.footerRight, { marginHorizontal: 5, fontWeight: "bold" }]}>|</Text>
      <Text style={sharedStyles.footerRight}>{ar}</Text>
    </View>
  );
}

/** Label (EN | AR) left, value right — one fact, one row, value shown once. */
export function BilingualKvRow({
  labelEn,
  labelAr,
  value,
  valueStyle,
}: {
  labelEn: string;
  labelAr: string;
  value: string;
  valueStyle?: object;
}) {
  const valueStyles = valueStyle ? [sharedStyles.infoValue, valueStyle] : [sharedStyles.infoValue];
  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: 4,
      }}
      wrap={false}
    >
      <View style={{ flexDirection: "row", flexWrap: "nowrap", alignItems: "center", maxWidth: "58%" }}>
        <Text style={sharedStyles.infoLabel}>{labelEn}</Text>
        <Text style={[sharedStyles.infoLabel, { marginHorizontal: 4, fontWeight: "bold" }]}>|</Text>
        <Text style={sharedStyles.infoLabel}>{labelAr}</Text>
      </View>
      <Text style={valueStyles as never} wrap={false}>
        {value}
      </Text>
    </View>
  );
}

/** Route endpoint: "From | من: City, Country" on one row. */
export function BilingualRoutePoint({
  labelEn,
  labelAr,
  city,
  country,
}: {
  labelEn: string;
  labelAr: string;
  city: string;
  country: string;
}) {
  const loc = `${city}, ${country}`;
  return (
    <View
      style={{ flexDirection: "row", flexWrap: "nowrap", marginBottom: 3, alignItems: "flex-start" }}
      wrap={false}
    >
      <Text style={sharedStyles.infoValue}>{labelEn}</Text>
      <Text style={sharedStyles.infoValue}> | </Text>
      <Text style={sharedStyles.infoValue}>{labelAr}:</Text>
      <Text style={sharedStyles.infoValue}> {loc}</Text>
    </View>
  );
}

/** @deprecated Old API: `ar` then `en`. Prefer `BiInlineLabel` (`en` first). */
export function BiInfoLabel({ ar, en }: { ar: string; en: string }) {
  return <BiInlineLabel en={en} ar={ar} />;
}

/** @deprecated Prefer `BiInlineNotesTitle` (`en` first). */
export function BiNotesTitle({ ar, en }: { ar: string; en: string }) {
  return <BiInlineNotesTitle en={en} ar={ar} />;
}

/** @deprecated Prefer `BiInlineTotalColumn` (`en` first). */
export function BiTotalColumn({
  ar,
  en,
  final,
}: {
  ar: string;
  en: string;
  final?: boolean;
}) {
  return <BiInlineTotalColumn en={en} ar={ar} final={final} />;
}

/** @deprecated Alias of `BiInlineFooter`. */
export const BiFooterPair = BiInlineFooter;
