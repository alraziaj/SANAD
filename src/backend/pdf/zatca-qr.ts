import type { Invoice, InvoiceItem } from "@/generated/prisma";
import QRCode from "qrcode";

/** TLV tags — نفس ترتيب سكربت ZATCA المرجعي (scripts/zatca-qr-generator.js) */
const TLV_TAGS = {
  SELLER_NAME: 1,
  VAT_NUMBER: 2,
  TIMESTAMP: 3,
  INVOICE_TOTAL: 4,
  VAT_AMOUNT: 5,
  INVOICE_NUMBER: 6,
} as const;

const DEFAULT_SELLER_AR = "مؤسسة التميز لاين";
const DEFAULT_VAT_NUMBER = "312001104400003";

/** طابع زمني بمنطقة الرياض (+03:00) بصيغة ISO 8601 كما تتوقع أدوات الفحص */
export function formatZatcaTimestamp(date: Date): string {
  const s = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
    .format(date)
    .replace(" ", "T");
  return `${s}+03:00`;
}

function buildZatcaTlvBase64(input: {
  sellerName: string;
  vatNumber: string;
  timestamp: string;
  invoiceTotal: string;
  vatAmount: string;
  invoiceNumber: string;
}): string {
  const entries: { tag: number; value: string }[] = [
    { tag: TLV_TAGS.SELLER_NAME, value: input.sellerName },
    { tag: TLV_TAGS.VAT_NUMBER, value: input.vatNumber },
    { tag: TLV_TAGS.TIMESTAMP, value: input.timestamp },
    { tag: TLV_TAGS.INVOICE_TOTAL, value: input.invoiceTotal },
    { tag: TLV_TAGS.VAT_AMOUNT, value: input.vatAmount },
    { tag: TLV_TAGS.INVOICE_NUMBER, value: input.invoiceNumber },
  ];

  const parts: Buffer[] = [];
  for (const { tag, value } of entries) {
    const valueBuf = Buffer.from(value, "utf8");
    if (valueBuf.length > 255) {
      throw new Error(`ZATCA TLV: field length > 255 bytes (tag ${tag})`);
    }
    parts.push(Buffer.from([tag, valueBuf.length]), valueBuf);
  }
  return Buffer.concat(parts).toString("base64");
}

type InvoiceForQr = Invoice & { items: InvoiceItem[] };

export type ZatcaQrDocumentInput = {
  currency: string;
  issueDate: Date | string;
  total: number;
  taxAmount: number;
  documentNumber: string;
};

/**
 * QR موحّد لأي مستند SAR (فاتورة، إشعار دائن، إشعار مدين…) بنفس تنسيق TLV المستخدم للفواتير.
 */
export async function generateZatcaQrDataUri(input: ZatcaQrDocumentInput): Promise<string | null> {
  if ((input.currency ?? "").toUpperCase() !== "SAR") {
    return null;
  }

  const total = Number(input.total);
  if (!Number.isFinite(total) || total <= 0) {
    return null;
  }

  try {
    const vatDigits = DEFAULT_VAT_NUMBER.replace(/\D/g, "");
    if (vatDigits.length !== 15) {
      return null;
    }

    const tlvBase64 = buildZatcaTlvBase64({
      sellerName: DEFAULT_SELLER_AR,
      vatNumber: vatDigits,
      timestamp: formatZatcaTimestamp(new Date(input.issueDate)),
      invoiceTotal: total.toFixed(2),
      vatAmount: Math.max(0, Number(input.taxAmount)).toFixed(2),
      invoiceNumber: input.documentNumber,
    });

    return await QRCode.toDataURL(tlvBase64, {
      errorCorrectionLevel: "M",
      type: "image/png",
      width: 168,
      margin: 1,
      color: { dark: "#000000", light: "#FFFFFF" },
    });
  } catch {
    return null;
  }
}

/**
 * يولّد صورة QR (data URL) لمطابقة تنسيق TLV البسيط لهيئة الزكاة والضريبة (مرحلة التكامل).
 * المحتوى: اسم البائع، الرقم الضريبي، الطابع الزمني، إجمالي الفاتورة، مبلغ الضريبة، رقم الفاتورة.
 */
export async function generateZatcaInvoiceQrDataUri(invoice: InvoiceForQr): Promise<string | null> {
  return generateZatcaQrDataUri({
    currency: invoice.currency ?? "SAR",
    issueDate: invoice.issueDate,
    total: Number(invoice.total),
    taxAmount: Number(invoice.taxAmount),
    documentNumber: invoice.invoiceNumber,
  });
}
