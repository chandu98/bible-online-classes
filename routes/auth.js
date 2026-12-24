const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  maxAge: 1000 * 60 * 60 * 24 * 30,
};

router.post('/register', (req, res) => {
  const { username, email, password } = req.body || {};
  if (!username || !password || password.length < 6) {
    return res.status(400).json({ error: 'invalid_input' });
  }
  const existing = db
    .prepare('SELECT id FROM users WHERE username = ? OR email = ?')
    .get(username, email || '');
  if (existing) return res.status(409).json({ error: 'user_exists' });

  const hash = bcrypt.hashSync(password, 10);
  const info = db
    .prepare(
      "INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, 'student')"
    )
    .run(username, email || null, hash);

  const token = crypto.randomBytes(32).toString('hex');
  db.prepare(
    "UPDATE users SET active_session = ?, session_updated_at = strftime('%s','now') WHERE id = ?"
  ).run(token, info.lastInsertRowid);

  res.cookie('sid', token, COOKIE_OPTS);
  res.json({ ok: true, user: { id: info.lastInsertRowid, username, role: 'student' } });
});

router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'invalid_input' });

  const user = db
    .prepare('SELECT * FROM users WHERE username = ? OR email = ?')
    .get(username, username);
  if (!user) return res.status(401).json({ error: 'bad_credentials' });

  if (!bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'bad_credentials' });
  }

  // Single-device enforcement: overwrite the active session token.
  // Any previously-signed-in device whose cookie matches the old token
  // will fail the session check on its next request and be logged out.
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare(
    "UPDATE users SET active_session = ?, session_updated_at = strftime('%s','now') WHERE id = ?"
  ).run(token, user.id);

  res.cookie('sid', token, COOKIE_OPTS);
  res.json({
    ok: true,
    user: { id: user.id, username: user.username, role: user.role },
  });
});

router.post('/logout', (req, res) => {
  const token = req.cookies && req.cookies.sid;
  if (token) {
    db.prepare('UPDATE users SET active_session = NULL WHERE active_session = ?').run(token);
  }
  res.clearCookie('sid');
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.post('/change-password', requireAuth, (req, res) => {
  const { current_password, new_password } = req.body || {};
  if (!new_password || new_password.length < 6) {
    return res.status(400).json({ error: 'invalid_input' });
  }
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(current_password || '', row.password_hash)) {
    return res.status(401).json({ error: 'bad_credentials' });
  }
  const hash = bcrypt.hashSync(new_password, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.user.id);
  res.json({ ok: true });
});

module.exports = router;
