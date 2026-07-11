"use server";

import { prisma } from "@/backend/prisma";
import {
  collectActiveInvoiceSequences,
  lowestUnusedSequence,
  nextSequenceWithoutGapFill,
} from "@/backend/invoice-number-allocator";

type NumberType =
  | "invoice"
  | "draftInvoice"
  | "quote"
  | "purchase"
  | "creditNote"
  | "debitNote"
  | "shipment"
  | "trip"
  | "receipt"
  | "purchaseOrder"
  | "letter";

function purchaseNumberTag(opts?: { currency?: string | null; tag?: string | null }): string {
  const explicit = (opts?.tag ?? "").trim().toUpperCase();
  if (explicit) return explicit.slice(0, 2);
  return normalizeTagFromCurrency(opts?.currency);
}

function normalizeTagFromCurrency(currency: string | null | undefined): string {
  const c = (currency ?? "").trim().toUpperCase();
  // Default to first 2 letters so SAR -> SA, BHD -> BH, USD -> US.
  const tag = c.slice(0, 2);
  return tag || "XX";
}

export async function generateNumber(
  type: NumberType,
  opts?: {
    currency?: string | null;
    /** Explicit tag (e.g. SA/BH for purchases by cost center). Overrides currency-derived tag. */
    tag?: string | null;
    /** عند false: الرقم التالي دون ملء فراغ (مثل الاستعادة من المحذوفات). */
    fillGaps?: boolean;
  },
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
          const settingsNext = Number.isFinite(cur) && cur > 0 ? cur : 1;
          const used = await collectActiveInvoiceSequences(tx, prefix, tag);
          const fillGaps = opts.fillGaps !== false;
          nextNumber = fillGaps
            ? lowestUnusedSequence(used)
            : nextSequenceWithoutGapFill(used, settingsNext);
          updateJson.nextInvoiceNumberByTag = { ...map, [tag]: Math.max(settingsNext, nextNumber + 1) };
          break;
        }
        nextNumber = current.nextInvoiceNumber;
        updateData.nextInvoiceNumber = nextNumber + 1;
        break;
      case "draftInvoice":
        prefix = current.draftInvoicePrefix;
        if (opts?.currency) {
          const tag = normalizeTagFromCurrency(opts.currency);
          const mapRaw = current.nextDraftInvoiceNumberByTag as unknown;
          const map =
            mapRaw && typeof mapRaw === "object" && !Array.isArray(mapRaw)
              ? (mapRaw as Record<string, unknown>)
              : {};
          const cur = Number(map[tag]);
          const settingsNext = Number.isFinite(cur) && cur > 0 ? cur : 1;
          const used = await collectActiveInvoiceSequences(tx, prefix, tag);
          const fillGaps = opts.fillGaps !== false;
          nextNumber = fillGaps
            ? lowestUnusedSequence(used)
            : nextSequenceWithoutGapFill(used, settingsNext);
          updateJson.nextDraftInvoiceNumberByTag = {
            ...map,
            [tag]: Math.max(settingsNext, nextNumber + 1),
          };
          break;
        }
        nextNumber = current.nextDraftInvoiceNumber;
        updateData.nextDraftInvoiceNumber = nextNumber + 1;
        break;
      case "purchase":
        prefix = current.purchasePrefix;
        if (opts?.tag || opts?.currency) {
          const tag = purchaseNumberTag(opts);
          const mapRaw = current.nextPurchaseNumberByTag as unknown;
          const map =
            mapRaw && typeof mapRaw === "object" && !Array.isArray(mapRaw)
              ? (mapRaw as Record<string, unknown>)
              : {};
          const cur = Number(map[tag]);
          nextNumber = Number.isFinite(cur) && cur > 0 ? cur : 1;
          updateJson.nextPurchaseNumberByTag = { ...map, [tag]: nextNumber + 1 };
          break;
        }
        nextNumber = current.nextPurchaseNumber;
        updateData.nextPurchaseNumber = nextNumber + 1;
        break;
      case "creditNote":
        prefix = current.creditNotePrefix;
        if (opts?.currency) {
          const tag = normalizeTagFromCurrency(opts.currency);
          const mapRaw = current.nextCreditNoteNumberByTag as unknown;
          const map =
            mapRaw && typeof mapRaw === "object" && !Array.isArray(mapRaw)
              ? (mapRaw as Record<string, unknown>)
              : {};
          const cur = Number(map[tag]);
          nextNumber = Number.isFinite(cur) && cur > 0 ? cur : 1;
          updateJson.nextCreditNoteNumberByTag = { ...map, [tag]: nextNumber + 1 };
          break;
        }
        nextNumber = current.nextCreditNoteNumber;
        updateData.nextCreditNoteNumber = nextNumber + 1;
        break;
      case "debitNote":
        prefix = current.debitNotePrefix;
        if (opts?.currency) {
          const tag = normalizeTagFromCurrency(opts.currency);
          const mapRaw = current.nextDebitNoteNumberByTag as unknown;
          const map =
            mapRaw && typeof mapRaw === "object" && !Array.isArray(mapRaw)
              ? (mapRaw as Record<string, unknown>)
              : {};
          const cur = Number(map[tag]);
          nextNumber = Number.isFinite(cur) && cur > 0 ? cur : 1;
          updateJson.nextDebitNoteNumberByTag = { ...map, [tag]: nextNumber + 1 };
          break;
        }
        nextNumber = current.nextDebitNoteNumber;
        updateData.nextDebitNoteNumber = nextNumber + 1;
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
      case "receipt":
        prefix = current.receiptPrefix;
        nextNumber = current.nextReceiptNumber;
        updateData.nextReceiptNumber = nextNumber + 1;
        break;
      case "purchaseOrder":
        prefix = (current as unknown as { purchaseOrderPrefix?: string }).purchaseOrderPrefix ?? "PO";
        if (opts?.currency) {
          const tag = normalizeTagFromCurrency(opts.currency);
          const mapRaw = (current as unknown as { nextPurchaseOrderNumberByTag?: unknown }).nextPurchaseOrderNumberByTag;
          const map =
            mapRaw && typeof mapRaw === "object" && !Array.isArray(mapRaw)
              ? (mapRaw as Record<string, unknown>)
              : {};
          const cur = Number(map[tag]);
          nextNumber = Number.isFinite(cur) && cur > 0 ? cur : 1;
          updateJson.nextPurchaseOrderNumberByTag = { ...map, [tag]: nextNumber + 1 };
          break;
        }
        nextNumber = 1;
        break;
      case "letter":
        prefix = (current as unknown as { letterPrefix?: string }).letterPrefix ?? "LTR";
        if (opts?.tag) {
          const tag = (opts.tag ?? "").trim().toUpperCase().slice(0, 2) || "XX";
          const mapRaw = (current as unknown as { nextLetterNumberByTag?: unknown }).nextLetterNumberByTag;
          const map =
            mapRaw && typeof mapRaw === "object" && !Array.isArray(mapRaw)
              ? (mapRaw as Record<string, unknown>)
              : {};
          const cur = Number(map[tag]);
          nextNumber = Number.isFinite(cur) && cur > 0 ? cur : 1;
          updateJson.nextLetterNumberByTag = { ...map, [tag]: nextNumber + 1 };
          break;
        }
        nextNumber = 1;
        break;
    }

    await tx.companySettings.update({
      where: { id: current.id },
      data: { ...updateData, ...updateJson },
    });

    return { prefix, nextNumber };
  });

  if ("prefix" in settings) {
    if (
      (type === "invoice" ||
        type === "draftInvoice" ||
        type === "quote" ||
        type === "purchase" ||
        type === "creditNote" ||
        type === "debitNote" ||
        type === "purchaseOrder" ||
        type === "letter") &&
      (opts?.currency || (type === "purchase" && opts?.tag) || (type === "letter" && opts?.tag))
    ) {
      const tag =
        type === "purchase"
          ? purchaseNumberTag(opts)
          : type === "letter"
            ? (opts?.tag ?? "").trim().toUpperCase().slice(0, 2) || "XX"
            : normalizeTagFromCurrency(opts.currency);
      const padded = String(settings.nextNumber).padStart(5, "0");
      return `${settings.prefix}-${tag}-${padded}`;
    }
    const year = new Date().getFullYear();
    const padded = String(settings.nextNumber).padStart(4, "0");
    return `${settings.prefix}-${year}-${padded}`;
  }

  // Fallback for newly created settings
  const prefixMap = {
    invoice: "INV",
    draftInvoice: "DINV",
    quote: "QT",
    purchase: "PUR",
    creditNote: "CN",
    debitNote: "DN",
    shipment: "SHP",
    trip: "TRP",
    receipt: "RCP",
    purchaseOrder: "PO",
    letter: "LTR",
  } as const;
  if (
    (type === "invoice" ||
      type === "draftInvoice" ||
      type === "quote" ||
      type === "purchase" ||
      type === "creditNote" ||
      type === "debitNote" ||
      type === "purchaseOrder" ||
      type === "letter") &&
    (opts?.currency || (type === "purchase" && opts?.tag) || (type === "letter" && opts?.tag))
  ) {
    const tag =
      type === "purchase"
        ? purchaseNumberTag(opts)
        : type === "letter"
          ? (opts?.tag ?? "").trim().toUpperCase().slice(0, 2) || "XX"
          : normalizeTagFromCurrency(opts.currency);
    return `${prefixMap[type]}-${tag}-00001`;
  }
  const year = new Date().getFullYear();
  return `${prefixMap[type]}-${year}-0001`;
}
