/**
 * Picks the real auth backend based on js/config.js. This is the only file
 * that decides local-vs-cloud — every page just calls window.VS.auth.*
 * the same way regardless of which one is active.
 */
(function () {
  const cfg = window.VS && window.VS.config;
  const useSupabase = cfg && cfg.supabaseUrl && cfg.supabaseAnonKey;

  const provider = useSupabase
    ? new window.VS.SupabaseAuthProvider(cfg.supabaseUrl, cfg.supabaseAnonKey)
    : new window.VS.LocalAuthProvider();

  // There is no guest mode: every app page needs an account (js/guard.js).
  async function getCurrentUser() {
    const u = await provider.getCurrentUser();
    if (u) return u;
    return null;
  }
  // true = the server accepts this sign-in, false = it rejects it, null = cannot tell (offline).
  async function verify() {
    if (!useSupabase) return !!(await provider.getCurrentUser());
    try {
      const { error } = await provider.client.auth.getUser();
      if (!error) return true;
      return error.name === 'AuthSessionMissingError' || (error.status >= 400 && error.status < 500 && error.status !== 429) ? false : null;
    } catch (e) { return null; }
  }
  async function requireAuth(redirectTo = 'auth.html') {
    const user = await getCurrentUser();
    if (!user) {
      // Remember where the person was going so sign-in can bring them back (auth.html checks an allow-list).
      const here = (location.pathname.split('/').pop() || '') + (location.search || '');
      window.location.href = redirectTo + (/^[A-Za-z0-9_-]+\.html(\?[A-Za-z0-9_=&.%-]{0,120})?$/.test(here) ? '?next=' + encodeURIComponent(here) : '');
      return null;
    }
    return user;
  }

  window.VS = window.VS || {};
  window.VS.auth = {
    signUp: async (...a) => { const r = await provider.signUp(...a); return r; },
    signIn: async (...a) => { const r = await provider.signIn(...a); return r; },
    signOut: async (...a) => { return provider.signOut(...a); },
    getCurrentUser,
    isUsernameAvailable: (...a) => typeof provider.isUsernameAvailable === 'function' ? provider.isUsernameAvailable(...a) : Promise.resolve(null),
    getAccessToken: () => typeof provider.getAccessToken === 'function' ? provider.getAccessToken() : Promise.resolve(null),
    getAuthSettings: () => typeof provider.getAuthSettings === 'function' ? provider.getAuthSettings() : Promise.resolve(null),
    signInWithGoogle: () => provider.signInWithGoogle(),
    sendMagicLink: (...a) => provider.sendMagicLink(...a),
    verify,
    isGuest: () => false,
    updateProfile: (...a) => provider.updateProfile(...a),
    updatePassword: (...a) => provider.updatePassword(...a),
    resetPassword: (...a) => provider.resetPassword(...a),
    deleteAccount: (...a) => provider.deleteAccount(...a),
    requireAuth,
    mode: useSupabase ? 'supabase' : 'local'
  };
})();
