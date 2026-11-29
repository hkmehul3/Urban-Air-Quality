/**
 * GenAI Orchestration Facade for BreatheWise Urban Air Quality Assistant.
 * Routes requests to live Google Gemini 2.5 Flash (Text, Structured JSON, Vision)
 * with seamless fallback to grounded Local Intelligence when offline or unconfigured.
 */

import { IAQ_HACKS, SUSTAINABLE_SWAPS, calculateImpact } from './knowledgeBase.js';
import {
  DEFAULT_GEMINI_MODEL,
  getEffectiveApiKey,
  getLanguageInstruction,
  buildContextBlock,
  buildGroundingSources,
  buildContextualFollowUps,
  inferSuggestedAction,
  inferImpactBadge,
  callGemini
} from './geminiClient.js';
import {
  synthesizeLocalChatReply,
  buildAdaptiveLocalRoutine,
  buildLocalCommunityBrief,
  synthesizeLocalVisionAudit
} from './localIntelligence.js';

export async function generateChatReply({
  message,
  history = [],
  profile = {},
  airQuality = null,
  activeSwaps = [],
  language = 'en',
  apiKey = null
}) {
  const effectiveKey = getEffectiveApiKey(apiKey);
  if (!effectiveKey) {
    return synthesizeLocalChatReply(message, profile, airQuality, activeSwaps, language);
  }

  const systemInstruction = `You are Aero (BreatheWise Intelligence), a calm, Apple-editorial-grade Urban Air Quality & Winter Smog specialist helping families and communities navigate severe urban air pollution.

${buildContextBlock(profile, airQuality, activeSwaps)}

RESPONSE GUIDELINES:
1. ${getLanguageInstruction(language)}
2. Lead with the single clearest takeaway for this family right now—calm, empathetic, crisp, zero filler.
3. Tailor every recommendation explicitly to their city, current AQI/PM2.5, safe midday window, vulnerable family members, home setup, cooking fuel, commute, and budget.
4. Quantify the **direct impact** transparently (% PM2.5 reduction, avoided µg/m³ spikes, kg CO₂e saved, or cigarette-equivalents avoided).
5. Stay strictly evidence-based (prioritize HEPA/MERV-13 over potted plants; warn against ozone/ionizer purifiers and surgical/cloth masks for fine smog).
6. Use crisp Markdown: 1 short heading, 3–4 scannable bullets with bold lead-ins, and a final blockquote "**Direct Impact:** ...". Aim for 180–280 words.`;

  const formattedHistory = (Array.isArray(history) ? history.slice(-8) : []).map((turn) => ({
    role: turn.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: String(turn.content || '').slice(0, 2000) }]
  }));
  formattedHistory.push({ role: 'user', parts: [{ text: String(message || '').slice(0, 2000) }] });

  try {
    const reply = await callGemini({ systemInstruction, contents: formattedHistory, apiKey: effectiveKey });
    return {
      reply,
      mode: 'gemini',
      model: DEFAULT_GEMINI_MODEL,
      language,
      impactBadge: inferImpactBadge(message, airQuality, activeSwaps),
      suggestedAction: inferSuggestedAction(message, reply),
      groundingSources: buildGroundingSources(profile, airQuality),
      followUps: buildContextualFollowUps(message, profile, airQuality, language)
    };
  } catch (err) {
    const local = synthesizeLocalChatReply(message, profile, airQuality, activeSwaps, language);
    return { ...local, warning: `Live Gemini call fell back to Local Intelligence (${err.message.slice(0, 80)})` };
  }
}

export async function generateDailyRoutine({ profile = {}, airQuality = null, dayType = 'workday', apiKey = null }) {
  const effectiveKey = getEffectiveApiKey(apiKey);
  if (effectiveKey) {
    const systemInstruction = `You are BreatheWise, an urban air quality scientist and lifestyle planner.
${buildContextBlock(profile, airQuality, [])}
Day Type: ${dayType}.

Return ONLY valid JSON with keys "headline", "dailySummary", "estimatedExposureDropPct", "estimatedCo2SavedKg", and "blocks" (exactly 6 chronological blocks covering Early Morning, Morning Commute/School, Midday Ventilation Window, Afternoon, Evening Return/Cooking, and Night Sleep Sanctuary; each block has id, timeRange, phase, aqiRisk, title, action, lowEmissionSwap, directImpact, pm25SavedNote, co2SavedKg).`;

    try {
      const raw = await callGemini({
        systemInstruction,
        contents: [{ role: 'user', parts: [{ text: `Generate today's tailored low-emission ${dayType} routine.` }] }],
        apiKey: effectiveKey,
        jsonMode: true
      });
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.blocks) && parsed.blocks.length >= 4) {
        return { ...parsed, dayType, mode: 'gemini', model: DEFAULT_GEMINI_MODEL };
      }
    } catch (err) {
      console.warn('[BreatheWise] Routine Gemini fallback:', err.message);
    }
  }
  return buildAdaptiveLocalRoutine(profile, airQuality, dayType);
}

export async function generateCommunityBrief({
  profile = {},
  airQuality = null,
  activeSwaps = [],
  householdCount = 50,
  channel = 'whatsapp',
  language = 'en',
  apiKey = null
}) {
  const effectiveKey = getEffectiveApiKey(apiKey);
  const pm25 = airQuality?.current?.pm25 ?? 195;
  const impact = calculateImpact(activeSwaps, householdCount, pm25);

  if (effectiveKey) {
    const city = airQuality?.city?.name || 'our city';
    const aqi = airQuality?.current?.aqi ?? 245;
    const bestWin = airQuality?.windows?.bestWindow?.label || '1:00 PM – 4:00 PM';
    const chosenSwaps = SUSTAINABLE_SWAPS.filter((s) => activeSwaps.includes(s.id));

    const systemInstruction = `You are BreatheWise drafting a concise, warm, action-oriented community message for ${channel} for residents/parents in ${city}.
${getLanguageInstruction(language)}
Current AQI: ${aqi} (PM2.5: ${pm25} µg/m³). Best ventilation window: ${bestWin}.
If ${impact.householdCount} families adopt (${chosenSwaps.map((s) => s.shortTitle).join(', ') || 'carpooling, zero leaf burning, wet sweeping'}):
- Winter CO2e avoided: ${impact.community.seasonCo2Kg} kg (≈ ${impact.community.equivalentCarsRemoved} cars off roads)
- Hyper-local PM2.5 soot eliminated: ${impact.community.seasonPm25Grams} g
- Per-family exposure drop: ~${impact.exposureReductionPct}%
Keep under 220 words with crisp bullet points.`;

    try {
      const text = await callGemini({
        systemInstruction,
        contents: [{ role: 'user', parts: [{ text: `Draft the ${channel} community anti-smog brief now.` }] }],
        apiKey: effectiveKey
      });
      return { text, impact, channel, language, mode: 'gemini', model: DEFAULT_GEMINI_MODEL };
    } catch (err) {
      console.warn('[BreatheWise] Community brief Gemini fallback:', err.message);
    }
  }

  return buildLocalCommunityBrief({ airQuality, activeSwaps, householdCount, channel, language });
}

export async function generateVisionAudit({
  imageBase64 = '',
  mimeType = 'image/jpeg',
  auditType = 'room',
  imageStats = null,
  profile = {},
  airQuality = null,
  language = 'en',
  apiKey = null
}) {
  const effectiveKey = getEffectiveApiKey(apiKey);
  const cleanBase64 = String(imageBase64 || '').replace(/^data:image\/[a-zA-Z+]+;base64,/, '').trim();

  if (effectiveKey && cleanBase64.length > 100) {
    const systemInstruction = `You are Aero Vision, a multimodal indoor air quality engineer and atmospheric scientist inside BreatheWise.
${buildContextBlock(profile, airQuality, [])}
Audit Focus: ${auditType}.
${getLanguageInstruction(language)}

Inspect the photo and return ONLY valid JSON with keys: headline, riskLevel ("Low"|"Moderate"|"High"|"Severe"), estimatedPm25DropPct, detectedObservations (3 strings), priorityFixes (3 objects with title, cost, impact, step), and directImpactSummary.`;

    try {
      const raw = await callGemini({
        systemInstruction,
        contents: [
          {
            role: 'user',
            parts: [
              { text: `Perform a ${auditType} winter smog & indoor air quality visual audit on this photo.` },
              { inlineData: { mimeType: mimeType || 'image/jpeg', data: cleanBase64 } }
            ]
          }
        ],
        apiKey: effectiveKey,
        jsonMode: true
      });
      const parsed = JSON.parse(raw);
      if (parsed?.headline && Array.isArray(parsed?.priorityFixes)) {
        return { ...parsed, auditType, mode: 'gemini-vision', model: DEFAULT_GEMINI_MODEL };
      }
    } catch (err) {
      console.warn('[BreatheWise] Vision Gemini fallback:', err.message);
    }
  }

  return synthesizeLocalVisionAudit({ auditType, imageStats, profile, airQuality });
}

export function getEngineStatus() {
  const configured = Boolean(getEffectiveApiKey());
  return {
    geminiConfiguredOnServer: configured,
    model: configured ? DEFAULT_GEMINI_MODEL : 'BreatheWise Intelligence',
    defaultGeminiModel: DEFAULT_GEMINI_MODEL
  };
}

export { IAQ_HACKS, SUSTAINABLE_SWAPS, calculateImpact };
