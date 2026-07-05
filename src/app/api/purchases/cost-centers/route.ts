import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function formatClientLabel(name: string, company: string | null | undefined): string {
  const c = company?.trim();
  return c ? `${name} (${c})` : name;
}

export async function GET(request: NextRequest) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);
    const generalClient = await prisma.client.findFirst({
      where: { name: "عميل عام" },
      select: { id: true },
    });
    const generalClientId = generalClient?.id ?? "";
    const clients = await prisma.client.findMany({
      where: { userId: ownerId },
      select: { id: true, name: true, company: true },
      orderBy: { name: "asc" },
      take: 500,
    });

    const costCenters = clients
      .filter((c) => c.id !== generalClientId)
      .map((c) => ({
        id: c.id,
        label: formatClientLabel(c.name, c.company),
      }));

    return NextResponse.json({
      generalClientId,
      generalLabels: {
        ALL: "مدفوعات لـ(التميز — مركز التكلفة العام)",
        SAUDI: "مدفوعات لـ(مؤسسة التميز لاين)",
        BAHRAIN: "مدفوعات لـ(التميز للتجارة العامة والخدمات اللوجستية)",
      },
      costCenters,
    });
  } catch (e) {
    if (e instanceof Error && e.message === "Unauthorized") {
      return NextResponse.json({ error: "غير مصرّح." }, { status: 401 });
    }
    console.error("[purchases cost-centers]", e);
    return NextResponse.json({ error: "تعذر تحميل مراكز التكلفة." }, { status: 500 });
  }
}
