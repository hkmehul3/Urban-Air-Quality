/**
 * Shared, security-hardened API router for BreatheWise.
 * Used identically by local Node server (server.js) and Netlify Serverless Functions (netlify/functions/api.mjs).
 */

import { CURATED_CITIES, getAirQualityReport, pm25ToAqi, getAqiMeta } from './airQualityData.js';
import {
  generateChatReply,
  generateDailyRoutine,
  generateCommunityBrief,
  generateVisionAudit,
  getEngineStatus,
  IAQ_HACKS,
  SUSTAINABLE_SWAPS
} from './aiEngine.js';

const ALLOWED_LANGUAGES = new Set(['en', 'hi', 'hinglish']);
const ALLOWED_DAY_TYPES = new Set(['workday', 'weekend', 'emergency']);
const ALLOWED_CHANNELS = new Set(['whatsapp', 'email', 'noticeboard']);
const ALLOWED_AUDIT_TYPES = new Set(['room', 'kitchen', 'sky']);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BASE64_CHARS = 2_800_000;
const MAX_MESSAGE_CHARS = 2000;

export const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(self), microphone=(self), geolocation=(self)'
};

const rateBucket = new Map();

export function checkRateLimit(ip, limit = 30, windowMs = 5 * 60 * 1000) {
  const now = Date.now();
  const key = String(ip || 'local').slice(0, 64);
  const hits = (rateBucket.get(key) || []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) return false;
  hits.push(now);
  rateBucket.set(key, hits);
  return true;
}

function sanitizeLanguage(lang) {
  return ALLOWED_LANGUAGES.has(lang) ? lang : 'en';
}

function sanitizeHistory(history) {
  if (!Array.isArray(history)) return [];
  return history.slice(-12).map((turn) => ({
    role: turn?.role === 'assistant' ? 'assistant' : 'user',
    content: String(turn?.content || '').slice(0, MAX_MESSAGE_CHARS)
  }));
}

/**
 * Handles any /api/* request and returns { status, headers, body }.
 */
export async function handleApiRequest({
  method,
  pathname,
  searchParams,
  body = {},
  serverKey = null,
  clientIp = 'local'
}) {
  const m = String(method || 'GET').toUpperCase();
  const baseHeaders = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...SECURITY_HEADERS
  };
  const reply = (status, data) => ({ status, headers: baseHeaders, body: data });

  try {
    if (pathname === '/api/health' && m === 'GET') {
      const status = getEngineStatus();
      return reply(200, {
        ok: true,
        service: 'BreatheWise Urban Air Quality Assistant',
        ...status,
        geminiConfiguredOnServer: Boolean(serverKey) || status.geminiConfiguredOnServer
      });
    }

    if (pathname === '/api/cities' && m === 'GET') {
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
      return reply(200, { cities });
    }

    if (pathname === '/api/air-quality' && m === 'GET') {
      const city = String(searchParams.get('city') || 'delhi').slice(0, 100);
      const preferLive = searchParams.get('live') !== 'false';
      const latRaw = searchParams.get('lat');
      const lonRaw = searchParams.get('lon');
      const label = searchParams.get('label') ? String(searchParams.get('label')).slice(0, 80) : null;

      if (latRaw != null || lonRaw != null) {
        const latNum = Number(latRaw);
        const lonNum = Number(lonRaw);
        if (!Number.isFinite(latNum) || !Number.isFinite(lonNum) || latNum < -90 || latNum > 90 || lonNum < -180 || lonNum > 180) {
          return reply(400, { error: 'Invalid latitude or longitude coordinates.' });
        }
      }

      const report = await getAirQualityReport(city, { preferLive, lat: latRaw, lon: lonRaw, label });
      return reply(200, report);
    }

    if (pathname === '/api/catalog' && m === 'GET') {
      return reply(200, { iaqHacks: IAQ_HACKS, sustainableSwaps: SUSTAINABLE_SWAPS });
    }

    if (pathname === '/api/chat' && m === 'POST') {
      const msg = String(body.message || '').trim();
      if (!msg) return reply(400, { error: 'Message is required.' });
      if (msg.length > MAX_MESSAGE_CHARS) {
        return reply(400, { error: `Message exceeds maximum length of ${MAX_MESSAGE_CHARS} characters.` });
      }
      const useKey = body.apiKey || (checkRateLimit(clientIp) ? serverKey : null);
      const result = await generateChatReply({
        message: msg,
        history: sanitizeHistory(body.history),
        profile: body.profile || {},
        airQuality: body.airQuality || null,
        activeSwaps: Array.isArray(body.activeSwaps) ? body.activeSwaps.slice(0, 20) : [],
        language: sanitizeLanguage(body.language),
        apiKey: useKey
      });
      return reply(200, result);
    }

    if (pathname === '/api/routine' && m === 'POST') {
      const dayType = ALLOWED_DAY_TYPES.has(body.dayType) ? body.dayType : 'workday';
      const useKey = body.apiKey || (checkRateLimit(clientIp) ? serverKey : null);
      const result = await generateDailyRoutine({
        profile: body.profile || {},
        airQuality: body.airQuality || null,
        dayType,
        apiKey: useKey
      });
      return reply(200, result);
    }

    if (pathname === '/api/community-brief' && m === 'POST') {
      const channel = ALLOWED_CHANNELS.has(body.channel) ? body.channel : 'whatsapp';
      const householdCount = Math.max(1, Math.min(5000, Math.round(Number(body.householdCount) || 50)));
      const useKey = body.apiKey || (checkRateLimit(clientIp) ? serverKey : null);
      const result = await generateCommunityBrief({
        profile: body.profile || {},
        airQuality: body.airQuality || null,
        activeSwaps: Array.isArray(body.activeSwaps) ? body.activeSwaps.slice(0, 20) : [],
        householdCount,
        channel,
        language: sanitizeLanguage(body.language),
        apiKey: useKey
      });
      return reply(200, result);
    }

    if (pathname === '/api/vision-audit' && m === 'POST') {
      const auditType = ALLOWED_AUDIT_TYPES.has(body.auditType) ? body.auditType : 'room';
      const mimeType = body.mimeType || 'image/jpeg';
      if (!ALLOWED_MIME_TYPES.has(mimeType)) {
        return reply(400, { error: 'Unsupported image MIME type. Use image/jpeg, image/png, or image/webp.' });
      }
      const imageBase64 = String(body.imageBase64 || '');
      if (imageBase64.length > MAX_IMAGE_BASE64_CHARS) {
        return reply(413, { error: 'Image payload too large. Please upload an image under 2 MB.' });
      }
      const useKey = body.apiKey || (checkRateLimit(clientIp) ? serverKey : null);
      const result = await generateVisionAudit({
        imageBase64,
        mimeType,
        auditType,
        imageStats: body.imageStats || null,
        profile: body.profile || {},
        airQuality: body.airQuality || null,
        language: sanitizeLanguage(body.language),
        apiKey: useKey
      });
      return reply(200, result);
    }

    return reply(404, { error: 'API endpoint not found' });
  } catch (err) {
    console.error('[BreatheWise API Error]', err);
    return reply(500, { error: 'Internal server error' });
  }
}
