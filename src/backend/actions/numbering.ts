"use server";

import { prisma } from "@/backend/prisma";

type NumberType = "invoice" | "quote" | "shipment" | "trip";

export async function generateNumber(type: NumberType): Promise<string> {
  const year = new Date().getFullYear();

  const settings = await prisma.$transaction(async (tx) => {
    const current = await tx.companySettings.findFirst();

    if (!current) {
      return tx.companySettings.create({ data: {} });
    }

    let prefix: string;
    let nextNumber: number;
    const updateData: Record<string, number> = {};

    switch (type) {
      case "invoice":
        prefix = current.invoicePrefix;
        nextNumber = current.nextInvoiceNumber;
        updateData.nextInvoiceNumber = nextNumber + 1;
        break;
      case "quote":
        prefix = current.quotePrefix;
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
      data: updateData,
    });

    return { prefix, nextNumber };
  });

  if ("prefix" in settings) {
    const padded = String(settings.nextNumber).padStart(4, "0");
    return `${settings.prefix}-${year}-${padded}`;
  }

  // Fallback for newly created settings
  const prefixMap = { invoice: "INV", quote: "QT", shipment: "SHP", trip: "TRP" };
  return `${prefixMap[type]}-${year}-0001`;
}
