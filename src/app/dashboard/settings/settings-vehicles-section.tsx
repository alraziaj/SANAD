"use client";

import { createVehicle, deleteVehicle, updateVehicle } from "@/backend/actions/vehicle-actions";
import type { Vehicle } from "@/generated/prisma/browser";
import { Pencil, Plus, Trash2, Truck, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

function parseCountries(json: unknown): string[] {
  if (!Array.isArray(json)) return [];
  return json.filter((x): x is string => typeof x === "string");
}

type Props = {
  initialVehicles: Vehicle[];
  approvedCountries: string[];
};

type FormState = {
  driverName: string;
  vehicleType: string;
  phone: string;
  plate: string;
  countries: string[];
};

const emptyForm = (): FormState => ({
  driverName: "",
  vehicleType: "",
  phone: "",
  plate: "",
  countries: [],
});

export function SettingsVehiclesSection({ initialVehicles, approvedCountries }: Props) {
  const router = useRouter();
  const [vehicles, setVehicles] = useState(initialVehicles);
  useEffect(() => {
    setVehicles(initialVehicles);
  }, [initialVehicles]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const countrySet = useMemo(() => new Set(approvedCountries), [approvedCountries]);

  function openNew() {
    setEditingId(null);
    setForm(emptyForm());
    setMessage(null);
    setModalOpen(true);
  }

  function openEdit(v: Vehicle) {
    setEditingId(v.id);
    setForm({
      driverName: v.driverName,
      vehicleType: v.vehicleType,
      phone: v.phone,
      plate: v.plate,
      countries: parseCountries(v.countries),
    });
    setMessage(null);
    setModalOpen(true);
  }

  function toggleCountry(c: string) {
    setForm((prev) => ({
      ...prev,
      countries: prev.countries.includes(c) ? prev.countries.filter((x) => x !== c) : [...prev.countries, c],
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const payload = {
        driverName: form.driverName.trim(),
        vehicleType: form.vehicleType.trim(),
        phone: form.phone.trim(),
        plate: form.plate.trim(),
        countries: form.countries.filter((x) => countrySet.has(x)),
      };
      if (payload.countries.length === 0) {
        setMessage({ kind: "err", text: "اختر دولة واحدة على الأقل من القائمة المعتمدة." });
        return;
      }
      if (editingId) {
        const r = await updateVehicle(editingId, payload);
        if (!r.success) {
          setMessage({ kind: "err", text: r.error });
          return;
        }
        setVehicles((prev) => prev.map((x) => (x.id === editingId ? r.data : x)));
      } else {
        const r = await createVehicle(payload);
        if (!r.success) {
          setMessage({ kind: "err", text: r.error });
          return;
        }
        setVehicles((prev) => [r.data, ...prev]);
      }
      setMessage({ kind: "ok", text: editingId ? "تم تحديث المركبة." : "تمت إضافة المركبة." });
      setModalOpen(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("حذف هذه المركبة؟")) return;
    setMessage(null);
    const r = await deleteVehicle(id);
    if (!r.success) {
      setMessage({ kind: "err", text: r.error });
      return;
    }
    setVehicles((prev) => prev.filter((x) => x.id !== id));
    router.refresh();
  }

  return (
    <section className="max-w-2xl rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-brand-dark">المركبات والسائقون</h2>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 rounded-lg bg-brand-light px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent"
        >
          <Plus className="h-4 w-4" aria-hidden />
          إضافة مركبة
        </button>
      </div>

      {approvedCountries.length === 0 ? (
        <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-900">
          أضف دولاً معتمدة من تبويب «الدول المعتمدة» قبل تسجيل المركبات.
        </p>
      ) : (
        <ul className="mt-4 space-y-2">
          {vehicles.length === 0 ? (
            <li className="rounded-lg border border-dashed border-gray-200 bg-gray-50 px-3 py-6 text-center text-sm text-gray-500">
              لا توجد مركبات بعد.
            </li>
          ) : (
            vehicles.map((v) => {
              const cc = parseCountries(v.countries);
              return (
                <li
                  key={v.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-gray-100 bg-gray-50/80 px-3 py-3"
                >
                  <div className="flex gap-3">
                    <div className="rounded-lg bg-white p-2 text-brand-dark ring-1 ring-gray-100">
                      <Truck className="h-5 w-5" aria-hidden />
                    </div>
                    <div>
                      <div className="font-semibold text-gray-900">{v.driverName}</div>
                      <div className="mt-0.5 text-xs text-gray-600">
                        {v.vehicleType} · {v.plate} · {v.phone}
                      </div>
                      {cc.length > 0 ? (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {cc.map((c) => (
                            <span
                              key={c}
                              className="rounded-md bg-white px-2 py-0.5 text-xs text-gray-700 ring-1 ring-gray-200"
                            >
                              {c}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(v)}
                      className="rounded-md p-2 text-brand-dark hover:bg-white"
                      aria-label="تعديل"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(v.id)}
                      className="rounded-md p-2 text-red-600 hover:bg-red-50"
                      aria-label="حذف"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              );
            })
          )}
        </ul>
      )}

      {message && !modalOpen ? (
        <p
          className={`mt-3 text-sm ${message.kind === "ok" ? "text-emerald-700" : "text-red-600"}`}
          role={message.kind === "err" ? "alert" : undefined}
        >
          {message.text}
        </p>
      ) : null}

      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            aria-label="إغلاق"
            onClick={() => setModalOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-lg font-semibold text-brand-dark">
                {editingId ? "تعديل مركبة" : "إضافة مركبة"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                aria-label="إغلاق"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">اسم السائق</label>
                <input
                  required
                  value={form.driverName}
                  onChange={(e) => setForm((p) => ({ ...p, driverName: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">نوع المركبة</label>
                <input
                  required
                  value={form.vehicleType}
                  onChange={(e) => setForm((p) => ({ ...p, vehicleType: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700">الهاتف</label>
                  <input
                    required
                    dir="ltr"
                    value={form.phone}
                    onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">لوحة المركبة</label>
                  <input
                    required
                    value={form.plate}
                    onChange={(e) => setForm((p) => ({ ...p, plate: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <p className="text-sm font-medium text-gray-700">الدول التي يعمل بها الناقل</p>
                <p className="mt-1 text-xs text-gray-500">يظهر في رحلات الشحن فقط إذا غطت المسار (من وإلى).</p>
                <div className="mt-2 max-h-40 space-y-2 overflow-y-auto rounded-lg border border-gray-200 p-3">
                  {approvedCountries.map((c) => (
                    <label key={c} className="flex cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={form.countries.includes(c)}
                        onChange={() => toggleCountry(c)}
                        className="rounded border-gray-300"
                      />
                      <span>{c}</span>
                    </label>
                  ))}
                </div>
              </div>

              {message && modalOpen ? (
                <p
                  className={`text-sm ${message.kind === "ok" ? "text-emerald-700" : "text-red-600"}`}
                  role={message.kind === "err" ? "alert" : undefined}
                >
                  {message.text}
                </p>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-brand-dark px-5 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                >
                  {saving ? "جاري الحفظ…" : editingId ? "حفظ التعديلات" : "إضافة"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </section>
  );
}
