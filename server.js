const path = require('path');
const express = require('express');
const { BASE_URL, DEFAULT_URL, PORT } = require('./src/config');
const {
  checkContrast,
  getDefaultLogoDataUri,
  renderQrJpg,
  renderQrPdf,
  renderQrPng,
  renderQrSvg,
} = require('./src/qrEngine');
const db = require('./src/db');

const app = express();

// Security & parsing middleware
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});
app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

app.get('/api/config', (_req, res) => {
  res.json({
    defaultUrl: DEFAULT_URL,
    baseUrl: BASE_URL,
    hasDefaultLogo: Boolean(getDefaultLogoDataUri()),
  });
});

// Unified QR generation endpoint (POST for rich options/logos, GET for quick links)
async function handleQrRequest(req, res) {
  const src = req.method === 'POST' ? req.body : req.query;
  const text = (src.text || DEFAULT_URL || '').toString();
  const format = (src.format || 'svg').toString().toLowerCase();
  const download = src.download === '1' || src.download === true;

  if (!text.trim()) {
    return res.status(400).json({ error: 'QR text/URL is required.' });
  }

  const options = {
    errorCorrectionLevel: src.errorCorrectionLevel || 'H',
    margin: src.margin !== undefined ? Number(src.margin) : 2,
    dotStyle: src.dotStyle || 'square',
    eyeStyle: src.eyeStyle || 'square',
    fgColor: src.fgColor || '#0f172a',
    fgColor2: src.fgColor2 || '#2563eb',
    useGradient: src.useGradient === true || src.useGradient === 'true',
    gradientAngle: Number(src.gradientAngle) || 45,
    eyeColor: src.eyeColor || '',
    bgColor: src.bgColor || '#ffffff',
    logoDataUri: src.logoDataUri || '',
    logoPosition: src.logoPosition || 'center',
    logoSizeRatio: Number(src.logoSizeRatio) || 0.22,
    frameStyle: src.frameStyle || 'none',
    frameText: src.frameText || 'SCAN ME',
    frameColor: src.frameColor || '#0f172a',
    size: Number(src.size) || 1024,
    title: src.title || '',
  };

  try {
    if (format === 'json') {
      const svg = await renderQrSvg(text, options);
      const contrast = checkContrast(options.fgColor, options.bgColor);
      return res.json({ svg, contrast });
    }

    if (format === 'png') {
      const buf = await renderQrPng(text, options);
      res.setHeader('Content-Type', 'image/png');
      if (download) res.setHeader('Content-Disposition', 'attachment; filename="qr-code.png"');
      return res.send(buf);
    }

    if (format === 'jpg' || format === 'jpeg') {
      const buf = await renderQrJpg(text, options);
      res.setHeader('Content-Type', 'image/jpeg');
      if (download) res.setHeader('Content-Disposition', 'attachment; filename="qr-code.jpg"');
      return res.send(buf);
    }

    if (format === 'pdf') {
      const buf = await renderQrPdf(text, options);
      res.setHeader('Content-Type', 'application/pdf');
      if (download) res.setHeader('Content-Disposition', 'attachment; filename="qr-code.pdf"');
      return res.send(buf);
    }

    const svg = await renderQrSvg(text, options);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    if (download) res.setHeader('Content-Disposition', 'attachment; filename="qr-code.svg"');
    return res.send(svg);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

app.get('/api/qr', handleQrRequest);
app.post('/api/qr', handleQrRequest);

// Legacy shortcuts kept for backward compatibility
app.get('/qr.png', (req, res) => {
  req.query.format = 'png';
  return handleQrRequest(req, res);
});
app.get('/qr.svg', (req, res) => {
  req.query.format = 'svg';
  return handleQrRequest(req, res);
});

// Dynamic QR codes CRUD
app.get('/api/dynamic', (_req, res) => {
  res.json({ codes: db.getAllCodes() });
});

app.post('/api/dynamic', (req, res) => {
  const { slug, title, targetUrl, options } = req.body || {};
  if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
    return res.status(400).json({ error: 'A valid http:// or https:// targetUrl is required.' });
  }
  try {
    const created = db.createCode({ slug, title, targetUrl, options });
    return res.status(201).json({
      code: created,
      shortUrl: `${BASE_URL}/r/${created.slug}`,
    });
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'That custom slug is already in use.' });
    }
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/dynamic/:id', (req, res) => {
  const id = Number(req.params.id);
  const { title, targetUrl, isActive, options } = req.body || {};
  if (targetUrl !== undefined && !/^https?:\/\//i.test(targetUrl)) {
    return res.status(400).json({ error: 'targetUrl must start with http:// or https://' });
  }
  const updated = db.updateCode(id, { title, targetUrl, isActive, options });
  if (!updated) return res.status(404).json({ error: 'Dynamic QR code not found.' });
  return res.json({ code: updated });
});

app.delete('/api/dynamic/:id', (req, res) => {
  const deleted = db.deleteCode(Number(req.params.id));
  if (!deleted) return res.status(404).json({ error: 'Dynamic QR code not found.' });
  return res.json({ deleted: true });
});

// Analytics endpoint
app.get('/api/analytics', (req, res) => {
  const codeId = req.query.codeId ? Number(req.query.codeId) : null;
  res.json(db.getAnalyticsSummary(codeId));
});

// Hosted Link-in-Bio pages
function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

app.post('/api/bio', (req, res) => {
  const { slug, title, subtitle, accentColor, links, options } = req.body || {};
  if (!title || !Array.isArray(links) || !links.length) {
    return res.status(400).json({ error: 'Title and at least one link are required.' });
  }
  try {
    const page = db.createBioPage({ slug, title, subtitle, accentColor, links });
    const targetUrl = `${BASE_URL}/p/${page.slug}`;
    const code = db.createCode({
      slug: `bio-${page.slug}`,
      title: `Bio: ${page.title}`,
      targetUrl,
      options,
    });
    return res.status(201).json({
      page,
      shortUrl: `${BASE_URL}/r/${code.slug}`,
      pageUrl: targetUrl,
    });
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'That bio slug is already in use.' });
    }
    return res.status(500).json({ error: err.message });
  }
});

app.get('/p/:slug', (req, res) => {
  const page = db.getBioPageBySlug(req.params.slug);
  if (!page) return res.status(404).send('Page not found.');
  const accent = /^#[0-9a-fA-F]{6}$/.test(page.accent_color) ? page.accent_color : '#2563eb';
  const linksHtml = page.links
    .filter((l) => l && l.label && /^https?:\/\//i.test(l.url || ''))
    .map(
      (l) =>
        `<a class="link-btn" href="${escapeHtml(l.url)}" target="_blank" rel="noopener">${escapeHtml(l.label)}</a>`
    )
    .join('');

  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(page.title)}</title>
  <style>
    body { margin:0; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; background:#f8fafc; color:#0f172a; display:flex; justify-content:center; padding:2.5rem 1rem; }
    .card { max-width:420px; width:100%; background:#fff; border-radius:18px; padding:2rem 1.5rem; box-shadow:0 8px 30px rgba(15,23,42,.08); text-align:center; }
    .avatar { width:64px; height:64px; border-radius:50%; background:${accent}; color:#fff; display:inline-flex; align-items:center; justify-content:center; font-weight:800; font-size:1.5rem; margin-bottom:1rem; }
    h1 { margin:0 0 .35rem; font-size:1.35rem; }
    p { margin:0 0 1.5rem; color:#64748b; font-size:.92rem; }
    .link-btn { display:block; background:${accent}; color:#fff; text-decoration:none; padding:.85rem 1rem; border-radius:10px; font-weight:600; margin-bottom:.75rem; transition:opacity .15s; }
    .link-btn:hover { opacity:.9; }
  </style>
</head>
<body>
  <main class="card">
    <div class="avatar">${escapeHtml(page.title.slice(0, 2).toUpperCase())}</div>
    <h1>${escapeHtml(page.title)}</h1>
    ${page.subtitle ? `<p>${escapeHtml(page.subtitle)}</p>` : ''}
    ${linksHtml}
  </main>
</body>
</html>`);
});

// Dynamic QR redirect & scan tracking
app.get('/r/:slug', (req, res) => {
  const code = db.getCodeBySlug(req.params.slug);
  if (!code) {
    return res.status(404).send('QR link not found.');
  }
  if (!code.is_active) {
    return res.status(410).send('This QR code has been paused by its owner.');
  }
  db.recordScan(code.id, {
    userAgent: req.headers['user-agent'],
    referer: req.headers.referer,
    ip: req.ip,
  });
  return res.redirect(302, code.target_url);
});

app.listen(PORT, () => {
  console.log(`QR Studio server running at ${BASE_URL}`);
});
