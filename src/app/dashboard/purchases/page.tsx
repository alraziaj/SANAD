import { getSettings } from "@/backend/actions/settings-actions";
import { getPurchases } from "@/backend/actions/purchase-actions";
import { requirePermissionOrRedirect } from "@/backend/auth-utils";
import { normalizeQuoteCurrencyCode } from "@/frontend/constants/quote-currencies";
import { PurchasesPageClient } from "./purchases-page-client";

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

  const [pRes, settingsRes] = await Promise.all([getPurchases({ limit: 200 }), getSettings()]);

  if (!pRes.success || !settingsRes.success) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-brand-dark">المشتريات</h1>
        <p className="mt-3 text-red-600">تعذر تحميل البيانات. تأكد من تسجيل الدخول وإعداد قاعدة البيانات.</p>
      </div>
    );
  }

  const defaultCurrency = normalizeQuoteCurrencyCode(settingsRes.data.defaultCurrency);
  const defaultTaxRate = toFiniteNumber(settingsRes.data.defaultTaxRate, 0);
  const taxRatesByCurrency =
    ((settingsRes.data as unknown as { taxRatesByCurrency?: unknown }).taxRatesByCurrency as Record<string, unknown> | undefined) ??
    {};

  return (
    <PurchasesPageClient
      initialPurchases={pRes.data.data}
      defaultCurrency={defaultCurrency}
      defaultTaxRate={defaultTaxRate}
      taxRatesByCurrency={taxRatesByCurrency}
    />
  );
}

