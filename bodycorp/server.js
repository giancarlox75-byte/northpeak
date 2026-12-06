// bodycorp — optional zero-dependency server.
// Serves the app and, when ANTHROPIC_API_KEY is set, upgrades the AI:
//   GET  /api/health  → { ai: true|false }
//   POST /api/parse   → { records: [...] }   natural language or meal photo → structured logs
//   POST /api/ask     → { text }             questions answered from the user's data
// Without a key the app still works fully with its on-device AI.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PORT = process.env.PORT || 3000;
const KEY = process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };

async function claude(content, maxTokens = 900) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, messages: [{ role: 'user', content }] }),
  });
  if (!r.ok) throw new Error(`Anthropic ${r.status}: ${await r.text()}`);
  const j = await r.json();
  return j.content.map((c) => c.text || '').join('').trim();
}

function body(req, limit = 8e6) {
  return new Promise((res, rej) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { rej(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { res(JSON.parse(Buffer.concat(chunks).toString() || '{}')); } catch (e) { rej(e); } });
  });
}
const send = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/api/health') return send(res, 200, { ai: !!KEY });
    if (url.pathname === '/api/parse' && req.method === 'POST') {
      if (!KEY) return send(res, 503, { error: 'no key' });
      const b = await body(req);
      const content = [];
      if (typeof b.image === 'string') {
        const m = b.image.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/);
        if (m) content.push({ type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } });
      }
      content.push({ type: 'text', text: `${String(b.prompt || '').slice(0, 6000)}\n\nUser message: ${String(b.text || '(photo only — identify the meal and estimate it)').slice(0, 2000)}` });
      const text = await claude(content);
      const json = text.match(/\{[\s\S]*\}/);
      return send(res, 200, json ? JSON.parse(json[0]) : { records: [] });
    }
    if (url.pathname === '/api/ask' && req.method === 'POST') {
      if (!KEY) return send(res, 503, { error: 'no key' });
      const b = await body(req, 2e5);
      return send(res, 200, { text: await claude(String(b.prompt || '').slice(0, 60000), 600) });
    }
    // static
    let p = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
    if (!p || p.endsWith('/')) p += 'index.html';
    if (p.includes('..') || /^(server\.js|package\.json)$/.test(p)) return send(res, 404, { error: 'not found' });
    const data = await readFile(join(ROOT, p));
    res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' });
    res.end(data);
  } catch (e) {
    if (e.code === 'ENOENT') return send(res, 404, { error: 'not found' });
    console.error(e);
    send(res, 500, { error: 'server error' });
  }
}).listen(PORT, () => console.log(`bodycorp → http://localhost:${PORT}  (AI: ${KEY ? MODEL : 'on-device only'})`));
