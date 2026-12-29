/* ==========================================================================
   app.js - bootstrap, login, portal shell, router
   ========================================================================== */
const portalOf = () => App.role === 'admin' ? AdminPortal : MemberPortal;
let deferredInstall = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; const b = document.getElementById('installBtn'); if (b) b.hidden = false; });

App.renderBrand = () => {
  document.title = App.settings.society_name;
  U.$$('[data-brand]').forEach(n => n.textContent = App.settings[n.dataset.brand] || '');
};
App.refreshChip = () => {
  const c = document.getElementById('userChip'); if (!c || !App.user) return;
  const u = App.user, sub = App.role === 'admin' ? (u.designation || 'Admin') : (u.member_no || 'Member');
  c.title = 'My account - ' + u.name;
  c.innerHTML = `<img class="church-badge" src="assets/church.jpg" alt="Sacred Heart Church"><span class="uc-text"><b>${U.esc(u.name || '')}</b><small>${U.esc(sub)}</small></span>`;
};
/** tabs this person may see (some tabs are for the permanent administrator only) */
const tabsFor = P => P.tabs.filter(t => !t.perm || (App.role === 'admin' && App.user && App.user.is_permanent));
App.rerender = () => route();

async function boot() {
  try {
    await DB.init();
    App.settings = await DB.settings.get();
    const s = await DB.auth.restore();
    if (s) return startPortal(s.role, s.user);
  } catch (e) { console.error(e); document.getElementById('app').innerHTML = `<div class="login-wrap"><div class="login-card"><h2>Unable to start</h2><p>${U.esc(e.message)}</p></div></div>`; return; }
  showLogin();
}

/* ---------------- login ---------------- */
async function showLogin(role = 'member') {
  const s = App.settings;
  let hint = '';
  if (DB.name === 'local') { try { const a = (await DB.list('admins')).filter(x => x.must_change_password && x.is_active !== false); if (a.length) hint = `<div class="hint"><b>First time setup (Admin Login):</b> use mobile ${a.map(x => '<b>' + U.esc(x.mobile) + '</b>').join(' or ')} with password <b>Admin@123</b>. You will be asked to set a new password straight away.</div>`; } catch (e) { } }
  document.getElementById('app').innerHTML = `
  <div class="login-wrap"><div class="login-card">
    <img src="assets/logo.png" class="login-logo" alt="Society logo">
    <h1 data-brand="society_name">${U.esc(s.society_name)}</h1>
    <p class="reg">Registered No: ${U.esc(s.reg_no)}</p>
    <p class="addr">${U.esc(s.address)}<br>Cell: ${U.esc(s.phone)}</p>
    <div class="role-toggle"><button data-role="member" class="${role === 'member' ? 'on' : ''}">Member Login</button><button data-role="admin" class="${role === 'admin' ? 'on' : ''}">Admin Login</button></div>
    <form id="lf" autocomplete="on">
      <div class="fg"><label>Registered Mobile Number</label><input name="mobile" type="tel" inputmode="numeric" maxlength="10" pattern="[6-9][0-9]{9}" title="10-digit mobile number" required autocomplete="username" placeholder="10-digit mobile number"></div>
      <div class="fg"><label>Password</label><div class="pw"><input name="password" type="password" required autocomplete="current-password" placeholder="Password"><button type="button" id="eye" aria-label="Show password">Show</button></div></div>
      <div id="lerr" class="lerr" role="alert"></div>
      <button class="btn primary block" type="submit">${role === 'admin' ? 'Login to Admin Portal' : 'Login to Member Portal'}</button>
    </form>
    ${DB.name === 'supabase' ? '<div class="login-help"><button type="button" id="helpBtn">Login help (check my connection)</button></div>' : ''}
    <p class="small muted center">Forgot your password? Please contact the administrator on <a href="tel:${U.esc(s.phone)}">${U.esc(s.phone)}</a>.</p>
    ${hint}
    <button id="installBtn" class="btn ghost-d block" ${deferredInstall ? '' : 'hidden'}>Install this app on your phone</button>
  </div></div>`;
  document.getElementById('eye').onclick = e => { const i = document.querySelector('#lf [name=password]'); i.type = i.type === 'password' ? 'text' : 'password'; e.target.textContent = i.type === 'password' ? 'Show' : 'Hide'; };
  document.getElementById('installBtn').onclick = async () => { if (deferredInstall) { deferredInstall.prompt(); deferredInstall = null; } };
  const hb = document.getElementById('helpBtn');
  if (hb) hb.onclick = () => {
    const f = document.getElementById('lf'), m = U.modal({ title: 'Login help', size: 'lg', body: `<p class="small">This checks your Supabase connection and explains exactly why a login fails. Enter the mobile number and password you are trying (optional).</p>
      <div class="form-grid"><div class="fg"><label>Mobile number</label><input id="dgM" inputmode="numeric" maxlength="10" value="${U.esc(f.mobile.value)}"></div><div class="fg"><label>Password</label><input id="dgP" type="password" value=""></div></div>
      <p><button class="btn primary" id="dgGo">Run check</button></p><ul class="diag" id="dgOut"></ul>` , footer: '<button class="btn ghost" data-close>Close</button>' });
    m.el.querySelector('#dgGo').onclick = async () => {
      const out = m.el.querySelector('#dgOut'); out.innerHTML = '<li>Checking...</li>';
      try { const r = await DB.auth.diagnose(role, m.el.querySelector('#dgM').value.trim(), m.el.querySelector('#dgP').value); out.innerHTML = r.map(x => `<li><span class="mk ${x.ok ? 'yes' : 'no'}">${x.ok ? '&#10003;' : '&#10005;'}</span><div>${U.esc(x.text)}${x.hint ? `<small>${U.esc(x.hint)}</small>` : ''}</div></li>`).join(''); }
      catch (e) { out.innerHTML = `<li><span class="mk no">&#10005;</span><div>${U.esc(e.message)}</div></li>`; }
    };
  };
  document.getElementById('lf').onsubmit = async e => {
    e.preventDefault(); const f = e.target, err = document.getElementById('lerr'), btn = f.querySelector('button[type=submit]'); err.textContent = ''; btn.disabled = true;
    try { const u = await DB.auth.login(role, f.mobile.value.trim(), f.password.value); location.hash = ''; startPortal(role, u); }
    catch (ex) { err.textContent = ex.message; btn.disabled = false; }
  };
}
// (login role buttons use document-level delegation; make sure it is only bound once)
document.addEventListener('click', e => { const b = e.target.closest('.role-toggle [data-role]'); if (b) showLogin(b.dataset.role); });

/* ---------------- portal shell ---------------- */
function startPortal(role, user) {
  App.role = role; App.user = user;
  const P = portalOf();
  document.getElementById('app').innerHTML = `
  <div class="shell">
    <header class="topbar">
      <div class="tb-left">
        <button class="icon-btn menu-btn" id="menuBtn" aria-label="Menu">${U.icon('menu', 24)}</button>
        <img src="assets/logo.png" class="logo-sm" alt="Society logo">
      </div>
      <div class="brand"><b data-brand="society_name">${U.esc(App.settings.society_name)}</b><small>${P.title}</small></div>
      <div class="tb-right">
        <button class="userchip" id="userChip" title="My account"></button>
        <button class="icon-btn" id="logoutTop" title="Logout" aria-label="Logout">${U.icon('logout', 22)}</button>
      </div>
    </header>
    <div class="body">
      <aside class="sidebar" id="sidebar">
        <nav>${tabsFor(P).map(t => `<a href="#/${t.id}" data-tab="${t.id}">${U.icon(t.icon, 20)}<span>${t.label}</span></a>`).join('')}</nav>
        <div class="side-foot"><button id="pwdBtn" class="btn ghost light block">${U.icon('key', 16)} Change Password</button><button id="logoutBtn" class="btn ghost light block">${U.icon('logout', 16)} Logout</button>
        <p>Regd. No: ${U.esc(App.settings.reg_no)}<br>Cell: ${U.esc(App.settings.phone)}</p></div>
      </aside>
      <div class="scrim" id="scrim"></div>
      <main id="content"></main>
    </div>
  </div>`;
  App.refreshChip();
  const setTb = () => { const t = document.querySelector('.topbar'); if (t) document.documentElement.style.setProperty('--tb-h', t.offsetHeight + 'px'); };
  setTb(); window.addEventListener('resize', setTb); if (document.fonts && document.fonts.ready) document.fonts.ready.then(setTb);
  const side = document.getElementById('sidebar'), toggle = o => { side.classList.toggle('open', o); document.getElementById('scrim').classList.toggle('on', o); };
  document.getElementById('menuBtn').onclick = () => toggle(!side.classList.contains('open'));
  document.getElementById('scrim').onclick = () => toggle(false);
  side.addEventListener('click', e => { if (e.target.closest('a')) toggle(false); });
  const out = async () => { await DB.auth.logout(); App.user = null; App.role = null; location.hash = ''; showLogin(role); };
  document.getElementById('logoutBtn').onclick = out; document.getElementById('logoutTop').onclick = out;
  document.getElementById('pwdBtn').onclick = () => C.changePassword();
  document.getElementById('userChip').onclick = () => { if (App.role === 'member') go('profile'); else C.myAccount(); };
  if (!location.hash.startsWith('#/')) location.hash = '#/' + tabsFor(P)[0].id; else route();
  if (user.must_change_password) setTimeout(() => C.changePassword(true), 500);
}

async function route() {
  if (!App.user) return;
  const P = portalOf(), vis = tabsFor(P), id = location.hash.replace('#/', '') || vis[0].id, tab = vis.find(t => t.id === id) || vis[0];
  U.$$('#sidebar a').forEach(a => a.classList.toggle('active', a.dataset.tab === tab.id));
  const main = document.getElementById('content'); if (!main) return;
  const el = document.createElement('div'); el.className = 'page'; el.innerHTML = '<div class="loading">Loading...</div>';
  main.innerHTML = ''; main.appendChild(el); window.scrollTo(0, 0);
  try { await P.render[tab.id](el); }
  catch (e) { console.error(e); el.innerHTML = `<div class="card p-pink"><h3>Something went wrong</h3><p>${U.esc(e.message)}</p></div>`; }
}
window.addEventListener('hashchange', route);

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
boot();
