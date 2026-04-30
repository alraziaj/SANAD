"use client";

import { useMemo, useState } from "react";

type Currency = "SAR" | "BHD" | "USD";

const CURRENCIES: { value: Currency; label: string }[] = [
  { value: "SAR", label: "SAR (Saudi layout)" },
  { value: "BHD", label: "BHD (Bahrain layout)" },
  { value: "USD", label: "USD (Default layout)" },
];

export default function PaymentReceiptPreviewPage() {
  const [currency, setCurrency] = useState<Currency>("SAR");
  const [reloadKey, setReloadKey] = useState(0);

  const pdfUrl = useMemo(
    () => `/api/public/payment-receipts/preview/pdf?currency=${currency}&v=${reloadKey}`,
    [currency, reloadKey],
  );

  return (
    <div className="min-h-screen bg-gray-100 p-4 sm:p-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-4">
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <h1 className="text-lg font-bold text-gray-900">
            Payment Receipt PDF — preview
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            Live preview of the receipt voucher PDF (sample data). No login required.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {CURRENCIES.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setCurrency(c.value)}
                className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                  currency === c.value
                    ? "bg-emerald-600 text-white hover:bg-emerald-700"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                }`}
              >
                {c.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="ml-auto rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              Reload PDF
            </button>
            <a
              href={pdfUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              Open in new tab
            </a>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <iframe
            key={pdfUrl}
            src={pdfUrl}
            title="Payment Receipt Preview"
            className="block h-[85vh] w-full"
          />
        </div>
      </div>
    </div>
  );
}
