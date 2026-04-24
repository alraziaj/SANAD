"use client";

import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Receipt, X, Paperclip, Loader2, Trash2, Pencil } from "lucide-react";
import { toast } from "sonner";
import type { Purchase, PurchaseItem } from "@/generated/prisma/browser";
import { QUOTE_CURRENCY_OPTIONS as CURRENCIES } from "@/frontend/constants/quote-currencies";
import { formatDate, formatDecimal } from "@/frontend/format";
import { useDashboardModalOverlay } from "@/components/dashboard/dashboard-modal-context";
import { DashboardActionsMenu } from "@/components/dashboard/dashboard-actions-menu";
import { createPurchase, updatePurchase, getPurchases, deletePurchase } from "@/backend/actions/purchase-actions";
import { deletePurchaseAttachment, getPurchaseAttachments } from "@/backend/actions/purchase-attachment-actions";

type PurchaseWithRelations = Purchase & { items: PurchaseItem[]; attachments: Array<{ id: string }> };

type LineDraft = {
  key: string;
  description: string;
  quantity: string;
  unitPrice: string;
};

function newLine(): LineDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    description: "",
    quantity: "1",
    unitPrice: "",
  };
}

function fmtMoney(n: number, cur: string) {
  return `${formatDecimal(n, 2)} ${cur}`;
}

export function PurchasesPageClient({
  initialPurchases,
  defaultCurrency,
  defaultTaxRate,
  taxRatesByCurrency,
}: {
  initialPurchases: PurchaseWithRelations[];
  defaultCurrency: string;
  defaultTaxRate: number;
  taxRatesByCurrency: Record<string, unknown>;
}) {
  const { setFullscreenModalOpen } = useDashboardModalOverlay();
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [rows, setRows] = useState<PurchaseWithRelations[]>(initialPurchases);

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingNumber, setEditingNumber] = useState<string | null>(null);

  const [supplierName, setSupplierName] = useState("");
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [currency, setCurrency] = useState<string>(() => defaultCurrency || CURRENCIES[0].code);
  const [taxRate, setTaxRate] = useState(() => {
    const cur = (defaultCurrency ?? "").trim().toUpperCase();
    const mapped = taxRatesByCurrency?.[cur];
    const n = typeof mapped === "number" ? mapped : parseFloat(String(mapped ?? ""));
    return String(Number.isFinite(n) ? n : Number.isFinite(defaultTaxRate) ? defaultTaxRate : 0);
  });
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<LineDraft[]>(() => [newLine()]);

  const [attachmentsPurchase, setAttachmentsPurchase] = useState<PurchaseWithRelations | null>(null);
  const [attachmentRows, setAttachmentRows] = useState<
    Array<{ id: string; originalName: string; mimeType: string; sizeBytes: number; createdAt: Date | string }>
  >([]);
  const [attachmentsLoading, setAttachmentsLoading] = useState(false);
  const [attachmentsBusy, setAttachmentsBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const attachmentFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPortalTarget(document.getElementById("dashboard-modal-root") ?? document.body);
  }, []);

  const anyModalOpen = modalOpen || attachmentsPurchase !== null;
  useEffect(() => {
    setFullscreenModalOpen(anyModalOpen);
    if (anyModalOpen) document.documentElement.style.overflow = "hidden";
    else document.documentElement.style.overflow = "";
    return () => {
      document.documentElement.style.overflow = "";
      setFullscreenModalOpen(false);
    };
  }, [anyModalOpen, setFullscreenModalOpen]);

  const lineTotals = useMemo(() => {
    return lines.map((l) => {
      const q = parseFloat(l.quantity);
      const p = parseFloat(l.unitPrice);
      const qq = Number.isFinite(q) ? q : 0;
      const pp = Number.isFinite(p) ? p : 0;
      return Math.max(0, qq * pp);
    });
  }, [lines]);

  const subtotal = useMemo(() => lineTotals.reduce((a, b) => a + b, 0), [lineTotals]);
  const taxAmount = useMemo(() => {
    const tr = parseFloat(taxRate);
    if (!Number.isFinite(tr) || tr <= 0) return 0;
    return subtotal * (tr / 100);
  }, [subtotal, taxRate]);
  const total = useMemo(() => subtotal + taxAmount, [subtotal, taxAmount]);

  async function refreshList() {
    const r = await getPurchases({ limit: 200 });
    if (r.success) setRows(r.data.data as PurchaseWithRelations[]);
  }

  async function requestDeletePurchase(p: PurchaseWithRelations) {
    const ok = window.confirm(`حذف فاتورة الشراء ${p.purchaseNumber}؟ سيتم حذف البنود والمرفقات نهائياً.`);
    if (!ok) return;
    setDeletingId(p.id);
    try {
      const r = await deletePurchase(p.id);
      if (!r.success) {
        toast.error(r.error);
        return;
      }
      toast.success("تم حذف فاتورة الشراء");
      await refreshList();
    } finally {
      setDeletingId(null);
    }
  }

  function resetForm() {
    setSupplierName("");
    setIssueDate(new Date().toISOString().slice(0, 10));
    setCurrency(defaultCurrency || CURRENCIES[0].code);
    const code = (defaultCurrency ?? "").trim().toUpperCase();
    const mapped = taxRatesByCurrency?.[code];
    const n = typeof mapped === "number" ? mapped : parseFloat(String(mapped ?? ""));
    setTaxRate(String(Number.isFinite(n) ? n : Number.isFinite(defaultTaxRate) ? defaultTaxRate : 0));
    setNotes("");
    setLines([newLine()]);
    setEditingId(null);
    setEditingNumber(null);
  }

  function openAdd() {
    resetForm();
    setModalOpen(true);
  }

  function openEdit(p: PurchaseWithRelations) {
    setSupplierName(p.supplierName ?? "");
    setIssueDate(new Date(p.issueDate).toISOString().slice(0, 10));
    setCurrency(p.currency ?? defaultCurrency);
    setTaxRate(String(Number.isFinite(p.taxRate) ? p.taxRate : 0));
    setNotes(p.notes ?? "");
    setLines(
      p.items.length > 0
        ? [...p.items]
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((it) => ({
              key: it.id,
              description: it.description,
              quantity: String(it.quantity),
              unitPrice: String(it.unitPrice),
            }))
        : [newLine()],
    );
    setEditingId(p.id);
    setEditingNumber(p.purchaseNumber);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const sup = supplierName.trim();
    if (!sup) {
      toast.error("أدخل اسم المورد.");
      return;
    }
    const tr = parseFloat(taxRate);
    if (!Number.isFinite(tr) || tr < 0 || tr > 100) {
      toast.error("نسبة الضريبة غير صالحة (0 إلى 100)");
      return;
    }
    const items = lines
      .map((l, i) => ({
        description: l.description.trim(),
        quantity: parseFloat(l.quantity),
        unitPrice: parseFloat(l.unitPrice),
        sortOrder: i,
      }))
      .filter((it) => it.description.length > 0);
    if (items.length === 0) {
      toast.error("أضف بنداً واحداً على الأقل.");
      return;
    }
    for (const it of items) {
      if (!Number.isFinite(it.quantity) || it.quantity <= 0) {
        toast.error("الكمية يجب أن تكون أكبر من صفر.");
        return;
      }
      if (!Number.isFinite(it.unitPrice) || it.unitPrice < 0) {
        toast.error("السعر غير صالح.");
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        supplierName: sup,
        issueDate: new Date(issueDate).toISOString(),
        currency: String(currency ?? "").trim().toUpperCase(),
        taxRate: tr,
        notes: notes.trim() || null,
        items: items.map((x) => ({
          description: x.description,
          quantity: x.quantity,
          unitPrice: x.unitPrice,
          total: x.quantity * x.unitPrice,
          sortOrder: x.sortOrder,
        })),
      };
      const r = editingId ? await updatePurchase(editingId, payload) : await createPurchase(payload);
      if (!r.success) {
        toast.error(r.error);
        return;
      }
      toast.success(editingId ? "تم حفظ تعديلات فاتورة الشراء" : "تم حفظ فاتورة الشراء");
      setModalOpen(false);
      resetForm();
      await refreshList();
    } finally {
      setSaving(false);
    }
  }

  async function openAttachmentsModal(p: PurchaseWithRelations) {
    setAttachmentsPurchase(p);
    setAttachmentsLoading(true);
    setAttachmentRows([]);
    const r = await getPurchaseAttachments(p.id);
    setAttachmentsLoading(false);
    if (!r.success) {
      toast.error(r.error);
      setAttachmentsPurchase(null);
      return;
    }
    setAttachmentRows(r.data);
  }

  function closeAttachmentsModal() {
    setAttachmentsPurchase(null);
    setAttachmentRows([]);
  }

  async function uploadAttachment(file: File) {
    if (!attachmentsPurchase) return;
    setAttachmentsBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/purchases/${attachmentsPurchase.id}/attachments`, {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string; attachment?: (typeof attachmentRows)[number] };
      if (!res.ok || j.error) {
        toast.error(j.error ?? "تعذر رفع الملف.");
        return;
      }
      if (j.attachment) setAttachmentRows((prev) => [j.attachment!, ...prev]);
      await refreshList();
      toast.success("تم رفع المستند");
    } finally {
      setAttachmentsBusy(false);
      if (attachmentFileInputRef.current) attachmentFileInputRef.current.value = "";
    }
  }

  async function removeAttachment(attId: string) {
    if (!attachmentsPurchase) return;
    if (!window.confirm("حذف هذا المستند؟")) return;
    setAttachmentsBusy(true);
    try {
      const r = await deletePurchaseAttachment(attachmentsPurchase.id, attId);
      if (!r.success) {
        toast.error(r.error);
        return;
      }
      setAttachmentRows((prev) => prev.filter((x) => x.id !== attId));
      await refreshList();
    } finally {
      setAttachmentsBusy(false);
    }
  }

  return (
    <div dir="rtl" lang="ar">
      <div className="sticky top-16 z-20 -mx-3 bg-gray-50/95 px-3 pb-3 pt-1 backdrop-blur md:static md:mx-0 md:bg-transparent md:px-0 md:pb-0 md:pt-0 md:backdrop-blur-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-brand-dark">المشتريات</h1>
            <p className="mt-1 text-sm text-gray-600">فواتير الموردين والمصاريف.</p>
          </div>
          <button
            type="button"
            onClick={openAdd}
            className="group relative inline-flex items-center gap-3 overflow-hidden rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-brand-dark shadow-sm transition-[border-color,box-shadow,transform] hover:-translate-y-px hover:border-gray-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-light/35 focus-visible:ring-offset-2"
          >
            <span className="relative inline-flex size-9 items-center justify-center rounded-xl bg-brand-light text-white shadow-sm" aria-hidden>
              <Receipt className="h-5 w-5" strokeWidth={2.25} />
            </span>
            <span className="relative inline-flex items-center gap-1.5 whitespace-nowrap">
              <Plus className="h-4 w-4 text-brand-light" strokeWidth={2.75} aria-hidden />
              إضافة فاتورة شراء
            </span>
          </button>
        </div>
      </div>

      <div className="mt-6 hidden w-full min-w-0 overflow-x-hidden rounded-xl border border-gray-200 bg-white shadow-sm md:block">
        <table className="w-full min-w-0 table-fixed divide-y divide-gray-200 text-sm [&_th]:break-words [&_td]:break-words">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">رقم</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">التاريخ</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">المورد</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الإجمالي</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">المرفقات</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الإجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-gray-500">
                  لا توجد مشتريات بعد. اضغط «إضافة فاتورة شراء» للبدء.
                </td>
              </tr>
            ) : (
              rows.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50/80">
                  <td className="px-4 py-3 font-medium text-brand-dark">{p.purchaseNumber}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-gray-600">{formatDate(p.issueDate)}</td>
                  <td className="px-4 py-3 text-gray-900">{p.supplierName}</td>
                  <td className="px-4 py-3 tabular-nums text-gray-900">{fmtMoney(p.total, p.currency)}</td>
                  <td className="px-4 py-3 text-gray-600">{p.attachments?.length ?? 0}</td>
                  <td className="px-4 py-3">
                    <DashboardActionsMenu
                      items={[
                        {
                          id: "edit",
                          label: "تعديل",
                          icon: <Pencil className="h-5 w-5" strokeWidth={2.25} aria-hidden />,
                          onClick: () => openEdit(p),
                        },
                        {
                          id: "attachments",
                          label: "مستندات مرافقة",
                          icon: <Paperclip className="h-5 w-5" strokeWidth={2.25} aria-hidden />,
                          onClick: () => void openAttachmentsModal(p),
                        },
                        {
                          id: "delete",
                          label: deletingId === p.id ? "جاري الحذف…" : "حذف",
                          icon: <Trash2 className="h-5 w-5" strokeWidth={2.25} aria-hidden />,
                          danger: true,
                          disabled: deletingId !== null,
                          onClick: () => void requestDeletePurchase(p),
                        },
                      ]}
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && portalTarget
        ? createPortal(
            <div
              className="fixed inset-0"
              style={{ zIndex: 2147483647 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="purchase-modal-title"
              dir="rtl"
              lang="ar"
            >
              <div
                className="fixed inset-0 z-0"
                style={{
                  backgroundColor: "rgba(15, 23, 42, 0.58)",
                  backdropFilter: "blur(12px) saturate(1.15)",
                  WebkitBackdropFilter: "blur(12px) saturate(1.15)",
                }}
                aria-hidden
              />
              <div className="fixed inset-0 z-10 overflow-y-auto overflow-x-hidden">
                <div className="flex min-h-[100dvh] justify-center px-4 py-6 sm:items-center sm:px-8 sm:py-10">
                  <div
                    className="relative my-auto w-full max-w-3xl shrink-0 overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-2xl ring-1 ring-white/60"
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between border-b border-gray-200 px-6 py-5">
                      <div>
                        <h2 id="purchase-modal-title" className="text-lg font-bold text-brand-dark">
                          {editingId ? "تعديل فاتورة شراء" : "إضافة فاتورة شراء"}
                        </h2>
                        {editingNumber ? <p className="mt-0.5 text-sm text-gray-600">{editingNumber}</p> : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setModalOpen(false);
                          resetForm();
                        }}
                        className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                        aria-label="إغلاق"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                    <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col">
                      <div className="space-y-4 px-6 py-5">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">اسم المورد</label>
                            <input
                              value={supplierName}
                              onChange={(e) => setSupplierName(e.target.value)}
                              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                              placeholder="مثال: شركة..."
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">التاريخ</label>
                            <input
                              type="date"
                              value={issueDate}
                              onChange={(e) => setIssueDate(e.target.value)}
                              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            />
                          </div>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-3">
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">العملة</label>
                            <select
                              value={currency}
                              onChange={(e) => {
                                const next = e.target.value;
                                setCurrency(next);
                                const code = next.trim().toUpperCase();
                                const mapped = taxRatesByCurrency?.[code];
                                const n = typeof mapped === "number" ? mapped : parseFloat(String(mapped ?? ""));
                                if (Number.isFinite(n)) setTaxRate(String(n));
                              }}
                              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            >
                              {CURRENCIES.map((c) => (
                                <option key={c.code} value={c.code}>
                                  {c.code}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">الضريبة (%)</label>
                            <input
                              type="number"
                              inputMode="decimal"
                              min={0}
                              max={100}
                              step="any"
                              value={taxRate}
                              onChange={(e) => setTaxRate(e.target.value)}
                              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                              dir="ltr"
                            />
                          </div>
                          <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50/80 p-3 text-sm text-gray-700">
                            <div className="flex justify-between">
                              <span>المجموع</span>
                              <span className="font-semibold tabular-nums">{fmtMoney(subtotal, currency)}</span>
                            </div>
                            <div className="mt-1 flex justify-between">
                              <span>الضريبة</span>
                              <span className="font-semibold tabular-nums">{fmtMoney(taxAmount, currency)}</span>
                            </div>
                            <div className="mt-1 flex justify-between border-t border-gray-200 pt-1">
                              <span className="font-semibold text-brand-dark">الإجمالي</span>
                              <span className="font-bold tabular-nums text-brand-dark">{fmtMoney(total, currency)}</span>
                            </div>
                          </div>
                        </div>
                        <div>
                          <label className="mb-1 block text-sm font-medium text-gray-700">ملاحظات (اختياري)</label>
                          <textarea
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            rows={3}
                            className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          />
                        </div>

                        <div className="rounded-xl border border-gray-200 bg-white shadow-inner">
                          <div className="border-b border-gray-200 bg-gray-50 px-4 py-3 text-sm font-semibold text-gray-800">
                            بنود الفاتورة
                          </div>
                          <div className="w-full overflow-x-auto">
                            <table className="w-full min-w-[720px] table-fixed border-collapse text-sm">
                              <thead>
                                <tr className="border-b border-gray-200 bg-white text-xs font-semibold text-gray-700">
                                  <th className="w-10 px-2 py-2.5 text-center">#</th>
                                  <th className="px-2 py-2.5 text-right">الصنف</th>
                                  <th className="w-24 px-2 py-2.5 text-center">الكمية</th>
                                  <th className="w-28 px-2 py-2.5 text-center">السعر</th>
                                  <th className="w-32 px-2 py-2.5 text-center">الإجمالي</th>
                                  <th className="w-14 px-2 py-2.5 text-center" />
                                </tr>
                              </thead>
                              <tbody>
                                {lines.map((line, idx) => (
                                  <tr key={line.key} className="border-b border-gray-100 odd:bg-white even:bg-gray-50/40">
                                    <td className="px-2 py-2 text-center text-xs font-medium text-gray-500">{idx + 1}</td>
                                    <td className="px-2 py-2">
                                      <input
                                        value={line.description}
                                        onChange={(e) => {
                                          const v = e.target.value;
                                          setLines((prev) => prev.map((x) => (x.key === line.key ? { ...x, description: v } : x)));
                                        }}
                                        className="w-full rounded-md border border-gray-300 px-2 py-2 text-sm focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                        placeholder="اسم الصنف"
                                      />
                                    </td>
                                    <td className="px-2 py-2">
                                      <input
                                        type="number"
                                        inputMode="decimal"
                                        min={0}
                                        step="any"
                                        value={line.quantity}
                                        onChange={(e) => {
                                          const v = e.target.value;
                                          setLines((prev) => prev.map((x) => (x.key === line.key ? { ...x, quantity: v } : x)));
                                        }}
                                        className="w-full rounded-md border border-gray-300 px-2 py-2 text-sm tabular-nums focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                        dir="ltr"
                                      />
                                    </td>
                                    <td className="px-2 py-2">
                                      <input
                                        type="number"
                                        inputMode="decimal"
                                        min={0}
                                        step="any"
                                        value={line.unitPrice}
                                        onChange={(e) => {
                                          const v = e.target.value;
                                          setLines((prev) => prev.map((x) => (x.key === line.key ? { ...x, unitPrice: v } : x)));
                                        }}
                                        className="w-full rounded-md border border-gray-300 px-2 py-2 text-sm tabular-nums focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                        dir="ltr"
                                      />
                                    </td>
                                    <td className="px-2 py-2">
                                      <div className="rounded-md border border-gray-200 bg-gray-100/80 px-2 py-2 text-center text-sm tabular-nums text-gray-900" dir="ltr">
                                        {formatDecimal(lineTotals[idx] ?? 0, 2)}{" "}
                                        <span className="text-xs text-gray-600">{currency}</span>
                                      </div>
                                    </td>
                                    <td className="px-2 py-2 text-center">
                                      {lines.length > 1 ? (
                                        <button
                                          type="button"
                                          className="inline-flex rounded-md p-1.5 text-red-600 hover:bg-red-50"
                                          onClick={() => setLines((prev) => prev.filter((x) => x.key !== line.key))}
                                          aria-label="حذف السطر"
                                        >
                                          <Trash2 className="h-4 w-4" />
                                        </button>
                                      ) : (
                                        <span className="inline-block w-8 text-center text-gray-300">—</span>
                                      )}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <div className="flex items-center justify-between px-4 py-3">
                            <button
                              type="button"
                              onClick={() => setLines((prev) => [...prev, newLine()])}
                              className="text-sm font-medium text-brand-light hover:underline"
                            >
                              + إضافة بند
                            </button>
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-gray-200 bg-white px-6 py-4">
                        <button
                          type="button"
                          onClick={() => {
                            setModalOpen(false);
                            resetForm();
                          }}
                          className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                        >
                          إلغاء
                        </button>
                        <button
                          type="submit"
                          disabled={saving}
                          className="rounded-lg bg-brand-light px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                        >
                          {saving ? (
                            <span className="inline-flex items-center gap-2">
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                              جاري الحفظ…
                            </span>
                          ) : editingId ? (
                            "حفظ التعديلات"
                          ) : (
                            "حفظ"
                          )}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </div>
            </div>,
            portalTarget,
          )
        : null}

      {attachmentsPurchase && portalTarget
        ? createPortal(
            <div
              className="fixed inset-0"
              style={{ zIndex: 2147483647 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="purchase-attachments-title"
              dir="rtl"
              lang="ar"
            >
              <div
                className="fixed inset-0 z-0"
                style={{
                  backgroundColor: "rgba(15, 23, 42, 0.58)",
                  backdropFilter: "blur(12px) saturate(1.15)",
                  WebkitBackdropFilter: "blur(12px) saturate(1.15)",
                }}
                aria-hidden
                onClick={closeAttachmentsModal}
              />
              <div className="fixed inset-0 z-10 overflow-y-auto overflow-x-hidden">
                <div className="flex min-h-[100dvh] justify-center px-4 py-6 sm:items-center sm:px-8 sm:py-10">
                  <div className="relative my-auto w-full max-w-lg rounded-2xl border border-gray-200 bg-white shadow-2xl ring-1 ring-white/60">
                    <div className="flex items-center justify-between border-b border-gray-200 px-6 py-5">
                      <div>
                        <h2 id="purchase-attachments-title" className="text-lg font-bold text-brand-dark">
                          مستندات المشتريات
                        </h2>
                        <p className="mt-0.5 text-sm text-gray-600">{attachmentsPurchase.purchaseNumber}</p>
                      </div>
                      <button
                        type="button"
                        onClick={closeAttachmentsModal}
                        className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                        aria-label="إغلاق"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                    <div className="space-y-3 px-6 py-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <input
                          ref={attachmentFileInputRef}
                          type="file"
                          accept="application/pdf,image/jpeg,image/png,image/webp"
                          disabled={attachmentsBusy}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void uploadAttachment(f);
                          }}
                        />
                        {attachmentsLoading ? (
                          <span className="text-sm text-gray-500">جاري التحميل…</span>
                        ) : null}
                      </div>
                      <div className="divide-y divide-gray-100 rounded-xl border border-gray-200">
                        {attachmentRows.length === 0 ? (
                          <div className="px-4 py-6 text-center text-sm text-gray-500">لا توجد مستندات بعد.</div>
                        ) : (
                          attachmentRows.map((att) => (
                            <div key={att.id} className="flex items-center justify-between gap-3 px-4 py-3">
                              <div className="min-w-0">
                                <div className="truncate text-sm font-medium text-gray-900">{att.originalName}</div>
                                <div className="mt-0.5 text-xs text-gray-500">{att.mimeType}</div>
                              </div>
                              <button
                                type="button"
                                disabled={attachmentsBusy}
                                onClick={() => void removeAttachment(att.id)}
                                className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                              >
                                حذف
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>,
            portalTarget,
          )
        : null}
    </div>
  );
}

