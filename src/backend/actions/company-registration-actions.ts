"use server";

import { hashPassword, verifyPassword } from "better-auth/crypto";
import { z } from "zod";
import { prisma } from "@/backend/prisma";
import { getOwnerUserId, requireSession } from "@/backend/auth-utils";
import { CompanyRegistrationStatus, UserRole } from "@/generated/prisma/client";
import {
  currencyForRegistrationCountry,
  registrationCountryByCode,
  REGISTRATION_COUNTRIES,
} from "@/frontend/constants/registration-countries";
import {
  isValidUsername,
  normalizeUsername,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_PATTERN,
} from "@/frontend/constants/username";

const countryCodes = REGISTRATION_COUNTRIES.map((c) => c.code) as [string, ...string[]];

const usernameSchema = z
  .string()
  .trim()
  .min(USERNAME_MIN_LENGTH)
  .max(USERNAME_MAX_LENGTH)
  .regex(USERNAME_PATTERN, "اسم المستخدم أحرف أو أرقام فقط بدون مسافات أو رموز.");

const registrationSchema = z.object({
  countryCode: z.enum(countryCodes),
  companyName: z.string().trim().min(1).max(200),
  username: usernameSchema,
  taxNumber: z.string().trim().min(1).max(100),
  commercialRegistration: z.string().trim().min(1).max(100),
  businessAddress: z.string().trim().min(1).max(500),
  nationalAddress: z.string().trim().min(1).max(500),
  phone: z.string().trim().min(3).max(40),
  mobile: z.string().trim().min(3).max(40),
  email: z.string().trim().email().max(200),
  businessType: z.string().trim().min(1).max(200),
});

function normalizePhone(phone: string) {
  return phone.replace(/\s+/g, "").trim();
}

export type CompanyRegistrationRow = {
  id: string;
  companyName: string;
  username: string;
  taxNumber: string;
  commercialRegistration: string;
  businessAddress: string;
  nationalAddress: string;
  phone: string;
  mobile: string;
  email: string;
  businessType: string;
  countryCode: string;
  countryName: string;
  currency: string;
  status: CompanyRegistrationStatus;
  declineReason: string | null;
  approvedUserId: string | null;
  createdAt: string;
  reviewedAt: string | null;
};

function mapRequest(r: {
  id: string;
  companyName: string;
  username: string;
  taxNumber: string;
  commercialRegistration: string;
  businessAddress: string;
  nationalAddress: string;
  phone: string;
  mobile: string;
  email: string;
  businessType: string;
  countryCode: string;
  countryName: string;
  currency: string;
  status: CompanyRegistrationStatus;
  declineReason: string | null;
  approvedUserId: string | null;
  createdAt: Date;
  reviewedAt: Date | null;
}): CompanyRegistrationRow {
  return {
    id: r.id,
    companyName: r.companyName,
    username: r.username,
    taxNumber: r.taxNumber,
    commercialRegistration: r.commercialRegistration,
    businessAddress: r.businessAddress,
    nationalAddress: r.nationalAddress,
    phone: r.phone,
    mobile: r.mobile,
    email: r.email,
    businessType: r.businessType,
    countryCode: r.countryCode,
    countryName: r.countryName,
    currency: r.currency,
    status: r.status,
    declineReason: r.declineReason,
    approvedUserId: r.approvedUserId,
    createdAt: r.createdAt.toISOString(),
    reviewedAt: r.reviewedAt?.toISOString() ?? null,
  };
}

export async function checkUsernameAvailability(rawUsername: string) {
  const username = normalizeUsername(rawUsername);
  if (!isValidUsername(username)) {
    return {
      success: true as const,
      available: false,
      error: "اسم المستخدم: أحرف أو أرقام فقط، بدون مسافات أو _ ، و3 أحرف على الأقل.",
    };
  }

  const [userHit, pendingHit, profileHit] = await Promise.all([
    prisma.user.findUnique({ where: { username }, select: { id: true } }),
    prisma.companyRegistrationRequest.findFirst({
      where: {
        username,
        status: CompanyRegistrationStatus.PENDING,
      },
      select: { id: true },
    }),
    prisma.companyProfile.findFirst({
      where: { username },
      select: { id: true },
    }),
  ]);

  if (userHit || pendingHit || profileHit) {
    return { success: true as const, available: false, error: "اسم المستخدم غير متاح." };
  }

  return { success: true as const, available: true as const };
}

export async function submitCompanyRegistration(data: unknown) {
  const parsed = registrationSchema.safeParse(data);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Validation error",
    };
  }

  const country = registrationCountryByCode(parsed.data.countryCode);
  if (!country) {
    return { success: false as const, error: "الدولة غير صالحة." };
  }

  const username = normalizeUsername(parsed.data.username);
  const phone = normalizePhone(parsed.data.phone);
  const email = parsed.data.email.trim().toLowerCase();
  const currency = currencyForRegistrationCountry(country.code);

  const availability = await checkUsernameAvailability(username);
  if (!availability.available) {
    return { success: false as const, error: availability.error ?? "اسم المستخدم غير متاح." };
  }

  const existingPending = await prisma.companyRegistrationRequest.findFirst({
    where: {
      status: CompanyRegistrationStatus.PENDING,
      OR: [{ phone }, { email }],
    },
  });
  if (existingPending) {
    return {
      success: false as const,
      error: "يوجد طلب قيد المراجعة بنفس رقم الهاتف أو البريد الإلكتروني.",
    };
  }

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    return {
      success: false as const,
      error: "هذا الحساب موجود مسبقاً. سجّل الدخول من /user.",
    };
  }

  const row = await prisma.companyRegistrationRequest.create({
    data: {
      companyName: parsed.data.companyName,
      username,
      taxNumber: parsed.data.taxNumber,
      commercialRegistration: parsed.data.commercialRegistration,
      businessAddress: parsed.data.businessAddress,
      nationalAddress: parsed.data.nationalAddress,
      phone,
      mobile: normalizePhone(parsed.data.mobile),
      email,
      businessType: parsed.data.businessType,
      countryCode: country.code,
      countryName: country.nameAr,
      currency,
      status: CompanyRegistrationStatus.PENDING,
    },
  });

  return { success: true as const, id: row.id };
}

export async function listCompanyRegistrations(status?: CompanyRegistrationStatus | "ALL") {
  const where = !status || status === "ALL" ? {} : { status };

  const rows = await prisma.companyRegistrationRequest.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return { success: true as const, data: rows.map(mapRequest) };
}

export async function declineCompanyRegistration(id: string, reason?: string) {
  const row = await prisma.companyRegistrationRequest.findUnique({ where: { id } });
  if (!row) return { success: false as const, error: "الطلب غير موجود." };
  if (row.status !== CompanyRegistrationStatus.PENDING) {
    return { success: false as const, error: "تمت مراجعة هذا الطلب مسبقاً." };
  }

  const updated = await prisma.companyRegistrationRequest.update({
    where: { id },
    data: {
      status: CompanyRegistrationStatus.DECLINED,
      declineReason: reason?.trim() || null,
      reviewedAt: new Date(),
    },
  });

  return { success: true as const, data: mapRequest(updated) };
}

export async function approveCompanyRegistration(id: string) {
  const row = await prisma.companyRegistrationRequest.findUnique({ where: { id } });
  if (!row) return { success: false as const, error: "الطلب غير موجود." };
  if (row.status !== CompanyRegistrationStatus.PENDING) {
    return { success: false as const, error: "تمت مراجعة هذا الطلب مسبقاً." };
  }

  const username = normalizeUsername(row.username || "");
  if (!isValidUsername(username)) {
    return { success: false as const, error: "اسم المستخدم في الطلب غير صالح." };
  }

  const email = row.email.trim().toLowerCase();
  const password = `${username}1234`;

  const existingUser =
    (await prisma.user.findUnique({ where: { username } })) ||
    (await prisma.user.findUnique({ where: { email } }));
  if (existingUser) {
    return {
      success: false as const,
      error: "يوجد مستخدم بنفس اسم المستخدم أو البريد. ارفض الطلب أو صحّح البيانات.",
    };
  }

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: row.companyName,
        email,
        emailVerified: true,
        role: UserRole.ADMIN,
        username,
        permissions: "",
      },
      select: { id: true, username: true, email: true, name: true },
    });

    await tx.account.create({
      data: {
        userId: user.id,
        accountId: user.id,
        providerId: "credential",
        password: await hashPassword(password),
      },
    });

    await tx.companyProfile.create({
      data: {
        userId: user.id,
        companyName: row.companyName,
        username,
        taxNumber: row.taxNumber,
        commercialRegistration: row.commercialRegistration,
        businessAddress: row.businessAddress,
        nationalAddress: row.nationalAddress,
        phone: row.phone,
        mobile: row.mobile,
        email,
        businessType: row.businessType,
        countryCode: row.countryCode,
        countryName: row.countryName,
        currency: row.currency,
      },
    });

    const updated = await tx.companyRegistrationRequest.update({
      where: { id },
      data: {
        status: CompanyRegistrationStatus.APPROVED,
        approvedUserId: user.id,
        reviewedAt: new Date(),
      },
    });

    return { user, request: updated };
  });

  return {
    success: true as const,
    data: mapRequest(result.request),
    credentials: {
      username,
      password,
      loginPath: `/user?u=${encodeURIComponent(username)}`,
    },
  };
}

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

export async function changeOwnPassword(data: unknown) {
  let session: Awaited<ReturnType<typeof requireSession>>;
  try {
    session = await requireSession();
  } catch {
    return { success: false as const, error: "Unauthorized" };
  }

  const parsed = changePasswordSchema.safeParse(data);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Validation error",
    };
  }

  const account = await prisma.account.findFirst({
    where: { userId: session.user.id, providerId: "credential" },
  });
  if (!account?.password) {
    return { success: false as const, error: "لا يمكن تغيير كلمة المرور لهذا الحساب." };
  }

  const ok = await verifyPassword({
    hash: account.password,
    password: parsed.data.currentPassword,
  });
  if (!ok) {
    return { success: false as const, error: "كلمة المرور الحالية غير صحيحة." };
  }

  await prisma.account.update({
    where: { id: account.id },
    data: { password: await hashPassword(parsed.data.newPassword) },
  });

  return { success: true as const };
}

export type CompanyProfileDto = {
  id: string;
  companyName: string;
  username: string;
  taxNumber: string;
  commercialRegistration: string;
  businessAddress: string;
  nationalAddress: string;
  phone: string;
  mobile: string;
  email: string;
  businessType: string;
  countryCode: string;
  countryName: string;
  currency: string;
  logoUrl: string | null;
};

function mapProfile(p: {
  id: string;
  companyName: string;
  username: string;
  taxNumber: string;
  commercialRegistration: string;
  businessAddress: string;
  nationalAddress: string;
  phone: string;
  mobile: string;
  email: string;
  businessType: string;
  countryCode: string;
  countryName: string;
  currency: string;
  logoStorageKey: string | null;
}): CompanyProfileDto {
  return {
    id: p.id,
    companyName: p.companyName,
    username: p.username,
    taxNumber: p.taxNumber,
    commercialRegistration: p.commercialRegistration,
    businessAddress: p.businessAddress,
    nationalAddress: p.nationalAddress,
    phone: p.phone,
    mobile: p.mobile,
    email: p.email,
    businessType: p.businessType,
    countryCode: p.countryCode,
    countryName: p.countryName,
    currency: p.currency,
    logoUrl: p.logoStorageKey ? `/api/company-logo?t=${Date.now()}` : null,
  };
}

export async function getCompanyProfile() {
  try {
    const ownerId = await getOwnerUserId();
    const profile = await prisma.companyProfile.findUnique({ where: { userId: ownerId } });
    if (!profile) return { success: true as const, data: null };

    let username = profile.username;
    if (!username) {
      const user = await prisma.user.findUnique({
        where: { id: ownerId },
        select: { username: true },
      });
      username = user?.username ?? "";
    }

    return { success: true as const, data: mapProfile({ ...profile, username }) };
  } catch {
    return { success: false as const, error: "Unauthorized" };
  }
}

export async function setCompanyLogoStorageKey(storageKey: string | null) {
  try {
    const ownerId = await getOwnerUserId();
    const profile = await prisma.companyProfile.findUnique({ where: { userId: ownerId } });
    if (!profile) {
      return { success: false as const, error: "لا يوجد ملف شركة مرتبط بهذا الحساب." };
    }
    const updated = await prisma.companyProfile.update({
      where: { userId: ownerId },
      data: { logoStorageKey: storageKey },
    });
    return { success: true as const, data: mapProfile(updated) };
  } catch {
    return { success: false as const, error: "Unauthorized" };
  }
}
