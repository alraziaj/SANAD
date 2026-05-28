"use client";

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

type Invoice = {
  id: string;
  invoiceNumber: string;
  total: number;
  amountPaid: number;
  currency: string;
  client: { name: string; company?: string | null };
};

type Props = {
  invoice: Invoice;
  onClose: () => void;
  onPaymentSaved?: (newAmountPaid: number) => void;
};

type SplitDraft = {
  key: string;
  amount: string;
  paymentMethod: PaymentMethod;
  transactionRef: string;
  paymentDate: string;
  notes: string;
  /** True once the user has typed their own text in `notes`. Stops the
   *  partial-payment auto-fill from overwriting their content. */
  notesTouched: boolean;
};

const PAYMENT_METHODS: { value: PaymentMethod; labelAr: string }[] = [
  { value: "BANK_TRANSFER", labelAr: "تحويل بنكي" },
  { value: "CASH", labelAr: "نقدًا" },
  { value: "CHECK", labelAr: "شيك" },
  { value: "CARD", labelAr: "بطاقة" },
  { value: "OTHER", labelAr: "أخرى" },
];

const METHOD_LABEL: Record<string, string> = {
  BANK_TRANSFER: "تحويل بنكي",
  CASH: "نقدًا",
  CHECK: "شيك",
  CARD: "بطاقة",
  OTHER: "أخرى",
};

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

/** Builds the auto-fill string for the notes field when a payment is partial. */
function partialNote(remaining: number, currency: string): string {
  return `المتبقي: ${fmtMoney(remaining, currency)}`;
}

/** Detects whether a notes value is auto-filled by us (vs user input). */
function isAutoNote(notes: string): boolean {
  return /^المتبقي:\s/.test(notes.trim());
}

export function PaymentReceiptDialog({ invoice, onClose, onPaymentSaved }: Props) {
  const [currentAmountPaid, setCurrentAmountPaid] = useState(invoice.amountPaid);
  const remaining = Math.max(0, invoice.total - currentAmountPaid);

  const [receipts, setReceipts] = useState<ExistingReceipt[]>([]);
  const [receiptsLoading, setReceiptsLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadingCombined, setDownloadingCombined] = useState(false);

  const receiptedSum = receipts.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const undocumented = Math.max(0, currentAmountPaid - receiptedSum);
  const cap = Math.max(0, undocumented + remaining);
  const isDocumentingOnly = undocumented > 1e-4 && remaining <= 1e-4;

  const [splits, setSplits] = useState<SplitDraft[]>(() => [
    newSplit({ amount: cap > 0 ? String(Math.round(cap * 100) / 100) : "" }),
  ]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setReceiptsLoading(true);
    fetch(`/api/invoices/${invoice.id}/receipts`, { credentials: "include" })
      .then(async (res) => {
        const j = (await res.json()) as { success: boolean; data?: ExistingReceipt[] };
        if (!cancelled && j.success) setReceipts(j.data ?? []);
      })
      .catch(() => { /* silent */ })
      .finally(() => { if (!cancelled) setReceiptsLoading(false); });
    return () => { cancelled = true; };
  }, [invoice.id]);

  function updateSplit(key: string, patch: Partial<SplitDraft>) {
    setSplits((prev) =>
      prev.map((s) => {
        if (s.key !== key) return s;
        const next = { ...s, ...patch };
        // Auto-fill notes with the remaining balance when the amount changes,
        // unless the user has typed their own notes.
        if (patch.amount !== undefined && !next.notesTouched) {
          const amt = parseFloat(next.amount.replace(",", ".")) || 0;
          const remainingAfter = Math.max(0, cap - amt);
          if (amt > 0 && remainingAfter > 1e-4) {
            next.notes = partialNote(remainingAfter, invoice.currency);
          } else if (isAutoNote(next.notes)) {
            // Amount covers the full cap (or is empty) — clear our auto-text.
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
  const canCreate = cap > 1e-4;
  const canSave = canCreate && !hasInvalidRow && !exceedsCap && splitsTotal > 0;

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

  async function handleSaveAndDownload(e: React.FormEvent) {
    e.preventDefault();
    if (!canSave) {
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

    setSaving(true);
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
        } catch { /* ignore */ }
        toast.error(msg);
        return;
      }

      const saveData = (await saveRes.json()) as {
        success: boolean;
        data?: Array<{ id: string; receiptNumber: string }>;
      };
      const created = saveData.data ?? [];

      const newPaymentPortion = Math.max(0, splitsTotal - undocumented);
      const newAmountPaid = currentAmountPaid + newPaymentPortion;
      setCurrentAmountPaid(newAmountPaid);
      onPaymentSaved?.(newAmountPaid);

      // Refresh receipts list
      fetch(`/api/invoices/${invoice.id}/receipts`, { credentials: "include" })
        .then(async (res) => {
          const j = (await res.json()) as { success: boolean; data?: ExistingReceipt[] };
          if (j.success) setReceipts(j.data ?? []);
        })
        .catch(() => { /* silent */ });

      // Download PDF for each created receipt
      for (const r of created) {
        await downloadReceiptPdf(r.id, r.receiptNumber);
      }

      toast.success(
        created.length > 1
          ? `تم حفظ ${created.length} سندات قبض وتنزيلها`
          : "تم حفظ سند القبض وتنزيله",
      );

      // Reset to one split prefilled with the new remaining balance, so the
      // user can immediately create another سند قبض without re-typing the amount.
      const newRemaining = Math.max(0, invoice.total - newAmountPaid);
      const newUndocumented = Math.max(0, undocumented - splitsTotal);
      const newCap = newRemaining + newUndocumented;
      setSplits([
        newSplit({
          amount: newCap > 1e-4 ? String(Math.round(newCap * 100) / 100) : "",
        }),
      ]);
    } finally {
      setSaving(false);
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="relative flex w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl" style={{ maxHeight: "min(95dvh, 720px)" }}>
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-6 py-4">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-brand-light" />
            <div>
              <h2 className="text-base font-semibold text-gray-900">سند قبض</h2>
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

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto">
          {/* Balance summary */}
          <div className="mx-6 mt-4 rounded-lg border border-stone-200 bg-stone-50 px-4 py-3 text-sm tabular-nums">
            <div className="flex justify-between gap-2">
              <span className="text-stone-600">الإجمالي</span>
              <span className="font-medium">{fmtMoney(invoice.total, invoice.currency)}</span>
            </div>
            <div className="mt-1 flex justify-between gap-2">
              <span className="text-stone-600">المدفوع</span>
              <span className="font-medium">{fmtMoney(currentAmountPaid, invoice.currency)}</span>
            </div>
            <div className="mt-1 flex justify-between gap-2 border-t border-stone-200 pt-1.5">
              <span className="font-medium text-brand-dark">المتبقي</span>
              <span className={`font-semibold ${remaining <= 0 ? "text-green-600" : "text-brand-dark"}`}>
                {remaining <= 0 ? "مدفوع بالكامل ✓" : fmtMoney(remaining, invoice.currency)}
              </span>
            </div>
          </div>

          {/* Existing receipts */}
          {(receiptsLoading || receipts.length > 0) && (
            <div className="mx-6 mt-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold text-gray-500">سندات القبض السابقة</p>
                {receipts.length >= 1 && (
                  <button
                    type="button"
                    onClick={() => void downloadCombined()}
                    disabled={downloadingCombined}
                    className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs font-medium text-brand-dark hover:border-brand-light hover:text-brand-light disabled:opacity-50"
                    title="تنزيل كل الدفعات في ملف PDF واحد متعدّد الصفحات"
                  >
                    {downloadingCombined ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileDown className="h-3.5 w-3.5" />
                    )}
                    تنزيل الكل (ملف واحد)
                  </button>
                )}
              </div>
              {receiptsLoading ? (
                <div className="flex items-center gap-2 text-xs text-gray-400">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  جارٍ التحميل…
                </div>
              ) : (
                <div className="space-y-1.5">
                  {receipts.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-gray-800">{r.receiptNumber}</span>
                          <span className="text-gray-400">·</span>
                          <span className="text-gray-600">{fmtDate(r.paymentDate)}</span>
                          <span className="text-gray-400">·</span>
                          <span className="text-gray-600">{METHOD_LABEL[r.paymentMethod] ?? r.paymentMethod}</span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2">
                          <span className="font-semibold text-brand-dark">{fmtMoney(r.amount, r.currency)}</span>
                          {r.transactionRef && (
                            <span className="text-gray-400">· {r.transactionRef}</span>
                          )}
                        </div>
                        {r.notes && (
                          <p className="mt-0.5 text-gray-500">{r.notes}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void downloadExistingReceipt(r.id, r.receiptNumber)}
                        disabled={downloadingId === r.id}
                        className="mr-2 shrink-0 rounded-lg border border-gray-200 bg-white p-1.5 text-gray-500 hover:border-brand-light hover:text-brand-light disabled:opacity-50"
                        title="تنزيل PDF"
                      >
                        {downloadingId === r.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* New splits form */}
          {canCreate && (
            <form id="receipt-form" onSubmit={(e) => void handleSaveAndDownload(e)}>
              <div className="space-y-3 px-6 py-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-gray-500">
                    {isDocumentingOnly
                      ? "توثيق دفعة سابقة"
                      : splits.length > 1
                        ? `${splits.length} دفعات`
                        : "تسجيل الدفعة"}
                  </p>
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
                </div>

                {isDocumentingOnly && (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    الفاتورة مدفوعة بالكامل، لكن يوجد {fmtMoney(undocumented, invoice.currency)} لم يُوثَّق بعد بسند قبض.
                  </p>
                )}

                {splits.map((s, idx) => (
                  <div
                    key={s.key}
                    className="space-y-3 rounded-lg border border-stone-200 bg-stone-50/50 p-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-stone-600">
                        {splits.length > 1 ? `الدفعة ${idx + 1}` : "الدفعة"}
                      </span>
                      {splits.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeSplit(s.key)}
                          className="rounded-md p-1 text-gray-400 hover:bg-red-50 hover:text-red-600"
                          aria-label="حذف الدفعة"
                          title="حذف"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Amount */}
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

                    {/* Method + Date */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-700">
                          طريقة الدفع <span className="text-red-500">*</span>
                        </label>
                        <select
                          value={s.paymentMethod}
                          onChange={(e) => updateSplit(s.key, { paymentMethod: e.target.value as PaymentMethod })}
                          className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                        >
                          {PAYMENT_METHODS.map((m) => (
                            <option key={m.value} value={m.value}>{m.labelAr}</option>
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

                    {/* Ref */}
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

                    {/* Notes */}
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

                {splits.length < MAX_SPLITS && (
                  <button
                    type="button"
                    onClick={addSplit}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-600 hover:border-brand-light hover:text-brand-light"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    إضافة دفعة أخرى
                  </button>
                )}

                {exceedsCap && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                    مجموع الأجزاء يتجاوز المتبقي على الفاتورة
                  </p>
                )}
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 gap-3 border-t border-gray-100 px-6 py-4">
          {canCreate ? (
            <button
              type="submit"
              form="receipt-form"
              disabled={saving || !canSave}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-brand-dark px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-brand-accent disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? (
                <><Loader2 className="h-4 w-4 animate-spin" />جارٍ الحفظ…</>
              ) : (
                <>
                  <FileDown className="h-4 w-4" />
                  {splits.length > 1 ? `حفظ ${splits.length} سندات وتنزيلها` : "حفظ وتنزيل سند القبض"}
                </>
              )}
            </button>
          ) : (
            <div className="flex-1 rounded-lg bg-green-50 px-4 py-2.5 text-center text-sm font-medium text-green-700">
              الفاتورة مدفوعة وكل المبالغ موثَّقة بسندات قبض
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}
