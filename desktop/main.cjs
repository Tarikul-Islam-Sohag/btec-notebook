const { app, BrowserWindow, shell, Menu, dialog, ipcMain } = require('electron');
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const VERSION_FEED_URL =
  'https://raw.githubusercontent.com/Tarikul-Islam-Sohag/btec-notebook/main/public/download/version.json';
const RELEASES_PAGE_URL =
  'https://github.com/Tarikul-Islam-Sohag/btec-notebook/releases/latest';
const DESKTOP_AUTH_URL = 'https://btec-notebook.vercel.app/?desktop_auth=1';
const PROTOCOL_SCHEME = 'btec-notebook';

const DIST_DIR = path.join(__dirname, 'app-dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
  '.apk': 'application/vnd.android.package-archive',
};

let server = null;
let mainWindow = null;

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
  // Prefer Google Drive virus-scan warning form (<form id="download-form" action="...">)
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
    const doneResolve = (val) => { if (!settled) { settled = true; resolve(val); } };
    const doneReject = (err) => { if (!settled) { settled = true; reject(err); } };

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
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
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
      if (!res.headersSent) {
        res.writeHead(200, {
          'Content-Type': 'application/pdf',
          'Content-Length': buf.length,
          'Access-Control-Allow-Origin': '*',
          'Accept-Ranges': 'none',
          'Cache-Control': 'private, max-age=600',
        });
        res.end(buf);
      }
    })
    .catch((err) => {
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'PDF fetch failed' }));
      }
    });
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      const urlPath = reqUrl.pathname;
      if (urlPath === '/healthz') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (urlPath === '/proxy-drive-pdf') {
        const driveId = reqUrl.searchParams.get('id') || '';
        if (!/^[a-zA-Z0-9_-]{10,80}$/.test(driveId)) {
          res.writeHead(400, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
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
      const resolvedDist = path.resolve(DIST_DIR);
      const filePathInitial = path.resolve(resolvedDist, '.' + (decodedPath.startsWith('/') ? decodedPath : '/' + decodedPath));
      let filePath = filePathInitial;

      if (filePath !== resolvedDist && !filePath.startsWith(resolvedDist + path.sep)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const headers = { 'Content-Type': contentType };
      if (ext === '.pdf') {
        headers['Content-Disposition'] = `inline; filename="${path.basename(filePath)}"`;
      }

      fs.readFile(filePath, (err, data) => {
        if (err) {
          res.writeHead(500);
          res.end('Internal Server Error');
          return;
        }
        res.writeHead(200, headers);
        res.end(data);
      });
    });

    srv.on('error', reject);
    // Bind to 'localhost' on loopback so Firebase Auth recognizes localhost origin without redirecting away
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      server = srv;
      resolve(`http://localhost:${addr.port}`);
    });
  });
}

function isLocalOrigin(url) {
  return url.startsWith('http://localhost:') || url.startsWith('http://127.0.0.1:');
}

function isAuthPopupUrl(url) {
  if (isLocalOrigin(url)) return true;
  try {
    const u = new URL(url);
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

function isInAppViewerUrl(url) {
  if (isLocalOrigin(url)) return true;
  try {
    const u = new URL(url);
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
  return ua.replace(/\s*Electron\/[^\s]+/i, '').replace(/\s*btec-notebook-desktop\/[^\s]+/i, '');
}

async function createWindow() {
  const baseUrl = await startStaticServer();
  const iconPath = path.join(__dirname, 'build', 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 620,
    title: 'BTEC NOTEBOOK',
    icon: iconPath,
    backgroundColor: '#F1F5F9',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      plugins: true,
    },
  });

  // Use clean Chrome UA so Google OAuth never blocks Electron popup
  mainWindow.webContents.setUserAgent(toCleanUserAgent(mainWindow.webContents.getUserAgent()));
  Menu.setApplicationMenu(null);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAuthPopupUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          title: 'Sign in with Google — BTEC NOTEBOOK',
          icon: iconPath,
          autoHideMenuBar: true,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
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
          autoHideMenuBar: true,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            plugins: true,
          },
        },
      };
    }

    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  // Ensure popup windows also use clean Chrome UA
  mainWindow.webContents.on('did-create-window', (childWin) => {
    childWin.webContents.setUserAgent(toCleanUserAgent(childWin.webContents.getUserAgent()));
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    // Only keep loopback origin inside mainWindow so preload IPC is never exposed to external pages
    let sameOrigin = false;
    try {
      sameOrigin = new URL(url).origin === new URL(baseUrl).origin;
    } catch {
      sameOrigin = false;
    }
    if (!sameOrigin) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    }
  });

  await mainWindow.loadURL(baseUrl);
  checkForDesktopUpdate();
}

function compareVersions(a, b) {
  const pa = String(a || '0.0.0').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function fetchJson(url, depth = 0) {
  return new Promise((resolve, reject) => {
    if (depth > 5) { reject(new Error('Too many redirects')); return; }
    const req = https.get(
      url,
      { headers: { 'Cache-Control': 'no-cache', 'User-Agent': 'btec-notebook-desktop' }, timeout: 8000 },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          try {
            const next = new URL(res.headers.location, url).toString();
            fetchJson(next, depth + 1).then(resolve, reject);
          } catch (e) {
            reject(e);
          }
          return;
        }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        let body = '';
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('timeout')));
  });
}

async function checkForDesktopUpdate() {
  const feeds = [
    VERSION_FEED_URL,
    'https://btec-notebook.vercel.app/download/version.json',
  ];
  let best = null;
  let bestVer = app.getVersion();
  for (const url of feeds) {
    try {
      const candidate = await fetchJson(url);
      const v = String(candidate?.desktopVersion || candidate?.versionName || '');
      if (v && compareVersions(v, bestVer) > 0) {
        best = candidate;
        bestVer = v;
      }
    } catch {
      // try next feed
    }
  }
  if (!best || !mainWindow || mainWindow.isDestroyed()) return;

  const currentVer = app.getVersion();
  const remoteVer = bestVer;
  const rawUrl = typeof best.desktopUrl === 'string' ? best.desktopUrl : '';
  const downloadUrl =
    rawUrl.startsWith('https://btec-notebook.vercel.app/download/') ||
    rawUrl.startsWith('https://github.com/Tarikul-Islam-Sohag/btec-notebook/')
      ? rawUrl
      : 'https://github.com/Tarikul-Islam-Sohag/btec-notebook/releases/download/windows-latest/BTEC-NOTEBOOK-Setup.exe';

  const payload = {
    currentVersion: currentVer,
    latestVersion: remoteVer,
    changelog: String(best.desktopChangelog || best.changelog || 'Bug fixes and performance improvements.'),
    downloadUrl,
  };

  // Send to in-app React Update Popup Modal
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

let pendingAuthPayload = null;

function handleDeepLinkUrl(rawUrl) {
  if (!rawUrl || !rawUrl.startsWith(`${PROTOCOL_SCHEME}://`)) return;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname !== 'auth' && parsed.pathname !== '/auth') return;
    const idToken = parsed.searchParams.get('id_token') || '';
    const accessToken = parsed.searchParams.get('access_token') || '';
    if (!idToken && !accessToken) return;

    const payload = { idToken, accessToken };
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
      if (mainWindow.webContents.isLoading()) {
        pendingAuthPayload = payload;
        mainWindow.webContents.once('did-finish-load', () => {
          if (mainWindow && !mainWindow.isDestroyed() && pendingAuthPayload) {
            mainWindow.webContents.send('desktop-auth-token', pendingAuthPayload);
          }
        });
      } else {
        pendingAuthPayload = payload;
        mainWindow.webContents.send('desktop-auth-token', payload);
      }
    } else {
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

ipcMain.handle('desktop-open-login', async () => {
  await shell.openExternal(DESKTOP_AUTH_URL);
  return true;
});

ipcMain.handle('desktop-consume-pending-auth', () => {
  const payload = pendingAuthPayload;
  pendingAuthPayload = null;
  return payload;
});

ipcMain.handle('desktop-open-external', async (_event, url) => {
  if (typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://'))) {
    await shell.openExternal(url);
    return true;
  }
  return false;
});

const pdfPageCountCache = new Map();

function countPdfPagesFast(buf) {
  const latin = buf.toString('latin1');
  // Fast path: match leaf /Type /Page objects (not /Type /Pages)
  const pageMatches = latin.match(/\/Type\s*\/Page\b(?!s)/g);
  if (pageMatches && pageMatches.length > 0) {
    return pageMatches.length;
  }
  // Fallback: take highest /Count N inside PDF page tree
  let maxCount = 0;
  const countRe = /\/Count\s+(\d+)/g;
  let m;
  while ((m = countRe.exec(latin)) !== null) {
    const n = parseInt(m[1], 10);
    if (Number.isFinite(n) && n > maxCount && n < 10000) {
      maxCount = n;
    }
  }
  return maxCount > 0 ? maxCount : null;
}

function fetchRangeBytes(targetUrl, rangeHeader, maxBytes = 131072, depth = 0) {
  return new Promise((resolve, reject) => {
    if (depth > 6) { reject(new Error('Too many redirects')); return; }
    let parsed;
    try { parsed = new URL(targetUrl); } catch { reject(new Error('Invalid URL')); return; }
    const transport = parsed.protocol === 'http:' ? http : https;
    const req = transport.get(parsed, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0',
        Range: rangeHeader,
      },
      timeout: 12000,
    }, (res) => {
      const status = res.statusCode || 0;
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume();
        try {
          fetchRangeBytes(new URL(res.headers.location, parsed).toString(), rangeHeader, maxBytes, depth + 1)
            .then(resolve, reject);
        } catch (e) { reject(e); }
        return;
      }
      if (status !== 206 && status !== 200) {
        res.resume();
        reject(new Error(`HTTP ${status}`));
        return;
      }
      const ct = String(res.headers['content-type'] || '').toLowerCase();
      if (ct.includes('text/html')) {
        res.resume();
        reject(new Error('HTML response'));
        return;
      }
      const chunks = [];
      let total = 0;
      res.on('data', (c) => {
        if (total < maxBytes) {
          chunks.push(c.subarray(0, maxBytes - total));
          total += c.length;
        }
        if (total >= maxBytes) {
          res.destroy();
        }
      });
      res.on('end', () => resolve({ status, buf: Buffer.concat(chunks) }));
      res.on('close', () => resolve({ status, buf: Buffer.concat(chunks) }));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('timeout')));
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

ipcMain.handle('desktop-get-pdf-page-count', async (_event, payload) => {
  try {
    const rawUrl = typeof payload?.url === 'string' ? payload.url : '';
    const driveMatch =
      rawUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/) ||
      rawUrl.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/) ||
      rawUrl.match(/drive\.usercontent\.google\.com\/download\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/) ||
      rawUrl.match(/\/proxy-drive-pdf\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/);
    const driveId = driveMatch ? driveMatch[1] : '';
    const cacheKey = driveId || rawUrl;
    if (pdfPageCountCache.has(cacheKey)) {
      return { ok: true, pageCount: pdfPageCountCache.get(cacheKey) };
    }
    const targetUrl = driveId
      ? `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveId)}&export=download&confirm=t`
      : rawUrl;
    if (!targetUrl.startsWith('https://') && !targetUrl.startsWith('http://')) {
      return { ok: false, error: 'Unsupported URL scheme' };
    }
    // Lightweight 64 KB head Range probe (never downloads 80 MB PDFs just for a card badge!)
    const head = await fetchRangeBytes(targetUrl, 'bytes=0-65535', 131072);
    if (!head.buf.subarray(0, 1024).toString('latin1').includes('%PDF-')) {
      return { ok: false, error: 'Not a PDF document' };
    }
    const hRes = parsePagesFromChunk(head.buf);
    if (hRes.count && (hRes.exactRoot || head.status === 200)) {
      pdfPageCountCache.set(cacheKey, hRes.count);
      return { ok: true, pageCount: hRes.count };
    }
    if (head.status === 206) {
      const tail = await fetchRangeBytes(targetUrl, 'bytes=-131072', 131072).catch(() => null);
      if (tail) {
        const tRes = parsePagesFromChunk(tail.buf);
        const best = Math.max(hRes.count || 0, tRes.count || 0);
        if (best > 0) {
          pdfPageCountCache.set(cacheKey, best);
          return { ok: true, pageCount: best };
        }
      }
    }
    if (hRes.count) {
      pdfPageCountCache.set(cacheKey, hRes.count);
      return { ok: true, pageCount: hRes.count };
    }
    return { ok: false, error: 'Could not detect page count' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Page count failed' };
  }
});

ipcMain.handle('desktop-fetch-pdf-bytes', async (_event, payload) => {
  try {
    const rawUrl = typeof payload?.url === 'string' ? payload.url : '';
    const driveMatch =
      rawUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/) ||
      rawUrl.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/) ||
      rawUrl.match(/drive\.usercontent\.google\.com\/download\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/) ||
      rawUrl.match(/\/proxy-drive-pdf\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/);
    const driveId = driveMatch ? driveMatch[1] : '';
    const targetUrl = driveId
      ? `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveId)}&export=download&confirm=t`
      : rawUrl;
    if (!targetUrl.startsWith('https://') && !targetUrl.startsWith('http://')) {
      return { ok: false, error: 'Unsupported URL scheme' };
    }
    const buf = await fetchPdfBuffer(targetUrl, driveId);
    // Copy into standalone ArrayBuffer so Electron IPC transfers cleanly as Uint8Array
    return { ok: true, bytes: new Uint8Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'PDF fetch failed' };
  }
});

ipcMain.handle('desktop-download-file', async (_event, payload) => {
  try {
    const rawUrl = typeof payload?.url === 'string' ? payload.url.trim() : '';
    const isLocalPath = rawUrl.startsWith('/download/');
    if (!isLocalPath && !rawUrl.startsWith('https://') && !rawUrl.startsWith('http://')) {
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
      await fs.promises.copyFile(localSrc, destPath);
      return { ok: true, filePath: destPath, fileName: path.basename(destPath) };
    }

    const driveMatch =
      rawUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/) ||
      rawUrl.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/) ||
      rawUrl.match(/drive\.usercontent\.google\.com\/download\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/) ||
      rawUrl.match(/\/proxy-drive-pdf\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/);
    const driveId = driveMatch ? driveMatch[1] : '';
    const downloadUrl = driveId
      ? `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveId)}&export=download&confirm=t`
      : rawUrl;

    const buf = await fetchPdfBuffer(downloadUrl, driveId);
    await fs.promises.writeFile(destPath, buf);
    return { ok: true, filePath: destPath, fileName: path.basename(destPath) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Download failed' };
  }
});

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    const deepLink = argv.find((arg) => typeof arg === 'string' && arg.startsWith(`${PROTOCOL_SCHEME}://`));
    if (deepLink) {
      handleDeepLinkUrl(deepLink);
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.on('open-url', (event, url) => {
    event.preventDefault();
    handleDeepLinkUrl(url);
  });

  // Handle cold-start deep link on Windows
  const startupDeepLink = process.argv.find(
    (arg) => typeof arg === 'string' && arg.startsWith(`${PROTOCOL_SCHEME}://`)
  );
  if (startupDeepLink) {
    handleDeepLinkUrl(startupDeepLink);
  }

  app.whenReady().then(async () => {
    try {
      await createWindow();
      if (mainWindow && !mainWindow.isDestroyed() && pendingAuthPayload) {
        const payload = pendingAuthPayload;
        pendingAuthPayload = null;
        if (mainWindow.webContents.isLoading()) {
          mainWindow.webContents.once('did-finish-load', () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('desktop-auth-token', payload);
            }
          });
        } else {
          mainWindow.webContents.send('desktop-auth-token', payload);
        }
      }
    } catch (err) {
      console.error('Failed to create main window:', err);
    }
  });
}

app.on('window-all-closed', () => {
  if (server) {
    server.close();
    server = null;
  }
  if (process.platform !== 'darwin') app.quit();
});
