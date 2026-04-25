/** بيانات مبدئية لنموذج عرض السعر عند التحويل من طلب الموقع. */
export type QuotePrefillFromWebsiteOrder = {
  websiteOrderRequestId: string;
  clientId: string;
  currency: string;
  taxRate: number;
  validUntil: string;
  fromCountry: string;
  fromCity: string;
  toCountry: string;
  toCity: string;
  totalWeight: string;
  docType: "STANDARD" | "STORAGE" | "SHIPPING";
  shippingClientRole?: "SENDER" | "RECEIVER";
  senderPhone?: string;
  receiverName?: string;
  receiverPhone?: string;
  periodFrom?: string;
  periodTo?: string;
  lines: Array<{
    description: string;
    hsCode: string;
    origin: string;
    quantity: string;
    unitPrice: string;
  }>;
};
