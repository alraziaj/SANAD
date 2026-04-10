"use server";

import { prisma } from "@/backend/prisma";

type NumberType = "invoice" | "quote" | "shipment" | "trip";

function normalizeTagFromCurrency(currency: string | null | undefined): string {
  const c = (currency ?? "").trim().toUpperCase();
  // Default to first 2 letters so SAR -> SA, BHD -> BH, USD -> US.
  const tag = c.slice(0, 2);
  return tag || "XX";
}

export async function generateNumber(
  type: NumberType,
  opts?: { currency?: string | null },
): Promise<string> {
  const settings = await prisma.$transaction(async (tx) => {
    const current = await tx.companySettings.findFirst();

    if (!current) {
      return tx.companySettings.create({ data: {} });
    }

    let prefix: string;
    let nextNumber: number;
    const updateData: Record<string, number> = {};
    const updateJson: Record<string, unknown> = {};

    switch (type) {
      case "invoice":
        prefix = current.invoicePrefix;
        if (opts?.currency) {
          const tag = normalizeTagFromCurrency(opts.currency);
          const mapRaw = current.nextInvoiceNumberByTag as unknown;
          const map =
            mapRaw && typeof mapRaw === "object" && !Array.isArray(mapRaw)
              ? (mapRaw as Record<string, unknown>)
              : {};
          const cur = Number(map[tag]);
          nextNumber = Number.isFinite(cur) && cur > 0 ? cur : 1;
          updateJson.nextInvoiceNumberByTag = { ...map, [tag]: nextNumber + 1 };
          break;
        }
        nextNumber = current.nextInvoiceNumber;
        updateData.nextInvoiceNumber = nextNumber + 1;
        break;
      case "quote":
        prefix = current.quotePrefix;
        if (opts?.currency) {
          const tag = normalizeTagFromCurrency(opts.currency);
          const mapRaw = current.nextQuoteNumberByTag as unknown;
          const map =
            mapRaw && typeof mapRaw === "object" && !Array.isArray(mapRaw)
              ? (mapRaw as Record<string, unknown>)
              : {};
          const cur = Number(map[tag]);
          nextNumber = Number.isFinite(cur) && cur > 0 ? cur : 1;
          updateJson.nextQuoteNumberByTag = { ...map, [tag]: nextNumber + 1 };
          break;
        }
        nextNumber = current.nextQuoteNumber;
        updateData.nextQuoteNumber = nextNumber + 1;
        break;
      case "shipment":
        prefix = current.shipmentPrefix;
        nextNumber = current.nextShipmentNumber;
        updateData.nextShipmentNumber = nextNumber + 1;
        break;
      case "trip":
        prefix = current.tripPrefix;
        nextNumber = current.nextTripNumber;
        updateData.nextTripNumber = nextNumber + 1;
        break;
    }

    await tx.companySettings.update({
      where: { id: current.id },
      data: { ...updateData, ...updateJson },
    });

    return { prefix, nextNumber };
  });

  if ("prefix" in settings) {
    if ((type === "invoice" || type === "quote") && opts?.currency) {
      const tag = normalizeTagFromCurrency(opts.currency);
      const padded = String(settings.nextNumber).padStart(5, "0");
      return `${settings.prefix}-${tag}-${padded}`;
    }
    const year = new Date().getFullYear();
    const padded = String(settings.nextNumber).padStart(4, "0");
    return `${settings.prefix}-${year}-${padded}`;
  }

  // Fallback for newly created settings
  const prefixMap = { invoice: "INV", quote: "QT", shipment: "SHP", trip: "TRP" };
  if ((type === "invoice" || type === "quote") && opts?.currency) {
    const tag = normalizeTagFromCurrency(opts.currency);
    return `${prefixMap[type]}-${tag}-00001`;
  }
  const year = new Date().getFullYear();
  return `${prefixMap[type]}-${year}-0001`;
}
