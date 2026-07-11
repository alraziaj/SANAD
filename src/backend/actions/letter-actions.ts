"use server";

import { z } from "zod";
import { prisma } from "@/backend/prisma";
import { getOwnerUserId } from "@/backend/auth-utils";
import { generateNumber } from "@/backend/actions/numbering";
import { DEFAULT_LETTER_ADDRESSEE, letterNumberTag } from "@/frontend/constants/letter";
import { InternalCompanyEntity, LetterLanguage } from "@/generated/prisma/client";

const createLetterSchema = z
  .object({
    language: z.nativeEnum(LetterLanguage).default(LetterLanguage.AR),
    companyEntity: z.nativeEnum(InternalCompanyEntity),
    addressee: z.string().trim().min(1).max(500).default(DEFAULT_LETTER_ADDRESSEE),
    title: z.string().trim().min(1).max(500),
    paragraphs: z
      .array(z.string().max(10000))
      .min(1, "يجب إدخال فقرة واحدة على الأقل")
      .max(50, "الحد الأقصى 50 فقرة"),
    closing: z.string().max(5000).optional().nullable(),
    includeSignature: z.boolean().default(false),
    signerName: z.string().max(200).optional().nullable(),
    signerPosition: z.string().max(200).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    const nonEmpty = data.paragraphs.map((p) => p.trim()).filter(Boolean);
    if (nonEmpty.length === 0) {
      ctx.addIssue({ code: "custom", message: "يجب إدخال فقرة واحدة على الأقل", path: ["paragraphs"] });
    }
    if (!data.includeSignature) return;
    if (data.signerName && data.signerName.trim().length > 200) {
      ctx.addIssue({ code: "custom", message: "الاسم طويل جداً", path: ["signerName"] });
    }
    if (data.signerPosition && data.signerPosition.trim().length > 200) {
      ctx.addIssue({ code: "custom", message: "المنصب طويل جداً", path: ["signerPosition"] });
    }
  });

const updateLetterSchema = createLetterSchema;

export type LetterRow = {
  id: string;
  letterNumber: string;
  language: LetterLanguage;
  companyEntity: InternalCompanyEntity;
  addressee: string;
  title: string;
  paragraphs: string[];
  closing: string | null;
  includeSignature: boolean;
  signerName: string | null;
  signerPosition: string | null;
  createdAt: Date;
  updatedAt: Date;
};

const letterSelect = {
  id: true,
  letterNumber: true,
  language: true,
  companyEntity: true,
  addressee: true,
  title: true,
  paragraphs: true,
  closing: true,
  includeSignature: true,
  signerName: true,
  signerPosition: true,
  createdAt: true,
  updatedAt: true,
} as const;

function normalizeOptionalText(value: string | null | undefined): string | null {
  if (value == null) return null;
  const t = value.trim();
  return t.length > 0 ? t : null;
}

function normalizeParagraphs(paragraphs: string[]): string[] {
  return paragraphs.map((p) => p.trim()).filter(Boolean);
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
      where: { userId: ownerId, deletedAt: null },
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(limit, 1), 500),
      select: letterSelect,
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
    const paragraphs = normalizeParagraphs(data.paragraphs);
    if (paragraphs.length === 0) {
      return { success: false as const, error: "يجب إدخال فقرة واحدة على الأقل" };
    }

    const tag = letterNumberTag(data.companyEntity);
    const letterNumber = await generateNumber("letter", { tag });

    const letter = await prisma.letter.create({
      data: {
        userId: ownerId,
        letterNumber,
        language: data.language,
        companyEntity: data.companyEntity,
        addressee: data.addressee.trim(),
        title: data.title.trim(),
        paragraphs,
        closing: normalizeOptionalText(data.closing),
        includeSignature: data.includeSignature,
        signerName: data.includeSignature ? normalizeOptionalText(data.signerName) : null,
        signerPosition: data.includeSignature ? normalizeOptionalText(data.signerPosition) : null,
      },
      select: letterSelect,
    });

    await saveAddresseeOptionIfNeeded(ownerId, letter.addressee);

    return { success: true as const, data: letter };
  } catch {
    return { success: false as const, error: "تعذر حفظ الخطاب" };
  }
}

export async function updateLetter(id: string, input: z.infer<typeof updateLetterSchema>) {
  try {
    const ownerId = await getOwnerUserId();
    const trimmedId = id.trim();
    if (!trimmedId) {
      return { success: false as const, error: "معرّف غير صالح" };
    }

    const existing = await prisma.letter.findFirst({
      where: { id: trimmedId, userId: ownerId, deletedAt: null },
      select: { id: true },
    });
    if (!existing) {
      return { success: false as const, error: "الخطاب غير موجود" };
    }

    const parsed = updateLetterSchema.safeParse(input);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? "بيانات غير صالحة";
      return { success: false as const, error: msg };
    }

    const data = parsed.data;
    const paragraphs = normalizeParagraphs(data.paragraphs);
    if (paragraphs.length === 0) {
      return { success: false as const, error: "يجب إدخال فقرة واحدة على الأقل" };
    }

    const letter = await prisma.letter.update({
      where: { id: trimmedId },
      data: {
        language: data.language,
        companyEntity: data.companyEntity,
        addressee: data.addressee.trim(),
        title: data.title.trim(),
        paragraphs,
        closing: normalizeOptionalText(data.closing),
        includeSignature: data.includeSignature,
        signerName: data.includeSignature ? normalizeOptionalText(data.signerName) : null,
        signerPosition: data.includeSignature ? normalizeOptionalText(data.signerPosition) : null,
      },
      select: letterSelect,
    });

    await saveAddresseeOptionIfNeeded(ownerId, letter.addressee);

    return { success: true as const, data: letter };
  } catch {
    return { success: false as const, error: "تعذر تحديث الخطاب" };
  }
}

export async function deleteLetter(id: string) {
  try {
    const ownerId = await getOwnerUserId();
    const trimmedId = id.trim();
    if (!trimmedId) {
      return { success: false as const, error: "معرّف غير صالح" };
    }

    const existing = await prisma.letter.findFirst({
      where: { id: trimmedId, userId: ownerId, deletedAt: null },
      select: { id: true, letterNumber: true },
    });
    if (!existing) {
      return { success: false as const, error: "الخطاب غير موجود" };
    }

    await prisma.letter.update({
      where: { id: trimmedId },
      data: { deletedAt: new Date() },
    });

    return { success: true as const, data: { deleted: true, letterNumber: existing.letterNumber } };
  } catch {
    return { success: false as const, error: "تعذر حذف الخطاب" };
  }
}

export async function getDeletedLetters({ limit = 200 }: { limit?: number } = {}) {
  try {
    const ownerId = await getOwnerUserId();
    const rows = await prisma.letter.findMany({
      where: { userId: ownerId, deletedAt: { not: null } },
      orderBy: { deletedAt: "desc" },
      take: Math.min(Math.max(limit, 1), 500),
      select: {
        id: true,
        letterNumber: true,
        title: true,
        deletedAt: true,
        companyEntity: true,
      },
    });
    return { success: true as const, data: rows };
  } catch {
    return { success: false as const, error: "تعذر تحميل الخطابات المحذوفة" };
  }
}

export async function restoreLetterFromTrash(id: string) {
  try {
    const ownerId = await getOwnerUserId();
    const trimmedId = id.trim();
    if (!trimmedId) {
      return { success: false as const, error: "معرّف غير صالح" };
    }

    const row = await prisma.letter.findFirst({
      where: { id: trimmedId, userId: ownerId },
      select: { id: true, deletedAt: true, letterNumber: true },
    });
    if (!row) {
      return { success: false as const, error: "الخطاب غير موجود" };
    }
    if (!row.deletedAt) {
      return { success: true as const, data: { letterNumber: row.letterNumber } };
    }

    await prisma.letter.update({
      where: { id: trimmedId },
      data: { deletedAt: null },
    });

    return { success: true as const, data: { letterNumber: row.letterNumber } };
  } catch {
    return { success: false as const, error: "تعذر استعادة الخطاب" };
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
      select: letterSelect,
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
      where: { id: trimmed, userId: ownerId, deletedAt: null },
      select: letterSelect,
    });
    if (!letter) {
      return { success: false as const, error: "الخطاب غير موجود" };
    }
    return { success: true as const, data: letter };
  } catch {
    return { success: false as const, error: "تعذر تحميل الخطاب" };
  }
}
