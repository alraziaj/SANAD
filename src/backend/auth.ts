import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { prisma } from "./prisma";

/** Local-only fallback so Better Auth meets its 32+ character secret requirement (see warning in logs). */
const DEV_AUTH_SECRET_FALLBACK =
  "development-only-better-auth-secret-do-not-use-in-production";

const BLOCKED_AUTH_EMAILS = new Set(["test@gmail.com"]);

function resolveAuthSecret(): string {
  const raw =
    process.env.BETTER_AUTH_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim();
  if (raw && raw.length >= 32) {
    return raw;
  }
  if (process.env.NODE_ENV === "production") {
    // `next build` runs route modules with NODE_ENV=production while "Collecting page data".
    // Env may be missing or a short placeholder in that phase only — avoid failing the build.
    // Runtime (phase-production-server / serverless) must use a real 32+ character secret.
    if (
      process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD &&
      (!raw || raw.length < 32)
    ) {
      return DEV_AUTH_SECRET_FALLBACK;
    }
    const hint = raw
      ? ` Your value is ${raw.length} characters; use at least 32 (e.g. openssl rand -base64 32).`
      : " Variable is missing or empty.";
    throw new Error(
      "BETTER_AUTH_SECRET (or AUTH_SECRET) must be at least 32 characters in production." +
        hint +
        " Set it in Vercel → Project → Settings → Environment Variables (Production).",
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
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      // Company accounts are provisioned via /dev approval only.
      if (ctx.path === "/sign-up/email") {
        throw new APIError("BAD_REQUEST", {
          message: "التسجيل المباشر غير متاح. قدّم طلب انضمام من صفحة التسجيل.",
        });
      }
      // Block specific emails from signing in (and signing up) via email+password.
      if (ctx.path !== "/sign-in/email" && ctx.path !== "/sign-up/email") return;
      const emailRaw = typeof ctx.body?.email === "string" ? ctx.body.email : "";
      const email = emailRaw.trim().toLowerCase();
      if (!email) return;
      if (BLOCKED_AUTH_EMAILS.has(email)) {
        throw new APIError("BAD_REQUEST", { message: "هذا البريد غير مسموح له بتسجيل الدخول." });
      }
    }),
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
      permissions: {
        type: "string",
        defaultValue: "",
      },
      username: {
        type: "string",
        required: false,
      },
      position: {
        type: "string",
        required: false,
      },
      placeOfWork: {
        type: "string",
        required: false,
      },
    },
  },
});

export type Session = typeof auth.$Infer.Session;
