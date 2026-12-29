/* ==========================================================================
   admin2.js - ADMIN PORTAL part 2:
   Announcement Mgmt (+ documents + member messages), Meeting Mgmt,
   Reports & Exports (+ settings, admin users, backup)
   ========================================================================== */

/* ======================= ANNOUNCEMENT MANAGEMENT ======================= */
AdminPortal.annSub = 'ann';
AdminPortal.render.announcements = async el => {
  if (App.pending === 'messages') { AdminPortal.annSub = 'msg'; App.pending = null; }
  if (App.pending === 'addAnn') AdminPortal.annSub = 'ann';
  const newCount = (await DB.list('messages', { status: 'New' })).length;
  const tabs = [['ann', 'Announcements'], ['doc', 'Documents'], ['msg', 'Member Messages' + (newCount ? ` (${newCount})` : '')]];
  el.innerHTML = `<div class="page-head"><h2>Announcement Management</h2></div><div class="subtabs">${tabs.map(([k, l]) => `<button class="${AdminPortal.annSub === k ? 'on' : ''}" data-sub="${k}">${l}</button>`).join('')}</div><div id="sub"></div>`;
  const box = el.querySelector('#sub'), inner = document.createElement('div'); box.appendChild(inner);
  U.delegate(el, 'click', '[data-sub]', b => { AdminPortal.annSub = b.dataset.sub; App.rerender(); });
  await ({ ann: AnnSub.announcements, doc: AnnSub.documents, msg: AnnSub.messages })[AdminPortal.annSub](inner);
};

const AnnSub = {};
AnnSub.announcements = async el => {
  let rows;
  const load = async () => rows = C.sortBy(await DB.list('announcements'), 'created_at', true);
  await load();
  const fields = [
    { name: 'title', label: 'Title', required: true, full: true, maxlength: 150 },
    { name: 'category', label: 'Category', type: 'select', options: C.ANN_CATEGORIES, required: true },
    { name: 'priority', label: 'Priority', type: 'select', options: ['Normal', 'Important', 'Urgent'], required: true },
    { name: 'publish_date', label: 'Publish Date', type: 'date', required: true },
    { name: 'expiry_date', label: 'Expiry Date (optional)', type: 'date', help: 'Hidden from members after this date' },
    { name: 'message', label: 'Message', type: 'textarea', rows: 6, required: true, full: true },
    { name: 'pinned', label: 'Pin to top', type: 'checkbox' }];
  const form = row => U.formModal({
    title: row ? 'Edit Announcement' : 'New Announcement', size: 'lg', fields, values: row || { category: 'General', priority: 'Normal', publish_date: U.today() },
    onSubmit: async d => {
      if (d.expiry_date && d.expiry_date < d.publish_date) throw new Error('Expiry date cannot be before the publish date.');
      if (row) await DB.update('announcements', row.id, d); else await DB.insert('announcements', { ...d, created_by: App.user.name });
      U.toast('Announcement saved'); await load(); draw();
    }
  });
  const draw = () => {
    const t = U.today();
    el.innerHTML = `<div class="card p-peach"><div class="toolbar"><div class="grow sumline">${rows.length} announcement(s)</div><button class="btn primary" id="add">${U.icon('plus', 16)} New Announcement</button></div>${U.table([
      { label: 'Title', render: r => `${r.pinned ? '&#128204; ' : ''}<b>${U.esc(r.title)}</b><br><small>${U.esc((r.message || '').slice(0, 80))}${(r.message || '').length > 80 ? '...' : ''}</small>` },
      { label: 'Category', key: 'category' }, { label: 'Priority', render: r => U.badge(r.priority || 'Normal') }, { label: 'Published', render: r => U.fmtDate(r.publish_date) },
      { label: 'Expiry', render: r => r.expiry_date ? U.fmtDate(r.expiry_date) + (r.expiry_date < t ? ' <span class="badge bad">Expired</span>' : '') : '-' },
      { label: '', cls: 'act', render: r => `<button class="btn sm" data-e="${r.id}">Edit</button> <button class="btn sm danger-o" data-d="${r.id}">Delete</button>` }], rows, { empty: 'No announcements yet.' })}</div>`;
    el.querySelector('#add').onclick = () => form();
  };
  U.delegate(el, 'click', '[data-e]', b => form(rows.find(x => x.id === b.dataset.e)));
  U.delegate(el, 'click', '[data-d]', async b => { if (await U.confirm('Delete this announcement?', { danger: true, okLabel: 'Delete' })) { await DB.remove('announcements', b.dataset.d); U.toast('Deleted'); await load(); draw(); } });
  draw();
  if (App.pending === 'addAnn') { App.pending = null; form(); }
};

AnnSub.documents = async el => {
  let rows;
  const load = async () => rows = C.sortBy(await DB.list('documents'), 'uploaded_on', true);
  await load();
  const form = row => U.formModal({
    title: row ? 'Edit Document' : 'Add Document', size: 'lg',
    values: row ? { ...row, link: (row.file_url || '').startsWith('http') ? row.file_url : '', file_url: (row.file_url || '').startsWith('data:') ? row.file_url : '' } : { category: 'Other', uploaded_on: U.today() },
    fields: [
      { name: 'title', label: 'Document Title', required: true, full: true },
      { name: 'category', label: 'Category', type: 'select', options: C.DOC_CATEGORIES, required: true },
      { name: 'uploaded_on', label: 'Date', type: 'date', required: true },
      { name: 'description', label: 'Description', type: 'textarea', full: true },
      { name: 'file_url', label: 'Upload a file (PDF / image, max 700 KB)', type: 'file', maxKB: 700, nameField: 'file_name', fileName: row?.file_name, help: row && (row.file_url || '').startsWith('data:') ? 'Current file: ' + (row.file_name || 'attached') + ' (choose another to replace)' : 'Browser storage is limited - for big files use a link below.' },
      { name: 'link', label: '...or paste a link (Google Drive / OneDrive / website)', type: 'url', full: true, placeholder: 'https://' }],
    onSubmit: async d => {
      const url = d.link || d.file_url; if (!url) throw new Error('Please upload a file or paste a link.');
      const rec = { title: d.title, category: d.category, uploaded_on: d.uploaded_on, description: d.description, file_url: url, file_name: d.link ? null : d.file_name };
      if (row) await DB.update('documents', row.id, rec); else await DB.insert('documents', rec);
      U.toast('Document saved'); await load(); draw();
    }
  });
  const draw = () => {
    el.innerHTML = `<div class="card p-lav"><div class="toolbar"><div class="grow sumline">${rows.length} document(s) shared with members</div><button class="btn primary" id="add">${U.icon('plus', 16)} Add Document</button></div>${U.table([
      { label: 'Title', render: r => `<b>${U.esc(r.title)}</b>${r.description ? `<br><small>${U.esc(r.description)}</small>` : ''}` }, { label: 'Category', key: 'category' }, { label: 'Date', render: r => U.fmtDate(r.uploaded_on) },
      { label: 'Type', render: r => (r.file_url || '').startsWith('data:') ? 'File: ' + U.esc(r.file_name || '') : 'Link' },
      { label: '', cls: 'act', render: r => `<button class="btn sm" data-o="${r.id}">Open</button> <button class="btn sm" data-e="${r.id}">Edit</button> <button class="btn sm danger-o" data-d="${r.id}">Delete</button>` }], rows, { empty: 'No documents yet.' })}</div>`;
    el.querySelector('#add').onclick = () => form();
  };
  U.delegate(el, 'click', '[data-o]', b => C.openDoc(rows.find(x => x.id === b.dataset.o)));
  U.delegate(el, 'click', '[data-e]', b => form(rows.find(x => x.id === b.dataset.e)));
  U.delegate(el, 'click', '[data-d]', async b => { if (await U.confirm('Delete this document?', { danger: true, okLabel: 'Delete' })) { await DB.remove('documents', b.dataset.d); U.toast('Deleted'); await load(); draw(); } });
  draw();
};

AnnSub.messages = async el => {
  let rows, members;
  const load = async () => { [rows, members] = await Promise.all([DB.list('messages'), DB.list('members')]); rows = C.sortBy(rows, 'created_at', true); };
  await load();
  const draw = () => {
    const mb = C.byId(members);
    el.innerHTML = `<div class="card p-pink"><div class="sumline">${rows.length} message(s)</div>${U.table([
      { label: 'From', render: r => `<b>${U.esc(mb[r.member_id]?.name || '-')}</b><br><small>${U.esc(mb[r.member_id]?.mobile || '')}</small>` },
      { label: 'Subject', render: r => `<b>${U.esc(r.subject)}</b><br><small>${U.esc((r.message || '').slice(0, 70))}</small>` }, { label: 'Received', render: r => U.fmtDateTime(r.created_at) }, { label: 'Status', render: r => U.badge(r.status) },
      { label: '', cls: 'act', render: r => `<button class="btn sm primary" data-r="${r.id}">${r.reply ? 'View' : 'Reply'}</button> ${r.status !== 'Closed' ? `<button class="btn sm" data-c="${r.id}">Close</button>` : ''} <button class="btn sm danger-o" data-d="${r.id}">Delete</button>` }], rows, { empty: 'No messages from members.' })}</div>`;
  };
  U.delegate(el, 'click', '[data-r]', b => {
    const r = rows.find(x => x.id === b.dataset.r), who = mb => mb ? `${mb.name} (${mb.mobile})` : '-';
    U.formModal({
      title: 'Message from ' + U.esc(members.find(m => m.id === r.member_id)?.name || 'member'), submitLabel: 'Send Reply', values: r,
      fields: [{ name: 'x', label: 'Subject', full: true, readonly: true, default: r.subject }, { name: 'y', label: 'Message', type: 'textarea', full: true, readonly: true, default: r.message, rows: 4 }, { name: 'reply', label: 'Your reply', type: 'textarea', rows: 4, required: true, full: true }],
      onSubmit: async d => { await DB.update('messages', r.id, { reply: d.reply, status: 'Replied', replied_by: App.user.name, replied_at: new Date().toISOString() }); U.toast('Reply saved - the member can see it'); await load(); draw(); }
    });
  });
  U.delegate(el, 'click', '[data-c]', async b => { await DB.update('messages', b.dataset.c, { status: 'Closed' }); await load(); draw(); });
  U.delegate(el, 'click', '[data-d]', async b => { if (await U.confirm('Delete this message?', { danger: true, okLabel: 'Delete' })) { await DB.remove('messages', b.dataset.d); await load(); draw(); } });
  draw();
};

/* ======================= MEETING MANAGEMENT ======================= */
AdminPortal.render.meetings = async el => {
  let meets, att, members;
  const load = async () => { [meets, att, members] = await Promise.all([DB.list('meetings'), DB.list('meeting_attendance'), DB.list('members')]); };
  await load();
  el.innerHTML = `<div class="page-head"><h2>Meeting Management</h2><div class="actions"><button class="btn primary" id="add">${U.icon('plus', 16)} Schedule Meeting</button></div></div>
  <div class="card p-yellow"><div class="toolbar"><input id="q" class="inp grow" placeholder="Search meetings..."><select id="fs" class="inp"><option value="">All status</option><option>Scheduled</option><option>Completed</option><option>Cancelled</option></select></div><div id="tbl"></div></div>`;
  const draw = () => {
    const q = el.querySelector('#q').value.toLowerCase(), fs = el.querySelector('#fs').value, actN = members.filter(m => m.status === 'Active').length;
    const rows = C.sortBy(meets, 'meeting_date', true).filter(m => (!fs || m.status === fs) && (!q || (m.title + (m.venue || '')).toLowerCase().includes(q)));
    el.querySelector('#tbl').innerHTML = U.table([
      { label: 'Date & Time', render: r => `<b>${U.fmtDate(r.meeting_date)}</b><br><small>${U.fmtTime(r.meeting_time)}</small>` },
      { label: 'Title', render: r => `<b>${U.esc(r.title)}</b><br><small>${U.esc(r.meeting_type || '')}</small>` }, { label: 'Venue', render: r => U.esc(r.venue || '-') }, { label: 'Status', render: r => U.badge(r.status) },
      { label: 'Attendance', render: r => { const n = att.filter(a => a.meeting_id === r.id).length; return n ? `${n} / ${actN}` : '-'; } },
      { label: '', cls: 'act', render: r => `<button class="btn sm" data-a="${r.id}">Attendance</button> <button class="btn sm" data-e="${r.id}">Edit</button> <button class="btn sm danger-o" data-d="${r.id}">Delete</button>` }], rows, { empty: 'No meetings scheduled.' });
  };
  const done = async () => { await load(); draw(); };
  const form = row => U.formModal({
    title: row ? 'Edit Meeting' : 'Schedule Meeting', size: 'lg',
    values: row || { meeting_type: 'General Body', status: 'Scheduled', meeting_date: U.today(), meeting_time: '17:00', venue: 'Society Office, Bachupally' },
    fields: [
      { name: 'title', label: 'Meeting Title', required: true, full: true }, { name: 'meeting_type', label: 'Type', type: 'select', options: C.MEETING_TYPES, required: true },
      { name: 'status', label: 'Status', type: 'select', options: ['Scheduled', 'Completed', 'Cancelled'], required: true },
      { name: 'meeting_date', label: 'Date', type: 'date', required: true }, { name: 'meeting_time', label: 'Time', type: 'time' },
      { name: 'venue', label: 'Venue', full: true }, { name: 'agenda', label: 'Agenda', type: 'textarea', rows: 4, full: true },
      { name: 'minutes', label: 'Minutes / Decisions (after the meeting)', type: 'textarea', rows: 4, full: true },
      ...(row ? [] : [{ name: 'publish_ann', label: 'Also post this as an announcement to members', type: 'checkbox', default: true }])],
    onSubmit: async d => {
      const post = d.publish_ann; delete d.publish_ann;
      if (row) await DB.update('meetings', row.id, d); else await DB.insert('meetings', d);
      if (post) await DB.insert('announcements', { title: 'Meeting Notice: ' + d.title, category: 'Meeting', priority: 'Important', publish_date: U.today(), expiry_date: d.meeting_date, pinned: false, created_by: App.user.name, message: `${d.meeting_type} meeting on ${U.fmtDate(d.meeting_date)} ${d.meeting_time ? 'at ' + U.fmtTime(d.meeting_time) : ''}\nVenue: ${d.venue || '-'}\n\n${d.agenda ? 'Agenda:\n' + d.agenda : ''}` });
      U.toast('Meeting saved'); await done();
    }
  });
  const attendance = m => {
    const act = C.sortBy(members.filter(x => x.status === 'Active'), 'member_no'), present = new Set(att.filter(a => a.meeting_id === m.id).map(a => a.member_id));
    const mod = U.modal({
      title: 'Attendance - ' + U.esc(m.title), size: 'lg', footer: '<button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="sv">Save Attendance</button>',
      body: `<div class="toolbar"><input class="inp grow" id="aq" placeholder="Search member..."><button class="btn sm" id="all">Select all</button><button class="btn sm" id="none">Clear</button></div><p class="sumline" id="cnt"></p><div class="chk-list">${act.map(x => `<label class="chk-item" data-n="${U.esc((x.name + x.member_no).toLowerCase())}"><input type="checkbox" value="${x.id}" ${present.has(x.id) ? 'checked' : ''}> <span>${U.esc(x.member_no)} - ${U.esc(x.name)}</span></label>`).join('')}</div>`
    });
    const boxes = () => U.$$('input[type=checkbox]', mod.el), cnt = () => mod.el.querySelector('#cnt').textContent = `${boxes().filter(b => b.checked).length} present of ${act.length}`;
    cnt(); mod.el.addEventListener('change', cnt);
    mod.el.querySelector('#all').onclick = () => { U.$$('.chk-item', mod.el).filter(l => l.style.display !== 'none').forEach(l => l.querySelector('input').checked = true); cnt(); };
    mod.el.querySelector('#none').onclick = () => { boxes().forEach(b => b.checked = false); cnt(); };
    mod.el.querySelector('#aq').oninput = e => { const q = e.target.value.toLowerCase(); U.$$('.chk-item', mod.el).forEach(l => l.style.display = l.dataset.n.includes(q) ? '' : 'none'); };
    mod.el.querySelector('#sv').onclick = async () => {
      await DB.removeWhere('meeting_attendance', { meeting_id: m.id });
      for (const b of boxes().filter(b => b.checked)) await DB.insert('meeting_attendance', { meeting_id: m.id, member_id: b.value });
      U.toast('Attendance saved'); mod.close(); await done();
    };
  };
  el.querySelector('#add').onclick = () => form();
  ['#q', '#fs'].forEach(s => el.querySelector(s).addEventListener('input', draw));
  U.delegate(el, 'click', '[data-e]', b => form(meets.find(x => x.id === b.dataset.e)));
  U.delegate(el, 'click', '[data-a]', b => attendance(meets.find(x => x.id === b.dataset.a)));
  U.delegate(el, 'click', '[data-d]', async b => { if (await U.confirm('Delete this meeting and its attendance record?', { danger: true, okLabel: 'Delete' })) { await DB.removeWhere('meeting_attendance', { meeting_id: b.dataset.d }); await DB.remove('meetings', b.dataset.d); U.toast('Deleted'); done(); } });
  draw();
  if (App.pending === 'addMeeting') { App.pending = null; form(); }
};

/* ======================= REPORTS & EXPORTS ======================= */
AdminPortal.reportSub = 'reports';
const REPORTS = [
  {
    id: 'members', title: 'Member Directory', desc: 'All members with contact details', filters: [{ name: 'status', label: 'Status', type: 'select', options: C.STATUSES }],
    build: async f => {
      const m = C.sortBy((await DB.list('members')).filter(x => !f.status || x.status === f.status), 'member_no');
      return { headers: ['Member No', 'Name', 'Father/Spouse', 'Gender', 'DOB', 'Mobile', 'Email', 'Type', 'Status', 'Joined', 'Address'], rows: m.map(x => [x.member_no, x.name, x.father_spouse_name, x.gender, x.dob, x.mobile, x.email, x.membership_type, x.status, x.joined_on, x.address]) };
    }
  },
  {
    id: 'family', title: 'Family Details', desc: 'Family members of every member', filters: [],
    build: async () => {
      const [m, f] = await Promise.all([DB.list('members'), DB.list('family_members')]); const mb = C.byId(m);
      const rows = f.sort((a, b) => (mb[a.member_id]?.member_no || '') > (mb[b.member_id]?.member_no || '') ? 1 : -1).map(x => [mb[x.member_id]?.member_no, mb[x.member_id]?.name, x.name, x.relation, x.gender, x.dob, U.age(x.dob), x.blood_group, x.mobile]);
      return { headers: ['Member No', 'Member', 'Family Member', 'Relation', 'Gender', 'DOB', 'Age', 'Blood Group', 'Mobile'], rows };
    }
  },
  {
    id: 'dues', title: 'Outstanding Dues', desc: 'Unpaid / partly paid subscriptions', filters: [{ name: 'period', label: 'Month (optional)', type: 'month' }, { name: 'overdue', label: 'Only overdue', type: 'checkbox' }],
    build: async f => {
      const [m, s, p] = await Promise.all([DB.list('members'), DB.list('subscriptions'), DB.list('payments')]); const mb = C.byId(m);
      const rows = C.enrichSubs(s, p).filter(x => x.balance > 0 && (!f.period || x.period === f.period) && (!f.overdue || x.status === 'Overdue')).sort((a, b) => (mb[a.member_id]?.member_no || '') > (mb[b.member_id]?.member_no || '') ? 1 : -1);
      const out = rows.map(x => [mb[x.member_id]?.member_no, mb[x.member_id]?.name, mb[x.member_id]?.mobile, C.periodLabel(x.period), x.due_date, x.amount, x.paid, x.balance, x.status]);
      out.push(['', 'TOTAL', '', '', '', sum(rows, r => r.amount), sum(rows, r => r.paid), sum(rows, r => r.balance), '']);
      return { headers: ['Member No', 'Name', 'Mobile', 'Period', 'Due Date', 'Amount', 'Paid', 'Balance', 'Status'], rows: out };
    }
  },
  {
    id: 'collection', title: 'Payment Collection', desc: 'Receipts between two dates', filters: [{ name: 'from', label: 'From', type: 'date' }, { name: 'to', label: 'To', type: 'date' }, { name: 'mode', label: 'Mode', type: 'select', options: C.PAY_MODES }, { name: 'purpose', label: 'Purpose', type: 'select', options: C.PAY_PURPOSES }],
    build: async f => {
      const [m, p] = await Promise.all([DB.list('members'), DB.list('payments')]); const mb = C.byId(m);
      const rows = C.sortBy(p.filter(x => (!f.from || x.payment_date >= f.from) && (!f.to || x.payment_date <= f.to) && (!f.mode || x.mode === f.mode) && (!f.purpose || x.purpose === f.purpose)), 'payment_date');
      const out = rows.map(x => [x.receipt_no, x.payment_date, mb[x.member_id]?.member_no, mb[x.member_id]?.name, x.purpose, x.mode, x.reference_no, x.amount]);
      out.push(['', '', '', 'TOTAL', '', '', '', sum(rows, r => r.amount)]);
      return { headers: ['Receipt No', 'Date', 'Member No', 'Member', 'Purpose', 'Mode', 'Reference', 'Amount'], rows: out };
    }
  },
  {
    id: 'ledger', title: 'Member-wise Subscription Summary', desc: 'Billed vs paid vs balance per member', filters: [],
    build: async () => {
      const [m, s, p] = await Promise.all([DB.list('members'), DB.list('subscriptions'), DB.list('payments')]); const es = C.enrichSubs(s, p);
      const rows = C.sortBy(m, 'member_no').map(x => { const e = es.filter(y => y.member_id === x.id); return [x.member_no, x.name, x.mobile, sum(e, y => y.amount), sum(e, y => y.paid), sum(e, y => Math.max(0, y.balance))]; });
      rows.push(['', 'TOTAL', '', sum(rows, r => r[3]), sum(rows, r => r[4]), sum(rows, r => r[5])]);
      return { headers: ['Member No', 'Name', 'Mobile', 'Total Billed', 'Total Paid', 'Balance'], rows };
    }
  },
  {
    id: 'meetings', title: 'Meeting Attendance', desc: 'Summary of all meetings, or member-wise for one meeting', filters: [{ name: 'meeting', label: 'Meeting', type: 'select', options: 'MEETINGS' }],
    build: async f => {
      const [mt, at, m] = await Promise.all([DB.list('meetings'), DB.list('meeting_attendance'), DB.list('members')]); const act = C.sortBy(m.filter(x => x.status === 'Active'), 'member_no');
      if (f.meeting) { const pres = new Set(at.filter(a => a.meeting_id === f.meeting).map(a => a.member_id)); return { headers: ['Member No', 'Name', 'Mobile', 'Attendance'], rows: act.map(x => [x.member_no, x.name, x.mobile, pres.has(x.id) ? 'Present' : 'Absent']) }; }
      return { headers: ['Date', 'Meeting', 'Type', 'Status', 'Present', 'Absent'], rows: C.sortBy(mt, 'meeting_date', true).map(x => { const n = at.filter(a => a.meeting_id === x.id).length; return [x.meeting_date, x.title, x.meeting_type, x.status, n, n ? act.length - n : '']; }) };
    }
  }
];

AdminPortal.render.reports = async el => {
  el.innerHTML = `<div class="page-head"><h2>Reports and Exports</h2></div><div class="subtabs"><button class="${AdminPortal.reportSub === 'reports' ? 'on' : ''}" data-sub="reports">Reports</button><button class="${AdminPortal.reportSub === 'settings' ? 'on' : ''}" data-sub="settings">Settings, Admins &amp; Backup</button></div><div id="sub"></div>`;
  const inner = document.createElement('div'); el.querySelector('#sub').appendChild(inner);
  U.delegate(el, 'click', '[data-sub]', b => { AdminPortal.reportSub = b.dataset.sub; App.rerender(); });
  await (AdminPortal.reportSub === 'reports' ? ReportsUI : SettingsUI)(inner);
};

const ReportsUI = async el => {
  const meetings = await DB.list('meetings');
  el.innerHTML = `<div class="report-list">${REPORTS.map(r => `<button class="card p-blue rep-card" data-rep="${r.id}"><b>${r.title}</b><small>${r.desc}</small></button>`).join('')}</div><div id="rep"></div>`;
  U.delegate(el, 'click', '[data-rep]', b => {
    U.$$('.rep-card', el).forEach(x => x.classList.toggle('sel', x === b));
    const def = REPORTS.find(r => r.id === b.dataset.rep), box = el.querySelector('#rep'); let last = null;
    const flds = def.filters.map(f => f.options === 'MEETINGS' ? { ...f, options: C.sortBy(meetings, 'meeting_date', true).map(m => ({ value: m.id, label: `${U.fmtDate(m.meeting_date)} - ${m.title}` })) } : f);
    box.innerHTML = `<div class="card p-green"><div class="rep-head"><h3 class="card-title">${def.title}</h3><div class="actions"><button class="btn sm" id="csv">CSV</button><button class="btn sm" id="xls">Excel</button><button class="btn sm primary" id="prt">Print / PDF</button></div></div>
      <form id="rf" class="toolbar">${flds.map(f => U.field(f)).join('')}<button class="btn primary" type="submit">Show Report</button></form><div id="out"></div></div>`;
    const run = async () => {
      const f = U.readForm(box.querySelector('#rf')); last = await def.build(f);
      box.querySelector('#out').innerHTML = `<p class="sumline">${last.rows.length} row(s)</p>` + U.table(last.headers.map((h, i) => ({ label: h, render: r => { const v = r[i]; return typeof v === 'number' && /amount|paid|balance|billed|principal|interest|payable/i.test(h) ? U.money(v) : U.esc(v ?? ''); } })), last.rows, { empty: 'No data for the selected filters.' });
    };
    box.querySelector('#rf').onsubmit = e => { e.preventDefault(); run(); };
    const need = () => { if (!last) { U.toast('Click "Show Report" first', 'error'); return false; } return true; };
    box.querySelector('#csv').onclick = () => need() && U.download(def.id + '_report.csv', U.csv(last.headers, last.rows), 'text/csv');
    box.querySelector('#xls').onclick = () => need() && U.download(def.id + '_report.xls', U.xls(def.title, last.headers, last.rows), 'application/vnd.ms-excel');
    box.querySelector('#prt').onclick = () => need() && U.printHTML(`<div class="rep"><div class="r-head"><img src="assets/logo.png" width="60" height="60" alt=""><div><h1>${U.esc(App.settings.society_name)}</h1><p>Regd. No: ${U.esc(App.settings.reg_no)} | ${U.esc(App.settings.address)} | Cell: ${U.esc(App.settings.phone)}</p></div></div><h2>${def.title}</h2><table><thead><tr>${last.headers.map(h => `<th>${U.esc(h)}</th>`).join('')}</tr></thead><tbody>${last.rows.map(r => `<tr>${r.map(c => `<td>${U.esc(c ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table><p class="r-foot">Generated on ${U.fmtDateTime(new Date().toISOString())} by ${U.esc(App.user.name)}</p></div>`, def.title);
    run(); box.scrollIntoView({ behavior: 'smooth' });
  });
};

const SettingsUI = async el => {
  const admins = await DB.list('admins'), s = App.settings, local = DB.name === 'local';
  el.innerHTML = `
  <div class="grid-2">
   <div class="card p-blue"><h3 class="card-title">Society Details &amp; Defaults</h3><form id="sf" class="form-grid">${U.fields([
    { name: 'society_name', label: 'Society Name', required: true, full: true }, { name: 'reg_no', label: 'Registration No', required: true }, { name: 'phone', label: 'Office Phone', required: true },
    { name: 'address', label: 'Address', type: 'textarea', full: true, required: true }, { name: 'email', label: 'Email', type: 'email' },
    { name: 'default_monthly_subscription', label: 'Default Monthly Subscription (\u20B9)', type: 'number', min: 0, required: true },
    { name: 'member_prefix', label: 'Membership No prefix', required: true }, { name: 'receipt_prefix', label: 'Receipt No prefix', required: true },
    { section: 'UPI payment details (shown to members)' },
    { name: 'upi_id', label: 'UPI ID', required: true, help: 'Example: 9030268714@ybl', pattern: '[\\w.\\-]{2,}@[A-Za-z]{2,}' }, { name: 'upi_name', label: 'Payee name shown in UPI app', required: true }], s)}
    <div class="fg full"><label>UPI QR code image</label><div class="photo-row"><img class="upi-qr sm" id="qrPrev" src="${U.esc(C.upi().qr)}" alt="QR"><div><input type="file" id="qrFile" accept="image/*"><small>Upload your own QR image (a screenshot from PhonePe / Google Pay is fine). Without one, the app uses a QR made from the UPI ID above.</small><br><button type="button" class="btn sm" id="qrReset">Use the default QR</button></div><input type="hidden" name="upi_qr_url" value="${U.esc(s.upi_qr_url || '')}"></div></div>
    <div class="fg full"><button class="btn primary" type="submit">Save Settings</button></div></form></div>
   <div class="card p-peach"><div class="rep-head"><h3 class="card-title">Administrators</h3><button class="btn sm primary" id="addA">${U.icon('plus', 14)} Add Admin</button></div>${U.table([
    { label: 'Name', render: r => `${U.avatar(r, 'sm')} <b>${U.esc(r.name)}</b><br><small>${U.esc(r.designation || '')}</small>` }, { label: 'Mobile', key: 'mobile' }, { label: 'Status', render: r => U.badge(r.is_active === false ? 'Inactive' : 'Active') + (r.is_permanent ? ' <span class="badge info" title="Cannot be deleted or deactivated">Permanent</span>' : '') },
    { label: '', cls: 'act', render: r => `<button class="btn sm" data-ea="${r.id}">Edit</button> ${r.id !== App.user.id && !r.is_permanent ? `<button class="btn sm danger-o" data-da="${r.id}">Delete</button>` : ''}` }], admins)}</div>
  </div>
  ${local ? `<div class="card p-yellow"><h3 class="card-title">Backup &amp; Data (browser storage)</h3>
    <p class="small">Data is stored only in <b>this browser on this device</b>. Download a backup regularly. You can restore it on another device or browser.</p>
    <div class="row-btns"><button class="btn primary" id="bk">${U.icon('download', 16)} Download Backup (JSON)</button><label class="btn ghost-d">Restore Backup<input type="file" id="rs" accept=".json" hidden></label><button class="btn ghost-d" id="demo">Load Demo Data</button><button class="btn danger-o" id="wipe">Erase All Data</button></div></div>` : ''}`;
  el.querySelector('#sf').onsubmit = async e => { e.preventDefault(); const d = U.readForm(e.target); try { App.settings = await DB.settings.save(d); App.renderBrand(); U.toast('Settings saved'); } catch (er) { U.toast(er.message, 'error'); } };
  el.querySelector('#qrFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const url = await U.resizeKeep(f, 700); el.querySelector('#qrPrev').src = url; el.querySelector('[name=upi_qr_url]').value = url; U.toast('QR selected - click Save Settings'); } catch (er) { U.toast('That file is not a valid image.', 'error'); }
  };
  el.querySelector('#qrReset').onclick = () => { el.querySelector('[name=upi_qr_url]').value = ''; el.querySelector('#qrPrev').src = 'assets/upi-qr.png'; U.toast('Default QR will be used - click Save Settings'); };
  const adminForm = a => U.formModal({
    title: a ? 'Edit Administrator' : 'Add Administrator', values: a ? { ...a } : { is_active: true, show_in_contacts: true, designation: 'Executive Member' },
    fields: [{ name: 'photo_url', label: 'Photo', type: 'photo' }, { name: 'name', label: 'Name', required: true }, { name: 'designation', label: 'Designation', type: 'select', options: C.DESIGNATIONS, required: true }, { name: 'mobile', label: 'Mobile (Login ID)', type: 'tel', required: true, readonly: !!a?.is_permanent, help: a?.is_permanent ? 'Permanent administrator - the mobile number cannot be changed' : '', ...C.digits }, { name: 'email', label: 'Email', type: 'email' },
    { name: 'show_in_contacts', label: 'Show in members\' "Contact Administrators"', type: 'checkbox' }, { name: 'is_active', label: 'Account active', type: 'checkbox', disabled: !!a?.is_permanent },
    { name: 'password', label: a ? 'Reset Password (leave blank to keep)' : 'Initial Password', required: !a, minlength: 6, full: true }],
    onSubmit: async d => {
      if (admins.some(x => x.mobile === d.mobile && x.id !== a?.id)) throw new Error('This mobile number is already used by another administrator.');
      if (a && a.id === App.user.id && !d.is_active) throw new Error('You cannot deactivate your own account.');
      const pw = d.password; delete d.password;
      if (a) { await DB.update('admins', a.id, d); if (pw) await DB.auth.setPassword('admin', a.id, pw); } else { const r = await DB.insert('admins', d); await DB.auth.setPassword('admin', r.id, pw); }
      U.toast('Administrator saved'); App.rerender();
    }
  });
  el.querySelector('#addA').onclick = () => adminForm();
  U.delegate(el, 'click', '[data-ea]', b => adminForm(admins.find(x => x.id === b.dataset.ea)));
  U.delegate(el, 'click', '[data-da]', async b => {
    const target = admins.find(x => x.id === b.dataset.da);
    if (target?.is_permanent) return U.alert('This is a permanent administrator and cannot be deleted.');
    if (admins.length < 2) return U.alert('At least one administrator is required.');
    if (await U.confirm('Delete this administrator?', { danger: true, okLabel: 'Delete' })) { await DB.remove('admins', b.dataset.da); await DB.auth.deleteLogin('admin', b.dataset.da); U.toast('Deleted'); App.rerender(); }
  });
  if (local) {
    el.querySelector('#bk').onclick = async () => U.download(`ytccms-backup-${U.today()}.json`, JSON.stringify(await DB.exportAll()), 'application/json');
    el.querySelector('#rs').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      if (!await U.confirm('Restoring will REPLACE all current data in this browser with the backup. Continue?', { danger: true, okLabel: 'Restore' })) return;
      try { await DB.importAll(JSON.parse(await f.text())); U.toast('Backup restored. Reloading...'); setTimeout(() => location.reload(), 900); } catch (er) { U.toast(er.message, 'error'); }
    };
    el.querySelector('#demo').onclick = async () => { if (await U.confirm('Add sample members, payments and announcements for testing? (Demo members use password <b>Member@123</b>)', { okLabel: 'Load Demo Data' })) { await seedDemo(); U.toast('Demo data loaded'); App.rerender(); } };
    el.querySelector('#wipe').onclick = async () => {
      if (!await U.confirm('This permanently deletes ALL members, payments and data in this browser. Download a backup first!', { danger: true, okLabel: 'Continue' })) return;
      const m = U.modal({ title: 'Type DELETE to confirm', size: 'sm', body: '<input class="inp" id="cf" style="width:100%" placeholder="DELETE">', footer: '<button class="btn ghost" data-close>Cancel</button><button class="btn danger" id="ok">Erase Everything</button>' });
      m.el.querySelector('#ok').onclick = async () => { if (m.el.querySelector('#cf').value !== 'DELETE') return U.toast('Type DELETE exactly', 'error'); await DB.resetAll(); location.reload(); };
    };
  }
};
