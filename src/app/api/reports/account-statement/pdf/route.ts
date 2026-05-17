import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import {
  AccountStatementPdfTemplate,
  type AccountStatementRow,
  type AccountStatementCurrencyTotal,
  type AccountStatementClient,
} from "@/backend/pdf/account-statement-template";
import { InvoicePdfTemplate } from "@/backend/pdf/invoice-template";
import { InvoiceStatus } from "@/generated/prisma/enums";
import { generateIbanQrDataUri } from "@/backend/pdf/iban-qr";
import { generateZatcaInvoiceQrDataUri } from "@/backend/pdf/zatca-qr";
import { PDFDocument } from "pdf-lib";
import QRCode from "qrcode";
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
    const currencyParam = (sp.get("currency") ?? "").trim().toUpperCase();
    const from = parseDateParam(sp.get("from"));
    const to = parseDateParam(sp.get("to"));
    const statusParam = (sp.get("status") ?? "all").trim();
    const statusFilter: "all" | "paid" = statusParam === "paid" ? "paid" : "all";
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

    const statusWhere =
      statusFilter === "paid"
        ? { status: InvoiceStatus.PAID }
        : { status: { not: InvoiceStatus.CANCELLED } };

    // Fetch full invoice data — needed for both the statement summary and individual invoice PDFs
    const invoices = await prisma.invoice.findMany({
      where: {
        userId: ownerId,
        deletedAt: null,
        issueDate: { gte: start, lte: end },
        ...(clientId ? { clientId } : {}),
        ...(currencyParam ? { currency: currencyParam } : {}),
        ...(docType !== "all" ? { docType } : {}),
        ...statusWhere,
      },
      include: {
        client: true,
        items: { orderBy: { sortOrder: "asc" } },
        convertedFromQuote: {
          select: { id: true, quoteNumber: true, items: { orderBy: { sortOrder: "asc" } } },
        },
        creditNotes: { select: { id: true, creditNoteNumber: true } },
        debitNotes:  { select: { id: true, debitNoteNumber: true } },
      },
      orderBy: { issueDate: "asc" },
    });

    // Client info for the statement header
    let pickedClient: AccountStatementClient | null = null;
    if (clientId) {
      if (invoices.length > 0 && invoices[0].client) {
        pickedClient = invoices[0].client;
      } else {
        const ownsClient = await prisma.invoice.findFirst({
          where: { userId: ownerId, clientId, deletedAt: null },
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

    // Build account statement rows and per-currency totals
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

    const settings = await prisma.companySettings.findFirst();

    // Determine statement currency (UI passes one; otherwise fall back to first currency in result)
    const pickedCurrency =
      currencyParam ||
      (totalsByCurrency[0]?.currency ?? "").toUpperCase() ||
      ((invoices[0]?.currency ?? "") as string).toUpperCase();
    const ibanForQr = pickedCurrency === "BHD" ? "BH70BIB00100001297615" : "SA1910000005200000544410";
    const ibanQrDataUri = await generateIbanQrDataUri(ibanForQr);

    // ── 1. Render the account statement summary page ──────────────────────────
    const statementBuffer = await renderToBuffer(
      React.createElement(AccountStatementPdfTemplate, {
        fromIso: start.toISOString(),
        toIso: end.toISOString(),
        client: pickedClient,
        statusFilter,
        currency: pickedCurrency,
        rows,
        totalsByCurrency,
        ibanQrDataUri,
      }) as React.ReactElement<React.ComponentProps<typeof Document>>,
    );

    // ── 2. Render each individual invoice PDF ────────────────────────────────
    const origin = request.nextUrl.origin;
    const noteQrOpts = { errorCorrectionLevel: "M" as const, type: "image/png" as const, width: 120, margin: 1 };

    const invoicePdfBuffers: Uint8Array[] = [];
    for (const invoice of invoices) {
      const isPaid = invoice.status === InvoiceStatus.PAID;
      const draft = !isPaid;
      const isSar = (invoice.currency ?? "").toUpperCase() === "SAR";
      const zatcaQrDataUri = !draft && isSar ? await generateZatcaInvoiceQrDataUri(invoice) : null;

      // Generate credit/debit note QR codes — same logic as the individual invoice PDF route
      const noteQrs: { label: string; number: string; qrDataUri: string }[] = [];
      if (!draft) {
        for (const cn of invoice.creditNotes ?? []) {
          const url = `${origin}/api/public/notes/credit/${cn.id}/pdf`;
          const qrDataUri = await QRCode.toDataURL(url, noteQrOpts).catch(() => null);
          if (qrDataUri) noteQrs.push({ label: "إشعار دائن | Credit Note", number: cn.creditNoteNumber, qrDataUri });
        }
        for (const dn of invoice.debitNotes ?? []) {
          const url = `${origin}/api/public/notes/debit/${dn.id}/pdf`;
          const qrDataUri = await QRCode.toDataURL(url, noteQrOpts).catch(() => null);
          if (qrDataUri) noteQrs.push({ label: "إشعار مدين | Debit Note", number: dn.debitNoteNumber, qrDataUri });
        }
      }

      const buf = await renderToBuffer(
        React.createElement(InvoicePdfTemplate, {
          invoice,
          settings,
          zatcaQrDataUri,
          ibanQrDataUri,
          draft,
          noteQrs: noteQrs.length > 0 ? noteQrs : undefined,
        }) as React.ReactElement<React.ComponentProps<typeof Document>>,
      );
      invoicePdfBuffers.push(new Uint8Array(buf));
    }

    // ── 3. Merge: statement first, then invoices in date order ───────────────
    const merged = await PDFDocument.create();

    const statementDoc = await PDFDocument.load(new Uint8Array(statementBuffer));
    const statementPages = await merged.copyPages(statementDoc, statementDoc.getPageIndices());
    for (const page of statementPages) merged.addPage(page);

    for (const buf of invoicePdfBuffers) {
      const src = await PDFDocument.load(buf);
      const pages = await merged.copyPages(src, src.getPageIndices());
      for (const page of pages) merged.addPage(page);
    }

    const mergedBytes = await merged.save();

    const safeName = (pickedClient?.name ?? "كشف-حساب").replace(/[^\w؀-ۿ\s-]/g, "").trim().slice(0, 40) || "كشف-حساب";
    const encodedFilename = encodeURIComponent(`${safeName}_كشف-حساب.pdf`);

    return new NextResponse(Buffer.from(mergedBytes), {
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
