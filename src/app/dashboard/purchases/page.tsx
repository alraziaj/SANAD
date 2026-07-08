import { getSettings } from "@/backend/actions/settings-actions";
import { getPurchases, getInterCompanyPaymentMirrors, backfillMissingSupplierTaxIds } from "@/backend/actions/purchase-actions";
import { requirePermissionOrRedirect, getOwnerUserId } from "@/backend/auth-utils";
import { ensurePurchasesDataBackfill } from "@/backend/purchases/purchase-number-backfill";
import { normalizeQuoteCurrencyCode } from "@/frontend/constants/quote-currencies";
import { PurchasesPageClient } from "./purchases-page-client";
import { ensureGeneralClient, ensureInternalCompanyClients, getClientOptions } from "@/backend/actions/client-actions";

function toFiniteNumber(value: unknown, fallback = 0) {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? parseFloat(value)
        : parseFloat(String(value));
  return Number.isFinite(n) ? n : fallback;
}

export default async function DashboardPurchasesPage() {
  await requirePermissionOrRedirect("purchases");

  const ownerId = await getOwnerUserId();
  await backfillMissingSupplierTaxIds();
  await ensurePurchasesDataBackfill(ownerId);

  const [pRes, icRes, settingsRes, clientsRes, generalClientRes, internalClientsRes] = await Promise.all([
    getPurchases({ limit: 500 }),
    getInterCompanyPaymentMirrors({ limit: 200 }),
    getSettings(),
    getClientOptions({ limit: 500 }),
    ensureGeneralClient(),
    ensureInternalCompanyClients(),
  ]);

  if (
    !pRes.success ||
    !icRes.success ||
    !settingsRes.success ||
    !clientsRes.success ||
    !generalClientRes.success ||
    !internalClientsRes.success
  ) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-brand-dark">المدفوعات</h1>
        <p className="mt-3 text-red-600">تعذر تحميل البيانات. تأكد من تسجيل الدخول وإعداد قاعدة البيانات.</p>
      </div>
    );
  }

  const defaultCurrency = normalizeQuoteCurrencyCode(settingsRes.data.defaultCurrency);
  const defaultTaxRate = toFiniteNumber(settingsRes.data.defaultTaxRate, 0);
  const taxRatesByCurrency =
    ((settingsRes.data as unknown as { taxRatesByCurrency?: unknown }).taxRatesByCurrency as Record<string, unknown> | undefined) ??
    {};
  const statsBaseCurrency = normalizeQuoteCurrencyCode(
    (settingsRes.data as unknown as { statsBaseCurrency?: string }).statsBaseCurrency ?? "BHD",
  );
  const currencyRates =
    ((settingsRes.data as unknown as { currencyRates?: unknown }).currencyRates as Record<string, unknown> | undefined) ??
    {};

  return (
    <PurchasesPageClient
      initialPurchases={pRes.data.data}
      initialInterCompanyMirrors={icRes.data}
      clients={clientsRes.data}
      generalClientId={generalClientRes.data.id}
      internalCompanyClients={internalClientsRes.data}
      defaultCurrency={defaultCurrency}
      defaultTaxRate={defaultTaxRate}
      taxRatesByCurrency={taxRatesByCurrency}
      statsBaseCurrency={statsBaseCurrency}
      currencyRates={currencyRates}
    />
  );
}

