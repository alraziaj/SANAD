<<<<<<< HEAD
export default function DashboardStatsPage() {
  return (
    <div>
      <h1 className="text-2xl font-bold text-brand-dark">الإحصائيات</h1>
      <p className="mt-3 text-gray-600">سيتم عرض المؤشرات والرسوم البيانية هنا لاحقاً.</p>
    </div>
  );
=======
import { getDashboardStats } from "@/backend/actions/stats-actions";
import { StatsPageClient } from "./stats-page-client";

export default async function DashboardStatsPage() {
  const res = await getDashboardStats({ preset: "month" });

  if (!res.success) {
    return (
      <div dir="rtl" lang="ar">
        <h1 className="text-2xl font-bold text-brand-dark">الإحصائيات</h1>
        <p className="mt-3 text-red-600">
          تعذر تحميل الإحصائيات. تأكد من تسجيل الدخول وإعداد قاعدة البيانات.
        </p>
        <p className="mt-2 text-sm text-gray-600">{res.error}</p>
      </div>
    );
  }

  return <StatsPageClient initial={res.data} />;
>>>>>>> refs/remotes/origin/main
}
