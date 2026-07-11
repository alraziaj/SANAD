"use server";

import { z } from "zod";
import { prisma } from "@/backend/prisma";
import { getOwnerUserId } from "@/backend/auth-utils";
import { InternalCompanyEntity, LetterLanguage } from "@/generated/prisma/client";

export const DEFAULT_LETTER_ADDRESSEE = "إلى من يهمه الأمر";

const createLetterSchema = z
  .object({
    language: z.nativeEnum(LetterLanguage).default(LetterLanguage.AR),
    companyEntity: z.nativeEnum(InternalCompanyEntity),
    addressee: z.string().trim().min(1).max(500).default(DEFAULT_LETTER_ADDRESSEE),
    title: z.string().trim().min(1).max(500),
    paragraph1: z.string().trim().min(1).max(10000),
    paragraph2: z.string().max(10000).optional().nullable(),
    paragraph3: z.string().max(10000).optional().nullable(),
    closing: z.string().max(5000).optional().nullable(),
    includeSignature: z.boolean().default(false),
    signerName: z.string().max(200).optional().nullable(),
    signerPosition: z.string().max(200).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (!data.includeSignature) return;
    if (data.signerName && data.signerName.trim().length > 200) {
      ctx.addIssue({ code: "custom", message: "الاسم طويل جداً", path: ["signerName"] });
    }
    if (data.signerPosition && data.signerPosition.trim().length > 200) {
      ctx.addIssue({ code: "custom", message: "المنصب طويل جداً", path: ["signerPosition"] });
    }
  });

export type LetterRow = {
  id: string;
  language: LetterLanguage;
  companyEntity: InternalCompanyEntity;
  addressee: string;
  title: string;
  paragraph1: string;
  paragraph2: string | null;
  paragraph3: string | null;
  closing: string | null;
  includeSignature: boolean;
  signerName: string | null;
  signerPosition: string | null;
  createdAt: Date;
  updatedAt: Date;
};

function normalizeOptionalText(value: string | null | undefined): string | null {
  if (value == null) return null;
  const t = value.trim();
  return t.length > 0 ? t : null;
}

async function saveAddresseeOptionIfNeeded(ownerId: string, addressee: string) {
  const trimmed = addressee.trim();
  if (!trimmed || trimmed === DEFAULT_LETTER_ADDRESSEE) return;
  await prisma.letterAddresseeOption.upsert({
    where: { userId_value: { userId: ownerId, value: trimmed } },
    create: { userId: ownerId, value: trimmed },
    update: {},
  });
}

export async function getLetters({ limit = 200 }: { limit?: number } = {}) {
  try {
    const ownerId = await getOwnerUserId();
    const rows = await prisma.letter.findMany({
      where: { userId: ownerId },
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(limit, 1), 500),
      select: {
        id: true,
        language: true,
        companyEntity: true,
        addressee: true,
        title: true,
        paragraph1: true,
        paragraph2: true,
        paragraph3: true,
        closing: true,
        includeSignature: true,
        signerName: true,
        signerPosition: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return { success: true as const, data: rows };
  } catch {
    return { success: false as const, error: "تعذر تحميل الخطابات" };
  }
}

export async function getLetterAddresseeOptions() {
  try {
    const ownerId = await getOwnerUserId();
    const rows = await prisma.letterAddresseeOption.findMany({
      where: { userId: ownerId },
      orderBy: { createdAt: "desc" },
      select: { value: true },
      take: 100,
    });
    const values = rows.map((r) => r.value);
    if (!values.includes(DEFAULT_LETTER_ADDRESSEE)) {
      values.unshift(DEFAULT_LETTER_ADDRESSEE);
    }
    return { success: true as const, data: values };
  } catch {
    return { success: false as const, error: "تعذر تحميل خيارات المخاطب" };
  }
}

export async function createLetter(input: z.infer<typeof createLetterSchema>) {
  try {
    const ownerId = await getOwnerUserId();
    const parsed = createLetterSchema.safeParse(input);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? "بيانات غير صالحة";
      return { success: false as const, error: msg };
    }

    const data = parsed.data;
    const letter = await prisma.letter.create({
      data: {
        userId: ownerId,
        language: data.language,
        companyEntity: data.companyEntity,
        addressee: data.addressee.trim(),
        title: data.title.trim(),
        paragraph1: data.paragraph1.trim(),
        paragraph2: normalizeOptionalText(data.paragraph2),
        paragraph3: normalizeOptionalText(data.paragraph3),
        closing: normalizeOptionalText(data.closing),
        includeSignature: data.includeSignature,
        signerName: data.includeSignature ? normalizeOptionalText(data.signerName) : null,
        signerPosition: data.includeSignature ? normalizeOptionalText(data.signerPosition) : null,
      },
      select: {
        id: true,
        language: true,
        companyEntity: true,
        addressee: true,
        title: true,
        paragraph1: true,
        paragraph2: true,
        paragraph3: true,
        closing: true,
        includeSignature: true,
        signerName: true,
        signerPosition: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    await saveAddresseeOptionIfNeeded(ownerId, letter.addressee);

    return { success: true as const, data: letter };
  } catch {
    return { success: false as const, error: "تعذر حفظ الخطاب" };
  }
}

/** Public lookup — no auth; used by verify page and public PDF. */
export async function getLetterById(id: string) {
  try {
    const trimmed = id.trim();
    if (!trimmed) {
      return { success: false as const, error: "معرّف غير صالح" };
    }
    const letter = await prisma.letter.findUnique({
      where: { id: trimmed },
      select: {
        id: true,
        language: true,
        companyEntity: true,
        addressee: true,
        title: true,
        paragraph1: true,
        paragraph2: true,
        paragraph3: true,
        closing: true,
        includeSignature: true,
        signerName: true,
        signerPosition: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!letter) {
      return { success: false as const, error: "الخطاب غير موجود" };
    }
    return { success: true as const, data: letter };
  } catch {
    return { success: false as const, error: "تعذر تحميل الخطاب" };
  }
}

/** Authenticated lookup scoped to owner. */
export async function getLetterByIdForOwner(id: string) {
  try {
    const ownerId = await getOwnerUserId();
    const trimmed = id.trim();
    if (!trimmed) {
      return { success: false as const, error: "معرّف غير صالح" };
    }
    const letter = await prisma.letter.findFirst({
      where: { id: trimmed, userId: ownerId },
      select: {
        id: true,
        language: true,
        companyEntity: true,
        addressee: true,
        title: true,
        paragraph1: true,
        paragraph2: true,
        paragraph3: true,
        closing: true,
        includeSignature: true,
        signerName: true,
        signerPosition: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!letter) {
      return { success: false as const, error: "الخطاب غير موجود" };
    }
    return { success: true as const, data: letter };
  } catch {
    return { success: false as const, error: "تعذر تحميل الخطاب" };
  }
}
