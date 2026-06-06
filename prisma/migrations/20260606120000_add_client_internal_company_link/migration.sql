-- CreateEnum
CREATE TYPE "InternalCompanyEntity" AS ENUM ('BAHRAIN', 'SAUDI');

-- AlterTable
ALTER TABLE "Client" ADD COLUMN "linkedInternalCompany" "InternalCompanyEntity";

-- CreateIndex
CREATE UNIQUE INDEX "Client_linkedInternalCompany_key" ON "Client"("linkedInternalCompany");
