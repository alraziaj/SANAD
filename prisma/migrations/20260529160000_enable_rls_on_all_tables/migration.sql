-- Enable Row Level Security on every public table.
--
-- This app talks to Postgres directly via Prisma using the `postgres` role,
-- which has BYPASSRLS — so application queries are unaffected. What this does
-- close off is the Supabase PostgREST API (anon / authenticated roles): with
-- no policies attached, those roles get zero rows. That fixes every
-- `rls_disabled_in_public` and `sensitive_columns_exposed` warning the
-- Supabase linter raises, including `Account.password` and `Session.token`.
--
-- `IF EXISTS` keeps this idempotent and safe to run against any environment
-- where some tables might not yet be present.

-- Better-auth tables
ALTER TABLE IF EXISTS public."Account" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."Session" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."Verification" ENABLE ROW LEVEL SECURITY;

-- Core business tables
ALTER TABLE IF EXISTS public."Client" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."Vehicle" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."CompanySettings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."Store" ENABLE ROW LEVEL SECURITY;

-- Quotes
ALTER TABLE IF EXISTS public."Quote" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."QuoteItem" ENABLE ROW LEVEL SECURITY;

-- Invoices
ALTER TABLE IF EXISTS public."Invoice" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."InvoiceItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."InvoiceInstallment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."InvoiceAttachment" ENABLE ROW LEVEL SECURITY;

-- Shipments
ALTER TABLE IF EXISTS public."Shipment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."ShipmentStatusHistory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."ShipmentTrip" ENABLE ROW LEVEL SECURITY;

-- Receipts and purchases
ALTER TABLE IF EXISTS public."PaymentReceipt" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."Purchase" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."PurchaseItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."PurchaseOrder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."PurchaseOrderItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."PurchaseAttachment" ENABLE ROW LEVEL SECURITY;

-- Notes
ALTER TABLE IF EXISTS public."CreditNote" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."CreditNoteItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."DebitNote" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."DebitNoteItem" ENABLE ROW LEVEL SECURITY;

-- Misc
ALTER TABLE IF EXISTS public."WebsiteOrderRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."QrLink" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public."DevBalanceState" ENABLE ROW LEVEL SECURITY;

-- Prisma's own bookkeeping table is also exposed by Supabase; lock it too.
ALTER TABLE IF EXISTS public."_prisma_migrations" ENABLE ROW LEVEL SECURITY;
