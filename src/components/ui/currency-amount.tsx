"use client";

import Image from "next/image";
import { formatCurrency, formatCurrencyNumber } from "@/frontend/format";

type Props = {
  amount: number;
  currency: string;
  className?: string;
  iconClassName?: string;
};

export function CurrencyAmount({ amount, currency, className, iconClassName }: Props) {
  const code = (currency ?? "").toUpperCase();
  if (code === "SAR") {
    return (
      <span className={`inline-flex items-baseline gap-1 tabular-nums ${className ?? ""}`}>
        <Image
          src="/Saudi_Riyal_Symbol.svg"
          alt="SAR"
          width={14}
          height={14}
          className={`inline-block h-3.5 w-3.5 translate-y-[1px] object-contain ${iconClassName ?? ""}`}
        />
        <span className="font-english">{formatCurrencyNumber(amount, "SAR")}</span>
      </span>
    );
  }

  return <span className={`tabular-nums font-english ${className ?? ""}`}>{formatCurrency(amount, currency)}</span>;
}

