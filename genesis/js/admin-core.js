/* Genesis Admin logic (screen 34): filtering and CSV export, no DOM. G-11 is not specified in v3, so the columns are the ones the
   admin_list_users function returns (name, email, joined, last sign-in, recordings) plus plan and active, with plan defaulting to Free. */
(function (root) {
  'use strict';
  const WEEK = 7 * 864e5;
  const planOf = (u) => (u.plan ? String(u.plan) : 'Free');
  const isActive = (u, now) => !!(u.last_sign_in_at && new Date(u.last_sign_in_at).getTime() > (now || Date.now()) - WEEK);
  /* q: text in name or email; plan: 'all' | plan name; active: 'all' | 'active' | 'inactive' */
  function filterRows(rows, f, now) {
    f = f || {}; const q = (f.q || '').trim().toLowerCase();
    return (rows || []).filter((u) => {
      if (q && !((u.name || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q))) return false;
      if (f.plan && f.plan !== 'all' && planOf(u).toLowerCase() !== String(f.plan).toLowerCase()) return false;
      if (f.active === 'active' && !isActive(u, now)) return false; if (f.active === 'inactive' && isActive(u, now)) return false;
      return true;
    });
  }
  /* A spreadsheet runs cells that start with = + - @ as formulas, so those get a leading apostrophe. */
  const cell = (v) => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const HEAD = ['Name', 'Email', 'Plan', 'Active (7 days)', 'Joined', 'Last sign-in', 'Recordings'];
  function toCsv(rows, now) {
    return [HEAD.join(',')].concat((rows || []).map((u) => [u.name, u.email, planOf(u), isActive(u, now) ? 'yes' : 'no', u.created_at, u.last_sign_in_at, u.recordings].map(cell).join(','))).join('\r\n') + '\r\n';
  }
  root.GenesisAdmin = { filterRows, toCsv, planOf, isActive, HEAD, NOT_AVAILABLE: 'Not available' };
  if (typeof module !== 'undefined') module.exports = root.GenesisAdmin;
})(typeof window !== 'undefined' ? window : globalThis);
