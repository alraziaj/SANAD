"use client";

import {
  createEmailTemplate,
  deleteEmailTemplate,
  getEmailTemplates,
  updateEmailTemplate,
} from "@/backend/actions/email-template-actions";
import { normalizeArabic } from "@/frontend/arabic-search";
import {
  Check,
  FileText,
  Loader2,
  Mail,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";

type ClientLang = "AR" | "EN";

type EmailClient = {
  id: string;
  name: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  language: ClientLang;
};

type EmailTemplate = {
  id: string;
  name: string;
  subjectAr: string;
  subjectEn: string;
  bodyAr: string;
  bodyEn: string;
};

type Content = { subjectAr: string; subjectEn: string; bodyAr: string; bodyEn: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fillPlaceholders(text: string, c: { name?: string; email?: string; phone?: string; company?: string }) {
  return text.replace(/\{\{\s*(name|email|phone|company)\s*\}\}/g, (_m, key: "name" | "email" | "phone" | "company") => {
    const v = c[key];
    return v == null ? "" : String(v);
  });
}

/** Pick the language version for a recipient, falling back to the other language if one is empty. */
function resolveForLang(content: Content, language: ClientLang) {
  const arOk = Boolean(content.subjectAr.trim() && content.bodyAr.trim());
  const enOk = Boolean(content.subjectEn.trim() && content.bodyEn.trim());
  const useAr = language === "AR" ? arOk || !enOk : !enOk && arOk;
  return useAr
    ? { lang: "AR" as const, subject: content.subjectAr, body: content.bodyAr }
    : { lang: "EN" as const, subject: content.subjectEn, body: content.bodyEn };
}

const PLACEHOLDER_HINT = "المتغيّرات المتاحة: {{name}} الاسم · {{email}} البريد · {{phone}} الهاتف · {{company}} المنشأة";

export function EmailsPageClient({
  initialTemplates,
  clients,
}: {
  initialTemplates: EmailTemplate[];
  clients: EmailClient[];
}) {
  const [tab, setTab] = useState<"send" | "templates">("send");
  const [templates, setTemplates] = useState<EmailTemplate[]>(initialTemplates);

  async function refreshTemplates() {
    const r = await getEmailTemplates();
    if (r.success) setTemplates(r.data as EmailTemplate[]);
  }

  return (
    <div dir="rtl" lang="ar">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-brand-dark">
          <Mail className="h-6 w-6 text-brand-light" aria-hidden />
          البريد الإلكتروني
        </h1>
        <p className="text-xs text-gray-500">
          يُرسَل من <span dir="ltr" className="font-semibold">info@tamayozline.com</span>
        </p>
      </div>

      <div className="mt-4 inline-flex rounded-xl border border-gray-200 bg-white p-1 shadow-sm">
        <button
          type="button"
          onClick={() => setTab("send")}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            tab === "send" ? "bg-brand-light text-white" : "text-gray-600 hover:bg-gray-50"
          }`}
        >
          إرسال بريد
        </button>
        <button
          type="button"
          onClick={() => setTab("templates")}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            tab === "templates" ? "bg-brand-light text-white" : "text-gray-600 hover:bg-gray-50"
          }`}
        >
          القوالب ({templates.length})
        </button>
      </div>

      <div className="mt-6">
        {tab === "send" ? (
          <SendTab templates={templates} clients={clients} onGoToTemplates={() => setTab("templates")} />
        ) : (
          <TemplatesTab templates={templates} onChanged={refreshTemplates} />
        )}
      </div>
    </div>
  );
}

/* ───────────────────────── Send tab (template + customers only) ───────────────────────── */

function SendTab({
  templates,
  clients,
  onGoToTemplates,
}: {
  templates: EmailTemplate[];
  clients: EmailClient[];
  onGoToTemplates: () => void;
}) {
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [emailOverrides, setEmailOverrides] = useState<Record<string, string>>({});
  const [clientSearch, setClientSearch] = useState("");
  const [previewId, setPreviewId] = useState<string>("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ sent: number; total: number } | null>(null);
  const [error, setError] = useState("");

  const template = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) ?? null,
    [templates, selectedTemplateId],
  );
  const content: Content = template ?? { subjectAr: "", subjectEn: "", bodyAr: "", bodyEn: "" };
  const hasAr = Boolean(content.subjectAr.trim() && content.bodyAr.trim());
  const hasEn = Boolean(content.subjectEn.trim() && content.bodyEn.trim());

  const filteredClients = useMemo(() => {
    const q = normalizeArabic(clientSearch.trim());
    if (!q) return clients;
    return clients.filter(
      (c) =>
        normalizeArabic(c.name).includes(q) ||
        normalizeArabic(c.company ?? "").includes(q) ||
        normalizeArabic(c.email ?? "").includes(q) ||
        normalizeArabic(c.phone ?? "").includes(q),
    );
  }, [clients, clientSearch]);

  const selectedClients = useMemo(
    () => clients.filter((c) => selectedIds.has(c.id)),
    [clients, selectedIds],
  );

  function recipientEmail(c: EmailClient) {
    const override = emailOverrides[c.id];
    return (override ?? c.email ?? "").trim();
  }

  function toggle(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAllFiltered() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredClients.forEach((c) => next.add(c.id));
      return next;
    });
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  const validRecipients = selectedClients.filter((c) => EMAIL_RE.test(recipientEmail(c)));
  const invalidRecipients = selectedClients.filter((c) => !EMAIL_RE.test(recipientEmail(c)));

  const previewClient = useMemo(() => {
    if (previewId) return selectedClients.find((c) => c.id === previewId) ?? null;
    return selectedClients[0] ?? null;
  }, [previewId, selectedClients]);

  const preview = useMemo(() => {
    if (!template || !previewClient) return null;
    const r = resolveForLang(content, previewClient.language);
    const vals = {
      name: previewClient.name,
      email: recipientEmail(previewClient),
      phone: previewClient.phone ?? "",
      company: previewClient.company ?? "",
    };
    return { lang: r.lang, subject: fillPlaceholders(r.subject, vals), body: fillPlaceholders(r.body, vals) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template, previewClient, content, emailOverrides]);

  const canSend = Boolean(template) && validRecipients.length > 0 && !sending;

  async function handleSend() {
    setError("");
    setResult(null);
    if (!template) {
      setError("اختر قالباً أولاً.");
      return;
    }
    if (validRecipients.length === 0) {
      setError("اختر مستلماً واحداً على الأقل ببريد إلكتروني صحيح.");
      return;
    }
    setSending(true);
    try {
      const res = await fetch("/api/emails/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          subjectAr: content.subjectAr,
          subjectEn: content.subjectEn,
          bodyAr: content.bodyAr,
          bodyEn: content.bodyEn,
          recipients: validRecipients.map((c) => ({
            clientId: c.id,
            name: c.name,
            email: recipientEmail(c),
            phone: c.phone ?? "",
            company: c.company ?? "",
            language: c.language,
          })),
        }),
      });
      const data = (await res.json()) as { success?: boolean; sent?: number; total?: number; error?: string };
      if (!res.ok || !data.success) {
        setError(data.error ?? "فشل الإرسال.");
        return;
      }
      setResult({ sent: data.sent ?? 0, total: data.total ?? validRecipients.length });
    } catch {
      setError("تعذّر الاتصال بالخادم.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* ── Left: choose template + preview ── */}
      <div className="space-y-4">
        <div className="space-y-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-brand-dark">
            <FileText className="h-4 w-4 text-brand-light" aria-hidden />
            ١) اختر القالب
          </h2>

          {templates.length === 0 ? (
            <div className="rounded-xl border border-dashed border-amber-200 bg-amber-50 px-4 py-6 text-center">
              <p className="text-sm text-amber-800">لا توجد قوالب بعد.</p>
              <button
                type="button"
                onClick={onGoToTemplates}
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-brand-light px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-accent"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
                أنشئ قالباً
              </button>
            </div>
          ) : (
            <>
              <select
                value={selectedTemplateId}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
              >
                <option value="">— اختر قالباً —</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>

              {template ? (
                <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {hasAr ? (
                      <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800">AR</span>
                    ) : null}
                    {hasEn ? (
                      <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-800">EN</span>
                    ) : null}
                    <span className="text-[11px] text-gray-500">سيستلم كل عميل النسخة المطابقة للغته.</span>
                  </div>
                  {hasAr ? (
                    <p className="mt-2 truncate text-xs text-gray-700" dir="auto" style={{ unicodeBidi: "plaintext" }}>
                      <span className="text-gray-400">AR: </span>
                      {content.subjectAr}
                    </p>
                  ) : null}
                  {hasEn ? (
                    <p className="mt-1 truncate text-xs text-gray-700" dir="ltr">
                      <span className="text-gray-400">EN: </span>
                      {content.subjectEn}
                    </p>
                  ) : null}
                  <button
                    type="button"
                    onClick={onGoToTemplates}
                    className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-brand-light hover:underline"
                  >
                    <Pencil className="h-3 w-3" aria-hidden />
                    تعديل القالب
                  </button>
                </div>
              ) : (
                <p className="text-xs text-gray-500">{PLACEHOLDER_HINT}</p>
              )}
            </>
          )}
        </div>

        {/* Preview */}
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-brand-dark">المعاينة</h2>
            {selectedClients.length > 0 ? (
              <select
                value={previewId || (previewClient?.id ?? "")}
                onChange={(e) => setPreviewId(e.target.value)}
                className="max-w-[60%] truncate rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 focus:border-brand-light focus:outline-none"
              >
                {selectedClients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.language})
                  </option>
                ))}
              </select>
            ) : null}
          </div>
          {preview ? (
            <div className="mt-3 rounded-xl border border-gray-100 bg-gray-50/60 p-3">
              <p className="text-[11px] font-semibold text-gray-500">
                النسخة المُرسَلة: {preview.lang === "AR" ? "العربية" : "الإنجليزية"}
              </p>
              <p className="mt-1 text-sm font-semibold text-gray-900" dir="auto" style={{ unicodeBidi: "plaintext" }}>
                {preview.subject || "—"}
              </p>
              <p
                className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-gray-700"
                dir="auto"
                style={{ unicodeBidi: "plaintext" }}
              >
                {preview.body || "—"}
              </p>
            </div>
          ) : (
            <p className="mt-3 text-sm text-gray-500">
              {template ? "اختر مستلماً لعرض الرسالة كما سيستلمها بلغته." : "اختر قالباً ومستلماً للمعاينة."}
            </p>
          )}
        </div>
      </div>

      {/* ── Right: choose customers + send ── */}
      <div className="space-y-4">
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-brand-dark">
              <Users className="h-4 w-4 text-brand-light" aria-hidden />
              ٢) اختر العملاء
              <span className="rounded-full bg-brand-light/10 px-2 py-0.5 text-xs font-bold text-brand-light">
                {selectedIds.size}
              </span>
            </h2>
            {selectedIds.size > 0 ? (
              <button type="button" onClick={clearSelection} className="text-xs font-medium text-gray-500 hover:text-gray-700">
                إلغاء التحديد
              </button>
            ) : null}
          </div>

          <div className="relative mt-3">
            <Search className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              value={clientSearch}
              onChange={(e) => setClientSearch(e.target.value)}
              placeholder="ابحث عن عميل بالاسم أو البريد…"
              className="h-10 w-full rounded-xl border border-gray-300 bg-white pe-9 ps-3 text-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
            />
          </div>

          <div className="mt-2 flex items-center justify-between">
            <button type="button" onClick={selectAllFiltered} className="text-xs font-medium text-brand-light hover:underline">
              تحديد كل النتائج ({filteredClients.length})
            </button>
          </div>

          <div className="mt-2 max-h-72 divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-200">
            {filteredClients.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-gray-500">لا يوجد عملاء مطابقون.</p>
            ) : (
              filteredClients.map((c) => {
                const checked = selectedIds.has(c.id);
                const hasEmail = Boolean(c.email?.trim());
                return (
                  <button
                    type="button"
                    key={c.id}
                    onClick={() => toggle(c.id)}
                    className={`flex w-full items-center gap-3 px-3 py-2.5 text-start transition-colors ${
                      checked ? "bg-brand-light/5" : "hover:bg-gray-50"
                    }`}
                  >
                    <span
                      className={`flex size-5 shrink-0 items-center justify-center rounded-md border ${
                        checked ? "border-brand-light bg-brand-light text-white" : "border-gray-300 bg-white"
                      }`}
                      aria-hidden
                    >
                      {checked ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-gray-900">{c.name}</span>
                      <span className="block truncate text-xs text-gray-500" dir="ltr">
                        {c.email?.trim() || (hasEmail ? "" : "لا يوجد بريد")}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        c.language === "AR" ? "bg-sky-100 text-sky-800" : "bg-violet-100 text-violet-800"
                      }`}
                    >
                      {c.language}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {/* Selected recipients needing an email */}
          {invalidRecipients.length > 0 ? (
            <div className="mt-3 space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
              <p className="text-xs font-semibold text-amber-800">
                {invalidRecipients.length} عميل بحاجة لبريد إلكتروني صالح:
              </p>
              {invalidRecipients.map((c) => (
                <div key={c.id} className="flex items-center gap-2">
                  <span className="w-28 shrink-0 truncate text-xs text-gray-700">{c.name}</span>
                  <input
                    value={emailOverrides[c.id] ?? c.email ?? ""}
                    onChange={(e) => setEmailOverrides((prev) => ({ ...prev, [c.id]: e.target.value }))}
                    placeholder="name@example.com"
                    dir="ltr"
                    className="h-8 flex-1 rounded-lg border border-amber-300 bg-white px-2 text-xs focus:border-amber-500 focus:outline-none"
                  />
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {/* Send */}
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          {error ? <p className="mb-3 text-sm text-red-600">{error}</p> : null}
          {result ? (
            <p className={`mb-3 text-sm font-medium ${result.sent === result.total ? "text-green-700" : "text-amber-700"}`}>
              تم إرسال {result.sent} من {result.total} رسالة.
            </p>
          ) : null}
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-gray-500">
              {!template ? "اختر قالباً" : `${validRecipients.length} مستلم جاهز للإرسال`}
            </p>
            <button
              type="button"
              disabled={!canSend}
              onClick={() => void handleSend()}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-light px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-accent disabled:cursor-not-allowed disabled:opacity-50"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Send className="h-4 w-4" aria-hidden />
              )}
              {sending ? "جاري الإرسال…" : "إرسال"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── Templates tab ───────────────────────── */

function TemplatesTab({ templates, onChanged }: { templates: EmailTemplate[]; onChanged: () => Promise<void> }) {
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EmailTemplate>({
    id: "",
    name: "",
    subjectAr: "",
    subjectEn: "",
    bodyAr: "",
    bodyEn: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [rowBusy, setRowBusy] = useState<string | null>(null);

  function openCreate() {
    setEditingId(null);
    setDraft({ id: "", name: "", subjectAr: "", subjectEn: "", bodyAr: "", bodyEn: "" });
    setError("");
    setEditorOpen(true);
  }

  function openEdit(t: EmailTemplate) {
    setEditingId(t.id);
    setDraft(t);
    setError("");
    setEditorOpen(true);
  }

  async function handleSave() {
    setError("");
    const payload = {
      name: draft.name.trim(),
      subjectAr: draft.subjectAr,
      subjectEn: draft.subjectEn,
      bodyAr: draft.bodyAr,
      bodyEn: draft.bodyEn,
    };
    setSaving(true);
    try {
      const r = editingId
        ? await updateEmailTemplate(editingId, payload)
        : await createEmailTemplate(payload);
      if (!r.success) {
        setError(r.error);
        return;
      }
      setEditorOpen(false);
      await onChanged();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(t: EmailTemplate) {
    if (!window.confirm(`حذف القالب «${t.name}»؟`)) return;
    setRowBusy(t.id);
    try {
      const r = await deleteEmailTemplate(t.id);
      if (!r.success) {
        alert(r.error);
        return;
      }
      await onChanged();
    } finally {
      setRowBusy(null);
    }
  }

  return (
    <div>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-light px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-accent"
        >
          <Plus className="h-4 w-4" strokeWidth={2.75} aria-hidden />
          قالب جديد
        </button>
      </div>

      {templates.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-gray-200 bg-gray-50 px-4 py-12 text-center text-sm text-gray-600">
          لا توجد قوالب بعد. اضغط «قالب جديد» لإنشاء قالب ثنائي اللغة (عربي/إنجليزي).
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {templates.map((t) => (
            <article key={t.id} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <h3 className="min-w-0 truncate text-base font-bold text-brand-dark">{t.name}</h3>
                <div className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(t)}
                    className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                    aria-label="تعديل"
                  >
                    <Pencil className="h-4 w-4" strokeWidth={2.25} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(t)}
                    disabled={rowBusy === t.id}
                    className="rounded-lg p-2 text-red-500 hover:bg-red-50 disabled:opacity-50"
                    aria-label="حذف"
                  >
                    {rowBusy === t.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" strokeWidth={2.25} />
                    )}
                  </button>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {t.subjectAr.trim() && t.bodyAr.trim() ? (
                  <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800">AR</span>
                ) : null}
                {t.subjectEn.trim() && t.bodyEn.trim() ? (
                  <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-800">EN</span>
                ) : null}
              </div>
              <p className="mt-2 line-clamp-2 text-xs text-gray-500" dir="auto" style={{ unicodeBidi: "plaintext" }}>
                {t.subjectAr || t.subjectEn || "—"}
              </p>
            </article>
          ))}
        </div>
      )}

      {editorOpen ? (
        <div
          className="fixed inset-0 z-[2147483647] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          dir="rtl"
          lang="ar"
        >
          <button
            type="button"
            className="absolute inset-0 cursor-default bg-slate-900/55 backdrop-blur-[2px]"
            aria-label="إغلاق"
            onClick={() => setEditorOpen(false)}
          />
          <div
            className="relative z-10 flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-gray-200 px-6 py-4">
              <h2 className="text-lg font-bold text-brand-dark">{editingId ? "تعديل قالب" : "قالب جديد"}</h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                aria-label="إغلاق"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  اسم القالب <span className="text-red-500">*</span>
                </label>
                <input
                  value={draft.name}
                  onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                  placeholder="مثال: ترحيب بالعملاء الجدد"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                />
              </div>

              <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-500">{PLACEHOLDER_HINT}</p>

              <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-3">
                <p className="mb-2 text-xs font-semibold text-brand-dark">النسخة العربية (AR)</p>
                <input
                  value={draft.subjectAr}
                  onChange={(e) => setDraft((d) => ({ ...d, subjectAr: e.target.value }))}
                  placeholder="الموضوع"
                  dir="auto"
                  style={{ unicodeBidi: "plaintext" }}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-light focus:outline-none"
                />
                <textarea
                  value={draft.bodyAr}
                  onChange={(e) => setDraft((d) => ({ ...d, bodyAr: e.target.value }))}
                  placeholder={"نص الرسالة…\nالسلام عليكم {{name}}،"}
                  rows={5}
                  dir="auto"
                  style={{ unicodeBidi: "plaintext" }}
                  className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm leading-relaxed focus:border-brand-light focus:outline-none"
                />
              </div>

              <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-3">
                <p className="mb-2 text-xs font-semibold text-brand-dark">English version (EN)</p>
                <input
                  value={draft.subjectEn}
                  onChange={(e) => setDraft((d) => ({ ...d, subjectEn: e.target.value }))}
                  placeholder="Subject"
                  dir="ltr"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-light focus:outline-none"
                />
                <textarea
                  value={draft.bodyEn}
                  onChange={(e) => setDraft((d) => ({ ...d, bodyEn: e.target.value }))}
                  placeholder={"Message body…\nDear {{name}},"}
                  rows={5}
                  dir="ltr"
                  className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm leading-relaxed focus:border-brand-light focus:outline-none"
                />
              </div>

              {error ? <p className="text-sm text-red-600">{error}</p> : null}
            </div>

            <div className="flex shrink-0 justify-end gap-3 border-t border-gray-200 px-6 py-4">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="rounded-lg bg-brand-light px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
              >
                {saving ? "جاري الحفظ…" : "حفظ"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
