import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const distDir = path.join(__dirname, 'dist');
const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.disable('x-powered-by');

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.get('/healthz', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

// Explicit route because express.static ignores dotfiles (.well-known) by default
app.get('/.well-known/assetlinks.json', (_req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.sendFile(path.join(distDir, '.well-known', 'assetlinks.json'));
});

app.get('/download/version.json', (_req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(distDir, 'download', 'version.json'));
});

app.get('/download/btec-notebook.apk', (_req, res) => {
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Content-Disposition', 'attachment; filename="BTEC-NOTEBOOK.apk"');
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(distDir, 'download', 'btec-notebook.apk'));
});

const SYLLABUS_FILE_RE = /^BTEC-Syllabus-(AE|WPE|YE|FE)-L[1-4]-T[1-2]\.pdf$/;

app.get('/download/syllabus/:file', (req, res) => {
  const name = req.params.file;
  if (!SYLLABUS_FILE_RE.test(name)) {
    res.status(404).json({ error: 'Syllabus PDF not found' });
    return;
  }
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${name}"`);
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.sendFile(path.join(distDir, 'download', 'syllabus', name));
});

app.use(express.static(distDir, {
  maxAge: '1h',
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
      res.setHeader('Cache-Control', 'no-cache');
    }
  },
}));

app.use((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(port, host, () => {
  console.log(`BTEC NOTEBOOK running at http://localhost:${port}`);
});
