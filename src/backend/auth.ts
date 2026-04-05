import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "./prisma";

/** Local-only fallback so Better Auth meets its 32+ character secret requirement (see warning in logs). */
const DEV_AUTH_SECRET_FALLBACK =
  "development-only-better-auth-secret-do-not-use-in-production";

function resolveAuthSecret(): string {
  const raw =
    process.env.BETTER_AUTH_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim();
  if (raw && raw.length >= 32) {
    return raw;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "BETTER_AUTH_SECRET (or AUTH_SECRET) must be at least 32 characters in production. " +
        "Generate one with: openssl rand -base64 32 — then add it in Vercel → Settings → Environment Variables.",
    );
  }
  return DEV_AUTH_SECRET_FALLBACK;
}

/** In dev, trust the browser Origin / Host so LAN and 127.0.0.1 work without extra env. */
async function devTrustedOrigins(request: Request | undefined): Promise<string[]> {
  if (!request) return [];
  const origin = request.headers.get("origin");
  if (origin && /^https?:\/\//i.test(origin)) return [origin];
  const host = request.headers.get("host");
  if (!host) return [];
  return [`http://${host}`, `https://${host}`];
}

export const auth = betterAuth({
  secret: resolveAuthSecret(),
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  ...(process.env.NODE_ENV === "development"
    ? { trustedOrigins: devTrustedOrigins }
    : {}),
  emailAndPassword: {
    enabled: true,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 days
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5, // 5 minutes
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        defaultValue: "USER",
      },
    },
  },
});

export type Session = typeof auth.$Infer.Session;
