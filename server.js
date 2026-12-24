const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');

const authRoutes = require('./routes/auth');
const classesRoutes = require('./routes/classes');
const recordingsRoutes = require('./routes/recordings');
const pdfsRoutes = require('./routes/pdfs');
const examsRoutes = require('./routes/exams');
const adminRoutes = require('./routes/admin');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.use('/api/auth', authRoutes);
app.use('/api/classes', classesRoutes);
app.use('/api/recordings', recordingsRoutes);
app.use('/api/pdfs', pdfsRoutes);
app.use('/api/exams', examsRoutes);
app.use('/api/admin', adminRoutes);

app.get('/healthz', (_req, res) => res.json({ ok: true }));

app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (_req, res) => {
  res.redirect('/login.html');
});

app.use((err, _req, res, _next) => {
  console.error('[err]', err);
  const code =
    err && (err.code === 'LIMIT_FILE_SIZE' || /only_/.test(err.message || ''))
      ? 400
      : 500;
  res.status(code).json({ error: err.message || 'internal_error' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`[server] Bible Online Classes running on port ${PORT}`);
});
