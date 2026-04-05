"use server";

import { prisma } from "@/backend/prisma";
import { requireSession } from "@/backend/auth-utils";
import { assignShipmentTripSchema, shipmentTripSchema } from "@/frontend/validations/shipment-trip";
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import { generateNumber } from "./numbering";

function parseCountriesJson(json: unknown): string[] {
  if (!Array.isArray(json)) return [];
  return json.filter((x): x is string => typeof x === "string");
}

async function isCountryApproved(name: string): Promise<boolean> {
  const s = await prisma.companySettings.findFirst();
  const list = parseOperatingCountries(s?.operatingCountries);
  return list.includes(name);
}

export async function getShipmentTrips() {
  const session = await requireSession();

  const trips = await prisma.shipmentTrip.findMany({
    where: { userId: session.user.id },
    include: {
      vehicle: true,
      _count: { select: { shipments: true, invoices: true } },
    },
    orderBy: { tripDate: "desc" },
  });

  return { success: true as const, data: trips };
}

export async function createShipmentTrip(data: unknown) {
  const session = await requireSession();

  const parsed = shipmentTripSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const { fromCountry, fromCity, toCountry, toCity, tripDate, vehicleId, notes } = parsed.data;

  if (!(await isCountryApproved(fromCountry)) || !(await isCountryApproved(toCountry))) {
    return { success: false as const, error: "دولة المنطلق أو الوجهة يجب أن تكون من الدول المعتمدة." };
  }

  const vehicle = await prisma.vehicle.findFirst({
    where: { id: vehicleId, userId: session.user.id },
  });
  if (!vehicle) {
    return { success: false as const, error: "المركبة غير موجودة أو لا تخصك." };
  }

  const vCountries = parseCountriesJson(vehicle.countries);
  if (!vCountries.includes(fromCountry) || !vCountries.includes(toCountry)) {
    return {
      success: false as const,
      error: "المركبة المختارة لا تخدم هذا المسار (يجب أن تشمل دول عملها كل من المنطلق والوجهة).",
    };
  }

  const tripNumber = await generateNumber("trip");

  const trip = await prisma.shipmentTrip.create({
    data: {
      tripNumber,
      fromCountry,
      fromCity,
      toCountry,
      toCity,
      tripDate,
      vehicleId,
      userId: session.user.id,
      notes: notes?.trim() || null,
    },
    include: { vehicle: true, shipments: true },
  });

  return { success: true as const, data: trip };
}

export async function assignShipmentToTrip(data: unknown) {
  const session = await requireSession();

  const parsed = assignShipmentTripSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const { shipmentId, tripId } = parsed.data;

  const shipment = await prisma.shipment.findFirst({
    where: { id: shipmentId, userId: session.user.id },
  });
  if (!shipment) {
    return { success: false as const, error: "الشحنة غير موجودة." };
  }

  if (tripId === null) {
    const updated = await prisma.shipment.update({
      where: { id: shipmentId },
      data: { tripId: null },
      include: { client: true, trip: { include: { vehicle: true } } },
    });
    return { success: true as const, data: updated };
  }

  const trip = await prisma.shipmentTrip.findFirst({
    where: { id: tripId, userId: session.user.id },
  });
  if (!trip) {
    return { success: false as const, error: "الرحلة غير موجودة." };
  }

  const updated = await prisma.shipment.update({
    where: { id: shipmentId },
    data: { tripId },
    include: { client: true, trip: { include: { vehicle: true } } },
  });

  return { success: true as const, data: updated };
}
