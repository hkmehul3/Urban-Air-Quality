/**
 * GenAI Engine for BreatheWise Urban Air Quality Assistant.
 * Supports live Google Gemini API (via native fetch, zero npm dependencies)
 * with automatic fallback to a rich, context-aware local intelligence engine.
 */

import { IAQ_HACKS, SUSTAINABLE_SWAPS, calculateImpact } from './knowledgeBase.js';

const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

function getEffectiveApiKey(overrideKey) {
  const key = (overrideKey || process.env.GEMINI_API_KEY || '').trim();
  return key.length > 10 ? key : null;
}

function buildContextBlock(profile = {}, airQuality = null, activeSwaps = []) {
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

async function callGemini({ systemInstruction, contents, apiKey, model = DEFAULT_MODEL, jsonMode = false }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const payload = {
    systemInstruction: {
      parts: [{ text: systemInstruction }]
    },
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
    throw new Error(`Gemini API HTTP ${res.status}: ${errText.slice(0, 220)}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  if (!text.trim()) {
    throw new Error('Gemini API returned an empty response');
  }
  return text.trim();
}

function getLanguageInstruction(language = 'en') {
  if (language === 'hi') {
    return 'LANGUAGE: Respond entirely in clear, warm, natural Hindi (Devanagari script — हिन्दी). Keep technical units like AQI, PM2.5, µg/m³, N95, HEPA, and CO₂e readable.';
  }
  if (language === 'hinglish') {
    return 'LANGUAGE: Respond in friendly, natural Indian Hinglish (conversational Hindi written in Latin/English alphabet, e.g., "Aaj Delhi ka AQI kaafi high hai, isliye subah windows band rakhein..."). Keep numbers and units crystal clear.';
  }
  return 'LANGUAGE: Respond in clear, warm, concise English.';
}

function buildGroundingSources(profile = {}, airQuality = null) {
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
    `WHO 2021 Global Air Quality Guideline (24h PM2.5: 15 µg/m³)`,
    `US EPA 2024 PM2.5-to-AQI Breakpoints & Indoor CADR Mass-Balance Physics`
  ];
}

function inferSuggestedAction(message = '', reply = '') {
  const combined = `${message} ${reply}`.toLowerCase();
  if (combined.includes('diy') || combined.includes('corsi') || combined.includes('purif') || combined.includes('cook') || combined.includes('kitchen') || combined.includes('incense') || combined.includes('seal')) {
    return {
      label: 'Test in 3D Home Simulator',
      tab: 'iaq',
      preset: 'sanctuary'
    };
  }
  if (combined.includes('community') || combined.includes('rwa') || combined.includes('neighbor') || combined.includes('whatsapp') || combined.includes('carpool') || combined.includes('commut')) {
    return {
      label: 'Open Impact & RWA Simulator',
      tab: 'impact'
    };
  }
  if (combined.includes('routine') || combined.includes('schedule') || combined.includes('morning') || combined.includes('walk') || combined.includes('school')) {
    return {
      label: 'View Timed Daily Routine',
      tab: 'routine'
    };
  }
  return null;
}

function inferImpactBadge(message = '', airQuality = null, activeSwaps = []) {
  const lower = String(message || '').toLowerCase();
  const pm25 = airQuality?.current?.pm25 ?? 190;
  const bestWin = airQuality?.windows?.bestWindow?.label || '1:00 PM – 4:00 PM';
  const impact = calculateImpact(activeSwaps, 1, pm25);

  if (lower.includes('asthma') || lower.includes('child') || lower.includes('baby') || lower.includes('infant') || lower.includes('elder') || lower.includes('senior') || lower.includes('pregnan')) {
    return { label: '-65–78% vulnerable PM2.5 dose', tone: 'good' };
  }
  if (lower.includes('walk') || lower.includes('run') || lower.includes('jog') || lower.includes('exercise') || lower.includes('gym')) {
    return { label: 'Avoids 4–6× cardio soot load', tone: 'accent' };
  }
  if (lower.includes('diy') || lower.includes('purif') || lower.includes('filter') || lower.includes('cadr') || lower.includes('hepa')) {
    return { label: 'Up to -78% indoor PM2.5', tone: 'good' };
  }
  if (lower.includes('vent') || lower.includes('window')) {
    return { label: `Best window: ${bestWin}`, tone: 'accent' };
  }
  if (lower.includes('mask') || lower.includes('n95') || lower.includes('kf94') || lower.includes('kn95')) {
    return { label: '95%+ PM2.5 filtration', tone: 'good' };
  }
  if (lower.includes('cook') || lower.includes('kitchen')) {
    return { label: '-60% indoor NO₂ & cooking PM2.5', tone: 'good' };
  }
  if (lower.includes('commut') || lower.includes('school') || lower.includes('car')) {
    return { label: 'Saves 11–18 kg CO₂e / week', tone: 'accent' };
  }
  if (lower.includes('community') || lower.includes('rwa') || lower.includes('neighbor')) {
    return { label: '50 homes ≈ 35+ cars off road', tone: 'good' };
  }
  if (impact.exposureReductionPct > 0) {
    return { label: `-${impact.exposureReductionPct}% family PM2.5 exposure`, tone: 'good' };
  }
  return { label: `Peak-safe window: ${bestWin}`, tone: 'accent' };
}

/**
 * Generates a conversational advisor response grounded in the user's location, AQI, and household profile.
 */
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
  const contextBlock = buildContextBlock(profile, airQuality, activeSwaps);

  if (effectiveKey) {
    const systemInstruction = `You are Aero (BreatheWise Intelligence), a calm, Apple-editorial-grade Urban Air Quality & Winter Smog specialist helping families and communities navigate severe urban air pollution.

${contextBlock}

RESPONSE GUIDELINES:
1. ${getLanguageInstruction(language)}
2. Lead with the single clearest takeaway for this family right now—calm, empathetic, crisp, zero filler.
3. Tailor every recommendation explicitly to their city, current AQI/PM2.5, safe midday window, vulnerable family members, home setup, cooking fuel, commute, and budget.
4. Quantify the **direct impact** transparently (% PM2.5 reduction, avoided µg/m³ spikes, kg CO₂e saved, or cigarette-equivalents avoided).
5. Stay strictly evidence-based (e.g., prioritize HEPA/MERV-13 over potted plants for PM2.5; warn against ozone/ionizer purifiers and surgical/cloth masks for fine smog).
6. Use crisp Markdown: 1 short heading, 3–4 scannable bullets with bold lead-ins, and a final blockquote "**Direct Impact:** ...". Aim for 180–280 words.`;

    const formattedHistory = (Array.isArray(history) ? history.slice(-8) : []).map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(turn.content || '') }]
    }));

    formattedHistory.push({
      role: 'user',
      parts: [{ text: String(message || '') }]
    });

    try {
      const reply = await callGemini({
        systemInstruction,
        contents: formattedHistory,
        apiKey: effectiveKey,
        model: DEFAULT_MODEL
      });
      return {
        reply,
        mode: 'gemini',
        model: DEFAULT_MODEL,
        language,
        impactBadge: inferImpactBadge(message, airQuality, activeSwaps),
        suggestedAction: inferSuggestedAction(message, reply),
        groundingSources: buildGroundingSources(profile, airQuality),
        followUps: buildContextualFollowUps(message, profile, airQuality, language)
      };
    } catch (err) {
      // Fallback gracefully with notice
      const local = synthesizeLocalChatReply(message, profile, airQuality, activeSwaps, language);
      return {
        ...local,
        warning: `Live Gemini call fell back to Local Intelligence (${err.message.slice(0, 90)})`
      };
    }
  }

  return synthesizeLocalChatReply(message, profile, airQuality, activeSwaps, language);
}

function buildContextualFollowUps(message = '', profile = {}, airQuality = null, language = 'en') {
  const city = airQuality?.city?.name || 'my city';
  const lower = message.toLowerCase();

  if (language === 'hi') {
    return [
      `${city} में आज खिड़कियाँ खोलने का सबसे सुरक्षित समय कौन सा है?`,
      `कम बजट में DIY एयर प्यूरीफायर (Corsi-Rosenthal Box) कैसे बनाएं?`,
      `खाना पकाते समय घर के अंदर धुआँ और PM2.5 कैसे कम करें?`
    ];
  }
  if (language === 'hinglish') {
    return [
      `${city} mein aaj windows kholne ka safest time kya hai?`,
      `Low-cost DIY air purifier (Corsi-Rosenthal Box) kaise banayein?`,
      `Cooking ke time indoor PM2.5 aur smoke kaise kam karein?`
    ];
  }

  const suggestions = [];

  if (!lower.includes('vent')) {
    suggestions.push(`When is the safest time to ventilate in ${city} today?`);
  }
  if (!lower.includes('diy') && !lower.includes('filter') && !lower.includes('purifier')) {
    suggestions.push(`How do I build a low-cost DIY Corsi-Rosenthal air cleaner?`);
  }
  if (!lower.includes('cook') && !lower.includes('kitchen')) {
    suggestions.push(`How can we cut hidden indoor smog while cooking dinner?`);
  }
  if (!lower.includes('commut') && !lower.includes('school') && !lower.includes('car')) {
    suggestions.push(`Compare the emission & health impact of switching our ${profile.commuteMode || 'daily'} commute`);
  }
  if (!lower.includes('community') && !lower.includes('rwa') && !lower.includes('neighbor')) {
    suggestions.push(`What anti-smog actions can 50 families in our neighborhood take together?`);
  }

  return suggestions.slice(0, 3);
}

/**
 * Rich, context-aware Local Intelligence synthesizer so BreatheWise is deeply useful
 * even without an API key or offline — in English, Hindi, or Hinglish.
 */
function synthesizeLocalChatReply(message = '', profile = {}, airQuality = null, activeSwaps = [], language = 'en') {
  const text = String(message || '').trim().toLowerCase();
  const city = airQuality?.city?.name || 'New Delhi';
  const aqi = airQuality?.current?.aqi ?? 245;
  const pm25 = airQuality?.current?.pm25 ?? 195;
  const category = airQuality?.current?.category || 'Very Unhealthy';
  const bestWin = airQuality?.windows?.bestWindow?.label || '1:00 PM – 4:00 PM';
  const bestPm = airQuality?.windows?.bestWindow?.avgPm25 ?? 115;
  const worstWin = airQuality?.windows?.worstWindow?.label || '6:00 AM – 9:00 AM';
  const worstPm = airQuality?.windows?.worstWindow?.avgPm25 ?? 260;

  const vulns = Array.isArray(profile.vulnerabilities) ? profile.vulnerabilities : [];
  const impact = calculateImpact(activeSwaps, 1, pm25);

  if (language === 'hi') {
    let hiReply = '';
    if (text.includes('diy') || text.includes('purif') || text.includes('प्यूरीफायर') || text.includes('फिल्टर') || text.includes('budget')) {
      hiReply = `### ${city} के लिए कम-बजट इंडोर एयर प्यूरीफिकेशन प्लान (AQI ${aqi})

बाहर PM2.5 **${pm25} µg/m³** है। बिना फ़िल्टर के कमरे की हवा भी बाहर के 65–75% तक प्रदूषित हो जाती है।

- **DIY Corsi-Rosenthal Box बनाएं:** चार 20×20 इंच के MERV-13 फ़िल्टर को टेप से क्यूब बनाकर ऊपर एक सामान्य बॉक्स फैन लगाएं। यह ₹3,000–₹4,000 में महँगे HEPA प्यूरीफायर जैसी सफाई देता है।
- **खिड़की और दरवाज़े की सीलिंग:** स्लाइडिंग विंडो के किनारों पर EPDM फ़ोम टेप और दरवाज़े के नीचे ड्राफ्ट स्टॉपर लगाएं — इससे बाहर का स्मॉग 40–55% कम अंदर आता है।
- **गीला पोंछा अपनाएं:** सूखी झाड़ू से बैठी हुई धूल फिर हवा में उड़ती है; गीले पोंछे से इंडोर PM2.5 स्पाइक 70% घटता है।

> **सीधा असर (Direct Impact):** रात को बेडरूम में साफ़ हवा रखने से परिवार के फेफड़ों में जाने वाला कुल PM2.5 **~60–72% कम** हो जाता है — यानी प्रति व्यक्ति हर महीने **~${Math.max(2, (pm25 / 22 * 0.65 * 30).toFixed(0))} सिगरेट** के बराबर धुएँ से बचाव!`;
    } else if (text.includes('vent') || text.includes('window') || text.includes('खिड़क') || text.includes('खोल')) {
      hiReply = `### ${city} में आज वेंटिलेशन का सही समय (AQI ${aqi})

सर्दियों में **थर्मल इन्वर्ज़न** के कारण सुबह और रात को ज़मीन के पास धुआँ फँस जाता है।

- **खिड़कियाँ बंद रखें (${worstWin} और सूर्यास्त के बाद):** इस समय PM2.5 सबसे अधिक (~${worstPm} µg/m³) रहता है।
- **सबसे सुरक्षित समय (${bestWin}):** दोपहर की धूप से हवा थोड़ी हल्की होती है और PM2.5 घटकर **~${bestPm} µg/m³** हो जाता है।
- **15 मिनट क्रॉस-वेंटिलेशन:** सिर्फ़ **${bestWin}** के बीच 10–15 मिनट के लिए आमने-सामने की खिड़कियाँ खोलें ताकि कमरे की CO₂ बाहर निकले, फिर शाम 4:30 से पहले बंद कर दें।

> **सीधा असर (Direct Impact):** सही समय पर खिड़कियाँ खोलने से घर के अंदर PM2.5 बढ़ने का ख़तरा **2–3 गुना कम** होता है और नींद व एकाग्रता बेहतर रहती है।`;
    } else if (text.includes('cook') || text.includes('kitchen') || text.includes('खाना') || text.includes('रसोई')) {
      hiReply = `### रसोई के छिपे हुए स्मॉग से बचाव (${profile.cookingFuel || 'गैस स्टोव'})

बंद सर्दियों की रसोई में तेज़ आँच पर तड़का या तलने से घर के अंदर PM2.5 **300–600 µg/m³** तक पहुँच सकता है।

- **चिमनी/एग्जॉस्ट पहले चलाएं:** गैस जलाने से 2 मिनट पहले एग्जॉस्ट फैन ऑन करें और खाना बनने के 10 मिनट बाद तक चलने दें।
- **ढक्कन और दरवाज़ा:** तलते समय रसोई का दरवाज़ा बंद रखें और बर्तनों पर ढक्कन रखें।
- **इलेक्ट्रिक विकल्प:** चाय, पानी उबालने और दाल/चावल के लिए इलेक्ट्रिक केतली या इंडक्शन का उपयोग करें।

> **सीधा असर (Direct Impact):** इससे रसोई का इंडोर PM2.5 **50–70% कम** होता है, NO₂ ~60% घटता है और हर सप्ताह **~5.4 kg CO₂e** बचता है।`;
    } else {
      hiReply = `### ${city} के लिए आज का सुरक्षित स्मॉग एक्शन प्लान (AQI ${aqi})

आपके **${profile.householdSize || 4} सदस्यों के परिवार**${vulns.length ? ` (${vulns.join(', ')})` : ''} के लिए आज के सबसे असरदार कदम:

1. **सही समय चुनें:** सुबह पीक स्मॉग (**${worstWin}**, ~${worstPm} µg/m³) में आउटडोर वॉक टालें। ज़रूरी काम और 15 मिनट की वेंटिलेशन दोपहर **${bestWin}** (~${bestPm} µg/m³) में करें।
2. **बेडरूम क्लीन-एयर ज़ोन:** रात को दरवाज़ा बंद रखकर HEPA या DIY Corsi-Rosenthal फ़िल्टर चलाएं, और घर के अंदर अगरबत्ती/धूप/कॉइल से बचें।
3. **कम-प्रदूषण रूटीन:** स्कूल या ऑफिस के लिए कारपूल/मेट्रो चुनें और 3 किमी से छोटे सफर में गाड़ी की जगह पैदल या ई-बाइक का इस्तेमाल करें।

> **सीधा असर (Direct Impact):** इन आदतों से आपके परिवार का दैनिक PM2.5 एक्सपोज़र **~60% कम** होता है और आपके **${activeSwaps.length} सक्रिय संकल्प** हर हफ्ते **${impact.perFamily.weeklyCo2Kg} kg CO₂e** बचा रहे हैं।`;
    }
    return {
      reply: hiReply,
      mode: 'local',
      model: 'BreatheWise Intelligence (हिन्दी)',
      language,
      impactBadge: inferImpactBadge(message, airQuality, activeSwaps),
      suggestedAction: inferSuggestedAction(message, hiReply),
      groundingSources: buildGroundingSources(profile, airQuality),
      followUps: buildContextualFollowUps(message, profile, airQuality, language)
    };
  }

  if (language === 'hinglish') {
    let hgReply = '';
    if (text.includes('diy') || text.includes('purif') || text.includes('filter') || text.includes('budget')) {
      hgReply = `### ${city} ke liye Budget-Friendly Indoor Air Plan (AQI ${aqi})

Aaj bahar PM2.5 **${pm25} µg/m³** hai — bina filter ke indoor air bhi 65–75% tak smoggy ho jaati hai.

- **DIY Corsi-Rosenthal Box:** 4 MERV-13 filters ko cube shape mein tape karke upar box fan laga dein (~₹3,000–₹4,000). Yeh ₹25,000+ HEPA purifier jitni hi tezi se bedroom clean karta hai!
- **Window Draft Sealing:** Sliding windows ke gaps par sasta EPDM foam tape laga dein — isse smog leakage **40–55% kam** hoti hai aur heating bill bhi bachta hai.
- **Wet Mopping Only:** Dry jhaadu se baithi hui dhool wapas hawa mein udti hai; geela poncha indoor dust spikes ko **70% kam** karta hai.

> **Direct Impact:** Raat ko clean-air bedroom + draft sealing se family ka total PM2.5 intake **~60–70% drop** hota hai — lagbhag **${Math.max(2, (pm25 / 22 * 0.64 * 30).toFixed(0))} cigarettes/month** ke barabar dhuaan kam!`;
    } else if (text.includes('vent') || text.includes('window') || text.includes('khol')) {
      hgReply = `### ${city} mein Aaj Windows Kab Kholein? (AQI ${aqi})

Winter mein **thermal inversion** ki wajah se subah aur shaam ko smog zameen ke paas trap ho jaata hai.

- **Band Rakhein (${worstWin} & shaam ke baad):** Peak PM2.5 **~${worstPm} µg/m³** tak jaata hai — is time windows bilkul band rakhein.
- **Safest Midday Window (${bestWin}):** Dhoop se smog layer thodi upar uthti hai aur PM2.5 girkar **~${bestPm} µg/m³** ho jaata hai.
- **15-Minute Cross-Flush:** Sirf **${bestWin}** ke beech 10–15 min ke liye opposite windows kholkar stale CO₂ bahar nikaalein, phir 4:30 PM se pehle seal kar dein.

> **Direct Impact:** Sahi window timing se indoor PM2.5 surge **2–3× kam** hota hai aur ghar mein fresh focus bana rehta hai.`;
    } else if (text.includes('cook') || text.includes('kitchen') || text.includes('khana')) {
      hgReply = `### Kitchen ke Hidden Smog ko Kaise Rokein (${profile.cookingFuel || 'Gas Stove'})

Band winter kitchen mein high-heat frying ya tadka lagane se indoor PM2.5 **300–600 µg/m³** tak spike ho sakta hai!

- **Exhaust Pehle On Karein:** Gas jalane se 2 minute pehle chimney/exhaust fan chalaayein aur cooking ke 10 min baad tak chalne dein.
- **Lid & Door Rule:** Frying ke time kitchen ka door band rakhein aur pans par lid lagaayein.
- **Electric Switch:** Chai, paani boil aur dal/chawal simmering ko electric kettle ya induction par shift karein.

> **Direct Impact:** Kitchen ka PM2.5 spike **50–70% kam** hota hai, indoor NO₂ ~60% girta hai, aur har hafte **~5.4 kg CO₂e** save hota hai.`;
    } else {
      hgReply = `### ${city} ke liye Aaj ka Smart Smog Survival Plan (AQI ${aqi})

Aapke **${profile.householdSize || 4}-member ${profile.homeType || 'home'}**${vulns.length ? ` (${vulns.join(', ')})` : ''} ke liye sabse high-impact steps:

1. **Inversion Timing Follow Karein:** Subah peak smog (**${worstWin}**, ~${worstPm} µg/m³) mein outdoor walk avoid karein. Errands aur 15-min ventilation sirf **${bestWin}** (~${bestPm} µg/m³) mein karein.
2. **Bedroom Clean-Air Sanctuary:** Raat ko bedroom door band karke HEPA ya DIY CR Box chalaayein, aur agarbatti/dhoop/mosquito coils band rakhein.
3. **Low-Emission Swaps:** School/office ke liye carpool ya Metro use karein aur <3 km errands midday mein walk/e-bike se karein.

> **Direct Impact:** Is routine se aapki family ka daily PM2.5 exposure **~60–68% kam** hota hai, aur aapke **${activeSwaps.length} active pledges** har hafte **${impact.perFamily.weeklyCo2Kg} kg CO₂e** bacha rahe hain!`;
    }
    return {
      reply: hgReply,
      mode: 'local',
      model: 'BreatheWise Intelligence (Hinglish)',
      language,
      impactBadge: inferImpactBadge(message, airQuality, activeSwaps),
      suggestedAction: inferSuggestedAction(message, hgReply),
      groundingSources: buildGroundingSources(profile, airQuality),
      followUps: buildContextualFollowUps(message, profile, airQuality, language)
    };
  }

  const vulnNote = vulns.length
    ? `Because your household includes **${vulns.join(', ')}**, we are prioritizing stricter PM2.5 protection.`
    : `Tailored for your **${profile.householdSize || 4}-person ${profile.homeType || 'urban home'}**.`;
  const purifierNote = profile.hasPurifier
    ? 'Since you already own a HEPA purifier, concentrate it in the closed bedroom(s) overnight rather than spreading it across open hallways.'
    : 'Since you do not currently have a commercial HEPA purifier, a **DIY Corsi-Rosenthal Box** (4 MERV-13 filters + box fan) delivers comparable 75–80% PM2.5 removal at a fraction of the cost.';

  let reply = '';

  if (text.includes('mask') || text.includes('n95') || text.includes('kf94') || text.includes('kn95') || text.includes('surgical')) {
    reply = `### Mask Protection Guide for ${city} (AQI ${aqi})

Not all masks block winter PM2.5 (particles 30× thinner than human hair). Here is what genuinely protects your family:

- **Best Choice — Fitted N95 / FFP2 / KF94:** Electrostatically charged melt-blown filter layers capture **94–95%+ of 0.3–2.5 µm winter soot**—*provided the nose wire pinches snugly with zero side gaps.*
- **What to Skip:** Cloth masks (~15–30% capture) and loose blue surgical masks (~40–55% due to cheek leaks) let severe winter smog bypass right into the lungs.
- **Kids & Comfort Tip:** Choose child-sized boat-style **KF94** masks (easier breathing and snug chin seal for school runs). Replace masks once breathing resistance rises or after ~30–40 hours of smog use.

> **Direct Impact:** Wearing a properly sealed N95/KF94 during ${city}'s peak commute window (**${worstWin}**) reduces inhaled fine particulate load by **90%+**, turning ${worstPm} µg/m³ street air into an effective ~${Math.max(12, Math.round(worstPm * 0.1))} µg/m³.`;
  } else if (text.includes('asthma') || text.includes('child') || text.includes('baby') || text.includes('infant') || text.includes('elder') || text.includes('senior') || text.includes('pregnan')) {
    reply = `### High-Protection Protocol for Vulnerable Family Members in ${city} (AQI ${aqi})

Children breathe ~50% more air per kg of body weight than adults, and seniors/asthmatics face steeper airway inflammation when PM2.5 hits **${pm25} µg/m³**.

- **Create One Guaranteed Clean-Air Bedroom:** Run a True HEPA H13 unit (or DIY MERV-13 CR Box) continuously inside the closed bedroom with doors & window drafts sealed, targeting **<25 µg/m³** overnight.
- **Zero Outdoor Exertion During Inversions:** Keep infants, seniors, and asthma-prone members indoors during **${worstWin}** and after dusk. Schedule any essential brief outdoor trips strictly during **${bestWin}** with a well-fitted N95/KF94 (note: children under 2 should not wear masks—use filtered indoor spaces instead).
- **Daily Airway Care:** Keep rescue inhalers/prescribed controllers immediately accessible, maintain **40–50% indoor humidity**, and use gentle saline nasal rinses after unavoidable outdoor exposure. *(Always consult your doctor for any wheezing, chest tightness, or persistent cough.)*

> **Direct Impact:** Protecting the 8–10 hour overnight sleep sanctuary plus avoiding dawn peak smog lowers cumulative 24-hour particle exposure by **65–78%**—dramatically cutting winter asthma flare risk.`;
  } else if (text.includes('buy') || text.includes('cadr') || text.includes('hepa') || text.includes('which purifier')) {
    reply = `### Smart Air Purifier Sizing & Buying Guide (${city} Winter Smog)

Ignore marketing gimmicks ("plasma", "ionizer", "UV") and focus strictly on **True Mechanical Filtration + CADR**:

- **Match CADR to Your Room:** Use \`CADR (m³/h) ≥ Room Area (m²) × 12\`. For a typical 15 m² (160 sq ft) bedroom, choose **≥200–250 m³/h CADR** so it delivers 5 full air changes/hour even on quiet medium speed.
- **Must-Haves:** True **HEPA H13** filter, washable mesh pre-filter (extends HEPA life in dusty winters), and **zero ozone / turn off ionizer mode**.
- **Check Replacement Filter Cost First:** In severe smog cities like ${city}, filters saturate in 6–9 months—verify replacement filter availability and price before buying. On a tight budget, a **DIY Corsi-Rosenthal Box** delivers 350–500 m³/h CADR for ~20% of the cost.

> **Direct Impact:** Correctly sizing CADR for 5 ACH drops bedroom PM2.5 from ${pm25} µg/m³ to **under 25 µg/m³ within 30 minutes** while staying whisper-quiet overnight.`;
  } else if (text.includes('walk') || text.includes('run') || text.includes('jog') || text.includes('exercise') || text.includes('gym')) {
    reply = `### Safe Exercise & Movement Timing in ${city} (AQI ${aqi})

During vigorous cardio, your minute ventilation jumps **5–10×** and mouth-breathing bypasses nasal filtration—pulling fine soot deep into alveoli.

- **Today's Rule (AQI ${aqi}):** ${aqi > 150 ? `Move all running, cycling, and brisk walks **indoors** (home HIIT, yoga, jump-rope, or a HEPA-filtered gym). Avoid dawn outdoor jogging during **${worstWin}** (~${worstPm} µg/m³).` : `Keep vigorous workouts away from arterial roads and time outdoor movement to **${bestWin}** (~${bestPm} µg/m³).`}
- **If Stepping Out for Light Walking:** Stick to **${bestWin}**, choose park interiors 100m+ away from traffic lanes (where NO₂ is ~40% lower), and wear a breathable N95/KF94 if AQI > 150.

> **Direct Impact:** Shifting a 45-minute morning run indoors during severe winter inversion prevents inhaling roughly **4–6× the PM2.5 dose** of resting indoors—protecting cardiovascular recovery.`;
  } else if (text.includes('diy') || text.includes('corsi') || text.includes('purif') || text.includes('budget') || text.includes('hack')) {
    reply = `### Budget-Smart Indoor Air Purification Plan for ${city} (AQI ${aqi})

${vulnNote} With outdoor PM2.5 at **${pm25} µg/m³** (${category}), untreated indoor air quickly climbs to 60–75% of outdoor smog levels.

#### 1. Build a High-CADR DIY Corsi-Rosenthal Box
- **What to do:** Tape four 20×20" MERV-13 pleated filters into a cube with a cardboard base and mount a standard box fan on top blowing upward.
- **Why it works:** The 4-filter surface area lowers airflow resistance, cleaning a standard bedroom in ~30 minutes without stressing the motor.
- **Direct Impact:** Cuts indoor PM2.5 by **~75–80%** (bringing ${pm25} µg/m³ down toward ~${Math.max(18, Math.round(pm25 * 0.22))} µg/m³) for roughly 1/5th the price of a commercial HEPA unit.

#### 2. Seal Leaks Before Filtering
- Apply inexpensive **EPDM foam weatherstripping** along sliding window tracks and place a silicone sweep or damp folded towel under leaky doors during **${worstWin}** peak inversion.
- **Direct Impact:** Cuts smog infiltration rate by **40–55%**, extending filter life by 2–3 months and lowering winter heating bills by ~12%.

#### 3. Zero-Cost Habit Upgrades Today
- Switch from dry sweeping to **wet mopping** (prevents resuspending settled soot spikes of 150+ µg/m³).
- Pause incense sticks, dhoop, and paraffin candles indoors while AQI exceeds 150.

> **Direct Impact Summary:** Combining a bedroom clean-air sanctuary + draft sealing cuts your family's 24-hour cumulative PM2.5 intake by **~55–68%** — equivalent to avoiding **~${Math.max(2, (pm25 / 22 * 0.62 * 30).toFixed(0))} cigarettes/month** of particulate burden per person.`;
  } else if (text.includes('vent') || text.includes('window') || text.includes('open') || text.includes('fresh air')) {
    reply = `### Smart Ventilation Timing for ${city} Today

Winter smog follows a predictable **thermal inversion cycle**: cold overnight air traps exhaust near the ground, and midday sunlight temporarily lifts that lid.

- **Keep Sealed (${worstWin} & after sunset):** Outdoor PM2.5 peaks around **${worstPm} µg/m³**. Opening windows during early morning or evening pulls concentrated soot straight into bedrooms.
- **Best Ventilation Window (${bestWin}):** Outdoor PM2.5 dips to **~${bestPm} µg/m³** (a **${Math.max(15, Math.round((1 - bestPm / Math.max(1, worstPm)) * 100))}% drop** from morning peak).
- **15-Minute Cross-Flush Protocol:**
  1. Open two opposite windows for **10–15 minutes** during **${bestWin}** to flush stale indoor CO₂ (which causes midday sluggishness and poor sleep).
  2. Latch windows tightly before dusk (~4:30 PM).
  3. ${purifierNote}

> **Direct Impact Summary:** Timing ventilation strictly to **${bestWin}** prevents **2–3× indoor PM2.5 surges** compared to morning airing, while keeping indoor CO₂ below 900 ppm for sharper focus and deeper sleep.`;
  } else if (text.includes('cook') || text.includes('kitchen') || text.includes('gas') || text.includes('food')) {
    reply = `### Eliminating Hidden Kitchen Smog (${profile.cookingFuel || 'Gas/Home Kitchen'})

Even with windows sealed against ${city}'s **${pm25} µg/m³** outdoor smog, high-heat cooking and open-flame gas burners can silently spike indoor kitchen PM2.5 to **300–600 µg/m³** and raise indoor NO₂ (a potent airway irritant).

- **Pre-Start Exhaust:** Turn on your chimney or outward exhaust fan **2 minutes before** heating oil and keep it running 10 minutes after finishing.
- **Contain Aerosols:** Close the kitchen door during frying or tempering (*tadka*), use back burners closer to the exhaust hood, and keep lids on pans.
- **Clean Electric Swap:** Shift water boiling, tea, rice, and slow simmering from **${profile.cookingFuel || 'gas'}** to an electric kettle, pressure cooker, or portable induction cooktop (85% energy efficiency vs ~40% on gas).

> **Direct Impact Summary:** Cuts cooking-related indoor PM2.5 spikes by **50–70%**, lowers indoor NO₂ by **~60%**, and saves **~5.4 kg CO₂e/week** (~75 kg across the winter season).`;
  } else if (text.includes('commut') || text.includes('school') || text.includes('car') || text.includes('metro') || text.includes('walk') || text.includes('travel')) {
    reply = `### Low-Emission School & Commute Plan for ${city} (AQI ${aqi})

${vulnNote} Your current profile lists **${profile.commuteMode || 'Car'}** (${profile.workSchedule || 'Daily routine'}).

- **Avoid Peak Inversion Outdoors (${worstWin}):** Morning school runs and rush-hour commutes coincide with peak PM2.5 (**${worstPm} µg/m³**). Everyone stepping outside should wear a snug **N95/KF94** (no nose-bridge gap).
- **In-Cabin Clean Air Trick:** If driving or carpooling, keep windows closed, switch A/C to **Recirculate** through dense traffic junctions, and briefly toggle fresh-air intake for 1 minute every 15 minutes so cabin CO₂ stays low.
- **High-Impact Mobility Swaps:**
  - **3-Family School Carpool:** Cuts gate-side idling emissions where children breathe at exhaust pipe height — saving **11.2 kg CO₂e/week** and cutting fuel spend by 66%.
  - **Metro / Electric Bus (4 days/week):** Avoids **18.4 kg CO₂e/week** and **14.2 g NOₓ/week** during inversion hours.
  - **Shift <3 km Errands to ${bestWin}:** Eliminates high-pollution cold-start engine trips (which emit 3–5× more PM2.5/km) and moves you to the cleanest part of the day.

> **Direct Impact Summary:** Combining carpooling or transit shifts with N95 protection during **${worstWin}** cuts personal commute PM2.5 inhalation by **~65–80%** while preventing **~150–250 kg CO₂e** over winter.`;
  } else if (text.includes('community') || text.includes('rwa') || text.includes('neighbor') || text.includes('whatsapp') || text.includes('apartment')) {
    const fiftyFamilies = calculateImpact(
      ['school-carpool', 'zero-waste-burning', 'wet-sweeping-community', 'transit-shift'],
      50,
      pm25
    );
    reply = `### High-Impact Community & RWA Anti-Smog Playbook for ${city}

Local neighborhood sources often add **40–100+ AQI points** directly outside apartment windows. Here are the 4 fastest wins for a 50-family complex or school community:

1. **Zero Open Leaf & Night-Guard Bonfire Policy:** Provide electric room warmers or thermal coats to security staff and compost dry leaves. *One evening trash/leaf bonfire can spike hyper-local PM2.5 by >120 µg/m³ across an entire block.*
2. **Wet-Sweeping & Greywater Dust Control:** Switch morning complex sweeping from dry brooms to damp mopping/sprinkling to prevent dust resuspension.
3. **No-Idling School & Entry Gates:** Post clear "Engines Off at Gate" signs for pick-up cars and delivery vans.
4. **Shared Carpool & Group Filter Buying:** Bulk-order genuine MERV-13/HEPA filters and N95 masks at wholesale prices for families and support staff.

> **Direct Impact Summary (50-Family Community):** Across a 14-week winter season, 50 participating households prevent **${fiftyFamilies.community.seasonCo2Kg.toLocaleString()} kg CO₂e** (equivalent to taking **${fiftyFamilies.community.equivalentCarsRemoved} cars** off winter roads) and eliminate **${Math.round(fiftyFamilies.community.seasonPm25Grams).toLocaleString()} g** of hyper-local PM2.5 soot right where children play. *(Tip: Open the **Impact Simulator** tab to generate a ready-to-send WhatsApp/RWA notice!)*`;
  } else {
    reply = `### Tailored Winter Smog Action Plan for ${city} (AQI ${aqi} — ${category})

${vulnNote} Today's outdoor PM2.5 is **${pm25} µg/m³** (~${airQuality?.current?.cigarettesPerDay || (pm25 / 22).toFixed(1)} cigarettes/day unprotected). Here is your highest-leverage plan right now:

1. **Time Your Day Around the Inversion:** Avoid outdoor workouts and open windows during peak smog (**${worstWin}**, ~${worstPm} µg/m³). Batch errands and a brief 15-minute cross-ventilation flush into the midday dip (**${bestWin}**, ~${bestPm} µg/m³).
2. **Protect Overnight Sleep Air:** ${purifierNote} Closing bedroom doors and sealing drafts turns 8 hours of sleep into lung recovery time.
3. **Cut Indoor & Local Emissions:** Use your kitchen exhaust before cooking on **${profile.cookingFuel || 'gas'}**, wet-mop instead of dry sweeping, and replace short cold-start **${profile.commuteMode || 'car'}** trips with carpooling, transit, or midday walking.
4. **Your Active Impact:** Your **${activeSwaps.length} active pledge(s)** currently cut family PM2.5 exposure by an estimated **${impact.exposureReductionPct}%** and save **${impact.perFamily.weeklyCo2Kg} kg CO₂e/week**.

> **Direct Impact Summary:** Following this schedule + indoor clean-air routine cuts total daily PM2.5 inhalation by **~55–72%** while directly lowering neighborhood tailpipe and combustion soot. Ask me about DIY purifiers, school commutes, cooking swaps, or drafting an RWA community alert!`;
  }

  return {
    reply,
    mode: 'local',
    model: 'BreatheWise Intelligence',
    language,
    impactBadge: inferImpactBadge(message, airQuality, activeSwaps),
    suggestedAction: inferSuggestedAction(message, reply),
    groundingSources: buildGroundingSources(profile, airQuality),
    followUps: buildContextualFollowUps(message, profile, airQuality, language)
  };
}

/**
 * Generates a structured 6-block Low-Emission Daily Routine synced with the city's hourly AQI curve.
 */
export async function generateDailyRoutine({
  profile = {},
  airQuality = null,
  dayType = 'workday',
  apiKey = null
}) {
  const effectiveKey = getEffectiveApiKey(apiKey);
  const contextBlock = buildContextBlock(profile, airQuality, []);

  if (effectiveKey) {
    const systemInstruction = `You are BreatheWise, an urban air quality scientist and lifestyle planner.
${contextBlock}
Day Type: ${dayType}.

Return ONLY valid JSON matching this exact schema (an object with "headline", "dailySummary", "estimatedExposureDropPct", "estimatedCo2SavedKg", and "blocks" containing exactly 6 chronological time blocks covering Early Morning, Morning Commute/School, Midday Ventilation Window, Afternoon, Evening Return/Cooking, and Night Sleep Sanctuary):
{
  "headline": "string",
  "dailySummary": "string",
  "estimatedExposureDropPct": number,
  "estimatedCo2SavedKg": number,
  "blocks": [
    {
      "id": "string",
      "timeRange": "string",
      "phase": "string",
      "aqiRisk": "High" | "Moderate" | "Lower" | "Severe",
      "title": "string",
      "action": "string",
      "lowEmissionSwap": "string",
      "directImpact": "string",
      "pm25SavedNote": "string",
      "co2SavedKg": number
    }
  ]
}`;

    try {
      const raw = await callGemini({
        systemInstruction,
        contents: [{ role: 'user', parts: [{ text: `Generate today's tailored low-emission ${dayType} routine for this household.` }] }],
        apiKey: effectiveKey,
        model: DEFAULT_MODEL,
        jsonMode: true
      });
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.blocks) && parsed.blocks.length >= 4) {
        return {
          ...parsed,
          dayType,
          mode: 'gemini',
          model: DEFAULT_MODEL
        };
      }
    } catch {
      // Fall through cleanly to local adaptive generator
    }
  }

  return buildAdaptiveLocalRoutine(profile, airQuality, dayType);
}

function buildAdaptiveLocalRoutine(profile = {}, airQuality = null, dayType = 'workday') {
  const city = airQuality?.city?.name || 'New Delhi';
  const aqi = airQuality?.current?.aqi ?? 245;
  const pm25 = airQuality?.current?.pm25 ?? 195;
  const bestWin = airQuality?.windows?.bestWindow?.label || '1:00 PM – 4:00 PM';
  const bestAqi = airQuality?.windows?.bestWindow?.avgAqi ?? 165;
  const worstAqi = airQuality?.windows?.worstWindow?.avgAqi ?? 305;
  const vulns = Array.isArray(profile.vulnerabilities) ? profile.vulnerabilities : [];
  const hasKids = vulns.some((v) => v.toLowerCase().includes('child') || v.toLowerCase().includes('infant'));
  const hasElderly = vulns.some((v) => v.toLowerCase().includes('senior') || v.toLowerCase().includes('elder'));
  const severe = aqi >= 200;
  const commute = profile.commuteMode || 'Car';
  const isEmergency = dayType === 'emergency';
  const isWeekend = dayType === 'weekend';

  const blocks = [
    {
      id: 'early-morning',
      timeRange: '6:00 AM – 8:00 AM',
      phase: 'Early Morning Inversion',
      aqiRisk: worstAqi >= 200 ? 'Severe' : 'High',
      title: isEmergency ? 'Strict Indoor Morning & Breathing Warm-Up' : 'Indoor Mobility Instead of Dawn Outdoor Walk',
      action: severe || isEmergency
        ? `Keep all windows latched during ${city}'s peak dawn inversion (AQI ~${worstAqi}). Swap morning outdoor jogging for 20 min indoor yoga, stretching, or bodyweight circuits.${hasElderly ? ' Keep seniors indoors until after noon.' : ''}`
        : `Avoid brisk outdoor cardio right beside busy roads during dawn inversion; do warm-ups indoors and wet-mop entryways instead of dry sweeping.`,
      lowEmissionSwap: 'Boil morning tea/coffee in an electric kettle instead of an open gas burner.',
      directImpact: 'Avoids inhaling 3× deeper lung deposition of cold-trapped soot during elevated morning breathing rates.',
      pm25SavedNote: '-62% morning particle dose',
      co2SavedKg: 0.4
    },
    {
      id: 'morning-commute',
      timeRange: '8:00 AM – 10:00 AM',
      phase: isWeekend ? 'Morning Home Reset' : 'School & Commute Window',
      aqiRisk: worstAqi >= 180 ? 'Severe' : 'High',
      title: isWeekend
        ? 'Zero-Resuspension Wet Cleaning & Draft Check'
        : isEmergency
          ? 'Work/Study From Home & Consolidated Delivery'
          : `Low-Emission ${hasKids ? 'School Run & ' : ''}Commute Shield`,
      action: isWeekend
        ? 'Wipe window sills with damp microfiber cloths and wet-mop floors. Inspect sliding window gaskets for cold smog leaks.'
        : isEmergency
          ? 'Switch work/classes remote if possible to keep vehicles off smog-choked roads. If stepping out is unavoidable, fit-check N95/KF94 masks.'
          : `Wear fitted N95/KF94 outdoors. ${commute === 'Car' ? 'Join a 2–3 family carpool or take Metro/electric bus; keep car A/C on Recirculate through traffic bottlenecks.' : `Great choice using ${commute}—choose tree-lined side streets over main arterial roads where NO₂ is 40% lower.`}`,
      lowEmissionSwap: isWeekend
        ? 'Avoid aerosol sprays and incense; use plain water + mild soap.'
        : 'Carpool / Metro shift + strictly zero engine idling at gates and traffic lights.',
      directImpact: isWeekend
        ? 'Prevents 150+ µg/m³ indoor dust resuspension spikes.'
        : 'Cuts rush-hour tailpipe PM2.5 & NO₂ right where commuters and schoolchildren breathe.',
      pm25SavedNote: '-58% commute inhalation',
      co2SavedKg: isWeekend ? 0.3 : 2.6
    },
    {
      id: 'midday-window',
      timeRange: bestWin,
      phase: 'Safest Midday Dip',
      aqiRisk: bestAqi <= 100 ? 'Lower' : 'Moderate',
      title: '15-Min Strategic Cross-Ventilation & Batch Errands',
      action: `Outdoor smog hits its daily minimum in ${city} (avg AQI ~${bestAqi}) as sunlight lifts the thermal inversion. Open opposite windows for 12–15 minutes to flush indoor CO₂, then batch grocery/pharmacy errands into this single window.`,
      lowEmissionSwap: 'Walk or e-bike for errands under 3 km instead of a high-emission cold-start car trip.',
      directImpact: 'Flushes stale indoor CO₂ (>1,400 ppm) while avoiding morning/evening PM2.5 peaks—and eliminates cold-start exhaust.',
      pm25SavedNote: 'Lowest AQI window of day',
      co2SavedKg: 1.1
    },
    {
      id: 'afternoon',
      timeRange: '4:00 PM – 6:00 PM',
      phase: 'Pre-Dusk Seal Up',
      aqiRisk: aqi >= 150 ? 'High' : 'Moderate',
      title: 'Seal Home Before Dusk Inversion Collapse',
      action: `Close and latch all windows by 4:30 PM as sunset cools ground air and evening traffic rebuilds smog. ${hasKids ? 'Move kids’ after-school play indoors (indoor obstacle courses, board games, or filtered studio spaces).' : 'Pre-run bedroom filtration on high for 20 minutes after sealing.'}`,
      lowEmissionSwap: 'Put on thermal base layers instead of turning on high-wattage space heaters early.',
      directImpact: 'Traps cleaner midday indoor air inside before outdoor PM2.5 climbs 40–60% after sunset.',
      pm25SavedNote: '-42% evening infiltration',
      co2SavedKg: 1.4
    },
    {
      id: 'evening-cooking',
      timeRange: '6:30 PM – 9:00 PM',
      phase: 'Evening Smog & Kitchen Shield',
      aqiRisk: aqi >= 180 ? 'Severe' : 'High',
      title: 'Low-PM Dinner Prep & Zero Indoor Combustion',
      action: `Run kitchen exhaust hood 2 minutes before cooking on ${profile.cookingFuel || 'your stove'}, close the kitchen door while frying/searing, and cook with lids on. Avoid lighting incense, scented candles, or mosquito coils.`,
      lowEmissionSwap: 'Shift dal/rice/soup simmering to an electric pressure cooker or induction hob.',
      directImpact: 'Prevents indoor PM2.5 from surging past 350 µg/m³ during dinner prep and slashes indoor NO₂ by ~60%.',
      pm25SavedNote: '-65% kitchen PM2.5 spike',
      co2SavedKg: 0.9
    },
    {
      id: 'night-sanctuary',
      timeRange: '9:30 PM – 6:00 AM',
      phase: 'Clean-Air Sleep Sanctuary',
      aqiRisk: worstAqi >= 200 ? 'Severe' : 'High',
      title: profile.hasPurifier ? 'HEPA Bedroom Sanctuary Overnight' : 'Sealed Bedroom + DIY CR Box / Damp Sill Barrier',
      action: profile.hasPurifier
        ? 'Close bedroom doors, run your HEPA purifier on high for 20 min before sleep, then switch to sleep/medium mode overnight (no ionizer mode). Keep humidity near 45%.'
        : 'Close bedroom doors, place a draft stopper or damp folded towel along leaky window sills, and run a DIY MERV-13 Corsi-Rosenthal box on low-medium speed overnight.',
      lowEmissionSwap: 'Drop bedroom heater thermostat by 2°C with warm blankets to cut overnight coal/gas grid draw.',
      directImpact: 'Protects 8+ uninterrupted hours of breathing during the night’s worst inversion—cutting total 24-hour lung particle load nearly in half.',
      pm25SavedNote: '-75% overnight PM2.5 dose',
      co2SavedKg: 1.2
    }
  ];

  const totalCo2 = Number(blocks.reduce((sum, b) => sum + b.co2SavedKg, 0).toFixed(1));

  return {
    dayType,
    headline: `${city} ${dayType === 'emergency' ? 'Severe Smog Shield' : dayType === 'weekend' ? 'Clean-Air Weekend' : 'Low-Emission Work & School'} Routine`,
    dailySummary: `Synced to ${city}'s AQI (${aqi}) and midday lift (${bestWin}). Following these 6 timed habits cuts family PM2.5 inhalation by ~62% while preventing ${totalCo2} kg of local CO₂e today.`,
    estimatedExposureDropPct: severe ? 64 : 55,
    estimatedCo2SavedKg: totalCo2,
    blocks,
    mode: 'local',
    model: 'BreatheWise Local Intelligence'
  };
}

/**
 * Generates a ready-to-share Neighborhood / RWA / School Community Action Brief.
 */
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
  const city = airQuality?.city?.name || 'our city';
  const aqi = airQuality?.current?.aqi ?? 245;
  const pm25 = airQuality?.current?.pm25 ?? 195;
  const bestWin = airQuality?.windows?.bestWindow?.label || '1:00 PM – 4:00 PM';
  const impact = calculateImpact(activeSwaps, householdCount, pm25);
  const chosenSwaps = SUSTAINABLE_SWAPS.filter((s) => activeSwaps.includes(s.id));

  if (effectiveKey) {
    const systemInstruction = `You are BreatheWise drafting a concise, warm, action-oriented community message for ${channel} (channel options: whatsapp, email, noticeboard) for residents/parents in ${city}.
${getLanguageInstruction(language)}
Current AQI: ${aqi} (PM2.5: ${pm25} µg/m³). Best ventilation window: ${bestWin}.
If ${impact.householdCount} families adopt these pledges (${chosenSwaps.map((s) => s.shortTitle).join(', ') || 'carpooling, zero leaf burning, wet sweeping'}):
- Winter Season CO2e avoided: ${impact.community.seasonCo2Kg} kg (≈ ${impact.community.equivalentCarsRemoved} cars off winter roads)
- Hyper-local PM2.5 soot eliminated: ${impact.community.seasonPm25Grams} g
- Per-family exposure drop: ~${impact.exposureReductionPct}%

Write a ready-to-paste, uplifting, practical ${channel} message with clear bullet points and zero jargon. Keep it under 220 words.`;

    try {
      const text = await callGemini({
        systemInstruction,
        contents: [{ role: 'user', parts: [{ text: `Draft the ${channel} community anti-smog brief now.` }] }],
        apiKey: effectiveKey,
        model: DEFAULT_MODEL
      });
      return { text, impact, channel, language, mode: 'gemini', model: DEFAULT_MODEL };
    } catch {
      // Fallback cleanly
    }
  }

  const swapLines = (chosenSwaps.length ? chosenSwaps : SUSTAINABLE_SWAPS.slice(0, 4))
    .map((s) => `• ${s.title}`)
    .join('\n');

  let text = '';
  if (language === 'hi') {
    text = `🌿 *${city} स्वच्छ-वायु समुदाय संदेश (AQI ${aqi})*

नमस्ते पड़ोसियों और अभिभावकों! आज हमारे शहर में PM2.5 **${pm25} µg/m³** है। आइए हमारे **${impact.householdCount} परिवार** मिलकर बच्चों और बुजुर्गों के लिए हवा साफ़ रखें:

✅ *आज खिड़कियाँ खोलने का सुरक्षित समय:* सिर्फ़ **${bestWin}** के बीच 15 मिनट क्रॉस-वेंटिलेशन करें; सुबह और शाम खिड़कियाँ बंद रखें।
✅ *हमारे सामूहिक संकल्प:*
• सूखे पत्ते और कचरा न जलाएं (नाइट गार्ड्स को इलेक्ट्रिक हीटर/गर्म कपड़े दें)
• सोसायटी/स्कूल गेट पर गाड़ी का इंजन बंद रखें और कारपूल अपनाएं
• सूखी झाड़ू की जगह गीले पोंछे व पानी छिड़काव से सफाई करें

📊 *${impact.householdCount} परिवारों का सीधा असर (इस सर्दी):*
• **${impact.community.seasonCo2Kg.toLocaleString()} kg CO₂e** की बचत (≈ **${impact.community.equivalentCarsRemoved} कारें** सड़कों से हटने के बराबर)
• **${Math.round(impact.community.seasonPm25Grams).toLocaleString()} g** स्थानीय PM2.5 धुआँ हमारे मोहल्ले से कम
• हर परिवार के फेफड़ों का स्मॉग एक्सपोज़र **~${impact.exposureReductionPct}% कम**!

अगर आपका परिवार शामिल है तो 🙌 भेजें!`;
  } else if (language === 'hinglish') {
    text = `🌿 *${city} Clean-Air Society / RWA Alert (AQI ${aqi})*

Hello neighbors! Aaj ${city} mein PM2.5 **${pm25} µg/m³** hai. Agar hamare **${impact.householdCount} families** milkar kuch simple steps lein, toh hum apne bachchon aur elders ki hawa turant saaf kar sakte hain:

✅ *Aaj ka Safe Window:* Subah aur shaam windows band rakhein; sirf **${bestWin}** ke beech 15 min cross-ventilation karein.
✅ *Hamare Shared Pledges:*
• Zero leaf/trash burning (security staff ko heater/thermal jacket dein)
• School aur society gate par "Engines Off" + 3-family carpool
• Dry sweeping ki jagah wet mopping / greywater sprinkling

📊 *${impact.householdCount} Families ka Direct Winter Impact:*
• **${impact.community.seasonCo2Kg.toLocaleString()} kg CO₂e** bachega (≈ **${impact.community.equivalentCarsRemoved} cars** roads se kam!)
• **${Math.round(impact.community.seasonPm25Grams).toLocaleString()} g** local PM2.5 soot hamari galiyon se kam
• Har family ka PM2.5 exposure **~${impact.exposureReductionPct}% kam**

🙌 React karein agar aapki family bhi join kar rahi hai!`;
  } else if (channel === 'email') {
    text = `Subject: Clean Air Together: Practical Winter Smog Action Plan for Our ${city} Community

Dear Neighbors & Parents,

With ${city}'s AQI currently around ${aqi} (PM2.5: ${pm25} µg/m³), small coordinated choices in our neighborhood make an immediate difference for our children and elders.

This week, we are inviting ${impact.householdCount} households to join a simple Clean-Air Pledge:
${swapLines}

Direct Impact of ${impact.householdCount} Families Participating This Winter:
- ${impact.community.seasonCo2Kg.toLocaleString()} kg CO₂e prevented (equal to taking ${impact.community.equivalentCarsRemoved} cars off winter roads)
- ${Math.round(impact.community.seasonPm25Grams).toLocaleString()} g of hyper-local PM2.5 soot eliminated right outside our homes
- ~${impact.exposureReductionPct}% reduction in household PM2.5 exposure

Quick daily tip for today: Keep windows sealed during early morning & evening inversions, and briefly cross-ventilate only during the midday dip (${bestWin}).

Reply to join our carpool sheet or RWA clean-air working group!

Warmly,
Your Neighborhood Clean-Air Volunteers`;
  } else if (channel === 'noticeboard') {
    text = `CLEAN AIR COMMUNITY ALERT — ${city.toUpperCase()} (AQI ${aqi})
==================================================
Protecting Our Families & Cutting Local Winter Smog

1. BEST VENTILATION WINDOW TODAY: ${bestWin} (keep windows closed dawn & dusk)
2. ZERO OPEN BURNING: Please do not burn dry leaves or waste; warmers are provided for night staff.
3. WET SWEEPING ONLY: Morning corridor/road cleaning uses damp brooms to prevent dust clouds.
4. ENGINES OFF AT GATES: Switch off car/auto engines while waiting for school pick-up or deliveries.

OUR ${impact.householdCount}-FAMILY WINTER GOAL:
• ${impact.community.seasonCo2Kg.toLocaleString()} kg CO₂e avoided (= ${impact.community.equivalentCarsRemoved} cars off the road)
• ${Math.round(impact.community.seasonPm25Grams).toLocaleString()} g local PM2.5 soot eliminated
• ~${impact.exposureReductionPct}% cleaner indoor air for every participating home`;
  } else {
    text = `🌿 *${city} Clean-Air Community Check-In (AQI ${aqi})*

Hi neighbors! With winter smog trapping PM2.5 around *${pm25} µg/m³* today, here is how *${impact.householdCount} families* in our community can breathe cleaner air together:

✅ *Today's Safe Window:* Keep windows sealed early morning & after sunset; quick 15-min cross-ventilation only during *${bestWin}*.
✅ *Our Shared Pledges:*
${swapLines}

📊 *Direct Collective Impact This Winter (${impact.householdCount} homes):*
• *${impact.community.seasonCo2Kg.toLocaleString()} kg CO₂e* avoided (≈ *${impact.community.equivalentCarsRemoved} cars* off winter roads)
• *${Math.round(impact.community.seasonPm25Grams).toLocaleString()} g* of local PM2.5 soot kept out of our streets & playgrounds
• *~${impact.exposureReductionPct}% less* PM2.5 inhaled per family

React with 🙌 if your family is in—and drop a message if you'd like to pair up for school carpools or group MERV-13/HEPA filter orders!`;
  }

  return {
    text,
    impact,
    channel,
    mode: 'local',
    model: 'BreatheWise Local Intelligence'
  };
}

export function getEngineStatus() {
  const configured = Boolean(getEffectiveApiKey());
  return {
    geminiConfiguredOnServer: configured,
    model: configured ? DEFAULT_MODEL : 'BreatheWise Local Intelligence',
    defaultGeminiModel: DEFAULT_MODEL
  };
}

/**
 * Multimodal Gemini 2.5 Flash Vision Audit for uploaded room, kitchen, or outdoor sky photos.
 * Uses real image inlineData with Gemini when an API key is available, and falls back to
 * pixel-telemetry analysis (haze index, warmth, contrast) grounded in local AQI when offline/no-key.
 */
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
  const contextBlock = buildContextBlock(profile, airQuality, []);
  const cleanBase64 = String(imageBase64 || '').replace(/^data:image\/[a-zA-Z+]+;base64,/, '').trim();

  if (effectiveKey && cleanBase64.length > 100) {
    const systemInstruction = `You are Aero Vision, a multimodal indoor air quality engineer and atmospheric scientist inside BreatheWise.
${contextBlock}
Audit Focus: ${auditType} (room = bedroom/living room & windows, kitchen = stove/ventilation, sky = outdoor winter smog visibility).
${getLanguageInstruction(language)}

Inspect the provided photo carefully and return ONLY valid JSON matching this schema:
{
  "headline": "string",
  "riskLevel": "Low" | "Moderate" | "High" | "Severe",
  "estimatedPm25DropPct": number,
  "detectedObservations": ["string", "string", "string"],
  "priorityFixes": [
    {
      "title": "string",
      "cost": "string",
      "impact": "string",
      "step": "string"
    }
  ],
  "directImpactSummary": "string"
}
Keep observations strictly grounded in what is actually visible in the image (e.g., sliding window gaps, curtains, open stove, absence of exhaust hood, hazy horizon).`;

    try {
      const raw = await callGemini({
        systemInstruction,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Perform a ${auditType} winter smog & indoor air quality visual audit on this photo and return the structured JSON report.`
              },
              {
                inlineData: {
                  mimeType: mimeType || 'image/jpeg',
                  data: cleanBase64
                }
              }
            ]
          }
        ],
        apiKey: effectiveKey,
        model: DEFAULT_MODEL,
        jsonMode: true
      });
      const parsed = JSON.parse(raw);
      if (parsed?.headline && Array.isArray(parsed?.priorityFixes)) {
        return {
          ...parsed,
          auditType,
          mode: 'gemini-vision',
          model: DEFAULT_MODEL
        };
      }
    } catch {
      // Fall through gracefully to pixel-telemetry audit
    }
  }

  return synthesizeLocalVisionAudit({ auditType, imageStats, profile, airQuality, language });
}

function synthesizeLocalVisionAudit({ auditType = 'room', imageStats = null, profile = {}, airQuality = null }) {
  const city = airQuality?.city?.name || 'New Delhi';
  const pm25 = airQuality?.current?.pm25 ?? 190;
  const aqi = airQuality?.current?.aqi ?? 240;
  const bestWin = airQuality?.windows?.bestWindow?.label || '1:00 PM – 4:00 PM';
  const hazePct = clampNum(Math.round((imageStats?.hazeScore ?? 0.68) * 100), 12, 98);
  const contrastLabel = (imageStats?.contrast ?? 0.35) < 0.32 ? 'low atmospheric contrast (haze scattering)' : 'moderate visual clarity';

  if (auditType === 'sky') {
    const severe = hazePct >= 58 || aqi >= 200;
    return {
      auditType,
      headline: severe
        ? `Dense Winter Inversion Haze Detected in ${city} (~${hazePct}% Optical Haze)`
        : `Moderate Urban Haze Profile in ${city} (~${hazePct}% Optical Haze)`,
      riskLevel: severe ? 'Severe' : aqi >= 150 ? 'High' : 'Moderate',
      estimatedPm25DropPct: 68,
      detectedObservations: [
        `Optical pixel analysis indicates ${contrastLabel} with ~${hazePct}% warm/gray particulate scattering.`,
        `Cross-referenced with ${city}'s live telemetry: PM2.5 ~${pm25} µg/m³ (AQI ${aqi}, ${airQuality?.current?.inversionRisk || 'High'} inversion).`,
        `Reduced horizon contrast signals fine aerosol accumulation (<2.5 µm) that penetrates deep into lung alveoli.`
      ],
      priorityFixes: [
        {
          title: 'Equip Snug N95 / KF94 Before Stepping Out',
          cost: '₹60–₹150 / $1–$2',
          impact: '95%+ PM2.5 filtration',
          step: 'Pinch the nose wire tightly with zero cheek gap; avoid cloth or loose surgical masks.'
        },
        {
          title: `Hold Ventilation Until ${bestWin}`,
          cost: 'Free',
          impact: '-45% indoor infiltration',
          step: 'Keep windows closed while haze visibility stays low; do a single 15-min cross-flush at midday.'
        },
        {
          title: 'Run Clean-Air Bedroom Sanctuary Tonight',
          cost: profile.hasPurifier ? 'Free (existing HEPA)' : '$35–$55 DIY CR Box',
          impact: '-78% overnight PM2.5',
          step: 'Close bedroom doors and filter continuously during the overnight thermal inversion trap.'
        }
      ],
      directImpactSummary: `Combining N95 protection outdoors with midday-only ventilation cuts your family's lung particle burden by ~68% today despite ${city}'s heavy sky haze.`,
      mode: 'local-vision',
      model: 'BreatheWise Optical Telemetry (add Gemini API key for deep Vision inspection)'
    };
  }

  if (auditType === 'kitchen') {
    return {
      auditType,
      headline: `Kitchen Emission & Ventilation Audit (${profile.cookingFuel || 'Home Kitchen'})`,
      riskLevel: pm25 >= 150 ? 'Severe' : 'High',
      estimatedPm25DropPct: 64,
      detectedObservations: [
        `Closed winter kitchens trap cooking aerosols and open-flame NO₂, routinely spiking indoor PM2.5 to 300–600 µg/m³.`,
        `Visual lighting/surface contrast (${contrastLabel}) highlights grease & fine-soot dispersion pathways into adjacent living areas.`,
        `Current outdoor smog in ${city} (${pm25} µg/m³) means opening kitchen windows during dinner rush pulls smog back inside.`
      ],
      priorityFixes: [
        {
          title: 'Pre-Start Exhaust Hood + Close Kitchen Door',
          cost: 'Free',
          impact: '-55% aerosol drift',
          step: 'Switch on chimney/exhaust 2 minutes before heating oil and leave running 10 minutes after cooking.'
        },
        {
          title: 'Shift Boiling & Simmering to Electric Kettle / Induction',
          cost: '$35–$50 / ₹2,500',
          impact: '-60% indoor NO₂ + 5.4 kg CO₂e/wk',
          step: 'Move tea, water boiling, dal, and rice off open gas flames onto high-efficiency induction/electric appliances.'
        },
        {
          title: 'Lid-On Back-Burner Cooking & Damp Counter Wipe',
          cost: 'Free',
          impact: '-28% ultrafine oil mist',
          step: 'Cook on rear burners directly under exhaust capture and wipe settled soot with a damp microfiber cloth.'
        }
      ],
      directImpactSummary: 'Applying these 3 kitchen controls prevents 350+ µg/m³ indoor cooking spikes and protects children from NO₂ asthma triggers all winter.',
      mode: 'local-vision',
      model: 'BreatheWise Optical Telemetry (add Gemini API key for deep Vision inspection)'
    };
  }

  // Default: 'room' audit
  return {
    auditType: 'room',
    headline: `${profile.homeType || 'Room'} Clean-Air Audit for ${city} (Outdoor PM2.5: ${pm25} µg/m³)`,
    riskLevel: aqi >= 200 ? 'Severe' : aqi >= 150 ? 'High' : 'Moderate',
    estimatedPm25DropPct: 76,
    detectedObservations: [
      `Room luminance & haze profile (${contrastLabel}) assessed against ${city}'s outdoor PM2.5 (${pm25} µg/m³).`,
      `Unsealed sliding window perimeters and under-door gaps typically leak 60–75% of outdoor winter smog indoors.`,
      `Soft textiles, rugs, and dry floor sweeping resuspend settled PM10/PM2.5 back into the breathing zone.`
    ],
    priorityFixes: [
      {
        title: 'Seal Window Tracks & Door Gaps with EPDM Foam',
        cost: '$8–$15 / ₹600',
        impact: '-45% smog infiltration',
        step: 'Apply stick-on EPDM gasket tape along sliding window frames and add a silicone door sweep.'
      },
      {
        title: profile.hasPurifier ? 'Optimize HEPA Placement (30 cm Wall Clearance)' : 'Add a DIY Corsi-Rosenthal MERV-13 Box',
        cost: profile.hasPurifier ? 'Free' : '$35–$55 / ₹3,000',
        impact: '-78% indoor PM2.5',
        step: 'Keep the bedroom door shut at night and run filtration continuously for 5 air changes per hour.'
      },
      {
        title: 'Zero-Resuspension Wet Mop & Midday Flush',
        cost: 'Free',
        impact: '-30% dust & CO₂ buildup',
        step: `Replace dry brooms with damp mopping and cross-ventilate for 15 min only during ${bestWin}.`
      }
    ],
    directImpactSummary: `Sealing drafts and concentrating mechanical filtration inside this closed room can drop indoor PM2.5 from ~${Math.round(pm25 * 0.7)} µg/m³ down toward under 25 µg/m³ (a ~76% reduction).`,
    mode: 'local-vision',
    model: 'BreatheWise Optical Telemetry (add Gemini API key for deep Vision inspection)'
  };
}

function clampNum(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export { IAQ_HACKS, SUSTAINABLE_SWAPS, calculateImpact };
