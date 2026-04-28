"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale } from "@/i18n/locale-context";

function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D+/g, "");
}

export function ReceiptWhatsAppPreviewDialog({
  open,
  titleAr,
  titleEn,
  personName,
  personPhone,
  phoneIsSaved,
  invoiceNumber,
  previewUrl,
  onCancel,
  onSend,
}: {
  open: boolean;
  titleAr: string;
  titleEn: string;
  personName: string;
  personPhone: string;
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
        title: titleAr,
        phone: "رقم واتساب",
        phoneHint: "أدخل الرقم بصيغة دولية (مثال: 966538658447).",
        message: "الرسالة",
        cancel: "إلغاء",
        close: "إغلاق",
        downloadPdf: "تنزيل PDF",
        send: "إرسال عبر واتساب",
        copy: "نسخ الرسالة",
        copied: "تم نسخ الرسالة",
        phoneRequired: "رقم واتساب مطلوب للإرسال.",
        phoneInvalid: "الرجاء إدخال رقم صحيح (أرقام فقط، بدون رموز).",
        missingPhoneHint: "لا يوجد رقم محفوظ. أدخله يدويًا هنا.",
        savedHint: "هذا الرقم محفوظ.",
      }
    : {
        dir: "ltr" as const,
        lang: "en",
        title: titleEn,
        phone: "WhatsApp number",
        phoneHint: "Enter the number in international format (e.g. 966538658447).",
        message: "Message",
        cancel: "Cancel",
        close: "Close",
        downloadPdf: "Download PDF",
        send: "Send via WhatsApp",
        copy: "Copy message",
        copied: "Message copied",
        phoneRequired: "A WhatsApp number is required to send.",
        phoneInvalid: "Please enter a valid number (digits only, no symbols).",
        missingPhoneHint: "No number is saved. Enter it manually here.",
        savedHint: "This number is saved.",
      };

  const buildDefaultMessage = (who: string, invNum: string) => {
    const linkLineAr = previewUrl ? `\nرابط المستند:\n${previewUrl}\n` : "";
    const linkLineEn = previewUrl ? `\nDocument link:\n${previewUrl}\n` : "";
    const ar = `السلام عليكم ${who}،\n\nنرسل إليكم ${titleAr} للفاتورة رقم ${invNum}.\n${linkLineAr}\nمع الشكر والتقدير`;
    const en = `Dear ${who},\n\nPlease find ${titleEn} for invoice ${invNum}.\n${linkLineEn}\nBest regards`;
    return `${ar}\n\n— — —\n\n${en}`;
  };

  const [phone, setPhone] = useState(personPhone);
  const [message, setMessage] = useState(buildDefaultMessage(personName, invoiceNumber));
  const [phoneTouched, setPhoneTouched] = useState(false);

  useEffect(() => {
    if (open) {
      setPhone(personPhone);
      setMessage(buildDefaultMessage(personName, invoiceNumber));
      setPhoneTouched(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, personName, personPhone, invoiceNumber, locale, previewUrl, titleAr, titleEn]);

  const digits = useMemo(() => normalizePhoneDigits(phone), [phone]);
  const phoneEmpty = digits.length === 0;
  const phoneInvalid = !phoneEmpty && digits.length < 7;
  const phoneError = phoneEmpty ? t.phoneRequired : phoneInvalid ? t.phoneInvalid : null;

  async function copyMessageToClipboard(text: string) {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const el = document.createElement("textarea");
        el.value = text;
        el.style.position = "fixed";
        el.style.left = "-9999px";
        el.style.top = "0";
        document.body.appendChild(el);
        el.focus();
        el.select();
        document.execCommand("copy");
        el.remove();
      }
      // lightweight feedback (avoid bringing toast dependency into this dialog)
      // eslint-disable-next-line no-alert
      alert(t.copied);
    } catch {
      // eslint-disable-next-line no-alert
      alert(isAr ? "تعذر النسخ" : "Copy failed");
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[2147483647] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-whatsapp-preview-title"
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
        <button
          type="button"
          onClick={onCancel}
          aria-label={t.close}
          className="absolute left-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand-light"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
        <h3 id="receipt-whatsapp-preview-title" className="text-center text-lg font-semibold text-brand-dark">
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
              <p className="mt-1 text-xs text-amber-700">{t.missingPhoneHint}</p>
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
        <div className="mt-6 flex flex-nowrap items-center justify-end gap-2">
          {previewUrl ? (
            <a
              href={previewUrl}
              download={`${invoiceNumber}-${isAr ? "سند" : "receipt"}.pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-gray-300 bg-white px-2.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 sm:gap-1.5 sm:px-4 sm:text-sm"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="hidden sm:inline-block"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              {t.downloadPdf}
            </a>
          ) : null}
          <button
            type="button"
            className="whitespace-nowrap rounded-lg border border-gray-300 bg-white px-2.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 sm:px-4 sm:text-sm"
            onClick={() => void copyMessageToClipboard(message)}
          >
            {t.copy}
          </button>
          <button
            type="button"
            disabled={Boolean(phoneError)}
            className="whitespace-nowrap rounded-lg bg-emerald-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 sm:px-4 sm:text-sm"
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

