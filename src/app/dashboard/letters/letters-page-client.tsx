"use client";

import { createPortal } from "react-dom";
import { useEffect, useState, useTransition } from "react";
import { FileDown, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useDashboardModalOverlay } from "@/components/dashboard/dashboard-modal-context";
import {
  DashboardActionsMenu,
  type DashboardActionMenuItem,
} from "@/components/dashboard/dashboard-actions-menu";
import {
  createLetter,
  deleteLetter,
  getLetterAddresseeOptions,
  getLetters,
  updateLetter,
  type LetterRow,
} from "@/backend/actions/letter-actions";
import { DEFAULT_LETTER_ADDRESSEE } from "@/frontend/constants/letter";
import { formatDate } from "@/frontend/format";
import { INTERNAL_COMPANY_OPTIONS } from "@/frontend/constants/internal-companies";
import { InternalCompanyEntity, LetterLanguage } from "@/generated/prisma/browser";

type FormState = {
  language: LetterLanguage;
  companyEntity: InternalCompanyEntity;
  addressee: string;
  title: string;
  paragraphs: string[];
  closing: string;
  includeSignature: boolean;
  signerName: string;
  signerPosition: string;
};

const EMPTY_FORM: FormState = {
  language: LetterLanguage.AR,
  companyEntity: InternalCompanyEntity.SAUDI,
  addressee: DEFAULT_LETTER_ADDRESSEE,
  title: "",
  paragraphs: [""],
  closing: "",
  includeSignature: false,
  signerName: "",
  signerPosition: "",
};

function companyLabel(entity: InternalCompanyEntity): string {
  return INTERNAL_COMPANY_OPTIONS.find((o) => o.value === entity)?.labelAr ?? entity;
}

function languageLabel(lang: LetterLanguage): string {
  return lang === LetterLanguage.EN ? "English" : "العربية";
}

const ACTION_ICON = "h-4 w-4 shrink-0";

function letterToForm(letter: LetterRow): FormState {
  return {
    language: letter.language,
    companyEntity: letter.companyEntity,
    addressee: letter.addressee,
    title: letter.title,
    paragraphs: letter.paragraphs.length > 0 ? [...letter.paragraphs] : [""],
    closing: letter.closing ?? "",
    includeSignature: letter.includeSignature,
    signerName: letter.signerName ?? "",
    signerPosition: letter.signerPosition ?? "",
  };
}

export function LettersPageClient({
  initialLetters,
  initialAddresseeOptions,
  loadError,
}: {
  initialLetters: LetterRow[];
  initialAddresseeOptions: string[];
  loadError?: string;
}) {
  const { setFullscreenModalOpen } = useDashboardModalOverlay();
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [letters, setLetters] = useState<LetterRow[]>(initialLetters);
  const [addresseeOptions, setAddresseeOptions] = useState<string[]>(initialAddresseeOptions);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingLetterNumber, setEditingLetterNumber] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [busyPdf, setBusyPdf] = useState<string | null>(null);
  const [busyRow, setBusyRow] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  useEffect(() => {
    setPortalTarget(document.body);
  }, []);

  useEffect(() => {
    setFullscreenModalOpen(modalOpen);
    return () => setFullscreenModalOpen(false);
  }, [modalOpen, setFullscreenModalOpen]);

  function openNewModal() {
    setEditingId(null);
    setEditingLetterNumber(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  }

  function openEditModal(letter: LetterRow) {
    setEditingId(letter.id);
    setEditingLetterNumber(letter.letterNumber);
    setForm(letterToForm(letter));
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditingId(null);
    setEditingLetterNumber(null);
    setForm(EMPTY_FORM);
  }

  function addParagraph() {
    setForm((f) => ({ ...f, paragraphs: [...f.paragraphs, ""] }));
  }

  function removeParagraph(index: number) {
    setForm((f) => {
      if (f.paragraphs.length <= 1) return f;
      return { ...f, paragraphs: f.paragraphs.filter((_, i) => i !== index) };
    });
  }

  function updateParagraph(index: number, value: string) {
    setForm((f) => ({
      ...f,
      paragraphs: f.paragraphs.map((p, i) => (i === index ? value : p)),
    }));
  }

  async function refreshList() {
    const [lettersRes, addresseeRes] = await Promise.all([
      getLetters({ limit: 200 }),
      getLetterAddresseeOptions(),
    ]);
    if (lettersRes.success) setLetters(lettersRes.data);
    if (addresseeRes.success) setAddresseeOptions(addresseeRes.data);
  }

  async function downloadPdf(id: string, letterNumber: string) {
    setBusyPdf(id);
    try {
      const res = await fetch(`/api/letters/${id}/pdf`, { credentials: "include" });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(j.error ?? "تعذر تنزيل PDF.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${letterNumber || "letter"}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("تم تنزيل PDF");
    } finally {
      setBusyPdf(null);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error("العنوان مطلوب.");
      return;
    }
    const paragraphs = form.paragraphs.map((p) => p.trim()).filter(Boolean);
    if (paragraphs.length === 0) {
      toast.error("يجب إدخال فقرة واحدة على الأقل.");
      return;
    }

    startSaving(async () => {
      const payload = {
        language: form.language,
        companyEntity: form.companyEntity,
        addressee: form.addressee.trim() || DEFAULT_LETTER_ADDRESSEE,
        title: form.title,
        paragraphs,
        closing: form.closing || null,
        includeSignature: form.includeSignature,
        signerName: form.includeSignature ? form.signerName || null : null,
        signerPosition: form.includeSignature ? form.signerPosition || null : null,
      };

      const res = editingId
        ? await updateLetter(editingId, payload)
        : await createLetter(payload);

      if (!res.success) {
        toast.error(res.error);
        return;
      }

      toast.success(editingId ? "تم تحديث الخطاب" : "تم إنشاء الخطاب");
      closeModal();
      await refreshList();
      if (!editingId) {
        void downloadPdf(res.data.id, res.data.letterNumber);
      }
    });
  }

  async function handleDelete(letter: LetterRow) {
    if (
      !window.confirm(
        `حذف الخطاب «${letter.letterNumber}» (${letter.title})؟\nسيُنقل إلى المحذوفات ويبقى رقمه محجوزاً.`,
      )
    ) {
      return;
    }
    setBusyRow(letter.id);
    try {
      const res = await deleteLetter(letter.id);
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("تم نقل الخطاب إلى المحذوفات");
      await refreshList();
    } finally {
      setBusyRow(null);
    }
  }

  function letterMenuItems(letter: LetterRow): DashboardActionMenuItem[] {
    const pdfBusy = busyPdf === letter.id;
    const rowBusy = busyRow === letter.id;
    return [
      {
        id: "edit",
        label: "تعديل",
        icon: <Pencil className={ACTION_ICON} strokeWidth={2.25} aria-hidden />,
        onClick: () => openEditModal(letter),
        disabled: rowBusy || saving,
      },
      {
        id: "pdf",
        label: "تحميل كـ PDF",
        icon: pdfBusy ? (
          <Loader2 className={`${ACTION_ICON} animate-spin`} strokeWidth={2.25} aria-hidden />
        ) : (
          <FileDown className={ACTION_ICON} strokeWidth={2.25} aria-hidden />
        ),
        onClick: () => void downloadPdf(letter.id, letter.letterNumber),
        disabled: pdfBusy || busyPdf !== null || rowBusy,
      },
      {
        id: "delete",
        label: "حذف",
        icon: <Trash2 className={ACTION_ICON} strokeWidth={2.25} aria-hidden />,
        onClick: () => void handleDelete(letter),
        disabled: rowBusy || saving,
        danger: true,
      },
    ];
  }

  return (
    <div dir="rtl" lang="ar" className="space-y-6 pb-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-brand-dark">الخطابات</h1>
          <p className="mt-2 leading-relaxed text-gray-600">
            إنشاء خطابات رسمية بقالب الشركة مع رمز QR للتحقق وتنزيل PDF.
          </p>
          {loadError ? <p className="mt-2 text-sm text-amber-700">{loadError}</p> : null}
        </div>
        <button
          type="button"
          onClick={openNewModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-dark px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark/90"
        >
          <Plus className="h-4 w-4" />
          خطاب جديد
        </button>
      </div>

      {/* Mobile cards */}
      <div className="flex flex-col gap-3 lg:hidden">
        {letters.length === 0 ? (
          <p className="rounded-xl border border-gray-200 bg-white px-4 py-12 text-center text-sm text-gray-500 shadow-sm">
            لا توجد خطابات بعد. أنشئ خطاباً جديداً من الزر أعلاه.
          </p>
        ) : (
          letters.map((letter) => {
            return (
              <div key={letter.id} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                <p className="font-mono text-xs text-gray-500" dir="ltr">
                  {letter.letterNumber}
                </p>
                <h3 className="mt-1 font-semibold text-brand-dark">{letter.title}</h3>
                <p className="mt-1 text-sm text-gray-600">{companyLabel(letter.companyEntity)}</p>
                <p className="mt-1 text-sm text-gray-600">{letter.addressee}</p>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-xs text-gray-500">{formatDate(letter.createdAt)}</span>
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
                    {languageLabel(letter.language)}
                  </span>
                </div>
                <div className="mt-4 flex justify-end">
                  <DashboardActionsMenu items={letterMenuItems(letter)} />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm lg:block">
        <table className="w-full text-sm">
          <thead className="border-b border-gray-200 bg-gray-50 text-right">
            <tr>
              <th className="px-4 py-3 font-semibold text-gray-700">الرقم</th>
              <th className="px-4 py-3 font-semibold text-gray-700">العنوان</th>
              <th className="px-4 py-3 font-semibold text-gray-700">الشركة</th>
              <th className="px-4 py-3 font-semibold text-gray-700">المخاطب</th>
              <th className="px-4 py-3 font-semibold text-gray-700">اللغة</th>
              <th className="px-4 py-3 font-semibold text-gray-700">التاريخ</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الإجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {letters.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-gray-500">
                  لا توجد خطابات بعد.
                </td>
              </tr>
            ) : (
              letters.map((letter) => (
                  <tr key={letter.id} className="hover:bg-gray-50/80">
                    <td className="px-4 py-3 font-mono text-xs text-gray-600" dir="ltr">
                      {letter.letterNumber}
                    </td>
                    <td className="px-4 py-3 font-medium text-brand-dark">{letter.title}</td>
                    <td className="px-4 py-3 text-gray-700">{companyLabel(letter.companyEntity)}</td>
                    <td className="px-4 py-3 text-gray-700">{letter.addressee}</td>
                    <td className="px-4 py-3 text-gray-600">{languageLabel(letter.language)}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-gray-600">
                      {formatDate(letter.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <DashboardActionsMenu items={letterMenuItems(letter)} />
                    </td>
                  </tr>
                ))
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && portalTarget
        ? createPortal(
            <div
              className="fixed inset-0"
              style={{ zIndex: 2147483647 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="letter-modal-title"
              dir="rtl"
              lang="ar"
            >
              <div
                className="fixed inset-0 z-0"
                style={{
                  backgroundColor: "rgba(15, 23, 42, 0.58)",
                  backdropFilter: "blur(12px) saturate(1.15)",
                  WebkitBackdropFilter: "blur(12px) saturate(1.15)",
                }}
                aria-hidden
              />
              <div className="fixed inset-0 z-10 overflow-y-auto overflow-x-hidden">
                <div className="flex min-h-[100dvh] items-center justify-center px-4 py-6 sm:px-8 sm:py-10">
                  <div
                    className="relative my-auto w-full max-w-2xl shrink-0 overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-2xl ring-1 ring-white/60"
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between border-b border-gray-200 px-6 py-5">
                      <div>
                        <h2 id="letter-modal-title" className="text-lg font-bold text-brand-dark">
                          {editingId ? "تعديل خطاب" : "خطاب جديد"}
                        </h2>
                        {editingLetterNumber ? (
                          <p className="mt-0.5 font-mono text-sm text-gray-600" dir="ltr">
                            {editingLetterNumber}
                          </p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={closeModal}
                        className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                        aria-label="إغلاق"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>

                    <form onSubmit={handleSubmit} className="flex flex-col">
                      <div className="max-h-[min(70dvh,640px)] space-y-4 overflow-y-auto px-6 py-5">
                        <div>
                          <label className="mb-1.5 block text-sm font-medium text-gray-800">لغة الخطاب</label>
                          <select
                            value={form.language}
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                language: e.target.value as LetterLanguage,
                              }))
                            }
                            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          >
                            <option value={LetterLanguage.AR}>العربية</option>
                            <option value={LetterLanguage.EN}>English</option>
                          </select>
                        </div>

                        <div>
                          <label className="mb-1.5 block text-sm font-medium text-gray-800">الشركة</label>
                          <select
                            value={form.companyEntity}
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                companyEntity: e.target.value as InternalCompanyEntity,
                              }))
                            }
                            disabled={Boolean(editingId)}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30 disabled:bg-gray-100 disabled:text-gray-600"
                          >
                            {INTERNAL_COMPANY_OPTIONS.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.labelAr}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="mb-1.5 block text-sm font-medium text-gray-800">المخاطب</label>
                          <input
                            type="text"
                            value={form.addressee}
                            onChange={(e) => setForm((f) => ({ ...f, addressee: e.target.value }))}
                            list="letter-addressee-suggestions"
                            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            placeholder={DEFAULT_LETTER_ADDRESSEE}
                          />
                          <datalist id="letter-addressee-suggestions">
                            {addresseeOptions.map((v) => (
                              <option key={v} value={v} />
                            ))}
                          </datalist>
                        </div>

                        <div>
                          <label className="mb-1.5 block text-sm font-medium text-gray-800">
                            العنوان <span className="text-red-600">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            value={form.title}
                            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          />
                        </div>

                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium text-gray-800">
                              الفقرات <span className="text-red-600">*</span>
                            </span>
                            <button
                              type="button"
                              onClick={addParagraph}
                              className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs font-semibold text-brand-dark hover:bg-gray-50"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              إضافة فقرة
                            </button>
                          </div>

                          {form.paragraphs.map((paragraph, index) => (
                            <div key={index} className="rounded-xl border border-gray-200 bg-gray-50/50 p-3">
                              <div className="mb-2 flex items-center justify-between gap-2">
                                <label className="text-sm text-gray-700">
                                  الفقرة {index + 1}
                                  {index === 0 ? <span className="text-red-600"> *</span> : null}
                                </label>
                                {form.paragraphs.length > 1 ? (
                                  <button
                                    type="button"
                                    onClick={() => removeParagraph(index)}
                                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                                    aria-label={`حذف الفقرة ${index + 1}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    حذف
                                  </button>
                                ) : null}
                              </div>
                              <textarea
                                required={index === 0}
                                rows={4}
                                value={paragraph}
                                onChange={(e) => updateParagraph(index, e.target.value)}
                                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                              />
                            </div>
                          ))}
                        </div>

                        <div>
                          <label className="mb-1.5 block text-sm font-medium text-gray-800">
                            الخاتمة (اختياري)
                          </label>
                          <textarea
                            rows={2}
                            value={form.closing}
                            onChange={(e) => setForm((f) => ({ ...f, closing: e.target.value }))}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          />
                        </div>

                        <div className="rounded-xl border border-gray-200 bg-gray-50/80 p-4">
                          <label className="flex cursor-pointer items-center gap-2">
                            <input
                              type="checkbox"
                              checked={form.includeSignature}
                              onChange={(e) =>
                                setForm((f) => ({
                                  ...f,
                                  includeSignature: e.target.checked,
                                }))
                              }
                              className="h-4 w-4 rounded border-gray-300 text-brand-dark focus:ring-brand-light"
                            />
                            <span className="text-sm font-medium text-gray-800">إضافة الاسم والتوقيع</span>
                          </label>

                          {form.includeSignature ? (
                            <div className="mt-4 space-y-3">
                              <div>
                                <label className="mb-1.5 block text-sm text-gray-700">الاسم (اختياري)</label>
                                <input
                                  type="text"
                                  value={form.signerName}
                                  onChange={(e) => setForm((f) => ({ ...f, signerName: e.target.value }))}
                                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                />
                              </div>
                              <div>
                                <label className="mb-1.5 block text-sm text-gray-700">المنصب (اختياري)</label>
                                <input
                                  type="text"
                                  value={form.signerPosition}
                                  onChange={(e) =>
                                    setForm((f) => ({ ...f, signerPosition: e.target.value }))
                                  }
                                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                />
                              </div>
                            </div>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-3 border-t border-gray-200 px-6 py-4">
                        <button
                          type="button"
                          onClick={closeModal}
                          className="rounded-lg px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100"
                        >
                          إلغاء
                        </button>
                        <button
                          type="submit"
                          disabled={saving}
                          className="inline-flex items-center gap-2 rounded-xl bg-brand-dark px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark/90 disabled:opacity-50"
                        >
                          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                          {editingId ? "حفظ التعديلات" : "حفظ وإنشاء PDF"}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </div>
            </div>,
            portalTarget,
          )
        : null}
    </div>
  );
}
