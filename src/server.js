'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { PATTERNS, CATEGORIES, PLATFORMS, getPattern } = require('./patterns');
const { searchPatterns } = require('./catalog');
const { scoreById, rankPatterns } = require('./score');
const { generateDesign } = require('./design');
const { exportTokens } = require('./tokens');
const { validatePattern } = require('./validate');

const INDEX = path.join(__dirname, '..', 'public', 'index.html');

function sendJson(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(text);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1024 * 1024) reject(new Error('request body too large'));
      else chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { reject(new Error('request body must be JSON')); }
    });
    req.on('error', reject);
  });
}

// Local studio server. Binds to 127.0.0.1 only; the API mirrors the CLI.
function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    try {
      if (req.method === 'GET' && url.pathname === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(fs.readFileSync(INDEX, 'utf8'));
      }
      if (req.method === 'GET' && url.pathname === '/api/meta') {
        return sendJson(res, 200, { count: PATTERNS.length, categories: CATEGORIES, platforms: PLATFORMS });
      }
      if (req.method === 'GET' && url.pathname === '/api/patterns') {
        const results = searchPatterns({
          query: url.searchParams.get('search') || '',
          category: url.searchParams.get('category') || '',
          platform: url.searchParams.get('platform') || '',
        });
        return sendJson(res, 200, { count: results.length, patterns: results });
      }
      const detail = url.pathname.match(/^\/api\/patterns\/([a-z0-9-]+)$/);
      if (req.method === 'GET' && detail) {
        const pattern = getPattern(detail[1]);
        if (!pattern) return sendJson(res, 404, { error: `unknown pattern "${detail[1]}"` });
        return sendJson(res, 200, pattern);
      }
      if (req.method === 'GET' && url.pathname === '/api/tokens') {
        const ids = (url.searchParams.get('ids') || '').split(',').filter(Boolean);
        res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
        return res.end(exportTokens(ids));
      }
      if (req.method === 'POST' && url.pathname === '/api/score') {
        const body = await readBody(req);
        if (body.id) return sendJson(res, 200, scoreById(body.id, body.brief || {}));
        return sendJson(res, 200, {
          results: rankPatterns(body.brief || {}, {
            category: body.category || '', query: body.query || '', limit: body.limit || 10,
          }),
        });
      }
      if (req.method === 'POST' && url.pathname === '/api/design') {
        const body = await readBody(req);
        const markdown = generateDesign(body.ids || [], body.brief || null, body.title || undefined);
        return sendJson(res, 200, { markdown });
      }
      if (req.method === 'POST' && url.pathname === '/api/validate') {
        const body = await readBody(req);
        return sendJson(res, 200, validatePattern(body.pattern !== undefined ? body.pattern : body));
      }
      return sendJson(res, 404, { error: 'not found' });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  });
}

function serve(port = 4173) {
  const server = createServer();
  server.listen(port, '127.0.0.1', () => {
    process.stdout.write(`UI-3 studio at http://127.0.0.1:${port}/\n`);
  });
  return server;
}

module.exports = { createServer, serve };
