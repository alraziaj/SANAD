"use server";

import { prisma } from "@/backend/prisma";
import { getOwnerUserId } from "@/backend/auth-utils";

const CODE_ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 7;
const MAX_CODE_RETRIES = 6;

function randomCode(): string {
  let s = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    s += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return s;
}

function normalizeUrl(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  const candidate = v.includes("://") ? v : `https://${v}`;
  try {
    const u = new URL(candidate);
    if (!u.hostname) return null;
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

export type QrLinkRow = {
  id: string;
  code: string;
  label: string;
  destinationUrl: string;
  scanCount: number;
  createdAt: Date;
  updatedAt: Date;
};

export async function getQrLinks() {
  try {
    const ownerId = await getOwnerUserId();
    const rows = await prisma.qrLink.findMany({
      where: { userId: ownerId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        code: true,
        label: true,
        destinationUrl: true,
        scanCount: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return { success: true as const, data: rows };
  } catch {
    return { success: false as const, error: "تعذر تحميل القائمة" };
  }
}

const QR_SELECT = {
  id: true,
  code: true,
  label: true,
  destinationUrl: true,
  scanCount: true,
  createdAt: true,
  updatedAt: true,
} as const;

/** Single QR per user: returns the user's QR row, creating one with a default destination on first call. */
export async function getOrCreateDefaultQrLink() {
  try {
    const ownerId = await getOwnerUserId();
    const existing = await prisma.qrLink.findFirst({
      where: { userId: ownerId },
      orderBy: { createdAt: "asc" },
      select: QR_SELECT,
    });
    if (existing) return { success: true as const, data: existing };

    let lastErr: unknown = null;
    for (let attempt = 0; attempt < MAX_CODE_RETRIES; attempt++) {
      const code = randomCode();
      try {
        const created = await prisma.qrLink.create({
          data: {
            code,
            label: "",
            destinationUrl: "https://example.com",
            userId: ownerId,
          },
          select: QR_SELECT,
        });
        return { success: true as const, data: created };
      } catch (err) {
        lastErr = err;
        if ((err as { code?: string }).code === "P2002") continue;
        throw err;
      }
    }
    throw lastErr ?? new Error("Failed to allocate QR code");
  } catch {
    return { success: false as const, error: "تعذر إنشاء الرمز" };
  }
}

export async function createQrLink(input: { label?: string; destinationUrl: string }) {
  try {
    const ownerId = await getOwnerUserId();
    const url = normalizeUrl(input.destinationUrl ?? "");
    if (!url) return { success: false as const, error: "الرابط غير صالح" };
    const label = (input.label ?? "").trim().slice(0, 120);

    let lastErr: unknown = null;
    for (let attempt = 0; attempt < MAX_CODE_RETRIES; attempt++) {
      const code = randomCode();
      try {
        const row = await prisma.qrLink.create({
          data: {
            code,
            label,
            destinationUrl: url,
            userId: ownerId,
          },
          select: {
            id: true,
            code: true,
            label: true,
            destinationUrl: true,
            scanCount: true,
            createdAt: true,
            updatedAt: true,
          },
        });
        return { success: true as const, data: row };
      } catch (err) {
        lastErr = err;
        // Unique-violation on `code`: try a fresh random code.
        const code = (err as { code?: string }).code;
        if (code === "P2002") continue;
        throw err;
      }
    }
    throw lastErr ?? new Error("Failed to allocate QR code");
  } catch {
    return { success: false as const, error: "تعذر إنشاء الرمز" };
  }
}

export async function updateQrLink(input: { id: string; label?: string; destinationUrl?: string }) {
  try {
    const ownerId = await getOwnerUserId();
    const existing = await prisma.qrLink.findFirst({
      where: { id: input.id, userId: ownerId },
      select: { id: true },
    });
    if (!existing) return { success: false as const, error: "الرمز غير موجود" };

    const data: { label?: string; destinationUrl?: string } = {};
    if (typeof input.label === "string") data.label = input.label.trim().slice(0, 120);
    if (typeof input.destinationUrl === "string") {
      const url = normalizeUrl(input.destinationUrl);
      if (!url) return { success: false as const, error: "الرابط غير صالح" };
      data.destinationUrl = url;
    }

    const row = await prisma.qrLink.update({
      where: { id: input.id },
      data,
      select: {
        id: true,
        code: true,
        label: true,
        destinationUrl: true,
        scanCount: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return { success: true as const, data: row };
  } catch {
    return { success: false as const, error: "تعذر التحديث" };
  }
}

export async function deleteQrLink(id: string) {
  try {
    const ownerId = await getOwnerUserId();
    const existing = await prisma.qrLink.findFirst({
      where: { id, userId: ownerId },
      select: { id: true },
    });
    if (!existing) return { success: false as const, error: "الرمز غير موجود" };
    await prisma.qrLink.delete({ where: { id } });
    return { success: true as const };
  } catch {
    return { success: false as const, error: "تعذر الحذف" };
  }
}
