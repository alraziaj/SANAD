-- Add shipping client role selector (sender vs receiver).
ALTER TABLE "Invoice"
ADD COLUMN "shippingClientRole" TEXT;

-- Preserve legacy behavior: historically client was always the sender.
UPDATE "Invoice"
SET "shippingClientRole" = 'SENDER'
WHERE "docType" = 'SHIPPING' AND ("shippingClientRole" IS NULL OR "shippingClientRole" = '');

