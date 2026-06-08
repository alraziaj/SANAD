"use client";

import {
  deleteStoreMovement,
  dispenseStoreGoods,
  getLinkedInvoicesForStore,
  getStoreMovements,
  receiveStoreGoods,
  updateStoreMovement,
} from "@/backend/actions/store-actions";
import {
  ClientSearchCombobox,
  type ClientComboboxOption,
} from "@/components/dashboard/client-search-combobox";
import {
  DashboardActionsMenu,
  type DashboardActionMenuItem,
} from "@/components/dashboard/dashboard-actions-menu";
import type { Store } from "@/generated/prisma/browser";
import { InvoiceStatus, StoreMovementStatus } from "@/generated/prisma/enums";
import { formatDate } from "@/frontend/format";
import {
  FileDown,
  Loader2,
  PackageOpen,
  PackagePlus,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";

export type StoreMovementRow = {
  id: string;
  storeId: string;
  invoiceId: string | null;
  type: string;
  status: StoreMovementStatus;
  clientName: string;
  movementDate: Date;
  notes: string | null;
  keeperDisplayName: string;
  store: { id: string; name: string; country: string; city: string };
  invoice: { id: string; invoiceNumber: string; status: InvoiceStatus } | null;
  items: Array<{ description: string; quantity: number }>;
};

type LineDraft = { description: string; quantity: string };

type LinkedInvoiceOption = {
  id: string;
  invoiceNumber: string;
  clientId: string | null;
  client: { name: string; company: string | null };
};

type Props = {
  initialMovements: StoreMovementRow[];
  stores: Store[];
  keepers: Array<{ id: string; name: string }>;
  isAdmin: boolean;
  clients: ClientComboboxOption[];
};

function clientDisplayName(client: { name: string; company: string | null }): string {
  return client.company?.trim() || client.name?.trim() || "";
}

function statusLabelAr(status: StoreMovementStatus): string {
  switch (status) {
    case StoreMovementStatus.LINKED:
      return "مرتبطة";
    case StoreMovementStatus.RECEIVED:
      return "مستلمة";
    case StoreMovementStatus.DISBURSED:
      return "مصروفة";
    default:
      return status;
  }
}

function statusClass(status: StoreMovementStatus): string {
  switch (status) {
    case StoreMovementStatus.LINKED:
      return "bg-sky-100 text-sky-900";
    case StoreMovementStatus.RECEIVED:
      return "bg-emerald-100 text-emerald-900";
    case StoreMovementStatus.DISBURSED:
      return "bg-gray-200 text-gray-800";
    default:
      return "bg-gray-100 text-gray-700";
  }
}

function newLine(): LineDraft {
  return { description: "", quantity: "1" };
}

const storeActionIcon = "h-5 w-5 shrink-0";

function buildMovementActionItems(
  row: StoreMovementRow,
  opts: {
    busy: boolean;
    isAdmin: boolean;
    onEdit: () => void;
    onDispense: () => void;
    onReceivePdf: () => void;
    onDispensePdf: () => void;
    onDelete: () => void;
  },
): DashboardActionMenuItem[] {
  const items: DashboardActionMenuItem[] = [];

  if (row.status === StoreMovementStatus.RECEIVED) {
    items.push(
      {
        id: "edit",
        label: "تعديل",
        icon: <Pencil className={storeActionIcon} strokeWidth={2.25} aria-hidden />,
        onClick: opts.onEdit,
        disabled: opts.busy,
      },
      {
        id: "dispense",
        label: "صرف من المستودع",
        icon: <PackageOpen className={storeActionIcon} strokeWidth={2.25} aria-hidden />,
        onClick: opts.onDispense,
        disabled: opts.busy,
      },
    );
  }

  if (
    row.status === StoreMovementStatus.RECEIVED ||
    row.status === StoreMovementStatus.DISBURSED
  ) {
    items.push({
      id: "receive-pdf",
      label: "تحميل نموذج الاستلام",
      icon: <FileDown className={storeActionIcon} strokeWidth={2.25} aria-hidden />,
      onClick: opts.onReceivePdf,
      disabled: opts.busy,
    });
  }

  if (row.status === StoreMovementStatus.DISBURSED) {
    items.push({
      id: "dispense-pdf",
      label: "تحميل نموذج الصرف",
      icon: <FileDown className={storeActionIcon} strokeWidth={2.25} aria-hidden />,
      onClick: opts.onDispensePdf,
      disabled: opts.busy,
    });
  }

  if (opts.isAdmin) {
    items.push({
      id: "delete",
      label: "حذف",
      icon: <Trash2 className={storeActionIcon} strokeWidth={2.25} aria-hidden />,
      onClick: opts.onDelete,
      disabled: opts.busy,
      danger: true,
    });
  }

  return items;
}

export function StoresPageClient({ initialMovements, stores, keepers, isAdmin, clients }: Props) {
  const [rows, setRows] = useState(initialMovements);
  const [storeFilter, setStoreFilter] = useState("");
  const [keeperFilter, setKeeperFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const [receiveOpen, setReceiveOpen] = useState(false);
  const [receiveStoreId, setReceiveStoreId] = useState("");
  const [receiveClientId, setReceiveClientId] = useState("");
  const [receiveClientName, setReceiveClientName] = useState("");
  const [receiveDate, setReceiveDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [receiveInvoiceId, setReceiveInvoiceId] = useState("");
  const [receiveNotes, setReceiveNotes] = useState("");
  const [receiveLines, setReceiveLines] = useState<LineDraft[]>(() => [newLine()]);
  const [receiveSaving, setReceiveSaving] = useState(false);
  const [linkedInvoices, setLinkedInvoices] = useState<LinkedInvoiceOption[]>([]);
  const [linkedLoading, setLinkedLoading] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editRow, setEditRow] = useState<StoreMovementRow | null>(null);
  const [editClientName, setEditClientName] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editLines, setEditLines] = useState<LineDraft[]>(() => [newLine()]);
  const [editSaving, setEditSaving] = useState(false);

  async function refresh(filters?: { storeId?: string; keeperUserId?: string }) {
    setLoading(true);
    setError("");
    try {
      const r = await getStoreMovements({
        storeId: (filters?.storeId ?? storeFilter) || undefined,
        keeperUserId: (filters?.keeperUserId ?? keeperFilter) || undefined,
      });
      if (!r.success) {
        setError(r.error);
        return;
      }
      setRows(r.data as StoreMovementRow[]);
    } finally {
      setLoading(false);
    }
  }

  async function onStoreFilterChange(v: string) {
    setStoreFilter(v);
    await refresh({ storeId: v, keeperUserId: keeperFilter });
  }

  async function onKeeperFilterChange(v: string) {
    setKeeperFilter(v);
    await refresh({ storeId: storeFilter, keeperUserId: v });
  }

  function openReceiveModal() {
    setReceiveStoreId(stores[0]?.id ?? "");
    setReceiveClientId("");
    setReceiveClientName("");
    setReceiveDate(new Date().toISOString().slice(0, 10));
    setReceiveInvoiceId("");
    setReceiveNotes("");
    setReceiveLines([newLine()]);
    setLinkedInvoices([]);
    setReceiveOpen(true);
    if (stores[0]?.id) void loadLinkedInvoices(stores[0].id);
  }

  const filteredLinkedInvoices = useMemo(() => {
    if (!isAdmin) return linkedInvoices;
    if (!receiveClientId) return [];
    return linkedInvoices.filter((inv) => inv.clientId === receiveClientId);
  }, [isAdmin, linkedInvoices, receiveClientId]);

  const receiveWithInvoice = Boolean(receiveInvoiceId.trim());

  function onReceiveClientChange(clientId: string) {
    setReceiveClientId(clientId);
    setReceiveInvoiceId("");
    const client = clients.find((c) => c.id === clientId);
    setReceiveClientName(
      client ? (client.company?.trim() || client.name?.trim() || "") : "",
    );
  }

  async function loadLinkedInvoices(storeId: string) {
    if (!storeId) {
      setLinkedInvoices([]);
      return;
    }
    setLinkedLoading(true);
    try {
      const r = await getLinkedInvoicesForStore(storeId);
      if (r.success) setLinkedInvoices(r.data);
    } finally {
      setLinkedLoading(false);
    }
  }

  async function handleReceiveSubmit(e: React.FormEvent) {
    e.preventDefault();
    setReceiveSaving(true);
    setError("");
    try {
      const invoiceId = receiveInvoiceId.trim() || null;
      const items = invoiceId
        ? []
        : receiveLines
            .map((l) => ({
              description: l.description.trim(),
              quantity: parseFloat(l.quantity),
            }))
            .filter((l) => l.description && Number.isFinite(l.quantity) && l.quantity > 0);

      const r = await receiveStoreGoods({
        storeId: receiveStoreId,
        clientName: receiveClientName.trim(),
        movementDate: receiveDate,
        invoiceId,
        items,
        notes: receiveNotes.trim() || null,
      });
      if (!r.success) {
        setError(r.error);
        return;
      }
      setReceiveOpen(false);
      await refresh();
    } finally {
      setReceiveSaving(false);
    }
  }

  async function handleDispense(id: string) {
    if (!window.confirm("تأكيد صرف البضائع من المستودع؟")) return;
    setRowBusy(id);
    setError("");
    try {
      const r = await dispenseStoreGoods(id);
      if (!r.success) {
        setError(r.error);
        return;
      }
      await refresh();
    } finally {
      setRowBusy(null);
    }
  }

  function openEditModal(row: StoreMovementRow) {
    setEditRow(row);
    setEditClientName(row.clientName);
    setEditDate(new Date(row.movementDate).toISOString().slice(0, 10));
    setEditNotes(row.notes ?? "");
    setEditLines(
      row.items.length > 0
        ? row.items.map((it) => ({
            description: it.description,
            quantity: String(it.quantity),
          }))
        : [newLine()],
    );
    setEditOpen(true);
  }

  async function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editRow) return;
    setEditSaving(true);
    setError("");
    try {
      const hasInvoice = Boolean(editRow.invoiceId);
      const items = hasInvoice
        ? []
        : editLines
            .map((l) => ({
              description: l.description.trim(),
              quantity: parseFloat(l.quantity),
            }))
            .filter((l) => l.description && Number.isFinite(l.quantity) && l.quantity > 0);

      const r = await updateStoreMovement(editRow.id, {
        clientName: editClientName.trim(),
        movementDate: editDate,
        notes: editNotes.trim() || null,
        items,
      });
      if (!r.success) {
        setError(r.error);
        return;
      }
      setEditOpen(false);
      setEditRow(null);
      await refresh();
    } finally {
      setEditSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("حذف هذا السجل نهائياً؟")) return;
    setRowBusy(id);
    setError("");
    try {
      const r = await deleteStoreMovement(id);
      if (!r.success) {
        setError(r.error);
        return;
      }
      await refresh();
    } finally {
      setRowBusy(null);
    }
  }

  async function downloadMovementPdf(id: string, kind: "receive" | "dispense") {
    setRowBusy(id);
    setError("");
    try {
      const res = await fetch(`/api/store-movements/${id}/pdf?kind=${kind}`, {
        credentials: "include",
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(body?.error ?? "تعذر تحميل النموذج.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } finally {
      setRowBusy(null);
    }
  }

  const hasStores = stores.length > 0;

  const sortedRows = useMemo(() => rows, [rows]);

  return (
    <div dir="rtl" lang="ar" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-dark">المستودعات</h1>
          <p className="mt-1 text-sm text-gray-600">
            سجل الفواتير المرتبطة وحركات استلام وصرف البضائع. إدارة المستودعات من الإعدادات.
          </p>
        </div>
        <button
          type="button"
          onClick={openReceiveModal}
          disabled={!hasStores}
          className="inline-flex items-center gap-2 rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-50"
        >
          <PackagePlus className="h-4 w-4" aria-hidden />
          إضافة بضائع
        </button>
      </div>

      {!hasStores ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          أضف مستودعات من الإعدادات ← المستودعات أولاً.
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">المستودع</label>
          <select
            value={storeFilter}
            onChange={(e) => void onStoreFilterChange(e.target.value)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">الكل</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">أمين المستودع</label>
          <select
            value={keeperFilter}
            onChange={(e) => void onKeeperFilterChange(e.target.value)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">الكل</option>
            {keepers.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-brand-light" aria-hidden />
          </div>
        ) : (
          <table className="min-w-full text-sm">
            <thead className="border-b border-gray-200 bg-gray-50">
              <tr>
                <th className="px-4 py-2.5 text-start font-semibold text-gray-700">المستودع</th>
                <th className="px-4 py-2.5 text-start font-semibold text-gray-700">الفاتورة المرتبطة</th>
                <th className="px-4 py-2.5 text-start font-semibold text-gray-700">التاريخ</th>
                <th className="px-4 py-2.5 text-start font-semibold text-gray-700">الحالة</th>
                <th className="px-4 py-2.5 text-start font-semibold text-gray-700">اسم العميل</th>
                <th className="px-4 py-2.5 text-start font-semibold text-gray-700">أمين المستودع</th>
                <th className="px-4 py-2.5 text-start font-semibold text-gray-700">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sortedRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-gray-500">
                    لا توجد سجلات بعد. يربط الأدمن الفواتير من تاب الشحنات، ويستلم أمين المستودع البضائع من هنا.
                  </td>
                </tr>
              ) : (
                sortedRows.map((row) => {
                  const busy = rowBusy === row.id;
                  const actionItems = buildMovementActionItems(row, {
                    busy,
                    isAdmin,
                    onEdit: () => openEditModal(row),
                    onDispense: () => void handleDispense(row.id),
                    onReceivePdf: () => void downloadMovementPdf(row.id, "receive"),
                    onDispensePdf: () => void downloadMovementPdf(row.id, "dispense"),
                    onDelete: () => void handleDelete(row.id),
                  });
                  return (
                    <tr key={row.id} className="hover:bg-gray-50/80">
                      <td className="px-4 py-3 font-medium text-gray-900">{row.store.name}</td>
                      <td className="px-4 py-3 text-gray-800" dir="ltr">
                        {row.invoice?.invoiceNumber ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-gray-700">{formatDate(row.movementDate)}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusClass(row.status)}`}
                        >
                          {statusLabelAr(row.status)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-800">{row.clientName}</td>
                      <td className="px-4 py-3 text-gray-800">{row.keeperDisplayName}</td>
                      <td className="px-4 py-3">
                        {actionItems.length > 0 ? (
                          <DashboardActionsMenu
                            triggerTitle="إجراءات المستودع"
                            items={actionItems}
                          />
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}
      </div>

      {editOpen && editRow ? (
        <div className="fixed inset-0 z-[2147483647] flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-slate-900/55"
            aria-label="إغلاق"
            onClick={() => setEditOpen(false)}
          />
          <div className="relative z-10 max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-brand-dark">تعديل الاستلام</h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleEditSubmit(e)} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">اسم العميل</label>
                <input
                  value={editClientName}
                  onChange={(e) => setEditClientName(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">التاريخ</label>
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2"
                  required
                />
              </div>
              {editRow.invoice ? (
                <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">
                  مرتبط بالفاتورة: {editRow.invoice.invoiceNumber}
                </p>
              ) : null}
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">ملاحظة</label>
                <textarea
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  rows={3}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              </div>
              {!editRow.invoiceId ? (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="text-sm font-medium text-gray-700">البنود</label>
                    <button
                      type="button"
                      onClick={() => setEditLines((ls) => [...ls, newLine()])}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand-light hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      بند
                    </button>
                  </div>
                  <div className="space-y-2">
                    {editLines.map((line, idx) => (
                      <div key={idx} className="flex gap-2">
                        <input
                          value={line.description}
                          onChange={(e) =>
                            setEditLines((ls) =>
                              ls.map((l, i) => (i === idx ? { ...l, description: e.target.value } : l)),
                            )
                          }
                          placeholder="الوصف"
                          className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm"
                          required
                        />
                        <input
                          type="number"
                          min="0.01"
                          step="any"
                          value={line.quantity}
                          onChange={(e) =>
                            setEditLines((ls) =>
                              ls.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l)),
                            )
                          }
                          className="w-20 rounded-lg border border-gray-300 px-2 py-2 text-sm"
                          dir="ltr"
                          required
                        />
                        {editLines.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => setEditLines((ls) => ls.filter((_, i) => i !== idx))}
                            className="rounded-lg border border-red-200 p-2 text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="inline-flex items-center gap-2 rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {editSaving ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  ) : (
                    <Pencil className="h-4 w-4" aria-hidden />
                  )}
                  {editSaving ? "جاري الحفظ…" : "حفظ التعديلات"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {receiveOpen ? (
        <div className="fixed inset-0 z-[2147483647] flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-slate-900/55"
            aria-label="إغلاق"
            onClick={() => setReceiveOpen(false)}
          />
          <div className="relative z-10 max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-brand-dark">إضافة بضائع (استلام)</h2>
              <button
                type="button"
                onClick={() => setReceiveOpen(false)}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleReceiveSubmit(e)} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">المستودع</label>
                <select
                  value={receiveStoreId}
                  onChange={(e) => {
                    setReceiveStoreId(e.target.value);
                    setReceiveInvoiceId("");
                    if (isAdmin) setReceiveClientId("");
                    void loadLinkedInvoices(e.target.value);
                  }}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2"
                  required
                >
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.city})
                    </option>
                  ))}
                </select>
              </div>
              {isAdmin ? (
                <ClientSearchCombobox
                  id="receive-client"
                  label="العميل"
                  clients={clients}
                  value={receiveClientId}
                  onChange={onReceiveClientChange}
                  required
                />
              ) : (
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">اسم العميل</label>
                  <input
                    value={receiveClientName}
                    onChange={(e) => setReceiveClientName(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2"
                    required
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">التاريخ</label>
                <input
                  type="date"
                  value={receiveDate}
                  onChange={(e) => setReceiveDate(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  الفاتورة (اختياري)
                </label>
                <select
                  value={receiveInvoiceId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setReceiveInvoiceId(id);
                    const inv = linkedInvoices.find((x) => x.id === id);
                    if (inv) {
                      if (isAdmin && inv.clientId) {
                        setReceiveClientId(inv.clientId);
                      }
                      setReceiveClientName(clientDisplayName(inv.client));
                    }
                  }}
                  disabled={linkedLoading || (isAdmin && !receiveClientId)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 disabled:opacity-60"
                >
                  <option value="">
                    {isAdmin && !receiveClientId
                      ? "— اختر العميل أولاً —"
                      : "— بدون فاتورة —"}
                  </option>
                  {filteredLinkedInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber}
                    </option>
                  ))}
                </select>
              </div>
              {receiveWithInvoice ? (
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    ملاحظة (اختياري)
                  </label>
                  <textarea
                    value={receiveNotes}
                    onChange={(e) => setReceiveNotes(e.target.value)}
                    rows={3}
                    placeholder="ملاحظة على الاستلام…"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
              ) : (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="text-sm font-medium text-gray-700">البنود</label>
                    <button
                      type="button"
                      onClick={() => setReceiveLines((ls) => [...ls, newLine()])}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand-light hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      بند
                    </button>
                  </div>
                  <div className="space-y-2">
                    {receiveLines.map((line, idx) => (
                      <div key={idx} className="flex gap-2">
                        <input
                          value={line.description}
                          onChange={(e) =>
                            setReceiveLines((ls) =>
                              ls.map((l, i) => (i === idx ? { ...l, description: e.target.value } : l)),
                            )
                          }
                          placeholder="الوصف"
                          className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm"
                          required
                        />
                        <input
                          type="number"
                          min="0.01"
                          step="any"
                          value={line.quantity}
                          onChange={(e) =>
                            setReceiveLines((ls) =>
                              ls.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l)),
                            )
                          }
                          className="w-20 rounded-lg border border-gray-300 px-2 py-2 text-sm"
                          dir="ltr"
                          required
                        />
                        {receiveLines.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => setReceiveLines((ls) => ls.filter((_, i) => i !== idx))}
                            className="rounded-lg border border-red-200 p-2 text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
                <button
                  type="button"
                  onClick={() => setReceiveOpen(false)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={receiveSaving}
                  className="rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {receiveSaving ? "جاري الحفظ…" : "حفظ الاستلام"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
