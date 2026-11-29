import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CURATED_CITIES, getAirQualityReport, pm25ToAqi, getAqiMeta } from './lib/airQualityData.js';
import {
  generateChatReply,
  generateDailyRoutine,
  generateCommunityBrief,
  generateVisionAudit,
  getEngineStatus,
  IAQ_HACKS,
  SUSTAINABLE_SWAPS
} from './lib/aiEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');

// Load optional .env file without external dependencies
async function loadEnvFile() {
  try {
    const envPath = path.join(__dirname, '.env');
    const content = await fs.readFile(envPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx === -1) continue;
      const key = line.slice(0, eqIdx).trim();
      let val = line.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key && !(key in process.env)) {
        process.env[key] = val;
      }
    }
  } catch {
    // .env is optional
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

async function readJsonBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

async function serveStatic(res, reqPathname) {
  const safePath = reqPathname === '/' ? '/index.html' : reqPathname;
  const resolved = path.resolve(PUBLIC_DIR, `.${safePath}`);
  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  try {
    const data = await fs.readFile(resolved);
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300'
    });
    res.end(data);
  } catch {
    // Fallback to index.html for unknown client routes
    if (!path.extname(safePath)) {
      try {
        const html = await fs.readFile(path.join(PUBLIC_DIR, 'index.html'));
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
        return;
      } catch {
        // fall through
      }
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
}

await loadEnvFile();

const PORT = Number(process.argv[2]) || Number(process.env.PORT) || 3456;

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    // API Routes
    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        service: 'BreatheWise Urban Air Quality Assistant',
        ...getEngineStatus()
      });
    }

    if (pathname === '/api/cities' && req.method === 'GET') {
      const cities = CURATED_CITIES.map((c) => {
        const aqi = pm25ToAqi(c.basePm25);
        const meta = getAqiMeta(aqi);
        return {
          id: c.id,
          name: c.name,
          region: c.region,
          basePm25: c.basePm25,
          aqi,
          category: meta.category,
          color: meta.color,
          inversionRisk: c.inversionRisk
        };
      });
      return sendJson(res, 200, { cities });
    }

    if (pathname === '/api/air-quality' && req.method === 'GET') {
      const city = url.searchParams.get('city') || 'delhi';
      const preferLive = url.searchParams.get('live') !== 'false';
      const lat = url.searchParams.get('lat');
      const lon = url.searchParams.get('lon');
      const label = url.searchParams.get('label');
      const report = await getAirQualityReport(city, { preferLive, lat, lon, label });
      return sendJson(res, 200, report);
    }

    if (pathname === '/api/catalog' && req.method === 'GET') {
      return sendJson(res, 200, {
        iaqHacks: IAQ_HACKS,
        sustainableSwaps: SUSTAINABLE_SWAPS
      });
    }

    if (pathname === '/api/chat' && req.method === 'POST') {
      const body = await readJsonBody(req);
      if (!body.message || !String(body.message).trim()) {
        return sendJson(res, 400, { error: 'Message is required.' });
      }
      const result = await generateChatReply({
        message: String(body.message).trim(),
        history: body.history || [],
        profile: body.profile || {},
        airQuality: body.airQuality || null,
        activeSwaps: body.activeSwaps || [],
        language: body.language || 'en',
        apiKey: body.apiKey || null
      });
      return sendJson(res, 200, result);
    }

    if (pathname === '/api/routine' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const result = await generateDailyRoutine({
        profile: body.profile || {},
        airQuality: body.airQuality || null,
        dayType: body.dayType || 'workday',
        apiKey: body.apiKey || null
      });
      return sendJson(res, 200, result);
    }

    if (pathname === '/api/community-brief' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const result = await generateCommunityBrief({
        profile: body.profile || {},
        airQuality: body.airQuality || null,
        activeSwaps: body.activeSwaps || [],
        householdCount: body.householdCount || 50,
        channel: body.channel || 'whatsapp',
        language: body.language || 'en',
        apiKey: body.apiKey || null
      });
      return sendJson(res, 200, result);
    }

    if (pathname === '/api/vision-audit' && req.method === 'POST') {
      const body = await readJsonBody(req, 4 * 1024 * 1024);
      const result = await generateVisionAudit({
        imageBase64: body.imageBase64 || '',
        mimeType: body.mimeType || 'image/jpeg',
        auditType: body.auditType || 'room',
        imageStats: body.imageStats || null,
        profile: body.profile || {},
        airQuality: body.airQuality || null,
        language: body.language || 'en',
        apiKey: body.apiKey || null
      });
      return sendJson(res, 200, result);
    }

    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'API endpoint not found' });
    }

    await serveStatic(res, pathname);
  } catch (err) {
    console.error('[BreatheWise Error]', err);
    sendJson(res, 500, { error: err.message || 'Internal server error' });
  }
});

server.listen(PORT, () => {
  const status = getEngineStatus();
  console.log(`\n🌿 BreatheWise — Urban Air Quality Assistant`);
  console.log(`   Running at: http://localhost:${PORT}`);
  console.log(
    `   AI Engine : ${status.geminiConfiguredOnServer ? `Live Gemini API (${status.model})` : 'BreatheWise Local Intelligence (add GEMINI_API_KEY in .env or Settings UI for live Gemini)'}\n`
  );
});
