import { requirePermissionOrRedirect } from "@/backend/auth-utils";
import { QrCodePageClient } from "./qr-code-page-client";

export default async function DashboardQrCodePage() {
  await requirePermissionOrRedirect("qr-code");
  return <QrCodePageClient />;
}
