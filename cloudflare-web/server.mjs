// Local Development Server simulating Cloudflare Pages Functions
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { onRequest } from './functions/api/[[route]].js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = process.env.PORT || 8787;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  // Route API requests through Cloudflare Pages Function
  if (url.pathname.startsWith('/api')) {
    // Read body if POST
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', async () => {
      try {
        const cfRequest = {
          url: url.toString(),
          method: req.method,
          headers: new Headers(req.headers),
          json: async () => JSON.parse(body || '{}'),
          text: async () => body
        };

        const response = await onRequest({ request: cfRequest, env: {} });
        res.writeHead(response.status || 200, Object.fromEntries(response.headers.entries()));
        const responseBody = await response.text();
        res.end(responseBody);
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    });
    return;
  }

  // Serve static files from public/
  let filePath = path.join(PUBLIC_DIR, url.pathname === '/' ? 'index.html' : url.pathname);
  if (!fs.existsSync(filePath)) {
    filePath = path.join(PUBLIC_DIR, 'index.html');
  }

  const ext = path.extname(filePath);
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  try {
    const data = fs.readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(data);
  } catch (err) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
  }
});

server.listen(PORT, () => {
  console.log(`🌙 LunarQuest Cloudflare Edge Web Server running at: http://localhost:${PORT}`);
  console.log(`📡 Simulating Cloudflare Pages Functions at /api/leaderboard and /api/stats`);
});
