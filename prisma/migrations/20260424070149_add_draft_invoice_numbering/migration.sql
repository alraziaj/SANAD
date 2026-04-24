-- AlterTable
ALTER TABLE "CompanySettings" ADD COLUMN     "draftInvoicePrefix" TEXT NOT NULL DEFAULT 'DINV',
ADD COLUMN     "nextDraftInvoiceNumber" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "nextDraftInvoiceNumberByTag" JSONB NOT NULL DEFAULT '{}';
