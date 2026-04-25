import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { generateZatcaInvoiceQrDataUri } from "@/backend/pdf/zatca-qr";
import { generateIbanQrDataUri } from "@/backend/pdf/iban-qr";
import { renderInvoicePdfBuffer } from "./render-invoice-pdf";

/** Next 16 + Turbopack: `context.params` للمسارات المتداخلة أحياناً لا يعيد `id` بشكل موثوق — المسار نفسه مصدر الحقيقة. */
function invoiceIdFromRequestUrl(pathname: string): string | null {
  const m = pathname.match(/\/api\/invoices\/([^/]+)\/pdf\/?$/);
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
  const invoiceIdForLog = invoiceIdFromRequestUrl(request.nextUrl.pathname);
  try {
    const draft = request.nextUrl.searchParams.get("draft") === "1";
    await requireSession(request.headers);
    const ownerId = await getOwnerUserId(request.headers);

    let id = invoiceIdFromRequestUrl(request.nextUrl.pathname);
    if (!id) {
      const p = await context.params;
      id = typeof p?.id === "string" ? p.id.trim() : "";
    }
    if (!id) {
      return NextResponse.json({ success: false, error: "Missing invoice id" }, { status: 400 });
    }

    const invoice = await prisma.invoice.findFirst({
      where: { id, userId: ownerId },
      include: {
        client: true,
        items: { orderBy: { sortOrder: "asc" } },
        convertedFromQuote: {
          select: {
            id: true,
            quoteNumber: true,
            items: { orderBy: { sortOrder: "asc" } },
          },
        },
      },
    });

    if (!invoice) {
      return NextResponse.json({ success: false, error: "Invoice not found" }, { status: 404 });
    }

    if (!draft && invoice.amountPaid < invoice.total - 1e-4) {
      return NextResponse.json(
        { success: false, error: "Invoice must be fully paid before PDF download" },
        { status: 403 },
      );
    }

    const settings = await prisma.companySettings.findFirst();
    const isSar = (invoice.currency ?? "").toUpperCase() === "SAR";
    const isBhd = (invoice.currency ?? "").toUpperCase() === "BHD";
    const zatcaQrDataUri = !draft && isSar ? await generateZatcaInvoiceQrDataUri(invoice) : null;
    const ibanForQr = isSar
      ? "SA1910000005200000544410"
      : isBhd
        ? "BH70BIB00100001297615"
        : "";
    const ibanQrDataUri = ibanForQr ? await generateIbanQrDataUri(ibanForQr) : null;

    const bytes = await renderInvoicePdfBuffer({
      invoice,
      settings,
      zatcaQrDataUri,
      ibanQrDataUri,
      draft,
    });

    return new NextResponse(bytes as unknown as BodyInit, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${draft ? "inline" : "attachment"}; filename="${invoice.invoiceNumber}.pdf"`,
      },
    });
  } catch (error) {
    console.error("Invoice PDF failed", {
      invoiceId: invoiceIdForLog ?? "(unknown)",
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 },
    );
  }
}

