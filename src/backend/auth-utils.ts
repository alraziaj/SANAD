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
  if (access.role !== UserRole.ADMIN) redirect("/dashboard");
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
    redirect(isStoresOnlyAccess(access) ? "/dashboard/stores" : "/dashboard");
  }
  return access;
}
