import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { getDashboardAccess } from "@/backend/auth-utils";
import { getLocaleFromCookies } from "@/i18n/get-locale";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocaleFromCookies();
  return {
    title: locale === "ar" ? "لوحة التحكم" : "Dashboard",
  };
}

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const access = await getDashboardAccess();
  if (!access) redirect("/login");
  return (
    <DashboardShell role={access.role} permissions={access.permissions}>
      {children}
    </DashboardShell>
  );
}
