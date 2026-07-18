"use client";

import { resolveLoginEmail } from "@/backend/actions/auth-actions";
import { signIn, useSession } from "@/frontend/auth-client";
import { useLocale } from "@/i18n/locale-context";
import { LoadingOverlay } from "@/components/ui/loading-overlay";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";

function messageFromAuthError(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const e = error as Record<string, unknown>;
  const msg = e.message;
  if (typeof msg === "string" && msg.trim()) return msg;
  return null;
}

function UserLoginForm() {
  const { messages: m } = useLocale();
  const a = m.auth.login;
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefill = useMemo(() => searchParams.get("u")?.trim() ?? "", [searchParams]);
  const { data: session, isPending: sessionLoading } = useSession();
  const [loginId, setLoginId] = useState(prefill);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (prefill) setLoginId(prefill);
  }, [prefill]);

  useEffect(() => {
    if (!sessionLoading && session) {
      router.replace("/dashboard");
    }
  }, [session, sessionLoading, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const resolved = await resolveLoginEmail(loginId);
      if (!resolved.success) {
        setError(resolved.error);
        setLoading(false);
        return;
      }

      const res = await signIn.email({ email: resolved.email, password });
      if (res.error) {
        setError(messageFromAuthError(res.error) ?? a.error);
        setLoading(false);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError(a.unexpected);
      setLoading(false);
    }
  }

  if (!sessionLoading && session) {
    return <LoadingOverlay message={a.loading} />;
  }

  return (
    <div>
      {loading ? <LoadingOverlay message={a.loading} /> : null}
      <div className="mb-6 text-center">
        <span className="font-brand text-4xl">SANAD</span>
        <h1 className="mt-2 text-xl font-bold text-brand-dark">{a.title}</h1>
      </div>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="loginId" className="mb-1 block text-sm font-medium text-gray-700">
            {a.identifier}
          </label>
          <input
            id="loginId"
            name="loginId"
            type="text"
            autoComplete="username"
            required
            dir="ltr"
            value={loginId}
            onChange={(e) => setLoginId(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
          />
        </div>
        <div>
          <label htmlFor="password" className="mb-1 block text-sm font-medium text-gray-700">
            {a.password}
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-brand-accent focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
          />
        </div>
        {error ? <p className="text-center text-sm text-red-600">{error}</p> : null}
        <button
          type="submit"
          disabled={loading}
          className="btn-crystal-pill btn-crystal-pill--green w-full py-3 font-semibold disabled:opacity-60"
        >
          {loading ? a.loading : a.submit}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-gray-600">
        {a.noAccount}{" "}
        <Link href="/register" className="font-semibold text-brand-accent hover:underline">
          {a.register}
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

export default function UserLoginPage() {
  return (
    <div className="relative flex min-h-screen flex-1 items-center justify-center bg-[var(--sanad-bg)] px-4 py-16">
      <div className="absolute end-4 top-4 z-10">
        <LanguageSwitcher variant="solid" />
      </div>
      <div className="w-full max-w-md rounded-2xl border border-white/50 bg-white/80 p-8 shadow-xl backdrop-blur-xl">
        <Suspense fallback={<LoadingOverlay />}>
          <UserLoginForm />
        </Suspense>
      </div>
    </div>
  );
}
