/* ==========================================================================
   supabase-adapter.js  -  Supabase version of the data layer (same interface as db.js)
   Used automatically when js/config.js has  storage: 'supabase'.
   See SUPABASE_BEGINNER_GUIDE.md. Needs the supabase-js library loaded first (index.html does this).
   ========================================================================== */
const SupabaseDB = () => {
  let sb = null;                                              // created in init()
  const loginEmail = mobile => `${mobile}@${APP_CONFIG.loginDomain}`;
  const tableOfRole = role => role === 'admin' ? 'admins' : 'members';
  const fail = (error) => { if (error) { console.error(error); throw new Error(error.message || 'Database error'); } };
  const uuid = () => crypto.randomUUID();

  /* Photos / documents entered as base64 data-URLs are uploaded to Storage and replaced by a public URL */
  async function dataUrlToStorage(bucket, path, dataUrl) {
    const blob = await (await fetch(dataUrl)).blob();
    const { error } = await sb.storage.from(bucket).upload(path, blob, { upsert: true, contentType: blob.type });
    fail(error);
    return sb.storage.from(bucket).getPublicUrl(path).data.publicUrl + '?v=' + Date.now();
  }
  async function prepare(table, row, id) {
    const r = { ...row };
    if (table === 'members' && (r.photo_url || '').startsWith('data:')) r.photo_url = await dataUrlToStorage('member-photos', `${id}.jpg`, r.photo_url);
    if (table === 'admins' && (r.photo_url || '').startsWith('data:')) r.photo_url = await dataUrlToStorage('member-photos', `admin-${id}.jpg`, r.photo_url);
    if (table === 'documents' && (r.file_url || '').startsWith('data:')) r.file_url = await dataUrlToStorage('society-documents', `${id}-${(r.file_name || 'file').replace(/[^\w.\-]/g, '_')}`, r.file_url);
    delete r.password_hash;
    return r;
  }
  /** turns Supabase's short error text into a message the user can act on */
  function explainAuthError(error, mobile) {
    const raw = String(error.message || error), t = raw.toLowerCase(), email = loginEmail(mobile);
    if (t.includes('invalid login credentials')) return `Mobile number or password is incorrect. (If you just created this login in Supabase, check that the Auth user's email is exactly ${email} and that the password is right. Tap "Login help" below.)`;
    if (t.includes('email not confirmed')) return `The login ${email} exists but is not confirmed. In Supabase open Authentication > Users, click the user and choose "Confirm email" (or recreate it with "Auto Confirm User" ticked).`;
    if (t.includes('provider is disabled') || t.includes('logins are disabled') || t.includes('email_provider_disabled')) return 'Email sign-in is switched off in Supabase. Turn it on: Authentication > Sign In / Providers > Email.';
    if (t.includes('failed to fetch') || t.includes('networkerror') || t.includes('load failed')) return 'Cannot reach Supabase. Check supabaseUrl in js/config.js and your internet connection.';
    if (t.includes('api key') || t.includes('apikey')) return 'The Supabase key in js/config.js is wrong. Copy the anon / publishable key again.';
    if (t.includes('rate limit') || t.includes('too many')) return 'Too many attempts. Please wait a few minutes and try again.';
    return 'Login failed: ' + raw;
  }
  async function callUserFn(body) {
    const { data, error } = await sb.functions.invoke('manage-user', { body });
    if (error) throw new Error(error.message || 'Could not update login');
    if (data && data.error) throw new Error(data.error);
    return data;
  }

  const api = {
    name: 'supabase',
    uuid,
    async init() {
      if (typeof supabase === 'undefined') throw new Error('The Supabase library could not be loaded. Please check the internet connection and reload.');
      if (!APP_CONFIG.supabaseUrl || APP_CONFIG.supabaseUrl.includes('YOUR-PROJECT') || !APP_CONFIG.supabaseKey || APP_CONFIG.supabaseKey.includes('YOUR-ANON')) throw new Error('Supabase is not configured yet. Open js/config.js and paste your Project URL and anon key.');
      sb = supabase.createClient(APP_CONFIG.supabaseUrl, APP_CONFIG.supabaseKey);
    },

    async list(table, filter) {                    // pages through results (Supabase returns max 1000 rows per request)
      const out = []; let from = 0; const size = 1000;
      for (; ;) {
        let q = sb.from(table).select('*').range(from, from + size - 1);
        if (filter) q = q.match(filter);
        const { data, error } = await q; fail(error);
        out.push(...data); if (data.length < size) break; from += size;
      }
      return out;
    },
    async get(table, id) { const { data, error } = await sb.from(table).select('*').eq('id', id).maybeSingle(); fail(error); return data; },
    async insert(table, row) {
      const id = row.id || uuid();
      const { data, error } = await sb.from(table).insert({ ...(await prepare(table, row, id)), id }).select().single(); fail(error); return data;
    },
    async update(table, id, patch) {
      if (table === 'admins') {
        const cur = await api.get('admins', id);
        if (cur && cur.is_permanent && (patch.is_active === false || patch.is_permanent === false || (patch.mobile && patch.mobile !== cur.mobile))) throw new Error('This is a permanent administrator account. It cannot be deactivated or have its mobile number changed.');
      }
      const { data, error } = await sb.from(table).update(await prepare(table, patch, id)).eq('id', id).select().single(); fail(error); return data;
    },
    async remove(table, id) {
      if (table === 'admins') { const a = await api.get('admins', id); if (a && a.is_permanent) throw new Error('This is a permanent administrator account and cannot be deleted.'); }
      // members / admins: also delete their login (Edge Function needs the row, so do it first)
      if (table === 'members' || table === 'admins') { try { await callUserFn({ action: 'delete', role: table === 'admins' ? 'admin' : 'member', id }); } catch (e) { console.warn(e); } }
      const { error } = await sb.from(table).delete().eq('id', id); fail(error);
    },
    async removeWhere(table, filter) { const { error } = await sb.from(table).delete().match(filter); fail(error); },

    settings: {
      async get() { const { data, error } = await sb.from('society_settings').select('*').eq('id', 'main').maybeSingle(); fail(error); return data || {}; },
      async save(patch) {
        patch = { ...patch };
        if ((patch.upi_qr_url || '').startsWith('data:')) patch.upi_qr_url = await dataUrlToStorage('society-documents', 'upi-qr-' + Date.now() + '.png', patch.upi_qr_url);
        const { data, error } = await sb.from('society_settings').update(patch).eq('id', 'main').select().single(); fail(error); return data;
      }
    },

    auth: {
      async login(role, mobile, password) {
        const { data, error } = await sb.auth.signInWithPassword({ email: loginEmail(mobile), password });
        if (error) throw new Error(explainAuthError(error, mobile));
        const { data: row } = await sb.from(tableOfRole(role)).select('*').eq('auth_user_id', data.user.id).maybeSingle();
        if (!row) {
          const other = await sb.from(role === 'admin' ? 'members' : 'admins').select('id').eq('auth_user_id', data.user.id).maybeSingle();
          await sb.auth.signOut();
          if (other.data) throw new Error(role === 'admin' ? 'This number is a member. Please use the "Member Login" tab.' : 'This number is an administrator. Please use the "Admin Login" tab.');
          throw new Error(`The password is correct, but the login ${loginEmail(mobile)} is not linked to a ${role === 'admin' ? 'administrator' : 'member'} record yet. Ask the person who set up Supabase to run the "link logins" SQL (guide: Part E2). Tap "Login help" below for details.`);
        }
        if (role === 'member' && row.status !== 'Active') { await sb.auth.signOut(); throw new Error('Your membership is ' + row.status + '. Please contact the administrator.'); }
        if (role === 'admin' && row.is_active === false) { await sb.auth.signOut(); throw new Error('This admin account is disabled.'); }
        return row;
      },
      /** step-by-step check used by the "Login help" window on the login page */
      async diagnose(role, mobile, password) {
        const out = [], add = (ok, text, hint) => out.push({ ok, text, hint: hint || '' }); const url = String(APP_CONFIG.supabaseUrl || '').replace(/\/+$/, '');
        add(true, 'js/config.js is set to storage "supabase" and has a Project URL and key.');
        let s = null;
        try { const r = await fetch(url + '/auth/v1/settings', { headers: { apikey: APP_CONFIG.supabaseKey } }); if (!r.ok) throw new Error('HTTP ' + r.status); s = await r.json(); add(true, 'Supabase answers at ' + url); }
        catch (e) { add(false, 'Cannot reach Supabase at ' + url + ' (' + e.message + ').', 'Check supabaseUrl and supabaseKey in js/config.js (Supabase > Project Settings > API) and your internet connection.'); return out; }
        add(s.external && s.external.email !== false, s.external && s.external.email === false ? 'Email sign-in is switched OFF in Supabase.' : 'Email sign-in is switched on (the app uses the mobile number as a hidden e-mail).', 'Supabase > Authentication > Sign In / Providers > Email > turn "Enable Email provider" ON.');
        add(!!s.mailer_autoconfirm, s.mailer_autoconfirm ? 'Email confirmation is OFF (good: no e-mail is needed).' : 'Email confirmation is ON in Supabase. A login created WITHOUT "Auto Confirm User" cannot sign in until it is confirmed.', s.mailer_autoconfirm ? '' : 'Easiest fix: Authentication > Sign In / Providers > Email > turn "Confirm email" OFF. Or open each user in Authentication > Users and confirm it.');
        if (!s.disable_signup) add(false, 'Public sign-up is ON. Anyone who knows your link could create a login.', 'Supabase > Authentication > Sign In / Providers > turn OFF "Allow new users to sign up". (Logins you create from the dashboard or from the app still work.)');
        else add(true, 'Public sign-up is OFF (recommended).');
        if (!mobile) return out;
        if (!/^[6-9]\d{9}$/.test(mobile)) { add(false, 'The mobile number must be 10 digits.'); return out; }
        const email = loginEmail(mobile);
        if (!password) { add(true, 'Enter the password above to test the login for ' + email + '.'); return out; }
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) { add(false, 'Sign-in failed for ' + email + ': ' + error.message, explainAuthError(error, mobile)); return out; }
        add(true, 'Supabase accepted the login ' + email + '.');
        const [a, m] = await Promise.all([sb.from('admins').select('id,name,is_active,is_permanent').eq('auth_user_id', data.user.id).maybeSingle(), sb.from('members').select('id,name,status').eq('auth_user_id', data.user.id).maybeSingle()]);
        if (a.data) add(a.data.is_active !== false, 'Linked to administrator "' + a.data.name + '"' + (a.data.is_active === false ? ' (account is disabled)' : '') + '. Use the Admin Login tab.');
        else if (m.data) add(m.data.status === 'Active', 'Linked to member "' + m.data.name + '" (status ' + m.data.status + '). Use the Member Login tab.');
        else add(false, 'The login works, but it is not linked to any administrator or member record.', 'Run the "link logins" SQL in Supabase (SQL Editor): update admins a set auth_user_id = u.id from auth.users u where u.email = a.mobile || \'@' + APP_CONFIG.loginDomain + '\' and a.auth_user_id is null;  (same for members). See guide Part E2.');
        await sb.auth.signOut();
        return out;
      },
      async restore() {
        const { data } = await sb.auth.getSession(); if (!data.session) return null;
        const uid = data.session.user.id;
        let { data: a } = await sb.from('admins').select('*').eq('auth_user_id', uid).maybeSingle();
        if (a && a.is_active !== false) return { role: 'admin', user: a };
        let { data: m } = await sb.from('members').select('*').eq('auth_user_id', uid).maybeSingle();
        if (m && m.status === 'Active') return { role: 'member', user: m };
        return null;
      },
      async logout() { await sb.auth.signOut(); },
      /** admin creates / resets the login of a member or admin (needs the Edge Function 'manage-user') */
      async setPassword(role, id, newPassword, kind = 'temporary') { await callUserFn({ action: 'set-password', role, id, password: newPassword, kind }); },
      defaultPassword: mobile => 'Ytc@' + String(mobile || '').replace(/\D/g, '').slice(-4),
      /** permanent admin only (enforced by the Edge Function): set the default password and return it */
      async resetToDefault(role, id) { const r = await callUserFn({ action: 'reset-default', role, id }); return r.password; },
      /** permanent admin only: link every Supabase login to its member / admin record by mobile number */
      async linkAll() { const { data, error } = await sb.rpc('link_logins'); fail(error); return data; },
      async changePassword(role, id, oldPassword, newPassword) {
        const row = await api.get(tableOfRole(role), id);
        const { error: e1 } = await sb.auth.signInWithPassword({ email: loginEmail(row.mobile), password: oldPassword });
        if (e1) throw new Error('Current password is incorrect.');
        const { error } = await sb.auth.updateUser({ password: newPassword }); fail(error);
        await sb.from(tableOfRole(role)).update({ must_change_password: false }).eq('id', id);
      },
      async deleteLogin() { /* handled inside remove() */ }
    },

    /* Not used with Supabase - use Supabase's own backups (Dashboard > Database > Backups) */
    async exportAll() { throw new Error('Use Supabase backups'); },
    async importAll() { throw new Error('Use Supabase backups'); },
    async resetAll() { throw new Error('Not available'); }
  };
  return api;
};
