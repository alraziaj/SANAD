"use client";

import { ClientType } from "@/generated/prisma/enums";
import { websiteOrderRequestSchema } from "@/frontend/validations/website-order-request";
import { useLocale } from "@/i18n/locale-context";
import { ChevronLeft, Loader2, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

const TOTAL_STEPS = 8;
const MAX_IMAGES = 6;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

function emptyDraft() {
  return {
    fullName: "",
    whatsapp: "",
    email: "",
    clientKind: ClientType.INDIVIDUAL as ClientType,
    cargoDescription: "",
    weightKg: "",
    pieceCount: "",
    totalVolume: "",
    pickupDate: "",
    fromCountry: "",
    fromCity: "",
    toCountry: "",
    toCity: "",
  };
}

type Draft = ReturnType<typeof emptyDraft>;

export function WebsiteOrderRequestForm() {
  const formId = useId();
  const { messages: m } = useLocale();
  const page = m.pages.orderRequest;
  const wiz = page.wizard;

  const [countries, setCountries] = useState<string[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState<"form" | "thanks">("form");
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const progressPct = useMemo(() => {
    if (phase === "thanks") return 100;
    return Math.round(((step + 1) / TOTAL_STEPS) * 100);
  }, [step, phase]);

  const skippable = step === 1 || step === 5 || step === 6 || step === 7;

  function validateCurrentStep(): string | null {
    switch (step) {
      case 0:
        if (!draft.fullName.trim()) return page.errors.validate;
        if (!draft.whatsapp.trim()) return page.errors.validate;
        return null;
      case 1:
        return null;
      case 2:
        if (!draft.cargoDescription.trim()) return page.errors.validate;
        return null;
      case 3:
        if (!draft.fromCountry.trim()) return page.errors.validate;
        if (!draft.fromCity.trim()) return page.errors.validate;
        return null;
      case 4:
        if (!draft.toCountry.trim()) return page.errors.validate;
        if (!draft.toCity.trim()) return page.errors.validate;
        return null;
      case 5:
      case 6:
      case 7:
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
    if (step < TOTAL_STEPS - 1) setStep((s) => s + 1);
  };

  const goBack = () => {
    setFormError(null);
    if (step > 0) setStep((s) => s - 1);
  };

  const skipStep = () => {
    setFormError(null);
    if (step === 7) {
      void submit([]);
      return;
    }
    if (step < TOTAL_STEPS - 1) setStep((s) => s + 1);
  };

  const buildPayload = () => {
    return {
      fullName: draft.fullName.trim(),
      whatsapp: draft.whatsapp.trim(),
      email: draft.email.trim(),
      clientKind: draft.clientKind,
      cargoDescription: draft.cargoDescription.trim(),
      weightKg: draft.weightKg.trim() === "" ? "" : draft.weightKg.trim(),
      pieceCount: draft.pieceCount.trim() === "" ? "" : draft.pieceCount.trim(),
      totalVolume: draft.totalVolume.trim(),
      pickupDate: draft.pickupDate.trim(),
      fromCountry: draft.fromCountry.trim(),
      fromCity: draft.fromCity.trim(),
      toCountry: draft.toCountry.trim(),
      toCity: draft.toCity.trim(),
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
    const next: File[] = [];
    for (const f of Array.from(list)) {
      if (next.length >= MAX_IMAGES) break;
      if (f.size > MAX_IMAGE_BYTES) continue;
      const t = f.type.toLowerCase();
      if (!["image/jpeg", "image/png", "image/webp"].includes(t)) continue;
      next.push(f);
    }
    setImageFiles(next);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const fieldClass =
    "w-full rounded-xl border border-[#f5c516]/25 bg-white/10 px-3 py-3 text-sm text-white placeholder:text-white/45 focus:border-[#f5c516] focus:outline-none focus:ring-2 focus:ring-[#f5c516]/35";
  const labelClass = "mb-1.5 block text-xs font-medium text-[#f5c516]/95";

  if (phase === "thanks") {
    return (
      <div className="flex min-h-dvh w-full max-w-full flex-col px-4 py-6 sm:px-6">
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center text-center">
          <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-[#f5c516]/20 text-3xl text-[#f5c516]">
            ✓
          </div>
          <h1 className="text-2xl font-bold text-white">{wiz.thankTitle}</h1>
          <p className="mt-3 text-sm leading-relaxed text-white/75">{wiz.thankSub}</p>
          <div className="mt-10 flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
            <Link
              href="/"
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[#f5c516] px-6 text-sm font-bold text-[#214083] hover:bg-[#ffd84d]"
            >
              {wiz.closeHome}
            </Link>
            <button
              type="button"
              onClick={newRequest}
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-[#f5c516]/40 bg-[#214083]/50 px-6 text-sm font-semibold text-white hover:bg-[#214083]/70"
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
      dir="rtl"
      lang="ar"
    >
      {/* شريط علوي — لون موحّد + شعار + تقدّم */}
      <header className="shrink-0 border-b border-[#f5c516]/25 bg-[#214083]/90 px-4 py-3 backdrop-blur-md sm:px-5">
        <div className="mx-auto flex w-full max-w-lg items-center justify-between gap-3">
          <Link
            href="/"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-[#f5c516]"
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
          <span className="w-11 shrink-0" aria-hidden />
        </div>
        <div className="mx-auto mt-3 w-full max-w-lg">
          <div className="mb-1 flex items-center justify-between text-[11px] text-white/60">
            <span>
              {wiz.progress.replace("{current}", String(step + 1)).replace("{total}", String(TOTAL_STEPS))}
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
          <h1 id={`${formId}-title`} className="text-lg font-bold text-white sm:text-xl">
            {wiz.stepTitles[step] ?? page.heading}
          </h1>
          <p className="mt-1.5 text-xs text-white/55 sm:text-sm">{wiz.stepSubtitle[step]}</p>
        </div>

        {formError ? (
          <p className="mb-4 rounded-xl bg-red-500/15 px-3 py-2 text-center text-sm text-red-200 ring-1 ring-red-400/30">
            {formError}
          </p>
        ) : null}

        <div className="flex min-h-0 flex-1 flex-col">
          {/* الخطوة 0 */}
          {step === 0 ? (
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
                  placeholder="مثال: أحمد محمد"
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

          {step === 1 ? (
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

          {step === 2 ? (
            <div>
              <label className={labelClass} htmlFor={`${formId}-cargo`}>
                {page.fields.cargo}
              </label>
              <textarea
                id={`${formId}-cargo`}
                value={draft.cargoDescription}
                onChange={(e) => update("cargoDescription", e.target.value)}
                rows={5}
                className={`${fieldClass} min-h-[8rem] resize-y`}
                placeholder="نوع البضاعة، التغليف، ملاحظات…"
              />
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-4">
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
              <div>
                <label className={labelClass} htmlFor={`${formId}-fcity`}>
                  {page.fields.fromCity}
                </label>
                <input
                  id={`${formId}-fcity`}
                  value={draft.fromCity}
                  onChange={(e) => update("fromCity", e.target.value)}
                  className={fieldClass}
                />
              </div>
            </div>
          ) : null}

          {step === 4 ? (
            <div className="space-y-4">
              <div>
                <label className={labelClass} htmlFor={`${formId}-tc`}>
                  {page.fields.toCountry}
                </label>
                <select
                  id={`${formId}-tc`}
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
                <label className={labelClass} htmlFor={`${formId}-tcity`}>
                  {page.fields.toCity}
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

          {step === 5 ? (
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

          {step === 6 ? (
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

          {step === 7 ? (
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
                className="w-full rounded-xl border border-dashed border-[#f5c516]/35 bg-[#214083]/30 py-10 text-sm font-medium text-white/90 hover:bg-[#214083]/45"
              >
                {imageFiles.length > 0
                  ? `تم اختيار ${imageFiles.length} صورة`
                  : "اضغط لاختيار الصور"}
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

        {/* أزرار التنقل */}
        <div className="mt-auto flex shrink-0 flex-col gap-3 pt-8">
          {step === 7 ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void submit()}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#f5c516] py-3.5 text-base font-bold text-[#214083] hover:bg-[#ffd84d] disabled:opacity-50"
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
              className="flex min-h-[52px] w-full items-center justify-center rounded-xl bg-[#f5c516] py-3.5 text-base font-bold text-[#214083] hover:bg-[#ffd84d]"
            >
              {wiz.continue}
            </button>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            {skippable ? (
              <button
                type="button"
                onClick={skipStep}
                disabled={submitting && step === 7}
                className="min-h-[44px] px-4 text-sm font-medium text-[#f5c516]/85 underline-offset-4 hover:text-[#f5c516] hover:underline disabled:opacity-50"
              >
                {step === 7 ? wiz.skipImagesSend : wiz.skip}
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
