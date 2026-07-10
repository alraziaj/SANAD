"use client";

import { Loader2 } from "lucide-react";
import { formatDecimal } from "@/frontend/format";
import type { DuplicatePurchaseGroup } from "@/backend/purchases/purchase-duplicate-resolution";

export type DuplicatePurchaseAction = "delete" | "delete_transfer" | "keep";

type Props = {
  open: boolean;
  groups: DuplicatePurchaseGroup[];
  busyId: string | null;
  onAction: (group: DuplicatePurchaseGroup, action: DuplicatePurchaseAction) => void;
  onClose: () => void;
};

function fmtMoney(amount: number, currency: string) {
  return `${formatDecimal(amount, 2)} ${currency}`;
}

function SideColumn({
  title,
  side,
}: {
  title: string;
  side: DuplicatePurchaseGroup["duplicate"];
}) {
  return (
    <div className="min-w-0 rounded-xl border border-gray-200 bg-gray-50/70 p-3">
      <p className="text-xs font-semibold text-gray-700">{title}</p>
      <dl className="mt-2 space-y-2 text-xs">
        <div>
          <dt className="text-gray-500">رقم المدفوعات</dt>
          <dd className="font-mono font-semibold text-brand-dark" dir="ltr" lang="en">
            {side.purchaseNumber}
          </dd>
        </div>
        <div>
          <dt className="text-gray-500">القيمة الأساسية</dt>
          <dd className="font-medium text-gray-900" dir="ltr">
            {fmtMoney(side.subtotal, side.currency)}
          </dd>
        </div>
        <div>
          <dt className="text-gray-500">بعد الضريبة والمدخلات الأخرى</dt>
          <dd className="font-medium text-gray-900" dir="ltr">
            {fmtMoney(side.total, side.currency)}
          </dd>
        </div>
        <div>
          <dt className="text-gray-500">عدد المرفقات</dt>
          <dd className="font-medium text-gray-900">{side.attachmentCount}</dd>
        </div>
      </dl>
    </div>
  );
}

export function DuplicatePurchasesResolutionDialog({
  open,
  groups,
  busyId,
  onAction,
  onClose,
}: Props) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="duplicate-purchases-title"
    >
      <div className="flex max-h-[min(90vh,820px)] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-2xl">
        <div className="border-b border-gray-100 px-6 py-5">
          <h3 id="duplicate-purchases-title" className="text-lg font-semibold text-gray-900">
            فواتير متكررة
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-gray-600">
            اكتشف النظام فواتير متكررة، يرجى اختيار القرار الأنسب لكل حالة.
          </p>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
          {groups.length === 0 ? (
            <p className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-center text-sm text-gray-600">
              لا توجد فواتير متكررة حالياً.
            </p>
          ) : (
            <div className="space-y-4">
              {groups.map((group) => {
                const busy = busyId === group.duplicate.purchaseId;
                return (
                  <article
                    key={group.duplicate.purchaseId}
                    className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4"
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-gray-900">
                        فاتورة المبيعات:{" "}
                        <span className="font-mono text-brand-dark" dir="ltr" lang="en">
                          {group.invoiceNumber}
                        </span>
                      </p>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      <SideColumn title="المدفوعات المكررة (يدوية)" side={group.duplicate} />
                      <SideColumn title="المدفوعات المرتبطة بالمبيعات" side={group.linked} />
                    </div>

                    <div className="mt-4 flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onAction(group, "keep")}
                        className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                      >
                        {busy ? <Loader2 className="inline h-3.5 w-3.5 animate-spin" /> : null}
                        إبقاء
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onAction(group, "delete")}
                        className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
                      >
                        حذف
                      </button>
                      <button
                        type="button"
                        disabled={busy || group.duplicate.attachmentCount <= 0}
                        onClick={() => onAction(group, "delete_transfer")}
                        className="rounded-xl border border-amber-300 bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-200 disabled:opacity-60"
                        title={
                          group.duplicate.attachmentCount <= 0
                            ? "لا توجد مرفقات لنقلها"
                            : "حذف المكررة ونقل مرفقاتها للمدفوعات المرتبطة"
                        }
                      >
                        حذف ونقل المرفقات
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <div className="border-t border-gray-100 px-6 py-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              إغلاق
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
