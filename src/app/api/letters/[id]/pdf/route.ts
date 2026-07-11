import { NextRequest, NextResponse } from "next/server";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { prisma } from "@/backend/prisma";
import { renderLetterPdfBuffer } from "@/backend/letters/render-letter-pdf";

function letterIdFromRequestUrl(pathname: string): string | null {
  const m = pathname.match(/\/api\/letters\/([^/]+)\/pdf\/?$/);
  const raw = m?.[1];
  if (!raw || raw === "pdf") return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

type Params = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: Params) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);

    let id = letterIdFromRequestUrl(request.nextUrl.pathname);
    if (!id) {
      const p = await context.params;
      id = typeof p?.id === "string" ? p.id.trim() : "";
    }
    if (!id) {
      return NextResponse.json({ success: false, error: "Missing letter id" }, { status: 400 });
    }

    const letter = await prisma.letter.findFirst({
      where: { id, userId: ownerId },
      select: { id: true, title: true, letterNumber: true },
    });

    if (!letter) {
      return NextResponse.json({ success: false, error: "Letter not found" }, { status: 404 });
    }

    const origin = request.nextUrl.origin;
    const buffer = await renderLetterPdfBuffer(letter.id, origin);
    if (!buffer) {
      return NextResponse.json({ success: false, error: "Letter not found" }, { status: 404 });
    }

    const filename = encodeURIComponent(letter.letterNumber || letter.title.slice(0, 80) || "letter");

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}.pdf"`,
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 },
    );
  }
}
