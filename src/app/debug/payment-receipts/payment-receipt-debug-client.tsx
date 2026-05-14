"use client";

import { useEffect, useRef, useState } from "react";
import { PaymentReceiptDialog } from "@/components/dashboard/payment-receipt-dialog";

const INVOICE_ID = "debug-invoice-001";

type MockReceipt = {
  id: string;
  receiptNumber: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  paymentDate: string;
  transactionRef: string | null;
  notes: string | null;
  // Snapshot of invoice/client context at creation time so the PDF reflects
  // what the user had set when the receipt was made — not what they typed later.
  snapshot: {
    invoiceNumber: string;
    total: number;
    amountPaidAtCreation: number;
    clientName: string;
  };
};

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

export function PaymentReceiptDebugClient() {
  const [total, setTotal] = useState(1000);
  const [amountPaid, setAmountPaid] = useState(0);
  const [currency, setCurrency] = useState("USD");
  const [clientName, setClientName] = useState("عميل تجريبي");
  const [invoiceNumber, setInvoiceNumber] = useState("INV-DEBUG-0001");
  const [showDialog, setShowDialog] = useState(false);
  const [receiptsView, setReceiptsView] = useState<MockReceipt[]>([]);

  // Refs so the fetch patch always reads latest state without re-installing.
  const totalRef = useRef(total);
  const amountPaidRef = useRef(amountPaid);
  const currencyRef = useRef(currency);
  const clientNameRef = useRef(clientName);
  const invoiceNumberRef = useRef(invoiceNumber);
  const mockReceiptsRef = useRef<MockReceipt[]>([]);
  const counterRef = useRef(1);

  totalRef.current = total;
  amountPaidRef.current = amountPaid;
  currencyRef.current = currency;
  clientNameRef.current = clientName;
  invoiceNumberRef.current = invoiceNumber;

  function resetMockState() {
    mockReceiptsRef.current = [];
    counterRef.current = 1;
    setReceiptsView([]);
    setAmountPaid(0);
  }

  function seedDummyReceipts() {
    const baseTotal = total > 0 ? total : 1000;
    if (total <= 0) setTotal(baseTotal);

    const a1 = Math.round(baseTotal * 0.40 * 100) / 100;
    const a2 = Math.round(baseTotal * 0.35 * 100) / 100;
    const a3 = Math.round((baseTotal - a1 - a2) * 100) / 100;

    const snapshot = {
      invoiceNumber: invoiceNumberRef.current,
      total: baseTotal,
      amountPaidAtCreation: 0,
      clientName: clientNameRef.current,
    };

    mockReceiptsRef.current = [];
    counterRef.current = 1;

    const seeds: MockReceipt[] = [
      {
        id: `mock-${counterRef.current}`,
        receiptNumber: `RCP-DEBUG-${String(counterRef.current++).padStart(4, "0")}`,
        amount: a1,
        currency: currencyRef.current,
        paymentMethod: "BANK_TRANSFER",
        paymentDate: "2026-05-01",
        transactionRef: null,
        notes: null,
        snapshot,
      },
      {
        id: `mock-${counterRef.current}`,
        receiptNumber: `RCP-DEBUG-${String(counterRef.current++).padStart(4, "0")}`,
        amount: a2,
        currency: currencyRef.current,
        paymentMethod: "CASH",
        paymentDate: "2026-05-08",
        transactionRef: null,
        notes: null,
        snapshot,
      },
      {
        id: `mock-${counterRef.current}`,
        receiptNumber: `RCP-DEBUG-${String(counterRef.current++).padStart(4, "0")}`,
        amount: a3,
        currency: currencyRef.current,
        paymentMethod: "CHECK",
        paymentDate: "2026-05-13",
        transactionRef: null,
        notes: null,
        snapshot,
      },
    ];

    mockReceiptsRef.current = seeds;
    setReceiptsView(seeds);
    setAmountPaid(a1 + a2 + a3);
  }

  // Install the fetch patch ONCE when the dialog opens; tear down on close.
  useEffect(() => {
    if (!showDialog) return;
    const original = window.fetch.bind(window);
    const baseUrl = `/api/invoices/${INVOICE_ID}/receipts`;

    window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlOf(input);
      const method = (init?.method ?? "GET").toUpperCase();

      // GET receipts for this debug invoice
      if (url === baseUrl && method === "GET") {
        return new Response(
          JSON.stringify({ success: true, data: mockReceiptsRef.current }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      // POST: create receipt(s)
      if (url === baseUrl && method === "POST") {
        let body: unknown = {};
        try {
          body = JSON.parse((init?.body as string) ?? "{}");
        } catch { /* ignore */ }

        type Item = {
          amount: number;
          paymentMethod: string;
          transactionRef?: string;
          paymentDate: string;
          notes?: string;
        };
        const items: Item[] = Array.isArray((body as { items?: unknown[] }).items)
          ? ((body as { items: Item[] }).items)
          : [body as Item];

        const totalNew = items.reduce((s, it) => s + (Number(it.amount) || 0), 0);
        const receiptedSum = mockReceiptsRef.current.reduce((s, r) => s + r.amount, 0);
        const cap = Math.max(0, totalRef.current - receiptedSum);
        if (totalNew > cap + 1e-4) {
          return new Response(
            JSON.stringify({ success: false, error: "Total split exceeds remaining balance" }),
            { status: 400, headers: { "content-type": "application/json" } },
          );
        }

        const snapshot = {
          invoiceNumber: invoiceNumberRef.current,
          total: totalRef.current,
          amountPaidAtCreation: amountPaidRef.current,
          clientName: clientNameRef.current,
        };
        const created: MockReceipt[] = items.map((it) => {
          const n = counterRef.current++;
          return {
            id: `mock-${n}`,
            receiptNumber: `RCP-DEBUG-${String(n).padStart(4, "0")}`,
            amount: Number(it.amount),
            currency: currencyRef.current,
            paymentMethod: it.paymentMethod,
            paymentDate: it.paymentDate,
            transactionRef: it.transactionRef?.trim() || null,
            notes: it.notes?.trim() || null,
            snapshot,
          };
        });

        mockReceiptsRef.current = [...mockReceiptsRef.current, ...created];
        setReceiptsView(mockReceiptsRef.current);
        setAmountPaid((prev) => Math.min(totalRef.current, prev + totalNew));

        return new Response(
          JSON.stringify({ success: true, data: created }),
          { status: 201, headers: { "content-type": "application/json" } },
        );
      }

      function receiptToPayload(r: MockReceipt) {
        return {
          receiptLabel: r.receiptNumber,
          paymentDate: r.paymentDate,
          amount: r.amount,
          currency: r.currency,
          paymentMethod: r.paymentMethod,
          transactionRef: r.transactionRef,
          notes: r.notes,
          invoice: {
            invoiceNumber: r.snapshot.invoiceNumber,
            issueDate: new Date().toISOString().slice(0, 10),
            total: r.snapshot.total,
            amountPaid: r.snapshot.amountPaidAtCreation,
          },
          client: { name: r.snapshot.clientName },
        };
      }

      // Single-receipt PDF
      const pdfMatch = url.match(/^\/api\/payment-receipts\/([^/]+)\/pdf$/);
      if (pdfMatch) {
        const r = mockReceiptsRef.current.find((x) => x.id === pdfMatch[1]);
        if (!r) return new Response("Not found", { status: 404 });
        return original("/api/public/payment-receipts/preview/pdf", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(receiptToPayload(r)),
        });
      }

      // Combined multi-page PDF for the invoice
      if (url === `/api/invoices/${INVOICE_ID}/receipts/pdf` && method === "GET") {
        if (mockReceiptsRef.current.length === 0) {
          return new Response("No receipts", { status: 404 });
        }
        return original("/api/public/payment-receipts/preview/pdf/combined", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: mockReceiptsRef.current.map(receiptToPayload) }),
        });
      }

      return original(input, init);
    }) as typeof fetch;

    return () => {
      window.fetch = original;
    };
  }, [showDialog]);

  const remaining = Math.max(0, total - amountPaid);

  return (
    <div className="min-h-screen bg-gray-50 p-6" dir="rtl">
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <h1 className="text-xl font-bold text-brand-dark">سندوكس سندات القبض (التجزيء)</h1>
          <p className="mt-1 text-sm text-gray-600">
            صفحة تصحيح فقط — بلا قاعدة بيانات وبلا تسجيل دخول. كل طلبات الـ API
            (<code className="rounded bg-gray-100 px-1.5 py-0.5">/api/invoices/.../receipts</code>{" "}
            و <code className="rounded bg-gray-100 px-1.5 py-0.5">/api/payment-receipts/.../pdf</code>)
            تُحاكى داخل المتصفح أثناء فتح الحوار. الـ PDF يُرسم فعليًا عبر القالب
            الإنتاجي.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">إجمالي الفاتورة</label>
              <input
                type="number"
                min={0}
                step="any"
                value={total}
                onChange={(e) => setTotal(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
                dir="ltr"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">المدفوع (قبل الفتح)</label>
              <input
                type="number"
                min={0}
                step="any"
                value={amountPaid}
                onChange={(e) => setAmountPaid(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
                dir="ltr"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">العملة</label>
              <input
                type="text"
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase().slice(0, 4))}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
                dir="ltr"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">رقم الفاتورة</label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
                dir="ltr"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm font-medium text-gray-700">اسم العميل</label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
              />
            </div>
          </div>

          <div className="mt-4 grid gap-2 rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700 sm:grid-cols-3">
            <div>
              <span className="font-semibold">الإجمالي:</span>{" "}
              <code className="rounded bg-white px-1.5 py-0.5">{total} {currency}</code>
            </div>
            <div>
              <span className="font-semibold">المدفوع:</span>{" "}
              <code className="rounded bg-white px-1.5 py-0.5">{amountPaid} {currency}</code>
            </div>
            <div>
              <span className="font-semibold">المتبقي:</span>{" "}
              <code className="rounded bg-white px-1.5 py-0.5">{remaining} {currency}</code>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDialog(true)}
              className="rounded-lg bg-brand-dark px-4 py-2 text-sm font-medium text-white hover:bg-brand-accent"
            >
              فتح حوار سند القبض
            </button>
            <button
              type="button"
              onClick={seedDummyReceipts}
              className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-100"
              title="ينشئ 3 دفعات تجريبية بطرق دفع وتواريخ وملاحظات مختلفة"
            >
              إنشاء 3 دفعات تجريبية
            </button>
            <button
              type="button"
              onClick={resetMockState}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              إعادة تعيين
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="border-b border-gray-100 px-5 py-3">
            <h2 className="text-sm font-bold text-gray-900">
              السندات المنشأة في هذه الجلسة ({receiptsView.length})
            </h2>
          </div>
          {receiptsView.length === 0 ? (
            <p className="px-5 py-6 text-center text-sm text-gray-500">
              لم تُنشأ أي سندات بعد — افتح الحوار ثم احفظ دفعة (أو جزّئها).
            </p>
          ) : (
            <div className="max-h-[40vh] overflow-y-auto">
              <table className="min-w-full text-sm">
                <thead className="sticky top-0 bg-gray-50 text-right text-xs text-gray-500">
                  <tr>
                    <th className="px-4 py-2 font-semibold">الرقم</th>
                    <th className="px-4 py-2 font-semibold">المبلغ</th>
                    <th className="px-4 py-2 font-semibold">الطريقة</th>
                    <th className="px-4 py-2 font-semibold">التاريخ</th>
                    <th className="px-4 py-2 font-semibold">المرجع</th>
                    <th className="px-4 py-2 font-semibold">ملاحظات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {receiptsView.map((r) => (
                    <tr key={r.id} className="text-right">
                      <td className="px-4 py-2 font-medium text-gray-900">{r.receiptNumber}</td>
                      <td className="px-4 py-2 text-brand-dark">{r.amount} {r.currency}</td>
                      <td className="px-4 py-2 text-gray-700">{r.paymentMethod}</td>
                      <td className="px-4 py-2 text-gray-600" dir="ltr">{r.paymentDate}</td>
                      <td className="px-4 py-2 text-gray-500" dir="ltr">{r.transactionRef ?? "—"}</td>
                      <td className="px-4 py-2 text-gray-500">{r.notes ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
          ⚠️ صفحة تصحيح فقط — لا اتصال بقاعدة البيانات. مسار:{" "}
          <code className="rounded bg-white px-1.5 py-0.5">/debug/payment-receipts</code>
        </div>
      </div>

      {showDialog ? (
        <PaymentReceiptDialog
          invoice={{
            id: INVOICE_ID,
            invoiceNumber,
            total,
            amountPaid,
            currency,
            client: { name: clientName },
          }}
          onClose={() => setShowDialog(false)}
          onPaymentSaved={(p) => setAmountPaid(p)}
        />
      ) : null}
    </div>
  );
}
