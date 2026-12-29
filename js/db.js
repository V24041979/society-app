/* ==========================================================================
   db.js  -  DATA LAYER (Browser storage version)
   --------------------------------------------------------------------------
   The whole app talks ONLY to the global `DB` object (chosen in storage.js; this file is the 'local' one).
   Table names and column names are identical to the Supabase schema
   (see supabase/schema.sql), so migrating later means replacing this file
   with js/supabase-adapter.js  - no screen code needs to change.

   Storage: IndexedDB (falls back to localStorage). Data stays inside THIS
   browser on THIS device only.
   ========================================================================== */
const LocalDB = (() => {
  const NS = 'ytccms_v1';
  const TABLES = ['society_settings', 'admins', 'members', 'family_members', 'subscriptions',
    'payments', 'loans', 'loan_repayments', 'fund_entries', 'fund_publications', 'login_accounts', 'announcements', 'meetings', 'meeting_attendance', 'documents', 'messages'];

  const DEFAULT_SETTINGS = {
    id: 'main',
    society_name: 'YESU THIRUHRUDAYA CATHOLIC CHRISTIAN MINORITY SOCIETY',
    reg_no: '1235 of 2023',
    address: 'H.No: 1-9, Bachupally Village, Kandukur Mandal, Rangareddy Dist. PIN 501359',
    phone: '9030268714',
    email: '',
    default_monthly_subscription: 100,
    member_prefix: 'YTCCMS',
    receipt_prefix: 'RCT',
    upi_id: '9030268714@ybl', upi_name: 'YTCCM Society', upi_qr_url: null,
    opening_cash: 0, opening_bank: 0, opening_date: null
  };

  /* Accounts that can never be deleted, deactivated or have their login mobile changed. */
  const PERMANENT_ADMINS = [
    { mobile: '9849532404', name: 'Administrator', designation: 'Admin' }
  ];
  const PERM_MSG = 'This is a permanent administrator account. It cannot be deleted, deactivated or have its mobile number changed.';

  let cache = {};
  let store = null;
  let lock = Promise.resolve();

  /* ---------- persistence back-ends ---------- */
  const IDBStore = {
    db: null,
    async init() {
      this.db = await new Promise((res, rej) => {
        const r = indexedDB.open(NS, 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    },
    load(t) {
      return new Promise((res, rej) => {
        const q = this.db.transaction('kv').objectStore('kv').get(t);
        q.onsuccess = () => res(q.result);
        q.onerror = () => rej(q.error);
      });
    },
    save(t, arr) {
      return new Promise((res, rej) => {
        const tx = this.db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(arr, t);
        tx.oncomplete = () => res();
        tx.onerror = tx.onabort = () => rej(tx.error);
      });
    }
  };
  const LSStore = {
    async init() { localStorage.setItem(NS + '_t', '1'); localStorage.removeItem(NS + '_t'); },
    async load(t) { const v = localStorage.getItem(NS + ':' + t); return v ? JSON.parse(v) : undefined; },
    async save(t, arr) { localStorage.setItem(NS + ':' + t, JSON.stringify(arr)); }
  };

  /* ---------- helpers ---------- */
  const uuid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16);
    });
  const strip = r => { if (!r) return r; const c = { ...r }; delete c.password_hash; return c; };
  const match = (r, f) => !f || Object.keys(f).every(k => r[k] === f[k]);
  const withLock = fn => { const p = lock.then(fn); lock = p.catch(() => { }); return p; };

  async function commit(table, arr) {
    const old = cache[table];
    cache[table] = arr;
    try { await store.save(table, arr); }
    catch (e) { cache[table] = old; console.error(e); throw new Error('Could not save data - browser storage is full or blocked.'); }
  }

  async function hash(pw, salt) {
    const data = new TextEncoder().encode(salt + '|' + pw + '|ytccms');
    if (window.crypto && crypto.subtle) {
      const b = await crypto.subtle.digest('SHA-256', data);
      return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
    }
    let h = 5381; for (const c of data) h = ((h << 5) + h + c) >>> 0;   // weak fallback (non-secure context)
    return 'f' + h.toString(16);
  }

  /** (re)creates the permanent admins if they are missing and marks them permanent. Runs on every start and after a restore. */
  async function ensurePermanentAdmins() {
    let changed = false; const arr = [...cache.admins];
    for (const pa of PERMANENT_ADMINS) {
      const i = arr.findIndex(a => a.mobile === pa.mobile);
      if (i >= 0) {
        if (!arr[i].is_permanent || arr[i].is_active === false) { arr[i] = { ...arr[i], is_permanent: true, is_active: true }; changed = true; }
      } else {
        const id = uuid();
        arr.push({ id, ...pa, email: '', is_active: true, show_in_contacts: true, is_permanent: true, must_change_password: true, password_hash: await hash('Admin@123', id), created_at: new Date().toISOString() });
        changed = true;
      }
    }
    if (changed) await commit('admins', arr);
  }

  /* ---- login_accounts: the temporary / default password that was ISSUED to each person.
     It is cleared as soon as the person sets their own password (their own password is never stored in readable form). ---- */
  const defaultPassword = mobile => 'Ytc@' + String(mobile || '').replace(/\D/g, '').slice(-4);
  const personRow = (role, id) => cache[role === 'admin' ? 'admins' : 'members'].find(r => r.id === id);
  function recordAcct(role, id, patch) {
    return withLock(async () => {
      const person = personRow(role, id); if (!person) return;
      const arr = [...cache.login_accounts], i = arr.findIndex(a => a.role === role && a.person_id === id), now = new Date().toISOString();
      const base = { name: person.name, mobile: person.mobile, login_created: true };
      if (i >= 0) arr[i] = { ...arr[i], ...base, ...patch, updated_at: now };
      else arr.push({ id: uuid(), role, person_id: id, ...base, password_status: 'unknown', temp_password: null, created_at: now, ...patch });
      await commit('login_accounts', arr);
    });
  }
  async function syncAccounts() {
    for (const role of ['admin', 'member']) for (const p of cache[role === 'admin' ? 'admins' : 'members']) {
      if (cache.login_accounts.some(a => a.role === role && a.person_id === p.id)) continue;
      const first = role === 'admin' && p.must_change_password && p.password_hash && p.password_hash === await hash('Admin@123', p.id);
      await recordAcct(role, p.id, first ? { temp_password: 'Admin@123', password_status: 'default' } : { password_status: 'unknown' });
    }
  }

  const SESSION_KEY = NS + '_session';

  /* ---------- public API (keep identical in supabase-adapter.js) ---------- */
  const api = {
    name: 'local',
    uuid,

    async init() {
      try { await IDBStore.init(); store = IDBStore; } catch (e) { await LSStore.init(); store = LSStore; }
      for (const t of TABLES) cache[t] = (await store.load(t)) || [];
      if (!cache.society_settings.length) { cache.society_settings = [{ ...DEFAULT_SETTINGS }]; await store.save('society_settings', cache.society_settings); }
      { // add settings that were introduced in later versions
        const s0 = cache.society_settings[0]; let miss = false;
        for (const k of Object.keys(DEFAULT_SETTINGS)) if (s0[k] === undefined) { s0[k] = DEFAULT_SETTINGS[k]; miss = true; }
        if (miss) await store.save('society_settings', cache.society_settings);
      }
      if (!cache.admins.length) {
        const id = uuid();
        cache.admins = [{
          id, name: 'Society Administrator', designation: 'Secretary', mobile: '9030268714', email: '',
          is_active: true, show_in_contacts: true, must_change_password: true,
          password_hash: await hash('Admin@123', id), created_at: new Date().toISOString()
        }];
        await store.save('admins', cache.admins);
      }
      await ensurePermanentAdmins();
      await syncAccounts();
    },

    async list(table, filter) { return cache[table].filter(r => match(r, filter)).map(strip); },
    async get(table, id) { return strip(cache[table].find(r => r.id === id) || null); },

    insert(table, row) {
      return withLock(async () => {
        const rec = { id: uuid(), created_at: new Date().toISOString(), ...row };
        await commit(table, [...cache[table], rec]);
        return strip(rec);
      });
    },
    update(table, id, patch) {
      return withLock(async () => {
        if (table === 'admins') {
          const cur = cache.admins.find(r => r.id === id);
          if (cur && cur.is_permanent && (patch.is_active === false || patch.is_permanent === false || (patch.mobile && patch.mobile !== cur.mobile))) throw new Error(PERM_MSG);
        }
        let out = null;
        const arr = cache[table].map(r => r.id === id ? (out = { ...r, ...patch, updated_at: new Date().toISOString() }) : r);
        if (!out) throw new Error('Record not found');
        await commit(table, arr);
        return strip(out);
      });
    },
    remove(table, id) {
      return withLock(async () => {
        if (table === 'admins' && cache.admins.some(r => r.id === id && r.is_permanent)) throw new Error(PERM_MSG);
        await commit(table, cache[table].filter(r => r.id !== id));
        if (table === 'admins' || table === 'members') await commit('login_accounts', cache.login_accounts.filter(a => a.person_id !== id));
      });
    },
    removeWhere(table, filter) {
      return withLock(async () => {
        if (table === 'admins' && cache.admins.some(r => r.is_permanent && match(r, filter))) throw new Error(PERM_MSG);
        await commit(table, cache[table].filter(r => !match(r, filter)));
      });
    },

    settings: {
      async get() { return { ...cache.society_settings[0] }; },
      async save(patch) {
        return withLock(async () => {
          const n = { ...cache.society_settings[0], ...patch };
          await commit('society_settings', [n]); return { ...n };
        });
      }
    },

    auth: {
      /** returns user row or throws Error with a friendly message */
      async login(role, mobile, password) {
        const table = role === 'admin' ? 'admins' : 'members';
        const row = cache[table].find(r => r.mobile === mobile);
        if (!row) throw new Error('Mobile number is not registered.');
        if (role === 'member' && row.status !== 'Active') throw new Error('Your membership is ' + (row.status || 'inactive') + '. Please contact the administrator.');
        if (role === 'admin' && row.is_active === false) throw new Error('This admin account is disabled.');
        if (!row.password_hash || row.password_hash !== await hash(password, row.id)) throw new Error('Incorrect password.');
        localStorage.setItem(SESSION_KEY, JSON.stringify({ role, id: row.id }));
        return strip(row);
      },
      /** returns {role,user} or null */
      async restore() {
        try {
          const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); if (!s) return null;
          const row = cache[s.role === 'admin' ? 'admins' : 'members'].find(r => r.id === s.id);
          if (!row) return null;
          if (s.role === 'member' && row.status !== 'Active') return null;
          return { role: s.role, user: strip(row) };
        } catch (e) { return null; }
      },
      async logout() { localStorage.removeItem(SESSION_KEY); },
      /** admin sets/reset a password for a member or admin account */
      async setPassword(role, id, newPassword, kind = 'temporary') {
        const table = role === 'admin' ? 'admins' : 'members';
        await api.update(table, id, { password_hash: await hash(newPassword, id), must_change_password: true });
        await recordAcct(role, id, { temp_password: newPassword, password_status: kind });
      },
      defaultPassword,
      /** permanent admin: set the default password again. Returns the password so it can be told to the person */
      async resetToDefault(role, id) {
        const p = personRow(role, id); if (!p) throw new Error('Person not found.');
        const pw = defaultPassword(p.mobile); await api.auth.setPassword(role, id, pw, 'default'); return pw;
      },
      /** only used with Supabase */
      async linkAll() { return { admins: 0, members: 0 }; },
      /** user changes own password */
      async changePassword(role, id, oldPassword, newPassword) {
        const table = role === 'admin' ? 'admins' : 'members';
        const row = cache[table].find(r => r.id === id);
        if (!row || row.password_hash !== await hash(oldPassword, id)) throw new Error('Current password is incorrect.');
        await api.update(table, id, { password_hash: await hash(newPassword, id), must_change_password: false });
        await recordAcct(role, id, { temp_password: null, password_status: 'changed' });
      },
      /** called after a member/admin row is deleted */
      async deleteLogin() { /* nothing to do for local storage */ }
    },

    /* backup / restore (local adapter only) */
    async exportAll() { const o = { _app: 'ytccms', _version: 1, _exported: new Date().toISOString() }; TABLES.forEach(t => o[t] = cache[t]); return o; },
    async importAll(obj) {
      if (!obj || obj._app !== 'ytccms') throw new Error('This is not a valid society backup file.');
      for (const t of TABLES) if (Array.isArray(obj[t])) await commit(t, obj[t]);
      await ensurePermanentAdmins();
      await syncAccounts();
    },
    async resetAll() {
      for (const t of TABLES) await commit(t, []);
      localStorage.removeItem(SESSION_KEY);
    },
    TABLES, DEFAULT_SETTINGS
  };
  return api;
})();
