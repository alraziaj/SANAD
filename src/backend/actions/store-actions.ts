"use server";

import { prisma } from "@/backend/prisma";
import {
  getDashboardAccess,
  getOwnerUserId,
  parsePermissions,
  requireSession,
} from "@/backend/auth-utils";
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import { storeSchema } from "@/frontend/validations/store";
import {
  assignInvoiceToStoreSchema,
  receiveStoreGoodsSchema,
  updateStoreMovementSchema,
} from "@/frontend/validations/store-movement";
import type { DashboardAccess } from "@/backend/auth-utils";
import {
  StoreMovementStatus,
  StoreMovementType,
  UserRole,
} from "@/generated/prisma/enums";

async function approvedCountrySet(): Promise<Set<string>> {
  const s = await prisma.companySettings.findFirst();
  const list = parseOperatingCountries(s?.operatingCountries);
  return new Set(list);
}

async function requireStoresAccess() {
  await requireSession();
  const access = await getDashboardAccess();
  if (!access) return { ok: false as const, error: "غير مصرح." };
  if (access.role === UserRole.ADMIN || access.permissions.includes("stores")) {
    return { ok: true as const, access };
  }
  return { ok: false as const, error: "ليس لديك صلاحية المستودعات." };
}

async function requireShipmentLinkAccess() {
  await requireSession();
  const access = await getDashboardAccess();
  if (!access) return { ok: false as const, error: "غير مصرح." };
  if (access.role === UserRole.ADMIN || access.permissions.includes("shipments")) {
    return { ok: true as const, access };
  }
  return { ok: false as const, error: "ليس لديك صلاحية ربط الفواتير بالمستودعات." };
}

function clientDisplayName(client: { name: string; company: string | null }): string {
  return client.company?.trim() || client.name?.trim() || "—";
}

function assertKeeperStoreAccess(
  access: DashboardAccess,
  storeId: string,
): { ok: true } | { ok: false; error: string } {
  if (access.role === UserRole.ADMIN) return { ok: true };
  if (access.assignedStoreId && access.assignedStoreId !== storeId) {
    return { ok: false, error: "لا يمكنك الوصول إلا لمستودعك المخصص." };
  }
  return { ok: true };
}

function keeperDisplayName(row: {
  dispenser?: { name: string } | null;
  keeper?: { name: string } | null;
  linkedBy?: { name: string } | null;
  status: StoreMovementStatus;
}): string {
  if (row.status === StoreMovementStatus.DISBURSED && row.dispenser?.name) {
    return row.dispenser.name;
  }
  if (row.keeper?.name) return row.keeper.name;
  return "—";
}

export async function getStores() {
  const ownerId = await getOwnerUserId();
  const access = await getDashboardAccess();
  const where: { userId: string; id?: string } = { userId: ownerId };

  if (access?.role !== UserRole.ADMIN && access?.assignedStoreId) {
    where.id = access.assignedStoreId;
  }

  const stores = await prisma.store.findMany({
    where,
    orderBy: { createdAt: "desc" },
  });

  return { success: true as const, data: stores };
}

export async function getStoreMovements(filters?: {
  storeId?: string;
  keeperUserId?: string;
  from?: string;
  to?: string;
}) {
  const gate = await requireStoresAccess();
  if (!gate.ok) return { success: false as const, error: gate.error };

  const ownerId = await getOwnerUserId();
  const where: Record<string, unknown> = { userId: ownerId };

  if (gate.access.role !== UserRole.ADMIN && gate.access.assignedStoreId) {
    where.storeId = gate.access.assignedStoreId;
  } else if (filters?.storeId?.trim()) {
    where.storeId = filters.storeId.trim();
  }
  if (filters?.keeperUserId?.trim()) {
    const kid = filters.keeperUserId.trim();
    where.OR = [
      { keeperUserId: kid },
      { dispenserUserId: kid },
    ];
  }
  if (filters?.from || filters?.to) {
    const dateWhere: Record<string, Date> = {};
    if (filters.from) {
      const d = new Date(filters.from);
      if (!Number.isNaN(d.getTime())) {
        d.setHours(0, 0, 0, 0);
        dateWhere.gte = d;
      }
    }
    if (filters.to) {
      const d = new Date(filters.to);
      if (!Number.isNaN(d.getTime())) {
        d.setHours(23, 59, 59, 999);
        dateWhere.lte = d;
      }
    }
    if (Object.keys(dateWhere).length > 0) where.movementDate = dateWhere;
  }

  const rows = await prisma.storeMovement.findMany({
    where,
    orderBy: [{ movementDate: "desc" }, { createdAt: "desc" }],
    include: {
      store: { select: { id: true, name: true, country: true, city: true } },
      invoice: { select: { id: true, invoiceNumber: true, status: true } },
      keeper: { select: { id: true, name: true } },
      dispenser: { select: { id: true, name: true } },
      linkedBy: { select: { id: true, name: true } },
      items: { orderBy: { sortOrder: "asc" } },
    },
  });

  const data = rows.map((r) => ({
    ...r,
    keeperDisplayName: keeperDisplayName(r),
  }));

  return { success: true as const, data };
}

export async function listWarehouseKeepers() {
  const gate = await requireStoresAccess();
  if (!gate.ok) return { success: false as const, error: gate.error };

  const ownerId = await getOwnerUserId();
  const users = await prisma.user.findMany({
    where: {
      OR: [{ id: ownerId }, { adminId: ownerId }],
    },
    select: { id: true, name: true, role: true, permissions: true },
    orderBy: { name: "asc" },
  });

  const keepers = users.filter(
    (u) => u.role === UserRole.ADMIN || parsePermissions(u.permissions).includes("stores"),
  );

  return { success: true as const, data: keepers.map((k) => ({ id: k.id, name: k.name })) };
}

export async function getLinkedInvoicesForStore(storeId: string) {
  const gate = await requireStoresAccess();
  if (!gate.ok) return { success: false as const, error: gate.error };

  const ownerId = await getOwnerUserId();
  const store = await prisma.store.findFirst({
    where: { id: storeId, userId: ownerId },
    select: { id: true },
  });
  if (!store) return { success: false as const, error: "المستودع غير موجود." };

  if (
    gate.access.role !== UserRole.ADMIN &&
    gate.access.assignedStoreId &&
    gate.access.assignedStoreId !== storeId
  ) {
    return { success: false as const, error: "لا يمكنك الوصول إلا لمستودعك المخصص." };
  }

  const invoices = await prisma.invoice.findMany({
    where: { userId: ownerId, storeId, deletedAt: null },
    orderBy: { issueDate: "desc" },
    select: {
      id: true,
      invoiceNumber: true,
      clientId: true,
      client: { select: { name: true, company: true } },
    },
  });

  return { success: true as const, data: invoices };
}

export async function assignInvoiceToStore(data: unknown) {
  const gate = await requireShipmentLinkAccess();
  if (!gate.ok) return { success: false as const, error: gate.error };

  const parsed = assignInvoiceToStoreSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };
  }

  const ownerId = await getOwnerUserId();
  const { invoiceId, storeId } = parsed.data;

  const [invoice, store] = await Promise.all([
    prisma.invoice.findFirst({
      where: { id: invoiceId, userId: ownerId, deletedAt: null },
      include: { client: { select: { name: true, company: true } } },
    }),
    prisma.store.findFirst({ where: { id: storeId, userId: ownerId } }),
  ]);

  if (!invoice) return { success: false as const, error: "الفاتورة غير موجودة." };
  if (!store) return { success: false as const, error: "المستودع غير موجود." };

  const clientName = clientDisplayName(invoice.client);

  await prisma.$transaction(async (tx) => {
    await tx.invoice.update({
      where: { id: invoiceId },
      data: { storeId },
    });

    await tx.storeMovement.deleteMany({
      where: { invoiceId, type: StoreMovementType.INVOICE_LINK },
    });

    await tx.storeMovement.create({
      data: {
        storeId,
        invoiceId,
        type: StoreMovementType.INVOICE_LINK,
        status: StoreMovementStatus.LINKED,
        clientName,
        movementDate: invoice.issueDate,
        linkedByUserId: gate.access.userId,
        userId: ownerId,
      },
    });
  });

  return { success: true as const };
}

export async function receiveStoreGoods(data: unknown) {
  const gate = await requireStoresAccess();
  if (!gate.ok) return { success: false as const, error: gate.error };

  const parsed = receiveStoreGoodsSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };
  }

  const ownerId = await getOwnerUserId();
  const { storeId, clientName, movementDate, invoiceId, items, notes } = parsed.data;

  const store = await prisma.store.findFirst({ where: { id: storeId, userId: ownerId } });
  if (!store) return { success: false as const, error: "المستودع غير موجود." };

  const storeGate = assertKeeperStoreAccess(gate.access, storeId);
  if (!storeGate.ok) return { success: false as const, error: storeGate.error };

  const movementDateParsed = new Date(movementDate);
  if (Number.isNaN(movementDateParsed.getTime())) {
    return { success: false as const, error: "تاريخ غير صالح." };
  }

  const invId = invoiceId?.trim() || null;
  if (invId) {
    const inv = await prisma.invoice.findFirst({
      where: { id: invId, userId: ownerId, deletedAt: null, storeId },
    });
    if (!inv) {
      return {
        success: false as const,
        error: "الفاتورة غير موجودة أو غير مربوطة بهذا المستودع.",
      };
    }
  }

  const itemCreates = items.map((it, idx) => ({
    description: it.description.trim(),
    quantity: it.quantity,
    sortOrder: idx,
  }));

  if (invId) {
    const existingLink = await prisma.storeMovement.findFirst({
      where: {
        invoiceId: invId,
        type: StoreMovementType.INVOICE_LINK,
        status: StoreMovementStatus.LINKED,
        userId: ownerId,
      },
    });

    if (existingLink) {
      await prisma.$transaction(async (tx) => {
        await tx.storeMovementItem.deleteMany({ where: { movementId: existingLink.id } });
        await tx.storeMovement.update({
          where: { id: existingLink.id },
          data: {
            status: StoreMovementStatus.RECEIVED,
            clientName: clientName.trim(),
            movementDate: movementDateParsed,
            keeperUserId: gate.access.userId,
            notes: notes?.trim() || null,
            items: { create: itemCreates },
          },
        });
      });
      return { success: true as const };
    }
  }

  await prisma.storeMovement.create({
    data: {
      storeId,
      invoiceId: invId,
      type: StoreMovementType.GOODS_RECEIPT,
      status: StoreMovementStatus.RECEIVED,
      clientName: clientName.trim(),
      movementDate: movementDateParsed,
      keeperUserId: gate.access.userId,
      userId: ownerId,
      notes: notes?.trim() || null,
      items: { create: itemCreates },
    },
  });

  return { success: true as const };
}

export async function dispenseStoreGoods(movementId: string) {
  const gate = await requireStoresAccess();
  if (!gate.ok) return { success: false as const, error: gate.error };

  const ownerId = await getOwnerUserId();
  const movement = await prisma.storeMovement.findFirst({
    where: { id: movementId, userId: ownerId },
  });

  if (!movement) return { success: false as const, error: "السجل غير موجود." };
  if (movement.status !== StoreMovementStatus.RECEIVED) {
    return { success: false as const, error: "يمكن صرف البضائع المستلمة فقط." };
  }

  const storeGate = assertKeeperStoreAccess(gate.access, movement.storeId);
  if (!storeGate.ok) return { success: false as const, error: storeGate.error };

  await prisma.storeMovement.update({
    where: { id: movementId },
    data: {
      status: StoreMovementStatus.DISBURSED,
      dispenserUserId: gate.access.userId,
    },
  });

  return { success: true as const };
}

export async function updateStoreMovement(movementId: string, data: unknown) {
  const gate = await requireStoresAccess();
  if (!gate.ok) return { success: false as const, error: gate.error };

  const parsed = updateStoreMovementSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };
  }

  const ownerId = await getOwnerUserId();
  const movement = await prisma.storeMovement.findFirst({
    where: { id: movementId, userId: ownerId },
    select: { id: true, storeId: true, status: true, invoiceId: true },
  });

  if (!movement) return { success: false as const, error: "السجل غير موجود." };
  if (movement.status !== StoreMovementStatus.RECEIVED) {
    return { success: false as const, error: "يمكن تعديل الاستلامات المستلمة فقط." };
  }

  const storeGate = assertKeeperStoreAccess(gate.access, movement.storeId);
  if (!storeGate.ok) return { success: false as const, error: storeGate.error };

  const movementDateParsed = new Date(parsed.data.movementDate);
  if (Number.isNaN(movementDateParsed.getTime())) {
    return { success: false as const, error: "تاريخ غير صالح." };
  }

  const hasInvoice = Boolean(movement.invoiceId);
  const itemCreates = hasInvoice
    ? []
    : parsed.data.items.map((it, idx) => ({
        description: it.description.trim(),
        quantity: it.quantity,
        sortOrder: idx,
      }));

  if (!hasInvoice && itemCreates.length < 1) {
    return { success: false as const, error: "أضف بنداً واحداً على الأقل." };
  }

  await prisma.$transaction(async (tx) => {
    if (!hasInvoice) {
      await tx.storeMovementItem.deleteMany({ where: { movementId } });
    }
    await tx.storeMovement.update({
      where: { id: movementId },
      data: {
        clientName: parsed.data.clientName.trim(),
        movementDate: movementDateParsed,
        notes: parsed.data.notes?.trim() || null,
        ...(hasInvoice ? {} : { items: { create: itemCreates } }),
      },
    });
  });

  return { success: true as const };
}

export async function deleteStoreMovement(movementId: string) {
  const gate = await requireStoresAccess();
  if (!gate.ok) return { success: false as const, error: gate.error };
  if (gate.access.role !== UserRole.ADMIN) {
    return { success: false as const, error: "الحذف متاح للأدمن فقط." };
  }

  const ownerId = await getOwnerUserId();
  const movement = await prisma.storeMovement.findFirst({
    where: { id: movementId, userId: ownerId },
    select: { id: true, invoiceId: true, type: true, status: true },
  });

  if (!movement) return { success: false as const, error: "السجل غير موجود." };

  await prisma.$transaction(async (tx) => {
    await tx.storeMovement.delete({ where: { id: movementId } });
    if (
      movement.invoiceId &&
      movement.type === StoreMovementType.INVOICE_LINK &&
      movement.status === StoreMovementStatus.LINKED
    ) {
      await tx.invoice.update({
        where: { id: movement.invoiceId },
        data: { storeId: null },
      });
    }
  });

  return { success: true as const };
}

export async function createStore(data: unknown) {
  const ownerId = await getOwnerUserId();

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
      userId: ownerId,
    },
  });

  return { success: true as const, data: store };
}

export async function updateStore(id: string, data: unknown) {
  const ownerId = await getOwnerUserId();

  const parsed = storeSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const existing = await prisma.store.findFirst({
    where: { id, userId: ownerId },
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
  const ownerId = await getOwnerUserId();

  const existing = await prisma.store.findFirst({
    where: { id, userId: ownerId },
  });
  if (!existing) {
    return { success: false as const, error: "المستودع غير موجود." };
  }

  await prisma.store.delete({ where: { id } });
  return { success: true as const };
}
