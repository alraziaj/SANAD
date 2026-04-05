"use client";

import { ClientType } from "@/generated/prisma/enums";
import { websiteOrderRequestSchema } from "@/frontend/validations/website-order-request";
import { useLocale } from "@/i18n/locale-context";
import { Loader2, MessageCircle } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";

function emptyDraft() {
  return {
    fullName: "",
    whatsapp: "",
    email: "",
    clientKind: "" as ClientType | "",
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

  const [countries, setCountries] = useState<string[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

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

  const submit = async () => {
    setFormError(null);
    if (!draft.clientKind) {
      setFormError(page.errors.selectClientKind);
      return;
    }
    const payload = {
      fullName: draft.fullName.trim(),
      whatsapp: draft.whatsapp.trim(),
      email: draft.email.trim(),
      clientKind: draft.clientKind,
      cargoDescription: draft.cargoDescription.trim(),
      weightKg: draft.weightKg.trim() === "" ? "" : draft.weightKg.trim(),
      pieceCount: draft.pieceCount.trim() === "" ? "" : draft.pieceCount.trim(),
      totalVolume: draft.totalVolume.trim(),
      pickupDate: draft.pickupDate,
      fromCountry: draft.fromCountry.trim(),
      fromCity: draft.fromCity.trim(),
      toCountry: draft.toCountry.trim(),
      toCity: draft.toCity.trim(),
    };

    const parsed = websiteOrderRequestSchema.safeParse(payload);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? page.errors.validate);
      return;
    }

    setSubmitting(true);
    try {
      const body = {
        ...parsed.data,
        pickupDate:
          parsed.data.pickupDate instanceof Date
            ? parsed.data.pickupDate.toISOString()
            : parsed.data.pickupDate,
      };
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
      setDone(true);
      setDraft(emptyDraft());
    } catch {
      setFormError(page.errors.network);
    } finally {
      setSubmitting(false);
    }
  };

  const newRequest = () => {
    setDone(false);
    setFormError(null);
    setDraft(emptyDraft());
  };

  const fieldClass =
    "w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900 focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40";
  const labelClass = "mb-0.5 block text-xs font-medium text-gray-500";

  return (
    <div className="w-full max-w-2xl">
      <div className="mb-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-dark hover:text-brand-accent hover:underline"
        >
          <span aria-hidden className="inline-block rotate-180 text-xs">
            →
          </span>
          {page.backHome}
        </Link>
      </div>

      <div
        className="flex w-full flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg ring-1 ring-gray-100"
        role="region"
        aria-labelledby={`${formId}-title`}
      >
        <div className="flex shrink-0 items-center gap-2 border-b border-gray-100 bg-brand-dark px-3 py-2.5 text-white">
          <MessageCircle className="h-5 w-5 shrink-0 text-brand-orange" aria-hidden />
          <h1 id={`${formId}-title`} className="text-base font-semibold">
            {page.heading}
          </h1>
        </div>

        <div className="bg-gray-50/90 px-3 py-3 sm:px-4 sm:py-4">
          {done ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/90 px-3 py-3 text-sm text-emerald-950">
              <p className="font-semibold">{page.successTitle}</p>
              <p className="mt-0.5 text-emerald-900/85">{page.successSub}</p>
              <button
                type="button"
                onClick={newRequest}
                className="mt-2.5 w-full rounded-lg bg-brand-orange py-2 text-sm font-bold text-brand-dark hover:bg-brand-orange-hover sm:w-auto sm:px-6"
              >
                {page.newRequest}
              </button>
            </div>
          ) : (
            <form
              id={`${formId}-form`}
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              {formError ? (
                <p className="rounded-lg bg-red-50 px-2.5 py-1.5 text-sm text-red-800 ring-1 ring-red-100">
                  {formError}
                </p>
              ) : null}

              <div className="rounded-lg bg-white p-3 shadow-sm ring-1 ring-gray-100 sm:p-3.5">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-x-3 sm:gap-y-2">
                  <div className="sm:col-span-1">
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
                  <div className="sm:col-span-1">
                    <label className={labelClass} htmlFor={`${formId}-wa`}>
                      {page.fields.whatsapp}
                    </label>
                    <input
                      id={`${formId}-wa`}
                      value={draft.whatsapp}
                      onChange={(e) => update("whatsapp", e.target.value)}
                      className={fieldClass}
                      dir="ltr"
                      inputMode="tel"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className={labelClass} htmlFor={`${formId}-email`}>
                      {page.fields.email}
                    </label>
                    <input
                      id={`${formId}-email`}
                      type="email"
                      value={draft.email}
                      onChange={(e) => update("email", e.target.value)}
                      className={fieldClass}
                      dir="ltr"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className={labelClass} htmlFor={`${formId}-kind`}>
                      {page.fields.clientKind}
                    </label>
                    <select
                      id={`${formId}-kind`}
                      value={draft.clientKind}
                      onChange={(e) => {
                        const v = e.target.value;
                        update("clientKind", v === "" ? "" : (v as ClientType));
                      }}
                      className={fieldClass}
                    >
                      <option value="">{page.fields.selectPlaceholder}</option>
                      {page.clientKinds.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className={labelClass} htmlFor={`${formId}-cargo`}>
                      {page.fields.cargo}
                    </label>
                    <textarea
                      id={`${formId}-cargo`}
                      value={draft.cargoDescription}
                      onChange={(e) => update("cargoDescription", e.target.value)}
                      rows={2}
                      className={`${fieldClass} resize-y min-h-[2.75rem]`}
                    />
                  </div>

                  <div>
                    <label className={labelClass} htmlFor={`${formId}-w`}>
                      {page.fields.weightKg}
                    </label>
                    <input
                      id={`${formId}-w`}
                      value={draft.weightKg}
                      onChange={(e) => update("weightKg", e.target.value)}
                      className={fieldClass}
                      dir="ltr"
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
                      className={fieldClass}
                      dir="ltr"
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
                    <label className={labelClass} htmlFor={`${formId}-date`}>
                      {page.fields.pickupDate}
                    </label>
                    <input
                      id={`${formId}-date`}
                      type="date"
                      value={draft.pickupDate}
                      onChange={(e) => update("pickupDate", e.target.value)}
                      className={fieldClass}
                      dir="ltr"
                    />
                  </div>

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
                      <option value="">{page.fields.selectPlaceholder}</option>
                      {countries.map((c) => (
                        <option key={c} value={c}>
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
                      <option value="">{page.fields.selectPlaceholder}</option>
                      {countries.map((c) => (
                        <option key={`to-${c}`} value={c}>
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
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-dark py-2.5 text-sm font-semibold text-white hover:bg-brand-accent disabled:bg-gray-400"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    {page.submitting}
                  </>
                ) : (
                  page.submit
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
