/**
 * AuthProvider — interface contract, both implementations return Promises
 * so the app works identically whether accounts are local or real:
 *
 *   async signUp(name, email, password, username?) -> { name, username, email, needsConfirmation }
 *   async signIn(email, password) -> { name, username, email }
 *   async signOut() -> void
 *   async getCurrentUser() -> { name, username, email } | null
 *   async isUsernameAvailable(username) -> true | false | null   (null = cannot tell right now; the server has the last word)
 *   async updateProfile(newName) -> void
 *   async updatePassword(newPassword, currentPassword?) -> void
 *   async resetPassword(email) -> void   (sends/handles a reset — see per-provider notes)
 *   async deleteAccount() -> void
 */

class LocalAuthProvider {
  constructor() {
    this.USERS_KEY = 'vs_users';
    this.SESSION_KEY = 'vs_session';
  }

  async _hash(text) {
    const data = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  _getUsers() { return JSON.parse(localStorage.getItem(this.USERS_KEY) || '{}'); }
  _saveUsers(u) { localStorage.setItem(this.USERS_KEY, JSON.stringify(u)); }
  _getSession() { return JSON.parse(localStorage.getItem(this.SESSION_KEY) || 'null'); }

  async signUp(name, email, password, username) {
    email = email.trim().toLowerCase();
    username = username ? String(username).trim().replace(/^@+/, '').toLowerCase() : '';
    if (!name || !email || !password) throw new Error('Name, email, and password are all required.');
    if (password.length < 6) throw new Error('Password must be at least 6 characters.');
    const users = this._getUsers();
    if (users[email]) throw new Error('An account with that email already exists on this device.');
    if (username && Object.keys(users).some(k => (users[k].username || '') === username)) throw new Error('That username is already taken on this device.');
    users[email] = { name, username, passwordHash: await this._hash(password), createdAt: Date.now() };
    this._saveUsers(users);
    localStorage.setItem(this.SESSION_KEY, JSON.stringify({ email }));
    return { name, username, email, needsConfirmation: false };
  }

  async isUsernameAvailable(username) {
    const u = String(username || '').trim().replace(/^@+/, '').toLowerCase();
    const users = this._getUsers();
    return !Object.keys(users).some(k => (users[k].username || '') === u);
  }

  async signIn(email, password) {
    email = email.trim().toLowerCase();
    const users = this._getUsers();
    const user = users[email];
    if (!user || user.passwordHash !== (await this._hash(password))) {
      throw new Error('Incorrect email or password.');
    }
    localStorage.setItem(this.SESSION_KEY, JSON.stringify({ email }));
    return { name: user.name, username: user.username || '', email };
  }

  async getAccessToken() { return null; }

  async signOut() {
    localStorage.removeItem(this.SESSION_KEY);
  }

  async getCurrentUser() {
    const session = this._getSession();
    if (!session) return null;
    const users = this._getUsers();
    const user = users[session.email];
    if (!user) return null;
    return { name: user.name, username: user.username || '', email: session.email };
  }

  async updateProfile(newName) {
    const session = this._getSession();
    if (!session) return;
    const users = this._getUsers();
    if (users[session.email]) {
      users[session.email].name = newName;
      this._saveUsers(users);
    }
  }

  async updatePassword(newPassword, currentPassword) {
    const session = this._getSession();
    if (!session) throw new Error('You must be signed in.');
    if (!newPassword || newPassword.length < 6) throw new Error('New password must be at least 6 characters.');
    const users = this._getUsers();
    const user = users[session.email];
    if (!user) throw new Error('Account not found on this device.');
    if (user.passwordHash !== (await this._hash(currentPassword || ''))) {
      throw new Error('Current password is incorrect.');
    }
    user.passwordHash = await this._hash(newPassword);
    this._saveUsers(users);
  }

  async resetPassword() {
    // No email infrastructure for a device-local account — there's nothing
    // to send a reset link to. Honest about the limitation rather than
    // pretending to send an email that never arrives.
    throw new Error('Password reset by email needs a cloud account. Accounts on this device cannot be reset that way. Sign in with your existing password, or continue as a guest.');
  }

  async deleteAccount() {
    const session = this._getSession();
    if (!session) return;
    const users = this._getUsers();
    delete users[session.email];
    this._saveUsers(users);
    localStorage.removeItem(this.SESSION_KEY);
  }
}

/**
 * Real, cross-device accounts via Supabase Auth. Requires the Supabase JS
 * CDN script and a filled-in js/config.js (see docs/DEPLOY.md).
 */
/* Bot-check token from the sign-in page (js/human.js). Other pages have none. */
const captcha = () => (window.__gsCaptcha ? window.__gsCaptcha() : Promise.resolve(undefined));

/* Where an email link should land: auth.html carrying the page the person was heading to (js/return-to.js, auth.html only). */
const emailReturn = () => (window.VS && window.VS.returnTo ? window.VS.returnTo.emailRedirect(window.location) : '');

class SupabaseAuthProvider {
  constructor(url, anonKey) {
    if (typeof window.supabase === 'undefined') {
      throw new Error('Supabase JS client not loaded — check the script tag in <head>.');
    }
    this.client = window.__gsSb || (window.__gsSb = window.supabase.createClient(url, anonKey));   // ONE client per page: two clients refresh the same session token and race, which signs people out
    this.url = url; this.anonKey = anonKey;
  }

  // Which sign-in methods the project has switched on (Google, email). null = cannot tell, so the page shows only password sign-in.
  async getAuthSettings() {
    try {
      const r = await fetch(this.url.replace(/\/$/, '') + '/auth/v1/settings', { headers: { apikey: this.anonKey } });
      if (!r.ok) return null;
      const j = await r.json();
      return { google: !!(j.external && j.external.google), email: !!(j.external && j.external.email) };
    } catch (e) { return null; }
  }

  async signInWithGoogle() {
    const { error } = await this.client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + window.location.pathname } });
    if (error) throw new Error(error.message);
  }

  // Passwordless: emails a one-time sign-in link. Only for people who already have an account.
  async sendMagicLink(email) {
    const { error } = await this.client.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: emailReturn() || window.location.origin + window.location.pathname, captchaToken: await captcha() } });
    if (error) throw new Error(error.message);
  }

  async signUp(name, email, password, username) {
    username = username ? String(username).trim().replace(/^@+/, '').toLowerCase() : '';
    const meta = username ? { name, username } : { name };
    const options = { data: meta, captchaToken: await captcha() };
    const back = emailReturn();
    if (back) options.emailRedirectTo = back;   // the confirmation email returns to the invite, not just to the front page
    const { data, error } = await this.client.auth.signUp({ email, password, options });
    if (error) throw new Error(error.message);
    // If email confirmation is required (project default), there's no
    // session yet — auth.uid() is unresolved for RLS, so the profile row
    // can't be written now. signIn() below upserts it once they're actually
    // authenticated, so this never gets permanently skipped.
    // (The database trigger also creates the row, with the username from the metadata above, once supabase/migrations/20261206_username.sql is applied.)
    if (data.session && data.user) {
      const r = await this.client.from('profiles').upsert({ id: data.user.id, name, email });
      // Username is written on its own, best effort: if the column is not there yet, or someone took the name a second ago, the account
      // (and the name and email above) must still be saved. The username stays in the account metadata either way.
      if (username && !(r && r.error)) {
        try { await this.client.from('profiles').update({ username }).eq('id', data.user.id); } catch (e) { /* keep going */ }
      }
    }
    return { name, username, email, needsConfirmation: !data.session };
  }

  // true = free, false = taken or not allowed, null = cannot tell (function not installed yet, offline): the form then lets the server decide.
  async isUsernameAvailable(username) {
    try {
      const { data, error } = await this.client.rpc('is_username_available', { candidate: String(username || '').trim().replace(/^@+/, '').toLowerCase() });
      if (error || typeof data !== 'boolean') return null;
      return data;
    } catch (e) { return null; }
  }

  async signIn(email, password) {
    const { data, error } = await this.client.auth.signInWithPassword({ email, password, options: { captchaToken: await captcha() } });
    if (error) throw new Error(error.message);
    // Ensure a profiles row exists even if signUp couldn't write one
    // earlier (email-confirmation-pending case above).
    const name = data.user.user_metadata?.name || email;
    try { await this.client.from('profiles').upsert({ id: data.user.id, name, email: data.user.email }).select().maybeSingle(); } catch (e) { /* the profile row is best effort: never block sign-in */ }
    return { name, username: data.user.user_metadata?.username || '', email };
  }

  async getAccessToken() {
    const { data, error } = await this.client.auth.getSession();
    if (error) throw new Error(error.message);
    return data && data.session ? data.session.access_token : null;
  }

  async signOut() {
    await this.client.auth.signOut();
  }

  async getCurrentUser() {
    const { data: { session } } = await this.client.auth.getSession();
    if (!session) return null;
    return { name: session.user.user_metadata?.name || session.user.email, username: session.user.user_metadata?.username || '', email: session.user.email };
  }

  async updateProfile(newName) {
    await this.client.auth.updateUser({ data: { name: newName } });
    const { data: { session } } = await this.client.auth.getSession();
    if (session) await this.client.from('profiles').update({ name: newName }).eq('id', session.user.id);
  }

  async updatePassword(newPassword) {
    if (!newPassword || newPassword.length < 6) throw new Error('New password must be at least 6 characters.');
    const { error } = await this.client.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
  }

  async resetPassword(email) {
    const { error } = await this.client.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}${window.location.pathname.replace(/[^/]*$/, '')}reset-password.html`,
      captchaToken: await captcha(),
    });
    if (error) throw new Error(error.message);
  }

  async deleteAccount() {
    // Storage objects are external blobs and do not cascade with auth.users.
    // Enumerate only this authenticated user's own prefix, remove via the
    // Supabase Storage API, then delete the metadata/account through the
    // SECURITY DEFINER function. Never delete storage.objects rows with SQL.
    const { data: sessionData, error: sessionError } = await this.client.auth.getSession();
    if (sessionError) throw new Error('Could not verify your account session: ' + sessionError.message);
    const userId = sessionData && sessionData.session && sessionData.session.user && sessionData.session.user.id;
    if (!userId) throw new Error('You must be signed in to delete your account.');

    const MAX_OBJECTS = 10000;
    const PAGE_SIZE = 500;
    const CHUNK_SIZE = 100;
    for (const bucket of ['recordings', 'environments', 'editor-media']) {
      const paths = [];
      const collect = async (prefix, depth) => {
        if (depth > 5) throw new Error('Storage folder nesting exceeded the safe account-cleanup limit.');
        let offset = 0;
        for (;;) {
          const { data, error } = await this.client.storage.from(bucket).list(prefix, {
            limit: PAGE_SIZE, offset, sortBy: { column: 'name', order: 'asc' }
          });
          if (error) throw new Error('Could not inspect your ' + bucket + ' files: ' + error.message);
          const items = data || [];
          for (const item of items) {
            if (!item || !item.name || item.name === '.' || item.name === '..') continue;
            const path = prefix + '/' + item.name;
            if (item.id || item.metadata) {
              paths.push(path);
              if (paths.length > MAX_OBJECTS) {
                throw new Error('This account has more than 10,000 stored objects. Contact support for assisted deletion; your account has not been deleted.');
              }
            } else {
              await collect(path, depth + 1);
            }
          }
          if (items.length < PAGE_SIZE) break;
          offset += items.length;
        }
      };
      await collect(userId, 0);
      for (let i = 0; i < paths.length; i += CHUNK_SIZE) {
        const { error } = await this.client.storage.from(bucket).remove(paths.slice(i, i + CHUNK_SIZE));
        if (error) throw new Error('Could not safely remove your ' + bucket + ' files: ' + error.message + '. Your account has not been deleted.');
      }
    }

    const { error } = await this.client.rpc('delete_own_account');
    if (error) throw new Error('Storage was cleaned, but account deletion failed: ' + error.message);
    await this.client.auth.signOut();
  }
}

window.VS = window.VS || {};
window.VS.LocalAuthProvider = LocalAuthProvider;
window.VS.SupabaseAuthProvider = SupabaseAuthProvider;
