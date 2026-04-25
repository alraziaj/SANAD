-- Quote: add shipping client role selector.
ALTER TABLE "Quote"
ADD COLUMN "shippingClientRole" TEXT;

UPDATE "Quote"
SET "shippingClientRole" = 'SENDER'
WHERE "docType" = 'SHIPPING' AND ("shippingClientRole" IS NULL OR "shippingClientRole" = '');

-- Website order requests: add request type (shipping vs storage) and extra fields.
ALTER TABLE "WebsiteOrderRequest"
ADD COLUMN "requestType" TEXT NOT NULL DEFAULT 'SHIPPING',
ADD COLUMN "shippingClientRole" TEXT,
ADD COLUMN "senderPhone" TEXT,
ADD COLUMN "receiverName" TEXT,
ADD COLUMN "receiverPhone" TEXT,
ADD COLUMN "storageFrom" TIMESTAMP(3),
ADD COLUMN "storageTo" TIMESTAMP(3);

-- Existing requests are shipping by default.
UPDATE "WebsiteOrderRequest"
SET "requestType" = 'SHIPPING'
WHERE "requestType" IS NULL OR "requestType" = '';

