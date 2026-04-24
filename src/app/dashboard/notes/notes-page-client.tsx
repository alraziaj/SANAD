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

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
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
