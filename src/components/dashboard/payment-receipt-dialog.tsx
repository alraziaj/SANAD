"use client";

import { useState } from "react";
import { FileDown, Loader2, Receipt, X } from "lucide-react";
import { toast } from "sonner";

type PaymentMethod = "CASH" | "BANK_TRANSFER" | "CHECK" | "CARD" | "OTHER";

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
};

const PAYMENT_METHODS: { value: PaymentMethod; labelAr: string; labelEn: string }[] = [
  { value: "BANK_TRANSFER", labelAr: "تحويل بنكي", labelEn: "Bank Transfer" },
  { value: "CASH", labelAr: "نقدًا", labelEn: "Cash" },
  { value: "CHECK", labelAr: "شيك", labelEn: "Cheque" },
  { value: "CARD", labelAr: "بطاقة", labelEn: "Card" },
  { value: "OTHER", labelAr: "أخرى", labelEn: "Other" },
];

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function fmtMoney(n: number, cur: string) {
  return `${n.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;
}

export function PaymentReceiptDialog({ invoice, onClose }: Props) {
  const remaining = Math.max(0, invoice.total - invoice.amountPaid);

  const [amount, setAmount] = useState(
    remaining > 0 ? String(Math.round(remaining * 100) / 100) : "",
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("BANK_TRANSFER");
  const [transactionRef, setTransactionRef] = useState("");
  const [paymentDate, setPaymentDate] = useState(todayStr());
  const [notes, setNotes] = useState("");
  const [downloading, setDownloading] = useState(false);

  async function handleDownload(e: React.FormEvent) {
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

    setDownloading(true);
    try {
      const res = await fetch(`/api/invoices/${invoice.id}/receipt-pdf`, {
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

      if (!res.ok) {
        let msg = "تعذّر إنشاء سند القبض";
        try {
          const j = (await res.json()) as { error?: string };
          if (j.error) msg = j.error;
        } catch { /* ignore */ }
        toast.error(msg);
        return;
      }

      const blob = await res.blob();

      // عرض في نافذة جديدة
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");

      // تنزيل مباشر أيضاً
      const dateTag = paymentDate.replace(/-/g, "");
      const a = document.createElement("a");
      a.href = url;
      a.download = `RCP-${invoice.invoiceNumber}-${dateTag}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();

      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast.success("تم إنشاء سند القبض وتنزيله");
      onClose();
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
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

        {/* Balance summary */}
        <div className="mx-6 mt-4 rounded-lg border border-stone-200 bg-stone-50 px-4 py-3 text-sm tabular-nums">
          <div className="flex justify-between gap-2">
            <span className="text-stone-600">الإجمالي</span>
            <span className="font-medium">{fmtMoney(invoice.total, invoice.currency)}</span>
          </div>
          <div className="mt-1 flex justify-between gap-2">
            <span className="text-stone-600">المدفوع</span>
            <span className="font-medium">{fmtMoney(invoice.amountPaid, invoice.currency)}</span>
          </div>
          <div className="mt-1 flex justify-between gap-2 border-t border-stone-200 pt-1.5">
            <span className="font-medium text-brand-dark">المتبقي</span>
            <span className="font-semibold text-brand-dark">
              {fmtMoney(remaining, invoice.currency)}
            </span>
          </div>
        </div>

        <form onSubmit={(e) => void handleDownload(e)} className="flex flex-col">
          <div className="space-y-4 px-6 py-5">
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
                  <option key={m.value} value={m.value}>
                    {m.labelAr} — {m.labelEn}
                  </option>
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
              <label className="mb-1 block text-sm font-medium text-gray-700">ملاحظات</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="اختياري"
                className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="flex gap-3 border-t border-gray-100 px-6 py-4">
            <button
              type="submit"
              disabled={downloading}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-brand-dark px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-brand-accent disabled:cursor-not-allowed disabled:opacity-60"
            >
              {downloading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  جارٍ الإنشاء…
                </>
              ) : (
                <>
                  <FileDown className="h-4 w-4" />
                  تنزيل سند القبض PDF
                </>
              )}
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
