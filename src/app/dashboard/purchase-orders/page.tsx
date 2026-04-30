import { requirePermissionOrRedirect } from "@/backend/auth-utils";
import { getPurchaseOrders } from "@/backend/actions/purchase-order-actions";
import { PurchaseOrdersPageClient } from "./purchase-orders-page-client";

export default async function PurchaseOrdersPage() {
  await requirePermissionOrRedirect("purchase-orders");

  const posRes = await getPurchaseOrders({ limit: 200 });

  if (!posRes.success) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-brand-dark">طلبات الشراء</h1>
        <p className="mt-3 text-red-600">تعذر تحميل البيانات. تأكد من تسجيل الدخول وإعداد قاعدة البيانات.</p>
      </div>
    );
  }

  return <PurchaseOrdersPageClient initialPurchaseOrders={posRes.data.data} />;
}
