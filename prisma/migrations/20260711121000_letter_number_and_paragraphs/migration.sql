-- AlterTable
ALTER TABLE "CompanySettings" ADD COLUMN "letterPrefix" TEXT NOT NULL DEFAULT 'LTR';
ALTER TABLE "CompanySettings" ADD COLUMN "nextLetterNumberByTag" JSONB NOT NULL DEFAULT '{}';

-- AlterTable: add new columns
ALTER TABLE "Letter" ADD COLUMN "letterNumber" TEXT;
ALTER TABLE "Letter" ADD COLUMN "paragraphs" TEXT[];

-- Migrate paragraph columns into paragraphs array
UPDATE "Letter"
SET "paragraphs" = (
  SELECT ARRAY_REMOVE(ARRAY[
    "paragraph1",
    NULLIF(TRIM("paragraph2"), ''),
    NULLIF(TRIM("paragraph3"), '')
  ], NULL)
);

-- Backfill letter numbers for any existing rows
WITH numbered AS (
  SELECT
    "id",
    CASE
      WHEN "companyEntity" = 'BAHRAIN' THEN 'BH'
      ELSE 'SA'
    END AS tag,
    ROW_NUMBER() OVER (
      PARTITION BY CASE WHEN "companyEntity" = 'BAHRAIN' THEN 'BH' ELSE 'SA' END
      ORDER BY "createdAt" ASC
    ) AS seq
  FROM "Letter"
)
UPDATE "Letter" AS l
SET "letterNumber" = 'LTR-' || n.tag || '-' || LPAD(n.seq::text, 5, '0')
FROM numbered AS n
WHERE l."id" = n."id" AND l."letterNumber" IS NULL;

-- Ensure no nulls remain (empty table edge case)
UPDATE "Letter"
SET "letterNumber" = 'LTR-SA-00001'
WHERE "letterNumber" IS NULL;

ALTER TABLE "Letter" ALTER COLUMN "letterNumber" SET NOT NULL;
ALTER TABLE "Letter" ALTER COLUMN "paragraphs" SET NOT NULL;

-- Drop old paragraph columns
ALTER TABLE "Letter" DROP COLUMN "paragraph1";
ALTER TABLE "Letter" DROP COLUMN "paragraph2";
ALTER TABLE "Letter" DROP COLUMN "paragraph3";

-- CreateIndex
CREATE UNIQUE INDEX "Letter_letterNumber_key" ON "Letter"("letterNumber");
