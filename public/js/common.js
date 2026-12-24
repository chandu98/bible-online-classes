async function api(path, opts = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: opts.body && !(opts.body instanceof FormData)
      ? { 'Content-Type': 'application/json', ...(opts.headers || {}) }
      : opts.headers || {},
    ...opts,
  });
  if (res.status === 401) {
    // Session invalidated (e.g. signed in on another device). Bounce to login.
    if (!location.pathname.endsWith('/login.html') && !location.pathname.endsWith('/register.html')) {
      location.href = '/login.html?reason=session';
    }
    throw new Error('not_authenticated');
  }
  let data = null;
  try { data = await res.json(); } catch { /* ignore */ }
  if (!res.ok) throw new Error((data && data.error) || `http_${res.status}`);
  return data;
}

async function requireUser() {
  try {
    const { user } = await api('/api/auth/me');
    renderTopbar(user);
    return user;
  } catch {
    return null;
  }
}

function renderTopbar(user) {
  const bar = document.querySelector('header.topbar');
  if (bar) {
    const userSpan = bar.querySelector('.user');
    if (userSpan) userSpan.textContent = `${user.username} (${user.role})`;
  }
  // Reveal any admin-only element anywhere on the page (nav links, forms, buttons).
  document.querySelectorAll('[data-admin-only]').forEach((el) => {
    el.style.display = user.role === 'admin' ? '' : 'none';
  });
}

async function logout() {
  try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* ignore */ }
  location.href = '/login.html';
}

function fmtDateTime(ts) {
  if (!ts) return '';
  const d = new Date(Number(ts) * 1000);
  return d.toLocaleString();
}

function fmtSize(bytes) {
  if (!bytes && bytes !== 0) return '';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let n = bytes;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(1)} ${u[i]}`;
}

function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getQS(key) {
  const p = new URLSearchParams(location.search);
  return p.get(key);
}
