import { getSettings } from "@/backend/actions/settings-actions";
import { getVehicles } from "@/backend/actions/vehicle-actions";
import { normalizeQuoteCurrencyCode } from "@/frontend/constants/quote-currencies";
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import { SettingsPageClient } from "./settings-page-client";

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
  const initialDefaultCurrency = normalizeQuoteCurrencyCode(res.data.defaultCurrency);
  const initialVatPercent = Number.isFinite(res.data.defaultTaxRate) ? res.data.defaultTaxRate : 0;

  const vehiclesRes = await getVehicles();
  const initialVehicles = vehiclesRes.success ? vehiclesRes.data : [];

  return (
    <SettingsPageClient
      initialCountries={initialCountries}
      initialVehicles={initialVehicles}
      initialDefaultCurrency={initialDefaultCurrency}
      initialVatPercent={initialVatPercent}
    />
  );
}
