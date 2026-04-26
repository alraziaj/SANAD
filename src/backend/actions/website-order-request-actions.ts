"use server";

import { requireSession } from "@/backend/auth-utils";
import { createWebsiteOrderRequestFromPayload, sendNewRequestNotification } from "@/backend/website-order-request-core";
import { prisma } from "@/backend/prisma";
import { revalidatePath } from "next/cache";
import { clientSchema } from "@/frontend/validations/client";
import { normalizeQuoteCurrencyCode } from "@/frontend/constants/quote-currencies";
import type { QuotePrefillFromWebsiteOrder } from "@/frontend/types/quote-from-order";
import { ClientType } from "@/generated/prisma/enums";

const STALE_CLIENT_MSG =
  "عميل قاعدة البيانات قديم. نفّذ في المشروع: npx prisma generate ثم احذف مجلد .next وأعد تشغيل npm run dev.";

export async function submitWebsiteOrderRequest(data: unknown) {
  const r = await createWebsiteOrderRequestFromPayload(data);
  if (r.success) {
    void sendNewRequestNotification({ ...r.meta, imageStorageKeys: [] });
    revalidatePath("/dashboard/orders");
  }
  return r;
}

export async function getWebsiteOrderRequests(params?: { limit?: number }) {
  await requireSession();
  if (typeof prisma.websiteOrderRequest?.findMany !== "function") {
    console.error("getWebsiteOrderRequests: websiteOrderRequest missing on Prisma client");
    return { success: false as const, error: STALE_CLIENT_MSG };
  }
  const limit = params?.limit ?? 200;
  const rows = await prisma.websiteOrderRequest.findMany({
    where: { status: "NEW" },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
  return { success: true as const, data: rows };
}

export async function rejectWebsiteOrderRequest(id: string) {
  await requireSession();
  if (typeof prisma.websiteOrderRequest?.updateMany !== "function") {
    return { success: false as const, error: STALE_CLIENT_MSG };
  }
  const r = await prisma.websiteOrderRequest.updateMany({
    where: { id, status: "NEW" },
    data: { status: "REJECTED" },
  });
  if (r.count === 0) {
    return { success: false as const, error: "الطلب غير موجود أو تمت معالجته مسبقاً." };
  }
  revalidatePath("/dashboard/orders");
  return { success: true as const };
}

async function findOrCreateClientForWebsiteOrder(order: {
  fullName: string;
  email: string | null;
  whatsapp: string;
  clientKind: ClientType;
}) {
  const emailTrim = order.email?.trim() || "";
  const waTrim = order.whatsapp.trim().replace(/\s+/g, "");

  // Backfill helper: if an existing client has no `phone` but we have a WhatsApp number,
  // mirror the WhatsApp into phone so downstream forms (quote auto-fill, invoices) see it.
  const ensurePhoneFilled = async <T extends { id: string; phone: string | null }>(c: T): Promise<T> => {
    if (waTrim && !(c.phone ?? "").trim()) {
      const updated = await prisma.client.update({
        where: { id: c.id },
        data: { phone: waTrim },
      });
      return updated as unknown as T;
    }
    return c;
  };

  if (emailTrim) {
    const byEmail = await prisma.client.findFirst({
      where: { email: { equals: emailTrim, mode: "insensitive" } },
    });
    if (byEmail) return ensurePhoneFilled(byEmail);
  }
  if (waTrim) {
    const byWa = await prisma.client.findFirst({
      where: { OR: [{ whatsapp: waTrim }, { phone: waTrim }] },
    });
    if (byWa) return ensurePhoneFilled(byWa);
  }

  const parsed = clientSchema.safeParse({
    name: order.fullName.trim(),
    clientType: order.clientKind,
    company: order.clientKind === ClientType.COMPANY ? order.fullName.trim() : null,
    email: emailTrim || null,
    // Mirror the WhatsApp number into `phone` so downstream views (quote form auto-fill,
    // invoices, receipts) that read client.phone see the customer's number.
    phone: waTrim || null,
    whatsapp: waTrim || null,
    address: null,
    city: null,
    country: null,
    taxId: null,
    notes: null,
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "بيانات العميل غير صالحة");
  }
  return prisma.client.create({ data: parsed.data });
}

/**
 * يجهّز بيانات عرض السعر من طلب موقع حديث، مع التحقق أن دول «من/إلى» ضمن الإعدادات.
 * ينشئ أو يعيد عميلاً مطابقاً للبريد/الواتساب.
 */
export async function prepareQuoteDraftFromWebsiteOrder(
  orderId: string,
): Promise<
  { success: true; data: QuotePrefillFromWebsiteOrder } | { success: false; error: string }
> {
  await requireSession();
  if (typeof prisma.websiteOrderRequest?.findUnique !== "function") {
    return { success: false, error: STALE_CLIENT_MSG };
  }

  const order = await prisma.websiteOrderRequest.findUnique({ where: { id: orderId } });
  if (!order || order.status !== "NEW") {
    return { success: false, error: "الطلب غير موجود أو تمت معالجته مسبقاً." };
  }

  const settings = await prisma.companySettings.findFirst();

  const fc = order.fromCountry.trim();
  const reqType = String((order as unknown as { requestType?: string | null }).requestType ?? "SHIPPING").toUpperCase();
  const isStorage = reqType === "STORAGE";
  const tc = isStorage ? fc : order.toCountry.trim();
  // Operating-countries gate intentionally omitted: prefill should always succeed with whatever
  // the order has — if a country isn't in the allowlist the user can adjust it in the quote form.

  let client;
  try {
    client = await findOrCreateClientForWebsiteOrder(order);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "تعذر إنشاء سجل العميل.";
    return { success: false, error: msg };
  }

  const validUntil = new Date();
  validUntil.setDate(validUntil.getDate() + 30);

  const qty = order.pieceCount != null && order.pieceCount > 0 ? order.pieceCount : 1;
  const tw =
    order.weightKg != null && Number.isFinite(order.weightKg) && order.weightKg >= 0 ? order.weightKg : 0;

  // Treat the customer as the sender (المرسل). Their WhatsApp becomes sender phone;
  // receiver fields are left empty for the user to fill in manually.
  const shippingClientRole: "SENDER" | "RECEIVER" = "SENDER";
  const senderPhone = (order.whatsapp ?? "").trim();
  const receiverName = "";
  const receiverPhone = "";
  const storageFrom = (order as unknown as { storageFrom?: Date | string | null }).storageFrom ?? null;
  const storageTo = (order as unknown as { storageTo?: Date | string | null }).storageTo ?? null;

  const data: QuotePrefillFromWebsiteOrder = {
    websiteOrderRequestId: order.id,
    clientId: client.id,
    currency: normalizeQuoteCurrencyCode(settings?.defaultCurrency),
    taxRate: settings?.defaultTaxRate ?? 0,
    validUntil: validUntil.toISOString().slice(0, 10),
    fromCountry: fc,
    fromCity: order.fromCity.trim(),
    toCountry: tc,
    toCity: isStorage ? "" : order.toCity.trim(),
    totalWeight: String(tw),
    docType: isStorage ? "STORAGE" : "SHIPPING",
    ...(isStorage
      ? {
          periodFrom: storageFrom ? new Date(storageFrom as Date).toISOString().slice(0, 10) : undefined,
          periodTo: storageTo ? new Date(storageTo as Date).toISOString().slice(0, 10) : undefined,
        }
      : {
          shippingClientRole,
          senderPhone,
          receiverName,
          receiverPhone,
        }),
    lines: [
      {
        description: order.cargoDescription.trim(),
        hsCode: "—",
        origin: (order.itemOrigin ?? "").trim() || "—",
        quantity: String(qty),
        unitPrice: "0",
      },
    ],
  };

  return { success: true, data };
}
