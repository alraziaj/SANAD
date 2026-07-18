import { NextRequest, NextResponse } from "next/server";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { renderToBuffer } from "@react-pdf/renderer";
import React from "react";
import { TaxReportPdfTemplate } from "@/backend/pdf/tax-report-template";
import { resolveCompanyLetterhead } from "@/backend/pdf/company-letterhead";
import { buildTaxReport } from "@/backend/reports/build-tax-report";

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
    const from = parseDateParam(sp.get("from"));
    const to = parseDateParam(sp.get("to"));
    const currency = (sp.get("currency") ?? "").trim().toUpperCase();
    const invoicesScopeRaw = (sp.get("invoices") ?? "ALL").trim().toUpperCase();
    const invoicesScope = invoicesScopeRaw === "PAID_ONLY" ? "PAID_ONLY" : "ALL";
    if (!from || !to) {
      return NextResponse.json({ error: "اختر الفترة (من / إلى)." }, { status: 400 });
    }
    if (!currency) {
      return NextResponse.json({ error: "اختر العملة." }, { status: 400 });
    }
    if (from > to) {
      return NextResponse.json({ error: "تاريخ (إلى) يجب أن يكون بعد (من)." }, { status: 400 });
    }

    const [report, letterhead] = await Promise.all([
      buildTaxReport({
        ownerId,
        from,
        to,
        currency,
        invoicesScope,
      }),
      resolveCompanyLetterhead(ownerId),
    ]);

    const buffer = await renderToBuffer(
      <TaxReportPdfTemplate
        currency={report.currency}
        fromIso={report.fromIso}
        toIso={report.toIso}
        rows={report.rows}
        totals={report.totals}
        letterhead={letterhead}
      />,
    );

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="tax-report-${currency}.pdf"`,
      },
    });
  } catch (e) {
    if (e instanceof Error && e.message === "Unauthorized") {
      return NextResponse.json({ error: "غير مصرّح." }, { status: 401 });
    }
    console.error("[tax report pdf]", e);
    return NextResponse.json({ error: "تعذر إصدار تقرير الضريبة." }, { status: 500 });
  }
}
