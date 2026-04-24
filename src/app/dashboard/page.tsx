import { getDashboardStats } from "@/backend/actions/stats-actions";
import { HomePageClient } from "./home-page-client";

export default async function DashboardHomePage() {
  const statsRes = await getDashboardStats({ preset: "month" });
  return (
    <div dir="rtl" lang="ar">
      <h1 className="text-2xl font-bold text-brand-dark">الرئيسية</h1>
      <p className="mt-3 leading-relaxed text-gray-600">
        مرحباً بك في لوحة تحكم تميّز. يمكنك إصدار التقارير أو اختيار قسم من القائمة الجانبية للبدء.
      </p>
      {statsRes.success ? <HomePageClient initialStats={statsRes.data} /> : null}
    </div>
  );
}
