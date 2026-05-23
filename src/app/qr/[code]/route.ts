import { NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ code: string }> },
) {
  const { code } = await ctx.params;
  const trimmed = (code ?? "").trim();
  if (!trimmed) {
    return new NextResponse("QR code not found", { status: 404 });
  }

  const row = await prisma.qrLink.findUnique({
    where: { code: trimmed },
    select: { id: true, destinationUrl: true },
  });

  if (!row) {
    return new NextResponse("QR code not found", { status: 404 });
  }

  // Fire-and-forget scan count bump — never block the redirect on it.
  void prisma.qrLink
    .update({ where: { id: row.id }, data: { scanCount: { increment: 1 } } })
    .catch(() => {});

  return NextResponse.redirect(row.destinationUrl, { status: 302 });
}
