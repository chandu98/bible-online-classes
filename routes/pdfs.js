const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const db = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const UPLOAD_DIR = path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'pdfs');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.pdf`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype !== 'application/pdf') return cb(new Error('only_pdf_allowed'));
    cb(null, true);
  },
});

router.get('/', requireAuth, (req, res) => {
  const { class_id } = req.query;
  const rows = class_id
    ? db.prepare('SELECT * FROM pdfs WHERE class_id = ? ORDER BY uploaded_at DESC').all(class_id)
    : db.prepare('SELECT * FROM pdfs ORDER BY uploaded_at DESC').all();
  res.json({ pdfs: rows });
});

router.post('/', requireAdmin, upload.single('pdf'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'no_file' });
  const { title, description, class_id } = req.body || {};
  const info = db
    .prepare(
      'INSERT INTO pdfs (title, description, filename, original_name, size_bytes, class_id) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(
      title || req.file.originalname,
      description || '',
      req.file.filename,
      req.file.originalname,
      req.file.size,
      class_id ? Number(class_id) : null
    );
  res.json({ ok: true, id: info.lastInsertRowid });
});

router.get('/:id/download', requireAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM pdfs WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).send('not found');
  const filePath = path.join(UPLOAD_DIR, row.filename);
  if (!fs.existsSync(filePath)) return res.status(404).send('missing file');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${(row.original_name || 'document.pdf').replace(/"/g, '')}"`
  );
  fs.createReadStream(filePath).pipe(res);
});

router.delete('/:id', requireAdmin, (req, res) => {
  const row = db.prepare('SELECT * FROM pdfs WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'not_found' });
  try {
    fs.unlinkSync(path.join(UPLOAD_DIR, row.filename));
  } catch {
    // ignore
  }
  db.prepare('DELETE FROM pdfs WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
