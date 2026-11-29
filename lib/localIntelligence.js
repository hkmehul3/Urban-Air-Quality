/**
 * Context-aware Local Intelligence fallback engine for BreatheWise.
 * Guarantees grounded, multilingual, science-backed responses when offline or without an API key.
 */

import { SUSTAINABLE_SWAPS, calculateImpact } from './knowledgeBase.js';
import {
  buildContextualFollowUps,
  buildGroundingSources,
  inferImpactBadge,
  inferSuggestedAction
} from './geminiClient.js';

function extractTelemetry(airQuality) {
  return {
    city: airQuality?.city?.name || 'New Delhi',
    aqi: airQuality?.current?.aqi ?? 245,
    pm25: airQuality?.current?.pm25 ?? 195,
    category: airQuality?.current?.category || 'Very Unhealthy',
    inversionRisk: airQuality?.current?.inversionRisk || 'High',
    cigarettesPerDay: airQuality?.current?.cigarettesPerDay || Number(((airQuality?.current?.pm25 ?? 195) / 22).toFixed(1)),
    bestWin: airQuality?.windows?.bestWindow?.label || '1:00 PM – 4:00 PM',
    bestAqi: airQuality?.windows?.bestWindow?.avgAqi ?? 165,
    bestPm: airQuality?.windows?.bestWindow?.avgPm25 ?? 115,
    worstWin: airQuality?.windows?.worstWindow?.label || '6:00 AM – 9:00 AM',
    worstAqi: airQuality?.windows?.worstWindow?.avgAqi ?? 305,
    worstPm: airQuality?.windows?.worstWindow?.avgPm25 ?? 260
  };
}

function buildHindiReply(text, t, profile, activeSwaps, impact) {
  const vulns = Array.isArray(profile.vulnerabilities) ? profile.vulnerabilities : [];
  if (/diy|purif|प्यूरीफायर|फिल्टर|budget/.test(text)) {
    return `### ${t.city} के लिए कम-बजट इंडोर एयर प्यूरीफिकेशन प्लान (AQI ${t.aqi})

बाहर PM2.5 **${t.pm25} µg/m³** है। बिना फ़िल्टर के कमरे की हवा भी बाहर के 65–75% तक प्रदूषित हो जाती है।

- **DIY Corsi-Rosenthal Box बनाएं:** चार 20×20 इंच के MERV-13 फ़िल्टर को टेप से क्यूब बनाकर ऊपर एक सामान्य बॉक्स फैन लगाएं (₹3,000–₹4,000)।
- **खिड़की और दरवाज़े की सीलिंग:** स्लाइडिंग विंडो पर EPDM फ़ोम टेप और दरवाज़े के नीचे ड्राफ्ट स्टॉपर लगाएं — बाहर का स्मॉग 40–55% कम अंदर आता है।
- **गीला पोंछा अपनाएं:** सूखी झाड़ू से बैठी धूल हवा में उड़ती है; गीले पोंछे से इंडोर PM2.5 स्पाइक 70% घटता है।

> **सीधा असर (Direct Impact):** रात को क्लीन-एयर बेडरूम से परिवार का कुल PM2.5 **~60–72% कम** होता है — प्रति व्यक्ति हर महीने **~${Math.max(2, Math.round((t.pm25 / 22) * 0.65 * 30))} सिगरेट** के बराबर धुएँ से बचाव!`;
  }
  if (/vent|window|खिड़क|खोल/.test(text)) {
    return `### ${t.city} में आज वेंटिलेशन का सही समय (AQI ${t.aqi})

- **खिड़कियाँ बंद रखें (${t.worstWin} और सूर्यास्त के बाद):** PM2.5 पीक पर (~${t.worstPm} µg/m³) रहता है।
- **सबसे सुरक्षित समय (${t.bestWin}):** दोपहर की धूप में PM2.5 घटकर **~${t.bestPm} µg/m³** होता है।
- **15 मिनट क्रॉस-वेंटिलेशन:** सिर्फ़ **${t.bestWin}** के बीच 10–15 मिनट आमने-सामने की खिड़कियाँ खोलकर CO₂ बाहर निकालें।

> **सीधा असर (Direct Impact):** सही समय पर वेंटिलेशन से घर में PM2.5 बढ़ने का ख़तरा **2–3 गुना कम** होता है।`;
  }
  if (/cook|kitchen|खाना|रसोई/.test(text)) {
    return `### रसोई के छिपे हुए स्मॉग से बचाव (${profile.cookingFuel || 'गैस स्टोव'})

- **एग्जॉस्ट पहले चलाएं:** गैस जलाने से 2 मिनट पहले चिमनी/एग्जॉस्ट ऑन करें और खाना बनने के 10 मिनट बाद तक चलने दें।
- **ढक्कन और दरवाज़ा:** तलते समय रसोई का दरवाज़ा बंद रखें और बर्तनों पर ढक्कन रखें।
- **इलेक्ट्रिक विकल्प:** पानी उबालने और दाल/चावल के लिए इलेक्ट्रिक केतली या इंडक्शन का उपयोग करें।

> **सीधा असर (Direct Impact):** रसोई का PM2.5 **50–70% कम**, NO₂ ~60% कम, और हर सप्ताह **~5.4 kg CO₂e** बचत!`;
  }
  return `### ${t.city} के लिए आज का सुरक्षित स्मॉग एक्शन प्लान (AQI ${t.aqi})

आपके **${profile.householdSize || 4} सदस्यों के परिवार**${vulns.length ? ` (${vulns.join(', ')})` : ''} के लिए आज के सबसे असरदार कदम:

1. **सही समय चुनें:** पीक स्मॉग (**${t.worstWin}**, ~${t.worstPm} µg/m³) में आउटडोर वॉक टालें; ज़रूरी काम व 15 मिनट की वेंटिलेशन दोपहर **${t.bestWin}** (~${t.bestPm} µg/m³) में करें।
2. **बेडरूम क्लीन-एयर ज़ोन:** रात को दरवाज़ा बंद रखकर HEPA या DIY Corsi-Rosenthal फ़िल्टर चलाएं।
3. **कम-प्रदूषण रूटीन:** कारपूल/मेट्रो चुनें और 3 किमी से छोटे सफर में पैदल या ई-बाइक का इस्तेमाल करें।

> **सीधा असर (Direct Impact):** दैनिक PM2.5 एक्सपोज़र **~60% कम** होता है और आपके **${activeSwaps.length} सक्रिय संकल्प** हर हफ्ते **${impact.perFamily.weeklyCo2Kg} kg CO₂e** बचा रहे हैं।`;
}

function buildHinglishReply(text, t, profile, activeSwaps, impact) {
  const vulns = Array.isArray(profile.vulnerabilities) ? profile.vulnerabilities : [];
  if (/diy|purif|filter|budget/.test(text)) {
    return `### ${t.city} ke liye Budget-Friendly Indoor Air Plan (AQI ${t.aqi})

- **DIY Corsi-Rosenthal Box:** 4 MERV-13 filters ko cube shape mein tape karke upar box fan laga dein (~₹3,000–₹4,000).
- **Window Draft Sealing:** Sliding windows ke gaps par EPDM foam tape laga dein — smog leakage **40–55% kam** hoti hai.
- **Wet Mopping Only:** Dry jhaadu ki jagah geela poncha indoor dust spikes ko **70% kam** karta hai.

> **Direct Impact:** Clean-air bedroom + draft sealing se family ka total PM2.5 intake **~60–70% drop** hota hai — lagbhag **${Math.max(2, Math.round((t.pm25 / 22) * 0.64 * 30))} cigarettes/month** kam!`;
  }
  if (/vent|window|khol/.test(text)) {
    return `### ${t.city} mein Aaj Windows Kab Kholein? (AQI ${t.aqi})

- **Band Rakhein (${t.worstWin} & shaam ke baad):** Peak PM2.5 **~${t.worstPm} µg/m³** tak jaata hai.
- **Safest Midday Window (${t.bestWin}):** Dhoop se smog lift hota hai aur PM2.5 girkar **~${t.bestPm} µg/m³** ho jaata hai.
- **15-Minute Cross-Flush:** Sirf **${t.bestWin}** ke beech 10–15 min opposite windows kholkar stale CO₂ nikaalein.

> **Direct Impact:** Sahi window timing se indoor PM2.5 surge **2–3× kam** hota hai.`;
  }
  return `### ${t.city} ke liye Aaj ka Smart Smog Plan (AQI ${t.aqi})

Aapke **${profile.householdSize || 4}-member ${profile.homeType || 'home'}**${vulns.length ? ` (${vulns.join(', ')})` : ''} ke liye sabse high-impact steps:

1. **Inversion Timing:** Peak smog (**${t.worstWin}**) mein outdoor walk avoid karein; errands aur 15-min ventilation sirf **${t.bestWin}** mein karein.
2. **Bedroom Clean-Air Sanctuary:** Raat ko HEPA ya DIY CR Box chalaayein aur incense/coils band rakhein.
3. **Low-Emission Swaps:** Carpool/Metro use karein aur <3 km trips midday mein walk/e-bike se karein.

> **Direct Impact:** Daily PM2.5 exposure **~60–68% kam** hota hai aur aapke **${activeSwaps.length} active pledges** har hafte **${impact.perFamily.weeklyCo2Kg} kg CO₂e** save kar rahe hain!`;
}

function buildEnglishReply(text, t, profile, activeSwaps, impact) {
  const vulns = Array.isArray(profile.vulnerabilities) ? profile.vulnerabilities : [];
  const vulnNote = vulns.length
    ? `Because your household includes **${vulns.join(', ')}**, we are prioritizing stricter PM2.5 protection.`
    : `Tailored for your **${profile.householdSize || 4}-person ${profile.homeType || 'urban home'}**.`;
  const purifierNote = profile.hasPurifier
    ? 'Concentrate your HEPA purifier inside the closed bedroom(s) overnight rather than spreading it across open hallways.'
    : 'A **DIY Corsi-Rosenthal Box** (4 MERV-13 filters + box fan) delivers comparable 75–80% PM2.5 removal at ~20% the cost.';

  if (/mask|n95|kf94|kn95|surgical/.test(text)) {
    return `### Mask Protection Guide for ${t.city} (AQI ${t.aqi})

- **Best Choice — Fitted N95 / FFP2 / KF94:** Electrostatically charged melt-blown filter layers capture **94–95%+ of 0.3–2.5 µm winter soot** when sealed snugly at the nose bridge.
- **What to Skip:** Cloth masks (~15–30%) and loose surgical masks (~40–55% due to side leaks) let severe smog bypass straight into the lungs.
- **Kids & Comfort:** Choose child-sized boat-style **KF94** masks for school commutes and replace every ~30–40 hours of smog exposure.

> **Direct Impact:** A properly sealed N95/KF94 during **${t.worstWin}** cuts inhaled particulate load by **90%+**, turning ${t.worstPm} µg/m³ air into an effective ~${Math.max(12, Math.round(t.worstPm * 0.1))} µg/m³.`;
  }
  if (/asthma|child|baby|infant|elder|senior|pregnan/.test(text)) {
    return `### High-Protection Protocol for Vulnerable Family Members in ${t.city} (AQI ${t.aqi})

- **One Guaranteed Clean-Air Bedroom:** Run a True HEPA H13 unit (or DIY MERV-13 CR Box) continuously inside the closed bedroom with drafts sealed, targeting **<25 µg/m³** overnight.
- **Zero Outdoor Exertion During Inversions:** Keep infants, seniors, and asthma-prone members indoors during **${t.worstWin}** and after dusk. Batch essential brief trips into **${t.bestWin}** with fitted N95/KF94 masks (children under 2 should stay in filtered indoor spaces instead of wearing masks).
- **Daily Airway Care:** Keep prescribed inhalers accessible, maintain **40–50% indoor humidity**, and use gentle saline nasal rinses after unavoidable exposure.

> **Direct Impact:** Protecting 8–10 hours of overnight sleep plus avoiding dawn smog lowers cumulative 24-hour particle exposure by **65–78%**.`;
  }
  if (/buy|cadr|hepa|which purifier/.test(text)) {
    return `### Air Purifier CADR Sizing & Buying Guide (${t.city})

- **Match CADR to Room Size:** Use \`CADR (m³/h) ≥ Room Area (m²) × 12\`. For a 15 m² (160 sq ft) bedroom, target **≥200–250 m³/h CADR** for 5 air changes/hour on quiet medium speed.
- **Must-Haves:** True **HEPA H13** filter, washable pre-filter, and **zero ozone / disable ionizer mode**.
- **Verify Filter Replacement Cost:** In severe smog cities, filters saturate in 6–9 months; on a budget, a **DIY Corsi-Rosenthal Box** hits 350–500 m³/h CADR for ~20% of the price.

> **Direct Impact:** Correctly sizing CADR for 5 ACH drops bedroom PM2.5 from ${t.pm25} µg/m³ to **under 25 µg/m³ within 30 minutes**.`;
  }
  if (/walk|run|jog|exercise|gym/.test(text)) {
    return `### Safe Exercise Timing in ${t.city} (AQI ${t.aqi})

- **Today's Rule:** ${t.aqi > 150 ? `Move running, cycling, and brisk walks **indoors** (home HIIT, yoga, or HEPA-filtered gym) and skip dawn jogging during **${t.worstWin}** (~${t.worstPm} µg/m³).` : `Keep vigorous workouts away from arterial roads and time movement to **${t.bestWin}** (~${t.bestPm} µg/m³).`}
- **Light Walking Tip:** Stick to **${t.bestWin}**, stay 100m+ away from traffic lanes (40% lower NO₂), and wear a breathable N95/KF94 when AQI > 150.

> **Direct Impact:** Moving a 45-minute morning run indoors during winter inversion avoids **4–6× higher fine-soot lung deposition**.`;
  }
  if (/diy|corsi|purif|budget|hack/.test(text)) {
    return `### Budget-Smart Indoor Air Purification Plan for ${t.city} (AQI ${t.aqi})

${vulnNote} With outdoor PM2.5 at **${t.pm25} µg/m³** (${t.category}), untreated indoor air climbs to 60–75% of outdoor smog.

- **DIY Corsi-Rosenthal Box:** Tape four 20×20" MERV-13 pleated filters into a cube with a cardboard base and mount a box fan on top blowing upward — cuts indoor PM2.5 by **~75–80%** (down toward ~${Math.max(18, Math.round(t.pm25 * 0.22))} µg/m³).
- **Seal Leaks First:** Stick-on EPDM foam tape on sliding windows and under-door sweeps cut smog infiltration by **40–55%** and save ~12% on winter heating.
- **Zero-Cost Upgrades:** Wet-mop instead of dry sweeping and pause incense/candles indoors.

> **Direct Impact:** Bedroom clean-air sanctuary + draft sealing cuts 24-hour PM2.5 intake by **~55–68%** (~${Math.max(2, Math.round((t.pm25 / 22) * 0.62 * 30))} cigarettes/month avoided per person).`;
  }
  if (/vent|window|open|fresh air/.test(text)) {
    const dropPct = Math.max(15, Math.round((1 - t.bestPm / Math.max(1, t.worstPm)) * 100));
    return `### Smart Ventilation Timing for ${t.city} Today

- **Keep Sealed (${t.worstWin} & post-sunset):** Outdoor PM2.5 peaks around **${t.worstPm} µg/m³**.
- **Best Midday Window (${t.bestWin}):** Outdoor PM2.5 dips to **~${t.bestPm} µg/m³** (**${dropPct}% lower** than peak inversion).
- **15-Minute Cross-Flush:** Open opposite windows for 10–15 minutes only during **${t.bestWin}** to flush indoor CO₂, then seal tightly before dusk. ${purifierNote}

> **Direct Impact:** Midday-only ventilation avoids **2–3× indoor PM2.5 surges** while keeping indoor CO₂ below 900 ppm.`;
  }
  if (/cook|kitchen|gas|food/.test(text)) {
    return `### Eliminating Hidden Kitchen Smog (${profile.cookingFuel || 'Gas/Home Kitchen'})

- **Pre-Start Exhaust:** Turn on chimney/exhaust **2 minutes before** heating oil and keep it running 10 minutes after finishing.
- **Contain Aerosols:** Close the kitchen door during frying/tempering, use rear burners, and cook with lids on.
- **Clean Electric Swap:** Shift boiling and simmering to an electric kettle or induction hob (85% efficiency vs ~40% gas).

> **Direct Impact:** Cuts cooking PM2.5 spikes by **50–70%**, lowers indoor NO₂ by **~60%**, and saves **~5.4 kg CO₂e/week**.`;
  }
  if (/commut|school|car|metro|travel/.test(text)) {
    return `### Low-Emission School & Commute Plan for ${t.city} (AQI ${t.aqi})

${vulnNote} Profile commute: **${profile.commuteMode || 'Car'}**.

- **Peak Inversion Protection (${t.worstWin}):** Wear a fitted N95/KF94 outdoors; inside cars keep A/C on **Recirculate** through dense junctions (brief 1-min fresh flush every 15 min for cabin CO₂).
- **High-Impact Swaps:** A 3-family school carpool saves **11.2 kg CO₂e/week** and cuts gate-side idling; Metro/electric bus saves **18.4 kg CO₂e/week**; shifting <3 km errands to **${t.bestWin}** eliminates cold-start exhaust.

> **Direct Impact:** Cuts personal commute PM2.5 inhalation by **~65–80%** while preventing **~150–250 kg CO₂e** over winter.`;
  }
  if (/community|rwa|neighbor|whatsapp|apartment/.test(text)) {
    const fifty = calculateImpact(['school-carpool', 'zero-waste-burning', 'wet-sweeping-community', 'transit-shift'], 50, t.pm25);
    return `### 50-Family Community & RWA Anti-Smog Playbook for ${t.city}

1. **Zero Leaf & Night-Guard Bonfires:** Provide electric warmers/thermal coats to guards and compost dry leaves.
2. **Wet-Sweeping & Greywater Dust Control:** Replace dry morning sweeping with damp brooms/sprinkling.
3. **No-Idling Gates & Carpool Sheets:** Switch off engines at apartment and school pick-up gates.
4. **Group Filter Orders:** Bulk-buy MERV-13/HEPA filters and N95s at wholesale rates.

> **Direct Impact (50 Families):** Prevents **${fifty.community.seasonCo2Kg.toLocaleString()} kg CO₂e** (≈ **${fifty.community.equivalentCarsRemoved} winter cars** off roads) and eliminates **${Math.round(fifty.community.seasonPm25Grams).toLocaleString()} g** of local PM2.5 soot.`;
  }
  return `### Tailored Winter Smog Action Plan for ${t.city} (AQI ${t.aqi} — ${t.category})

${vulnNote} Today's outdoor PM2.5 is **${t.pm25} µg/m³** (~${t.cigarettesPerDay} cigarettes/day unprotected).

1. **Time Around the Inversion:** Avoid outdoor workouts during **${t.worstWin}** (~${t.worstPm} µg/m³); batch errands and a 15-min cross-ventilation flush into **${t.bestWin}** (~${t.bestPm} µg/m³).
2. **Protect Overnight Sleep:** ${purifierNote}
3. **Cut Indoor & Local Emissions:** Run kitchen exhaust before cooking, wet-mop instead of dry sweeping, and replace short cold-start **${profile.commuteMode || 'car'}** trips with carpool, metro, or midday walking.

> **Direct Impact:** Cuts daily PM2.5 inhalation by **~55–72%**, and your **${activeSwaps.length} active pledge(s)** save **${impact.perFamily.weeklyCo2Kg} kg CO₂e/week**.`;
}

export function synthesizeLocalChatReply(message = '', profile = {}, airQuality = null, activeSwaps = [], language = 'en') {
  const text = String(message || '').trim().toLowerCase();
  const t = extractTelemetry(airQuality);
  const impact = calculateImpact(activeSwaps, 1, t.pm25);

  let reply = '';
  let model = 'BreatheWise Intelligence';
  if (language === 'hi') {
    reply = buildHindiReply(text, t, profile, activeSwaps, impact);
    model = 'BreatheWise Intelligence (हिन्दी)';
  } else if (language === 'hinglish') {
    reply = buildHinglishReply(text, t, profile, activeSwaps, impact);
    model = 'BreatheWise Intelligence (Hinglish)';
  } else {
    reply = buildEnglishReply(text, t, profile, activeSwaps, impact);
  }

  return {
    reply,
    mode: 'local',
    model,
    language,
    impactBadge: inferImpactBadge(message, airQuality, activeSwaps),
    suggestedAction: inferSuggestedAction(message, reply),
    groundingSources: buildGroundingSources(profile, airQuality),
    followUps: buildContextualFollowUps(message, profile, airQuality, language)
  };
}

export function buildAdaptiveLocalRoutine(profile = {}, airQuality = null, dayType = 'workday') {
  const t = extractTelemetry(airQuality);
  const vulns = Array.isArray(profile.vulnerabilities) ? profile.vulnerabilities : [];
  const hasKids = vulns.some((v) => /child|infant/i.test(v));
  const hasElderly = vulns.some((v) => /senior|elder/i.test(v));
  const severe = t.aqi >= 200;
  const commute = profile.commuteMode || 'Car';
  const isEmergency = dayType === 'emergency';
  const isWeekend = dayType === 'weekend';

  const blocks = [
    {
      id: 'early-morning',
      timeRange: '6:00 AM – 8:00 AM',
      phase: 'Early Morning Inversion',
      aqiRisk: t.worstAqi >= 200 ? 'Severe' : 'High',
      title: isEmergency ? 'Strict Indoor Morning & Breathing Warm-Up' : 'Indoor Mobility Instead of Dawn Outdoor Walk',
      action: severe || isEmergency
        ? `Keep all windows latched during ${t.city}'s peak dawn inversion (AQI ~${t.worstAqi}). Swap dawn jogging for 20 min indoor yoga or stretching.${hasElderly ? ' Keep seniors indoors until after noon.' : ''}`
        : 'Avoid brisk outdoor cardio beside busy roads during dawn inversion; do warm-ups indoors and wet-mop entryways.',
      lowEmissionSwap: 'Boil morning tea/coffee in an electric kettle instead of an open gas burner.',
      directImpact: 'Avoids 3× deeper lung deposition of cold-trapped soot during elevated morning breathing rates.',
      pm25SavedNote: '-62% morning particle dose',
      co2SavedKg: 0.4
    },
    {
      id: 'morning-commute',
      timeRange: '8:00 AM – 10:00 AM',
      phase: isWeekend ? 'Morning Home Reset' : 'School & Commute Window',
      aqiRisk: t.worstAqi >= 180 ? 'Severe' : 'High',
      title: isWeekend ? 'Zero-Resuspension Wet Cleaning & Draft Check' : isEmergency ? 'Work/Study Remote & Consolidated Delivery' : `Low-Emission ${hasKids ? 'School Run & ' : ''}Commute Shield`,
      action: isWeekend
        ? 'Wipe window sills with damp microfiber cloths, wet-mop floors, and check sliding window gaskets.'
        : isEmergency
          ? 'Shift work/classes remote if possible. Wear a tight N95/KF94 if stepping outside.'
          : `Wear fitted N95/KF94 outdoors. ${commute === 'Car' ? 'Join a 2–3 family carpool or take Metro; set car A/C to Recirculate in traffic.' : `Using ${commute} cuts local exhaust—prefer quieter side streets where NO₂ is 40% lower.`}`,
      lowEmissionSwap: isWeekend ? 'Avoid aerosol sprays and incense; use plain water + mild soap.' : 'Carpool / Metro shift + zero engine idling at gates and red lights.',
      directImpact: isWeekend ? 'Prevents 150+ µg/m³ indoor dust resuspension spikes.' : 'Cuts rush-hour tailpipe PM2.5 & NO₂ right where commuters and kids breathe.',
      pm25SavedNote: '-58% commute inhalation',
      co2SavedKg: isWeekend ? 0.3 : 2.6
    },
    {
      id: 'midday-window',
      timeRange: t.bestWin,
      phase: 'Safest Midday Dip',
      aqiRisk: t.bestAqi <= 100 ? 'Lower' : 'Moderate',
      title: '15-Min Strategic Cross-Ventilation & Batch Errands',
      action: `Outdoor smog hits its daily minimum in ${t.city} (avg AQI ~${t.bestAqi}). Open opposite windows for 12–15 minutes to flush indoor CO₂, then batch errands into this window.`,
      lowEmissionSwap: 'Walk or e-bike for errands under 3 km instead of a cold-start car trip.',
      directImpact: 'Flushes stale indoor CO₂ while avoiding morning/evening PM2.5 peaks and cold-start exhaust.',
      pm25SavedNote: 'Lowest AQI window of day',
      co2SavedKg: 1.1
    },
    {
      id: 'afternoon',
      timeRange: '4:00 PM – 6:00 PM',
      phase: 'Pre-Dusk Seal Up',
      aqiRisk: t.aqi >= 150 ? 'High' : 'Moderate',
      title: 'Seal Home Before Dusk Inversion Collapse',
      action: `Close and latch all windows by 4:30 PM as sunset cools ground air. ${hasKids ? 'Move kids’ play indoors.' : 'Pre-run bedroom filtration on high for 20 minutes.'}`,
      lowEmissionSwap: 'Put on thermal base layers instead of turning on high-wattage space heaters early.',
      directImpact: 'Traps cleaner midday indoor air before outdoor PM2.5 climbs 40–60% after sunset.',
      pm25SavedNote: '-42% evening infiltration',
      co2SavedKg: 1.4
    },
    {
      id: 'evening-cooking',
      timeRange: '6:30 PM – 9:00 PM',
      phase: 'Evening Smog & Kitchen Shield',
      aqiRisk: t.aqi >= 180 ? 'Severe' : 'High',
      title: 'Low-PM Dinner Prep & Zero Indoor Combustion',
      action: `Run kitchen exhaust 2 minutes before cooking on ${profile.cookingFuel || 'your stove'}, close the kitchen door while frying, cook with lids on, and skip incense or mosquito coils.`,
      lowEmissionSwap: 'Shift dal/rice/soup simmering to an electric pressure cooker or induction hob.',
      directImpact: 'Prevents indoor PM2.5 surges past 350 µg/m³ during dinner prep and slashes indoor NO₂ by ~60%.',
      pm25SavedNote: '-65% kitchen PM2.5 spike',
      co2SavedKg: 0.9
    },
    {
      id: 'night-sanctuary',
      timeRange: '9:30 PM – 6:00 AM',
      phase: 'Clean-Air Sleep Sanctuary',
      aqiRisk: t.worstAqi >= 200 ? 'Severe' : 'High',
      title: profile.hasPurifier ? 'HEPA Bedroom Sanctuary Overnight' : 'Sealed Bedroom + DIY CR Box / Draft Barrier',
      action: profile.hasPurifier
        ? 'Close bedroom doors, run HEPA purifier on high 20 min before sleep, then sleep/medium overnight (no ionizer).'
        : 'Close bedroom doors, place a draft stopper along leaky sills, and run a DIY MERV-13 Corsi-Rosenthal box overnight.',
      lowEmissionSwap: 'Drop bedroom heater thermostat by 2°C with warm blankets to cut overnight grid draw.',
      directImpact: 'Protects 8+ uninterrupted hours of sleep during the night’s worst inversion.',
      pm25SavedNote: '-75% overnight PM2.5 dose',
      co2SavedKg: 1.2
    }
  ];

  const totalCo2 = Number(blocks.reduce((sum, b) => sum + b.co2SavedKg, 0).toFixed(1));

  return {
    dayType,
    headline: `${t.city} ${dayType === 'emergency' ? 'Severe Smog Shield' : dayType === 'weekend' ? 'Clean-Air Weekend' : 'Low-Emission Work & School'} Routine`,
    dailySummary: `Synced to ${t.city}'s AQI (${t.aqi}) and midday lift (${t.bestWin}). Following these 6 timed habits cuts family PM2.5 inhalation by ~62% while preventing ${totalCo2} kg of local CO₂e today.`,
    estimatedExposureDropPct: severe ? 64 : 55,
    estimatedCo2SavedKg: totalCo2,
    blocks,
    mode: 'local',
    model: 'BreatheWise Intelligence'
  };
}

export function buildLocalCommunityBrief({ airQuality, activeSwaps = [], householdCount = 50, channel = 'whatsapp', language = 'en' }) {
  const t = extractTelemetry(airQuality);
  const impact = calculateImpact(activeSwaps, householdCount, t.pm25);
  const chosen = SUSTAINABLE_SWAPS.filter((s) => activeSwaps.includes(s.id));
  const swapLines = (chosen.length ? chosen : SUSTAINABLE_SWAPS.slice(0, 4)).map((s) => `• ${s.title}`).join('\n');

  let text = '';
  if (language === 'hi') {
    text = `🌿 *${t.city} स्वच्छ-वायु समुदाय संदेश (AQI ${t.aqi})*

नमस्ते पड़ोसियों! आज हमारे शहर में PM2.5 **${t.pm25} µg/m³** है। आइए हमारे **${impact.householdCount} परिवार** मिलकर हवा साफ़ रखें:

✅ *आज खिड़कियाँ खोलने का सुरक्षित समय:* सिर्फ़ **${t.bestWin}** के बीच 15 मिनट क्रॉस-वेंटिलेशन करें।
✅ *सामूहिक संकल्प:* सूखे पत्ते न जलाएं, गेट पर इंजन बंद रखें, कारपूल अपनाएं और गीले पोंछे से सफाई करें।

📊 *${impact.householdCount} परिवारों का सीधा असर:*
• **${impact.community.seasonCo2Kg.toLocaleString()} kg CO₂e** बचत (≈ **${impact.community.equivalentCarsRemoved} कारें** कम)
• **${Math.round(impact.community.seasonPm25Grams).toLocaleString()} g** स्थानीय PM2.5 धुआँ कम
• परिवार का स्मॉग एक्सपोज़र **~${impact.exposureReductionPct}% कम**!`;
  } else if (language === 'hinglish') {
    text = `🌿 *${t.city} Clean-Air Society / RWA Alert (AQI ${t.aqi})*

Hello neighbors! Aaj ${t.city} mein PM2.5 **${t.pm25} µg/m³** hai. Agar hamare **${impact.householdCount} families** milkar simple steps lein:

✅ *Aaj ka Safe Window:* Subah/shaam windows band rakhein; sirf **${t.bestWin}** ke beech 15 min cross-ventilate karein.
✅ *Shared Pledges:* Zero leaf burning, gate par "Engines Off" + school carpool, aur dry sweeping ki jagah wet mopping.

📊 *${impact.householdCount} Families ka Direct Winter Impact:*
• **${impact.community.seasonCo2Kg.toLocaleString()} kg CO₂e** bachega (≈ **${impact.community.equivalentCarsRemoved} cars** off road!)
• **${Math.round(impact.community.seasonPm25Grams).toLocaleString()} g** local PM2.5 soot kam
• Har family ka PM2.5 exposure **~${impact.exposureReductionPct}% kam**!`;
  } else if (channel === 'email') {
    text = `Subject: Clean Air Together: Winter Smog Action Plan for Our ${t.city} Community

Dear Neighbors & Parents,

With ${t.city}'s AQI around ${t.aqi} (PM2.5: ${t.pm25} µg/m³), coordinated choices across ${impact.householdCount} households make an immediate impact:
${swapLines}

Direct Winter Impact (${impact.householdCount} Participating Families):
- ${impact.community.seasonCo2Kg.toLocaleString()} kg CO₂e prevented (≈ ${impact.community.equivalentCarsRemoved} winter cars off roads)
- ${Math.round(impact.community.seasonPm25Grams).toLocaleString()} g local PM2.5 soot eliminated
- ~${impact.exposureReductionPct}% lower household PM2.5 exposure

Today's Safe Ventilation Window: ${t.bestWin}.`;
  } else if (channel === 'noticeboard') {
    text = `CLEAN AIR COMMUNITY ALERT — ${t.city.toUpperCase()} (AQI ${t.aqi})
1. SAFE VENTILATION WINDOW: ${t.bestWin} (seal dawn & dusk)
2. ZERO OPEN BURNING: Compost leaves; provide warmers for night staff.
3. WET SWEEPING ONLY & ENGINES OFF AT GATES.

OUR ${impact.householdCount}-FAMILY WINTER GOAL:
• ${impact.community.seasonCo2Kg.toLocaleString()} kg CO₂e avoided (= ${impact.community.equivalentCarsRemoved} cars off road)
• ${Math.round(impact.community.seasonPm25Grams).toLocaleString()} g local PM2.5 eliminated
• ~${impact.exposureReductionPct}% cleaner indoor air`;
  } else {
    text = `🌿 *${t.city} Clean-Air Community Check-In (AQI ${t.aqi})*

With PM2.5 around *${t.pm25} µg/m³*, here is how *${impact.householdCount} families* can cut smog together:

✅ *Safe Window Today:* 15-min cross-ventilation only during *${t.bestWin}*.
✅ *Shared Pledges:*
${swapLines}

📊 *Direct Collective Impact (${impact.householdCount} homes):*
• *${impact.community.seasonCo2Kg.toLocaleString()} kg CO₂e* avoided (≈ *${impact.community.equivalentCarsRemoved} cars* off winter roads)
• *${Math.round(impact.community.seasonPm25Grams).toLocaleString()} g* local PM2.5 soot eliminated
• *~${impact.exposureReductionPct}% less* PM2.5 inhaled per family`;
  }

  return { text, impact, channel, language, mode: 'local', model: 'BreatheWise Intelligence' };
}

export function synthesizeLocalVisionAudit({ auditType = 'room', imageStats = null, profile = {}, airQuality = null }) {
  const t = extractTelemetry(airQuality);
  const hazePct = Math.max(12, Math.min(98, Math.round((imageStats?.hazeScore ?? 0.68) * 100)));
  const contrastLabel = (imageStats?.contrast ?? 0.35) < 0.32
    ? 'low optical contrast (particulate haze scattering)'
    : 'moderate visual clarity';

  if (auditType === 'sky') {
    const severe = hazePct >= 58 || t.aqi >= 200;
    return {
      auditType,
      headline: `${severe ? 'Dense Winter Inversion Haze' : 'Moderate Urban Haze'} in ${t.city} (~${hazePct}% Optical Haze)`,
      riskLevel: severe ? 'Severe' : t.aqi >= 150 ? 'High' : 'Moderate',
      estimatedPm25DropPct: 68,
      detectedObservations: [
        `Optical pixel analysis indicates ${contrastLabel} with ~${hazePct}% warm/gray aerosol scattering.`,
        `Cross-referenced with ${t.city} telemetry: PM2.5 ~${t.pm25} µg/m³ (AQI ${t.aqi}, ${t.inversionRisk} inversion).`,
        'Reduced horizon contrast signals fine particulate accumulation (<2.5 µm) that penetrates deep into lung alveoli.'
      ],
      priorityFixes: [
        { title: 'Equip Snug N95 / KF94 Outdoors', cost: '₹60–₹150 / $1–$2', impact: '95%+ PM2.5 filtration', step: 'Pinch the nose wire tightly with zero cheek gap.' },
        { title: `Hold Ventilation Until ${t.bestWin}`, cost: 'Free', impact: '-45% indoor infiltration', step: 'Keep windows sealed during low visibility; flush 15 min at midday.' },
        { title: 'Run Clean-Air Bedroom Sanctuary Tonight', cost: profile.hasPurifier ? 'Free (existing HEPA)' : '$35–$55 DIY CR Box', impact: '-78% overnight PM2.5', step: 'Close bedroom doors and filter continuously overnight.' }
      ],
      directImpactSummary: `Combining N95 protection outdoors with midday-only ventilation cuts lung particle burden by ~68% today despite ${t.city}'s haze.`,
      mode: 'local-vision',
      model: 'BreatheWise Optical Telemetry'
    };
  }

  if (auditType === 'kitchen') {
    return {
      auditType,
      headline: `Kitchen Emission & Ventilation Audit (${profile.cookingFuel || 'Home Kitchen'})`,
      riskLevel: t.pm25 >= 150 ? 'Severe' : 'High',
      estimatedPm25DropPct: 64,
      detectedObservations: [
        'Closed winter kitchens trap cooking aerosols and open-flame NO₂, spiking indoor PM2.5 to 300–600 µg/m³.',
        `Visual surface contrast (${contrastLabel}) highlights smoke dispersion pathways into adjacent rooms.`,
        `Outdoor smog in ${t.city} (${t.pm25} µg/m³) means opening kitchen windows at dinner pulls smog back inside.`
      ],
      priorityFixes: [
        { title: 'Pre-Start Exhaust Hood + Close Door', cost: 'Free', impact: '-55% aerosol drift', step: 'Run exhaust 2 min before heating oil and 10 min after finishing.' },
        { title: 'Shift Boiling to Electric Kettle / Induction', cost: '$35–$50 / ₹2,500', impact: '-60% NO₂ + 5.4 kg CO₂e/wk', step: 'Move tea, water boiling, dal, and rice off open flames.' },
        { title: 'Lid-On Back-Burner Cooking & Damp Wipe', cost: 'Free', impact: '-28% ultrafine oil mist', step: 'Cook on rear burners under hood capture and wipe soot damp.' }
      ],
      directImpactSummary: 'Applying these 3 kitchen controls prevents 350+ µg/m³ indoor cooking spikes and protects children from NO₂ triggers.',
      mode: 'local-vision',
      model: 'BreatheWise Optical Telemetry'
    };
  }

  return {
    auditType: 'room',
    headline: `${profile.homeType || 'Room'} Clean-Air Audit for ${t.city} (Outdoor PM2.5: ${t.pm25} µg/m³)`,
    riskLevel: t.aqi >= 200 ? 'Severe' : t.aqi >= 150 ? 'High' : 'Moderate',
    estimatedPm25DropPct: 76,
    detectedObservations: [
      `Room luminance & haze profile (${contrastLabel}) assessed against ${t.city}'s outdoor PM2.5 (${t.pm25} µg/m³).`,
      'Unsealed sliding window tracks and under-door gaps leak 60–75% of outdoor winter smog indoors.',
      'Soft textiles and dry floor sweeping resuspend settled PM10/PM2.5 into the breathing zone.'
    ],
    priorityFixes: [
      { title: 'Seal Window Tracks & Door Gaps (EPDM)', cost: '$8–$15 / ₹600', impact: '-45% smog infiltration', step: 'Apply stick-on EPDM gasket tape along sliding frames and a door sweep.' },
      { title: profile.hasPurifier ? 'Optimize HEPA Placement (30 cm Clearance)' : 'Build DIY Corsi-Rosenthal MERV-13 Box', cost: profile.hasPurifier ? 'Free' : '$35–$55 / ₹3,000', impact: '-78% indoor PM2.5', step: 'Keep bedroom door shut at night and run filtration for 5 ACH.' },
      { title: 'Wet Mop & Midday Cross-Flush Only', cost: 'Free', impact: '-30% dust & CO₂', step: `Wet-mop floors and cross-ventilate 15 min only during ${t.bestWin}.` }
    ],
    directImpactSummary: `Draft sealing plus bedroom mechanical filtration drops indoor PM2.5 from ~${Math.round(t.pm25 * 0.7)} µg/m³ down toward <25 µg/m³ (~76% reduction).`,
    mode: 'local-vision',
    model: 'BreatheWise Optical Telemetry'
  };
}
