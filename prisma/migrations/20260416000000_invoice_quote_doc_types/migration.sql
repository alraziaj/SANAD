-- AlterTable: Invoice — add storage / shipping document-type fields
ALTER TABLE "Invoice"
    ADD COLUMN "docType"       TEXT       NOT NULL DEFAULT 'STANDARD',
    ADD COLUMN "periodFrom"    TIMESTAMP(3),
    ADD COLUMN "periodTo"      TIMESTAMP(3),
    ADD COLUMN "senderPhone"   TEXT,
    ADD COLUMN "receiverName"  TEXT,
    ADD COLUMN "receiverPhone" TEXT;

-- AlterTable: Quote — same fields for quotations
ALTER TABLE "Quote"
    ADD COLUMN "docType"       TEXT       NOT NULL DEFAULT 'STANDARD',
    ADD COLUMN "periodFrom"    TIMESTAMP(3),
    ADD COLUMN "periodTo"      TIMESTAMP(3),
    ADD COLUMN "senderPhone"   TEXT,
    ADD COLUMN "receiverName"  TEXT,
    ADD COLUMN "receiverPhone" TEXT;
