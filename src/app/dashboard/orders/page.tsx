import { getSettings } from "@/backend/actions/settings-actions";
import { getWebsiteOrderRequests } from "@/backend/actions/website-order-request-actions";
import { requirePermissionOrRedirect } from "@/backend/auth-utils";
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import { OrdersRequestsClient } from "./orders-requests-client";

export default async function DashboardOrdersPage() {
  await requirePermissionOrRedirect("orders");
  const [res, settingsRes] = await Promise.all([
    getWebsiteOrderRequests({ limit: 500 }),
    getSettings(),
  ]);

  const operatingCountries =
    settingsRes.success ? parseOperatingCountries(settingsRes.data.operatingCountries) : [];

  return (
    <div dir="rtl" lang="ar">
      <h1 className="text-2xl font-bold text-brand-dark">الطلبات</h1>

      {!res.success ? (
        <p className="mt-6 text-red-600">تعذر تحميل الطلبات. تأكد من تسجيل الدخول.</p>
      ) : (
        <OrdersRequestsClient initial={res.data} operatingCountries={operatingCountries} />
      )}
    </div>
  );
}
