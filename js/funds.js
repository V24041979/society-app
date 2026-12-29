/* ==========================================================================
   funds.js - SOCIETY FUNDS & ACCOUNTS
   Admin : Funds & Accounts (overview, income/expense ledger, opening balances, publish)
   Member: Society Funds (read-only, shows only what the admin has PUBLISHED)

   What is automatic and what is typed in
   - Subscriptions, donations, building fund, fines (Payment Management), loans given,
     loan repayments (principal + interest) are taken from the app automatically.
   - Everything else (expenses, bank interest, other income, special funds, cash<->bank
     transfers) is entered by the admin in the Income & Expenses ledger.
   Members never read the raw data: when the admin clicks "Publish", a snapshot of the
   chosen sections is saved (table fund_publications) and members see only that.
   ========================================================================== */
const Fund = {};
Fund.FUND_NAMES = ['General', 'Building Fund', 'Special Fund', 'Festival Fund', 'Charity Fund', 'Other'];
Fund.INCOME_CATS = ['Donations', 'Special Fund Collections', 'Bank Interest', 'Hall / Rent Income', 'Grants', 'Other Income'];
Fund.EXPENSE_CATS = ['Salaries / Honorarium', 'Events & Festivals', 'Charity & Welfare', 'Building & Maintenance', 'Office & Printing', 'Electricity & Utilities', 'Meeting Expenses', 'Bank Charges', 'Special Fund Expense', 'Other Expense'];
Fund.XFER_CATS = ['Bank Deposit (Cash to Bank)', 'Bank Withdrawal (Bank to Cash)'];
Fund.SECTIONS = [
  { k: 'total', label: 'Total society fund' }, { k: 'balances', label: 'Cash in hand and amount in bank' },
  { k: 'loans', label: 'Loans given to members and interest receivable' }, { k: 'income', label: 'Income (subscriptions, donations, interest...)' },
  { k: 'expense', label: 'Expenses' }, { k: 'funds', label: 'Special funds / special expenses' },
  { k: 'dues', label: 'Subscription dues receivable' }, { k: 'ledger', label: 'Detailed list of income and expense entries' }
];

/* ---------- build the list of every money movement ---------- */
Fund.txns = d => {
  const T = [], add = o => T.push({ capital: false, fund: 'General', show: false, source: 'auto', ...o });
  for (const p of d.payments || []) {
    const cat = ({ Subscription: 'Subscriptions', Donation: 'Donations', 'Building Fund': 'Building Fund Collections', Fine: 'Fines' })[p.purpose] || 'Other Receipts';
    add({ date: p.payment_date, kind: 'in', account: p.mode === 'Cash' ? 'Cash' : 'Bank', category: cat, fund: p.purpose === 'Building Fund' ? 'Building Fund' : 'General', amount: Number(p.amount), title: 'Receipt ' + p.receipt_no });
  }
  const byLoan = {}; (d.reps || []).forEach(r => (byLoan[r.loan_id] = byLoan[r.loan_id] || []).push(r));
  for (const l of d.loans || []) {
    add({ date: l.loan_date, kind: 'out', account: (l.disbursed_mode || 'Cash') === 'Cash' ? 'Cash' : 'Bank', category: 'Loans Given to Members', capital: true, amount: Number(l.principal), title: 'Loan ' + l.loan_no });
    const rs = C.sortBy(byLoan[l.id] || [], 'payment_date'); let pi = 0, pp = 0;
    rs.forEach((r, i) => {
      const c = Loan.calc(l, rs.slice(0, i + 1), String(r.payment_date).slice(0, 10)), di = r2(c.interest_paid - pi), dp = r2(c.principal_paid - pp);
      pi = c.interest_paid; pp = c.principal_paid;
      const acc = r.mode === 'Cash' ? 'Cash' : 'Bank', extra = r2(Number(r.amount) - di - dp), base = { date: r.payment_date, kind: 'in', account: acc, title: 'Loan repayment ' + r.receipt_no };
      if (di > 0) add({ ...base, category: 'Loan Interest', amount: di });
      if (dp > 0) add({ ...base, category: 'Loan Principal Recovered', capital: true, amount: dp });
      if (extra > 0.004) add({ ...base, category: 'Other Receipts', amount: extra });
    });
  }
  for (const e of d.entries || []) {
    const amount = Number(e.amount), base = { date: e.entry_date, amount, title: e.title || e.category, source: 'manual', id: e.id, fund: e.fund_name || 'General', show: e.show_members !== false, remarks: e.remarks, ref: e.reference_no };
    if (e.entry_type === 'Transfer') { const dep = /Deposit/i.test(e.category); add({ ...base, kind: 'xfer', from: dep ? 'Cash' : 'Bank', to: dep ? 'Bank' : 'Cash', category: e.category, capital: true, account: dep ? 'Cash' : 'Bank' }); }
    else add({ ...base, kind: e.entry_type === 'Income' ? 'in' : 'out', account: e.account === 'Bank' ? 'Bank' : 'Cash', category: e.category });
  }
  return T.sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));
};
Fund.apply = (bal, t) => { if (t.kind === 'in') bal[t.account] += t.amount; else if (t.kind === 'out') bal[t.account] -= t.amount; else { bal[t.from] -= t.amount; bal[t.to] += t.amount; } };

/* ---------- summary for a period ---------- */
Fund.summary = (d, { from, to } = {}) => {
  const s = d.settings || {}, asOf = to || U.today(), open = s.opening_date || '';
  const all = Fund.txns(d), counted = all.filter(t => (!open || t.date >= open) && t.date <= asOf);
  const bal = { Cash: Number(s.opening_cash) || 0, Bank: Number(s.opening_bank) || 0 }; counted.forEach(t => Fund.apply(bal, t));
  let loansOut = 0, intRecv = 0, running = 0, lent = 0;
  for (const l of d.loans || []) {
    if (String(l.loan_date).slice(0, 10) > asOf) continue;
    const c = Loan.calc(l, (d.reps || []).filter(r => r.loan_id === l.id), asOf); loansOut += c.principal_out; intRecv += c.interest_unpaid; if (c.status !== 'Repaid') running++;
    if ((!from || l.loan_date >= from)) lent += Number(l.principal);
  }
  const inPeriod = all.filter(t => (!from || t.date >= from) && t.date <= asOf), grp = k => { const m = {}; inPeriod.filter(t => t.kind === k && !t.capital).forEach(t => m[t.category] = (m[t.category] || 0) + t.amount); return Object.entries(m).map(([category, amount]) => ({ category, amount: r2(amount) })).sort((a, b) => b.amount - a.amount); };
  const income = grp('in'), expense = grp('out'), tIn = r2(sum(income, x => x.amount)), tOut = r2(sum(expense, x => x.amount));
  const fm = {}; counted.filter(t => !t.capital).forEach(t => { const f = fm[t.fund] = fm[t.fund] || { name: t.fund, in: 0, out: 0 }; if (t.kind === 'in') f.in += t.amount; else f.out += t.amount; });
  const funds = Object.values(fm).filter(f => f.name !== 'General').map(f => ({ name: f.name, in: r2(f.in), out: r2(f.out), balance: r2(f.in - f.out) }));
  const es = C.enrichSubs(d.subs || [], d.payments || []).filter(x => x.balance > 0);
  const find = c => (income.find(x => x.category === c) || {}).amount || 0;
  return {
    as_on: asOf, from: from || null, to: to || null, cash: r2(bal.Cash), bank: r2(bal.Bank), loans_out: r2(loansOut), interest_receivable: r2(intRecv),
    total_fund: r2(bal.Cash + bal.Bank + loansOut), income, expense, total_income: tIn, total_expense: tOut, surplus: r2(tIn - tOut),
    interest_income: r2(find('Loan Interest') + find('Bank Interest')), funds, loans_running: running, loans_lent: r2(lent),
    dues_receivable: r2(sum(es, x => x.balance)), dues_overdue: r2(sum(es.filter(x => x.status === 'Overdue'), x => x.balance)), members_active: (d.members || []).filter(m => m.status === 'Active').length
  };
};
Fund.fy = (offset = 0) => { const t = new Date(), y = (t.getMonth() >= 3 ? t.getFullYear() : t.getFullYear() - 1) - offset; return { from: `${y}-04-01`, to: `${y + 1}-03-31` }; };
Fund.load = async () => {
  const [payments, loans, reps, entries, subs, members] = await Promise.all(['payments', 'loans', 'loan_repayments', 'fund_entries', 'subscriptions', 'members'].map(t => DB.list(t)));
  return { settings: App.settings, payments, loans, reps, entries, subs, members };
};
Fund.periodText = s => s.from || s.to ? `${s.from ? U.fmtDate(s.from) : 'start'} to ${U.fmtDate(s.to || s.as_on)}` : 'since the beginning';

/* ---------- read-only view (used for members and for admin preview) ---------- */
Fund.viewHTML = pub => {
  const D = pub.data || {}, S = D.summary || {}, sec = new Set(D.sections || []), out = [];
  out.push(`<div class="card p-blue"><div class="ann-head"><h3>${U.esc(pub.title)}</h3><span class="badge info">As on ${U.fmtDate(pub.as_on)}</span></div><p class="small muted">Period: ${Fund.periodText(S)} &middot; Published ${U.fmtDate(pub.created_at)}${pub.published_by ? ' by ' + U.esc(pub.published_by) : ''}</p>${pub.note ? `<p class="pre">${U.esc(pub.note)}</p>` : ''}</div>`);
  const k = [];
  if (sec.has('total')) k.push(U.kpi('Total Society Fund', U.money(S.total_fund), 'cash + bank + loans given', 'p-green'));
  if (sec.has('balances')) k.push(U.kpi('Amount in Bank', U.money(S.bank), 'as on ' + U.fmtDate(S.as_on), 'p-blue'), U.kpi('Cash in Hand', U.money(S.cash), '', 'p-yellow'));
  if (sec.has('loans')) k.push(U.kpi('Loans to Members', U.money(S.loans_out), (S.loans_running || 0) + ' running loan(s)', 'p-lav'), U.kpi('Interest Receivable', U.money(S.interest_receivable), 'on loans, as on date', 'p-peach'));
  if (sec.has('income') || sec.has('expense')) k.push(U.kpi('Interest Earned', U.money(S.interest_income), 'in this period', 'p-pink'));
  if (sec.has('dues')) k.push(U.kpi('Subscription Dues', U.money(S.dues_receivable), U.money(S.dues_overdue) + ' overdue', 'p-peach'));
  if (k.length) out.push(`<div class="kpis">${k.join('')}</div>`);
  const catTable = (rows, total, label) => U.table([{ label: 'Category', key: 'category' }, { label: 'Amount', cls: 'r', render: r => U.money(r.amount) }], [...rows, { category: label, amount: total, _t: 1 }].map(r => r), { empty: 'Nothing recorded in this period.' });
  const split = [];
  if (sec.has('income')) split.push(`<div class="card p-green"><h3 class="card-title">Income</h3>${(S.income || []).length ? catTable(S.income, S.total_income, 'TOTAL INCOME') : '<div class="empty">No income recorded in this period.</div>'}</div>`);
  if (sec.has('expense')) split.push(`<div class="card p-peach"><h3 class="card-title">Expenses</h3>${(S.expense || []).length ? catTable(S.expense, S.total_expense, 'TOTAL EXPENSES') : '<div class="empty">No expenses recorded in this period.</div>'}${sec.has('income') ? `<p class="sumline">Surplus / (deficit) for the period: <b class="${S.surplus >= 0 ? 'pos' : 'neg'}">${U.money(S.surplus)}</b></p>` : ''}</div>`);
  if (split.length) out.push(`<div class="fund-split">${split.join('')}</div>`);
  if (sec.has('funds')) out.push(`<div class="card p-lav"><h3 class="card-title">Special funds / special expenses</h3>${U.table([{ label: 'Fund', key: 'name' }, { label: 'Collected', render: r => U.money(r.in) }, { label: 'Spent', render: r => U.money(r.out) }, { label: 'Balance', render: r => `<b>${U.money(r.balance)}</b>` }], S.funds || [], { empty: 'No special funds.' })}</div>`);
  if (sec.has('ledger')) out.push(`<div class="card p-yellow"><h3 class="card-title">Income and expense entries</h3>${U.table([{ label: 'Date', render: r => U.fmtDate(r.date) }, { label: 'Type', render: r => `<span class="badge ${r.type === 'Income' ? 'ok' : r.type === 'Expense' ? 'bad' : 'info'}">${U.esc(r.type)}</span>` }, { label: 'Details', render: r => `<b>${U.esc(r.title || r.category)}</b><br><small>${U.esc(r.category)}${r.fund && r.fund !== 'General' ? ' &middot; ' + U.esc(r.fund) : ''}</small>` }, { label: 'Amount', render: r => `<b class="${r.type === 'Income' ? 'pos' : r.type === 'Expense' ? 'neg' : ''}">${U.money(r.amount)}</b>` }], D.ledger || [], { empty: 'No entries.' })}</div>`);
  return out.join('');
};

/* ======================= MEMBER PORTAL ======================= */
MemberPortal.render.funds = async el => {
  const pubs = C.sortBy(await DB.list('fund_publications'), 'created_at', true);
  if (!pubs.length) { el.innerHTML = '<div class="page-head"><h2>Society Funds</h2></div><div class="card p-blue"><div class="empty">The administrators have not published a fund statement yet.</div></div>'; return; }
  el.innerHTML = `<div class="page-head"><h2>Society Funds</h2><div class="actions">${pubs.length > 1 ? `<select id="fp" class="inp">${pubs.map((p, i) => `<option value="${p.id}">${U.esc(p.title)}${i === 0 ? ' (latest)' : ''}</option>`).join('')}</select>` : ''}</div></div><div id="fv"></div>`;
  const draw = () => { const id = el.querySelector('#fp') ? el.querySelector('#fp').value : pubs[0].id; el.querySelector('#fv').innerHTML = Fund.viewHTML(pubs.find(p => p.id === id)); };
  if (el.querySelector('#fp')) el.querySelector('#fp').onchange = draw; draw();
};

/* ======================= ADMIN PORTAL ======================= */
Fund.sub = 'overview'; Fund.period = { from: '', to: '' };
AdminPortal.render.funds = async el => {
  const tabs = [['overview', 'Overview'], ['ledger', 'Income & Expenses'], ['publish', 'Publish to Members']];
  el.innerHTML = `<div class="page-head"><h2>Funds &amp; Accounts</h2></div><div class="subtabs">${tabs.map(([k, l]) => `<button class="${Fund.sub === k ? 'on' : ''}" data-sub="${k}">${l}</button>`).join('')}</div><div id="fsub"></div>`;
  U.delegate(el, 'click', '[data-sub]', b => { Fund.sub = b.dataset.sub; App.rerender(); });
  const box = el.querySelector('#fsub'), d = await Fund.load();
  await ({ overview: Fund.uiOverview, ledger: Fund.uiLedger, publish: Fund.uiPublish })[Fund.sub](box, d);
};

Fund.periodBar = () => `<div class="toolbar"><div class="fg"><label>Quick period</label><select id="fq" class="inp"><option value="">Custom</option><option value="all">All time</option><option value="fy0">This financial year (Apr-Mar)</option><option value="fy1">Last financial year</option><option value="m0">This month</option></select></div>
  <label class="inl">From <input id="ff" type="date" class="inp" value="${Fund.period.from}"></label><label class="inl">To <input id="ft" type="date" class="inp" value="${Fund.period.to}"></label></div>`;
Fund.bindPeriod = (el, redraw) => {
  const f = el.querySelector('#ff'), t = el.querySelector('#ft'), q = el.querySelector('#fq');
  const set = (a, b) => { Fund.period = { from: a, to: b }; f.value = a; t.value = b; redraw(); };
  q.onchange = () => { const v = q.value; if (v === 'all') set('', ''); else if (v === 'fy0') { const p = Fund.fy(0); set(p.from, p.to); } else if (v === 'fy1') { const p = Fund.fy(1); set(p.from, p.to); } else if (v === 'm0') { const m = U.thisMonth(), last = new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate(); set(m + '-01', m + '-' + String(last).padStart(2, '0')); } };
  f.oninput = t.oninput = () => { Fund.period = { from: f.value, to: t.value }; q.value = ''; redraw(); };
};

Fund.openingForm = onDone => U.formModal({
  title: 'Opening balances', size: 'sm', values: { opening_cash: App.settings.opening_cash || 0, opening_bank: App.settings.opening_bank || 0, opening_date: App.settings.opening_date },
  fields: [{ name: 'opening_date', label: 'Balances are as on (date)', type: 'date', full: true, help: 'Only receipts and payments ON or AFTER this date are added. Leave blank to count everything recorded in the app.' },
  { name: 'opening_cash', label: 'Cash in hand on that date (\u20B9)', type: 'number', step: '0.01', required: true, full: true }, { name: 'opening_bank', label: 'Amount in bank on that date (\u20B9)', type: 'number', step: '0.01', required: true, full: true }],
  onSubmit: async d => { App.settings = await DB.settings.save({ opening_cash: d.opening_cash || 0, opening_bank: d.opening_bank || 0, opening_date: d.opening_date }); U.toast('Opening balances saved'); onDone && onDone(); }
});

Fund.uiOverview = async (el, d) => {
  el.innerHTML = `<div class="actions" style="margin-bottom:10px"><button class="btn ghost light" id="open">Set opening balances</button><button class="btn ghost light" id="exp">${U.icon('download', 16)} Export statement (CSV)</button><button class="btn primary" id="pub">Publish to members</button></div>
  <div class="card p-lav">${Fund.periodBar()}</div><div id="fo"></div>`;
  const draw = () => {
    const S = Fund.summary(d, Fund.period), noOpen = !App.settings.opening_date && !Number(App.settings.opening_cash) && !Number(App.settings.opening_bank);
    el.querySelector('#fo').innerHTML = `${noOpen ? '<div class="note warn"><b>Tip:</b> set your <b>opening balances</b> (cash and bank on a starting date) so the totals match your real bank balance.</div>' : ''}
    <div class="kpis">${U.kpi('Total Society Fund', U.money(S.total_fund), 'cash + bank + loans given', 'p-green')}${U.kpi('Amount in Bank', U.money(S.bank), 'as on ' + U.fmtDate(S.as_on), 'p-blue')}${U.kpi('Cash in Hand', U.money(S.cash), '', 'p-yellow')}
    ${U.kpi('Loans to Members', U.money(S.loans_out), S.loans_running + ' running', 'p-lav')}${U.kpi('Interest Receivable', U.money(S.interest_receivable), 'on loans', 'p-peach')}${U.kpi('Subscription Dues', U.money(S.dues_receivable), U.money(S.dues_overdue) + ' overdue', 'p-pink')}</div>
    <div class="kpis">${U.kpi('Total Income', U.money(S.total_income), Fund.periodText(S), 'p-green')}${U.kpi('Total Expenses', U.money(S.total_expense), '', 'p-peach')}${U.kpi('Surplus / (Deficit)', `<span class="${S.surplus >= 0 ? 'pos' : 'neg'}">${U.money(S.surplus)}</span>`, '', 'p-blue')}${U.kpi('Interest Earned', U.money(S.interest_income), 'loans + bank', 'p-yellow')}</div>
    <div class="fund-split"><div class="card p-green"><h3 class="card-title">Income</h3>${S.income.length ? U.table([{ label: 'Category', key: 'category' }, { label: 'Amount', render: r => U.money(r.amount) }], [...S.income, { category: 'TOTAL', amount: S.total_income }]) : '<div class="empty">No income in this period.</div>'}</div>
    <div class="card p-peach"><h3 class="card-title">Expenses</h3>${S.expense.length ? U.table([{ label: 'Category', key: 'category' }, { label: 'Amount', render: r => U.money(r.amount) }], [...S.expense, { category: 'TOTAL', amount: S.total_expense }]) : '<div class="empty">No expenses in this period.</div>'}</div></div>
    <div class="card p-lav"><h3 class="card-title">Special funds / special expenses</h3>${U.table([{ label: 'Fund', key: 'name' }, { label: 'Collected', render: r => U.money(r.in) }, { label: 'Spent', render: r => U.money(r.out) }, { label: 'Balance', render: r => `<b>${U.money(r.balance)}</b>` }], S.funds, { empty: 'No special-fund entries yet. Use the fund name "Building Fund", "Special Fund" etc. when adding entries.' })}</div>
    <p class="small" style="color:#dbe5fb">Total society fund = cash in hand + amount in bank + principal of loans given to members. Subscriptions, donations, building fund, fines and loan repayments come from the app automatically. Add everything else under <b>Income &amp; Expenses</b>.</p>`;
  };
  Fund.bindPeriod(el, draw); draw();
  el.querySelector('#open').onclick = () => Fund.openingForm(() => App.rerender());
  el.querySelector('#pub').onclick = () => { Fund.sub = 'publish'; App.pending = 'newPub'; App.rerender(); };
  el.querySelector('#exp').onclick = () => {
    const p = Fund.period, rows = Fund.txns(d).filter(t => (!p.from || t.date >= p.from) && (!p.to || t.date <= p.to));
    U.download('fund_statement.csv', U.csv(['Date', 'Type', 'Category', 'Fund', 'Account', 'Description', 'Money In', 'Money Out', 'Source'], rows.map(t => [t.date, t.kind === 'xfer' ? 'Transfer' : t.capital ? 'Loan / capital' : t.kind === 'in' ? 'Income' : 'Expense', t.category, t.fund, t.kind === 'xfer' ? t.from + ' to ' + t.to : t.account, t.title, t.kind === 'in' ? t.amount : '', t.kind === 'out' ? t.amount : '', t.source === 'auto' ? 'Automatic' : 'Entered'])), 'text/csv');
  };
};

Fund.entryForm = ({ row, onDone }) => {
  const vals = row ? { ...row } : { entry_date: U.today(), entry_type: 'Expense', fund_name: 'General', account: 'Cash', show_members: true, category: Fund.EXPENSE_CATS[0] };
  const cats = t => t === 'Income' ? Fund.INCOME_CATS : t === 'Expense' ? Fund.EXPENSE_CATS : Fund.XFER_CATS;
  return U.formModal({
    title: row ? 'Edit entry' : 'Add income / expense', size: 'lg', values: vals,
    fields: [{ name: 'entry_date', label: 'Date', type: 'date', required: true }, { name: 'entry_type', label: 'Type', type: 'select', required: true, options: ['Income', 'Expense', 'Transfer'], help: 'Transfer = cash deposited to bank, or withdrawn from bank' },
    { name: 'category', label: 'Category', type: 'select', required: true, options: cats(vals.entry_type) }, { name: 'fund_name', label: 'Fund', type: 'select', required: true, options: Fund.FUND_NAMES, help: 'Use Building Fund / Special Fund etc. to track a special fund separately' },
    { name: 'account', label: 'Money went into / came out of', type: 'select', required: true, options: ['Cash', 'Bank'], help: 'Not used for transfers' },
    { name: 'amount', label: 'Amount (\u20B9)', type: 'number', min: 0.01, step: '0.01', required: true }, { name: 'title', label: 'Description', full: true, required: true, placeholder: 'e.g. Christmas celebration decoration' },
    { name: 'reference_no', label: 'Bill / voucher / reference no' }, { name: 'remarks', label: 'Remarks' },
    { name: 'show_members', label: 'Show this entry to members when I publish the detailed list', type: 'checkbox' }],
    onSubmit: async d => { if (d.entry_type === 'Transfer') d.fund_name = 'General'; if (row) await DB.update('fund_entries', row.id, d); else await DB.insert('fund_entries', { ...d, created_by: App.user.name }); U.toast('Entry saved'); onDone && await onDone(); },
    onOpen: (m, form) => {
      const t = form.querySelector('[name=entry_type]'), c = form.querySelector('[name=category]'), acc = form.querySelector('[name=account]');
      const sync = keep => { const cur = c.value; c.innerHTML = '<option value="">-- Select --</option>' + U.optHtml(cats(t.value), keep ? cur : ''); acc.disabled = t.value === 'Transfer'; };
      t.addEventListener('change', () => sync(false)); sync(true);
    }
  });
};

Fund.uiLedger = async (el, d) => {
  el.innerHTML = `<div class="card p-yellow"><div class="toolbar"><input id="q" class="inp grow" placeholder="Search description, category..."><select id="ty" class="inp"><option value="">All types</option><option>Income</option><option>Expense</option><option>Transfer</option></select>
    <button class="btn primary" id="add">${U.icon('plus', 16)} Add Income / Expense</button></div>${Fund.periodBar()}<p class="small muted">Only entries typed in here are listed. Subscriptions, donations, fines and loan repayments are picked up automatically from Payment Management and Loan Management.</p><div id="sum" class="sumline"></div><div id="tbl"></div></div>`;
  const rows = () => { const q = el.querySelector('#q').value.toLowerCase(), ty = el.querySelector('#ty').value, p = Fund.period; return C.sortBy(d.entries, 'entry_date', true).filter(e => (!ty || e.entry_type === ty) && (!p.from || e.entry_date >= p.from) && (!p.to || e.entry_date <= p.to) && (!q || [e.title, e.category, e.fund_name, e.reference_no].join(' ').toLowerCase().includes(q))); };
  const draw = () => {
    const r = rows(), inc = sum(r.filter(x => x.entry_type === 'Income'), x => x.amount), exp = sum(r.filter(x => x.entry_type === 'Expense'), x => x.amount);
    el.querySelector('#sum').innerHTML = `<b>${r.length}</b> entries &middot; Income <b class="pos">${U.money(inc)}</b> &middot; Expenses <b class="neg">${U.money(exp)}</b>`;
    el.querySelector('#tbl').innerHTML = U.table([{ label: 'Date', render: x => U.fmtDate(x.entry_date) }, { label: 'Type', render: x => `<span class="badge ${x.entry_type === 'Income' ? 'ok' : x.entry_type === 'Expense' ? 'bad' : 'info'}">${U.esc(x.entry_type)}</span>` },
    { label: 'Details', render: x => `<b>${U.esc(x.title || '')}</b><br><small>${U.esc(x.category)}${x.reference_no ? ' &middot; ' + U.esc(x.reference_no) : ''}</small>` }, { label: 'Fund', render: x => U.esc(x.fund_name || 'General') }, { label: 'Account', render: x => x.entry_type === 'Transfer' ? '-' : U.esc(x.account) },
    { label: 'Amount', render: x => `<b class="${x.entry_type === 'Income' ? 'pos' : x.entry_type === 'Expense' ? 'neg' : ''}">${U.money(x.amount)}</b>` }, { label: 'Members see', render: x => x.show_members === false ? 'No' : 'Yes' },
    { label: '', cls: 'act', render: x => `<button class="btn sm" data-e="${x.id}">Edit</button> <button class="btn sm danger-o" data-d="${x.id}">Delete</button>` }], r, { empty: 'No entries yet. Click "Add Income / Expense".' });
  };
  const done = async () => { d.entries = await DB.list('fund_entries'); draw(); };
  Fund.bindPeriod(el, draw);
  ['#q', '#ty'].forEach(s => el.querySelector(s).addEventListener('input', draw));
  el.querySelector('#add').onclick = () => Fund.entryForm({ onDone: done });
  U.delegate(el, 'click', '[data-e]', b => Fund.entryForm({ row: d.entries.find(x => x.id === b.dataset.e), onDone: done }));
  U.delegate(el, 'click', '[data-d]', async b => { if (await U.confirm('Delete this entry? Balances will change.', { danger: true, okLabel: 'Delete' })) { await DB.remove('fund_entries', b.dataset.d); U.toast('Deleted'); done(); } });
  draw();
};

Fund.snapshot = (d, f) => {
  const S = Fund.summary(d, { from: f.period_from || '', to: f.period_to || '' }), sections = Fund.SECTIONS.map(x => x.k).filter(k => f['sec_' + k]);
  const ledger = d.entries.filter(e => e.show_members !== false && (!f.period_from || e.entry_date >= f.period_from) && (!f.period_to || e.entry_date <= f.period_to)).sort((a, b) => a.entry_date < b.entry_date ? 1 : -1)
    .map(e => ({ date: e.entry_date, type: e.entry_type, category: e.category, fund: e.fund_name, title: e.title, amount: Number(e.amount) }));
  return { sections, summary: S, ledger: sections.includes('ledger') ? ledger : [] };
};
Fund.publishForm = (d, onDone) => {
  const p = Fund.period, today = U.today();
  return U.formModal({
    title: 'Publish fund statement to members', size: 'lg', submitLabel: 'Publish', values: { title: 'Fund Statement as on ' + U.fmtDate(p.to || today), period_to: p.to || today, period_from: p.from || '' },
    fields: [{ name: 'title', label: 'Title', required: true, full: true }, { name: 'period_from', label: 'Period from (blank = from the start)', type: 'date' }, { name: 'period_to', label: 'Period to / balances as on', type: 'date', required: true },
    { name: 'note', label: 'Note for members (optional)', type: 'textarea', full: true }, { section: 'What members may see' },
    ...Fund.SECTIONS.map(s => ({ name: 'sec_' + s.k, label: s.label, type: 'checkbox', default: s.k !== 'ledger' && s.k !== 'dues' }))],
    onSubmit: async f => {
      if (f.period_from && f.period_from > f.period_to) throw new Error('"Period from" must be before "Period to".');
      if (!Fund.SECTIONS.some(s => f['sec_' + s.k])) throw new Error('Tick at least one thing to show to members.');
      await DB.insert('fund_publications', { title: f.title, as_on: f.period_to, period_from: f.period_from, period_to: f.period_to, note: f.note, published_by: App.user.name, data: Fund.snapshot(d, f) });
      U.toast('Published - members can now see it'); onDone && await onDone();
    }
  });
};
Fund.uiPublish = async (el, d) => {
  let pubs = C.sortBy(await DB.list('fund_publications'), 'created_at', true);
  const draw = () => {
    el.innerHTML = `<div class="card p-blue"><div class="toolbar"><div class="grow small">Members cannot see the accounts directly. They see only what you <b>publish</b> here - a saved copy of the figures you choose. To update what members see, publish a new statement (older ones stay in their history until deleted).</div><button class="btn primary" id="new">${U.icon('upload', 16)} Publish new statement</button></div>${Fund.periodBar()}
    ${U.table([{ label: 'Title', render: r => `<b>${U.esc(r.title)}</b>` }, { label: 'As on', render: r => U.fmtDate(r.as_on) }, { label: 'Shows', render: r => `${(r.data.sections || []).length} section(s)<br><small>${(r.data.sections || []).map(k => (Fund.SECTIONS.find(s => s.k === k) || {}).label).filter(Boolean).map(U.esc).join(', ')}</small>` },
    { label: 'Published', render: r => U.fmtDateTime(r.created_at) + `<br><small>${U.esc(r.published_by || '')}</small>` }, { label: '', cls: 'act', render: r => `<button class="btn sm" data-pv="${r.id}">Preview as member</button> <button class="btn sm danger-o" data-pd="${r.id}">Unpublish</button>` }], pubs, { empty: 'Nothing has been published yet. Members see "no statement published".' })}</div>`;
    Fund.bindPeriod(el, () => { });
    el.querySelector('#new').onclick = () => Fund.publishForm(d, async () => { pubs = C.sortBy(await DB.list('fund_publications'), 'created_at', true); draw(); });
  };
  U.delegate(el, 'click', '[data-pv]', b => { const p = pubs.find(x => x.id === b.dataset.pv); U.modal({ title: 'Members see this', size: 'lg', body: Fund.viewHTML(p), footer: '<button class="btn primary" data-close>Close</button>' }); });
  U.delegate(el, 'click', '[data-pd]', async b => { if (await U.confirm('Unpublish this statement? Members will no longer see it.', { danger: true, okLabel: 'Unpublish' })) { await DB.remove('fund_publications', b.dataset.pd); pubs = pubs.filter(x => x.id !== b.dataset.pd); U.toast('Unpublished'); draw(); } });
  draw();
  if (App.pending === 'newPub') { App.pending = null; Fund.publishForm(d, async () => { pubs = C.sortBy(await DB.list('fund_publications'), 'created_at', true); draw(); }); }
};

/* ======================= REPORT ======================= */
REPORTS.push({
  id: 'funds', title: 'Society Fund Statement', desc: 'Total fund, cash, bank, loans, income and expenses for a period', filters: [{ name: 'from', label: 'From', type: 'date' }, { name: 'to', label: 'To (balances as on)', type: 'date' }],
  build: async f => {
    const S = Fund.summary(await Fund.load(), { from: f.from || '', to: f.to || '' });
    const rows = [['BALANCES AS ON ' + S.as_on, ''], ['Cash in hand', S.cash], ['Amount in bank', S.bank], ['Loans given to members (principal outstanding)', S.loans_out], ['TOTAL SOCIETY FUND', S.total_fund], ['Interest receivable on loans', S.interest_receivable], ['Subscription dues receivable', S.dues_receivable], ['', ''], ['INCOME', ''], ...S.income.map(x => ['   ' + x.category, x.amount]), ['Total income', S.total_income], ['', ''], ['EXPENSES', ''], ...S.expense.map(x => ['   ' + x.category, x.amount]), ['Total expenses', S.total_expense], ['SURPLUS / (DEFICIT)', S.surplus], ['', ''], ['SPECIAL FUNDS (collected / spent / balance)', ''], ...S.funds.map(x => ['   ' + x.name, `${x.in} / ${x.out} / ${x.balance}`])];
    return { headers: ['Item', 'Amount'], rows };
  }
});
