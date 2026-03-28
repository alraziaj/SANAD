import { ClientType } from "@/generated/prisma/enums";
import { z } from "zod";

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

/**
 * متوافق مع Zod 4: بدون `z.preprocess` على حقول اختيارية (كان يسبب فشل التحقق مع القيم الفارغة).
 */
export const websiteOrderRequestSchema = z
  .object({
    fullName: z.string().trim().min(1, "الاسم مطلوب").max(200),
    whatsapp: z.string().trim().min(1, "رقم الواتساب مطلوب").max(80),
    email: z.string().trim().max(200).optional().default(""),
    clientKind: z.nativeEnum(ClientType),
    cargoDescription: z.string().trim().min(1, "صف الشحنة").max(4000),
    weightKg: z.any().optional(),
    pieceCount: z.any().optional(),
    totalVolume: z.string().trim().max(500).optional(),
    pickupDate: z.coerce.date(),
    fromCountry: z.string().trim().min(1, "اختر دولة الاستلام").max(200),
    fromCity: z.string().trim().min(1, "أدخل مدينة الاستلام").max(200),
    toCountry: z.string().trim().min(1, "اختر دولة التسليم").max(200),
    toCity: z.string().trim().min(1, "أدخل مدينة التسليم").max(200),
  })
  .superRefine((data, ctx) => {
    const e = data.email.trim();
    if (e.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) {
      ctx.addIssue({ code: "custom", message: "البريد غير صالح", path: ["email"] });
    }
  })
  .transform((data) => ({
    fullName: data.fullName,
    whatsapp: data.whatsapp,
    email: data.email.trim() === "" ? undefined : data.email.trim(),
    clientKind: data.clientKind,
    cargoDescription: data.cargoDescription,
    weightKg: parseOptionalWeight(data.weightKg),
    pieceCount: parseOptionalPieces(data.pieceCount),
    totalVolume: data.totalVolume?.trim() ? data.totalVolume.trim() : undefined,
    pickupDate: data.pickupDate,
    fromCountry: data.fromCountry,
    fromCity: data.fromCity,
    toCountry: data.toCountry,
    toCity: data.toCity,
  }));

export type WebsiteOrderRequestInput = z.infer<typeof websiteOrderRequestSchema>;
