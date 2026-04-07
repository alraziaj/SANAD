import { getSettings } from "@/backend/actions/settings-actions";
import { getVehicles } from "@/backend/actions/vehicle-actions";
<<<<<<< HEAD
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import { SettingsPageClient } from "./settings-page-client";

=======
import { normalizeQuoteCurrencyCode } from "@/frontend/constants/quote-currencies";
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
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

>>>>>>> refs/remotes/origin/main
export default async function DashboardSettingsPage() {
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
<<<<<<< HEAD
=======
  const initialDefaultCurrency = normalizeQuoteCurrencyCode(res.data.defaultCurrency);
  const initialVatPercent = toFiniteNumber(res.data.defaultTaxRate, 0);
  const statsBaseRaw = (res.data as unknown as { statsBaseCurrency?: unknown }).statsBaseCurrency;
  const initialStatsBaseCurrency = normalizeQuoteCurrencyCode(
    typeof statsBaseRaw === "string" ? statsBaseRaw : res.data.defaultCurrency,
  );
  const initialCurrencyRates =
    ((res.data as unknown as { currencyRates?: unknown }).currencyRates as Record<string, unknown> | undefined) ?? {};
>>>>>>> refs/remotes/origin/main

  const vehiclesRes = await getVehicles();
  const initialVehicles = vehiclesRes.success ? vehiclesRes.data : [];

  return (
<<<<<<< HEAD
    <SettingsPageClient initialCountries={initialCountries} initialVehicles={initialVehicles} />
=======
    <SettingsPageClient
      initialCountries={initialCountries}
      initialVehicles={initialVehicles}
      initialDefaultCurrency={initialDefaultCurrency}
      initialVatPercent={initialVatPercent}
      initialStatsBaseCurrency={initialStatsBaseCurrency}
      initialCurrencyRates={initialCurrencyRates}
    />
>>>>>>> refs/remotes/origin/main
  );
}
