"use client";

import {
  checkUsernameAvailability,
  submitCompanyRegistration,
} from "@/backend/actions/company-registration-actions";
import { REGISTRATION_COUNTRIES } from "@/frontend/constants/registration-countries";
import { currencyForRegistrationCountry } from "@/frontend/constants/registration-countries";
import {
  isValidUsername,
  suggestUsernameFromCompanyName,
} from "@/frontend/constants/username";
import { useLocale } from "@/i18n/locale-context";
import { LoadingOverlay } from "@/components/ui/loading-overlay";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const EMPTY = {
  countryCode: "SA",
  companyName: "",
  username: "",
  taxNumber: "",
  commercialRegistration: "",
  businessAddress: "",
  nationalAddress: "",
  phone: "",
  mobile: "",
  email: "",
  businessType: "",
};

export default function RegisterPage() {
  const { messages: m, locale } = useLocale();
  const a = m.auth.register;
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<
    "idle" | "checking" | "ok" | "taken" | "invalid"
  >("idle");
  const [usernameHint, setUsernameHint] = useState("");
  const checkSeq = useRef(0);

  function setField(key: keyof typeof EMPTY, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function onCompanyNameChange(value: string) {
    setForm((prev) => {
      const next = { ...prev, companyName: value };
      if (!usernameTouched) {
        next.username = suggestUsernameFromCompanyName(value);
      }
      return next;
    });
  }

  function onUsernameChange(value: string) {
    setUsernameTouched(true);
    // Strip spaces, underscores, and other non-alphanumeric as the user types.
    const cleaned = value.replace(/[^a-zA-Z0-9]/g, "");
    setField("username", cleaned);
  }

  useEffect(() => {
    const u = form.username.trim();
    if (!u) {
      setUsernameStatus("idle");
      setUsernameHint("");
      return;
    }
    if (!isValidUsername(u)) {
      setUsernameStatus("invalid");
      setUsernameHint(a.usernameRules);
      return;
    }

    const seq = ++checkSeq.current;
    setUsernameStatus("checking");
    setUsernameHint(a.usernameChecking);
    const t = window.setTimeout(() => {
      void (async () => {
        const r = await checkUsernameAvailability(u);
        if (seq !== checkSeq.current) return;
        if (r.available) {
          setUsernameStatus("ok");
          setUsernameHint(a.usernameAvailable);
        } else {
          setUsernameStatus("taken");
          setUsernameHint(r.error ?? a.usernameTaken);
        }
      })();
    }, 350);
    return () => window.clearTimeout(t);
  }, [form.username, a.usernameRules, a.usernameChecking, a.usernameAvailable, a.usernameTaken]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!isValidUsername(form.username) || usernameStatus === "taken" || usernameStatus === "invalid") {
      setError(a.usernameRules);
      return;
    }
    setLoading(true);
    try {
      const res = await submitCompanyRegistration(form);
      if (!res.success) {
        setError(res.error ?? a.error);
        setLoading(false);
        return;
      }
      setDone(true);
      setLoading(false);
    } catch {
      setError(a.unexpected);
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div className="text-center">
        <h1 className="mb-3 text-2xl font-bold text-brand-dark">{a.successTitle}</h1>
        <p className="mb-6 text-sm leading-relaxed text-gray-600">{a.successSub}</p>
        <Link href="/user" className="btn-crystal-pill btn-crystal-pill--green inline-flex px-6 py-2.5 text-sm font-semibold">
          {a.login}
        </Link>
        <p className="mt-6 text-sm text-gray-600">
          <Link href="/" className="font-semibold text-brand-accent hover:underline">
            {a.backHome}
          </Link>
        </p>
      </div>
    );
  }

  const currency = currencyForRegistrationCountry(form.countryCode);
  const fields: { key: keyof typeof EMPTY; label: string; type?: string; dir?: "ltr" }[] = [
    { key: "taxNumber", label: a.taxNumber, dir: "ltr" },
    { key: "commercialRegistration", label: a.commercialRegistration, dir: "ltr" },
    { key: "businessAddress", label: a.businessAddress },
    { key: "nationalAddress", label: a.nationalAddress },
    { key: "phone", label: a.phone, dir: "ltr" },
    { key: "mobile", label: a.mobile, dir: "ltr" },
    { key: "email", label: a.email, type: "email", dir: "ltr" },
    { key: "businessType", label: a.businessType },
  ];

  const usernameColor =
    usernameStatus === "ok"
      ? "text-green-700"
      : usernameStatus === "taken" || usernameStatus === "invalid"
        ? "text-red-600"
        : "text-gray-500";

  return (
    <div>
      {loading ? <LoadingOverlay message={a.loading} /> : null}
      <h1 className="mb-2 text-center text-2xl font-bold text-brand-dark">{a.title}</h1>
      <p className="mb-6 text-center text-sm text-gray-600">{a.subtitle}</p>
      <form onSubmit={onSubmit} className="space-y-3">
        <div>
          <label htmlFor="countryCode" className="mb-1 block text-sm font-medium text-gray-700">
            {a.country}
          </label>
          <select
            id="countryCode"
            name="countryCode"
            required
            value={form.countryCode}
            onChange={(e) => setField("countryCode", e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-gray-900 focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
          >
            {REGISTRATION_COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {locale === "ar" ? c.nameAr : c.nameEn} ({c.currency})
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-gray-500">
            {a.currencyHint}:{" "}
            <span className="font-semibold text-brand-accent" dir="ltr">
              {currency}
            </span>
          </p>
        </div>

        <div>
          <label htmlFor="companyName" className="mb-1 block text-sm font-medium text-gray-700">
            {a.companyName}
          </label>
          <input
            id="companyName"
            name="companyName"
            required
            value={form.companyName}
            onChange={(e) => onCompanyNameChange(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-gray-900 focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
          />
        </div>

        <div>
          <label htmlFor="username" className="mb-1 block text-sm font-medium text-gray-700">
            {a.username}
          </label>
          <input
            id="username"
            name="username"
            required
            dir="ltr"
            autoComplete="username"
            value={form.username}
            onChange={(e) => onUsernameChange(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-4 py-2.5 font-mono text-gray-900 focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
          />
          <p className={`mt-1 text-xs ${usernameColor}`}>{usernameHint || a.usernameRules}</p>
        </div>

        {fields.map((f) => (
          <div key={f.key}>
            <label htmlFor={f.key} className="mb-1 block text-sm font-medium text-gray-700">
              {f.label}
            </label>
            <input
              id={f.key}
              name={f.key}
              type={f.type ?? "text"}
              required
              dir={f.dir}
              value={form[f.key]}
              onChange={(e) => setField(f.key, e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-gray-900 focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
            />
          </div>
        ))}
        {error ? <p className="text-center text-sm text-red-600">{error}</p> : null}
        <button
          type="submit"
          disabled={loading || usernameStatus === "taken" || usernameStatus === "invalid" || usernameStatus === "checking"}
          className="btn-crystal-pill btn-crystal-pill--green w-full py-3 font-semibold disabled:opacity-60"
        >
          {loading ? a.loading : a.submit}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-gray-600">
        {a.hasAccount}{" "}
        <Link href="/user" className="font-semibold text-brand-accent hover:underline">
          {a.login}
        </Link>
      </p>
      <p className="mt-3 text-center text-sm text-gray-600">
        <Link href="/" className="font-semibold text-brand-accent hover:underline">
          {a.backHome}
        </Link>
      </p>
    </div>
  );
}
