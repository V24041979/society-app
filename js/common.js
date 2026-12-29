/* ==========================================================================
   common.js - shared business logic & forms used by BOTH portals
   ========================================================================== */
const App = { role: null, user: null, settings: null, pending: null };
const C = {};

C.MEMBER_TYPES = ['Ordinary', 'Life', 'Honorary'];
C.STATUSES = ['Active', 'Inactive', 'Suspended'];
C.BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
C.RELATIONS = ['Spouse', 'Son', 'Daughter', 'Father', 'Mother', 'Brother', 'Sister', 'Grandfather', 'Grandmother', 'Son-in-law', 'Daughter-in-law', 'Grandchild', 'Other'];
C.PAY_MODES = ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Other'];
C.PAY_PURPOSES = ['Subscription', 'Donation', 'Building Fund', 'Fine', 'Other'];
C.ANN_CATEGORIES = ['General', 'Event', 'Prayer', 'Meeting', 'Financial', 'Urgent'];
C.DOC_CATEGORIES = ['Registration', 'Bye-laws', 'Meeting Minutes', 'Financial Statement', 'Forms', 'Other'];
C.MEETING_TYPES = ['General Body', 'Committee', 'Special', 'AGM', 'Prayer Meeting'];
C.OCCUPATIONS = ['Agriculture / Farmer', 'Agricultural Labourer', 'Daily Wage Worker', 'Construction Worker / Mason', 'Driver', 'Auto / Taxi Driver', 'Teacher', 'Government Employee', 'Private Employee', 'Business / Shop Owner', 'Self Employed', 'Tailor', 'Electrician / Plumber', 'Nurse / Healthcare Worker', 'Pastor / Church Worker', 'Security Guard', 'Homemaker', 'Retired', 'Unemployed', 'Student'];
C.OCC_EDU = ['Child (below school age)', 'Student - School (up to 10th)', 'Student - Intermediate / Junior College', 'Student - Degree', 'Student - Post Graduate', 'Student - Diploma / ITI', 'Student - Professional (Engineering / Medical / Nursing)', ...C.OCCUPATIONS.filter(x => x !== 'Student')];
C.DESIGNATIONS = ['President', 'Vice President', 'Secretary', 'Joint Secretary', 'Treasurer', 'Executive Member', 'Admin'];

C.periodLabel = p => {
  if (/^\d{4}-\d{2}$/.test(p || '')) { const [y, m] = p.split('-'); return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m - 1] + ' ' + y; }
  return p || '-';
};

/** subscription status from amount / paid / due date */
C.subStatus = (s, paid) => {
  const bal = s.amount - paid, late = s.due_date && s.due_date < U.today();
  if (bal <= 0) return 'Paid';
  if (late) return 'Overdue';
  return paid > 0 ? 'Partial' : 'Pending';
};
/** adds paid / balance / status to subscription rows */
C.enrichSubs = (subs, payments) => {
  const paidBy = {}; payments.forEach(p => { if (p.subscription_id) paidBy[p.subscription_id] = (paidBy[p.subscription_id] || 0) + Number(p.amount || 0); });
  return subs.map(s => { const paid = paidBy[s.id] || 0; return { ...s, paid, balance: s.amount - paid, status: C.subStatus(s, paid) }; });
};
C.nextMemberNo = members => {
  const pre = App.settings.member_prefix || 'MEM';
  const max = members.reduce((m, x) => { const n = parseInt(String(x.member_no || '').split('-').pop(), 10); return isNaN(n) ? m : Math.max(m, n); }, 0);
  return `${pre}-${String(max + 1).padStart(3, '0')}`;
};
C.nextReceiptNo = (payments, date) => {
  const pre = App.settings.receipt_prefix || 'RCT', y = (date || U.today()).slice(0, 4), key = `${pre}-${y}-`;
  const max = payments.reduce((m, p) => { if (!String(p.receipt_no || '').startsWith(key)) return m; const n = parseInt(p.receipt_no.slice(key.length), 10); return isNaN(n) ? m : Math.max(m, n); }, 0);
  return key + String(max + 1).padStart(4, '0');
};
C.sortBy = (arr, key, desc = false) => [...arr].sort((a, b) => { const x = a[key] ?? '', y = b[key] ?? ''; return (x > y ? 1 : x < y ? -1 : 0) * (desc ? -1 : 1); });
C.byId = arr => Object.fromEntries(arr.map(x => [x.id, x]));
C.dl = pairs => `<dl class="dl">${pairs.map(([k, v]) => `<div><dt>${k}</dt><dd>${v === undefined || v === null || v === '' ? '-' : v}</dd></div>`).join('')}</dl>`;
C.digits = { pattern: '[6-9][0-9]{9}', maxlength: 10, inputmode: 'numeric', title: 'Enter a valid 10-digit mobile number' };

/* ---------- member form ---------- */
C.memberFields = (isNew, adminMode = true) => {
  const f = [
    { section: 'Personal Details' },
    { name: 'photo_url', label: 'Photo', type: 'photo' },
    { name: 'name', label: 'Full Name', required: true, readonly: !adminMode },
    { name: 'father_spouse_name', label: 'Father / Spouse Name', readonly: !adminMode },
    { name: 'gender', label: 'Gender', type: 'select', options: ['Male', 'Female', 'Other'], required: true },
    { name: 'dob', label: 'Date of Birth', type: 'date' },
    { name: 'marital_status', label: 'Marital Status', type: 'select', options: ['Single', 'Married', 'Widowed', 'Other'] },
    { name: 'blood_group', label: 'Blood Group', type: 'select', options: C.BLOOD },
    { name: 'occupation', label: 'Occupation', type: 'combo', options: C.OCCUPATIONS },
    { section: 'Contact Details' },
    { name: 'mobile', label: 'Mobile No (Login ID)', type: 'tel', required: true, readonly: !adminMode, help: adminMode ? 'Member logs in with this number' : '', ...C.digits },
    { name: 'alt_mobile', label: 'Alternate Mobile', type: 'tel', ...C.digits },
    { name: 'email', label: 'Email', type: 'email' },
    { name: 'address', label: 'Residential Address', type: 'textarea', full: true, required: true },
    { name: 'emergency_contact_name', label: 'Emergency Contact Name' },
    { name: 'emergency_contact_phone', label: 'Emergency Contact Phone', type: 'tel', ...C.digits }
  ];
  if (adminMode) f.push(
    { section: 'Membership Details' },
    { name: 'member_no', label: 'Membership No', required: true },
    { name: 'joined_on', label: 'Date of Joining', type: 'date', required: true },
    { name: 'membership_type', label: 'Membership Type', type: 'select', options: C.MEMBER_TYPES, required: true },
    { name: 'monthly_subscription', label: 'Monthly Subscription (\u20B9)', type: 'number', min: 0, step: '1', required: true },
    { name: 'status', label: 'Status', type: 'select', options: C.STATUSES, required: true },
    { name: 'remarks', label: 'Remarks', type: 'textarea', full: true },
    { section: 'Login' },
    { name: 'password', label: isNew ? 'Initial Password' : 'Reset Password', required: isNew, minlength: 6, help: isNew ? 'Min 6 characters. Share with the member; they can change it after login.' : 'Leave blank to keep the current password.', full: true }
  );
  return f;
};

C.memberView = async id => {
  const [m, fam, subs, pays] = await Promise.all([DB.get('members', id), DB.list('family_members', { member_id: id }), DB.list('subscriptions', { member_id: id }), DB.list('payments', { member_id: id })]);
  if (!m) return;
  const es = C.enrichSubs(subs, pays), due = es.reduce((a, s) => a + Math.max(0, s.balance), 0);
  U.modal({
    title: 'Member Details', size: 'lg', footer: '<button class="btn primary" data-close>Close</button>', body: `
    <div class="view-head">${U.avatar(m, 'xl')}<div><h3>${U.esc(m.name)}</h3><p>${U.esc(m.member_no)} &middot; ${U.esc(m.membership_type || '')} ${U.badge(m.status || 'Active')}</p></div></div>
    ${C.dl([['Father / Spouse', U.esc(m.father_spouse_name)], ['Gender', U.esc(m.gender)], ['Date of Birth', U.fmtDate(m.dob) + (m.dob ? ` (${U.age(m.dob)} yrs)` : '')], ['Marital Status', U.esc(m.marital_status)], ['Blood Group', U.esc(m.blood_group)], ['Occupation', U.esc(m.occupation)],
    ['Mobile', U.esc(m.mobile)], ['Alternate Mobile', U.esc(m.alt_mobile)], ['Email', U.esc(m.email)], ['Address', U.esc(m.address)], ['Emergency Contact', U.esc([m.emergency_contact_name, m.emergency_contact_phone].filter(Boolean).join(' - '))],
    ['Joined On', U.fmtDate(m.joined_on)], ['Monthly Subscription', U.money(m.monthly_subscription)], ['Outstanding Dues', `<b>${U.money(due)}</b>`], ['Remarks', U.esc(m.remarks)]])}
    <h4 class="fsec">Family Members (${fam.length})</h4>
    ${U.table([{ label: 'Name', key: 'name' }, { label: 'Relation', key: 'relation' }, { label: 'Gender', key: 'gender' }, { label: 'Age', render: r => r.dob ? U.age(r.dob) : '-' }, { label: 'Mobile', render: r => U.esc(r.mobile || '-') }], fam, { empty: 'No family members added.' })}`
  });
};

/* ---------- family form ---------- */
C.familyFields = (members) => [
  ...(members ? [{ name: 'member_id', label: 'Society Member', type: 'select', required: true, full: true, options: members.map(m => ({ value: m.id, label: `${m.member_no} - ${m.name}` })) }] : []),
  { name: 'name', label: 'Full Name', required: true },
  { name: 'relation', label: 'Relation to Member', type: 'select', options: C.RELATIONS, required: true },
  { name: 'gender', label: 'Gender', type: 'select', options: ['Male', 'Female', 'Other'], required: true },
  { name: 'dob', label: 'Date of Birth', type: 'date' },
  { name: 'marital_status', label: 'Marital Status', type: 'select', options: ['Single', 'Married', 'Widowed', 'Other'] },
  { name: 'blood_group', label: 'Blood Group', type: 'select', options: C.BLOOD },
  { name: 'occupation', label: 'Occupation / Education', type: 'combo', options: C.OCC_EDU },
  { name: 'mobile', label: 'Mobile', type: 'tel', ...C.digits },
  { name: 'remarks', label: 'Remarks', type: 'textarea', full: true }
];
/** opens add/edit family form. opts: {row, memberId (fixed), members (choose), onDone} */
C.familyForm = ({ row, memberId, members, onDone }) => U.formModal({
  title: row ? 'Edit Family Member' : 'Add Family Member', fields: C.familyFields(memberId ? null : members), values: row || { member_id: memberId },
  onSubmit: async d => {
    if (memberId) d.member_id = memberId;
    if (row) await DB.update('family_members', row.id, d); else await DB.insert('family_members', d);
    U.toast('Family member saved'); onDone && await onDone();
  }
});

/* ---------- change password ---------- */
C.changePassword = (force = false) => U.formModal({
  title: force ? 'Please set a new password' : 'Change Password', submitLabel: 'Update Password', size: 'sm',
  fields: [
    { name: 'old', label: 'Current Password', type: 'password', required: true, full: true, autocomplete: 'current-password' },
    { name: 'new1', label: 'New Password (min 6 characters)', type: 'password', required: true, minlength: 6, full: true, autocomplete: 'new-password' },
    { name: 'new2', label: 'Confirm New Password', type: 'password', required: true, full: true, autocomplete: 'new-password' }],
  onSubmit: async d => {
    if (d.new1.length < 6) throw new Error('New password must have at least 6 characters.');
    if (d.new1 !== d.new2) throw new Error('New passwords do not match.');
    await DB.auth.changePassword(App.role, App.user.id, d.old, d.new1);
    U.toast('Password changed successfully');
  }
});

/* ---------- payment form (admin) ---------- */
C.paymentForm = async ({ row, memberId, subId, onDone }) => {
  const [members, subs, pays] = await Promise.all([DB.list('members'), DB.list('subscriptions'), DB.list('payments')]);
  members.sort((a, b) => (a.member_no > b.member_no ? 1 : -1));
  let sub0 = subId ? subs.find(s => s.id === subId) : null;
  const vals = row ? { ...row } : { receipt_no: C.nextReceiptNo(pays), payment_date: U.today(), mode: 'Cash', purpose: sub0 ? 'Subscription' : 'Subscription', member_id: memberId || (sub0 && sub0.member_id), subscription_id: subId };
  const subOptions = mid => {
    const ex = C.enrichSubs(subs.filter(s => s.member_id === mid), pays.filter(p => !row || p.id !== row.id));
    return ex.filter(s => s.balance > 0 || (row && s.id === row.subscription_id)).sort((a, b) => a.period > b.period ? 1 : -1)
      .map(s => ({ value: s.id, label: `${C.periodLabel(s.period)}${s.description ? ' - ' + s.description : ''} (Balance ${U.money(s.balance)})`, bal: s.balance }));
  };
  const m = U.formModal({
    title: row ? 'Edit Payment' : 'Record Payment', size: 'lg', values: vals,
    fields: [
      { name: 'receipt_no', label: 'Receipt No', required: true },
      { name: 'payment_date', label: 'Payment Date', type: 'date', required: true },
      { name: 'member_id', label: 'Member', type: 'select', required: true, full: true, id: 'pf_member', options: members.map(x => ({ value: x.id, label: `${x.member_no} - ${x.name}` })) },
      { name: 'purpose', label: 'Purpose', type: 'select', options: C.PAY_PURPOSES, required: true, id: 'pf_purpose' },
      { name: 'subscription_id', label: 'Against Subscription (optional)', type: 'select', id: 'pf_sub', options: vals.member_id ? subOptions(vals.member_id) : [] },
      { name: 'amount', label: 'Amount (\u20B9)', type: 'number', min: 1, step: '0.01', required: true, id: 'pf_amt' },
      { name: 'mode', label: 'Payment Mode', type: 'select', options: C.PAY_MODES, required: true },
      { name: 'reference_no', label: 'Reference / Txn / Cheque No' },
      { name: 'remarks', label: 'Remarks', type: 'textarea', full: true }],
    onSubmit: async d => {
      if (d.subscription_id) {
        const opt = subOptions(d.member_id).find(o => o.value === d.subscription_id);
        if (opt && d.amount > opt.bal + 0.001) throw new Error(`Amount exceeds the balance of ${U.money(opt.bal)} for this subscription.`);
        d.purpose = 'Subscription';
      }
      if (pays.some(p => p.receipt_no === d.receipt_no && (!row || p.id !== row.id))) throw new Error('This receipt number already exists.');
      if (row) await DB.update('payments', row.id, d);
      else { d.received_by = App.user.name; const p = await DB.insert('payments', d); U.toast('Payment recorded'); onDone && await onDone(); if (await U.confirm('Payment saved. Print the receipt now?', { okLabel: 'Print Receipt' })) C.printReceipt(p.id); return; }
      U.toast('Payment updated'); onDone && await onDone();
    },
    onOpen: (mm, form) => {
      form.querySelector('button[type=submit]').insertAdjacentHTML('beforebegin', `<div class="fg full"><button type="button" class="btn sm" id="pfqr">${U.icon('card', 14)} Show UPI QR for this amount</button></div>`);
      form.querySelector('#pfqr').onclick = () => C.showQR({ amount: +form.querySelector('#pf_amt').value || 0, note: 'Society payment' });
      const sel = form.querySelector('#pf_member'), sub = form.querySelector('#pf_sub'), amt = form.querySelector('#pf_amt'), pur = form.querySelector('#pf_purpose');
      const fill = () => { const cur = sub.value; sub.innerHTML = '<option value="">-- None --</option>' + U.optHtml(subOptions(sel.value), cur); };
      if (!vals.member_id) sub.innerHTML = '<option value="">-- None --</option>';
      sel.onchange = () => { fill(); sub.value = ''; };
      sub.onchange = () => { const o = subOptions(sel.value).find(x => x.value === sub.value); if (o) { amt.value = o.bal; pur.value = 'Subscription'; } };
      if (vals.member_id) { sub.innerHTML = '<option value="">-- None --</option>' + U.optHtml(subOptions(vals.member_id), vals.subscription_id); if (sub0 && !row) { amt.value = subOptions(vals.member_id).find(o => o.value === subId)?.bal || ''; } }
      if (row) amt.value = row.amount;
    }
  });
  return m;
};

/* ---------- receipt ---------- */
C.printReceipt = async id => {
  const p = await DB.get('payments', id); if (!p) return;
  const [m, sub] = await Promise.all([DB.get('members', p.member_id), p.subscription_id ? DB.get('subscriptions', p.subscription_id) : null]);
  const s = App.settings;
  U.printHTML(`<div class="receipt">
    <div class="r-head"><img src="assets/logo.png" width="70" height="70" alt=""><div><h1>${U.esc(s.society_name)}</h1><p>Regd. No: ${U.esc(s.reg_no)}</p><p>${U.esc(s.address)}</p><p>Cell: ${U.esc(s.phone)}</p></div></div>
    <h2>PAYMENT RECEIPT</h2>
    <table class="r-meta"><tr><td><b>Receipt No:</b> ${U.esc(p.receipt_no)}</td><td class="right"><b>Date:</b> ${U.fmtDate(p.payment_date)}</td></tr></table>
    <table class="r-body">
      <tr><td>Received with thanks from</td><td><b>${U.esc(m ? m.name : '-')}</b> (${U.esc(m ? m.member_no : '')})</td></tr>
      <tr><td>Mobile</td><td>${U.esc(m ? m.mobile : '')}</td></tr>
      <tr><td>Towards</td><td>${U.esc(p.purpose)}${sub ? ' - ' + U.esc(C.periodLabel(sub.period)) : ''}</td></tr>
      <tr><td>Amount</td><td><b>${U.money(p.amount)}</b></td></tr>
      <tr><td>Amount in words</td><td>Rupees ${U.words(p.amount)} Only</td></tr>
      <tr><td>Payment mode</td><td>${U.esc(p.mode)}${p.reference_no ? ' (Ref: ' + U.esc(p.reference_no) + ')' : ''}</td></tr>
      ${p.remarks ? `<tr><td>Remarks</td><td>${U.esc(p.remarks)}</td></tr>` : ''}
    </table>
    <div class="r-sign"><span>Received by: ${U.esc(p.received_by || '')}</span><span>Authorised Signatory</span></div>
    <p class="r-foot">This is a computer generated receipt.</p></div>`, 'Receipt ' + p.receipt_no);
};

/* ======================= UPI PAYMENT (QR + UPI ID) ======================= */
C.UPI_DEFAULT = '9030268714@ybl';
C.upi = () => { const s = App.settings || {}; return { id: s.upi_id || C.UPI_DEFAULT, name: s.upi_name || 'YTCCM Society', qr: s.upi_qr_url || 'assets/upi-qr.png' }; };
C.upiLink = (amount, note) => {
  const u = C.upi(); const enc = x => encodeURIComponent(x).replace(/%40/g, '@');
  let l = 'upi://pay?pa=' + enc(u.id) + '&pn=' + encodeURIComponent(u.name);
  if (amount > 0) l += '&am=' + Number(amount).toFixed(2);
  l += '&cu=INR'; if (note) l += '&tn=' + encodeURIComponent(String(note).slice(0, 45));
  return l;
};
C.copy = async (text, msg = 'Copied') => {
  try { await navigator.clipboard.writeText(text); }
  catch (e) { const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = 0; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (er) { } t.remove(); }
  U.toast(msg);
};
/** HTML of the payment block. member=true adds the "I have paid" button */
C.payInner = ({ amount, note, member = true } = {}) => {
  const u = C.upi();
  return `<div class="pay-grid">
    <img class="upi-qr" src="${U.esc(u.qr)}" alt="UPI QR code" onerror="this.onerror=null;this.src='assets/upi-qr.png'">
    <div class="pay-info">
      <p class="small muted">Scan the QR code with any UPI app (PhonePe, Google Pay, Paytm, BHIM) or pay to this UPI ID:</p>
      <div class="upi-id"><code>${U.esc(u.id)}</code><button type="button" class="btn sm" data-copy="${U.esc(u.id)}">Copy UPI ID</button></div>
      <p class="small">Payee: <b>${U.esc(u.name)}</b>${amount > 0 ? ` &middot; Amount: <b>${U.money(amount)}</b>` : ''}</p>
      <div class="row-btns"><a class="btn primary" href="${U.esc(C.upiLink(amount, note))}">Pay with UPI app</a>${member ? '<button type="button" class="btn" data-paid>I have paid - inform admin</button>' : ''}</div>
      ${member ? '<p class="small muted">"Pay with UPI app" works on a phone. After paying, tap <b>I have paid</b> and enter the UPI reference number so the admin can confirm your payment.</p>' : ''}
    </div></div>`;
};
C.payCard = (o = {}) => `<div class="card p-green pay-card"><h3 class="card-title">${U.icon('card', 18)} ${o.title || 'Pay by UPI'}</h3>${C.payInner(o)}</div>`;
C.bindPay = (root, o = {}) => {
  U.delegate(root, 'click', '[data-copy]', b => C.copy(b.dataset.copy, 'UPI ID copied'));
  U.delegate(root, 'click', '[data-paid]', () => C.paidForm(o));
};
C.payModal = (o = {}) => { const m = U.modal({ title: o.title || 'Pay by UPI', body: C.payInner(o), footer: '<button class="btn primary" data-close>Close</button>' }); C.bindPay(m.el, o); return m; };
/** member tells the admin that a payment was made (saved as a message) */
C.paidForm = (o = {}) => U.formModal({
  title: 'I have made a payment', submitLabel: 'Send to Admin', size: 'sm',
  values: { amount: o.amount > 0 ? o.amount : null, purpose: o.purpose || 'Subscription', paid_on: U.today() },
  fields: [{ name: 'amount', label: 'Amount paid (\u20B9)', type: 'number', min: 1, step: '0.01', required: true, full: true },
  { name: 'purpose', label: 'Payment for', type: 'select', required: true, full: true, options: ['Subscription', 'Loan repayment', 'Donation', 'Building Fund', 'Other'] },
  { name: 'paid_on', label: 'Date paid', type: 'date', required: true },
  { name: 'ref', label: 'UPI reference / transaction ID', required: true, help: 'Shown in your UPI app after the payment', full: true },
  { name: 'remarks', label: 'Remarks (optional)', full: true }],
  onSubmit: async d => {
    await DB.insert('messages', { member_id: App.user.id, status: 'New', subject: `Payment made: ${U.money(d.amount)} (${d.purpose})`, message: `Amount: ${U.money(d.amount)}\nFor: ${d.purpose}\nDate: ${U.fmtDate(d.paid_on)}\nUPI reference: ${d.ref}${d.remarks ? '\nRemarks: ' + d.remarks : ''}\n\nPlease confirm and record this payment.` });
    U.toast('Sent. The admin will confirm your payment.');
  }
});
/** admin: QR to show / print for collecting a payment */
C.showQR = (o = {}) => {
  const m = U.modal({ title: 'UPI QR - collect payment', body: C.payInner({ ...o, member: false }), footer: '<button class="btn ghost" data-close>Close</button><button class="btn primary" id="qrPrint">Print QR poster</button>' });
  C.bindPay(m.el, o);
  m.el.querySelector('#qrPrint').onclick = () => { const u = C.upi(), s = App.settings; U.printHTML(`<div class="poster"><h1>${U.esc(s.society_name)}</h1><p>Regd. No: ${U.esc(s.reg_no)}</p><h2>PAY BY UPI</h2><img src="${U.esc(u.qr)}" alt="UPI QR"><p class="big">${U.esc(u.id)}</p><p>Scan with PhonePe, Google Pay, Paytm or any UPI app</p><p class="small">After paying, inform the society administrator with the UPI reference number.<br>Cell: ${U.esc(s.phone)}</p></div>`, 'UPI QR'); };
  return m;
};

/* ======================= MY ACCOUNT (admin: photo, name, designation) ======================= */
C.myAccount = () => {
  const a = App.user;
  const m = U.formModal({
    title: 'My Account', size: 'sm', values: a, submitLabel: 'Save',
    fields: [{ name: 'photo_url', label: 'My photo', type: 'photo' }, { name: 'name', label: 'Name', required: true, full: true },
    { name: 'designation', label: 'Designation', type: 'select', options: C.DESIGNATIONS, required: true, full: true }, { name: 'email', label: 'Email', type: 'email', full: true },
    { name: 'mobile', label: 'Login mobile number', readonly: true, full: true, help: 'To change your mobile number ask the permanent administrator' }],
    onSubmit: async d => { const r = await DB.update('admins', a.id, { photo_url: d.photo_url, name: d.name, designation: d.designation, email: d.email }); App.user = { ...App.user, ...r }; App.refreshChip(); U.toast('Account updated'); }
  });
  m.el.querySelector('.modal-foot').insertAdjacentHTML('afterbegin', '<button type="button" class="btn ghost" id="maPwd" style="margin-right:auto">Change password</button>');
  m.el.querySelector('#maPwd').onclick = () => C.changePassword();
};
