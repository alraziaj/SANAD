"use client";

import { useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { InvoiceStatus } from "@/generated/prisma/enums";

export type PreviewInvoice = {
  id: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  currency: string;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  amountPaid: number;
  issueDate: string;
  dueDate: string;
  notes: string | null;
  fromCountry: string;
  fromCity: string;
  toCountry: string;
  toCity: string;
  client: {
    name: string;
    company: string | null;
    email: string | null;
    phone: string | null;
  };
  items: {
    id: string;
    description: string;
    quantity: number;
    unitPrice: number;
    total: number;
  }[];
  installments: { id: string; dueDate: string; amount: number }[];
  convertedFromQuote: { id: string; quoteNumber: string } | null;
};

function fmtMoney(n: number, cur: string) {
  return `${n.toFixed(2)} ${cur}`;
}

function fmtDate(iso: string, locale: string) {
  try {
    return new Intl.DateTimeFormat(locale === "ar" ? "ar-SA" : "en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function routeText(inv: PreviewInvoice): string {
  const from = [inv.fromCity, inv.fromCountry].filter(Boolean).join(", ");
  const to = [inv.toCity, inv.toCountry].filter(Boolean).join(", ");
  if (!from && !to) return "—";
  return `${from || "—"} ← ${to || "—"}`;
}

export function InvoicePreviewClient({ invoice }: { invoice: PreviewInvoice }) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const dir = isAr ? "rtl" : "ltr";
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const t = isAr
    ? {
        title: "معاينة الفاتورة",
        invoiceNumber: "رقم الفاتورة",
        status: "الحالة",
        client: "العميل",
        company: "الشركة",
        email: "البريد الإلكتروني",
        phone: "الهاتف",
        issueDate: "تاريخ الإصدار",
        dueDate: "تاريخ الاستحقاق",
        subtotal: "المجموع الفرعي",
        taxRate: "نسبة الضريبة",
        taxAmount: "مبلغ الضريبة",
        total: "الإجمالي",
        amountPaid: "المدفوع",
        balance: "المتبقي",
        route: "من ← إلى",
        items: "البنود",
        description: "الوصف",
        qty: "الكمية",
        unitPrice: "سعر الوحدة",
        lineTotal: "الإجمالي",
        installments: "الأقساط",
        notes: "ملاحظات",
        downloadPdf: "تحميل PDF",
        downloading: "جاري التحميل…",
        downloadFailed: "تعذر تنزيل الملف",
        statusLabels: {
          DRAFT: "مسودة",
          SENT: "مُرسلة",
          VIEWED: "تمت المشاهدة",
          PAID: "مدفوعة",
          PARTIALLY_PAID: "مدفوعة جزئياً",
          OVERDUE: "متأخرة",
          CANCELLED: "ملغاة",
        } as Record<InvoiceStatus, string>,
      }
    : {
        title: "Invoice Preview",
        invoiceNumber: "Invoice Number",
        status: "Status",
        client: "Client",
        company: "Company",
        email: "Email",
        phone: "Phone",
        issueDate: "Issue Date",
        dueDate: "Due Date",
        subtotal: "Subtotal",
        taxRate: "Tax Rate",
        taxAmount: "Tax Amount",
        total: "Total",
        amountPaid: "Paid",
        balance: "Balance",
        route: "From → To",
        items: "Items",
        description: "Description",
        qty: "Qty",
        unitPrice: "Unit Price",
        lineTotal: "Total",
        installments: "Installments",
        notes: "Notes",
        downloadPdf: "Download PDF",
        downloading: "Downloading…",
        downloadFailed: "Failed to download PDF",
        statusLabels: {
          DRAFT: "Draft",
          SENT: "Sent",
          VIEWED: "Viewed",
          PAID: "Paid",
          PARTIALLY_PAID: "Partially Paid",
          OVERDUE: "Overdue",
          CANCELLED: "Cancelled",
        } as Record<InvoiceStatus, string>,
      };

  async function handleDownload() {
    setDownloading(true);
    setError(null);
    try {
      const res = await fetch(`/api/invoices/${invoice.id}/pdf`, { credentials: "include" });
      if (!res.ok) throw new Error(t.downloadFailed);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${invoice.invoiceNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.downloadFailed);
    } finally {
      setDownloading(false);
    }
  }

  const balance = invoice.total - invoice.amountPaid;

  return (
    <div dir={dir} lang={locale} className="min-h-screen bg-gray-50">
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 md:px-8">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-brand-dark">{t.title}</h1>
        <p className="text-xs text-gray-500" dir="ltr" lang="en">
          {invoice.invoiceNumber}
        </p>
      </div>

      {error ? (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </div>
      ) : null}

      <article className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="min-w-0">
          <p className="text-xs text-gray-500">{t.invoiceNumber}</p>
          <p className="truncate text-base font-bold text-brand-dark" dir="ltr" lang="en">
            {invoice.invoiceNumber}
          </p>
          <p className="mt-1 truncate text-sm text-gray-800">
            {invoice.client.name}
            {invoice.client.company?.trim() ? (
              <span className="text-gray-500"> — {invoice.client.company}</span>
            ) : null}
          </p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <div className="rounded-xl bg-gray-50 px-3 py-2">
            <p className="text-[11px] text-gray-500">{t.issueDate}</p>
            <p className="font-semibold text-gray-900">{fmtDate(invoice.issueDate, locale)}</p>
          </div>
          <div className="rounded-xl bg-gray-50 px-3 py-2">
            <p className="text-[11px] text-gray-500">{t.dueDate}</p>
            <p className="font-semibold text-gray-900">{fmtDate(invoice.dueDate, locale)}</p>
          </div>
          <div className="rounded-xl bg-gray-50 px-3 py-2">
            <p className="text-[11px] text-gray-500">{t.total}</p>
            <p className="font-semibold tabular-nums text-gray-900" dir="ltr" lang="en">
              {fmtMoney(invoice.total, invoice.currency)}
            </p>
          </div>
          <div className="rounded-xl bg-gray-50 px-3 py-2">
            <p className="text-[11px] text-gray-500">{t.amountPaid}</p>
            <p className="font-semibold tabular-nums text-gray-900" dir="ltr" lang="en">
              {fmtMoney(invoice.amountPaid, invoice.currency)}
            </p>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-gray-200 bg-white px-3 py-2">
          <p className="text-[11px] text-gray-500">{t.route}</p>
          <p className="mt-0.5 text-xs leading-snug text-gray-800">{routeText(invoice)}</p>
        </div>
      </article>

      <article className="mt-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-brand-dark">{t.client}</h2>
        <div className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
          <div className="rounded-xl bg-gray-50 px-3 py-2">
            <p className="text-[11px] text-gray-500">{t.client}</p>
            <p className="font-semibold text-gray-900">{invoice.client.name}</p>
          </div>
          {invoice.client.company ? (
            <div className="rounded-xl bg-gray-50 px-3 py-2">
              <p className="text-[11px] text-gray-500">{t.company}</p>
              <p className="font-semibold text-gray-900">{invoice.client.company}</p>
            </div>
          ) : null}
          {invoice.client.email ? (
            <div className="rounded-xl bg-gray-50 px-3 py-2">
              <p className="text-[11px] text-gray-500">{t.email}</p>
              <p className="font-semibold text-gray-900" dir="ltr">
                {invoice.client.email}
              </p>
            </div>
          ) : null}
          {invoice.client.phone ? (
            <div className="rounded-xl bg-gray-50 px-3 py-2">
              <p className="text-[11px] text-gray-500">{t.phone}</p>
              <p className="font-semibold text-gray-900" dir="ltr">
                {invoice.client.phone}
              </p>
            </div>
          ) : null}
        </div>
      </article>

      <article className="mt-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-brand-dark">{t.items}</h2>
        {invoice.items.length === 0 ? (
          <p className="mt-2 text-xs text-gray-500">—</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[11px] text-gray-500">
                  <th className="px-2 py-1 text-start font-medium">{t.description}</th>
                  <th className="px-2 py-1 text-end font-medium">{t.qty}</th>
                  <th className="px-2 py-1 text-end font-medium">{t.unitPrice}</th>
                  <th className="px-2 py-1 text-end font-medium">{t.lineTotal}</th>
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((it) => (
                  <tr key={it.id} className="border-t border-gray-100">
                    <td className="px-2 py-2 text-gray-800">{it.description}</td>
                    <td className="px-2 py-2 text-end tabular-nums text-gray-800" dir="ltr">
                      {it.quantity}
                    </td>
                    <td className="px-2 py-2 text-end tabular-nums text-gray-800" dir="ltr">
                      {fmtMoney(it.unitPrice, invoice.currency)}
                    </td>
                    <td className="px-2 py-2 text-end tabular-nums text-gray-900" dir="ltr">
                      {fmtMoney(it.total, invoice.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <div className="rounded-xl bg-gray-50 px-3 py-2">
            <p className="text-[11px] text-gray-500">{t.subtotal}</p>
            <p className="font-semibold tabular-nums text-gray-900" dir="ltr">
              {fmtMoney(invoice.subtotal, invoice.currency)}
            </p>
          </div>
          <div className="rounded-xl bg-gray-50 px-3 py-2">
            <p className="text-[11px] text-gray-500">
              {t.taxRate} ({invoice.taxRate}%)
            </p>
            <p className="font-semibold tabular-nums text-gray-900" dir="ltr">
              {fmtMoney(invoice.taxAmount, invoice.currency)}
            </p>
          </div>
          <div className="rounded-xl bg-gray-50 px-3 py-2">
            <p className="text-[11px] text-gray-500">{t.total}</p>
            <p className="font-semibold tabular-nums text-gray-900" dir="ltr">
              {fmtMoney(invoice.total, invoice.currency)}
            </p>
          </div>
          <div className="rounded-xl bg-gray-50 px-3 py-2">
            <p className="text-[11px] text-gray-500">{t.balance}</p>
            <p className="font-semibold tabular-nums text-gray-900" dir="ltr">
              {fmtMoney(balance, invoice.currency)}
            </p>
          </div>
        </div>
      </article>

      {invoice.installments.length > 0 ? (
        <article className="mt-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-brand-dark">{t.installments}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {invoice.installments.map((ins) => (
              <li
                key={ins.id}
                className="flex items-center justify-between rounded-xl bg-gray-50 px-3 py-2"
              >
                <span className="text-gray-700">{fmtDate(ins.dueDate, locale)}</span>
                <span className="font-semibold tabular-nums text-gray-900" dir="ltr">
                  {fmtMoney(ins.amount, invoice.currency)}
                </span>
              </li>
            ))}
          </ul>
        </article>
      ) : null}

      {invoice.notes ? (
        <article className="mt-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-brand-dark">{t.notes}</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700">{invoice.notes}</p>
        </article>
      ) : null}

      <div className="mt-6 flex justify-center">
        <button
          type="button"
          onClick={() => void handleDownload()}
          disabled={downloading}
          className="inline-flex items-center gap-2 rounded-lg bg-brand-light px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-brand-accent disabled:opacity-50"
        >
          {downloading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <FileDown className="h-4 w-4" aria-hidden />
          )}
          {downloading ? t.downloading : t.downloadPdf}
        </button>
      </div>
      </div>
    </div>
  );
}
