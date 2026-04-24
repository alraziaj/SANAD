-- Add optional line-item discount for quotations and invoices.
-- Null means "not provided" (used to hide Discount column in PDFs unless any line has a value).

ALTER TABLE "QuoteItem"
ADD COLUMN "discount" DOUBLE PRECISION;

ALTER TABLE "InvoiceItem"
ADD COLUMN "discount" DOUBLE PRECISION;

