import { getClients } from "@/backend/actions/client-actions";
<<<<<<< HEAD
import { ClientsPageClient } from "./clients-page-client";

export default async function DashboardClientsPage() {
  const res = await getClients({ limit: 500 });

  if (!res.success) {
=======
import { getOperatingCountriesList } from "@/backend/actions/settings-actions";
import { ClientsPageClient } from "./clients-page-client";

export default async function DashboardClientsPage() {
  const [res, countriesRes] = await Promise.all([getClients({ limit: 500 }), getOperatingCountriesList()]);

  if (!res.success || !countriesRes.success) {
>>>>>>> refs/remotes/origin/main
    return (
      <div>
        <h1 className="text-2xl font-bold text-brand-dark">العملاء</h1>
        <p className="mt-3 text-red-600">
          تعذر تحميل البيانات. تأكد من تسجيل الدخول وإعداد قاعدة البيانات.
        </p>
      </div>
    );
  }

<<<<<<< HEAD
  return <ClientsPageClient initialClients={res.data.data} />;
=======
  return <ClientsPageClient initialClients={res.data.data} operatingCountries={countriesRes.data} />;
>>>>>>> refs/remotes/origin/main
}
