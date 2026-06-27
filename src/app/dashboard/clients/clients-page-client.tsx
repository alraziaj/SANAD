"use client";

import {
  createClient,
  deleteClient,
  getClients,
  updateClient,
} from "@/backend/actions/client-actions";
import type { Client } from "@/generated/prisma/browser";
import { ClientType, ClientLanguage, InternalCompanyEntity } from "@/generated/prisma/enums";
import { DashboardActionsMenu } from "@/components/dashboard/dashboard-actions-menu";
import { useDashboardModalOverlay } from "@/components/dashboard/dashboard-modal-context";
import { formatNumber } from "@/frontend/format";
import { normalizeArabic } from "@/frontend/arabic-search";
import {
  INTERNAL_COMPANY_OPTIONS,
} from "@/frontend/constants/internal-companies";
import { Loader2, Pencil, Plus, Search, Trash2, Users, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

export type ClientListRow = Client & {
  _count: { invoices: number; quotes: number; shipments: number };
};

const CLIENT_TYPE_OPTIONS: { value: ClientType; label: string }[] = [
  { value: ClientType.COMPANY, label: "شركة" },
  { value: ClientType.INDIVIDUAL, label: "فرد" },
  { value: ClientType.GOVERNMENT, label: "جهة حكومية" },
  { value: ClientType.ORGANIZATION, label: "مؤسسة" },
];

function clientTypeLabelAr(t: ClientType): string {
  return CLIENT_TYPE_OPTIONS.find((o) => o.value === t)?.label ?? t;
}

function clientTypeBadgeClass(t: ClientType): string {
  switch (t) {
    case ClientType.COMPANY:
      return "bg-sky-100 text-sky-900 ring-sky-200/80";
    case ClientType.INDIVIDUAL:
      return "bg-slate-100 text-slate-800 ring-slate-200/80";
    case ClientType.GOVERNMENT:
      return "bg-violet-100 text-violet-900 ring-violet-200/80";
    case ClientType.ORGANIZATION:
      return "bg-teal-100 text-teal-900 ring-teal-200/80";
    default:
      return "bg-gray-100 text-gray-800 ring-gray-200/80";
  }
}

function totalDealings(c: ClientListRow): number {
  return c._count.invoices + c._count.quotes + c._count.shipments;
}

function clientErrorMessage(msg: string): string {
  if (msg.includes("Cannot delete client")) {
    return "لا يمكن حذف عميل مرتبط بفواتير أو عروض أسعار أو شحنات. احذف السجلات المرتبطة أولاً.";
  }
  return msg;
}

type FormDraft = {
  name: string;
  clientType: ClientType;
  language: ClientLanguage;
  company: string;
  email: string;
  phone: string;
  whatsapp: string;
  country: string;
  address: string;
  city: string;
  taxId: string;
  notes: string;
  linkedInternalCompany: InternalCompanyEntity | "";
};

function emptyDraft(): FormDraft {
  return {
    name: "",
    clientType: ClientType.COMPANY,
    language: ClientLanguage.AR,
    company: "",
    email: "",
    phone: "",
    whatsapp: "",
    country: "",
    address: "",
    city: "",
    taxId: "",
    notes: "",
    linkedInternalCompany: "",
  };
}

function draftFromClient(c: ClientListRow): FormDraft {
  return {
    name: c.name,
    clientType: c.clientType,
    language: c.language ?? ClientLanguage.AR,
    company: c.company ?? "",
    email: c.email ?? "",
    phone: c.phone ?? "",
    whatsapp: c.whatsapp ?? "",
    country: c.country ?? "",
    address: c.address ?? "",
    city: c.city ?? "",
    taxId: c.taxId ?? "",
    notes: c.notes ?? "",
    linkedInternalCompany: c.linkedInternalCompany ?? "",
  };
}

function toPayload(d: FormDraft) {
  return {
    name: d.name.trim(),
    clientType: d.clientType,
    language: d.language,
    company: d.company.trim() || null,
    email: d.email.trim() || null,
    phone: d.phone.trim() || null,
    whatsapp: d.whatsapp.trim() || null,
    country: d.country.trim() || null,
    address: d.address.trim() || null,
    city: d.city.trim() || null,
    taxId: d.taxId.trim() || null,
    notes: d.notes.trim() || null,
    linkedInternalCompany: d.linkedInternalCompany || null,
  };
}

type Props = {
  initialClients: ClientListRow[];
  operatingCountries: string[];
};

export function ClientsPageClient({ initialClients, operatingCountries }: Props) {
  const { setFullscreenModalOpen } = useDashboardModalOverlay();
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [clients, setClients] = useState(initialClients);
  const [nameFilter, setNameFilter] = useState("");
  const [countryFilter, setCountryFilter] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [sortByTransactions, setSortByTransactions] = useState<"" | "asc" | "desc">("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<FormDraft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const approvedCountries = operatingCountries;

  const takenInternalCompanies = useMemo(() => {
    const set = new Set<InternalCompanyEntity>();
    for (const c of clients) {
      if (c.linkedInternalCompany && c.id !== editingId) {
        set.add(c.linkedInternalCompany);
      }
    }
    return set;
  }, [clients, editingId]);

  const selectableInternalCompanies = useMemo(() => {
    return INTERNAL_COMPANY_OPTIONS.filter(
      (o) => !takenInternalCompanies.has(o.value) || draft.linkedInternalCompany === o.value,
    );
  }, [takenInternalCompanies, draft.linkedInternalCompany]);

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
    const r = await getClients({ limit: 500 });
    if (r.success) setClients(r.data.data as ClientListRow[]);
  }

  const filteredClients = useMemo(() => {
    let list = clients;

    if (countryFilter.trim()) {
      list = list.filter((x) => (x.country ?? "").trim() === countryFilter.trim());
    }

    if (typeFilter) {
      list = list.filter((x) => x.clientType === typeFilter);
    }

    if (nameFilter.trim()) {
      const q = normalizeArabic(nameFilter.trim());
      list = list.filter(
        (x) =>
          normalizeArabic(x.name).includes(q) ||
          normalizeArabic(x.company ?? "").includes(q) ||
          normalizeArabic(x.email ?? "").includes(q) ||
          normalizeArabic(x.phone ?? "").includes(q) ||
          normalizeArabic(x.whatsapp ?? "").includes(q),
      );
    }

    if (sortByTransactions === "asc" || sortByTransactions === "desc") {
      list = [...list].sort((a, b) => {
        const diff = totalDealings(a) - totalDealings(b);
        return sortByTransactions === "asc" ? diff : -diff;
      });
    }

    return list;
  }, [clients, countryFilter, typeFilter, nameFilter, sortByTransactions]);

  const hasActiveFilters = Boolean(
    nameFilter.trim() || countryFilter.trim() || typeFilter || sortByTransactions,
  );

  function clearFilters() {
    setNameFilter("");
    setCountryFilter("");
    setTypeFilter("");
    setSortByTransactions("");
  }

  const availableCountries = useMemo(() => {
    const set = new Set<string>();
    for (const c of clients) {
      const co = (c.country ?? "").trim();
      if (co) set.add(co);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "ar"));
  }, [clients]);

  function openCreate() {
    setEditingId(null);
    setDraft(emptyDraft());
    setFormError("");
    setModalOpen(true);
  }

  function openEdit(c: ClientListRow) {
    setEditingId(c.id);
    setDraft(draftFromClient(c));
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
    if (!draft.name.trim()) {
      setFormError("أدخل الاسم");
      return;
    }
    if (approvedCountries.length === 0) {
      setFormError("أضف دولاً معتمدة من الإعدادات قبل إضافة عميل.");
      return;
    }
    if (draft.country.trim() && !approvedCountries.includes(draft.country.trim())) {
      setFormError("اختر الدولة من القائمة المعتمدة في الإعدادات.");
      return;
    }
    const payload = toPayload(draft);
    setSaving(true);
    try {
      if (editingId) {
        const r = await updateClient(editingId, payload);
        if (!r.success) {
          setFormError(r.error);
          return;
        }
      } else {
        const r = await createClient(payload);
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

  async function handleDelete(c: ClientListRow) {
    if (!window.confirm(`حذف العميل «${c.name}»؟ لا يمكن التراجع.`)) return;
    setRowBusy(c.id);
    try {
      const r = await deleteClient(c.id);
      if (!r.success) {
        alert(clientErrorMessage(r.error));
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
          <h1 className="text-2xl font-bold text-brand-dark">العملاء</h1>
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
            <Users className="h-5 w-5" strokeWidth={2.25} />
          </span>
          <span className="relative inline-flex items-center gap-1.5 whitespace-nowrap">
            <Plus className="h-4 w-4 text-brand-light" strokeWidth={2.75} aria-hidden />
            إضافة عميل
          </span>
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={nameFilter}
            onChange={(e) => setNameFilter(e.target.value)}
            placeholder="ابحث بالاسم أو الشركة أو التواصل…"
            className={`h-10 w-full rounded-xl border border-gray-300 bg-white pe-9 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 sm:h-9 ${nameFilter ? "ps-9" : "ps-3"}`}
          />
          {nameFilter ? (
            <button
              type="button"
              onClick={() => setNameFilter("")}
              className="absolute start-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              aria-label="مسح البحث"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        <select
          value={countryFilter}
          onChange={(e) => setCountryFilter(e.target.value)}
          className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 sm:h-9 sm:w-auto"
        >
          <option value="">الدولة: الكل</option>
          {availableCountries.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 sm:h-9 sm:w-auto"
        >
          <option value="">النوع: الكل</option>
          {CLIENT_TYPE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>

        <select
          value={sortByTransactions}
          onChange={(e) => setSortByTransactions(e.target.value as "" | "asc" | "desc")}
          className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25 sm:h-9 sm:w-auto"
        >
          <option value="">الترتيب: الافتراضي</option>
          <option value="desc">المعاملات: الأكثر ← الأقل</option>
          <option value="asc">المعاملات: الأقل ← الأكثر</option>
        </select>

        {hasActiveFilters ? (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-3 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 sm:h-9"
          >
            <X className="h-4 w-4" />
            مسح الفلاتر
          </button>
        ) : null}
      </div>

      {/* Desktop: table */}
      <div className="mt-6 hidden w-full min-w-0 overflow-x-hidden rounded-xl border border-gray-200 bg-white shadow-sm md:block">
        <table className="w-full min-w-0 table-fixed divide-y divide-gray-200 text-sm [&_th]:break-words [&_td]:break-words">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الاسم</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">النوع</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">واتساب</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">البريد</th>
              <th
                className="px-4 py-3 text-start font-semibold text-gray-700"
                title="إجمالي السجلات: الفواتير + عروض الأسعار + الشحنات"
              >
                إجمالي المعاملات
              </th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الدولة</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الإجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filteredClients.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-gray-500">
                  {hasActiveFilters
                    ? "لا يوجد عملاء يطابقون الفلاتر المحددة."
                    : "لا يوجد عملاء بعد. اضغط «إضافة عميل» للبدء."}
                </td>
              </tr>
            ) : (
              filteredClients.map((c) => {
                const busy = rowBusy === c.id;
                const isGeneralClient = c.name.trim() === "عميل عام";
                return (
                  <tr key={c.id} className="hover:bg-gray-50/80">
                    <td className="px-4 py-3 text-gray-900">
                      <div className="font-medium">{c.name}</div>
                      {c.company ? (
                        <div className="mt-0.5 text-xs text-gray-500">{c.company}</div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      {isGeneralClient ? (
                        <span className="text-xs text-gray-400">—</span>
                      ) : (
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${clientTypeBadgeClass(c.clientType)}`}
                        >
                          {clientTypeLabelAr(c.clientType)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-gray-800" dir="ltr" lang="en">
                      {c.whatsapp?.trim() ? c.whatsapp : "—"}
                    </td>
                    <td className="max-w-[14rem] truncate px-4 py-3 text-gray-700" dir="ltr" lang="en">
                      {c.email?.trim() ? c.email : "—"}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-gray-900">
                      {formatNumber(totalDealings(c))}
                    </td>
                    <td className="px-4 py-3 text-gray-700">{c.country?.trim() ? c.country : "—"}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-start">
                        <DashboardActionsMenu
                          items={[
                            {
                              id: "edit",
                              label: "تعديل",
                              icon: <Pencil className={actionIcon} strokeWidth={2.25} aria-hidden />,
                              onClick: () => openEdit(c),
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
                              onClick: () => void handleDelete(c),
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

      {/* Mobile: cards */}
      <div className="mt-6 md:hidden">
        {filteredClients.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-10 text-center text-sm text-gray-600">
            {hasActiveFilters
              ? "لا يوجد عملاء يطابقون الفلاتر المحددة."
              : "لا يوجد عملاء بعد. اضغط «إضافة عميل» للبدء."}
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            {filteredClients.map((c) => {
              const busy = rowBusy === c.id;
              const isGeneralClient = c.name.trim() === "عميل عام";
              return (
                <article key={c.id} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold text-brand-dark">{c.name}</p>
                      {c.company ? <p className="mt-0.5 truncate text-xs text-gray-500">{c.company}</p> : null}
                    </div>
                    {isGeneralClient ? (
                      <span className="text-xs text-gray-400">—</span>
                    ) : (
                      <span
                        className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${clientTypeBadgeClass(c.clientType)}`}
                      >
                        {clientTypeLabelAr(c.clientType)}
                      </span>
                    )}
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                    <div className="rounded-xl bg-gray-50 px-3 py-2" dir="ltr" lang="en">
                      <p className="text-[11px] text-gray-500" dir="rtl" lang="ar">
                        واتساب
                      </p>
                      <p className="font-semibold text-gray-900">{c.whatsapp?.trim() ? c.whatsapp : "—"}</p>
                    </div>
                    <div className="rounded-xl bg-gray-50 px-3 py-2" dir="ltr" lang="en">
                      <p className="text-[11px] text-gray-500" dir="rtl" lang="ar">
                        البريد
                      </p>
                      <p className="truncate font-semibold text-gray-900">{c.email?.trim() ? c.email : "—"}</p>
                    </div>
                    <div className="rounded-xl bg-gray-50 px-3 py-2">
                      <p className="text-[11px] text-gray-500">إجمالي المعاملات</p>
                      <p className="font-semibold tabular-nums text-gray-900">{formatNumber(totalDealings(c))}</p>
                    </div>
                    <div className="rounded-xl bg-gray-50 px-3 py-2">
                      <p className="text-[11px] text-gray-500">الدولة</p>
                      <p className="font-semibold text-gray-900">{c.country?.trim() ? c.country : "—"}</p>
                    </div>
                  </div>

                  <div className="mt-3 flex justify-start">
                    <DashboardActionsMenu
                      items={[
                        {
                          id: "edit",
                          label: "تعديل",
                          icon: <Pencil className={actionIcon} strokeWidth={2.25} aria-hidden />,
                          onClick: () => openEdit(c),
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
                          onClick: () => void handleDelete(c),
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
              aria-labelledby="client-modal-title"
              dir="rtl"
              lang="ar"
            >
              {/* `fixed` scrim (not `absolute` inside a scrolling box) so blur/dim cover the full viewport while the form scrolls. */}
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
                  className="relative my-auto flex w-full max-w-md min-h-0 shrink-0 flex-col overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-2xl shadow-slate-900/20 ring-1 ring-white/60 sm:my-4"
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <div className="flex shrink-0 items-center justify-between border-b border-gray-200 bg-gradient-to-l from-white to-gray-50/90 px-6 py-5">
                    <h2 id="client-modal-title" className="text-lg font-bold text-brand-dark">
                      {editingId ? "تعديل عميل" : "عميل جديد"}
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
                          الاسم <span className="text-red-500">*</span>
                        </label>
                        <input
                          value={draft.name}
                          onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          placeholder="اسم العميل أو جهة الاتصال"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">النوع</label>
                        <select
                          value={draft.clientType}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, clientType: e.target.value as ClientType }))
                          }
                          className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                        >
                          {CLIENT_TYPE_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">لغة المراسلة</label>
                        <select
                          value={draft.language}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, language: e.target.value as ClientLanguage }))
                          }
                          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                        >
                          <option value={ClientLanguage.AR}>العربية</option>
                          <option value={ClientLanguage.EN}>الإنجليزية</option>
                        </select>
                        <p className="mt-1 text-xs text-gray-500">
                          تُستخدم لاختيار نسخة القالب (عربي/إنجليزي) عند إرسال البريد لهذا العميل.
                        </p>
                      </div>
                      {draft.name.trim() !== "عميل عام" ? (
                        <div>
                          <label className="mb-1 block text-sm font-medium text-gray-700">
                            الجهة المسجّلة (اختياري)
                          </label>
                          <select
                            value={draft.linkedInternalCompany}
                            onChange={(e) =>
                              setDraft((d) => ({
                                ...d,
                                linkedInternalCompany: e.target.value as InternalCompanyEntity | "",
                              }))
                            }
                            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          >
                            <option value="">— بدون —</option>
                            {selectableInternalCompanies.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.labelAr}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : null}
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          اسم المنشأة (اختياري)
                        </label>
                        <input
                          value={draft.company}
                          onChange={(e) => setDraft((d) => ({ ...d, company: e.target.value }))}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          placeholder="للشركات والمؤسسات"
                        />
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-sm font-medium text-gray-700">واتساب</label>
                          <input
                            value={draft.whatsapp}
                            onChange={(e) => setDraft((d) => ({ ...d, whatsapp: e.target.value }))}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            placeholder="+966…"
                            dir="ltr"
                            lang="en"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-sm font-medium text-gray-700">الهاتف</label>
                          <input
                            value={draft.phone}
                            onChange={(e) => setDraft((d) => ({ ...d, phone: e.target.value }))}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            placeholder="+966…"
                            dir="ltr"
                            lang="en"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">البريد الإلكتروني</label>
                        <input
                          type="email"
                          value={draft.email}
                          onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          placeholder="name@example.com"
                          dir="ltr"
                          lang="en"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">الدولة</label>
                        <select
                          value={draft.country}
                          onChange={(e) => setDraft((d) => ({ ...d, country: e.target.value }))}
                          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          disabled={approvedCountries.length === 0}
                        >
                          <option value="">
                            {approvedCountries.length === 0 ? "لا توجد دول معتمدة — افتح الإعدادات" : "— اختر الدولة —"}
                          </option>
                          {approvedCountries.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                          {draft.country?.trim() && !approvedCountries.includes(draft.country.trim()) ? (
                            <option value={draft.country}>{draft.country} (غير معتمدة)</option>
                          ) : null}
                        </select>
                        {approvedCountries.length === 0 ? (
                          <p className="mt-1 text-xs text-amber-700">
                            أضف الدول من{" "}
                            <a className="font-semibold underline hover:text-brand-dark" href="/dashboard/settings">
                              الإعدادات
                            </a>
                            .
                          </p>
                        ) : null}
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">العنوان</label>
                        <input
                          value={draft.address}
                          onChange={(e) => setDraft((d) => ({ ...d, address: e.target.value }))}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">المدينة</label>
                        <input
                          value={draft.city}
                          onChange={(e) => setDraft((d) => ({ ...d, city: e.target.value }))}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">الرقم الضريبي</label>
                        <input
                          value={draft.taxId}
                          onChange={(e) => setDraft((d) => ({ ...d, taxId: e.target.value }))}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          dir="ltr"
                          lang="en"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">ملاحظات</label>
                        <textarea
                          value={draft.notes}
                          onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
                          rows={3}
                          className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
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
    </div>
  );
}
