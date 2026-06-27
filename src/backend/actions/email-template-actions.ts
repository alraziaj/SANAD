"use server";

import { prisma } from "@/backend/prisma";
import { requireSession, getOwnerUserId } from "@/backend/auth-utils";
import { emailTemplateSchema } from "@/frontend/validations/email-template";

export async function getEmailTemplates() {
  await requireSession();
  const ownerId = await getOwnerUserId();

  const templates = await prisma.emailTemplate.findMany({
    where: { userId: ownerId },
    orderBy: { updatedAt: "desc" },
  });

  return { success: true as const, data: templates };
}

export async function createEmailTemplate(data: unknown) {
  await requireSession();
  const ownerId = await getOwnerUserId();

  const parsed = emailTemplateSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const template = await prisma.emailTemplate.create({
    data: { ...parsed.data, userId: ownerId },
  });

  return { success: true as const, data: template };
}

export async function updateEmailTemplate(id: string, data: unknown) {
  await requireSession();
  const ownerId = await getOwnerUserId();

  const parsed = emailTemplateSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  // Scope the update to the owner so an employee cannot touch another tenant's template.
  const existing = await prisma.emailTemplate.findFirst({
    where: { id, userId: ownerId },
    select: { id: true },
  });
  if (!existing) {
    return { success: false as const, error: "Template not found" };
  }

  const template = await prisma.emailTemplate.update({
    where: { id },
    data: parsed.data,
  });

  return { success: true as const, data: template };
}

export async function deleteEmailTemplate(id: string) {
  await requireSession();
  const ownerId = await getOwnerUserId();

  const existing = await prisma.emailTemplate.findFirst({
    where: { id, userId: ownerId },
    select: { id: true },
  });
  if (!existing) {
    return { success: false as const, error: "Template not found" };
  }

  await prisma.emailTemplate.delete({ where: { id } });
  return { success: true as const, data: { deleted: true } };
}
