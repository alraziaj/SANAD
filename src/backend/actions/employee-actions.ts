"use server";

import { z } from "zod";
import { hashPassword } from "better-auth/crypto";
import { prisma } from "@/backend/prisma";
import { getDashboardAccess, requireAdmin, parsePermissions } from "@/backend/auth-utils";
import { resolveEmployeeEmail } from "@/backend/employee-email";
import { UserRole } from "@/generated/prisma/client";

const PERMISSION_KEYS = [
  "home",
  "stats",
  "clients",
  "orders",
  "quotations",
  "invoices",
  "purchases",
  "purchase-orders",
  "notes",
  "shipments",
  "stores",
  "emails",
  "letters",
  "qr-code",
  "trash",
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

const optionalEmailField = z
  .string()
  .trim()
  .max(200)
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine((v) => v === null || z.email().safeParse(v).success, {
    message: "بريد إلكتروني غير صالح.",
  });

const employeeBaseFields = {
  name: z.string().trim().min(2).max(200),
  email: optionalEmailField,
  username: z.string().trim().min(2).max(100),
  position: z.string().trim().max(200).optional().nullable(),
  placeOfWork: z.string().trim().max(500).optional().nullable(),
  permissions: z.array(z.enum(PERMISSION_KEYS)).default([]),
  assignedStoreId: z.string().trim().optional().nullable(),
  image: imageField,
};

function refineWarehouseKeeper<T extends z.ZodTypeAny>(schema: T) {
  return schema.superRefine((data, ctx) => {
    const perms = (data as { permissions: PermissionKey[] }).permissions;
    if (!perms.includes("stores")) return;

    const country = (data as { placeOfWork?: string | null }).placeOfWork?.trim();
    if (!country) {
      ctx.addIssue({
        code: "custom",
        message: "اختر دولة العمل لأمين المستودع.",
        path: ["placeOfWork"],
      });
    } else if (country.includes(",")) {
      ctx.addIssue({
        code: "custom",
        message: "أمين المستودع يعمل في دولة واحدة فقط.",
        path: ["placeOfWork"],
      });
    }

    const storeId = (data as { assignedStoreId?: string | null }).assignedStoreId?.trim();
    if (!storeId) {
      ctx.addIssue({
        code: "custom",
        message: "اختر المستودع المخصص لأمين المستودع.",
        path: ["assignedStoreId"],
      });
    }
  });
}

const employeeSchema = refineWarehouseKeeper(
  z.object({
    ...employeeBaseFields,
    password: z.string().min(6).max(100),
  }),
);

const employeeUpdateSchema = refineWarehouseKeeper(
  z.object({
    ...employeeBaseFields,
    /** Empty string means "leave password unchanged". */
    password: z.string().max(100).optional().default(""),
  }),
);

export type EmployeeListRow = {
  id: string;
  name: string;
  email: string;
  username: string | null;
  position: string | null;
  placeOfWork: string | null;
  assignedStoreId: string | null;
  assignedStore: { id: string; name: string; country: string; city: string } | null;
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
  assignedStoreId: string | null;
  assignedStore: { id: string; name: string; country: string; city: string } | null;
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
    assignedStoreId: u.assignedStoreId,
    assignedStore: u.assignedStore,
    permissions: parsePermissions(u.permissions),
    role: u.role,
    createdAt: u.createdAt.toISOString(),
    image: u.image,
  };
}

async function validateAssignedStore(
  adminId: string,
  permissions: readonly PermissionKey[],
  placeOfWork: string | null | undefined,
  assignedStoreId: string | null | undefined,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!permissions.includes("stores")) return { ok: true };

  const storeId = assignedStoreId?.trim();
  const country = placeOfWork?.trim();
  if (!storeId || !country) {
    return { ok: false, error: "دولة العمل والمستودع مطلوبان لأمين المستودع." };
  }

  const store = await prisma.store.findFirst({
    where: { id: storeId, userId: adminId },
    select: { id: true, country: true },
  });
  if (!store) {
    return { ok: false, error: "المستودع المختار غير موجود." };
  }
  if (store.country !== country) {
    return { ok: false, error: "المستودع لا يتبع الدولة المختارة." };
  }

  return { ok: true };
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

  const {
    name,
    email,
    password,
    username,
    position,
    placeOfWork,
    permissions,
    assignedStoreId,
    image,
  } = parsed.data;

  const storeCheck = await validateAssignedStore(
    adminAccess.userId,
    permissions,
    placeOfWork,
    assignedStoreId,
  );
  if (!storeCheck.ok) return { success: false as const, error: storeCheck.error };

  const finalEmail = resolveEmployeeEmail(email, username, adminAccess.userId);

  const existingEmail = await prisma.user.findUnique({ where: { email: finalEmail } });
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
      email: finalEmail,
      emailVerified: true,
      role: UserRole.USER,
      username,
      position: position?.trim() || null,
      placeOfWork: placeOfWork?.trim() || null,
      permissions: serializePermissions(permissions),
      assignedStoreId: permissions.includes("stores")
        ? assignedStoreId?.trim() || null
        : null,
      image: image ?? null,
      // `adminId` exists in the DB/schema, but some generated client typings omit it in create inputs.
      // Keep runtime behavior correct while unblocking typecheck in production builds.
      adminId: adminAccess.userId,
    } as any,
    select: {
      id: true,
      name: true,
      email: true,
      username: true,
      position: true,
      placeOfWork: true,
      assignedStoreId: true,
      assignedStore: { select: { id: true, name: true, country: true, city: true } },
      permissions: true,
      role: true,
      createdAt: true,
      image: true,
    },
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
      assignedStoreId: true,
      assignedStore: { select: { id: true, name: true, country: true, city: true } },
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
    select: { id: true, role: true, adminId: true },
  });
  if (!target) return { success: false as const, error: "الموظف غير موجود." };
  if (target.role === UserRole.ADMIN) {
    return { success: false as const, error: "لا يمكن تعديل مستخدم بصلاحيات مدير من هذه الشاشة." };
  }

  const parsed = employeeUpdateSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const {
    name,
    email,
    password,
    username,
    position,
    placeOfWork,
    permissions,
    assignedStoreId,
    image,
  } = parsed.data;

  const adminAccess = await getDashboardAccess();
  if (!adminAccess) return { success: false as const, error: "Unauthorized" };

  const storeCheck = await validateAssignedStore(
    adminAccess.userId,
    permissions,
    placeOfWork,
    assignedStoreId,
  );
  if (!storeCheck.ok) return { success: false as const, error: storeCheck.error };

  if (password && password.length > 0 && password.length < 6) {
    return { success: false as const, error: "كلمة المرور يجب ألا تقل عن 6 أحرف." };
  }

  const ownerAdminId = target.adminId ?? adminAccess.userId;
  const finalEmail = resolveEmployeeEmail(email, username, ownerAdminId);

  const emailClash = await prisma.user.findFirst({
    where: { email: finalEmail, NOT: { id } },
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
      email: finalEmail,
      username,
      position: position?.trim() || null,
      placeOfWork: placeOfWork?.trim() || null,
      permissions: serializePermissions(permissions),
      assignedStoreId: permissions.includes("stores")
        ? assignedStoreId?.trim() || null
        : null,
      image: image === undefined ? undefined : image,
    },
    select: {
      id: true,
      name: true,
      email: true,
      username: true,
      position: true,
      placeOfWork: true,
      assignedStoreId: true,
      assignedStore: { select: { id: true, name: true, country: true, city: true } },
      permissions: true,
      role: true,
      createdAt: true,
      image: true,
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
