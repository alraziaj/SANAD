"use server";

import { prisma } from "@/backend/prisma";
import { getOwnerUserId, requireSession } from "@/backend/auth-utils";
import {
  buildSupplierTaxIdMap,
  normalizeSupplierName,
  normalizeSupplierTaxId,
} from "@/backend/purchases/supplier-tax-id";
import { purchaseSchema } from "@/frontend/validations/purchase";
import { generateNumber } from "./numbering";
import { InvoiceStatus, InternalCompanyEntity } from "@/generated/prisma/enums";
import { interCompanySellerLabelAr } from "@/frontend/constants/internal-companies";
import {
  resolvePurchaseCostCenterTagForClient,
} from "@/backend/purchases/cost-center";
import {
  buildLinkedPurchasePayload,
  linkedSalesInvoiceItemDescription,
} from "@/backend/purchases/linked-sales-invoice-item";
import { computePurchaseTotals, safePurchaseNumber } from "@/backend/purchases/purchase-totals";
import {
  deleteDuplicatePurchase,
  deleteDuplicatePurchaseAndTransferAttachments,
  keepDuplicatePurchase,
  listDuplicatePurchaseGroups,
  type DuplicatePurchaseGroup,
} from "@/backend/purchases/purchase-duplicate-resolution";

export type { DuplicatePurchaseGroup };

export type InterCompanyPaymentMirrorRow = {
  id: string;
  purchaseNumber: string;
  supplierName: string;
  clientId: string;
  issueDate: Date;
  currency: string;
  paymentType: string;
  entryType: string;
  taxRate: number;
  subtotal: number;
  taxAmount: number;
  total: number;
  linkedSalesInvoiceId: string;
  linkedSalesInvoiceNumber: string;
  isInterCompanyMirror: true;
  client: {
    id: string;
    name: string;
    company: string | null;
    linkedInternalCompany: InternalCompanyEntity | null;
  };
  items: [];
  attachments: [];
};

function safeNumber(n: unknown): number {
  return safePurchaseNumber(n);
}

async function lookupKnownSupplierTaxId(ownerId: string, supplierName: string): Promise<string | null> {
  const name = normalizeSupplierName(supplierName);
  if (!name) return null;
  const row = await prisma.purchase.findFirst({
    where: {
      userId: ownerId,
      deletedAt: null,
      supplierName: name,
      supplierTaxId: { not: null },
      NOT: { supplierTaxId: "" },
    },
    orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
    select: { supplierTaxId: true },
  });
  return normalizeSupplierTaxId(row?.supplierTaxId);
}

async function resolveSupplierTaxId(
  ownerId: string,
  supplierName: string,
  explicit: string | null | undefined,
): Promise<string | null> {
  const explicitNorm = normalizeSupplierTaxId(explicit);
  if (explicitNorm) return explicitNorm;
  return lookupKnownSupplierTaxId(ownerId, supplierName);
}

async function propagateSupplierTaxId(
  ownerId: string,
  supplierName: string,
  taxId: string | null,
): Promise<void> {
  const tax = normalizeSupplierTaxId(taxId);
  const name = normalizeSupplierName(supplierName);
  if (!tax || !name) return;
  await prisma.purchase.updateMany({
    where: {
      userId: ownerId,
      deletedAt: null,
      supplierName: name,
      OR: [{ supplierTaxId: null }, { supplierTaxId: "" }],
    },
    data: { supplierTaxId: tax },
  });
}

/** Fill missing supplier tax ids from previously recorded values for the same supplier name. */
export async function backfillMissingSupplierTaxIds() {
  const ownerId = await getOwnerUserId();
  const rows = await prisma.purchase.findMany({
    where: { userId: ownerId, deletedAt: null },
    select: { id: true, supplierName: true, supplierTaxId: true, issueDate: true },
    orderBy: { issueDate: "desc" },
  });
  const lookup = buildSupplierTaxIdMap(rows);
  let updated = 0;
  for (const row of rows) {
    if (normalizeSupplierTaxId(row.supplierTaxId)) continue;
    const tax = lookup.get(normalizeSupplierName(row.supplierName));
    if (!tax) continue;
    await prisma.purchase.update({ where: { id: row.id }, data: { supplierTaxId: tax } });
    updated++;
  }
  return { success: true as const, updated };
}

export async function getPurchases(params?: { page?: number; limit?: number }) {
  const ownerId = await getOwnerUserId();
  const page = params?.page || 1;
  const limit = params?.limit || 50;
  const skip = (page - 1) * limit;

  const [rows, total] = await Promise.all([
    prisma.purchase.findMany({
      where: { userId: ownerId, deletedAt: null },
      include: {
        client: true,
        linkedSalesInvoice: {
          select: { id: true, invoiceNumber: true, subtotal: true, taxAmount: true, total: true, taxRate: true, currency: true },
        },
        items: { orderBy: { sortOrder: "asc" } },
        attachments: true,
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.purchase.count({ where: { userId: ownerId, deletedAt: null } }),
  ]);

  return { success: true as const, data: { data: rows, total, pages: Math.ceil(total / limit), page } };
}

/** Sales invoices billed to an internal-company client — shown as purchase mirrors in المدفوعات. */
export async function getInterCompanyPaymentMirrors(params?: { limit?: number }) {
  const ownerId = await getOwnerUserId();
  const limit = params?.limit ?? 200;

  const invoices = await prisma.invoice.findMany({
    where: {
      userId: ownerId,
      deletedAt: null,
      status: { not: InvoiceStatus.CANCELLED },
      client: { linkedInternalCompany: { not: null } },
      NOT: {
        interCompanyPurchase: {
          deletedAt: null,
        },
      },
    },
    include: {
      client: {
        select: { id: true, name: true, company: true, linkedInternalCompany: true },
      },
    },
    orderBy: { issueDate: "desc" },
    take: limit,
  });

  const data: InterCompanyPaymentMirrorRow[] = invoices
    .map((inv) => {
      const buyerEntity = inv.client?.linkedInternalCompany;
      if (!buyerEntity) return null;
      return {
        id: `ic-${inv.id}`,
        purchaseNumber: "—",
        supplierName: interCompanySellerLabelAr(buyerEntity),
        clientId: inv.clientId,
        issueDate: inv.issueDate,
        currency: inv.currency,
        paymentType: "PURCHASE_INVOICE",
        entryType: "DEBIT",
        taxRate: inv.taxRate,
        subtotal: inv.subtotal,
        taxAmount: inv.taxAmount,
        total: inv.total,
        linkedSalesInvoiceId: inv.id,
        linkedSalesInvoiceNumber: inv.invoiceNumber,
        isInterCompanyMirror: true as const,
        client: {
          id: inv.client.id,
          name: inv.client.name,
          company: inv.client.company,
          linkedInternalCompany: inv.client.linkedInternalCompany,
        },
        items: [],
        attachments: [],
      };
    })
    .filter((row): row is InterCompanyPaymentMirrorRow => row !== null);

  return { success: true as const, data };
}

export async function getPurchase(id: string) {
  const ownerId = await getOwnerUserId();
  const row = await prisma.purchase.findFirst({
    where: { id, userId: ownerId, deletedAt: null },
    include: { items: { orderBy: { sortOrder: "asc" } }, attachments: true },
  });
  if (!row) return { success: false as const, error: "Purchase not found" };
  return { success: true as const, data: row };
}

export async function createPurchase(data: unknown) {
  const ownerId = await getOwnerUserId();
  const parsed = purchaseSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  const { notes, totalAmount, taxableInputMode, taxableAmount, nonVatLines, clientId, supplierTaxId, ...rest } = parsed.data;
  const supplierName = rest.supplierName.trim();
  const resolvedSupplierTaxId = await resolveSupplierTaxId(ownerId, supplierName, supplierTaxId);
  const computed = computePurchaseTotals({
    taxRate: rest.taxRate,
    taxableInputMode: taxableInputMode as "INCLUSIVE_TOTAL" | "VAT_ONLY" | "NON_TAX_INVOICE" | undefined,
    taxableAmount: typeof taxableAmount === "number" ? taxableAmount : undefined,
    totalAmount: typeof totalAmount === "number" ? totalAmount : undefined,
    nonVatLines: Array.isArray(nonVatLines) ? (nonVatLines as Array<{ description: string; amount: number }>) : [],
  });

  const purchaseNumber = await generateNumber("purchase", {
    tag: await resolvePurchaseCostCenterTagForClient(clientId, rest.currency),
  });

  const row = await prisma.purchase.create({
    data: {
      user: { connect: { id: ownerId } },
      purchaseNumber,
      supplierName,
      supplierTaxId: resolvedSupplierTaxId,
      client: clientId ? { connect: { id: clientId } } : undefined,
      issueDate: rest.issueDate,
      currency: rest.currency,
      paymentType: rest.paymentType,
      entryType: rest.entryType,
      taxRate: rest.taxRate,
      notes: notes?.trim() || null,
      subtotal: computed.subtotal,
      taxAmount: computed.taxAmount,
      total: computed.total,
      items: { create: computed.itemsToCreate },
    },
    include: { items: true, attachments: true },
  });

  await propagateSupplierTaxId(ownerId, supplierName, resolvedSupplierTaxId);

  return { success: true as const, data: row };
}

/** Preview the next PUR-SA / PUR-BH number for a cost center without consuming it. */
export async function peekNextPurchaseNumber(clientId: string | null | undefined, currency: string) {
  await getOwnerUserId();
  const tag = await resolvePurchaseCostCenterTagForClient(clientId, currency);
  const settings = await prisma.companySettings.findFirst({
    select: { purchasePrefix: true, nextPurchaseNumberByTag: true },
  });
  const prefix = settings?.purchasePrefix ?? "PUR";
  const mapRaw = settings?.nextPurchaseNumberByTag;
  const map =
    mapRaw && typeof mapRaw === "object" && !Array.isArray(mapRaw)
      ? (mapRaw as Record<string, unknown>)
      : {};
  const cur = Number(map[tag]);
  const next = Number.isFinite(cur) && cur > 0 ? cur : 1;
  const purchaseNumber = `${prefix}-${tag}-${String(next).padStart(5, "0")}`;
  return { success: true as const, data: { purchaseNumber, tag } };
}

export async function updatePurchase(id: string, data: unknown) {
  const ownerId = await getOwnerUserId();
  const existing = await prisma.purchase.findFirst({
    where: { id, userId: ownerId },
    select: { id: true, purchaseNumber: true, clientId: true, currency: true, linkedSalesInvoiceId: true },
  });
  if (!existing) return { success: false as const, error: "Purchase not found" };

  const parsed = purchaseSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message ?? "Validation error" };
  }

  if (existing.linkedSalesInvoiceId) {
    const invoice = await prisma.invoice.findFirst({
      where: { id: existing.linkedSalesInvoiceId, userId: ownerId, deletedAt: null },
      select: {
        invoiceNumber: true,
        subtotal: true,
        taxAmount: true,
        total: true,
        taxRate: true,
      },
    });
    if (!invoice) {
      return { success: false as const, error: "فاتورة المبيعات المرتبطة غير موجودة." };
    }

    const nonVatLines = (Array.isArray(parsed.data.nonVatLines) ? parsed.data.nonVatLines : [])
      .map((l) => ({
        description: String(l.description ?? "").trim(),
        amount: Math.max(0, safeNumber(l.amount)),
      }))
      .filter((x) => x.description && x.amount > 0);
    const syncDescription = linkedSalesInvoiceItemDescription(invoice.invoiceNumber);
    const {
      taxableInputMode,
      taxableAmount,
      taxRate: parsedTaxRate,
    } = parsed.data;
    const userTaxRate = Math.max(0, safeNumber(parsedTaxRate));
    const built = buildLinkedPurchasePayload({
      invoice: {
        invoiceNumber: invoice.invoiceNumber,
        subtotal: invoice.subtotal,
        taxAmount: invoice.taxAmount,
        total: invoice.total,
        taxRate: invoice.taxRate,
      },
      syncDescription,
      userTaxRate,
      taxableInputMode: taxableInputMode as "INCLUSIVE_TOTAL" | "VAT_ONLY" | "NON_TAX_INVOICE" | undefined,
      taxableAmount: typeof taxableAmount === "number" ? taxableAmount : undefined,
      nonVatLines,
    });

    const row = await prisma.$transaction(async (tx) => {
      await tx.purchaseItem.deleteMany({ where: { purchaseId: id } });
      return tx.purchase.update({
        where: { id },
        data: {
          subtotal: built.subtotal,
          taxAmount: built.taxAmount,
          total: built.total,
          taxRate: built.taxRate,
          items: {
            create: built.items.map((item) => ({
              description: item.description,
              vatApplicable: item.vatApplicable,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              total: item.total,
              sortOrder: item.sortOrder,
            })),
          },
        },
        include: { items: true, attachments: true, linkedSalesInvoice: { select: { id: true, invoiceNumber: true } } },
      });
    });

    return { success: true as const, data: row };
  }

  const {
    notes,
    totalAmount,
    taxableInputMode,
    taxableAmount,
    nonVatLines,
    clientId,
    supplierTaxId,
    purchaseNumberMode,
    ...rest
  } = parsed.data;
  const supplierName = rest.supplierName.trim();
  const resolvedSupplierTaxId = await resolveSupplierTaxId(ownerId, supplierName, supplierTaxId);
  const computed = computePurchaseTotals({
    taxRate: rest.taxRate,
    taxableInputMode: taxableInputMode as "INCLUSIVE_TOTAL" | "VAT_ONLY" | "NON_TAX_INVOICE" | undefined,
    taxableAmount: typeof taxableAmount === "number" ? taxableAmount : undefined,
    totalAmount: typeof totalAmount === "number" ? totalAmount : undefined,
    nonVatLines: Array.isArray(nonVatLines) ? (nonVatLines as Array<{ description: string; amount: number }>) : [],
  });

  let nextPurchaseNumber: string | undefined;
  const resolvedClientId = clientId ? clientId : null;
  if (resolvedClientId !== existing.clientId) {
    const oldTag = await resolvePurchaseCostCenterTagForClient(existing.clientId, existing.currency);
    const newTag = await resolvePurchaseCostCenterTagForClient(resolvedClientId, rest.currency);
    if (oldTag !== newTag && purchaseNumberMode === "reassign") {
      nextPurchaseNumber = await generateNumber("purchase", { tag: newTag });
    }
  }

  const row = await prisma.$transaction(async (tx) => {
    await tx.purchaseItem.deleteMany({ where: { purchaseId: id } });
    return tx.purchase.update({
      where: { id },
      data: {
        supplierName,
        supplierTaxId: resolvedSupplierTaxId,
        clientId: resolvedClientId,
        ...(nextPurchaseNumber ? { purchaseNumber: nextPurchaseNumber } : {}),
        issueDate: rest.issueDate,
        currency: rest.currency,
        paymentType: rest.paymentType,
        entryType: rest.entryType,
        taxRate: rest.taxRate,
        notes: notes?.trim() || null,
        subtotal: computed.subtotal,
        taxAmount: computed.taxAmount,
        total: computed.total,
        items: { create: computed.itemsToCreate },
      },
      include: { items: true, attachments: true },
    });
  });

  await propagateSupplierTaxId(ownerId, supplierName, resolvedSupplierTaxId);

  return { success: true as const, data: row };
}

export async function deletePurchase(id: string) {
  const ownerId = await getOwnerUserId();
  const existing = await prisma.purchase.findFirst({
    where: { id, userId: ownerId, deletedAt: null },
    include: { attachments: true },
  });
  if (!existing) return { success: false as const, error: "فاتورة الشراء غير موجودة." };
  if (existing.linkedSalesInvoiceId) {
    return { success: false as const, error: "لا يمكن حذف مدفوعات مرتبطة بفاتورة مبيعات." };
  }

  await prisma.purchase.update({ where: { id }, data: { deletedAt: new Date() } });
  return { success: true as const, data: { deleted: true } };
}

export async function getDeletedPurchases(params?: { limit?: number }) {
  const ownerId = await getOwnerUserId();
  const limit = params?.limit ?? 200;
  const rows = await prisma.purchase.findMany({
    where: { userId: ownerId, deletedAt: { not: null } },
    include: { client: true, items: { orderBy: { sortOrder: "asc" } }, attachments: true },
    orderBy: { deletedAt: "desc" },
    take: limit,
  });
  return { success: true as const, data: rows };
}

export async function restorePurchaseFromTrash(id: string) {
  const ownerId = await getOwnerUserId();
  const row = await prisma.purchase.findFirst({ where: { id, userId: ownerId } });
  if (!row) return { success: false as const, error: "المدفوعات غير موجودة." };
  if (!row.deletedAt) return { success: true as const };
  await prisma.purchase.update({ where: { id }, data: { deletedAt: null } });
  return { success: true as const };
}

export async function getDuplicatePurchaseResolutionSummary() {
  await requireSession();
  const ownerId = await getOwnerUserId();
  const groups = await listDuplicatePurchaseGroups(ownerId);
  return {
    success: true as const,
    data: {
      count: groups.length,
      groups,
    },
  };
}

export async function keepDuplicatePurchaseAction(duplicatePurchaseId: string) {
  await requireSession();
  const ownerId = await getOwnerUserId();
  return keepDuplicatePurchase(ownerId, duplicatePurchaseId);
}

export async function deleteDuplicatePurchaseAction(duplicatePurchaseId: string) {
  await requireSession();
  const ownerId = await getOwnerUserId();
  return deleteDuplicatePurchase(ownerId, duplicatePurchaseId);
}

export async function deleteDuplicatePurchaseAndTransferAttachmentsAction(
  duplicatePurchaseId: string,
  linkedPurchaseId: string,
) {
  await requireSession();
  const ownerId = await getOwnerUserId();
  return deleteDuplicatePurchaseAndTransferAttachments(ownerId, duplicatePurchaseId, linkedPurchaseId);
}

