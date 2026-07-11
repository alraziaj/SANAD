"use client";

import type { Store } from "@/generated/prisma/browser";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AtSign,
  Briefcase,
  Camera,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Plus,
  Shield,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  createEmployee,
  deleteEmployee,
  listEmployees,
  updateEmployee,
  type EmployeeListRow,
} from "@/backend/actions/employee-actions";
import { isPlaceholderEmployeeEmail } from "@/backend/employee-email";

type PermissionKey =
  | "home"
  | "stats"
  | "clients"
  | "orders"
  | "quotations"
  | "invoices"
  | "purchases"
  | "purchase-orders"
  | "notes"
  | "shipments"
  | "stores"
  | "emails"
  | "letters"
  | "qr-code"
  | "trash"
  | "settings";

const PERMISSIONS: { key: PermissionKey; label: string }[] = [
  { key: "home", label: "الرئيسية" },
  { key: "stats", label: "الإحصائيات" },
  { key: "clients", label: "العملاء" },
  { key: "orders", label: "الطلبات" },
  { key: "quotations", label: "عروض الأسعار" },
  { key: "invoices", label: "الفواتير" },
  { key: "purchases", label: "المشتريات" },
  { key: "purchase-orders", label: "طلبات الشراء" },
  { key: "notes", label: "إشعار دائن/مدين" },
  { key: "shipments", label: "الشحنات" },
  { key: "stores", label: "المستودعات" },
  { key: "emails", label: "البريد الإلكتروني" },
  { key: "letters", label: "الخطابات" },
  { key: "qr-code", label: "رمز QR" },
  { key: "trash", label: "المحذوفات" },
  { key: "settings", label: "الإعدادات" },
];

type FormState = {
  name: string;
  email: string;
  password: string;
  username: string;
  position: string;
  placesOfWork: string[];
  workCountry: string;
  assignedStoreId: string;
  permissions: PermissionKey[];
  image: string | null;
};

const EMPTY: FormState = {
  name: "",
  email: "",
  password: "",
  username: "",
  position: "",
  placesOfWork: [],
  workCountry: "",
  assignedStoreId: "",
  permissions: [],
  image: null,
};

function isWarehouseKeeperForm(permissions: PermissionKey[]): boolean {
  return permissions.includes("stores");
}

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

export function EmployeesPageClient({
  initialEmployees,
  operatingCountries,
  stores,
}: {
  initialEmployees: EmployeeListRow[];
  operatingCountries: string[];
  stores: Store[];
}) {
  const [employees, setEmployees] = useState<EmployeeListRow[]>(initialEmployees);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function openAddDialog() {
    setEditingId(null);
    setForm(EMPTY);
    setAddOpen(true);
  }

  function openAddWarehouseKeeper() {
    setEditingId(null);
    setForm({
      ...EMPTY,
      position: "أمين مستودع",
      permissions: ["stores"],
    });
    setAddOpen(true);
  }

  function openEditDialog(emp: EmployeeListRow) {
    const perms = emp.permissions.filter((p): p is PermissionKey =>
      PERMISSIONS.some((x) => x.key === p),
    );
    const keeper = isWarehouseKeeperForm(perms);
    const places = emp.placeOfWork ? emp.placeOfWork.split(",").map((s) => s.trim()).filter(Boolean) : [];
    setEditingId(emp.id);
    setForm({
      name: emp.name,
      email: isPlaceholderEmployeeEmail(emp.email) ? "" : emp.email,
      password: "",
      username: emp.username ?? "",
      position: emp.position ?? "",
      placesOfWork: keeper ? [] : places,
      workCountry: keeper
        ? emp.assignedStore?.country ?? places[0] ?? ""
        : "",
      assignedStoreId: emp.assignedStoreId ?? "",
      permissions: perms,
      image: emp.image,
    });
    setAddOpen(true);
  }

  async function handleImagePick(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("الرجاء اختيار ملف صورة.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error("حجم الصورة يجب ألا يتجاوز 2 ميغابايت.");
      return;
    }
    try {
      const dataUrl = await fileToDataUrl(file);
      setForm((prev) => ({ ...prev, image: dataUrl }));
    } catch {
      toast.error("تعذر قراءة الصورة.");
    }
  }

  function closeAddDialog() {
    if (saving) return;
    setAddOpen(false);
    setEditingId(null);
  }

  async function refresh() {
    const r = await listEmployees();
    if (r.success) setEmployees(r.data);
  }

  function togglePermission(key: PermissionKey) {
    setForm((prev) => {
      const nextPermissions = prev.permissions.includes(key)
        ? prev.permissions.filter((p) => p !== key)
        : [...prev.permissions, key];
      if (key !== "stores") {
        return { ...prev, permissions: nextPermissions };
      }
      if (nextPermissions.includes("stores")) {
        return {
          ...prev,
          permissions: nextPermissions,
          workCountry: prev.workCountry || prev.placesOfWork[0] || "",
        };
      }
      return {
        ...prev,
        permissions: nextPermissions,
        workCountry: "",
        assignedStoreId: "",
      };
    });
  }

  const warehouseKeeperMode = isWarehouseKeeperForm(form.permissions);

  const storesInWorkCountry = useMemo(
    () => stores.filter((s) => s.country === form.workCountry),
    [stores, form.workCountry],
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;

    const isEditing = editingId !== null;

    if (!form.name.trim() || !form.username.trim()) {
      toast.error("الاسم واسم المستخدم مطلوبان.");
      return;
    }
    if (!isEditing && !form.password) {
      toast.error("كلمة المرور مطلوبة عند إنشاء موظف جديد.");
      return;
    }
    if (form.password && form.password.length < 6) {
      toast.error("كلمة المرور يجب ألا تقل عن 6 أحرف.");
      return;
    }
    if (warehouseKeeperMode) {
      if (!form.workCountry.trim()) {
        toast.error("اختر دولة العمل لأمين المستودع.");
        return;
      }
      if (!form.assignedStoreId.trim()) {
        toast.error("اختر المستودع المخصص لأمين المستودع.");
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim() || null,
        password: form.password,
        username: form.username.trim(),
        position: form.position.trim() || null,
        placeOfWork: warehouseKeeperMode
          ? form.workCountry.trim() || null
          : form.placesOfWork.length > 0
            ? form.placesOfWork.join(", ")
            : null,
        assignedStoreId: warehouseKeeperMode ? form.assignedStoreId.trim() || null : null,
        permissions: form.permissions,
        image: form.image,
      };

      const r = isEditing
        ? await updateEmployee(editingId as string, payload)
        : await createEmployee(payload);

      if (!r.success) {
        toast.error(r.error);
        return;
      }
      toast.success(isEditing ? "تم حفظ التعديلات." : "تم إنشاء الموظف بنجاح.");
      setForm(EMPTY);
      setEditingId(null);
      setAddOpen(false);
      await refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("حذف هذا الموظف نهائياً؟")) return;
    setDeletingId(id);
    try {
      const r = await deleteEmployee(id);
      if (!r.success) {
        toast.error(r.error);
        return;
      }
      toast.success("تم حذف الموظف.");
      setEmployees((prev) => prev.filter((e) => e.id !== id));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div dir="rtl" lang="ar">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-dark">الموظفون</h1>
          <p className="mt-1 text-sm text-gray-600">
            قائمة الموظفين وصلاحياتهم على لوحة التحكم.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={openAddDialog}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-accent"
          >
            <Plus className="h-4 w-4" aria-hidden />
            إضافة موظف
          </button>
          <button
            type="button"
            onClick={openAddWarehouseKeeper}
            className="inline-flex items-center gap-2 rounded-lg border border-brand-light bg-white px-4 py-2 text-sm font-semibold text-brand-light hover:bg-sky-50"
          >
            <Shield className="h-4 w-4" aria-hidden />
            إضافة أمين مستودع
          </button>
        </div>
      </div>

      {addOpen ? (
      <div
        className="fixed inset-0 z-[2147483647] flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-employee-title"
        dir="rtl"
        lang="ar"
      >
        <button
          type="button"
          className="absolute inset-0 cursor-default bg-slate-900/55 backdrop-blur-[2px]"
          aria-label="إغلاق"
          onClick={closeAddDialog}
        />
        <div
          className="relative z-10 flex max-h-[95vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="shrink-0 border-b border-gray-100 px-6 py-4">
            <h2 id="add-employee-title" className="text-center text-lg font-semibold text-brand-dark">
              {editingId ? "تعديل بيانات الموظف" : "إضافة موظف جديد"}
            </h2>
          </div>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto px-6 py-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-gray-600">صورة الموظف</label>
            <div className="mt-2 flex items-center gap-3">
              <div className="relative">
                <div
                  aria-hidden
                  className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-brand-light to-brand-accent text-base font-bold text-white shadow-sm ring-2 ring-white"
                >
                  {form.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={form.image} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Camera className="h-6 w-6 opacity-80" aria-hidden />
                  )}
                </div>
                {form.image ? (
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, image: null }))}
                    aria-label="إزالة الصورة"
                    className="absolute -end-1 -top-1 inline-flex h-6 w-6 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 shadow-sm hover:bg-gray-50"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                ) : null}
              </div>
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 self-start rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden />
                  {form.image ? "تغيير الصورة" : "اختيار صورة"}
                </button>
                <p className="text-[11px] text-gray-500">PNG / JPG / WebP — حتى 2 ميغابايت.</p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    void handleImagePick(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </div>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600">
              الاسم الكامل <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-light focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600">
              اسم المستخدم <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              dir="ltr"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-light focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600">البريد الإلكتروني (اختياري)</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              dir="ltr"
              placeholder="للتسجيل باسم المستخدم يكفي تركه فارغاً"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-light focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600">
              كلمة المرور {editingId ? null : <span className="text-red-600">*</span>}
            </label>
            <input
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              dir="ltr"
              minLength={editingId ? undefined : 6}
              placeholder={editingId ? "اتركها فارغة لعدم التغيير" : undefined}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-light focus:outline-none"
              required={!editingId}
            />
            <p className="mt-1 text-[11px] text-gray-500">
              {editingId ? "اتركها فارغة للإبقاء على كلمة المرور الحالية." : "6 أحرف على الأقل."}
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600">المسمى الوظيفي</label>
            <input
              type="text"
              value={form.position}
              onChange={(e) => setForm({ ...form, position: e.target.value })}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-light focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-gray-600">الصلاحيات</label>
            <div className="mt-2 flex flex-wrap gap-3">
              {PERMISSIONS.map((p) => {
                const checked = form.permissions.includes(p.key);
                return (
                  <label
                    key={p.key}
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                      checked
                        ? "border-brand-light bg-brand-light/10 text-brand-dark"
                        : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePermission(p.key)}
                      className="h-4 w-4 accent-brand-light"
                    />
                    {p.label}
                  </label>
                );
              })}
            </div>
            <p className="mt-1 text-[11px] text-gray-500">
              {warehouseKeeperMode
                ? "أمين المستودع يرى مستودعه المخصص فقط — اختر الدولة والمستودع أدناه."
                : "سيظهر للموظف فقط الأقسام التي مُنح صلاحية الوصول إليها."}
            </p>
          </div>

          {warehouseKeeperMode ? (
            <>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-gray-600">
                  دولة العمل <span className="text-red-600">*</span>
                </label>
                {operatingCountries.length === 0 ? (
                  <p className="mt-1 text-[11px] text-amber-700">
                    لا توجد دول معتمدة. أضف الدول المعتمدة من الإعدادات أولاً.
                  </p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {operatingCountries.map((c) => {
                      const checked = form.workCountry === c;
                      return (
                        <label
                          key={c}
                          className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                            checked
                              ? "border-brand-light bg-brand-light/10 text-brand-dark"
                              : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                          }`}
                        >
                          <input
                            type="radio"
                            name="warehouse-work-country"
                            checked={checked}
                            onChange={() =>
                              setForm((prev) => ({
                                ...prev,
                                workCountry: c,
                                assignedStoreId: "",
                              }))
                            }
                            className="h-4 w-4 accent-brand-light"
                            required
                          />
                          {c}
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-gray-600">
                  المستودع <span className="text-red-600">*</span>
                </label>
                {!form.workCountry ? (
                  <p className="mt-1 text-[11px] text-gray-500">اختر الدولة أولاً لعرض المستودعات المتاحة.</p>
                ) : storesInWorkCountry.length === 0 ? (
                  <p className="mt-1 text-[11px] text-amber-700">
                    لا توجد مستودعات في هذه الدولة. أضف مستودعاً من الإعدادات ← المستودعات.
                  </p>
                ) : (
                  <select
                    value={form.assignedStoreId}
                    onChange={(e) => setForm((prev) => ({ ...prev, assignedStoreId: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-light focus:outline-none"
                    required
                  >
                    <option value="">— اختر المستودع —</option>
                    {storesInWorkCountry.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.city})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </>
          ) : (
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-gray-600">مكان العمل</label>
              {operatingCountries.length === 0 ? (
                <p className="mt-1 text-[11px] text-amber-700">
                  لا توجد دول معتمدة. أضف الدول المعتمدة من الإعدادات أولاً.
                </p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  {operatingCountries.map((c) => {
                    const checked = form.placesOfWork.includes(c);
                    return (
                      <label
                        key={c}
                        className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                          checked
                            ? "border-brand-light bg-brand-light/10 text-brand-dark"
                            : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setForm((prev) => ({
                              ...prev,
                              placesOfWork: checked
                                ? prev.placesOfWork.filter((p) => p !== c)
                                : [...prev.placesOfWork, c],
                            }))
                          }
                          className="h-4 w-4 accent-brand-light"
                        />
                        {c}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-gray-100 bg-white px-6 py-4">
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={closeAddDialog}
              disabled={saving}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-light px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-accent disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Plus className="h-4 w-4" aria-hidden />
              )}
              {saving ? "جاري الحفظ…" : editingId ? "حفظ التعديلات" : "إضافة الموظف"}
            </button>
          </div>
        </div>
        </form>
        </div>
      </div>
      ) : null}

      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-semibold text-brand-dark">
            <Users className="h-4 w-4 text-brand-light" aria-hidden />
            قائمة الموظفين
          </h2>
          <span className="inline-flex items-center rounded-full bg-brand-light/10 px-2.5 py-1 text-xs font-semibold text-brand-dark ring-1 ring-brand-light/30">
            {employees.length}
          </span>
        </div>

        {employees.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center">
            <Users className="mx-auto h-8 w-8 text-gray-300" aria-hidden />
            <p className="mt-3 text-sm font-medium text-gray-700">لا يوجد موظفون بعد</p>
            <p className="mt-1 text-xs text-gray-500">
              اضغط «إضافة موظف» لإضافة أول موظف لفريقك.
            </p>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {employees.map((emp) => {
              const initials = emp.name
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((s) => s[0] ?? "")
                .join("")
                .toUpperCase() || "?";
              return (
                <li
                  key={emp.id}
                  className="group relative overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-brand-light/50 hover:shadow-md"
                >
                  <div className="flex items-start gap-3 p-4">
                    <div
                      aria-hidden
                      className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-brand-light to-brand-accent text-sm font-bold text-white shadow-sm ring-2 ring-white"
                    >
                      {emp.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={emp.image} alt={emp.name} className="h-full w-full object-cover" />
                      ) : (
                        initials
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-gray-900">{emp.name}</p>
                          {emp.position ? (
                            <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-gray-500">
                              <Briefcase className="h-3 w-3 shrink-0" aria-hidden />
                              {emp.position}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditDialog(emp)}
                            aria-label="تعديل الموظف"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 opacity-60 transition hover:border-brand-light/40 hover:bg-brand-light/5 hover:text-brand-dark hover:opacity-100 group-hover:opacity-100"
                          >
                            <Pencil className="h-4 w-4" aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(emp.id)}
                            disabled={deletingId === emp.id}
                            aria-label="حذف الموظف"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-100 bg-white text-red-600 opacity-60 transition hover:border-red-300 hover:bg-red-50 hover:opacity-100 disabled:opacity-50 group-hover:opacity-100"
                          >
                            {deletingId === emp.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                            ) : (
                              <Trash2 className="h-4 w-4" aria-hidden />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5 border-t border-gray-100 px-4 py-3">
                    {emp.username ? (
                      <p className="flex items-center gap-2 text-xs text-gray-600" dir="ltr">
                        <AtSign className="h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden />
                        <span className="truncate font-mono text-[11px]">{emp.username}</span>
                      </p>
                    ) : null}
                    {emp.email && !isPlaceholderEmployeeEmail(emp.email) ? (
                      <p className="flex items-center gap-2 text-xs text-gray-600" dir="ltr">
                        <Mail className="h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden />
                        <span className="truncate font-mono text-[11px]">{emp.email}</span>
                      </p>
                    ) : null}
                    {emp.placeOfWork ? (
                      <div className="flex items-start gap-2 text-xs text-gray-600">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden />
                        <div className="flex flex-wrap gap-1">
                          {emp.placeOfWork.split(",").map((place) => (
                            <span
                              key={place.trim()}
                              className="inline-flex rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700"
                            >
                              {place.trim()}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    {emp.assignedStore ? (
                      <p className="text-xs text-gray-600">
                        <span className="font-medium text-gray-700">المستودع:</span>{" "}
                        {emp.assignedStore.name} ({emp.assignedStore.city})
                      </p>
                    ) : null}
                  </div>

                  <div className="border-t border-gray-100 bg-gray-50/60 px-4 py-3">
                    <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-gray-500">
                      <Shield className="h-3 w-3" aria-hidden />
                      الصلاحيات
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {emp.permissions.length === 0 ? (
                        <span className="inline-flex rounded-full bg-gray-200/70 px-2.5 py-1 text-[11px] font-medium text-gray-600">
                          بدون صلاحيات
                        </span>
                      ) : (
                        emp.permissions.map((p) => (
                          <span
                            key={p}
                            className="inline-flex rounded-full bg-brand-light/10 px-2.5 py-1 text-[11px] font-medium text-brand-dark ring-1 ring-brand-light/20"
                          >
                            {PERMISSIONS.find((x) => x.key === p)?.label ?? p}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
