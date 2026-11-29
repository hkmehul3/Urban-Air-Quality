import { CURATED_CITIES, getAirQualityReport, pm25ToAqi, getAqiMeta } from '../../lib/airQualityData.js';
import {
  generateChatReply,
  generateDailyRoutine,
  generateCommunityBrief,
  getEngineStatus,
  IAQ_HACKS,
  SUSTAINABLE_SWAPS
} from '../../lib/aiEngine.js';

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

export default async (req) => {
  try {
    const url = new URL(req.url);
    const pathname = url.pathname;
    const method = req.method.toUpperCase();
    const serverKey = getEnv('GEMINI_API_KEY') || null;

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
      const report = await getAirQualityReport(city, { preferLive });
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
      const result = await generateChatReply({
        message: String(body.message).trim(),
        history: body.history || [],
        profile: body.profile || {},
        airQuality: body.airQuality || null,
        activeSwaps: body.activeSwaps || [],
        language: body.language || 'en',
        apiKey: body.apiKey || serverKey
      });
      return jsonResponse(result);
    }

    if (pathname === '/api/routine' && method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const result = await generateDailyRoutine({
        profile: body.profile || {},
        airQuality: body.airQuality || null,
        dayType: body.dayType || 'workday',
        apiKey: body.apiKey || serverKey
      });
      return jsonResponse(result);
    }

    if (pathname === '/api/community-brief' && method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const result = await generateCommunityBrief({
        profile: body.profile || {},
        airQuality: body.airQuality || null,
        activeSwaps: body.activeSwaps || [],
        householdCount: body.householdCount || 50,
        channel: body.channel || 'whatsapp',
        language: body.language || 'en',
        apiKey: body.apiKey || serverKey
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
