import React from "react";
import { Text, View } from "@react-pdf/renderer";
import { colors, sharedStyles, formatCurrency, formatCurrencyNumber } from "./shared-styles";
import { RiyalIcon } from "./riyal-icon";

type Props = {
  amount: number;
  currency: string;
  isSaudi: boolean;
  isBahrain: boolean;
  textStyle?: unknown;
  iconColor?: string;
  iconSize?: number;
  /** Invoice total row uses `moneyInlineFinal` spacing */
  inlineStyle?: unknown;
};

/**
 * SAR: official symbol (same paths as `public/Saudi_Riyal_Symbol.svg` via {@link RiyalIcon}) + number only (no "ريال").
 */
export function PdfMoney({
  amount,
  currency,
  isSaudi,
  isBahrain,
  textStyle,
  iconColor,
  iconSize,
  inlineStyle,
}: Props) {
  if (isSaudi) {
    const size = iconSize ?? 10;
    const rowStyle = (inlineStyle as never) ?? (sharedStyles.moneyInline as never);
    return (
      <View style={rowStyle}>
        <RiyalIcon size={size} color={iconColor ?? colors.text} />
        <Text style={textStyle as never}>{formatCurrencyNumber(amount, "SAR")}</Text>
      </View>
    );
  }
  if (isBahrain) {
    return <Text style={textStyle as never}>{formatCurrencyNumber(amount, "BHD")}</Text>;
  }
  return <Text style={textStyle as never}>{formatCurrency(amount, currency)}</Text>;
}
