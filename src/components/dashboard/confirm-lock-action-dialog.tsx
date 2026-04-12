"use client";

/**
 * تأكيد قبل إرسال أو تنزيل PDF للمسودة: بعد الإجراء لن يكون المستند قابلاً للتعديل أو الحذف.
 */
export function ConfirmLockActionDialog({
  open,
  kind,
  documentLabel,
  busy,
  onCancel,
  onConfirm,
  onEdit,
}: {
  open: boolean;
  kind: "send" | "pdf" | "po";
  /** مثل «الفاتورة» أو «عرض السعر» */
  documentLabel: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  /** يغلق التأكيد ويفتح نموذج التعديل الكامل للمسودة */
  onEdit?: () => void;
}) {
  if (!open) return null;

  const isSend = kind === "send";
  const title = isSend ? "تأكيد الإرسال" : "تأكيد التحميل";
  const body = isSend
    ? `بعد الإرسال، لن يمكن إجراء تعديل أو حذف على ${documentLabel}. هل تريد المتابعة؟`
    : `بعد تنزيل الملف، لن يمكن إجراء تعديل أو حذف على ${documentLabel}. هل تريد المتابعة؟`;
  const confirmLabel = isSend ? "إرسال" : "تحميل";

  return (
    <div
      className="fixed inset-0 z-[2147483647] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-lock-title"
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
        className="relative z-10 w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h3 id="confirm-lock-title" className="text-lg font-semibold text-brand-dark">
          {title}
        </h3>
        <p className="mt-3 text-sm leading-relaxed text-gray-700">{body}</p>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            onClick={onCancel}
          >
            إلغاء
          </button>
          {onEdit ? (
            <button
              type="button"
              disabled={busy}
              className="rounded-lg border border-brand-light/50 bg-white px-4 py-2 text-sm font-semibold text-brand-dark hover:bg-brand-light/10 disabled:opacity-50"
              onClick={onEdit}
            >
              تعديل
            </button>
          ) : null}
          <button
            type="button"
            disabled={busy}
            className="rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-50"
            onClick={onConfirm}
          >
            {busy ? "جاري…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
