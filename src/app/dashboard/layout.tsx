import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { getDashboardAccess } from "@/backend/auth-utils";
import { redirect } from "next/navigation";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const access = await getDashboardAccess();
  if (!access) redirect("/login");
  return (
    <DashboardShell role={access.role} permissions={access.permissions}>
      {children}
    </DashboardShell>
  );
}
