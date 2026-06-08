import { getClientOptions } from "@/backend/actions/client-actions";
import {
  getStoreMovements,
  getStores,
  listWarehouseKeepers,
} from "@/backend/actions/store-actions";
import { getDashboardAccess, requirePermissionOrRedirect } from "@/backend/auth-utils";
import { UserRole } from "@/generated/prisma/client";
import { StoresPageClient, type StoreMovementRow } from "./stores-page-client";

export default async function DashboardStoresPage() {
  await requirePermissionOrRedirect("stores");
  const access = await getDashboardAccess();
  const isAdmin = access?.role === UserRole.ADMIN;
  const [movementsRes, storesRes, keepersRes, clientsRes] = await Promise.all([
    getStoreMovements(),
    getStores(),
    listWarehouseKeepers(),
    isAdmin ? getClientOptions({ limit: 500 }) : Promise.resolve(null),
  ]);

  if (!movementsRes.success || !storesRes.success || !keepersRes.success) {
    return (
      <div dir="rtl" lang="ar">
        <h1 className="text-2xl font-bold text-brand-dark">المستودعات</h1>
        <p className="mt-3 text-red-600">
          تعذر تحميل البيانات. تأكد من تسجيل الدخول وإعداد قاعدة البيانات.
        </p>
      </div>
    );
  }

  const clients = clientsRes?.success ? clientsRes.data : [];

  return (
    <StoresPageClient
      initialMovements={movementsRes.data as StoreMovementRow[]}
      stores={storesRes.data}
      keepers={keepersRes.data}
      isAdmin={isAdmin}
      clients={clients}
    />
  );
}
