import { getInvoicesWithTripForLogistics } from "@/backend/actions/invoice-actions";
import { getSettings } from "@/backend/actions/settings-actions";
import { getShipmentTrips } from "@/backend/actions/shipment-trip-actions";
import { getStores } from "@/backend/actions/store-actions";
import { getVehicles } from "@/backend/actions/vehicle-actions";
import { requirePermissionOrRedirect } from "@/backend/auth-utils";
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import { ShipmentsPageClient } from "./shipments-page-client";

export default async function DashboardShipmentsPage() {
  await requirePermissionOrRedirect("shipments");
  const [invRes, tripRes, vehRes, settingsRes, storesRes] = await Promise.all([
    getInvoicesWithTripForLogistics({ limit: 80 }),
    getShipmentTrips(),
    getVehicles(),
    getSettings(),
    getStores(),
  ]);

  if (!invRes.success || !tripRes.success || !vehRes.success || !settingsRes.success || !storesRes.success) {
    return (
      <div dir="rtl" lang="ar">
        <h1 className="text-2xl font-bold text-brand-dark">الشحنات</h1>
        <p className="mt-3 text-red-600">
          تعذر تحميل البيانات. تأكد من تسجيل الدخول وإعداد قاعدة البيانات.
        </p>
      </div>
    );
  }

  const operatingCountries = parseOperatingCountries(settingsRes.data.operatingCountries);

  const warehouses = storesRes.data.map((s) => ({
    id: s.id,
    name: s.name,
    country: s.country,
    city: s.city,
  }));

  return (
    <ShipmentsPageClient
      initialInvoices={invRes.data}
      initialTrips={tripRes.data}
      initialVehicles={vehRes.data}
      operatingCountries={operatingCountries}
      warehouses={warehouses}
    />
  );
}
