/* ==========================================================================
   logins.js - LOGIN ACCOUNTS  (Admin portal, PERMANENT ADMINISTRATOR ONLY)
   --------------------------------------------------------------------------
   Shows every member's and admin's login mobile number and the password that was
   ISSUED to them (default or temporary). The password a person chooses for themselves
   is never stored in readable form - the app (and Supabase) keep only a one-way
   hash - so once a person changes their password it shows as "Set by the user".
   The permanent admin can then RESET it to the default password at any time.

   Table: login_accounts  (see supabase/schema.sql)
   ========================================================================== */
const Login = {};
Login.show = true;

Login.build = (members, admins, accts) => {
  const find = (role, id) => accts.find(a => a.role === role && a.person_id === id) || {};
  const make = (role, p) => {
    const a = find(role, p.id);
    return {
      key: role + ':' + p.id, role, id: p.id, name: p.name, mobile: p.mobile, photo: p.photo_url,
      sub: role === 'admin' ? (p.designation || 'Admin') : (p.member_no || ''),
      active: role === 'admin' ? p.is_active !== false : p.status === 'Active', status: role === 'admin' ? (p.is_active === false ? 'Disabled' : 'Active') : (p.status || 'Active'),
      permanent: !!p.is_permanent, login: DB.name === 'local' ? true : !!p.auth_user_id,
      temp: a.temp_password || null, pstatus: a.password_status || 'unknown', updated: a.updated_at || a.created_at
    };
  };
  return [...admins.map(p => make('admin', p)), ...members.map(p => make('member', p))];
};
Login.state = r => !r.login ? 'nologin' : r.temp ? (r.pstatus === 'default' ? 'default' : 'temporary') : r.pstatus === 'changed' ? 'changed' : 'unknown';
Login.wa = (r, pw) => WA.link(r.mobile, `Dear ${r.name},\nYour login for the ${App.settings.society_name} app:\nMobile number: ${r.mobile}\nPassword: ${pw}\n${localStorage.getItem('ytccms_applink') ? 'Open: ' + localStorage.getItem('ytccms_applink') + '\n' : ''}You will be asked to set a new password after you log in.`);

AdminPortal.render.logins = async el => {
  if (!(App.user && App.user.is_permanent)) { el.innerHTML = '<div class="card p-pink"><h3>Not allowed</h3><p>Only the permanent administrator can open this page.</p></div>'; return; }
  let rows = [], busy = false; const sel = new Set();
  const load = async () => { const [m, a, l] = await Promise.all([DB.list('members'), DB.list('admins'), DB.list('login_accounts')]); rows = Login.build(m, a, l); };
  await load();
  el.innerHTML = `<div class="page-head"><h2>Login Accounts</h2><div class="actions">${DB.name === 'supabase' ? '<button class="btn ghost light" id="link">Link Supabase logins</button>' : ''}<button class="btn ghost light" id="csv">${U.icon('download', 16)} Download list (CSV)</button></div></div>
  <div class="note"><b>Who can see this:</b> only you, the permanent administrator. This list shows each person's <b>login mobile number</b> and the <b>default or temporary password you issued</b>. When a person sets their own password it is stored only in scrambled (hashed) form, so it cannot be shown to anyone - it appears as <b>"Set by the user"</b>. If someone forgets it, press <b>Reset to default</b>. The default password is <code>Ytc@</code> + the last 4 digits of their mobile number, and they must change it at their next login.</div>
  <div id="kp" class="kpis"></div>
  <div class="card p-lav"><div class="toolbar"><input id="q" class="inp grow" placeholder="Search name, mobile, member no..."><select id="fr" class="inp"><option value="">Admins and members</option><option value="admin">Admins only</option><option value="member">Members only</option></select>
   <select id="fs" class="inp"><option value="">Any password status</option><option value="shown">Password visible (not changed yet)</option><option value="changed">Set by the user</option><option value="unknown">Not recorded</option><option value="nologin">No login created</option></select>
   <label class="chk"><input type="checkbox" id="sh" ${Login.show ? 'checked' : ''}> Show passwords</label></div>
   <div class="toolbar"><button class="btn sm" id="all">Tick all shown</button><button class="btn sm" id="none">Clear ticks</button><button class="btn sm primary" id="bulk">Reset ticked to default</button><span id="cnt" class="sumline"></span></div>
   <div id="tbl"></div></div>`;
  const shown = () => {
    const q = el.querySelector('#q').value.toLowerCase(), fr = el.querySelector('#fr').value, fs = el.querySelector('#fs').value;
    return rows.filter(r => (!fr || r.role === fr) && (!q || [r.name, r.mobile, r.sub].join(' ').toLowerCase().includes(q)) &&
      (!fs || (fs === 'shown' ? !!r.temp : Login.state(r) === fs))).sort((a, b) => (a.role === b.role ? (a.sub > b.sub ? 1 : -1) : a.role === 'admin' ? -1 : 1));
  };
  const draw = () => {
    const vis = shown(), c = s => rows.filter(r => Login.state(r) === s).length;
    el.querySelector('#kp').innerHTML = U.kpi('People with a login', rows.filter(r => r.login).length + ' / ' + rows.length, rows.filter(r => !r.login).length + ' without a login yet', 'p-blue') +
      U.kpi('Password visible', c('default') + c('temporary'), 'issued, not changed yet', 'p-yellow') + U.kpi('Set by the user', c('changed'), 'private', 'p-green') + U.kpi('Not recorded', c('unknown'), 'reset to default if needed', 'p-peach');
    el.querySelector('#cnt').textContent = `${sel.size} ticked - ${vis.length} shown`;
    el.querySelector('#tbl').innerHTML = U.table([
      { label: '', render: r => `<input type="checkbox" data-k="${U.esc(r.key)}" ${sel.has(r.key) ? 'checked' : ''} aria-label="Select ${U.esc(r.name)}">` },
      { label: 'Person', render: r => `${U.avatar({ photo_url: r.photo }, 'sm')} <b>${U.esc(r.name)}</b><br><small>${r.role === 'admin' ? 'Admin' : 'Member'} &middot; ${U.esc(r.sub)}${r.permanent ? ' &middot; Permanent' : ''}${r.active ? '' : ' &middot; ' + U.esc(r.status)}</small>` },
      { label: 'Login ID (mobile)', render: r => `<b>${U.esc(r.mobile)}</b>` },
      { label: 'Password', render: r => { const s = Login.state(r); return s === 'nologin' ? '<span class="badge bad">No login created yet</span><br><small>Reset to default to create it</small>' : r.temp ? (Login.show ? `<code class="pw-code">${U.esc(r.temp)}</code>` : '<code>********</code>') + `<br><small>${s === 'default' ? 'Default password' : 'Temporary password'} - not changed yet</small>` : s === 'changed' ? '<span class="badge ok">Set by the user</span><br><small>Private - reset to default if forgotten</small>' : '<span class="badge warn">Not recorded</span><br><small>Reset to default to know it</small>'; } },
      { label: '', cls: 'act', render: r => `<button class="btn sm primary" data-rs="${U.esc(r.key)}">Reset to default</button> <button class="btn sm" data-set="${U.esc(r.key)}">Set password</button>${r.temp ? ` <a class="btn sm wa-btn" target="_blank" rel="noopener" href="${U.esc(Login.wa(r, r.temp))}">WhatsApp</a>` : ''}` }], vis, { empty: 'No one matches.' });
  };
  const find = k => rows.find(r => r.key === k), refresh = async () => { await load(); draw(); };
  const resetOne = async r => { const pw = await DB.auth.resetToDefault(r.role, r.id); return pw; };
  U.delegate(el, 'change', '[data-k]', c => { c.checked ? sel.add(c.dataset.k) : sel.delete(c.dataset.k); el.querySelector('#cnt').textContent = `${sel.size} ticked - ${shown().length} shown`; });
  U.delegate(el, 'click', '[data-rs]', async b => {
    const r = find(b.dataset.rs); if (!r) return;
    if (!await U.confirm(`Reset the password of <b>${U.esc(r.name)}</b> (${U.esc(r.mobile)}) to the default?<br>The new password will be <code>${U.esc(DB.auth.defaultPassword(r.mobile))}</code> and they must change it at their next login.`, { okLabel: 'Reset to default' })) return;
    try { await resetOne(r); U.toast('Password reset to default'); await refresh(); } catch (e) { U.toast(e.message, 'error'); }
  });
  U.delegate(el, 'click', '[data-set]', b => {
    const r = find(b.dataset.set); if (!r) return;
    U.formModal({ title: 'Set password - ' + r.name, size: 'sm', submitLabel: 'Set password', values: { password: '' }, fields: [{ name: 'password', label: 'New temporary password', required: true, minlength: 6, full: true, help: 'At least 6 characters. They must change it at their next login.' }],
      onSubmit: async d => { await DB.auth.setPassword(r.role, r.id, d.password, 'temporary'); U.toast('Password set'); await refresh(); } });
  });
  el.querySelector('#bulk').onclick = async () => {
    const list = [...sel].map(find).filter(Boolean); if (!list.length) return U.toast('Tick at least one person first.', 'error');
    if (!await U.confirm(`Reset <b>${list.length}</b> password(s) to the default (<code>Ytc@</code> + last 4 digits of each mobile)?`, { okLabel: 'Reset ' + list.length })) return;
    if (busy) return; busy = true; let ok = 0, bad = [];
    const m = U.modal({ title: 'Resetting passwords', size: 'sm', body: '<div class="progress"><i id="pb"></i></div><p id="pt" class="sumline"></p><p class="small muted">Please keep this window open.</p>' });
    for (let i = 0; i < list.length; i++) { try { await resetOne(list[i]); ok++; } catch (e) { bad.push(list[i].name + ': ' + e.message); } m.el.querySelector('#pb').style.width = ((i + 1) / list.length * 100) + '%'; m.el.querySelector('#pt').textContent = `${i + 1} / ${list.length}`; }
    m.close(); busy = false; sel.clear(); U.toast(`${ok} password(s) reset` + (bad.length ? `, ${bad.length} failed` : ''), bad.length ? 'error' : 'ok'); if (bad.length) U.alert(bad.map(U.esc).join('<br>')); await refresh();
  };
  ['#q', '#fr', '#fs'].forEach(s => el.querySelector(s).addEventListener('input', draw));
  el.querySelector('#sh').onchange = e => { Login.show = e.target.checked; draw(); };
  el.querySelector('#all').onclick = () => { shown().forEach(r => sel.add(r.key)); draw(); };
  el.querySelector('#none').onclick = () => { sel.clear(); draw(); };
  el.querySelector('#csv').onclick = () => U.download('login_accounts_' + U.today() + '.csv', U.csv(['Role', 'Name', 'Member No / Designation', 'Login Mobile', 'Password', 'Password status'], shown().map(r => [r.role, r.name, r.sub, r.mobile, r.temp || '', ({ default: 'Default (not changed)', temporary: 'Temporary (not changed)', changed: 'Set by the user', unknown: 'Not recorded', nologin: 'No login created' })[Login.state(r)]])), 'text/csv');
  const link = el.querySelector('#link');
  if (link) link.onclick = async () => {
    if (!await U.confirm('Connect every Supabase login to its member / admin record using the mobile number? (Safe to repeat.)', { okLabel: 'Link now' })) return;
    try { const r = await DB.auth.linkAll(); U.toast(`Linked ${r && r.admins || 0} admin(s) and ${r && r.members || 0} member(s)`); await refresh(); } catch (e) { U.toast(e.message, 'error'); }
  };
  draw();
};
