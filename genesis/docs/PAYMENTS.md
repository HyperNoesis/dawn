# Payments (Flutterwave)

Plans are one-off passes (week, month, year). Nothing renews by itself. Nothing is locked while `paywall` is false.

## To open payments
1. Create a Flutterwave business account and finish verification. Enable the currencies you want.
2. Run `supabase/migrations/20261223_payments.sql` in the Supabase SQL editor.
3. `supabase secrets set FLW_SECRET_KEY=... FLW_WEBHOOK_HASH=<long random text> SITE_URL=https://genesis-studio.onrender.com`
4. `supabase functions deploy payments --no-verify-jwt` (from the `genesis` folder)
5. Flutterwave dashboard > Webhooks: URL `https://<project>.supabase.co/functions/v1/payments`, secret hash = FLW_WEBHOOK_HASH.
6. Test with test keys, then switch to live keys and set `paymentsOpen: true` in `js/config.js`.

Never put the secret key in `js/` or commit it.

## Turning the paywall on
Set `paywall: true` in `js/config.js` after a real test payment has worked. Locking is in the browser only (`js/pro-gate.js`).

## Before locking features
When you harden it, read the plan from `public.subscriptions` and enforce server-side for anything that costs you money.
Decide then what "Studio" adds over "Pro" in code.
