"use server";

import { prisma } from "@/backend/prisma";
import { requireSession } from "@/backend/auth-utils";
import {
  assignShipmentTripSchema,
  continueInvoiceShipmentSchema,
  shipmentTripSchema,
  updateShipmentTripStatusSchema,
} from "@/frontend/validations/shipment-trip";
import { ShipmentTripStatus } from "@/generated/prisma";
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

/**
 * رحلة مواصلة: البضاعة عند وجهة الفاتورة الحالية؛ إنشاء رحلة جديدة وتحديث مسار الفاتورة وتعيينها للرحلة.
 */
export async function continueInvoiceShipment(data: unknown) {
  const session = await requireSession();

  const parsed = continueInvoiceShipmentSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const { invoiceId, fromCountry, fromCity, toCountry, toCity, tripDate, vehicleId, notes } = parsed.data;

  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, userId: session.user.id },
    include: { trip: true },
  });
  if (!invoice) {
    return { success: false as const, error: "الفاتورة غير موجودة." };
  }

  if (!invoice.toCountry.trim()) {
    return {
      success: false as const,
      error: "حدد وجهة الفاتورة أولاً (من / إلى) قبل رحلة المواصلة.",
    };
  }

  if (
    fromCountry.trim() !== invoice.toCountry.trim() ||
    fromCity.trim() !== (invoice.toCity ?? "").trim()
  ) {
    return {
      success: false as const,
      error: "نقطة الانطلاق يجب أن تطابق وجهة الفاتورة الحالية (موضع البضاعة بعد الشحنة السابقة).",
    };
  }

  if (invoice.tripId && invoice.trip) {
    const s = invoice.trip.status;
    if (s === ShipmentTripStatus.SCHEDULED || s === ShipmentTripStatus.POSTPONED) {
      return {
        success: false as const,
        error:
          "هناك رحلة نشطة لهذه الفاتورة. أكملها أو غيّر التعيين قبل إضافة مواصلة.",
      };
    }
  }

  const tripResult = await createShipmentTrip({
    fromCountry,
    fromCity,
    toCountry,
    toCity,
    tripDate,
    vehicleId,
    notes,
  });
  if (!tripResult.success) {
    return tripResult;
  }

  const trip = tripResult.data;

  await prisma.invoice.update({
    where: { id: invoiceId },
    data: {
      fromCountry: trip.fromCountry,
      fromCity: trip.fromCity,
      toCountry: trip.toCountry,
      toCity: trip.toCity,
      tripId: trip.id,
    },
  });

  return { success: true as const };
}

export async function updateShipmentTripStatus(data: unknown) {
  const session = await requireSession();

  const parsed = updateShipmentTripStatusSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const { tripId, status, newTripDate } = parsed.data;

  const existing = await prisma.shipmentTrip.findFirst({
    where: { id: tripId, userId: session.user.id },
  });
  if (!existing) {
    return { success: false as const, error: "الرحلة غير موجودة." };
  }

  const now = new Date();

  if (status === ShipmentTripStatus.POSTPONED) {
    const d = newTripDate!;
    await prisma.shipmentTrip.update({
      where: { id: tripId },
      data: {
        status,
        tripDate: d,
        previousTripDateBeforePostpone: existing.tripDate,
        lastPostponedAt: now,
        arrivedAt: null,
        cancelledAt: null,
      },
    });
  } else if (status === ShipmentTripStatus.ARRIVED) {
    await prisma.shipmentTrip.update({
      where: { id: tripId },
      data: {
        status,
        arrivedAt: now,
        cancelledAt: null,
      },
    });
  } else if (status === ShipmentTripStatus.CANCELLED) {
    await prisma.shipmentTrip.update({
      where: { id: tripId },
      data: {
        status,
        cancelledAt: now,
        arrivedAt: null,
      },
    });
  } else {
    await prisma.shipmentTrip.update({
      where: { id: tripId },
      data: { status },
    });
  }

  return { success: true as const };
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
