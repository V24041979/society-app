/* ==========================================================================
   member.js - MEMBER PORTAL (7 tabs)
   ========================================================================== */
const MemberPortal = {
  title: 'Member Portal',
  tabs: [
    { id: 'profile', label: 'My Profile', icon: 'user' },
    { id: 'family', label: 'Family Details', icon: 'heart' },
    { id: 'subscription', label: 'Subscription Status', icon: 'clip' },
    { id: 'payments', label: 'Payment History', icon: 'card' },
    { id: 'loans', label: 'Loans & Interest', icon: 'coins' },
    { id: 'funds', label: 'Society Funds', icon: 'bank' },
    { id: 'announcements', label: 'Announcements', icon: 'bell' },
    { id: 'documents', label: 'Documents', icon: 'file' },
    { id: 'contact', label: 'Contact Administrators', icon: 'mail' }
  ],
  render: {}
};

/* ---------------- My Profile ---------------- */
MemberPortal.render.profile = async el => {
  const m = await DB.get('members', App.user.id);
  App.user = m;
  el.innerHTML = `
  <div class="page-head"><h2>My Profile</h2><div class="actions"><button class="btn primary" id="editP">Edit Profile</button><button class="btn ghost light" id="pwd">${U.icon('key', 16)} Change Password</button></div></div>
  <div class="grid-2 profile-grid">
    <div class="card p-blue profile-card">
      ${U.avatar(m, 'xxl')}<h3>${U.esc(m.name)}</h3><p class="muted">${U.esc(m.member_no)}</p>
      <div>${U.badge(m.status || 'Active')} <span class="badge info">${U.esc(m.membership_type || '')} Member</span></div>
      <p class="muted small">Member since ${U.fmtDate(m.joined_on)}</p>
    </div>
    <div class="card p-lav">
      <h3 class="card-title">Personal &amp; Contact Details</h3>
      ${C.dl([['Father / Spouse', U.esc(m.father_spouse_name)], ['Gender', U.esc(m.gender)], ['Date of Birth', U.fmtDate(m.dob)], ['Marital Status', U.esc(m.marital_status)], ['Blood Group', U.esc(m.blood_group)], ['Occupation', U.esc(m.occupation)],
      ['Mobile (Login ID)', U.esc(m.mobile)], ['Alternate Mobile', U.esc(m.alt_mobile)], ['Email', U.esc(m.email)], ['Address', U.esc(m.address)], ['Emergency Contact', U.esc([m.emergency_contact_name, m.emergency_contact_phone].filter(Boolean).join(' - '))], ['Monthly Subscription', U.money(m.monthly_subscription)]])}
      <p class="muted small">To change your name, mobile number or membership details please contact the administrators.</p>
    </div>
  </div>`;
  el.querySelector('#pwd').onclick = () => C.changePassword();
  el.querySelector('#editP').onclick = () => U.formModal({
    title: 'Edit My Profile', size: 'lg', values: m, fields: C.memberFields(false, false).filter(f => !['name', 'father_spouse_name', 'mobile'].includes(f.name)),
    onSubmit: async d => { await DB.update('members', m.id, d); U.toast('Profile updated'); App.refreshChip(); await MemberPortal.render.profile(el); }
  });
};

/* ---------------- Family Details ---------------- */
MemberPortal.render.family = async el => {
  let fam = [];
  const draw = async () => {
    fam = C.sortBy(await DB.list('family_members', { member_id: App.user.id }), 'created_at');
    el.innerHTML = `<div class="page-head"><h2>Family Details</h2><div class="actions"><button class="btn primary" id="add">${U.icon('plus', 16)} Add Family Member</button></div></div>
    <div class="card p-peach">${U.table([
      { label: 'Name', render: r => `<b>${U.esc(r.name)}</b>` }, { label: 'Relation', key: 'relation' }, { label: 'Gender', key: 'gender' },
      { label: 'Date of Birth', render: r => r.dob ? `${U.fmtDate(r.dob)} (${U.age(r.dob)})` : '-' }, { label: 'Blood Group', render: r => U.esc(r.blood_group || '-') },
      { label: 'Occupation', render: r => U.esc(r.occupation || '-') }, { label: 'Mobile', render: r => U.esc(r.mobile || '-') },
      { label: '', cls: 'act', render: r => `<button class="btn sm" data-edit="${r.id}">Edit</button> <button class="btn sm danger-o" data-del="${r.id}">Delete</button>` }], fam, { empty: 'No family members added yet. Click "Add Family Member".' })}</div>`;
    el.querySelector('#add').onclick = () => C.familyForm({ memberId: App.user.id, onDone: draw });
  };
  U.delegate(el, 'click', '[data-edit]', b => C.familyForm({ memberId: App.user.id, row: fam.find(x => x.id === b.dataset.edit), onDone: draw }));
  U.delegate(el, 'click', '[data-del]', async b => { if (await U.confirm('Delete this family member?', { danger: true, okLabel: 'Delete' })) { await DB.remove('family_members', b.dataset.del); U.toast('Deleted'); draw(); } });
  await draw();
};

/* ---------------- Subscription Status ---------------- */
MemberPortal.render.subscription = async el => {
  const [subs, pays] = await Promise.all([DB.list('subscriptions', { member_id: App.user.id }), DB.list('payments', { member_id: App.user.id })]);
  const rows = C.sortBy(C.enrichSubs(subs, pays), 'period', true);
  const due = rows.reduce((a, s) => a + Math.max(0, s.balance), 0), paid = rows.reduce((a, s) => a + s.paid, 0);
  const overdue = rows.filter(s => s.status === 'Overdue');
  const state = due <= 0 ? 'Up to date' : overdue.length ? 'Overdue' : 'Dues pending';
  const next = C.sortBy(rows.filter(s => s.balance > 0), 'due_date')[0];
  el.innerHTML = `<div class="page-head"><h2>Subscription Status</h2></div>
  <div class="kpis">
    ${U.kpi('Current Status', U.badge(state), overdue.length ? overdue.length + ' overdue' : '&nbsp;', due <= 0 ? 'p-green' : overdue.length ? 'p-pink' : 'p-yellow')}
    ${U.kpi('Outstanding Dues', U.money(due), next ? 'Next due: ' + U.fmtDate(next.due_date) : 'No dues', 'p-peach')}
    ${U.kpi('Total Paid (subscriptions)', U.money(paid), '', 'p-blue')}
    ${U.kpi('Monthly Subscription', U.money(App.user.monthly_subscription), '', 'p-lav')}
  </div>
  <div class="card p-lav"><h3 class="card-title">Subscription Details</h3>${U.table([
    { label: 'Period', render: r => `<b>${U.esc(C.periodLabel(r.period))}</b>${r.description ? `<br><small>${U.esc(r.description)}</small>` : ''}` },
    { label: 'Due Date', render: r => U.fmtDate(r.due_date) }, { label: 'Amount', render: r => U.money(r.amount) }, { label: 'Paid', render: r => U.money(r.paid) },
    { label: 'Balance', render: r => U.money(Math.max(0, r.balance)) }, { label: 'Status', render: r => U.badge(r.status) }], rows, { empty: 'No subscriptions have been raised for you yet.' })}</div>
  ${C.payCard({ amount: due > 0 ? due : 0, note: 'Subscription ' + App.user.member_no, title: due > 0 ? 'Pay your dues by UPI (' + U.money(due) + ')' : 'Pay by UPI', purpose: 'Subscription' })}`;
  C.bindPay(el, { amount: due > 0 ? due : 0, purpose: 'Subscription' });
};

/* ---------------- Payment History ---------------- */
MemberPortal.render.payments = async el => {
  const [pays, subs] = await Promise.all([DB.list('payments', { member_id: App.user.id }), DB.list('subscriptions', { member_id: App.user.id })]);
  const sb = C.byId(subs);
  const years = [...new Set(pays.map(p => (p.payment_date || '').slice(0, 4)))].sort().reverse();
  el.innerHTML = `<div class="page-head"><h2>Payment History</h2><div class="actions"><button class="btn primary" id="payNow">${U.icon('card', 16)} Pay by UPI</button><select id="yr" class="inp"><option value="">All years</option>${years.map(y => `<option>${y}</option>`).join('')}</select></div></div>
  <div class="card p-green"><div id="sum" class="sumline"></div><div id="tbl"></div></div>`;
  const draw = () => {
    const y = el.querySelector('#yr').value, rows = C.sortBy(pays.filter(p => !y || (p.payment_date || '').startsWith(y)), 'payment_date', true);
    el.querySelector('#sum').innerHTML = `<b>${rows.length}</b> payments &middot; Total <b>${U.money(rows.reduce((a, p) => a + Number(p.amount), 0))}</b>`;
    el.querySelector('#tbl').innerHTML = U.table([
      { label: 'Receipt No', key: 'receipt_no' }, { label: 'Date', render: r => U.fmtDate(r.payment_date) },
      { label: 'Towards', render: r => U.esc(r.purpose) + (r.subscription_id && sb[r.subscription_id] ? ` <small>(${U.esc(C.periodLabel(sb[r.subscription_id].period))})</small>` : '') },
      { label: 'Mode', render: r => U.esc(r.mode) + (r.reference_no ? `<br><small>${U.esc(r.reference_no)}</small>` : '') }, { label: 'Amount', render: r => `<b>${U.money(r.amount)}</b>` },
      { label: '', cls: 'act', render: r => `<button class="btn sm" data-rc="${r.id}">Receipt</button>` }], rows, { empty: 'No payments recorded yet.' });
  };
  el.querySelector('#yr').onchange = draw; draw();
  el.querySelector('#payNow').onclick = () => C.payModal({ purpose: 'Subscription' });
  U.delegate(el, 'click', '[data-rc]', b => C.printReceipt(b.dataset.rc));
};

/* ---------------- Announcements ---------------- */
MemberPortal.render.announcements = async el => {
  const [anns, meets] = await Promise.all([DB.list('announcements'), DB.list('meetings')]);
  const t = U.today();
  const live = anns.filter(a => (!a.publish_date || a.publish_date <= t) && (!a.expiry_date || a.expiry_date >= t))
    .sort((a, b) => ((+!!b.pinned) - (+!!a.pinned)) || ((b.publish_date || b.created_at) > (a.publish_date || a.created_at) ? 1 : -1));
  const up = C.sortBy(meets.filter(m => m.status === 'Scheduled' && m.meeting_date >= t), 'meeting_date');
  el.innerHTML = `<div class="page-head"><h2>Announcements</h2></div>
  ${up.length ? `<div class="card p-yellow"><h3 class="card-title">${U.icon('cal', 18)} Upcoming Meetings</h3>${up.map(m => `<div class="meet-item"><div class="date-chip"><b>${U.fmtDate(m.meeting_date).slice(0, 2)}</b><span>${U.fmtDate(m.meeting_date).slice(3, 6)}</span></div><div><b>${U.esc(m.title)}</b> <span class="badge info">${U.esc(m.meeting_type || '')}</span><br><small>${U.fmtDate(m.meeting_date)} ${m.meeting_time ? '&middot; ' + U.fmtTime(m.meeting_time) : ''} &middot; ${U.esc(m.venue || '')}</small>${m.agenda ? `<p class="small">${U.esc(m.agenda)}</p>` : ''}</div></div>`).join('')}</div>` : ''}
  ${live.length ? live.map(a => `<div class="card ${a.priority === 'Urgent' ? 'p-pink' : a.priority === 'Important' ? 'p-peach' : 'p-blue'} ann"><div class="ann-head"><h3>${a.pinned ? '&#128204; ' : ''}${U.esc(a.title)}</h3>${U.badge(a.priority || 'Normal')}</div><p class="small muted">${U.esc(a.category || '')} &middot; ${U.fmtDate(a.publish_date || a.created_at)}</p><p class="pre">${U.esc(a.message)}</p></div>`).join('') : '<div class="card p-blue"><div class="empty">No announcements at the moment.</div></div>'}`;
};

/* ---------------- Documents ---------------- */
C.openDoc = d => {
  if (!d.file_url) return;
  if (d.file_url.startsWith('data:')) { const a = document.createElement('a'); a.href = d.file_url; a.download = d.file_name || d.title; document.body.appendChild(a); a.click(); a.remove(); }
  else window.open(d.file_url, '_blank', 'noopener');
};
MemberPortal.render.documents = async el => {
  const docs = C.sortBy(await DB.list('documents'), 'uploaded_on', true);
  const cats = [...new Set(docs.map(d => d.category).filter(Boolean))];
  el.innerHTML = `<div class="page-head"><h2>Documents</h2><div class="actions"><select id="cat" class="inp"><option value="">All categories</option>${cats.map(c => `<option>${U.esc(c)}</option>`).join('')}</select></div></div><div id="list"></div>`;
  const draw = () => {
    const c = el.querySelector('#cat').value, rows = docs.filter(d => !c || d.category === c);
    el.querySelector('#list').innerHTML = rows.length ? `<div class="doc-grid">${rows.map(d => `<div class="card p-lav doc"><div class="doc-ic">${U.icon('file', 28)}</div><div class="grow"><b>${U.esc(d.title)}</b><p class="small muted">${U.esc(d.category || '')} &middot; ${U.fmtDate(d.uploaded_on)}</p>${d.description ? `<p class="small">${U.esc(d.description)}</p>` : ''}</div><button class="btn sm primary" data-doc="${d.id}">${d.file_url && d.file_url.startsWith('data:') ? 'Download' : 'Open'}</button></div>`).join('')}</div>` : '<div class="card p-lav"><div class="empty">No documents have been shared yet.</div></div>';
  };
  el.querySelector('#cat').onchange = draw; draw();
  U.delegate(el, 'click', '[data-doc]', b => C.openDoc(docs.find(d => d.id === b.dataset.doc)));
};

/* ---------------- Contact Administrators ---------------- */
MemberPortal.render.contact = async el => {
  const draw = async () => {
    const [admins, msgs] = await Promise.all([DB.list('admins'), DB.list('messages', { member_id: App.user.id })]);
    const s = App.settings, list = admins.filter(a => a.is_active !== false && a.show_in_contacts !== false);
    el.innerHTML = `<div class="page-head"><h2>Contact Administrators</h2></div>
    <div class="grid-2">
      <div class="card p-green"><h3 class="card-title">Society Office</h3><p><b>${U.esc(s.society_name)}</b></p><p class="small">Regd. No: ${U.esc(s.reg_no)}<br>${U.esc(s.address)}</p>
        <p><a class="btn sm primary" href="tel:${U.esc(s.phone)}">${U.icon('phone', 14)} Call ${U.esc(s.phone)}</a> <button class="btn sm" id="payC">${U.icon('card', 14)} Payment details (UPI)</button></p>
        <h4 class="fsec">Office Bearers</h4>
        ${list.map(a => `<div class="contact-row"><div><b>${U.esc(a.name)}</b><br><small>${U.esc(a.designation || '')}</small></div><div class="row-btns"><a class="btn sm" href="tel:${U.esc(a.mobile)}">Call</a><a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/91${U.esc(a.mobile)}">WhatsApp</a></div></div>`).join('')}
      </div>
      <div class="card p-peach"><h3 class="card-title">Send a Message</h3>
        <form id="mf" class="form-grid"><div class="fg full"><label>Subject <span class="req">*</span></label><input name="subject" required maxlength="120"></div><div class="fg full"><label>Message <span class="req">*</span></label><textarea name="message" rows="5" required></textarea></div><div class="fg full"><button class="btn primary" type="submit">Send Message</button></div></form>
      </div>
    </div>
    <div class="card p-lav"><h3 class="card-title">My Messages</h3>${msgs.length ? C.sortBy(msgs, 'created_at', true).map(m => `<div class="msg"><div class="ann-head"><b>${U.esc(m.subject)}</b>${U.badge(m.status)}</div><p class="small muted">${U.fmtDateTime(m.created_at)}</p><p class="pre">${U.esc(m.message)}</p>${m.reply ? `<div class="reply"><b>Reply</b> <small>(${U.esc(m.replied_by || 'Admin')}, ${U.fmtDateTime(m.replied_at)})</small><p class="pre">${U.esc(m.reply)}</p></div>` : ''}</div>`).join('') : '<div class="empty">You have not sent any messages.</div>'}</div>`;
    el.querySelector('#payC').onclick = () => C.payModal({});
    el.querySelector('#mf').onsubmit = async e => {
      e.preventDefault(); const d = U.readForm(e.target);
      await DB.insert('messages', { member_id: App.user.id, subject: d.subject, message: d.message, status: 'New' });
      U.toast('Message sent to the administrators'); draw();
    };
  };
  await draw();
};
