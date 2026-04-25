"use client";

import { useState, useEffect } from "react";
import type { Client, Invoice, InvoiceItem, InvoiceInstallment } from "@/generated/prisma/browser";
import { InvoiceStatus } from "@/generated/prisma/enums";
import { Loader2, Mail, MessageCircle, X } from "lucide-react";
import { toast } from "sonner";

export type BulkInvoiceRow = Invoice & {
  client: Client;
  items: InvoiceItem[];
  installments: InvoiceInstallment[];
};

function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D+/g, "");
}

function buildEmailSubject(clientName: string) {
  return `كشف فواتير — ${clientName} / Invoice Statement — ${clientName}`;
}

function buildEmailMessage(clientName: string, numbers: string[]) {
  const list = numbers.map((n) => `• ${n}`).join("\n");
  const ar = `السلام عليكم ${clientName}،\n\nنرسل إليكم كشف الفواتير المرفق:\n${list}\n\nيُرجى الاطلاع وعدم التردد في التواصل لأي استفسار.\n\nمع الشكر والتقدير`;
  const en = `Dear ${clientName},\n\nPlease find attached the invoice statement:\n${list}\n\nKindly review and do not hesitate to contact us.\n\nBest regards`;
  return `${ar}\n\n— — —\n\n${en}`;
}

function buildWhatsAppMessage(clientName: string, numbers: string[]) {
  const list = numbers.map((n) => `• ${n}`).join("\n");
  const ar = `السلام عليكم ${clientName}،\n\nإليكم كشف الفواتير:\n${list}\n\nلأي استفسار يُرجى التواصل معنا.\n\nمع الشكر والتقدير`;
  const en = `Dear ${clientName},\n\nYour invoice statement:\n${list}\n\nPlease contact us for any inquiries.\n\nBest regards`;
  return `${ar}\n\n— — —\n\n${en}`;
}

export function InvoiceBulkDialog({
  open,
  mode,
  invoices,
  onClose,
}: {
  open: boolean;
  mode: "email" | "whatsapp";
  invoices: BulkInvoiceRow[];
  onClose: () => void;
}) {
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const clientName = invoices[0]?.client?.name ?? "";
  const numbers = invoices.map((inv) => inv.invoiceNumber);
  const savedEmail = invoices[0]?.client?.email?.trim() ?? "";
  const savedPhone =
    ((invoices[0]?.client as Client & { whatsapp?: string | null })?.whatsapp?.trim() ||
      invoices[0]?.client?.phone?.trim() ||
      "");

  const [emailTo, setEmailTo] = useState(savedEmail);
  const [emailName, setEmailName] = useState(clientName);
  const [emailSubject, setEmailSubject] = useState(buildEmailSubject(clientName));
  const [emailMessage, setEmailMessage] = useState(buildEmailMessage(clientName, numbers));
  const [emailTouched, setEmailTouched] = useState(false);
  const [waPhone, setWaPhone] = useState(savedPhone);
  const [waMessage, setWaMessage] = useState(buildWhatsAppMessage(clientName, numbers));
  const [waPhoneTouched, setWaPhoneTouched] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) {
      const name = invoices[0]?.client?.name ?? "";
      const nums = invoices.map((inv) => inv.invoiceNumber);
      setEmailTo(invoices[0]?.client?.email?.trim() ?? "");
      setEmailName(name);
      setEmailSubject(buildEmailSubject(name));
      setEmailMessage(buildEmailMessage(name, nums));
      setWaPhone(
        (invoices[0]?.client as Client & { whatsapp?: string | null })?.whatsapp?.trim() ||
          invoices[0]?.client?.phone?.trim() ||
          "",
      );
      setWaMessage(buildWhatsAppMessage(name, nums));
      setEmailTouched(false);
      setWaPhoneTouched(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function handleSendEmail() {
    setEmailTouched(true);
    const trimmed = emailTo.trim();
    if (!trimmed || !EMAIL_RE.test(trimmed)) return;
    setLoading(true);
    try {
      const res = await fetch("/api/invoices/bulk-send-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          invoiceIds: invoices.map((inv) => inv.id),
          to: trimmed,
          name: emailName.trim(),
          subject: emailSubject.trim(),
          message: emailMessage.trim(),
        }),
      });
      const j = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !j.success) { toast.error(j.error ?? "تعذر إرسال البريد"); return; }
      toast.success("تم إرسال كشف الفواتير");
      onClose();
    } catch { toast.error("تعذر إرسال البريد"); }
    finally { setLoading(false); }
  }

  function handleSendWhatsApp() {
    setWaPhoneTouched(true);
    const digits = normalizePhoneDigits(waPhone);
    if (digits.length < 7) return;
    window.open(`https://wa.me/${digits}?text=${encodeURIComponent(waMessage)}`, "_blank", "noopener,noreferrer");
    onClose();
  }

  if (!open) return null;

  const emailTrimmed = emailTo.trim();
  const emailError = !emailTrimmed ? "البريد الإلكتروني مطلوب" : !EMAIL_RE.test(emailTrimmed) ? "بريد غير صحيح" : null;
  const waDigits = normalizePhoneDigits(waPhone);
  const waError = !waDigits.length ? "الرقم مطلوب" : waDigits.length < 7 ? "رقم غير صحيح" : null;

  return (
    <div className="fixed inset-0 z-[2147483647] flex items-center justify-center p-4" role="dialog" aria-modal="true" dir="rtl" lang="ar">
      <button type="button" className="absolute inset-0 cursor-default bg-slate-900/55 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative z-10 flex w-full max-w-lg flex-col rounded-2xl border border-gray-200 bg-white shadow-xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <h3 className="text-lg font-semibold text-brand-dark">
            {mode === "email" ? "إرسال بريد إلكتروني" : "إرسال عبر واتساب"}
          </h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4" style={{ maxHeight: "70vh" }}>
          {mode === "email" ? (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-600">الاسم</label>
                <input type="text" value={emailName} onChange={(e) => setEmailName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-light focus:outline-none" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600">البريد الإلكتروني <span className="text-red-600">*</span></label>
                <input type="email" value={emailTo} onChange={(e) => setEmailTo(e.target.value)} onBlur={() => setEmailTouched(true)} dir="ltr"
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm focus:outline-none ${emailTouched && emailError ? "border-red-400" : "border-gray-300 focus:border-brand-light"}`} />
                {emailTouched && emailError && <p className="mt-1 text-xs text-red-600">{emailError}</p>}
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600">الموضوع</label>
                <input type="text" value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} dir="auto" style={{ unicodeBidi: "plaintext" }}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-light focus:outline-none" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600">الرسالة</label>
                <textarea value={emailMessage} onChange={(e) => setEmailMessage(e.target.value)} rows={9} dir="auto" style={{ unicodeBidi: "plaintext" }}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm leading-relaxed focus:border-brand-light focus:outline-none" />
              </div>
              <p className="text-xs text-gray-500">سيتم إرفاق ملف PDF المجمّع تلقائياً.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-600">رقم واتساب <span className="text-red-600">*</span></label>
                <input type="tel" value={waPhone} onChange={(e) => setWaPhone(e.target.value)} onBlur={() => setWaPhoneTouched(true)} dir="ltr" placeholder="966538658447"
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm focus:outline-none ${waPhoneTouched && waError ? "border-red-400" : "border-gray-300 focus:border-brand-light"}`} />
                {waPhoneTouched && waError && <p className="mt-1 text-xs text-red-600">{waError}</p>}
                <p className="mt-1 text-[11px] text-gray-500">أدخل الرقم بصيغة دولية (مثال: 966538658447)</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600">الرسالة</label>
                <textarea value={waMessage} onChange={(e) => setWaMessage(e.target.value)} rows={10}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-light focus:outline-none" />
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-gray-100 px-6 py-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={loading}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
            إلغاء
          </button>
          {mode === "email" ? (
            <button type="button" disabled={loading} onClick={handleSendEmail}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-50">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
              {loading ? "جاري الإرسال…" : "إرسال"}
            </button>
          ) : (
            <button type="button" onClick={handleSendWhatsApp}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
              <MessageCircle className="h-4 w-4" />
              فتح واتساب
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
