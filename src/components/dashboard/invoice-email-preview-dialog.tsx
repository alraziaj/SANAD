"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/locale-context";

export function InvoiceEmailPreviewDialog({
  open,
  clientName,
  clientEmail,
  invoiceNumber,
  previewUrl,
  sending = false,
  onCancel,
  onSend,
}: {
  open: boolean;
  clientName: string;
  clientEmail: string;
  invoiceNumber: string;
  previewUrl?: string;
  sending?: boolean;
  onCancel: () => void;
  onSend: (payload: { name: string; email: string; subject: string; message: string }) => void;
}) {
  const { locale } = useLocale();
  const isAr = locale === "ar";

  const t = isAr
    ? {
        dir: "rtl" as const,
        lang: "ar",
        title: "رسالة البريد الإلكتروني",
        name: "الاسم",
        email: "البريد الإلكتروني",
        subject: "الموضوع",
        message: "الرسالة",
        cancel: "إلغاء",
        send: "إرسال",
        subjectPrefix: "فاتورة",
        emailRequired: "البريد الإلكتروني مطلوب لإرسال الفاتورة.",
        emailInvalid: "الرجاء إدخال بريد إلكتروني صحيح.",
        missingClientEmailHint: "لا يوجد بريد إلكتروني محفوظ لهذا العميل. أضفه في سجل العميل أو أدخله يدوياً هنا.",
      }
    : {
        dir: "ltr" as const,
        lang: "en",
        title: "Email Message",
        name: "Name",
        email: "Email",
        subject: "Subject",
        message: "Message",
        cancel: "Cancel",
        send: "Send",
        subjectPrefix: "Invoice",
        emailRequired: "An email address is required to send the invoice.",
        emailInvalid: "Please enter a valid email address.",
        missingClientEmailHint: "No email is saved for this customer. Add one to the customer record, or enter it manually here.",
      };

  const buildDefaultMessage = (who: string, num: string) => {
    const linkLineAr = previewUrl ? `\nيمكنكم معاينة الفاتورة وتنزيل نسخة PDF عبر الرابط التالي:\n${previewUrl}\n` : "";
    const linkLineEn = previewUrl ? `\nYou can preview the invoice and download a PDF copy at:\n${previewUrl}\n` : "";
    const ar = `السلام عليكم ${who}،\n\nنرفق لكم الفاتورة رقم ${num}. يُرجى الاطلاع عليها، ولا تترددوا في التواصل لأي استفسار.\n${linkLineAr}\nمع الشكر والتقدير`;
    const en = `Dear ${who},\n\nPlease find attached invoice number ${num}. Kindly review it, and do not hesitate to contact us for any inquiries.\n${linkLineEn}\nBest regards`;
    return `${ar}\n\n— — —\n\n${en}`;
  };

  const buildDefaultSubject = (num: string) => `فاتورة ${num} / Invoice ${num}`;

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const [name, setName] = useState(clientName);
  const [email, setEmail] = useState(clientEmail);
  const [subject, setSubject] = useState(buildDefaultSubject(invoiceNumber));
  const [message, setMessage] = useState(buildDefaultMessage(clientName, invoiceNumber));
  const [emailTouched, setEmailTouched] = useState(false);

  const trimmedEmail = email.trim();
  const emailEmpty = trimmedEmail.length === 0;
  const emailInvalid = !emailEmpty && !EMAIL_RE.test(trimmedEmail);
  const emailError = emailEmpty ? t.emailRequired : emailInvalid ? t.emailInvalid : null;
  const clientHasNoSavedEmail = clientEmail.trim().length === 0;
  const canSend = !emailError && !sending;

  useEffect(() => {
    if (open) {
      setName(clientName);
      setEmail(clientEmail);
      setSubject(buildDefaultSubject(invoiceNumber));
      setMessage(buildDefaultMessage(clientName, invoiceNumber));
      setEmailTouched(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, clientName, clientEmail, invoiceNumber, locale, previewUrl]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[2147483647] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-email-preview-title"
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
        <h3 id="invoice-email-preview-title" className="text-center text-lg font-semibold text-brand-dark">
          {t.title}
        </h3>
        <div className="mt-4 space-y-3">
          <div>
            <label className="block text-xs font-medium text-gray-600">{t.name}</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-light focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600">
              {t.email}
              <span className="text-red-600"> *</span>
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => setEmailTouched(true)}
              aria-invalid={emailTouched && emailError ? true : undefined}
              className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm focus:outline-none ${
                emailTouched && emailError
                  ? "border-red-400 focus:border-red-500"
                  : "border-gray-300 focus:border-brand-light"
              }`}
              dir="ltr"
            />
            {emailTouched && emailError ? (
              <p className="mt-1 text-xs text-red-600">{emailError}</p>
            ) : clientHasNoSavedEmail ? (
              <p className="mt-1 text-xs text-amber-700">{t.missingClientEmailHint}</p>
            ) : null}
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600">{t.subject}</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              dir="auto"
              style={{ unicodeBidi: "plaintext" }}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-light focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600">{t.message}</label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={10}
              dir="auto"
              style={{ unicodeBidi: "plaintext" }}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm leading-relaxed focus:border-brand-light focus:outline-none"
            />
          </div>
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            disabled={sending}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            onClick={onCancel}
          >
            {t.cancel}
          </button>
          <button
            type="button"
            disabled={!canSend}
            className="rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:cursor-not-allowed disabled:opacity-50"
            onClick={() => {
              setEmailTouched(true);
              if (emailError) return;
              onSend({ name, email: trimmedEmail, subject, message });
            }}
          >
            {sending ? (isAr ? "جاري الإرسال…" : "Sending…") : t.send}
          </button>
        </div>
      </div>
    </div>
  );
}
