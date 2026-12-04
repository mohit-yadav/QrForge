const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const { DATA_DIR } = require('./config');

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'qr.db'));

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS dynamic_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    target_url TEXT NOT NULL,
    options_json TEXT NOT NULL DEFAULT '{}',
    is_active INTEGER NOT NULL DEFAULT 1,
    scan_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS scan_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code_id INTEGER NOT NULL,
    scanned_at TEXT NOT NULL DEFAULT (datetime('now')),
    device_type TEXT NOT NULL DEFAULT 'Desktop',
    os TEXT NOT NULL DEFAULT 'Unknown',
    browser TEXT NOT NULL DEFAULT 'Unknown',
    referer TEXT DEFAULT '',
    ip_hash TEXT DEFAULT '',
    FOREIGN KEY (code_id) REFERENCES dynamic_codes(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS bio_pages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    subtitle TEXT DEFAULT '',
    accent_color TEXT NOT NULL DEFAULT '#2563eb',
    links_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

function generateSlug(length = 7) {
  return crypto.randomBytes(Math.ceil(length * 0.75)).toString('base64url').slice(0, length);
}

function parseUserAgent(ua = '') {
  const s = String(ua);
  const device_type = /mobile|iphone|android.*mobile/i.test(s)
    ? 'Mobile'
    : /ipad|tablet|android(?!.*mobile)/i.test(s)
      ? 'Tablet'
      : 'Desktop';

  const os = /iphone|ipad|ios/i.test(s)
    ? 'iOS'
    : /android/i.test(s)
      ? 'Android'
      : /mac os/i.test(s)
        ? 'macOS'
        : /windows/i.test(s)
          ? 'Windows'
          : /linux/i.test(s)
            ? 'Linux'
            : 'Other';

  const browser = /edg/i.test(s)
    ? 'Edge'
    : /chrome|crios/i.test(s)
      ? 'Chrome'
      : /safari/i.test(s)
        ? 'Safari'
        : /firefox|fxios/i.test(s)
          ? 'Firefox'
          : /curl|bot|scanner/i.test(s)
            ? 'API/Bot'
            : 'Other';

  return { device_type, os, browser };
}

function getAllCodes() {
  return db
    .prepare('SELECT id, slug, title, target_url, options_json, is_active, scan_count, created_at, updated_at FROM dynamic_codes ORDER BY id DESC')
    .all()
    .map((row) => ({
      ...row,
      is_active: Boolean(row.is_active),
      options: JSON.parse(row.options_json || '{}'),
    }));
}

function getCodeBySlug(slug) {
  const row = db
    .prepare('SELECT id, slug, title, target_url, options_json, is_active, scan_count, created_at, updated_at FROM dynamic_codes WHERE slug = ?')
    .get(slug);
  if (!row) return null;
  return {
    ...row,
    is_active: Boolean(row.is_active),
    options: JSON.parse(row.options_json || '{}'),
  };
}

function createCode({ slug, title, targetUrl, options = {} }) {
  const cleanSlug = (slug || generateSlug()).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || generateSlug();
  const stmt = db.prepare(
    'INSERT INTO dynamic_codes (slug, title, target_url, options_json) VALUES (?, ?, ?, ?)'
  );
  const info = stmt.run(cleanSlug, title || 'Untitled QR', targetUrl, JSON.stringify(options));
  return db
    .prepare('SELECT id, slug, title, target_url, options_json, is_active, scan_count, created_at, updated_at FROM dynamic_codes WHERE id = ?')
    .get(info.lastInsertRowid);
}

function updateCode(id, { title, targetUrl, isActive, options }) {
  const existing = db.prepare('SELECT * FROM dynamic_codes WHERE id = ?').get(id);
  if (!existing) return null;

  const nextTitle = title !== undefined ? title : existing.title;
  const nextUrl = targetUrl !== undefined ? targetUrl : existing.target_url;
  const nextActive = isActive !== undefined ? (isActive ? 1 : 0) : existing.is_active;
  const nextOpts = options !== undefined ? JSON.stringify(options) : existing.options_json;

  db.prepare(
    `UPDATE dynamic_codes
     SET title = ?, target_url = ?, is_active = ?, options_json = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(nextTitle, nextUrl, nextActive, nextOpts, id);

  return db
    .prepare('SELECT id, slug, title, target_url, options_json, is_active, scan_count, created_at, updated_at FROM dynamic_codes WHERE id = ?')
    .get(id);
}

function deleteCode(id) {
  const info = db.prepare('DELETE FROM dynamic_codes WHERE id = ?').run(id);
  return info.changes > 0;
}

function recordScan(codeId, { userAgent = '', referer = '', ip = '' }) {
  const { device_type, os, browser } = parseUserAgent(userAgent);
  const ipHash = ip ? crypto.createHash('sha256').update(ip).digest('hex').slice(0, 12) : '';

  db.prepare(
    'INSERT INTO scan_events (code_id, device_type, os, browser, referer, ip_hash) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(codeId, device_type, os, browser, String(referer).slice(0, 256), ipHash);

  db.prepare('UPDATE dynamic_codes SET scan_count = scan_count + 1 WHERE id = ?').run(codeId);
}

function getAnalyticsSummary(codeId = null) {
  const totalCodes = db.prepare('SELECT COUNT(*) AS cnt FROM dynamic_codes').get().cnt;
  const totalScans = db.prepare('SELECT COALESCE(SUM(scan_count), 0) AS cnt FROM dynamic_codes').get().cnt;

  const where = codeId ? 'WHERE code_id = ?' : '';
  const params = codeId ? [Number(codeId)] : [];

  const byDevice = db
    .prepare(`SELECT device_type AS label, COUNT(*) AS count FROM scan_events ${where} GROUP BY device_type ORDER BY count DESC`)
    .all(...params);

  const byOs = db
    .prepare(`SELECT os AS label, COUNT(*) AS count FROM scan_events ${where} GROUP BY os ORDER BY count DESC`)
    .all(...params);

  const recentScans = db
    .prepare(
      `SELECT se.id, se.scanned_at, se.device_type, se.os, se.browser, dc.slug, dc.title
       FROM scan_events se
       JOIN dynamic_codes dc ON dc.id = se.code_id
       ${codeId ? 'WHERE se.code_id = ?' : ''}
       ORDER BY se.id DESC
       LIMIT 25`
    )
    .all(...params);

  return { totalCodes, totalScans, byDevice, byOs, recentScans };
}

function createBioPage({ slug, title, subtitle = '', accentColor = '#2563eb', links = [] }) {
  const cleanSlug = (slug || generateSlug()).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || generateSlug();
  db.prepare(
    'INSERT INTO bio_pages (slug, title, subtitle, accent_color, links_json) VALUES (?, ?, ?, ?, ?)'
  ).run(cleanSlug, title || 'My Links', subtitle, accentColor, JSON.stringify(links));
  return getBioPageBySlug(cleanSlug);
}

function getBioPageBySlug(slug) {
  const row = db.prepare('SELECT * FROM bio_pages WHERE slug = ?').get(slug);
  if (!row) return null;
  return { ...row, links: JSON.parse(row.links_json || '[]') };
}

module.exports = {
  getAllCodes,
  getCodeBySlug,
  createCode,
  updateCode,
  deleteCode,
  recordScan,
  getAnalyticsSummary,
  createBioPage,
  getBioPageBySlug,
};
