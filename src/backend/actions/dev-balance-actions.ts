"use server";

import { prisma } from "@/backend/prisma";

/* Single-row state shared between /dev sessions and the admin wallet panel.
 * No auth requirement — /dev runs behind its own local password and the wallet
 * is admin-gated client-side. If you ever need stricter access control, swap in
 * `requireSession()` from "@/backend/auth-utils" at the top of each function. */

const SINGLETON_ID = "singleton";

async function ensureRow() {
  // Upsert the singleton row. Doing this on the read path means a fresh install
  // (or a wipe) never returns null.
  return prisma.devBalanceState.upsert({
    where: { id: SINGLETON_ID },
    create: { id: SINGLETON_ID, cards: [], meta: {}, version: 0 },
    update: {},
  });
}

export type DevBalanceSnapshot = {
  cards: unknown;
  meta: unknown;
  version: number;
  updatedAt: string;
};

export async function getDevBalanceState(): Promise<
  { success: true; data: DevBalanceSnapshot } | { success: false; error: string }
> {
  try {
    const row = await ensureRow();
    return {
      success: true,
      data: {
        cards: row.cards,
        meta: row.meta,
        version: row.version,
        updatedAt: row.updatedAt.toISOString(),
      },
    };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Unknown error" };
  }
}

/** Lightweight check for polling — returns just the version + updatedAt so
 *  clients can skip the full payload when nothing has changed. */
export async function getDevBalanceVersion(): Promise<
  { success: true; data: { version: number; updatedAt: string } } | { success: false; error: string }
> {
  try {
    const row = await ensureRow();
    return {
      success: true,
      data: { version: row.version, updatedAt: row.updatedAt.toISOString() },
    };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Unknown error" };
  }
}

export async function saveDevBalanceState(input: {
  cards: unknown;
  meta: unknown;
}): Promise<
  { success: true; data: { version: number } } | { success: false; error: string }
> {
  try {
    await ensureRow();
    const updated = await prisma.devBalanceState.update({
      where: { id: SINGLETON_ID },
      data: {
        cards: input.cards as never,
        meta: input.meta as never,
        version: { increment: 1 },
      },
      select: { version: true },
    });
    return { success: true, data: { version: updated.version } };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Unknown error" };
  }
}
