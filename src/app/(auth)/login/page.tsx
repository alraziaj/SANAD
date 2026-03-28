"use client";

import { signIn, useSession } from "@/frontend/auth-client";
import { useLocale } from "@/i18n/locale-context";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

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
  const { data: session, isPending: sessionLoading } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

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
      const res = await signIn.email({ email, password });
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
    return (
      <p className="text-center text-sm text-gray-600" dir="rtl">
        جاري التوجيه إلى لوحة التحكم…
      </p>
    );
  }

  return (
    <div>
      <h1 className="mb-6 text-center text-2xl font-bold text-brand-dark">{a.title}</h1>
      <p
        className="mb-4 rounded-lg border border-dashed border-gray-200 bg-gray-50 px-3 py-2 text-center text-xs text-gray-600"
        dir="rtl"
      >
        للاختبار: البريد <span dir="ltr">test@gmail.com</span> — كلمة المرور:{" "}
        <span dir="ltr">0000</span>
      </p>
      {process.env.NODE_ENV === "development" ? (
        <p
          className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-center text-xs text-amber-900"
          dir="rtl"
        >
          {a.dbSeedHint}
        </p>
      ) : null}
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="email" className="mb-1 block text-sm font-medium text-gray-700">
            {a.email}
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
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
          className="w-full rounded-lg bg-brand-light py-3 font-semibold text-white transition-colors hover:bg-brand-accent disabled:opacity-60"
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
