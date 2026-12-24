const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const db = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const UPLOAD_DIR = path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'videos');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '');
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 1024 * 1024 * 1024 }, // 1 GB
  fileFilter: (req, file, cb) => {
    if (!/^video\//.test(file.mimetype)) return cb(new Error('only_video_allowed'));
    cb(null, true);
  },
});

router.get('/', requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT r.*, c.title AS class_title
         FROM recordings r
         LEFT JOIN live_classes c ON c.id = r.class_id
         ORDER BY r.uploaded_at DESC`
    )
    .all();
  res.json({ recordings: rows });
});

router.post('/', requireAdmin, upload.single('video'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'no_file' });
  const { title, description, class_id } = req.body || {};
  const info = db
    .prepare(
      'INSERT INTO recordings (title, description, filename, original_name, size_bytes, class_id) VALUES (?, ?, ?, ?, ?, ?)'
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

router.get('/:id/stream', requireAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM recordings WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).send('not found');
  const filePath = path.join(UPLOAD_DIR, row.filename);
  if (!fs.existsSync(filePath)) return res.status(404).send('missing file');

  const stat = fs.statSync(filePath);
  const range = req.headers.range;
  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': 'video/mp4',
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': stat.size,
      'Content-Type': 'video/mp4',
    });
    fs.createReadStream(filePath).pipe(res);
  }
});

router.delete('/:id', requireAdmin, (req, res) => {
  const row = db.prepare('SELECT * FROM recordings WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'not_found' });
  try {
    fs.unlinkSync(path.join(UPLOAD_DIR, row.filename));
  } catch {
    // ignore
  }
  db.prepare('DELETE FROM recordings WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
