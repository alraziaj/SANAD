import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { buildTaxReport } from "@/backend/reports/build-tax-report";
import { resolveCompanyLetterhead } from "@/backend/pdf/company-letterhead";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseDateParam(v: string | null): Date | null {
  const s = (v ?? "").trim();
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatIsoDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
    return d.toISOString().slice(0, 10);
  } catch {
    return iso.slice(0, 10);
  }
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

    const companyNameAr = letterhead.companyNameAr || "SANAD";

    const metaRows = [
      ["تقرير الضريبة", "VAT Report"],
      [companyNameAr, ""],
      [`من ${formatIsoDate(report.fromIso)}`, `From ${formatIsoDate(report.fromIso)}`],
      [`إلى ${formatIsoDate(report.toIso)}`, `To ${formatIsoDate(report.toIso)}`],
      [`العملة: ${report.currency}`, `Currency: ${report.currency}`],
    ];

    const detailRows = report.rows.map((r) => ({
      التاريخ: formatIsoDate(r.dateIso),
      "الرقم المرجعي": r.ref,
      التفاصيل: r.details,
      [`مدين (${report.currency})`]: r.debit,
      [`دائن (${report.currency})`]: r.credit,
      [`الرصيد (${report.currency})`]: r.balance,
    }));

    const summaryRows = [
      { البند: "إجمالي العمليات (مدين)", القيمة: report.totals.debit },
      { البند: "إجمالي العمليات (دائن)", القيمة: report.totals.credit },
      { البند: "الرصيد النهائي (مدين - دائن)", القيمة: report.totals.balance },
      { البند: "الضريبة المستحقة للدفع", القيمة: report.totals.payable },
      { البند: "الضريبة المستحقة للاسترداد", القيمة: report.totals.refundable },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(metaRows), "معلومات");
    XLSX.utils.book_append_sheet(
      wb,
      detailRows.length > 0
        ? XLSX.utils.json_to_sheet(detailRows)
        : XLSX.utils.aoa_to_sheet([["لا توجد عمليات ضمن الفترة المحددة."]]),
      "العمليات",
    );
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), "الملخص");

    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="tax-report-${currency}.xlsx"`,
      },
    });
  } catch (e) {
    if (e instanceof Error && e.message === "Unauthorized") {
      return NextResponse.json({ error: "غير مصرّح." }, { status: 401 });
    }
    console.error("[tax report xlsx]", e);
    return NextResponse.json({ error: "تعذر إصدار تقرير الضريبة." }, { status: 500 });
  }
}
