import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { renderToBuffer } from "@react-pdf/renderer";
import {
  AccountStatementPdfTemplate,
  type AccountStatementRow,
  type AccountStatementCurrencyTotal,
  type AccountStatementClient,
} from "@/backend/pdf/account-statement-template";
import { InvoiceStatus } from "@/generated/prisma/enums";
import { generateIbanQrDataUri } from "@/backend/pdf/iban-qr";
import React from "react";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseDateParam(v: string | null): Date | null {
  const s = (v ?? "").trim();
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

function safeMoney(n: unknown): number {
  if (typeof n === "number") return Number.isFinite(n) ? n : 0;
  if (typeof n === "string") {
    const x = Number(n);
    return Number.isFinite(x) ? x : 0;
  }
  if (n && typeof n === "object") {
    const any = n as { toNumber?: () => number; toString?: () => string };
    if (typeof any.toNumber === "function") {
      const x = any.toNumber();
      return Number.isFinite(x) ? x : 0;
    }
    if (typeof any.toString === "function") {
      const x = Number(any.toString());
      return Number.isFinite(x) ? x : 0;
    }
  }
  const x = Number(n);
  return Number.isFinite(x) ? x : 0;
}

function classifyStatus(total: number, paid: number): "PAID" | "PARTIAL" | "UNPAID" {
  if (paid >= total - 1e-4) return "PAID";
  if (paid > 1e-4) return "PARTIAL";
  return "UNPAID";
}

export async function GET(request: NextRequest) {
  try {
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);
    const sp = request.nextUrl.searchParams;
    const clientId = (sp.get("clientId") ?? "").trim();
    const from = parseDateParam(sp.get("from"));
    const to = parseDateParam(sp.get("to"));
    const statusParam = (sp.get("status") ?? "all").trim();
    const statusFilter: "all" | "paid" = statusParam === "paid" ? "paid" : "all";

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

    const statusWhere =
      statusFilter === "paid"
        ? { status: InvoiceStatus.PAID }
        : { status: { not: InvoiceStatus.CANCELLED } };

    const invoices = await prisma.invoice.findMany({
      where: {
        userId: ownerId,
        issueDate: { gte: start, lte: end },
        ...(clientId ? { clientId } : {}),
        ...statusWhere,
      },
      select: {
        issueDate: true,
        invoiceNumber: true,
        currency: true,
        total: true,
        amountPaid: true,
        client: {
          select: {
            name: true,
            company: true,
            address: true,
            city: true,
            country: true,
            email: true,
            phone: true,
            taxId: true,
          },
        },
      },
      orderBy: { issueDate: "asc" },
    });

    // Client model is not directly scoped by userId — read it via the invoice relation
    // (already gated by `userId: ownerId` above), or fall back via a `clientId`-only lookup
    // when the period has no invoices, but only after verifying the user owns at least one
    // invoice for that client.
    let pickedClient: AccountStatementClient | null = null;
    if (clientId) {
      if (invoices.length > 0 && invoices[0].client) {
        pickedClient = invoices[0].client;
      } else {
        const ownsClient = await prisma.invoice.findFirst({
          where: { userId: ownerId, clientId },
          select: { id: true },
        });
        if (ownsClient) {
          const c = await prisma.client.findUnique({
            where: { id: clientId },
            select: {
              name: true,
              company: true,
              address: true,
              city: true,
              country: true,
              email: true,
              phone: true,
              taxId: true,
            },
          });
          pickedClient = c;
        }
      }
    }

    const rows: AccountStatementRow[] = invoices.map((inv) => {
      const total = safeMoney(inv.total);
      const paid = safeMoney(inv.amountPaid);
      const outstanding = Math.max(0, total - paid);
      return {
        dateIso: inv.issueDate.toISOString(),
        invoiceNumber: String(inv.invoiceNumber ?? ""),
        currency: (inv.currency ?? "").toUpperCase(),
        total,
        paid,
        outstanding,
        status: classifyStatus(total, paid),
      };
    });

    const totalsMap = new Map<string, AccountStatementCurrencyTotal>();
    for (const r of rows) {
      const cur = r.currency || "—";
      const acc = totalsMap.get(cur) ?? { currency: cur, total: 0, paid: 0, outstanding: 0 };
      acc.total += r.total;
      acc.paid += r.paid;
      acc.outstanding += r.outstanding;
      totalsMap.set(cur, acc);
    }
    const totalsByCurrency = Array.from(totalsMap.values()).sort((a, b) =>
      a.currency.localeCompare(b.currency),
    );

    const ibanQrDataUri = await generateIbanQrDataUri("SA1910000005200000544410");

    const buffer = await renderToBuffer(
      React.createElement(AccountStatementPdfTemplate, {
        fromIso: start.toISOString(),
        toIso: end.toISOString(),
        client: pickedClient,
        statusFilter,
        rows,
        totalsByCurrency,
        ibanQrDataUri,
      }),
    );

    const safeName = (pickedClient?.name ?? "كشف-حساب").replace(/[^\w؀-ۿ\s-]/g, "").trim().slice(0, 40) || "كشف-حساب";
    const encodedFilename = encodeURIComponent(`${safeName}_كشف-حساب.pdf`);

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="account-statement.pdf"; filename*=UTF-8''${encodedFilename}`,
      },
    });
  } catch (e) {
    if (e instanceof Error && e.message === "Unauthorized") {
      return NextResponse.json({ error: "غير مصرّح." }, { status: 401 });
    }
    console.error("[account-statement pdf]", e);
    return NextResponse.json({ error: "تعذر إصدار كشف الحساب." }, { status: 500 });
  }
}
