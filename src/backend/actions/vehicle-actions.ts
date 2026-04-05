"use server";

import { prisma } from "@/backend/prisma";
import { requireSession } from "@/backend/auth-utils";
import { vehicleSchema } from "@/frontend/validations/vehicle";
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import type { Vehicle } from "@/generated/prisma/client";

function parseCountriesJson(json: unknown): string[] {
  if (!Array.isArray(json)) return [];
  return json.filter((x): x is string => typeof x === "string");
}

async function approvedCountrySet(): Promise<Set<string>> {
  const s = await prisma.companySettings.findFirst();
  const list = parseOperatingCountries(s?.operatingCountries);
  return new Set(list);
}

function validateCountriesSubset(countries: string[], approved: Set<string>): string | null {
  for (const c of countries) {
    if (!approved.has(c)) {
      return `الدولة «${c}» ليست من القائمة المعتمدة في الإعدادات.`;
    }
  }
  return null;
}

export async function getVehicles() {
  const session = await requireSession();

  const vehicles = await prisma.vehicle.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
  });

  return { success: true as const, data: vehicles };
}

export async function createVehicle(data: unknown) {
  const session = await requireSession();

  const parsed = vehicleSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const approved = await approvedCountrySet();
  const err = validateCountriesSubset(parsed.data.countries, approved);
  if (err) return { success: false as const, error: err };

  const vehicle = await prisma.vehicle.create({
    data: {
      driverName: parsed.data.driverName,
      vehicleType: parsed.data.vehicleType,
      phone: parsed.data.phone,
      plate: parsed.data.plate,
      countries: parsed.data.countries,
      userId: session.user.id,
    },
  });

  return { success: true as const, data: vehicle };
}

export async function updateVehicle(id: string, data: unknown) {
  const session = await requireSession();

  const parsed = vehicleSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const existing = await prisma.vehicle.findFirst({
    where: { id, userId: session.user.id },
  });
  if (!existing) {
    return { success: false as const, error: "المركبة غير موجودة" };
  }

  const approved = await approvedCountrySet();
  const err = validateCountriesSubset(parsed.data.countries, approved);
  if (err) return { success: false as const, error: err };

  const vehicle = await prisma.vehicle.update({
    where: { id },
    data: {
      driverName: parsed.data.driverName,
      vehicleType: parsed.data.vehicleType,
      phone: parsed.data.phone,
      plate: parsed.data.plate,
      countries: parsed.data.countries,
    },
  });

  return { success: true as const, data: vehicle };
}

export async function deleteVehicle(id: string) {
  const session = await requireSession();

  const existing = await prisma.vehicle.findFirst({
    where: { id, userId: session.user.id },
    include: { _count: { select: { trips: true } } },
  });
  if (!existing) {
    return { success: false as const, error: "المركبة غير موجودة" };
  }
  if (existing._count.trips > 0) {
    return {
      success: false as const,
      error: "لا يمكن حذف مركبة مرتبطة برحلات. احذف أو عدّل الرحلات أولاً.",
    };
  }

  await prisma.vehicle.delete({ where: { id } });
  return { success: true as const };
}

/** مركبات يغطي مسارها من وإلى (كلاهما ضمن دول عمل السائق). */
export async function getVehiclesForRoute(fromCountry: string, toCountry: string) {
  const session = await requireSession();

  const vehicles = await prisma.vehicle.findMany({
    where: { userId: session.user.id },
    orderBy: { driverName: "asc" },
  });

  const filtered = vehicles.filter((v: Vehicle) => {
    const countries = parseCountriesJson(v.countries);
    return countries.includes(fromCountry) && countries.includes(toCountry);
  });

  return { success: true as const, data: filtered };
}
