import { getCompanyProfile } from "@/backend/actions/company-registration-actions";
import { getDashboardStats } from "@/backend/actions/stats-actions";
import { requirePermissionOrRedirect } from "@/backend/auth-utils";
import { HomePageClient } from "./home-page-client";

export default async function DashboardHomePage() {
  await requirePermissionOrRedirect("home");

  const [statsRes, profileRes] = await Promise.all([
    getDashboardStats({ preset: "month" }),
    getCompanyProfile(),
  ]);

  const accountCurrency =
    (profileRes.success && profileRes.data?.currency?.trim()) ||
    (statsRes.success ? statsRes.data.displayCurrency : null) ||
    "SAR";
  const countryName =
    (profileRes.success && profileRes.data?.countryName?.trim()) || "";
  const countryCode =
    (profileRes.success && profileRes.data?.countryCode?.trim()) || "";

  return (
    <div dir="rtl" lang="ar">
      <h1 className="text-2xl font-bold tracking-tight text-brand-dark sm:text-3xl">الرئيسية</h1>
      {statsRes.success ? (
        <HomePageClient
          initialStats={statsRes.data}
          accountCurrency={accountCurrency.toUpperCase()}
          countryName={countryName}
          countryCode={countryCode.toUpperCase()}
        />
      ) : null}
    </div>
  );
}
