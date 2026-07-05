import { prisma } from "@/backend/prisma";
import { generateZatcaInvoiceQrDataUri } from "@/backend/pdf/zatca-qr";
import { generateIbanQrDataUri } from "@/backend/pdf/iban-qr";
import { renderInvoicePdfBuffer } from "@/app/api/invoices/[id]/pdf/render-invoice-pdf";
import QRCode from "qrcode";

export async function buildInvoicePdfForOwner(
  invoiceId: string,
  ownerId: string,
  opts?: { draft?: boolean; origin?: string },
): Promise<{ buffer: Buffer; filename: string } | null> {
  const draft = opts?.draft ?? false;
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, userId: ownerId, deletedAt: null },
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
      creditNotes: { select: { id: true, creditNoteNumber: true } },
      debitNotes: { select: { id: true, debitNoteNumber: true } },
    },
  });
  if (!invoice) return null;

  const settings = await prisma.companySettings.findFirst();
  const isSar = (invoice.currency ?? "").toUpperCase() === "SAR";
  const isBhd = (invoice.currency ?? "").toUpperCase() === "BHD";
  const zatcaQrDataUri = !draft && isSar ? await generateZatcaInvoiceQrDataUri(invoice) : null;
  const ibanForQr = isSar ? "SA1910000005200000544410" : isBhd ? "BH70BIB00100001297615" : "";
  const ibanQrDataUri = ibanForQr ? await generateIbanQrDataUri(ibanForQr) : null;

  const origin = opts?.origin ?? "";
  const noteQrOpts = { errorCorrectionLevel: "M" as const, type: "image/png" as const, width: 120, margin: 1 };
  const noteQrs: { label: string; number: string; qrDataUri: string }[] = [];
  if (!draft && origin) {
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

  const bytes = await renderInvoicePdfBuffer({
    invoice,
    settings,
    zatcaQrDataUri,
    ibanQrDataUri,
    draft,
    noteQrs: noteQrs.length > 0 ? noteQrs : undefined,
  });

  return { buffer: Buffer.from(bytes), filename: `${invoice.invoiceNumber}.pdf` };
}
