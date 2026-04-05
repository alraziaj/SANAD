import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@/generated/prisma";
import { PrismaPg } from "@prisma/adapter-pg";

// Allow self-signed certificates (required for Supabase SSL)
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

/**
 * Repo root for reading `prisma/schema.prisma`. Prefer resolving from this file when it
 * still lives under `src/backend`; after Next bundles into `.next`, fall back to `cwd`.
 */
function getProjectRoot(): string {
  try {
    const fromModule = resolve(fileURLToPath(import.meta.url), "..", "..", "..");
    if (existsSync(join(fromModule, "prisma", "schema.prisma"))) {
      return fromModule;
    }
  } catch {
    /* ignore */
  }
  return process.cwd();
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  prismaDatabaseUrl: string | undefined;
  prismaSchemaFingerprint: string | undefined;
};

/**
 * Fingerprint so a cached PrismaClient is dropped after `prisma generate` or schema edits.
 * Hashes schema + generated runtime (`internal/class.ts`) so “generate only” refreshes still invalidate the singleton.
 */
function getPrismaSchemaFingerprint(): string {
  const root = getProjectRoot();
  try {
    const schemaBuf = readFileSync(join(root, "prisma", "schema.prisma"));
    const classBuf = readFileSync(
      join(root, "src", "generated", "prisma", "internal", "class.ts"),
    );
    return createHash("sha256").update(schemaBuf).update(classBuf).digest("hex").slice(0, 24);
  } catch {
    return "";
  }
}

function clientHasShipmentTripDelegate(client: PrismaClient): boolean {
  const delegate = (client as unknown as Record<string, { findMany?: unknown }>).shipmentTrip;
  return delegate != null && typeof delegate.findMany === "function";
}

/** قد يختفي المفوّض في حزمة Next القديمة أو قبل `prisma generate` — لا نمنع تشغيل التطبيق بسببه. */
function clientHasWebsiteOrderRequestDelegate(client: PrismaClient): boolean {
  const c = client as unknown as Record<string, { findMany?: unknown } | undefined>;
  return typeof c.websiteOrderRequest?.findMany === "function";
}

function getPrisma(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Add it to `.env` next to package.json (see .env.example), then restart `npm run dev` if login still fails.",
    );
  }
  const schemaFp = getPrismaSchemaFingerprint();

  if (
    globalForPrisma.prisma &&
    globalForPrisma.prismaDatabaseUrl === url &&
    globalForPrisma.prismaSchemaFingerprint === schemaFp
  ) {
    const g = globalForPrisma.prisma;
    if (
      clientHasShipmentTripDelegate(g) &&
      clientHasWebsiteOrderRequestDelegate(g)
    ) {
      return g;
    }
    void globalForPrisma.prisma.$disconnect();
    globalForPrisma.prisma = undefined;
    globalForPrisma.prismaDatabaseUrl = undefined;
    globalForPrisma.prismaSchemaFingerprint = undefined;
  }

  if (globalForPrisma.prisma) {
    void globalForPrisma.prisma.$disconnect();
    globalForPrisma.prisma = undefined;
    globalForPrisma.prismaDatabaseUrl = undefined;
    globalForPrisma.prismaSchemaFingerprint = undefined;
  }

  const connectionString = url.replace(/^postgres:\/\//, "postgresql://");
  const client = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  if (!clientHasShipmentTripDelegate(client)) {
    void client.$disconnect();
    throw new Error(
      "Prisma Client is missing the ShipmentTrip model (stale or broken client). Run `npx prisma generate`, then restart the dev server.",
    );
  }

  if (!clientHasWebsiteOrderRequestDelegate(client)) {
    console.warn(
      "[prisma] websiteOrderRequest delegate missing — run `npx prisma generate`, clear `.next`, restart dev. Public order bot / dashboard orders need this model.",
    );
  }

  globalForPrisma.prisma = client;
  globalForPrisma.prismaDatabaseUrl = url;
  globalForPrisma.prismaSchemaFingerprint = schemaFp;
  return client;
}

/**
 * Direct singleton reference. Prisma 7 delegates must not be wrapped in a Proxy (breaks under some bundlers).
 */
export const prisma: PrismaClient = getPrisma();
