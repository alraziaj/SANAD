"use server";

import { prisma } from "@/backend/prisma";
import { settingsSchema } from "@/frontend/validations/settings";
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import { getOwnerUserId, requireSession } from "@/backend/auth-utils";

export async function getSettings() {
  await requireSession();

  let settings = await prisma.companySettings.findFirst();

  if (!settings) {
    settings = await prisma.companySettings.create({ data: {} });
  }

  // Per-tenant main currency from company registration/profile (not fixed BH/SA).
  try {
    const ownerId = await getOwnerUserId();
    const profile = await prisma.companyProfile.findUnique({
      where: { userId: ownerId },
      select: { currency: true },
    });
    if (profile?.currency) {
      return {
        success: true as const,
        data: {
          ...settings,
          defaultCurrency: profile.currency,
          statsBaseCurrency: profile.currency,
        },
      };
    }
  } catch {
    /* session without owner — return raw settings */
  }

  return { success: true as const, data: settings };
}

export async function updateSettings(data: unknown) {
  await requireSession();

  const parsed = settingsSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const payload = { ...parsed.data };
  if (payload.operatingCountries) {
    const trimmed = payload.operatingCountries.map((s) => s.trim()).filter(Boolean);
    payload.operatingCountries = [...new Set(trimmed)];
  }

  let settings = await prisma.companySettings.findFirst();

  if (!settings) {
    settings = await prisma.companySettings.create({ data: payload });
  } else {
    settings = await prisma.companySettings.update({
      where: { id: settings.id },
      data: payload,
    });
  }

  return { success: true as const, data: settings };
}

/** أسماء الدول المعتمدة (كما في الإعدادات) للتحقق من عروض الأسعار والفواتير. */
export async function getOperatingCountriesList() {
  await requireSession();
  const s = await prisma.companySettings.findFirst();
  return { success: true as const, data: parseOperatingCountries(s?.operatingCountries) };
}
