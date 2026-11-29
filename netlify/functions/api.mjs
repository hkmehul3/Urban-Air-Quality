import { CURATED_CITIES, getAirQualityReport, pm25ToAqi, getAqiMeta } from '../../lib/airQualityData.js';
import {
  generateChatReply,
  generateDailyRoutine,
  generateCommunityBrief,
  generateVisionAudit,
  getEngineStatus,
  IAQ_HACKS,
  SUSTAINABLE_SWAPS
} from '../../lib/aiEngine.js';

// Gentle per-IP in-memory sliding window guard for server-key AI calls (30 req / 5 min)
const rateBucket = new Map();
function checkRateLimit(ip, limit = 30, windowMs = 5 * 60 * 1000) {
  const now = Date.now();
  const key = ip || 'anon';
  const hits = (rateBucket.get(key) || []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) return false;
  hits.push(now);
  rateBucket.set(key, hits);
  return true;
}

function getEnv(key) {
  if (typeof globalThis.Netlify?.env?.get === 'function') {
    return globalThis.Netlify.env.get(key);
  }
  return process.env[key];
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store'
    }
  });
}

export default async (req, context) => {
  try {
    const url = new URL(req.url);
    const pathname = url.pathname;
    const method = req.method.toUpperCase();
    const serverKey = getEnv('GEMINI_API_KEY') || null;
    const clientIp = context?.ip || req.headers.get('x-nf-client-connection-ip') || 'local';

    if (pathname === '/api/health' && method === 'GET') {
      const status = getEngineStatus();
      return jsonResponse({
        ok: true,
        service: 'BreatheWise Urban Air Quality Assistant',
        ...status,
        geminiConfiguredOnServer: Boolean(serverKey) || status.geminiConfiguredOnServer
      });
    }

    if (pathname === '/api/cities' && method === 'GET') {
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
      return jsonResponse({ cities });
    }

    if (pathname === '/api/air-quality' && method === 'GET') {
      const city = url.searchParams.get('city') || 'delhi';
      const preferLive = url.searchParams.get('live') !== 'false';
      const lat = url.searchParams.get('lat');
      const lon = url.searchParams.get('lon');
      const label = url.searchParams.get('label');
      const report = await getAirQualityReport(city, { preferLive, lat, lon, label });
      return jsonResponse(report);
    }

    if (pathname === '/api/catalog' && method === 'GET') {
      return jsonResponse({
        iaqHacks: IAQ_HACKS,
        sustainableSwaps: SUSTAINABLE_SWAPS
      });
    }

    if (pathname === '/api/chat' && method === 'POST') {
      const body = await req.json().catch(() => ({}));
      if (!body.message || !String(body.message).trim()) {
        return jsonResponse({ error: 'Message is required.' }, 400);
      }
      const useKey = body.apiKey || (checkRateLimit(clientIp) ? serverKey : null);
      const result = await generateChatReply({
        message: String(body.message).trim(),
        history: body.history || [],
        profile: body.profile || {},
        airQuality: body.airQuality || null,
        activeSwaps: body.activeSwaps || [],
        language: body.language || 'en',
        apiKey: useKey
      });
      return jsonResponse(result);
    }

    if (pathname === '/api/routine' && method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const useKey = body.apiKey || (checkRateLimit(clientIp) ? serverKey : null);
      const result = await generateDailyRoutine({
        profile: body.profile || {},
        airQuality: body.airQuality || null,
        dayType: body.dayType || 'workday',
        apiKey: useKey
      });
      return jsonResponse(result);
    }

    if (pathname === '/api/community-brief' && method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const useKey = body.apiKey || (checkRateLimit(clientIp) ? serverKey : null);
      const result = await generateCommunityBrief({
        profile: body.profile || {},
        airQuality: body.airQuality || null,
        activeSwaps: body.activeSwaps || [],
        householdCount: body.householdCount || 50,
        channel: body.channel || 'whatsapp',
        language: body.language || 'en',
        apiKey: useKey
      });
      return jsonResponse(result);
    }

    if (pathname === '/api/vision-audit' && method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const useKey = body.apiKey || (checkRateLimit(clientIp) ? serverKey : null);
      const result = await generateVisionAudit({
        imageBase64: body.imageBase64 || '',
        mimeType: body.mimeType || 'image/jpeg',
        auditType: body.auditType || 'room',
        imageStats: body.imageStats || null,
        profile: body.profile || {},
        airQuality: body.airQuality || null,
        language: body.language || 'en',
        apiKey: useKey
      });
      return jsonResponse(result);
    }

    return jsonResponse({ error: 'API endpoint not found' }, 404);
  } catch (err) {
    return jsonResponse({ error: err.message || 'Internal server error' }, 500);
  }
};

export const config = {
  path: '/api/*'
};
