const express = require('express');
const db = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const rows = db
    .prepare('SELECT * FROM live_classes ORDER BY scheduled_at DESC')
    .all();
  res.json({ classes: rows });
});

router.get('/:id', requireAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM live_classes WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'not_found' });
  res.json({ class: row });
});

// Everything the class detail page needs in a single round-trip.
router.get('/:id/bundle', requireAuth, (req, res) => {
  const klass = db.prepare('SELECT * FROM live_classes WHERE id = ?').get(req.params.id);
  if (!klass) return res.status(404).json({ error: 'not_found' });

  const pdfs = db
    .prepare('SELECT id, title, description, original_name, size_bytes, uploaded_at FROM pdfs WHERE class_id = ? ORDER BY uploaded_at DESC')
    .all(klass.id);

  const recordings = db
    .prepare('SELECT id, title, description, size_bytes, uploaded_at FROM recordings WHERE class_id = ? ORDER BY uploaded_at DESC')
    .all(klass.id);

  const exam = db
    .prepare('SELECT id, title, description, duration_minutes FROM exams WHERE class_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(klass.id);

  let myResult = null;
  let allResults = null;
  if (exam) {
    myResult = db
      .prepare('SELECT score, total, submitted_at FROM exam_results WHERE exam_id = ? AND user_id = ? ORDER BY submitted_at DESC LIMIT 1')
      .get(exam.id, req.user.id);
    if (req.user.role === 'admin') {
      allResults = db
        .prepare(
          `SELECT r.score, r.total, r.submitted_at, u.username
             FROM exam_results r
             JOIN users u ON u.id = r.user_id
             WHERE r.exam_id = ?
             ORDER BY r.submitted_at DESC`
        )
        .all(exam.id);
    }
  }

  res.json({ class: klass, pdfs, recordings, exam, myResult, allResults });
});

router.post('/', requireAdmin, (req, res) => {
  const { title, description, scheduled_at, room_name } = req.body || {};
  if (!title || !scheduled_at) return res.status(400).json({ error: 'invalid_input' });
  const safeRoom =
    (room_name || title)
      .toString()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `class-${Date.now()}`;
  const info = db
    .prepare(
      'INSERT INTO live_classes (title, description, scheduled_at, room_name) VALUES (?, ?, ?, ?)'
    )
    .run(title, description || '', Math.floor(Number(scheduled_at)), safeRoom);
  res.json({ ok: true, id: info.lastInsertRowid, room_name: safeRoom });
});

router.patch('/:id', requireAdmin, (req, res) => {
  const row = db.prepare('SELECT * FROM live_classes WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'not_found' });
  const { title, description, scheduled_at, status } = req.body || {};
  db.prepare(
    'UPDATE live_classes SET title = COALESCE(?, title), description = COALESCE(?, description), scheduled_at = COALESCE(?, scheduled_at), status = COALESCE(?, status) WHERE id = ?'
  ).run(
    title || null,
    description || null,
    scheduled_at ? Math.floor(Number(scheduled_at)) : null,
    status || null,
    req.params.id
  );
  res.json({ ok: true });
});

router.delete('/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM live_classes WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
