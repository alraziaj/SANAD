-- AlterTable
ALTER TABLE "Letter" ADD COLUMN "deletedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Letter_deletedAt_idx" ON "Letter"("deletedAt");
