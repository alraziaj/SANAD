"use client";

import { useEffect, useState } from "react";
import { Download, FileDown, Loader2, Receipt, X } from "lucide-react";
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

export function PaymentReceiptDialog({ invoice, onClose, onPaymentSaved }: Props) {
  const [currentAmountPaid, setCurrentAmountPaid] = useState(invoice.amountPaid);
  const remaining = Math.max(0, invoice.total - currentAmountPaid);

  const [receipts, setReceipts] = useState<ExistingReceipt[]>([]);
  const [receiptsLoading, setReceiptsLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const receiptedSum = receipts.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const undocumented = Math.max(0, currentAmountPaid - receiptedSum);
  const cap = Math.max(0, undocumented + remaining);
  const isDocumentingOnly = undocumented > 1e-4 && remaining <= 1e-4;

  const [amount, setAmount] = useState(
    cap > 0 ? String(Math.round(cap * 100) / 100) : "",
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("BANK_TRANSFER");
  const [transactionRef, setTransactionRef] = useState("");
  const [paymentDate, setPaymentDate] = useState(todayStr());
  const [notes, setNotes] = useState("");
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

  async function handleSaveAndDownload(e: React.FormEvent) {
    e.preventDefault();

    const parsedAmount = parseFloat(amount.replace(",", "."));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      toast.error("أدخل مبلغًا صالحًا");
      return;
    }
    if (!paymentDate) {
      toast.error("أدخل تاريخ الدفع");
      return;
    }

    setSaving(true);
    try {
      const saveRes = await fetch(`/api/invoices/${invoice.id}/receipts`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: parsedAmount,
          paymentMethod,
          transactionRef: transactionRef.trim() || undefined,
          paymentDate,
          notes: notes.trim() || undefined,
        }),
      });

      if (!saveRes.ok) {
        let msg = "تعذّر حفظ سند القبض";
        try {
          const j = (await saveRes.json()) as { error?: string };
          if (j.error) msg = j.error;
        } catch { /* ignore */ }
        toast.error(msg);
        return;
      }

      const saveData = (await saveRes.json()) as { success: boolean; data?: { id: string } };
      const receiptId = saveData.data?.id;

      const newPaymentPortion = Math.max(0, parsedAmount - undocumented);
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

      // Download PDF
      if (receiptId) {
        const pdfRes = await fetch(`/api/payment-receipts/${receiptId}/pdf`, {
          credentials: "include",
        });
        if (pdfRes.ok) {
          const blob = await pdfRes.blob();
          const url = URL.createObjectURL(blob);
          window.open(url, "_blank", "noopener,noreferrer");
          const dateTag = paymentDate.replace(/-/g, "");
          const a = document.createElement("a");
          a.href = url;
          a.download = `RCP-${invoice.invoiceNumber}-${dateTag}.pdf`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
        }
      }

      toast.success("تم حفظ سند القبض وتنزيله");

      // Reset form for next payment
      setAmount("");
      setTransactionRef("");
      setNotes("");
      setPaymentDate(todayStr());
    } finally {
      setSaving(false);
    }
  }

  async function downloadExistingReceipt(receiptId: string, receiptNumber: string) {
    setDownloadingId(receiptId);
    try {
      const res = await fetch(`/api/payment-receipts/${receiptId}/pdf`, {
        credentials: "include",
      });
      if (!res.ok) {
        toast.error("تعذّر تنزيل سند القبض");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      const a = document.createElement("a");
      a.href = url;
      a.download = `${receiptNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch {
      toast.error("تعذّر تنزيل سند القبض");
    } finally {
      setDownloadingId(null);
    }
  }

  const canCreate = cap > 1e-4;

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
              <p className="mb-2 text-xs font-semibold text-gray-500">سندات القبض السابقة</p>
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

          {/* New payment form */}
          {canCreate && (
            <form id="receipt-form" onSubmit={(e) => void handleSaveAndDownload(e)}>
              <div className="space-y-4 px-6 py-4">
                <p className="text-xs font-semibold text-gray-500">
                  {isDocumentingOnly
                    ? "توثيق دفعة سابقة"
                    : receipts.length > 0
                      ? "دفعة جديدة"
                      : "تسجيل الدفعة"}
                </p>
                {isDocumentingOnly && (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    الفاتورة مدفوعة بالكامل، لكن يوجد {fmtMoney(undocumented, invoice.currency)} لم يُوثَّق بعد بسند قبض. يمكنك إنشاء سند الآن.
                  </p>
                )}

                {/* Amount */}
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    المبلغ المستلم <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0.01}
                    step="any"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder={`0 — ${invoice.currency}`}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                    dir="ltr"
                    lang="en"
                  />
                </div>

                {/* Payment method */}
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    طريقة الدفع <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m.value} value={m.value}>{m.labelAr}</option>
                    ))}
                  </select>
                </div>

                {/* Ref + Date */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      رقم المرجع / الحوالة
                    </label>
                    <input
                      type="text"
                      value={transactionRef}
                      onChange={(e) => setTransactionRef(e.target.value)}
                      placeholder="اختياري"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                      dir="ltr"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      تاريخ الدفع <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="date"
                      required
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                    />
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">ملاحظات الدفعة</label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={2}
                    placeholder="اختياري — تُحفظ مع سند القبض"
                    className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                  />
                </div>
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
              disabled={saving}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-brand-dark px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-brand-accent disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? (
                <><Loader2 className="h-4 w-4 animate-spin" />جارٍ الحفظ…</>
              ) : (
                <><FileDown className="h-4 w-4" />حفظ وتنزيل سند القبض</>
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
