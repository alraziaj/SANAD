"use client";

import {
  createPurchaseOrder,
  updatePurchaseOrder,
  deletePurchaseOrder,
  getPurchaseOrders,
} from "@/backend/actions/purchase-order-actions";
import { useDashboardTopbarActions } from "@/components/dashboard/dashboard-topbar-actions";
import { DashboardActionsMenu } from "@/components/dashboard/dashboard-actions-menu";
import { QUOTE_CURRENCY_OPTIONS as CURRENCIES } from "@/frontend/constants/quote-currencies";
import { formatDate, formatDecimal } from "@/frontend/format";
import {
  Building2,
  ClipboardList,
  FileDown,
  Globe,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useCallback, useEffect, useState } from "react";

// ── Types ─────────────────────────────────────────────────────────────────────

type PurchaseOrderItemType = {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number | null;
  total: number;
  sortOrder: number;
  purchaseOrderId: string;
};

type PurchaseOrderType = {
  id: string;
  poNumber: string;
  userId: string;
  companyType: string;
  customCompanyName: string | null;
  supplierName: string;
  supplierPhone: string | null;
  supplierEmail: string | null;
  supplierAddress: string | null;
  supplierContact: string | null;
  currency: string;
  issueDate: Date | string;
  taxRate: number;
  subtotal: number;
  taxAmount: number;
  total: number;
  notes: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  deletedAt: Date | string | null;
  items: PurchaseOrderItemType[];
};

export type PoRow = PurchaseOrderType;
type CompanyChoice = "SAUDI" | "BAHRAIN" | "CUSTOM";

type PoLine = {
  key: string;
  description: string;
  quantity: string;
  unitPrice: string;
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function newLine(): PoLine {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    description: "",
    quantity: "1",
    unitPrice: "",
  };
}

function companyLabel(companyType: string, customName: string | null | undefined): string {
  if (companyType === "SAUDI") return "التميز لاين (السعودية)";
  if (companyType === "BAHRAIN") return "التميز للتجارة (البحرين)";
  return customName?.trim() || "شركة مخصصة";
}

function defaultCurrency(choice: CompanyChoice): string {
  if (choice === "SAUDI") return "SAR";
  if (choice === "BAHRAIN") return "BHD";
  return "USD";
}

function computeSubtotal(lines: PoLine[]): number {
  return lines.reduce((s, l) => {
    const qty = parseFloat(l.quantity) || 0;
    const price = l.unitPrice.trim() ? parseFloat(l.unitPrice) || 0 : 0;
    return s + qty * price;
  }, 0);
}

function fmtMoney(n: number, cur: string) {
  return `${formatDecimal(n, 2)} ${cur}`;
}

// ── Component ─────────────────────────────────────────────────────────────────

type Props = { initialPurchaseOrders: PoRow[] };

export function PurchaseOrdersPageClient({ initialPurchaseOrders }: Props) {
  useDashboardTopbarActions();

  const [pos, setPos] = useState<PoRow[]>(initialPurchaseOrders);
  const [rowBusy, setRowBusy] = useState<{ id: string; kind: "download" } | null>(null);

  // ── Unified create/edit modal ──────────────────────────────────────────────
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingPo, setEditingPo] = useState<PoRow | null>(null);

  // Form state
  const [companyType, setCompanyType] = useState<CompanyChoice>("SAUDI");
  const [customCompanyName, setCustomCompanyName] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [supplierPhone, setSupplierPhone] = useState("");
  const [supplierEmail, setSupplierEmail] = useState("");
  const [supplierAddress, setSupplierAddress] = useState("");
  const [supplierContact, setSupplierContact] = useState("");
  const [currency, setCurrency] = useState("SAR");
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [taxRate, setTaxRate] = useState("0");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<PoLine[]>(() => [newLine()]);

  // Delete
  const [deleteTarget, setDeleteTarget] = useState<PoRow | null>(null);
  const [deleteSaving, setDeleteSaving] = useState(false);

  // Lock body scroll when modal is open
  useEffect(() => {
    if (modalOpen) document.documentElement.style.overflow = "hidden";
    else document.documentElement.style.overflow = "";
    return () => { document.documentElement.style.overflow = ""; };
  }, [modalOpen]);

  const refreshList = useCallback(async () => {
    const r = await getPurchaseOrders({ limit: 200 });
    if (r.success) setPos(r.data.data as PoRow[]);
  }, []);

  async function downloadPdf(po: PoRow) {
    setRowBusy({ id: po.id, kind: "download" });
    try {
      const res = await fetch(`/api/purchase-orders/${po.id}/pdf`, { credentials: "include" });
      if (!res.ok) { toast.error("تعذر تنزيل ملف PDF"); return; }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${po.poNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch { toast.error("تعذر تنزيل ملف PDF"); }
    finally { setRowBusy(null); }
  }

  // ── Open / close ──────────────────────────────────────────────────────────
  function openNew() {
    setEditingPo(null);
    setCompanyType("SAUDI");
    setCustomCompanyName("");
    setCurrency("SAR");
    setSupplierName("");
    setSupplierPhone("");
    setSupplierEmail("");
    setSupplierAddress("");
    setSupplierContact("");
    setIssueDate(new Date().toISOString().slice(0, 10));
    setTaxRate("0");
    setNotes("");
    setLines([newLine()]);
    setModalOpen(true);
  }

  function openEdit(po: PoRow) {
    setEditingPo(po);
    setCompanyType(po.companyType as CompanyChoice);
    setCustomCompanyName(po.customCompanyName ?? "");
    setSupplierName(po.supplierName);
    setSupplierPhone(po.supplierPhone ?? "");
    setSupplierEmail(po.supplierEmail ?? "");
    setSupplierAddress(po.supplierAddress ?? "");
    setSupplierContact(po.supplierContact ?? "");
    setCurrency(po.currency);
    setIssueDate(new Date(po.issueDate).toISOString().slice(0, 10));
    setTaxRate(String(po.taxRate ?? 0));
    setNotes(po.notes ?? "");
    setLines(
      po.items.length > 0
        ? po.items.map((it: PurchaseOrderItemType) => ({
            key: it.id,
            description: it.description,
            quantity: String(it.quantity),
            unitPrice: it.unitPrice !== null && it.unitPrice !== undefined ? String(it.unitPrice) : "",
          }))
        : [newLine()],
    );
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditingPo(null);
  }

  // When company type changes, auto-update currency (only on new PO)
  function handleCompanyChange(choice: CompanyChoice) {
    setCompanyType(choice);
    if (!editingPo) setCurrency(defaultCurrency(choice));
  }

  // ── Save ──────────────────────────────────────────────────────────────────
  async function handleSave() {
    if (companyType === "CUSTOM" && !customCompanyName.trim()) {
      toast.error("أدخل اسم الشركة المخصصة");
      return;
    }
    if (!supplierName.trim()) {
      toast.error("أدخل اسم المورد");
      return;
    }
    const validLines = lines.filter((l) => l.description.trim());
    if (validLines.length === 0) {
      toast.error("أضف بنداً واحداً على الأقل");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        companyType,
        customCompanyName: customCompanyName.trim() || undefined,
        supplierName: supplierName.trim(),
        supplierPhone: supplierPhone.trim() || undefined,
        supplierEmail: supplierEmail.trim() || undefined,
        supplierAddress: supplierAddress.trim() || undefined,
        supplierContact: supplierContact.trim() || undefined,
        currency,
        issueDate,
        taxRate: parseFloat(taxRate) || 0,
        notes: notes.trim() || undefined,
        items: validLines.map((l, i) => ({
          description: l.description.trim(),
          quantity: parseFloat(l.quantity) || 1,
          unitPrice: l.unitPrice.trim() ? parseFloat(l.unitPrice) : null,
          sortOrder: i,
        })),
      };

      const r = editingPo
        ? await updatePurchaseOrder(editingPo.id, payload)
        : await createPurchaseOrder(payload);

      if (!r.success) { toast.error(r.error ?? "حدث خطأ"); return; }
      toast.success(editingPo ? "تم تحديث طلب الشراء" : "تم إنشاء طلب الشراء");
      closeModal();
      await refreshList();
    } finally {
      setSaving(false);
    }
  }

  // ── Delete ────────────────────────────────────────────────────────────────
  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleteSaving(true);
    try {
      const r = await deletePurchaseOrder(deleteTarget.id);
      if (!r.success) { toast.error("تعذر حذف الطلب"); return; }
      toast.success("تم حذف طلب الشراء");
      setDeleteTarget(null);
      await refreshList();
    } finally {
      setDeleteSaving(false);
    }
  }

  // ── Line items ────────────────────────────────────────────────────────────
  function updateLine(key: string, field: keyof PoLine, value: string) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, [field]: value } : l)));
  }
  function addLine() { setLines((prev) => [...prev, newLine()]); }
  function removeLine(key: string) {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.key !== key) : prev));
  }

  function focusLineCell(col: string, rowIdx: number) {
    document.querySelector<HTMLElement>(`[data-po-col="${col}"][data-po-row="${rowIdx}"]`)?.focus();
  }
  function handleLineEnter(e: React.KeyboardEvent, col: "description" | "quantity" | "unitPrice", rowIdx: number) {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    const cols = ["description", "quantity", "unitPrice"] as const;
    const ci = cols.indexOf(col);
    if (rowIdx < lines.length - 1) { focusLineCell(col, rowIdx + 1); return; }
    if (ci < cols.length - 1) { focusLineCell(cols[ci + 1], 0); return; }
    addLine();
    setTimeout(() => focusLineCell("description", lines.length), 50);
  }

  // ── Derived ───────────────────────────────────────────────────────────────
  const subtotalPrev = computeSubtotal(lines);
  const taxRateNum = parseFloat(taxRate) || 0;
  const taxAmtPrev = (subtotalPrev * taxRateNum) / 100;
  const totalPrev = subtotalPrev + taxAmtPrev;
  const hasAnyPrice = lines.some((l) => l.unitPrice.trim() !== "");

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6" dir="rtl">

      {/* Page header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-dark">طلبات الشراء</h1>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="group relative inline-flex items-center gap-3 overflow-hidden rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-brand-dark shadow-sm transition-[border-color,box-shadow,transform] hover:-translate-y-px hover:border-gray-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-light/35 focus-visible:ring-offset-2"
        >
          <span className="pointer-events-none absolute inset-y-0 start-0 w-12 bg-gray-50" aria-hidden />
          <span
            className="pointer-events-none absolute inset-y-2 start-11 border-e border-dashed border-gray-300"
            aria-hidden
          />
          <span
            className="pointer-events-none absolute start-11 top-0 size-4 -translate-y-1/2 rounded-full bg-gray-50 ring-1 ring-gray-200"
            aria-hidden
          />
          <span
            className="pointer-events-none absolute start-11 bottom-0 size-4 translate-y-1/2 rounded-full bg-gray-50 ring-1 ring-gray-200"
            aria-hidden
          />

          <span className="relative inline-flex size-9 items-center justify-center rounded-xl bg-brand-light text-white shadow-sm" aria-hidden>
            <ClipboardList className="h-5 w-5" strokeWidth={2.25} />
          </span>
          <span className="relative inline-flex items-center gap-1.5 whitespace-nowrap">
            <Plus className="h-4 w-4 text-brand-light" strokeWidth={2.75} aria-hidden />
            طلب شراء جديد
          </span>
        </button>
      </div>

      {/* ── Purchase orders list ── */}
      {pos.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-gray-200 bg-white py-20 text-gray-400">
          <ClipboardList className="h-10 w-10 opacity-40" />
          <p className="text-sm font-medium">لا توجد طلبات شراء بعد</p>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm lg:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-sm">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50 text-xs font-semibold text-gray-500">
                    <th className="py-3 pe-4 ps-4 text-start">رقم الطلب</th>
                    <th className="py-3 text-start">الشركة</th>
                    <th className="py-3 text-start">المورد</th>
                    <th className="py-3 text-start">التاريخ</th>
                    <th className="py-3 text-start">العملة</th>
                    <th className="py-3 text-end">الإجمالي</th>
                    <th className="py-3 pe-4 text-end">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {pos.map((po) => {
                    const busy = rowBusy?.id === po.id;
                    return (
                      <tr key={po.id} className="hover:bg-gray-50">
                        <td className="py-3 pe-4 ps-4 font-mono text-xs font-semibold text-brand-dark">{po.poNumber}</td>
                        <td className="py-3 text-gray-700">
                          <span className="inline-flex items-center gap-1.5">
                            {po.companyType === "CUSTOM"
                              ? <Globe className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                              : <Building2 className="h-3.5 w-3.5 shrink-0 text-brand-dark/60" />}
                            <span className="max-w-[160px] truncate">{companyLabel(po.companyType, po.customCompanyName)}</span>
                          </span>
                        </td>
                        <td className="py-3 font-medium text-gray-800">{po.supplierName}</td>
                        <td className="py-3 text-xs text-gray-500">{formatDate(po.issueDate)}</td>
                        <td className="py-3 text-xs text-gray-500">{po.currency}</td>
                        <td className="py-3 text-end font-semibold text-gray-800">
                          {po.total > 0 ? fmtMoney(po.total, po.currency) : "—"}
                        </td>
                        <td className="py-3 pe-4">
                          <div className="flex items-center justify-end">
                            <DashboardActionsMenu
                              items={[
                                {
                                  id: "download",
                                  label: busy ? "جاري التنزيل…" : "تنزيل PDF",
                                  icon: busy ? (
                                    <Loader2 className="h-5 w-5 animate-spin" strokeWidth={2.25} aria-hidden />
                                  ) : (
                                    <FileDown className="h-5 w-5" strokeWidth={2.25} aria-hidden />
                                  ),
                                  onClick: () => void downloadPdf(po),
                                  disabled: busy,
                                },
                                {
                                  id: "edit",
                                  label: "تعديل",
                                  icon: <Pencil className="h-5 w-5" strokeWidth={2.25} aria-hidden />,
                                  onClick: () => openEdit(po),
                                },
                                {
                                  id: "delete",
                                  label: "حذف",
                                  icon: <Trash2 className="h-5 w-5" strokeWidth={2.25} aria-hidden />,
                                  danger: true,
                                  onClick: () => setDeleteTarget(po),
                                },
                              ]}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile cards */}
          <div className="space-y-3 lg:hidden">
            {pos.map((po) => {
              const busy = rowBusy?.id === po.id;
              return (
                <div key={po.id} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-brand-dark">{po.poNumber}</p>
                      <p className="mt-0.5 truncate text-sm font-semibold text-gray-800">{po.supplierName}</p>
                      <p className="mt-0.5 truncate text-xs text-gray-500">{companyLabel(po.companyType, po.customCompanyName)}</p>
                    </div>
                    <div className="shrink-0 text-end">
                      <p className="text-sm font-bold text-brand-dark">
                        {po.total > 0 ? fmtMoney(po.total, po.currency) : "—"}
                      </p>
                      <p className="mt-0.5 text-xs text-gray-400">{formatDate(po.issueDate)}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-end border-t border-gray-100 pt-2">
                    <DashboardActionsMenu
                      items={[
                        {
                          id: "download",
                          label: busy ? "جاري التنزيل…" : "تنزيل PDF",
                          icon: busy ? (
                            <Loader2 className="h-5 w-5 animate-spin" strokeWidth={2.25} aria-hidden />
                          ) : (
                            <FileDown className="h-5 w-5" strokeWidth={2.25} aria-hidden />
                          ),
                          onClick: () => void downloadPdf(po),
                          disabled: busy,
                        },
                        {
                          id: "edit",
                          label: "تعديل",
                          icon: <Pencil className="h-5 w-5" strokeWidth={2.25} aria-hidden />,
                          onClick: () => openEdit(po),
                        },
                        {
                          id: "delete",
                          label: "حذف",
                          icon: <Trash2 className="h-5 w-5" strokeWidth={2.25} aria-hidden />,
                          danger: true,
                          onClick: () => setDeleteTarget(po),
                        },
                      ]}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          Single unified popup — create & edit
      ══════════════════════════════════════════════════════════════════════ */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={editingPo ? "تعديل طلب الشراء" : "طلب شراء جديد"}
          dir="rtl"
        >
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={closeModal} />

          {/* Panel */}
          <div className="relative flex w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl" style={{ maxHeight: "92vh" }}>

            {/* ── Header ── */}
            <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-5 py-4">
              <h2 className="text-base font-bold text-brand-dark">
                {editingPo ? "تعديل طلب الشراء" : "طلب شراء جديد"}
              </h2>
              <button type="button" onClick={closeModal}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100">
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* ── Scrollable body ── */}
            <div className="flex-1 overflow-y-auto px-5 py-5">
              <div className="space-y-6">

                {/* ① Company selection */}
                <div>
                  <p className="mb-3 text-sm font-bold text-brand-dark">طلب شراء من :</p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {/* Saudi */}
                    <button type="button" onClick={() => handleCompanyChange("SAUDI")}
                      className={`rounded-xl border-2 p-3 text-start transition-colors ${
                        companyType === "SAUDI" ? "border-brand-dark bg-brand-dark/5" : "border-gray-200 hover:border-gray-300"
                      }`}>
                      <p className="text-sm font-semibold text-brand-dark">مؤسسة التميز لاين</p>
                      <p className="mt-0.5 text-[11px] text-gray-400">السعودية · SAR</p>
                    </button>

                    {/* Bahrain */}
                    <button type="button" onClick={() => handleCompanyChange("BAHRAIN")}
                      className={`rounded-xl border-2 p-3 text-start transition-colors ${
                        companyType === "BAHRAIN" ? "border-brand-dark bg-brand-dark/5" : "border-gray-200 hover:border-gray-300"
                      }`}>
                      <p className="text-sm font-semibold text-brand-dark">التميز للتجارة العامة</p>
                      <p className="mt-0.5 text-[11px] text-gray-400">البحرين · BHD</p>
                    </button>

                    {/* Custom */}
                    <button type="button" onClick={() => handleCompanyChange("CUSTOM")}
                      className={`rounded-xl border-2 p-3 text-start transition-colors ${
                        companyType === "CUSTOM" ? "border-brand-dark bg-brand-dark/5" : "border-gray-200 hover:border-gray-300"
                      }`}>
                      <div className="flex items-center gap-1.5">
                        <Globe className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                        <p className="text-sm font-semibold text-brand-dark">شركة أخرى</p>
                      </div>
                      <p className="mt-0.5 text-[11px] text-gray-400">بدون ترويسة</p>
                    </button>
                  </div>

                  {/* Custom name field */}
                  {companyType === "CUSTOM" && (
                    <div className="mt-3">
                      <label className="mb-1.5 block text-sm font-medium text-gray-700">
                        اسم الشركة <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={customCompanyName}
                        onChange={(e) => setCustomCompanyName(e.target.value)}
                        placeholder="اسم الشركة المُصدِرة للطلب"
                        autoFocus
                        className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-dark"
                      />
                    </div>
                  )}
                </div>

                <div className="border-t border-gray-100" />

                {/* ② Order meta: date, currency, tax */}
                <div>
                  <p className="mb-3 text-sm font-bold text-brand-dark">معلومات الطلب</p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-gray-600">
                        تاريخ الإصدار <span className="text-red-500">*</span>
                      </label>
                      <input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)}
                        className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-dark" />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-gray-600">العملة</label>
                      <select value={currency} onChange={(e) => setCurrency(e.target.value)}
                        className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-dark">
                        {CURRENCIES.map((c) => (
                          <option key={c.code} value={c.code}>{c.code} — {c.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-gray-600">نسبة الضريبة % (اختياري)</label>
                      <input type="number" min="0" max="100" step="0.01" value={taxRate}
                        onChange={(e) => setTaxRate(e.target.value)} placeholder="0"
                        className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-dark" />
                    </div>
                  </div>
                </div>

                <div className="border-t border-gray-100" />

                {/* ③ Supplier info */}
                <div>
                  <p className="mb-3 text-sm font-bold text-brand-dark">بيانات المورد</p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-xs font-medium text-gray-600">
                        اسم المورد <span className="text-red-500">*</span>
                      </label>
                      <input type="text" value={supplierName} onChange={(e) => setSupplierName(e.target.value)}
                        placeholder="اسم الشركة أو المورد"
                        className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-dark" />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-gray-600">رقم الهاتف</label>
                      <input type="text" value={supplierPhone} onChange={(e) => setSupplierPhone(e.target.value)}
                        placeholder="+966 ..."
                        className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-dark" />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-gray-600">البريد الإلكتروني</label>
                      <input type="email" value={supplierEmail} onChange={(e) => setSupplierEmail(e.target.value)}
                        placeholder="example@domain.com" dir="ltr"
                        className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-dark" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-xs font-medium text-gray-600">العنوان</label>
                      <input type="text" value={supplierAddress} onChange={(e) => setSupplierAddress(e.target.value)}
                        placeholder="المدينة، الدولة..."
                        className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-dark" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-xs font-medium text-gray-600">جهة الاتصال / بيانات إضافية</label>
                      <input type="text" value={supplierContact} onChange={(e) => setSupplierContact(e.target.value)}
                        placeholder="اسم جهة الاتصال أو الرقم الضريبي..."
                        className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-dark" />
                    </div>
                  </div>
                </div>

                <div className="border-t border-gray-100" />

                {/* ④ Line items */}
                <div>
                  <p className="mb-3 text-sm font-bold text-brand-dark">البنود</p>

                  <div className="w-full min-w-0 max-w-full overflow-x-hidden rounded-xl border border-gray-200 bg-white shadow-inner">
                    {/* Desktop table */}
                    <table className="hidden w-full min-w-0 table-fixed border-collapse text-sm [&_td]:break-words [&_th]:break-words sm:table">
                      <thead>
                        <tr className="border-b border-gray-200 bg-gray-50 text-xs font-semibold text-gray-700">
                          <th className="w-10 whitespace-nowrap px-2 py-2.5 text-center">#</th>
                          <th className="min-w-0 px-2 py-2.5 text-right">الوصف</th>
                          <th className="w-28 whitespace-nowrap px-2 py-2.5 text-center">سعر الوحدة</th>
                          <th className="w-24 whitespace-nowrap px-2 py-2.5 text-center">الكمية</th>
                          <th className="w-32 whitespace-nowrap px-2 py-2.5 text-center">إجمالي البند</th>
                          <th className="w-10 px-1 py-2.5 text-center" aria-label="حذف" />
                        </tr>
                      </thead>
                      <tbody>
                        {lines.map((line, idx) => {
                          const qty = parseFloat(line.quantity) || 0;
                          const price = line.unitPrice.trim() ? parseFloat(line.unitPrice) || 0 : null;
                          const lineTotal = price !== null ? qty * price : null;
                          return (
                            <tr
                              key={line.key}
                              className="border-b border-gray-100 align-middle transition-colors odd:bg-white even:bg-gray-50/40 hover:bg-brand-light/[0.04]"
                            >
                              <td className="px-2 py-1.5 text-center text-xs font-medium text-gray-500">{idx + 1}</td>
                              <td className="px-2 py-1.5">
                                <input
                                  value={line.description}
                                  onChange={(e) => updateLine(line.key, "description", e.target.value)}
                                  onKeyDown={(e) => handleLineEnter(e, "description", idx)}
                                  data-po-col="description"
                                  data-po-row={idx}
                                  placeholder="وصف البند"
                                  className="w-full min-w-0 rounded-md border border-gray-300 px-2 py-1.5 text-sm focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                />
                              </td>
                              <td className="px-2 py-1.5">
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  min={0}
                                  step="any"
                                  value={line.unitPrice}
                                  onChange={(e) => updateLine(line.key, "unitPrice", e.target.value)}
                                  onKeyDown={(e) => handleLineEnter(e, "unitPrice", idx)}
                                  data-po-col="unitPrice"
                                  data-po-row={idx}
                                  placeholder="—"
                                  className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm tabular-nums placeholder:text-gray-300 focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                  dir="ltr"
                                />
                              </td>
                              <td className="px-2 py-1.5">
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  min={0}
                                  step="any"
                                  value={line.quantity}
                                  onChange={(e) => updateLine(line.key, "quantity", e.target.value)}
                                  onKeyDown={(e) => handleLineEnter(e, "quantity", idx)}
                                  data-po-col="quantity"
                                  data-po-row={idx}
                                  className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm tabular-nums focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                  dir="ltr"
                                />
                              </td>
                              <td className="px-2 py-1.5">
                                <div
                                  className="rounded-md border border-gray-200 bg-gray-100/80 px-2 py-1.5 text-center text-sm tabular-nums text-gray-900"
                                  dir="ltr"
                                >
                                  {lineTotal !== null ? (
                                    <>{formatDecimal(lineTotal, 2)} <span className="text-xs text-gray-600">{currency}</span></>
                                  ) : (
                                    <span className="text-gray-300">—</span>
                                  )}
                                </div>
                              </td>
                              <td className="px-1 py-1.5 text-center">
                                {lines.length > 1 ? (
                                  <button
                                    type="button"
                                    className="inline-flex rounded-md p-1.5 text-red-600 hover:bg-red-50"
                                    title="حذف السطر"
                                    aria-label="حذف السطر"
                                    onClick={() => removeLine(line.key)}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                ) : (
                                  <span className="inline-block w-8 text-center text-gray-300">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>

                    {/* Mobile cards */}
                    <div className="space-y-3 p-3 sm:hidden">
                      {lines.map((line, idx) => {
                        const qty = parseFloat(line.quantity) || 0;
                        const price = line.unitPrice.trim() ? parseFloat(line.unitPrice) || 0 : null;
                        const lineTotal = price !== null ? qty * price : null;
                        return (
                          <div key={line.key} className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
                            <div className="mb-2 flex items-center justify-between">
                              <span className="text-xs font-semibold text-gray-500">بند #{idx + 1}</span>
                              {lines.length > 1 ? (
                                <button
                                  type="button"
                                  className="inline-flex rounded-md p-1.5 text-red-600 hover:bg-red-50"
                                  aria-label="حذف السطر"
                                  title="حذف السطر"
                                  onClick={() => removeLine(line.key)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              ) : null}
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div className="col-span-2">
                                <label className="mb-1 block text-xs font-medium text-gray-700">الوصف</label>
                                <input
                                  value={line.description}
                                  onChange={(e) => updateLine(line.key, "description", e.target.value)}
                                  placeholder="وصف البند"
                                  className="w-full min-w-0 rounded-md border border-gray-300 px-2 py-1.5 text-sm focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs font-medium text-gray-700">سعر الوحدة</label>
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  min={0}
                                  step="any"
                                  value={line.unitPrice}
                                  onChange={(e) => updateLine(line.key, "unitPrice", e.target.value)}
                                  placeholder="—"
                                  className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm tabular-nums placeholder:text-gray-300 focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                  dir="ltr"
                                />
                              </div>
                              <div>
                                <label className="mb-1 block text-xs font-medium text-gray-700">الكمية</label>
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  min={0}
                                  step="any"
                                  value={line.quantity}
                                  onChange={(e) => updateLine(line.key, "quantity", e.target.value)}
                                  className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm tabular-nums focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                  dir="ltr"
                                />
                              </div>
                              {lineTotal !== null ? (
                                <div className="col-span-2">
                                  <label className="mb-1 block text-xs font-medium text-gray-700">إجمالي البند</label>
                                  <div
                                    className="rounded-md border border-gray-200 bg-gray-100/80 px-2 py-1.5 text-center text-sm tabular-nums text-gray-900"
                                    dir="ltr"
                                  >
                                    {formatDecimal(lineTotal, 2)}{" "}
                                    <span className="text-xs text-gray-600">{currency}</span>
                                  </div>
                                </div>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={addLine}
                    className="mt-2 text-sm font-medium text-brand-light hover:underline"
                  >
                    + إضافة بند
                  </button>

                  {/* Totals preview */}
                  {hasAnyPrice && (
                    <div className="mt-4 border-t border-gray-100 pt-4">
                      <div className="flex flex-col items-end gap-1.5 text-sm">
                        <div className="flex items-center gap-8 text-gray-500">
                          <span>المجموع الفرعي</span>
                          <span className="min-w-[90px] text-end font-medium text-gray-800">
                            {fmtMoney(subtotalPrev, currency)}
                          </span>
                        </div>
                        {taxRateNum > 0 && (
                          <div className="flex items-center gap-8 text-gray-500">
                            <span>ضريبة ({taxRateNum}%)</span>
                            <span className="min-w-[90px] text-end font-medium text-gray-800">
                              {fmtMoney(taxAmtPrev, currency)}
                            </span>
                          </div>
                        )}
                        <div className="flex items-center gap-8 border-t border-gray-200 pt-2 font-bold text-brand-dark">
                          <span>الإجمالي</span>
                          <span className="min-w-[90px] text-end text-base">
                            {fmtMoney(totalPrev, currency)}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* ⑤ Notes */}
                <div className="border-t border-gray-100 pt-4">
                  <label className="mb-2 block text-sm font-bold text-brand-dark">ملاحظات (اختياري)</label>
                  <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2}
                    placeholder="أي ملاحظات خاصة بهذا الطلب..."
                    className="block w-full resize-none rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-dark" />
                </div>

              </div>
            </div>

            {/* ── Sticky footer buttons ── */}
            <div className="flex shrink-0 items-center justify-end gap-3 border-t border-gray-100 px-5 py-4">
              <button type="button" onClick={closeModal}
                className="rounded-xl border border-gray-200 px-5 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50">
                إلغاء
              </button>
              <button type="button" onClick={() => void handleSave()} disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-dark px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-light disabled:opacity-60">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {editingPo ? "حفظ التعديلات" : "إنشاء الطلب"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          Delete confirm
      ══════════════════════════════════════════════════════════════════════ */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" dir="rtl">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setDeleteTarget(null)} />
          <div className="relative w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="mb-2 text-base font-bold text-brand-dark">حذف طلب الشراء</h2>
            <p className="text-sm text-gray-600">
              هل تريد حذف الطلب{" "}
              <span className="font-semibold text-brand-dark">{deleteTarget.poNumber}</span>؟
            </p>
            <div className="mt-5 flex gap-3">
              <button type="button" onClick={() => setDeleteTarget(null)} disabled={deleteSaving}
                className="flex-1 rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-60">
                إلغاء
              </button>
              <button type="button" onClick={() => void handleDelete()} disabled={deleteSaving}
                className="flex-1 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">
                {deleteSaving ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : "حذف"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
