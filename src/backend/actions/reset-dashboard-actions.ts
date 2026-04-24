"use server";

import { prisma } from "@/backend/prisma";
import { requireSession } from "@/backend/auth-utils";
import {
  DASHBOARD_RESET_CONFIRMATION_PHRASE,
  normalizeDashboardResetPhrase,
} from "@/frontend/settings/dashboard-reset";

/**
 * Wipes all business data in the database: every invoice, quote, shipment, trip,
 * vehicle, and **all clients** (including those still linked to old data).
 * Clears approved countries and resets numbering in shared company settings.
 * Requires a signed-in user (any role); operation is global, not per-user.
 */
export async function resetAllDashboardData(confirmationPhrase: string) {
  await requireSession();

  if (
    normalizeDashboardResetPhrase(confirmationPhrase) !==
    normalizeDashboardResetPhrase(DASHBOARD_RESET_CONFIRMATION_PHRASE)
  ) {
    return { success: false as const, error: "عبارة التأكيد غير صحيحة. انسخ النص كما هو بالضبط." };
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.quote.updateMany({
        where: { convertedToInvoiceId: { not: null } },
        data: { convertedToInvoiceId: null },
      });

      await tx.invoice.deleteMany();
      await tx.quote.deleteMany();
      const txAny = tx as unknown as { websiteOrderRequest?: { deleteMany: () => Promise<unknown> } };
      if (txAny.websiteOrderRequest?.deleteMany) {
        await txAny.websiteOrderRequest.deleteMany();
      }
      await tx.shipment.deleteMany();
      await tx.shipmentTrip.deleteMany();
      await tx.vehicle.deleteMany();
      await tx.store.deleteMany();

      const settings = await tx.companySettings.findFirst();
      if (settings) {
        await tx.companySettings.update({
          where: { id: settings.id },
          data: {
            operatingCountries: [],
            nextInvoiceNumber: 1,
            nextQuoteNumber: 1,
            nextShipmentNumber: 1,
            nextTripNumber: 1,
            // Per-currency maps must be cleared, otherwise numbering will continue from old values.
            nextInvoiceNumberByTag: {},
            nextQuoteNumberByTag: {},
            nextPurchaseNumberByTag: {},
            nextCreditNoteNumberByTag: {},
            nextDebitNoteNumberByTag: {},
            // Draft invoice numbering should also reset.
            nextDraftInvoiceNumber: 1,
            nextDraftInvoiceNumberByTag: {},
            // Also reset credit/debit note counters for full clean slate.
            nextCreditNoteNumber: 1,
            nextDebitNoteNumber: 1,
            nextPurchaseNumber: 1,
          },
        });
      }

      await tx.client.deleteMany();
    });

    return { success: true as const };
  } catch (e) {
    console.error("resetAllDashboardData", e);
    return {
      success: false as const,
      error: "تعذر إكمال العملية. إن استمرت المشكلة، تواصل مع الدعم.",
    };
  }
}
