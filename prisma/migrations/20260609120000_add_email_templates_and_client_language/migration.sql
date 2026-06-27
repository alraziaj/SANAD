-- CreateEnum
CREATE TYPE "ClientLanguage" AS ENUM ('AR', 'EN');

-- AlterTable: per-client preferred correspondence language (defaults to Arabic for existing rows)
ALTER TABLE "Client" ADD COLUMN "language" "ClientLanguage" NOT NULL DEFAULT 'AR';

-- CreateTable: reusable bilingual email templates
CREATE TABLE "EmailTemplate" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "subjectAr" TEXT NOT NULL DEFAULT '',
    "subjectEn" TEXT NOT NULL DEFAULT '',
    "bodyAr" TEXT NOT NULL DEFAULT '',
    "bodyEn" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EmailTemplate_userId_idx" ON "EmailTemplate"("userId");

-- Enable Row Level Security to match every other table (Prisma's `postgres` role has BYPASSRLS;
-- this only closes off the Supabase PostgREST anon/authenticated roles).
ALTER TABLE IF EXISTS public."EmailTemplate" ENABLE ROW LEVEL SECURITY;
