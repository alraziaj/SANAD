import { NoSuchKey } from "@aws-sdk/client-s3";
import { NextRequest, NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";
import { prisma } from "@/backend/prisma";
import { requireSession } from "@/backend/auth-utils";
import {
  localOrderImageRootResolved,
  readWebsiteOrderImage,
  resolveLocalOrderImagePathForRead,
  websiteOrderImagesUseS3,
} from "@/backend/website-order-requests/order-images-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function mimeForKey(key: string): string {
  const lower = key.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

type Params = { params: Promise<{ orderId: string }> };

export async function GET(request: NextRequest, context: Params) {
  try {
    await requireSession(request.headers);
    const { orderId } = await context.params;
    const key = request.nextUrl.searchParams.get("key")?.trim();
    if (!orderId || !key) {
      return NextResponse.json({ error: "معرّف غير صالح." }, { status: 400 });
    }

    const order = await prisma.websiteOrderRequest.findUnique({
      where: { id: orderId },
      select: { imageStorageKeys: true },
    });
    if (!order) {
      return NextResponse.json({ error: "غير موجود." }, { status: 404 });
    }
    if (!order.imageStorageKeys.includes(key)) {
      return NextResponse.json({ error: "غير مصرّح." }, { status: 404 });
    }
    if (!key.startsWith(`${orderId}/`)) {
      return NextResponse.json({ error: "مسار غير صالح." }, { status: 400 });
    }
    if (key.includes("..") || key.includes("\\")) {
      return NextResponse.json({ error: "مسار غير صالح." }, { status: 400 });
    }

    let data: Buffer;
    if (websiteOrderImagesUseS3()) {
      try {
        data = await readWebsiteOrderImage(key);
      } catch (e) {
        if (e instanceof NoSuchKey) {
          return NextResponse.json({ error: "غير موجود." }, { status: 404 });
        }
        throw e;
      }
    } else {
      const fullPath = resolveLocalOrderImagePathForRead(key);
      const root = localOrderImageRootResolved();
      if (!fullPath.startsWith(root + path.sep) && fullPath !== root) {
        return NextResponse.json({ error: "مسار غير صالح." }, { status: 400 });
      }
      data = await readFile(fullPath);
    }
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": mimeForKey(key),
        "Content-Length": String(data.length),
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (e) {
    if (e instanceof Error && e.message === "Unauthorized") {
      return NextResponse.json({ error: "غير مصرّح." }, { status: 401 });
    }
    console.error("[website-order image GET]", e);
    return NextResponse.json({ error: "تعذر قراءة الصورة." }, { status: 500 });
  }
}
