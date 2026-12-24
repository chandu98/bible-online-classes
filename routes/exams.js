const express = require('express');
const db = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT e.*,
              (SELECT COUNT(*) FROM exam_questions q WHERE q.exam_id = e.id) AS question_count,
              (SELECT COUNT(*) FROM exam_results r WHERE r.exam_id = e.id AND r.user_id = ?) AS attempts
         FROM exams e
         ORDER BY e.created_at DESC`
    )
    .all(req.user.id);
  res.json({ exams: rows });
});

router.get('/:id', requireAuth, (req, res) => {
  const exam = db.prepare('SELECT * FROM exams WHERE id = ?').get(req.params.id);
  if (!exam) return res.status(404).json({ error: 'not_found' });
  const questions = db
    .prepare(
      'SELECT id, question, option_a, option_b, option_c, option_d, position FROM exam_questions WHERE exam_id = ? ORDER BY position, id'
    )
    .all(req.params.id);
  // Students never receive correct answers before submitting.
  res.json({ exam, questions });
});

router.post('/', requireAdmin, (req, res) => {
  const { title, description, duration_minutes, questions, class_id } = req.body || {};
  if (!title || !Array.isArray(questions) || questions.length === 0) {
    return res.status(400).json({ error: 'invalid_input' });
  }
  const insertExam = db.prepare(
    'INSERT INTO exams (title, description, duration_minutes, class_id) VALUES (?, ?, ?, ?)'
  );
  const insertQ = db.prepare(
    'INSERT INTO exam_questions (exam_id, question, option_a, option_b, option_c, option_d, correct_option, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const tx = db.transaction(() => {
    const info = insertExam.run(
      title,
      description || '',
      Number(duration_minutes) || 30,
      class_id ? Number(class_id) : null
    );
    const examId = info.lastInsertRowid;
    questions.forEach((q, i) => {
      const correct = String(q.correct_option || '').toUpperCase();
      if (!['A', 'B', 'C', 'D'].includes(correct)) throw new Error('bad_correct_option');
      insertQ.run(
        examId,
        q.question,
        q.option_a,
        q.option_b,
        q.option_c,
        q.option_d,
        correct,
        i
      );
    });
    return examId;
  });
  try {
    const id = tx();
    res.json({ ok: true, id });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.delete('/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM exams WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

router.post('/:id/submit', requireAuth, (req, res) => {
  const exam = db.prepare('SELECT * FROM exams WHERE id = ?').get(req.params.id);
  if (!exam) return res.status(404).json({ error: 'not_found' });
  const questions = db
    .prepare('SELECT id, correct_option FROM exam_questions WHERE exam_id = ?')
    .all(req.params.id);
  const answers = (req.body && req.body.answers) || {};
  let score = 0;
  const answerRecord = {};
  for (const q of questions) {
    const given = String(answers[q.id] || '').toUpperCase();
    answerRecord[q.id] = { given, correct: q.correct_option };
    if (given === q.correct_option) score++;
  }
  const info = db
    .prepare(
      'INSERT INTO exam_results (exam_id, user_id, score, total, answers_json) VALUES (?, ?, ?, ?, ?)'
    )
    .run(exam.id, req.user.id, score, questions.length, JSON.stringify(answerRecord));
  res.json({ ok: true, result_id: info.lastInsertRowid, score, total: questions.length });
});

router.get('/:id/my-results', requireAuth, (req, res) => {
  const rows = db
    .prepare(
      'SELECT id, score, total, submitted_at FROM exam_results WHERE exam_id = ? AND user_id = ? ORDER BY submitted_at DESC'
    )
    .all(req.params.id, req.user.id);
  res.json({ results: rows });
});

router.get('/results/all', requireAdmin, (req, res) => {
  const rows = db
    .prepare(
      `SELECT r.id, r.score, r.total, r.submitted_at,
              u.username, u.email,
              e.title AS exam_title, e.id AS exam_id
         FROM exam_results r
         JOIN users u ON u.id = r.user_id
         JOIN exams e ON e.id = r.exam_id
         ORDER BY r.submitted_at DESC`
    )
    .all();
  res.json({ results: rows });
});

router.get('/results/mine', requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT r.id, r.score, r.total, r.submitted_at, e.title AS exam_title, e.id AS exam_id
         FROM exam_results r
         JOIN exams e ON e.id = r.exam_id
         WHERE r.user_id = ?
         ORDER BY r.submitted_at DESC`
    )
    .all(req.user.id);
  res.json({ results: rows });
});

module.exports = router;
