"use server";

import { prisma } from "@/backend/prisma";
import { shipmentSchema, statusUpdateSchema } from "@/frontend/validations/shipment";
import { getOwnerUserId } from "@/backend/auth-utils";
import { generateNumber } from "./numbering";
import { ShipmentStatus } from "@/generated/prisma";

export async function getShipments(params?: {
  status?: ShipmentStatus;
  clientId?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}) {
  const ownerId = await getOwnerUserId();

  const page = params?.page || 1;
  const limit = params?.limit || 10;
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = { userId: ownerId };
  if (params?.status) where.status = params.status;
  if (params?.clientId) where.clientId = params.clientId;
  if (params?.from || params?.to) {
    where.createdAt = {
      ...(params?.from ? { gte: new Date(params.from) } : {}),
      ...(params?.to ? { lte: new Date(params.to) } : {}),
    };
  }

  const [shipments, total] = await Promise.all([
    prisma.shipment.findMany({
      where,
      include: { client: true },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.shipment.count({ where }),
  ]);

  const tripIds = [
    ...new Set(shipments.map((s) => s.tripId).filter((id): id is string => Boolean(id))),
  ];

  const tripsWithVehicle =
    tripIds.length > 0
      ? await prisma.shipmentTrip.findMany({
          where: { id: { in: tripIds } },
          include: { vehicle: true },
        })
      : [];

  const tripById = new Map(tripsWithVehicle.map((t) => [t.id, t]));
  const data = shipments.map((s) => ({
    ...s,
    trip: s.tripId ? (tripById.get(s.tripId) ?? null) : null,
  }));

  return {
    success: true as const,
    data: { data, total, pages: Math.ceil(total / limit), page },
  };
}

export async function getShipment(id: string) {
  const ownerId = await getOwnerUserId();

  const shipment = await prisma.shipment.findFirst({
    where: { id, userId: ownerId },
    include: {
      client: true,
      statusHistory: { orderBy: { timestamp: "desc" } },
    },
  });

  if (!shipment) {
    return { success: false as const, error: "Shipment not found" };
  }

  return { success: true as const, data: shipment };
}

export async function createShipment(data: unknown) {
  const ownerId = await getOwnerUserId();

  const parsed = shipmentSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const shipmentNumber = await generateNumber("shipment");

  const shipment = await prisma.shipment.create({
    data: {
      ...parsed.data,
      shipmentNumber,
      userId: ownerId,
      status: ShipmentStatus.PENDING,
      statusHistory: {
        create: {
          status: ShipmentStatus.PENDING,
          notes: "Shipment created",
        },
      },
    },
    include: { client: true, statusHistory: true },
  });

  return { success: true as const, data: shipment };
}

export async function updateShipment(id: string, data: unknown) {
  const ownerId = await getOwnerUserId();

  const parsed = shipmentSchema.partial().safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const existing = await prisma.shipment.findFirst({ where: { id, userId: ownerId } });
  if (!existing) {
    return { success: false as const, error: "Shipment not found" };
  }

  const shipment = await prisma.shipment.update({
    where: { id },
    data: parsed.data,
    include: { client: true, statusHistory: true },
  });

  return { success: true as const, data: shipment };
}

export async function deleteShipment(id: string) {
  const ownerId = await getOwnerUserId();

  const shipment = await prisma.shipment.findFirst({ where: { id, userId: ownerId } });
  if (!shipment) {
    return { success: false as const, error: "Shipment not found" };
  }

  await prisma.shipment.delete({ where: { id } });
  return { success: true as const, data: { deleted: true } };
}

export async function addStatusUpdate(
  shipmentId: string,
  data: unknown
) {
  await getOwnerUserId();

  const parsed = statusUpdateSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const result = await prisma.$transaction(async (tx) => {
    await tx.shipmentStatusHistory.create({
      data: {
        shipmentId,
        status: parsed.data.status,
        location: parsed.data.location,
        notes: parsed.data.notes,
      },
    });

    const updateData: Record<string, unknown> = {
      status: parsed.data.status,
    };

    if (parsed.data.status === ShipmentStatus.DELIVERED) {
      updateData.actualDelivery = new Date();
    }

    return tx.shipment.update({
      where: { id: shipmentId },
      data: updateData,
      include: { client: true, statusHistory: { orderBy: { timestamp: "desc" } } },
    });
  });

  return { success: true as const, data: result };
}
