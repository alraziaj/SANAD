"use client";

import { TrendingDown, TrendingUp } from "lucide-react";

/** تحذير قبل حذف فاتورة مؤكدة — مع اقتراح إشعار دائن/مدين كبديل محاسبي. */
export function ConfirmedInvoiceDeleteWarningDialog({
  open,
  invoiceNumber,
  busy,
  showNoteSuggestions,
  onCancel,
  onCreditNote,
  onDebitNote,
  onConfirmDelete,
}: {
  open: boolean;
  invoiceNumber: string;
  busy?: boolean;
  showNoteSuggestions?: boolean;
  onCancel: () => void;
  onCreditNote?: () => void;
  onDebitNote?: () => void;
  onConfirmDelete: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[2147483647] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirmed-invoice-delete-title"
      dir="rtl"
      lang="ar"
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default bg-slate-900/55 backdrop-blur-[2px]"
        aria-label="إغلاق"
        onClick={onCancel}
        disabled={busy}
      />
      <div
        className="relative z-10 w-full max-w-lg rounded-2xl border border-red-200/80 bg-white p-6 shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h3 id="confirmed-invoice-delete-title" className="text-lg font-semibold text-red-800">
          تحذير: حذف فاتورة مؤكدة
        </h3>
        <p className="mt-1 text-sm text-gray-600">
          الفاتورة: <span className="font-mono font-medium text-brand-dark">{invoiceNumber}</span>
        </p>
        <p className="mt-4 text-sm leading-relaxed text-gray-800">
          حذف فاتورة مؤكدة قد يؤثر على السجلات المحاسبية والتقارير الضريبية والمراسلات المرسلة للعميل. في أغلب
          الحالات يُفضَّل إصدار إشعار تعديل بدل الحذف.
        </p>

        {showNoteSuggestions ? (
          <div className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50/50 p-4">
            <p className="text-sm font-semibold text-emerald-950">بديل موصى به (محاسبيًا)</p>
            <p className="mt-1 text-xs leading-relaxed text-emerald-900/90">
              لتصحيح مبلغ الفاتورة دون حذفها: استخدم إشعار دائن (خصم) أو إشعار مدين (رفع).
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                onClick={onCreditNote}
              >
                <TrendingDown className="h-4 w-4" aria-hidden />
                إشعار دائن (خصم)
              </button>
              <button
                type="button"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-50 disabled:opacity-50"
                onClick={onDebitNote}
              >
                <TrendingUp className="h-4 w-4" aria-hidden />
                إشعار مدين (رفع)
              </button>
            </div>
          </div>
        ) : (
          <p className="mt-3 rounded-lg border border-amber-100 bg-amber-50/80 px-3 py-2 text-xs leading-relaxed text-amber-950">
            لإصدار إشعار دائن أو مدين، يجب أن تكون الفاتورة مدفوعة بالكامل. يمكنك تسجيل الدفع أولاً ثم إنشاء
            الإشعار من قائمة الإجراءات.
          </p>
        )}

        <p className="mt-3 text-xs text-gray-600">
          الحذف ينقل الفاتورة إلى المحذوفات ويُحرّر رقمها لإعادة استخدامه لاحقًا. عند الاستعادة من المحذوفات يُعاد
          تعيين رقم جديد.
        </p>

        <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-gray-100 pt-4">
          <button
            type="button"
            disabled={busy}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            onClick={onCancel}
          >
            إلغاء
          </button>
          <button
            type="button"
            disabled={busy}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            onClick={onConfirmDelete}
          >
            {busy ? "جاري الحذف…" : "تأكيد الحذف (خطر)"}
          </button>
        </div>
      </div>
    </div>
  );
}
