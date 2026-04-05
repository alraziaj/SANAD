"use server";

import { prisma } from "@/backend/prisma";
import { requireSession } from "@/backend/auth-utils";
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import { storeSchema } from "@/frontend/validations/store";

async function approvedCountrySet(): Promise<Set<string>> {
  const s = await prisma.companySettings.findFirst();
  const list = parseOperatingCountries(s?.operatingCountries);
  return new Set(list);
}

export async function getStores() {
  const session = await requireSession();

  const stores = await prisma.store.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
  });

  return { success: true as const, data: stores };
}

export async function createStore(data: unknown) {
  const session = await requireSession();

  const parsed = storeSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const approved = await approvedCountrySet();
  if (approved.size === 0) {
    return {
      success: false as const,
      error: "أضف دولاً معتمدة من الإعدادات قبل إضافة مستودع.",
    };
  }
  if (!approved.has(parsed.data.country)) {
    return {
      success: false as const,
      error: `الدولة «${parsed.data.country}» ليست من القائمة المعتمدة في الإعدادات.`,
    };
  }

  const store = await prisma.store.create({
    data: {
      country: parsed.data.country,
      city: parsed.data.city,
      googleMapsUrl: parsed.data.googleMapsUrl.trim(),
      notes: parsed.data.notes?.trim() ? parsed.data.notes.trim() : null,
      userId: session.user.id,
    },
  });

  return { success: true as const, data: store };
}

export async function updateStore(id: string, data: unknown) {
  const session = await requireSession();

  const parsed = storeSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const existing = await prisma.store.findFirst({
    where: { id, userId: session.user.id },
  });
  if (!existing) {
    return { success: false as const, error: "المستودع غير موجود." };
  }

  const approved = await approvedCountrySet();
  if (approved.size === 0) {
    return {
      success: false as const,
      error: "أضف دولاً معتمدة من الإعدادات قبل تعديل المستودع.",
    };
  }
  if (!approved.has(parsed.data.country)) {
    return {
      success: false as const,
      error: `الدولة «${parsed.data.country}» ليست من القائمة المعتمدة في الإعدادات.`,
    };
  }

  const store = await prisma.store.update({
    where: { id },
    data: {
      country: parsed.data.country,
      city: parsed.data.city,
      googleMapsUrl: parsed.data.googleMapsUrl.trim(),
      notes: parsed.data.notes?.trim() ? parsed.data.notes.trim() : null,
    },
  });

  return { success: true as const, data: store };
}

export async function deleteStore(id: string) {
  const session = await requireSession();

  const existing = await prisma.store.findFirst({
    where: { id, userId: session.user.id },
  });
  if (!existing) {
    return { success: false as const, error: "المستودع غير موجود." };
  }

  await prisma.store.delete({ where: { id } });
  return { success: true as const };
}
