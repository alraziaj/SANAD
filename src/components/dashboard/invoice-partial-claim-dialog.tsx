"use client";

import {
  createInvoicePartialClaim,
  listInvoicePartialClaims,
  type InvoicePartialClaimRow,
} from "@/backend/actions/invoice-partial-claim-actions";
import { proportionalClaimBreakdown, roundMoney } from "@/backend/invoice-claim-math";
import { FileDown, Loader2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

type Invoice = {
  id: string;
  invoiceNumber: string;
  total: number;
  subtotal: number;
  taxAmount: number;
  taxRate: number;
  amountPaid: number;
  currency: string;
  client: { name: string; company?: string | null };
};

type Props = {
  invoice: Invoice;
  onClose: () => void;
};

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function fmtMoney(n: number, cur: string) {
  return `${n.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;
}

export function InvoicePartialClaimDialog({ invoice, onClose }: Props) {
  const [claims, setClaims] = useState<InvoicePartialClaimRow[]>([]);
  const [claimsLoading, setClaimsLoading] = useState(true);
  const [claimAmount, setClaimAmount] = useState("");
  const [claimDate, setClaimDate] = useState(todayStr);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const claimedSum = useMemo(
    () => claims.reduce((s, c) => s + (Number(c.claimTotal) || 0), 0),
    [claims],
  );
  const maxClaim = roundMoney(Math.max(0, invoice.total - claimedSum));
  const balanceDue = roundMoney(Math.max(0, invoice.total - invoice.amountPaid));

  const preview = useMemo(() => {
    const amount = parseFloat(claimAmount);
    if (!Number.isFinite(amount) || amount <= 0) return null;
    try {
      const b = proportionalClaimBreakdown(invoice, amount);
      const totalAfter = roundMoney(claimedSum + b.claimTotal);
      return {
        ...b,
        unclaimedAfter: roundMoney(Math.max(0, invoice.total - totalAfter)),
      };
    } catch {
      return null;
    }
  }, [claimAmount, invoice, claimedSum]);

  async function refreshClaims() {
    setClaimsLoading(true);
    try {
      const r = await listInvoicePartialClaims(invoice.id);
      if (r.success) setClaims(r.data);
    } finally {
      setClaimsLoading(false);
    }
  }

  useEffect(() => {
    void refreshClaims();
  }, [invoice.id]);

  async function downloadPdf(claimId: string) {
    setDownloadingId(claimId);
    try {
      const res = await fetch(`/api/invoice-partial-claims/${claimId}/pdf`, {
        credentials: "include",
      });
      if (!res.ok) {
        toast.error("تعذر تحميل المطالبة.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const amount = parseFloat(claimAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("أدخل مبلغ المطالبة.");
      return;
    }
    if (amount > maxClaim + 1e-4) {
      toast.error(`المبلغ يتجاوز المتبقي المسموح (${fmtMoney(maxClaim, invoice.currency)}).`);
      return;
    }

    setSaving(true);
    try {
      const r = await createInvoicePartialClaim(invoice.id, {
        claimTotal: amount,
        claimDate,
        notes: notes.trim() || null,
      });
      if (!r.success) {
        toast.error(r.error);
        return;
      }
      toast.success("تم إنشاء المطالبة.");
      setClaimAmount("");
      setNotes("");
      await refreshClaims();
      await downloadPdf(r.data.id);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[2147483647] flex items-center justify-center p-4">
      <button
        type="button"
        className="absolute inset-0 bg-slate-900/55"
        aria-label="إغلاق"
        onClick={onClose}
      />
      <div className="relative z-10 max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-brand-dark">مطالبة جزء من فاتورة</h2>
            <p className="mt-1 text-sm text-gray-600" dir="ltr">
              {invoice.invoiceNumber} — {invoice.client.company?.trim() || invoice.client.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-4 grid gap-2 rounded-xl border border-sky-100 bg-sky-50/70 p-3 text-sm text-sky-950">
          <div className="flex justify-between gap-3">
            <span>إجمالي الفاتورة</span>
            <span dir="ltr">{fmtMoney(invoice.total, invoice.currency)}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span>مجموع المطالبات السابقة</span>
            <span dir="ltr">{fmtMoney(claimedSum, invoice.currency)}</span>
          </div>
          <div className="flex justify-between gap-3 font-semibold">
            <span>المتبقي المسموح للمطالبة</span>
            <span dir="ltr">{fmtMoney(maxClaim, invoice.currency)}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span>المدفوع / المتبقي للتحصيل</span>
            <span dir="ltr">
              {fmtMoney(invoice.amountPaid, invoice.currency)} / {fmtMoney(balanceDue, invoice.currency)}
            </span>
          </div>
        </div>

        {maxClaim <= 1e-4 ? (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            تمت مطالبة كامل مبلغ هذه الفاتورة. لا يمكن إنشاء مطالبة جديدة.
          </p>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                مبلغ المطالبة <span className="text-red-600">*</span>
              </label>
              <input
                type="number"
                min="0.01"
                step="any"
                max={maxClaim}
                value={claimAmount}
                onChange={(e) => setClaimAmount(e.target.value)}
                dir="ltr"
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">تاريخ المطالبة</label>
              <input
                type="date"
                value={claimDate}
                onChange={(e) => setClaimDate(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
                required
              />
            </div>
            {preview ? (
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm text-gray-800">
                <p className="mb-2 font-semibold text-gray-900">معاينة المطالبة</p>
                <div className="space-y-1">
                  <div className="flex justify-between gap-3">
                    <span>قبل الضريبة</span>
                    <span dir="ltr">{fmtMoney(preview.claimSubtotal, invoice.currency)}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span>الضريبة ({preview.taxRate}%)</span>
                    <span dir="ltr">{fmtMoney(preview.claimTaxAmount, invoice.currency)}</span>
                  </div>
                  <div className="flex justify-between gap-3 font-semibold text-brand-dark">
                    <span>مبلغ هذه المطالبة</span>
                    <span dir="ltr">{fmtMoney(preview.claimTotal, invoice.currency)}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span>المتبقي غير مطالب به بعدها</span>
                    <span dir="ltr">{fmtMoney(preview.unclaimedAfter, invoice.currency)}</span>
                  </div>
                </div>
              </div>
            ) : null}
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">ملاحظة (اختياري)</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand-light px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              {saving ? "جاري الإنشاء…" : "إنشاء المطالبة وتحميل PDF"}
            </button>
          </form>
        )}

        <div className="mt-6 border-t border-gray-100 pt-4">
          <h3 className="mb-2 text-sm font-semibold text-gray-800">المطالبات السابقة</h3>
          {claimsLoading ? (
            <div className="flex justify-center py-6">
              <Loader2 className="h-6 w-6 animate-spin text-brand-light" aria-hidden />
            </div>
          ) : claims.length === 0 ? (
            <p className="text-sm text-gray-500">لا توجد مطالبات سابقة لهذه الفاتورة.</p>
          ) : (
            <ul className="space-y-2">
              {claims.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 px-3 py-2 text-sm"
                >
                  <div>
                    <p dir="ltr" className="font-medium text-gray-900">
                      {fmtMoney(c.claimTotal, c.currency)}
                    </p>
                    <p className="text-xs text-gray-500">{c.claimDate.slice(0, 10)}</p>
                  </div>
                  <button
                    type="button"
                    disabled={downloadingId === c.id}
                    onClick={() => void downloadPdf(c.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-900 hover:bg-sky-100 disabled:opacity-50"
                  >
                    {downloadingId === c.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                    ) : (
                      <FileDown className="h-3.5 w-3.5" aria-hidden />
                    )}
                    PDF
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
