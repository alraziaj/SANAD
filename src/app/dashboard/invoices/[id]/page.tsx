import { redirect } from "next/navigation";
import { requirePermissionOrRedirect } from "@/backend/auth-utils";

export default async function DashboardInvoiceDeepLinkPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermissionOrRedirect("invoices");
  const { id } = await params;
  if (!id?.trim()) redirect("/dashboard/invoices");
  redirect(`/dashboard/invoices?open=${encodeURIComponent(id.trim())}`);
}
