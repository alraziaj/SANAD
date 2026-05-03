"use client";

import type { CreditNote, DebitNote, CreditNoteItem, DebitNoteItem } from "@/generated/prisma/browser";
import { formatDate, formatDecimal } from "@/frontend/format";
import { FileDown, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type CN = CreditNote & {
  items: CreditNoteItem[];
  invoice: { invoiceNumber: string; client: { name: string } | null };
};
type DN = DebitNote & {
  items: DebitNoteItem[];
  invoice: { invoiceNumber: string; client: { name: string } | null };
};

export function NotesPageClient({
  initialCreditNotes,
  initialDebitNotes,
  loadError,
}: {
  initialCreditNotes: CN[];
  initialDebitNotes: DN[];
  loadError?: string;
}) {
  const [busyPdf, setBusyPdf] = useState<string | null>(null);

  async function downloadPdf(kind: "credit" | "debit", id: string) {
    const path = kind === "credit" ? `/api/credit-notes/${id}/pdf` : `/api/debit-notes/${id}/pdf`;
    setBusyPdf(`${kind}:${id}`);
    try {
      const res = await fetch(path, { credentials: "include" });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(j.error ?? "تعذر تنزيل PDF.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${kind === "credit" ? "credit-note" : "debit-note"}-${id.slice(0, 8)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("تم تنزيل PDF");
    } finally {
      setBusyPdf(null);
    }
  }

  const rows: Array<{ kind: "credit" | "debit"; row: CN | DN }> = [
    ...initialCreditNotes.map((r) => ({ kind: "credit" as const, row: r })),
    ...initialDebitNotes.map((r) => ({ kind: "debit" as const, row: r })),
  ].sort((a, b) => new Date(b.row.issueDate).getTime() - new Date(a.row.issueDate).getTime());

  return (
    <div dir="rtl" lang="ar" className="space-y-6 pb-8">
      <div>
        <h1 className="text-2xl font-bold text-brand-dark">إشعار دائن / إشعار مدين</h1>
        <p className="mt-2 leading-relaxed text-gray-600">
          الإشعارات المرتبطة بالفواتير المؤكَّدة؛ يمكن تنزيل كل مستند PDF مع رمز QR للسعودية عندما تكون العملة SAR.
        </p>
        {loadError ? <p className="mt-2 text-sm text-red-600">{loadError}</p> : null}
      </div>

      {/* Mobile cards */}
      <div className="flex flex-col gap-3 sm:hidden">
        {rows.length === 0 ? (
          <p className="rounded-xl border border-gray-200 bg-white px-4 py-12 text-center text-sm text-gray-500 shadow-sm">
            لا توجد إشعارات بعد. أنشئ إشعاراً من قائمة الفواتير بعد تأكيد الفاتورة والدفع الكامل.
          </p>
        ) : (
          rows.map(({ kind, row }) => {
            const num =
              kind === "credit"
                ? (row as CN).creditNoteNumber
                : (row as DN).debitNoteNumber;
            const pdfKey = `${kind}:${row.id}`;
            const loading = busyPdf === pdfKey;
            return (
              <div key={`${kind}-${row.id}`} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                <div className="mb-3 flex items-center justify-between gap-2">
                  {kind === "credit" ? (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                      إشعار دائن
                    </span>
                  ) : (
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                      إشعار مدين
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void downloadPdf(kind, row.id)}
                    disabled={loading || busyPdf !== null}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-brand-light/40 bg-brand-light/10 px-2.5 py-1.5 text-xs font-semibold text-brand-dark hover:bg-brand-light/20 disabled:opacity-50"
                  >
                    {loading ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <FileDown className="size-3.5" aria-hidden />}
                    PDF
                  </button>
                </div>
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between gap-2">
                    <span className="text-gray-500">الرقم</span>
                    <span className="font-medium text-brand-dark">{num}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-gray-500">التاريخ</span>
                    <span className="text-gray-700">{formatDate(row.issueDate)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-gray-500">الفاتورة الأصلية</span>
                    <span className="text-gray-700">{row.invoice.invoiceNumber}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-gray-500">العميل</span>
                    <span className="text-gray-700">{row.invoice.client?.name ?? "—"}</span>
                  </div>
                  <div className="flex justify-between gap-2 border-t border-gray-100 pt-1.5">
                    <span className="font-semibold text-gray-700">الإجمالي</span>
                    <span className="tabular-nums font-semibold text-gray-900">
                      {formatDecimal(row.total, 2)} {row.currency}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm sm:block">
        <table className="min-w-full divide-y divide-gray-100 text-sm">
          <thead className="bg-gray-50/90">
            <tr>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">النوع</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الرقم</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">التاريخ</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الفاتورة الأصلية</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">العميل</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الإجمالي</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">PDF</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-gray-500">
                  لا توجد إشعارات بعد. أنشئ إشعاراً من قائمة الفواتير بعد تأكيد الفاتورة والدفع الكامل.
                </td>
              </tr>
            ) : (
              rows.map(({ kind, row }) => {
                const num =
                  kind === "credit"
                    ? (row as CN).creditNoteNumber
                    : (row as DN).debitNoteNumber;
                const pdfKey = `${kind}:${row.id}`;
                const loading = busyPdf === pdfKey;
                return (
                  <tr key={`${kind}-${row.id}`} className="hover:bg-gray-50/80">
                    <td className="px-4 py-3 text-gray-900">
                      {kind === "credit" ? (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                          إشعار دائن
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900">
                          إشعار مدين
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-medium text-brand-dark">{num}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-gray-600">{formatDate(row.issueDate)}</td>
                    <td className="px-4 py-3 text-gray-900">{row.invoice.invoiceNumber}</td>
                    <td className="px-4 py-3 text-gray-900">{row.invoice.client?.name ?? "—"}</td>
                    <td className="px-4 py-3 tabular-nums text-gray-900">
                      {formatDecimal(row.total, 2)} {row.currency}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => void downloadPdf(kind, row.id)}
                        disabled={loading || busyPdf !== null}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-brand-light/40 bg-brand-light/10 px-2.5 py-1.5 text-xs font-semibold text-brand-dark hover:bg-brand-light/20 disabled:opacity-50"
                      >
                        {loading ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <FileDown className="size-3.5" aria-hidden />}
                        PDF
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
