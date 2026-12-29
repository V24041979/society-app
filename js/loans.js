/* ==========================================================================
   loans.js - LOANS FROM THE SOCIETY
   Members borrow money at a rate of interest and repay principal + interest.
   - Admin portal  : "Loan Management" (add / update / delete loans, record repayments, statements)
   - Member portal : "Loans & Interest" (view only - interest is shown as on today)
   ========================================================================== */
const Loan = {};
Loan.PERIODS = ['Per Year', 'Per Month'];
Loan.TYPES = [{ value: 'Simple', label: 'Simple interest' }, { value: 'Compound', label: 'Compound (monthly)' }];

/* ---------- date helpers (all dates are 'YYYY-MM-DD' strings) ---------- */
const _utc = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d); };
Loan.days = (a, b) => Math.round((_utc(b) - _utc(a)) / 86400000);
Loan.addMonths = (s, n) => {
  const [y, m, d] = s.split('-').map(Number), t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d, last)); return t.toISOString().slice(0, 10);
};
const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;

/* ---------- interest engine ----------
   Interest accrues day by day on the outstanding balance.
   SIMPLE  : interest = outstanding principal x annual rate x days / 365   (no interest on interest)
   COMPOUND: unpaid interest is added to the balance every day, equal to compounding monthly
             (balance x (1 + monthly rate) ^ (days / 30.4375))
   Every repayment is applied to unpaid INTEREST first, then to PRINCIPAL.
   If "overdue_interest" is off, interest stops on the due date.                 */
Loan.rates = l => {
  const r = Number(l.interest_rate) || 0, perMonth = l.rate_period === 'Per Month';
  return { annual: perMonth ? r * 12 : r, monthly: perMonth ? r : r / 12 };
};
Loan.rateText = l => `${Number(l.interest_rate)}% ${l.rate_period === 'Per Month' ? 'per month' : 'per year'} - ${l.interest_type === 'Compound' ? 'compound (monthly)' : 'simple'}`;

Loan.calc = (loan, reps, asOf) => {
  asOf = asOf || U.today();
  const start = String(loan.loan_date).slice(0, 10), due = String(loan.due_date || '').slice(0, 10);
  const { annual, monthly } = Loan.rates(loan), compound = loan.interest_type === 'Compound';
  const stop = (loan.overdue_interest === false && due && due < asOf) ? due : asOf;
  const principal = Number(loan.principal) || 0;
  let P = principal, I = 0, accrued = 0, paidI = 0, paidP = 0, extra = 0, cur = start;
  const accrue = to => {
    const end = to < stop ? to : stop;
    if (end > cur) {
      const d = Loan.days(cur, end);
      const add = compound ? (P + I) * (Math.pow(1 + monthly / 100, d / 30.4375) - 1) : P * annual / 100 * d / 365;
      if (P + I > 0) { I += add; accrued += add; }
    }
    if (to > cur) cur = to;
  };
  const events = (reps || []).filter(r => String(r.payment_date).slice(0, 10) <= asOf)
    .sort((a, b) => (a.payment_date > b.payment_date ? 1 : a.payment_date < b.payment_date ? -1 : (a.created_at || '') > (b.created_at || '') ? 1 : -1));
  if (asOf >= start) {
    for (const r of events) {
      accrue(String(r.payment_date).slice(0, 10));
      let amt = Number(r.amount) || 0;
      const toI = Math.min(amt, I); I -= toI; paidI += toI; amt -= toI;
      const toP = Math.min(amt, P); P -= toP; paidP += toP; amt -= toP; extra += amt;
    }
    accrue(asOf);
  }
  const due_now = P + I, totalPaid = (reps || []).filter(r => String(r.payment_date).slice(0, 10) <= asOf).reduce((a, r) => a + (Number(r.amount) || 0), 0);
  let status = 'Active';
  if (asOf < start) status = 'Scheduled'; else if (due_now < 0.5) status = 'Repaid'; else if (due && asOf > due) status = 'Overdue';
  return {
    asOf, principal, days: asOf >= start ? Loan.days(start, asOf) : 0,
    principal_out: r2(P), interest_unpaid: r2(I), interest_accrued: r2(accrued), interest_paid: r2(paidI), principal_paid: r2(paidP),
    total_paid: r2(totalPaid), extra: r2(extra), total_due: r2(due_now), status
  };
};
/** what is payable on the due date if nothing more is paid */
Loan.atDue = (loan, reps) => Loan.calc(loan, reps, String(loan.due_date).slice(0, 10));

Loan.guarantorText = l => { const m = l.guarantor_member_id && Loan._mb && Loan._mb[l.guarantor_member_id]; return m ? `${m.member_no} - ${m.name} (${m.mobile})` : (l.guarantor || ''); };
Loan.nextNo = loans => { const max = loans.reduce((m, x) => { const n = parseInt(String(x.loan_no || '').split('-').pop(), 10); return isNaN(n) ? m : Math.max(m, n); }, 0); return 'LN-' + String(max + 1).padStart(3, '0'); };
Loan.nextReceiptNo = (reps, date) => {
  const key = `LR-${(date || U.today()).slice(0, 4)}-`;
  const max = reps.reduce((m, r) => { if (!String(r.receipt_no || '').startsWith(key)) return m; const n = parseInt(r.receipt_no.slice(key.length), 10); return isNaN(n) ? m : Math.max(m, n); }, 0);
  return key + String(max + 1).padStart(4, '0');
};

/* ---------- detail view (shared by admin and member) ---------- */
Loan.detailHTML = (loan, reps, asOf, member, admin) => {
  const c = Loan.calc(loan, reps, asOf), mine = C.sortBy(reps, 'payment_date', true);
  const sched = Loan.calc(loan, [], loan.due_date);
  const row = (k, v, cls = '') => `<div class="list-row ${cls}"><span class="lk">${k}</span><b>${v}</b></div>`;
  return `
  <div class="view-head">${member ? U.avatar(member, 'xl') : ''}<div><h3>${U.esc(member ? member.name : '')}</h3><p>${U.esc(loan.loan_no)} &middot; ${U.esc(member ? member.member_no : '')} ${U.badge(c.status)}</p></div></div>
  <div class="kpis">
    ${U.kpi('Principal Outstanding', U.money(c.principal_out), 'of ' + U.money(c.principal) + ' taken', 'p-blue')}
    ${U.kpi('Interest as on date', U.money(c.interest_unpaid), 'accrued ' + U.money(c.interest_accrued) + ' in ' + c.days + ' days', 'p-peach')}
    ${U.kpi('Total Payable Now', U.money(c.total_due), 'as on ' + U.fmtDate(c.asOf), c.status === 'Overdue' ? 'p-pink' : 'p-green')}
  </div>
  ${C.dl([['Loan Date', U.fmtDate(loan.loan_date)], ['Amount Taken', U.money(loan.principal)], ['Interest Rate', U.esc(Loan.rateText(loan))], ['Period', loan.tenure_months ? loan.tenure_months + ' month(s)' : '-'],
  ['Due Date', U.fmtDate(loan.due_date)], ['Interest after due date', loan.overdue_interest === false ? 'Stops on due date' : 'Continues until repaid'], ['Purpose', U.esc(loan.purpose)], ...(admin ? [['Guarantor', U.esc(Loan.guarantorText(loan))], ['Disbursed by', U.esc([loan.disbursed_mode, loan.disbursed_ref].filter(Boolean).join(' - '))]] : []), ['Remarks', U.esc(loan.remarks)]])}
  <h4 class="fsec">Calculation as on ${U.fmtDate(c.asOf)}</h4>
  <div class="ledger">
    ${row('Principal taken', U.money(c.principal))}
    ${row('Interest accrued till date', U.money(c.interest_accrued))}
    ${row('Total (principal + interest)', U.money(c.principal + c.interest_accrued), 'sub')}
    ${row('Less: repaid towards interest', '- ' + U.money(c.interest_paid))}
    ${row('Less: repaid towards principal', '- ' + U.money(c.principal_paid))}
    ${row('Principal outstanding', U.money(c.principal_out))}
    ${row('Interest outstanding', U.money(c.interest_unpaid))}
    ${row('TOTAL PAYABLE as on ' + U.fmtDate(c.asOf), U.money(c.total_due), 'total')}
    ${c.status !== 'Repaid' && c.asOf <= loan.due_date ? row('Payable on due date (' + U.fmtDate(loan.due_date) + ') if nothing more is paid', U.money(Loan.atDue(loan, reps).total_due), 'sub') : ''}
    ${row('Interest for the full period (no repayments)', U.money(sched.interest_accrued), 'sub')}
  </div>
  <p class="note small">${loan.interest_type === 'Compound' ? 'Compound interest: unpaid interest is added to the balance and earns interest again, compounded monthly and calculated daily.' : 'Simple interest = outstanding principal &times; annual rate &times; days &divide; 365.'} Repayments are adjusted against interest first, then principal. Interest is recalculated automatically every day.</p>
  <h4 class="fsec">Repayments (${mine.length})</h4>
  ${U.table([{ label: 'Receipt', key: 'receipt_no' }, { label: 'Date', render: r => U.fmtDate(r.payment_date) }, { label: 'Amount', render: r => `<b>${U.money(r.amount)}</b>` }, { label: 'Mode', render: r => U.esc(r.mode || '') + (r.reference_no ? `<br><small>${U.esc(r.reference_no)}</small>` : '') },
  { label: '', cls: 'act', render: r => `<button class="btn sm" data-rr="${r.id}">Receipt</button>${admin ? ` <button class="btn sm" data-re="${r.id}">Edit</button> <button class="btn sm danger-o" data-rd="${r.id}">Delete</button>` : ''}` }], mine, { empty: 'No repayments yet.' })}`;
};

/* ---------- printing ---------- */
Loan.printStatement = async (loanId, asOf) => {
  const [loan, reps] = await Promise.all([DB.get('loans', loanId), DB.list('loan_repayments', { loan_id: loanId })]); if (!loan) return;
  const m = await DB.get('members', loan.member_id), c = Loan.calc(loan, reps, asOf), s = App.settings;
  const L = C.sortBy(reps, 'payment_date');
  U.printHTML(`<div class="rep"><div class="r-head"><img src="assets/logo.png" width="60" height="60" alt=""><div><h1>${U.esc(s.society_name)}</h1><p>Regd. No: ${U.esc(s.reg_no)} | ${U.esc(s.address)} | Cell: ${U.esc(s.phone)}</p></div></div>
  <h2>LOAN STATEMENT</h2>
  <table><tr><th>Loan No</th><td>${U.esc(loan.loan_no)}</td><th>Statement as on</th><td>${U.fmtDate(c.asOf)}</td></tr>
  <tr><th>Member</th><td>${U.esc(m ? m.name : '')} (${U.esc(m ? m.member_no : '')})</td><th>Mobile</th><td>${U.esc(m ? m.mobile : '')}</td></tr>
  <tr><th>Loan date</th><td>${U.fmtDate(loan.loan_date)}</td><th>Amount taken</th><td>${U.money(loan.principal)}</td></tr>
  <tr><th>Interest</th><td>${U.esc(Loan.rateText(loan))}</td><th>Due date</th><td>${U.fmtDate(loan.due_date)}</td></tr></table><br>
  <table><tr><th>Interest accrued till date</th><td>${U.money(c.interest_accrued)}</td><th>Repaid towards interest</th><td>${U.money(c.interest_paid)}</td></tr>
  <tr><th>Principal outstanding</th><td>${U.money(c.principal_out)}</td><th>Repaid towards principal</th><td>${U.money(c.principal_paid)}</td></tr>
  <tr><th>Interest outstanding</th><td>${U.money(c.interest_unpaid)}</td><th>TOTAL PAYABLE</th><td><b>${U.money(c.total_due)}</b></td></tr></table>
  <h3 style="margin:14px 0 6px">Repayments</h3>
  <table><thead><tr><th>Receipt</th><th>Date</th><th>Mode / Ref</th><th>Amount</th></tr></thead><tbody>${L.length ? L.map(r => `<tr><td>${U.esc(r.receipt_no)}</td><td>${U.fmtDate(r.payment_date)}</td><td>${U.esc([r.mode, r.reference_no].filter(Boolean).join(' / '))}</td><td>${U.money(r.amount)}</td></tr>`).join('') : '<tr><td colspan="4">No repayments yet</td></tr>'}</tbody></table>
  <p class="r-foot">Generated on ${U.fmtDateTime(new Date().toISOString())}. Interest is calculated daily on the outstanding balance.</p></div>`, 'Loan ' + loan.loan_no);
};
Loan.printReceipt = async repId => {
  const r = await DB.get('loan_repayments', repId); if (!r) return;
  const [loan, all] = await Promise.all([DB.get('loans', r.loan_id), DB.list('loan_repayments', { loan_id: r.loan_id })]);
  const m = await DB.get('members', loan.member_id), after = Loan.calc(loan, all, r.payment_date), s = App.settings;
  U.printHTML(`<div class="receipt"><div class="r-head"><img src="assets/logo.png" width="70" height="70" alt=""><div><h1>${U.esc(s.society_name)}</h1><p>Regd. No: ${U.esc(s.reg_no)}</p><p>${U.esc(s.address)}</p><p>Cell: ${U.esc(s.phone)}</p></div></div>
  <h2>LOAN REPAYMENT RECEIPT</h2>
  <table class="r-meta"><tr><td><b>Receipt No:</b> ${U.esc(r.receipt_no)}</td><td class="right"><b>Date:</b> ${U.fmtDate(r.payment_date)}</td></tr></table>
  <table class="r-body">
   <tr><td>Received with thanks from</td><td><b>${U.esc(m ? m.name : '')}</b> (${U.esc(m ? m.member_no : '')})</td></tr>
   <tr><td>Towards loan</td><td>${U.esc(loan.loan_no)} (taken ${U.fmtDate(loan.loan_date)}, ${U.money(loan.principal)})</td></tr>
   <tr><td>Amount received</td><td><b>${U.money(r.amount)}</b></td></tr><tr><td>Amount in words</td><td>Rupees ${U.words(r.amount)} Only</td></tr>
   <tr><td>Payment mode</td><td>${U.esc(r.mode || '')}${r.reference_no ? ' (Ref: ' + U.esc(r.reference_no) + ')' : ''}</td></tr>
   <tr><td>Balance after this payment</td><td>Principal ${U.money(after.principal_out)} + Interest ${U.money(after.interest_unpaid)} = <b>${U.money(after.total_due)}</b></td></tr>
   ${r.remarks ? `<tr><td>Remarks</td><td>${U.esc(r.remarks)}</td></tr>` : ''}</table>
  <div class="r-sign"><span>Received by: ${U.esc(r.received_by || '')}</span><span>Authorised Signatory</span></div><p class="r-foot">This is a computer generated receipt.</p></div>`, 'Receipt ' + r.receipt_no);
};

/* ======================= ADMIN: LOAN MANAGEMENT ======================= */
Loan.repayForm = async ({ loan, row, onDone }) => {
  const all = await DB.list('loan_repayments'), mine = all.filter(r => r.loan_id === loan.id);
  const vals = row ? { ...row } : { receipt_no: Loan.nextReceiptNo(all), payment_date: U.today(), mode: 'Cash' };
  const payable = date => Loan.calc(loan, mine.filter(r => !row || r.id !== row.id), date);
  return U.formModal({
    title: row ? 'Edit Repayment - ' + loan.loan_no : 'Record Repayment - ' + loan.loan_no, values: vals,
    fields: [{ name: 'receipt_no', label: 'Receipt No', required: true }, { name: 'payment_date', label: 'Payment Date', type: 'date', required: true, min: String(loan.loan_date).slice(0, 10) },
    { name: 'amount', label: 'Amount (\u20B9)', type: 'number', min: 0.01, step: '0.01', required: true }, { name: 'mode', label: 'Payment Mode', type: 'select', options: C.PAY_MODES, required: true },
    { name: 'reference_no', label: 'Reference / Txn / Cheque No', full: true }, { name: 'remarks', label: 'Remarks', type: 'textarea', full: true }],
    onSubmit: async d => {
      if (d.payment_date < String(loan.loan_date).slice(0, 10)) throw new Error('Payment date cannot be before the loan date.');
      const c = payable(d.payment_date);
      if (d.amount > c.total_due + 0.5) throw new Error(`Amount is more than the ${U.money(c.total_due)} payable on ${U.fmtDate(d.payment_date)}.`);
      if (all.some(r => r.receipt_no === d.receipt_no && (!row || r.id !== row.id))) throw new Error('This receipt number already exists.');
      if (row) { await DB.update('loan_repayments', row.id, d); U.toast('Repayment updated'); }
      else {
        const r = await DB.insert('loan_repayments', { ...d, loan_id: loan.id, received_by: App.user.name }); U.toast('Repayment recorded');
        onDone && await onDone();
        if (await U.confirm('Repayment saved. Print the receipt now?', { okLabel: 'Print Receipt' })) Loan.printReceipt(r.id); return;
      }
      onDone && await onDone();
    },
    onOpen: (mm, form) => {
      const dt = form.querySelector('[name=payment_date]'), amt = form.querySelector('[name=amount]');
      form.querySelector('button[type=submit]').insertAdjacentHTML('beforebegin', `<div class="fg full"><button type="button" class="btn sm" id="rpqr">${U.icon('card', 14)} Show UPI QR for this amount</button></div>`);
      form.querySelector('#rpqr').onclick = () => C.showQR({ amount: +amt.value || 0, note: 'Loan ' + loan.loan_no });
      form.querySelector('button[type=submit]').insertAdjacentHTML('beforebegin', '<div class="fg full"><div class="note small" id="rpInfo"></div><button type="button" class="btn sm" id="rpFull">Fill full amount payable</button></div>');
      const info = form.querySelector('#rpInfo'), upd = () => { if (!dt.value) return; const c = payable(dt.value); info.innerHTML = `As on <b>${U.fmtDate(dt.value)}</b>: principal ${U.money(c.principal_out)} + interest ${U.money(c.interest_unpaid)} = <b>${U.money(c.total_due)}</b> payable.`; return c; };
      dt.addEventListener('input', upd); upd();
      form.querySelector('#rpFull').onclick = () => { const c = upd(); if (c) amt.value = c.total_due; };
    }
  });
};

Loan.loanForm = async ({ loan, loans, members, onDone }) => {
  const vals = loan ? { ...loan, guarantor_other: loan.guarantor_member_id ? '' : (loan.guarantor || '') } : { loan_no: Loan.nextNo(loans), loan_date: U.today(), rate_period: 'Per Year', interest_type: 'Simple', tenure_months: 12, due_date: Loan.addMonths(U.today(), 12), overdue_interest: true, disbursed_mode: 'Cash' };
  return U.formModal({
    title: loan ? 'Edit Loan ' + loan.loan_no : 'Add New Loan', size: 'lg', values: vals,
    fields: [
      { name: 'member_id', label: 'Member (borrower)', type: 'select', required: true, full: true, options: C.sortBy(members, 'member_no').map(m => ({ value: m.id, label: `${m.member_no} - ${m.name} (${m.mobile})` })) },
      { section: 'Loan details' },
      { name: 'loan_no', label: 'Loan No', required: true }, { name: 'loan_date', label: 'Date Loan Given', type: 'date', required: true },
      { name: 'principal', label: 'Amount Taken (\u20B9)', type: 'number', min: 1, step: '0.01', required: true },
      { name: 'tenure_months', label: 'Prescribed Period (months)', type: 'number', min: 1, step: '1', required: true },
      { name: 'due_date', label: 'Repayment Due Date', type: 'date', required: true, help: 'Filled automatically from the period; you can change it' },
      { section: 'Interest' },
      { name: 'interest_rate', label: 'Interest Rate (%)', type: 'number', min: 0, step: '0.01', required: true },
      { name: 'rate_period', label: 'Rate is', type: 'select', options: Loan.PERIODS, required: true },
      { name: 'interest_type', label: 'Interest Type', type: 'select', options: Loan.TYPES, required: true, help: 'Simple = on the principal only. Compound = interest is added to the balance every month.' },
      { name: 'overdue_interest', label: 'Keep charging interest after the due date until repaid', type: 'checkbox' },
      { section: 'Other details' },
      { name: 'purpose', label: 'Purpose' },
      { name: 'guarantor_member_id', label: 'Guarantor (society member)', type: 'select', options: C.sortBy(members, 'member_no').map(m => ({ value: m.id, label: `${m.member_no} - ${m.name}` })), help: 'Choose from the member list' },
      { name: 'guarantor_other', label: '...or a guarantor who is not a member', placeholder: 'Name and mobile', help: 'Used only if no member is chosen' },
      { name: 'disbursed_mode', label: 'Given by (mode)', type: 'select', options: C.PAY_MODES }, { name: 'disbursed_ref', label: 'Reference / Cheque No' },
      { name: 'remarks', label: 'Remarks', type: 'textarea', full: true }],
    onSubmit: async d => {
      if (d.due_date <= d.loan_date) throw new Error('Due date must be after the loan date.');
      if (loans.some(x => x.loan_no === d.loan_no && x.id !== loan?.id)) throw new Error('This loan number is already used.');
      const gm = d.guarantor_member_id ? members.find(x => x.id === d.guarantor_member_id) : null;
      if (gm && gm.id === d.member_id) throw new Error('The guarantor cannot be the borrower. Please choose a different member.');
      d.guarantor = gm ? `${gm.member_no} - ${gm.name} (${gm.mobile})` : (d.guarantor_other || null);
      d.guarantor_member_id = gm ? gm.id : null; delete d.guarantor_other;
      if (loan) await DB.update('loans', loan.id, d); else await DB.insert('loans', d);
      U.toast('Loan saved'); onDone && await onDone();
    },
    onOpen: (mm, form) => {
      const f = n => form.querySelector(`[name=${n}]`);
      form.querySelector('button[type=submit]').insertAdjacentHTML('beforebegin', '<div class="fg full"><div class="note" id="lnPrev"></div></div>');
      const prev = form.querySelector('#lnPrev');
      const preview = () => {
        const t = { loan_date: f('loan_date').value, due_date: f('due_date').value, principal: +f('principal').value, interest_rate: +f('interest_rate').value, rate_period: f('rate_period').value, interest_type: f('interest_type').value, overdue_interest: true };
        if (!t.loan_date || !t.due_date || !t.principal || t.due_date <= t.loan_date) { prev.innerHTML = 'Enter the amount, rate and period to see the interest estimate.'; return; }
        const c = Loan.calc(t, [], t.due_date);
        prev.innerHTML = `<b>Estimate for the full period</b> (${c.days} days): interest <b>${U.money(c.interest_accrued)}</b> &rarr; total payable on due date <b>${U.money(c.total_due)}</b>`;
      };
      const fromTenure = () => { if (f('loan_date').value && +f('tenure_months').value > 0) f('due_date').value = Loan.addMonths(f('loan_date').value, Math.round(+f('tenure_months').value)); };
      const fromDue = () => { if (f('loan_date').value && f('due_date').value) { const a = f('loan_date').value, b = f('due_date').value; let n = 0; while (Loan.addMonths(a, n + 1) <= b) n++; if (n > 0) f('tenure_months').value = n; } };
      ['loan_date', 'tenure_months'].forEach(n => f(n).addEventListener('input', () => { fromTenure(); preview(); }));
      f('due_date').addEventListener('input', () => { fromDue(); preview(); });
      ['principal', 'interest_rate', 'rate_period', 'interest_type'].forEach(n => f(n).addEventListener('input', preview));
      preview();
    }
  });
};

AdminPortal.render.loans = async el => {
  let members, loans, reps;
  const load = async () => { [members, loans, reps] = await Promise.all([DB.list('members'), DB.list('loans'), DB.list('loan_repayments')]); Loan._mb = C.byId(members); };
  await load();
  el.innerHTML = `<div class="page-head"><h2>Loan Management</h2><div class="actions"><button class="btn ghost light" id="exp">${U.icon('download', 16)} Export CSV</button><button class="btn primary" id="add">${U.icon('plus', 16)} Add Loan</button></div></div>
  <div id="kp" class="kpis"></div>
  <div class="card p-lav"><div class="toolbar"><input id="q" class="inp grow" placeholder="Search member, mobile, loan no..."><select id="fs" class="inp"><option value="">All status</option><option>Active</option><option>Overdue</option><option>Repaid</option><option>Scheduled</option></select>
  <label class="inl">Interest as on <input id="asof" type="date" class="inp" value="${U.today()}"></label></div><div id="tbl"></div></div>`;
  const asOf = () => el.querySelector('#asof').value || U.today();
  const rows = () => {
    const mb = C.byId(members), q = el.querySelector('#q').value.toLowerCase(), fs = el.querySelector('#fs').value, a = asOf();
    return C.sortBy(loans, 'loan_date', true).map(l => ({ l, m: mb[l.member_id], c: Loan.calc(l, reps.filter(r => r.loan_id === l.id), a) }))
      .filter(x => (!fs || x.c.status === fs) && (!q || [x.l.loan_no, x.m?.name, x.m?.mobile, x.m?.member_no].join(' ').toLowerCase().includes(q)));
  };
  const draw = () => {
    const data = rows(), live = data.filter(x => x.c.status !== 'Repaid');
    el.querySelector('#kp').innerHTML =
      U.kpi('Loans', data.length, live.length + ' running / ' + data.filter(x => x.c.status === 'Overdue').length + ' overdue', 'p-blue') +
      U.kpi('Principal Lent', U.money(sum(data, x => x.c.principal)), '', 'p-lav') +
      U.kpi('Principal Outstanding', U.money(sum(data, x => x.c.principal_out)), '', 'p-yellow') +
      U.kpi('Interest Outstanding', U.money(sum(data, x => x.c.interest_unpaid)), 'as on ' + U.fmtDate(asOf()), 'p-peach') +
      U.kpi('Total Receivable', U.money(sum(data, x => x.c.total_due)), '', 'p-pink') +
      U.kpi('Collected So Far', U.money(sum(data, x => x.c.total_paid)), 'interest ' + U.money(sum(data, x => x.c.interest_paid)), 'p-green');
    el.querySelector('#tbl').innerHTML = U.table([
      { label: 'Loan', render: r => `<b>${U.esc(r.l.loan_no)}</b><br><small>${U.fmtDate(r.l.loan_date)}</small>` },
      { label: 'Member', render: r => `<b>${U.esc(r.m?.name || '-')}</b><br><small>${U.esc(r.m?.member_no || '')} &middot; ${U.esc(r.m?.mobile || '')}</small>` },
      { label: 'Principal', render: r => U.money(r.l.principal) },
      { label: 'Interest Rate', render: r => `${Number(r.l.interest_rate)}% ${r.l.rate_period === 'Per Month' ? 'p.m.' : 'p.a.'}<br><small>${r.l.interest_type === 'Compound' ? 'Compound' : 'Simple'}</small>` },
      { label: 'Due Date', render: r => U.fmtDate(r.l.due_date) },
      { label: 'Interest Due', render: r => U.money(r.c.interest_unpaid) }, { label: 'Repaid', render: r => U.money(r.c.total_paid) },
      { label: 'Total Payable', render: r => `<b>${U.money(r.c.total_due)}</b>` }, { label: 'Status', render: r => U.badge(r.c.status) },
      { label: '', cls: 'act', render: r => `<button class="btn sm" data-v="${r.l.id}">View</button> ${r.c.status !== 'Repaid' ? `<button class="btn sm primary" data-p="${r.l.id}">Repay</button> <button class="btn sm wa-btn" data-rm="${r.l.member_id}">Remind</button> ` : ''}<button class="btn sm" data-e="${r.l.id}">Edit</button> <button class="btn sm danger-o" data-d="${r.l.id}">Delete</button>` }], data,
      { empty: 'No loans found. Click "Add Loan" to record money given to a member.' });
  };
  const done = async () => { await load(); draw(); };
  const openDetail = id => {
    const m = U.modal({ title: 'Loan Details', size: 'lg', body: '', footer: '<button class="btn ghost" data-close>Close</button><button class="btn" id="dPrint">Print Statement</button><button class="btn" id="dEdit">Edit Loan</button><button class="btn primary" id="dPay">Record Repayment</button>' });
    const paint = () => { const l = loans.find(x => x.id === id); if (!l) { m.close(); return; } m.body.innerHTML = Loan.detailHTML(l, reps.filter(r => r.loan_id === id), asOf(), members.find(x => x.id === l.member_id), true); };
    const refresh = async () => { await done(); paint(); };
    paint();
    m.el.querySelector('#dPrint').onclick = () => Loan.printStatement(id, asOf());
    m.el.querySelector('#dPay').onclick = () => Loan.repayForm({ loan: loans.find(x => x.id === id), onDone: refresh });
    m.el.querySelector('#dEdit').onclick = () => Loan.loanForm({ loan: loans.find(x => x.id === id), loans, members, onDone: refresh });
    U.delegate(m.body, 'click', '[data-rr]', b => Loan.printReceipt(b.dataset.rr));
    U.delegate(m.body, 'click', '[data-re]', b => Loan.repayForm({ loan: loans.find(x => x.id === id), row: reps.find(r => r.id === b.dataset.re), onDone: refresh }));
    U.delegate(m.body, 'click', '[data-rd]', async b => { if (await U.confirm('Delete this repayment? The loan balance will increase.', { danger: true, okLabel: 'Delete' })) { await DB.remove('loan_repayments', b.dataset.rd); U.toast('Deleted'); refresh(); } });
  };
  el.querySelector('#add').onclick = () => Loan.loanForm({ members, loans, onDone: done });
  ['#q', '#fs', '#asof'].forEach(s => el.querySelector(s).addEventListener('input', draw));
  el.querySelector('#exp').onclick = () => { const d = rows(); U.download('loans_' + asOf() + '.csv', U.csv(['Loan No', 'Member No', 'Member', 'Mobile', 'Loan Date', 'Principal', 'Rate', 'Due Date', 'Interest Accrued', 'Interest Paid', 'Interest Outstanding', 'Principal Repaid', 'Principal Outstanding', 'Total Payable', 'Status'], d.map(r => [r.l.loan_no, r.m?.member_no, r.m?.name, r.m?.mobile, r.l.loan_date, r.l.principal, Loan.rateText(r.l), r.l.due_date, r.c.interest_accrued, r.c.interest_paid, r.c.interest_unpaid, r.c.principal_paid, r.c.principal_out, r.c.total_due, r.c.status])), 'text/csv'); };
  U.delegate(el, 'click', '[data-rm]', b => WA.goto([b.dataset.rm], 'loan'));
  U.delegate(el, 'click', '[data-v]', b => openDetail(b.dataset.v));
  U.delegate(el, 'click', '[data-p]', b => Loan.repayForm({ loan: loans.find(x => x.id === b.dataset.p), onDone: done }));
  U.delegate(el, 'click', '[data-e]', b => Loan.loanForm({ loan: loans.find(x => x.id === b.dataset.e), loans, members, onDone: done }));
  U.delegate(el, 'click', '[data-d]', async b => {
    const l = loans.find(x => x.id === b.dataset.d), n = reps.filter(r => r.loan_id === l.id).length;
    if (!await U.confirm(`Delete loan <b>${U.esc(l.loan_no)}</b> of ${U.money(l.principal)}?${n ? `<br>Its ${n} repayment record(s) will also be deleted.` : ''} This cannot be undone.`, { danger: true, okLabel: 'Delete Loan' })) return;
    await DB.removeWhere('loan_repayments', { loan_id: l.id }); await DB.remove('loans', l.id); U.toast('Loan deleted'); done();
  });
  draw();
  if (App.pending === 'addLoan') { App.pending = null; Loan.loanForm({ members, loans, onDone: done }); }
};

/* ======================= MEMBER: LOANS & INTEREST (view only) ======================= */
MemberPortal.render.loans = async el => {
  const [loans, reps] = await Promise.all([DB.list('loans', { member_id: App.user.id }), DB.list('loan_repayments')]);
  const mine = new Set(loans.map(l => l.id)), myReps = reps.filter(r => mine.has(r.loan_id));
  const data = C.sortBy(loans, 'loan_date', true).map(l => ({ l, c: Loan.calc(l, myReps.filter(r => r.loan_id === l.id)) }));
  const live = data.filter(x => x.c.status !== 'Repaid');
  el.innerHTML = `<div class="page-head"><h2>Loans &amp; Interest</h2></div>
  ${data.length ? `<div class="kpis">
    ${U.kpi('Total Amount Taken', U.money(sum(data, x => x.c.principal)), data.length + ' loan(s)', 'p-blue')}
    ${U.kpi('Principal Outstanding', U.money(sum(data, x => x.c.principal_out)), '', 'p-yellow')}
    ${U.kpi('Interest as on today', U.money(sum(data, x => x.c.interest_unpaid)), U.fmtDate(U.today()), 'p-peach')}
    ${U.kpi('Total Payable Today', U.money(sum(data, x => x.c.total_due)), live.length + ' running loan(s)', live.some(x => x.c.status === 'Overdue') ? 'p-pink' : 'p-green')}
  </div>
  <div class="card p-lav"><h3 class="card-title">My Loans</h3>${U.table([
    { label: 'Loan', render: r => `<b>${U.esc(r.l.loan_no)}</b><br><small>Taken ${U.fmtDate(r.l.loan_date)}</small>` }, { label: 'Amount Taken', render: r => U.money(r.l.principal) },
    { label: 'Interest Rate', render: r => `${Number(r.l.interest_rate)}% ${r.l.rate_period === 'Per Month' ? 'per month' : 'per year'}<br><small>${r.l.interest_type === 'Compound' ? 'Compound' : 'Simple'}</small>` },
    { label: 'Due Date', render: r => U.fmtDate(r.l.due_date) }, { label: 'Interest as on Today', render: r => U.money(r.c.interest_unpaid) },
    { label: 'Repaid', render: r => U.money(r.c.total_paid) }, { label: 'Total Payable', render: r => `<b>${U.money(r.c.total_due)}</b>` }, { label: 'Status', render: r => U.badge(r.c.status) },
    { label: '', cls: 'act', render: r => `<button class="btn sm primary" data-v="${r.l.id}">Details</button>` }], data)}
  <p class="small muted">Interest is calculated automatically up to today and changes every day. You can repay by UPI below, then tap "I have paid" so the administrators can record it.</p></div>
  ${live.length ? C.payCard({ amount: sum(live, x => x.c.total_due), note: 'Loan repayment ' + App.user.member_no, title: 'Repay by UPI', purpose: 'Loan repayment' }) : ''}`
    : '<div class="card p-lav"><div class="empty">You have not taken any loan from the society.</div></div>'}`;
  C.bindPay(el, { purpose: 'Loan repayment', amount: live.length ? sum(live, x => x.c.total_due) : 0 });
  U.delegate(el, 'click', '[data-v]', b => {
    const l = loans.find(x => x.id === b.dataset.v);
    const m = U.modal({ title: 'Loan ' + U.esc(l.loan_no), size: 'lg', body: Loan.detailHTML(l, myReps.filter(r => r.loan_id === l.id), U.today(), App.user, false), footer: '<button class="btn ghost" data-close>Close</button><button class="btn primary" id="pr">Print Statement</button>' });
    m.el.querySelector('#pr').onclick = () => Loan.printStatement(l.id);
    U.delegate(m.body, 'click', '[data-rr]', x => Loan.printReceipt(x.dataset.rr));
  });
};

/* ======================= REPORTS ======================= */
REPORTS.push({
  id: 'loans', title: 'Loan Summary (as on date)', desc: 'Principal, interest and balance of every loan',
  filters: [{ name: 'asof', label: 'As on date', type: 'date' }, { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Overdue', 'Repaid'] }],
  build: async f => {
    const [m, l, r] = await Promise.all([DB.list('members'), DB.list('loans'), DB.list('loan_repayments')]), mb = C.byId(m), a = f.asof || U.today();
    const data = C.sortBy(l, 'loan_no').map(x => ({ x, c: Loan.calc(x, r.filter(y => y.loan_id === x.id), a) })).filter(d => !f.status || d.c.status === f.status);
    const rows = data.map(({ x, c }) => [x.loan_no, mb[x.member_id]?.member_no, mb[x.member_id]?.name, mb[x.member_id]?.mobile, x.loan_date, c.principal, Loan.rateText(x), x.due_date, c.interest_accrued, c.interest_paid, c.interest_unpaid, c.principal_paid, c.principal_out, c.total_due, c.status]);
    const t = k => sum(data, d => d.c[k]);
    rows.push(['', '', 'TOTAL', '', '', t('principal'), '', '', t('interest_accrued'), t('interest_paid'), t('interest_unpaid'), t('principal_paid'), t('principal_out'), t('total_due'), '']);
    return { headers: ['Loan No', 'Member No', 'Member', 'Mobile', 'Loan Date', 'Principal', 'Rate', 'Due Date', 'Interest Accrued', 'Interest Paid', 'Interest Outstanding', 'Principal Repaid', 'Principal Outstanding', 'Total Payable', 'Status'], rows };
  }
}, {
  id: 'loanpay', title: 'Loan Repayments', desc: 'Repayments received between two dates', filters: [{ name: 'from', label: 'From', type: 'date' }, { name: 'to', label: 'To', type: 'date' }],
  build: async f => {
    const [m, l, r] = await Promise.all([DB.list('members'), DB.list('loans'), DB.list('loan_repayments')]), mb = C.byId(m), lb = C.byId(l);
    const list = C.sortBy(r.filter(x => (!f.from || x.payment_date >= f.from) && (!f.to || x.payment_date <= f.to)), 'payment_date');
    const rows = list.map(x => { const ln = lb[x.loan_id], mem = ln && mb[ln.member_id]; return [x.receipt_no, x.payment_date, ln?.loan_no, mem?.member_no, mem?.name, x.mode, x.reference_no, x.amount]; });
    rows.push(['', '', '', '', 'TOTAL', '', '', sum(list, x => x.amount)]);
    return { headers: ['Receipt No', 'Date', 'Loan No', 'Member No', 'Member', 'Mode', 'Reference', 'Amount'], rows };
  }
});
