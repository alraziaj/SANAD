-- Repurpose purchases as payments: add type + debit/credit flags.
ALTER TABLE "Purchase"
ADD COLUMN "paymentType" TEXT NOT NULL DEFAULT 'PURCHASE_INVOICE',
ADD COLUMN "entryType" TEXT NOT NULL DEFAULT 'DEBIT';

-- Existing rows are purchase invoices and debit by default.
UPDATE "Purchase"
SET "paymentType" = 'PURCHASE_INVOICE'
WHERE "paymentType" IS NULL OR "paymentType" = '';

UPDATE "Purchase"
SET "entryType" = 'DEBIT'
WHERE "entryType" IS NULL OR "entryType" = '';

