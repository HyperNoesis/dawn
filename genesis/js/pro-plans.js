/* Genesis prices: one-off passes, no auto-renewal. Fixed per currency (set for local buying power, not converted live).
   supabase/functions/payments/index.ts holds the same table and is the one that charges: change both. */
(function (root) {
  'use strict';
  // [week, month, year]
  const PRICES = {
    USD: { pro: [2.99, 7.99, 59.99], studio: [5.99, 14.99, 119] },
    NGN: { pro: [1500, 4900, 39000], studio: [3500, 9900, 79000] },
    GHS: { pro: [15, 49, 399], studio: [35, 99, 799] },
    KES: { pro: [149, 499, 3999], studio: [349, 999, 7999] },
    ZAR: { pro: [29, 79, 599], studio: [59, 149, 1199] },
    GBP: { pro: [2.49, 5.99, 44.99], studio: [4.99, 11.99, 94.99] },
    EUR: { pro: [2.79, 6.99, 52.99], studio: [5.49, 13.99, 109] }
  };
  const PERIODS = ['week', 'month', 'year'];
  const price = (cur, plan, period) => (PRICES[cur] || PRICES.USD)[plan][PERIODS.indexOf(period)];
  root.GenesisPlans = { PRICES, PERIODS, price };
  if (typeof module !== 'undefined') module.exports = root.GenesisPlans;
})(typeof window !== 'undefined' ? window : globalThis);
