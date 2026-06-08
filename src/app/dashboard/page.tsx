import { getDashboardStats } from "@/backend/actions/stats-actions";
import { getDashboardAccess, isStoresOnlyAccess } from "@/backend/auth-utils";
import { redirect } from "next/navigation";
import { HomePageClient } from "./home-page-client";

export default async function DashboardHomePage() {
  const access = await getDashboardAccess();
  if (access && isStoresOnlyAccess(access)) {
    redirect("/dashboard/stores");
  }

  const statsRes = await getDashboardStats({ preset: "month" });
  return (
    <div dir="rtl" lang="ar">
      <h1 className="text-2xl font-bold tracking-tight text-brand-dark sm:text-3xl">الرئيسية</h1>
      {statsRes.success ? <HomePageClient initialStats={statsRes.data} /> : null}
    </div>
  );
}
