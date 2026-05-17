import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);

    const rows = await prisma.purchase.findMany({
      where: { userId: ownerId, deletedAt: null },
      select: { supplierName: true },
      distinct: ["supplierName"],
      orderBy: { supplierName: "asc" },
      take: 500,
    });

    const suppliers = rows
      .map((r) => String(r.supplierName ?? "").trim())
      .filter(Boolean);

    return NextResponse.json({ suppliers });
  } catch (e) {
    if (e instanceof Error && e.message === "Unauthorized") {
      return NextResponse.json({ error: "غير مصرّح." }, { status: 401 });
    }
    console.error("[purchases suppliers]", e);
    return NextResponse.json({ error: "تعذر تحميل الجهات." }, { status: 500 });
  }
}

