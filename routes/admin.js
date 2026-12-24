const express = require('express');
const db = require('../db');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/users', requireAdmin, (req, res) => {
  const rows = db
    .prepare(
      'SELECT id, username, email, role, active_session IS NOT NULL AS signed_in, session_updated_at, created_at FROM users ORDER BY created_at DESC'
    )
    .all();
  res.json({ users: rows });
});

router.post('/users/:id/force-logout', requireAdmin, (req, res) => {
  db.prepare('UPDATE users SET active_session = NULL WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

router.delete('/users/:id', requireAdmin, (req, res) => {
  if (Number(req.params.id) === req.user.id) {
    return res.status(400).json({ error: 'cannot_delete_self' });
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
