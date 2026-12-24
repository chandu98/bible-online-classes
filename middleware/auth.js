const db = require('../db');

function readSession(req) {
  const token = req.cookies && req.cookies.sid;
  if (!token) return null;
  const user = db
    .prepare(
      'SELECT id, username, email, role, active_session FROM users WHERE active_session = ?'
    )
    .get(token);
  return user || null;
}

function requireAuth(req, res, next) {
  const user = readSession(req);
  if (!user) {
    // Direct browser navigation: 302 to login. Fetch/XHR/API: 401 JSON so the
    // client can react (our frontend bounces to /login.html on 401).
    const accept = String(req.headers.accept || '');
    const isBrowserNav =
      req.method === 'GET' && accept.startsWith('text/html');
    if (isBrowserNav) return res.redirect('/login.html?reason=session');
    return res.status(401).json({ error: 'not_authenticated' });
  }
  req.user = user;
  next();
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'forbidden' });
    }
    next();
  });
}

function optionalAuth(req, res, next) {
  const user = readSession(req);
  if (user) req.user = user;
  next();
}

module.exports = { requireAuth, requireAdmin, optionalAuth, readSession };
