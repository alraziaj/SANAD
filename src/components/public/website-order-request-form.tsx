"use client";

import { ClientType } from "@/generated/prisma/enums";
import {
  WEBSITE_ORDER_CARGO_CATEGORY_KEYS,
  WEBSITE_ORDER_CARGO_CATEGORY_LABELS,
  websiteOrderRequestSchema,
} from "@/frontend/validations/website-order-request";
import { useLocale } from "@/i18n/locale-context";
import { ChevronLeft, Loader2, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

const MAX_IMAGES = 6;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export type OrderRequestStepId =
  | "request_type"
  | "contact"
  | "email"
  | "scope"
  | "ship_role"
  | "cargo"
  | "storage_period"
  | "local_country"
  | "local_places"
  | "intl_from"
  | "intl_to"
  | "intl_extras"
  | "schedule"
  | "dims"
  | "photos";

function getStepIds(input: { requestType: "SHIPPING" | "STORAGE"; scope: "LOCAL" | "INTERNATIONAL" }): OrderRequestStepId[] {
  const head: OrderRequestStepId[] = ["request_type", "contact", "email"];
  const tail: OrderRequestStepId[] = ["schedule", "dims", "photos"];
  if (input.requestType === "STORAGE") {
    return [...head, "storage_period", ...tail];
  }
  const pre: OrderRequestStepId[] = [...head, "scope", "ship_role"];
  if (input.scope === "LOCAL") {
    return [...pre, "cargo", "local_country", "local_places", ...tail];
  }
  return [...pre, "cargo", "intl_from", "intl_to", "intl_extras", ...tail];
}

function emptyDraft() {
  return {
    requestType: "SHIPPING" as "SHIPPING" | "STORAGE",
    fullName: "",
    whatsapp: "",
    email: "",
    clientKind: ClientType.INDIVIDUAL as ClientType,
    shipmentScope: "INTERNATIONAL" as "LOCAL" | "INTERNATIONAL",
    shippingClientRole: "RECEIVER" as "SENDER" | "RECEIVER",
    senderPhone: "",
    receiverName: "",
    receiverPhone: "",
    storageFrom: "",
    storageTo: "",
    cargoCategory: "GENERAL_MERCHANDISE" as string,
    cargoOtherDetail: "",
    weightKg: "",
    pieceCount: "",
    totalVolume: "",
    pickupDate: "",
    fromCountry: "",
    fromCity: "",
    toCountry: "",
    toCity: "",
    itemOrigin: "",
    declaredPrice: "",
  };
}

type Draft = ReturnType<typeof emptyDraft>;

export function WebsiteOrderRequestForm() {
  const formId = useId();
  const { locale, messages: m, switchLocale } = useLocale();
  const page = m.pages.orderRequest;
  const flow = page.flow;
  const wiz = page.wizard;

  const [countries, setCountries] = useState<string[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState<"form" | "thanks">("form");
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stepIds = useMemo(
    () => getStepIds({ requestType: draft.requestType, scope: draft.shipmentScope }),
    [draft.requestType, draft.shipmentScope],
  );
  const totalSteps = stepIds.length;
  const stepId = stepIds[step] ?? "contact";

  const loadCountries = useCallback(async () => {
    try {
      const res = await fetch("/api/public/operating-countries");
      const j = (await res.json()) as { countries?: string[] };
      setCountries(Array.isArray(j.countries) ? j.countries : []);
    } catch {
      setCountries([]);
    }
  }, []);

  useEffect(() => {
    void loadCountries();
  }, [loadCountries]);

  const update = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
  };

  const setShipmentScope = (next: "LOCAL" | "INTERNATIONAL") => {
    setDraft((d) => ({ ...d, shipmentScope: next }));
    // keep the wizard on a sensible step when changing scope
    setStep((s) => (s > 3 ? 4 : s));
  };

  const setRequestType = (next: "SHIPPING" | "STORAGE") => {
    setDraft((d) => ({
      ...d,
      requestType: next,
      // reset shipping-specific inputs when switching away
      shipmentScope: next === "STORAGE" ? "INTERNATIONAL" : d.shipmentScope,
      shippingClientRole: "RECEIVER",
      senderPhone: "",
      receiverName: "",
      receiverPhone: "",
      // reset storage specific fields
      storageFrom: "",
      storageTo: "",
    }));
    setStep(1);
  };

  const progressPct = useMemo(() => {
    if (phase === "thanks") return 100;
    return Math.round(((step + 1) / totalSteps) * 100);
  }, [step, phase, totalSteps]);

  const skippable =
    stepId === "email" || stepId === "schedule" || stepId === "dims" || stepId === "photos";

  const stepMeta = flow[stepId as keyof typeof flow] ?? {
    title: page.heading,
    subtitle: "",
  };

  function validateCurrentStep(): string | null {
    switch (stepId) {
      case "request_type":
        return null;
      case "contact":
        if (!draft.fullName.trim()) return page.errors.validate;
        if (!draft.whatsapp.trim()) return page.errors.validate;
        return null;
      case "email":
        return null;
      case "ship_role":
        if (draft.requestType !== "SHIPPING") return null;
        if (draft.shippingClientRole === "SENDER") {
          if (!draft.receiverName.trim()) return page.errors.validate;
        } else {
          if (!draft.senderPhone.trim()) return page.errors.validate;
        }
        return null;
      case "scope":
        return null;
      case "cargo":
        if (!draft.cargoCategory) return page.errors.validate;
        if (draft.cargoCategory === "OTHER" && draft.cargoOtherDetail.trim().length < 2) {
          return page.errors.validate;
        }
        return null;
      case "storage_period":
        if (draft.requestType !== "STORAGE") return null;
        if (!draft.fromCountry.trim()) return page.errors.validate;
        if (!draft.fromCity.trim()) return page.errors.validate;
        if (!draft.storageFrom.trim()) return page.errors.validate;
        if (!draft.storageTo.trim()) return page.errors.validate;
        if (new Date(draft.storageFrom) > new Date(draft.storageTo)) return page.errors.validate;
        return null;
      case "local_country":
        if (!draft.fromCountry.trim()) return page.errors.validate;
        return null;
      case "local_places":
        if (!draft.fromCity.trim()) return page.errors.validate;
        if (!draft.toCity.trim()) return page.errors.validate;
        return null;
      case "intl_from":
        if (!draft.fromCountry.trim()) return page.errors.validate;
        if (!draft.fromCity.trim()) return page.errors.validate;
        return null;
      case "intl_to":
        if (!draft.toCountry.trim()) return page.errors.validate;
        if (!draft.toCity.trim()) return page.errors.validate;
        return null;
      case "intl_extras":
        if (!draft.itemOrigin.trim()) return page.errors.validate;
        if (!draft.declaredPrice.trim()) return page.errors.validate;
        return null;
      case "schedule":
      case "dims":
      case "photos":
        return null;
      default:
        return null;
    }
  }

  const goNext = () => {
    setFormError(null);
    const err = validateCurrentStep();
    if (err) {
      setFormError(err);
      return;
    }
    if (step < totalSteps - 1) setStep((s) => s + 1);
  };

  const goBack = () => {
    setFormError(null);
    if (step > 0) setStep((s) => s - 1);
  };

  const skipStep = () => {
    setFormError(null);
    if (stepId === "photos") {
      void submit([]);
      return;
    }
    if (step < totalSteps - 1) setStep((s) => s + 1);
  };

  const buildPayload = () => {
    const toCountry =
      draft.requestType === "STORAGE"
        ? ""
        : draft.shipmentScope === "LOCAL"
          ? draft.fromCountry.trim()
          : draft.toCountry.trim();
    const toCity = draft.requestType === "STORAGE" ? "" : draft.toCity.trim();
    return {
      requestType: draft.requestType,
      fullName: draft.fullName.trim(),
      whatsapp: draft.whatsapp.trim(),
      email: draft.email.trim(),
      clientKind: draft.clientKind,
      shipmentScope: draft.shipmentScope,
      shippingClientRole: draft.shippingClientRole,
      senderPhone: draft.senderPhone.trim(),
      receiverName: draft.receiverName.trim(),
      receiverPhone: draft.receiverPhone.trim(),
      storageFrom: draft.storageFrom.trim(),
      storageTo: draft.storageTo.trim(),
      cargoCategory: draft.cargoCategory,
      cargoOtherDetail: draft.cargoOtherDetail.trim(),
      weightKg: draft.weightKg.trim() === "" ? "" : draft.weightKg.trim(),
      pieceCount: draft.pieceCount.trim() === "" ? "" : draft.pieceCount.trim(),
      totalVolume: draft.totalVolume.trim(),
      pickupDate: draft.pickupDate.trim(),
      fromCountry: draft.fromCountry.trim(),
      fromCity: draft.fromCity.trim(),
      toCountry,
      toCity,
      itemOrigin: draft.itemOrigin.trim(),
      declaredPrice: draft.declaredPrice.trim(),
    };
  };

  const submit = async (overrideFiles?: File[]) => {
    setFormError(null);
    const filesToSend = overrideFiles ?? imageFiles;
    const payload = buildPayload();
    const parsed = websiteOrderRequestSchema.safeParse(payload);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? page.errors.validate);
      return;
    }

    const body = {
      ...parsed.data,
      pickupDate:
        parsed.data.pickupDate instanceof Date
          ? parsed.data.pickupDate.toISOString()
          : parsed.data.pickupDate,
    };

    setSubmitting(true);
    try {
      if (filesToSend.length > 0) {
        const fd = new FormData();
        fd.append("payload", JSON.stringify(body));
        for (const f of filesToSend.slice(0, MAX_IMAGES)) {
          fd.append("images", f);
        }
        const res = await fetch("/api/public/website-order-request", {
          method: "POST",
          body: fd,
          credentials: "same-origin",
        });
        const j = (await res.json()) as { success?: boolean; error?: string };
        if (!res.ok || !j.success) {
          setFormError(j.error ?? (res.status >= 500 ? page.errors.server : page.errors.validate));
          return;
        }
      } else {
        const res = await fetch("/api/public/website-order-request", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const j = (await res.json()) as { success?: boolean; error?: string };
        if (!res.ok || !j.success) {
          setFormError(j.error ?? (res.status >= 500 ? page.errors.server : page.errors.validate));
          return;
        }
      }
      setPhase("thanks");
      setDraft(emptyDraft());
      setImageFiles([]);
      setStep(0);
    } catch {
      setFormError(page.errors.network);
    } finally {
      setSubmitting(false);
    }
  };

  const newRequest = () => {
    setPhase("form");
    setFormError(null);
    setDraft(emptyDraft());
    setImageFiles([]);
    setStep(0);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const onPickImages = (list: FileList | null) => {
    if (!list?.length) return;
    const picked = Array.from(list);
    const next: File[] = [];
    let rejected = 0;
    for (const f of picked) {
      if (next.length >= MAX_IMAGES) break;
      const t = f.type.toLowerCase();
      const okType = ["image/jpeg", "image/png", "image/webp"].includes(t);
      const okSize = f.size > 0 && f.size <= MAX_IMAGE_BYTES;
      if (!okType || !okSize) {
        rejected += 1;
        continue;
      }
      next.push(f);
    }
    setImageFiles(next);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setFormError(rejected > 0 ? page.errors.imageRejected : null);
  };

  const fieldClass =
    "w-full rounded-xl border border-[#f5c516]/25 bg-white/10 px-3 py-3 text-sm text-white placeholder:text-white/45 focus:border-[#f5c516] focus:outline-none focus:ring-2 focus:ring-[#f5c516]/35";
  const labelClass = "mb-1.5 block text-xs font-medium text-[#f5c516]/95";

  const dir = locale === "ar" ? "rtl" : "ltr";

  if (phase === "thanks") {
    return (
      <div className="flex min-h-dvh w-full max-w-full flex-col px-4 py-6 sm:px-6" dir={dir} lang={locale}>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center text-center">
          <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-[#f5c516]/20 text-3xl text-[#f5c516]">
            ✓
          </div>
          <h1 className="text-2xl font-bold text-white">{wiz.thankTitle}</h1>
          <p className="mt-3 text-sm leading-relaxed text-white/75">{wiz.thankSub}</p>
          <div className="mt-10 flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
            <Link
              href="/"
              className="btn-crystal-pill btn-crystal-pill--yellow-deep inline-flex min-h-[48px] items-center justify-center px-6 text-sm"
            >
              {wiz.closeHome}
            </Link>
            <button
              type="button"
              onClick={newRequest}
              className="btn-crystal-pill btn-crystal-pill--sapphire inline-flex min-h-[48px] items-center justify-center px-6 text-sm font-semibold"
            >
              {wiz.newRequest}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex min-h-dvh w-full max-w-full flex-col overflow-x-hidden"
      dir={dir}
      lang={locale}
    >
      <header className="shrink-0 border-b border-[#f5c516]/25 bg-[#214083]/90 px-4 py-3 backdrop-blur-md sm:px-5">
        <div className="mx-auto flex w-full max-w-lg items-center justify-between gap-3">
          <Link
            href="/"
            className="btn-crystal-pill btn-crystal-pill--sapphire flex min-h-[44px] min-w-[44px] items-center justify-center text-white/85 hover:text-[#f5c516]"
            aria-label={page.backHome}
          >
            <X className="h-6 w-6" />
          </Link>
          <div className="relative h-10 w-[150px] shrink-0 sm:h-11 sm:w-[170px]">
            <Image
              src="/Logo-Ar%26En-White.png"
              alt="AL TAMAYOZ"
              fill
              className="object-contain object-center"
              sizes="170px"
              priority
            />
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1 text-[10px]">
            <button
              type="button"
              onClick={() => void switchLocale(locale === "ar" ? "en" : "ar")}
              className="btn-crystal-pill btn-crystal-pill--sapphire px-3 py-1.5 text-[10px] font-semibold text-white/95 sm:text-xs"
            >
              {locale === "ar" ? "English" : "العربية"}
            </button>
          </div>
        </div>
        <div className="mx-auto mt-3 w-full max-w-lg">
          <div className="mb-1 flex items-center justify-between text-[11px] text-white/60">
            <span>
              {wiz.progress.replace("{current}", String(step + 1)).replace("{total}", String(totalSteps))}
            </span>
            <span>{progressPct}%</span>
          </div>
          <div className="relative h-2 overflow-hidden rounded-full bg-black/25">
            <div
              className="absolute end-0 top-0 h-full rounded-full bg-gradient-to-l from-[#f5c516] to-[#214083] transition-[width] duration-300 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col px-4 pb-8 pt-5 sm:px-6">
        <div className="mb-5 text-center">
          <h1 id={`${formId}-title`} className="text-lg font-bold leading-snug text-white sm:text-xl">
            {stepMeta.title}
          </h1>
          <p className="mt-1.5 text-xs text-white/55 sm:text-sm">{stepMeta.subtitle}</p>
        </div>

        {formError ? (
          <p className="mb-4 rounded-xl bg-red-500/15 px-3 py-2 text-center text-sm text-red-200 ring-1 ring-red-400/30">
            {formError}
          </p>
        ) : null}

        <div className="flex min-h-0 flex-1 flex-col">
          {stepId === "request_type" ? (
            <div className="space-y-3">
              <div className="flex flex-col gap-3">
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/15 bg-white/5 px-4 py-3 hover:bg-white/10">
                  <input
                    type="radio"
                    name={`${formId}-rtype`}
                    checked={draft.requestType === "SHIPPING"}
                    onChange={() => setRequestType("SHIPPING")}
                    className="h-4 w-4"
                  />
                  <span className="text-sm text-white">طلب عرض سعر لشحن</span>
                </label>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/15 bg-white/5 px-4 py-3 hover:bg-white/10">
                  <input
                    type="radio"
                    name={`${formId}-rtype`}
                    checked={draft.requestType === "STORAGE"}
                    onChange={() => setRequestType("STORAGE")}
                    className="h-4 w-4"
                  />
                  <span className="text-sm text-white">طلب عرض سعر لتخزين</span>
                </label>
              </div>
            </div>
          ) : null}

          {stepId === "contact" ? (
            <div className="space-y-4">
              <div>
                <label className={labelClass} htmlFor={`${formId}-name`}>
                  {page.fields.fullName}
                </label>
                <input
                  id={`${formId}-name`}
                  value={draft.fullName}
                  onChange={(e) => update("fullName", e.target.value)}
                  className={fieldClass}
                  autoComplete="name"
                />
              </div>
              <div>
                <label className={labelClass} htmlFor={`${formId}-wa`}>
                  {page.fields.whatsapp}
                </label>
                <input
                  id={`${formId}-wa`}
                  value={draft.whatsapp}
                  onChange={(e) => update("whatsapp", e.target.value)}
                  className={`${fieldClass} text-left`}
                  dir="ltr"
                  inputMode="tel"
                  placeholder="+966 …"
                />
              </div>
            </div>
          ) : null}

          {stepId === "email" ? (
            <div className="space-y-4">
              <div>
                <label className={labelClass} htmlFor={`${formId}-email`}>
                  {page.fields.email}
                </label>
                <input
                  id={`${formId}-email`}
                  type="email"
                  value={draft.email}
                  onChange={(e) => update("email", e.target.value)}
                  className={`${fieldClass} text-left`}
                  dir="ltr"
                  autoComplete="email"
                />
              </div>
              <div>
                <label className={labelClass} htmlFor={`${formId}-kind`}>
                  {page.fields.clientKind}
                </label>
                <select
                  id={`${formId}-kind`}
                  value={draft.clientKind}
                  onChange={(e) => update("clientKind", e.target.value as ClientType)}
                  className={fieldClass}
                >
                  {page.clientKinds.map((o) => (
                    <option key={o.value} value={o.value} className="bg-[#1a3468]">
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : null}

          {stepId === "scope" ? (
            <div className="space-y-3">
              <div className="flex flex-col gap-3">
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/15 bg-white/5 px-4 py-3 hover:bg-white/10">
                  <input
                    type="radio"
                    name={`${formId}-scope`}
                    checked={draft.shipmentScope === "INTERNATIONAL"}
                    onChange={() => setShipmentScope("INTERNATIONAL")}
                    className="h-4 w-4"
                  />
                  <span className="text-sm text-white">{page.fields.scopeIntl}</span>
                </label>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/15 bg-white/5 px-4 py-3 hover:bg-white/10">
                  <input
                    type="radio"
                    name={`${formId}-scope`}
                    checked={draft.shipmentScope === "LOCAL"}
                    onChange={() => setShipmentScope("LOCAL")}
                    className="h-4 w-4"
                  />
                  <span className="text-sm text-white">{page.fields.scopeLocal}</span>
                </label>
              </div>
            </div>
          ) : null}

          {stepId === "ship_role" ? (
            <div className="space-y-4">
              <div className="space-y-3">
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/15 bg-white/5 px-4 py-3 hover:bg-white/10">
                  <input
                    type="radio"
                    name={`${formId}-shiprole`}
                    checked={draft.shippingClientRole === "RECEIVER"}
                    onChange={() => update("shippingClientRole", "RECEIVER")}
                    className="h-4 w-4"
                  />
                  <span className="text-sm text-white">أنا المستلم (العميل = المستلم)</span>
                </label>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/15 bg-white/5 px-4 py-3 hover:bg-white/10">
                  <input
                    type="radio"
                    name={`${formId}-shiprole`}
                    checked={draft.shippingClientRole === "SENDER"}
                    onChange={() => update("shippingClientRole", "SENDER")}
                    className="h-4 w-4"
                  />
                  <span className="text-sm text-white">أنا المرسل (العميل = المرسل)</span>
                </label>
              </div>

              {draft.shippingClientRole === "RECEIVER" ? (
                <div>
                  <label className={labelClass} htmlFor={`${formId}-senderPhone`}>
                    رقم تواصل المُرسل
                  </label>
                  <input
                    id={`${formId}-senderPhone`}
                    value={draft.senderPhone}
                    onChange={(e) => update("senderPhone", e.target.value)}
                    className={`${fieldClass} text-left`}
                    dir="ltr"
                    inputMode="tel"
                    placeholder="+966…"
                  />
                </div>
              ) : (
                <>
                  <div>
                    <label className={labelClass} htmlFor={`${formId}-rname`}>
                      اسم المستلم
                    </label>
                    <input
                      id={`${formId}-rname`}
                      value={draft.receiverName}
                      onChange={(e) => update("receiverName", e.target.value)}
                      className={fieldClass}
                      placeholder="اسم المستلم"
                    />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor={`${formId}-rphone`}>
                      رقم تواصل المستلم
                    </label>
                    <input
                      id={`${formId}-rphone`}
                      value={draft.receiverPhone}
                      onChange={(e) => update("receiverPhone", e.target.value)}
                      className={`${fieldClass} text-left`}
                      dir="ltr"
                      inputMode="tel"
                      placeholder="+966…"
                    />
                  </div>
                </>
              )}
            </div>
          ) : null}

          {stepId === "cargo" ? (
            <div className="space-y-4">
              <div>
                <label className={labelClass} htmlFor={`${formId}-ccat`}>
                  {page.fields.cargoCategory}
                </label>
                <select
                  id={`${formId}-ccat`}
                  value={draft.cargoCategory}
                  onChange={(e) => update("cargoCategory", e.target.value)}
                  className={fieldClass}
                >
                  {WEBSITE_ORDER_CARGO_CATEGORY_KEYS.map((k) => (
                    <option key={k} value={k} className="bg-[#1a3468]">
                      {WEBSITE_ORDER_CARGO_CATEGORY_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor={`${formId}-cother`}>
                  {page.fields.cargoOther}
                </label>
                <textarea
                  id={`${formId}-cother`}
                  value={draft.cargoOtherDetail}
                  onChange={(e) => update("cargoOtherDetail", e.target.value)}
                  rows={draft.cargoCategory === "OTHER" ? 5 : 3}
                  className={`${fieldClass} min-h-[5rem] resize-y`}
                  placeholder={
                    draft.cargoCategory === "OTHER"
                      ? "Describe your shipment | صف الشحنة…"
                      : "Optional notes | ملاحظات اختيارية…"
                  }
                />
              </div>
            </div>
          ) : null}

          {stepId === "local_country" ? (
            <div>
              <label className={labelClass} htmlFor={`${formId}-fc`}>
                {page.fields.fromCountry}
              </label>
              <select
                id={`${formId}-fc`}
                value={draft.fromCountry}
                onChange={(e) => update("fromCountry", e.target.value)}
                className={fieldClass}
              >
                <option value="" className="bg-[#1a3468]">
                  {page.fields.selectPlaceholder}
                </option>
                {countries.map((c) => (
                  <option key={c} value={c} className="bg-[#1a3468]">
                    {c}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {stepId === "storage_period" ? (
            <div className="space-y-4">
              <div>
                <label className={labelClass} htmlFor={`${formId}-s-country`}>
                  دولة التخزين
                </label>
                <select
                  id={`${formId}-s-country`}
                  value={draft.fromCountry}
                  onChange={(e) => update("fromCountry", e.target.value)}
                  className={fieldClass}
                >
                  <option value="" className="bg-[#1a3468]">
                    {page.fields.selectPlaceholder}
                  </option>
                  {countries.map((c) => (
                    <option key={c} value={c} className="bg-[#1a3468]">
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor={`${formId}-s-city`}>
                  مدينة / موقع التخزين
                </label>
                <input
                  id={`${formId}-s-city`}
                  value={draft.fromCity}
                  onChange={(e) => update("fromCity", e.target.value)}
                  className={fieldClass}
                  placeholder="مثال: الخبر"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass} htmlFor={`${formId}-s-from`}>
                    بداية فترة التخزين
                  </label>
                  <input
                    id={`${formId}-s-from`}
                    type="date"
                    value={draft.storageFrom}
                    onChange={(e) => update("storageFrom", e.target.value)}
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor={`${formId}-s-to`}>
                    نهاية فترة التخزين
                  </label>
                  <input
                    id={`${formId}-s-to`}
                    type="date"
                    value={draft.storageTo}
                    onChange={(e) => update("storageTo", e.target.value)}
                    className={fieldClass}
                  />
                </div>
              </div>
              <div>
                <label className={labelClass} htmlFor={`${formId}-s-notes`}>
                  وصف التخزين / ملاحظات
                </label>
                <textarea
                  id={`${formId}-s-notes`}
                  value={draft.cargoOtherDetail}
                  onChange={(e) => update("cargoOtherDetail", e.target.value)}
                  rows={4}
                  className={`${fieldClass} min-h-[6rem] resize-y`}
                  placeholder="مثال: نوع البضاعة، مساحة تقديرية، شروط خاصة…"
                />
              </div>
            </div>
          ) : null}

          {stepId === "local_places" ? (
            <div className="space-y-4">
              <div>
                <label className={labelClass} htmlFor={`${formId}-fcity`}>
                  {page.fields.pickupArea}
                </label>
                <input
                  id={`${formId}-fcity`}
                  value={draft.fromCity}
                  onChange={(e) => update("fromCity", e.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor={`${formId}-tcity`}>
                  {page.fields.deliveryArea}
                </label>
                <input
                  id={`${formId}-tcity`}
                  value={draft.toCity}
                  onChange={(e) => update("toCity", e.target.value)}
                  className={fieldClass}
                />
              </div>
            </div>
          ) : null}

          {stepId === "intl_from" ? (
            <div className="space-y-4">
              <div>
                <label className={labelClass} htmlFor={`${formId}-ifc`}>
                  {page.fields.fromCountry}
                </label>
                <select
                  id={`${formId}-ifc`}
                  value={draft.fromCountry}
                  onChange={(e) => update("fromCountry", e.target.value)}
                  className={fieldClass}
                >
                  <option value="" className="bg-[#1a3468]">
                    {page.fields.selectPlaceholder}
                  </option>
                  {countries.map((c) => (
                    <option key={c} value={c} className="bg-[#1a3468]">
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor={`${formId}-ifcity`}>
                  {page.fields.fromCity}
                </label>
                <input
                  id={`${formId}-ifcity`}
                  value={draft.fromCity}
                  onChange={(e) => update("fromCity", e.target.value)}
                  className={fieldClass}
                />
              </div>
            </div>
          ) : null}

          {stepId === "intl_to" ? (
            <div className="space-y-4">
              <div>
                <label className={labelClass} htmlFor={`${formId}-itc`}>
                  {page.fields.toCountry}
                </label>
                <select
                  id={`${formId}-itc`}
                  value={draft.toCountry}
                  onChange={(e) => update("toCountry", e.target.value)}
                  className={fieldClass}
                >
                  <option value="" className="bg-[#1a3468]">
                    {page.fields.selectPlaceholder}
                  </option>
                  {countries.map((c) => (
                    <option key={`to-${c}`} value={c} className="bg-[#1a3468]">
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor={`${formId}-itcity`}>
                  {page.fields.toCity}
                </label>
                <input
                  id={`${formId}-itcity`}
                  value={draft.toCity}
                  onChange={(e) => update("toCity", e.target.value)}
                  className={fieldClass}
                />
              </div>
            </div>
          ) : null}

          {stepId === "intl_extras" ? (
            <div className="space-y-4">
              <div>
                <label className={labelClass} htmlFor={`${formId}-iorigin`}>
                  {page.fields.itemOrigin}
                </label>
                <input
                  id={`${formId}-iorigin`}
                  value={draft.itemOrigin}
                  onChange={(e) => update("itemOrigin", e.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor={`${formId}-price`}>
                  {page.fields.declaredPrice}
                </label>
                <input
                  id={`${formId}-price`}
                  value={draft.declaredPrice}
                  onChange={(e) => update("declaredPrice", e.target.value)}
                  className={`${fieldClass} text-left`}
                  dir="ltr"
                  placeholder="SAR / USD …"
                />
              </div>
            </div>
          ) : null}

          {stepId === "schedule" ? (
            <div>
              <label className={labelClass} htmlFor={`${formId}-date`}>
                {page.fields.pickupDate}
              </label>
              <input
                id={`${formId}-date`}
                type="date"
                value={draft.pickupDate}
                onChange={(e) => update("pickupDate", e.target.value)}
                className={`${fieldClass} text-left`}
                dir="ltr"
              />
            </div>
          ) : null}

          {stepId === "dims" ? (
            <div className="space-y-4">
              <div>
                <label className={labelClass} htmlFor={`${formId}-w`}>
                  {page.fields.weightKg}
                </label>
                <input
                  id={`${formId}-w`}
                  value={draft.weightKg}
                  onChange={(e) => update("weightKg", e.target.value)}
                  className={`${fieldClass} text-left`}
                  dir="ltr"
                  inputMode="decimal"
                />
              </div>
              <div>
                <label className={labelClass} htmlFor={`${formId}-vol`}>
                  {page.fields.totalVolume}
                </label>
                <input
                  id={`${formId}-vol`}
                  value={draft.totalVolume}
                  onChange={(e) => update("totalVolume", e.target.value)}
                  placeholder={page.fields.volumePlaceholder}
                  className={fieldClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor={`${formId}-pc`}>
                  {page.fields.pieceCount}
                </label>
                <input
                  id={`${formId}-pc`}
                  type="number"
                  min={1}
                  value={draft.pieceCount}
                  onChange={(e) => update("pieceCount", e.target.value)}
                  className={`${fieldClass} text-left`}
                  dir="ltr"
                />
              </div>
            </div>
          ) : null}

          {stepId === "photos" ? (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-white/60">{wiz.imagesHelp}</p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="sr-only"
                onChange={(e) => onPickImages(e.target.files)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-crystal-pill btn-crystal-pill--sapphire w-full border-dashed py-10 text-sm font-medium text-white/90"
              >
                {imageFiles.length > 0
                  ? `${imageFiles.length} / ${MAX_IMAGES}`
                  : locale === "ar"
                    ? "اضغط لاختيار الصور"
                    : "Tap to choose images"}
              </button>
              {imageFiles.length > 0 ? (
                <ul className="space-y-1 text-xs text-white/55">
                  {imageFiles.map((f, i) => (
                    <li key={`${f.name}-${i}`} className="truncate">
                      {f.name}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="mt-auto flex shrink-0 flex-col gap-3 pt-8">
          {stepId === "photos" ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void submit()}
              className="btn-crystal-pill btn-crystal-pill--yellow-deep flex min-h-[52px] w-full items-center justify-center gap-2 py-3.5 text-base disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                  {wiz.submitting}
                </>
              ) : (
                wiz.submit
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={goNext}
              className="btn-crystal-pill btn-crystal-pill--yellow-deep flex min-h-[52px] w-full items-center justify-center py-3.5 text-base"
            >
              {wiz.continue}
            </button>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            {skippable ? (
              <button
                type="button"
                onClick={skipStep}
                disabled={submitting && stepId === "photos"}
                className="min-h-[44px] px-4 text-sm font-medium text-[#f5c516]/85 underline-offset-4 hover:text-[#f5c516] hover:underline disabled:opacity-50"
              >
                {stepId === "photos" ? wiz.skipImagesSend : wiz.skip}
              </button>
            ) : null}
            {step > 0 && phase === "form" ? (
              <button
                type="button"
                onClick={goBack}
                className="inline-flex min-h-[44px] items-center gap-1 text-sm font-medium text-white/65 hover:text-[#f5c516]"
              >
                <ChevronLeft className="h-4 w-4 rotate-180" aria-hidden />
                {wiz.back}
              </button>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
}
