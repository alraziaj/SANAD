-- AlterTable
ALTER TABLE "CompanyRegistrationRequest" ADD COLUMN IF NOT EXISTS "username" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "CompanyProfile" ADD COLUMN IF NOT EXISTS "username" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CompanyRegistrationRequest_username_idx" ON "CompanyRegistrationRequest"("username");