import { getOwnerUserId } from "@/backend/auth-utils";
import { prisma } from "@/backend/prisma";
import { deleteCompanyLogo, readCompanyLogo, saveCompanyLogo } from "@/backend/company-logos/storage";
import { NextRequest, NextResponse } from "next/server";

const ALLOWED = new Set(["image/png", "image/jpeg", "image/webp"]);

export async function GET() {
  try {
    const ownerId = await getOwnerUserId();
    const profile = await prisma.companyProfile.findUnique({
      where: { userId: ownerId },
      select: { logoStorageKey: true },
    });
    if (!profile?.logoStorageKey) {
      return new NextResponse("Not found", { status: 404 });
    }
    const buf = await readCompanyLogo(profile.logoStorageKey);
    if (!buf) return new NextResponse("Not found", { status: 404 });
    const ext = profile.logoStorageKey.split(".").pop()?.toLowerCase();
    const type =
      ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": type,
        "Cache-Control": "private, max-age=60",
      },
    });
  } catch {
    return new NextResponse("Unauthorized", { status: 401 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const ownerId = await getOwnerUserId();
    const profile = await prisma.companyProfile.findUnique({ where: { userId: ownerId } });
    if (!profile) {
      return NextResponse.json(
        { error: "لا يوجد ملف شركة. احفظ معلومات الشركة أولاً." },
        { status: 400 },
      );
    }

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "الملف مطلوب." }, { status: 400 });
    }
    if (!ALLOWED.has(file.type)) {
      return NextResponse.json({ error: "الصيغة يجب أن تكون PNG أو JPEG أو WebP." }, { status: 400 });
    }
    if (file.size > 2 * 1024 * 1024) {
      return NextResponse.json({ error: "الحد الأقصى 2 ميجابايت." }, { status: 400 });
    }

    const ext =
      file.type === "image/png" ? ".png" : file.type === "image/webp" ? ".webp" : ".jpg";
    const storageKey = `${ownerId}/logo${ext}`;
    const buf = Buffer.from(await file.arrayBuffer());

    if (profile.logoStorageKey && profile.logoStorageKey !== storageKey) {
      await deleteCompanyLogo(profile.logoStorageKey);
    }
    await saveCompanyLogo(storageKey, buf);
    await prisma.companyProfile.update({
      where: { userId: ownerId },
      data: { logoStorageKey: storageKey },
    });

    return NextResponse.json({
      success: true,
      logoUrl: `/api/company-logo?t=${Date.now()}`,
    });
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}

export async function DELETE() {
  try {
    const ownerId = await getOwnerUserId();
    const profile = await prisma.companyProfile.findUnique({ where: { userId: ownerId } });
    if (!profile?.logoStorageKey) {
      return NextResponse.json({ success: true });
    }
    await deleteCompanyLogo(profile.logoStorageKey);
    await prisma.companyProfile.update({
      where: { userId: ownerId },
      data: { logoStorageKey: null },
    });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}
