// Genesis payments (Flutterwave). The browser never sees the secret key and never sets the price.
// Deploy: supabase functions deploy payments --no-verify-jwt      (see docs/PAYMENTS.md)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const PRICES: Record<string, Record<string, number[]>> = {
  USD: { pro: [2.99, 7.99, 59.99], studio: [5.99, 14.99, 119] },
  NGN: { pro: [1500, 4900, 39000], studio: [3500, 9900, 79000] },
  GHS: { pro: [15, 49, 399], studio: [35, 99, 799] },
  KES: { pro: [149, 499, 3999], studio: [349, 999, 7999] },
  ZAR: { pro: [29, 79, 599], studio: [59, 149, 1199] },
  GBP: { pro: [2.49, 5.99, 44.99], studio: [4.99, 11.99, 94.99] },
  EUR: { pro: [2.79, 6.99, 52.99], studio: [5.49, 13.99, 109] },
};
const PERIODS = ['week', 'month', 'year'];
const env = (k: string) => Deno.env.get(k) ?? '';
const SITE = env('SITE_URL') || 'https://genesis-studio.onrender.com';
const cors = { 'Access-Control-Allow-Origin': SITE, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const flw = async (path: string, init: RequestInit = {}) => {
  const r = await fetch('https://api.flutterwave.com/v3' + path, { ...init, headers: { Authorization: 'Bearer ' + env('FLW_SECRET_KEY'), 'Content-Type': 'application/json' } });
  return await r.json();
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
  const body = await req.json().catch(() => ({}));

  // Grants a plan only after Flutterwave itself confirms the money. The reference carries who bought what.
  const settle = async (txId: unknown, onlyUser?: string) => {
    if (!/^\d+$/.test(String(txId))) return json({ error: 'bad transaction' }, 400);
    const t = (await flw(`/transactions/${txId}/verify`)).data;
    if (!t || t.status !== 'successful') return json({ error: 'not paid' }, 402);
    const [tag, plan, period, user] = String(t.tx_ref).split('_');
    const want = PRICES[t.currency]?.[plan]?.[PERIODS.indexOf(period)];
    if (tag !== 'GEN' || !user || want === undefined || Number(t.amount) < want) return json({ error: 'does not match a plan' }, 400);
    if (onlyUser && user !== onlyUser) return json({ error: 'not your payment' }, 403);
    const { error } = await db.rpc('grant_plan', { p_user: user, p_plan: plan, p_period: period, p_tx: String(t.id), p_currency: t.currency, p_amount: Number(t.amount) });
    return error ? json({ error: 'could not switch the plan on' }, 500) : json({ ok: true, plan });
  };

  // Flutterwave webhook (covers bank transfer and USSD payments that finish after the buyer has left).
  const hash = req.headers.get('verif-hash');
  if (hash !== null) {
    if (!env('FLW_WEBHOOK_HASH') || hash !== env('FLW_WEBHOOK_HASH')) return json({ error: 'forbidden' }, 401);
    return await settle(body?.data?.id);
  }

  const { data: auth } = await db.auth.getUser((req.headers.get('authorization') ?? '').replace(/^Bearer /i, ''));
  const user = auth?.user;
  if (!user?.email) return json({ error: 'sign in first' }, 401);
  if (body.action === 'verify') return await settle(body.transaction_id, user.id);

  const { plan, period, currency } = body;
  const amount = PRICES[currency]?.[plan]?.[PERIODS.indexOf(period)];
  if (amount === undefined) return json({ error: 'unknown plan' }, 400);
  const res = await flw('/payments', {
    method: 'POST',
    body: JSON.stringify({
      tx_ref: `GEN_${plan}_${period}_${user.id}_${crypto.randomUUID().slice(0, 8)}`,
      amount, currency,
      redirect_url: SITE + '/subscription.html',
      customer: { email: user.email },
      customizations: { title: 'Genesis ' + (plan === 'studio' ? 'Studio' : 'Pro'), description: `1 ${period} pass` },
    }),
  });
  return res?.data?.link ? json({ link: res.data.link }) : json({ error: 'checkout unavailable' }, 502);
});
