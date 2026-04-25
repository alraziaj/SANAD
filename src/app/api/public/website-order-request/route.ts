import { createWebsiteOrderRequestFromPayload, sendNewRequestNotification } from "@/backend/website-order-request-core";
import {
  saveWebsiteOrderImage,
  websiteOrderImagesMustUseS3,
} from "@/backend/website-order-requests/order-images-storage";
import { prisma } from "@/backend/prisma";
import { revalidatePath } from "next/cache";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";

const MAX_ORDER_IMAGES = 6;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED_IMAGE = new Set(["image/jpeg", "image/png", "image/webp"]);

function extForMime(mime: string): string {
  switch (mime) {
    case "image/jpeg":
      return ".jpg";
    case "image/png":
      return ".png";
    case "image/webp":
      return ".webp";
    default:
      return "";
  }
}

async function saveOrderImages(orderId: string, files: File[]): Promise<string[]> {
  const keys: string[] = [];
  for (const file of files) {
    if (!file || typeof file !== "object" || !("arrayBuffer" in file)) continue;
    if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) continue;
    const mime = (file.type || "").trim().toLowerCase();
    if (!ALLOWED_IMAGE.has(mime)) continue;
    const ext = extForMime(mime);
    if (!ext) continue;
    const id = randomUUID();
    const storageKey = `${orderId}/${id}${ext}`;
    const buf = Buffer.from(await file.arrayBuffer());
    await saveWebsiteOrderImage(storageKey, buf, mime);
    keys.push(storageKey);
  }
  return keys;
}

export async function POST(req: Request) {
  const ct = req.headers.get("content-type") || "";

  if (ct.includes("multipart/form-data")) {
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return NextResponse.json({ success: false, error: "طلب غير صالح" }, { status: 400 });
    }

    const rawPayload = form.get("payload");
    if (typeof rawPayload !== "string") {
      return NextResponse.json({ success: false, error: "بيانات مفقودة" }, { status: 400 });
    }

    let body: unknown;
    try {
      body = JSON.parse(rawPayload) as unknown;
    } catch {
      return NextResponse.json({ success: false, error: "بيانات غير صالحة" }, { status: 400 });
    }

    const imageEntries = form.getAll("images");
    const files = imageEntries.filter((x): x is File => x instanceof File && x.size > 0);
    if (files.length > MAX_ORDER_IMAGES) {
      return NextResponse.json(
        { success: false, error: `يمكن رفع ${MAX_ORDER_IMAGES} صور كحد أقصى.` },
        { status: 400 },
      );
    }

    if (files.length > 0 && websiteOrderImagesMustUseS3()) {
      return NextResponse.json(
        {
          success: false,
          error:
            "تعذر حفظ الصور: لم يُضبط تخزين S3 على الخادم. أضف AWS_S3_BUCKET و AWS_REGION و AWS_ACCESS_KEY_ID و AWS_SECRET_ACCESS_KEY في إعدادات الاستضافة.",
        },
        { status: 503 },
      );
    }

    const r = await createWebsiteOrderRequestFromPayload(body);
    if (!r.success) {
      return NextResponse.json({ success: false, error: r.error }, { status: 400 });
    }

    const orderId = r.id;
    let savedKeys: string[] = [];
    try {
      savedKeys = await saveOrderImages(orderId, files);
      if (savedKeys.length > 0) {
        await prisma.websiteOrderRequest.update({
          where: { id: orderId },
          data: { imageStorageKeys: savedKeys },
        });
      }
    } catch (e) {
      console.error("website-order-request images", e);
      try {
        await prisma.websiteOrderRequest.delete({ where: { id: orderId } });
      } catch {
        /* ignore */
      }
      return NextResponse.json({ success: false, error: "تعذر حفظ الصور." }, { status: 500 });
    }

    void sendNewRequestNotification({ ...r.meta, imageStorageKeys: savedKeys });
    revalidatePath("/dashboard/orders");
    return NextResponse.json({ success: true, id: orderId });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "طلب غير صالح" }, { status: 400 });
  }

  const r = await createWebsiteOrderRequestFromPayload(body);
  if (!r.success) {
    return NextResponse.json({ success: false, error: r.error }, { status: 400 });
  }
  void sendNewRequestNotification({ ...r.meta, imageStorageKeys: [] });
  revalidatePath("/dashboard/orders");
  return NextResponse.json({ success: true, id: r.id });
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
