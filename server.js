'use strict';

// Zero-dependency local server for the AI Treasures catalog.
// Serves the static UI in ./public and exposes a tiny JSON API backed by data.json.

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 4321;
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_FILE = path.join(ROOT, 'data.json');

const ALLOWED_TYPES = ['skill', 'website', 'design', 'prompt', 'other'];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

// ---------- data store ----------

function readData() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

function writeData(items) {
  // Write to a temp file then rename so a crash never leaves a half-written file.
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(items, null, 2) + '\n');
  fs.renameSync(tmp, DATA_FILE);
}

// ---------- helpers ----------

function toList(value) {
  if (Array.isArray(value)) {
    return value.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof value === 'string') {
    return value.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

function normalizeItem(input, existing) {
  existing = existing || {};
  const now = new Date().toISOString();
  return {
    id: existing.id || crypto.randomUUID(),
    type: ALLOWED_TYPES.includes(input.type) ? input.type : (existing.type || 'other'),
    title: String(input.title != null ? input.title : existing.title || '').trim(),
    url: String(input.url != null ? input.url : existing.url || '').trim(),
    description: String(input.description != null ? input.description : existing.description || ''),
    body: String(input.body != null ? input.body : existing.body || ''),
    tags: input.tags !== undefined ? toList(input.tags) : (existing.tags || []),
    projects: input.projects !== undefined ? toList(input.projects) : (existing.projects || []),
    favorite: input.favorite !== undefined ? !!input.favorite : (existing.favorite || false),
    createdAt: existing.createdAt || now,
    updatedAt: now,
  };
}

function sendJSON(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 5e6) req.destroy(); // 5MB guard
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

// ---------- static files ----------

function serveStatic(req, res) {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';

  const filePath = path.join(PUBLIC_DIR, urlPath);
  // Prevent path traversal outside PUBLIC_DIR.
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(content);
  });
}

// ---------- API ----------

async function handleApi(req, res, urlPath) {
  const idMatch = urlPath.match(/^\/api\/items\/(.+)$/);

  // GET /api/items  -> list everything
  if (urlPath === '/api/items' && req.method === 'GET') {
    return sendJSON(res, 200, readData());
  }

  // POST /api/items -> create
  if (urlPath === '/api/items' && req.method === 'POST') {
    const input = await parseBody(req);
    if (!input.title || !String(input.title).trim()) {
      return sendJSON(res, 400, { error: 'A title is required.' });
    }
    const items = readData();
    const item = normalizeItem(input);
    items.push(item);
    writeData(items);
    return sendJSON(res, 201, item);
  }

  // PUT /api/items -> replace the whole collection (used by JSON import)
  if (urlPath === '/api/items' && req.method === 'PUT') {
    const input = await parseBody(req);
    if (!Array.isArray(input)) {
      return sendJSON(res, 400, { error: 'Expected a JSON array of items.' });
    }
    const items = input
      .filter((it) => it && typeof it === 'object' && String(it.title || '').trim())
      .map((it) => {
        const item = normalizeItem(it, { id: it.id, createdAt: it.createdAt });
        if (it.updatedAt) item.updatedAt = it.updatedAt;
        return item;
      });
    writeData(items);
    return sendJSON(res, 200, items);
  }

  // PUT /api/items/:id -> update
  if (idMatch && req.method === 'PUT') {
    const id = idMatch[1];
    const input = await parseBody(req);
    const items = readData();
    const idx = items.findIndex((it) => it.id === id);
    if (idx === -1) return sendJSON(res, 404, { error: 'Not found.' });
    items[idx] = normalizeItem(input, items[idx]);
    writeData(items);
    return sendJSON(res, 200, items[idx]);
  }

  // DELETE /api/items/:id -> remove
  if (idMatch && req.method === 'DELETE') {
    const id = idMatch[1];
    const items = readData();
    const next = items.filter((it) => it.id !== id);
    if (next.length === items.length) return sendJSON(res, 404, { error: 'Not found.' });
    writeData(next);
    return sendJSON(res, 200, { ok: true });
  }

  return sendJSON(res, 404, { error: 'Unknown endpoint.' });
}

// ---------- server ----------

const server = http.createServer((req, res) => {
  const urlPath = req.url.split('?')[0];
  if (urlPath.startsWith('/api/')) {
    handleApi(req, res, urlPath).catch((err) => {
      console.error(err);
      sendJSON(res, 400, { error: 'Bad request: ' + err.message });
    });
    return;
  }
  serveStatic(req, res);
});

server.listen(PORT, () => {
  console.log(`\n  AI Treasures running at  http://localhost:${PORT}`);
  console.log(`  Data stored in           ${DATA_FILE}\n`);
});
