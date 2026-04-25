import { prisma } from "@/backend/prisma";
import { websiteOrderRequestSchema } from "@/frontend/validations/website-order-request";
import type { PrismaClient } from "@/generated/prisma";
import { Resend } from "resend";
import { readWebsiteOrderImage } from "@/backend/website-order-requests/order-images-storage";

const NOTIFICATION_EMAILS = ["info@tamayozline.com", "tamayozline26@gmail.com"];

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function mimeForKey(key: string): string {
  const lower = key.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

export type NotificationData = {
  id: string;
  fullName: string;
  whatsapp: string;
  email?: string | null;
  fromCountry: string;
  fromCity: string;
  toCountry: string;
  toCity: string;
  cargoCategory: string;
  cargoDescription: string;
  shipmentScope: string;
  imageStorageKeys?: string[];
};

export async function sendNewRequestNotification(data: NotificationData) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM ?? "Tamayoz Website <onboarding@resend.dev>";
  if (!apiKey) return;

  const resend = new Resend(apiKey);
  const e = escapeHtml;
  const keys = data.imageStorageKeys ?? [];

  // Build inline image blocks using base64 data URLs so images are clickable
  const imageHtmlBlocks: string[] = [];

  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    try {
      const buffer = await readWebsiteOrderImage(key);
      const mime = mimeForKey(key);
      const b64 = buffer.toString("base64");
      const dataUrl = `data:${mime};base64,${b64}`;
      imageHtmlBlocks.push(`
        <div style="margin-bottom:20px;border:2px solid #0f3a5f;border-radius:10px;overflow:hidden">
          <a href="${dataUrl}" style="display:block;text-decoration:none">
            <img src="${dataUrl}" alt="Image ${i + 1}" width="100%" style="display:block;max-height:420px;object-fit:contain;background:#f4f7fa" />
            <div style="background:#0f3a5f;text-align:center;padding:10px 0">
              <span style="color:#fff;font-family:'Segoe UI',Tahoma,Verdana,sans-serif;font-size:13px;font-weight:600;letter-spacing:0.4px">&#128247; صورة ${i + 1} — اضغط للعرض / Click to Open</span>
            </div>
          </a>
        </div>
      `);
    } catch (err) {
      console.error(`[website-order] could not read image ${key}`, err);
    }
  }

  const imagesSection =
    imageHtmlBlocks.length > 0
      ? `
        <tr>
          <td style="padding:0 28px 28px;background:linear-gradient(160deg,#dce8f5 0%,#eaf1fb 40%,#f0f5fc 100%)">
            <p style="font-family:'Segoe UI',Tahoma,Verdana,sans-serif;font-size:15px;font-weight:700;margin:0 0 16px 0;color:#0f3a5f;border-bottom:2px solid #e8eef4;padding-bottom:10px">
              &#128247; صور الطلب / Inspection Images
            </p>
            ${imageHtmlBlocks.join("")}
          </td>
        </tr>`
      : "";

  const rowStyle = `border-bottom:1px solid rgba(15,58,95,0.12)`;
  const labelStyle = `padding:12px 14px;color:#3a5878;font-size:14px;font-family:'Segoe UI',Tahoma,Verdana,sans-serif;width:42%;vertical-align:top;background:rgba(255,255,255,0.55)`;
  const valueStyle = `padding:12px 14px;color:#1a2a3a;font-size:14px;font-family:'Segoe UI',Tahoma,Verdana,sans-serif;vertical-align:top;background:rgba(255,255,255,0.82)`;

  const html = `
    <!DOCTYPE html>
    <html lang="ar" dir="rtl">
    <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
    <body style="margin:0;padding:0;background:#eef2f7">
    <table width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f7;padding:32px 0">
      <tr><td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;border-radius:14px;overflow:hidden;box-shadow:0 6px 32px rgba(15,58,95,0.18);border:3px solid #0f3a5f">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#0f3a5f 0%,#1a5a8f 100%);padding:32px 28px;text-align:center">
              <p style="margin:0 0 6px 0;color:rgba(255,255,255,0.75);font-family:'Segoe UI',Tahoma,Verdana,sans-serif;font-size:13px;letter-spacing:1px;text-transform:uppercase">تمايز لاين</p>
              <h1 style="margin:0;color:#ffffff;font-family:'Segoe UI',Tahoma,Georgia,sans-serif;font-size:22px;font-weight:700;letter-spacing:0.3px">&#128666; طلب شحن جديد</h1>
              <p style="margin:6px 0 0 0;color:rgba(255,255,255,0.75);font-family:'Segoe UI',Tahoma,Verdana,sans-serif;font-size:13px">New Shipment Request</p>
            </td>
          </tr>

          <!-- Details -->
          <tr>
            <td style="padding:28px 28px 24px;background:linear-gradient(160deg,#dce8f5 0%,#eaf1fb 40%,#f0f5fc 100%)">
              <p style="font-family:'Segoe UI',Tahoma,Verdana,sans-serif;font-size:15px;font-weight:700;margin:0 0 16px 0;color:#0f3a5f;border-bottom:2px solid rgba(15,58,95,0.2);padding-bottom:10px">
                &#128203; تفاصيل الطلب / Request Details
              </p>
              <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border-spacing:0;border:1px solid rgba(15,58,95,0.18);border-radius:10px;overflow:hidden;box-shadow:0 2px 12px rgba(15,58,95,0.08)">
                <tr style="${rowStyle}">
                  <td style="${labelStyle}">&#128100; الاسم / Name</td>
                  <td style="${valueStyle}"><strong style="color:#0f3a5f">${e(data.fullName)}</strong></td>
                </tr>
                <tr style="${rowStyle}">
                  <td style="${labelStyle}">&#128241; واتساب / WhatsApp</td>
                  <td style="${valueStyle}">${e(data.whatsapp)}</td>
                </tr>
                ${data.email ? `
                <tr style="${rowStyle}">
                  <td style="${labelStyle}">&#128140; البريد / Email</td>
                  <td style="${valueStyle}">${e(data.email)}</td>
                </tr>` : ""}
                <tr style="${rowStyle}">
                  <td style="${labelStyle}">&#128205; من / From</td>
                  <td style="${valueStyle}">${e(data.fromCity)}, ${e(data.fromCountry)}</td>
                </tr>
                <tr style="${rowStyle}">
                  <td style="${labelStyle}">&#127987; إلى / To</td>
                  <td style="${valueStyle}">${e(data.toCity)}, ${e(data.toCountry)}</td>
                </tr>
                <tr style="${rowStyle}">
                  <td style="${labelStyle}">&#128230; نوع الشحن / Scope</td>
                  <td style="${valueStyle}">${e(data.shipmentScope)}</td>
                </tr>
                <tr style="${rowStyle}">
                  <td style="${labelStyle}">&#128218; فئة البضاعة / Cargo</td>
                  <td style="${valueStyle}">${e(data.cargoCategory)}</td>
                </tr>
                <tr>
                  <td style="${labelStyle}">&#128221; الوصف / Description</td>
                  <td style="${valueStyle};white-space:pre-wrap">${e(data.cargoDescription)}</td>
                </tr>
              </table>
            </td>
          </tr>

          ${imagesSection}

          <!-- Footer -->
          <tr>
            <td style="padding:20px 28px;background:#0f3a5f;text-align:center">
              <p style="margin:0;color:rgba(255,255,255,0.7);font-family:'Segoe UI',Tahoma,Verdana,sans-serif;font-size:12px">
                أُرسل تلقائياً من موقع <span style="color:#fff;font-weight:600">tamayozline.com</span>
              </p>
            </td>
          </tr>

        </table>
      </td></tr>
    </table>
    </body>
    </html>
  `;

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
