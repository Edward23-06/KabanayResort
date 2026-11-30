(function () {
  const $ = (s) => document.querySelector(s);
  $('#toggle').addEventListener('click', () => { const p = $('#password'); p.type = p.type === 'password' ? 'text' : 'password'; });
  $('#login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#msg'); msg.innerHTML = ''; const btn = $('#go');
    const show = (t) => { const d = document.createElement('div'); d.className = 'alert alert-danger'; d.textContent = t; msg.appendChild(d); };
    if (!$('#identifier').value.trim() || !$('#password').value) return show('Please enter your username/email and password.');
    btn.disabled = true; btn.textContent = 'Signing in…';
    try {
      const t = await (await fetch('/api/csrf-token', { credentials: 'same-origin' })).json();
      const r = await fetch('/api/auth/login', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': t.csrfToken }, body: JSON.stringify({ identifier: $('#identifier').value.trim(), password: $('#password').value }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.message || 'Login failed.');
      location.href = d.redirect;
    } catch (er) { show(er.message); btn.disabled = false; btn.textContent = 'Sign in'; }
  });
})();
