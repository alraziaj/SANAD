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
  lines: Array<{
    description: string;
    hsCode: string;
    origin: string;
    quantity: string;
    unitPrice: string;
  }>;
};
