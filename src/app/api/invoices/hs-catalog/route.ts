import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Entry = { description: string; hsCode: string };

export async function GET(request: NextRequest) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);

    // Pull a large enough sample to cover historical usage.
    const rows = await prisma.invoiceItem.findMany({
      where: {
        hsCode: { not: "" },
        invoice: { userId: ownerId, deletedAt: null },
      },
      select: { description: true, hsCode: true },
      orderBy: { invoice: { issueDate: "desc" } },
      take: 5000,
    });

    const seen = new Set<string>();
    const out: Entry[] = [];
    for (const r of rows) {
      const desc = String(r.description ?? "").trim();
      const hs = String(r.hsCode ?? "").trim();
      if (!desc || !hs) continue;
      const key = `${desc.toLowerCase()}|||${hs}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ description: desc, hsCode: hs });
    }

    return NextResponse.json({ success: true, data: out });
  } catch (e) {
    if (e instanceof Error && e.message === "Unauthorized") {
      return NextResponse.json({ success: false, error: "غير مصرّح." }, { status: 401 });
    }
    console.error("[hs-catalog]", e);
    return NextResponse.json({ success: false, error: "تعذر تحميل قائمة HS Code." }, { status: 500 });
  }
}

