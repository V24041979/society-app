/* demo.js - optional sample data for testing (Admin > Reports and Exports > Settings > Load Demo Data) */
async function seedDemo() {
  const existing = await DB.list('members');
  if (existing.some(m => m.member_no === 'DEMO-001')) throw new Error('Demo data is already loaded.');
  const people = [
    ['Joseph Reddy', 'Male', '9876500001', '1978-03-14', 'Teacher'], ['Mary Anitha', 'Female', '9876500002', '1985-07-22', 'Nurse'],
    ['Prasad Kumar', 'Male', '9876500003', '1972-11-05', 'Farmer'], ['Rosy Rani', 'Female', '9876500004', '1990-01-30', 'Homemaker'],
    ['Thomas Babu', 'Male', '9876500005', '1968-09-18', 'Shop owner'], ['Sunitha Mary', 'Female', '9876500006', '1982-' + U.thisMonth().slice(5) + '-12', 'Tailor'],
    ['Anil Kumar D', 'Male', '9876500007', '1995-05-09', 'Driver'], ['Lalitha Kumari', 'Female', '9876500008', '1960-12-25', 'Retired']
  ];
  const pwd = 'Member@123', ids = [];
  for (let i = 0; i < people.length; i++) {
    const [name, gender, mobile, dob, occupation] = people[i];
    const m = await DB.insert('members', {
      member_no: 'DEMO-' + String(i + 1).padStart(3, '0'), name, father_spouse_name: 'S/o or W/o Demo', gender, dob, mobile, occupation, address: 'Bachupally Village, Kandukur Mandal, Rangareddy Dist.',
      joined_on: '2023-06-01', membership_type: i === 4 ? 'Life' : 'Ordinary', monthly_subscription: 100, status: 'Active', marital_status: 'Married', blood_group: ['O+', 'A+', 'B+', 'AB+'][i % 4]
    });
    await DB.auth.setPassword('member', m.id, pwd); ids.push(m.id);
    await DB.insert('family_members', { member_id: m.id, name: 'Demo Spouse ' + (i + 1), relation: 'Spouse', gender: gender === 'Male' ? 'Female' : 'Male', dob: '1980-04-04' });
    if (i % 2 === 0) await DB.insert('family_members', { member_id: m.id, name: 'Demo Child ' + (i + 1), relation: 'Son', gender: 'Male', dob: '2010-08-15', occupation: 'Student' });
  }
  const months = [-2, -1, 0].map(U.monthOffset);
  let n = 1;
  for (const mo of months) for (let i = 0; i < ids.length; i++) {
    const sub = await DB.insert('subscriptions', { member_id: ids[i], period: mo, amount: 100, due_date: mo + '-10' });
    const paidChance = mo === U.monthOffset(0) ? i < 3 : i % 4 !== 3;
    if (paidChance) await DB.insert('payments', { receipt_no: `${App.settings.receipt_prefix}-${mo.slice(0, 4)}-D${String(n++).padStart(3, '0')}`, member_id: ids[i], subscription_id: sub.id, purpose: 'Subscription', amount: 100, payment_date: mo + '-' + String(5 + i).padStart(2, '0'), mode: ['Cash', 'UPI'][i % 2], received_by: App.user.name });
  }
  // sample loans (one running with a part repayment, one overdue)
  const ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
  const l1 = await DB.insert('loans', { loan_no: 'LN-001', member_id: ids[0], loan_date: ago(120), principal: 20000, interest_rate: 12, rate_period: 'Per Year', interest_type: 'Simple', tenure_months: 12, due_date: Loan.addMonths(ago(120), 12), overdue_interest: true, purpose: 'House repair', guarantor: 'DEMO-003 - Prasad Kumar (9876500003)', guarantor_member_id: ids[2], disbursed_mode: 'Cash' });
  await DB.insert('loan_repayments', { loan_id: l1.id, receipt_no: `LR-${U.today().slice(0, 4)}-0001`, payment_date: ago(40), amount: 1000, mode: 'UPI', received_by: App.user.name });
  await DB.insert('loans', { loan_no: 'LN-002', member_id: ids[2], loan_date: ago(300), principal: 10000, interest_rate: 2, rate_period: 'Per Month', interest_type: 'Simple', tenure_months: 6, due_date: Loan.addMonths(ago(300), 6), overdue_interest: true, purpose: 'Business', disbursed_mode: 'Bank Transfer' });
  // sample fund data
  App.settings = await DB.settings.save({ opening_date: ago(150), opening_cash: 40000, opening_bank: 25000 });
  const fe = (n, o) => DB.insert('fund_entries', { entry_date: ago(n), fund_name: 'General', account: 'Cash', show_members: true, created_by: App.user.name, ...o });
  await fe(100, { entry_type: 'Income', category: 'Donations', account: 'Bank', amount: 5000, title: 'Donation from well-wisher' });
  await fe(90, { entry_type: 'Expense', category: 'Events & Festivals', amount: 3500, title: 'Christmas celebration' });
  await fe(60, { entry_type: 'Transfer', category: 'Bank Deposit (Cash to Bank)', amount: 2000, title: 'Cash deposited in bank' });
  await fe(45, { entry_type: 'Income', category: 'Bank Interest', account: 'Bank', amount: 320, title: 'Savings account interest' });
  await fe(30, { entry_type: 'Expense', category: 'Office & Printing', amount: 650, title: 'Receipt books and stationery' });
  await fe(20, { entry_type: 'Income', category: 'Special Fund Collections', fund_name: 'Special Fund', account: 'Bank', amount: 10000, title: 'Church hall repair collection' });
  await fe(10, { entry_type: 'Expense', category: 'Special Fund Expense', fund_name: 'Special Fund', account: 'Bank', amount: 4000, title: 'Hall repair - advance to contractor', show_members: false });
  await DB.insert('announcements', { title: 'Welcome to the Society App', category: 'General', priority: 'Important', publish_date: U.today(), pinned: true, created_by: App.user.name, message: 'Dear members,\nYou can now view your subscription status, payment history and society documents in this app. Please keep your family details up to date.' });
  await DB.insert('announcements', { title: 'Monthly Prayer Meeting', category: 'Prayer', priority: 'Normal', publish_date: U.today(), created_by: App.user.name, message: 'Monthly prayer meeting will be held at the society office. All are welcome.' });
  const d = new Date(); d.setDate(d.getDate() + 10); const future = d.toISOString().slice(0, 10);
  const past = new Date(); past.setDate(past.getDate() - 20);
  const pm = await DB.insert('meetings', { title: 'Monthly Committee Meeting', meeting_type: 'Committee', meeting_date: past.toISOString().slice(0, 10), meeting_time: '18:00', venue: 'Society Office', status: 'Completed', agenda: 'Accounts review', minutes: 'Accounts approved. Next meeting to be fixed.' });
  for (const id of ids.slice(0, 6)) await DB.insert('meeting_attendance', { meeting_id: pm.id, member_id: id });
  await DB.insert('meetings', { title: 'General Body Meeting', meeting_type: 'General Body', meeting_date: future, meeting_time: '17:00', venue: 'Society Office, Bachupally', status: 'Scheduled', agenda: '1. Accounts\n2. Annual programme\n3. Any other matter' });
  await DB.insert('documents', { title: 'Society Registration Certificate (sample link)', category: 'Registration', description: 'Replace with your real document', file_url: 'https://example.com/', uploaded_on: U.today() });
  await DB.insert('messages', { member_id: ids[0], subject: 'Change of address', message: 'Kindly update my address in the records.', status: 'New' });
}
