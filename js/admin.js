/* ==========================================================================
   admin.js - ADMIN PORTAL part 1:
   Dashboard, Member Mgmt, Family Mgmt, Subscription Mgmt, Payment Mgmt
   ========================================================================== */
const AdminPortal = {
  title: 'Admin Portal',
  tabs: [
    { id: 'dashboard', label: 'Dashboard', icon: 'grid' },
    { id: 'members', label: 'Member Management', icon: 'users' },
    { id: 'family', label: 'Family Management', icon: 'heart' },
    { id: 'subscriptions', label: 'Subscription Management', icon: 'clip' },
    { id: 'payments', label: 'Payment Management', icon: 'card' },
    { id: 'loans', label: 'Loan Management', icon: 'coins' },
    { id: 'funds', label: 'Funds & Accounts', icon: 'bank' },
    { id: 'whatsapp', label: 'WhatsApp Messages', icon: 'chat' },
    { id: 'announcements', label: 'Announcement Management', icon: 'bell' },
    { id: 'meetings', label: 'Meeting Management', icon: 'cal' },
    { id: 'reports', label: 'Reports and Exports', icon: 'chart' },
    { id: 'logins', label: 'Login Accounts', icon: 'key', perm: true }
  ],
  render: {}
};
const sum = (arr, f) => Math.round(arr.reduce((a, x) => a + (Number(f(x)) || 0), 0) * 100) / 100;
const go = tab => { location.hash = '#/' + tab; };

/* ======================= DASHBOARD ======================= */
AdminPortal.render.dashboard = async el => {
  const [members, fam, subs, pays, meets, msgs, anns, loans, lreps, fentries] = await Promise.all(['members', 'family_members', 'subscriptions', 'payments', 'meetings', 'messages', 'announcements', 'loans', 'loan_repayments', 'fund_entries'].map(t => DB.list(t)));
  const FS = Fund.summary({ settings: App.settings, payments: pays, loans, reps: lreps, entries: fentries, subs, members }, {});
  const lc = loans.map(l => Loan.calc(l, lreps.filter(r => r.loan_id === l.id))), loanOut = sum(lc, c => c.total_due), loanLive = lc.filter(c => c.status !== 'Repaid').length, loanOver = lc.filter(c => c.status === 'Overdue').length;
  const es = C.enrichSubs(subs, pays), mb = C.byId(members), t = U.today(), month = U.thisMonth();
  const active = members.filter(m => m.status === 'Active').length;
  const monthTotal = sum(pays.filter(p => (p.payment_date || '').startsWith(month)), p => p.amount);
  const outstanding = sum(es, s => Math.max(0, s.balance));
  const overdueM = new Set(es.filter(s => s.status === 'Overdue').map(s => s.member_id)).size;
  const upcoming = C.sortBy(meets.filter(m => m.status === 'Scheduled' && m.meeting_date >= t), 'meeting_date');
  const newMsgs = msgs.filter(m => m.status === 'New');
  const months = [5, 4, 3, 2, 1, 0].map(n => U.monthOffset(-n));
  const totals = months.map(m => sum(pays.filter(p => (p.payment_date || '').startsWith(m)), p => p.amount));
  const mx = Math.max(...totals, 1);
  const mm = month.slice(5);
  const bdays = [...members.filter(m => m.dob && m.dob.slice(5, 7) === mm).map(m => ({ day: m.dob.slice(8), name: m.name, tag: 'Member' })),
  ...fam.filter(f => f.dob && f.dob.slice(5, 7) === mm).map(f => ({ day: f.dob.slice(8), name: f.name, tag: 'Family of ' + (mb[f.member_id]?.name || '-') }))].sort((a, b) => a.day - b.day);
  el.innerHTML = `
  <div class="page-head"><h2>Dashboard</h2><div class="actions">
    <button class="btn primary" data-go="members" data-do="addMember">${U.icon('plus', 16)} Add Member</button>
    <button class="btn ghost light" data-go="payments" data-do="addPayment">Record Payment</button>
    <button class="btn ghost light" data-go="loans" data-do="addLoan">Add Loan</button>
    <button class="btn ghost light" data-go="whatsapp" data-do="">WhatsApp</button>
    <button class="btn ghost light" data-go="announcements" data-do="addAnn">Post Announcement</button>
    <button class="btn ghost light" data-go="meetings" data-do="addMeeting">Schedule Meeting</button></div></div>
  <div class="kpis">
    ${U.kpi('Total Members', members.length, `${active} active`, 'p-blue')}
    ${U.kpi('Family Members', fam.length, 'registered', 'p-lav')}
    ${U.kpi('Collected This Month', U.money(monthTotal), C.periodLabel(month), 'p-green')}
    ${U.kpi('Outstanding Dues', U.money(outstanding), overdueM + ' member(s) overdue', 'p-peach')}
    ${U.kpi('Total Society Fund', U.money(FS.total_fund), 'Bank ' + U.money(FS.bank) + ' | Cash ' + U.money(FS.cash), 'p-green')}
    ${U.kpi('Loans Receivable', U.money(loanOut), loanLive + ' running, ' + loanOver + ' overdue', 'p-lav')}
    ${U.kpi('Upcoming Meetings', upcoming.length, upcoming[0] ? 'Next: ' + U.fmtDate(upcoming[0].meeting_date) : 'None scheduled', 'p-yellow')}
    ${U.kpi('New Messages', newMsgs.length, 'from members', 'p-pink')}
  </div>
  <div class="grid-2">
    <div class="card p-blue"><h3 class="card-title">Collections - last 6 months</h3><div class="bars">${months.map((m, i) => `<div class="bar-col"><span class="bar-val">${totals[i] ? U.money(totals[i]) : ''}</span><div class="bar" style="height:${Math.max(3, totals[i] / mx * 100)}%"></div><span class="bar-lbl">${C.periodLabel(m).slice(0, 3)}</span></div>`).join('')}</div></div>
    <div class="card p-green"><h3 class="card-title">Recent Payments</h3>${U.table([{ label: 'Date', render: r => U.fmtDate(r.payment_date) }, { label: 'Member', render: r => U.esc(mb[r.member_id]?.name || '-') }, { label: 'Amount', render: r => `<b>${U.money(r.amount)}</b>` }], C.sortBy(pays, 'payment_date', true).slice(0, 6), { empty: 'No payments yet.' })}</div>
    <div class="card p-yellow"><h3 class="card-title">Upcoming Meetings</h3>${upcoming.length ? upcoming.slice(0, 4).map(m => `<div class="list-row"><b>${U.esc(m.title)}</b><span>${U.fmtDate(m.meeting_date)} ${U.fmtTime(m.meeting_time)}</span></div>`).join('') : '<div class="empty">No upcoming meetings.</div>'}</div>
    <div class="card p-pink"><h3 class="card-title">Birthdays in ${C.periodLabel(month).slice(0, 3)}</h3>${bdays.length ? bdays.slice(0, 8).map(b => `<div class="list-row"><b>${U.esc(b.day)} - ${U.esc(b.name)}</b><span>${U.esc(b.tag)}</span></div>`).join('') : '<div class="empty">No birthdays this month.</div>'}</div>
    <div class="card p-lav"><h3 class="card-title">Latest Member Messages</h3>${newMsgs.length ? C.sortBy(newMsgs, 'created_at', true).slice(0, 4).map(m => `<div class="list-row"><b>${U.esc(m.subject)}</b><span>${U.esc(mb[m.member_id]?.name || '')}</span></div>`).join('') + '<p><button class="btn sm" data-go="announcements" data-do="messages">Open messages</button></p>' : '<div class="empty">No new messages.</div>'}</div>
    <div class="card p-peach"><h3 class="card-title">Latest Announcement</h3>${anns.length ? (a => `<b>${U.esc(a.title)}</b><p class="small muted">${U.fmtDate(a.publish_date || a.created_at)}</p><p class="pre">${U.esc((a.message || '').slice(0, 220))}</p>`)(C.sortBy(anns, 'created_at', true)[0]) : '<div class="empty">None posted.</div>'}</div>
  </div>`;
  U.delegate(el, 'click', '[data-go]', b => { App.pending = b.dataset.do; go(b.dataset.go); });
};

/* ======================= MEMBER MANAGEMENT ======================= */
AdminPortal.render.members = async el => {
  let members, subs, pays;
  const load = async () => { [members, subs, pays] = await Promise.all([DB.list('members'), DB.list('subscriptions'), DB.list('payments')]); };
  await load();
  el.innerHTML = `<div class="page-head"><h2>Member Management</h2><div class="actions"><button class="btn ghost light" id="exp">${U.icon('download', 16)} Export CSV</button><button class="btn ghost light" id="imp">${U.icon('upload', 16)} Import Excel / CSV</button><button class="btn primary" id="add">${U.icon('plus', 16)} Add Member</button></div></div>
  <div class="card p-blue"><div class="toolbar"><input id="q" class="inp grow" placeholder="Search name, mobile, member no..."><select id="fs" class="inp"><option value="">All status</option>${C.STATUSES.map(s => `<option>${s}</option>`).join('')}</select><select id="ft" class="inp"><option value="">All types</option>${C.MEMBER_TYPES.map(s => `<option>${s}</option>`).join('')}</select></div><div id="sumline" class="sumline"></div><div id="tbl"></div></div>`;
  const filtered = () => {
    const q = el.querySelector('#q').value.toLowerCase(), s = el.querySelector('#fs').value, t = el.querySelector('#ft').value;
    return C.sortBy(members, 'member_no').filter(m => (!s || m.status === s) && (!t || m.membership_type === t) && (!q || [m.name, m.mobile, m.member_no, m.email].join(' ').toLowerCase().includes(q)));
  };
  const draw = () => {
    const dues = {}; C.enrichSubs(subs, pays).forEach(s => dues[s.member_id] = (dues[s.member_id] || 0) + Math.max(0, s.balance));
    const rows = filtered();
    el.querySelector('#sumline').innerHTML = `Showing <b>${rows.length}</b> of ${members.length} members`;
    el.querySelector('#tbl').innerHTML = U.table([
      { label: 'Photo', render: r => U.avatar(r, 'sm') }, { label: 'Member No', key: 'member_no' },
      { label: 'Name', render: r => `<b>${U.esc(r.name)}</b><br><small>${U.esc(r.gender || '')}${r.dob ? ', ' + U.age(r.dob) + ' yrs' : ''}</small>` },
      { label: 'Mobile', key: 'mobile' }, { label: 'Type', key: 'membership_type' }, { label: 'Status', render: r => U.badge(r.status || 'Active') },
      { label: 'Dues', render: r => dues[r.id] ? `<b class="neg">${U.money(dues[r.id])}</b>` : '-' },
      { label: '', cls: 'act', render: r => `<button class="btn sm" data-v="${r.id}">View</button> <button class="btn sm" data-e="${r.id}">Edit</button> <button class="btn sm wa-btn" data-wa="${r.id}">WhatsApp</button> <button class="btn sm danger-o" data-d="${r.id}">Delete</button>` }], rows, { empty: 'No members found.' });
  };
  const openForm = m => {
    const isNew = !m;
    const vals = m ? { ...m } : { member_no: C.nextMemberNo(members), joined_on: U.today(), membership_type: 'Ordinary', status: 'Active', monthly_subscription: App.settings.default_monthly_subscription, password: 'Ytc@' + U.rand(4) };
    U.formModal({
      title: isNew ? 'Add New Member' : 'Edit Member', size: 'lg', fields: C.memberFields(isNew), values: vals,
      onSubmit: async d => {
        if (members.some(x => x.mobile === d.mobile && x.id !== m?.id)) throw new Error('This mobile number is already registered to another member.');
        if (members.some(x => x.member_no === d.member_no && x.id !== m?.id)) throw new Error('This membership number is already in use.');
        const pw = d.password; delete d.password;
        if (pw && pw.length < 6) throw new Error('Password must have at least 6 characters.');
        if (isNew) { const r = await DB.insert('members', d); await DB.auth.setPassword('member', r.id, pw); U.toast(`Member added. Login: ${d.mobile}`); }
        else { await DB.update('members', m.id, d); if (pw) await DB.auth.setPassword('member', m.id, pw); U.toast('Member updated'); }
        await load(); draw();
      }
    });
  };
  el.querySelector('#add').onclick = () => openForm();
  el.querySelector('#imp').onclick = () => Imp.open({ onDone: async () => { await load(); draw(); } });
  ['#q', '#fs', '#ft'].forEach(s => el.querySelector(s).addEventListener('input', draw));
  el.querySelector('#exp').onclick = () => { const rows = filtered(); U.download('members.csv', U.csv(['Member No', 'Name', 'Father/Spouse', 'Gender', 'DOB', 'Mobile', 'Alt Mobile', 'Email', 'Type', 'Status', 'Joined', 'Monthly Sub', 'Address'], rows.map(m => [m.member_no, m.name, m.father_spouse_name, m.gender, m.dob, m.mobile, m.alt_mobile, m.email, m.membership_type, m.status, m.joined_on, m.monthly_subscription, m.address])), 'text/csv'); };
  U.delegate(el, 'click', '[data-wa]', b => WA.goto([b.dataset.wa], null));
  U.delegate(el, 'click', '[data-v]', b => C.memberView(b.dataset.v));
  U.delegate(el, 'click', '[data-e]', b => openForm(members.find(x => x.id === b.dataset.e)));
  U.delegate(el, 'click', '[data-d]', async b => {
    const m = members.find(x => x.id === b.dataset.d);
    if ((await DB.list('loans', { member_id: m.id })).length) return U.alert(`<b>${U.esc(m.name)}</b> has loan records, so the member cannot be deleted. Delete or close the loans first, or set the member to <b>Inactive</b>.`, 'Cannot delete');
    if (pays.some(p => p.member_id === m.id)) return U.alert(`<b>${U.esc(m.name)}</b> has payment records, so the member cannot be deleted (this protects your accounts).<br><br>Set the status to <b>Inactive</b> instead, or delete their payments first.`, 'Cannot delete');
    if (!await U.confirm(`Delete member <b>${U.esc(m.name)}</b> (${U.esc(m.member_no)})?<br>Their family details, subscriptions and messages will also be deleted. This cannot be undone.`, { danger: true, okLabel: 'Delete Member' })) return;
    for (const t of ['family_members', 'subscriptions', 'messages', 'meeting_attendance']) await DB.removeWhere(t, { member_id: m.id });
    await DB.remove('members', m.id); await DB.auth.deleteLogin('member', m.id);
    U.toast('Member deleted'); await load(); draw();
  });
  draw();
  if (App.pending === 'addMember') { App.pending = null; openForm(); }
};

/* ======================= FAMILY MANAGEMENT ======================= */
AdminPortal.render.family = async el => {
  let members, fam;
  const load = async () => { [members, fam] = await Promise.all([DB.list('members'), DB.list('family_members')]); members.sort((a, b) => a.member_no > b.member_no ? 1 : -1); };
  await load();
  el.innerHTML = `<div class="page-head"><h2>Family Management</h2><div class="actions"><button class="btn primary" id="add">${U.icon('plus', 16)} Add Family Member</button></div></div>
  <div class="card p-peach"><div class="toolbar"><input id="q" class="inp grow" placeholder="Search family member name..."><select id="fm" class="inp"><option value="">All members</option>${members.map(m => `<option value="${m.id}">${U.esc(m.member_no + ' - ' + m.name)}</option>`).join('')}</select><select id="fr" class="inp"><option value="">All relations</option>${C.RELATIONS.map(s => `<option>${s}</option>`).join('')}</select></div><div id="sumline" class="sumline"></div><div id="tbl"></div></div>`;
  const draw = () => {
    const mb = C.byId(members), q = el.querySelector('#q').value.toLowerCase(), fm = el.querySelector('#fm').value, fr = el.querySelector('#fr').value;
    const rows = fam.filter(f => (!fm || f.member_id === fm) && (!fr || f.relation === fr) && (!q || (f.name || '').toLowerCase().includes(q)))
      .sort((a, b) => ((mb[a.member_id]?.member_no || '') > (mb[b.member_id]?.member_no || '') ? 1 : -1));
    el.querySelector('#sumline').innerHTML = `<b>${rows.length}</b> family member(s)`;
    el.querySelector('#tbl').innerHTML = U.table([
      { label: 'Member', render: r => `<b>${U.esc(mb[r.member_id]?.name || '-')}</b><br><small>${U.esc(mb[r.member_id]?.member_no || '')}</small>` },
      { label: 'Family Member', render: r => `<b>${U.esc(r.name)}</b>` }, { label: 'Relation', key: 'relation' }, { label: 'Gender', key: 'gender' },
      { label: 'Age', render: r => r.dob ? U.age(r.dob) + ' yrs' : '-' }, { label: 'Blood', render: r => U.esc(r.blood_group || '-') }, { label: 'Mobile', render: r => U.esc(r.mobile || '-') },
      { label: '', cls: 'act', render: r => `<button class="btn sm" data-e="${r.id}">Edit</button> <button class="btn sm danger-o" data-d="${r.id}">Delete</button>` }], rows, { empty: 'No family members found.' });
  };
  const done = async () => { await load(); draw(); };
  el.querySelector('#add').onclick = () => C.familyForm({ members, onDone: done });
  ['#q', '#fm', '#fr'].forEach(s => el.querySelector(s).addEventListener('input', draw));
  U.delegate(el, 'click', '[data-e]', b => C.familyForm({ members, row: fam.find(x => x.id === b.dataset.e), onDone: done }));
  U.delegate(el, 'click', '[data-d]', async b => { if (await U.confirm('Delete this family member?', { danger: true, okLabel: 'Delete' })) { await DB.remove('family_members', b.dataset.d); U.toast('Deleted'); done(); } });
  draw();
};

/* ======================= SUBSCRIPTION MANAGEMENT ======================= */
AdminPortal.render.subscriptions = async el => {
  let members, subs, pays;
  const load = async () => { [members, subs, pays] = await Promise.all([DB.list('members'), DB.list('subscriptions'), DB.list('payments')]); };
  await load();
  el.innerHTML = `<div class="page-head"><h2>Subscription Management</h2><div class="actions"><button class="btn ghost light" id="remind">WhatsApp reminders to all with dues</button><button class="btn ghost light" id="gen">Generate Monthly Subscriptions</button><button class="btn primary" id="add">${U.icon('plus', 16)} Add Subscription</button></div></div>
  <div id="kp" class="kpis"></div>
  <div class="card p-lav"><div class="toolbar"><input id="q" class="inp grow" placeholder="Search member..."><input id="fp" type="month" class="inp" title="Period" placeholder="YYYY-MM"><select id="fs" class="inp"><option value="">All status</option><option>Paid</option><option>Partial</option><option>Pending</option><option>Overdue</option></select></div><div id="tbl"></div></div>`;
  const draw = () => {
    const mb = C.byId(members), q = el.querySelector('#q').value.toLowerCase(), fp = el.querySelector('#fp').value, fs = el.querySelector('#fs').value;
    const all = C.enrichSubs(subs, pays);
    const rows = C.sortBy(all, 'period', true).filter(s => (!fp || s.period === fp) && (!fs || s.status === fs) && (!q || ((mb[s.member_id]?.name || '') + (mb[s.member_id]?.member_no || '')).toLowerCase().includes(q)));
    el.querySelector('#kp').innerHTML = U.kpi('Billed', U.money(sum(rows, r => r.amount)), rows.length + ' entries', 'p-blue') + U.kpi('Collected', U.money(sum(rows, r => r.paid)), '', 'p-green') + U.kpi('Outstanding', U.money(sum(rows, r => Math.max(0, r.balance))), rows.filter(r => r.status === 'Overdue').length + ' overdue', 'p-peach');
    el.querySelector('#tbl').innerHTML = U.table([
      { label: 'Member', render: r => `<b>${U.esc(mb[r.member_id]?.name || '-')}</b><br><small>${U.esc(mb[r.member_id]?.member_no || '')}</small>` },
      { label: 'Period', render: r => U.esc(C.periodLabel(r.period)) + (r.description ? `<br><small>${U.esc(r.description)}</small>` : '') },
      { label: 'Due Date', render: r => U.fmtDate(r.due_date) }, { label: 'Amount', render: r => U.money(r.amount) }, { label: 'Paid', render: r => U.money(r.paid) },
      { label: 'Balance', render: r => U.money(Math.max(0, r.balance)) }, { label: 'Status', render: r => U.badge(r.status) },
      { label: '', cls: 'act', render: r => `${r.balance > 0 ? `<button class="btn sm primary" data-p="${r.id}">Pay</button> <button class="btn sm wa-btn" data-rm="${r.member_id}">Remind</button> ` : ''}<button class="btn sm" data-e="${r.id}">Edit</button> <button class="btn sm danger-o" data-d="${r.id}">Delete</button>` }], rows, { empty: 'No subscriptions found. Use "Generate Monthly Subscriptions" to raise this month\'s dues.' });
  };
  const done = async () => { await load(); draw(); };
  const subFields = [
    { name: 'member_id', label: 'Member', type: 'select', required: true, full: true, options: C.sortBy(members, 'member_no').map(m => ({ value: m.id, label: `${m.member_no} - ${m.name}` })) },
    { name: 'period', label: 'Period (month)', type: 'month', required: true, placeholder: 'YYYY-MM', pattern: '\\d{4}-\\d{2}' },
    { name: 'amount', label: 'Amount (\u20B9)', type: 'number', required: true, min: 1, step: '0.01' },
    { name: 'due_date', label: 'Due Date', type: 'date', required: true },
    { name: 'description', label: 'Description (optional)', placeholder: 'e.g. Annual fee, Building fund' }];
  const subForm = row => U.formModal({
    title: row ? 'Edit Subscription' : 'Add Subscription', fields: subFields, values: row || { period: U.thisMonth(), due_date: U.thisMonth() + '-10', amount: App.settings.default_monthly_subscription },
    onSubmit: async d => {
      if (!row && subs.some(s => s.member_id === d.member_id && s.period === d.period && (s.description || '') === (d.description || ''))) throw new Error('A subscription for this member and period already exists.');
      if (row) { const paid = sum(pays.filter(p => p.subscription_id === row.id), p => p.amount); if (d.amount < paid) throw new Error(`Amount cannot be less than the ${U.money(paid)} already paid.`); await DB.update('subscriptions', row.id, d); }
      else await DB.insert('subscriptions', d);
      U.toast('Subscription saved'); await done();
    }
  });
  el.querySelector('#add').onclick = () => subForm();
  el.querySelector('#remind').onclick = () => { const ids = [...new Set(C.enrichSubs(subs, pays).filter(s => s.balance > 0).map(s => s.member_id))].filter(id => members.find(m => m.id === id && m.status === 'Active')); if (!ids.length) return U.toast('No members have pending dues.'); WA.goto(ids, 'dues'); };
  U.delegate(el, 'click', '[data-rm]', b => WA.goto([b.dataset.rm], 'dues'));
  el.querySelector('#gen').onclick = () => U.formModal({
    title: 'Generate Monthly Subscriptions', submitLabel: 'Generate', size: 'sm',
    values: { period: U.thisMonth(), due_date: U.thisMonth() + '-10', mode: 'member' },
    fields: [
      { name: 'period', label: 'Month', type: 'month', required: true, placeholder: 'YYYY-MM', pattern: '\\d{4}-\\d{2}', full: true },
      { name: 'due_date', label: 'Due Date', type: 'date', required: true, full: true },
      { name: 'mode', label: 'Amount', type: 'select', required: true, full: true, options: [{ value: 'member', label: "Each member's own monthly subscription" }, { value: 'fixed', label: 'Same fixed amount for everyone' }] },
      { name: 'fixed', label: 'Fixed amount (\u20B9) - only if "fixed" selected', type: 'number', min: 1, full: true },
      { name: 'description', label: 'Description (optional)', full: true }],
    onSubmit: async d => {
      if (d.mode === 'fixed' && !d.fixed) throw new Error('Please enter the fixed amount.');
      const act = members.filter(m => m.status === 'Active'); let n = 0;
      for (const m of act) {
        if (subs.some(s => s.member_id === m.id && s.period === d.period && (s.description || '') === (d.description || ''))) continue;
        const amount = d.mode === 'fixed' ? d.fixed : (m.monthly_subscription ?? App.settings.default_monthly_subscription);
        if (!amount) continue;
        await DB.insert('subscriptions', { member_id: m.id, period: d.period, amount, due_date: d.due_date, description: d.description }); n++;
      }
      U.toast(`${n} subscription(s) generated for ${C.periodLabel(d.period)}` + (act.length - n ? ` (${act.length - n} skipped - already exist)` : '')); await done();
    }
  });
  ['#q', '#fp', '#fs'].forEach(s => el.querySelector(s).addEventListener('input', draw));
  U.delegate(el, 'click', '[data-p]', b => C.paymentForm({ subId: b.dataset.p, onDone: done }));
  U.delegate(el, 'click', '[data-e]', b => subForm(subs.find(x => x.id === b.dataset.e)));
  U.delegate(el, 'click', '[data-d]', async b => {
    if (pays.some(p => p.subscription_id === b.dataset.d)) return U.alert('Payments have been recorded against this subscription. Delete or re-assign those payments first.', 'Cannot delete');
    if (await U.confirm('Delete this subscription entry?', { danger: true, okLabel: 'Delete' })) { await DB.remove('subscriptions', b.dataset.d); U.toast('Deleted'); done(); }
  });
  draw();
};

/* ======================= PAYMENT MANAGEMENT ======================= */
AdminPortal.render.payments = async el => {
  let members, pays, subs;
  const load = async () => { [members, pays, subs] = await Promise.all([DB.list('members'), DB.list('payments'), DB.list('subscriptions')]); };
  await load();
  el.innerHTML = `<div class="page-head"><h2>Payment Management</h2><div class="actions"><button class="btn ghost light" id="qr">${U.icon('card', 16)} Show UPI QR</button><button class="btn primary" id="add">${U.icon('plus', 16)} Record Payment</button></div></div>
  <div class="card p-green"><div class="toolbar">
    <input id="q" class="inp grow" placeholder="Search receipt no, member, reference...">
    <label class="inl">From <input id="df" type="date" class="inp"></label><label class="inl">To <input id="dt" type="date" class="inp"></label>
    <select id="fm" class="inp"><option value="">All modes</option>${C.PAY_MODES.map(s => `<option>${s}</option>`).join('')}</select>
    <select id="fpu" class="inp"><option value="">All purposes</option>${C.PAY_PURPOSES.map(s => `<option>${s}</option>`).join('')}</select></div>
  <div id="sumline" class="sumline"></div><div id="tbl"></div></div>`;
  const draw = () => {
    const mb = C.byId(members), sb = C.byId(subs), q = el.querySelector('#q').value.toLowerCase(), df = el.querySelector('#df').value, dt = el.querySelector('#dt').value, fm = el.querySelector('#fm').value, fp = el.querySelector('#fpu').value;
    const rows = C.sortBy(pays, 'payment_date', true).filter(p => (!df || p.payment_date >= df) && (!dt || p.payment_date <= dt) && (!fm || p.mode === fm) && (!fp || p.purpose === fp) &&
      (!q || [p.receipt_no, mb[p.member_id]?.name, mb[p.member_id]?.member_no, p.reference_no].join(' ').toLowerCase().includes(q)));
    el.querySelector('#sumline').innerHTML = `<b>${rows.length}</b> payment(s) &middot; Total <b>${U.money(sum(rows, r => r.amount))}</b>`;
    el.querySelector('#tbl').innerHTML = U.table([
      { label: 'Receipt No', key: 'receipt_no' }, { label: 'Date', render: r => U.fmtDate(r.payment_date) },
      { label: 'Member', render: r => `<b>${U.esc(mb[r.member_id]?.name || '-')}</b><br><small>${U.esc(mb[r.member_id]?.member_no || '')}</small>` },
      { label: 'Towards', render: r => U.esc(r.purpose) + (r.subscription_id && sb[r.subscription_id] ? `<br><small>${U.esc(C.periodLabel(sb[r.subscription_id].period))}</small>` : '') },
      { label: 'Mode', render: r => U.esc(r.mode) + (r.reference_no ? `<br><small>${U.esc(r.reference_no)}</small>` : '') }, { label: 'Amount', render: r => `<b>${U.money(r.amount)}</b>` },
      { label: '', cls: 'act', render: r => `<button class="btn sm" data-r="${r.id}">Receipt</button> <button class="btn sm" data-e="${r.id}">Edit</button> <button class="btn sm danger-o" data-d="${r.id}">Delete</button>` }], rows, { empty: 'No payments found.' });
  };
  const done = async () => { await load(); draw(); };
  el.querySelector('#add').onclick = () => C.paymentForm({ onDone: done });
  el.querySelector('#qr').onclick = () => C.showQR({});
  ['#q', '#df', '#dt', '#fm', '#fpu'].forEach(s => el.querySelector(s).addEventListener('input', draw));
  U.delegate(el, 'click', '[data-r]', b => C.printReceipt(b.dataset.r));
  U.delegate(el, 'click', '[data-e]', b => C.paymentForm({ row: pays.find(x => x.id === b.dataset.e), onDone: done }));
  U.delegate(el, 'click', '[data-d]', async b => { if (await U.confirm('Delete this payment record? The related subscription balance will increase.', { danger: true, okLabel: 'Delete' })) { await DB.remove('payments', b.dataset.d); U.toast('Deleted'); done(); } });
  draw();
  if (App.pending === 'addPayment') { App.pending = null; C.paymentForm({ onDone: done }); }
};
