"use client";

/** تحذير قبل تعديل فاتورة مؤكدة (غير مسودة) — للحساب المصرّح فقط. */
export function ConfirmedInvoiceEditWarningDialog({
  open,
  invoiceNumber,
  onCancel,
  onContinue,
}: {
  open: boolean;
  invoiceNumber: string;
  onCancel: () => void;
  onContinue: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[2147483647] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirmed-invoice-edit-title"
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
        className="relative z-10 w-full max-w-lg rounded-2xl border border-red-200/80 bg-white p-6 shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h3 id="confirmed-invoice-edit-title" className="text-lg font-semibold text-red-800">
          تحذير: تعديل فاتورة مؤكدة
        </h3>
        <p className="mt-1 text-sm text-gray-600">
          الفاتورة: <span className="font-mono font-medium text-brand-dark">{invoiceNumber}</span>
        </p>
        <p className="mt-4 text-sm leading-relaxed text-gray-800">
          هذه الفاتورة مؤكدة مسبقًا، وأي تعديل عليها بعد إرسالها للعميل قد يترتب عليه تبعات أو مخالفات
          قانونية. يرجى التأكد من ضرورة التعديل قبل المتابعة.
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            onClick={onCancel}
          >
            إلغاء
          </button>
          <button
            type="button"
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
            onClick={onContinue}
          >
            متابعة التعديل
          </button>
        </div>
      </div>
    </div>
  );
}
