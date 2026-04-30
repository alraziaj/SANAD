"use client";

import { useEffect, useState } from "react";
import { FileDown, Loader2, Mail, MessageCircle, X } from "lucide-react";
import { toast } from "sonner";

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function thirtyDaysAgoStr() {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return d.toISOString().slice(0, 10);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D+/g, "");
}

function buildEmailSubject(clientName: string) {
  return `كشف حساب — ${clientName} / Account Statement — ${clientName}`;
}

function buildEmailMessage(clientName: string, numbers: (string | number | null)[]) {
  const list = numbers.map((n) => `• ${n ?? ""}`).join("\n");
  const ar = `السلام عليكم ${clientName}،\n\nنرسل إليكم كشف الحساب المرفق:\n${list}\n\nيُرجى الاطلاع وعدم التردد في التواصل لأي استفسار.\n\nمع الشكر والتقدير`;
  const en = `Dear ${clientName},\n\nPlease find attached the account statement:\n${list}\n\nKindly review and do not hesitate to contact us.\n\nBest regards`;
  return `${ar}\n\n— — —\n\n${en}`;
}

function buildWhatsAppMessage(clientName: string, numbers: (string | number | null)[]) {
  const list = numbers.map((n) => `• ${n ?? ""}`).join("\n");
  const ar = `السلام عليكم ${clientName}،\n\nإليكم كشف الحساب:\n${list}\n\nلأي استفسار يُرجى التواصل معنا.\n\nمع الشكر والتقدير`;
  const en = `Dear ${clientName},\n\nYour account statement:\n${list}\n\nPlease contact us for any inquiries.\n\nBest regards`;
  return `${ar}\n\n— — —\n\n${en}`;
}

type ClientOption = { id: string; name: string };

type SearchResult = {
  count: number;
  invoiceIds: string[];
  invoiceNumbers: (string | number | null)[];
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  clientWhatsapp: string;
  total: number;
  currencies: string[];
};

type Step = "filter" | "email" | "whatsapp";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AccountStatementDialog({
  open,
  onClose,
  clients: clientsProp,
}: {
  open: boolean;
  onClose: () => void;
  clients?: ClientOption[];
}) {
  const [from, setFrom] = useState(thirtyDaysAgoStr);
  const [to, setTo] = useState(todayStr);
  const [clientId, setClientId] = useState("");
  const [currency, setCurrency] = useState<string>("");
  const [currencyOptions, setCurrencyOptions] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<"all" | "paid">("all");
  const [docType, setDocType] = useState<"all" | "STANDARD" | "STORAGE" | "SHIPPING">("all");
  const [step, setStep] = useState<Step>("filter");

  const [clientTouched, setClientTouched] = useState(false);

  const [busy, setBusy] = useState(false);
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);

  // Live invoice count — used to disable action buttons when there are no results
  const [invoiceCount, setInvoiceCount] = useState<number | null>(null);
  const [countLoading, setCountLoading] = useState(false);

  // Email form state
  const [emailTo, setEmailTo] = useState("");
  const [emailName, setEmailName] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [emailSending, setEmailSending] = useState(false);

  // WhatsApp form state
  const [waPhone, setWaPhone] = useState("");
  const [waMessage, setWaMessage] = useState("");
  const [waPhoneTouched, setWaPhoneTouched] = useState(false);

  const [clients, setClients] = useState<ClientOption[]>(clientsProp ?? []);
  const [loadingClients, setLoadingClients] = useState(false);

  // Reset when opening
  useEffect(() => {
    if (open) {
      setFrom(thirtyDaysAgoStr());
      setTo(todayStr());
      setClientId("");
      setCurrency("");
      setCurrencyOptions([]);
      setStatusFilter("all");
      setDocType("all");
      setStep("filter");
      setSearchResult(null);
      setInvoiceCount(null);
      setClientTouched(false);
      setEmailTouched(false);
      setWaPhoneTouched(false);
    }
  }, [open]);

  // Fetch clients if not provided
  useEffect(() => {
    if (!open || clientsProp) return;
    setLoadingClients(true);
    fetch("/api/clients?limit=500", { credentials: "include" })
      .then((r) => r.json())
      .then((raw: unknown) => {
        // API returns { success, data: { data: Client[], total, pages, page } }.
        // Some callers may also use a flat { clients: [...] } shape — accept either.
        const r = raw as
          | { clients?: ClientOption[] }
          | { data?: { data?: ClientOption[] } | ClientOption[] };
        const flat = (r as { clients?: ClientOption[] }).clients;
        const nested =
          (r as { data?: { data?: ClientOption[] } }).data?.data ??
          ((r as { data?: ClientOption[] }).data as ClientOption[] | undefined);
        const list = Array.isArray(flat) ? flat : Array.isArray(nested) ? nested : [];
        setClients(list.map((c) => ({ id: c.id, name: c.name })));
      })
      .catch(() => {})
      .finally(() => setLoadingClients(false));
  }, [open, clientsProp]);

  useEffect(() => {
    if (clientsProp) setClients(clientsProp);
  }, [clientsProp]);

  // Re-check invoice count whenever filters change so action buttons can be blocked
  useEffect(() => {
    if (!open || step !== "filter") return;
    if (!clientId || !from || !to || new Date(from) > new Date(to)) {
      setInvoiceCount(null);
      setCurrencyOptions([]);
      return;
    }
    setCountLoading(true);
    const qs = new URLSearchParams({ from, to, status: statusFilter, docType });
    if (clientId) qs.set("clientId", clientId);
    let cancelled = false;
    fetch(`/api/reports/account-statement/search?${qs.toString()}`, { credentials: "include" })
      .then((r) => r.json())
      .then((data: SearchResult & { error?: string }) => {
        if (cancelled) return;
        setInvoiceCount(data.error ? null : (data.count ?? 0));
        const opts = Array.isArray(data.currencies) ? data.currencies.filter(Boolean) : [];
        setCurrencyOptions(opts);
        // Auto-select the first derived currency if user hasn't picked one yet.
        // We never override an existing choice — even when it's not in the derived list.
        setCurrency((prev) => (prev ? prev : (opts[0] ?? "")));
      })
      .catch(() => { if (!cancelled) setInvoiceCount(null); })
      .finally(() => { if (!cancelled) setCountLoading(false); });
    return () => { cancelled = true; };
  }, [open, step, from, to, clientId, statusFilter, docType]);

  // ─── Actions ─────────────────────────────────────────────────────────────

  async function handleDownloadPdf() {
    setClientTouched(true);
    if (!clientId) { return; }
    if (!currency) { toast.error("اختر العملة."); return; }
    if (!from || !to) { toast.error("اختر الفترة (من / إلى)."); return; }
    if (new Date(from) > new Date(to)) { toast.error("تاريخ (إلى) يجب أن يكون بعد (من)."); return; }
    setBusy(true);
    try {
      const qs = new URLSearchParams({ from, to, status: statusFilter, docType });
      if (clientId) qs.set("clientId", clientId);
      qs.set("currency", currency);
      const res = await fetch(`/api/reports/account-statement/pdf?${qs.toString()}`, { credentials: "include" });
      if (!res.ok) {
        const rawText = await res.text().catch(() => "");
        let msg: string | undefined;
        try { msg = (JSON.parse(rawText) as { error?: string })?.error; } catch { msg = undefined; }
        toast.error(msg ?? `تعذر إصدار كشف الحساب. (HTTP ${res.status})`);
        return;
      }
      const blob = await res.blob();
      const clientName = clients.find((c) => c.id === clientId)?.name ?? "كشف-حساب";
      downloadBlob(blob, `${clientName}_كشف-حساب.pdf`);
      toast.success("تم تنزيل كشف الحساب");
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر إصدار كشف الحساب.");
    } finally {
      setBusy(false);
    }
  }

  async function fetchAndGoTo(target: "email" | "whatsapp") {
    setClientTouched(true);
    if (!clientId) { return; }
    if (!currency) { toast.error("اختر العملة."); return; }
    if (!from || !to) { toast.error("اختر الفترة (من / إلى)."); return; }
    if (new Date(from) > new Date(to)) { toast.error("تاريخ (إلى) يجب أن يكون بعد (من)."); return; }
    setBusy(true);
    try {
      const qs = new URLSearchParams({ from, to, status: statusFilter, clientId, currency, docType });
      const res = await fetch(`/api/reports/account-statement/search?${qs.toString()}`, { credentials: "include" });
      const data = (await res.json()) as SearchResult & { error?: string };
      if (!res.ok || data.error) { toast.error(data.error ?? "تعذر البحث."); return; }
      if (data.count === 0) { toast.error("لا توجد فواتير في هذه الفترة للعميل المحدد."); return; }
      setSearchResult(data);
      if (target === "email") {
        setEmailTo(data.clientEmail ?? "");
        setEmailName(data.clientName ?? "");
        setEmailSubject(buildEmailSubject(data.clientName ?? ""));
        setEmailMessage(buildEmailMessage(data.clientName ?? "", data.invoiceNumbers));
        setEmailTouched(false);
        setStep("email");
      } else {
        setWaPhone(data.clientWhatsapp || data.clientPhone || "");
        setWaMessage(buildWhatsAppMessage(data.clientName ?? "", data.invoiceNumbers));
        setWaPhoneTouched(false);
        setStep("whatsapp");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر البحث.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSendEmail() {
    setEmailTouched(true);
    const trimmed = emailTo.trim();
    if (!trimmed || !EMAIL_RE.test(trimmed)) return;
    if (!searchResult) return;
    setEmailSending(true);
    try {
      const res = await fetch("/api/invoices/bulk-send-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          invoiceIds: searchResult.invoiceIds,
          to: trimmed,
          name: emailName.trim(),
          subject: emailSubject.trim(),
          message: emailMessage.trim(),
        }),
      });
      const j = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || !j.success) { toast.error(j.error ?? "تعذر إرسال البريد"); return; }
      toast.success("تم إرسال كشف الحساب");
      onClose();
    } catch { toast.error("تعذر إرسال البريد"); }
    finally { setEmailSending(false); }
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

  // Block action buttons only when busy, or when a client IS chosen but has no invoices / still loading
  // (no-client case is handled inside each handler so the user sees the validation warning on click)
  const actionsDisabled = busy || (clientId !== "" && (countLoading || invoiceCount === 0 || invoiceCount === null));

  return (
    <div
      className="fixed inset-0 z-[2147483647] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="acct-stmt-title"
      dir="rtl"
      lang="ar"
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default bg-slate-900/55 backdrop-blur-[2px]"
        aria-label="إغلاق"
        onClick={onClose}
      />
      <div
        className="relative z-10 w-full max-w-lg rounded-2xl border border-gray-200 bg-white shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <div className="flex items-center gap-2">
            {step !== "filter" && (
              <button
                type="button"
                onClick={() => setStep("filter")}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                aria-label="رجوع"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            )}
            <h2 id="acct-stmt-title" className="text-lg font-bold text-brand-dark">
              {step === "filter" ? "كشف حساب" : step === "email" ? "إرسال بريد إلكتروني" : "إرسال عبر واتساب"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5" style={{ maxHeight: "70vh", overflowY: "auto" }}>

          {/* ── Filter step ── */}
          {step === "filter" && (
            <div className="space-y-4">
              <p className="text-sm text-gray-500">اختر العميل والفترة لإصدار كشف الحساب.</p>

              {/* Client — required */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-800">
                  العميل <span className="text-red-600">*</span>
                </label>
                <select
                  value={clientId}
                  onChange={(e) => {
                    setClientId(e.target.value);
                    setCurrencyOptions([]);
                  }}
                  disabled={busy || loadingClients}
                  className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand-light/25 disabled:opacity-60 ${
                    clientTouched && !clientId ? "border-red-300 focus:border-red-400" : "border-gray-300 focus:border-brand-light"
                  }`}
                >
                  <option value="" disabled>— اختر العميل —</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                {clientTouched && !clientId && (
                  <p className="mt-1 text-xs text-red-600">يجب اختيار العميل</p>
                )}
              </div>

              {/* Currency — always visible. Standard list + any extra currency this client uses. */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-800">
                  العملة <span className="text-red-600">*</span>
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  disabled={busy}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 disabled:opacity-60"
                >
                  <option value="" disabled>— اختر العملة —</option>
                  {Array.from(new Set(["SAR", "BHD", "USD", ...currencyOptions, ...(currency ? [currency] : [])])).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-gray-500">
                  يتم عرض بيانات الشركة في الهيدر حسب العملة (SAR للسعودية، BHD للبحرين).
                </p>
              </div>

              {/* Invoice type */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-800">نوع الفاتورة</label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as typeof docType)}
                  disabled={busy}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 disabled:opacity-60"
                >
                  <option value="all">الكل</option>
                  <option value="STANDARD">قياسية</option>
                  <option value="STORAGE">تخزين</option>
                  <option value="SHIPPING">شحن</option>
                </select>
              </div>

              {/* Date range */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-800">من</label>
                  <input
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                    disabled={busy}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-800">إلى</label>
                  <input
                    type="date"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    disabled={busy}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
                  />
                </div>
              </div>

              {/* Status filter */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-800">الحالة</label>
                <div className="flex gap-2">
                  {(["all", "paid"] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      disabled={busy}
                      onClick={() => setStatusFilter(opt)}
                      className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors disabled:opacity-50 ${
                        statusFilter === opt
                          ? "border-brand-light bg-brand-light text-white"
                          : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      {opt === "all" ? "الكل" : "المدفوع فقط"}
                    </button>
                  ))}
                </div>
              </div>

              {/* Invoice count indicator */}
              <div className="rounded-lg border border-gray-100 bg-gray-50 px-4 py-2.5 text-sm">
                {countLoading ? (
                  <span className="flex items-center gap-2 text-gray-400">
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                    جاري البحث…
                  </span>
                ) : invoiceCount === null ? (
                  <span className="text-gray-400">
                    {!clientId ? "اختر العميل أولاً لمعاينة الفواتير" : "اختر الفترة لمعاينة الفواتير"}
                  </span>
                ) : invoiceCount === 0 ? (
                  <span className="font-medium text-red-600">لا توجد فواتير في هذه الفترة — لا يمكن إصدار كشف الحساب</span>
                ) : (
                  <span className="font-medium text-green-700">
                    {invoiceCount} {invoiceCount === 1 ? "فاتورة" : "فاتورة"} — جاهز للإصدار
                  </span>
                )}
              </div>
            </div>
          )}

          {/* ── Email step ── */}
          {step === "email" && searchResult && (
            <div className="space-y-3">
              <p className="text-xs text-gray-500">
                {searchResult.count} فاتورة — سيتم إرفاق ملف PDF المجمّع تلقائياً.
              </p>
              <div>
                <label className="block text-xs font-medium text-gray-600">الاسم</label>
                <input
                  type="text"
                  value={emailName}
                  onChange={(e) => setEmailName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-light focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600">
                  البريد الإلكتروني <span className="text-red-600">*</span>
                </label>
                <input
                  type="email"
                  value={emailTo}
                  onChange={(e) => setEmailTo(e.target.value)}
                  onBlur={() => setEmailTouched(true)}
                  dir="ltr"
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm focus:outline-none ${
                    emailTouched && emailError ? "border-red-400" : "border-gray-300 focus:border-brand-light"
                  }`}
                />
                {emailTouched && emailError && (
                  <p className="mt-1 text-xs text-red-600">{emailError}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600">الموضوع</label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  dir="auto"
                  style={{ unicodeBidi: "plaintext" }}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-light focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600">الرسالة</label>
                <textarea
                  value={emailMessage}
                  onChange={(e) => setEmailMessage(e.target.value)}
                  rows={8}
                  dir="auto"
                  style={{ unicodeBidi: "plaintext" }}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm leading-relaxed focus:border-brand-light focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* ── WhatsApp step ── */}
          {step === "whatsapp" && searchResult && (
            <div className="space-y-3">
              <p className="text-xs text-gray-500">{searchResult.count} فاتورة</p>
              <div>
                <label className="block text-xs font-medium text-gray-600">
                  رقم واتساب <span className="text-red-600">*</span>
                </label>
                <input
                  type="tel"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  onBlur={() => setWaPhoneTouched(true)}
                  dir="ltr"
                  placeholder="966538658447"
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm focus:outline-none ${
                    waPhoneTouched && waError ? "border-red-400" : "border-gray-300 focus:border-brand-light"
                  }`}
                />
                {waPhoneTouched && waError && (
                  <p className="mt-1 text-xs text-red-600">{waError}</p>
                )}
                <p className="mt-1 text-[11px] text-gray-500">أدخل الرقم بصيغة دولية (مثال: 966538658447)</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600">الرسالة</label>
                <textarea
                  value={waMessage}
                  onChange={(e) => setWaMessage(e.target.value)}
                  rows={10}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-light focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-gray-100 px-6 py-4">
          {step === "filter" && (
            <div className="flex flex-nowrap items-center justify-end gap-1.5 overflow-x-auto">
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="shrink-0 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={actionsDisabled}
                onClick={() => void fetchAndGoTo("whatsapp")}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <MessageCircle className="size-4" aria-hidden />}
                واتساب
              </button>
              <button
                type="button"
                disabled={actionsDisabled}
                onClick={() => void fetchAndGoTo("email")}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-brand-light bg-white px-3 py-2 text-sm font-semibold text-brand-light hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Mail className="size-4" aria-hidden />}
                بريد
              </button>
              <button
                type="button"
                disabled={actionsDisabled}
                onClick={() => void handleDownloadPdf()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-brand-light px-3 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:cursor-not-allowed disabled:opacity-40"
              >
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FileDown className="size-4" aria-hidden />}
                PDF
              </button>
            </div>
          )}

          {step === "email" && (
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={emailSending}
                onClick={() => setStep("filter")}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                رجوع
              </button>
              <button
                type="button"
                disabled={emailSending}
                onClick={() => void handleSendEmail()}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-50"
              >
                {emailSending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Mail className="size-4" aria-hidden />}
                {emailSending ? "جاري الإرسال…" : "إرسال"}
              </button>
            </div>
          )}

          {step === "whatsapp" && (
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStep("filter")}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                رجوع
              </button>
              <button
                type="button"
                onClick={handleSendWhatsApp}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="size-4" aria-hidden />
                فتح واتساب
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
