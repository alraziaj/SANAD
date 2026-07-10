"use client";

import { Loader2 } from "lucide-react";

type Props = {
  open: boolean;
  count: number;
  busy?: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
};

export function PaidDraftInvoicesUpgradeDialog({
  open,
  count,
  busy = false,
  onConfirm,
  onDismiss,
}: Props) {
  if (!open || count <= 0) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="paid-draft-upgrade-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <h3 id="paid-draft-upgrade-title" className="text-lg font-semibold text-gray-900">
          فواتير مدفوعة بأرقام مسودة
        </h3>
        <p className="mt-3 text-sm leading-relaxed text-gray-600">
          تم التعرف على{" "}
          <span className="font-semibold text-brand-dark">{count}</span>{" "}
          {count === 1 ? "فاتورة مدفوعة" : "فواتير مدفوعة"} ما زالت تحمل ترقيم{" "}
          <span className="font-mono font-medium" dir="ltr">
            DINV
          </span>
          . هل تريد تحويلها إلى فواتير مؤكدة بترقيم{" "}
          <span className="font-mono font-medium" dir="ltr">
            INV
          </span>{" "}
          حسب الترتيب الحالي؟
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onDismiss}
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
          >
            لا
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-dark px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark/90 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            نعم، تحويل
          </button>
        </div>
      </div>
    </div>
  );
}
