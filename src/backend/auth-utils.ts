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
    select: { id: true, role: true, permissions: true },
  });
  if (!user) return null;
  return {
    userId: user.id,
    role: user.role,
    permissions: parsePermissions(user.permissions),
  };
}

export function parsePermissions(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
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
  if (!access.permissions.includes(permission)) redirect("/dashboard");
  return access;
}
