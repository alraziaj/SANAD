import { ClientType } from "@/generated/prisma/enums";
import { z } from "zod";

/** Keys for shipment description dropdown (stored in DB). */
export const WEBSITE_ORDER_CARGO_CATEGORY_KEYS = [
  "GENERAL_MERCHANDISE",
  "ELECTRONICS",
  "FOOD_BEVERAGE",
  "PHARMACEUTICALS",
  "FURNITURE",
  "AUTOMOTIVE_PARTS",
  "TEXTILES",
  "MACHINERY",
  "CHEMICALS",
  "DOCUMENTS",
  "OTHER",
] as const;

export type WebsiteOrderCargoCategoryKey = (typeof WEBSITE_ORDER_CARGO_CATEGORY_KEYS)[number];

/** Bilingual label stored in DB inside cargoDescription for search/display. */
export const WEBSITE_ORDER_CARGO_CATEGORY_LABELS: Record<WebsiteOrderCargoCategoryKey, string> = {
  GENERAL_MERCHANDISE: "General merchandise | بضائع عامة",
  ELECTRONICS: "Electronics | إلكترونيات",
  FOOD_BEVERAGE: "Food & beverages | أغذية ومشروبات",
  PHARMACEUTICALS: "Pharmaceuticals | أدوية ومستلزمات طبية",
  FURNITURE: "Furniture | أثاث",
  AUTOMOTIVE_PARTS: "Automotive parts | قطع سيارات",
  TEXTILES: "Textiles & garments | منسوجات وملابس",
  MACHINERY: "Machinery & equipment | آلات ومعدات",
  CHEMICALS: "Chemicals (non-hazardous) | مواد كيميائية (غير خطرة)",
  DOCUMENTS: "Documents | مستندات",
  OTHER: "Other | أخرى",
};

function parseOptionalWeight(v: unknown): number | undefined {
  if (v === "" || v === undefined || v === null) return undefined;
  const n = typeof v === "string" ? parseFloat(v.replace(",", ".")) : Number(v);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return n;
}

function parseOptionalPieces(v: unknown): number | undefined {
  if (v === "" || v === undefined || v === null) return undefined;
  const n = typeof v === "string" ? parseInt(v, 10) : Math.trunc(Number(v));
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return n;
}

function parseOptionalPickupDate(v: unknown): Date | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? undefined : v;
  const d = new Date(typeof v === "string" || typeof v === "number" ? v : String(v));
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function buildCargoDescription(
  category: WebsiteOrderCargoCategoryKey,
  other: string | undefined,
): string {
  const base = WEBSITE_ORDER_CARGO_CATEGORY_LABELS[category] ?? category;
  const t = (other ?? "").trim();
  if (category === "OTHER") {
    return t.length > 0 ? `${base} — ${t}` : base;
  }
  return t.length > 0 ? `${base} — ${t}` : base;
}

export const websiteOrderRequestSchema = z
  .object({
    fullName: z.string().trim().min(1, "Name required").max(200),
    whatsapp: z.string().trim().min(1, "WhatsApp required").max(80),
    email: z.string().trim().max(200).optional().default(""),
    clientKind: z.nativeEnum(ClientType).default(ClientType.INDIVIDUAL),
    shipmentScope: z.enum(["LOCAL", "INTERNATIONAL"]),
    cargoCategory: z
      .string()
      .min(1)
      .refine(
        (s): s is WebsiteOrderCargoCategoryKey =>
          (WEBSITE_ORDER_CARGO_CATEGORY_KEYS as readonly string[]).includes(s),
        { message: "Invalid cargo category" },
      ),
    cargoOtherDetail: z.string().trim().max(2000).optional().default(""),
    weightKg: z.any().optional(),
    pieceCount: z.any().optional(),
    totalVolume: z.string().trim().max(500).optional(),
    pickupDate: z.any().optional(),
    fromCountry: z.string().trim().min(1, "Origin country required").max(200),
    fromCity: z.string().trim().min(1, "Origin / pickup location required").max(200),
    toCountry: z.string().trim().max(200).optional().default(""),
    toCity: z.string().trim().max(200).optional().default(""),
    itemOrigin: z.string().trim().max(500).optional().default(""),
    declaredPrice: z.string().trim().max(200).optional().default(""),
  })
  .superRefine((data, ctx) => {
    const e = data.email.trim();
    if (e.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) {
      ctx.addIssue({ code: "custom", message: "Invalid email", path: ["email"] });
    }
    if (data.cargoCategory === "OTHER" && data.cargoOtherDetail.trim().length < 2) {
      ctx.addIssue({
        code: "custom",
        message: "Please describe the shipment when selecting Other",
        path: ["cargoOtherDetail"],
      });
    }
    if (data.shipmentScope === "INTERNATIONAL") {
      if (!data.toCountry?.trim()) {
        ctx.addIssue({ code: "custom", message: "Destination country required", path: ["toCountry"] });
      }
      if (!data.toCity?.trim()) {
        ctx.addIssue({ code: "custom", message: "Destination city required", path: ["toCity"] });
      }
      if (!data.itemOrigin.trim()) {
        ctx.addIssue({
          code: "custom",
          message: "Item origin / industry required",
          path: ["itemOrigin"],
        });
      }
      if (!data.declaredPrice.trim()) {
        ctx.addIssue({
          code: "custom",
          message: "Declared value / price required",
          path: ["declaredPrice"],
        });
      }
    }
    if (data.shipmentScope === "LOCAL") {
      if (!data.toCity?.trim()) {
        ctx.addIssue({
          code: "custom",
          message: "Delivery location within the city required",
          path: ["toCity"],
        });
      }
    }
  })
  .transform((data) => {
    const cat = data.cargoCategory;
    const cargoDescription = buildCargoDescription(cat, data.cargoOtherDetail);
    const toCountry =
      data.shipmentScope === "LOCAL"
        ? data.fromCountry.trim()
        : (data.toCountry ?? "").trim();
    const toCity = (data.toCity ?? "").trim();
    return {
      fullName: data.fullName,
      whatsapp: data.whatsapp,
      email: data.email.trim() === "" ? undefined : data.email.trim(),
      clientKind: data.clientKind,
      shipmentScope: data.shipmentScope,
      cargoCategory: data.cargoCategory,
      cargoOtherDetail: data.cargoOtherDetail.trim() === "" ? undefined : data.cargoOtherDetail.trim(),
      cargoDescription,
      weightKg: parseOptionalWeight(data.weightKg),
      pieceCount: parseOptionalPieces(data.pieceCount),
      totalVolume: data.totalVolume?.trim() ? data.totalVolume.trim() : undefined,
      pickupDate: parseOptionalPickupDate(data.pickupDate),
      fromCountry: data.fromCountry.trim(),
      fromCity: data.fromCity.trim(),
      toCountry,
      toCity,
      itemOrigin:
        data.shipmentScope === "INTERNATIONAL" && data.itemOrigin.trim()
          ? data.itemOrigin.trim()
          : undefined,
      declaredPrice:
        data.shipmentScope === "INTERNATIONAL" && data.declaredPrice.trim()
          ? data.declaredPrice.trim()
          : undefined,
    };
  });

export type WebsiteOrderRequestInput = z.infer<typeof websiteOrderRequestSchema>;
