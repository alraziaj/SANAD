<<<<<<< HEAD
export default function DashboardStoresPage() {
  return (
    <div>
      <h1 className="text-2xl font-bold text-brand-dark">المستودعات</h1>
      <p className="mt-3 text-gray-600">إدارة المستودعات ستُضاف هنا.</p>
    </div>
=======
import { getStores } from "@/backend/actions/store-actions";
import { getSettings } from "@/backend/actions/settings-actions";
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import { StoresPageClient } from "./stores-page-client";

export default async function DashboardStoresPage() {
  const [storesRes, settingsRes] = await Promise.all([getStores(), getSettings()]);

  if (!storesRes.success || !settingsRes.success) {
    return (
      <div dir="rtl" lang="ar">
        <h1 className="text-2xl font-bold text-brand-dark">المستودعات</h1>
        <p className="mt-3 text-red-600">
          تعذر تحميل البيانات. تأكد من تسجيل الدخول وإعداد قاعدة البيانات.
        </p>
      </div>
    );
  }

  const operatingCountries = parseOperatingCountries(settingsRes.data.operatingCountries);

  return (
    <StoresPageClient initialStores={storesRes.data} operatingCountries={operatingCountries} />
>>>>>>> refs/remotes/origin/main
  );
}
