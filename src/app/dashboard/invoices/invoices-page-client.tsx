"use client";

import {
  applyInvoiceUpdate,
  createInvoice,
  deleteInvoice,
  getInvoices,
  sendInvoice,
  setInvoiceSettlementStatus,
} from "@/backend/actions/invoice-actions";
<<<<<<< HEAD
=======
import { createClient } from "@/backend/actions/client-actions";
>>>>>>> refs/remotes/origin/main
import type { Client, Invoice, InvoiceInstallment, InvoiceItem } from "@/generated/prisma/browser";
import { InvoiceStatus } from "@/generated/prisma/enums";
import { useDashboardModalOverlay } from "@/components/dashboard/dashboard-modal-context";
import { QUOTE_CURRENCY_OPTIONS as CURRENCIES } from "@/frontend/constants/quote-currencies";
import { formatDate, formatDecimal } from "@/frontend/format";
import { Archive, FileDown, Loader2, Mail, Pencil, Plus, Receipt, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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

function formatInvoiceRoute(inv: InvoiceListRow): string {
  if (!inv.fromCountry?.trim() && !inv.toCountry?.trim()) return "—";
  return `${inv.fromCity}, ${inv.fromCountry} ← ${inv.toCity}, ${inv.toCountry}`;
}

type LineDraft = {
  key: string;
  description: string;
  quantity: string;
  unitPrice: string;
};

function newLine(): LineDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    description: "",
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
<<<<<<< HEAD
  clients: Client[];
  operatingCountries: string[];
};

export function InvoicesPageClient({ initialInvoices, initialListScope, clients, operatingCountries }: Props) {
=======
  clients: Array<Pick<Client, "id" | "name" | "company">>;
  generalClientId: string;
  operatingCountries: string[];
  defaultCurrency: string;
  defaultTaxRate: number;
};

export function InvoicesPageClient({
  initialInvoices,
  initialListScope,
  clients: initialClients,
  generalClientId,
  operatingCountries,
  defaultCurrency,
  defaultTaxRate,
}: Props) {
>>>>>>> refs/remotes/origin/main
  const { setFullscreenModalOpen } = useDashboardModalOverlay();
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [invoices, setInvoices] = useState(initialInvoices);
  const [listScope, setListScope] = useState<ListScope>(initialListScope);
<<<<<<< HEAD
=======
  const [clients, setClients] = useState(() => [...initialClients]);
>>>>>>> refs/remotes/origin/main
  const scopeEffectSkip = useRef(true);
  const scopeFetchGen = useRef(0);
  const [scopeListLoading, setScopeListLoading] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [addSaving, setAddSaving] = useState(false);
  const [addError, setAddError] = useState("");
<<<<<<< HEAD
  const [clientId, setClientId] = useState("");
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [currency, setCurrency] = useState<string>(CURRENCIES[0].code);
  const [taxRate, setTaxRate] = useState("0");
=======
  const [clientId, setClientId] = useState(() => generalClientId || "");
  const [clientSearch, setClientSearch] = useState("");
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddName, setQuickAddName] = useState("");
  const [quickAddContact, setQuickAddContact] = useState("");
  const [quickAddSaving, setQuickAddSaving] = useState(false);
  const [quickAddError, setQuickAddError] = useState("");
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [currency, setCurrency] = useState<string>(defaultCurrency || CURRENCIES[0].code);
  const [taxRate, setTaxRate] = useState(() => String(Number.isFinite(defaultTaxRate) ? defaultTaxRate : 0));
>>>>>>> refs/remotes/origin/main
  const [notes, setNotes] = useState("");
  const [addFromCountry, setAddFromCountry] = useState("");
  const [addFromCity, setAddFromCity] = useState("");
  const [addToCountry, setAddToCountry] = useState("");
  const [addToCity, setAddToCity] = useState("");
  const [lines, setLines] = useState<LineDraft[]>(() => [newLine()]);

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

  async function refreshList(scope: ListScope = listScope) {
    const params: {
      limit: number;
      quoteConversionOnly?: boolean;
      standaloneOnly?: boolean;
    } = { limit: 500 };
    if (scope === "from_quote") params.quoteConversionOnly = true;
    else if (scope === "manual") params.standaloneOnly = true;
    const r = await getInvoices(params);
    if (r.success) setInvoices(r.data.data as InvoiceListRow[]);
  }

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
  }, [listScope]);

  function openAddModal() {
    setAddError("");
<<<<<<< HEAD
    setClientId("");
    setDueDate(new Date().toISOString().slice(0, 10));
    setCurrency(CURRENCIES[0].code);
    setTaxRate("0");
=======
    setClientId(generalClientId || "");
    setClientSearch("");
    setDueDate(new Date().toISOString().slice(0, 10));
    setCurrency(defaultCurrency || CURRENCIES[0].code);
    setTaxRate(String(Number.isFinite(defaultTaxRate) ? defaultTaxRate : 0));
>>>>>>> refs/remotes/origin/main
    setNotes("");
    setAddFromCountry("");
    setAddFromCity("");
    setAddToCountry("");
    setAddToCity("");
    setLines([newLine()]);
    setAddOpen(true);
  }

<<<<<<< HEAD
=======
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

>>>>>>> refs/remotes/origin/main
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
    if (operatingCountries.length > 0) {
      if (!addFromCountry || !addToCountry) {
        setAddError("اختر الدولة لـ «من» و«إلى» من القائمة المعتمدة في الإعدادات.");
        return;
      }
      if (!addFromCity.trim() || !addToCity.trim()) {
        setAddError("أدخل المدينة لـ «من» و«إلى».");
        return;
      }
    }
    setAddSaving(true);
    try {
      const r = await createInvoice({
        clientId,
        dueDate,
        currency,
        taxRate: tr,
        notes: notes.trim() || null,
        fromCountry: operatingCountries.length > 0 ? addFromCountry : "",
        fromCity: operatingCountries.length > 0 ? addFromCity.trim() : "",
        toCountry: operatingCountries.length > 0 ? addToCountry : "",
        toCity: operatingCountries.length > 0 ? addToCity.trim() : "",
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
      await refreshList();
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
      await refreshList();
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
      await refreshList();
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
      await refreshList();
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

  return (
    <div dir="rtl" lang="ar">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-dark">الفواتير</h1>
        </div>
        <button
          type="button"
          onClick={openAddModal}
<<<<<<< HEAD
          className="group relative isolate inline-flex items-center gap-2 overflow-hidden rounded-md border-2 border-dashed border-stone-400/90 bg-gradient-to-b from-[#fffefb] via-[#faf7f0] to-[#ebe6dc] px-3 py-2.5 ps-4 text-sm font-bold text-stone-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_3px_0_#a89f8f,0_8px_20px_rgba(55,48,35,0.12)] transition-[transform,box-shadow,filter] hover:-translate-y-0.5 hover:border-stone-500 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_4px_0_#9a9185,0_12px_26px_rgba(55,48,35,0.14)] active:translate-y-px active:shadow-[inset_0_1px_0_rgba(255,255,255,0.75),0_2px_0_#a89f8f,0_4px_12px_rgba(55,48,35,0.1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-light focus-visible:ring-offset-2"
        >
          <span
            className="pointer-events-none absolute inset-y-2 start-0 w-2.5 bg-[repeating-linear-gradient(180deg,transparent_0_5px,rgba(120,113,104,0.22)_5px_6px)]"
            aria-hidden
          />
          <span className="relative flex shrink-0 items-center justify-center rounded border border-stone-300/80 bg-white/90 p-1.5 shadow-sm ring-1 ring-white/60">
            <Receipt className="h-[1.125rem] w-[1.125rem] text-stone-700" strokeWidth={2} aria-hidden />
          </span>
          <span className="relative inline-flex items-center gap-1.5 whitespace-nowrap">
            <Plus className="h-4 w-4 text-brand-light drop-shadow-sm" strokeWidth={2.5} aria-hidden />
=======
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
>>>>>>> refs/remotes/origin/main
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

      <div
        className="mt-6 overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm"
        aria-busy={scopeListLoading}
      >
        <table className="min-w-full divide-y divide-gray-200 text-sm">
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
            {invoices.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-gray-500">
                  لا توجد فواتير في هذا العرض. استخدم «تحويل إلى فاتورة» من عروض الأسعار، أو «إضافة فاتورة»، أو غيّر التصفية.
                </td>
              </tr>
            ) : (
              invoices.map((inv) => {
                const busySend = rowBusy?.id === inv.id && rowBusy.kind === "send";
                const busyDl = rowBusy?.id === inv.id && rowBusy.kind === "download";
                const busyArch = rowBusy?.id === inv.id && rowBusy.kind === "archive";
                const busyDel = rowBusy?.id === inv.id && rowBusy.kind === "delete";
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
            <div className="fixed inset-0" style={{ zIndex: 2147483647 }} role="dialog" aria-modal="true" aria-labelledby="add-invoice-title" dir="rtl" lang="ar">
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
                      <h2 id="add-invoice-title" className="text-lg font-bold text-brand-dark">
                        إضافة فاتورة
                      </h2>
                      <button
                        type="button"
                        onClick={() => setAddOpen(false)}
                        className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                        aria-label="إغلاق"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                    <form onSubmit={(e) => void handleAddSubmit(e)} className="flex max-h-[min(88dvh,calc(100dvh-2rem))] flex-col">
                      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5 [scrollbar-gutter:stable]">
                        <div>
                          <label className="mb-1 block text-sm font-medium text-gray-700">العميل</label>
<<<<<<< HEAD
                          <select
                            value={clientId}
                            onChange={(e) => setClientId(e.target.value)}
                            required
                            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          >
                            <option value="">— اختر العميل —</option>
                            {clients.map((c) => (
=======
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
>>>>>>> refs/remotes/origin/main
                              <option key={c.id} value={c.id}>
                                {c.company ? `${c.name} (${c.company})` : c.name}
                              </option>
                            ))}
                          </select>
                        </div>
<<<<<<< HEAD
=======
                        {quickAddOpen ? (
                          <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4">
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
>>>>>>> refs/remotes/origin/main
                        <div className="grid gap-4 sm:grid-cols-2">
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
                            <label className="mb-1 block text-sm font-medium text-gray-700">العملة</label>
                            <select
                              value={currency}
                              onChange={(e) => setCurrency(e.target.value)}
                              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            >
                              {CURRENCIES.map((c) => (
                                <option key={c.code} value={c.code}>
                                  {c.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <div>
                          <label className="mb-1 block text-sm font-medium text-gray-700">نسبة الضريبة %</label>
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            max={100}
                            step="any"
                            value={taxRate}
                            onChange={(e) => setTaxRate(e.target.value)}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                            dir="ltr"
                            lang="en"
                          />
                        </div>
                        {operatingCountries.length > 0 ? (
                          <div className="rounded-lg border border-sky-200/80 bg-sky-50/50 p-4">
                            <p className="text-sm font-semibold text-brand-dark">مسار الشحن (من / إلى)</p>
                            <div className="mt-3 grid gap-4 sm:grid-cols-2">
                              <div className="space-y-2 rounded-md border border-white bg-white/90 p-3">
                                <p className="text-xs font-bold text-gray-500">من</p>
                                <select
                                  value={addFromCountry}
                                  onChange={(e) => setAddFromCountry(e.target.value)}
                                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900"
                                >
                                  <option value="">— الدولة —</option>
                                  {operatingCountries.map((c) => (
                                    <option key={c} value={c}>
                                      {c}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="text"
                                  value={addFromCity}
                                  onChange={(e) => setAddFromCity(e.target.value)}
                                  placeholder="المدينة"
                                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900"
                                />
                              </div>
                              <div className="space-y-2 rounded-md border border-white bg-white/90 p-3">
                                <p className="text-xs font-bold text-gray-500">إلى</p>
                                <select
                                  value={addToCountry}
                                  onChange={(e) => setAddToCountry(e.target.value)}
                                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900"
                                >
                                  <option value="">— الدولة —</option>
                                  {operatingCountries.map((c) => (
                                    <option key={`to-${c}`} value={c}>
                                      {c}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="text"
                                  value={addToCity}
                                  onChange={(e) => setAddToCity(e.target.value)}
                                  placeholder="المدينة"
                                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900"
                                />
                              </div>
                            </div>
                          </div>
                        ) : null}
                        <div>
                          <label className="mb-1 block text-sm font-medium text-gray-700">ملاحظات (اختياري)</label>
                          <textarea
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            rows={2}
                            className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
                          />
                        </div>
                        <div className="space-y-2">
                          <p className="text-sm font-medium text-gray-800">البنود</p>
                          {lines.map((line, idx) => (
                            <div key={line.key} className="rounded-lg border border-gray-200 bg-gray-50/80 p-3 space-y-2">
                              <input
                                value={line.description}
                                onChange={(e) =>
                                  setLines((prev) =>
                                    prev.map((x) => (x.key === line.key ? { ...x, description: e.target.value } : x)),
                                  )
                                }
                                className="w-full rounded-md border border-gray-300 px-2 py-2 text-sm"
                                placeholder="الوصف"
                              />
                              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  min={0}
                                  step="any"
                                  value={line.quantity}
                                  onChange={(e) =>
                                    setLines((prev) =>
                                      prev.map((x) => (x.key === line.key ? { ...x, quantity: e.target.value } : x)),
                                    )
                                  }
                                  className="rounded-md border border-gray-300 px-2 py-2 text-sm tabular-nums"
                                  placeholder="الكمية"
                                  dir="ltr"
                                />
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  min={0}
                                  step="any"
                                  value={line.unitPrice}
                                  onChange={(e) =>
                                    setLines((prev) =>
                                      prev.map((x) => (x.key === line.key ? { ...x, unitPrice: e.target.value } : x)),
                                    )
                                  }
                                  className="rounded-md border border-gray-300 px-2 py-2 text-sm tabular-nums"
                                  placeholder="سعر الوحدة"
                                  dir="ltr"
                                />
                                <div className="col-span-2 flex items-center justify-between gap-2 sm:col-span-1">
                                  <span className="text-xs text-gray-600">إجمالي البند</span>
                                  <span className="text-sm font-medium tabular-nums" dir="ltr">
                                    {formatDecimal(lineTotals[idx], 2)} {currency}
                                  </span>
                                </div>
                              </div>
                              {lines.length > 1 ? (
                                <button
                                  type="button"
                                  className="text-xs font-medium text-red-600 hover:underline"
                                  onClick={() => setLines((prev) => prev.filter((x) => x.key !== line.key))}
                                >
                                  حذف البند
                                </button>
                              ) : null}
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => setLines((prev) => [...prev, newLine()])}
                            className="text-sm font-medium text-brand-light hover:underline"
                          >
                            + إضافة بند
                          </button>
                        </div>
                        {addError ? <p className="text-sm text-red-600">{addError}</p> : null}
                      </div>
                      <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-gray-200 px-6 py-5">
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
