"use client";

import {
  applyInvoiceUpdate,
  createInvoice,
  deleteInvoice,
  getInvoices,
  sendInvoice,
  setInvoiceSettlementStatus,
} from "@/backend/actions/invoice-actions";
import { createClient } from "@/backend/actions/client-actions";
import type { Client, Invoice, InvoiceInstallment, InvoiceItem } from "@/generated/prisma/browser";
import { InvoiceStatus } from "@/generated/prisma/enums";
import { useDashboardModalOverlay } from "@/components/dashboard/dashboard-modal-context";
import { QUOTE_CURRENCY_OPTIONS as CURRENCIES } from "@/frontend/constants/quote-currencies";
import { formatDate, formatDecimal, formatNumber } from "@/frontend/format";
import { Archive, FileDown, Loader2, Mail, Pencil, Plus, Receipt, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type InvoiceListRow = Invoice & {
  client: Client;
  items: InvoiceItem[];
  installments: InvoiceInstallment[];
  convertedFromQuote: { id: string; quoteNumber: string } | null;
};

type ListScope = "from_quote" | "manual" | "all";

/** عرض مبسّط: مدفوع، متأخرة، ملغية، وباقي الحالات «قيد التحصيل». */
function invoiceOutcomeLabelAr(s: InvoiceStatus): string {
  if (s === InvoiceStatus.PAID) return "مدفوع";
  if (s === InvoiceStatus.OVERDUE) return "متأخرة";
  if (s === InvoiceStatus.CANCELLED) return "مؤرشفة";
  return "قيد التحصيل";
}

function outcomeBadgeClass(s: InvoiceStatus): string {
  if (s === InvoiceStatus.PAID) return "bg-emerald-100 text-emerald-900 ring-emerald-200/80";
  if (s === InvoiceStatus.OVERDUE) return "bg-red-100 text-red-900 ring-red-200/80";
  if (s === InvoiceStatus.CANCELLED) return "bg-gray-200 text-gray-700 ring-gray-300/80";
  return "bg-sky-100 text-sky-900 ring-sky-200/80";
}

function invoiceUiErrorMessage(msg: string): string {
  const known: Record<string, string> = {
    "Invoice not found": "الفاتورة غير موجودة",
    Unauthorized: "انتهت الجلسة أو غير مصرّح. سجّل الدخول ثم أعد المحاولة.",
    "Failed to download PDF": "تعذر تنزيل ملف PDF",
    "Cannot edit archived invoice": "لا يمكن تعديل فاتورة مؤرشفة",
    "Invalid due date": "تاريخ الاستحقاق غير صالح",
    "Cannot change a cancelled invoice": "لا يمكن تعديل فاتورة ملغاة",
    "Cannot cancel a paid invoice": "لا يمكن إلغاء فاتورة مدفوعة",
    "Cannot record payment while cancelling": "لا يمكن تسجيل دفعة مع إلغاء الفاتورة في نفس الوقت",
    "Invalid payment amount": "مبلغ الدفعة غير صالح",
    "Invalid installment date": "تاريخ أحد الأقساط غير صالح",
    "Installment amount must be positive": "يجب أن يكون مبلغ كل قسط أكبر من صفر",
    "Invoice is already fully paid": "الفاتورة مدفوعة بالكامل",
    "Cannot record payment on archived invoice": "لا يمكن تسجيل دفعة على فاتورة مؤرشفة",
    "Only draft invoices can be deleted": "يمكن حذف الفواتير المسودة فقط",
    "Failed to delete invoice": "تعذر حذف الفاتورة",
  };
  return known[msg] ?? msg;
}

async function downloadInvoicePdf(invoiceId: string, invoiceNumber: string): Promise<void> {
  const res = await fetch(`/api/invoices/${invoiceId}/pdf`, { credentials: "include" });
  if (!res.ok) {
    let msg = invoiceUiErrorMessage("Failed to download PDF");
    try {
      const j = (await res.json()) as { error?: string };
      if (j.error) msg = invoiceUiErrorMessage(j.error);
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${invoiceNumber}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function fmtMoney(n: number, cur: string) {
  return `${formatDecimal(n, 2)} ${cur}`;
}

function routeSegment(city: string | null | undefined, country: string | null | undefined): string {
  const c = city?.trim();
  const co = country?.trim();
  if (!co && !c) return "";
  if (!c) return co ?? "";
  if (!co) return c;
  return `${c}, ${co}`;
}

function formatInvoiceRoute(inv: InvoiceListRow): string {
  if (!inv.fromCountry?.trim() && !inv.toCountry?.trim()) return "—";
  return `${routeSegment(inv.fromCity, inv.fromCountry)} ← ${routeSegment(inv.toCity, inv.toCountry)}`;
}

type LineDraft = {
  key: string;
  description: string;
  hsCode: string;
  origin: string;
  quantity: string;
  unitPrice: string;
};

function newLine(): LineDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    description: "",
    hsCode: "",
    origin: "",
    quantity: "1",
    unitPrice: "",
  };
}

type InstallmentDraft = {
  key: string;
  dueDate: string;
  amount: string;
};

function newInstallmentRow(): InstallmentDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    dueDate: new Date().toISOString().slice(0, 10),
    amount: "",
  };
}

type Props = {
  initialInvoices: InvoiceListRow[];
  initialListScope: ListScope;
  clients: Array<Pick<Client, "id" | "name" | "company">>;
  generalClientId: string;
  operatingCountries: string[];
  defaultCurrency: string;
  defaultTaxRate: number;
  taxRatesByCurrency: Record<string, unknown>;
  internationalWeightRequired: boolean;
  internationalWeightUnit: string;
};

export function InvoicesPageClient({
  initialInvoices,
  initialListScope,
  clients: initialClients,
  generalClientId,
  operatingCountries,
  defaultCurrency,
  defaultTaxRate,
  taxRatesByCurrency,
  internationalWeightRequired,
  internationalWeightUnit,
}: Props) {
  const { setFullscreenModalOpen } = useDashboardModalOverlay();
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [invoices, setInvoices] = useState(initialInvoices);
  const [listScope, setListScope] = useState<ListScope>(initialListScope);
  const [countryFilter, setCountryFilter] = useState<string>("");
  const [clients, setClients] = useState(() => [...initialClients]);
  const scopeEffectSkip = useRef(true);
  const scopeFetchGen = useRef(0);
  const [scopeListLoading, setScopeListLoading] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [addSaving, setAddSaving] = useState(false);
  const [addError, setAddError] = useState("");
  const [clientId, setClientId] = useState(() => generalClientId || "");
  const [clientSearch, setClientSearch] = useState("");
  const [isInternational, setIsInternational] = useState(false);
  const [routeEnabled, setRouteEnabled] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddName, setQuickAddName] = useState("");
  const [quickAddContact, setQuickAddContact] = useState("");
  const [quickAddSaving, setQuickAddSaving] = useState(false);
  const [quickAddError, setQuickAddError] = useState("");
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [currency, setCurrency] = useState<string>(defaultCurrency || CURRENCIES[0].code);
  const [taxRate, setTaxRate] = useState(() => {
    const cur = (defaultCurrency ?? "").trim().toUpperCase();
    const mapped = taxRatesByCurrency?.[cur];
    const n = typeof mapped === "number" ? mapped : parseFloat(String(mapped ?? ""));
    return String(Number.isFinite(n) ? n : Number.isFinite(defaultTaxRate) ? defaultTaxRate : 0);
  });
  const [notes, setNotes] = useState("");
  const [addFromCountry, setAddFromCountry] = useState("");
  const [addFromCity, setAddFromCity] = useState("");
  const [addToCountry, setAddToCountry] = useState("");
  const [addToCity, setAddToCity] = useState("");
  const [lines, setLines] = useState<LineDraft[]>(() => [newLine()]);
  /** كجم — يظهر ويُحفَظ مع العملة SAR فقط */
  const [addTotalWeightKg, setAddTotalWeightKg] = useState("");
  const [addInternationalWeight, setAddInternationalWeight] = useState("");

  const [rowBusy, setRowBusy] = useState<{
    id: string;
    kind: "send" | "download" | "archive" | "delete";
  } | null>(null);

  const [editTarget, setEditTarget] = useState<InvoiceListRow | null>(null);
  const [editDue, setEditDue] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editPaymentAmount, setEditPaymentAmount] = useState("");
  const [editInstallments, setEditInstallments] = useState<InstallmentDraft[]>([]);
  const [editCancelInvoice, setEditCancelInvoice] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState("");

  const invoiceActionIcon = "h-5 w-5 shrink-0";

  useEffect(() => {
    setPortalTarget(document.getElementById("dashboard-modal-root") ?? document.body);
  }, []);

  const anyModalOpen = addOpen || editTarget !== null;

  useEffect(() => {
    setFullscreenModalOpen(anyModalOpen);
    if (anyModalOpen) document.documentElement.style.overflow = "hidden";
    else document.documentElement.style.overflow = "";
    return () => {
      document.documentElement.style.overflow = "";
      setFullscreenModalOpen(false);
    };
  }, [anyModalOpen, setFullscreenModalOpen]);

  const refreshList = useCallback(async (scope: ListScope) => {
    const params: {
      limit: number;
      quoteConversionOnly?: boolean;
      standaloneOnly?: boolean;
    } = { limit: 500 };
    if (scope === "from_quote") params.quoteConversionOnly = true;
    else if (scope === "manual") params.standaloneOnly = true;
    const r = await getInvoices(params);
    if (r.success) setInvoices(r.data.data as InvoiceListRow[]);
  }, []);

  const filteredInvoices = useMemo(() => {
    const c = countryFilter.trim();
    if (!c) return invoices;
    return invoices.filter((inv) => {
      const from = (inv.fromCountry ?? "").trim();
      const to = (inv.toCountry ?? "").trim();
      return from === c || to === c;
    });
  }, [countryFilter, invoices]);

  useEffect(() => {
    if (scopeEffectSkip.current) {
      scopeEffectSkip.current = false;
      return;
    }
    const gen = ++scopeFetchGen.current;
    setScopeListLoading(true);
    void (async () => {
      try {
        await refreshList(listScope);
      } finally {
        if (scopeFetchGen.current === gen) {
          setScopeListLoading(false);
        }
      }
    })();
  }, [listScope, refreshList]);

  function openAddModal() {
    setAddError("");
    setClientId(generalClientId || "");
    setClientSearch("");
    setIsInternational(false);
    setRouteEnabled(false);
    setDueDate(new Date().toISOString().slice(0, 10));
    const cur = defaultCurrency || CURRENCIES[0].code;
    setCurrency(cur);
    const code = (cur ?? "").trim().toUpperCase();
    const mapped = taxRatesByCurrency?.[code];
    const n = typeof mapped === "number" ? mapped : parseFloat(String(mapped ?? ""));
    setTaxRate(String(Number.isFinite(n) ? n : Number.isFinite(defaultTaxRate) ? defaultTaxRate : 0));
    setNotes("");
    setAddFromCountry("");
    setAddFromCity("");
    setAddToCountry("");
    setAddToCity("");
    setLines([newLine()]);
    setAddTotalWeightKg("");
    setAddInternationalWeight("");
    setAddOpen(true);
  }

  const filteredClients = clients.filter((c) => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return true;
    const name = (c.name ?? "").toLowerCase();
    const company = (c.company ?? "").toLowerCase();
    return name.includes(q) || company.includes(q);
  });

  async function handleQuickAddClient() {
    setQuickAddError("");
    const name = quickAddName.trim();
    if (name.length < 2) {
      setQuickAddError("اسم العميل يجب أن يكون حرفين على الأقل");
      return;
    }
    const contact = quickAddContact.trim();
    if (!contact) {
      setQuickAddError("رقم التواصل مطلوب");
      return;
    }
    setQuickAddSaving(true);
    try {
      const r = await createClient({ name, phone: contact, whatsapp: contact });
      if (!r.success) {
        setQuickAddError(r.error);
        return;
      }
      setClients((prev) => [{ id: r.data.id, name: r.data.name, company: r.data.company ?? null }, ...prev]);
      setClientId(r.data.id);
      setQuickAddOpen(false);
      setQuickAddName("");
      setQuickAddContact("");
    } finally {
      setQuickAddSaving(false);
    }
  }

  async function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAddError("");
    if (!clientId) {
      setAddError("اختر العميل");
      return;
    }
    const tr = parseFloat(taxRate);
    if (!Number.isFinite(tr) || tr < 0 || tr > 100) {
      setAddError("نسبة الضريبة غير صالحة");
      return;
    }
    const items = lines
      .map((l, index) => {
        const q = parseFloat(l.quantity);
        const p = parseFloat(l.unitPrice);
        const qq = Number.isFinite(q) ? q : 0;
        const pp = Number.isFinite(p) ? p : 0;
        return {
          description: l.description.trim(),
          hsCode: isInternational ? l.hsCode.trim() : "",
          origin: isInternational ? l.origin.trim() : "",
          quantity: qq,
          unitPrice: pp,
          total: qq * pp,
          sortOrder: index,
        };
      })
      .filter((it) => it.description.length > 0);
    if (items.length === 0 || items.some((it) => it.quantity <= 0)) {
      setAddError("أضف بنداً واحداً على الأقل بكمية أكبر من صفر");
      return;
    }
    if (isInternational && items.some((it) => !it.hsCode || !it.origin)) {
      setAddError("اكمل HS Code وأصل البضاعة لكل بند في الفاتورة الدولية.");
      return;
    }
    if (isInternational || routeEnabled) {
      if (operatingCountries.length === 0) {
        setAddError("أضف دولاً معتمدة من الإعدادات قبل إضافة مسار.");
        return;
      }
      if (!addFromCountry || !addToCountry) {
        setAddError("اختر الدولة لـ «من» و«إلى» من القائمة المعتمدة في الإعدادات.");
        return;
      }
      if (isInternational && addFromCountry === addToCountry) {
        setAddError("الفاتورة الدولية يجب أن تكون لمسار دولي (من ≠ إلى).");
        return;
      }
    }
    const isSar = currency.trim().toUpperCase() === "SAR";
    let totalWeightPayload = 0;
    if (isInternational) {
      const rawW = addInternationalWeight.trim().replace(",", ".");
      const w = rawW === "" ? 0 : Number.parseFloat(rawW);
      if (internationalWeightRequired && rawW === "") {
        setAddError("الوزن الإجمالي مطلوب للفواتير الدولية.");
        return;
      }
      if (!Number.isFinite(w) || w < 0) {
        setAddError(`أدخل وزناً إجمالياً صالحاً (${internationalWeightUnit}).`);
        return;
      }
      totalWeightPayload = w;
    } else if (isSar) {
      const rawW = addTotalWeightKg.trim().replace(",", ".");
      const w = rawW === "" ? 0 : Number.parseFloat(rawW);
      if (!Number.isFinite(w) || w < 0) {
        setAddError("أدخل وزناً إجمالياً صالحاً بالكيلوغرام (أو اتركه فارغاً للصفر).");
        return;
      }
      totalWeightPayload = w;
    }
    setAddSaving(true);
    try {
      const r = await createInvoice({
        isInternational,
        clientId,
        dueDate,
        currency,
        taxRate: tr,
        notes: notes.trim() || null,
        totalWeight: totalWeightPayload,
        fromCountry: isInternational || routeEnabled ? addFromCountry : "",
        fromCity: isInternational || routeEnabled ? addFromCity.trim() : "",
        toCountry: isInternational || routeEnabled ? addToCountry : "",
        toCity: isInternational || routeEnabled ? addToCity.trim() : "",
        items,
      });
      if (!r.success) {
        setAddError(r.error);
        return;
      }
      setAddOpen(false);
      setListScope("all");
      await refreshList("all");
    } finally {
      setAddSaving(false);
    }
  }

  const sendDisabled = (s: InvoiceStatus) =>
    s === InvoiceStatus.PAID || s === InvoiceStatus.CANCELLED;

  async function handleSendInvoice(inv: InvoiceListRow) {
    if (sendDisabled(inv.status)) return;
    setRowBusy({ id: inv.id, kind: "send" });
    try {
      const r = await sendInvoice(inv.id);
      if (!r.success) {
        alert(invoiceUiErrorMessage(r.error));
        return;
      }
      await refreshList(listScope);
      await downloadInvoicePdf(inv.id, inv.invoiceNumber);
      const email = inv.client.email?.trim();
      if (email) {
        const subj = encodeURIComponent(`فاتورة ${inv.invoiceNumber}`);
        const body = encodeURIComponent(
          `السلام عليكم ${inv.client.name}،\n\nنرفق لكم الفاتورة رقم ${inv.invoiceNumber} (يُرجى إرفاق ملف PDF الذي تم تنزيله).\n\nمع الشكر`,
        );
        window.location.href = `mailto:${email}?subject=${subj}&body=${body}`;
      } else {
        alert(
          "تم تعيين الفاتورة كمرسلة وتنزيل ملف PDF. أضف بريد العميل في السجل ليفتح تطبيق البريد تلقائياً في المرة القادمة.",
        );
      }
    } finally {
      setRowBusy(null);
    }
  }

  async function handleDownloadPdf(inv: InvoiceListRow) {
    setRowBusy({ id: inv.id, kind: "download" });
    try {
      await downloadInvoicePdf(inv.id, inv.invoiceNumber);
    } catch (e) {
      alert(e instanceof Error ? e.message : "تعذر تنزيل الملف");
    } finally {
      setRowBusy(null);
    }
  }

  function openEdit(inv: InvoiceListRow) {
    if (inv.status === InvoiceStatus.CANCELLED) return;
    setEditError("");
    setEditTarget(inv);
    setEditDue(new Date(inv.dueDate).toISOString().slice(0, 10));
    setEditNotes(inv.notes ?? "");
    setEditPaymentAmount("");
    setEditCancelInvoice(false);
    const inst = inv.installments ?? [];
    setEditInstallments(
      inst.length > 0
        ? inst.map((row) => ({
            key: row.id,
            dueDate: new Date(row.dueDate).toISOString().slice(0, 10),
            amount: String(row.amount),
          }))
        : [],
    );
  }

  async function handleEditSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    setEditError("");

    if (editCancelInvoice) {
      if (
        !window.confirm(
          "إرشفة وإلغاء هذه الفاتورة؟ لن تُحسب ضمن التحصيل النشط. يمكنك المتابعة؟",
        )
      ) {
        return;
      }
    }

    const installmentsPayload: { dueDate: string; amount: number }[] = [];
    for (const row of editInstallments) {
      const amtStr = row.amount.trim();
      const dateEmpty = !row.dueDate;
      const amtEmpty = !amtStr;
      if (dateEmpty && amtEmpty) continue;
      if (dateEmpty || amtEmpty) {
        setEditError("أكمل تاريخ الاستحقاق والمبلغ لكل قسط، أو احذف الصف الفارغ.");
        return;
      }
      const amt = parseFloat(amtStr.replace(",", "."));
      if (!Number.isFinite(amt) || amt <= 0) {
        setEditError("مبلغ كل قسط يجب أن يكون أكبر من صفر.");
        return;
      }
      installmentsPayload.push({ dueDate: row.dueDate, amount: amt });
    }

    const payStr = editPaymentAmount.trim();
    let recordPaymentAmount = 0;
    if (payStr) {
      recordPaymentAmount = parseFloat(payStr.replace(",", "."));
      if (!Number.isFinite(recordPaymentAmount) || recordPaymentAmount < 0) {
        setEditError("مبلغ الدفعة غير صالح.");
        return;
      }
      if (recordPaymentAmount === 0) {
        /* treat as no payment */
      }
    }

    if (editCancelInvoice && recordPaymentAmount > 0) {
      setEditError("لا يمكن تسجيل دفعة مع إلغاء الفاتورة.");
      return;
    }

    setEditSaving(true);
    try {
      const r = await applyInvoiceUpdate(editTarget.id, {
        dueDate: editDue,
        notes: editNotes.trim() || null,
        installments: installmentsPayload,
        recordPaymentAmount,
        cancelInvoice: editCancelInvoice,
      });
      if (!r.success) {
        setEditError(invoiceUiErrorMessage(r.error));
        return;
      }
      setEditTarget(null);
      await refreshList(listScope);
    } finally {
      setEditSaving(false);
    }
  }

  async function handleArchive(inv: InvoiceListRow) {
    if (inv.status === InvoiceStatus.CANCELLED || inv.status === InvoiceStatus.PAID) return;
    if (!window.confirm(`أرشفة الفاتورة «${inv.invoiceNumber}»؟`)) return;
    setRowBusy({ id: inv.id, kind: "archive" });
    try {
      const r = await setInvoiceSettlementStatus(inv.id, "CANCELLED");
      if (!r.success) {
        alert(invoiceUiErrorMessage(r.error));
        return;
      }
      await refreshList(listScope);
    } finally {
      setRowBusy(null);
    }
  }

  async function handleDeleteInvoice(inv: InvoiceListRow) {
    if (inv.status !== InvoiceStatus.DRAFT) return;
    if (
      !window.confirm(
        `حذف الفاتورة المسودة «${inv.invoiceNumber}» (${inv.client.name})؟ لا يمكن التراجع.`,
      )
    ) {
      return;
    }
    setRowBusy({ id: inv.id, kind: "delete" });
    try {
      const r = await deleteInvoice(inv.id);
      if (!r.success) {
        alert(invoiceUiErrorMessage(r.error));
        return;
      }
      await refreshList(listScope);
    } finally {
      setRowBusy(null);
    }
  }

  const lineTotals = lines.map((l) => {
    const q = parseFloat(l.quantity);
    const p = parseFloat(l.unitPrice);
    const qq = Number.isFinite(q) ? q : 0;
    const pp = Number.isFinite(p) ? p : 0;
    return qq * pp;
  });

  const sumQty = lines.reduce((sum, l) => {
    const q = parseFloat(l.quantity);
    return sum + (Number.isFinite(q) ? q : 0);
  }, 0);
  const grandLineTotal = lineTotals.reduce((a, b) => a + b, 0);
  const taxRateNum = parseFloat(taxRate);
  const addModalTaxAmount =
    Number.isFinite(taxRateNum) && taxRateNum >= 0 ? grandLineTotal * (taxRateNum / 100) : 0;
  const addModalGrandTotal = grandLineTotal + addModalTaxAmount;
  const isSar = currency.trim().toUpperCase() === "SAR";

  return (
    <div dir="rtl" lang="ar">
      <div className="sticky top-16 z-20 -mx-3 bg-gray-50/95 px-3 pb-3 pt-1 backdrop-blur md:static md:mx-0 md:bg-transparent md:px-0 md:pb-0 md:pt-0 md:backdrop-blur-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-brand-dark">الفواتير</h1>
          </div>
          <button
            type="button"
            onClick={openAddModal}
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
            <Receipt className="h-5 w-5" strokeWidth={2.25} />
          </span>
          <span className="relative inline-flex items-center gap-1.5 whitespace-nowrap">
            <Plus className="h-4 w-4 text-brand-light" strokeWidth={2.75} aria-hidden />
            إضافة فاتورة
          </span>
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
        {(
          [
            { id: "from_quote" as const, label: "من عرض محوّل" },
            { id: "manual" as const, label: "يدوي" },
            { id: "all" as const, label: "الكل" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setListScope(t.id)}
            disabled={scopeListLoading}
            className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors disabled:cursor-wait disabled:opacity-70 ${
              listScope === t.id
                ? "bg-brand-light text-white shadow-sm"
                : "bg-white text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50"
            }`}
          >
            {scopeListLoading && listScope === t.id ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" strokeWidth={2.5} aria-hidden />
            ) : null}
            {t.label}
          </button>
        ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
        <label className="text-sm font-medium text-gray-700">الدولة</label>
        <select
          value={countryFilter}
          onChange={(e) => setCountryFilter(e.target.value)}
          className="h-10 rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/25"
        >
          <option value="">الكل</option>
          {operatingCountries.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        </div>
      </div>

      {/* Mobile: cards (each invoice = 1 card). Desktop: table. */}
      <div className="mt-6 md:hidden" aria-busy={scopeListLoading}>
        {filteredInvoices.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-10 text-center text-sm text-gray-600">
            لا توجد فواتير في هذا العرض. استخدم «تحويل إلى فاتورة» من عروض الأسعار، أو «إضافة فاتورة»، أو غيّر التصفية.
          </div>
        ) : (
          <div className="-mx-3 px-3">
            <div className="overflow-x-auto overscroll-x-contain touch-pan-x snap-x snap-mandatory">
              <div className="flex gap-3 pb-2">
              {filteredInvoices.map((inv) => {
                const busySend = rowBusy?.id === inv.id && rowBusy?.kind === "send";
                const busyDl = rowBusy?.id === inv.id && rowBusy?.kind === "download";
                const busyArch = rowBusy?.id === inv.id && rowBusy?.kind === "archive";
                const busyDel = rowBusy?.id === inv.id && rowBusy?.kind === "delete";
                const rowDisabled = busySend || busyDl || busyArch || busyDel;
                const archived = inv.status === InvoiceStatus.CANCELLED;
                const paid = inv.status === InvoiceStatus.PAID;
                return (
                  <article
                    key={inv.id}
                    className="w-[min(92vw,26rem)] shrink-0 snap-start select-none rounded-2xl border border-gray-200 bg-white p-4 shadow-sm touch-pan-x"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-gray-500">رقم الفاتورة</p>
                        <p className="truncate text-base font-bold text-brand-dark" dir="ltr" lang="en">
                          {inv.invoiceNumber}
                        </p>
                        <p className="mt-1 truncate text-sm text-gray-800">
                          {inv.client.name}
                          {inv.client.company?.trim() ? <span className="text-gray-500"> — {inv.client.company}</span> : null}
                        </p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${outcomeBadgeClass(inv.status)}`}
                      >
                        {invoiceOutcomeLabelAr(inv.status)}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                      <div className="rounded-xl bg-gray-50 px-3 py-2">
                        <p className="text-[11px] text-gray-500">تاريخ الإصدار</p>
                        <p className="font-semibold text-gray-900">{formatDate(inv.issueDate)}</p>
                      </div>
                      <div className="rounded-xl bg-gray-50 px-3 py-2">
                        <p className="text-[11px] text-gray-500">الاستحقاق</p>
                        <p className="font-semibold text-gray-900">{formatDate(inv.dueDate)}</p>
                      </div>
                      <div className="rounded-xl bg-gray-50 px-3 py-2">
                        <p className="text-[11px] text-gray-500">الإجمالي</p>
                        <p className="font-semibold tabular-nums text-gray-900" dir="ltr" lang="en">
                          {fmtMoney(inv.total, inv.currency)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-gray-50 px-3 py-2">
                        <p className="text-[11px] text-gray-500">المدفوع</p>
                        <p className="font-semibold tabular-nums text-gray-900" dir="ltr" lang="en">
                          {fmtMoney(inv.amountPaid, inv.currency)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 rounded-xl border border-gray-200 bg-white px-3 py-2">
                      <p className="text-[11px] text-gray-500">من ← إلى</p>
                      <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-gray-800">
                        {formatInvoiceRoute(inv)}
                      </p>
                      {inv.convertedFromQuote ? (
                        <p className="mt-1 text-[11px] text-gray-500">
                          من عرض:{" "}
                          <span className="font-mono text-[11px] text-brand-dark">
                            {inv.convertedFromQuote.quoteNumber}
                          </span>
                        </p>
                      ) : null}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-start gap-2.5">
                      <button
                        type="button"
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 shadow-sm ring-1 ring-emerald-200/90 disabled:pointer-events-none disabled:bg-gray-100 disabled:text-gray-400 disabled:shadow-none disabled:ring-gray-200"
                        title="تحديث"
                        aria-label="تحديث"
                        disabled={archived || rowDisabled}
                        onClick={() => openEdit(inv)}
                      >
                        <Pencil className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />
                      </button>
                      <button
                        type="button"
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-800 shadow-sm ring-1 ring-sky-200/90 disabled:pointer-events-none disabled:bg-gray-100 disabled:text-gray-400 disabled:shadow-none disabled:ring-gray-200"
                        title="إرسال إيميل"
                        aria-label="إرسال إيميل"
                        disabled={sendDisabled(inv.status) || rowDisabled}
                        onClick={() => void handleSendInvoice(inv)}
                      >
                        {busySend ? (
                          <Loader2 className={`${invoiceActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                        ) : (
                          <Mail className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />
                        )}
                      </button>
                      <button
                        type="button"
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-900 shadow-sm ring-1 ring-amber-200/90 disabled:pointer-events-none disabled:bg-gray-100 disabled:text-gray-400 disabled:shadow-none disabled:ring-gray-200"
                        title="تحميل"
                        aria-label="تحميل"
                        disabled={rowDisabled}
                        onClick={() => void handleDownloadPdf(inv)}
                      >
                        {busyDl ? (
                          <Loader2 className={`${invoiceActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                        ) : (
                          <FileDown className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />
                        )}
                      </button>
                      <button
                        type="button"
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-stone-200 text-stone-800 shadow-sm ring-1 ring-stone-300/90 disabled:pointer-events-none disabled:bg-gray-100 disabled:text-gray-400 disabled:shadow-none disabled:ring-gray-200"
                        title="أرشيف"
                        aria-label="أرشيف"
                        disabled={archived || paid || rowDisabled}
                        onClick={() => void handleArchive(inv)}
                      >
                        {busyArch ? (
                          <Loader2 className={`${invoiceActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                        ) : (
                          <Archive className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />
                        )}
                      </button>
                      <button
                        type="button"
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-800 shadow-sm ring-1 ring-red-200/90 disabled:pointer-events-none disabled:bg-gray-100 disabled:text-gray-400 disabled:shadow-none disabled:ring-gray-200"
                        title="حذف (مسودة فقط)"
                        aria-label="حذف"
                        disabled={inv.status !== InvoiceStatus.DRAFT || rowDisabled}
                        onClick={() => void handleDeleteInvoice(inv)}
                      >
                        {busyDel ? (
                          <Loader2 className={`${invoiceActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                        ) : (
                          <Trash2 className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
              </div>
            </div>
          </div>
        )}
      </div>

      <div
        className="mt-6 hidden overflow-x-auto overscroll-x-contain touch-pan-x rounded-xl border border-gray-200 bg-white shadow-sm md:block"
        aria-busy={scopeListLoading}
      >
        <table className="w-max min-w-[72rem] divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">رقم الفاتورة</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">عرض السعر</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">تاريخ الإصدار</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الاستحقاق</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">العميل</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">من ← إلى</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الإجمالي</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">المدفوع</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الحالة</th>
              <th className="px-4 py-3 text-start font-semibold text-gray-700">الإجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filteredInvoices.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-gray-500">
                  لا توجد فواتير في هذا العرض. استخدم «تحويل إلى فاتورة» من عروض الأسعار، أو «إضافة فاتورة»، أو غيّر التصفية.
                </td>
              </tr>
            ) : (
              filteredInvoices.map((inv) => {
                const busySend = rowBusy?.id === inv.id && rowBusy?.kind === "send";
                const busyDl = rowBusy?.id === inv.id && rowBusy?.kind === "download";
                const busyArch = rowBusy?.id === inv.id && rowBusy?.kind === "archive";
                const busyDel = rowBusy?.id === inv.id && rowBusy?.kind === "delete";
                const rowDisabled = busySend || busyDl || busyArch || busyDel;
                const archived = inv.status === InvoiceStatus.CANCELLED;
                const paid = inv.status === InvoiceStatus.PAID;
                return (
                  <tr key={inv.id} className="hover:bg-gray-50/80">
                    <td className="px-4 py-3 font-medium text-brand-dark">{inv.invoiceNumber}</td>
                    <td className="px-4 py-3 text-gray-700">
                      {inv.convertedFromQuote ? (
                        <span className="font-mono text-xs text-brand-dark">{inv.convertedFromQuote.quoteNumber}</span>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-gray-600">{formatDate(inv.issueDate)}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-gray-600">{formatDate(inv.dueDate)}</td>
                    <td className="px-4 py-3 text-gray-900">
                      <div className="font-medium">{inv.client.name}</div>
                      {inv.client.company?.trim() ? (
                        <div className="mt-0.5 text-xs text-gray-500">{inv.client.company}</div>
                      ) : null}
                    </td>
                    <td className="max-w-[14rem] px-4 py-3 text-xs leading-snug text-gray-700">
                      {formatInvoiceRoute(inv)}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-gray-900">{fmtMoney(inv.total, inv.currency)}</td>
                    <td className="px-4 py-3 tabular-nums text-gray-800">{fmtMoney(inv.amountPaid, inv.currency)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${outcomeBadgeClass(inv.status)}`}
                      >
                        {invoiceOutcomeLabelAr(inv.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-start gap-2.5">
                        <button
                          type="button"
                          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 shadow-sm ring-1 ring-emerald-200/90 transition-[color,background-color,transform,box-shadow] hover:bg-emerald-200 hover:text-emerald-950 hover:shadow-md active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:bg-gray-100 disabled:text-gray-400 disabled:shadow-none disabled:ring-gray-200"
                          title="تحديث"
                          aria-label="تحديث"
                          disabled={archived || rowDisabled}
                          onClick={() => openEdit(inv)}
                        >
                          <Pencil className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />
                        </button>
                        <button
                          type="button"
                          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-800 shadow-sm ring-1 ring-sky-200/90 transition-[color,background-color,transform,box-shadow] hover:bg-sky-200 hover:text-sky-950 hover:shadow-md active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:bg-gray-100 disabled:text-gray-400 disabled:shadow-none disabled:ring-gray-200"
                          title="إرسال إيميل"
                          aria-label="إرسال إيميل"
                          disabled={sendDisabled(inv.status) || rowDisabled}
                          onClick={() => void handleSendInvoice(inv)}
                        >
                          {busySend ? (
                            <Loader2 className={`${invoiceActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                          ) : (
                            <Mail className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />
                          )}
                        </button>
                        <button
                          type="button"
                          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-900 shadow-sm ring-1 ring-amber-200/90 transition-[color,background-color,transform,box-shadow] hover:bg-amber-200 hover:text-amber-950 hover:shadow-md active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:bg-gray-100 disabled:text-gray-400 disabled:shadow-none disabled:ring-gray-200"
                          title="تحميل"
                          aria-label="تحميل"
                          disabled={rowDisabled}
                          onClick={() => void handleDownloadPdf(inv)}
                        >
                          {busyDl ? (
                            <Loader2 className={`${invoiceActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                          ) : (
                            <FileDown className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />
                          )}
                        </button>
                        <button
                          type="button"
                          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-stone-200 text-stone-800 shadow-sm ring-1 ring-stone-300/90 transition-[color,background-color,transform,box-shadow] hover:bg-stone-300 hover:text-stone-950 hover:shadow-md active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:bg-gray-100 disabled:text-gray-400 disabled:shadow-none disabled:ring-gray-200"
                          title="أرشيف"
                          aria-label="أرشيف"
                          disabled={archived || paid || rowDisabled}
                          onClick={() => void handleArchive(inv)}
                        >
                          {busyArch ? (
                            <Loader2 className={`${invoiceActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                          ) : (
                            <Archive className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />
                          )}
                        </button>
                        <button
                          type="button"
                          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-800 shadow-sm ring-1 ring-red-200/90 transition-[color,background-color,transform,box-shadow] hover:bg-red-200 hover:text-red-950 hover:shadow-md active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:bg-gray-100 disabled:text-gray-400 disabled:shadow-none disabled:ring-gray-200"
                          title="حذف (مسودة فقط)"
                          aria-label="حذف"
                          disabled={inv.status !== InvoiceStatus.DRAFT || rowDisabled}
                          onClick={() => void handleDeleteInvoice(inv)}
                        >
                          {busyDel ? (
                            <Loader2 className={`${invoiceActionIcon} animate-spin`} strokeWidth={2.25} aria-hidden />
                          ) : (
                            <Trash2 className={invoiceActionIcon} strokeWidth={2.25} aria-hidden />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {addOpen && portalTarget
        ? createPortal(
            <div
              className="fixed inset-0"
              style={{ zIndex: 2147483647 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="add-invoice-title"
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
                <div className="flex min-h-[100dvh] justify-center p-3 sm:items-center sm:p-6">
                  <div
                    className="relative my-auto flex w-full min-h-0 max-w-[min(1200px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-2xl shadow-slate-900/20 ring-1 ring-white/60 sm:my-4"
                    style={{ height: "min(92dvh, calc(100dvh - 1.5rem))" }}
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    <div className="flex shrink-0 items-center justify-between border-b border-gray-200 bg-gradient-to-l from-white to-gray-50/90 px-5 py-4">
                      <h2 id="add-invoice-title" className="text-lg font-bold text-brand-dark">
                        إضافة فاتورة
                      </h2>
                      <button
                        type="button"
                        onClick={() => setAddOpen(false)}
                        className="rounded-lg p-2 text-gray-500 transition-colors hover:bg-gray-100"
                        aria-label="إغلاق"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>

                    <form onSubmit={(e) => void handleAddSubmit(e)} className="flex min-h-0 flex-1 flex-col">
                      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5 sm:py-5 [scrollbar-gutter:stable]">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="sm:col-span-2">
                            <p className="text-sm font-semibold text-brand-dark">نوع الفاتورة</p>
                            <div className="mt-2 grid gap-2 sm:grid-cols-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setIsInternational(false);
                                  setRouteEnabled(false);
                                  setAddInternationalWeight("");
                                }}
                                className={`rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
                                  !isInternational
                                    ? "border-brand-light bg-brand-light/10 text-brand-dark"
                                    : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                                }`}
                              >
                                محلية
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setIsInternational(true);
                                  setRouteEnabled(true);
                                  setTaxRate("0");
                                }}
                                className={`rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
                                  isInternational
                                    ? "border-brand-light bg-brand-light/10 text-brand-dark"
                                    : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                                }`}
                              >
                                دولية
                              </button>
                            </div>
                            <p className="mt-2 text-xs text-gray-500">
                              الدولية: تتطلب HS Code وأصل البضاعة لكل بند، وتُظهر مسار الشحن. المحلية: بدون HS/Origin، والمسار اختياري.
                            </p>
                          </div>
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">العملة</label>
                            <select
                              value={currency}
                              onChange={(e) => {
                                const next = e.target.value;
                                setCurrency(next);
                                const code = (next ?? "").trim().toUpperCase();
                                const mapped = taxRatesByCurrency?.[code];
                                const n = typeof mapped === "number" ? mapped : parseFloat(String(mapped ?? ""));
                                setTaxRate(String(Number.isFinite(n) ? n : 0));
                              }}
                              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            >
                              {CURRENCIES.map((c) => (
                                <option key={c.code} value={c.code}>
                                  {c.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">نسبة الضريبة (VAT) %</label>
                            <input
                              type="number"
                              inputMode="decimal"
                              min={0}
                              max={100}
                              step="any"
                              value={taxRate}
                              onChange={(e) => setTaxRate(e.target.value)}
                              placeholder="مثال: 15"
                              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                              dir="ltr"
                              lang="en"
                            />
                            <p className="mt-1 text-xs text-gray-500">من 0 إلى 100</p>
                          </div>
                          <div className="sm:col-span-2">
                            <label className="mb-1 block text-sm font-medium text-gray-700">العميل</label>
                            <input
                              value={clientSearch}
                              onChange={(e) => setClientSearch(e.target.value)}
                              placeholder="ابحث بالاسم أو الشركة…"
                              className="mb-2 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            />
                            <select
                              value={clientId}
                              onChange={(e) => {
                                const v = e.target.value;
                                if (v === "__add__") {
                                  setQuickAddError("");
                                  setQuickAddName("");
                                  setQuickAddContact("");
                                  setQuickAddOpen(true);
                                  return;
                                }
                                setClientId(v);
                              }}
                              required
                              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            >
                              <option value={generalClientId}>عميل عام</option>
                              <option value="__add__">+ إضافة عميل</option>
                              <option value="" disabled>
                                — اختر العميل —
                              </option>
                              {filteredClients.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.company ? `${c.name} (${c.company})` : c.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          {quickAddOpen ? (
                            <div className="sm:col-span-2 rounded-xl border border-gray-200 bg-gray-50/60 p-4">
                              <div className="flex items-center justify-between gap-3">
                                <p className="text-sm font-semibold text-gray-800">إضافة سريعة</p>
                                <button
                                  type="button"
                                  onClick={() => setQuickAddOpen(false)}
                                  className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100"
                                  aria-label="إغلاق"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </div>
                              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                <div>
                                  <label className="mb-1 block text-sm font-medium text-gray-700">اسم العميل</label>
                                  <input
                                    value={quickAddName}
                                    onChange={(e) => setQuickAddName(e.target.value)}
                                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                    placeholder="مثال: شركة TAMZ"
                                    required
                                  />
                                </div>
                                <div>
                                  <label className="mb-1 block text-sm font-medium text-gray-700">رقم التواصل</label>
                                  <input
                                    value={quickAddContact}
                                    onChange={(e) => setQuickAddContact(e.target.value)}
                                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                    placeholder="+966…"
                                    dir="ltr"
                                    lang="en"
                                    required
                                  />
                                </div>
                              </div>
                              {quickAddError ? <p className="mt-2 text-sm text-red-600">{quickAddError}</p> : null}
                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleQuickAddClient()}
                                  disabled={quickAddSaving}
                                  className="rounded-lg bg-brand-dark px-4 py-2 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                                >
                                  {quickAddSaving ? "جاري الإضافة…" : "إضافة"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setQuickAddOpen(false)}
                                  className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                                >
                                  إلغاء
                                </button>
                              </div>
                            </div>
                          ) : null}
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">تاريخ الاستحقاق</label>
                            <input
                              type="date"
                              value={dueDate}
                              onChange={(e) => setDueDate(e.target.value)}
                              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">ملاحظات (اختياري)</label>
                            <textarea
                              value={notes}
                              onChange={(e) => setNotes(e.target.value)}
                              rows={2}
                              className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            />
                          </div>
                        </div>

                        {isInternational ? (
                          <div className="rounded-lg border border-gray-200 bg-sky-50/40 p-4">
                            <p className="text-sm font-semibold text-brand-dark">مسار الشحن (من / إلى)</p>
                            {operatingCountries.length === 0 ? (
                              <p className="mt-2 text-sm text-amber-800">
                                لا توجد دول معتمدة. افتح{" "}
                                <a href="/dashboard/settings" className="font-semibold underline hover:text-brand-dark">
                                  الإعدادات
                                </a>{" "}
                                وأضف دولاً أولاً.
                              </p>
                            ) : (
                              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                              <div className="space-y-3 rounded-md border border-white/80 bg-white/90 p-3 shadow-sm">
                                <p className="text-xs font-bold uppercase tracking-wide text-gray-500">من</p>
                                <div>
                                  <label className="mb-1 block text-xs font-medium text-gray-700">الدولة</label>
                                  <select
                                    value={addFromCountry}
                                    onChange={(e) => setAddFromCountry(e.target.value)}
                                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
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
                                  <label className="mb-1 block text-xs font-medium text-gray-700">
                                    المدينة <span className="font-normal text-gray-500">(اختياري)</span>
                                  </label>
                                  <input
                                    type="text"
                                    value={addFromCity}
                                    onChange={(e) => setAddFromCity(e.target.value)}
                                    placeholder="مثال: الرياض"
                                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                  />
                                </div>
                              </div>
                              <div className="space-y-3 rounded-md border border-white/80 bg-white/90 p-3 shadow-sm">
                                <p className="text-xs font-bold uppercase tracking-wide text-gray-500">إلى</p>
                                <div>
                                  <label className="mb-1 block text-xs font-medium text-gray-700">الدولة</label>
                                  <select
                                    value={addToCountry}
                                    onChange={(e) => setAddToCountry(e.target.value)}
                                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                  >
                                    <option value="">— اختر الدولة —</option>
                                    {operatingCountries.map((c) => (
                                      <option key={`to-${c}`} value={c}>
                                        {c}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="mb-1 block text-xs font-medium text-gray-700">
                                    المدينة <span className="font-normal text-gray-500">(اختياري)</span>
                                  </label>
                                  <input
                                    type="text"
                                    value={addToCity}
                                    onChange={(e) => setAddToCity(e.target.value)}
                                    placeholder="مثال: الخبر"
                                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                  />
                                </div>
                              </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="rounded-lg border border-gray-200 bg-sky-50/40 p-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <p className="text-sm font-semibold text-brand-dark">مسار الشحن (اختياري)</p>
                              <button
                                type="button"
                                onClick={() => {
                                  setRouteEnabled((v) => {
                                    const next = !v;
                                    if (!next) {
                                      setAddFromCountry("");
                                      setAddFromCity("");
                                      setAddToCountry("");
                                      setAddToCity("");
                                    }
                                    return next;
                                  });
                                }}
                                className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                              >
                                {routeEnabled ? "إخفاء المسار" : "إضافة مسار"}
                              </button>
                            </div>
                            {routeEnabled ? (
                              operatingCountries.length === 0 ? (
                                <p className="mt-2 text-sm text-amber-800">
                                  لا توجد دول معتمدة. افتح{" "}
                                  <a href="/dashboard/settings" className="font-semibold underline hover:text-brand-dark">
                                    الإعدادات
                                  </a>{" "}
                                  وأضف دولاً أولاً.
                                </p>
                              ) : (
                                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                                  <div className="space-y-3 rounded-md border border-white/80 bg-white/90 p-3 shadow-sm">
                                    <p className="text-xs font-bold uppercase tracking-wide text-gray-500">من</p>
                                    <div>
                                      <label className="mb-1 block text-xs font-medium text-gray-700">الدولة</label>
                                      <select
                                        value={addFromCountry}
                                        onChange={(e) => setAddFromCountry(e.target.value)}
                                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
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
                                      <label className="mb-1 block text-xs font-medium text-gray-700">
                                        المدينة <span className="font-normal text-gray-500">(اختياري)</span>
                                      </label>
                                      <input
                                        type="text"
                                        value={addFromCity}
                                        onChange={(e) => setAddFromCity(e.target.value)}
                                        placeholder="مثال: الرياض"
                                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                      />
                                    </div>
                                  </div>
                                  <div className="space-y-3 rounded-md border border-white/80 bg-white/90 p-3 shadow-sm">
                                    <p className="text-xs font-bold uppercase tracking-wide text-gray-500">إلى</p>
                                    <div>
                                      <label className="mb-1 block text-xs font-medium text-gray-700">الدولة</label>
                                      <select
                                        value={addToCountry}
                                        onChange={(e) => setAddToCountry(e.target.value)}
                                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                      >
                                        <option value="">— اختر الدولة —</option>
                                        {operatingCountries.map((c) => (
                                          <option key={`to-${c}`} value={c}>
                                            {c}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    <div>
                                      <label className="mb-1 block text-xs font-medium text-gray-700">
                                        المدينة <span className="font-normal text-gray-500">(اختياري)</span>
                                      </label>
                                      <input
                                        type="text"
                                        value={addToCity}
                                        onChange={(e) => setAddToCity(e.target.value)}
                                        placeholder="مثال: الخبر"
                                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                                      />
                                    </div>
                                  </div>
                                </div>
                              )
                            ) : (
                              <p className="mt-2 text-sm text-gray-600">المسار غير مطلوب للفاتورة المحلية.</p>
                            )}
                          </div>
                        )}

                        <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50/80 p-3">
                          <p className="text-sm font-medium text-gray-800">ملخص البنود</p>
                          <p className="mt-1 text-xs text-gray-600">
                            {!isSar ? (
                              <>
                                مجموع الكميات:{" "}
                                <span className="font-semibold tabular-nums">{formatNumber(sumQty)}</span>
                                {" — "}
                              </>
                            ) : null}
                            الإجمالي قبل الضريبة:{" "}
                            <span className="font-semibold tabular-nums">
                              {formatDecimal(grandLineTotal, 2)} {currency}
                            </span>
                            {" — "}
                            الضريبة:{" "}
                            <span className="font-semibold tabular-nums">
                              {formatDecimal(addModalTaxAmount, 2)} {currency}
                            </span>
                            {" — "}
                            الإجمالي شامل الضريبة:{" "}
                            <span className="font-semibold tabular-nums">
                              {formatDecimal(addModalGrandTotal, 2)} {currency}
                            </span>
                          </p>
                        </div>

                        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-inner">
                          <table
                            lang="en"
                            className={`w-full border-collapse text-sm ${isInternational ? "min-w-[56rem]" : "min-w-[44rem]"}`}
                          >
                            <thead>
                              <tr className="border-b border-gray-200 bg-gray-50 text-xs font-semibold text-gray-700">
                                <th className="w-10 whitespace-nowrap px-2 py-2.5 text-center">#</th>
                                <th className="min-w-[10rem] px-2 py-2.5 text-right">الوصف</th>
                      {isInternational ? (
                                  <>
                          <th className="w-40 whitespace-nowrap px-2 py-2.5 text-center">HS Code</th>
                          <th className="w-28 whitespace-nowrap px-2 py-2.5 text-right">أصل البضاعة</th>
                                  </>
                                ) : null}
                                <th className="w-28 whitespace-nowrap px-2 py-2.5 text-center">سعر الوحدة</th>
                                <th className="w-24 whitespace-nowrap px-2 py-2.5 text-center">الكمية</th>
                                <th className="w-32 whitespace-nowrap px-2 py-2.5 text-center">إجمالي البند</th>
                                <th className="w-14 px-1 py-2.5 text-center" aria-label="حذف" />
                              </tr>
                            </thead>
                            <tbody>
                              {lines.map((line, idx) => (
                                <tr
                                  key={line.key}
                                  className="border-b border-gray-100 align-middle transition-colors odd:bg-white even:bg-gray-50/40 hover:bg-brand-light/[0.04]"
                                >
                                  <td className="px-2 py-1.5 text-center text-xs font-medium text-gray-500">{idx + 1}</td>
                                  <td className="px-2 py-1.5">
                                    <input
                                      value={line.description}
                                      onChange={(e) => {
                                        const v = e.target.value;
                                        setLines((prev) =>
                                          prev.map((x) => (x.key === line.key ? { ...x, description: v } : x)),
                                        );
                                      }}
                                      className="w-full min-w-0 rounded-md border border-gray-300 px-2 py-1.5 text-sm focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                      placeholder="وصف البند"
                                    />
                                  </td>
                        {isInternational ? (
                                    <>
                                      <td className="px-2 py-1.5">
                                        <input
                                          value={line.hsCode}
                                          onChange={(e) => {
                                            const v = e.target.value;
                                            setLines((prev) =>
                                              prev.map((x) => (x.key === line.key ? { ...x, hsCode: v } : x)),
                                            );
                                          }}
                                          className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                          placeholder="8544.42"
                                          dir="ltr"
                                        />
                                      </td>
                                      <td className="px-2 py-1.5">
                                        <input
                                          value={line.origin}
                                          onChange={(e) => {
                                            const v = e.target.value;
                                            setLines((prev) =>
                                              prev.map((x) => (x.key === line.key ? { ...x, origin: v } : x)),
                                            );
                                          }}
                                className="w-full min-w-0 rounded-md border border-gray-300 px-2 py-1.5 text-sm focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                          placeholder="الصين…"
                                        />
                                      </td>
                                    </>
                                  ) : null}
                                  <td className="px-2 py-1.5">
                                    <input
                                      type="number"
                                      inputMode="decimal"
                                      min={0}
                                      step="any"
                                      value={line.unitPrice}
                                      onChange={(e) => {
                                        const v = e.target.value;
                                        setLines((prev) =>
                                          prev.map((x) => (x.key === line.key ? { ...x, unitPrice: v } : x)),
                                        );
                                      }}
                                      className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm tabular-nums focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                      dir="ltr"
                                    />
                                  </td>
                                  <td className="px-2 py-1.5">
                                    <input
                                      type="number"
                                      inputMode="decimal"
                                      min={0}
                                      step="any"
                                      value={line.quantity}
                                      onChange={(e) => {
                                        const v = e.target.value;
                                        setLines((prev) =>
                                          prev.map((x) => (x.key === line.key ? { ...x, quantity: v } : x)),
                                        );
                                      }}
                                      className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm tabular-nums focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                      dir="ltr"
                                    />
                                  </td>
                                  <td className="px-2 py-1.5">
                                    <div
                                      className="rounded-md border border-gray-200 bg-gray-100/80 px-2 py-1.5 text-center text-sm tabular-nums text-gray-900"
                                      dir="ltr"
                                    >
                                      {formatDecimal(lineTotals[idx], 2)}{" "}
                                      <span className="text-xs text-gray-600">{currency}</span>
                                    </div>
                                  </td>
                                  <td className="px-1 py-1.5 text-center">
                                    {lines.length > 1 ? (
                                      <button
                                        type="button"
                                        className="inline-flex rounded-md p-1.5 text-red-600 hover:bg-red-50"
                                        title="حذف السطر"
                                        aria-label="حذف السطر"
                                        onClick={() => setLines((prev) => prev.filter((x) => x.key !== line.key))}
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    ) : (
                                      <span className="inline-block w-8 text-center text-gray-300">—</span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                            {isSar && !isInternational ? (
                              <tfoot>
                                <tr className="border-t-2 border-brand-light/40 bg-gray-100/95">
                                  <td colSpan={8} className="px-3 py-3">
                                    <div className="flex flex-wrap items-center justify-between gap-4 text-sm text-gray-900">
                                      <span className="font-semibold">
                                        مجموع الكميات:{" "}
                                        <span className="tabular-nums font-bold" dir="ltr" lang="en">
                                          {formatNumber(sumQty)}
                                        </span>
                                      </span>
                                      <span className="flex flex-wrap items-center gap-2">
                                        <label
                                          htmlFor="invoice-add-total-weight-kg"
                                          className="font-semibold whitespace-nowrap"
                                        >
                                          الوزن الإجمالي (كجم)
                                        </label>
                                        <input
                                          id="invoice-add-total-weight-kg"
                                          type="number"
                                          inputMode="decimal"
                                          min={0}
                                          step="any"
                                          value={addTotalWeightKg}
                                          onChange={(e) => setAddTotalWeightKg(e.target.value)}
                                          placeholder="0"
                                          className="w-32 rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm tabular-nums focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                                          dir="ltr"
                                          lang="en"
                                        />
                                      </span>
                                    </div>
                                  </td>
                                </tr>
                              </tfoot>
                            ) : null}
                          </table>
                        </div>

                        {isInternational ? (
                          <div className="rounded-lg border border-gray-200 bg-gray-50/60 p-4">
                            <label className="mb-1 block text-sm font-medium text-gray-700">
                              الوزن الإجمالي ({internationalWeightUnit})
                              {internationalWeightRequired ? <span className="text-red-500"> *</span> : null}
                            </label>
                            <input
                              type="number"
                              inputMode="decimal"
                              min={0}
                              step="any"
                              value={addInternationalWeight}
                              onChange={(e) => setAddInternationalWeight(e.target.value)}
                              placeholder="مثال: 1250.5"
                              required={internationalWeightRequired}
                              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                              dir="ltr"
                              lang="en"
                            />
                          </div>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => setLines((prev) => [...prev, newLine()])}
                          className="text-sm font-medium text-brand-light hover:underline"
                        >
                          + إضافة بند
                        </button>

                        {addError ? <p className="text-center text-sm text-red-600">{addError}</p> : null}
                      </div>

                      <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-gray-200 bg-white px-5 py-4">
                        <button
                          type="button"
                          onClick={() => setAddOpen(false)}
                          className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                        >
                          إلغاء
                        </button>
                        <button
                          type="submit"
                          disabled={addSaving}
                          className="rounded-lg bg-brand-light px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                        >
                          {addSaving ? "جاري الحفظ…" : "حفظ"}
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

      {editTarget && portalTarget
        ? createPortal(
            <div
              className="fixed inset-0"
              style={{ zIndex: 2147483647 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-invoice-title"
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
                    className="relative my-auto w-full max-w-lg shrink-0 rounded-2xl border border-gray-200/80 bg-white shadow-2xl ring-1 ring-white/60 sm:my-4"
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between border-b border-gray-200 px-6 py-5">
                      <div>
                        <h2 id="edit-invoice-title" className="text-lg font-bold text-brand-dark">
                          تحديث الفاتورة
                        </h2>
                        <p className="mt-0.5 text-sm text-gray-600">{editTarget.invoiceNumber}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditTarget(null)}
                        className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                        aria-label="إغلاق"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                    <form onSubmit={(e) => void handleEditSave(e)} className="flex flex-col">
                      <div className="max-h-[min(70vh,32rem)] space-y-4 overflow-y-auto px-6 py-5">
                        <div
                          className="rounded-lg border border-stone-200 bg-stone-50/90 px-3 py-2.5 text-sm text-stone-800"
                          dir="ltr"
                          lang="en"
                        >
                          <div className="flex flex-wrap justify-between gap-2 tabular-nums">
                            <span>الإجمالي</span>
                            <span className="font-medium">
                              {fmtMoney(editTarget.total, editTarget.currency)}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap justify-between gap-2 tabular-nums">
                            <span>المدفوع</span>
                            <span className="font-medium">
                              {fmtMoney(editTarget.amountPaid, editTarget.currency)}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap justify-between gap-2 border-t border-stone-200/80 pt-1.5 tabular-nums">
                            <span>المتبقي</span>
                            <span className="font-semibold text-brand-dark">
                              {fmtMoney(
                                Math.max(0, editTarget.total - editTarget.amountPaid),
                                editTarget.currency,
                              )}
                            </span>
                          </div>
                        </div>
                        <div>
                          <label className="mb-1 block text-sm font-medium text-gray-700">تاريخ الاستحقاق</label>
                          <input
                            type="date"
                            value={editDue}
                            onChange={(e) => setEditDue(e.target.value)}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-sm font-medium text-gray-700">ملاحظات</label>
                          <textarea
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            rows={3}
                            className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-sm font-medium text-gray-700">
                            تسجيل دفعة الآن (اختياري)
                          </label>
                          <p className="mb-1.5 text-xs text-gray-500">
                            يمكن دفع جزء من المبلغ فقط؛ لا يلزم تسديد 100٪ دفعة واحدة.
                          </p>
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step="any"
                            value={editPaymentAmount}
                            onChange={(e) => setEditPaymentAmount(e.target.value)}
                            disabled={
                              editTarget.status === InvoiceStatus.PAID || editCancelInvoice
                            }
                            placeholder={`0 — ${editTarget.currency}`}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30 disabled:bg-gray-100 disabled:text-gray-500"
                            dir="ltr"
                            lang="en"
                          />
                          {editTarget.status === InvoiceStatus.PAID ? (
                            <p className="mt-1 text-xs text-gray-500">الفاتورة مسددة بالكامل.</p>
                          ) : null}
                        </div>
                        <div className="space-y-2">
                          <div>
                            <p className="text-sm font-medium text-gray-800">خطة الأقساط (اختياري)</p>
                            <p className="text-xs text-gray-500">
                              جدولة دفعات حسب الشهور أو أي تواريخ؛ المبالغ يمكن أن تختلف بين كل دفعة.
                            </p>
                          </div>
                          {editInstallments.map((row) => (
                            <div
                              key={row.key}
                              className="flex flex-col gap-2 rounded-lg border border-gray-200 bg-gray-50/80 p-3 sm:flex-row sm:items-end"
                            >
                              <div className="min-w-0 flex-1">
                                <label className="mb-1 block text-xs font-medium text-gray-600">
                                  تاريخ الاستحقاق
                                </label>
                                <input
                                  type="date"
                                  value={row.dueDate}
                                  onChange={(e) =>
                                    setEditInstallments((prev) =>
                                      prev.map((x) =>
                                        x.key === row.key ? { ...x, dueDate: e.target.value } : x,
                                      ),
                                    )
                                  }
                                  className="w-full rounded-md border border-gray-300 px-2 py-2 text-sm text-gray-900"
                                />
                              </div>
                              <div className="w-full min-w-0 flex-1 sm:max-w-[9rem]">
                                <label className="mb-1 block text-xs font-medium text-gray-600">المبلغ</label>
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  min={0}
                                  step="any"
                                  value={row.amount}
                                  onChange={(e) =>
                                    setEditInstallments((prev) =>
                                      prev.map((x) =>
                                        x.key === row.key ? { ...x, amount: e.target.value } : x,
                                      ),
                                    )
                                  }
                                  placeholder="0"
                                  className="w-full rounded-md border border-gray-300 px-2 py-2 text-sm tabular-nums text-gray-900"
                                  dir="ltr"
                                  lang="en"
                                />
                              </div>
                              <button
                                type="button"
                                className="shrink-0 text-xs font-medium text-red-600 hover:underline sm:pb-2"
                                onClick={() =>
                                  setEditInstallments((prev) => prev.filter((x) => x.key !== row.key))
                                }
                              >
                                حذف
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => setEditInstallments((prev) => [...prev, newInstallmentRow()])}
                            className="text-sm font-medium text-brand-light hover:underline"
                          >
                            + إضافة قسط
                          </button>
                        </div>
                        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-amber-200/90 bg-amber-50/80 px-3 py-3">
                          <input
                            type="checkbox"
                            checked={editCancelInvoice}
                            disabled={editTarget.status === InvoiceStatus.PAID}
                            onChange={(e) => setEditCancelInvoice(e.target.checked)}
                            className="mt-1 size-4 rounded border-gray-300 text-amber-700 focus:ring-amber-500"
                          />
                          <span className="text-sm text-amber-950">
                            إلغاء وأرشفة الفاتورة (مؤرشفة — لا تُحسب قيد التحصيل النشط)
                            {editTarget.status === InvoiceStatus.PAID ? (
                              <span className="mt-1 block text-xs text-gray-600">
                                غير متاح للفاتورة المدفوعة بالكامل.
                              </span>
                            ) : null}
                          </span>
                        </label>
                        {editError ? <p className="text-sm text-red-600">{editError}</p> : null}
                      </div>
                      <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-gray-200 px-6 py-5">
                        <button
                          type="button"
                          onClick={() => setEditTarget(null)}
                          className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                        >
                          إلغاء
                        </button>
                        <button
                          type="submit"
                          disabled={editSaving}
                          className="rounded-lg bg-brand-light px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-accent disabled:opacity-60"
                        >
                          {editSaving ? "جاري الحفظ…" : "حفظ"}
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
