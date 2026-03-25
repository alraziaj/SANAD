"use server";

import { prisma } from "@/lib/prisma";
import { settingsSchema } from "@/lib/validations/settings";
import { requireSession } from "@/lib/auth-utils";

export async function getSettings() {
  await requireSession();

  let settings = await prisma.companySettings.findFirst();

  if (!settings) {
    settings = await prisma.companySettings.create({ data: {} });
  }

  return { success: true as const, data: settings };
}

export async function updateSettings(data: unknown) {
  await requireSession();

  const parsed = settingsSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.errors[0].message };
  }

  let settings = await prisma.companySettings.findFirst();

  if (!settings) {
    settings = await prisma.companySettings.create({ data: parsed.data });
  } else {
    settings = await prisma.companySettings.update({
      where: { id: settings.id },
      data: parsed.data,
    });
  }

  return { success: true as const, data: settings };
}
