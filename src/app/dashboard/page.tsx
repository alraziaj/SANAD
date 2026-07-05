import { getDashboardStats } from "@/backend/actions/stats-actions";
import { requirePermissionOrRedirect } from "@/backend/auth-utils";
import { HomePageClient } from "./home-page-client";

export default async function DashboardHomePage() {
  await requirePermissionOrRedirect("home");

  const statsRes = await getDashboardStats({ preset: "month" });
  return (
    <div dir="rtl" lang="ar">
      <h1 className="text-2xl font-bold tracking-tight text-brand-dark sm:text-3xl">الرئيسية</h1>
      {statsRes.success ? <HomePageClient initialStats={statsRes.data} /> : null}
    </div>
  );
}
