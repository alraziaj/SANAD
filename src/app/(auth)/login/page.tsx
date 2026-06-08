"use client";

import { resolveLoginEmail } from "@/backend/actions/auth-actions";
import { signIn, useSession } from "@/frontend/auth-client";
import { useLocale } from "@/i18n/locale-context";
import { LoadingOverlay } from "@/components/ui/loading-overlay";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

/** Only allow same-site relative paths (must start with `/` and not `//` or `/\`). */
function safeRedirect(raw: string | null): string {
  if (!raw) return "/dashboard";
  if (!raw.startsWith("/")) return "/dashboard";
  if (raw.startsWith("//") || raw.startsWith("/\\")) return "/dashboard";
  return raw;
}

function messageFromAuthError(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const e = error as Record<string, unknown>;
  const msg = e.message;
  if (typeof msg === "string" && msg.trim()) return msg;
  const code = e.code;
  if (typeof code === "string" && code.trim()) return code;
  const status = e.status;
  if (typeof status === "number") return `Request failed (${status})`;
  return null;
}

export default function LoginPage() {
  const { messages: m } = useLocale();
  const a = m.auth.login;
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = useMemo(
    () => safeRedirect(searchParams.get("redirect")),
    [searchParams],
  );
  const { data: session, isPending: sessionLoading } = useSession();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!sessionLoading && session) {
      router.replace(redirectTo);
    }
  }, [session, sessionLoading, router, redirectTo]);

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
      router.push(redirectTo);
      router.refresh();
    } catch {
      setError(a.unexpected);
      setLoading(false);
    }
  }

  if (!sessionLoading && session) {
    return <LoadingOverlay message="جاري التوجيه إلى لوحة التحكم…" />;
  }

  return (
    <div>
      {loading ? <LoadingOverlay message={a.loading} /> : null}
      <h1 className="mb-6 text-center text-2xl font-bold text-brand-dark">{a.title}</h1>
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
            className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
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
            className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
          />
        </div>
        {error ? <p className="text-center text-sm text-red-600">{error}</p> : null}
        <button
          type="submit"
          disabled={loading}
          className="btn-crystal-pill btn-crystal-pill--blue w-full py-3 font-semibold disabled:opacity-60"
        >
          {loading ? a.loading : a.submit}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-gray-600">
        {a.noAccount}{" "}
        <Link href="/register" className="font-medium text-brand-light hover:underline">
          {a.register}
        </Link>
      </p>
      <p className="mt-4 text-center">
        <Link href="/" className="text-sm text-gray-500 hover:text-brand-dark">
          ← {a.backHome}
        </Link>
      </p>
    </div>
  );
}
