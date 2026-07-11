import { getDeletedLetters } from "@/backend/actions/letter-actions";
import { getDeletedInvoices } from "@/backend/actions/invoice-actions";
import { getDeletedQuotes } from "@/backend/actions/quote-actions";
import { getDeletedPurchases } from "@/backend/actions/purchase-actions";
import { requirePermissionOrRedirect } from "@/backend/auth-utils";
import { TrashPageClient } from "./trash-page-client";

export const dynamic = "force-dynamic";

export default async function TrashPage() {
  await requirePermissionOrRedirect("trash");

  const [invoices, quotes, purchases, letters] = await Promise.all([
    getDeletedInvoices({ limit: 200 }),
    getDeletedQuotes({ limit: 200 }),
    getDeletedPurchases({ limit: 200 }),
    getDeletedLetters({ limit: 200 }),
  ]);

  return (
    <TrashPageClient
      initialInvoices={invoices.success ? invoices.data : []}
      initialQuotes={quotes.success ? quotes.data : []}
      initialPurchases={purchases.success ? purchases.data : []}
      initialLetters={letters.success ? letters.data : []}
    />
  );
}

