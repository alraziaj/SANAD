"use server";

import { prisma } from "@/backend/prisma";

export async function resolveLoginEmail(loginId: string) {
  const trimmed = loginId.trim();
  if (!trimmed) {
    return { success: false as const, error: "أدخل اسم المستخدم أو البريد الإلكتروني." };
  }

  if (trimmed.includes("@")) {
    return { success: true as const, email: trimmed.toLowerCase() };
  }

  const user = await prisma.user.findFirst({
    where: { username: { equals: trimmed, mode: "insensitive" } },
    select: { email: true },
  });

  if (!user?.email) {
    return { success: false as const, error: "تعذّر تسجيل الدخول. تحقق من البيانات." };
  }

  return { success: true as const, email: user.email.toLowerCase() };
}
