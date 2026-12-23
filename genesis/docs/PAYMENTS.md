# Payments (Flutterwave)

Plans are one-off passes (week, month, year). Nothing renews by itself. No feature is locked yet.

## To open payments
1. Create a Flutterwave business account and finish verification. Enable the currencies you want.
2. Run `supabase/migrations/20261223_payments.sql` in the Supabase SQL editor.
3. `supabase secrets set FLW_SECRET_KEY=... FLW_WEBHOOK_HASH=<long random text> SITE_URL=https://genesis-studio.onrender.com`
4. `supabase functions deploy payments --no-verify-jwt` (from the `genesis` folder)
5. Flutterwave dashboard > Webhooks: URL `https://<project>.supabase.co/functions/v1/payments`, secret hash = FLW_WEBHOOK_HASH.
6. Test with test keys, then switch to live keys and set `paymentsOpen: true` in `js/config.js`.

Never put the secret key in `js/` or commit it.

## Before locking features
Locking is not built. When you add it, read the plan from `public.subscriptions` and enforce server-side for anything that costs you money.
Decide then what "Studio" adds over "Pro" in code.
