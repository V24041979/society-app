/* ==========================================================================
   whatsapp.js - SEND WHATSAPP MESSAGES TO ONE, SELECTED OR ALL MEMBERS
   --------------------------------------------------------------------------
   Uses WhatsApp's wa.me links: the message opens ready-typed in WhatsApp and the
   admin taps Send. (WhatsApp does not let any website send messages on its own;
   fully automatic bulk sending needs the paid WhatsApp Business API.)
   ========================================================================== */
const WA = {};
WA.st = { sel: new Set(), filter: 'all', q: '', tpl: 'custom', text: '', blocks: new Set(), link: '', queue: null };

WA.TEMPLATES = [
  { id: 'custom', label: 'Write my own message', filter: '', blocks: [], text: '' },
  { id: 'dues', label: 'Subscription dues reminder', filter: 'dues', blocks: ['dues', 'upi'], text: 'Dear {name},\nGreetings from {society}.\nThis is a gentle reminder that your society subscription is pending. Kindly pay at the earliest.' },
  { id: 'loan', label: 'Loan repayment reminder', filter: 'loans', blocks: ['loans', 'upi'], text: 'Dear {name},\nGreetings from {society}.\nThis is a reminder about your loan from the society. Kindly repay the amount by the due date.' },
  { id: 'thanks', label: 'Payment received - thank you', filter: '', blocks: ['last'], text: 'Dear {name},\nWe have received your payment. Thank you for your support to {society}. God bless you.' },
  { id: 'meeting', label: 'Meeting notice', filter: 'all', blocks: ['contact'], text: 'Dear {name},\nA meeting of {society} will be held on ____ (date) at ____ (time), at ____ (venue).\nAgenda: ____\nYour presence is requested.' },
  { id: 'announce', label: 'General announcement', filter: 'all', blocks: ['contact'], text: 'Dear {name},\nAnnouncement from {society}:\n\n____' },
  { id: 'birthday', label: 'Birthday wishes', filter: 'birthday', blocks: [], text: 'Dear {name},\nWishing you a very happy birthday! May God bless you with joy, good health and peace.\n- {society}' },
  { id: 'login', label: 'App link and login details', filter: 'all', blocks: ['app', 'member'], text: 'Dear {name},\nYou can now see your subscription status, payments, loans and society notices in the {society} app.' }
];
WA.BLOCKS = [
  { k: 'dues', label: 'Pending subscription dues' }, { k: 'loans', label: 'Loan details and interest as on today' },
  { k: 'upi', label: 'UPI payment details' }, { k: 'last', label: 'Last payment received' },
  { k: 'member', label: 'Membership number and login mobile' }, { k: 'app', label: 'App link' }, { k: 'contact', label: 'Society contact (signature)' }
];
WA.FILTERS = [
  { v: 'all', l: 'All active members' }, { v: 'dues', l: 'With pending subscription dues' }, { v: 'overdue', l: 'With overdue subscription' },
  { v: 'loans', l: 'With a running loan' }, { v: 'loanover', l: 'With an overdue loan' }, { v: 'birthday', l: 'Birthday this month' },
  { v: 'inactive', l: 'Inactive / suspended members' }, { v: 'everyone', l: 'Everyone (all statuses)' }, { v: 'selected', l: 'Only the members I have ticked' }
];

/* ---------- data ---------- */
WA.data = async () => {
  const [members, subs, pays, loans, reps] = await Promise.all(['members', 'subscriptions', 'payments', 'loans', 'loan_repayments'].map(t => DB.list(t)));
  const es = C.enrichSubs(subs, pays), info = {};
  members.forEach(m => { info[m.id] = { dues: [], duesTotal: 0, overdue: false, loans: [], loanTotal: 0, loanOver: false, last: null }; });
  es.filter(s => s.balance > 0 && info[s.member_id]).forEach(s => { const i = info[s.member_id]; i.dues.push(s); i.duesTotal += s.balance; if (s.status === 'Overdue') i.overdue = true; });
  Object.values(info).forEach(i => i.dues.sort((a, b) => a.period > b.period ? 1 : -1));
  loans.forEach(l => { const i = info[l.member_id]; if (!i) return; const c = Loan.calc(l, reps.filter(r => r.loan_id === l.id)); if (c.status === 'Repaid') return; i.loans.push({ l, c }); i.loanTotal += c.total_due; if (c.status === 'Overdue') i.loanOver = true; });
  pays.forEach(p => { const i = info[p.member_id]; if (i && (!i.last || p.payment_date > i.last.payment_date)) i.last = p; });
  return { members, info };
};

/* ---------- message building ---------- */
WA.vars = (m, d) => {
  const i = d.info[m.id], s = App.settings;
  return { name: m.name, first_name: String(m.name || '').split(' ')[0], member_no: m.member_no, mobile: m.mobile, society: s.society_name, phone: s.phone,
    upi: C.upi().id, link: WA.st.link || '', dues_total: U.money(i.duesTotal), loan_total: U.money(i.loanTotal), date: U.fmtDate(U.today()) };
};
WA.blockText = (k, m, d) => {
  const i = d.info[m.id], s = App.settings;
  if (k === 'dues') return i.duesTotal > 0 ? `*Pending subscription dues*\n${i.dues.map(x => `- ${C.periodLabel(x.period)}${x.status === 'Overdue' ? ' (overdue)' : ''}: ${U.money(x.balance)}`).join('\n')}\n*Total: ${U.money(i.duesTotal)}*` : '';
  if (k === 'loans') return i.loans.length ? i.loans.map(({ l, c }) => `*Loan ${l.loan_no}*\nAmount taken: ${U.money(l.principal)} on ${U.fmtDate(l.loan_date)}\nInterest rate: ${Loan.rateText(l)}\nPrincipal outstanding: ${U.money(c.principal_out)}\nInterest as on ${U.fmtDate(c.asOf)}: ${U.money(c.interest_unpaid)}\n*Total payable: ${U.money(c.total_due)}*\nDue date: ${U.fmtDate(l.due_date)}${c.status === 'Overdue' ? ' (overdue)' : ''}`).join('\n\n') : '';
  if (k === 'upi') return `*Pay by UPI:* ${C.upi().id}\n(Payee: ${C.upi().name}). After paying, please share the UPI reference number with the administrator.`;
  if (k === 'last') return i.last ? `Last payment received: ${U.money(i.last.amount)} on ${U.fmtDate(i.last.payment_date)} (Receipt ${i.last.receipt_no})` : '';
  if (k === 'member') return `Membership No: ${m.member_no}\nLogin mobile number: ${m.mobile}`;
  if (k === 'app') return WA.st.link ? `Society app: ${WA.st.link}` : '';
  if (k === 'contact') return `${s.society_name}\nCell: ${s.phone}`;
  return '';
};
WA.compose = (m, d, text, blocks) => {
  const v = WA.vars(m, d), body = String(text || '').replace(/\{(\w+)\}/g, (all, k) => (v[k] !== undefined ? v[k] : all));
  const extra = WA.BLOCKS.map(b => b.k).filter(k => blocks.has(k)).map(k => WA.blockText(k, m, d)).filter(Boolean);
  return [body.trim(), ...extra].filter(Boolean).join('\n\n');
};
WA.number = mobile => '91' + String(mobile).replace(/\D/g, '').slice(-10);
WA.link = (mobile, text) => 'https://wa.me/' + WA.number(mobile) + '?text=' + encodeURIComponent(text);

/* ---------- recipient filter ---------- */
WA.matches = (m, d, f, sel) => {
  const i = d.info[m.id];
  switch (f) {
    case 'all': return m.status === 'Active';
    case 'dues': return m.status === 'Active' && i.duesTotal > 0;
    case 'overdue': return m.status === 'Active' && i.overdue;
    case 'loans': return i.loans.length > 0;
    case 'loanover': return i.loanOver;
    case 'birthday': return m.status === 'Active' && m.dob && m.dob.slice(5, 7) === U.today().slice(5, 7);
    case 'inactive': return m.status !== 'Active';
    case 'selected': return sel.has(m.id);
    default: return true;
  }
};

/* shortcut used by buttons in other tabs */
WA.goto = (ids, template) => { App.waPre = { ids, template }; location.hash = '#/whatsapp'; };

/* ======================= ADMIN TAB ======================= */
AdminPortal.render.whatsapp = async el => {
  const d = await WA.data(), st = WA.st;
  if (!st.link) st.link = localStorage.getItem('ytccms_applink') || (/^https?:/.test(location.href) ? location.href.split('#')[0].replace(/index\.html$/, '') : '');
  const applyTemplate = id => { const t = WA.TEMPLATES.find(x => x.id === id) || WA.TEMPLATES[0]; st.tpl = t.id; st.text = t.text; st.blocks = new Set(t.blocks); };
  if (App.waPre) { const p = App.waPre; App.waPre = null; st.sel = new Set(p.ids || []); st.q = ''; st.filter = 'selected'; st.queue = null; if (p.template) { applyTemplate(p.template); } else if (!st.text) applyTemplate('custom'); }
  else if (!st.text && st.tpl === 'custom') applyTemplate('custom');

  el.innerHTML = `<div class="page-head"><h2>WhatsApp Messages</h2></div>
  <div class="card p-blue"><h3 class="card-title">${U.icon('users', 18)} 1. Choose who to send to</h3>
    <div class="toolbar"><div class="fg"><label>Show members</label><select id="wf" class="inp">${WA.FILTERS.map(f => `<option value="${f.v}"${f.v === st.filter ? ' selected' : ''}>${f.l}</option>`).join('')}</select></div>
      <input id="wq" class="inp grow" placeholder="Search name, mobile, member no..." value="${U.esc(st.q)}">
      <button class="btn sm" id="wAll">Tick all shown</button><button class="btn sm" id="wNone">Clear ticks</button></div>
    <p class="sumline" id="wCount"></p><div class="imp-scroll" id="wTbl"></div></div>
  <div class="card p-peach"><h3 class="card-title">${U.icon('chat', 18)} 2. Write the message</h3>
    <div class="form-grid">
      <div class="fg"><label>Start from a ready message</label><select id="wt">${WA.TEMPLATES.map(t => `<option value="${t.id}"${t.id === st.tpl ? ' selected' : ''}>${t.label}</option>`).join('')}</select></div>
      <div class="fg"><label>Copy an existing announcement</label><select id="wann"><option value="">-- Select --</option></select></div>
      <div class="fg full"><label>Message</label><textarea id="wtext" rows="7" placeholder="Type your message...">${U.esc(st.text)}</textarea>
        <small>You can use: {name} {first_name} {member_no} {mobile} {society} {phone} {upi} {link} {dues_total} {loan_total} {date}. Each member gets their own name and figures.</small></div>
      <div class="fg full"><label>Add these details from each member's own record</label><div class="chips" id="wb">${WA.BLOCKS.map(b => `<label><input type="checkbox" value="${b.k}"${st.blocks.has(b.k) ? ' checked' : ''}> ${b.label}</label>`).join('')}</div>
        <small>A detail is left out for a member who has nothing to show (for example, no dues or no loan).</small></div>
      <div class="fg full"><label>App link (used for {link} and "App link")</label><input id="wlink" placeholder="https://yourname.github.io/society-app/" value="${U.esc(st.link)}"></div>
      <div class="fg full"><label>Preview for</label><select id="wprev"></select><div class="wa-bubble" id="wbub" style="margin-top:8px"></div></div>
    </div></div>
  <div class="card p-green"><h3 class="card-title">${U.icon('phone', 18)} 3. Send</h3>
    <p class="small">WhatsApp opens with the message already typed for each member. You only press <b>Send</b> in WhatsApp. For several members, tap <b>Open next</b> again and again, or use the <b>Send</b> button on each row.</p>
    <div class="row-btns"><button class="btn primary wa-btn" id="wPrep">Prepare messages</button><button class="btn" id="wCsv">Download numbers (CSV)</button></div>
    <div id="wQ"></div></div>`;

  const byNo = () => C.sortBy(d.members, 'member_no');
  const shown = () => { const q = st.q.toLowerCase(); return byNo().filter(m => WA.matches(m, d, st.filter, st.sel) && (!q || [m.name, m.mobile, m.member_no].join(' ').toLowerCase().includes(q))); };
  const selected = () => byNo().filter(m => st.sel.has(m.id));
  const drawTable = () => {
    const rows = shown();
    el.querySelector('#wTbl').innerHTML = U.table([
      { label: '', render: r => `<input type="checkbox" data-id="${r.id}" ${st.sel.has(r.id) ? 'checked' : ''} aria-label="Select ${U.esc(r.name)}">` },
      { label: 'Member', render: r => `<b>${U.esc(r.name)}</b><br><small>${U.esc(r.member_no)}</small>` }, { label: 'Mobile', key: 'mobile' },
      { label: 'Sub. dues', render: r => d.info[r.id].duesTotal ? `<b class="neg">${U.money(d.info[r.id].duesTotal)}</b>` : '-' },
      { label: 'Loan payable', render: r => d.info[r.id].loanTotal ? `<b>${U.money(d.info[r.id].loanTotal)}</b>` : '-' }], rows, { empty: 'No members match this filter.' });
    drawCount();
  };
  const drawCount = () => {
    el.querySelector('#wCount').innerHTML = `<b>${st.sel.size}</b> member(s) ticked &middot; ${shown().length} shown`;
    const s = selected(), p = el.querySelector('#wprev'), cur = p.value;
    p.innerHTML = s.length ? s.slice(0, 300).map(m => `<option value="${m.id}"${m.id === cur ? ' selected' : ''}>${U.esc(m.member_no + ' - ' + m.name)}</option>`).join('') : '<option value="">(tick at least one member to preview)</option>';
    drawPreview();
  };
  const drawPreview = () => {
    const id = el.querySelector('#wprev').value, m = d.members.find(x => x.id === id), b = el.querySelector('#wbub');
    b.textContent = m ? WA.compose(m, d, st.text, st.blocks) || '(empty message)' : 'Tick a member above to see how the message will look.';
  };
  U.delegate(el, 'change', '[data-id]', c => { c.checked ? st.sel.add(c.dataset.id) : st.sel.delete(c.dataset.id); st.queue = null; el.querySelector('#wQ').innerHTML = ''; drawCount(); });
  el.querySelector('#wf').onchange = e => { st.filter = e.target.value; drawTable(); };
  el.querySelector('#wq').oninput = U.debounce(e => { st.q = e.target.value; drawTable(); }, 150);
  el.querySelector('#wAll').onclick = () => { shown().forEach(m => st.sel.add(m.id)); st.queue = null; drawTable(); };
  el.querySelector('#wNone').onclick = () => { st.sel.clear(); st.queue = null; el.querySelector('#wQ').innerHTML = ''; drawTable(); };
  el.querySelector('#wt').onchange = e => { const t = WA.TEMPLATES.find(x => x.id === e.target.value); applyTemplate(t.id); el.querySelector('#wtext').value = st.text; U.$$('#wb input', el).forEach(c => c.checked = st.blocks.has(c.value)); if (t.filter && t.filter !== 'all' && !st.sel.size) { st.filter = t.filter; el.querySelector('#wf').value = t.filter; drawTable(); } else if (t.filter === 'all' && !st.sel.size) { st.filter = 'all'; el.querySelector('#wf').value = 'all'; drawTable(); } drawPreview(); };
  el.querySelector('#wtext').oninput = e => { st.text = e.target.value; st.tpl = 'custom'; drawPreview(); };
  el.querySelector('#wb').onchange = () => { st.blocks = new Set(U.$$('#wb input:checked', el).map(c => c.value)); drawPreview(); };
  el.querySelector('#wlink').oninput = e => { st.link = e.target.value.trim(); localStorage.setItem('ytccms_applink', st.link); drawPreview(); };
  el.querySelector('#wprev').onchange = drawPreview;
  DB.list('announcements').then(list => {
    const s = el.querySelector('#wann'); if (!s) return;
    s.innerHTML = '<option value="">-- Select --</option>' + C.sortBy(list, 'created_at', true).map(a => `<option value="${a.id}">${U.esc(a.title)}</option>`).join('');
    s.onchange = () => { const a = list.find(x => x.id === s.value); if (!a) return; st.text = `Dear {name},\n*${a.title}*\n\n${a.message}`; st.tpl = 'custom'; el.querySelector('#wtext').value = st.text; el.querySelector('#wt').value = 'custom'; drawPreview(); };
  });

  /* ----- queue ----- */
  const drawQueue = () => {
    const q = st.queue, box = el.querySelector('#wQ'); if (!q) { box.innerHTML = ''; return; }
    const sent = q.filter(x => x.sent).length;
    box.innerHTML = `<h4 class="fsec">Messages ready: ${q.length} &middot; opened in WhatsApp: ${sent}</h4>
      <div class="progress"><i style="width:${q.length ? sent / q.length * 100 : 0}%"></i></div>
      <div class="row-btns" style="margin-bottom:10px"><button class="btn primary wa-btn" id="wNext" ${sent === q.length ? 'disabled' : ''}>Open next (${q.length - sent} left)</button><button class="btn sm" id="wReset">Mark all as not sent</button></div>
      <div class="imp-scroll">${U.table([{ label: '#', render: (r, i) => i + 1 }, { label: 'Member', render: r => `<b>${U.esc(r.m.name)}</b><br><small>${U.esc(r.m.member_no)}</small>` }, { label: 'Mobile', render: r => U.esc(r.m.mobile) },
      { label: 'Status', render: r => r.sent ? '<span class="badge ok">Opened</span>' : '<span class="badge warn">Waiting</span>' },
      { label: '', cls: 'act', render: (r, i) => `<a class="btn sm primary wa-btn" data-send="${i}" target="_blank" rel="noopener" href="${U.esc(WA.link(r.m.mobile, r.text))}">Send</a> <button class="btn sm" data-copy="${i}">Copy text</button>` }], q, { cls: 'compact' })}</div>`;
    const next = box.querySelector('#wNext'); if (next) next.onclick = () => { const r = q.find(x => !x.sent); if (!r) return; r.sent = true; window.open(WA.link(r.m.mobile, r.text), '_blank', 'noopener'); drawQueue(); };
    box.querySelector('#wReset').onclick = () => { q.forEach(x => x.sent = false); drawQueue(); };
  };
  U.delegate(el, 'click', '[data-send]', a => { const r = st.queue[+a.dataset.send]; r.sent = true; setTimeout(drawQueue, 400); });
  U.delegate(el, 'click', '[data-copy]', b => C.copy(st.queue[+b.dataset.copy].text, 'Message copied'));
  el.querySelector('#wPrep').onclick = () => {
    const s = selected(); if (!s.length) return U.toast('Tick at least one member first.', 'error');
    if (!st.text.trim() && !st.blocks.size) return U.toast('Write a message first.', 'error');
    st.queue = s.map(m => ({ m, text: WA.compose(m, d, st.text, st.blocks), sent: false })).filter(x => x.text);
    if (!st.queue.length) return U.toast('The message is empty for the selected members.', 'error');
    drawQueue(); el.querySelector('#wQ').scrollIntoView({ behavior: 'smooth' });
  };
  el.querySelector('#wCsv').onclick = () => { const s = selected(); if (!s.length) return U.toast('Tick at least one member first.', 'error'); U.download('whatsapp_numbers.csv', U.csv(['Member No', 'Name', 'Mobile', 'WhatsApp Number'], s.map(m => [m.member_no, m.name, m.mobile, '+' + WA.number(m.mobile)])), 'text/csv'); };
  drawTable(); drawQueue();
};
