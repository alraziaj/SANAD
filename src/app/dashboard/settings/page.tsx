import { getSettings } from "@/backend/actions/settings-actions";
import { getStores } from "@/backend/actions/store-actions";
import { getVehicles } from "@/backend/actions/vehicle-actions";
import { listEmployees } from "@/backend/actions/employee-actions";
import { getDashboardAccess, requirePermissionOrRedirect } from "@/backend/auth-utils";
import { normalizeQuoteCurrencyCode } from "@/frontend/constants/quote-currencies";
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import { UserRole } from "@/generated/prisma/client";
import { SettingsPageClient } from "./settings-page-client";

function toFiniteNumber(value: unknown, fallback = 0) {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? parseFloat(value)
        : parseFloat(String(value));
  return Number.isFinite(n) ? n : fallback;
}

export default async function DashboardSettingsPage() {
  await requirePermissionOrRedirect("settings");
  const res = await getSettings();

  if (!res.success) {
    return (
      <div dir="rtl" lang="ar">
        <h1 className="text-2xl font-bold text-brand-dark">الإعدادات</h1>
        <p className="mt-3 text-red-600">تعذر تحميل البيانات. تأكد من تسجيل الدخول.</p>
      </div>
    );
  }

  const initialCountries = parseOperatingCountries(res.data.operatingCountries);
  const initialCountryCurrencyMap: Record<string, string> = (() => {
    const raw = (res.data as unknown as { countryCurrencyMap?: unknown }).countryCurrencyMap;
    if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw as Record<string, string>;
    return {};
  })();
  const initialDefaultCurrency = normalizeQuoteCurrencyCode(res.data.defaultCurrency);
  const initialVatPercent = toFiniteNumber(res.data.defaultTaxRate, 0);
  const statsBaseRaw = (res.data as unknown as { statsBaseCurrency?: unknown }).statsBaseCurrency;
  const initialStatsBaseCurrency = normalizeQuoteCurrencyCode(
    typeof statsBaseRaw === "string" ? statsBaseRaw : res.data.defaultCurrency,
  );
  const initialCurrencyRates =
    ((res.data as unknown as { currencyRates?: unknown }).currencyRates as Record<string, unknown> | undefined) ?? {};
  const initialTaxRatesByCurrency =
    ((res.data as unknown as { taxRatesByCurrency?: unknown }).taxRatesByCurrency as Record<string, unknown> | undefined) ??
    {};
  const initialInternationalWeightRequired =
    Boolean((res.data as unknown as { internationalWeightRequired?: unknown }).internationalWeightRequired ?? true);
  const initialInternationalWeightUnitRaw =
    (res.data as unknown as { internationalWeightUnit?: unknown }).internationalWeightUnit;
  const initialInternationalWeightUnit =
    typeof initialInternationalWeightUnitRaw === "string" && initialInternationalWeightUnitRaw.trim()
      ? initialInternationalWeightUnitRaw.trim()
      : "kg";

  const [vehiclesRes, storesRes] = await Promise.all([getVehicles(), getStores()]);
  const initialVehicles = vehiclesRes.success ? vehiclesRes.data : [];
  const initialStores = storesRes.success ? storesRes.data : [];

  const access = await getDashboardAccess();
  const isAdmin = access?.role === UserRole.ADMIN;
  const employeesRes = isAdmin ? await listEmployees() : null;
  const initialEmployees = employeesRes && employeesRes.success ? employeesRes.data : [];

  return (
    <SettingsPageClient
      initialCountries={initialCountries}
      initialCountryCurrencyMap={initialCountryCurrencyMap}
      initialVehicles={initialVehicles}
      initialStores={initialStores}
      initialDefaultCurrency={initialDefaultCurrency}
      initialVatPercent={initialVatPercent}
      initialTaxRatesByCurrency={initialTaxRatesByCurrency}
      initialInternationalWeightRequired={initialInternationalWeightRequired}
      initialInternationalWeightUnit={initialInternationalWeightUnit}
      initialStatsBaseCurrency={initialStatsBaseCurrency}
      initialCurrencyRates={initialCurrencyRates}
      isAdmin={isAdmin}
      initialEmployees={initialEmployees}
    />
  );
}
