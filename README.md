# Computing Association Membership Management System

A modern, responsive web application for managing members of a university
computing association. Administrators record members, the system automatically
generates a **membership card with a QR code** (PNG + PDF) and **emails it** to
the member. Membership fees are collected **manually** — no payment processing.

Built with **Next.js (App Router) · React · TypeScript · Tailwind CSS ·
Supabase · Sharp · pdf-lib · qrcode · Resend · Recharts**.

---

## Quick start

1. **Create a Supabase project** at https://supabase.com (free tier is fine).
2. Open **SQL Editor** in your project and run the contents of
   [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql).
3. Copy `.env.example` to `.env` and fill in your keys (see below).
4. Create a **Resend** account at https://resend.com and generate an API key.
5. `npm install` then `npm run dev`, open http://localhost:3000 and create
   your administrator account on the **setup** screen.

---

## 1. Environment variables

Copy `.env.example` → `.env`:

| Variable | Where to find it |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → **API** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → **API** (anon/public key) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → **API** (service_role — **server-only, never expose**) |
| `RESEND_API_KEY` | Resend → **API Keys** |
| `EMAIL_FROM` | A verified sender, e.g. `"Computing Association <membership@yourdomain.com>"`. For testing you can use `onboarding@resend.dev` |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` locally, or your deployed URL |

> **Never commit `.env`.** It is already in `.gitignore`.

### Supabase Auth settings

In **Authentication → URL Configuration**:

- Add `http://localhost:3000/**` (and your production URL) to **Redirect URLs**.
- The password-reset email should point at `/update-password` — the app passes
  the redirect URL automatically, so the default email template works as-is.
- You can disable **"Allow new users to sign up"** in Authentication →
  Providers → Email. Admin accounts are created through the one-time setup
  flow instead of public signup.

### Testing email locally

Until you verify a domain in Resend, emails can only be sent **to your own
account email** using the `onboarding@resend.dev` sender. Verify a domain
(Resend → Domains) to send to any address.

---

## 2. First run — create the administrator

1. Open the app root — you'll be taken to the **setup** screen.
2. Enter your name, email and a password (min. 8 characters).
3. That's it — this account is your admin login. The setup screen only appears
   while **no administrator exists**, so no one else can register.

Only administrators can log in. There are **no student accounts**.

---

## 3. Daily workflow

1. **Register a member** (Name, Registration Number, Email, Phone).
   - Payment date = today, status = `Active`, membership year = current year.
   - A unique membership ID is allocated automatically: `COMP-2026-0001`,
     `COMP-2026-0002`, … (never duplicated, per year).
   - **Save member** — just stores the record.
   - **Save & email card** — stores the record, generates the card (PNG + PDF),
     and emails both attachments to the member.
2. **Members** — search by name, registration number, membership ID, email or
   phone; view, edit, delete, download the card (PNG/PDF), or resend the email
   at any time.
3. **QR verification** — every card carries a QR code pointing at
   `https://yourdomain.com/verify/COMP-2026-0001`. Scanning it shows a public
   verification page (name, registration number, membership ID, payment date,
   status) — nothing else is exposed.
4. **Analytics** — totals plus charts for new members per month (12 months) and
   daily registrations (30 days).
5. **Settings** — association name, logo, card template (Modern/Classic),
   accent color, membership fee (display only) and email signature.

### Testing before launch

Settings → **Testing** provides a safe sandbox for the email + QR pipeline:

- **Create 3 sample members & email cards** — seeds three test members (using
  your admin email so the cards reach your inbox) and sends their cards.
- **Reset all test data** — deletes every member and restarts membership IDs
  at `COMP-YYYY-0001` (requires typing `DELETE` to confirm).

Membership-ID counters only ever increase (IDs are never reused), so when
testing manually, reset via the panel or with:
`delete from public.members; delete from public.membership_counters;`
After launch, use a **separate Supabase project** (and a staging Vercel
deployment) for testing so production data stays untouched.

---

## 4. Deployment (Vercel)

1. Push the repo to GitHub and import it at https://vercel.com/new.
2. Add all environment variables from `.env` to the project settings.
3. In Supabase, add `https://your-app.vercel.app/**` to the Auth **Redirect URLs**.
4. Set `NEXT_PUBLIC_APP_URL` to your deployed URL so QR codes point at the
   production verification page.
5. Deploy. The server-side card generator (Sharp + pdf-lib) runs on Vercel's
   Node runtime without extra configuration.

---

## 5. Project structure

```
src/
├── proxy.ts                 # Session proxy: protects /dashboard, /members, /analytics, /settings, /api
├── app/
│   ├── (auth)/              # login, forgot-password, update-password, setup
│   ├── (dashboard)/         # dashboard, members (+ new, [id]), analytics, settings
│   ├── verify/[id]/         # public QR verification page
│   ├── api/members/[id]/card/  # PNG/PDF card download endpoint
│   └── page.tsx             # / → /dashboard or /login
├── components/              # UI + feature components (shadcn/ui based)
└── lib/
    ├── supabase/            # browser, server (cookie) and admin (service-role) clients
    ├── cards/               # SVG card templates + Sharp/pdf-lib generation (fonts embedded)
    ├── email/               # HTML template + Resend sender
    ├── membership-id.ts     # COMP-YYYY-NNNN generator
    ├── qr.ts                # QR PNG generation + verify URLs
    ├── validators.ts        # Zod schemas
    └── types.ts
supabase/migrations/001_init.sql  # Tables, RLS policies, RPCs, storage bucket
```

### Database

- `admins` — administrator accounts (linked to Supabase Auth)
- `members` — membership records (unique `membership_id`, `registration_number`)
- `email_history` — every email attempt (sent/failed)
- `settings` — single row: association name, logo, fee, signature, card template, accent color
- `membership_counters` — per-year sequence numbers for membership IDs

All tables have **Row Level Security** enabled. Only authenticated
administrators can read/write; the public verification page goes through a
`security definer` function (`verify_membership`) that returns only the four
whitelisted fields.

### Notes

- QR codes contain **only** the verification URL (no personal data).
- Membership IDs are immutable after creation; the registration number is unique.
- Card generation embeds the Inter font and your logo directly, so cards look
  identical on every platform.

## MUCOSA Dinner 2027

A separate administrator-only **Dinner Tickets** page lives at `/dinner-tickets`. Apply `supabase/migrations/017_dinner_tickets.sql` in a staging project before applying to production. Super administrators may issue/revoke dinner tickets only against an existing official dinner receipt of the exact configured UGX amount. Each ticket has separate random admission credentials per guest and a booking reference for future integration. Active admins can inspect QR codes and confirm identity before check-in; database rules reject revoked, already admitted, unassigned or early passes. The public dinner website is not connected to this database yet; do not use its demo reservations as live bookings. Full-table issuance remains disabled until pricing is approved and its UI is deliberately enabled. No public QR verification or guest PII endpoint is added. The receipt linked to an issued dinner ticket cannot be deleted; revoke/reconciliation must be explicitly designed before a refund workflow is used. Revoked guest references stay reserved until a controlled reissue/transfer workflow exists. Do not use production for testing or reset receipts with issued dinner tickets. The scanner requires internet and staff must compare a trusted university ID or agreed guest reference; QR possession alone does not prove identity. Never store national ID numbers as guest references.


### Live guest booking rollout (018–019)
Migration 018 closes legacy administrative RPC access to anonymous clients and applies active-staff RLS. Migration 019 adds receipt-email verification, time-limited sessions, event-serialized five-minute holds, and atomic seating confirmation. The public API is disabled by default until these Vercel server environment variables are configured:
- `DINNER_PUBLIC_ORIGIN`: exact public dinner site origin (no trailing slash).
- `DINNER_OTP_SECRET`: independently generated random secret of at least 32 characters; never put this in client env or GitHub.
- Existing `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `RESEND_API_KEY`, and verified `EMAIL_FROM`.

Set the dinner site's `VITE_DINNER_API_URL` to this attendance deployment's HTTPS `/api/dinner-public` route only after an approved end-to-end test, including email deliverability. Staff must verify the payer's email on the receipt before ticket issue. Share the booking reference privately; it is not an admission pass. Guests cannot change issued identities. Availability is polled every ten seconds; all booking operations are authoritative in PostgreSQL. Existing demo remains explicitly marked as a preview until live configuration. Full-table pricing remains unconfigured. Test with synthetic data outside production.

### Physical ticket inventory and email delivery (020)
Super administrators can generate capacity-limited batches of unique, nonsequential printed numbers by ticket type. Download CSV for mail merge or an A4 PDF of unused stock. One number represents a purchased order (a couple or full-table order can have multiple individual guest QR passes). Neither a printed number nor a screenshot proves identity, payment or admission. Voiding a batch invalidates only its unused numbers; destroy obsolete physical stock.
During issuance, select or paste the physical number (or leave it blank for a digital-only number) and enter each guest's verified email. The database claims the physical number atomically with the receipt and guest records. On successful issuance, Resend sends a separate virtual admission QR to each guest and a private booking reference to the payer email from the receipt. The system records provider acceptance, not confirmed delivery; retry pending/failed email jobs without reissuing a ticket. The print-stock tab includes a clearly labeled non-admissible test message using the same Resend configuration. Never print QR tokens or booking references on unsold stock. The full-table price remains unconfigured.

### Unified ticket sale (021)
The normal dinner form no longer asks for a receipt or printed number. A super administrator records verified payment (cash, Mobile Money or bank transfer), purchaser details and each named guest. PostgreSQL uses the existing official receipt counter and configured prefix, assigns an unused matching stock number (or generates a new one), creates guest QR passes, and writes the audit trail in one transaction. Noncash transaction references cannot be reused; the form retains an idempotency UUID on a failed request so the same sale can be retried. Existing-receipt linking is preserved as an explicit exception.
The same number appears on both each virtual guest ticket and the physical order stock. Search by ticket number, receipt, transaction reference or guest details; record physical handover once after checking identity. A number does not authorize entry; each guest still needs their individual QR and verified seating. Unallocated physical stock and issued numbered tickets can be downloaded for printing.
The payer receives the official receipt PDF from the existing receipt generator plus the private booking reference. Each guest receives a designed black-and-gold admission ticket PDF and QR PNG; provider acceptance and failed sends are tracked independently from payment and ticket issuance. Public booking remains opt-in pending end-to-end verification.

### Short booking ID (022)
Every order now also has an eight-character, random, unique booking ID (formatted like `AB3D-7K9M`) in addition to its original physical ticket number, full UUID booking reference and individual QR credentials. Existing orders are backfilled without changing their existing credentials. Both booking aliases use the same email OTP challenge, limits and session. The shorter ID is included in guest PDFs and payer emails; administrators can copy it or email it separately to a payer of an already issued ticket, without creating another receipt or ticket.

### Physical pile code (023)
Each printed stock number receives a permanent pile code, for example `AB2-URFS-1`: six random characters, ticket-type suffix S (single), C (couple), V (lecturer/VIP) or T (table), and a sequence beginning at 1 for that ticket type. Stock is sorted/allocated in ascending pile sequence. Voided positions are never reused. The code appears prominently at the top of virtual and physical ticket PDFs, in CSV exports and email. Historical issued/printed numbers are backfilled without changing their earlier UUID, short ID, print number or QR; all three booking aliases share the same OTP verification.
