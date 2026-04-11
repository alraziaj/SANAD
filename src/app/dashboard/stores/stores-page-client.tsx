"use client";

import {
  createStore,
  deleteStore,
  getInvoicesForStore,
  getStores,
  updateStore,
} from "@/backend/actions/store-actions";
import type { Store } from "@/generated/prisma/browser";
import { InvoiceStatus } from "@/generated/prisma/enums";
import { DashboardActionsMenu } from "@/components/dashboard/dashboard-actions-menu";
import { useDashboardModalOverlay } from "@/components/dashboard/dashboard-modal-context";
import { formatDate, formatDecimal } from "@/frontend/format";
import { FileText, Loader2, MapPin, Pencil, Plus, Trash2, Warehouse, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

type FormDraft = {
  name: string;
  country: string;
  city: string;
  googleMapsUrl: string;
  notes: string;
};

function emptyDraft(): FormDraft {
  return { name: "", country: "", city: "", googleMapsUrl: "", notes: "" };
}

function draftFromStore(s: Store): FormDraft {
  return {
    name: s.name,
    country: s.country,
    city: s.city,
    googleMapsUrl: s.googleMapsUrl,
    notes: s.notes ?? "",
  };
}

type StoreWithCount = Store & {
  _count: { invoices: number };
};

type Props = {
  initialStores: StoreWithCount[];
  operatingCountries: string[];
};

function invoiceStatusLabelAr(s: InvoiceStatus): string {
  switch (s) {
    case InvoiceStatus.PAID:
      return "مدفوعة";
    case InvoiceStatus.CANCELLED:
      return "ملغاة";
    case InvoiceStatus.OVERDUE:
      return "متأخرة";
    case InvoiceStatus.DRAFT:
      return "مسودة";
    case InvoiceStatus.SENT:
      return "مرسلة";
    case InvoiceStatus.VIEWED:
      return "تمت المشاهدة";
    case InvoiceStatus.PARTIALLY_PAID:
      return "مدفوعة جزئياً";
    default:
      return s;
  }
}

export function StoresPageClient({ initialStores, operatingCountries }: Props) {
  const { setFullscreenModalOpen } = useDashboardModalOverlay();
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [stores, setStores] = useState<StoreWithCount[]>(initialStores);
  const [countryFilter, setCountryFilter] = useState<string>("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<FormDraft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [invoicesModal, setInvoicesModal] = useState<null | {
    title: string;
    loading: boolean;
    rows: Array<{
      id: string;
      invoiceNumber: string;
      issueDate: Date;
      status: InvoiceStatus;
      total: number;
      currency: string;
      amountPaid: number;
      client: { name: string; company: string | null };
    }>;
  }>(null);

  const actionIcon = "h-5 w-5 shrink-0";

  useEffect(() => {
    setPortalTarget(document.getElementById("dashboard-modal-root") ?? document.body);
  }, []);

  useEffect(() => {
    setFullscreenModalOpen(modalOpen);
    if (modalOpen) {
      document.documentElement.style.overflow = "hidden";
    } else {
      document.documentElement.style.overflow = "";
    }
    return () => {
      document.documentElement.style.overflow = "";
      setFullscreenModalOpen(false);
    };
  }, [modalOpen, setFullscreenModalOpen]);

  async function refreshList() {
    const r = await getStores();
    if (r.success) setStores(r.data as StoreWithCount[]);
  }

  async function openStoreInvoices(s: StoreWithCount) {
    setInvoicesModal({ title: s.name, loading: true, rows: [] });
    const r = await getInvoicesForStore(s.id);
    if (!r.success) {
      alert(r.error);
      setInvoicesModal(null);
      return;
    }
    setInvoicesModal({ title: s.name, loading: false, rows: r.data.invoices });
  }

  const filteredStores = useMemo(() => {
    const c = countryFilter.trim();
    if (!c) return stores;
    return stores.filter((s) => s.country.trim() === c);
  }, [countryFilter, stores]);

  /** فلتر الجدول: الدول المعتمدة + أي دولة ظهرت في سجلات قديمة */
  const availableCountries = useMemo(() => {
    const set = new Set<string>(operatingCountries);
    for (const s of stores) {
      const co = (s.country ?? "").trim();
      if (co) set.add(co);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "ar"));
  }, [stores, operatingCountries]);

  function openCreate() {
    setEditingId(null);
    setDraft(emptyDraft());
    setFormError("");
    setModalOpen(true);
  }

  function openEdit(s: StoreWithCount) {
    setEditingId(s.id);
    setDraft(draftFromStore(s));
    setFormError("");
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditingId(null);
    setFormError("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    if (operatingCountries.length === 0) {
      setFormError("أضف دولاً معتمدة من الإعدادات قبل إضافة مستودع.");
      return;
    }
    if (!draft.name.trim()) {
      setFormError("أدخل اسم المستودع.");
      return;
    }
    if (!draft.country.trim()) {
      setFormError("اختر الدولة.");
      return;
    }
    if (!draft.city.trim()) {
      setFormError("أدخل المدينة.");
      return;
    }
    if (!draft.googleMapsUrl.trim()) {
      setFormError("أدخل رابط خرائط Google.");
      return;
    }

    const payload = {
      name: draft.name.trim(),
      country: draft.country.trim(),
      city: draft.city.trim(),
      googleMapsUrl: draft.googleMapsUrl.trim(),
      notes: draft.notes.trim() || undefined,
    };

    setSaving(true);
    try {
      if (editingId) {
        const r = await updateStore(editingId, payload);
        if (!r.success) {
          setFormError(r.error);
          return;
        }
      } else {
        const r = await createStore(payload);
        if (!r.success) {
          setFormError(r.error);
          return;
        }
      }
      closeModal();
      await refreshList();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(s: StoreWithCount) {
    if (!window.confirm(`حذف المستودع «${s.name}» (${s.city})؟ لا يمكن التراجع.`)) return;
    setRowBusy(s.id);
    try {
      const r = await deleteStore(s.id);
      if (!r.success) {
        alert(r.error);
        return;
      }
      await refreshList();
    } finally {
      setRowBusy(null);
    }
  }

  return (
    <div dir="rtl" lang="ar">
      <div className="sticky top-16 z-20 -mx-3 bg-gray-50/95 px-3 pb-3 pt-1 backdrop-blur md:static md:mx-0 md:bg-transparent md:px-0 md:pb-0 md:pt-0 md:backdrop-blur-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-brand-dark">المستودعات</h1>
          <button
            type="button"
            onClick={openCreate}
            className="group relative inline-flex items-center gap-3 overflow-hidden rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-brand-dark shadow-sm transition-[border-color,box-shadow,transform] hover:-translate-y-px hover:border-gray-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-light/35 focus-visible:ring-offset-2"
          >
          <span className="pointer-events-none absolute inset-y-0 start-0 w-12 bg-gray-50" aria-hidden />
          <span
            className="pointer-events-none absolute inset-y-2 start-11 border-e border-dashed border-gray-300"
            aria-hidden
          />
          <span
            className="pointer-events-none absolute start-11 top-0 size-4 -translate-y-1/2 rounded-full bg-gray-50 ring-1 ring-gray-200"
            aria-hidden
          />
          <span
            className="pointer-events-none absolute start-11 bottom-0 size-4 translate-y-1/2 rounded-full bg-gray-50 ring-1 ring-gray-200"
            aria-hidden
          />

          <span className="relative inline-flex size-9 items-center justify-center rounded-xl bg-brand-light text-white shadow-sm" aria-hidden>
            <Warehouse className="h-5 w-5" strokeWidth={2.25} />
          </span>
          <span className="relative inline-flex items-center gap-1.5 whitespace-nowrap">
            <Plus className="h-4 w-4 text-brand-light" strokeWidth={2.75} aria-hidden />
            إضافة مستودع
          </span>
          </button>
        </div>
      </div>

      {operatingCountries.length === 0 ? (
        <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          لا توجد دول معتمدة في الإعدادات. أضف دول التشغيل من «الإعدادات» لتتمكن من تسجيل المستودعات.
        </p>
      ) : null}

      {/* Desktop: table */}
      <div className="mt-6 hidden w-full min-w-0 overflow-x-hidden rounded-xl border border-gray-200 bg-white shadow-sm md:block">
        <table className="w-full min-w-0 table-fixed divide-y divide-gray-200 text-sm [&_th]:break-words [&_td]:break-words">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">اسم المستودع</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الدولة</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">المدينة</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">خرائط Google</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">ملاحظات</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الإجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filteredStores.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-gray-500">
                  لا توجد مستودعات بعد. اضغط «إضافة مستودع» للبدء.
                </td>
              </tr>
            ) : (
              filteredStores.map((s) => {
                const busy = rowBusy === s.id;
                return (
                  <tr key={s.id} className="hover:bg-gray-50/80">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-gray-900">{s.name}</div>
                      <div className="mt-0.5 text-[11px] text-gray-500">
                        فواتير مرتبطة:{" "}
                        <span className="tabular-nums font-medium text-gray-700">{s._count.invoices}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-900">{s.country}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">{s.city}</td>
                    <td className="px-4 py-3">
                      <a
                        href={s.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-brand-light underline-offset-2 hover:underline"
                        dir="ltr"
                        lang="en"
                      >
                        <MapPin className="h-4 w-4 shrink-0" aria-hidden />
                        فتح الخريطة
                      </a>
                    </td>
                    <td className="max-w-[14rem] px-4 py-3 text-gray-700">
                      {s.notes?.trim() ? (
                        <span className="line-clamp-2" title={s.notes}>
                          {s.notes}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-start">
                        <DashboardActionsMenu
                          items={[
                            {
                              id: "invoices",
                              label: "فواتير المستودع",
                              icon: <FileText className={actionIcon} strokeWidth={2.25} aria-hidden />,
                              onClick: () => void openStoreInvoices(s),
                              disabled: busy,
                            },
                            {
                              id: "map",
                              label: "فتح الخريطة",
                              icon: <MapPin className={actionIcon} strokeWidth={2.25} aria-hidden />,
                              onClick: () => {
                                window.open(s.googleMapsUrl, "_blank", "noopener,noreferrer");
                              },
                            },
                            {
                              id: "edit",
                              label: "تعديل",
                              icon: <Pencil className={actionIcon} strokeWidth={2.25} aria-hidden />,
                              onClick: () => openEdit(s),
                              disabled: busy,
                            },
                            {
                              id: "delete",
                              label: "حذف",
                              icon: busy ? (
                                <Loader2 className={`${actionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                              ) : (
                                <Trash2 className={actionIcon} strokeWidth={2.25} aria-hidden />
                              ),
                              onClick: () => void handleDelete(s),
                              disabled: busy,
                              danger: true,
                            },
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

      </div>

      {/* Mobile: cards (directly in main view) */}
      <div className="mt-6 md:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 shadow-sm">
          <label className="text-sm font-medium text-gray-700">الدولة</label>
          <select
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="h-10 rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
            disabled={operatingCountries.length === 0}
          >
            <option value="">الكل</option>
            {availableCountries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {filteredStores.length === 0 ? (
          <div className="mt-3 rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-10 text-center text-sm text-gray-600">
            لا توجد مستودعات بعد. اضغط «إضافة مستودع» للبدء.
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            {filteredStores.map((s) => {
              const busy = rowBusy === s.id;
              return (
                <article key={s.id} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                      <div className="min-w-0">
                        <p className="text-xs text-gray-500">اسم المستودع</p>
                        <p className="truncate text-base font-bold text-brand-dark">{s.name}</p>
                        <p className="mt-1 text-[11px] text-gray-500">
                          فواتير مرتبطة:{" "}
                          <span className="font-semibold tabular-nums text-gray-800">{s._count.invoices}</span>
                        </p>
                        <p className="mt-2 text-xs text-gray-500">الدولة</p>
                        <p className="truncate text-sm font-semibold text-gray-900">{s.country}</p>
                        <p className="mt-1 text-xs text-gray-500">المدينة</p>
                        <p className="truncate text-sm font-semibold text-gray-900">{s.city}</p>
                      </div>

                      <div className="mt-3 rounded-xl bg-gray-50 px-3 py-2">
                        <p className="text-[11px] text-gray-500">ملاحظات</p>
                        <p className="mt-0.5 line-clamp-3 text-sm text-gray-900">{s.notes?.trim() ? s.notes : "—"}</p>
                      </div>

                      <div className="mt-3 flex justify-start">
                        <DashboardActionsMenu
                          items={[
                            {
                              id: "invoices",
                              label: "فواتير المستودع",
                              icon: <FileText className={actionIcon} strokeWidth={2.25} aria-hidden />,
                              onClick: () => void openStoreInvoices(s),
                              disabled: busy,
                            },
                            {
                              id: "map",
                              label: "فتح الخريطة",
                              icon: <MapPin className={actionIcon} strokeWidth={2.25} aria-hidden />,
                              onClick: () => {
                                window.open(s.googleMapsUrl, "_blank", "noopener,noreferrer");
                              },
                            },
                            {
                              id: "edit",
                              label: "تعديل",
                              icon: <Pencil className={actionIcon} strokeWidth={2.25} aria-hidden />,
                              onClick: () => openEdit(s),
                              disabled: busy,
                            },
                            {
                              id: "delete",
                              label: "حذف",
                              icon: busy ? (
                                <Loader2 className={`${actionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                              ) : (
                                <Trash2 className={actionIcon} strokeWidth={2.25} aria-hidden />
                              ),
                              onClick: () => void handleDelete(s),
                              disabled: busy,
                              danger: true,
                            },
                          ]}
                        />
                      </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {modalOpen && portalTarget
        ? createPortal(
            <div
              className="fixed inset-0"
              style={{ zIndex: 2147483647 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="store-modal-title"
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
                <div className="flex min-h-[100dvh] justify-center px-4 py-6 sm:items-center sm:px-8 sm:py-10">
                  <div
                    className="relative my-auto flex w-full max-w-lg min-h-0 shrink-0 flex-col overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-2xl shadow-slate-900/20 ring-1 ring-white/60 sm:my-4"
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    <div className="flex shrink-0 items-center justify-between border-b border-gray-200 bg-gradient-to-l from-white to-gray-50/90 px-6 py-5">
                      <h2 id="store-modal-title" className="text-lg font-bold text-brand-dark">
                        {editingId ? "تعديل مستودع" : "مستودع جديد"}
                      </h2>
                      <button
                        type="button"
                        onClick={closeModal}
                        className="rounded-lg p-2 text-gray-500 transition-colors hover:bg-gray-100"
                        aria-label="إغلاق"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>

                    <form
                      onSubmit={(e) => void handleSubmit(e)}
                      className="flex max-h-[min(85dvh,calc(100dvh-2rem))] flex-col"
                    >
                      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-6 py-5 [scrollbar-gutter:stable]">
                        <div>
                          <label className="mb-1 block text-sm font-medium text-gray-700">
                            اسم المستودع <span className="text-red-500">*</span>
                          </label>
                          <input
                            value={draft.name}
                            onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            placeholder="مثال: مستودع الرياض الرئيسي"
                            maxLength={120}
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-sm font-medium text-gray-700">
                            الدولة <span className="text-red-500">*</span>
                          </label>
                          <p className="mb-1.5 text-xs text-gray-500">من الدول المعتمدة في الإعدادات فقط.</p>
                          <select
                            value={draft.country}
                            onChange={(e) => setDraft((d) => ({ ...d, country: e.target.value }))}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            disabled={operatingCountries.length === 0}
                          >
                            <option value="">— اختر الدولة —</option>
                            {operatingCountries.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-sm font-medium text-gray-700">
                            المدينة <span className="text-red-500">*</span>
                          </label>
                          <input
                            value={draft.city}
                            onChange={(e) => setDraft((d) => ({ ...d, city: e.target.value }))}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            placeholder="اسم المدينة"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-sm font-medium text-gray-700">
                            رابط الموقع (Google Maps) <span className="text-red-500">*</span>
                          </label>
                          <input
                            value={draft.googleMapsUrl}
                            onChange={(e) => setDraft((d) => ({ ...d, googleMapsUrl: e.target.value }))}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 font-mono text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            placeholder="https://maps.google.com/… أو رابط قصير"
                            dir="ltr"
                            lang="en"
                          />
                          <p className="mt-1 text-xs text-gray-500">
                            انسخ الرابط من تطبيق أو متصفح خرائط Google (يشمل الروابط القصيرة مثل goo.gl).
                          </p>
                        </div>
                        <div>
                          <label className="mb-1 block text-sm font-medium text-gray-700">ملاحظات</label>
                          <textarea
                            value={draft.notes}
                            onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
                            rows={3}
                            className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            placeholder="اختياري"
                          />
                        </div>
                        {formError ? <p className="text-sm text-red-600">{formError}</p> : null}
                      </div>
                      <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-gray-200 bg-white px-6 py-5">
                        <button
                          type="button"
                          onClick={closeModal}
                          className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                        >
                          إلغاء
                        </button>
                        <button
                          type="submit"
                          disabled={saving}
                          className="rounded-lg bg-brand-light px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                        >
                          {saving ? "جاري الحفظ…" : "حفظ"}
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

      {invoicesModal && portalTarget
        ? createPortal(
            <div
              className="fixed inset-0"
              style={{ zIndex: 2147483647 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="store-invoices-title"
              dir="rtl"
              lang="ar"
            >
              <div
                className="fixed inset-0 z-0"
                style={{
                  backgroundColor: "rgba(15, 23, 42, 0.58)",
                  backdropFilter: "blur(8px)",
                }}
                aria-hidden
                onClick={() => setInvoicesModal(null)}
              />
              <div className="fixed inset-0 z-10 flex items-center justify-center overflow-y-auto p-4">
                <div
                  className="relative w-full max-w-3xl overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl"
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <div className="flex shrink-0 items-center justify-between border-b border-gray-200 bg-gradient-to-l from-white to-gray-50/90 px-5 py-4">
                    <div>
                      <h2 id="store-invoices-title" className="text-lg font-bold text-brand-dark">
                        فواتير المستودع
                      </h2>
                      <p className="mt-0.5 text-sm text-gray-600">{invoicesModal.title}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInvoicesModal(null)}
                      className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                      aria-label="إغلاق"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  <div className="max-h-[min(70dvh,calc(100dvh-8rem))] overflow-auto px-4 py-4">
                    {invoicesModal.loading ? (
                      <div className="flex justify-center py-12">
                        <Loader2 className="size-8 animate-spin text-brand-light" aria-hidden />
                      </div>
                    ) : invoicesModal.rows.length === 0 ? (
                      <p className="py-8 text-center text-sm text-gray-600">
                        لا توجد فواتير مرتبطة بهذا المستودع. اربط الفاتورة من نموذج إضافة / تعديل الفاتورة (حقل «المستودع»).
                      </p>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-gray-200">
                        <table className="w-full min-w-[640px] text-sm">
                          <thead className="bg-gray-50">
                            <tr>
                              <th className="px-3 py-2 text-start font-semibold text-gray-700">رقم الفاتورة</th>
                              <th className="px-3 py-2 text-start font-semibold text-gray-700">التاريخ</th>
                              <th className="px-3 py-2 text-start font-semibold text-gray-700">العميل</th>
                              <th className="px-3 py-2 text-start font-semibold text-gray-700">الحالة</th>
                              <th className="px-3 py-2 text-start font-semibold text-gray-700">الإجمالي</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {invoicesModal.rows.map((inv) => (
                              <tr key={inv.id} className="hover:bg-gray-50/80">
                                <td className="px-3 py-2 font-mono font-medium text-gray-900" dir="ltr" lang="en">
                                  {inv.invoiceNumber}
                                </td>
                                <td className="px-3 py-2 text-gray-800">{formatDate(inv.issueDate)}</td>
                                <td className="px-3 py-2 text-gray-800">
                                  {inv.client.name}
                                  {inv.client.company?.trim() ? (
                                    <span className="text-gray-500"> — {inv.client.company}</span>
                                  ) : null}
                                </td>
                                <td className="px-3 py-2 text-gray-800">{invoiceStatusLabelAr(inv.status)}</td>
                                <td className="px-3 py-2 tabular-nums text-gray-900" dir="ltr" lang="en">
                                  {formatDecimal(inv.total, 2)} {inv.currency}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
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
