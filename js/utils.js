/* ==========================================================================
   utils.js - small UI helpers (icons, toast, modal, forms, tables, export)
   ========================================================================== */
const U = {};

/* ---------- icons ---------- */
U.ICONS = {
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
  heart: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
  clip: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/>',
  card: '<rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/>',
  bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  file: '<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/>',
  mail: '<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  chart: '<line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/>',
  menu: '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  key: '<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.78 7.78 5.5 5.5 0 0 1 7.78-7.78zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  coins: '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  chat: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
  bank: '<line x1="3" y1="21" x2="21" y2="21"/><line x1="3" y1="10" x2="21" y2="10"/><polyline points="5 6 12 3 19 6"/><line x1="4" y1="10" x2="4" y2="21"/><line x1="20" y1="10" x2="20" y2="21"/><line x1="8" y1="14" x2="8" y2="17"/><line x1="12" y1="14" x2="12" y2="17"/><line x1="16" y1="14" x2="16" y2="17"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>'
};
U.icon = (n, s = 20) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${U.ICONS[n] || ''}</svg>`;

/* ---------- basics ---------- */
U.$ = (s, r = document) => r.querySelector(s);
U.$$ = (s, r = document) => [...r.querySelectorAll(s)];
U.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
U.today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
U.thisMonth = () => U.today().slice(0, 7);
U.monthOffset = n => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
U.fmtDate = d => { if (!d) return '-'; const x = new Date(String(d).length === 10 ? d + 'T00:00:00' : d); if (isNaN(x)) return U.esc(d); return String(x.getDate()).padStart(2, '0') + ' ' + MON[x.getMonth()] + ' ' + x.getFullYear(); };
U.fmtDateTime = d => { if (!d) return '-'; const x = new Date(d); return U.fmtDate(d) + ', ' + x.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }); };
U.fmtTime = t => { if (!t) return ''; const [h, m] = t.split(':'); const hh = +h; return ((hh % 12) || 12) + ':' + m + ' ' + (hh >= 12 ? 'PM' : 'AM'); };
U.money = n => '\u20B9' + (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
U.age = dob => { if (!dob) return ''; const b = new Date(dob), t = new Date(); let a = t.getFullYear() - b.getFullYear(); if (t < new Date(t.getFullYear(), b.getMonth(), b.getDate())) a--; return a; };
U.initials = n => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
U.noPhoto = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#dfe8f7"/><circle cx="50" cy="38" r="18" fill="#9db3d6"/><path d="M14 100c0-22 16-36 36-36s36 14 36 36z" fill="#9db3d6"/></svg>');
U.avatar = (m, cls = '') => `<img class="avatar ${cls}" src="${U.esc((m && m.photo_url) || U.noPhoto)}" alt="">`;
U.badge = t => {
  const g = ['Paid', 'Active', 'Completed', 'Replied', 'Normal', 'Up to date', 'Repaid'], a = ['Pending', 'Scheduled', 'New', 'Partial', 'Important', 'Dues pending'], r = ['Overdue', 'Inactive', 'Suspended', 'Cancelled', 'Urgent', 'Closed'];
  const c = g.includes(t) ? 'ok' : a.includes(t) ? 'warn' : r.includes(t) ? 'bad' : 'info';
  return `<span class="badge ${c}">${U.esc(t)}</span>`;
};
U.words = n => {
  n = Math.floor(Math.abs(n)); if (!n) return 'Zero';
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = x => x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? ' ' + a[x % 10] : '');
  const three = x => (x >= 100 ? a[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' : '') : '') + (x % 100 ? two(x % 100) : '');
  const parts = [[Math.floor(n / 1e7), 'Crore'], [Math.floor(n / 1e5) % 100, 'Lakh'], [Math.floor(n / 1e3) % 100, 'Thousand'], [n % 1000, '']];
  return parts.filter(p => p[0]).map(p => (p[1] ? two(p[0]) + ' ' + p[1] : three(p[0]))).join(' ');
};
U.debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
U.delegate = (root, ev, sel, fn) => root.addEventListener(ev, e => { const t = e.target.closest(sel); if (t && root.contains(t)) fn(t, e); });
U.rand = n => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');

/* ---------- toast ---------- */
U.toast = (msg, type = 'ok') => {
  let box = document.getElementById('toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
  const t = document.createElement('div'); t.className = 'toast ' + type; t.textContent = msg; box.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, type === 'error' ? 5000 : 2800);
};

/* ---------- modal ---------- */
U.modal = ({ title, body, footer = '', size = '' }) => {
  const bd = document.createElement('div'); bd.className = 'modal-backdrop';
  bd.innerHTML = `<div class="modal ${size}" role="dialog" aria-modal="true"><div class="modal-head"><h3>${title}</h3><button type="button" class="icon-btn" data-close aria-label="Close">&times;</button></div><div class="modal-body">${body}</div>${footer ? `<div class="modal-foot">${footer}</div>` : ''}</div>`;
  document.body.appendChild(bd); document.body.classList.add('modal-open');
  const close = () => { bd.remove(); if (!document.querySelector('.modal-backdrop')) document.body.classList.remove('modal-open'); };
  bd.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
  return { el: bd, close, body: bd.querySelector('.modal-body') };
};
U.confirm = (message, { okLabel = 'Confirm', danger = false, title = 'Please confirm' } = {}) => new Promise(res => {
  const m = U.modal({ title, size: 'sm', body: `<p class="confirm-text">${message}</p>`, footer: `<button class="btn ghost" data-no>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-yes>${okLabel}</button>` });
  m.el.querySelector('[data-no]').onclick = () => { m.close(); res(false); };
  m.el.querySelector('[data-close]').onclick = () => { m.close(); res(false); };
  m.el.querySelector('[data-yes]').onclick = () => { m.close(); res(true); };
});
U.alert = (message, title = 'Notice') => new Promise(res => {
  const m = U.modal({ title, size: 'sm', body: `<p class="confirm-text">${message}</p>`, footer: '<button class="btn primary" data-ok>OK</button>' });
  m.el.querySelector('[data-ok]').onclick = () => { m.close(); res(); };
});

/* ---------- form fields ---------- */
U.optHtml = (options, val) => (options || []).map(o => {
  const ov = typeof o === 'object' ? o.value : o, ol = typeof o === 'object' ? o.label : o;
  return `<option value="${U.esc(ov)}"${String(ov) === String(val ?? '') ? ' selected' : ''}>${U.esc(ol)}</option>`;
}).join('');

U.field = (f, v) => {
  if (f.section) return `<h4 class="fsec">${f.section}</h4>`;
  const val = v ?? f.default ?? '';
  const attrs = [`name="${f.name}"`, f.required && 'required', f.readonly && 'readonly', f.disabled && 'disabled',
  f.pattern && `pattern="${f.pattern}"`, f.maxlength && `maxlength="${f.maxlength}"`, f.minlength && `minlength="${f.minlength}"`, f.min != null && `min="${f.min}"`,
  f.max != null && `max="${f.max}"`, f.step && `step="${f.step}"`, f.placeholder && `placeholder="${U.esc(f.placeholder)}"`,
  f.title && `title="${U.esc(f.title)}"`, f.inputmode && `inputmode="${f.inputmode}"`, f.autocomplete && `autocomplete="${f.autocomplete}"`,
  f.id && `id="${f.id}"`].filter(Boolean).join(' ');
  const label = `<label>${f.label}${f.required ? ' <span class="req">*</span>' : ''}</label>`;
  const cls = 'fg' + (f.full ? ' full' : '');
  let input;
  switch (f.type) {
    case 'select': input = `<select ${attrs}><option value="">-- Select --</option>${U.optHtml(f.options, val)}</select>`; break;
    case 'combo': {
      const opts = f.options || [], inList = val === '' || opts.map(String).includes(String(val)), cur = inList ? val : '__other';
      return `<div class="${cls} combo-field">${label}<select data-combo ${f.required ? 'required' : ''}><option value="">-- Select --</option>${U.optHtml(opts, cur)}<option value="__other"${cur === '__other' ? ' selected' : ''}>Other (type below)</option></select>
        <input type="text" data-combo-other placeholder="${U.esc(f.otherPlaceholder || 'Type here')}" maxlength="80" value="${inList ? '' : U.esc(val)}"${inList ? ' hidden' : ' required'}>
        <input type="hidden" name="${f.name}" value="${U.esc(val)}">${f.help ? `<small>${f.help}</small>` : ''}</div>`;
    }
    case 'textarea': input = `<textarea ${attrs} rows="${f.rows || 3}">${U.esc(val)}</textarea>`; break;
    case 'checkbox': return `<div class="${cls}"><label class="chk"><input type="checkbox" ${attrs}${val ? ' checked' : ''}> ${f.label}</label>${f.help ? `<small>${f.help}</small>` : ''}</div>`;
    case 'photo':
      return `<div class="fg full photo-field">${label}<div class="photo-row"><img class="photo-prev" src="${U.esc(val || U.noPhoto)}" alt=""><div><input type="file" accept="image/*" data-kind="photo"><small>JPG / PNG. The picture is resized automatically.</small></div><input type="hidden" name="${f.name}" value="${U.esc(val)}"></div></div>`;
    case 'file':
      return `<div class="fg full file-field">${label}<input type="file" data-kind="file" data-max="${f.maxKB || 700}"><input type="hidden" name="${f.name}" value="${U.esc(val)}"><input type="hidden" name="${f.nameField || 'file_name'}" value="${U.esc(f.fileName || '')}"><small class="file-note">${f.help || ''}</small></div>`;
    default: input = `<input type="${f.type || 'text'}" ${attrs} value="${U.esc(val)}">`;
  }
  return `<div class="${cls}">${label}${input}${f.help ? `<small>${f.help}</small>` : ''}</div>`;
};
U.fields = (fields, values = {}) => fields.map(f => U.field(f, values[f.name])).join('');

U.resizeImage = (file, size = 260) => new Promise((res, rej) => {
  const url = URL.createObjectURL(file), img = new Image();
  img.onload = () => {
    const s = Math.min(img.width, img.height), c = document.createElement('canvas'); c.width = c.height = size;
    c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
    URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.75));
  };
  img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bad image')); };
  img.src = url;
});

U.resizeKeep = (file, max = 700) => new Promise((res, rej) => {
  const url = URL.createObjectURL(file), img = new Image();
  img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/png')); };
  img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bad image')); }; img.src = url;
});

U.bindFields = root => {
  U.$$('.combo-field', root).forEach(w => {
    const sel = w.querySelector('[data-combo]'), oth = w.querySelector('[data-combo-other]'), hid = w.querySelector('input[type=hidden]');
    const sync = () => { const other = sel.value === '__other'; oth.hidden = !other; oth.required = other; hid.value = other ? oth.value.trim() : sel.value; if (other && document.activeElement === sel) oth.focus(); };
    sel.addEventListener('change', sync); oth.addEventListener('input', sync);
  });
  U.$$('input[data-kind=photo]', root).forEach(inp => inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    try { const url = await U.resizeImage(f); const w = inp.closest('.photo-field'); w.querySelector('img').src = url; w.querySelector('input[type=hidden]').value = url; }
    catch (e) { U.toast('That file is not a valid image.', 'error'); inp.value = ''; }
  });
  U.$$('input[data-kind=file]', root).forEach(inp => inp.onchange = () => {
    const f = inp.files[0]; if (!f) return; const max = +inp.dataset.max;
    const w = inp.closest('.file-field');
    if (f.size > max * 1024) { U.toast(`File is larger than ${max} KB. Please use a smaller file or paste a link instead.`, 'error'); inp.value = ''; return; }
    const r = new FileReader();
    r.onload = () => { const h = w.querySelectorAll('input[type=hidden]'); h[0].value = r.result; h[1].value = f.name; w.querySelector('.file-note').textContent = 'Selected: ' + f.name; };
    r.readAsDataURL(f);
  });
};

U.readForm = form => {
  const o = {};
  for (const el of form.elements) {
    if (!el.name || el.type === 'file' || el.type === 'submit' || el.type === 'button') continue;
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.type === 'number') o[el.name] = el.value === '' ? null : Number(el.value);
    else { const v = el.value.trim(); o[el.name] = v === '' ? null : v; }
  }
  return o;
};

U.formModal = ({ title, fields, values = {}, submitLabel = 'Save', size = '', onSubmit, onOpen }) => {
  const m = U.modal({
    title, size, body: `<form class="form-grid">${U.fields(fields, values)}<button type="submit" hidden></button></form>`,
    footer: `<button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" data-submit>${submitLabel}</button>`
  });
  const form = m.el.querySelector('form'), btn = m.el.querySelector('[data-submit]');
  U.bindFields(form);
  const go = async () => {
    if (!form.checkValidity()) { form.reportValidity(); return; }
    btn.disabled = true;
    try { const r = await onSubmit(U.readForm(form), m); if (r !== false) m.close(); }
    catch (e) { U.toast(e.message || String(e), 'error'); }
    btn.disabled = false;
  };
  btn.onclick = go; form.onsubmit = e => { e.preventDefault(); go(); };
  if (onOpen) onOpen(m, form);
  return m;
};

/* ---------- tables ---------- */
U.table = (cols, rows, { empty = 'No records found.', cls = '' } = {}) => {
  if (!rows.length) return `<div class="empty">${empty}</div>`;
  return `<div class="table-wrap"><table class="rtable ${cls}"><thead><tr>${cols.map(c => `<th class="${c.cls || ''}">${c.label}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) =>
    `<tr>${cols.map(c => `<td data-label="${U.esc(c.label)}" class="${c.cls || ''}">${c.render ? c.render(r, i) : U.esc(r[c.key] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
};
U.kpi = (label, value, sub, color = 'p-blue') => `<div class="kpi ${color}"><span class="kpi-label">${label}</span><b>${value}</b><small>${sub || '&nbsp;'}</small></div>`;

/* ---------- export / print ---------- */
U.download = (name, content, type) => {
  const blob = new Blob([content], { type }); const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
};
U.csv = (headers, rows) => '\uFEFF' + [headers, ...rows].map(r => r.map(c => { const s = String(c ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
U.xls = (title, headers, rows) => `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body><table border="1"><tr><th colspan="${headers.length}">${U.esc(title)}</th></tr><tr>${headers.map(h => `<th>${U.esc(h)}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${U.esc(c)}</td>`).join('')}</tr>`).join('')}</table></body></html>`;
U.printHTML = (html, title = 'Print') => {
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  const d = f.contentWindow.document; d.open();
  d.write(`<html><head><title>${U.esc(title)}</title><link rel="stylesheet" href="css/print.css"></head><body>${html}</body></html>`); d.close();
  let done = false;
  const run = () => { if (done) return; done = true; setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { } setTimeout(() => f.remove(), 2000); }, 200); };
  f.onload = run; setTimeout(run, 800);
};
