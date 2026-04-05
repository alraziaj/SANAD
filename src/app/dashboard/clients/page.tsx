import { getClients } from "@/backend/actions/client-actions";
import { ClientsPageClient } from "./clients-page-client";

export default async function DashboardClientsPage() {
  const res = await getClients({ limit: 500 });

  if (!res.success) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-brand-dark">العملاء</h1>
        <p className="mt-3 text-red-600">
          تعذر تحميل البيانات. تأكد من تسجيل الدخول وإعداد قاعدة البيانات.
        </p>
      </div>
    );
  }

  return <ClientsPageClient initialClients={res.data.data} />;
}
