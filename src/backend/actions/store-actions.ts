"use server";

import { prisma } from "@/backend/prisma";
import { requireSession } from "@/backend/auth-utils";
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import { storeSchema } from "@/frontend/validations/store";
import { ShipmentTripStatus } from "@/generated/prisma/enums";

function normalizeRoutePart(s: string | null | undefined): string {
  return (s ?? "").trim().replace(/\s+/g, " ");
}

type StoreLoc = { id: string; country: string; city: string };

type InvForStoreMatch = {
  id: string;
  storeId: string | null;
  fromCountry: string;
  fromCity: string;
  trip: { status: string; toCountry: string; toCity: string } | null;
};

/**
 * ربط المستودع بالفاتورة:
 * - تطابق صريح storeId على الفاتورة.
 * - أو «من» يطابق موقع المستودع (دولة + مدينة) → يظهر فوراً دون انتظار الرحلة.
 * - أو الرحلة وصلت ووجهة الرحلة (إلى) تطابق المستودع — للبضاعة الواردة إلى ذلك الموقع فقط بعد الوصول.
 */
function invoiceBelongsToStore(inv: InvForStoreMatch, store: StoreLoc): boolean {
  if (inv.storeId === store.id) return true;

  const fromMatchesStore =
    normalizeRoutePart(inv.fromCountry) === normalizeRoutePart(store.country) &&
    normalizeRoutePart(inv.fromCity) === normalizeRoutePart(store.city);
  if (fromMatchesStore) return true;

  const t = inv.trip;
  if (!t || t.status !== ShipmentTripStatus.ARRIVED) return false;
  return (
    normalizeRoutePart(t.toCountry) === normalizeRoutePart(store.country) &&
    normalizeRoutePart(t.toCity) === normalizeRoutePart(store.city)
  );
}

async function approvedCountrySet(): Promise<Set<string>> {
  const s = await prisma.companySettings.findFirst();
  const list = parseOperatingCountries(s?.operatingCountries);
  return new Set(list);
}

export async function getStores() {
  const session = await requireSession();
  const userId = session.user.id;

  const stores = await prisma.store.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });

  const storeCountries = [...new Set(stores.map((s) => s.country.trim()).filter(Boolean))];

  const invForMatch = await prisma.invoice.findMany({
    where: {
      userId,
      OR: [
        { storeId: { not: null } },
        { trip: { is: { status: ShipmentTripStatus.ARRIVED } } },
        ...(storeCountries.length > 0 ? [{ fromCountry: { in: storeCountries } }] : []),
      ],
    },
    select: {
      id: true,
      storeId: true,
      fromCountry: true,
      fromCity: true,
      trip: { select: { status: true, toCountry: true, toCity: true } },
    },
  });

  const withCount = stores.map((s) => {
    const n = invForMatch.filter((inv) => invoiceBelongsToStore(inv, s)).length;
    return { ...s, _count: { invoices: n } };
  });

  return { success: true as const, data: withCount };
}

export async function getInvoicesForStore(storeId: string) {
  const session = await requireSession();

  const store = await prisma.store.findFirst({
    where: { id: storeId, userId: session.user.id },
    select: { id: true, name: true, country: true, city: true },
  });
  if (!store) {
    return { success: false as const, error: "المستودع غير موجود." };
  }

  const storeCountryList = [store.country.trim()].filter(Boolean);

  const candidates = await prisma.invoice.findMany({
    where: {
      userId: session.user.id,
      OR: [
        { storeId },
        {
          trip: {
            is: {
              status: ShipmentTripStatus.ARRIVED,
            },
          },
        },
        ...(storeCountryList.length > 0 ? [{ fromCountry: { in: storeCountryList } }] : []),
      ],
    },
    orderBy: { issueDate: "desc" },
    take: 500,
    select: {
      id: true,
      storeId: true,
      fromCountry: true,
      fromCity: true,
      invoiceNumber: true,
      issueDate: true,
      status: true,
      total: true,
      currency: true,
      amountPaid: true,
      trip: { select: { status: true, toCountry: true, toCity: true } },
      client: { select: { name: true, company: true } },
    },
  });

  const invoices = candidates
    .filter((inv) =>
      invoiceBelongsToStore(
        {
          id: inv.id,
          storeId: inv.storeId,
          fromCountry: inv.fromCountry,
          fromCity: inv.fromCity,
          trip: inv.trip,
        },
        store,
      ),
    )
    .slice(0, 300)
    .map(({ trip: _t, ...rest }) => rest);

  return { success: true as const, data: { store, invoices } };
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
      name: parsed.data.name.trim(),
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
      name: parsed.data.name.trim(),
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
