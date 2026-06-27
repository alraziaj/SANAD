import { getClientsForEmail } from "@/backend/actions/client-actions";
import { getEmailTemplates } from "@/backend/actions/email-template-actions";
import { requirePermissionOrRedirect } from "@/backend/auth-utils";
import { EmailsPageClient } from "./emails-page-client";

export default async function DashboardEmailsPage() {
  await requirePermissionOrRedirect("emails");

  const [templatesRes, clientsRes] = await Promise.all([
    getEmailTemplates(),
    getClientsForEmail({ limit: 1000 }),
  ]);

  if (!templatesRes.success || !clientsRes.success) {
    return (
      <div dir="rtl" lang="ar">
        <h1 className="text-2xl font-bold text-brand-dark">البريد الإلكتروني</h1>
        <p className="mt-3 text-red-600">تعذر تحميل البيانات. تأكد من تسجيل الدخول وإعداد قاعدة البيانات.</p>
      </div>
    );
  }

  return (
    <EmailsPageClient
      initialTemplates={templatesRes.data}
      clients={clientsRes.data}
    />
  );
}
