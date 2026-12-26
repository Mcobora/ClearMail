/**
 * Zero-dependency Node.js static file server + safe RFC 8058 One-Click unsubscribe proxy.
 * Run with: npm start
 */

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import dns from 'node:dns/promises';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml; charset=utf-8',
};

function isPrivateIp(address) {
  if (!net.isIP(address)) return true;
  if (address === '127.0.0.1' || address === '::1' || address === '0.0.0.0') return true;
  if (address.startsWith('10.') || address.startsWith('192.168.') || address.startsWith('169.254.')) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(address)) return true;
  if (/^(fc|fd|fe80):/i.test(address)) return true;
  if (address.startsWith('::ffff:')) return isPrivateIp(address.slice(7));
  return false;
}

async function validatePublicHttpsUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, error: 'Invalid unsubscribe URL' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only HTTPS unsubscribe endpoints are permitted for server-side POST' };
  }

  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return { ok: false, error: 'Blocked internal hostname' };
  }
  if (host.endsWith('.example') || host === 'example.com' || host === 'example.org') {
    return { ok: false, error: 'Demo RFC 2606 example domain — simulated only' };
  }

  if (net.isIP(host) && isPrivateIp(host)) {
    return { ok: false, error: 'Blocked private IP address' };
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (records.length === 0 || records.some((r) => isPrivateIp(r.address))) {
      return { ok: false, error: 'Unsubscribe host resolves to a non-public address' };
    }
  } catch {
    return { ok: false, error: 'Unable to resolve unsubscribe host' };
  }

  return { ok: true, url: parsed.toString() };
}

async function readJsonBody(req, maxBytes = 16 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw new Error('Request payload too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function handleApi(req, res, pathname) {
  if (pathname === '/api/health' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, service: 'clearmail', rfc8058Proxy: true });
    return true;
  }

  if (pathname === '/api/unsubscribe' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const check = await validatePublicHttpsUrl(body.url);
      if (!check.ok) {
        sendJson(res, 400, { ok: false, error: check.error });
        return true;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const upstream = await fetch(check.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'ClearMail-RFC8058/1.0',
          },
          body: 'List-Unsubscribe=One-Click',
          redirect: 'manual',
          signal: controller.signal,
        });
        sendJson(res, 200, {
          ok: upstream.status >= 200 && upstream.status < 400,
          status: upstream.status,
        });
      } finally {
        clearTimeout(timeout);
      }
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err?.message || 'Unsubscribe request failed' });
    }
    return true;
  }

  return false;
}

async function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? '/index.html' : pathname;
  const resolved = path.normalize(path.join(__dirname, rel));
  if (!resolved.startsWith(__dirname)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    const stat = await fs.stat(resolved);
    const filePath = stat.isDirectory() ? path.join(resolved, 'index.html') : resolved;
    const content = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(content);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) {
    const handled = await handleApi(req, res, url.pathname);
    if (handled) return;
  }
  await serveStatic(req, res, url.pathname);
});

server.listen(PORT, HOST, () => {
  console.log(`ClearMail running at http://${HOST}:${PORT}`);
});
