"use server";

import { prisma } from "@/backend/prisma";
import { clientSchema } from "@/frontend/validations/client";
import { requireSession } from "@/backend/auth-utils";
import { InternalCompanyEntity } from "@/generated/prisma/enums";
import { INTERNAL_COMPANY_OPTIONS } from "@/frontend/constants/internal-companies";

async function assertUniqueInternalCompanyLink(
  linkedInternalCompany: InternalCompanyEntity | null | undefined,
  excludeClientId?: string,
): Promise<string | null> {
  if (!linkedInternalCompany) return null;
  const taken = await prisma.client.findFirst({
    where: {
      linkedInternalCompany,
      ...(excludeClientId ? { id: { not: excludeClientId } } : {}),
    },
    select: { id: true, name: true },
  });
  if (taken) {
    return `الجهة المسجّلة مربوطة مسبقاً بالعميل «${taken.name}». يمكن ربط كل جهة بعميل واحد فقط.`;
  }
  return null;
}

export async function ensureGeneralClient() {
  await requireSession();

  const name = "عميل عام";
  const existing = await prisma.client.findFirst({ where: { name } });
  if (existing) return { success: true as const, data: existing };

  const client = await prisma.client.create({
    data: { name },
  });

  return { success: true as const, data: client };
}

const INTERNAL_COMPANY_CLIENT_NAMES: Record<InternalCompanyEntity, string> = {
  [InternalCompanyEntity.SAUDI]: "مؤسسة التميز لاين",
  [InternalCompanyEntity.BAHRAIN]: "التميز للتجارة العامة والخدمات اللوجستية",
};

/** Clients linked to each internal company — used as payment cost-center presets. */
export async function ensureInternalCompanyClients() {
  await requireSession();

  const data: Record<InternalCompanyEntity, { id: string; name: string }> = {
    [InternalCompanyEntity.SAUDI]: { id: "", name: "" },
    [InternalCompanyEntity.BAHRAIN]: { id: "", name: "" },
  };

  for (const opt of INTERNAL_COMPANY_OPTIONS) {
    const existing = await prisma.client.findFirst({
      where: { linkedInternalCompany: opt.value },
      select: { id: true, name: true },
    });
    if (existing) {
      data[opt.value] = existing;
      continue;
    }

    const created = await prisma.client.create({
      data: {
        name: INTERNAL_COMPANY_CLIENT_NAMES[opt.value],
        linkedInternalCompany: opt.value,
      },
      select: { id: true, name: true },
    });
    data[opt.value] = created;
  }

  return { success: true as const, data };
}

export async function getClients(params?: {
  search?: string;
  page?: number;
  limit?: number;
}) {
  await requireSession();

  const page = params?.page || 1;
  const limit = params?.limit || 10;
  const skip = (page - 1) * limit;

  const where = params?.search
    ? {
        OR: [
          { name: { contains: params.search, mode: "insensitive" as const } },
          { company: { contains: params.search, mode: "insensitive" as const } },
        ],
      }
    : {};

  const [clients, total] = await Promise.all([
    prisma.client.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      include: {
        _count: {
          select: {
            invoices: true,
            quotes: true,
            shipments: true,
          },
        },
      },
    }),
    prisma.client.count({ where }),
  ]);

  return {
    success: true as const,
    data: {
      data: clients,
      total,
      pages: Math.ceil(total / limit),
      page,
    },
  };
}

export async function getClientOptions(params?: { search?: string; limit?: number }) {
  await requireSession();

  const limit = params?.limit || 500;
  const where = params?.search
    ? {
        OR: [
          { name: { contains: params.search, mode: "insensitive" as const } },
          { company: { contains: params.search, mode: "insensitive" as const } },
        ],
      }
    : {};

  const clients = await prisma.client.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { id: true, name: true, company: true, phone: true },
  });

  return { success: true as const, data: clients };
}

/** Lightweight client list for the email composer — includes email + language for auto-fill. */
export async function getClientsForEmail(params?: { search?: string; limit?: number }) {
  await requireSession();

  const limit = params?.limit || 1000;
  const where = params?.search
    ? {
        OR: [
          { name: { contains: params.search, mode: "insensitive" as const } },
          { company: { contains: params.search, mode: "insensitive" as const } },
          { email: { contains: params.search, mode: "insensitive" as const } },
        ],
      }
    : {};

  const clients = await prisma.client.findMany({
    where,
    orderBy: { name: "asc" },
    take: limit,
    select: { id: true, name: true, company: true, email: true, phone: true, language: true },
  });

  return { success: true as const, data: clients };
}

export async function getClient(id: string) {
  await requireSession();

  const client = await prisma.client.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          invoices: true,
          quotes: true,
          shipments: true,
        },
      },
    },
  });

  if (!client) {
    return { success: false as const, error: "Client not found" };
  }

  return { success: true as const, data: client };
}

export async function createClient(data: unknown) {
  await requireSession();

  const parsed = clientSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const linkErr = await assertUniqueInternalCompanyLink(parsed.data.linkedInternalCompany);
  if (linkErr) return { success: false as const, error: linkErr };

  const client = await prisma.client.create({
    data: parsed.data,
  });

  return { success: true as const, data: client };
}

export async function updateClient(id: string, data: unknown) {
  await requireSession();

  const parsed = clientSchema.partial().safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  if ("linkedInternalCompany" in parsed.data) {
    const linkErr = await assertUniqueInternalCompanyLink(parsed.data.linkedInternalCompany, id);
    if (linkErr) return { success: false as const, error: linkErr };
  }

  const client = await prisma.client.update({
    where: { id },
    data: parsed.data,
  });

  return { success: true as const, data: client };
}

export async function deleteClient(id: string) {
  await requireSession();

  const related = await prisma.client.findUnique({
    where: { id },
    include: {
      _count: {
        select: { invoices: true, quotes: true, shipments: true },
      },
    },
  });

  if (!related) {
    return { success: false as const, error: "Client not found" };
  }

  const totalRelated =
    related._count.invoices + related._count.quotes + related._count.shipments;

  if (totalRelated > 0) {
    return {
      success: false as const,
      error: `Cannot delete client with ${totalRelated} related records. Delete related invoices, quotes, and shipments first.`,
    };
  }

  await prisma.client.delete({ where: { id } });

  return { success: true as const, data: { deleted: true } };
}
