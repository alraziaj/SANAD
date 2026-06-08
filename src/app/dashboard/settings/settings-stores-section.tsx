"use client";

import { createStore, deleteStore, getStores, updateStore } from "@/backend/actions/store-actions";
import type { Store } from "@/generated/prisma/browser";
import { MapPin, Pencil, Plus, Trash2, Warehouse, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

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

type Props = {
  initialStores: Store[];
  approvedCountries: string[];
};

export function SettingsStoresSection({ initialStores, approvedCountries }: Props) {
  const router = useRouter();
  const [stores, setStores] = useState(initialStores);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<FormDraft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    setStores(initialStores);
  }, [initialStores]);

  const countryOptions = useMemo(() => {
    const set = new Set(approvedCountries);
    for (const s of stores) {
      const c = s.country?.trim();
      if (c) set.add(c);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "ar"));
  }, [approvedCountries, stores]);

  function openNew() {
    setEditingId(null);
    setDraft(emptyDraft());
    setMessage(null);
    setModalOpen(true);
  }

  function openEdit(s: Store) {
    setEditingId(s.id);
    setDraft(draftFromStore(s));
    setMessage(null);
    setModalOpen(true);
  }

  async function refresh() {
    const r = await getStores();
    if (r.success) setStores(r.data);
    router.refresh();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (approvedCountries.length === 0) {
      setMessage({ kind: "err", text: "فعّل دولة واحدة على الأقل من تاب الدول المعتمدة." });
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
      const r = editingId
        ? await updateStore(editingId, payload)
        : await createStore(payload);
      if (!r.success) {
        setMessage({ kind: "err", text: r.error });
        return;
      }
      setModalOpen(false);
      setMessage({ kind: "ok", text: editingId ? "تم تحديث المستودع." : "تم إضافة المستودع." });
      await refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(s: Store) {
    if (!window.confirm(`حذف المستودع «${s.name}»؟ سيتم إلغاء ربط الفواتير به.`)) return;
    setMessage(null);
    const r = await deleteStore(s.id);
    if (!r.success) {
      setMessage({ kind: "err", text: r.error });
      return;
    }
    setMessage({ kind: "ok", text: "تم حذف المستودع." });
    await refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-brand-dark">المستودعات</h2>
          <p className="mt-1 text-sm text-gray-600">
            إدارة مواقع التخزين. ربط الفواتير بالمستودعات يتم من تاب الشحنات.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent"
        >
          <Plus className="h-4 w-4" aria-hidden />
          إضافة مستودع
        </button>
      </div>

      {approvedCountries.length === 0 ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          أضف دولاً معتمدة أولاً من تاب «الدول المعتمدة» قبل إنشاء مستودعات.
        </p>
      ) : null}

      {message ? (
        <p
          className={`rounded-lg px-3 py-2 text-sm ${
            message.kind === "ok" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"
          }`}
        >
          {message.text}
        </p>
      ) : null}

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="border-b border-gray-200 bg-gray-50 text-gray-700">
            <tr>
              <th className="px-4 py-2.5 text-start font-semibold">الاسم</th>
              <th className="px-4 py-2.5 text-start font-semibold">الدولة</th>
              <th className="px-4 py-2.5 text-start font-semibold">المدينة</th>
              <th className="px-4 py-2.5 text-start font-semibold">الخريطة</th>
              <th className="px-4 py-2.5 text-start font-semibold">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {stores.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-gray-500">
                  لا توجد مستودعات بعد.
                </td>
              </tr>
            ) : (
              stores.map((s) => (
                <tr key={s.id} className="hover:bg-gray-50/80">
                  <td className="px-4 py-3 font-semibold text-gray-900">{s.name}</td>
                  <td className="px-4 py-3 text-gray-800">{s.country}</td>
                  <td className="px-4 py-3 text-gray-800">{s.city}</td>
                  <td className="px-4 py-3">
                    <a
                      href={s.googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-brand-light hover:underline"
                    >
                      <MapPin className="h-4 w-4" aria-hidden />
                      فتح
                    </a>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="rounded-lg border border-gray-300 p-2 text-gray-600 hover:bg-gray-50"
                        aria-label="تعديل"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(s)}
                        className="rounded-lg border border-red-200 p-2 text-red-600 hover:bg-red-50"
                        aria-label="حذف"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modalOpen ? (
        <div className="fixed inset-0 z-[2147483646] flex items-center justify-center p-4" dir="rtl" lang="ar">
          <button
            type="button"
            className="absolute inset-0 bg-slate-900/55"
            aria-label="إغلاق"
            onClick={() => setModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-lg font-bold text-brand-dark">
                <Warehouse className="h-5 w-5 text-brand-light" aria-hidden />
                {editingId ? "تعديل مستودع" : "مستودع جديد"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">اسم المستودع</label>
                <input
                  value={draft.name}
                  onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">الدولة</label>
                <select
                  value={draft.country}
                  onChange={(e) => setDraft((d) => ({ ...d, country: e.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2"
                  required
                >
                  <option value="">— اختر —</option>
                  {countryOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">المدينة</label>
                <input
                  value={draft.city}
                  onChange={(e) => setDraft((d) => ({ ...d, city: e.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">رابط Google Maps</label>
                <input
                  value={draft.googleMapsUrl}
                  onChange={(e) => setDraft((d) => ({ ...d, googleMapsUrl: e.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-sm"
                  dir="ltr"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">ملاحظات</label>
                <textarea
                  value={draft.notes}
                  onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
                  rows={2}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {saving ? "جاري الحفظ…" : "حفظ"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
