import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { InvoiceStatus } from "@/generated/prisma/enums";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseDateParam(v: string | null): Date | null {
  const s = (v ?? "").trim();
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function GET(request: NextRequest) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);
    const sp = request.nextUrl.searchParams;
    const clientId = (sp.get("clientId") ?? "").trim();
    const currency = (sp.get("currency") ?? "").trim().toUpperCase();
    const from = parseDateParam(sp.get("from"));
    const to = parseDateParam(sp.get("to"));
    const status = (sp.get("status") ?? "all").trim();
    const docTypeRaw = (sp.get("docType") ?? "all").trim().toUpperCase();
    const docType = ["STANDARD", "STORAGE", "SHIPPING"].includes(docTypeRaw) ? docTypeRaw : "all";

    if (!from || !to) {
      return NextResponse.json({ error: "اختر الفترة (من / إلى)." }, { status: 400 });
    }
    if (from > to) {
      return NextResponse.json({ error: "تاريخ (إلى) يجب أن يكون بعد (من)." }, { status: 400 });
    }

    const start = new Date(from);
    start.setHours(0, 0, 0, 0);
    const end = new Date(to);
    end.setHours(23, 59, 59, 999);

    const statusFilter =
      status === "paid"
        ? { status: InvoiceStatus.PAID }
        : { status: { not: InvoiceStatus.CANCELLED } };

    const invoices = await prisma.invoice.findMany({
      where: {
        userId: ownerId,
        deletedAt: null,
        issueDate: { gte: start, lte: end },
        ...(clientId ? { clientId } : {}),
        ...(currency ? { currency } : {}),
        ...(docType !== "all" ? { docType } : {}),
        ...statusFilter,
      },
      include: {
        client: true,
      },
      orderBy: { issueDate: "asc" },
      take: 200,
    });

    if (invoices.length === 0) {
      return NextResponse.json({ count: 0, invoiceIds: [], invoiceNumbers: [], clientName: "", clientEmail: "", clientPhone: "", clientWhatsapp: "", total: 0, currencies: [] });
    }

    const client = invoices[0]?.client;
    const currencies = [...new Set(invoices.map((inv) => inv.currency ?? "").filter(Boolean))].map((c) => String(c).toUpperCase());
    const total = invoices.reduce((sum, inv) => sum + (typeof inv.total === "number" ? inv.total : Number(inv.total ?? 0)), 0);

    return NextResponse.json({
      count: invoices.length,
      invoiceIds: invoices.map((inv) => inv.id),
      invoiceNumbers: invoices.map((inv) => inv.invoiceNumber),
      clientName: client?.name ?? "",
      clientEmail: client?.email ?? "",
      clientPhone: ((client as { whatsapp?: string | null } & typeof client)?.whatsapp?.trim() || client?.phone) ?? "",
      clientWhatsapp: ((client as { whatsapp?: string | null } & typeof client)?.whatsapp?.trim() || client?.phone) ?? "",
      total,
      currencies,
    });
  } catch (e) {
    if (e instanceof Error && e.message === "Unauthorized") {
      return NextResponse.json({ error: "غير مصرّح." }, { status: 401 });
    }
    console.error("[account-statement search]", e);
    return NextResponse.json({ error: "تعذر البحث." }, { status: 500 });
  }
}
