"use client";

import { useState } from "react";
import { ReceiptWhatsAppPreviewDialog } from "@/components/dashboard/receipt-whatsapp-preview-dialog";

export default function ReceiptDialogPreviewPage() {
  const [open, setOpen] = useState(true);
  const [kind, setKind] = useState<"sender" | "receiver">("sender");

  return (
    <div className="min-h-screen bg-gray-100 p-8">
      <div className="mx-auto max-w-xl space-y-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-bold text-gray-900">Receipt WhatsApp dialog — preview</h1>
        <p className="text-sm text-gray-600">
          Public preview of the dialog used on the invoices page. No login required. Use the
          buttons below to reopen if you close it.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setKind("sender");
              setOpen(true);
            }}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Open: إرسال سند المرسل
          </button>
          <button
            type="button"
            onClick={() => {
              setKind("receiver");
              setOpen(true);
            }}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Open: إرسال سند المستلم
          </button>
        </div>
      </div>

      <ReceiptWhatsAppPreviewDialog
        open={open}
        titleAr={kind === "sender" ? "إرسال سند المرسل" : "إرسال سند المستلم"}
        titleEn={kind === "sender" ? "Send Sender Receipt" : "Send Receiver Receipt"}
        personName="محمد أحمد"
        personPhone="966538658447"
        phoneIsSaved
        invoiceNumber="INV-000123"
        previewUrl="/api/public/invoices/demo/receipts/pdf?kind=sender"
        onCancel={() => setOpen(false)}
        onSend={({ phone, message }) => {
          // eslint-disable-next-line no-alert
          alert(`(preview) would send to ${phone}\n\n${message.slice(0, 120)}…`);
          setOpen(false);
        }}
      />
    </div>
  );
}
