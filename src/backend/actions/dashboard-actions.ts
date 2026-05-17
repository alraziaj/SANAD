"use server";

import { prisma } from "@/backend/prisma";
import { getOwnerUserId } from "@/backend/auth-utils";
import { InvoiceStatus, ShipmentStatus } from "@/generated/prisma";
import type { DashboardStats, RecentActivityItem, ChartDataPoint } from "@/types";

export async function getDashboardStats(): Promise<DashboardStats> {
  const ownerId = await getOwnerUserId();

  // Check overdue invoices first
  const now = new Date();
  await prisma.invoice.updateMany({
    where: {
      userId: ownerId,
      deletedAt: null,
      dueDate: { lt: now },
      status: { in: [InvoiceStatus.SENT, InvoiceStatus.VIEWED, InvoiceStatus.PARTIALLY_PAID] },
    },
    data: { status: InvoiceStatus.OVERDUE },
  });

  const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [
    shipmentsInTransit,
    shipmentsSentThisMonth,
    outstandingInvoices,
    overdueInvoices,
    paidThisMonth,
    totalClients,
  ] = await Promise.all([
    prisma.shipment.count({
      where: {
        userId: ownerId,
        status: {
          in: [ShipmentStatus.PICKED_UP, ShipmentStatus.IN_TRANSIT, ShipmentStatus.OUT_FOR_DELIVERY],
        },
      },
    }),
    prisma.shipment.count({
      where: { userId: ownerId, createdAt: { gte: firstOfMonth } },
    }),
    prisma.invoice.findMany({
      where: {
        userId: ownerId,
        deletedAt: null,
        status: {
          notIn: [InvoiceStatus.PAID, InvoiceStatus.CANCELLED],
        },
      },
      select: { total: true, amountPaid: true },
    }),
    prisma.invoice.findMany({
      where: { userId: ownerId, deletedAt: null, status: InvoiceStatus.OVERDUE },
      select: { total: true, amountPaid: true },
    }),
    prisma.invoice.aggregate({
      where: {
        userId: ownerId,
        deletedAt: null,
        updatedAt: { gte: firstOfMonth },
        status: InvoiceStatus.PAID,
      },
      _sum: { amountPaid: true },
    }),
    prisma.client.count(),
  ]);

  const outstandingAmount = outstandingInvoices.reduce(
    (sum, inv) => sum + (inv.total - inv.amountPaid),
    0
  );

  const overdueAmount = overdueInvoices.reduce(
    (sum, inv) => sum + (inv.total - inv.amountPaid),
    0
  );

  return {
    shipmentsInTransit,
    shipmentsSentThisMonth,
    outstandingAmount,
    overdueCount: overdueInvoices.length,
    overdueAmount,
    revenueThisMonth: paidThisMonth._sum.amountPaid || 0,
    totalClients,
  };
}

export async function getRecentActivity(): Promise<RecentActivityItem[]> {
  const ownerId = await getOwnerUserId();

  const [invoices, quotes, shipments] = await Promise.all([
    prisma.invoice.findMany({
      where: { userId: ownerId, deletedAt: null },
      take: 10,
      orderBy: { createdAt: "desc" },
      include: { client: true },
    }),
    prisma.quote.findMany({
      where: { userId: ownerId, deletedAt: null },
      take: 10,
      orderBy: { createdAt: "desc" },
      include: { client: true },
    }),
    prisma.shipment.findMany({
      where: { userId: ownerId },
      take: 10,
      orderBy: { createdAt: "desc" },
      include: { client: true },
    }),
  ]);

  const activity: RecentActivityItem[] = [
    ...invoices.map((inv) => ({
      type: "invoice" as const,
      id: inv.id,
      number: inv.invoiceNumber,
      clientName: inv.client.name,
      status: inv.status,
      createdAt: inv.createdAt,
    })),
    ...quotes.map((q) => ({
      type: "quote" as const,
      id: q.id,
      number: q.quoteNumber,
      clientName: q.client.name,
      status: q.status,
      createdAt: q.createdAt,
    })),
    ...shipments.map((s) => ({
      type: "shipment" as const,
      id: s.id,
      number: s.shipmentNumber,
      clientName: s.client.name,
      status: s.status,
      createdAt: s.createdAt,
    })),
  ];

  activity.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

  return activity.slice(0, 10);
}

export async function getRevenueChart(): Promise<ChartDataPoint[]> {
  const ownerId = await getOwnerUserId();

  const now = new Date();
  const months: ChartDataPoint[] = [];

  for (let i = 11; i >= 0; i--) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const nextMonth = new Date(date.getFullYear(), date.getMonth() + 1, 1);

    const result = await prisma.invoice.aggregate({
      where: {
        userId: ownerId,
        deletedAt: null,
        status: InvoiceStatus.PAID,
        updatedAt: { gte: date, lt: nextMonth },
      },
      _sum: { amountPaid: true },
    });

    months.push({
      month: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
      revenue: result._sum.amountPaid || 0,
    });
  }

  return months;
}

export async function getShipmentChart(): Promise<ChartDataPoint[]> {
  const ownerId = await getOwnerUserId();

  const now = new Date();
  const months: ChartDataPoint[] = [];

  for (let i = 11; i >= 0; i--) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const nextMonth = new Date(date.getFullYear(), date.getMonth() + 1, 1);

    const count = await prisma.shipment.count({
      where: {
        userId: ownerId,
        createdAt: { gte: date, lt: nextMonth },
      },
    });

    months.push({
      month: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
      count,
    });
  }

  return months;
}
