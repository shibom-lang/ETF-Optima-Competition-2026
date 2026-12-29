# 🐘 Neon Serverless PostgreSQL Integration Guide

## 1. Overview
ETF Optima integrates with **Neon Serverless PostgreSQL** via Vercel Marketplace. Neon provides serverless connection pooling, sub-10ms query latency over HTTP/WebSockets (`@neondatabase/serverless`), branching capabilities, and autoscaling compute.

---

## 2. One-Click Provisioning on Vercel

1. Open your Vercel Dashboard and navigate to the **ETF Optima (`web`)** project.
2. Navigate to the **Storage** tab.
3. Click **Create Database** and select **Neon (Serverless Postgres)**.
4. Select your preferred region (e.g. `ap-southeast-1` or `eu-central-1`) and click **Create**.
5. Vercel automatically binds the following environment variables to all deployment environments (Production, Preview, Development):
   - `DATABASE_URL` (Pooled connection string)
   - `POSTGRES_URL`
   - `POSTGRES_URL_NON_POOLING`
   - `POSTGRES_PRISMA_URL`

---

## 3. Applying the Relational Schema

Copy and paste the contents of [`docs/database/schema.sql`](file:///Users/surajitdas/project%20etf%20analysis/docs/database/schema.sql) directly into the **Neon SQL Editor Console**:

```sql
-- 1. Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Creates auth compatibility, profiles, etf_universe, portfolios, holdings, and backtests
-- See docs/database/schema.sql for the complete DDL definition
```

### Seed Universe Included:
The schema automatically seeds the curated NSE 9-ETF Universe:
- `NIFTYBEES.NS` (Nippon India Nifty 50 BeES - Large Cap)
- `JUNIORBEES.NS` (Nippon India Nifty Next 50 - Large/Mid Cap)
- `MID150BEES.NS` (Nippon India Nifty Midcap 150 - Mid Cap)
- `BANKBEES.NS` (Nippon India Nifty Bank BeES - Banking Sector)
- `GOLDBEES.NS` (Nippon India ETF Gold BeES - Precious Metals)
- `SILVERBEES.NS` (Nippon India ETF Silver BeES - Precious Metals)
- `MON100.NS` (Motilal Oswal Nasdaq 100 ETF - Global Tech)
- `LTGILTBEES.NS` (Nippon India ETF Nifty 8-13 yr G-Sec - Sovereign Debt)
- `LIQUIDBEES.NS` (Nippon India ETF Liquid BeES - Cash Equivalent)

---

## 4. Serverless Edge Architecture (`@neondatabase/serverless`)

Queries execute over stateless HTTP pipelining using the lightweight official Neon client:

```javascript
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL);
const rows = await sql`SELECT * FROM public.etf_universe WHERE is_active = true`;
```

- **Zero Cold Start Penalty**: HTTP transactions avoid TCP handshake roundtrips in serverless Lambdas.
- **Fail-Safe Fallback**: If `DATABASE_URL` is unset, `web/api/portfolios.js` serves in-memory defaults so the UI remains 100% operational.

## Account emails

1. Set the deployment's server-only `NEON_AUTH_BASE_URL` and `DATABASE_URL` for the same Neon branch. Add the app origin to the trusted domains in Neon.
2. In Neon Auth settings enable email signup, email sign-in and **Verify at Sign-up** with **Verification code**. Neon handles verification, resend and password reset codes. If your project uses signup links instead, set `VITE_NEON_VERIFICATION=link` before building. Password recovery still uses codes. See [Neon email OTP](https://neon.com/docs/auth/guides/plugins/email-otp).
3. For a separate welcome email, configure server-only `RESEND_API_KEY` and `WELCOME_FROM` (e.g. `ETF Optima <hello@your-verified-domain.example>`) in Vercel and redeploy. Keep credentials out of the browser and Git. Missing settings disable welcome delivery without affecting Neon emails.
4. The auth proxy uses the verified address returned by Neon during verification, login or session confirmation in the first 24 hours after signup. Retries reuse a [Resend idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys). Late verifications outside this window won't trigger a welcome. Delivery errors leave sign-in available.

After deployment, use a controlled test mailbox to verify signup, resend, code entry, one welcome message, logout, password reset and login with the new password. Confirm a saved portfolio can be reopened. Automated tests mock email delivery.

## Private site activity

Set `ETF_ADMIN_EMAIL` in the production server environment to the owner's verified Neon sign-in address and redeploy. Never use a `VITE_` prefix for this setting. An empty value denies all access. Sign in on the home page, then open `/admin.html`. Only the page shell is public. The server checks the Neon session and verified email before returning any totals. The admin account has read-only access to aggregate statistics.

The application database role needs permission to create `public.etf_activity_daily` on first use and read and update that table. The server counts registrations in `neon_auth."user"` where available. It counts synced profiles separately because these can differ from registrations. No individual email addresses or holdings appear in the report.

Activity starts at deployment. Page events count loads of Home, Dashboard and Compare. Visits approximate distinct tabs per India calendar day and can include bots. Blocking storage or opting out via DNT or GPC suppresses browser events. Sign-ins count successful email session creation or Google callback exchanges with a new cookie. Restoring a session alone does not count as a login. Active accounts are distinct hashed IDs seen on these events. Each write prunes counters older than the 30-day window. Counts are operational estimates, unsuitable for billing or security auditing.
