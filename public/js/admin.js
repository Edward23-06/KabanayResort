// Coraluxenay admin/staff SPA core: API client, UI helpers, router, generic CRUD module.
window.CL = (function () {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const peso = (n) => '₱' + Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtDate = (d) => d ? new Date(String(d).replace(' ', 'T')).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '';
  const fmtDT = (d) => d ? new Date(String(d).replace(' ', 'T')).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : '';
  const cap = (s) => String(s).replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
  let CSRF = null; let ME = null;

  async function loadCsrf() { CSRF = (await (await fetch('/api/csrf-token', { credentials: 'same-origin' })).json()).csrfToken; }
  async function api(url, { method = 'GET', body, form, raw } = {}) {
    const o = { method, headers: {}, credentials: 'same-origin' };
    if (method !== 'GET') { if (!CSRF) await loadCsrf(); o.headers['X-CSRF-Token'] = CSRF; }
    if (form) o.body = form; else if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    let r = await fetch(url, o);
    if (r.status === 403 && method !== 'GET') { await loadCsrf(); o.headers['X-CSRF-Token'] = CSRF; r = await fetch(url, o); }
    if (r.status === 401) { location.href = '/admin/login'; throw new Error('Session expired. Please sign in again.'); }
    if (raw && r.ok) return r;
    let d; try { d = await r.json(); } catch { d = {}; }
    if (!r.ok) throw new Error(d.message || 'Request failed.');
    return d;
  }
  function toast(msg, type = 'success') {
    const el = document.createElement('div'); el.className = `alert alert-${type} shadow-sm py-2 mb-2`; el.role = 'alert'; el.textContent = msg;
    $('#toasts').appendChild(el); setTimeout(() => el.remove(), 4500);
  }
  const spin = '<div class="text-center text-muted py-5"><div class="spinner-border text-primary"></div><div class="mt-2">Loading…</div></div>';
  const emptyBox = (m) => `<div class="text-center text-muted py-5"><i class="bi bi-inbox fs-1"></i><p class="mb-0">${esc(m)}</p></div>`;
  const errHtml = (e) => `<div class="alert alert-danger">${esc(e.message || e)}</div>`;
  const COLORS = { Pending: 'warning', Confirmed: 'success', Rejected: 'danger', Cancelled: 'secondary', 'Checked-in': 'info', 'Checked-out': 'dark', Unpaid: 'secondary', 'Pending Verification': 'warning', Paid: 'success', 'Partially Paid': 'info', Refunded: 'dark', Available: 'success', Maintenance: 'warning', Inactive: 'secondary', Unavailable: 'secondary', Enabled: 'success', Disabled: 'secondary', Approved: 'success', Draft: 'secondary', Published: 'success', New: 'primary', Read: 'info', Replied: 'success', Archived: 'secondary', active: 'success', inactive: 'secondary' };
  const badge = (s) => `<span class="badge text-bg-${COLORS[s] || 'secondary'}">${esc(s)}</span>`;
  async function busy(btn, fn) { const t = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span>'; try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = t; } }

  // ----- modals -----
  const bsModal = () => bootstrap.Modal.getOrCreateInstance('#modal');
  function openModal(title, body, footer = '', size = 'modal-lg') {
    const d = $('#modal .modal-dialog'); d.className = `modal-dialog ${size} modal-dialog-scrollable`;
    $('#modal .modal-content').innerHTML = `<div class="modal-header"><h5 class="modal-title">${esc(title)}</h5><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button></div><div class="modal-body">${body}</div>${footer ? `<div class="modal-footer">${footer}</div>` : ''}`;
    bsModal().show(); return $('#modal .modal-content');
  }
  const closeModal = () => bsModal().hide();
  function dialog(title, bodyHtml, okLabel, okClass = 'btn-primary', withInput) {
    return new Promise((resolve) => {
      const el = $('#dlg'); const inst = bootstrap.Modal.getOrCreateInstance(el); let result = null;
      $('.modal-content', el).innerHTML = `<div class="modal-header"><h5 class="modal-title">${esc(title)}</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div><div class="modal-body">${bodyHtml}</div><div class="modal-footer"><button class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button><button class="btn ${okClass}" id="dlg-ok">${esc(okLabel)}</button></div>`;
      $('#dlg-ok', el).addEventListener('click', () => { result = withInput ? ($('#dlg-input', el).value) : true; inst.hide(); });
      el.addEventListener('hidden.bs.modal', () => resolve(result), { once: true });
      inst.show();
    });
  }
  const confirmBox = async (msg, ok = 'Delete', cls = 'btn-danger') => !!(await dialog('Please confirm', `<p class="mb-0">${esc(msg)}</p>`, ok, cls));
  const askText = (title, label, type = 'text') => dialog(title, `<label class="form-label" for="dlg-input">${esc(label)}</label><input class="form-control" id="dlg-input" type="${type}" autocomplete="off">`, 'Save', 'btn-primary', true);

  // ----- forms -----
  function fieldHtml(f, row) {
    const id = 'f_' + f.name; const raw = row ? (f.value ? f.value(row) : row[f.name]) : f.default;
    const v = raw ?? ''; const label = `<label class="form-label" for="${id}">${esc(f.label || cap(f.name))}${f.required ? ' *' : ''}</label>`;
    let inner;
    if (f.type === 'textarea') inner = `${label}<textarea class="form-control" id="${id}" name="${f.name}" rows="${f.rows || 3}" ${f.required ? 'required' : ''} maxlength="${f.max || 5000}">${esc(v)}</textarea>`;
    else if (f.type === 'select') inner = `${label}<select class="form-select" id="${id}" name="${f.name}" ${f.required ? 'required' : ''}>${f.allowEmpty ? '<option value="">—</option>' : ''}${(f.options || []).map((o) => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(lab)}</option>`; }).join('')}</select>`;
    else if (f.type === 'checkbox') inner = `<div class="form-check form-switch mt-4"><input class="form-check-input" type="checkbox" id="${id}" name="${f.name}" ${Number(v) === 1 || v === true ? 'checked' : ''}><label class="form-check-label" for="${id}">${esc(f.label || cap(f.name))}</label></div>`;
    else if (f.type === 'file') inner = `${label}<input class="form-control" type="file" id="${id}" name="${f.name}" accept="image/jpeg,image/png,image/webp,image/gif">${row && row[f.current] ? `<img src="${esc(row[f.current])}" class="img-thumbnail mt-2" style="max-height:90px" alt="Current">` : ''}<img class="img-thumbnail mt-2 prev" style="max-height:90px" hidden alt="Preview"><div class="form-text">JPG, PNG, WebP or GIF, up to 5 MB.</div>`;
    else if (f.type === 'static') inner = `${label}<div class="form-control-plaintext border rounded p-2 bg-light" style="white-space:pre-wrap">${esc(v)}</div>`;
    else if (f.type === 'multi') { const sel = (Array.isArray(v) ? v : String(v || '').split(',')).map(String); inner = `${label}<div class="border rounded p-2" style="max-height:180px;overflow:auto">${(f.options || []).map(([val, lab]) => `<div class="form-check"><input class="form-check-input" type="checkbox" name="${f.name}" value="${esc(val)}" id="${id}_${esc(val)}" ${sel.includes(String(val)) ? 'checked' : ''}><label class="form-check-label" for="${id}_${esc(val)}">${esc(lab)}</label></div>`).join('') || '<small class="text-muted">None available</small>'}</div>`; }
    else inner = `${label}<input class="form-control" id="${id}" type="${f.type || 'text'}" name="${f.name}" value="${esc(v)}" ${f.required ? 'required' : ''} ${f.min !== undefined ? `min="${f.min}"` : ''} ${f.step ? `step="${f.step}"` : ''} ${f.max && !f.type ? `maxlength="${f.max}"` : ''} ${f.type === 'password' ? 'autocomplete="new-password"' : ''}>`;
    return `<div class="${f.full || f.type === 'textarea' ? 'col-12' : 'col-md-6'}">${inner}</div>`;
  }
  function readForm(form, fields, multipart) {
    const out = multipart ? new FormData() : {};
    const set = (k, v) => { if (multipart) out.append(k, v); else out[k] = v; };
    for (const f of fields) {
      if (f.type === 'static') continue;
      if (f.type === 'file') { const x = form.elements[f.name].files[0]; if (x) out.append(f.name, x); continue; }
      if (f.type === 'checkbox') { set(f.name, form.elements[f.name].checked ? '1' : '0'); continue; }
      if (f.type === 'multi') { const vals = $$(`input[name="${f.name}"]:checked`, form).map((c) => c.value); set(f.name, multipart ? JSON.stringify(vals) : vals); continue; }
      set(f.name, form.elements[f.name].value);
    }
    return out;
  }
  function validate(form, fields) {
    for (const f of fields) if (f.required && f.type !== 'file' && f.type !== 'static' && f.type !== 'multi' && f.type !== 'checkbox' && !String(form.elements[f.name].value).trim()) return `${f.label || cap(f.name)} is required.`;
    if (!form.checkValidity()) { form.reportValidity(); return 'Please correct the highlighted fields.'; }
    return null;
  }

  // ----- tables / pager -----
  function table(cols, rows, empty = 'No records found.') {
    if (!rows.length) return emptyBox(empty);
    return `<div class="table-wrap"><table class="table table-hover align-middle bg-white mb-0"><thead class="table-light"><tr>${cols.map((c) => `<th>${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr>${cols.map((c) => `<td>${c.html ? c.html(r, i) : esc(r[c.key] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  function pager(res) {
    if (!res || res.pages <= 1) return `<div class="small text-muted mt-2">${res ? res.total : 0} record(s)</div>`;
    const p = res.page; const btn = (n, l, dis, act) => `<li class="page-item ${dis ? 'disabled' : ''} ${act ? 'active' : ''}"><button class="page-link" data-page="${n}">${l}</button></li>`;
    const nums = []; for (let i = Math.max(1, p - 2); i <= Math.min(res.pages, p + 2); i++) nums.push(btn(i, i, false, i === p));
    return `<div class="d-flex justify-content-between align-items-center mt-3"><div class="small text-muted">${res.total} record(s) — page ${p} of ${res.pages}</div><ul class="pagination pagination-sm mb-0">${btn(p - 1, '«', p === 1)}${nums.join('')}${btn(p + 1, '»', p === res.pages)}</ul></div>`;
  }

  // ----- generic CRUD module -----
  const ST = {};
  function crud(cfg) {
    return async function render(box) {
      const st = ST[cfg.key] || (ST[cfg.key] = { page: 1, search: '', f: {} });
      const canC = cfg.canCreate !== false, canE = cfg.canEdit !== false, canD = cfg.canDelete !== false;
      box.innerHTML = `<div class="d-flex flex-wrap gap-2 justify-content-between align-items-center mb-3"><h4 class="mb-0">${esc(cfg.title)}</h4>${canC ? `<button class="btn btn-primary" data-act="add"><i class="bi bi-plus-lg"></i> Add ${esc(cfg.singular || 'new')}</button>` : ''}</div>
        <div class="row g-2 mb-3 no-print"><div class="col-md-4"><input class="form-control" id="q" placeholder="Search…" value="${esc(st.search)}"></div>${(cfg.filters || []).map((f) => `<div class="col-md-3"><select class="form-select" data-filter="${f.name}"><option value="">${esc(f.label)}: All</option>${f.options.map((o) => `<option ${st.f[f.name] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`).join('')}</div><div id="tbl">${spin}</div>`;
      let rows = []; let last = null;
      async function load() {
        const tbl = $('#tbl', box); tbl.innerHTML = spin;
        const p = new URLSearchParams({ page: st.page, limit: cfg.limit || 10 }); if (st.search) p.set('search', st.search); Object.entries(st.f).forEach(([k, v]) => v && p.set(k, v));
        try {
          last = await api(`${cfg.list}?${p}`); rows = last.data;
          const cols = [...cfg.columns, { label: 'Actions', html: (r) => `<div class="btn-group btn-group-sm no-print">${(cfg.rowActions || []).filter((a) => !a.show || a.show(r)).map((a) => `<button class="btn btn-outline-${a.cls || 'secondary'}" data-act="${a.act}" data-id="${r[cfg.idKey]}" title="${esc(a.label)}"><i class="bi bi-${a.icon || 'gear'}"></i> ${a.short ? esc(a.short) : ''}</button>`).join('')}${canE ? `<button class="btn btn-outline-primary" data-act="edit" data-id="${r[cfg.idKey]}" title="Edit"><i class="bi bi-pencil"></i></button>` : ''}${canD ? `<button class="btn btn-outline-danger" data-act="del" data-id="${r[cfg.idKey]}" title="Delete"><i class="bi bi-trash"></i></button>` : ''}</div>` }];
          tbl.innerHTML = table(cols, rows, `No ${cfg.title.toLowerCase()} found.`) + pager(last);
        } catch (e) { tbl.innerHTML = errHtml(e); }
      }
      async function form(row) {
        if (cfg.loadOptions) await cfg.loadOptions();
        const fields = cfg.fields.filter((f) => !(f.only === 'create' && row) && !(f.only === 'edit' && !row));
        const multipart = fields.some((f) => f.type === 'file');
        const c = openModal(`${row ? 'Edit' : 'Add'} ${cfg.singular || cfg.title}`, `<form id="cf" class="row g-3" novalidate>${fields.map((f) => fieldHtml(f, row)).join('')}<div id="cf-err" class="col-12"></div></form>`, `<button class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" id="cf-save">Save</button>`);
        const fm = $('#cf', c);
        $$('input[type=file]', fm).forEach((inp) => inp.addEventListener('change', () => { const pv = $('.prev', inp.parentElement); const x = inp.files[0]; if (x && x.size > 5 * 1024 * 1024) { toast('File is larger than 5 MB.', 'danger'); inp.value = ''; pv.hidden = true; return; } if (x) { pv.src = URL.createObjectURL(x); pv.hidden = false; } }));
        fm.addEventListener('submit', (e) => e.preventDefault());
        $('#cf-save', c).addEventListener('click', async (e) => {
          const err = validate(fm, fields); const eb = $('#cf-err', c); eb.innerHTML = '';
          if (err) { eb.innerHTML = `<div class="alert alert-danger mb-0">${esc(err)}</div>`; return; }
          try {
            const data = readForm(fm, fields, multipart);
            const url = row ? `${cfg.base}/${row[cfg.idKey]}` : cfg.base; const method = row ? 'PUT' : 'POST';
            const r = await busy(e.currentTarget, () => api(url, multipart ? { method, form: data } : { method, body: data }));
            closeModal(); toast(r.message || 'Saved.'); load();
          } catch (er) { eb.innerHTML = `<div class="alert alert-danger mb-0">${esc(er.message)}</div>`; }
        });
      }
      box.addEventListener('click', async (e) => {
        const pg = e.target.closest('[data-page]'); if (pg) { st.page = Number(pg.dataset.page); return load(); }
        const b = e.target.closest('[data-act]'); if (!b) return;
        const row = rows.find((r) => String(r[cfg.idKey]) === b.dataset.id);
        if (b.dataset.act === 'add') return form(null);
        if (b.dataset.act === 'edit') return form(row);
        if (b.dataset.act === 'del') { if (await confirmBox(`Delete this ${(cfg.singular || 'record').toLowerCase()}? This cannot be undone.`)) { try { const r = await api(`${cfg.base}/${row[cfg.idKey]}`, { method: 'DELETE' }); toast(r.message || 'Deleted.'); load(); } catch (er) { toast(er.message, 'danger'); } } return; }
        const a = (cfg.rowActions || []).find((x) => x.act === b.dataset.act);
        if (a) { try { await a.run(row, load); } catch (er) { toast(er.message, 'danger'); } }
      });
      let t; $('#q', box).addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { st.search = e.target.value.trim(); st.page = 1; load(); }, 300); });
      $$('[data-filter]', box).forEach((s) => s.addEventListener('change', () => { st.f[s.dataset.filter] = s.value; st.page = 1; load(); }));
      load();
    };
  }

  // ----- charts -----
  let charts = [];
  function chart(canvas, type, data, options = {}) {
    const c = new Chart(canvas, { type, data, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: ['pie', 'doughnut'].includes(type) || (data.datasets || []).length > 1, position: 'bottom' } }, ...options } });
    charts.push(c); return c;
  }
  const destroyCharts = () => { charts.forEach((c) => c.destroy()); charts = []; };
  const PALETTE = ['#1b8aa6', '#f5a623', '#2e9e6b', '#d9534f', '#6f42c1', '#0e2a4a', '#adb5bd', '#e83e8c'];

  // ----- router / shell -----
  const routes = {}; const MENU = [];
  const register = (key, label, icon, perm, render) => { routes[key] = render; MENU.push({ key, label, icon, perm }); };
  async function route() {
    destroyCharts();
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean); const key = parts[0] || 'dashboard';
    const item = MENU.find((m) => m.key === key); const box = $('#content');
    $$('#menu a').forEach((a) => a.classList.toggle('active', a.dataset.key === key));
    $('#sidebar').classList.remove('open');
    if (!item || !allowed(item)) { box.innerHTML = `<div class="alert alert-warning">You do not have access to this page.</div>`; return; }
    $('#page-title').textContent = item.label; document.title = `${item.label} - Coraluxenay`;
    const fresh = box.cloneNode(false); box.replaceWith(fresh); // drop old listeners
    fresh.innerHTML = spin;
    try { await routes[key](fresh, parts.slice(1)); } catch (e) { fresh.innerHTML = errHtml(e); }
  }
  const allowed = (m) => m.perm === 'any' || (ME.role === 'Admin') || (m.perm !== 'admin' && (ME.permissions || []).includes(m.perm));

  async function notifications() {
    try {
      const r = await api('/api/notifications'); const bc = $('#bell-count'); bc.hidden = !r.unread; bc.textContent = r.unread > 99 ? '99+' : r.unread;
      $('#notif-list').innerHTML = r.data.length ? r.data.map((n) => `<a href="${esc(n.link || '#')}" class="d-block text-decoration-none text-dark px-3 py-2 border-bottom notif-item ${n.is_read ? '' : 'unread'}" data-nid="${n.notification_id}"><div class="fw-semibold small">${esc(n.title)}</div><div class="small text-muted">${esc(n.message || '')}</div><div class="small text-muted">${fmtDT(n.created_at)}</div></a>`).join('') : '<div class="p-3 text-muted small">No notifications.</div>';
    } catch { /* ignore */ }
  }

  document.addEventListener('click', (e) => { if (e.target.closest('[data-print]')) window.print(); });

  async function start() {
    try { const me = await api('/api/auth/me'); ME = me.user; CSRF = me.csrfToken; } catch { return; }
    $('#role-label').textContent = ME.role + ' panel'; $('#user-btn').textContent = ME.name;
    $('#menu').innerHTML = MENU.filter(allowed).map((m) => `<a href="#${m.key}" data-key="${m.key}"><i class="bi bi-${m.icon}"></i>${esc(m.label)}</a>`).join('') + '<a href="#" id="menu-logout"><i class="bi bi-box-arrow-right"></i>Logout</a>';
    const logout = async (e) => { e.preventDefault(); try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* ignore */ } location.href = '/admin/login'; };
    $('#menu-logout').addEventListener('click', logout); $('#logout').addEventListener('click', logout);
    $('#menu-btn').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
    $('#read-all').addEventListener('click', async () => { await api('/api/notifications/read-all', { method: 'POST' }); notifications(); });
    $('#notif-list').addEventListener('click', async (e) => { const a = e.target.closest('[data-nid]'); if (a) { await api(`/api/notifications/${a.dataset.nid}/read`, { method: 'POST' }); setTimeout(notifications, 300); } });
    $('#chg-pw').addEventListener('click', () => {
      const f = [{ name: 'currentPassword', label: 'Current password', type: 'password', required: true, full: true }, { name: 'newPassword', label: 'New password (min 10 characters)', type: 'password', required: true, full: true }, { name: 'confirm', label: 'Confirm new password', type: 'password', required: true, full: true }];
      const c = openModal('Change password', `<form id="pwf" class="row g-3" novalidate>${f.map((x) => fieldHtml(x)).join('')}<div id="pw-err" class="col-12"></div></form>`, '<button class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" id="pw-save">Update</button>', 'modal-md');
      $('#pw-save', c).addEventListener('click', async (e) => {
        const fm = $('#pwf', c); const v = readForm(fm, f, false); const eb = $('#pw-err', c);
        if (v.newPassword !== v.confirm) { eb.innerHTML = '<div class="alert alert-danger mb-0">Passwords do not match.</div>'; return; }
        try { await busy(e.currentTarget, () => api('/api/auth/change-password', { method: 'POST', body: { currentPassword: v.currentPassword, newPassword: v.newPassword } })); closeModal(); toast('Password updated.'); } catch (er) { eb.innerHTML = `<div class="alert alert-danger mb-0">${esc(er.message)}</div>`; }
      });
    });
    notifications(); setInterval(notifications, 30000);
    window.addEventListener('hashchange', route); route();
  }

  return { $, $$, esc, peso, fmtDate, fmtDT, cap, api, toast, spin, emptyBox, errHtml, badge, busy, openModal, closeModal, confirmBox, askText, fieldHtml, readForm, validate, table, pager, crud, chart, PALETTE, register, start, me: () => ME };
})();
