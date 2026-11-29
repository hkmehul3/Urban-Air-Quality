/**
 * Google Gemini REST client, context grounding, and metadata helpers for BreatheWise.
 */

import { calculateImpact } from './knowledgeBase.js';

export const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

export function getEffectiveApiKey(overrideKey) {
  const key = (overrideKey || process.env.GEMINI_API_KEY || '').trim();
  return key.length > 10 ? key : null;
}

export function getLanguageInstruction(language = 'en') {
  if (language === 'hi') {
    return 'LANGUAGE: Respond entirely in clear, warm, natural Hindi (Devanagari script — हिन्दी). Keep technical units like AQI, PM2.5, µg/m³, N95, HEPA, and CO₂e readable.';
  }
  if (language === 'hinglish') {
    return 'LANGUAGE: Respond in friendly, natural Indian Hinglish (conversational Hindi written in Latin/English alphabet). Keep numbers and units crystal clear.';
  }
  return 'LANGUAGE: Respond in clear, warm, concise English.';
}

export function buildContextBlock(profile = {}, airQuality = null, activeSwaps = []) {
  const p = {
    householdSize: profile.householdSize || 4,
    vulnerabilities: Array.isArray(profile.vulnerabilities) ? profile.vulnerabilities : [],
    commuteMode: profile.commuteMode || 'Car',
    homeType: profile.homeType || 'Apartment',
    hasPurifier: Boolean(profile.hasPurifier),
    cookingFuel: profile.cookingFuel || 'LPG / Piped Gas',
    budget: profile.budget || 'Balanced',
    workSchedule: profile.workSchedule || 'Hybrid / School Run'
  };

  const aq = airQuality || {
    city: { name: 'New Delhi', region: 'Delhi NCR, India', primarySources: ['Thermal inversion', 'Traffic'] },
    current: { aqi: 245, category: 'Very Unhealthy', pm25: 195, pm10: 310, no2: 60, cigarettesPerDay: 8.9, inversionRisk: 'Severe' },
    windows: {
      bestWindow: { label: '1:00 PM – 4:00 PM', avgAqi: 168, avgPm25: 120 },
      worstWindow: { label: '6:00 AM – 9:00 AM', avgAqi: 305, avgPm25: 255 }
    }
  };

  const impact = calculateImpact(activeSwaps, 1, aq.current.pm25);

  return `
LIVE LOCATION & AIR QUALITY CONTEXT:
- City: ${aq.city.name} (${aq.city.region})
- Current AQI: ${aq.current.aqi} (${aq.current.category}) | PM2.5: ${aq.current.pm25} µg/m³ | PM10: ${aq.current.pm10} µg/m³ | NO2: ${aq.current.no2} µg/m³
- Winter Thermal Inversion Risk: ${aq.current.inversionRisk}
- Unprotected Outdoor Equivalent: ~${aq.current.cigarettesPerDay} cigarettes/day
- Safest Midday Ventilation/Errand Window: ${aq.windows.bestWindow.label} (avg AQI ${aq.windows.bestWindow.avgAqi}, PM2.5 ${aq.windows.bestWindow.avgPm25} µg/m³)
- Peak Smog Danger Window: ${aq.windows.worstWindow.label} (avg AQI ${aq.windows.worstWindow.avgAqi}, PM2.5 ${aq.windows.worstWindow.avgPm25} µg/m³)
- Key Local Pollution Drivers: ${(aq.city.primarySources || []).join(', ')}

HOUSEHOLD & LIFESTYLE PROFILE:
- Household Size: ${p.householdSize} people
- Sensitive / Vulnerable Members: ${p.vulnerabilities.length ? p.vulnerabilities.join(', ') : 'None specified'}
- Primary Commute: ${p.commuteMode} (${p.workSchedule})
- Home Type: ${p.homeType} | Owns HEPA Air Purifier: ${p.hasPurifier ? 'Yes' : 'No'}
- Cooking Setup: ${p.cookingFuel}
- Budget Preference: ${p.budget}
- Active Low-Emission Pledges: ${activeSwaps.length} active (saving ~${impact.perFamily.weeklyCo2Kg} kg CO2e/week and cutting family PM2.5 exposure by ~${impact.exposureReductionPct}%)
`.trim();
}

export function buildGroundingSources(profile = {}, airQuality = null) {
  const city = airQuality?.city?.name || 'New Delhi';
  const aqi = airQuality?.current?.aqi ?? 245;
  const pm25 = airQuality?.current?.pm25 ?? 195;
  const bestWin = airQuality?.windows?.bestWindow?.label || '1:00 PM – 4:00 PM';
  const sourceLabel = airQuality?.sourceLabel || 'Winter Smog Sensor Model';
  const vulns = Array.isArray(profile.vulnerabilities) && profile.vulnerabilities.length
    ? profile.vulnerabilities.join(', ')
    : 'General household';

  return [
    `${city} Telemetry (${sourceLabel}): AQI ${aqi} · PM2.5 ${pm25} µg/m³`,
    `Thermal Inversion Window: Safest midday ventilation ${bestWin}`,
    `Household Profile: ${profile.householdSize || 4} members · ${profile.homeType || 'Apartment'} · ${profile.commuteMode || 'Car'} · ${vulns}`,
    'WHO 2021 Global Air Quality Guideline (24h PM2.5: 15 µg/m³)',
    'US EPA 2024 PM2.5-to-AQI Breakpoints & Indoor CADR Mass-Balance Physics'
  ];
}

export function inferSuggestedAction(message = '', reply = '') {
  const combined = `${message} ${reply}`.toLowerCase();
  if (/diy|corsi|purif|cook|kitchen|incense|seal|mask|asthma|cadr/.test(combined)) {
    return { label: 'Test in 3D Home Simulator', tab: 'iaq', preset: 'sanctuary' };
  }
  if (/community|rwa|neighbor|whatsapp|carpool|commut/.test(combined)) {
    return { label: 'Open Impact & RWA Simulator', tab: 'impact' };
  }
  if (/routine|schedule|morning|walk|jog|school/.test(combined)) {
    return { label: 'View Timed Daily Routine', tab: 'routine' };
  }
  return null;
}

export function inferImpactBadge(message = '', airQuality = null, activeSwaps = []) {
  const lower = String(message || '').toLowerCase();
  const pm25 = airQuality?.current?.pm25 ?? 190;
  const bestWin = airQuality?.windows?.bestWindow?.label || '1:00 PM – 4:00 PM';
  const impact = calculateImpact(activeSwaps, 1, pm25);

  if (/asthma|child|baby|infant|elder|senior|pregnan/.test(lower)) {
    return { label: '-65–78% vulnerable PM2.5 dose', tone: 'good' };
  }
  if (/walk|run|jog|exercise|gym/.test(lower)) {
    return { label: 'Avoids 4–6× cardio soot load', tone: 'accent' };
  }
  if (/diy|purif|filter|cadr|hepa/.test(lower)) {
    return { label: 'Up to -78% indoor PM2.5', tone: 'good' };
  }
  if (/vent|window/.test(lower)) {
    return { label: `Best window: ${bestWin}`, tone: 'accent' };
  }
  if (/mask|n95|kf94|kn95/.test(lower)) {
    return { label: '95%+ PM2.5 filtration', tone: 'good' };
  }
  if (/cook|kitchen/.test(lower)) {
    return { label: '-60% indoor NO₂ & cooking PM2.5', tone: 'good' };
  }
  if (/commut|school|car/.test(lower)) {
    return { label: 'Saves 11–18 kg CO₂e / week', tone: 'accent' };
  }
  if (/community|rwa|neighbor/.test(lower)) {
    return { label: '50 homes ≈ 35+ cars off road', tone: 'good' };
  }
  if (impact.exposureReductionPct > 0) {
    return { label: `-${impact.exposureReductionPct}% family PM2.5 exposure`, tone: 'good' };
  }
  return { label: `Peak-safe window: ${bestWin}`, tone: 'accent' };
}

export function buildContextualFollowUps(message = '', profile = {}, airQuality = null, language = 'en') {
  const city = airQuality?.city?.name || 'my city';
  const lower = message.toLowerCase();

  if (language === 'hi') {
    return [
      `${city} में आज खिड़कियाँ खोलने का सबसे सुरक्षित समय कौन सा है?`,
      'कम बजट में DIY एयर प्यूरीफायर (Corsi-Rosenthal Box) कैसे बनाएं?',
      'खाना पकाते समय घर के अंदर धुआँ और PM2.5 कैसे कम करें?'
    ];
  }
  if (language === 'hinglish') {
    return [
      `${city} mein aaj windows kholne ka safest time kya hai?`,
      'Low-cost DIY air purifier (Corsi-Rosenthal Box) kaise banayein?',
      'Cooking ke time indoor PM2.5 aur smoke kaise kam karein?'
    ];
  }

  const suggestions = [];
  if (!lower.includes('vent')) suggestions.push(`When is the safest time to ventilate in ${city} today?`);
  if (!/diy|filter|purif/.test(lower)) suggestions.push('How do I build a low-cost DIY Corsi-Rosenthal air cleaner?');
  if (!/cook|kitchen/.test(lower)) suggestions.push('How can we cut hidden indoor smog while cooking dinner?');
  if (!/commut|school|car/.test(lower)) suggestions.push(`Compare the emission & health impact of switching our ${profile.commuteMode || 'daily'} commute`);
  if (!/community|rwa|neighbor/.test(lower)) suggestions.push('What anti-smog actions can 50 families in our neighborhood take together?');

  return suggestions.slice(0, 3);
}

export async function callGemini({
  systemInstruction,
  contents,
  apiKey,
  model = DEFAULT_GEMINI_MODEL,
  jsonMode = false
}) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const payload = {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents,
    generationConfig: {
      temperature: jsonMode ? 0.45 : 0.65,
      maxOutputTokens: 1600,
      ...(jsonMode ? { responseMimeType: 'application/json' } : {})
    }
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(22000)
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini API HTTP ${res.status}: ${errText.slice(0, 180)}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  if (!text.trim()) {
    throw new Error('Gemini API returned an empty response');
  }
  return text.trim();
}
