import { prisma } from "@/backend/prisma";
import { websiteOrderRequestSchema } from "@/frontend/validations/website-order-request";
import type { PrismaClient } from "@/generated/prisma";
import { Resend } from "resend";
import {
  buildShipmentEmailHtml,
  type ShipmentNotificationData,
} from "@/backend/email/shipment-email-template";

const NOTIFICATION_EMAILS = ["info@tamayozline.com", "tamayozline26@gmail.com"];

export type NotificationData = ShipmentNotificationData;

export async function sendNewRequestNotification(data: NotificationData) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM ?? "Tamayoz Website <onboarding@resend.dev>";
  if (!apiKey) return;

  const resend = new Resend(apiKey);
  const html = buildShipmentEmailHtml(data);

  try {
    await resend.emails.send({
      from,
      to: NOTIFICATION_EMAILS,
      subject: `📦 طلب جديد من ${data.fullName} — ${data.fromCity} ← ${data.toCity}`,
      html,
    });
  } catch (err) {
    console.error("[website-order] failed to send notification email", err);
  }
}

const STALE_CLIENT_MSG =
  "عميل قاعدة البيانات قديم. نفّذ: npx prisma generate ثم احذف .next وأعد تشغيل السيرفر.";

function websiteOrderRequestDb(client: PrismaClient) {
  const m = client as unknown as {
    websiteOrderRequest?: {
      create: (args: { data: Record<string, unknown> }) => Promise<unknown>;
      findMany: (args: unknown) => Promise<unknown[]>;
    };
  };
  return m.websiteOrderRequest;
}

export type CreatedOrderMeta = {
  id: string;
  fullName: string;
  whatsapp: string;
  email?: string;
  fromCountry: string;
  fromCity: string;
  toCountry: string;
  toCity: string;
  shipmentScope: string;
  cargoCategory: string;
  cargoDescription: string;
};

/** منطق مشترك: تحقق + إنشاء سجل (إجراء خادم أو API عام). */
export async function createWebsiteOrderRequestFromPayload(
  data: unknown,
): Promise<{ success: true; id: string; meta: CreatedOrderMeta } | { success: false; error: string }> {
  const parsed = websiteOrderRequestSchema.safeParse(data);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message ?? "بيانات غير صالحة";
    return { success: false as const, error: msg };
  }

  const p = parsed.data;
  const db = websiteOrderRequestDb(prisma);
  if (!db?.create) {
    console.error("createWebsiteOrderRequestFromPayload: websiteOrderRequest missing on Prisma client");
    return { success: false as const, error: STALE_CLIENT_MSG };
  }

  try {
    const created = (await db.create({
      data: {
        fullName: p.fullName,
        whatsapp: p.whatsapp,
        email: p.email ?? null,
        clientKind: p.clientKind,
        shipmentScope: p.shipmentScope,
        requestType: p.requestType,
        cargoCategory: p.cargoCategory,
        cargoOtherDetail: p.cargoOtherDetail ?? null,
        cargoDescription: p.cargoDescription,
        weightKg: p.weightKg ?? null,
        pieceCount: p.pieceCount ?? null,
        totalVolume: p.totalVolume ?? null,
        pickupDate: p.pickupDate ?? null,
        imageStorageKeys: [],
        fromCountry: p.fromCountry,
        fromCity: p.fromCity,
        toCountry: p.toCountry,
        toCity: p.toCity,
        shippingClientRole: p.shippingClientRole ?? null,
        senderPhone: p.senderPhone ?? null,
        receiverName: p.receiverName ?? null,
        receiverPhone: p.receiverPhone ?? null,
        storageFrom: p.storageFrom ?? null,
        storageTo: p.storageTo ?? null,
        itemOrigin: p.itemOrigin ?? null,
        declaredPrice: p.declaredPrice ?? null,
      },
    })) as { id: string };

    return {
      success: true as const,
      id: created.id,
      meta: {
        id: created.id,
        fullName: p.fullName,
        whatsapp: p.whatsapp,
        email: p.email,
        fromCountry: p.fromCountry,
        fromCity: p.fromCity,
        toCountry: p.toCountry,
        toCity: p.toCity,
        shipmentScope: p.shipmentScope,
        cargoCategory: p.cargoCategory,
        cargoDescription: p.cargoDescription,
      },
    };
  } catch (e) {
    console.error("createWebsiteOrderRequestFromPayload", e);
    const code = e && typeof e === "object" && "code" in e ? String((e as { code: string }).code) : "";
    if (code === "P2021" || code === "P2003") {
      return {
        success: false as const,
        error: "جدول الطلبات غير موجود في قاعدة البيانات. نفّذ: npx prisma db push أو migrate.",
      };
    }
    return { success: false as const, error: "تعذر إرسال الطلب. حاول لاحقاً." };
  }
}
