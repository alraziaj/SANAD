"use server";

import { z } from "zod";
import { hashPassword } from "better-auth/crypto";
import { prisma } from "@/backend/prisma";
import { requireAdmin, parsePermissions } from "@/backend/auth-utils";
import { UserRole } from "@/generated/prisma/client";

const PERMISSION_KEYS = [
  "stats",
  "clients",
  "orders",
  "quotations",
  "invoices",
  "purchases",
  "notes",
  "shipments",
  "stores",
  "settings",
] as const;
type PermissionKey = (typeof PERMISSION_KEYS)[number];

/** data-URL image payload — capped at ~2 MB to keep User row reasonable. */
const imageField = z
  .string()
  .max(2_500_000)
  .regex(/^data:image\/(png|jpe?g|webp|gif);base64,/, "صيغة الصورة غير صالحة.")
  .optional()
  .nullable();

const employeeSchema = z.object({
  name: z.string().trim().min(2).max(200),
  email: z.string().trim().email().max(200),
  password: z.string().min(6).max(100),
  username: z.string().trim().min(2).max(100),
  position: z.string().trim().max(200).optional().nullable(),
  placeOfWork: z.string().trim().max(500).optional().nullable(),
  permissions: z.array(z.enum(PERMISSION_KEYS)).default([]),
  image: imageField,
});

const employeeUpdateSchema = z.object({
  name: z.string().trim().min(2).max(200),
  email: z.string().trim().email().max(200),
  /** Empty string means "leave password unchanged". */
  password: z.string().max(100).optional().default(""),
  username: z.string().trim().min(2).max(100),
  position: z.string().trim().max(200).optional().nullable(),
  placeOfWork: z.string().trim().max(500).optional().nullable(),
  permissions: z.array(z.enum(PERMISSION_KEYS)).default([]),
  image: imageField,
});

export type EmployeeListRow = {
  id: string;
  name: string;
  email: string;
  username: string | null;
  position: string | null;
  placeOfWork: string | null;
  permissions: string[];
  role: UserRole;
  createdAt: string;
  image: string | null;
};

function serializePermissions(perms: readonly PermissionKey[]): string {
  return Array.from(new Set(perms)).join(",");
}

function mapEmployee(u: {
  id: string;
  name: string;
  email: string;
  username: string | null;
  position: string | null;
  placeOfWork: string | null;
  permissions: string;
  role: UserRole;
  createdAt: Date;
  image: string | null;
}): EmployeeListRow {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    username: u.username,
    position: u.position,
    placeOfWork: u.placeOfWork,
    permissions: parsePermissions(u.permissions),
    role: u.role,
    createdAt: u.createdAt.toISOString(),
    image: u.image,
  };
}

export async function createEmployee(data: unknown) {
  let adminAccess: Awaited<ReturnType<typeof requireAdmin>>;
  try {
    adminAccess = await requireAdmin();
  } catch {
    return { success: false as const, error: "Unauthorized" };
  }

  const parsed = employeeSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const { name, email, password, username, position, placeOfWork, permissions, image } = parsed.data;

  const existingEmail = await prisma.user.findUnique({ where: { email } });
  if (existingEmail) {
    return { success: false as const, error: "البريد الإلكتروني مستخدم مسبقاً." };
  }

  const existingUsername = await prisma.user.findUnique({ where: { username } });
  if (existingUsername) {
    return { success: false as const, error: "اسم المستخدم مستخدم مسبقاً." };
  }

  const user = await prisma.user.create({
    data: {
      name,
      email,
      emailVerified: true,
      role: UserRole.USER,
      username,
      position: position?.trim() || null,
      placeOfWork: placeOfWork?.trim() || null,
      permissions: serializePermissions(permissions),
      image: image ?? null,
      // `adminId` exists in the DB/schema, but some generated client typings omit it in create inputs.
      // Keep runtime behavior correct while unblocking typecheck in production builds.
      adminId: adminAccess.userId,
    } as any,
  });

  await prisma.account.create({
    data: {
      userId: user.id,
      accountId: user.id,
      providerId: "credential",
      password: await hashPassword(password),
    },
  });

  return { success: true as const, data: mapEmployee(user) };
}

export async function listEmployees() {
  try {
    await requireAdmin();
  } catch {
    return { success: false as const, error: "Unauthorized" };
  }

  const users = await prisma.user.findMany({
    where: { role: UserRole.USER },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      email: true,
      username: true,
      position: true,
      placeOfWork: true,
      permissions: true,
      role: true,
      createdAt: true,
      image: true,
    },
  });

  return { success: true as const, data: users.map(mapEmployee) };
}

export async function updateEmployee(id: string, data: unknown) {
  try {
    await requireAdmin();
  } catch {
    return { success: false as const, error: "Unauthorized" };
  }

  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, role: true },
  });
  if (!target) return { success: false as const, error: "الموظف غير موجود." };
  if (target.role === UserRole.ADMIN) {
    return { success: false as const, error: "لا يمكن تعديل مستخدم بصلاحيات مدير من هذه الشاشة." };
  }

  const parsed = employeeUpdateSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const { name, email, password, username, position, placeOfWork, permissions, image } = parsed.data;

  if (password && password.length > 0 && password.length < 6) {
    return { success: false as const, error: "كلمة المرور يجب ألا تقل عن 6 أحرف." };
  }

  const emailClash = await prisma.user.findFirst({
    where: { email, NOT: { id } },
    select: { id: true },
  });
  if (emailClash) {
    return { success: false as const, error: "البريد الإلكتروني مستخدم مسبقاً." };
  }

  const usernameClash = await prisma.user.findFirst({
    where: { username, NOT: { id } },
    select: { id: true },
  });
  if (usernameClash) {
    return { success: false as const, error: "اسم المستخدم مستخدم مسبقاً." };
  }

  const updated = await prisma.user.update({
    where: { id },
    data: {
      name,
      email,
      username,
      position: position?.trim() || null,
      placeOfWork: placeOfWork?.trim() || null,
      permissions: serializePermissions(permissions),
      image: image === undefined ? undefined : image,
    },
  });

  if (password && password.length >= 6) {
    const existingAccount = await prisma.account.findFirst({
      where: { providerId: "credential", userId: id },
      select: { id: true },
    });
    const hashed = await hashPassword(password);
    if (existingAccount) {
      await prisma.account.update({
        where: { id: existingAccount.id },
        data: { password: hashed },
      });
    } else {
      await prisma.account.create({
        data: {
          userId: id,
          accountId: id,
          providerId: "credential",
          password: hashed,
        },
      });
    }
  }

  return { success: true as const, data: mapEmployee(updated) };
}

export async function deleteEmployee(id: string) {
  try {
    await requireAdmin();
  } catch {
    return { success: false as const, error: "Unauthorized" };
  }

  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, role: true },
  });
  if (!user) return { success: false as const, error: "الموظف غير موجود." };
  if (user.role === UserRole.ADMIN) {
    return { success: false as const, error: "لا يمكن حذف مستخدم بصلاحيات مدير من هذه الشاشة." };
  }

  await prisma.user.delete({ where: { id } });
  return { success: true as const };
}
