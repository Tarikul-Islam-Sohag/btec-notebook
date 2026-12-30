const {
  app,
  BrowserWindow,
  shell,
  Menu,
  dialog,
  ipcMain,
  nativeTheme,
} = require('electron');
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const VERSION_FEED_URLS = [
  'https://raw.githubusercontent.com/Tarikul-Islam-Sohag/btec-notebook/main/public/download/version.json',
  'https://btec-notebook-844426524507.asia-east1.run.app/download/version.json',
  'https://btec-notebook.vercel.app/download/version.json',
];
const DEFAULT_DESKTOP_INSTALLER_URL =
  'https://github.com/Tarikul-Islam-Sohag/btec-notebook/releases/download/windows-latest/BTEC-NOTEBOOK-Setup.exe';
const DESKTOP_AUTH_URL = 'https://btec-notebook.vercel.app/?desktop_auth=1';
const PROTOCOL_SCHEME = 'btec-notebook';
const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['https:', 'http:', 'mailto:']);
const TEMP_FILE_PATTERN = /^\.?btec-notebook-(?:update|\d+)-[a-z0-9._-]+\.tmp$/i;
const STALE_TEMP_MAX_AGE_MS = 60 * 60 * 1000; // 1 hour

const DIST_DIR = path.join(__dirname, 'app-dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.cjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.pdf': 'application/pdf',
  '.apk': 'application/vnd.android.package-archive',
};

const STATIC_ASSET_EXTS = new Set(
  Object.keys(MIME_TYPES).filter((ext) => ext !== '.html')
);

// Acquire single-instance lock immediately so second-instance deep-link handoffs exit fast
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
  return;
}

let server = null;
let serverOrigin = null;
let serverLoopbackAltOrigin = null;
let mainWindow = null;
let pendingAuthPayload = null;
let rendererAuthReady = false;
const activeTempFiles = new Set();
const pdfPageCountCache = new Map();
const MAX_PAGE_COUNT_CACHE = 500;

function getWindowBgColor() {
  return nativeTheme.shouldUseDarkColors ? '#000000' : '#F8F9FC';
}

function focusMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  if (!mainWindow.isVisible()) {
    mainWindow.show();
  }
  if (typeof mainWindow.moveTop === 'function') {
    mainWindow.moveTop();
  }
  mainWindow.focus();
}

async function safeOpenExternal(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 4096) return false;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (!ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol)) {
    return false;
  }
  try {
    await shell.openExternal(parsed.toString());
    return true;
  } catch {
    return false;
  }
}

function isDeepLinkUrl(rawUrl) {
  return typeof rawUrl === 'string' && /^btec-notebook:\/\//i.test(rawUrl.trim());
}

function findDeepLinkArg(argv) {
  if (!Array.isArray(argv)) return null;
  for (const arg of argv) {
    if (typeof arg !== 'string') continue;
    const cleaned = arg.trim().replace(/^"+|"+$/g, '');
    if (isDeepLinkUrl(cleaned)) return cleaned;
  }
  return null;
}

function isLocalServerUrl(rawUrl) {
  if (!serverOrigin || typeof rawUrl !== 'string') return false;
  try {
    const origin = new URL(rawUrl).origin;
    return origin === serverOrigin || origin === serverLoopbackAltOrigin;
  } catch {
    return false;
  }
}

function isTrustedIpcSender(event) {
  const senderUrl = event?.senderFrame?.url || event?.sender?.getURL?.() || '';
  return isLocalServerUrl(senderUrl);
}

async function writeFileAtomic(destPath, dataBuffer) {
  const dir = path.dirname(destPath);
  const rand = Math.random().toString(36).slice(2, 8);
  const tmpPath = path.join(dir, `.btec-notebook-${process.pid}-${Date.now()}-${rand}.tmp`);
  activeTempFiles.add(tmpPath);
  try {
    await fs.promises.writeFile(tmpPath, dataBuffer);
    await fs.promises.rename(tmpPath, destPath);
  } catch (err) {
    await fs.promises.unlink(tmpPath).catch(() => {});
    throw err;
  } finally {
    activeTempFiles.delete(tmpPath);
  }
}

async function cleanupStaleTempFiles() {
  const candidateDirs = new Set();
  try {
    candidateDirs.add(app.getPath('temp'));
  } catch {
    // ignore
  }
  try {
    candidateDirs.add(app.getPath('downloads'));
  } catch {
    // ignore
  }

  const now = Date.now();
  for (const dir of candidateDirs) {
    try {
      const entries = await fs.promises.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile() || !TEMP_FILE_PATTERN.test(entry.name)) continue;
        const fullPath = path.join(dir, entry.name);
        if (activeTempFiles.has(fullPath)) continue;
        try {
          const st = await fs.promises.stat(fullPath);
          if (now - st.mtimeMs >= STALE_TEMP_MAX_AGE_MS) {
            await fs.promises.unlink(fullPath).catch(() => {});
          }
        } catch {
          // ignore race with concurrent deletion
        }
      }
    } catch {
      // ignore inaccessible directories
    }
  }
}

function cleanupActiveTempFilesSync() {
  for (const tmpPath of activeTempFiles) {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
  }
  activeTempFiles.clear();
}

function mergeCookies(existing, setCookieHeaders) {
  const map = new Map();
  for (const c of existing) {
    const idx = c.indexOf('=');
    if (idx > 0) map.set(c.slice(0, idx), c);
  }
  const list = Array.isArray(setCookieHeaders) ? setCookieHeaders : setCookieHeaders ? [setCookieHeaders] : [];
  for (const raw of list) {
    const pair = String(raw).split(';')[0].trim();
    const idx = pair.indexOf('=');
    if (idx > 0) map.set(pair.slice(0, idx), pair);
  }
  return Array.from(map.values());
}

function extractDriveConfirmUrl(html, driveId, baseUrl) {
  const formMatch =
    html.match(/<form[^>]*id=["']download-form["'][^>]*action=["']([^"']+)["'][^>]*>([\s\S]*?)<\/form>/i) ||
    html.match(/<form[^>]*action=["']([^"']+)["'][^>]*id=["']download-form["'][^>]*>([\s\S]*?)<\/form>/i) ||
    html.match(/<form[^>]*action=["']([^"']*(?:download|uc)[^"']*)["'][^>]*>([\s\S]*?)<\/form>/i);
  if (formMatch) {
    const rawAction = formMatch[1].replace(/&amp;/g, '&');
    try {
      const actionUrl = new URL(rawAction, baseUrl || 'https://drive.usercontent.google.com');
      const inputTags = formMatch[2].match(/<input\b[^>]*>/gi) || [];
      let added = false;
      for (const tag of inputTags) {
        const nameM = tag.match(/\bname=(?:"([^"]+)"|'([^']+)')/i);
        const valM = tag.match(/\bvalue=(?:"([^"]*)"|'([^']*)')/i);
        if (nameM && valM) {
          actionUrl.searchParams.set(nameM[1] || nameM[2], (valM[1] ?? valM[2]).replace(/&amp;/g, '&'));
          added = true;
        }
      }
      if (added) return actionUrl.toString();
    } catch {
      // fall through
    }
  }
  const uuidMatch =
    html.match(/name=(?:"uuid"|'uuid')[^>]*value=(?:"([^"]+)"|'([^']+)')/i) ||
    html.match(/value=(?:"([^"]+)"|'([^']+)')[^>]*name=(?:"uuid"|'uuid')/i);
  if (uuidMatch) {
    const uuid = uuidMatch[1] || uuidMatch[2];
    return `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveId)}&export=download&confirm=t&uuid=${encodeURIComponent(uuid)}`;
  }
  const confirmMatch =
    html.match(/name=(?:"confirm"|'confirm')[^>]*value=(?:"([^"]+)"|'([^']+)')/i) ||
    html.match(/value=(?:"([^"]+)"|'([^']+)')[^>]*name=(?:"confirm"|'confirm')/i) ||
    html.match(/(?:[?&]|&amp;)confirm=([a-zA-Z0-9_-]+)/i);
  if (confirmMatch) {
    const confirm = confirmMatch[1] || confirmMatch[2];
    return `https://drive.google.com/uc?export=download&confirm=${encodeURIComponent(confirm)}&id=${encodeURIComponent(driveId)}`;
  }
  return null;
}

function fetchPdfBuffer(targetUrl, driveId = '', depth = 0, cookies = []) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const doneResolve = (val) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };
    const doneReject = (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    };

    if (depth > 8) {
      doneReject(new Error('Too many redirects'));
      return;
    }
    let parsed;
    try {
      parsed = new URL(targetUrl);
    } catch {
      doneReject(new Error('Invalid PDF URL'));
      return;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      doneReject(new Error(`Unsupported protocol: ${parsed.protocol}`));
      return;
    }

    const headers = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: 'application/pdf,application/octet-stream,*/*',
    };
    if (cookies.length > 0) headers.Cookie = cookies.join('; ');

    const transport = parsed.protocol === 'http:' ? http : https;
    const req = transport.get(parsed, { headers, timeout: 30000 }, (upstream) => {
      const nextCookies = mergeCookies(cookies, upstream.headers['set-cookie']);
      const status = upstream.statusCode || 0;

      if (status >= 300 && status < 400 && upstream.headers.location) {
        upstream.resume();
        let nextUrl;
        try {
          nextUrl = new URL(upstream.headers.location, parsed).toString();
        } catch {
          doneReject(new Error('Invalid redirect Location header'));
          return;
        }
        fetchPdfBuffer(nextUrl, driveId, depth + 1, nextCookies).then(doneResolve, doneReject);
        return;
      }

      if (status < 200 || status >= 300) {
        upstream.resume();
        doneReject(new Error(`Upstream HTTP ${status}`));
        return;
      }

      const chunks = [];
      let total = 0;
      const MAX_BYTES = 80 * 1024 * 1024; // 80 MB safety cap
      upstream.on('data', (chunk) => {
        if (settled) return;
        total += chunk.length;
        if (total > MAX_BYTES) {
          upstream.destroy();
          req.destroy();
          doneReject(new Error('PDF too large (>80 MB)'));
          return;
        }
        chunks.push(chunk);
      });
      upstream.on('aborted', () => doneReject(new Error('Upstream connection aborted')));
      upstream.on('error', doneReject);
      upstream.on('end', () => {
        if (settled) return;
        const buf = Buffer.concat(chunks);
        const headText = buf.subarray(0, Math.min(1024, buf.length)).toString('latin1');
        if (headText.includes('%PDF-')) {
          const pdfStart = headText.indexOf('%PDF-');
          doneResolve(pdfStart > 0 ? buf.subarray(pdfStart) : buf);
          return;
        }

        const ct = String(upstream.headers['content-type'] || '').toLowerCase();
        if ((ct.includes('text/html') || headText.trimStart().startsWith('<')) && driveId && depth < 5) {
          const html = buf.toString('utf8');
          const retryUrl = extractDriveConfirmUrl(html, driveId, parsed.toString());
          if (retryUrl) {
            fetchPdfBuffer(retryUrl, driveId, depth + 1, nextCookies).then(doneResolve, doneReject);
            return;
          }
          if (depth < 2 && !targetUrl.includes('drive.google.com/uc')) {
            const altUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveId)}&confirm=t`;
            fetchPdfBuffer(altUrl, driveId, depth + 1, nextCookies).then(doneResolve, doneReject);
            return;
          }
        }
        doneReject(new Error('Upstream did not return a valid PDF document'));
      });
    });

    req.on('error', doneReject);
    req.on('timeout', () => {
      req.destroy();
      doneReject(new Error('Upstream timeout'));
    });
  });
}

function streamDrivePdf(targetUrl, res, depth = 0, cookies = [], driveId = '') {
  fetchPdfBuffer(targetUrl, driveId, depth, cookies)
    .then((buf) => {
      if (!res.headersSent && !res.writableEnded) {
        res.writeHead(200, {
          'Content-Type': 'application/pdf',
          'Content-Length': buf.length,
          'Access-Control-Allow-Origin': serverOrigin || '*',
          'Accept-Ranges': 'none',
          'Cache-Control': 'private, max-age=600',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(buf);
      }
    })
    .catch((err) => {
      if (!res.headersSent && !res.writableEnded) {
        res.writeHead(502, {
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': serverOrigin || '*',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'PDF fetch failed' }));
      }
    });
}

function startStaticServer() {
  if (server && serverOrigin) {
    return Promise.resolve(serverOrigin);
  }

  return new Promise((resolve, reject) => {
    const resolvedDist = path.resolve(DIST_DIR);

    const srv = http.createServer(async (req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
        return;
      }

      let reqUrl;
      try {
        reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      } catch {
        res.writeHead(400);
        res.end('Bad Request');
        return;
      }

      const urlPath = reqUrl.pathname;
      if (urlPath === '/healthz') {
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ ok: true }));
        return;
      }

      if (urlPath === '/proxy-drive-pdf') {
        const driveId = reqUrl.searchParams.get('id') || '';
        if (!/^[a-zA-Z0-9_-]{10,80}$/.test(driveId)) {
          res.writeHead(400, {
            'Content-Type': 'application/json; charset=utf-8',
            'Access-Control-Allow-Origin': serverOrigin || '*',
            'X-Content-Type-Options': 'nosniff',
          });
          res.end(JSON.stringify({ error: 'Invalid Drive file ID' }));
          return;
        }
        const initialUrl = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveId)}&export=download&confirm=t`;
        streamDrivePdf(initialUrl, res, 0, [], driveId);
        return;
      }

      let decodedPath;
      try {
        decodedPath = decodeURIComponent(urlPath);
      } catch {
        res.writeHead(400);
        res.end('Bad Request');
        return;
      }
      if (decodedPath.includes('\0')) {
        res.writeHead(400);
        res.end('Bad Request');
        return;
      }

      const relPath = '.' + (decodedPath.startsWith('/') ? decodedPath : '/' + decodedPath);
      let filePath = path.resolve(resolvedDist, relPath);

      if (filePath !== resolvedDist && !filePath.startsWith(resolvedDist + path.sep)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      const requestedExt = path.extname(filePath).toLowerCase();
      let stat = null;
      try {
        stat = await fs.promises.stat(filePath);
      } catch {
        stat = null;
      }

      if (!stat || stat.isDirectory()) {
        // Never serve index.html as a fallback for missing JS/CSS/PDF/WASM static chunks
        if (requestedExt && STATIC_ASSET_EXTS.has(requestedExt)) {
          res.writeHead(404, {
            'Content-Type': 'text/plain; charset=utf-8',
            'X-Content-Type-Options': 'nosniff',
          });
          res.end('Not Found');
          return;
        }
        filePath = path.join(resolvedDist, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const headers = {
        'Content-Type': contentType,
        'X-Content-Type-Options': 'nosniff',
      };
      if (ext === '.pdf') {
        headers['Content-Disposition'] = `inline; filename="${path.basename(filePath)}"`;
      }

      try {
        const data = await fs.promises.readFile(filePath);
        headers['Content-Length'] = data.length;
        res.writeHead(200, headers);
        res.end(req.method === 'HEAD' ? undefined : data);
      } catch {
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Internal Server Error');
        }
      }
    });

    srv.on('error', reject);
    // Bind to loopback so Firebase Auth recognizes localhost origin without redirecting away
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      server = srv;
      serverOrigin = `http://localhost:${addr.port}`;
      serverLoopbackAltOrigin = `http://127.0.0.1:${addr.port}`;
      resolve(serverOrigin);
    });
  });
}

function isAuthPopupUrl(rawUrl) {
  if (isLocalServerUrl(rawUrl)) return true;
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return (
      host === 'accounts.google.com' ||
      host.endsWith('.accounts.google.com') ||
      host === 'apis.google.com' ||
      host === 'ssl.gstatic.com' ||
      host.endsWith('.firebaseapp.com') ||
      host.endsWith('.googleusercontent.com') ||
      host.endsWith('.googleapis.com')
    );
  } catch {
    return false;
  }
}

function isInAppViewerUrl(rawUrl) {
  if (isLocalServerUrl(rawUrl)) return true;
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    return (
      host === 'drive.google.com' ||
      host === 'docs.google.com' ||
      u.pathname.toLowerCase().endsWith('.pdf')
    );
  } catch {
    return false;
  }
}

function toCleanUserAgent(ua) {
  return ua
    .replace(/\s*Electron\/[^\s]+/i, '')
    .replace(/\s*btec-notebook-desktop\/[^\s]+/i, '');
}

function attachChildWindowGuards(childWin, iconPath) {
  childWin.webContents.setUserAgent(toCleanUserAgent(childWin.webContents.getUserAgent()));

  childWin.webContents.setWindowOpenHandler(({ url }) => {
    if (isDeepLinkUrl(url)) {
      handleDeepLinkUrl(url);
      if (!childWin.isDestroyed()) childWin.close();
      return { action: 'deny' };
    }
    if (isAuthPopupUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          title: 'Sign in with Google — BTEC NOTEBOOK',
          icon: iconPath,
          backgroundColor: getWindowBgColor(),
          autoHideMenuBar: true,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            webSecurity: true,
            allowRunningInsecureContent: false,
          },
        },
      };
    }
    void safeOpenExternal(url);
    return { action: 'deny' };
  });

  childWin.webContents.on('will-navigate', (event, navUrl) => {
    if (isDeepLinkUrl(navUrl)) {
      event.preventDefault();
      handleDeepLinkUrl(navUrl);
      if (!childWin.isDestroyed()) childWin.close();
      return;
    }
    let allowed = false;
    try {
      const parsed = new URL(navUrl);
      allowed = parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      allowed = false;
    }
    if (!allowed) {
      event.preventDefault();
      void safeOpenExternal(navUrl);
    }
  });
}

async function createWindow() {
  const baseUrl = await startStaticServer();
  const baseOrigin = new URL(baseUrl).origin;
  const iconPath = path.join(__dirname, 'build', 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 620,
    show: false,
    title: 'BTEC NOTEBOOK',
    icon: iconPath,
    backgroundColor: getWindowBgColor(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      plugins: true,
    },
  });

  let shown = false;
  const revealWindow = () => {
    if (shown || !mainWindow || mainWindow.isDestroyed()) return;
    shown = true;
    clearTimeout(showFallbackTimer);
    mainWindow.show();
    mainWindow.focus();
  };

  // Fallback reveal if an external stylesheet/font takes too long when launching offline
  const showFallbackTimer = setTimeout(revealWindow, 3000);
  mainWindow.once('ready-to-show', revealWindow);
  mainWindow.on('closed', () => {
    clearTimeout(showFallbackTimer);
    mainWindow = null;
    rendererAuthReady = false;
  });

  // Use clean Chrome UA so Google OAuth never blocks Electron popup
  mainWindow.webContents.setUserAgent(toCleanUserAgent(mainWindow.webContents.getUserAgent()));
  Menu.setApplicationMenu(null);

  mainWindow.webContents.on('did-start-loading', () => {
    rendererAuthReady = false;
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isDeepLinkUrl(url)) {
      handleDeepLinkUrl(url);
      return { action: 'deny' };
    }

    if (isAuthPopupUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          title: 'Sign in with Google — BTEC NOTEBOOK',
          icon: iconPath,
          backgroundColor: getWindowBgColor(),
          autoHideMenuBar: true,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            webSecurity: true,
            allowRunningInsecureContent: false,
          },
        },
      };
    }

    if (isInAppViewerUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 1100,
          height: 780,
          title: 'PDF Viewer — BTEC NOTEBOOK',
          icon: iconPath,
          backgroundColor: getWindowBgColor(),
          autoHideMenuBar: true,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            webSecurity: true,
            allowRunningInsecureContent: false,
            plugins: true,
          },
        },
      };
    }

    void safeOpenExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('did-create-window', (childWin) => {
    attachChildWindowGuards(childWin, iconPath);
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (isDeepLinkUrl(url)) {
      event.preventDefault();
      handleDeepLinkUrl(url);
      return;
    }
    // Only keep exact loopback server origin inside mainWindow so preload IPC is never exposed externally
    let sameOrigin = false;
    try {
      sameOrigin = new URL(url).origin === baseOrigin;
    } catch {
      sameOrigin = false;
    }
    if (!sameOrigin) {
      event.preventDefault();
      void safeOpenExternal(url);
    }
  });

  try {
    await mainWindow.loadURL(baseUrl);
  } catch (err) {
    console.error('loadURL warning:', err);
    revealWindow();
  }

  void checkForDesktopUpdate();
  void cleanupStaleTempFiles();
}

nativeTheme.on('updated', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setBackgroundColor(getWindowBgColor());
  }
});

// Defense-in-depth: never allow <webview> tags in any renderer
app.on('web-contents-created', (_event, contents) => {
  contents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });
});

function compareVersions(a, b) {
  const pa = String(a || '0.0.0')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function withCacheBuster(rawUrl) {
  const u = new URL(rawUrl);
  u.searchParams.set('_cb', String(Date.now()));
  return u.toString();
}

function fetchJson(rawUrl, depth = 0) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let wallTimer = null;

    const doneResolve = (val) => {
      if (!settled) {
        settled = true;
        if (wallTimer) clearTimeout(wallTimer);
        resolve(val);
      }
    };
    const doneReject = (err) => {
      if (!settled) {
        settled = true;
        if (wallTimer) clearTimeout(wallTimer);
        reject(err);
      }
    };

    if (depth > 5) {
      doneReject(new Error('Too many redirects'));
      return;
    }

    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      doneReject(new Error('Invalid JSON feed URL'));
      return;
    }
    if (parsed.protocol !== 'https:') {
      doneReject(new Error(`Insecure feed protocol: ${parsed.protocol}`));
      return;
    }

    const req = https.get(
      parsed,
      {
        headers: {
          Accept: 'application/json',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
          'User-Agent': 'btec-notebook-desktop',
        },
        timeout: 8000,
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          try {
            const next = new URL(res.headers.location, parsed).toString();
            fetchJson(next, depth + 1).then(doneResolve, doneReject);
          } catch (e) {
            doneReject(e);
          }
          return;
        }
        if (status < 200 || status >= 300) {
          res.resume();
          doneReject(new Error(`HTTP ${status}`));
          return;
        }

        const chunks = [];
        let total = 0;
        const MAX_JSON_BYTES = 256 * 1024; // 256 KB safety cap
        res.on('data', (chunk) => {
          if (settled) return;
          total += chunk.length;
          if (total > MAX_JSON_BYTES) {
            res.destroy();
            req.destroy();
            doneReject(new Error('Version feed response too large'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('aborted', () => doneReject(new Error('Version feed connection aborted')));
        res.on('error', doneReject);
        res.on('end', () => {
          if (settled) return;
          try {
            const text = Buffer.concat(chunks).toString('utf8');
            doneResolve(JSON.parse(text));
          } catch (e) {
            doneReject(e);
          }
        });
      }
    );

    wallTimer = setTimeout(() => {
      req.destroy(new Error('Version feed wall-clock timeout'));
      doneReject(new Error('Version feed wall-clock timeout'));
    }, 10000);

    req.on('error', doneReject);
    req.on('timeout', () => {
      req.destroy(new Error('Version feed socket timeout'));
      doneReject(new Error('Version feed socket timeout'));
    });
  });
}

function isTrustedDesktopDownloadUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) return false;
  return (
    rawUrl.startsWith('https://github.com/Tarikul-Islam-Sohag/btec-notebook/') ||
    rawUrl.startsWith('https://btec-notebook-844426524507.asia-east1.run.app/download/') ||
    rawUrl.startsWith('https://btec-notebook.vercel.app/download/')
  );
}

async function checkForDesktopUpdate() {
  let best = null;
  let bestVer = app.getVersion();

  for (const feedUrl of VERSION_FEED_URLS) {
    try {
      const candidate = await fetchJson(withCacheBuster(feedUrl));
      const v = String(candidate?.desktopVersion || candidate?.versionName || '').trim();
      if (v && compareVersions(v, bestVer) > 0) {
        best = candidate;
        bestVer = v;
      }
    } catch {
      // try next fallback feed
    }
  }

  if (!best || !mainWindow || mainWindow.isDestroyed()) return;

  const currentVer = app.getVersion();
  const remoteVer = bestVer;
  const rawUrl = typeof best.desktopUrl === 'string' ? best.desktopUrl.trim() : '';
  const downloadUrl = isTrustedDesktopDownloadUrl(rawUrl) ? rawUrl : DEFAULT_DESKTOP_INSTALLER_URL;

  const payload = {
    currentVersion: currentVer,
    latestVersion: remoteVer,
    changelog: String(
      best.desktopChangelog || best.changelog || 'Bug fixes and performance improvements.'
    ),
    downloadUrl,
  };

  // Delivered via preload subscriber buffer so early updates are never missed before React mounts
  if (mainWindow.webContents.isLoading()) {
    mainWindow.webContents.once('did-finish-load', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('desktop-update-available', payload);
      }
    });
  } else {
    mainWindow.webContents.send('desktop-update-available', payload);
  }
}

function handleDeepLinkUrl(rawUrl) {
  if (!isDeepLinkUrl(rawUrl)) return;
  try {
    const parsed = new URL(rawUrl.trim());
    const cleanPath = parsed.pathname.replace(/\/+$/, '').toLowerCase();
    if (parsed.hostname.toLowerCase() !== 'auth' && cleanPath !== '/auth') return;

    const idToken = (parsed.searchParams.get('id_token') || '').trim();
    const accessToken = (parsed.searchParams.get('access_token') || '').trim();
    if (!idToken && !accessToken) return;
    if (idToken.length > 16384 || accessToken.length > 16384) return;

    const payload = { idToken, accessToken };
    focusMainWindow();

    if (mainWindow && !mainWindow.isDestroyed() && rendererAuthReady && !mainWindow.webContents.isLoading()) {
      pendingAuthPayload = null;
      mainWindow.webContents.send('desktop-auth-token', payload);
    } else {
      // Hold until React mounts and invokes consumePendingAuth() so cold-start tokens are never dropped
      pendingAuthPayload = payload;
    }
  } catch {
    // ignore malformed deep links
  }
}

// Register btec-notebook:// URL scheme so the browser bounces back into the app after Google Sign-In
if (process.defaultApp && process.argv.length >= 2) {
  app.setAsDefaultProtocolClient(PROTOCOL_SCHEME, process.execPath, [path.resolve(process.argv[1])]);
} else {
  app.setAsDefaultProtocolClient(PROTOCOL_SCHEME);
}

ipcMain.handle('desktop-open-login', async (event) => {
  if (!isTrustedIpcSender(event)) return false;
  return safeOpenExternal(DESKTOP_AUTH_URL);
});

ipcMain.handle('desktop-consume-pending-auth', (event) => {
  if (!isTrustedIpcSender(event)) return null;
  rendererAuthReady = true;
  const payload = pendingAuthPayload;
  pendingAuthPayload = null;
  return payload;
});

ipcMain.handle('desktop-open-external', async (event, url) => {
  if (!isTrustedIpcSender(event)) return false;
  return safeOpenExternal(url);
});

function cachePdfPageCount(key, count) {
  if (!key || !Number.isFinite(count) || count <= 0) return;
  if (pdfPageCountCache.size >= MAX_PAGE_COUNT_CACHE && !pdfPageCountCache.has(key)) {
    const oldestKey = pdfPageCountCache.keys().next().value;
    if (oldestKey !== undefined) pdfPageCountCache.delete(oldestKey);
  }
  pdfPageCountCache.set(key, count);
}

function fetchRangeBytes(targetUrl, rangeHeader, maxBytes = 131072, depth = 0) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const doneResolve = (val) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };
    const doneReject = (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    };

    if (depth > 6) {
      doneReject(new Error('Too many redirects'));
      return;
    }
    let parsed;
    try {
      parsed = new URL(targetUrl);
    } catch {
      doneReject(new Error('Invalid URL'));
      return;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      doneReject(new Error(`Unsupported protocol: ${parsed.protocol}`));
      return;
    }

    const transport = parsed.protocol === 'http:' ? http : https;
    const req = transport.get(
      parsed,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0',
          Range: rangeHeader,
        },
        timeout: 12000,
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          try {
            const nextUrl = new URL(res.headers.location, parsed).toString();
            fetchRangeBytes(nextUrl, rangeHeader, maxBytes, depth + 1).then(doneResolve, doneReject);
          } catch (e) {
            doneReject(e);
          }
          return;
        }
        if (status !== 206 && status !== 200) {
          res.resume();
          doneReject(new Error(`HTTP ${status}`));
          return;
        }
        const ct = String(res.headers['content-type'] || '').toLowerCase();
        if (ct.includes('text/html')) {
          res.resume();
          doneReject(new Error('HTML response'));
          return;
        }
        const chunks = [];
        let total = 0;
        res.on('data', (c) => {
          if (settled) return;
          if (total < maxBytes) {
            const slice = c.subarray(0, maxBytes - total);
            chunks.push(slice);
            total += slice.length;
          }
          if (total >= maxBytes) {
            // Settle before destroying stream so Node 22 premature-close error does not reject valid head bytes
            doneResolve({ status, buf: Buffer.concat(chunks) });
            res.destroy();
            req.destroy();
          }
        });
        res.on('end', () => doneResolve({ status, buf: Buffer.concat(chunks) }));
        res.on('close', () => doneResolve({ status, buf: Buffer.concat(chunks) }));
        res.on('error', doneReject);
      }
    );
    req.on('error', doneReject);
    req.on('timeout', () => {
      req.destroy(new Error('timeout'));
      doneReject(new Error('timeout'));
    });
  });
}

function parsePagesFromChunk(buf) {
  const latin = buf.toString('latin1');
  const lin = latin.match(/<<[^>]*?\/Linearized\b[^>]*?\/N\s+(\d+)/s);
  if (lin) {
    const n = parseInt(lin[1], 10);
    if (n >= 1 && n <= 9999) return { count: n, exactRoot: true };
  }
  let maxRoot = 0;
  let maxAny = 0;
  const re = /<<(?:(?!<<|>>).){0,2500}>>/gs;
  let m;
  while ((m = re.exec(latin)) !== null) {
    const d = m[0];
    if (!/\/Type\s*\/Pages\b/.test(d)) continue;
    const cm = d.match(/\/Count\s+(\d+)/);
    if (!cm) continue;
    const n = parseInt(cm[1], 10);
    if (n < 1 || n > 9999) continue;
    if (n > maxAny) maxAny = n;
    if (!/\/Parent\b/.test(d) && n > maxRoot) maxRoot = n;
  }
  if (maxRoot > 0) return { count: maxRoot, exactRoot: true };
  if (maxAny > 0) return { count: maxAny, exactRoot: false };
  return { count: null, exactRoot: false };
}

function extractDriveIdFromUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  const driveMatch =
    rawUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/) ||
    rawUrl.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/) ||
    rawUrl.match(/drive\.usercontent\.google\.com\/download\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/) ||
    rawUrl.match(/\/proxy-drive-pdf\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/);
  return driveMatch ? driveMatch[1] : '';
}

ipcMain.handle('desktop-get-pdf-page-count', async (event, payload) => {
  if (!isTrustedIpcSender(event)) return { ok: false, error: 'Unauthorized IPC sender' };
  try {
    const rawUrl = typeof payload?.url === 'string' ? payload.url.trim() : '';
    const driveId = extractDriveIdFromUrl(rawUrl);
    const cacheKey = driveId || rawUrl;
    if (pdfPageCountCache.has(cacheKey)) {
      return { ok: true, pageCount: pdfPageCountCache.get(cacheKey) };
    }
    const targetUrl = driveId
      ? `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveId)}&export=download&confirm=t`
      : rawUrl;
    if (!/^https?:\/\//i.test(targetUrl)) {
      return { ok: false, error: 'Unsupported URL scheme' };
    }
    // Lightweight 64 KB head Range probe (never downloads 80 MB PDFs just for a card badge)
    const head = await fetchRangeBytes(targetUrl, 'bytes=0-65535', 131072);
    if (!head.buf.subarray(0, 1024).toString('latin1').includes('%PDF-')) {
      return { ok: false, error: 'Not a PDF document' };
    }
    const hRes = parsePagesFromChunk(head.buf);
    if (hRes.count && (hRes.exactRoot || head.status === 200)) {
      cachePdfPageCount(cacheKey, hRes.count);
      return { ok: true, pageCount: hRes.count };
    }
    if (head.status === 206) {
      const tail = await fetchRangeBytes(targetUrl, 'bytes=-131072', 131072).catch(() => null);
      if (tail) {
        const tRes = parsePagesFromChunk(tail.buf);
        const best = Math.max(hRes.count || 0, tRes.count || 0);
        if (best > 0) {
          cachePdfPageCount(cacheKey, best);
          return { ok: true, pageCount: best };
        }
      }
    }
    if (hRes.count) {
      cachePdfPageCount(cacheKey, hRes.count);
      return { ok: true, pageCount: hRes.count };
    }
    return { ok: false, error: 'Could not detect page count' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Page count failed' };
  }
});

ipcMain.handle('desktop-fetch-pdf-bytes', async (event, payload) => {
  if (!isTrustedIpcSender(event)) return { ok: false, error: 'Unauthorized IPC sender' };
  try {
    const rawUrl = typeof payload?.url === 'string' ? payload.url.trim() : '';
    const driveId = extractDriveIdFromUrl(rawUrl);
    const targetUrl = driveId
      ? `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveId)}&export=download&confirm=t`
      : rawUrl;
    if (!/^https?:\/\//i.test(targetUrl)) {
      return { ok: false, error: 'Unsupported URL scheme' };
    }
    const buf = await fetchPdfBuffer(targetUrl, driveId);
    // Copy into standalone ArrayBuffer so Electron IPC transfers cleanly as Uint8Array
    return {
      ok: true,
      bytes: new Uint8Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)),
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'PDF fetch failed' };
  }
});

ipcMain.handle('desktop-download-file', async (event, payload) => {
  if (!isTrustedIpcSender(event)) return { ok: false, error: 'Unauthorized IPC sender' };
  try {
    const rawUrl = typeof payload?.url === 'string' ? payload.url.trim() : '';
    const isLocalPath = rawUrl.startsWith('/download/');
    if (!isLocalPath && !/^https?:\/\//i.test(rawUrl)) {
      return { ok: false, error: 'Unsupported download URL' };
    }
    const fileNameRaw = typeof payload?.fileName === 'string' ? payload.fileName : 'document.pdf';
    const safeName = fileNameRaw.replace(/[<>:"/\\|?*\x00-\x1F]+/g, '_').trim() || 'document.pdf';
    const finalName = safeName.toLowerCase().endsWith('.pdf') ? safeName : `${safeName}.pdf`;

    const downloadsDir = app.getPath('downloads');
    const saveOpts = {
      title: 'Save PDF for Offline Reading',
      defaultPath: path.join(downloadsDir, finalName),
      filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
    };
    const saveRes =
      mainWindow && !mainWindow.isDestroyed()
        ? await dialog.showSaveDialog(mainWindow, saveOpts)
        : await dialog.showSaveDialog(saveOpts);
    if (saveRes.canceled || !saveRes.filePath) {
      return { ok: false, canceled: true };
    }

    const destPath = saveRes.filePath;
    if (isLocalPath) {
      const resolvedDist = path.resolve(DIST_DIR);
      const localSrc = path.resolve(resolvedDist, '.' + rawUrl);
      if (
        (localSrc !== resolvedDist && !localSrc.startsWith(resolvedDist + path.sep)) ||
        !fs.existsSync(localSrc)
      ) {
        return { ok: false, error: 'Local syllabus file not found' };
      }
      // Read via ASAR-aware fs.promises.readFile + atomic write so saving from app.asar never hits uv_fs_copyfile issues
      const localBuf = await fs.promises.readFile(localSrc);
      await writeFileAtomic(destPath, localBuf);
      return { ok: true, filePath: destPath, fileName: path.basename(destPath) };
    }

    const driveId = extractDriveIdFromUrl(rawUrl);
    const downloadUrl = driveId
      ? `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveId)}&export=download&confirm=t`
      : rawUrl;

    const buf = await fetchPdfBuffer(downloadUrl, driveId);
    await writeFileAtomic(destPath, buf);
    return { ok: true, filePath: destPath, fileName: path.basename(destPath) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Download failed' };
  }
});

app.on('second-instance', (_event, argv) => {
  const deepLink = findDeepLinkArg(argv);
  if (deepLink) {
    handleDeepLinkUrl(deepLink);
  }
  focusMainWindow();
});

app.on('open-url', (event, url) => {
  event.preventDefault();
  handleDeepLinkUrl(url);
  focusMainWindow();
});

// Capture cold-start deep link on Windows before window finishes creating
const startupDeepLink = findDeepLinkArg(process.argv);
if (startupDeepLink) {
  handleDeepLinkUrl(startupDeepLink);
}

app.whenReady().then(async () => {
  try {
    await createWindow();
  } catch (err) {
    console.error('Failed to create main window:', err);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    } else {
      focusMainWindow();
    }
  });
});

app.on('will-quit', () => {
  cleanupActiveTempFilesSync();
});

app.on('window-all-closed', () => {
  if (server) {
    server.close();
    server = null;
    serverOrigin = null;
    serverLoopbackAltOrigin = null;
  }
  if (process.platform !== 'darwin') app.quit();
});
