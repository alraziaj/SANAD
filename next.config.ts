import path from "path";
import type { NextConfig } from "next";

const extraAllowedDevOrigins =
  process.env.ALLOWED_DEV_ORIGINS?.split(",")
    .map((h) => h.trim())
    .filter(Boolean) ?? [];

/**
 * Next.js 16+ restricts dev-only requests by host. If your host is not allowed,
 * navigation, Server Actions, and HMR often surface as console `TypeError: Failed to fetch`.
 * We always allow common local hosts in development; add LAN IPs via ALLOWED_DEV_ORIGINS.
 */
const allowedDevOrigins =
  process.env.NODE_ENV === "development"
    ? Array.from(new Set(["localhost", "127.0.0.1", "::1", ...extraAllowedDevOrigins]))
    : extraAllowedDevOrigins;

const nextConfig: NextConfig = {
  ...(allowedDevOrigins.length > 0 ? { allowedDevOrigins } : {}),
  /** Avoid bundling Prisma runtime in a way that drops model delegates (e.g. `shipmentTrip`). */
  serverExternalPackages: ["@prisma/client", "@prisma/adapter-pg", "pg"],
  turbopack: {
    // Absolute project root avoids the "turbopack.root should be absolute" warning (Next 16+).
    root: path.resolve(process.cwd()),
    resolveAlias: {
      "@/generated/prisma": "./src/generated/prisma/client.ts",
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "cdn.britannica.com",
        pathname: "/**",
      },
    ],
  },
};

export default nextConfig;
