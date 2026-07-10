"use client";

import { INTERNAL_COMPANY_OPTIONS } from "@/frontend/constants/internal-companies";
import { Loader2 } from "lucide-react";

type Props = {
  open: boolean;
  count: number;
  toBhCount: number;
  toSaCount: number;
  busy?: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
};

export function InvoiceTagMismatchUpgradeDialog({
  open,
  count,
  toBhCount,
  toSaCount,
  busy = false,
  onConfirm,
  onDismiss,
}: Props) {
  if (!open || count <= 0) return null;

  const bahrainLabel =
    INTERNAL_COMPANY_OPTIONS.find((o) => o.value === "BAHRAIN")?.labelAr ??
    "التميز للتجارة العامة والخدمات اللوجستية (البحرين)";
  const saudiLabel =
    INTERNAL_COMPANY_OPTIONS.find((o) => o.value === "SAUDI")?.labelAr ?? "مؤسسة التميز لاين (السعودية)";

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-tag-mismatch-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
        <h3 id="invoice-tag-mismatch-title" className="text-lg font-semibold text-gray-900">
          تصحيح رموز الترقيم (SA / BH)
        </h3>

        <div className="mt-3 space-y-3 text-sm leading-relaxed text-gray-600">
          {toBhCount > 0 ? (
            <p>
              تم التعرف على{" "}
              <span className="font-semibold text-brand-dark">{toBhCount}</span>{" "}
              {toBhCount === 1 ? "فاتورة مرقّمة" : "فواتير مرقّمة"} بالكود{" "}
              <span className="font-mono font-medium" dir="ltr">
                SA
              </span>{" "}
              لـ<span className="font-medium text-gray-800"> {bahrainLabel}</span>. هل تود تحويلها إلى
              الرمز{" "}
              <span className="font-mono font-medium" dir="ltr">
                BH
              </span>{" "}
              حسب الترتيب الحالي؟
            </p>
          ) : null}

          {toSaCount > 0 ? (
            <p>
              تم التعرف على{" "}
              <span className="font-semibold text-brand-dark">{toSaCount}</span>{" "}
              {toSaCount === 1 ? "فاتورة مرقّمة" : "فواتير مرقّمة"} بالكود{" "}
              <span className="font-mono font-medium" dir="ltr">
                BH
              </span>{" "}
              لـ<span className="font-medium text-gray-800"> {saudiLabel}</span>. هل تود تحويلها إلى
              الرمز{" "}
              <span className="font-mono font-medium" dir="ltr">
                SA
              </span>{" "}
              حسب الترتيب الحالي؟
            </p>
          ) : null}

          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-950">
            <span className="font-semibold">ملاحظة عن الشواغر:</span> بعد التحويل، تصبح الأرقام
            القديمة (مثل{" "}
            <span className="font-mono" dir="ltr">
              INV-SA-00010
            </span>
            ) شاغرة وتُستخدم تلقائياً للفواتير الجديدة لملء الفراغ قبل متابعة آخر رقم في التسلسل —
            والعكس صحيح لترقيم{" "}
            <span className="font-mono" dir="ltr">
              BH
            </span>{" "}
            في السعودية.
          </p>
        </div>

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
            نعم، تحويل ({count})
          </button>
        </div>
      </div>
    </div>
  );
}
