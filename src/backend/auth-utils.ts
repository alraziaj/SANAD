import { auth } from "./auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "./prisma";
import { UserRole } from "@/generated/prisma/client";

export async function getSession(requestHeaders?: Headers) {
  const session = await auth.api.getSession({
    headers: requestHeaders ?? (await headers()),
  });
  return session;
}

export async function requireSession(requestHeaders?: Headers) {
  const session = await getSession(requestHeaders);
  if (!session || !(session as unknown as { user?: { id?: string } }).user?.id) {
    throw new Error("Unauthorized");
  }
  return session;
}

export type DashboardAccess = {
  userId: string;
  role: UserRole;
  permissions: string[];
  placeOfWork: string | null;
  assignedStoreId: string | null;
};

/**
 * Loads the authoritative role + permissions from the DB (do not trust the session cookie —
 * an admin can update an employee's permissions mid-session and we need the fresh value).
 */
export async function getDashboardAccess(requestHeaders?: Headers): Promise<DashboardAccess | null> {
  const session = await getSession(requestHeaders);
  const userId = (session as unknown as { user?: { id?: string } })?.user?.id;
  if (!userId) return null;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      permissions: true,
      placeOfWork: true,
      adminId: true,
      assignedStoreId: true,
    },
  });
  if (!user) return null;
  return {
    userId: user.id,
    role: user.role,
    permissions: parsePermissions(user.permissions),
    placeOfWork: user.placeOfWork ?? null,
    assignedStoreId: user.assignedStoreId ?? null,
  };
}

/**
 * Returns the "owner" user ID for data access.
 * - ADMIN → own ID (the admin owns their data).
 * - Employee (USER) → their linked admin's ID (they work on the admin's data).
 */
export async function getOwnerUserId(requestHeaders?: Headers): Promise<string> {
  const session = await requireSession(requestHeaders);
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true, adminId: true },
  });
  if (!user) throw new Error("Unauthorized");
  if (user.role === UserRole.ADMIN) return user.id;
  if (!user.adminId) throw new Error("Employee account is not linked to an admin.");
  return user.adminId;
}

export function parsePermissions(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Employee with stores permission only — limited to warehouse tab. */
export function isStoresOnlyAccess(access: DashboardAccess): boolean {
  if (access.role === UserRole.ADMIN) return false;
  const p = access.permissions;
  return p.length === 1 && p[0] === "stores";
}

/** Order matches sidebar nav — used to pick a safe redirect for employees. */
const EMPLOYEE_LANDING_ROUTES: readonly { permission: string; href: string }[] = [
  { permission: "home", href: "/dashboard" },
  { permission: "stats", href: "/dashboard/stats" },
  { permission: "clients", href: "/dashboard/clients" },
  { permission: "orders", href: "/dashboard/orders" },
  { permission: "quotations", href: "/dashboard/quotations" },
  { permission: "invoices", href: "/dashboard/invoices" },
  { permission: "purchases", href: "/dashboard/purchases" },
  { permission: "purchase-orders", href: "/dashboard/purchase-orders" },
  { permission: "notes", href: "/dashboard/notes" },
  { permission: "shipments", href: "/dashboard/shipments" },
  { permission: "stores", href: "/dashboard/stores" },
  { permission: "emails", href: "/dashboard/emails" },
  { permission: "letters", href: "/dashboard/letters" },
  { permission: "qr-code", href: "/dashboard/qr-code" },
  { permission: "trash", href: "/dashboard/trash" },
  { permission: "settings", href: "/dashboard/settings" },
];

/** First dashboard section this employee is allowed to open (null if none assigned). */
export function getFirstAllowedDashboardPath(access: DashboardAccess): string | null {
  if (access.role === UserRole.ADMIN) return "/dashboard";
  if (isStoresOnlyAccess(access)) return "/dashboard/stores";
  for (const route of EMPLOYEE_LANDING_ROUTES) {
    if (access.permissions.includes(route.permission)) return route.href;
  }
  return null;
}

/** Throws `Unauthorized` for unauthenticated users, and `Forbidden` for non-admins. */
export async function requireAdmin(requestHeaders?: Headers): Promise<DashboardAccess> {
  const access = await getDashboardAccess(requestHeaders);
  if (!access) throw new Error("Unauthorized");
  if (access.role !== UserRole.ADMIN) throw new Error("Forbidden");
  return access;
}

/** Redirect-based admin guard for server components in the dashboard tree. */
export async function requireAdminOrRedirect(requestHeaders?: Headers): Promise<DashboardAccess> {
  const access = await getDashboardAccess(requestHeaders);
  if (!access) redirect("/login");
  if (access.role !== UserRole.ADMIN) redirect(getFirstAllowedDashboardPath(access) ?? "/login");
  return access;
}

/**
 * Redirect-based permission guard for server components. ADMINs always pass.
 * Non-admin USERs must have the specific permission key in their `permissions` string.
 */
export async function requirePermissionOrRedirect(
  permission: string,
  requestHeaders?: Headers,
): Promise<DashboardAccess> {
  const access = await getDashboardAccess(requestHeaders);
  if (!access) redirect("/login");
  if (access.role === UserRole.ADMIN) return access;
  if (!access.permissions.includes(permission)) {
    redirect(getFirstAllowedDashboardPath(access) ?? "/login");
  }
  return access;
}
