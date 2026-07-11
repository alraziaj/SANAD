"use client";

import { useMemo, useState } from "react";
import { Trash2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { restoreInvoiceFromTrash } from "@/backend/actions/invoice-actions";
import { restoreLetterFromTrash } from "@/backend/actions/letter-actions";
import { restoreQuoteFromTrash } from "@/backend/actions/quote-actions";
import { restorePurchaseFromTrash } from "@/backend/actions/purchase-actions";

type InvoiceRow = {
  id: string;
  invoiceNumber: string;
  deletedAt: Date | string | null;
  status: string;
  total: number;
  currency: string;
  client: { name: string };
};

type QuoteRow = {
  id: string;
  quoteNumber: string;
  deletedAt: Date | string | null;
  status: string;
  total: number;
  currency: string;
  client: { name: string };
};

type PurchaseRow = {
  id: string;
  purchaseNumber: string;
  deletedAt: Date | string | null;
  total: number;
  currency: string;
  supplierName: string;
};

type LetterRow = {
  id: string;
  letterNumber: string;
  title: string;
  deletedAt: Date | string | null;
};

type TabKey = "invoices" | "quotes" | "purchases" | "letters";

function fmtDeletedAt(d: Date | string | null | undefined) {
  if (!d) return "";
  const dt = typeof d === "string" ? new Date(d) : d;
  return Number.isNaN(dt.getTime()) ? "" : dt.toISOString().slice(0, 10);
}

export function TrashPageClient({
  initialInvoices,
  initialQuotes,
  initialPurchases,
  initialLetters,
}: {
  initialInvoices: InvoiceRow[];
  initialQuotes: QuoteRow[];
  initialPurchases: PurchaseRow[];
  initialLetters: LetterRow[];
}) {
  const [tab, setTab] = useState<TabKey>("invoices");
  const [busyId, setBusyId] = useState<string | null>(null);

  const invoices = useMemo(() => [...initialInvoices], [initialInvoices]);
  const quotes = useMemo(() => [...initialQuotes], [initialQuotes]);
  const purchases = useMemo(() => [...initialPurchases], [initialPurchases]);
  const letters = useMemo(() => [...initialLetters], [initialLetters]);

  async function restore(kind: TabKey, id: string) {
    setBusyId(id);
    try {
      const r =
        kind === "invoices"
          ? await restoreInvoiceFromTrash(id)
          : kind === "quotes"
            ? await restoreQuoteFromTrash(id)
            : kind === "letters"
              ? await restoreLetterFromTrash(id)
              : await restorePurchaseFromTrash(id);
      if (!r.success) {
        toast.error(r.error);
        return;
      }
      const newNum =
        kind === "invoices" && r.success && "data" in r && r.data && typeof r.data === "object" && "invoiceNumber" in r.data
          ? String((r.data as { invoiceNumber: string }).invoiceNumber)
          : kind === "letters" && r.success && "data" in r && r.data && typeof r.data === "object" && "letterNumber" in r.data
            ? String((r.data as { letterNumber: string }).letterNumber)
            : null;
      toast.success(newNum ? `تمت الاستعادة (${newNum})` : "تمت الاستعادة.");
      // Simple UX: refresh the page to refetch lists server-side.
      window.location.reload();
    } finally {
      setBusyId(null);
    }
  }

  const tabs: Array<{ key: TabKey; label: string; count: number }> = [
    { key: "invoices", label: "الفواتير", count: invoices.length },
    { key: "quotes", label: "عروض السعر", count: quotes.length },
    { key: "purchases", label: "المدفوعات", count: purchases.length },
    { key: "letters", label: "الخطابات", count: letters.length },
  ];

  return (
    <div dir="rtl" lang="ar">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-dark">المحذوفات</h1>
          <p className="mt-1 text-sm text-gray-600">العناصر المحذوفة تُعرض هنا باسم DT- قبل رقمها الأصلي.</p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2 rounded-xl border border-gray-200 bg-white p-2 shadow-sm">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
              tab === t.key ? "bg-brand-dark text-white" : "text-gray-700 hover:bg-gray-50"
            }`}
          >
            {t.label} <span className="ms-1 text-xs opacity-80">({t.count})</span>
          </button>
        ))}
      </div>

      <div className="mt-4 rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex items-center gap-2 border-b border-gray-200 px-4 py-3 text-sm font-semibold text-gray-800">
          <Trash2 className="h-4 w-4 text-gray-500" aria-hidden />
          {tab === "invoices"
            ? "فواتير محذوفة"
            : tab === "quotes"
              ? "عروض سعر محذوفة"
              : tab === "letters"
                ? "خطابات محذوفة"
                : "مدفوعات محذوفة"}
        </div>

        {tab === "invoices" ? (
          invoices.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-gray-600">لا توجد فواتير محذوفة.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {invoices.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-brand-dark">
                      DT-{x.invoiceNumber} <span className="text-sm font-normal text-gray-600">— {x.client?.name}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500">
                      {fmtDeletedAt(x.deletedAt)} · {x.currency} {x.total}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void restore("invoices", x.id)}
                    disabled={busyId !== null}
                    className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden />
                    {busyId === x.id ? "جاري…" : "استعادة"}
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : tab === "quotes" ? (
          quotes.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-gray-600">لا توجد عروض سعر محذوفة.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {quotes.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-brand-dark">
                      DT-{x.quoteNumber} <span className="text-sm font-normal text-gray-600">— {x.client?.name}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500">
                      {fmtDeletedAt(x.deletedAt)} · {x.currency} {x.total}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void restore("quotes", x.id)}
                    disabled={busyId !== null}
                    className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden />
                    {busyId === x.id ? "جاري…" : "استعادة"}
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : tab === "letters" ? (
          letters.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-gray-600">لا توجد خطابات محذوفة.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {letters.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-brand-dark">
                      <span dir="ltr" className="font-mono">
                        {x.letterNumber}
                      </span>{" "}
                      <span className="text-sm font-normal text-gray-600">— {x.title}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500">{fmtDeletedAt(x.deletedAt)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void restore("letters", x.id)}
                    disabled={busyId !== null}
                    className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden />
                    {busyId === x.id ? "جاري…" : "استعادة"}
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : purchases.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-gray-600">لا توجد مدفوعات محذوفة.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {purchases.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-semibold text-brand-dark">DT-{x.purchaseNumber}</p>
                  <p className="mt-0.5 text-xs text-gray-500">
                    {fmtDeletedAt(x.deletedAt)} · {x.currency} {x.total} · {x.supplierName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void restore("purchases", x.id)}
                  disabled={busyId !== null}
                  className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden />
                  {busyId === x.id ? "جاري…" : "استعادة"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

