(function () {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const peso = (n) => '₱' + Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nl2br = (s) => esc(s).replace(/\n/g, '<br>');
  const img = (p) => esc(p || '/images/kabanay-logo.svg');
  const stars = (n) => '<span class="star">' + '★'.repeat(n) + '☆'.repeat(5 - n) + '</span>';
  const fmtDate = (d) => d ? new Date(String(d).replace(' ', 'T')).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '';
  const qs = new URLSearchParams(location.search);
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const addDays = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  document.addEventListener('error', (e) => { const t = e.target; if (t.tagName === 'IMG' && !t.dataset.fb) { t.dataset.fb = '1'; t.src = '/images/kabanay-logo.svg'; } }, true);

  // ---------- API ----------
  let CSRF = null;
  async function csrf() { CSRF = (await (await fetch('/api/csrf-token', { credentials: 'same-origin' })).json()).csrfToken; }
  async function api(url, { method = 'GET', body, form, raw } = {}) {
    const o = { method, headers: {}, credentials: 'same-origin' };
    if (method !== 'GET') { if (!CSRF) await csrf(); o.headers['X-CSRF-Token'] = CSRF; }
    if (form) o.body = form; else if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    let r = await fetch(url, o);
    if (r.status === 403 && method !== 'GET') { await csrf(); o.headers['X-CSRF-Token'] = CSRF; r = await fetch(url, o); }
    if (raw && r.ok) return r;
    let d; try { d = await r.json(); } catch { d = {}; }
    if (!r.ok) throw new Error(d.message || 'Request failed. Please try again.');
    return d;
  }
  function toast(msg, type = 'success') {
    let w = $('.toast-wrap'); if (!w) { w = document.createElement('div'); w.className = 'toast-wrap'; document.body.appendChild(w); }
    const el = document.createElement('div'); el.className = `alert alert-${type} shadow`; el.setAttribute('role', 'alert'); el.textContent = msg;
    w.appendChild(el); setTimeout(() => el.remove(), 5000);
  }
  const loading = (el) => { el.innerHTML = '<div class="empty-state"><div class="spinner-border text-primary" role="status"></div><p class="mt-2 mb-0">Loading…</p></div>'; };
  const empty = (el, msg) => { el.innerHTML = `<div class="empty-state"><i class="bi bi-inbox fs-1"></i><p class="mt-2 mb-0">${esc(msg)}</p></div>`; };
  const errBox = (el, e) => { el.innerHTML = `<div class="alert alert-danger">${esc(e.message)}</div>`; };
  async function busy(btn, fn) { const t = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Please wait…'; try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = t; } }

  // ---------- Layout ----------
  let S = {};
  function chrome() {
    const name = S.resort_name || 'Kabanay Beach Resort';
    const h = $('#site-header');
    if (h) h.innerHTML = `<nav class="navbar navbar-expand-lg navbar-dark px-lg-5">
      <a href="/" class="navbar-brand ms-4 ms-lg-0 d-flex align-items-center" aria-label="${esc(name)} - home"><img class="brand-logo" src="/images/kabanay-logo-light.svg" alt=""><span><span class="brand-name">${esc(name.split(' ')[0])}</span><span class="brand-sub">Beach Resort</span></span></a>
      <button type="button" class="navbar-toggler me-4" data-bs-toggle="collapse" data-bs-target="#navbarCollapse" aria-label="Toggle navigation" aria-controls="navbarCollapse" aria-expanded="false"><span class="navbar-toggler-icon"></span></button>
      <div class="collapse navbar-collapse" id="navbarCollapse"><div class="navbar-nav mx-auto p-4 p-lg-0">
        <a href="/" class="nav-item nav-link">Home</a><a href="/about" class="nav-item nav-link">About</a>
        <div class="nav-item dropdown"><a href="/rooms" class="nav-link dropdown-toggle" data-bs-toggle="dropdown">Rooms/Cottage</a><div class="dropdown-menu m-0"><a href="/rooms" class="dropdown-item">All Rooms/Cottage</a><a href="/booking" class="dropdown-item">Book Now</a></div></div>
        <a href="/services" class="nav-item nav-link">Services</a><a href="/packages" class="nav-item nav-link">Packages</a>
        <div class="nav-item dropdown"><a href="#" class="nav-link dropdown-toggle" data-bs-toggle="dropdown">Pages</a><div class="dropdown-menu m-0">
          <a href="/gallery" class="dropdown-item">Gallery</a><a href="/testimonials" class="dropdown-item">Testimonials</a><a href="/blog" class="dropdown-item">Blog &amp; News</a><a href="/faqs" class="dropdown-item">FAQs</a>
          <a href="/check-booking" class="dropdown-item">Check My Booking</a><a href="/payment" class="dropdown-item">Submit Payment</a><a href="/review" class="dropdown-item">Write a Review</a></div></div>
        <a href="/contact" class="nav-item nav-link">Contact</a></div>
        <a class="btn btn-sun d-none d-lg-flex" href="/rooms">Book Now</a></div></nav>`;
    const path = location.pathname.replace(/\/$/, '') || '/';
    $$('#navbarCollapse a.nav-link').forEach((a) => { if (a.getAttribute('href') === path) a.classList.add('active'); });
    const f = $('#site-footer');
    if (f) f.innerHTML = `<div class="container-fluid bg-dark text-light footer pt-5"><div class="container py-5"><div class="row g-5">
      <div class="col-lg-3 col-md-6"><div class="brand-block mb-3"><img src="/images/kabanay-logo-light.svg" alt="${esc(name)}"></div><p class="small opacity-75">${esc(S.tagline || 'Sun, sand and island breeze.')}</p><h4 class="text-white mb-3 mt-4">Get in Touch</h4>
        <p class="mb-2"><i class="fa fa-map-marker-alt me-3"></i>${esc(S.address || 'Kabanay Beach Resort')}</p>
        <p class="mb-2"><i class="fa fa-phone-alt me-3"></i>${esc(S.phone || '')}</p><p class="mb-2"><i class="fa fa-envelope me-3"></i>${esc(S.email || '')}</p>
        <div class="d-flex pt-2">${S.facebook ? `<a class="btn btn-square btn-primary me-2" href="${esc(S.facebook)}" target="_blank" rel="noopener" aria-label="Facebook"><i class="fab fa-facebook-f"></i></a>` : ''}${S.instagram ? `<a class="btn btn-square btn-primary me-2" href="${esc(S.instagram)}" target="_blank" rel="noopener" aria-label="Instagram"><i class="fab fa-instagram"></i></a>` : ''}</div></div>
      <div class="col-lg-3 col-md-6"><h4 class="text-white mb-4">Quick Links</h4><a class="btn btn-link" href="/about">About Us</a><a class="btn btn-link" href="/contact">Contact Us</a><a class="btn btn-link" href="/services">Our Services</a><a class="btn btn-link" href="/faqs">FAQs</a><a class="btn btn-link" href="/check-booking">Check My Booking</a></div>
      <div class="col-lg-3 col-md-6"><h4 class="text-white mb-4">Gallery</h4><div class="row g-2" id="footer-gallery"></div></div>
      <div class="col-lg-3 col-md-6"><h4 class="text-white mb-4">Book Your Stay</h4><p>No account needed. Reserve a room in minutes and track it with your booking reference.</p><a href="/rooms" class="btn btn-primary py-2 px-4">Reserve Now</a></div></div></div>
      <div class="container"><div class="copyright"><div class="row"><div class="col-md-6 text-center text-md-start mb-3 mb-md-0">&copy; ${new Date().getFullYear()} <a href="/">${esc(name)}</a>. All rights reserved.</div>
      <div class="col-md-6 text-center text-md-end"><a href="/admin/login">Staff Login</a></div></div></div></div></div>
      <a href="#" class="btn btn-primary btn-lg-square back-to-top" aria-label="Back to top"><i class="bi bi-arrow-up"></i></a>`;
    api('/api/gallery?limit=6').then((r) => { const g = $('#footer-gallery'); if (g) g.innerHTML = r.data.map((x) => `<div class="col-4"><img class="img-fluid rounded border p-1 w-100" src="${img(x.image_path)}" alt="${esc(x.title)}"></div>`).join(''); }).catch(() => {});
  }

  // ---------- Card builders ----------
  function roomCard(r, extra = '') {
    const am = (r.amenities || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 3);
    return `<div class="col-lg-6 col-xl-4 wow fadeIn"><div class="room-item bg-white rounded d-flex h-100 p-4">
      <div class="bg-light rounded overflow-hidden flex-shrink-0 d-flex flex-column justify-content-between text-center pb-4 me-3" style="width:104px">
        <div class="bg-primary text-white py-3"><h6 class="text-white mb-0" style="font-size:.9rem">${peso(r.price_per_night).replace(".00","")}</h6><small>Per Night</small></div>
        <div><i class="fa fa-users text-primary"></i><p class="small mb-0">${r.capacity} Guests</p></div>
        <div><i class="fa fa-bed text-primary"></i><p class="small mb-0">${esc(r.bed_configuration || r.room_type)}</p></div>
        ${am.slice(0, 2).map((a) => `<div><i class="fa fa-check text-primary"></i><p class="small mb-0">${esc(a)}</p></div>`).join('')}</div>
      <div class="room-detail"><div class="position-relative rounded overflow-hidden mb-3"><img class="img-fluid w-100" src="${img(r.primary_image)}" alt="${esc(r.room_name)}" style="height:170px;object-fit:cover">
        <div class="position-absolute top-0 start-0 text-white small py-1 px-3">${esc(r.room_type)}</div></div>
        <a href="/room?id=${r.room_id}${extra}" class="h5 d-inline-block">${esc(r.room_name)}</a>
        <p>${esc((r.description || '').slice(0, 90))}${(r.description || '').length > 90 ? '…' : ''}</p>
        ${r.available_units !== undefined ? `<p class="small text-success mb-2"><i class="fa fa-check-circle"></i> ${r.available_units} of ${r.quantity} available on your dates</p>` : ''}
        <a href="/booking?room=${r.room_id}${extra}" class="btn btn-primary w-100 py-2">Book Now</a></div></div></div>`;
  }
  const serviceCard = (s) => `<div class="col-md-6 col-lg-4 col-xl-3 wow fadeIn"><div class="service-item rounded text-center h-100 px-4 py-5">
    ${s.image_path ? `<img src="${img(s.image_path)}" class="img-fluid rounded mb-3" style="height:110px;object-fit:cover;width:100%" alt="">` : '<i class="fas fa-concierge-bell fa-3x text-primary mb-3"></i>'}
    <h5>${esc(s.service_name)}</h5><hr class="w-25 mx-auto text-primary" style="height:2px"><span>${esc((s.description || '').slice(0, 110))}</span>
    <p class="mt-2 mb-0 fw-bold">${Number(s.price) ? peso(s.price) : 'Free'}</p></div></div>`;
  const packageCard = (p) => `<div class="col-md-6 col-lg-4 wow fadeIn"><div class="room-item bg-white rounded h-100 p-4">
    ${p.image_path ? `<img src="${img(p.image_path)}" class="img-fluid rounded mb-3 card-img-fixed" alt="">` : ''}
    <h5>${esc(p.package_name)}</h5><p>${esc(p.description || '')}</p>
    ${p.included_services ? `<p class="small mb-1"><b>Includes:</b> ${esc(p.included_services)}</p>` : ''}
    <p class="small mb-1"><b>Duration:</b> ${esc(p.duration || '-')}${p.valid_until ? ` &middot; <b>Valid until:</b> ${esc(p.valid_until)}` : ''}</p>
    <h5 class="text-primary">${peso(p.price)} ${Number(p.discount) > 0 ? `<small class="text-success">(save ${peso(p.discount)})</small>` : ''}</h5>
    <a href="/booking?package=${p.package_id}" class="btn btn-primary w-100 py-2">Book with this package</a></div></div>`;
  const blogCard = (p) => `<div class="col-md-6 col-lg-4 wow fadeIn"><div class="blog-item rounded h-100 p-4">
    <div class="blog-img position-relative"><img class="img-fluid w-100 rounded-top" src="${img(p.featured_image)}" alt="" style="height:200px;object-fit:cover">
    <div class="blog-meta d-flex rounded-bottom overflow-hidden"><div class="flex-shrink-0 d-flex flex-column justify-content-center text-center bg-primary px-4"><h5 class="text-white mb-n1">${new Date(p.published_at.replace(' ', 'T')).getDate()}</h5><p class="text-white mb-0">${new Date(p.published_at.replace(' ', 'T')).toLocaleString('en', { month: 'short' })}</p></div>
    <div class="bg-light w-100 h-50 d-flex align-items-center align-self-end"><small class="ms-3"><i class="fa fa-user text-primary me-2"></i>${esc(p.author || 'Admin')}</small><small class="ms-3"><i class="fa fa-folder text-primary me-2"></i>${esc(p.category_name || 'News')}</small></div></div></div>
    <a href="/post?slug=${encodeURIComponent(p.slug)}" class="h5 d-inline-block">${esc(p.title)}</a><p>${esc(p.excerpt || '')}…</p><a href="/post?slug=${encodeURIComponent(p.slug)}" class="btn btn-primary px-4">Read More</a></div></div>`;
  const testiCard = (t) => `<div class="col-md-6 col-lg-4"><div class="bg-white rounded shadow-sm p-4 h-100">${stars(t.rating)}<p class="mt-2">“${esc(t.content)}”</p><div class="d-flex align-items-center">${t.image_path ? `<img src="${img(t.image_path)}" class="rounded-circle me-3" width="48" height="48" style="object-fit:cover" alt="">` : ''}<div><h6 class="mb-0">${esc(t.name)}</h6><small class="text-muted">${fmtDate(t.created_at)}</small></div></div></div></div>`;
  const grid = (el, items, fn, msg) => { el.innerHTML = items.length ? items.map(fn).join('') : `<div class="col-12">${'<div class="empty-state"><p class="mb-0">' + esc(msg) + '</p></div>'}</div>`; if (window.WOW) new WOW().init(); };

  // ---------- Pages ----------
  const pages = {};
  pages.home = async () => {
    api('/api/settings/stats').then((r) => { const d = r.data; const set = (id, v) => { const e = $(id); if (e) e.textContent = v; }; set('#f-rooms', d.rooms); set('#f-guests', d.guests); set('#f-team', d.team); set('#f-reviews', d.reviews); }).catch(() => {});
    const run = (sel, p, fn, msg, tf) => api(p).then((r) => grid($(sel), tf ? tf(r.data) : r.data, fn, msg)).catch((e) => { $(sel).innerHTML = `<div class="col-12"><div class="alert alert-danger">${esc(e.message)}</div></div>`; });
    run('#home-rooms', '/api/rooms?featured=1', (r) => roomCard(r), 'No rooms available yet.', (d) => d.slice(0, 3));
    run('#home-services', '/api/services?featured=1', serviceCard, 'No services available yet.', (d) => d.slice(0, 4));
    run('#home-packages', '/api/packages?featured=1', packageCard, 'No special offers right now.', (d) => d.slice(0, 3));
    run('#home-gallery', '/api/gallery?limit=6', (g) => `<div class="col-6 col-md-4 gallery-item"><img src="${img(g.image_path)}" alt="${esc(g.title)}" data-lb></div>`, 'No photos yet.');
    run('#home-testimonials', '/api/testimonials?limit=3', testiCard, 'No testimonials yet.');
    run('#home-blog', '/api/blog/posts?limit=3', blogCard, 'No news yet.', null);
    // blog endpoint returns {data:[]} too
    const hci = $('#h-ci'), hco = $('#h-co');
    if (hci) { hci.min = today(); hco.min = addDays(today(), 1); hci.addEventListener('change', () => { hco.min = addDays(hci.value, 1); if (hco.value <= hci.value) hco.value = ''; }); }
    $('#home-contact-form') && contactForm($('#home-contact-form'));
    $('#about-text') && ($('#about-text').textContent = S.about_text || '');
  };
  pages.about = () => {
    $('#a-text').innerHTML = nl2br(S.about_text || 'Welcome to ' + (S.resort_name || 'Kabanay Beach Resort') + '.');
    $('#a-history').innerHTML = nl2br(S.about_history || '');
    $('#a-mission').innerHTML = nl2br(S.mission || ''); $('#a-vision').innerHTML = nl2br(S.vision || '');
    api('/api/services').then((r) => { $('#a-amenities').innerHTML = r.data.map((s) => `<li class="mb-1"><i class="fa fa-check text-primary me-2"></i>${esc(s.service_name)}</li>`).join(''); });
  };
  pages.rooms = async () => {
    const f = $('#room-filter'); const list = $('#room-list');
    if (qs.get('check_in')) f.check_in.value = qs.get('check_in'); if (qs.get('check_out')) f.check_out.value = qs.get('check_out'); if (qs.get('guests')) f.guests.value = qs.get('guests'); if (qs.get('quantity')) f.quantity.value = qs.get('quantity');
    f.check_in.min = today();
    f.check_in.addEventListener('change', () => { f.check_out.min = addDays(f.check_in.value, 1); if (f.check_out.value <= f.check_in.value) f.check_out.value = ''; });
    async function load() {
      loading(list);
      const p = new URLSearchParams(); ['check_in', 'check_out', 'guests', 'quantity'].forEach((k) => f[k] && f[k].value && p.set(k, f[k].value));
      if ((f.check_in.value && !f.check_out.value) || (!f.check_in.value && f.check_out.value)) { list.innerHTML = '<div class="col-12"><div class="alert alert-warning">Please choose both check-in and check-out dates.</div></div>'; return; }
      try {
        const r = await api('/api/rooms?' + p);
        const extra = f.check_in.value ? `&check_in=${f.check_in.value}&check_out=${f.check_out.value}&adults=${f.guests.value || 1}&quantity=${f.quantity ? f.quantity.value || 1 : 1}` : '';
        grid(list, r.data, (x) => roomCard(x, extra), f.check_in.value ? 'No rooms are available for those dates. Try different dates.' : 'No rooms available.');
      } catch (e) { list.innerHTML = `<div class="col-12"><div class="alert alert-danger">${esc(e.message)}</div></div>`; }
    }
    f.addEventListener('submit', (e) => { e.preventDefault(); load(); }); load();
  };
  pages.room = async () => {
    const box = $('#room-box'); const id = qs.get('id'); loading(box);
    try {
      const r = (await api('/api/rooms/' + encodeURIComponent(id))).data;
      const imgs = r.images.length ? r.images : [{ image_path: null }];
      const am = (r.amenities || '').split(',').map((s) => s.trim()).filter(Boolean);
      box.innerHTML = `<div class="row g-5"><div class="col-lg-7"><img id="room-main" class="img-fluid rounded w-100 mb-3" style="max-height:440px;object-fit:cover" src="${img(imgs[0].image_path)}" alt="${esc(r.room_name)}">
        <div class="row g-2">${imgs.map((i) => `<div class="col-3"><img class="img-fluid rounded w-100 thumb" style="height:80px;object-fit:cover;cursor:pointer" src="${img(i.image_path)}" alt=""></div>`).join('')}</div></div>
        <div class="col-lg-5"><p class="fs-4 font-dancing-script text-primary mb-0">${esc(r.room_type)}</p><h1 class="display-5">${esc(r.room_name)}</h1>
        <h4 class="text-primary">${peso(r.price_per_night)} <small class="text-muted fs-6">/ night</small></h4>
        <p>${nl2br(r.description)}</p><ul class="list-unstyled"><li><i class="fa fa-users text-primary me-2"></i>Up to ${r.capacity} guests</li>${r.bed_configuration ? `<li><i class="fa fa-bed text-primary me-2"></i>${esc(r.bed_configuration)}</li>` : ''}${am.map((a) => `<li><i class="fa fa-check text-primary me-2"></i>${esc(a)}</li>`).join('')}</ul>
        <form id="avail" class="row g-2 bg-light rounded p-3"><div class="col-6"><label class="form-label small">Check-in</label><input type="date" name="ci" class="form-control" required></div><div class="col-6"><label class="form-label small">Check-out</label><input type="date" name="co" class="form-control" required></div>
        <div class="col-12"><label class="form-label small">Quantity (units)</label><input type="number" name="qty" class="form-control" min="1" value="${qs.get('quantity') || 1}" required></div>
        <div class="col-6"><label class="form-label small">Adults</label><input type="number" name="ad" class="form-control" min="1" value="${qs.get('adults') || 2}" required></div><div class="col-6"><label class="form-label small">Children</label><input type="number" name="ch" class="form-control" min="0" value="0"></div>
        <div class="col-12"><button class="btn btn-outline-primary w-100">Check Availability</button></div><div class="col-12" id="avail-out"></div></form></div></div>`;
      $$('.thumb', box).forEach((t) => t.addEventListener('click', () => { $('#room-main').src = t.src; }));
      const f = $('#avail'); f.ci.min = today(); if (qs.get('check_in')) { f.ci.value = qs.get('check_in'); f.co.value = qs.get('check_out'); }
      f.ci.addEventListener('change', () => { f.co.min = addDays(f.ci.value, 1); });
      f.addEventListener('submit', async (e) => {
        e.preventDefault(); const out = $('#avail-out');
        try {
          const q = (await api('/api/bookings/quote', { method: 'POST', body: { room_id: r.room_id, check_in: f.ci.value, check_out: f.co.value, quantity: f.qty.value, adults: f.ad.value, children: f.ch.value } })).quote;
          out.innerHTML = `<div class="alert alert-success mb-2">Available! ${q.quantity} unit(s) × ${q.nights} night(s) = <b>${peso(q.room_total)}</b> <small class="text-muted">(${q.available_units} of ${q.room.total_units} free)</small></div><a class="btn btn-primary w-100" href="/booking?room=${r.room_id}&check_in=${f.ci.value}&check_out=${f.co.value}&quantity=${f.qty.value}&adults=${f.ad.value}&children=${f.ch.value}">Proceed to Booking</a>`;
        } catch (er) { out.innerHTML = `<div class="alert alert-danger mb-0">${esc(er.message)}</div>`; }
      });
    } catch (e) { errBox(box, e); }
  };
  pages.services = async () => {
    const el = $('#svc-list'); loading(el);
    try { const r = await api('/api/services'); const cats = [...new Set(r.data.map((s) => s.category || 'Other'))];
      el.innerHTML = cats.map((c) => `<h3 class="mt-4 mb-3">${esc(c)}</h3><div class="row g-4">${r.data.filter((s) => (s.category || 'Other') === c).map(serviceCard).join('')}</div>`).join('') || '<div class="empty-state">No services available.</div>';
    } catch (e) { errBox(el, e); }
  };
  pages.packages = async () => { const el = $('#pkg-list'); loading(el); try { grid(el, (await api('/api/packages')).data, packageCard, 'No packages available right now.'); } catch (e) { errBox(el, e); } };
  pages.gallery = async () => {
    const el = $('#gal-list'); const bar = $('#gal-cats'); loading(el);
    let all = []; try { all = (await api('/api/gallery')).data; } catch (e) { return errBox(el, e); }
    const cats = [...new Set(all.map((g) => g.category).filter(Boolean))];
    bar.innerHTML = ['All', ...cats].map((c, i) => `<button class="btn btn-sm ${i ? 'btn-outline-primary' : 'btn-primary'} me-1 mb-1" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
    const show = (c) => grid(el, all.filter((g) => c === 'All' || g.category === c), (g) => `<div class="col-6 col-md-4 col-lg-3 gallery-item"><img src="${img(g.image_path)}" alt="${esc(g.title)}" title="${esc(g.title)}" data-lb></div>`, 'No photos in this category.');
    bar.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; $$('button', bar).forEach((x) => { x.className = 'btn btn-sm btn-outline-primary me-1 mb-1'; }); b.className = 'btn btn-sm btn-primary me-1 mb-1'; show(b.dataset.cat); });
    show('All');
  };
  pages.testimonials = async () => { const el = $('#t-list'); loading(el); try { grid(el, (await api('/api/testimonials?limit=30')).data, testiCard, 'No testimonials yet.'); } catch (e) { errBox(el, e); } };
  pages.faqs = async () => {
    const el = $('#faq-list'); loading(el);
    try { const r = (await api('/api/faqs')).data; if (!r.length) return empty(el, 'No FAQs yet.');
      el.innerHTML = `<div class="accordion">${r.map((f, i) => `<div class="accordion-item"><h2 class="accordion-header"><button class="accordion-button ${i ? 'collapsed' : ''}" type="button" data-bs-toggle="collapse" data-bs-target="#faq${i}">${esc(f.question)}</button></h2><div id="faq${i}" class="accordion-collapse collapse ${i ? '' : 'show'}"><div class="accordion-body">${nl2br(f.answer)}</div></div></div>`).join('')}</div>`;
    } catch (e) { errBox(el, e); }
  };
  pages.blog = async () => {
    const el = $('#blog-list'); const pg = $('#blog-pages'); const page = Number(qs.get('page') || 1); loading(el);
    try { const r = await api('/api/blog/posts?page=' + page); grid(el, r.data, blogCard, 'No posts yet.');
      pg.innerHTML = r.pages > 1 ? Array.from({ length: r.pages }, (_, i) => `<a class="btn btn-sm ${i + 1 === r.page ? 'btn-primary' : 'btn-outline-primary'} mx-1" href="/blog?page=${i + 1}">${i + 1}</a>`).join('') : '';
    } catch (e) { errBox(el, e); }
  };
  pages.post = async () => {
    const el = $('#post-box'); loading(el);
    try {
      const p = (await api('/api/blog/posts/' + encodeURIComponent(qs.get('slug') || ''))).data;
      document.title = p.title + ' - kabanay';
      el.innerHTML = `<h1 class="display-5">${esc(p.title)}</h1><p class="text-muted"><i class="fa fa-user me-1"></i>${esc(p.author || 'Admin')} &middot; <i class="fa fa-folder me-1"></i>${esc(p.category_name || 'News')} &middot; ${fmtDate(p.published_at)}</p>
        ${p.featured_image ? `<img src="${img(p.featured_image)}" class="img-fluid rounded mb-4 w-100" alt="">` : ''}<div class="mb-5 fs-5">${nl2br(p.content)}</div>
        <h4>Comments (${p.comments.length})</h4>${p.comments.map((c) => `<div class="border rounded p-3 mb-2"><b>${esc(c.guest_name)}</b> <small class="text-muted">${fmtDate(c.created_at)}</small><p class="mb-0">${nl2br(c.comment)}</p></div>`).join('') || '<p class="text-muted">No comments yet.</p>'}
        <form id="cmt" class="mt-4 row g-2"><h5>Leave a comment</h5><div class="col-md-6"><input class="form-control" name="guest_name" kabanay-logo="Your name" required maxlength="100"></div><div class="col-md-6"><input class="form-control" type="email" name="email" kabanay-logo="Email (optional)"></div><div class="col-12"><textarea class="form-control" name="comment" rows="3" kabanay-logo="Your comment" required maxlength="1000"></textarea></div><div class="col-12"><button class="btn btn-primary px-4">Submit</button><small class="text-muted ms-2">Comments appear after moderation.</small></div></form>`;
      $('#cmt').addEventListener('submit', async (e) => { e.preventDefault(); const f = e.target; const b = $('button', f);
        try { const r = await busy(b, () => api(`/api/blog/posts/${encodeURIComponent(p.slug)}/comments`, { method: 'POST', body: Object.fromEntries(new FormData(f)) })); toast(r.message); f.reset(); } catch (er) { toast(er.message, 'danger'); } });
    } catch (e) { errBox(el, e); }
  };
  function contactForm(f) {
    f.addEventListener('submit', async (e) => { e.preventDefault(); const b = $('button', f);
      try { const r = await busy(b, () => api('/api/contact', { method: 'POST', body: Object.fromEntries(new FormData(f)) })); toast(r.message); f.reset(); } catch (er) { toast(er.message, 'danger'); } });
  }
  pages.contact = () => {
    contactForm($('#contact-form'));
    $('#c-info').innerHTML = `<p><i class="fa fa-map-marker-alt text-primary me-2"></i>${esc(S.address || '')}</p><p><i class="fa fa-phone-alt text-primary me-2"></i>${esc(S.phone || '')}</p><p><i class="fa fa-envelope text-primary me-2"></i>${esc(S.email || '')}</p>`;
    if (S.maps_embed_url && S.maps_embed_url.startsWith('https://www.google.com/maps/embed')) $('#c-map').innerHTML = `<iframe class="w-100 h-100 border-0" style="min-height:360px" loading="lazy" src="${esc(S.maps_embed_url)}" title="Resort location"></iframe>`;
  };

  // ---------- Booking wizard ----------
  pages.booking = async () => {
    const st = { rooms: [], services: [], packages: [], step: 1, quote: null };
    const f = $('#bk'); f.addEventListener('submit', (e) => e.preventDefault());
    try { [st.rooms, st.services, st.packages] = (await Promise.all([api('/api/rooms'), api('/api/services'), api('/api/packages')])).map((r) => r.data); } catch (e) { return errBox($('#bk-wrap'), e); }
    const sel = f.room_id; sel.innerHTML = '<option value="">Select a room…</option>' + st.rooms.map((r) => `<option value="${r.room_id}">${esc(r.room_name)} - ${peso(r.price_per_night)}/night (max ${r.capacity} guests per unit; ${r.quantity} unit${r.quantity == 1 ? '' : 's'})</option>`).join('');
    if (qs.get('room')) sel.value = qs.get('room');
    f.check_in.min = today(); if (qs.get('check_in')) f.check_in.value = qs.get('check_in'); if (qs.get('check_out')) f.check_out.value = qs.get('check_out');
    if (qs.get('quantity')) f.quantity.value = qs.get('quantity'); if (qs.get('adults')) f.adults.value = qs.get('adults'); if (qs.get('children')) f.children.value = qs.get('children');
    f.check_in.addEventListener('change', () => { f.check_out.min = addDays(f.check_in.value, 1); });
    $('#pk-list').innerHTML = `<div class="form-check mb-2"><input class="form-check-input" type="radio" name="package_id" id="pk0" value="" checked><label class="form-check-label" for="pk0">No package</label></div>` +
      st.packages.map((p) => `<div class="form-check mb-2"><input class="form-check-input" type="radio" name="package_id" id="pk${p.package_id}" value="${p.package_id}" ${qs.get('package') == p.package_id ? 'checked' : ''}><label class="form-check-label" for="pk${p.package_id}"><b>${esc(p.package_name)}</b> - ${peso(p.price)}${Number(p.discount) > 0 ? ` (save ${peso(p.discount)})` : ''}<br><small class="text-muted">${esc(p.included_services || p.description || '')}</small></label></div>`).join('');
    $('#sv-list').innerHTML = st.services.filter((s) => true).map((s) => `<div class="d-flex align-items-center mb-2"><div class="form-check flex-grow-1"><input class="form-check-input sv" type="checkbox" id="sv${s.service_id}" value="${s.service_id}"><label class="form-check-label" for="sv${s.service_id}">${esc(s.service_name)} <small class="text-muted">- ${Number(s.price) ? peso(s.price) : 'Free'}</small></label></div><input type="number" min="1" max="20" value="1" class="form-control form-control-sm sq" style="width:70px" data-for="${s.service_id}" aria-label="Quantity"></div>`).join('') || '<p class="text-muted">No add-on services available.</p>';
    const show = (n) => { st.step = n; $$('.bk-step').forEach((e) => { e.hidden = Number(e.dataset.step) !== n; }); $$('.step-pill').forEach((e) => { const k = Number(e.dataset.step); e.className = 'step-pill ' + (k === n ? 'active' : k < n ? 'done' : ''); }); window.scrollTo({ top: 120, behavior: 'smooth' }); };
    const payload = () => ({
      room_id: f.room_id.value, check_in: f.check_in.value, check_out: f.check_out.value, quantity: f.quantity.value || 1, adults: f.adults.value, children: f.children.value || 0,
      package_id: (f.querySelector('input[name=package_id]:checked') || {}).value || null,
      services: $$('.sv:checked').map((c) => ({ service_id: c.value, quantity: ($(`.sq[data-for="${c.value}"]`) || {}).value || 1 })),
      full_name: f.full_name.value, email: f.email.value, contact_number: f.contact_number.value, address: f.address.value, special_requests: f.special_requests.value
    });
    async function getQuote() { return (await api('/api/bookings/quote', { method: 'POST', body: payload() })).quote; }
    const showErr = (id, m) => { $(id).innerHTML = m ? `<div class="alert alert-danger">${esc(m)}</div>` : ''; };
    $('#btn-avail').addEventListener('click', async (e) => {
      showErr('#err1', ''); if (!f.room_id.value) return showErr('#err1', 'Please select a room.');
      try { st.quote = await busy(e.currentTarget, getQuote); $('#avail-ok').innerHTML = `<div class="alert alert-success">Great news - <b>${esc(st.quote.room.room_name)}</b> is available: <b>${st.quote.quantity}</b> unit(s) for ${st.quote.nights} night(s) (${peso(st.quote.room_total)}). <small class="text-muted">${st.quote.available_units} of ${st.quote.room.total_units} unit(s) free on these dates.</small></div>`; $('#next1').disabled = false; }
      catch (er) { $('#next1').disabled = true; $('#avail-ok').innerHTML = ''; showErr('#err1', er.message); }
    });
    ['room_id', 'check_in', 'check_out', 'quantity', 'adults', 'children'].forEach((n) => f[n].addEventListener('change', () => { $('#next1').disabled = true; $('#avail-ok').innerHTML = ''; }));
    $('#next1').addEventListener('click', () => show(2));
    $$('.back').forEach((b) => b.addEventListener('click', () => show(st.step - 1)));
    $('#next2').addEventListener('click', () => {
      showErr('#err2', '');
      if (f.full_name.value.trim().length < 2) return showErr('#err2', 'Please enter your full name.');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.value)) return showErr('#err2', 'Please enter a valid email address.');
      if (f.contact_number.value.trim().length < 6) return showErr('#err2', 'Please enter your contact number.');
      show(3);
    });
    $('#next3').addEventListener('click', async (e) => {
      showErr('#err3', '');
      try { const q = await busy(e.currentTarget, getQuote); st.quote = q;
        const p = payload();
        $('#summary').innerHTML = `<table class="table price-table"><tbody>
          <tr><td>Guest</td><td>${esc(p.full_name)} (${esc(p.email)})</td></tr><tr><td>Room</td><td>${esc(q.room.room_name)} × ${q.quantity}</td></tr><tr><td>Stay</td><td>${esc(p.check_in)} → ${esc(p.check_out)} (${q.nights} night/s)</td></tr><tr><td>Guests</td><td>${q.guests}</td></tr>
          <tr><td>Room (${q.nights} night/s × ${q.quantity} unit/s × ${peso(q.room.price_per_night)})</td><td>${peso(q.room_total)}</td></tr>
          ${q.package ? `<tr><td>Package: ${esc(q.package.name)}</td><td>${peso(q.package_total)}</td></tr>` : ''}
          ${q.services.map((s) => `<tr><td>${esc(s.name)} × ${s.quantity}</td><td>${peso(s.subtotal)}</td></tr>`).join('')}
          ${q.discount > 0 ? `<tr class="text-success"><td>Discount</td><td>-${peso(q.discount)}</td></tr>` : ''}
          <tr class="fw-bold fs-5"><td>Total</td><td>${peso(q.total_amount)}</td></tr></tbody></table>`;
        show(4);
      } catch (er) { showErr('#err3', er.message); }
    });
    $('#submit-bk').addEventListener('click', async (e) => {
      showErr('#err4', '');
      try { const p = payload(); const r = await busy(e.currentTarget, () => api('/api/bookings', { method: 'POST', body: p }));
        sessionStorage.setItem('cl_last', JSON.stringify({ ref: r.reference, email: p.email.trim().toLowerCase() }));
        location.href = '/confirmation?ref=' + encodeURIComponent(r.reference);
      } catch (er) { showErr('#err4', er.message); }
    });
    show(1); if (sel.value && f.check_in.value && f.check_out.value) $('#btn-avail').click();
  };

  // ---------- Booking view (confirmation + status tracker) ----------
  async function downloadPdf(ref, email) {
    const r = await api('/api/bookings/lookup/pdf', { method: 'POST', body: { reference: ref, email }, raw: true });
    const url = URL.createObjectURL(await r.blob()); const a = document.createElement('a'); a.href = url; a.download = ref + '.pdf'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  const badge = (s) => { const c = { Pending: 'warning', Confirmed: 'success', Rejected: 'danger', Cancelled: 'secondary', 'Checked-in': 'info', 'Checked-out': 'dark', Unpaid: 'secondary', 'Pending Verification': 'warning', Paid: 'success', 'Partially Paid': 'info', Refunded: 'dark' }[s] || 'secondary'; return `<span class="badge bg-${c}">${esc(s)}</span>`; };
  function renderBooking(b, el, isConfirm) {
    const balance = Math.max(0, Number(b.total_amount) - b.payments.filter((p) => p.payment_status === 'Paid').reduce((a, p) => a + Number(p.amount), 0));
    const canPay = !['Cancelled', 'Rejected'].includes(b.booking_status) && b.payment_status !== 'Paid';
    el.innerHTML = `<div class="bg-white rounded shadow-sm p-4 mb-4">${isConfirm ? '<div class="alert alert-success no-print"><b>Thank you!</b> Your reservation was received and is pending confirmation. Please keep your booking reference.</div>' : ''}
      <div class="d-flex flex-wrap justify-content-between align-items-center mb-3"><div><small class="text-muted">Booking reference</small><h2 class="mb-0 text-primary">${esc(b.booking_reference)}</h2></div><div>${badge(b.booking_status)} ${badge(b.payment_status)}</div></div>
      <div class="row g-3"><div class="col-md-6"><table class="table table-sm"><tbody><tr><th>Guest</th><td>${esc(b.full_name)}</td></tr><tr><th>Email</th><td>${esc(b.email)}</td></tr><tr><th>Room</th><td>${esc(b.room_name)} (${esc(b.room_type)}) × ${b.quantity}</td></tr><tr><th>Check-in</th><td>${fmtDate(b.check_in_date)}</td></tr><tr><th>Check-out</th><td>${fmtDate(b.check_out_date)}</td></tr><tr><th>Nights</th><td>${b.number_of_nights}</td></tr><tr><th>Guests</th><td>${b.number_of_guests} (${b.number_of_adults} adults, ${b.number_of_children} children)</td></tr><tr><th>Booked on</th><td>${fmtDate(b.created_at)}</td></tr></tbody></table></div>
      <div class="col-md-6"><table class="table table-sm price-table"><tbody><tr><td>Room</td><td>${peso(b.room_total)}</td></tr>${b.packages.map((p) => `<tr><td>Package: ${esc(p.package_name)}</td><td>${peso(p.unit_price)}</td></tr>`).join('')}${b.services.map((s) => `<tr><td>${esc(s.service_name)} × ${s.quantity}</td><td>${peso(s.subtotal)}</td></tr>`).join('')}${Number(b.discount) > 0 ? `<tr class="text-success"><td>Discount</td><td>-${peso(b.discount)}</td></tr>` : ''}<tr class="fw-bold"><td>Total</td><td>${peso(b.total_amount)}</td></tr><tr><td>Balance due</td><td>${peso(balance)}</td></tr></tbody></table></div></div>
      ${b.special_requests ? `<p><b>Special requests:</b> ${esc(b.special_requests)}</p>` : ''}
      <div class="bg-light rounded p-3 mb-3"><h6>Payment instructions</h6><div>${nl2br(S.payment_instructions || 'Please contact the resort for payment instructions.')}</div></div>
      ${b.payments.length ? `<h6>Payment history</h6><table class="table table-sm"><thead><tr><th>Date</th><th>Method</th><th>Amount</th><th>Status</th><th>Remarks</th></tr></thead><tbody>${b.payments.map((p) => `<tr><td>${fmtDate(p.payment_date)}</td><td>${esc(p.payment_method)}</td><td>${peso(p.amount)}</td><td>${badge(p.payment_status)}</td><td>${esc(p.remarks || '')}</td></tr>`).join('')}</tbody></table>` : ''}
      <div class="no-print d-flex flex-wrap gap-2"><button class="btn btn-outline-primary" id="bv-print"><i class="bi bi-printer"></i> Print</button><button class="btn btn-outline-primary" id="bv-pdf"><i class="bi bi-file-earmark-pdf"></i> Download PDF</button>${['Checked-in', 'Checked-out'].includes(b.booking_status) ? '<a class="btn btn-outline-success" href="/review"><i class="bi bi-star"></i> Write a review</a>' : ''}</div></div>
      ${canPay ? `<div class="bg-white rounded shadow-sm p-4 no-print"><h5>Submit payment for verification</h5><p class="text-muted small">Your payment is marked Paid only after our team verifies it.</p>
      <form id="payf" class="row g-3"><div class="col-md-4"><label class="form-label">Method</label><select class="form-select" name="payment_method"><option>GCash</option><option>Bank Transfer</option><option>Cash</option><option>Other</option></select></div>
      <div class="col-md-4"><label class="form-label">Amount (₱)</label><input class="form-control" name="amount" type="number" step="0.01" min="1" value="${balance.toFixed(2)}" required></div><div class="col-md-4"><label class="form-label">Reference / transaction no.</label><input class="form-control" name="transaction_reference" maxlength="100"></div>
      <div class="col-12"><label class="form-label">Proof of payment (image or PDF, max 5 MB)</label><input class="form-control" type="file" name="proof" accept="image/jpeg,image/png,image/webp,application/pdf"><img id="proof-prev" class="img-thumbnail mt-2" style="max-height:140px" hidden alt=""></div><div class="col-12"><button class="btn btn-primary px-4">Submit Payment</button></div></form></div>` : ''}`;
    $('#bv-print').addEventListener('click', () => window.print());
    $('#bv-pdf').addEventListener('click', (e) => busy(e.currentTarget, () => downloadPdf(b.booking_reference, b.email)).catch((er) => toast(er.message, 'danger')));
    const pf = $('#payf');
    if (pf) {
      pf.proof.addEventListener('change', () => { const x = pf.proof.files[0]; const pv = $('#proof-prev'); if (x && x.size > 5 * 1024 * 1024) { toast('File is larger than 5 MB.', 'danger'); pf.proof.value = ''; pv.hidden = true; return; } if (x && x.type.startsWith('image/')) { pv.src = URL.createObjectURL(x); pv.hidden = false; } else pv.hidden = true; });
      pf.addEventListener('submit', async (e) => { e.preventDefault(); const fd = new FormData(pf); fd.append('reference', b.booking_reference); fd.append('email', b.email); if (!fd.get('proof').size) fd.delete('proof');
        try { const r = await busy($('button', pf), () => api('/api/bookings/payment', { method: 'POST', form: fd })); toast(r.message); lookup(b.booking_reference, b.email, isConfirm); } catch (er) { toast(er.message, 'danger'); } });
    }
  }
  async function lookup(ref, email, isConfirm) {
    const out = $('#bv-result'); loading(out);
    try { renderBooking((await api('/api/bookings/lookup', { method: 'POST', body: { reference: ref, email } })).booking, out, isConfirm); } catch (e) { errBox(out, e); }
  }
  pages.bookingView = () => {
    const f = $('#bv-form'); const isConfirm = document.body.dataset.mode === 'confirm';
    const last = JSON.parse(sessionStorage.getItem('cl_last') || 'null'); const ref = qs.get('ref') || (last && last.ref) || '';
    f.reference.value = ref; if (last && last.ref === ref) f.email.value = last.email;
    f.addEventListener('submit', (e) => { e.preventDefault(); lookup(f.reference.value, f.email.value, false); });
    if (ref && f.email.value) lookup(ref, f.email.value, isConfirm && last && last.ref === ref);
    else if (isConfirm) $('#bv-result').innerHTML = '<div class="alert alert-info">Enter your booking reference and email to view your confirmation.</div>';
  };
  pages.payment = () => {
    const f = $('#pay-lookup'); f.addEventListener('submit', (e) => { e.preventDefault(); lookup(f.reference.value, f.email.value, false); });
    const last = JSON.parse(sessionStorage.getItem('cl_last') || 'null'); if (last) { f.reference.value = last.ref; f.email.value = last.email; }
  };
  pages.review = () => {
    const f = $('#rev'); const last = JSON.parse(sessionStorage.getItem('cl_last') || 'null'); if (last) { f.reference.value = last.ref; f.email.value = last.email; }
    f.addEventListener('submit', async (e) => { e.preventDefault(); try { const r = await busy($('button', f), () => api('/api/reviews', { method: 'POST', body: Object.fromEntries(new FormData(f)) })); toast(r.message); f.reset(); } catch (er) { toast(er.message, 'danger'); } });
  };

  // ---------- Lightbox ----------
  document.addEventListener('click', (e) => {
    const i = e.target.closest('img[data-lb]');
    if (i) { let lb = $('.lightbox'); if (!lb) { lb = document.createElement('div'); lb.className = 'lightbox'; lb.innerHTML = '<img alt="">'; lb.addEventListener('click', () => lb.classList.remove('show')); document.body.appendChild(lb); } $('img', lb).src = i.src; lb.classList.add('show'); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const lb = $('.lightbox'); if (lb) lb.classList.remove('show'); } });

  // ---------- Boot ----------
  (async function () {
    try { S = (await api('/api/settings')).data; } catch { S = {}; }
    chrome();
    const key = document.body.dataset.page;
    if (pages[key]) { try { await pages[key](); } catch (e) { console.error(e); } }
    if (window.jQuery && window.jQuery('.back-to-top').length === 0) { /* no-op */ }
  })();
})();
