import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "./prisma";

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
