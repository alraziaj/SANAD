##
# Business Website + Dashboard
##
## Tech Stack
| Layer | Technology | Version |
|---|---|---|
| Framework | Next.js (App Router) | 16.2 |
| UI Library | React | 19.2 |
| Language | TypeScript | 5.7+ |
| CSS | Tailwind CSS | 4.2 |
| Components | shadcn/ui (CLI v4) | Latest |
| Database | PostgreSQL | 17 |
| ORM | Prisma | 7.4 |
| Auth | Better Auth | Latest |
| Charts | Recharts (shadcn Charts) | 2.x |
| PDF | @react-pdf/renderer | Latest |
| Forms | React Hook Form + Zod | Latest |
## Getting Startedd
```bash
###
##
##
##
##
##
##
##
##
##
##
##
##
##
##
##
##
##
##
##
##
# 1. Init project
npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir --turbopack
##
##
##
##
##
##
##
##
##
##
####
# 2. Install dependencies
npm install prisma @prisma/client better-auth @react-pdf/renderer
npm install react-hook-form @hookform/resolvers zod recharts date-fns lucide-react
##
##
# 3. Add UI components
npx shadcn@latest init
npx shadcn@latest add button card input label table dialog sheet select textarea badge separator tabs dropdown-menu navigation-menu sidebar toast form chart command popover calendar
#
##
##
####
##
# 4. Init database
npx prisma init
npx prisma migrate dev
##
# 5. Seed sample data
npx prisma db seed
#
# 6. Run dev server
npm run dev
```

### Environment Variables

Create a `.env` file:
##
```
DATABASE_URL=postgresql://user:password@localhost:5432/business_app
# At least 32 characters (openssl rand -base64 32). Vercel: set BETTER_AUTH_SECRET on the project.
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=http://localhost:3000
```

### S3 attachments (invoices vs payments)

- **Invoices**: stored under the prefix `invoice-attachments/` (config: `AWS_S3_INVOICE_ATTACHMENTS_PREFIX`)
- **Payments (Purchases)**: stored under the prefix `purchase-attachments/` (config: `AWS_S3_PURCHASE_ATTACHMENTS_PREFIX`)

If your AWS IAM / bucket policy is missing permissions for payment attachments, use:
- `docs/aws/purchase-attachments-bucket-policy.json`

If `BETTER_AUTH_SECRET` is missing in local development, a dev-only fallback is used. Production requires a real secret of 32+ characters or the app will fail to start.

---


##
## Project Structure

```
src/
  app/
    (public)/            # Public website pages
    (auth)/              # Login, register
    dashboard/           # Dashboard pages
    api/                 # API route handlers
  backend/               # Dev B — Backend only
    prisma.ts            # Prisma client singleton
    auth.ts              # Better Auth config
    auth-utils.ts        # Session helpers (getSession, requireSession)
    actions/             # Server Actions (client, invoice, quote, shipment, dashboard, settings, numbering)
    pdf/                 # PDF templates (invoice, quote, shared styles)
  frontend/              # Dev A — Frontend / Shared
    auth-client.ts       # Browser-side auth (signIn, signUp, signOut, useSession)
    format.ts            # Formatting helpers (currency, date, number)
    validations/         # Zod schemas (client, invoice, quote, shipment, settings)
  components/
    ui/                  # shadcn/ui (auto-generated)
    layout/              # Navbar, footer, sidebar, header
    dashboard/           # Stats cards, charts, activity feed
    invoices/            # Invoice form, table, badge, PDF
    quotes/              # Quote form, table, badge, PDF
    shipments/           # Shipment form, table, timeline
    clients/             # Client form, table, select
    shared/              # DataTable, PageHeader, EmptyState
  hooks/                 # Custom React hooks
  types/                 # TypeScript types
prisma/
  schema.prisma
  seed.ts
```

---

## Pages
##
### Public (No Auth)

| Route | Page |
|---|---|
| `/` | Landing page |
| `/about` | Company story |
| `/services` | Services list |
| `/contact` | Contact form |
| `/login` | Login |

### Dashboard (Auth Required)

| Route | Page |
|---|---|
| `/dashboard` | KPI cards, charts, recent activity |
| `/dashboard/invoices` | Invoice list + create/view/edit |
| `/dashboard/quotes` | Quotes list + create/view/convert |
| `/dashboard/shipments` | Shipments + status tracking |
| `/dashboard/clients` | Client directory |
| `/dashboard/settings` | Company info config |

---

## Features

### Invoicing
- Create invoices from phone (mobile-optimized)
- Dynamic line items with auto-calculations
- PDF generation and download
- Payment recording (auto-marks PAID when fully paid)
- Auto-numbering (INV-2026-0001)

### Price Quotes
- Create and send quotes
- Convert quote to invoice with one click
- PDF generation
- Auto-numbering (QT-2026-0001)

### Shipment Tracking
- Create and manage shipments
- Status updates with history timeline
- Color-coded status badges

### Dashboard Analytics
- Shipments in transit count
- Shipments sent this month
- Outstanding amounts (receivables)
- Overdue invoices
- Monthly revenue trend (12-month chart)
- Shipment volume chart
- Recent activity feed

---

## Database Schema

### Tables
- **User** — auth, roles (ADMIN/USER)
- **Client** — name, company, email, phone, address, taxId
- **Invoice** + **InvoiceItem** — full invoicing with line items
- **Quote** + **QuoteItem** — price quotes with line items
- **Shipment** + **ShipmentStatusHistory** — tracking with timeline
- **CompanySettings** — company info, defaults, numbering

### Status Enums

**Invoice:** `DRAFT` | `SENT` | `VIEWED` | `PAID` | `PARTIALLY_PAID` | `OVERDUE` | `CANCELLED`

**Quote:** `DRAFT` | `SENT` | `ACCEPTED` | `REJECTED` | `EXPIRED` | `CONVERTED`

**Shipment:** `PENDING` | `PICKED_UP` | `IN_TRANSIT` | `OUT_FOR_DELIVERY` | `DELIVERED` | `RETURNED` | `CANCELLED`

---

## API Endpoints

| Entity | Endpoints |
|---|---|
| Auth | `POST /api/auth/sign-up`, `sign-in`, `sign-out`, `GET session` |
| Clients | `GET/POST /api/clients`, `GET/PATCH/DELETE /api/clients/[id]` |
| Invoices | CRUD + `/[id]/pdf` + `/[id]/send` + `/[id]/payment` |
| Quotes | CRUD + `/[id]/pdf` + `/[id]/send` + `/[id]/convert` |
| Shipments | CRUD + `/[id]/status` |
| Dashboard | `/api/dashboard/stats`, `recent-activity`, `revenue-chart`, `shipment-chart` |
| Settings | `GET/PATCH /api/settings` |

---

## Running Locally

> **IMPORTANT — Run this before launching the app for the first time, or after pulling new changes.**
> Skipping migrations will cause runtime errors like "table does not exist".

```bash
# 1. Install PostgreSQL locally and create the database
createdb business_app

# 2. Install dependencies
npm install

# 3. Run ALL pending migrations (REQUIRED before every launch on a fresh DB or after pulling new code)
npx prisma migrate deploy

# 4. Generate Prisma client (REQUIRED after any schema change)
npx prisma generate

# 5. Seed sample data (optional — only needed once)
npx prisma db seed

# 6. Start dev server
npm run dev
# App runs at http://localhost:2000
```

### Checklist for AI assistants (Cursor, Copilot, Claude, etc.)

Before running `npm run dev`, always execute these two commands in order:

```bash
npx prisma migrate deploy   # applies any new DB migrations
npx prisma generate         # syncs the Prisma client with the schema
```

If you see errors like:
- `"جدول الطلبات غير موجود"` / `"table does not exist"` → run `npx prisma migrate deploy`
- `Unknown field '...' for select statement` → run `npx prisma generate`
- `ECONNREFUSED` → check `DATABASE_URL` in `.env` (host, port, user, password)

### Production Build

```bash
npm run build
npm start
# App runs at http://localhost:3000
```

---

## Development Workflow

### Branches
- `dev-a/frontend` — Dev A (Frontend)
- `dev-b/backend` — Dev B (Backend)
- Merge into `main` on Day 4

### File Ownership
- **Dev A:** pages, components, hooks, styles, middleware
- **Dev B:** API routes, server actions, database, validations, PDF templates

### Interface Contract
Dev B creates types, Zod schemas, and Server Actions. Dev A consumes them in forms and pages.

---

## 4-Day Sprint

---

### Day 1 — Foundation

#### Dev A (Frontend)

1. **Root Layout + Theme**
   - Create `src/app/layout.tsx` with font imports (Inter or similar)
   - Configure Tailwind v4 `@theme` in `src/app/globals.css`: brand colors, border radius, font sizes
   - Add dark mode CSS variables

2. **Public Website Layout**
   - `src/components/layout/public-navbar.tsx` — Logo on the left, nav links (Home, About, Services, Contact) in the center, Login button on the right. Responsive: collapses to hamburger on mobile
   - `src/components/layout/public-footer.tsx` — Company name, quick links, copyright
   - `src/components/layout/mobile-nav.tsx` — shadcn Sheet that slides from the side with nav links
   - `src/app/(public)/layout.tsx` — Wraps navbar + content + footer

3. **Public Pages**
   - `src/app/(public)/page.tsx` — **Landing page:** hero section (big headline + subtitle + "Get Started" button), services grid (3-4 shadcn Cards showing key services), brief about paragraph, contact CTA banner at bottom
   - `src/app/(public)/about/page.tsx` — Company story, mission, values
   - `src/app/(public)/services/page.tsx` — List of services with descriptions and icons
   - `src/app/(public)/contact/page.tsx` — Contact form (name, email, message) using React Hook Form, company address, phone number

4. **Dashboard Layout**
   - `src/app/dashboard/layout.tsx` — Two-column layout: sidebar on left, content on right
   - `src/components/layout/dashboard-sidebar.tsx` — shadcn Sidebar component with nav groups:
     - Main: Dashboard (home icon)
     - Business: Invoices, Quotes, Shipments, Clients (each with icon)
     - System: Settings
     - Collapsible on mobile (sheet-based), collapsible to icons on desktop
   - `src/components/layout/dashboard-header.tsx` — Top bar with: mobile menu toggle, breadcrumbs, user avatar with dropdown menu (Profile, Logout)

5. **Shared Components**
   - `src/components/shared/data-table.tsx` — Reusable table component built on shadcn Table: accepts column definitions, supports sorting (click header), filtering (search input), pagination (prev/next + page numbers). Will be reused across invoices, quotes, shipments, clients
   - `src/components/shared/page-header.tsx` — Consistent page header: title on left, action button on right (e.g., "New Invoice")
   - `src/components/shared/loading-skeleton.tsx` — Shimmer loading placeholders matching page layouts
   - `src/components/shared/empty-state.tsx` — Centered icon + message + CTA button for empty lists
   - `src/components/shared/confirm-dialog.tsx` — shadcn Dialog: "Are you sure?" with cancel/confirm buttons for delete actions

6. **Auth Pages**
   - `src/app/(auth)/layout.tsx` — Centered card layout for auth forms
   - `src/app/(auth)/login/page.tsx` — Email + password inputs, "Login" button, "Don't have an account? Register" link. Calls Better Auth `signIn.email()` on submit
   - `src/app/(auth)/register/page.tsx` — Name + email + password + confirm password, "Register" button. Calls Better Auth `signUp.email()`

7. **Auth Middleware + Utilities**
   - `src/middleware.ts` — Check session on every `/dashboard/*` request. If no session → redirect to `/login`
   - `src/lib/format.ts` — Helper functions: `formatCurrency(amount, currency)` → "$1,234.56", `formatDate(date)` → "Mar 25, 2026", `formatNumber(n)` → "1,234"

#### Dev B (Backend)

1. **Prisma Schema + Migration** -- DONE
   - [x] Full schema in `prisma/schema.prisma` with all 12 tables:
     - `User` (id, name, email, emailVerified, role, timestamps)
     - `Session` (id, userId, token, expiresAt, ipAddress, userAgent)
     - `Account` (id, userId, providerId, accountId, password, tokens)
     - `Verification` (id, identifier, value, expiresAt)
     - `Client` (id, name, company, email, phone, address, city, country, taxId, notes)
     - `Invoice` (id, invoiceNumber, clientId, userId, status, issueDate, dueDate, subtotal, taxRate, taxAmount, total, amountPaid, currency, notes)
     - `InvoiceItem` (id, invoiceId, description, quantity, unitPrice, total, sortOrder)
     - `Quote` (id, quoteNumber, clientId, userId, status, issueDate, validUntil, subtotal, taxRate, taxAmount, total, currency, notes, terms, convertedToInvoiceId)
     - `QuoteItem` (id, quoteId, description, quantity, unitPrice, total, sortOrder)
     - `Shipment` (id, shipmentNumber, clientId, userId, status, origin, destination, carrier, trackingNumber, description, weight, estimatedDelivery, actualDelivery, notes)
     - `ShipmentStatusHistory` (id, shipmentId, status, location, notes, timestamp)
     - `CompanySettings` (id, name, address, phone, email, website, logoUrl, taxId, bankDetails, invoicePrefix, quotePrefix, shipmentPrefix, nextInvoiceNumber, nextQuoteNumber, nextShipmentNumber, defaultCurrency, defaultTaxRate)
   - [x] All enums: `UserRole`, `InvoiceStatus`, `QuoteStatus`, `ShipmentStatus`
   - [x] Indexes on: clientId, status, issueDate, createdAt, shipmentId, timestamp
   - [ ] Run `npx prisma migrate dev --name init` (needs running PostgreSQL)
   - [x] `src/backend/prisma.ts` — Prisma client singleton

2. **Better Auth Setup** -- DONE
   - [x] `src/backend/auth.ts` — Email/password provider, Prisma adapter, 30-day sessions
   - [x] `src/frontend/auth-client.ts` — Browser-side auth client: exports `signIn`, `signUp`, `signOut`, `useSession`
   - [x] `src/app/api/auth/[...all]/route.ts` — Catch-all auth handler

3. **Zod Validation Schemas** -- DONE
   - [x] `src/frontend/validations/client.ts` — `clientSchema`
   - [x] `src/frontend/validations/invoice.ts` — `invoiceSchema` + `invoiceItemSchema`
   - [x] `src/frontend/validations/quote.ts` — `quoteSchema` + `quoteItemSchema`
   - [x] `src/frontend/validations/shipment.ts` — `shipmentSchema` + `statusUpdateSchema`
   - [x] `src/frontend/validations/settings.ts` — `settingsSchema`
   - [x] `src/types/index.ts` — All Prisma + Zod types exported

4. **Client API Routes** -- DONE
   - [x] `src/app/api/clients/route.ts` — `GET` (search + pagination) + `POST` (create)
   - [x] `src/app/api/clients/[id]/route.ts` — `GET` (with relation counts) + `PATCH` + `DELETE` (with protection)
   - [x] `src/backend/actions/client-actions.ts` — `getClients()`, `getClient(id)`, `createClient(data)`, `updateClient(id, data)`, `deleteClient(id)`

5. **Invoice API Routes** -- DONE
   - [x] `src/app/api/invoices/route.ts` — `GET` (filters + pagination) + `POST` (with auto-calc totals)
   - [x] `src/app/api/invoices/[id]/route.ts` — `GET` + `PATCH` (upsert items) + `DELETE` (DRAFT only)
   - [x] `src/app/api/invoices/[id]/send/route.ts` — `POST` (DRAFT → SENT)
   - [x] `src/app/api/invoices/[id]/payment/route.ts` — `POST` (auto PARTIALLY_PAID / PAID)

6. **Quote API Routes** -- DONE
   - [x] `src/app/api/quotes/route.ts` — `GET` + `POST`
   - [x] `src/app/api/quotes/[id]/route.ts` — `GET` + `PATCH` + `DELETE`
   - [x] `src/app/api/quotes/[id]/send/route.ts` — `POST`
   - [x] `src/app/api/quotes/[id]/convert/route.ts` — `POST` (copies items → new invoice, sets CONVERTED)

7. **Shipment API Routes** -- DONE
   - [x] `src/app/api/shipments/route.ts` — `GET` (filter by status/client/date) + `POST`
   - [x] `src/app/api/shipments/[id]/route.ts` — `GET` (with statusHistory) + `PATCH` + `DELETE`
   - [x] `src/app/api/shipments/[id]/status/route.ts` — `POST` (creates history entry, auto actualDelivery)

8. **Seed Script** -- DONE (expanded beyond spec)
   - [x] `prisma/seed.ts` — Creates:
     - 3 users (admin, manager, staff) with password credentials
     - 15 clients with realistic international data
     - 30 invoices across all 7 statuses ($3,400 - $52,000), spanning 6 months
     - 15 quotes across all 6 statuses
     - 25 shipments with 2-5 status history entries each, spanning 3 months
     - 1 CompanySettings record (Atlas Global Trading)
   - [x] `package.json`: `"prisma": {"seed": "tsx prisma/seed.ts"}`

---

### Day 2 — Core Features

#### Dev A (Frontend)

1. **Invoice Form Component**
   - `src/components/invoices/invoice-form.tsx` — React Hook Form with Zod resolver:
     - **Client selector** (`src/components/clients/client-select.tsx`): shadcn Popover + Command for searchable dropdown. Type to filter clients, shows name + company
     - **Date pickers**: Issue Date (defaults to today) + Due Date (required) using shadcn Calendar + Popover
     - **Line items section**: Dynamic array field:
       - Each row (`src/components/invoices/invoice-item-row.tsx`): Description (text input), Quantity (number input), Unit Price (currency input), Total (auto-calculated, read-only)
       - "Add Item" button at bottom adds new empty row
       - "X" button on each row removes it (with confirm if has data)
       - Minimum 1 item required
     - **Totals section** (auto-updates as items change): Subtotal, Tax Rate input (%), Tax Amount (calculated), Total
     - **Notes** textarea (optional)
     - **Currency** selector (USD, SAR, EUR, etc.)
     - Submit button: "Create Invoice" or "Update Invoice"

2. **Invoice Creation Page (Mobile-Optimized)**
   - `src/app/dashboard/invoices/new/page.tsx`:
     - On desktop: single-page form, two-column layout (client info left, items right)
     - On mobile (< 768px): stacked single-column layout, larger touch targets (min 44px height), bigger font for inputs, full-width buttons

3. **Invoice List Page**
   - `src/app/dashboard/invoices/page.tsx`:
     - PageHeader: "Invoices" title + "New Invoice" button (links to /new)
     - Status filter tabs using shadcn Tabs: All | Draft | Sent | Paid | Overdue
     - DataTable with columns: Invoice # (sortable), Client name, Amount (formatted currency), Status (badge), Issue Date (sortable), Actions dropdown (View, Edit, Download PDF, Delete)
   - `src/components/invoices/invoice-table.tsx` — Column definitions for the DataTable
   - `src/components/invoices/invoice-status-badge.tsx` — shadcn Badge with colors: Draft=gray, Sent=blue, Viewed=purple, Paid=green, Partially Paid=yellow, Overdue=red, Cancelled=gray strikethrough

4. **Invoice Detail Page**
   - `src/app/dashboard/invoices/[id]/page.tsx`:
     - Full invoice display: company info header, client billing info, line items table, totals
     - Action buttons: "Download PDF" (calls /api/invoices/[id]/pdf, triggers browser download), "Send" (marks as sent), "Edit" (links to edit form)
     - "Record Payment" button → opens shadcn Dialog: amount input (defaults to remaining balance), "Record" button. Updates amountPaid via Server Action
     - Payment history section: shows amountPaid vs total, progress bar

5. **Quote Pages (Reuse Invoice Patterns)**
   - `src/components/quotes/quote-form.tsx` — Same structure as invoice form + "Valid Until" date picker + "Terms & Conditions" textarea
   - `src/components/quotes/quote-item-row.tsx` — Same as invoice item row
   - `src/app/dashboard/quotes/new/page.tsx` — Create quote page
   - `src/app/dashboard/quotes/page.tsx` — Quote list with status tabs (All/Draft/Sent/Accepted/Rejected)
   - `src/components/quotes/quote-table.tsx` — Column definitions
   - `src/components/quotes/quote-status-badge.tsx` — Badge colors
   - `src/app/dashboard/quotes/[id]/page.tsx` — Quote detail with "Convert to Invoice" button: shows confirm dialog ("This will create a new invoice from this quote. Continue?"), calls convertToInvoice Server Action, redirects to new invoice

6. **Client Management**
   - `src/components/clients/client-form.tsx` — Form fields: Name (required), Company, Email, Phone, Address, City, Country, Tax ID, Notes
   - `src/components/clients/client-table.tsx` — Columns: Name, Company, Email, Phone, Actions
   - `src/app/dashboard/clients/new/page.tsx` — Create client page
   - `src/app/dashboard/clients/page.tsx` — Client list with search bar
   - `src/app/dashboard/clients/[id]/page.tsx` — Client detail with shadcn Tabs:
     - Overview tab: client info
     - Invoices tab: list of this client's invoices
     - Quotes tab: list of this client's quotes
     - Shipments tab: list of this client's shipments

7. **Currency Input**
   - `src/components/shared/currency-input.tsx` — Number input with currency symbol prefix ($), formats with 2 decimal places, handles backspace/delete correctly, prevents non-numeric input

#### Dev B (Backend)

1. **Invoice PDF Template** -- DONE
   - [x] `src/backend/pdf/shared-styles.ts` — Shared PDF styles: fonts, colors, spacing, table styles
   - [x] `src/backend/pdf/invoice-template.tsx` — @react-pdf/renderer Document component:
     - Header: Company name, address, phone, email. "INVOICE" title
     - Invoice info row: Invoice # on left, Issue Date + Due Date on right
     - Bill To section: Client name, company, address, email, Tax ID
     - Items table: Column headers with alternating row colors
     - Totals section: Subtotal, Tax, Total (bold), Amount Paid, Balance Due
     - Payment info: Bank details from CompanySettings
     - Footer: "Thank you for your business"

2. **Invoice PDF API Route** -- DONE
   - [x] `src/app/api/invoices/[id]/pdf/route.ts` — Fetches invoice + items + client + settings, renders PDF via `renderToBuffer()`, returns `application/pdf`

3. **Quote PDF Template + Route** -- DONE
   - [x] `src/backend/pdf/quote-template.tsx` — "QUOTATION" title, Valid Until date, Terms & Conditions, no bank details
   - [x] `src/app/api/quotes/[id]/pdf/route.ts` — Same pattern as invoice PDF

4. **Quote-to-Invoice Conversion** -- DONE
   - [x] `convertToInvoice(quoteId)` in `src/backend/actions/quote-actions.ts`:
     - Fetches quote with items, generates invoice number
     - Creates invoice in transaction (copies items, DRAFT status, dueDate +30 days)
     - Updates quote to CONVERTED with `convertedToInvoiceId`

5. **Auto-Numbering System** -- DONE
   - [x] `src/backend/actions/numbering.ts`:
     - `generateNumber('invoice' | 'quote' | 'shipment')` — atomic read + increment in Prisma transaction
     - Format: `{prefix}-{year}-{0001}` (e.g., INV-2026-0001)
     - Integrated into createInvoice, createQuote, createShipment

6. **Invoice Server Actions** -- DONE
   - [x] `src/backend/actions/invoice-actions.ts`:
     - `getInvoices(filters?)`, `getInvoice(id)`, `createInvoice(data)`, `updateInvoice(id, data)`, `deleteInvoice(id)` (DRAFT only), `sendInvoice(id)`, `recordPayment(id, amount)`
     - All actions: auth check, Zod validation, `{success, data}` or `{success: false, error}` response

7. **Quote Server Actions** -- DONE
   - [x] `src/backend/actions/quote-actions.ts`:
     - Full CRUD + `sendQuote(id)` + `convertToInvoice(id)`

---

### Day 3 — Tracking + Analytics

#### Dev A (Frontend)

1. **Shipment Form + List**
   - `src/components/shipments/shipment-form.tsx` — Form fields: Client (ClientSelect), Origin (text), Destination (text), Carrier (text, optional), Tracking Number (text, optional), Description (textarea), Weight (number, optional), Estimated Delivery (date picker, optional), Notes (textarea)
   - `src/components/shipments/shipment-table.tsx` — Columns: Shipment #, Client, Origin → Destination, Status (badge), Created Date, Actions
   - `src/components/shipments/shipment-status-badge.tsx` — Color-coded badges: Pending=yellow, Picked Up=blue, In Transit=blue, Out for Delivery=orange, Delivered=green, Returned=red, Cancelled=gray
   - `src/app/dashboard/shipments/new/page.tsx` — Create shipment page
   - `src/app/dashboard/shipments/page.tsx` — Shipment list with status filter tabs (All/Pending/In Transit/Delivered)

2. **Shipment Detail + Timeline**
   - `src/app/dashboard/shipments/[id]/page.tsx`:
     - Shipment info card: all details (origin, destination, carrier, tracking #, dates)
     - Status timeline below
     - "Update Status" button → opens dialog
   - `src/components/shipments/shipment-timeline.tsx` — Vertical timeline component:
     - Each entry: colored dot on left (matches status color), status name (bold), location (if provided), notes (if provided), timestamp (formatted relative: "2 hours ago" or absolute: "Mar 25, 2026 3:45 PM")
     - Most recent at top, chronological downward
     - Connecting line between dots
   - `src/components/shipments/update-status-dialog.tsx` — shadcn Dialog:
     - Status dropdown (only shows valid next statuses, e.g., from IN_TRANSIT can go to OUT_FOR_DELIVERY or DELIVERED)
     - Location text input (optional)
     - Notes textarea (optional)
     - "Update" button → calls addStatusUpdate Server Action

3. **Dashboard Home Page**
   - `src/app/dashboard/page.tsx`:
     - Welcome message: "Good evening, {userName}"
     - Quick action buttons row: "New Invoice", "New Quote", "New Shipment" (link to respective /new pages)
     - KPI stats cards grid (2x3 on desktop, 1 column on mobile)
     - Charts section (2 columns on desktop, stacked on mobile)
     - Recent activity feed below
   - `src/components/dashboard/stats-cards.tsx` — Each card (shadcn Card):
     - Icon (from Lucide) + Label on top
     - Big number in the middle
     - Subtitle/comparison below (e.g., "+12% from last month")
     - Cards: Shipments In Transit (truck icon, blue), Sent This Month (package icon), Outstanding Amount (dollar icon, orange), Overdue Invoices (alert icon, red), Revenue This Month (trending-up icon, green), Total Clients (users icon)

4. **Dashboard Charts**
   - `src/components/dashboard/revenue-chart.tsx` — Recharts AreaChart via shadcn Chart:
     - X-axis: months (Apr 2025 → Mar 2026)
     - Y-axis: revenue amount
     - Filled area with gradient, hover tooltip showing exact amount
     - Title: "Revenue (Last 12 Months)"
   - `src/components/dashboard/shipment-chart.tsx` — Recharts BarChart:
     - X-axis: months
     - Y-axis: shipment count
     - Colored bars, hover tooltip
     - Title: "Shipments (Last 12 Months)"

5. **Recent Activity Feed**
   - `src/components/dashboard/recent-activity.tsx`:
     - List of latest 10 actions across all entities
     - Each item: icon (invoice=file, quote=clipboard, shipment=truck), description ("Invoice INV-2026-0015 created for Client X"), timestamp ("2 hours ago"), clickable link to detail page
     - Different icon colors per entity type

6. **Settings Page**
   - `src/app/dashboard/settings/page.tsx`:
     - Company info form: Name, Address, Phone, Email, Website, Tax ID, Bank Details (textarea for multi-line)
     - Defaults section: Default Currency dropdown, Default Tax Rate input, Invoice Prefix, Quote Prefix, Shipment Prefix
     - "Save Changes" button → calls updateSettings Server Action, shows success toast

7. **Mobile Responsiveness Pass**
   - Test every page at 375px width in browser dev tools
   - Fix: sidebar must collapse to sheet on mobile, forms must stack vertically, tables must scroll horizontally with sticky first column, buttons must be full-width on mobile, touch targets minimum 44px

#### Dev B (Backend)

1. **Shipment Server Actions** -- DONE
   - [x] `src/backend/actions/shipment-actions.ts`:
     - `getShipments(filters?)`, `getShipment(id)` (with statusHistory DESC), `createShipment(data)` (auto SHP-2026-0001 + initial PENDING history), `updateShipment(id, data)`, `deleteShipment(id)` (cascade), `addStatusUpdate(shipmentId, data)` (transaction + auto actualDelivery)

2. **Dashboard Stats API** -- DONE
   - [x] `src/app/api/dashboard/stats/route.ts` — Returns: `shipmentsInTransit`, `shipmentsSentThisMonth`, `outstandingAmount`, `overdueCount`, `overdueAmount`, `revenueThisMonth`, `totalClients`

3. **Recent Activity API** -- DONE
   - [x] `src/app/api/dashboard/recent-activity/route.ts` — Merges latest 10 invoices/quotes/shipments, sorts by createdAt DESC, returns top 10

4. **Revenue Chart API** -- DONE
   - [x] `src/app/api/dashboard/revenue-chart/route.ts` — SUM(amountPaid) per month for last 12 months

5. **Shipment Chart API** -- DONE
   - [x] `src/app/api/dashboard/shipment-chart/route.ts` — COUNT shipments per month for last 12 months

6. **Dashboard Server Actions** -- DONE
   - [x] `src/backend/actions/dashboard-actions.ts` — `getDashboardStats()`, `getRecentActivity()`, `getRevenueChart()`, `getShipmentChart()`

7. **Company Settings** -- DONE
   - [x] `src/app/api/settings/route.ts` — `GET` (auto-create default) + `PATCH` (validate + update)
   - [x] `src/backend/actions/settings-actions.ts` — `getSettings()`, `updateSettings(data)`

8. **Auto-Overdue Detection** -- DONE
   - [x] `checkOverdueInvoices()` in `src/backend/actions/invoice-actions.ts`
   - [x] Called inside `getInvoices()` and `getDashboardStats()` so overdue status is always current

9. **Expanded Seed Data** -- DONE
   - [x] `prisma/seed.ts` — 3 users, 15 clients, 30 invoices, 15 quotes, 25 shipments with full status histories
   - [x] Dashboard stats show meaningful, realistic numbers

10. **API Testing**
    - [ ] Test all endpoints manually (needs running PostgreSQL + migration first)

---

### Day 4 — Polish + Deploy

#### Dev A (Frontend)

1. **Merge + Fix**
   - Merge `dev-a/frontend` with `dev-b/backend`, resolve any file conflicts
   - Test every page loads without errors after merge
   - Fix any broken imports or type mismatches

2. **Loading States**
   - Create `loading.tsx` for each dashboard route: `/dashboard/`, `/dashboard/invoices/`, `/dashboard/quotes/`, `/dashboard/shipments/`, `/dashboard/clients/`
   - Each loading file shows skeleton matching the page layout (shimmer cards for dashboard, shimmer table rows for lists)
   - Wrap data-fetching sections in React Suspense boundaries
   - Create `error.tsx` files with "Something went wrong" message + "Try Again" button

3. **Toast Notifications**
   - Add shadcn Toast (sonner) calls after every Server Action:
     - Success: "Invoice created successfully", "Payment recorded", "Shipment status updated", "Client saved", "Settings updated", "Quote converted to invoice"
     - Error: "Failed to create invoice: {error message}"
   - Toast appears bottom-right, auto-dismisses after 4 seconds

4. **Mobile Testing**
   - Open app on actual phone via local network (`http://192.168.x.x:3000`)
   - Test flows: login → create invoice (add 3 items) → download PDF → create shipment → update status → check dashboard
   - Fix any issues: touch targets too small, inputs hidden by keyboard, PDF download not working on Safari

5. **Empty States**
   - For every list page, show when no records exist:
     - Invoices: file icon + "No invoices yet" + "Create your first invoice" button
     - Quotes: clipboard icon + "No quotes yet" + "Create your first quote" button
     - Shipments: truck icon + "No shipments yet" + "Create your first shipment" button
     - Clients: users icon + "No clients yet" + "Add your first client" button
   - Add proper `<title>` tags: "Invoices | Business Dashboard", "Dashboard | Company Name"
   - Add meta descriptions for public pages (SEO)

6. **UI Polish**
   - Consistent spacing: 24px page padding, 16px card padding, 8px between elements
   - Hover effects: table rows highlight on hover, buttons scale slightly, cards show shadow on hover
   - Transitions: sidebar collapse (300ms ease), dialog fade-in (200ms), page transitions
   - Focus indicators: visible focus ring on all interactive elements for keyboard navigation
   - Color consistency: verify all status badges use the same color scheme everywhere

7. **Quick Actions + Command Palette**
   - `src/components/dashboard/quick-actions.tsx` — Grid of 3 large buttons on dashboard home: "New Invoice" (blue), "New Quote" (purple), "New Shipment" (green) — each with icon + label, links to /new page
   - Command palette: shadcn Command component triggered by Ctrl+K (Cmd+K on Mac). Search across: pages (type "invoices" → go to invoices), recent items (type "INV-" → find invoices), actions (type "new invoice" → go to create). Overlay dialog with search input

8. **Final Walkthrough**
   - Together with Dev B, test every flow end-to-end:
     - Register new user → Login → Create 2 clients → Create quote for client 1 → Send quote → Convert to invoice → Record partial payment → Record remaining payment → Verify status changes to PAID → Check dashboard stats
     - Create shipment → Update to PICKED_UP → Update to IN_TRANSIT → Update to DELIVERED → Check timeline shows all 4 statuses
     - Download invoice PDF and quote PDF → verify content is correct
   - Fix any remaining bugs found during walkthrough

#### Dev B (Backend)

1. **Merge + Fix**
   - [ ] Merge `dev-b/backend` with `dev-a/frontend` into `main`
   - [ ] Resolve conflicts (especially in shared files like `package.json`, `tsconfig.json`)
   - [ ] Verify all Server Actions connect properly to the frontend forms

2. **Error Handling**
   - [ ] `src/backend/api-utils.ts` — `apiResponse()`, `apiError()`, `withAuth()`, `withValidation()` wrappers
   - Note: All routes already have try/catch + auth checks + Zod validation + proper status codes

3. **Pagination + Search + Filters**
   - [x] Already built into all list endpoints: page/limit pagination, status/client/date filters, search on clients
   - [ ] Optional: add cursor-based pagination, sortBy param

4. **Performance**
   - [ ] Review Prisma queries for select optimization
   - [x] Database indexes exist for all filtered/sorted columns
   - [ ] Add `Cache-Control` header on dashboard stats

5. **Security Audit**
   - [x] Auth check on every API route and Server Action (`requireSession()`)
   - [x] Input validation via Zod on all write operations
   - [x] No raw SQL — Prisma only
   - [ ] Rate limiting on auth endpoints

6. **End-to-End Testing**
   - [ ] Test complete flows after frontend merge (needs running app)

7. **Production Build**
   - [ ] `npm run build` + `npm start` + verify with seed data

---

## Out of Scope (Post-MVP)
- Email sending
- File uploads (logo, attachments)
- Multi-tenant / advanced roles
- Full Arabic/RTL + i18n
- Real-time notifications
- Payment gateway integration

I love u
