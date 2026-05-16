"use client";

/** تنبيه قبل تحميل PDF نهائي لفاتورة غير مسددة بالكامل — معاينة مسودة أو تأكيد وقفل التعديل. */
export function InvoiceUnpaidPdfDialog({
  open,
  invoiceNumber,
  isDraft,
  confirmBusy,
  onCancel,
  onPreviewDraft,
  onConfirmAndDownload,
}: {
  open: boolean;
  invoiceNumber: string;
  /** مسودة: التأكيد يصدر الرقم النهائي ويقفل التعديل. */
  isDraft: boolean;
  confirmBusy?: boolean;
  onCancel: () => void;
  onPreviewDraft: () => void;
  onConfirmAndDownload: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[2147483647] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-unpaid-pdf-title"
      dir="rtl"
      lang="ar"
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default bg-slate-900/55 backdrop-blur-[2px]"
        aria-label="إغلاق"
        onClick={onCancel}
      />
      <div
        className="relative z-10 w-full max-w-md rounded-2xl border border-amber-200/90 bg-white p-6 shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h3 id="invoice-unpaid-pdf-title" className="text-lg font-semibold text-amber-950">
          تأكيد الفاتورة قبل التحميل
        </h3>
        <p className="mt-1 text-sm text-gray-600">
          الفاتورة: <span className="font-mono font-medium text-brand-dark">{invoiceNumber}</span>
        </p>
        <p className="mt-4 text-sm leading-relaxed text-gray-800">
          لم يُسدَّد كامل مبلغ هذه الفاتورة بعد. يمكنك تحميل نسخة{" "}
          <span className="font-medium">معاينة (مسودة)</span> دون تأكيد، أو استخدام{" "}
          <span className="font-medium">تأكيد الفاتورة وتحميلها</span> للحصول على PDF النهائي.
          {isDraft ? (
            <>
              {" "}
              عند التأكيد سيتم إصدار رقم الفاتورة النهائي ولن يُسمح بتعديل بنود الفاتورة أو حذفها؛ يمكنك
              متابعة تسجيل الدفعات المتبقية من «تحديث الفاتورة».
            </>
          ) : (
            <>
              {" "}
              تأكيد التحميل يعني أن الفاتورة مؤكَّدة ولا يُسمح بتعديل بنودها أو حذفها؛ يمكنك متابعة
              تسجيل الدفعات المتبقية من «تحديث الفاتورة».
            </>
          )}
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            disabled={confirmBusy}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            onClick={onCancel}
          >
            إغلاق
          </button>
          <button
            type="button"
            disabled={confirmBusy}
            className="rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-50"
            onClick={onPreviewDraft}
          >
            تحميل كمعاينة
          </button>
          <button
            type="button"
            disabled={confirmBusy}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            onClick={onConfirmAndDownload}
          >
            {confirmBusy ? "جاري التأكيد…" : "تأكيد الفاتورة وتحميلها"}
          </button>
        </div>
      </div>
    </div>
  );
}
