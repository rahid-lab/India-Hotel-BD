# India Hotel BD

A Bengali-first hotel booking demo built with Next.js 16, TypeScript, Tailwind CSS, Prisma, and Supabase PostgreSQL.

## Run locally

Set `DATABASE_URL` to the Supabase transaction pooler URL (port `6543`, `pgbouncer=true`) and `DIRECT_URL` to the direct PostgreSQL URL (port `5432`) in `.env` and `.env.local`. Replace the placeholders with your Supabase values and URL-encode special characters in the password. Keep `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` set in `.env.local` for customer Auth. Then run:

```powershell
npm install
npm run db:generate
npm run db:push
npx tsx prisma/seed-locations.ts
npm run dev
```

Open `http://localhost:3000`. The location seed populates states and districts in Supabase PostgreSQL; the first hotel request seeds sample hotels and rooms there.

For hotel image uploads, set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, and `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` in `.env.local`, then restart the dev server. Uploads are available to signed-in admins.

## Demo flows

- **Guest login:** sign in or register with Google, Gmail/email and password, or phone OTP. Passport data is not collected or required.
- **Admin:** open `/admin/login`; local demo password is `hoteladmin123`.
- **Booking:** provider hotel prices are snapshots, not reservations. Manual wallet checkout can submit a provider booking request, but the booking stays pending until an admin manually books it with the provider and marks the provider confirmation received.
- **Provider snapshot checkout:** local development can simulate the checkout flow. It does not contact a payment gateway, collect money, or reserve a hotel. For SSLCommerz sandbox testing, configure sandbox store credentials and an exchange-rate API key; successful sandbox payment still does not reserve a provider hotel.
- **Admin tools:** add/edit/delete hotels, manage markup rules, view users, update booking status, and bulk-delete demo, sandbox, failed, or refunded bookings. Paid and payment-pending records are protected from deletion. User accounts can be bulk-deleted only when they have no booking history.

### Manual bKash / Nagad / Rocket payments

This flow is optional and disabled unless `MFS_MANUAL_PAYMENTS_ENABLED=true`, each provider has a valid Bangladesh receiver number, and a working `EXCHANGERATE_API_KEY` is configured. By default, bKash, Nagad, and Rocket share the receiver in `src/lib/payment-config.ts`; provider-specific `MFS_BKASH_RECEIVER_NUMBER`, `MFS_NAGAD_RECEIVER_NUMBER`, and `MFS_ROCKET_RECEIVER_NUMBER` environment values override it. The receiver number is displayed to customers; keep API keys and payment credentials in environment variables. When manual wallet payments are enabled, SSLCommerz sandbox is disabled and is not offered as a fallback. The checkout requests a BDT quote using the configured rate service; it does not guess an exchange rate. Do not ask a customer to transfer money unless the exact BDT total is visible.

Customers send the displayed amount themselves and submit the wallet transaction ID and the phone number they paid from. Submitting these details is not proof of payment: the booking remains pending until an admin checks the wallet statement and verifies it in the admin bookings page. Only verify transactions actually present in the selected wallet. The dashboard checks pending status automatically for up to five minutes; after verification it enables the booking receipt download. Verification also rechecks local room inventory; if inventory is no longer available, the booking is not confirmed and the payment must be resolved/refunded manually.

Manual wallet checkout supports both local custom hotels and provider snapshot booking requests. For provider snapshots, the customer must acknowledge that payment does not reserve the hotel; after wallet verification, an admin places the booking with the provider manually and confirms it in the dashboard only after the provider confirms. If the provider cannot fulfill the request, refund the customer manually before marking the request refunded/cancelled. The app does not connect to hotel reservation APIs or wallet APIs and does not automatically verify transactions.

The Booking enum/field migration is provided at `prisma/manual-payment-schema.sql`. Back up the database, run the script once against staging first, confirm its preflight accepts all existing payment values, then apply it to production during a maintenance window. The script runs transactionally and preserves existing values; do not run `prisma db push` against production as a substitute.

The demo OTP and local admin password are development conveniences only. Production mode does not silently enable demo OTP and requires `ADMIN_PASSWORD`, a 32+ character `SESSION_SECRET`, and a 64-character hexadecimal `ENCRYPTION_KEY` for optional NID encryption.

### Database performance indexes

The Prisma schema declares indexes for user booking history, inventory overlap checks, admin booking order, and room/hotel relations. For an existing PostgreSQL database, back it up and apply `prisma/performance-indexes.sql` to staging first, verify the application, then apply it to production during a low-traffic window. The SQL uses `IF NOT EXISTS` and does not change records. The unique `transactionId` field is already indexed. Hotel substring searches use `contains`, so a regular B-tree index on hotel name would not speed them up.

Database and external-search timings are logged in development. To inspect them in production temporarily, set `DEBUG_PERFORMANCE=true` in the server environment and remove it after diagnosing the issue.

### Vercel deployment

Import the project from your own Git provider in Vercel and add production environment variables through Vercel Project Settings; never upload or commit `.env` files. Set `APP_BASE_URL` to the production site URL and use the Supabase transaction pooler for `DATABASE_URL`. `vercel.json` selects the Dublin function region (`dub1`) to stay close to the Supabase project in `eu-west-1`. Build with `npm run build`; apply database SQL changes separately after staging verification.

### Customer authentication setup

Email/password and Google OAuth use Supabase Auth; phone OTP uses the existing Twilio Verify service. In Supabase **Authentication → Providers**, enable Email and Google. In Google Cloud Console, create a Web OAuth client and add `https://hfhifritzfvwixqmewvc.supabase.co/auth/v1/callback` as an authorized redirect URI. Enter the Google client ID and secret in the Supabase Google provider settings. Set the Supabase Site URL to `http://localhost:3000` and allow `http://localhost:3000/auth/callback` plus the production callback URL in the redirect URL allowlist. Password recovery also returns through `/auth/callback` and then opens `/reset-password`. Configure custom SMTP for reliable password recovery email delivery in production. Do not put the Google client secret in client-visible environment variables.

To bulk-delete a user linked to Supabase Auth, configure `SUPABASE_SERVICE_ROLE_KEY` only in the server environment. The service-role key is never used by browser code; account deletion remains blocked if it is missing.

Login and OTP endpoints use database-backed rate limits. Configure the deployment proxy to set trustworthy `X-Real-IP` or append the real client address to `X-Forwarded-For`; these headers must not be accepted directly from untrusted clients.

## Production integrations

Hotel provider inventory, OTP SMS, and gateway payment processing use clearly labelled demo data/flows until production services are connected. Provider snapshot requests are fulfilled by an admin outside the app; the app marks them confirmed only after the provider confirms. Manual wallet payments are human-verified, and the app does not create external reservations automatically. Supabase PostgreSQL is the application database; never use demo bookings or rates to accept real bookings or payments.
