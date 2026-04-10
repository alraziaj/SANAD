-- AlterTable
ALTER TABLE "CompanySettings" ADD COLUMN     "nextInvoiceNumberByTag" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "nextQuoteNumberByTag" JSONB NOT NULL DEFAULT '{}';
