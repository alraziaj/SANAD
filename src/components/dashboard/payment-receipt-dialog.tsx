"use client";

import { applyInvoiceUpdate } from "@/backend/actions/invoice-actions";
import { InvoiceStatus } from "@/generated/prisma/enums";
import { useEffect, useState } from "react";
import { Download, FileDown, Loader2, Plus, Receipt, Trash2, X } from "lucide-react";
import { toast } from "sonner";

type PaymentMethod = "CASH" | "BANK_TRANSFER" | "CHECK" | "CARD" | "OTHER";

type ExistingReceipt = {
  id: string;
  receiptNumber: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  paymentDate: string | Date;
  notes?: string | null;
  transactionRef?: string | null;
};

type InvoiceInstallment = {
  id: string;
  dueDate: string | Date;
  amount: number;
};

type InstallmentDraft = {
  key: string;
  dueDate: string;
  amount: string;
};

export type CollectionInvoice = {
  id: string;
  invoiceNumber: string;
  total: number;
  amountPaid: number;
  currency: string;
  dueDate: string | Date;
  notes?: string | null;
  status: string;
  installments?: InvoiceInstallment[];
  client: { name: string; company?: string | null };
};

export type InvoiceIssueNotice = {
  invoiceId: string;
  oldInvoiceNumber: string;
  newInvoiceNumber: string;
};

type Props = {
  invoice: CollectionInvoice;
  onClose: () => void;
  onSaved?: () => void;
  onInvoiceIssued?: (info: InvoiceIssueNotice) => void;
};

type SplitDraft = {
  key: string;
  amount: string;
  paymentMethod: PaymentMethod;
  transactionRef: string;
  paymentDate: string;
  notes: string;
  notesTouched: boolean;
};

type ReceiptEditDraft = {
  paymentMethod: PaymentMethod;
  paymentDate: string;
  notes: string;
};

const PAYMENT_METHODS: { value: PaymentMethod; labelAr: string }[] = [
  { value: "BANK_TRANSFER", labelAr: "تحويل بنكي" },
  { value: "CASH", labelAr: "نقدًا" },
  { value: "CHECK", labelAr: "شيك" },
  { value: "CARD", labelAr: "بطاقة" },
  { value: "OTHER", labelAr: "أخرى" },
];

const MAX_SPLITS = 20;

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function fmtMoney(n: number, cur: string) {
  return `${n.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;
}

function fmtDate(d: string | Date) {
  try {
    return new Date(d).toISOString().slice(0, 10);
  } catch {
    return String(d).slice(0, 10);
  }
}

function newSplit(prefill: { amount?: string; date?: string } = {}): SplitDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    amount: prefill.amount ?? "",
    paymentMethod: "BANK_TRANSFER",
    transactionRef: "",
    paymentDate: prefill.date ?? todayStr(),
    notes: "",
    notesTouched: false,
  };
}

function newInstallmentRow(): InstallmentDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    dueDate: "",
    amount: "",
  };
}

function partialNote(remaining: number, currency: string): string {
  return `المتبقي: ${fmtMoney(remaining, currency)}`;
}

function isAutoNote(notes: string): boolean {
  return /^المتبقي:\s/.test(notes.trim());
}

function receiptDraftFrom(r: ExistingReceipt): ReceiptEditDraft {
  return {
    paymentMethod: (r.paymentMethod as PaymentMethod) || "BANK_TRANSFER",
    paymentDate: fmtDate(r.paymentDate),
    notes: r.notes ?? "",
  };
}

function receiptDraftChanged(r: ExistingReceipt, draft: ReceiptEditDraft): boolean {
  return (
    draft.paymentMethod !== r.paymentMethod ||
    draft.paymentDate !== fmtDate(r.paymentDate) ||
    (draft.notes.trim() || "") !== (r.notes?.trim() || "")
  );
}

export function InvoiceCollectionDialog({ invoice, onClose, onSaved, onInvoiceIssued }: Props) {
  const [currentAmountPaid, setCurrentAmountPaid] = useState(invoice.amountPaid);
  const remaining = Math.max(0, invoice.total - currentAmountPaid);

  const [receipts, setReceipts] = useState<ExistingReceipt[]>([]);
  const [receiptEdits, setReceiptEdits] = useState<Record<string, ReceiptEditDraft>>({});
  const [receiptsLoading, setReceiptsLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadingCombined, setDownloadingCombined] = useState(false);
  const [savingReceiptId, setSavingReceiptId] = useState<string | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [splits, setSplits] = useState<SplitDraft[]>([]);
  const [savingNew, setSavingNew] = useState(false);

  const [dueDate, setDueDate] = useState(() => new Date(invoice.dueDate).toISOString().slice(0, 10));
  const [notes, setNotes] = useState(invoice.notes ?? "");
  const [installments, setInstallments] = useState<InstallmentDraft[]>(() => {
    const inst = invoice.installments ?? [];
    return inst.length > 0
      ? inst.map((row) => ({
          key: row.id,
          dueDate: new Date(row.dueDate).toISOString().slice(0, 10),
          amount: String(row.amount),
        }))
      : [];
  });
  const [cancelInvoice, setCancelInvoice] = useState(false);
  const [editPaidMode, setEditPaidMode] = useState(false);
  const [editPaidValue, setEditPaidValue] = useState(String(invoice.amountPaid ?? 0));
  const [savingInvoice, setSavingInvoice] = useState(false);

  const receiptedSum = receipts.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const undocumented = Math.max(0, currentAmountPaid - receiptedSum);
  const cap = Math.max(0, undocumented + remaining);
  const isDocumentingOnly = undocumented > 1e-4 && remaining <= 1e-4;
  const canAddPayment = cap > 1e-4 && invoice.status !== InvoiceStatus.CANCELLED;

  async function loadReceipts() {
    setReceiptsLoading(true);
    try {
      const res = await fetch(`/api/invoices/${invoice.id}/receipts`, { credentials: "include" });
      const j = (await res.json()) as { success: boolean; data?: ExistingReceipt[] };
      if (j.success) {
        const rows = j.data ?? [];
        setReceipts(rows);
        setReceiptEdits(Object.fromEntries(rows.map((r) => [r.id, receiptDraftFrom(r)])));
      }
    } catch {
      /* silent */
    } finally {
      setReceiptsLoading(false);
    }
  }

  useEffect(() => {
    void loadReceipts();
  }, [invoice.id]);

  function openAddForm() {
    setShowAddForm(true);
    setSplits([
      newSplit({
        amount: cap > 0 ? String(Math.round(cap * 100) / 100) : "",
      }),
    ]);
  }

  function closeAddForm() {
    setShowAddForm(false);
    setSplits([]);
  }

  function updateSplit(key: string, patch: Partial<SplitDraft>) {
    setSplits((prev) =>
      prev.map((s) => {
        if (s.key !== key) return s;
        const next = { ...s, ...patch };
        if (patch.amount !== undefined && !next.notesTouched) {
          const amt = parseFloat(next.amount.replace(",", ".")) || 0;
          const remainingAfter = Math.max(0, cap - amt);
          if (amt > 0 && remainingAfter > 1e-4) {
            next.notes = partialNote(remainingAfter, invoice.currency);
          } else if (isAutoNote(next.notes)) {
            next.notes = "";
          }
        }
        return next;
      }),
    );
  }

  function removeSplit(key: string) {
    setSplits((prev) => (prev.length <= 1 ? prev : prev.filter((s) => s.key !== key)));
  }

  function addSplit() {
    setSplits((prev) => {
      if (prev.length >= MAX_SPLITS) return prev;
      const sumSoFar = prev.reduce((s, x) => s + (parseFloat(x.amount.replace(",", ".")) || 0), 0);
      const leftover = Math.max(0, cap - sumSoFar);
      const last = prev[prev.length - 1];
      return [
        ...prev,
        newSplit({
          amount: leftover > 0 ? String(Math.round(leftover * 100) / 100) : "",
          date: last?.paymentDate ?? todayStr(),
        }),
      ];
    });
  }

  const splitsTotal = splits.reduce(
    (s, x) => s + (parseFloat(x.amount.replace(",", ".")) || 0),
    0,
  );
  const exceedsCap = splitsTotal > cap + 1e-4;
  const hasInvalidRow = splits.some((s) => {
    const a = parseFloat(s.amount.replace(",", "."));
    return !Number.isFinite(a) || a <= 0 || !s.paymentDate;
  });
  const canSaveNew = canAddPayment && showAddForm && !hasInvalidRow && !exceedsCap && splitsTotal > 0;

  async function downloadReceiptPdf(receiptId: string, fallbackName: string) {
    try {
      const res = await fetch(`/api/payment-receipts/${receiptId}/pdf`, {
        credentials: "include",
      });
      if (!res.ok) return false;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      const a = document.createElement("a");
      a.href = url;
      a.download = `${fallbackName}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      return true;
    } catch {
      return false;
    }
  }

  async function handleSaveNewPayments(e: React.FormEvent) {
    e.preventDefault();
    if (!canSaveNew) {
      if (exceedsCap) toast.error("مجموع التجزيء يتجاوز المتبقي");
      else toast.error("أكمل بيانات كل دفعة بشكل صالح");
      return;
    }

    const items = splits.map((s) => ({
      amount: parseFloat(s.amount.replace(",", ".")),
      paymentMethod: s.paymentMethod,
      transactionRef: s.transactionRef.trim() || undefined,
      paymentDate: s.paymentDate,
      notes: s.notes.trim() || undefined,
    }));

    setSavingNew(true);
    try {
      const saveRes = await fetch(`/api/invoices/${invoice.id}/receipts`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });

      if (!saveRes.ok) {
        let msg = "تعذّر حفظ سندات القبض";
        try {
          const j = (await saveRes.json()) as { error?: string };
          if (j.error) msg = j.error;
        } catch {
          /* ignore */
        }
        toast.error(msg);
        return;
      }

      const saveData = (await saveRes.json()) as {
        success: boolean;
        data?: Array<{ id: string; receiptNumber: string }>;
        invoiceIssue?: InvoiceIssueNotice | null;
      };
      const created = saveData.data ?? [];

      const newPaymentPortion = Math.max(0, splitsTotal - undocumented);
      const newAmountPaid = currentAmountPaid + newPaymentPortion;
      setCurrentAmountPaid(newAmountPaid);

      await loadReceipts();
      onSaved?.();
      if (saveData.invoiceIssue) {
        onInvoiceIssued?.(saveData.invoiceIssue);
      }

      for (const r of created) {
        await downloadReceiptPdf(r.id, r.receiptNumber);
      }

      toast.success(
        created.length > 1
          ? `تم حفظ ${created.length} سندات قبض وتنزيلها`
          : "تم حفظ سند القبض وتنزيله",
      );

      closeAddForm();
    } finally {
      setSavingNew(false);
    }
  }

  async function saveReceiptEdits(receipt: ExistingReceipt) {
    const draft = receiptEdits[receipt.id];
    if (!draft || !receiptDraftChanged(receipt, draft)) return;

    setSavingReceiptId(receipt.id);
    try {
      const res = await fetch(`/api/payment-receipts/${receipt.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentMethod: draft.paymentMethod,
          paymentDate: draft.paymentDate,
          notes: draft.notes.trim() || null,
        }),
      });
      const j = (await res.json()) as { success: boolean; error?: string };
      if (!j.success) {
        toast.error(j.error ?? "تعذّر حفظ تعديلات الدفعة");
        return;
      }
      toast.success("تم حفظ تعديلات الدفعة");
      await loadReceipts();
    } finally {
      setSavingReceiptId(null);
    }
  }

  async function downloadExistingReceipt(receiptId: string, receiptNumber: string) {
    setDownloadingId(receiptId);
    try {
      const ok = await downloadReceiptPdf(receiptId, receiptNumber);
      if (!ok) toast.error("تعذّر تنزيل سند القبض");
    } finally {
      setDownloadingId(null);
    }
  }

  async function downloadCombined() {
    setDownloadingCombined(true);
    try {
      const res = await fetch(`/api/invoices/${invoice.id}/receipts/pdf`, {
        credentials: "include",
      });
      if (!res.ok) {
        toast.error("تعذّر تنزيل الملف المجمّع");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      const a = document.createElement("a");
      a.href = url;
      a.download = `receipts-${invoice.invoiceNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch {
      toast.error("تعذّر تنزيل الملف المجمّع");
    } finally {
      setDownloadingCombined(false);
    }
  }

  async function handleInvoiceSave(e: React.FormEvent) {
    e.preventDefault();

    if (cancelInvoice) {
      if (
        !window.confirm(
          "إرشفة وإلغاء هذه الفاتورة؟ لن تُحسب ضمن التحصيل النشط. يمكنك المتابعة؟",
        )
      ) {
        return;
      }
    }

    const installmentsPayload: { dueDate: string; amount: number }[] = [];
    for (const row of installments) {
      const amtStr = row.amount.trim();
      const dateEmpty = !row.dueDate;
      const amtEmpty = !amtStr;
      if (dateEmpty && amtEmpty) continue;
      if (dateEmpty || amtEmpty) {
        toast.error("أكمل تاريخ الاستحقاق والمبلغ لكل قسط، أو احذف الصف الفارغ.");
        return;
      }
      const amt = parseFloat(amtStr.replace(",", "."));
      if (!Number.isFinite(amt) || amt <= 0) {
        toast.error("مبلغ كل قسط يجب أن يكون أكبر من صفر.");
        return;
      }
      installmentsPayload.push({ dueDate: row.dueDate, amount: amt });
    }

    const paidStr = editPaidValue.trim();
    const wantsSetPaid = editPaidMode && paidStr !== "";
    let setAmountPaid: number | null = null;
    if (wantsSetPaid) {
      const n = parseFloat(paidStr.replace(",", "."));
      if (!Number.isFinite(n) || n < 0) {
        toast.error("قيمة المدفوع غير صالحة.");
        return;
      }
      if (n > invoice.total + 1e-4) {
        toast.error("لا يمكن أن يتجاوز المدفوع إجمالي الفاتورة.");
        return;
      }
      setAmountPaid = n;
    }

    if (cancelInvoice && setAmountPaid !== null) {
      toast.error("لا يمكن تعديل المدفوع مع إلغاء الفاتورة.");
      return;
    }

    setSavingInvoice(true);
    try {
      const r = await applyInvoiceUpdate(invoice.id, {
        dueDate,
        notes: notes.trim() || null,
        installments: installmentsPayload,
        recordPaymentAmount: 0,
        setAmountPaid,
        cancelInvoice,
      });
      if (!r.success) {
        toast.error(r.error ?? "تعذّر حفظ التعديلات");
        return;
      }
      const issue = (r.data as { invoiceIssue?: InvoiceIssueNotice | null }).invoiceIssue;
      if (issue) {
        onInvoiceIssued?.(issue);
      }
      toast.success("تم حفظ التعديلات");
      onSaved?.();
      onClose();
    } finally {
      setSavingInvoice(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="relative flex w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl"
        style={{ maxHeight: "min(95dvh, 780px)" }}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-6 py-4">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-brand-light" />
            <div>
              <h2 className="text-base font-semibold text-gray-900">التحصيل</h2>
              <p className="text-xs text-gray-500">
                {invoice.invoiceNumber} · {invoice.client.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form id="collection-form" onSubmit={(e) => void handleInvoiceSave(e)} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto">
            <div className="mx-6 mt-4 rounded-lg border border-stone-200 bg-stone-50 px-4 py-3 text-sm tabular-nums">
              <div className="flex justify-between gap-2">
                <span className="text-stone-600">الإجمالي</span>
                <span className="font-medium">{fmtMoney(invoice.total, invoice.currency)}</span>
              </div>
              <div className="mt-1 flex justify-between gap-2">
                <span className="text-stone-600">المدفوع</span>
                <span className="flex items-center gap-2">
                  <span className="font-medium">{fmtMoney(currentAmountPaid, invoice.currency)}</span>
                  <button
                    type="button"
                    onClick={() => setEditPaidMode((v) => !v)}
                    disabled={invoice.status === InvoiceStatus.PAID || cancelInvoice}
                    className="rounded-md border border-stone-200 bg-white px-2 py-0.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {editPaidMode ? "إلغاء" : "تعديل"}
                  </button>
                </span>
              </div>
              {editPaidMode ? (
                <div className="mt-2 flex flex-wrap items-end justify-between gap-2">
                  <label className="text-xs font-medium text-stone-700">تعديل المدفوع</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    value={editPaidValue}
                    onChange={(e) => setEditPaidValue(e.target.value)}
                    className="w-40 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                    dir="ltr"
                    lang="en"
                  />
                </div>
              ) : null}
              <div className="mt-1 flex justify-between gap-2 border-t border-stone-200 pt-1.5">
                <span className="font-medium text-brand-dark">المتبقي</span>
                <span className={`font-semibold ${remaining <= 0 ? "text-green-600" : "text-brand-dark"}`}>
                  {remaining <= 0 ? "مدفوع بالكامل ✓" : fmtMoney(remaining, invoice.currency)}
                </span>
              </div>
            </div>

            <div className="mx-6 mt-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-gray-500">الدفعات</p>
                {receipts.length >= 1 ? (
                  <button
                    type="button"
                    onClick={() => void downloadCombined()}
                    disabled={downloadingCombined}
                    className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs font-medium text-brand-dark hover:border-brand-light hover:text-brand-light disabled:opacity-50"
                  >
                    {downloadingCombined ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileDown className="h-3.5 w-3.5" />
                    )}
                    تنزيل الكل
                  </button>
                ) : null}
              </div>

              {receiptsLoading ? (
                <div className="flex items-center gap-2 text-xs text-gray-400">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  جارٍ التحميل…
                </div>
              ) : receipts.length === 0 ? (
                <p className="rounded-lg border border-dashed border-gray-200 bg-gray-50 px-3 py-4 text-center text-xs text-gray-500">
                  لا توجد دفعات مسجّلة بعد.
                </p>
              ) : (
                <div className="space-y-2">
                  {receipts.map((r, idx) => {
                    const draft = receiptEdits[r.id] ?? receiptDraftFrom(r);
                    const dirty = receiptDraftChanged(r, draft);
                    return (
                      <div
                        key={r.id}
                        className="rounded-lg border border-gray-200 bg-gray-50/80 p-3 text-xs"
                      >
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold text-gray-800">دفعة {idx + 1}</span>
                            <span className="mx-1.5 text-gray-400">·</span>
                            <span className="font-mono text-gray-600">{r.receiptNumber}</span>
                            <span className="mx-1.5 text-gray-400">·</span>
                            <span className="font-semibold text-brand-dark">{fmtMoney(r.amount, r.currency)}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => void downloadExistingReceipt(r.id, r.receiptNumber)}
                            disabled={downloadingId === r.id}
                            className="rounded-lg border border-gray-200 bg-white p-1.5 text-gray-500 hover:border-brand-light hover:text-brand-light disabled:opacity-50"
                            title="تنزيل PDF"
                          >
                            {downloadingId === r.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Download className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-gray-600">تاريخ الدفع</label>
                            <input
                              type="date"
                              value={draft.paymentDate}
                              onChange={(e) =>
                                setReceiptEdits((prev) => ({
                                  ...prev,
                                  [r.id]: { ...draft, paymentDate: e.target.value },
                                }))
                              }
                              className="w-full rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-gray-600">طريقة الدفع</label>
                            <select
                              value={draft.paymentMethod}
                              onChange={(e) =>
                                setReceiptEdits((prev) => ({
                                  ...prev,
                                  [r.id]: { ...draft, paymentMethod: e.target.value as PaymentMethod },
                                }))
                              }
                              className="w-full rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            >
                              {PAYMENT_METHODS.map((m) => (
                                <option key={m.value} value={m.value}>
                                  {m.labelAr}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="mt-2">
                          <label className="mb-1 block text-[11px] font-medium text-gray-600">ملاحظات</label>
                          <textarea
                            value={draft.notes}
                            onChange={(e) =>
                              setReceiptEdits((prev) => ({
                                ...prev,
                                [r.id]: { ...draft, notes: e.target.value },
                              }))
                            }
                            rows={2}
                            placeholder="اختياري"
                            className="w-full resize-y rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          />
                        </div>

                        {r.transactionRef ? (
                          <p className="mt-1.5 text-gray-500">مرجع: {r.transactionRef}</p>
                        ) : null}

                        {dirty ? (
                          <button
                            type="button"
                            onClick={() => void saveReceiptEdits(r)}
                            disabled={savingReceiptId === r.id}
                            className="mt-2 rounded-lg bg-brand-dark px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                          >
                            {savingReceiptId === r.id ? "جاري الحفظ…" : "حفظ تعديلات الدفعة"}
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}

              {canAddPayment && !showAddForm ? (
                <button
                  type="button"
                  onClick={openAddForm}
                  className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-brand-light/50 bg-brand-light/5 px-3 py-2.5 text-sm font-semibold text-brand-dark hover:bg-brand-light/10"
                >
                  <Plus className="h-4 w-4" />
                  إضافة دفعة
                </button>
              ) : null}

              {isDocumentingOnly && !showAddForm ? (
                <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  الفاتورة مدفوعة بالكامل، لكن يوجد {fmtMoney(undocumented, invoice.currency)} لم يُوثَّق بعد
                  بسند قبض. اضغط «إضافة دفعة» للتوثيق.
                </p>
              ) : null}
            </div>

            {showAddForm && canAddPayment ? (
              <div className="mx-6 mt-4 space-y-3 rounded-lg border border-stone-200 bg-stone-50/50 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-gray-700">دفعة جديدة</p>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                        exceedsCap
                          ? "bg-red-50 text-red-700"
                          : Math.abs(splitsTotal - cap) <= 1e-4 && splitsTotal > 0
                            ? "bg-green-50 text-green-700"
                            : "bg-stone-100 text-stone-600"
                      }`}
                    >
                      {fmtMoney(splitsTotal, invoice.currency)} / {fmtMoney(cap, invoice.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={closeAddForm}
                      className="rounded-md p-1 text-gray-400 hover:bg-red-50 hover:text-red-600"
                      aria-label="إلغاء إضافة دفعة"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {splits.map((s, idx) => (
                  <div key={s.key} className="space-y-3 rounded-lg border border-stone-200 bg-white p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-stone-600">
                        {splits.length > 1 ? `الدفعة ${idx + 1}` : "الدفعة"}
                      </span>
                      {splits.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => removeSplit(s.key)}
                          className="rounded-md p-1 text-gray-400 hover:bg-red-50 hover:text-red-600"
                          aria-label="حذف الدفعة"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-700">
                        المبلغ <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0.01}
                        step="any"
                        required
                        value={s.amount}
                        onChange={(e) => updateSplit(s.key, { amount: e.target.value })}
                        placeholder={`0 — ${invoice.currency}`}
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                        dir="ltr"
                        lang="en"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-700">
                          طريقة الدفع <span className="text-red-500">*</span>
                        </label>
                        <select
                          value={s.paymentMethod}
                          onChange={(e) =>
                            updateSplit(s.key, { paymentMethod: e.target.value as PaymentMethod })
                          }
                          className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                        >
                          {PAYMENT_METHODS.map((m) => (
                            <option key={m.value} value={m.value}>
                              {m.labelAr}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-700">
                          تاريخ الدفع <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="date"
                          required
                          value={s.paymentDate}
                          onChange={(e) => updateSplit(s.key, { paymentDate: e.target.value })}
                          className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-700">
                        رقم المرجع / الحوالة
                      </label>
                      <input
                        type="text"
                        value={s.transactionRef}
                        onChange={(e) => updateSplit(s.key, { transactionRef: e.target.value })}
                        placeholder="اختياري"
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                        dir="ltr"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-700">ملاحظات</label>
                      <textarea
                        value={s.notes}
                        onChange={(e) =>
                          updateSplit(s.key, { notes: e.target.value, notesTouched: true })
                        }
                        rows={2}
                        placeholder="اختياري — تُحفظ مع هذا السند"
                        className="w-full resize-y rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                      />
                    </div>
                  </div>
                ))}

                {splits.length < MAX_SPLITS ? (
                  <button
                    type="button"
                    onClick={addSplit}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-600 hover:border-brand-light hover:text-brand-light"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    إضافة دفعة أخرى
                  </button>
                ) : null}

                {exceedsCap ? (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                    مجموع الأجزاء يتجاوز المتبقي على الفاتورة
                  </p>
                ) : null}

                <button
                  type="button"
                  onClick={(e) => void handleSaveNewPayments(e)}
                  disabled={savingNew || !canSaveNew}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-dark px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-brand-accent disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {savingNew ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      جارٍ الحفظ…
                    </>
                  ) : (
                    <>
                      <FileDown className="h-4 w-4" />
                      {splits.length > 1 ? `حفظ ${splits.length} سندات وتنزيلها` : "حفظ وتنزيل سند القبض"}
                    </>
                  )}
                </button>
              </div>
            ) : null}

            <div className="mx-6 mt-5 space-y-4 border-t border-gray-100 pt-4 pb-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">تاريخ الاستحقاق</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">ملاحظات الفاتورة</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                />
              </div>
              <div className="space-y-2">
                <div>
                  <p className="text-sm font-medium text-gray-800">خطة الأقساط (اختياري)</p>
                  <p className="text-xs text-gray-500">
                    جدولة دفعات حسب الشهور أو أي تواريخ؛ المبالغ يمكن أن تختلف بين كل دفعة.
                  </p>
                </div>
                {installments.map((row) => (
                  <div
                    key={row.key}
                    className="flex flex-col gap-2 rounded-lg border border-gray-200 bg-gray-50/80 p-3 sm:flex-row sm:items-end"
                  >
                    <div className="min-w-0 flex-1">
                      <label className="mb-1 block text-xs font-medium text-gray-600">تاريخ الاستحقاق</label>
                      <input
                        type="date"
                        value={row.dueDate}
                        onChange={(e) =>
                          setInstallments((prev) =>
                            prev.map((x) => (x.key === row.key ? { ...x, dueDate: e.target.value } : x)),
                          )
                        }
                        className="w-full rounded-md border border-gray-300 px-2 py-2 text-sm text-gray-900"
                      />
                    </div>
                    <div className="w-full min-w-0 flex-1 sm:max-w-[9rem]">
                      <label className="mb-1 block text-xs font-medium text-gray-600">المبلغ</label>
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="any"
                        value={row.amount}
                        onChange={(e) =>
                          setInstallments((prev) =>
                            prev.map((x) => (x.key === row.key ? { ...x, amount: e.target.value } : x)),
                          )
                        }
                        placeholder="0"
                        className="w-full rounded-md border border-gray-300 px-2 py-2 text-sm tabular-nums text-gray-900"
                        dir="ltr"
                        lang="en"
                      />
                    </div>
                    <button
                      type="button"
                      className="shrink-0 text-xs font-medium text-red-600 hover:underline sm:pb-2"
                      onClick={() => setInstallments((prev) => prev.filter((x) => x.key !== row.key))}
                    >
                      حذف
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setInstallments((prev) => [...prev, newInstallmentRow()])}
                  className="text-sm font-medium text-brand-light hover:underline"
                >
                  + إضافة قسط
                </button>
              </div>
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-amber-200/90 bg-amber-50/80 px-3 py-3">
                <input
                  type="checkbox"
                  checked={cancelInvoice}
                  disabled={invoice.status === InvoiceStatus.PAID}
                  onChange={(e) => setCancelInvoice(e.target.checked)}
                  className="mt-1 size-4 rounded border-gray-300 text-amber-700 focus:ring-amber-500"
                />
                <span className="text-sm text-amber-950">
                  إلغاء وأرشفة الفاتورة (مؤرشفة — لا تُحسب قيد التحصيل النشط)
                  {invoice.status === InvoiceStatus.PAID ? (
                    <span className="mt-1 block text-xs text-gray-600">
                      غير متاح للفاتورة المدفوعة بالكامل.
                    </span>
                  ) : null}
                </span>
              </label>
            </div>
          </div>

          <div className="flex shrink-0 gap-3 border-t border-gray-100 px-6 py-4">
            <button
              type="submit"
              form="collection-form"
              disabled={savingInvoice}
              className="flex flex-1 items-center justify-center rounded-lg bg-brand-light px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
            >
              {savingInvoice ? "جاري الحفظ…" : "حفظ"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              إغلاق
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function PaymentReceiptDialog({
  invoice,
  onClose,
  onPaymentSaved,
}: {
  invoice: Omit<CollectionInvoice, "dueDate" | "status" | "installments">;
  onClose: () => void;
  onPaymentSaved?: (newAmountPaid: number) => void;
}) {
  return (
    <InvoiceCollectionDialog
      invoice={{
        ...invoice,
        dueDate: new Date(),
        status: InvoiceStatus.SENT,
        installments: [],
      }}
      onClose={onClose}
      onSaved={() => onPaymentSaved?.(invoice.amountPaid)}
    />
  );
}
