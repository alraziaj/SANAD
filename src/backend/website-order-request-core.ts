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
        <div style="margin-bottom:18px;border:1px solid #dfdfdf;border-radius:6px;overflow:hidden">
          <a href="${dataUrl}" style="display:block;text-decoration:none">
            <img src="${dataUrl}" alt="Image ${i + 1}" width="100%" style="display:block;max-height:420px;object-fit:contain;background:#f7f9fb" />
            <div style="background:#0058ab;text-align:center;padding:9px 0;border-top:2px solid #fbd914">
              <span style="color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:bold;letter-spacing:0.3px">&#128247; صورة ${i + 1} — اضغط للعرض / Click to Open</span>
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
          <td style="padding:4px 28px 24px;background:#ffffff">
            <p style="font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;margin:0 0 14px 0;color:#003f7a;border-bottom:1px solid #dfdfdf;padding-bottom:8px">
              &#128247; صور الطلب / Inspection Images
            </p>
            ${imageHtmlBlocks.join("")}
          </td>
        </tr>`
      : "";

  const headerCell = `padding:10px 14px;color:#ffffff;font-size:13px;font-weight:bold;font-family:Arial,Helvetica,sans-serif;text-align:right`;
  const labelCellA = `padding:11px 14px;color:#3a5878;font-size:13px;font-family:Arial,Helvetica,sans-serif;width:42%;vertical-align:top;background:#ffffff;border-bottom:1px solid #ececec`;
  const valueCellA = `padding:11px 14px;color:#1a2a3a;font-size:13px;font-family:Arial,Helvetica,sans-serif;vertical-align:top;background:#ffffff;border-bottom:1px solid #ececec`;
  const labelCellB = `padding:11px 14px;color:#3a5878;font-size:13px;font-family:Arial,Helvetica,sans-serif;width:42%;vertical-align:top;background:#f7f9fb;border-bottom:1px solid #ececec`;
  const valueCellB = `padding:11px 14px;color:#1a2a3a;font-size:13px;font-family:Arial,Helvetica,sans-serif;vertical-align:top;background:#f7f9fb;border-bottom:1px solid #ececec`;

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
</head>
<body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,Helvetica,sans-serif">

  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"
         style="background:#f5f5f5;padding:32px 16px">
    <tr>
      <td align="center">

        <!-- Card -->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0"
               style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;
                      border:1px solid #dfdfdf;
                      box-shadow:0 4px 20px rgba(0,63,122,0.10)">

          <!-- Yellow top stripe -->
          <tr>
            <td style="background:#fbd914;height:7px;font-size:0;line-height:0">&nbsp;</td>
          </tr>

          <!-- Logo section -->
          <tr>
            <td style="background:#ffffff;padding:22px 28px 18px;text-align:center;
                       border-bottom:1px solid #dfdfdf">
              <img src="https://tamayozline.com/al-tamayoz-logo.png"
                   alt="Al Tamayoz Line Est."
                   width="110"
                   style="display:inline-block;max-width:110px;height:auto" />
              <p style="margin:8px 0 0;font-size:17px;font-weight:bold;
                         color:#0058ab;letter-spacing:0.3px">
                مؤسسة التميز لاين
              </p>
              <p style="margin:2px 0 0;font-size:12px;color:#555555;letter-spacing:0.4px">
                Al Tamayoz Line Est.
              </p>
            </td>
          </tr>

          <!-- Blue heading band -->
          <tr>
            <td style="background:#0058ab;padding:16px 28px;text-align:center">
              <p style="margin:0;font-size:16px;font-weight:bold;color:#ffffff">
                طلب شحن جديد
              </p>
              <p style="margin:5px 0 0;font-size:12px;color:rgba(255,255,255,0.78)">
                New Shipment Request
              </p>
            </td>
          </tr>

          <!-- Yellow micro-stripe -->
          <tr>
            <td style="background:#fbd914;height:3px;font-size:0;line-height:0">&nbsp;</td>
          </tr>

          <!-- Details -->
          <tr>
            <td style="padding:24px 28px 18px;background:#ffffff">
              <p style="font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;margin:0 0 12px 0;color:#003f7a">
                &#128203; تفاصيل الطلب / Request Details
              </p>
              <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #dfdfdf;border-radius:6px;overflow:hidden">
                <tr style="background:#0058ab">
                  <th style="${headerCell};width:42%">البيان</th>
                  <th style="${headerCell}">التفاصيل</th>
                </tr>
                <tr>
                  <td style="${labelCellA}">&#128100; الاسم / Name</td>
                  <td style="${valueCellA}"><strong style="color:#003f7a">${e(data.fullName)}</strong></td>
                </tr>
                <tr>
                  <td style="${labelCellB}">&#128241; واتساب / WhatsApp</td>
                  <td style="${valueCellB}">${e(data.whatsapp)}</td>
                </tr>
                ${data.email ? `
                <tr>
                  <td style="${labelCellA}">&#128140; البريد / Email</td>
                  <td style="${valueCellA}">${e(data.email)}</td>
                </tr>
                <tr>
                  <td style="${labelCellB}">&#128205; من / From</td>
                  <td style="${valueCellB}">${e(data.fromCity)}, ${e(data.fromCountry)}</td>
                </tr>
                <tr>
                  <td style="${labelCellA}">&#127987; إلى / To</td>
                  <td style="${valueCellA}">${e(data.toCity)}, ${e(data.toCountry)}</td>
                </tr>
                <tr>
                  <td style="${labelCellB}">&#128230; نوع الشحن / Scope</td>
                  <td style="${valueCellB}">${e(data.shipmentScope)}</td>
                </tr>
                <tr>
                  <td style="${labelCellA}">&#128218; فئة البضاعة / Cargo</td>
                  <td style="${valueCellA}">${e(data.cargoCategory)}</td>
                </tr>
                <tr>
                  <td style="${labelCellB}">&#128221; الوصف / Description</td>
                  <td style="${valueCellB};white-space:pre-wrap">${e(data.cargoDescription)}</td>
                </tr>` : `
                <tr>
                  <td style="${labelCellA}">&#128205; من / From</td>
                  <td style="${valueCellA}">${e(data.fromCity)}, ${e(data.fromCountry)}</td>
                </tr>
                <tr>
                  <td style="${labelCellB}">&#127987; إلى / To</td>
                  <td style="${valueCellB}">${e(data.toCity)}, ${e(data.toCountry)}</td>
                </tr>
                <tr>
                  <td style="${labelCellA}">&#128230; نوع الشحن / Scope</td>
                  <td style="${valueCellA}">${e(data.shipmentScope)}</td>
                </tr>
                <tr>
                  <td style="${labelCellB}">&#128218; فئة البضاعة / Cargo</td>
                  <td style="${valueCellB}">${e(data.cargoCategory)}</td>
                </tr>
                <tr>
                  <td style="${labelCellA}">&#128221; الوصف / Description</td>
                  <td style="${valueCellA};white-space:pre-wrap">${e(data.cargoDescription)}</td>
                </tr>`}
              </table>
            </td>
          </tr>

          ${imagesSection}

          <!-- Divider -->
          <tr>
            <td style="padding:0 28px">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="border-top:1px solid #dfdfdf;font-size:0;height:1px">&nbsp;</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:16px 28px 20px;text-align:center">
              <p style="margin:0;font-size:12px;color:#555555">
                مؤسسة التميز لاين &nbsp;·&nbsp; Al Tamayoz Line Est.
              </p>
              <p style="margin:5px 0 0;font-size:11px">
                <a href="https://tamayozline.com" style="color:#0058ab;text-decoration:none">tamayozline.com</a>
                &nbsp;·&nbsp;
                <a href="mailto:info@tamayozline.com" style="color:#0058ab;text-decoration:none">info@tamayozline.com</a>
              </p>
            </td>
          </tr>

          <!-- Dark blue bottom stripe -->
          <tr>
            <td style="background:#003f7a;height:5px;font-size:0;line-height:0">&nbsp;</td>
          </tr>

        </table>
        <!-- /Card -->

      </td>
    </tr>
  </table>

</body>
</html>`;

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
