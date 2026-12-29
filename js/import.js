/* ==========================================================================
   import.js - IMPORT MEMBERS FROM EXCEL (.xlsx) OR CSV
   Works fully in the browser (no library, no server).
   Flow: choose file -> validate every row -> preview -> import -> credentials list
   ========================================================================== */
const Imp = {};

/* ---------- column definitions (template order) ---------- */
Imp.COLS = [
  { key: 'member_no', label: 'Member No', aliases: ['member no', 'membership no', 'member number', 'mem no', 'member id', 'membership number'] },
  { key: 'name', label: 'Full Name', required: true, aliases: ['name', 'full name', 'member name'] },
  { key: 'father_spouse_name', label: 'Father/Spouse Name', aliases: ['father spouse name', 'father name', 'spouse name', 'husband name', 'father husband name', 'father or spouse name'] },
  { key: 'gender', label: 'Gender', aliases: ['gender', 'sex'] },
  { key: 'dob', label: 'Date of Birth', aliases: ['date of birth', 'dob', 'birth date'] },
  { key: 'marital_status', label: 'Marital Status', aliases: ['marital status', 'marital'] },
  { key: 'blood_group', label: 'Blood Group', aliases: ['blood group', 'blood'] },
  { key: 'occupation', label: 'Occupation', aliases: ['occupation', 'profession', 'job'] },
  { key: 'mobile', label: 'Mobile', required: true, aliases: ['mobile', 'mobile no', 'mobile number', 'phone', 'phone no', 'cell', 'cell no', 'contact no', 'contact number'] },
  { key: 'alt_mobile', label: 'Alternate Mobile', aliases: ['alternate mobile', 'alt mobile', 'alternate mobile no', 'alt mobile no', 'alternate phone', 'alternate number'] },
  { key: 'email', label: 'Email', aliases: ['email', 'e mail', 'email id', 'mail id'] },
  { key: 'address', label: 'Address', aliases: ['address', 'residential address'] },
  { key: 'emergency_contact_name', label: 'Emergency Contact Name', aliases: ['emergency contact name', 'emergency contact'] },
  { key: 'emergency_contact_phone', label: 'Emergency Contact Phone', aliases: ['emergency contact phone', 'emergency phone', 'emergency contact no', 'emergency contact number'] },
  { key: 'joined_on', label: 'Date of Joining', aliases: ['date of joining', 'joining date', 'joined on', 'joined', 'doj'] },
  { key: 'membership_type', label: 'Membership Type', aliases: ['membership type', 'member type', 'type'] },
  { key: 'monthly_subscription', label: 'Monthly Subscription', aliases: ['monthly subscription', 'subscription', 'monthly fee', 'monthly subscription rs', 'monthly amount'] },
  { key: 'status', label: 'Status', aliases: ['status', 'member status'] },
  { key: 'remarks', label: 'Remarks', aliases: ['remarks', 'notes', 'remark'] },
  { key: 'password', label: 'Password', aliases: ['password', 'initial password', 'temp password', 'temporary password'] }
];
Imp.norm = s => String(s ?? '').toLowerCase().replace(/\*/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
Imp.colFor = header => { const h = Imp.norm(header); if (!h) return null; return Imp.COLS.find(c => Imp.norm(c.label) === h || c.aliases.some(a => Imp.norm(a) === h)) || null; };

/* ---------- template ---------- */
Imp.template = () => {
  const head = Imp.COLS.map(c => c.label + (c.required ? '*' : ''));
  const s1 = ['', 'Sample Member 1 (DELETE THIS ROW)', 'Sample Father', 'Male', '14/03/1978', 'Married', 'O+', 'Teacher', '9000000001', '', 'sample1@example.com', 'H.No 1-9, Bachupally Village', 'Sample Contact', '9000000002', '01/06/2023', 'Ordinary', '100', 'Active', '', ''];
  const s2 = ['', 'Sample Member 2 (DELETE THIS ROW)', 'Sample Husband', 'Female', '22/07/1985', 'Married', 'A+', 'Homemaker', '9000000003', '', '', 'H.No 2-4, Bachupally Village', '', '', '01/06/2023', 'Life', '100', 'Active', '', ''];
  return U.csv(head, [s1, s2]);
};

/* ---------- CSV parser ---------- */
Imp.parseCSV = text => {
  text = String(text).replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/, 1)[0] || '';
  const delim = [',', ';', '\t'].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
    else if (ch === '"') q = true;
    else if (ch === delim) { row.push(f); f = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += ch;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows;
};

/* ---------- XLSX reader (zip + xml, using the browser's DecompressionStream) ---------- */
Imp.xmlText = s => String(s).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
Imp.colIndex = ref => { const m = /^([A-Z]+)/.exec(ref); let n = 0; for (const ch of m[1]) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };

Imp.readXlsx = async buf => {
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot read Excel files directly. Please save the sheet as CSV (File > Save As > CSV) and import that.');
  const u8 = new Uint8Array(buf), dv = new DataView(buf), td = new TextDecoder();
  let e = u8.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('This is not a valid .xlsx file. Old .xls files are not supported - save as .xlsx or CSV.');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const entries = {};
  for (let i = 0; i < n; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    entries[td.decode(u8.subarray(p + 46, p + 46 + nl))] = { method: dv.getUint16(p + 10, true), csize: dv.getUint32(p + 20, true), lho: dv.getUint32(p + 42, true) };
    p += 46 + nl + el + cl;
  }
  const read = async name => {
    const en = entries[name]; if (!en) return null;
    const start = en.lho + 30 + dv.getUint16(en.lho + 26, true) + dv.getUint16(en.lho + 28, true), data = u8.subarray(start, start + en.csize);
    if (en.method === 0) return td.decode(data);
    if (en.method !== 8) throw new Error('Unsupported compression in the Excel file.');
    return await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  };
  // which sheet is first?
  let sheetPath = 'xl/worksheets/sheet1.xml';
  try {
    const wb = await read('xl/workbook.xml'), rels = await read('xl/_rels/workbook.xml.rels');
    const rid = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(wb)?.[1];
    if (rid && rels) {
      const rel = [...rels.matchAll(/<Relationship\b[^>]*>/g)].map(m => m[0]).find(t => new RegExp(`\\bId="${rid}"`).test(t));
      const target = rel && /\bTarget="([^"]+)"/.exec(rel)?.[1];
      if (target) sheetPath = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
    }
  } catch (er) { /* fall back to sheet1 */ }
  if (!entries[sheetPath]) sheetPath = Object.keys(entries).filter(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0];
  if (!sheetPath) throw new Error('No worksheet found in the Excel file.');
  const shared = [], ss = await read('xl/sharedStrings.xml');
  if (ss) for (const m of ss.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) shared.push(Imp.xmlText([...m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join('')));
  const xml = await read(sheetPath), grid = [];
  for (const m of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const attrs = m[1], body = m[2] || '', ref = /\br="([A-Z]+)(\d+)"/.exec(attrs); if (!ref) continue;
    const t = /\bt="(\w+)"/.exec(attrs)?.[1]; let val = '';
    if (t === 'inlineStr') val = Imp.xmlText([...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join(''));
    else { const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body); if (v) val = t === 's' ? (shared[+v[1]] ?? '') : t === 'b' ? (v[1] === '1' ? 'TRUE' : 'FALSE') : Imp.xmlText(v[1]); }
    const r = +ref[2] - 1, c = Imp.colIndex(ref[1]); (grid[r] = grid[r] || [])[c] = val;
  }
  return Array.from(grid, r => Array.from(r || [], x => x ?? ''));
};

Imp.readFile = async file => {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xlsx') || name.endsWith('.xlsm')) return Imp.readXlsx(await file.arrayBuffer());
  if (name.endsWith('.xls')) throw new Error('Old .xls files are not supported. In Excel choose File > Save As > "Excel Workbook (.xlsx)" or "CSV", then import that file.');
  return Imp.parseCSV(await file.text());
};

/* ---------- value normalisers ---------- */
const MON_ = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
Imp.date = v => {
  v = String(v ?? '').trim(); if (!v) return { v: null };
  let y, m, d, x;
  if ((x = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(v))) { y = +x[1]; m = +x[2]; d = +x[3]; }
  else if ((x = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(v))) { d = +x[1]; m = +x[2]; y = +x[3]; }
  else if ((x = /^(\d{1,2})[-\s/.]([A-Za-z]{3})[a-z]*[-\s/.,]*(\d{4})$/.exec(v)) && MON_[x[2].toLowerCase()]) { d = +x[1]; m = MON_[x[2].toLowerCase()]; y = +x[3]; }
  else if (/^\d{5}(\.\d+)?$/.test(v)) { const t = new Date(Date.UTC(1899, 11, 30) + Math.floor(+v) * 86400000); y = t.getUTCFullYear(); m = t.getUTCMonth() + 1; d = t.getUTCDate(); }
  else return { err: `"${v}" is not a valid date (use DD/MM/YYYY)` };
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d || y < 1900 || y > 2100) return { err: `"${v}" is not a valid date` };
  return { v: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` };
};
Imp.mobile = (v, label = 'Mobile') => {
  v = String(v ?? '').trim(); if (!v) return { v: null };
  if (/^[\d.]+e\+?\d+$/i.test(v)) return { err: `${label} "${v}" is in scientific format. In Excel, format the column as Number (0 decimals) and save again` };
  let d = v.replace(/[\s\-().]/g, '').replace(/\.0+$/, '');
  if (d.startsWith('+91')) d = d.slice(3); else if (/^91\d{10}$/.test(d)) d = d.slice(2); else if (/^0\d{10}$/.test(d)) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? { v: d } : { err: `${label} "${v}" is not a valid 10-digit mobile number` };
};
Imp.pick = (v, list, label) => {
  v = String(v ?? '').trim(); if (!v) return { v: null };
  const k = x => x.toLowerCase().replace(/\s+/g, '');
  const hit = list.find(x => k(x) === k(v));
  return hit ? { v: hit } : { err: `${label} "${v}" must be one of: ${list.join(', ')}` };
};
Imp.gender = v => {
  v = String(v ?? '').trim().toLowerCase(); if (!v) return { v: null };
  if (['m', 'male', 'man', 'boy'].includes(v)) return { v: 'Male' };
  if (['f', 'female', 'woman', 'girl'].includes(v)) return { v: 'Female' };
  if (['o', 'other', 'others', 'transgender', 't'].includes(v)) return { v: 'Other' };
  return { err: `Gender "${v}" must be Male, Female or Other` };
};
Imp.randomPw = () => {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789', r = new Uint32Array(7); (window.crypto || crypto).getRandomValues(r);
  return [...r].map(x => a[x % a.length]).join('');
};

/* ---------- validation ---------- */
Imp.validate = (table, existing, opts) => {
  const settings = App.settings || {}, prefix = settings.member_prefix || 'MEM';
  const header = table[0] || [], map = {}, ignored = [];
  header.forEach((h, i) => { const c = Imp.colFor(h); if (c && map[c.key] === undefined) map[c.key] = i; else if (String(h || '').trim()) ignored.push(String(h).trim()); });
  const fatal = ['name', 'mobile'].filter(k => map[k] === undefined).map(k => Imp.COLS.find(c => c.key === k).label);
  if (fatal.length) return { fatal: `The file has no "${fatal.join('" and "')}" column. Download the template to see the expected column names.`, items: [], ignored };

  const byMobile = new Map(existing.map(m => [m.mobile, m])), byNo = new Map(existing.map(m => [m.member_no, m]));
  const seenMobile = new Map(), seenNo = new Map(), items = [];
  table.slice(1).forEach((cells, idx) => {
    const line = idx + 2, raw = {}; let any = false;
    Object.keys(map).forEach(k => { raw[k] = String(cells[map[k]] ?? '').trim(); if (raw[k]) any = true; });
    if (!any) return;
    const it = { line, raw, data: {}, errs: [], warns: [], status: 'new', pw: null };
    const take = (key, res) => { if (res.err) it.errs.push(res.err); else it.data[key] = res.v; };

    if (/delete this row/i.test(raw.name)) it.errs.push('This is a sample row from the template - delete it from your file');
    take('name', raw.name ? { v: raw.name.replace(/\s+/g, ' ') } : { err: 'Full Name is missing' });
    take('mobile', raw.mobile ? Imp.mobile(raw.mobile) : { err: 'Mobile is missing' });
    take('father_spouse_name', { v: raw.father_spouse_name || null });
    take('gender', Imp.gender(raw.gender)); take('dob', Imp.date(raw.dob));
    take('marital_status', Imp.pick(raw.marital_status, ['Single', 'Married', 'Widowed', 'Other'], 'Marital Status'));
    take('blood_group', Imp.pick(raw.blood_group, C.BLOOD, 'Blood Group'));
    take('occupation', { v: raw.occupation || null });
    take('alt_mobile', Imp.mobile(raw.alt_mobile, 'Alternate Mobile'));
    take('emergency_contact_phone', Imp.mobile(raw.emergency_contact_phone, 'Emergency Phone'));
    take('email', !raw.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.email) ? { v: raw.email || null } : { err: `Email "${raw.email}" is not valid` });
    take('address', { v: raw.address || null }); take('emergency_contact_name', { v: raw.emergency_contact_name || null });
    take('joined_on', Imp.date(raw.joined_on));
    take('membership_type', Imp.pick(raw.membership_type, C.MEMBER_TYPES, 'Membership Type'));
    take('status', Imp.pick(raw.status, C.STATUSES, 'Status'));
    take('remarks', { v: raw.remarks || null });
    if (raw.monthly_subscription) { const n = Number(raw.monthly_subscription.replace(/[^\d.]/g, '')); take('monthly_subscription', isFinite(n) && n >= 0 && /\d/.test(raw.monthly_subscription) ? { v: n } : { err: `Monthly Subscription "${raw.monthly_subscription}" is not a number` }); }
    else it.data.monthly_subscription = null;
    if (raw.dob && it.data.dob && it.data.dob > U.today()) it.errs.push('Date of Birth is in the future');
    if (raw.password) { if (raw.password.length < 6) it.errs.push('Password must have at least 6 characters'); else it.pw = raw.password; }
    if (raw.member_no) it.data.member_no = raw.member_no; else it.data.member_no = null;

    // duplicates
    const mob = it.data.mobile;
    if (mob) {
      if (seenMobile.has(mob)) it.errs.push(`Mobile ${mob} is repeated in this file (row ${seenMobile.get(mob)})`); else seenMobile.set(mob, line);
      const ex = byMobile.get(mob);
      if (ex) { it.target = ex; it.status = opts.mode === 'update' ? 'update' : 'skip'; if (it.status === 'skip') it.warns.push('Already registered' + (ex.name ? ' as ' + ex.name : '') + ' - skipped'); else it.warns.push('Existing member will be updated'); }
    }
    if (it.data.member_no && it.status !== 'update') {
      const no = it.data.member_no;
      if (seenNo.has(no)) it.errs.push(`Member No ${no} is repeated in this file (row ${seenNo.get(no)})`); else seenNo.set(no, line);
      if (byNo.has(no) && !(it.target && it.target.id === byNo.get(no).id)) it.errs.push(`Member No ${no} is already used by ${byNo.get(no).name}`);
    }
    if (it.status === 'update') delete it.data.member_no;
    if (it.errs.length) it.status = 'error';
    items.push(it);
  });

  // auto-number members that have no Member No
  const used = new Set([...byNo.keys(), ...[...seenNo.keys()]]);
  let max = 0; used.forEach(no => { const n = parseInt(String(no).split('-').pop(), 10); if (!isNaN(n)) max = Math.max(max, n); });
  items.forEach(it => {
    if (it.status !== 'new') return;
    if (!it.data.member_no) { let no; do { max++; no = `${prefix}-${String(max).padStart(3, '0')}`; } while (used.has(no)); it.data.member_no = no; used.add(no); it.auto = true; }
    it.data.status = it.data.status || 'Active'; it.data.membership_type = it.data.membership_type || 'Ordinary';
    it.data.joined_on = it.data.joined_on || U.today();
    if (it.data.monthly_subscription == null) it.data.monthly_subscription = settings.default_monthly_subscription ?? 100;
    if (!it.pw) it.pw = opts.commonPw || Imp.randomPw();
  });
  // for updates: only touch the cells that were filled in
  items.filter(i => i.status === 'update').forEach(it => { Object.keys(it.data).forEach(k => { if (it.data[k] === null || it.data[k] === undefined) delete it.data[k]; }); });
  return { items, ignored };
};

/* ---------- run ---------- */
Imp.run = async (items, onProgress) => {
  const todo = items.filter(i => i.status === 'new' || i.status === 'update'), out = []; let n = 0;
  for (const it of todo) {
    const res = { it, ok: true, note: '' };
    try {
      if (it.status === 'new') {
        const r = await DB.insert('members', it.data); res.id = r.id;
        try { await DB.auth.setPassword('member', r.id, it.pw); } catch (e) { res.ok = false; res.loginFailed = true; res.note = 'Member saved, but login could not be created: ' + e.message; }
      } else {
        await DB.update('members', it.target.id, it.data); res.id = it.target.id;
        if (it.pw) await DB.auth.setPassword('member', it.target.id, it.pw);
      }
    } catch (e) { res.ok = false; res.note = e.message; }
    out.push(res); onProgress && onProgress(++n, todo.length);
  }
  return out;
};

/* ---------- UI ---------- */
Imp.open = ({ onDone } = {}) => {
  const m = U.modal({ title: 'Import Members from Excel / CSV', size: 'lg', body: '<div id="impBody"></div>' });
  const box = m.el.querySelector('#impBody');
  let table = null, existing = [], fileName = '';

  const step1 = () => {
    box.innerHTML = `
    <div class="note"><b>How it works</b>
      <ol class="steps"><li>Download the template and fill one row per member (delete the 2 sample rows).</li>
      <li>Only <b>Full Name</b> and <b>Mobile</b> are compulsory. Leave <b>Member No</b> and <b>Password</b> blank to have them created automatically.</li>
      <li>Dates: DD/MM/YYYY. Gender: Male / Female / Other. Mobile: 10 digits.</li>
      <li>Choose the file below. You will see a check of every row <b>before</b> anything is saved.</li></ol></div>
    <div class="toolbar"><button class="btn" id="tpl">${U.icon('download', 16)} Download template (CSV)</button></div>
    <div class="fg"><label>Choose your file (.xlsx or .csv)</label><input type="file" id="impFile" accept=".xlsx,.xlsm,.csv,.txt"></div>
    <div id="impErr" class="lerr"></div>`;
    box.querySelector('#tpl').onclick = () => U.download('members_import_template.csv', Imp.template(), 'text/csv');
    box.querySelector('#impFile').onchange = async e => {
      const f = e.target.files[0]; if (!f) return; const err = box.querySelector('#impErr'); err.textContent = '';
      try { table = await Imp.readFile(f); fileName = f.name; existing = await DB.list('members'); if (!table.length) throw new Error('The file is empty.'); step2(); }
      catch (ex) { err.textContent = ex.message; e.target.value = ''; }
    };
  };

  const step2 = () => {
    const opts = () => ({ mode: box.querySelector('#optMode')?.value || 'skip', commonPw: (box.querySelector('#optPw')?.value || '').trim() });
    const render = () => {
      const o = opts(), pwBad = o.commonPw && o.commonPw.length < 6;
      const v = Imp.validate(table, existing, o);
      if (v.fatal) { box.innerHTML = `<div class="note bad">${U.esc(v.fatal)}</div><p><button class="btn" id="back">Choose another file</button></p>`; box.querySelector('#back').onclick = step1; return; }
      const cnt = s => v.items.filter(i => i.status === s).length, ok = cnt('new') + cnt('update');
      const label = { new: ['ok', 'Will add'], update: ['info', 'Will update'], skip: ['warn', 'Skipped'], error: ['bad', 'Error'] };
      box.innerHTML = `
      <p class="sumline"><b>${U.esc(fileName)}</b> - ${v.items.length} row(s) read</p>
      <div class="imp-sum"><span class="badge ok">${cnt('new')} will be added</span><span class="badge info">${cnt('update')} will be updated</span><span class="badge warn">${cnt('skip')} skipped</span><span class="badge bad">${cnt('error')} with errors</span></div>
      ${v.ignored.length ? `<p class="small muted">Columns not recognised and ignored: ${v.ignored.map(U.esc).join(', ')}</p>` : ''}
      <div class="toolbar">
        <div class="fg"><label>If the mobile number is already registered</label><select id="optMode"><option value="skip"${o.mode === 'skip' ? ' selected' : ''}>Skip that row</option><option value="update"${o.mode === 'update' ? ' selected' : ''}>Update the existing member</option></select></div>
        <div class="fg"><label>Same password for everyone (optional)</label><input id="optPw" value="${U.esc(o.commonPw)}" placeholder="Leave blank = random password for each"><small>${pwBad ? '<span class="neg">At least 6 characters</span>' : 'Passwords given in the file are always used first'}</small></div></div>
      <div class="imp-scroll">${U.table([
        { label: 'Row', render: r => r.line }, { label: 'Name', render: r => U.esc(r.data.name || r.raw.name || '') }, { label: 'Mobile', render: r => U.esc(r.data.mobile || r.raw.mobile || '') },
        { label: 'Member No', render: r => r.status === 'update' ? U.esc(r.target.member_no) : U.esc(r.data.member_no || '') + (r.auto ? ' <small>(auto)</small>' : '') },
        { label: 'Result', render: r => `<span class="badge ${label[r.status][0]}">${label[r.status][1]}</span>` },
        { label: 'Details', render: r => `<small class="${r.errs.length ? 'neg' : ''}">${U.esc([...r.errs, ...r.warns].join('; '))}</small>` }], v.items, { cls: 'compact' })}</div>
      <div class="modal-actions">
        <button class="btn ghost" id="back">Choose another file</button>
        <button class="btn primary" id="go" ${ok && !pwBad ? '' : 'disabled'}>Import ${ok} member(s)</button></div>
      ${cnt('error') ? '<p class="small muted">Rows with errors are not imported. Fix them in your file and import again - rows already registered are skipped automatically, so it is safe to re-import the same file.</p>' : ''}`;
      box.querySelector('#optMode').onchange = render;
      box.querySelector('#optPw').onchange = render;
      box.querySelector('#back').onclick = step1;
      box.querySelector('#go').onclick = async () => {
        box.innerHTML = `<h4 class="fsec">Importing...</h4><div class="progress"><i id="pb"></i></div><p id="pt" class="sumline">0 / ${ok}</p><p class="small muted">Please keep this window open.</p>`;
        const res = await Imp.run(v.items, (n, t) => { box.querySelector('#pb').style.width = (n / t * 100) + '%'; box.querySelector('#pt').textContent = `${n} / ${t}`; });
        onDone && await onDone(); step3(res, v.items);
      };
    };
    render();
  };

  const step3 = (res, items) => {
    const good = res.filter(r => r.ok), bad = res.filter(r => !r.ok), withPw = res.filter(r => r.ok && r.id && r.it.pw);
    const link = /^https?:/.test(location.href) ? location.href.split('#')[0] : '';
    box.innerHTML = `
    <div class="note ${bad.length ? 'warn' : 'good'}"><b>Import finished.</b> ${good.length} member(s) saved${bad.length ? `, <span class="neg">${bad.length} problem(s)</span>` : ''}.</div>
    ${bad.length ? `<div class="imp-scroll">${U.table([{ label: 'Row', render: r => r.it.line }, { label: 'Name', render: r => U.esc(r.it.data.name) }, { label: 'Problem', render: r => `<small class="neg">${U.esc(r.note)}</small>` }], bad)}</div>` : ''}
    <h4 class="fsec">Login details to give to members</h4>
    <p class="small"><b>Keep this list private.</b> It cannot be shown again, because passwords are stored securely. Members must change their password at first login. You can always reset one from Member Management &gt; Edit.</p>
    <div class="fg"><label>App link to include in WhatsApp messages (optional)</label><input id="appLink" value="${U.esc(link)}" placeholder="https://yoursite.netlify.app"></div>
    <div class="toolbar"><button class="btn primary" id="dlc">${U.icon('download', 16)} Download login list (CSV)</button></div>
    <div class="imp-scroll">${U.table([{ label: 'Member No', render: r => U.esc(r.it.status === 'update' ? r.it.target.member_no : r.it.data.member_no) }, { label: 'Name', render: r => U.esc(r.it.data.name || r.it.target?.name) },
    { label: 'Mobile', render: r => U.esc(r.it.data.mobile || r.it.target?.mobile) }, { label: 'Password', render: r => `<code>${U.esc(r.it.pw)}</code>` }, { label: '', cls: 'act', render: r => `<a class="btn sm" data-wa="${r.id}" target="_blank" rel="noopener">WhatsApp</a>` }], withPw, { empty: 'No new passwords were created.' })}</div>
    <div class="modal-actions"><button class="btn primary" data-close>Done</button></div>`;
    const rowOf = id => withPw.find(r => r.id === id);
    const wa = a => { const r = rowOf(a.dataset.wa), mob = r.it.data.mobile || r.it.target.mobile, nm = r.it.data.name || r.it.target.name, lk = box.querySelector('#appLink').value.trim(); a.href = 'https://wa.me/91' + mob + '?text=' + encodeURIComponent(`Dear ${nm}, your login for the ${App.settings.society_name} app:\nMobile: ${mob}\nTemporary password: ${r.it.pw}\n${lk ? 'Open: ' + lk + '\n' : ''}You will be asked to change the password after your first login.`); };
    U.$$('[data-wa]', box).forEach(wa);
    box.querySelector('#appLink').oninput = () => U.$$('[data-wa]', box).forEach(wa);
    box.querySelector('#dlc').onclick = () => U.download('member_logins_' + U.today() + '.csv', U.csv(['Member No', 'Name', 'Mobile', 'Temporary Password'], withPw.map(r => [r.it.status === 'update' ? r.it.target.member_no : r.it.data.member_no, r.it.data.name || r.it.target.name, r.it.data.mobile || r.it.target.mobile, r.it.pw])), 'text/csv');
  };
  step1();
};
