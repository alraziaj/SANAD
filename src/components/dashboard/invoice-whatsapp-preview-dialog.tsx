"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale } from "@/i18n/locale-context";

/** Strip everything except digits (wa.me links don't accept "+"). */
function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D+/g, "");
}

export function InvoiceWhatsAppPreviewDialog({
  open,
  clientName,
  clientPhone,
  phoneIsSaved,
  invoiceNumber,
  previewUrl,
  onCancel,
  onSend,
}: {
  open: boolean;
  clientName: string;
  /** Whatever is stored for the client (whatsapp → phone fallback). May be empty. */
  clientPhone: string;
  /** True only if the client record actually has a saved WhatsApp/phone number. */
  phoneIsSaved: boolean;
  invoiceNumber: string;
  previewUrl?: string;
  onCancel: () => void;
  onSend: (payload: { phone: string; message: string }) => void;
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";

  const t = isAr
    ? {
        dir: "rtl" as const,
        lang: "ar",
        title: "رسالة واتساب",
        phone: "رقم واتساب",
        phoneHint: "أدخل الرقم بصيغة دولية (مثال: 966538658447).",
        message: "الرسالة",
        cancel: "إلغاء",
        send: "إرسال عبر واتساب",
        phoneRequired: "رقم واتساب مطلوب لإرسال الفاتورة.",
        phoneInvalid: "الرجاء إدخال رقم صحيح (أرقام فقط، بدون رموز).",
        missingClientPhoneHint:
          "لا يوجد رقم واتساب محفوظ لهذا العميل. أضفه في سجل العميل أو أدخله يدوياً هنا.",
        savedHint: "هذا الرقم محفوظ في سجل العميل.",
      }
    : {
        dir: "ltr" as const,
        lang: "en",
        title: "WhatsApp Message",
        phone: "WhatsApp number",
        phoneHint: "Enter the number in international format (e.g. 966538658447).",
        message: "Message",
        cancel: "Cancel",
        send: "Send via WhatsApp",
        phoneRequired: "A WhatsApp number is required to send the invoice.",
        phoneInvalid: "Please enter a valid number (digits only, no symbols).",
        missingClientPhoneHint:
          "No WhatsApp number is saved for this customer. Add one to the customer record, or enter it manually here.",
        savedHint: "This number is saved in the customer record.",
      };

  const buildDefaultMessage = (who: string, num: string) => {
    const linkLineAr = previewUrl
      ? `\nيمكنكم معاينة الفاتورة وتنزيل نسخة PDF عبر الرابط التالي:\n${previewUrl}\n`
      : "";
    const linkLineEn = previewUrl
      ? `\nYou can preview the invoice and download a PDF copy at:\n${previewUrl}\n`
      : "";
    const ar = `السلام عليكم ${who}،\n\nنرفق لكم الفاتورة رقم ${num}. يُرجى الاطلاع عليها، ولا تترددوا في التواصل لأي استفسار.\n${linkLineAr}\nمع الشكر والتقدير`;
    const en = `Dear ${who},\n\nPlease find attached invoice number ${num}. Kindly review it, and do not hesitate to contact us for any inquiries.\n${linkLineEn}\nBest regards`;
    return `${ar}\n\n— — —\n\n${en}`;
  };

  const [phone, setPhone] = useState(clientPhone);
  const [message, setMessage] = useState(buildDefaultMessage(clientName, invoiceNumber));
  const [phoneTouched, setPhoneTouched] = useState(false);

  useEffect(() => {
    if (open) {
      setPhone(clientPhone);
      setMessage(buildDefaultMessage(clientName, invoiceNumber));
      setPhoneTouched(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, clientName, clientPhone, invoiceNumber, locale, previewUrl]);

  const digits = useMemo(() => normalizePhoneDigits(phone), [phone]);
  const phoneEmpty = digits.length === 0;
  const phoneInvalid = !phoneEmpty && digits.length < 7;
  const phoneError = phoneEmpty ? t.phoneRequired : phoneInvalid ? t.phoneInvalid : null;
  const canSend = !phoneError;

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[2147483647] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-whatsapp-preview-title"
      dir={t.dir}
      lang={t.lang}
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default bg-slate-900/55 backdrop-blur-[2px]"
        aria-label={t.cancel}
        onClick={onCancel}
      />
      <div
        className="relative z-10 w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h3
          id="invoice-whatsapp-preview-title"
          className="text-center text-lg font-semibold text-brand-dark"
        >
          {t.title}
        </h3>
        <div className="mt-4 space-y-3">
          <div>
            <label className="block text-xs font-medium text-gray-600">
              {t.phone}
              <span className="text-red-600"> *</span>
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              onBlur={() => setPhoneTouched(true)}
              aria-invalid={phoneTouched && phoneError ? true : undefined}
              className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm focus:outline-none ${
                phoneTouched && phoneError
                  ? "border-red-400 focus:border-red-500"
                  : "border-gray-300 focus:border-brand-light"
              }`}
              dir="ltr"
              placeholder="966538658447"
            />
            {phoneTouched && phoneError ? (
              <p className="mt-1 text-xs text-red-600">{phoneError}</p>
            ) : !phoneIsSaved ? (
              <p className="mt-1 text-xs text-amber-700">{t.missingClientPhoneHint}</p>
            ) : (
              <p className="mt-1 text-xs text-emerald-700">{t.savedHint}</p>
            )}
            <p className="mt-1 text-[11px] text-gray-500">{t.phoneHint}</p>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600">{t.message}</label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={8}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-light focus:outline-none"
            />
          </div>
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            onClick={onCancel}
          >
            {t.cancel}
          </button>
          <button
            type="button"
            disabled={!canSend}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            onClick={() => {
              setPhoneTouched(true);
              if (phoneError) return;
              onSend({ phone: digits, message });
            }}
          >
            {t.send}
          </button>
        </div>
      </div>
    </div>
  );
}
