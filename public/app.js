import { renderAqiGauge, renderHourlySmogChart, renderExposureComparison } from './charts.js';
import { Avatar3DStage, AmbientAtmosphere } from './avatar3d.js';
import { Room3DSimulator } from './room3d.js';
import { VoiceEngine } from './voiceEngine.js';
import { generateAndDownloadSmogPoster } from './posterGenerator.js';
import { t } from './i18n.js';

let heroAvatar = null;
let advisorAvatar = null;
let ambientAtmosphere = null;
let room3d = null;
let voiceEngine = null;

const STORAGE_KEYS = {
  profile: 'breathewise_profile_v1',
  city: 'breathewise_city_v1',
  swaps: 'breathewise_swaps_v1',
  routineDone: 'breathewise_routine_done_v1',
  language: 'breathewise_lang_v1',
  theme: 'breathewise_theme_v1'
};

const DEFAULT_PROFILE = {
  householdSize: 4,
  homeType: 'Apartment',
  commuteMode: 'Car',
  cookingFuel: 'LPG / Piped Gas',
  budget: 'Balanced',
  hasPurifier: false,
  vulnerabilities: ['Young Children / Infants', 'Elderly Parents (65+)']
};

const DEFAULT_SWAPS = ['school-carpool', 'electric-induction-cooking', 'zero-waste-burning'];

const state = {
  activeTab: 'overview',
  cities: [],
  selectedCity: loadJson(STORAGE_KEYS.city, 'delhi'),
  airQuality: null,
  profile: { ...DEFAULT_PROFILE, ...loadJson(STORAGE_KEYS.profile, {}) },
  iaqHacks: [],
  sustainableSwaps: [],
  activeSwaps: loadJson(STORAGE_KEYS.swaps, DEFAULT_SWAPS),
  householdCount: 50,
  briefChannel: 'whatsapp',
  dayType: 'workday',
  routine: null,
  routineDoneIds: new Set(loadJson(STORAGE_KEYS.routineDone, [])),
  iaqBudgetFilter: 'all',
  iaqCategoryFilter: 'all',
  chatHistory: [],
  chatBusy: false,
  language: loadJson(STORAGE_KEYS.language, 'en'),
  theme: loadJson(STORAGE_KEYS.theme, null),
  voiceAutoSpeak: true,
  visionAuditType: 'room',
  visionImageDataUrl: '',
  visionImageStats: null,
  commuteKm: 16,
  commuteMaskOn: true,
  sanctuaryTested: false,
  deferredInstallPrompt: null,
  serverHealth: null,
  sessionGeminiKey: sessionStorage.getItem('breathewise_gemini_key') || ''
};

function applyTheme(theme) {
  const resolved = theme === 'dark' || theme === 'light'
    ? theme
    : (window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ? 'dark' : 'light');
  state.theme = resolved;
  document.documentElement.dataset.theme = resolved;
  saveJson(STORAGE_KEYS.theme, resolved);
  const sun = document.getElementById('themeIconSun');
  const moon = document.getElementById('themeIconMoon');
  if (sun && moon) {
    sun.hidden = resolved === 'dark';
    moon.hidden = resolved !== 'dark';
  }
}

function setAiPrismActive(active) {
  document.getElementById('guardianBanner')?.classList.toggle('ai-active', active);
  document.getElementById('chatCard')?.classList.toggle('ai-active', active);
}

function renderIntelligenceBrief() {
  const container = document.getElementById('intelligenceBriefStrip');
  const aq = state.airQuality;
  if (!container || !aq) return;

  const p = state.profile;
  const aqi = aq.current.aqi;
  const best = aq.windows.bestWindow;
  const worst = aq.windows.worstWindow;
  const dropPct = Math.max(12, Math.round((1 - best.avgPm25 / Math.max(1, worst.avgPm25)) * 100));

  const rightNowHeadline = aqi >= 200
    ? 'Seal Home & Mask Outdoors'
    : aqi >= 150
      ? 'Limit Unprotected Outdoor Time'
      : aqi >= 100
        ? 'Protect Sensitive Air Routes'
        : 'Safe for Fresh Outdoor Air';

  const rightNowDetail = aqi >= 200
    ? `${aq.city.name} is under ${aq.current.inversionRisk.toLowerCase()} thermal inversion (PM2.5 ${aq.current.pm25} µg/m³). Keep windows latched.`
    : `${aq.city.name} PM2.5 is ${aq.current.pm25} µg/m³ (${aq.current.category}). ${aq.current.outdoorGuidance}`;

  const topSwitchHeadline = !p.hasPurifier
    ? 'Build a DIY Corsi-Rosenthal Box'
    : p.commuteMode === 'Car'
      ? 'Shift 4 Commutes to Transit / Carpool'
      : 'Induction + Pre-Start Exhaust Hood';

  const topSwitchDetail = !p.hasPurifier
    ? 'Cuts bedroom PM2.5 by up to 78% overnight for ~20% the cost of a commercial HEPA unit.'
    : p.commuteMode === 'Car'
      ? 'Avoids 18.4 kg CO₂e/week and cuts peak-hour gate-side NO₂ inhalation.'
      : 'Prevents hidden 350+ µg/m³ indoor kitchen spikes during winter dinner prep.';

  container.innerHTML = `
    <div class="intel-tile">
      <span class="intel-kicker">Right Now</span>
      <span class="intel-headline">${escapeHtml(rightNowHeadline)}</span>
      <span class="intel-detail">${escapeHtml(rightNowDetail)}</span>
    </div>
    <div class="intel-tile">
      <span class="intel-kicker">Cleanest Window</span>
      <span class="intel-headline mono">${escapeHtml(best.label)}</span>
      <span class="intel-detail">PM2.5 dips ~${dropPct}% from dawn peak (~${best.avgPm25} µg/m³). Best slot for 15-min cross-ventilation.</span>
    </div>
    <div class="intel-tile">
      <span class="intel-kicker">Highest-Impact Move</span>
      <span class="intel-headline">${escapeHtml(topSwitchHeadline)}</span>
      <span class="intel-detail">${escapeHtml(topSwitchDetail)}</span>
    </div>
  `;
}

// ---------------- Helpers ----------------

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota issues
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Safe lightweight Markdown renderer (escapes HTML first to prevent XSS).
 */
function renderMarkdown(md) {
  const escaped = escapeHtml(md || '');
  const lines = escaped.split(/\r?\n/);
  const html = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) { html.push('</ul>'); inUl = false; }
    if (inOl) { html.push('</ol>'); inOl = false; }
  };

  const inline = (s) =>
    s
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeLists();
      continue;
    }
    if (line.startsWith('#### ')) {
      closeLists();
      html.push(`<h4>${inline(line.slice(5))}</h4>`);
    } else if (line.startsWith('### ')) {
      closeLists();
      html.push(`<h3>${inline(line.slice(4))}</h3>`);
    } else if (line.startsWith('&gt; ')) {
      closeLists();
      html.push(`<blockquote>${inline(line.slice(5))}</blockquote>`);
    } else if (/^[-*•]\s+/.test(line)) {
      if (inOl) { html.push('</ol>'); inOl = false; }
      if (!inUl) { html.push('<ul>'); inUl = true; }
      html.push(`<li>${inline(line.replace(/^[-*•]\s+/, ''))}</li>`);
    } else if (/^\d+\.\s+/.test(line)) {
      if (inUl) { html.push('</ul>'); inUl = false; }
      if (!inOl) { html.push('<ol>'); inOl = true; }
      html.push(`<li>${inline(line.replace(/^\d+\.\s+/, ''))}</li>`);
    } else {
      closeLists();
      html.push(`<p>${inline(line)}</p>`);
    }
  }
  closeLists();
  return html.join('');
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
}

async function apiGet(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json();
}

async function apiPost(path, body) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function computeClientImpact() {
  const active = state.sustainableSwaps.filter((s) => state.activeSwaps.includes(s.id));
  const currentPm25 = state.airQuality?.current?.pm25 ?? 180;
  const households = Math.max(1, state.householdCount || 1);
  const WINTER_WEEKS = 14;

  const weeklyCo2 = active.reduce((sum, s) => sum + s.co2KgPerWeek, 0);
  const weeklyPm25g = active.reduce((sum, s) => sum + s.pm25GramsPerWeek, 0);
  const weeklyNoxg = active.reduce((sum, s) => sum + s.noxGramsPerWeek, 0);

  // Add bonus exposure reduction for completed daily routine tasks today (up to +18%)
  const routineBonusPct = Math.min(18, state.routineDoneIds.size * 3);
  const rem = active.reduce((r, s) => r * (1 - s.exposureReductionPct / 100), 1);
  const rawExposureDrop = (1 - rem * (1 - routineBonusPct / 100)) * 100;
  const exposureReductionPct = Math.min(85, Math.round(rawExposureDrop));
  const effectivePm25 = Math.max(8, Math.round(currentPm25 * (1 - exposureReductionPct / 100)));
  const avoidedCigsPerMonth = Number(((currentPm25 / 22) * (exposureReductionPct / 100) * 30).toFixed(1));

  const seasonCo2Community = weeklyCo2 * WINTER_WEEKS * households;
  const seasonPm25Community = weeklyPm25g * WINTER_WEEKS * households;
  const equivalentCars = Number((seasonCo2Community / 532).toFixed(1));
  const equivalentTrees = Math.round(seasonCo2Community / 21);

  return {
    activeCount: active.length,
    baselinePm25: Math.round(currentPm25),
    effectivePm25,
    exposureReductionPct,
    avoidedCigsPerMonth,
    weeklyCo2: Number(weeklyCo2.toFixed(1)),
    weeklyPm25g: Number(weeklyPm25g.toFixed(1)),
    weeklyNoxg: Number(weeklyNoxg.toFixed(1)),
    seasonCo2Family: Number((weeklyCo2 * WINTER_WEEKS).toFixed(1)),
    seasonCo2Community: Number(seasonCo2Community.toFixed(0)),
    seasonPm25Community: Math.round(seasonPm25Community),
    equivalentCars,
    equivalentTrees
  };
}

// ---------------- Rendering ----------------

function updateEngineStatusUI() {
  const dot = document.getElementById('aiStatusDot');
  const label = document.getElementById('aiStatusLabel');
  const sub = document.getElementById('chatEngineSub');
  const note = document.getElementById('serverEngineStatusNote');

  const hasLive = Boolean(state.sessionGeminiKey || state.serverHealth?.geminiConfiguredOnServer);
  dot.className = hasLive ? 'status-dot' : 'status-dot local';
  label.textContent = hasLive ? 'Gemini Live' : 'Local AI';
  sub.textContent = hasLive
    ? `Powered by Google Gemini (${state.serverHealth?.defaultGeminiModel || 'gemini-2.5-flash'}) + live context`
    : 'Powered by BreatheWise Local Intelligence (add Gemini API key anytime in top-right)';
  note.textContent = state.serverHealth?.geminiConfiguredOnServer
    ? 'Server status: GEMINI_API_KEY is already configured in your server environment.'
    : 'Server status: No server GEMINI_API_KEY detected — paste a session key above or add it to .env.';
}

function updateProfileUI() {
  const p = state.profile;
  const vulnShort = p.vulnerabilities?.length ? ` · ${p.vulnerabilities.length} sensitive` : '';
  document.getElementById('profileSummaryLabel').textContent = `Family of ${p.householdSize}${vulnShort}`;

  // Populate modal inputs
  document.getElementById('profHouseholdSize').value = p.householdSize;
  document.getElementById('profHomeType').value = p.homeType;
  document.getElementById('profCommute').value = p.commuteMode;
  document.getElementById('profCooking').value = p.cookingFuel;
  document.getElementById('profBudget').value = p.budget;
  document.getElementById('profPurifier').value = p.hasPurifier ? 'yes' : 'no';

  document.querySelectorAll('#profVulnChecks input[type="checkbox"]').forEach((cb) => {
    cb.checked = (p.vulnerabilities || []).includes(cb.value);
  });

  renderAdvisorContext();
}

function applyLanguage(lang) {
  state.language = ['en', 'hi', 'hinglish'].includes(lang) ? lang : 'en';
  saveJson(STORAGE_KEYS.language, state.language);
  voiceEngine?.setLanguage(state.language);

  document.querySelectorAll('#langSwitcher button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lang === state.language);
  });

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    el.textContent = t(state.language, key);
  });

  const chatInput = document.getElementById('chatInput');
  if (chatInput) chatInput.placeholder = t(state.language, 'chatPlaceholder');

  const voiceAutoLabel = document.getElementById('voiceAutoLabel');
  if (voiceAutoLabel) {
    voiceAutoLabel.textContent = t(state.language, state.voiceAutoSpeak ? 'voiceOn' : 'voiceOff');
  }

  renderAdvisorContext();
  if (!state.chatHistory.length) renderChatMessages();
}

function setAvatarSpeech(html, { speak = false } = {}) {
  const bubble = document.getElementById('avatarSpeechBubble');
  if (!bubble) return;
  bubble.innerHTML = html;
  bubble.classList.remove('pop');
  void bubble.offsetWidth; // trigger reflow for pop animation
  bubble.classList.add('pop');
  if (speak && voiceEngine && state.voiceAutoSpeak) {
    voiceEngine.speak(html, { maxChars: 240 });
  }
}

function syncAvatarsWithTelemetry() {
  const aq = state.airQuality;
  if (!aq) return;
  const impact = computeClientImpact();
  const payload = {
    aqi: aq.current.aqi,
    color: aq.current.color,
    exposureReduction: impact.exposureReductionPct
  };
  heroAvatar?.setTelemetry(payload);
  advisorAvatar?.setTelemetry(payload);
  ambientAtmosphere?.setState(aq.current.aqi, impact.exposureReductionPct);
  room3d?.setOutdoorPm25(aq.current.pm25);

  const badge = document.getElementById('avatarShieldStatus');
  if (badge) {
    badge.textContent = `-${impact.exposureReductionPct}% PM2.5 Shield`;
  }
}

function triggerAvatarAction(action, customSpeech = null, { speak = false } = {}) {
  const aq = state.airQuality;
  const city = aq?.city?.name || 'your city';
  const aqi = aq?.current?.aqi ?? 200;
  const pm25 = aq?.current?.pm25 ?? 160;
  const bestWin = aq?.windows?.bestWindow?.label || '1:00 PM – 4:00 PM';
  const impact = computeClientImpact();

  heroAvatar?.triggerAction(action);
  advisorAvatar?.triggerAction(action);

  // Visual pulse on clicked action button
  document.querySelectorAll('.action-btn').forEach((b) => {
    b.classList.toggle('firing', b.dataset.avatarAction === action);
  });
  setTimeout(() => {
    document.querySelectorAll('.action-btn.firing').forEach((b) => b.classList.remove('firing'));
  }, 1400);

  if (customSpeech) {
    setAvatarSpeech(customSpeech, { speak });
    return;
  }

  const linesByLang = {
    en: {
      mask: `<strong>N95 Seal Equipped!</strong> At ${escapeHtml(city)}'s AQI ${aqi} (PM2.5 ${pm25} µg/m³), a snug N95/KF94 blocks <strong>95%+ of fine winter soot</strong> during commutes and school drop-offs.`,
      purify: `<strong>HEPA Vortex Sweep!</strong> Running a bedroom HEPA purifier or DIY Corsi-Rosenthal box drops indoor PM2.5 by <strong>~75–80%</strong>—giving lungs 8+ hours of clean overnight recovery.`,
      ventilate: `<strong>Midday Fresh Breeze!</strong> Keep windows sealed during dawn/dusk inversions and cross-ventilate for 15 min only during <strong>${escapeHtml(bestWin)}</strong> to flush indoor CO₂ safely.`,
      celebrate: `<strong>Eco Impact Boost!</strong> Your ${impact.activeCount} sustainable choice(s) cut family exposure by <strong>${impact.exposureReductionPct}%</strong> and avoid <strong>${impact.seasonCo2Family} kg CO₂e</strong> this winter!`,
      wave: `Hi! I'm tracking <strong>${escapeHtml(city)} (AQI ${aqi})</strong>. Tap <strong>Talk to Aero</strong> or try the <strong>3D Home Simulator</strong> to test clean-air hacks!`
    },
    hi: {
      mask: `<strong>N95 मास्क सुरक्षा चालू!</strong> ${escapeHtml(city)} में AQI ${aqi} (PM2.5 ${pm25} µg/m³) पर फिटेड N95 मास्क <strong>95%+ बारीक स्मॉग कणों</strong> को रोकता है।`,
      purify: `<strong>HEPA सफ़ाई भँवर!</strong> बेडरूम में HEPA या DIY Corsi-Rosenthal बॉक्स चलाने से अंदर का PM2.5 <strong>~75–80% घटता है</strong> और रात भर फेफड़ों को आराम मिलता है।`,
      ventilate: `<strong>दोपहर की ताज़ा हवा!</strong> सुबह-शाम खिड़कियाँ बंद रखें और सिर्फ़ <strong>${escapeHtml(bestWin)}</strong> के बीच 15 मिनट क्रॉस-वेंटिलेशन करें।`,
      celebrate: `<strong>शानदार इको असर!</strong> आपके ${impact.activeCount} स्वच्छ विकल्प परिवार का एक्सपोज़र <strong>${impact.exposureReductionPct}% कम</strong> कर रहे हैं और <strong>${impact.seasonCo2Family} kg CO₂e</strong> बचा रहे हैं!`,
      wave: `नमस्ते! मैं <strong>${escapeHtml(city)} (AQI ${aqi})</strong> पर नज़र रख रहा हूँ। मुझसे बात करने के लिए <strong>Aero से बोलें</strong> दबाएँ!`
    },
    hinglish: {
      mask: `<strong>N95 Seal Ready!</strong> ${escapeHtml(city)} ke AQI ${aqi} (PM2.5 ${pm25} µg/m³) par tight N95 mask commute ke dauran <strong>95%+ winter soot</strong> rok deta hai!`,
      purify: `<strong>HEPA Vortex Sweep!</strong> Bedroom mein HEPA purifier ya DIY CR Box chalane se indoor PM2.5 <strong>~75–80% drop</strong> hota hai.`,
      ventilate: `<strong>Midday Fresh Hawa!</strong> Subah aur shaam windows seal rakhein, sirf <strong>${escapeHtml(bestWin)}</strong> ke beech 15 min cross-ventilate karein.`,
      celebrate: `<strong>Eco Impact Boost!</strong> Aapke ${impact.activeCount} smart choices family exposure ko <strong>${impact.exposureReductionPct}% kam</strong> aur <strong>${impact.seasonCo2Family} kg CO₂e</strong> save kar rahe hain!`,
      wave: `Hello! Main <strong>${escapeHtml(city)} (AQI ${aqi})</strong> track kar raha hoon. <strong>Aero se Bolo</strong> dabayein ya <strong>3D Home Simulator</strong> try karein!`
    }
  };

  const set = linesByLang[state.language] || linesByLang.en;
  setAvatarSpeech(set[action] || set.wave, { speak });
}

function computeSmogReadinessScore() {
  const p = state.profile;
  const filtrationPts = p.hasPurifier || state.sanctuaryTested ? 25 : 8;
  const routinePts = Math.min(25, Math.round((state.routineDoneIds.size / 6) * 25));
  const swapPts = Math.min(30, state.activeSwaps.length * 6);
  const lifestylePts =
    10 +
    (p.cookingFuel !== 'LPG / Piped Gas' && p.cookingFuel !== 'Solid Fuel / Biomass' ? 5 : 0) +
    (p.commuteMode !== 'Car' ? 5 : 0);

  const score = Math.min(100, filtrationPts + routinePts + swapPts + lifestylePts);
  const tier =
    score >= 85 ? 'Resilient' : score >= 70 ? 'Protected' : score >= 48 ? 'Adapting' : 'Vulnerable';
  const color = score >= 85 ? '#30d158' : score >= 70 ? '#0a84ff' : score >= 48 ? '#ff9f0a' : '#ff453a';
  return { score, tier, color, filtrationPts, routinePts, swapPts, lifestylePts };
}

function renderReadinessRing() {
  const wrap = document.getElementById('readinessRingWrap');
  if (!wrap) return;
  const r = computeSmogReadinessScore();
  const radius = 31;
  const circ = 2 * Math.PI * radius;
  const offset = circ * (1 - r.score / 100);

  wrap.innerHTML = `
    <svg viewBox="0 0 78 78" class="readiness-svg" role="img" aria-label="Smog Readiness Score ${r.score} out of 100">
      <circle cx="39" cy="39" r="${radius}" fill="none" stroke="rgba(128,128,128,0.18)" stroke-width="7"/>
      <circle cx="39" cy="39" r="${radius}" fill="none" stroke="${r.color}" stroke-width="7" stroke-linecap="round"
        stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
        transform="rotate(-90 39 39)"/>
      <text x="39" y="43" text-anchor="middle" fill="currentColor" font-size="19" font-weight="800" font-family="var(--font-mono)">${r.score}</text>
    </svg>
    <div class="readiness-meta">
      <span class="intel-kicker" style="color:${r.color};">${escapeHtml(r.tier)}</span>
      <strong>Smog Readiness</strong>
      <small>Score / 100 · Live</small>
    </div>
  `;
}

function renderCommuteComparator() {
  const grid = document.getElementById('commuteCompareRows');
  const lbl = document.getElementById('commuteKmLabel');
  if (!grid) return;

  const km = state.commuteKm || 16;
  const pm25 = state.airQuality?.current?.pm25 ?? 180;
  const maskFactor = state.commuteMaskOn ? 0.12 : 1.0;
  if (lbl) lbl.textContent = `${km} km / day`;

  // 5 workdays * 14 winter weeks = 70 commute days
  const WINTER_DAYS = 70;
  const modes = [
    {
      name: 'Solo Petrol Car',
      tag: 'Baseline',
      co2PerKm: 0.175,
      fuelInrPerKm: 9.2,
      // avg 25 km/h -> duration hours; rest breathing 0.55 m3/h; cabin 0.78x outdoor PM2.5
      inhaledUgPerTrip: pm25 * 0.78 * (km / 24) * 0.55 * maskFactor,
      barColor: '#ff453a'
    },
    {
      name: '3-Family Carpool',
      tag: 'Easy Swap',
      co2PerKm: 0.058,
      fuelInrPerKm: 3.1,
      inhaledUgPerTrip: pm25 * 0.78 * (km / 24) * 0.55 * maskFactor,
      barColor: '#ff9f0a'
    },
    {
      name: 'Metro / Electric Bus',
      tag: 'Best Overall',
      co2PerKm: 0.028,
      fuelInrPerKm: 2.5,
      // filtered AC coach 0.48x outdoor PM2.5
      inhaledUgPerTrip: pm25 * 0.48 * (km / 28) * 0.55 * maskFactor,
      barColor: '#30d158',
      best: true
    },
    {
      name: 'E-Bike (Midday Window)',
      tag: 'Zero Tailpipe',
      co2PerKm: 0.008,
      fuelInrPerKm: 0.6,
      // midday dip ~0.65x outdoor PM2.5, light pedaling 0.9 m3/h
      inhaledUgPerTrip: pm25 * 0.65 * (km / 20) * 0.9 * maskFactor,
      barColor: '#0a84ff'
    }
  ];

  const baseCo2Winter = modes[0].co2PerKm * km * WINTER_DAYS;
  const baseFuelWinter = modes[0].fuelInrPerKm * km * WINTER_DAYS;

  grid.innerHTML = modes
    .map((m) => {
      const co2Winter = Math.round(m.co2PerKm * km * WINTER_DAYS);
      const savedInr = Math.max(0, Math.round(baseFuelWinter - m.fuelInrPerKm * km * WINTER_DAYS));
      const co2Pct = Math.max(5, Math.round((co2Winter / Math.max(1, baseCo2Winter)) * 100));
      const inhaled = m.inhaledUgPerTrip.toFixed(1);
      return `
        <div class="commute-tile ${m.best ? 'best-choice' : ''}">
          <div class="commute-head">
            <strong>${escapeHtml(m.name)}</strong>
            <span class="badge ${m.best ? 'free' : ''}">${escapeHtml(m.tag)}</span>
          </div>
          <div class="commute-stat"><span>Inhaled PM2.5 / trip</span><strong>${inhaled} µg</strong></div>
          <div class="commute-stat"><span>Winter CO₂e (14 wks)</span><strong>${co2Winter} kg</strong></div>
          <div class="commute-stat"><span>Winter Fuel Saved</span><strong class="text-good">₹${savedInr.toLocaleString()}</strong></div>
          <div class="commute-bar-track"><div class="commute-bar-fill" style="width:${co2Pct}%; background:${m.barColor};"></div></div>
        </div>
      `;
    })
    .join('');
}

function renderOverview() {
  const aq = state.airQuality;
  if (!aq) return;

  syncAvatarsWithTelemetry();
  renderIntelligenceBrief();
  renderReadinessRing();
  renderCommuteComparator();

  document.body.dataset.aqiLevel = aq.current.level || 'moderate';
  document.getElementById('heroCityName').textContent = aq.city.name;
  document.getElementById('heroCityRegion').textContent = aq.city.region;
  document.getElementById('heroInversionBadge').textContent = `${aq.current.inversionRisk} Inversion`;
  document.getElementById('telemetrySourcePill').textContent = aq.sourceLabel;

  document.getElementById('aqiGaugeContainer').innerHTML = renderAqiGauge(
    aq.current.aqi,
    aq.current.color,
    aq.current.category,
    aq.current.pm25
  );

  const impact = computeClientImpact();
  const cigEl = document.getElementById('cigCallout');
  if (aq.current.aqi <= 50) {
    cigEl.className = 'cig-callout good';
    cigEl.innerHTML = `<strong>Clean Air Day:</strong> Outdoor PM2.5 is low (${aq.current.pm25} µg/m³). Great time to cross-ventilate and enjoy outdoor movement.`;
  } else {
    cigEl.className = 'cig-callout';
    cigEl.innerHTML = `<strong>Health Context:</strong> Unprotected outdoor exposure today ≈ <strong>${aq.current.cigarettesPerDay} cigarettes/day</strong>. Your active choices cut family PM2.5 intake by <strong>~${impact.exposureReductionPct}%</strong>.`;
  }

  // 24h Hourly Smog Chart
  const chartContainer = document.getElementById('hourlyChartContainer');
  chartContainer.innerHTML = renderHourlySmogChart(aq.hourly, aq.windows);
  attachChartTooltip(chartContainer);

  // Best & Worst windows
  document.getElementById('bestWindowTime').textContent = aq.windows.bestWindow.label;
  document.getElementById('bestWindowSub').textContent = `Avg AQI ${aq.windows.bestWindow.avgAqi} · PM2.5 ~${aq.windows.bestWindow.avgPm25} µg/m³`;
  document.getElementById('worstWindowTime').textContent = aq.windows.worstWindow.label;
  document.getElementById('worstWindowSub').textContent = `Avg AQI ${aq.windows.worstWindow.avgAqi} · PM2.5 ~${aq.windows.worstWindow.avgPm25} µg/m³`;

  // Pollutants
  const pollutants = [
    { name: 'PM2.5', val: aq.current.pm25, unit: 'µg/m³' },
    { name: 'PM10', val: aq.current.pm10, unit: 'µg/m³' },
    { name: 'NO₂', val: aq.current.no2, unit: 'µg/m³' },
    { name: 'O₃', val: aq.current.o3, unit: 'µg/m³' },
    { name: 'CO', val: aq.current.co, unit: 'µg/m³' },
    { name: 'Wind', val: aq.current.windKmh, unit: 'km/h' }
  ];
  document.getElementById('pollutantGrid').innerHTML = pollutants
    .map(
      (p) => `
      <div class="pollutant-box">
        <div class="pollutant-name">${p.name}</div>
        <div class="pollutant-val">${p.val}</div>
        <div class="pollutant-unit">${p.unit}</div>
      </div>`
    )
    .join('');

  // Primary local drivers
  document.getElementById('primarySourcesChips').innerHTML =
    `<span class="text-muted" style="font-size:0.78rem; font-weight:700;">Local Smog Drivers:</span>` +
    (aq.city.primarySources || []).map((s) => `<span class="chip">${escapeHtml(s)}</span>`).join('');

  // 3 Guidance Cards
  const p = state.profile;
  const vulnText = p.vulnerabilities?.length
    ? `Extra caution active for ${p.vulnerabilities.join(', ')}.`
    : 'Balanced guidance for general urban households.';

  document.getElementById('guidanceCards').innerHTML = `
    <div class="guidance-tile">
      <h4>Mask &amp; Commute Shield</h4>
      <p>${escapeHtml(aq.current.maskGuidance)} ${escapeHtml(vulnText)}</p>
    </div>
    <div class="guidance-tile">
      <h4>Window &amp; Ventilation Rule</h4>
      <p>${escapeHtml(aq.current.ventilationGuidance)}</p>
    </div>
    <div class="guidance-tile">
      <h4>Outdoor Movement Guidance</h4>
      <p>${escapeHtml(aq.current.outdoorGuidance)}</p>
    </div>
  `;

  // Exposure bar comparison
  document.getElementById('overviewExposureBars').innerHTML = renderExposureComparison(
    impact.baselinePm25,
    impact.effectivePm25,
    impact.exposureReductionPct
  );
}

function attachChartTooltip(container) {
  const tip = container.querySelector('#hourlyChartTooltip');
  if (!tip) return;
  container.querySelectorAll('.chart-point').forEach((pt) => {
    pt.addEventListener('mouseenter', () => {
      const { label, pm25, aqi } = pt.dataset;
      tip.innerHTML = `<strong>${label}</strong> · AQI <span class="mono">${aqi}</span> · PM2.5 <span class="mono">${pm25} µg/m³</span>`;
      tip.hidden = false;
    });
    pt.addEventListener('mouseleave', () => {
      tip.hidden = true;
    });
  });
}

function renderAdvisorContext() {
  const aq = state.airQuality;
  const p = state.profile;
  const list = document.getElementById('advisorContextList');
  if (!list) return;

  const items = [
    ['Location', aq ? `${aq.city.name} (AQI ${aq.current.aqi})` : 'Loading…'],
    ['Midday Window', aq ? aq.windows.bestWindow.label : '—'],
    ['Household', `${p.householdSize} · ${p.homeType}`],
    ['Sensitive Care', p.vulnerabilities?.length ? p.vulnerabilities.join(', ') : 'None'],
    ['Commute', p.commuteMode],
    ['Cooking', p.cookingFuel],
    ['HEPA Purifier', p.hasPurifier ? 'Yes' : 'No (DIY priority)']
  ];

  list.innerHTML = items
    .map(([k, v]) => `<li><span>${escapeHtml(k)}</span><strong>${escapeHtml(v)}</strong></li>`)
    .join('');

  const cityName = aq?.city?.name || 'my city';
  let starters = [
    `Create a safe winter smog survival plan for my family in ${cityName} today`,
    `How do I build a low-cost DIY Corsi-Rosenthal air purifier for our bedroom?`,
    `When and how should we ventilate our ${p.homeType.toLowerCase()} without letting smog in?`,
    `How do we stop hidden indoor PM2.5 spikes while cooking on ${p.cookingFuel}?`,
    `Compare health & CO₂ impact of switching our ${p.commuteMode} routine to carpool or metro`,
    `What high-impact anti-smog actions can 50 families in our apartment RWA start this week?`
  ];
  if (state.language === 'hi') {
    starters = [
      `${cityName} में आज मेरे परिवार के लिए सुरक्षित स्मॉग प्लान बनाएं`,
      `कम बजट में DIY Corsi-Rosenthal एयर प्यूरीफायर कैसे बनाएं?`,
      `खिड़कियाँ कब खोलें ताकि बाहर का स्मॉग घर में न आए?`,
      `${p.cookingFuel} पर खाना पकाते समय घर के अंदर धुआँ और PM2.5 कैसे रोकें?`
    ];
  } else if (state.language === 'hinglish') {
    starters = [
      `${cityName} mein aaj meri family ke liye safe smog survival plan banao`,
      `Low-budget DIY Corsi-Rosenthal air purifier ghar par kaise banayein?`,
      `Windows kab kholein taaki winter smog andar na aaye?`,
      `${p.cookingFuel} par cooking karte waqt indoor PM2.5 spikes kaise rokein?`
    ];
  }

  const chipsEl = document.getElementById('starterPromptChips');
  chipsEl.innerHTML = starters
    .map((q) => `<button type="button" class="chip clickable" style="text-align:left;" data-prompt="${escapeHtml(q)}">→ ${escapeHtml(q)}</button>`)
    .join('');

  chipsEl.querySelectorAll('[data-prompt]').forEach((btn) => {
    btn.addEventListener('click', () => sendChatMessage(btn.dataset.prompt));
  });
}

function renderChatMessages() {
  const container = document.getElementById('chatMessages');
  if (!state.chatHistory.length) {
    const cityName = state.airQuality?.city?.name || 'your city';
    const aqi = state.airQuality?.current?.aqi ?? '—';
    container.innerHTML = `
      <div class="msg assistant">
        <div class="msg-meta">✨ BreatheWise Advisor</div>
        <div class="msg-body">
          <p>Hi! I'm your GenAI Urban Air Quality Assistant, grounded in <strong>${escapeHtml(cityName)} (AQI ${aqi})</strong> and your household profile.</p>
          <p>Ask me about <strong>low-emission daily schedules</strong>, <strong>budget DIY indoor air purification</strong>, <strong>school &amp; commute protection</strong>, <strong>kitchen pollution fixes</strong>, or <strong>community/RWA initiatives</strong> — and I'll show you the exact health and emission impact of each choice.</p>
        </div>
      </div>
    `;
    return;
  }

  container.innerHTML = state.chatHistory
    .map((m, idx) => {
      if (m.role === 'user') {
        return `<div class="msg user">${escapeHtml(m.content)}</div>`;
      }
      const badge = m.mode === 'gemini' ? `Gemini · ${escapeHtml(m.model || 'Live')}` : `${escapeHtml(m.model || 'BreatheWise Intelligence')}`;
      const impactHtml = m.impactBadge
        ? `<span class="ai-impact-pill ${m.impactBadge.tone === 'accent' ? 'accent' : ''}">${escapeHtml(m.impactBadge.label)}</span>`
        : '';
      const actionHtml = m.suggestedAction
        ? `<div class="ai-tool-row">
             <button type="button" class="pill-btn small primary" data-ai-action-idx="${idx}">${escapeHtml(m.suggestedAction.label)} →</button>
           </div>`
        : '';
      const sourcesHtml = Array.isArray(m.groundingSources) && m.groundingSources.length
        ? `<details class="ai-sources-drawer">
             <summary>Grounded Telemetry &amp; Scientific Sources (${m.groundingSources.length})</summary>
             <ul>${m.groundingSources.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul>
           </details>`
        : '';
      const warn = m.warning ? `<div class="text-muted" style="font-size:0.73rem; margin-top:8px;">Note: ${escapeHtml(m.warning)}</div>` : '';
      return `
        <div class="msg assistant">
          <div class="msg-meta"><span>${badge}</span>${impactHtml}</div>
          <div class="msg-body">${renderMarkdown(m.content)}${warn}</div>
          ${actionHtml}
          ${sourcesHtml}
        </div>
      `;
    })
    .join('');

  container.querySelectorAll('[data-ai-action-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const msg = state.chatHistory[Number(btn.dataset.aiActionIdx)];
      const act = msg?.suggestedAction;
      if (!act) return;
      if (act.tab) switchTab(act.tab);
      if (act.preset && room3d) {
        const ctrl = room3d.applyPreset(act.preset);
        syncRoomControlButtons(ctrl);
      }
    });
  });

  if (state.chatBusy) {
    container.insertAdjacentHTML(
      'beforeend',
      `<div class="msg assistant"><div class="msg-meta"><span>Aero is analyzing local air telemetry…</span></div><div class="typing-dots"><span></span><span></span><span></span></div></div>`
    );
  }

  container.scrollTop = container.scrollHeight;
}

function renderFollowups(followUps = []) {
  const el = document.getElementById('chatFollowups');
  if (!followUps.length) {
    el.innerHTML = '';
    return;
  }
  el.innerHTML = followUps
    .map((q) => `<button type="button" class="chip clickable" data-followup="${escapeHtml(q)}">↳ ${escapeHtml(q)}</button>`)
    .join('');
  el.querySelectorAll('[data-followup]').forEach((btn) => {
    btn.addEventListener('click', () => sendChatMessage(btn.dataset.followup));
  });
}

function renderRoutine() {
  const r = state.routine;
  if (!r) return;

  document.getElementById('routineHeadline').textContent = r.headline;
  document.getElementById('routineSubline').textContent = r.dailySummary;

  const doneCount = r.blocks.filter((b) => state.routineDoneIds.has(b.id)).length;
  document.getElementById('routineDoneBadge').textContent = `${doneCount}/${r.blocks.length}`;

  document.getElementById('routineSummaryStrip').innerHTML = `
    <div class="stat-card">
      <div class="stat-label">Routine Progress Today</div>
      <div class="stat-value">${doneCount} / ${r.blocks.length} habits</div>
      <div class="text-muted" style="font-size:0.78rem; margin-top:2px;">Engine: ${escapeHtml(r.model || 'BreatheWise')}</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Projected PM2.5 Intake Drop</div>
      <div class="stat-value text-good">-${r.estimatedExposureDropPct}%</div>
      <div class="text-muted" style="font-size:0.78rem; margin-top:2px;">vs unprotected routine</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Low-Emission Daily Savings</div>
      <div class="stat-value" style="color:var(--accent);">${r.estimatedCo2SavedKg} kg CO₂e</div>
      <div class="text-muted" style="font-size:0.78rem; margin-top:2px;">Direct neighborhood emissions avoided</div>
    </div>
  `;

  const timeline = document.getElementById('routineTimeline');
  timeline.innerHTML = r.blocks
    .map((b) => {
      const done = state.routineDoneIds.has(b.id);
      return `
        <article class="routine-block ${done ? 'done' : ''}">
          <div class="routine-time-col">
            <div>
              <div class="routine-time">${escapeHtml(b.timeRange)}</div>
              <div class="routine-phase">${escapeHtml(b.phase)}</div>
            </div>
            <span class="risk-badge ${escapeHtml(b.aqiRisk)}">${escapeHtml(b.aqiRisk)} Smog Risk</span>
          </div>
          <div>
            <div class="routine-main-head">
              <h3>${escapeHtml(b.title)}</h3>
              <label class="routine-check">
                <input type="checkbox" data-routine-id="${escapeHtml(b.id)}" ${done ? 'checked' : ''} />
                <span>${done ? 'Completed' : 'Mark done'}</span>
              </label>
            </div>
            <p class="routine-action">${escapeHtml(b.action)}</p>
            <div class="routine-impact-grid">
              <div class="routine-callout">
                <strong>🌱 Low-Emission Swap</strong>
                ${escapeHtml(b.lowEmissionSwap)} <span class="mono text-good">(-${b.co2SavedKg} kg CO₂e)</span>
              </div>
              <div class="routine-callout impact">
                <strong>🫁 Direct Health &amp; Air Impact (${escapeHtml(b.pm25SavedNote)})</strong>
                ${escapeHtml(b.directImpact)}
              </div>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  timeline.querySelectorAll('input[data-routine-id]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const id = cb.dataset.routineId;
      if (cb.checked) {
        state.routineDoneIds.add(id);
        triggerAvatarAction('celebrate', `<strong>Habit Completed!</strong> Great work staying ahead of winter smog—your live exposure protection just ticked up!`);
      } else {
        state.routineDoneIds.delete(id);
      }
      saveJson(STORAGE_KEYS.routineDone, [...state.routineDoneIds]);
      renderRoutine();
      renderOverview();
      renderImpactView();
    });
  });
}

function renderIaqHacks() {
  const grid = document.getElementById('iaqHacksGrid');
  const filtered = state.iaqHacks.filter((h) => {
    const budgetOk = state.iaqBudgetFilter === 'all' || h.budgetTier === state.iaqBudgetFilter;
    const catOk = state.iaqCategoryFilter === 'all' || h.category === state.iaqCategoryFilter;
    return budgetOk && catOk;
  });

  if (!filtered.length) {
    grid.innerHTML = `<div class="card"><p class="text-muted">No indoor air hacks match that filter combination. Try switching back to "All Budgets".</p></div>`;
    return;
  }

  grid.innerHTML = filtered
    .map(
      (h) => `
      <article class="card hack-card">
        <div>
          <div class="hack-badges" style="margin-bottom:8px;">
            <span class="badge ${escapeHtml(h.budgetTier)}">${escapeHtml(h.costLabel)}</span>
            <span class="badge">${escapeHtml(h.category)}</span>
            <span class="badge reduction">-${h.pm25ReductionPct}% PM2.5</span>
          </div>
          <h3 class="card-title">${escapeHtml(h.title)}</h3>
          <p class="card-subtitle" style="margin-top:4px;">${escapeHtml(h.summary)}</p>
        </div>

        <div style="font-size:0.83rem; color:var(--text-secondary);">
          <strong>Why it works:</strong> ${escapeHtml(h.whyItWorks)}
        </div>

        <div class="hack-impact-box">
          <strong>Direct Impact:</strong> ${escapeHtml(h.directImpact)}
        </div>

        <ol class="hack-steps">
          ${h.steps.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}
        </ol>

        <div class="hack-footer">
          <span class="text-muted" style="font-size:0.76rem;">⏱ ~${h.setupMinutes} min · ${escapeHtml(h.cadrNote)}</span>
          <button type="button" class="pill-btn small" data-ask-hack="${escapeHtml(h.title)}">
            ✨ Tailor for my home
          </button>
        </div>
      </article>
    `
    )
    .join('');

  grid.querySelectorAll('[data-ask-hack]').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchTab('advisor');
      sendChatMessage(
        `Customize "${btn.dataset.askHack}" for my ${state.profile.homeType} in ${state.airQuality?.city?.name || 'my city'} (budget: ${state.profile.budget}). Give step-by-step setup tips and exact PM2.5 impact.`
      );
    });
  });
}

function renderImpactView() {
  const listEl = document.getElementById('swapsListContainer');
  document.getElementById('swapsCountBadge').textContent = String(state.activeSwaps.length);

  listEl.innerHTML = state.sustainableSwaps
    .map((s) => {
      const checked = state.activeSwaps.includes(s.id);
      return `
        <label class="swap-item ${checked ? 'selected' : ''}">
          <input type="checkbox" data-swap-id="${escapeHtml(s.id)}" ${checked ? 'checked' : ''} />
          <div style="flex:1;">
            <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;">
              <span class="swap-title">${escapeHtml(s.title)}</span>
              <span class="badge">${escapeHtml(s.category)}</span>
            </div>
            <div class="swap-desc">${escapeHtml(s.directExplanation)}</div>
            <div class="swap-metrics">
              <span>-${s.exposureReductionPct}% exposure</span>
              <span>· -${s.co2KgPerWeek} kg CO₂e/wk</span>
              <span>· -${s.pm25GramsPerWeek} g PM2.5/wk</span>
              <span>· ${escapeHtml(s.costEffect)}</span>
            </div>
          </div>
        </label>
      `;
    })
    .join('');

  listEl.querySelectorAll('input[data-swap-id]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const id = cb.dataset.swapId;
      if (cb.checked && !state.activeSwaps.includes(id)) {
        state.activeSwaps.push(id);
        heroAvatar?.triggerAction('celebrate');
        advisorAvatar?.triggerAction('celebrate');
      } else if (!cb.checked) {
        state.activeSwaps = state.activeSwaps.filter((x) => x !== id);
      }
      saveJson(STORAGE_KEYS.swaps, state.activeSwaps);
      renderImpactMetricsOnly();
      renderOverview();
      // Update selected styling
      cb.closest('.swap-item')?.classList.toggle('selected', cb.checked);
      document.getElementById('swapsCountBadge').textContent = String(state.activeSwaps.length);
    });
  });

  renderImpactMetricsOnly();
}

function renderImpactMetricsOnly() {
  const impact = computeClientImpact();
  document.getElementById('impactExposureBars').innerHTML = renderExposureComparison(
    impact.baselinePm25,
    impact.effectivePm25,
    impact.exposureReductionPct
  );

  document.getElementById('personalImpactKpis').innerHTML = `
    <div class="kpi-tile">
      <div class="kpi-num">-${impact.avoidedCigsPerMonth}</div>
      <div class="kpi-lbl">Cigarette-equivalents avoided / person / month</div>
    </div>
    <div class="kpi-tile">
      <div class="kpi-num">${impact.seasonCo2Family} kg</div>
      <div class="kpi-lbl">Winter CO₂e saved by your family (14 wks)</div>
    </div>
  `;

  document.getElementById('householdCountLabel').textContent =
    state.householdCount === 1 ? '1 family' : `${state.householdCount} families`;

  document.getElementById('communityImpactKpis').innerHTML = `
    <div class="kpi-tile">
      <div class="kpi-num">${impact.seasonCo2Community.toLocaleString()} kg</div>
      <div class="kpi-lbl">Community CO₂e prevented this winter</div>
    </div>
    <div class="kpi-tile">
      <div class="kpi-num">${impact.seasonPm25Community.toLocaleString()} g</div>
      <div class="kpi-lbl">Hyper-local PM2.5 soot kept off streets</div>
    </div>
    <div class="kpi-tile">
      <div class="kpi-num">${impact.equivalentCars}</div>
      <div class="kpi-lbl">Equivalent winter cars removed from roads</div>
    </div>
    <div class="kpi-tile">
      <div class="kpi-num">${impact.equivalentTrees.toLocaleString()}</div>
      <div class="kpi-lbl">Mature trees' annual CO₂ absorption</div>
    </div>
  `;
}

// ---------------- Actions & Data Loading ----------------

function switchTab(tabId) {
  state.activeTab = tabId;
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    const active = btn.dataset.tab === tabId;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.view-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `view-${tabId}`);
  });
  // Resize 3D canvases once their panel becomes visible
  requestAnimationFrame(() => {
    if (tabId === 'overview') heroAvatar?.resize();
    if (tabId === 'advisor') {
      advisorAvatar?.resize();
      advisorAvatar?.triggerAction('wave');
    }
    if (tabId === 'iaq') {
      room3d?.resize();
    }
  });
}

async function loadCoordsAirQuality(lat, lon) {
  try {
    const report = await apiGet(`/api/air-quality?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`);
    state.airQuality = report;
    renderOverview();
    renderAdvisorContext();
    renderImpactMetricsOnly();
    if (!state.chatHistory.length) renderChatMessages();
    triggerAvatarAction(
      report.current.aqi > 180 ? 'mask' : report.current.aqi <= 75 ? 'ventilate' : 'purify',
      `<strong>Live GPS (${escapeHtml(report.city.name)}):</strong> AQI ${report.current.aqi} (PM2.5 ${report.current.pm25} µg/m³). Best ventilation window is <strong>${escapeHtml(report.windows.bestWindow.label)}</strong>.`
    );
    await loadDailyRoutine();
    showToast(`Loaded live AQI for ${report.city.name}`);
  } catch (err) {
    showToast(`Could not load GPS air quality: ${err.message}`);
  }
}

function extractImageStats(canvas) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const data = ctx.getImageData(0, 0, w, h).data;
  let sumLum = 0;
  let sumLumSq = 0;
  let hazyPx = 0;
  const step = 16;
  let count = 0;
  for (let i = 0; i < data.length; i += 4 * step) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    sumLum += lum;
    sumLumSq += lum * lum;
    const sat = (Math.max(r, g, b) - Math.min(r, g, b)) / (Math.max(r, g, b) + 1);
    if (lum > 0.35 && sat < 0.32) hazyPx++;
    count++;
  }
  const meanLum = count ? sumLum / count : 0.5;
  const variance = count ? Math.max(0, sumLumSq / count - meanLum * meanLum) : 0.08;
  return {
    brightness: Number(meanLum.toFixed(2)),
    contrast: Number(Math.sqrt(variance).toFixed(2)),
    hazeScore: Number((count ? hazyPx / count : 0.6).toFixed(2))
  };
}

function setVisionPreview(dataUrl, stats) {
  state.visionImageDataUrl = dataUrl;
  state.visionImageStats = stats;
  const img = document.getElementById('visionPreviewImg');
  const ph = document.getElementById('visionPlaceholder');
  const btn = document.getElementById('runVisionAuditBtn');
  if (img && ph) {
    img.src = dataUrl;
    img.hidden = false;
    ph.hidden = true;
  }
  if (btn) btn.disabled = false;
}

function loadVisionFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 900;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(64, Math.round(img.width * scale));
      c.height = Math.max(64, Math.round(img.height * scale));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const stats = extractImageStats(c);
      setVisionPreview(c.toDataURL('image/jpeg', 0.84), stats);
      showToast('Photo ready — click Run Vision Audit');
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

function loadSampleVisionPhoto() {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 400;
  const ctx = c.getContext('2d');
  const type = state.visionAuditType;

  if (type === 'sky') {
    const g = ctx.createLinearGradient(0, 0, 0, 400);
    g.addColorStop(0, '#94a3b8');
    g.addColorStop(0.55, '#d6c5b3');
    g.addColorStop(1, '#a89f91');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 640, 400);
    ctx.fillStyle = 'rgba(255, 224, 178, 0.55)';
    ctx.beginPath(); ctx.arc(470, 130, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(71, 85, 105, 0.45)';
    for (let i = 0; i < 9; i++) {
      ctx.fillRect(20 + i * 70, 210 + (i % 3) * 35, 52, 190);
    }
  } else {
    // Realistic hazy apartment room / window sample scene
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, 640, 400);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 285, 640, 115);
    // Sliding window showing hazy smog sky outside
    const sky = ctx.createLinearGradient(0, 55, 0, 235);
    sky.addColorStop(0, '#a89f91');
    sky.addColorStop(1, '#d9b99b');
    ctx.fillStyle = sky;
    ctx.fillRect(150, 55, 340, 180);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 8;
    ctx.strokeRect(150, 55, 340, 180);
    ctx.beginPath(); ctx.moveTo(320, 55); ctx.lineTo(320, 235); ctx.stroke();
    // Subtle sunlit smog beams entering gap
    ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
    ctx.beginPath(); ctx.moveTo(320, 60); ctx.lineTo(440, 390); ctx.lineTo(250, 390); ctx.closePath(); ctx.fill();
  }
  const stats = extractImageStats(c);
  setVisionPreview(c.toDataURL('image/jpeg', 0.88), stats);
  showToast(`Loaded sample ${type} photo — ready for Vision Audit`);
}

async function runVisionAudit() {
  if (!state.visionImageDataUrl) return;
  const btn = document.getElementById('runVisionAuditBtn');
  const wrap = document.getElementById('visionResultWrap');
  btn.disabled = true;
  btn.textContent = 'Analyzing photo…';
  setAiPrismActive(true);
  wrap.innerHTML = `<div class="vision-empty-state"><div class="typing-dots"><span></span><span></span><span></span></div><p class="card-subtitle" style="margin-top:8px;">Inspecting visual air-quality risks with Aero Vision…</p></div>`;

  try {
    const res = await apiPost('/api/vision-audit', {
      imageBase64: state.visionImageDataUrl,
      mimeType: 'image/jpeg',
      auditType: state.visionAuditType,
      imageStats: state.visionImageStats,
      profile: state.profile,
      airQuality: state.airQuality,
      language: state.language,
      apiKey: state.sessionGeminiKey || undefined
    });

    const fixesHtml = (res.priorityFixes || [])
      .map(
        (f) => `
        <div class="vision-fix-card">
          <div style="display:flex; justify-content:space-between; gap:6px; flex-wrap:wrap;">
            <span class="badge reduction">${escapeHtml(f.impact)}</span>
            <span class="badge">${escapeHtml(f.cost)}</span>
          </div>
          <strong>${escapeHtml(f.title)}</strong>
          <p>${escapeHtml(f.step)}</p>
        </div>`
      )
      .join('');

    wrap.innerHTML = `
      <div class="vision-report">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
          <h3 class="card-title" style="font-size:0.98rem;">${escapeHtml(res.headline)}</h3>
          <span class="risk-badge ${escapeHtml(res.riskLevel || 'High')}">${escapeHtml(res.riskLevel || 'High')} Risk · -${res.estimatedPm25DropPct || 65}% PM2.5 potential</span>
        </div>
        <ul class="vision-obs-list">
          ${(res.detectedObservations || []).map((o) => `<li>${escapeHtml(o)}</li>`).join('')}
        </ul>
        <div class="vision-fixes-grid">${fixesHtml}</div>
        <div class="hack-impact-box">
          <strong>Direct Impact:</strong> ${escapeHtml(res.directImpactSummary)}
          <div class="text-muted" style="font-size:0.72rem; margin-top:4px;">Engine: ${escapeHtml(res.model || 'Aero Vision')}</div>
        </div>
      </div>
    `;
    heroAvatar?.triggerAction('purify');
    showToast('Vision Audit complete!');
  } catch (err) {
    wrap.innerHTML = `<div class="vision-empty-state"><strong>Audit failed:</strong> ${escapeHtml(err.message)}</div>`;
  } finally {
    setAiPrismActive(false);
    btn.disabled = false;
    btn.textContent = 'Run Vision Audit';
  }
}

function handleDownloadPoster() {
  if (!state.airQuality) return;
  const impact = computeClientImpact();
  generateAndDownloadSmogPoster({
    airQuality: state.airQuality,
    impact,
    householdCount: state.householdCount,
    language: state.language
  });
  heroAvatar?.triggerAction('celebrate');
  showToast('Downloaded shareable Smog Action Poster PNG!');
}

async function loadCityAirQuality(cityQuery) {
  try {
    const report = await apiGet(`/api/air-quality?city=${encodeURIComponent(cityQuery)}`);
    state.airQuality = report;
    state.selectedCity = report.city.id;
    saveJson(STORAGE_KEYS.city, cityQuery);

    // Sync dropdown if curated
    const sel = document.getElementById('citySelect');
    const match = Array.from(sel.options).find((o) => o.value === report.city.id);
    if (match) sel.value = match.value;

    renderOverview();
    renderAdvisorContext();
    renderImpactMetricsOnly();
    if (!state.chatHistory.length) renderChatMessages();

    // React with an appropriate 3D avatar action for the selected city's air quality
    if (report.current.aqi > 180) {
      triggerAvatarAction(
        'mask',
        `<strong>${escapeHtml(report.city.name)} Alert (AQI ${report.current.aqi}):</strong> Severe winter inversion active! I equipped my N95 mask—best window to ventilate is <strong>${escapeHtml(report.windows.bestWindow.label)}</strong>.`
      );
    } else if (report.current.aqi <= 75) {
      triggerAvatarAction(
        'ventilate',
        `<strong>Fresh Air in ${escapeHtml(report.city.name)} (AQI ${report.current.aqi}):</strong> Great conditions for natural cross-ventilation and outdoor movement!`
      );
    } else {
      triggerAvatarAction(
        'purify',
        `<strong>${escapeHtml(report.city.name)} Update (AQI ${report.current.aqi}):</strong> Moderate-to-unhealthy haze—batch errands into <strong>${escapeHtml(report.windows.bestWindow.label)}</strong> and keep indoor air filtered.`
      );
    }

    await loadDailyRoutine();
  } catch (err) {
    showToast(`Could not load air quality: ${err.message}`);
  }
}

async function loadDailyRoutine(forceToast = false) {
  const btn = document.getElementById('regenerateRoutineBtn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Generating…';
  }
  try {
    const routine = await apiPost('/api/routine', {
      profile: state.profile,
      airQuality: state.airQuality,
      dayType: state.dayType,
      apiKey: state.sessionGeminiKey || undefined
    });
    state.routine = routine;
    renderRoutine();
    if (forceToast) {
      showToast(`Routine updated via ${routine.mode === 'gemini' ? 'Gemini Live' : 'BreatheWise AI'}`);
    }
  } catch (err) {
    showToast(`Routine error: ${err.message}`);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = '✨ Regenerate with AI';
    }
  }
}

async function sendChatMessage(rawText, { fromVoice = false } = {}) {
  const message = String(rawText || '').trim();
  if (!message || state.chatBusy) return;

  state.chatHistory.push({ role: 'user', content: message });
  state.chatBusy = true;
  renderChatMessages();
  renderFollowups([]);

  const moodEl = document.getElementById('advisorAvatarMood');
  if (moodEl) moodEl.textContent = 'Analyzing air telemetry…';
  setAiPrismActive(true);
  advisorAvatar?.triggerAction('thinking');
  if (fromVoice) heroAvatar?.triggerAction('thinking');

  const input = document.getElementById('chatInput');
  input.value = '';
  document.getElementById('chatSendBtn').disabled = true;

  try {
    const result = await apiPost('/api/chat', {
      message,
      history: state.chatHistory.slice(-10, -1),
      profile: state.profile,
      airQuality: state.airQuality,
      activeSwaps: state.activeSwaps,
      language: state.language,
      apiKey: state.sessionGeminiKey || undefined
    });
    state.chatHistory.push({
      role: 'assistant',
      content: result.reply,
      mode: result.mode,
      model: result.model,
      impactBadge: result.impactBadge,
      suggestedAction: result.suggestedAction,
      groundingSources: result.groundingSources,
      warning: result.warning
    });
    renderFollowups(result.followUps || []);

    // Trigger expressive 3D companion reaction based on reply topic
    const lower = message.toLowerCase();
    if (lower.includes('diy') || lower.includes('purif') || lower.includes('filter')) {
      advisorAvatar?.triggerAction('purify');
      if (moodEl) moodEl.textContent = 'Filtration boosted!';
    } else if (lower.includes('vent') || lower.includes('window')) {
      advisorAvatar?.triggerAction('ventilate');
      if (moodEl) moodEl.textContent = 'Breeze timing ready';
    } else if (lower.includes('commut') || lower.includes('school') || lower.includes('mask')) {
      advisorAvatar?.triggerAction('mask');
      if (moodEl) moodEl.textContent = 'Commute shield active';
    } else {
      advisorAvatar?.triggerAction('celebrate');
      if (moodEl) moodEl.textContent = 'Plan ready!';
    }

    // Update hero speech bubble & speak reply aloud if voice was used or Voice On
    if (fromVoice) {
      const firstSnippet = result.reply
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('#'))
        .slice(0, 2)
        .join(' ');
      setAvatarSpeech(`<strong>🎙️ You asked:</strong> "${escapeHtml(message)}"<br/>${renderMarkdown(firstSnippet)}`, { speak: false });
      voiceEngine?.speak(result.reply, { maxChars: 420 });
    } else if (state.voiceAutoSpeak && state.activeTab === 'advisor') {
      voiceEngine?.speak(result.reply, { maxChars: 340 });
    }
  } catch (err) {
    state.chatHistory.push({
      role: 'assistant',
      content: `Sorry, I couldn't complete that request: ${err.message}. Please try again.`,
      mode: 'local',
      model: 'System'
    });
    advisorAvatar?.stopThinking();
    if (moodEl) moodEl.textContent = 'Ready to help';
  } finally {
    state.chatBusy = false;
    setAiPrismActive(false);
    document.getElementById('chatSendBtn').disabled = false;
    renderChatMessages();
  }
}

async function handleGenerateCommunityBrief() {
  const btn = document.getElementById('generateBriefBtn');
  btn.disabled = true;
  btn.textContent = 'Drafting…';
  try {
    const res = await apiPost('/api/community-brief', {
      profile: state.profile,
      airQuality: state.airQuality,
      activeSwaps: state.activeSwaps,
      householdCount: state.householdCount,
      channel: state.briefChannel,
      language: state.language,
      apiKey: state.sessionGeminiKey || undefined
    });
    document.getElementById('briefOutputText').textContent = res.text;
    document.getElementById('briefModeLabel').textContent =
      res.mode === 'gemini' ? `Drafted by Google Gemini (${res.model})` : `Drafted by ${res.model}`;
    document.getElementById('briefResultWrap').hidden = false;
    showToast('Community action brief ready to share!');
  } catch (err) {
    showToast(`Could not draft brief: ${err.message}`);
  } finally {
    btn.disabled = false;
    btn.textContent = '✨ Generate Shareable Brief';
  }
}

function syncRoomControlButtons(controls) {
  document.querySelectorAll('.sim-seg').forEach((seg) => {
    const key = seg.dataset.simKey;
    const val = String(controls[key]);
    seg.querySelectorAll('button').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.simVal === val);
    });
  });
}

function updateRoomSimMetrics(m) {
  const pmEl = document.getElementById('simIndoorPm');
  const aqiEl = document.getElementById('simIndoorAqi');
  const outEl = document.getElementById('simOutdoorPm');
  const pctEl = document.getElementById('simCleanerPct');
  const whoEl = document.getElementById('simWhoBadge');
  if (!pmEl) return;

  pmEl.textContent = `${m.indoorPm25} µg/m³`;
  pmEl.className = `mono ${m.indoorPm25 <= 25 ? 'text-good' : m.indoorPm25 <= 75 ? 'text-warn' : 'text-danger'}`;
  aqiEl.textContent = String(m.indoorAqi);
  outEl.textContent = `${m.outdoorPm25} µg/m³`;

  if (m.cleanerPct >= 0) {
    pctEl.textContent = `-${m.cleanerPct}% cleaner`;
    pctEl.className = 'mono text-good';
  } else {
    pctEl.textContent = `+${Math.abs(m.cleanerPct)}% worse!`;
    pctEl.className = 'mono text-danger';
  }

  if (m.whoSafe) {
    whoEl.textContent = '✅ WHO Safe Air (≤15 µg/m³)';
    whoEl.className = 'sim-who-badge safe';
  } else if (m.indoorPm25 <= 45) {
    whoEl.textContent = '🟡 Fair Indoor Air';
    whoEl.className = 'sim-who-badge moderate';
  } else {
    whoEl.textContent = `⚠️ High Indoor Smog (${m.indoorPm25} µg/m³)`;
    whoEl.className = 'sim-who-badge';
  }
}

// ---------------- Wiring & Bootstrap ----------------

function wireEvents() {
  // Light / Dark Mode Toggle
  document.getElementById('themeToggleBtn')?.addEventListener('click', () => {
    const next = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    showToast(next === 'dark' ? 'Dark appearance enabled' : 'Light appearance enabled');
  });

  // Apple Spotlight Quick Command (Cmd+K / Ctrl+K)
  const openSpotlight = () => {
    const modal = document.getElementById('spotlightModal');
    if (!modal) return;
    modal.hidden = false;
    const inp = document.getElementById('spotlightInput');
    if (inp) {
      inp.value = '';
      setTimeout(() => inp.focus(), 20);
    }
  };
  const closeSpotlight = () => {
    const modal = document.getElementById('spotlightModal');
    if (modal) modal.hidden = true;
  };

  document.getElementById('openSpotlightBtn')?.addEventListener('click', openSpotlight);
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openSpotlight();
    } else if (e.key === 'Escape') {
      closeSpotlight();
      document.getElementById('profileModal').hidden = true;
      document.getElementById('aiSettingsModal').hidden = true;
    }
  });

  document.getElementById('spotlightForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = document.getElementById('spotlightInput')?.value.trim();
    closeSpotlight();
    if (q) {
      switchTab('advisor');
      sendChatMessage(q);
    }
  });

  document.querySelectorAll('.spotlight-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeSpotlight();
      if (btn.dataset.spotPrompt) {
        switchTab('advisor');
        sendChatMessage(btn.dataset.spotPrompt);
      } else if (btn.dataset.spotVision) {
        switchTab('iaq');
        document.getElementById('visionDropzone')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (btn.dataset.spotPoster) {
        handleDownloadPoster();
      } else if (btn.dataset.spotAction) {
        switchTab('overview');
        triggerAvatarAction(btn.dataset.spotAction, null, { speak: true });
      } else if (btn.dataset.spotTab) {
        switchTab(btn.dataset.spotTab);
        if (btn.dataset.spotPreset && room3d) {
          const ctrl = room3d.applyPreset(btn.dataset.spotPreset);
          syncRoomControlButtons(ctrl);
        }
      }
    });
  });

  // Live GPS Locate Me
  document.getElementById('locateMeBtn')?.addEventListener('click', () => {
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported in this browser.');
      return;
    }
    const btn = document.getElementById('locateMeBtn');
    btn.classList.add('locating');
    showToast('Detecting your exact location…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        btn.classList.remove('locating');
        loadCoordsAirQuality(pos.coords.latitude, pos.coords.longitude);
      },
      (err) => {
        btn.classList.remove('locating');
        showToast(`Location unavailable (${err.message}). Choose any city instead.`);
      },
      { timeout: 8000, maximumAge: 60000 }
    );
  });

  // Shareable Smog Poster PNG buttons
  document.getElementById('downloadPosterBtn')?.addEventListener('click', handleDownloadPoster);
  document.getElementById('downloadPosterImpactBtn')?.addEventListener('click', handleDownloadPoster);

  // Boost Smog Readiness Score with Gemini
  document.getElementById('boostScoreBtn')?.addEventListener('click', () => {
    const r = computeSmogReadinessScore();
    switchTab('advisor');
    sendChatMessage(
      `My family's current Smog Readiness Score is ${r.score}/100 (${r.tier}) in ${state.airQuality?.city?.name || 'my city'}. What are the top 2 highest-impact changes to raise our score above 90/100 today, with exact PM2.5 and CO₂e impact?`
    );
  });

  // Commute Comparator Controls
  document.getElementById('commuteKmSlider')?.addEventListener('input', (e) => {
    state.commuteKm = Number(e.target.value) || 16;
    renderCommuteComparator();
  });
  document.getElementById('commuteMaskToggle')?.addEventListener('change', (e) => {
    state.commuteMaskOn = Boolean(e.target.checked);
    renderCommuteComparator();
  });

  // Midday Ventilation Browser Notification Alert
  document.getElementById('notifyWindowBtn')?.addEventListener('click', async () => {
    const city = state.airQuality?.city?.name || 'your city';
    const bestWin = state.airQuality?.windows?.bestWindow?.label || '1:00 PM – 4:00 PM';
    if (!('Notification' in window)) {
      showToast(`Safe ventilation window for ${city}: ${bestWin}`);
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      new Notification(`BreatheWise · ${city} Safe Window Set`, {
        body: `Best ventilation window today is ${bestWin}. Keep windows sealed during morning & evening inversions.`,
        icon: '/icon.svg'
      });
      const btn = document.getElementById('notifyWindowBtn');
      if (btn) btn.textContent = 'Alert Active';
      showToast(`Browser alert active for ${bestWin}`);
    } else {
      showToast(`Enable notifications in browser settings to receive ${bestWin} alerts.`);
    }
  });

  // PWA Install Prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    const btn = document.getElementById('installPwaBtn');
    if (btn) btn.hidden = false;
  });
  document.getElementById('installPwaBtn')?.addEventListener('click', async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    document.getElementById('installPwaBtn').hidden = true;
  });

  // Multimodal Vision Audit controls
  document.querySelectorAll('#visionAuditTypeSelector button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#visionAuditTypeSelector button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.visionAuditType = btn.dataset.audit;
    });
  });
  document.getElementById('visionFileInput')?.addEventListener('change', (e) => {
    loadVisionFile(e.target.files?.[0]);
  });
  document.getElementById('visionSampleBtn')?.addEventListener('click', loadSampleVisionPhoto);
  document.getElementById('runVisionAuditBtn')?.addEventListener('click', runVisionAudit);

  // Language Switcher
  document.querySelectorAll('#langSwitcher button').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyLanguage(btn.dataset.lang);
      triggerAvatarAction('wave');
      showToast(
        btn.dataset.lang === 'hi'
          ? 'भाषा हिन्दी में बदली गई'
          : btn.dataset.lang === 'hinglish'
            ? 'Hinglish mode active!'
            : 'Switched to English'
      );
    });
  });

  // Voice Controls ("Talk to Aero" + Chat Mic + Auto-Speak Toggle)
  const triggerVoiceToggle = () => {
    voiceEngine?.toggleListening();
  };
  document.getElementById('heroVoiceBtn')?.addEventListener('click', triggerVoiceToggle);
  document.getElementById('chatMicBtn')?.addEventListener('click', triggerVoiceToggle);
  document.getElementById('stopSpeakBtn')?.addEventListener('click', () => voiceEngine?.stopSpeaking());
  document.getElementById('voiceAutoToggleBtn')?.addEventListener('click', () => {
    state.voiceAutoSpeak = !state.voiceAutoSpeak;
    if (voiceEngine) voiceEngine.autoSpeak = state.voiceAutoSpeak;
    if (!state.voiceAutoSpeak) voiceEngine?.stopSpeaking();
    document.getElementById('voiceAutoLabel').textContent = t(state.language, state.voiceAutoSpeak ? 'voiceOn' : 'voiceOff');
    showToast(state.voiceAutoSpeak ? '🔊 Aero voice replies enabled' : '🔇 Aero voice replies muted');
  });

  // 3D Room Simulator Controls & Presets
  document.querySelectorAll('.sim-seg').forEach((seg) => {
    const key = seg.dataset.simKey;
    seg.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        seg.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const rawVal = btn.dataset.simVal;
        const parsed = rawVal === 'true' ? true : rawVal === 'false' ? false : rawVal;
        room3d?.setControl(key, parsed);
      });
    });
  });
  document.getElementById('simBestPresetBtn')?.addEventListener('click', () => {
    if (!room3d) return;
    const ctrl = room3d.applyPreset('sanctuary');
    state.sanctuaryTested = true;
    syncRoomControlButtons(ctrl);
    renderReadinessRing();
    heroAvatar?.triggerAction('purify');
    showToast('Applied Clean-Air Sanctuary — watch indoor PM2.5 plummet!');
  });
  document.getElementById('simWorstPresetBtn')?.addEventListener('click', () => {
    if (!room3d) return;
    const ctrl = room3d.applyPreset('worst');
    syncRoomControlButtons(ctrl);
    showToast('⚠️ Simulating gas frying + incense + dry broom + leaky windows');
  });

  // Tabs
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.querySelectorAll('[data-jump-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.jumpTab));
  });

  // City selector & custom city search
  document.getElementById('citySelect').addEventListener('change', (e) => {
    document.getElementById('customCityInput').value = '';
    loadCityAirQuality(e.target.value);
  });
  document.getElementById('citySearchForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const custom = document.getElementById('customCityInput').value.trim();
    if (custom) {
      loadCityAirQuality(custom);
      showToast(`Loaded air quality profile for ${custom}`);
    }
  });

  // 3D Avatar Action Deck buttons
  document.querySelectorAll('[data-avatar-action]').forEach((btn) => {
    btn.addEventListener('click', () => triggerAvatarAction(btn.dataset.avatarAction, null, { speak: true }));
  });

  // Overview CTA
  document.getElementById('askAboutTodayBtn').addEventListener('click', () => {
    switchTab('advisor');
    const city = state.airQuality?.city?.name || 'my city';
    sendChatMessage(`Give my family a prioritized action plan for ${city}'s air quality right now, including safe timing, indoor air setup, and low-emission swaps with exact impact.`);
  });

  // Chat form
  document.getElementById('chatForm').addEventListener('submit', (e) => {
    e.preventDefault();
    sendChatMessage(document.getElementById('chatInput').value);
  });
  document.getElementById('chatInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendChatMessage(e.target.value);
    }
  });
  document.getElementById('clearChatBtn').addEventListener('click', () => {
    state.chatHistory = [];
    renderChatMessages();
    renderFollowups([]);
  });

  // Routine controls
  document.querySelectorAll('#dayTypeSelector button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#dayTypeSelector button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.dayType = btn.dataset.daytype;
      loadDailyRoutine();
    });
  });
  document.getElementById('regenerateRoutineBtn').addEventListener('click', () => loadDailyRoutine(true));

  // IAQ filters
  document.querySelectorAll('#iaqBudgetFilter button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#iaqBudgetFilter button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.iaqBudgetFilter = btn.dataset.budget;
      renderIaqHacks();
    });
  });
  document.getElementById('iaqCategorySelect').addEventListener('change', (e) => {
    state.iaqCategoryFilter = e.target.value;
    renderIaqHacks();
  });

  // Impact & Community controls
  document.getElementById('householdSlider').addEventListener('input', (e) => {
    state.householdCount = Number(e.target.value) || 1;
    renderImpactMetricsOnly();
  });
  document.getElementById('selectAllSwapsBtn').addEventListener('click', () => {
    state.activeSwaps = ['transit-shift', 'school-carpool', 'electric-induction-cooking', 'draft-seal-smart-heating', 'zero-waste-burning'];
    saveJson(STORAGE_KEYS.swaps, state.activeSwaps);
    renderImpactView();
    renderOverview();
    showToast('Applied 5 highest-impact winter smog swaps');
  });
  document.querySelectorAll('#briefChannelSelector button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#briefChannelSelector button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.briefChannel = btn.dataset.channel;
    });
  });
  document.getElementById('generateBriefBtn').addEventListener('click', handleGenerateCommunityBrief);
  document.getElementById('copyBriefBtn').addEventListener('click', async () => {
    const txt = document.getElementById('briefOutputText').textContent;
    try {
      await navigator.clipboard.writeText(txt);
      showToast('Copied community brief to clipboard!');
    } catch {
      showToast('Select and copy the message text above.');
    }
  });

  // Modals
  const openModal = (id) => { document.getElementById(id).hidden = false; };
  const closeModal = (id) => { document.getElementById(id).hidden = true; };

  document.getElementById('openProfileBtn').addEventListener('click', () => openModal('profileModal'));
  document.getElementById('editProfileFromChatBtn').addEventListener('click', () => openModal('profileModal'));
  document.getElementById('openAiSettingsBtn').addEventListener('click', () => {
    document.getElementById('geminiKeyInput').value = state.sessionGeminiKey;
    openModal('aiSettingsModal');
  });

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.hidden = true;
    });
  });

  // Save Profile
  document.getElementById('profileForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const vulnerabilities = Array.from(
      document.querySelectorAll('#profVulnChecks input[type="checkbox"]:checked')
    ).map((cb) => cb.value);

    state.profile = {
      householdSize: Math.max(1, Number(document.getElementById('profHouseholdSize').value) || 4),
      homeType: document.getElementById('profHomeType').value,
      commuteMode: document.getElementById('profCommute').value,
      cookingFuel: document.getElementById('profCooking').value,
      budget: document.getElementById('profBudget').value,
      hasPurifier: document.getElementById('profPurifier').value === 'yes',
      vulnerabilities
    };
    saveJson(STORAGE_KEYS.profile, state.profile);
    updateProfileUI();
    renderOverview();
    closeModal('profileModal');
    loadDailyRoutine();
    showToast('Household profile saved — advice & routine personalized!');
  });

  // Save / Clear Gemini Key
  document.getElementById('saveGeminiKeyBtn').addEventListener('click', () => {
    const val = document.getElementById('geminiKeyInput').value.trim();
    state.sessionGeminiKey = val;
    if (val) sessionStorage.setItem('breathewise_gemini_key', val);
    else sessionStorage.removeItem('breathewise_gemini_key');
    updateEngineStatusUI();
    closeModal('aiSettingsModal');
    showToast(val ? 'Gemini API key active for this session!' : 'Switched to BreatheWise Local Intelligence');
  });

  document.getElementById('clearGeminiKeyBtn').addEventListener('click', () => {
    state.sessionGeminiKey = '';
    sessionStorage.removeItem('breathewise_gemini_key');
    document.getElementById('geminiKeyInput').value = '';
    updateEngineStatusUI();
    showToast('Session Gemini API key cleared');
  });
}

async function init() {
  // Initialize 3D Guardian Avatar stages & ambient atmospheric particles
  const ambientCanvas = document.getElementById('ambientAtmosphereCanvas');
  if (ambientCanvas) ambientAtmosphere = new AmbientAtmosphere(ambientCanvas);

  const heroCanvas = document.getElementById('heroAvatarCanvas');
  if (heroCanvas) {
    heroAvatar = new Avatar3DStage(heroCanvas, {
      onInteract: () => triggerAvatarAction('wave')
    });
  }

  const advisorCanvas = document.getElementById('advisorAvatarCanvas');
  if (advisorCanvas) {
    advisorAvatar = new Avatar3DStage(advisorCanvas, { compact: true });
  }

  const roomCanvas = document.getElementById('room3dCanvas');
  if (roomCanvas) {
    room3d = new Room3DSimulator(roomCanvas, {
      onMetricsUpdate: updateRoomSimMetrics
    });
  }

  // Initialize Web Speech API Voice Engine ("Talk to Aero")
  voiceEngine = new VoiceEngine({
    onListenStart: () => {
      setAiPrismActive(true);
      heroAvatar?.setListening(true);
      advisorAvatar?.setListening(true);
      document.getElementById('heroVoiceBtn')?.classList.add('listening');
      document.getElementById('chatMicBtn')?.classList.add('listening');
      const lbl = document.getElementById('heroVoiceLabel');
      if (lbl) lbl.textContent = t(state.language, 'listeningNow');
      const line = document.getElementById('voiceTranscriptLine');
      if (line) {
        line.textContent = 'Listening…';
        line.hidden = false;
      }
    },
    onInterim: (interim) => {
      const line = document.getElementById('voiceTranscriptLine');
      if (line) {
        line.textContent = `"${interim}…"`;
        line.hidden = false;
      }
      if (state.activeTab === 'advisor') {
        const input = document.getElementById('chatInput');
        if (input) input.value = interim;
      }
    },
    onTranscript: (finalText) => {
      const line = document.getElementById('voiceTranscriptLine');
      if (line) {
        line.textContent = `"${finalText}"`;
        setTimeout(() => { line.hidden = true; }, 3500);
      }
      sendChatMessage(finalText, { fromVoice: true });
    },
    onListenEnd: () => {
      setAiPrismActive(false);
      heroAvatar?.setListening(false);
      advisorAvatar?.setListening(false);
      document.getElementById('heroVoiceBtn')?.classList.remove('listening');
      document.getElementById('chatMicBtn')?.classList.remove('listening');
      const lbl = document.getElementById('heroVoiceLabel');
      if (lbl) lbl.textContent = t(state.language, 'talkToAero');
    },
    onSpeakStart: () => {
      setAiPrismActive(true);
      heroAvatar?.setSpeaking(true);
      advisorAvatar?.setSpeaking(true);
      const stopBtn = document.getElementById('stopSpeakBtn');
      if (stopBtn) stopBtn.hidden = false;
    },
    onSpeakEnd: () => {
      setAiPrismActive(false);
      heroAvatar?.setSpeaking(false);
      advisorAvatar?.setSpeaking(false);
      const stopBtn = document.getElementById('stopSpeakBtn');
      if (stopBtn) stopBtn.hidden = true;
    },
    onError: (msg) => showToast(msg)
  });

  applyTheme(state.theme);
  wireEvents();
  applyLanguage(state.language);

  // Register lightweight PWA Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
  try {
    const [health, citiesRes, catalog] = await Promise.all([
      apiGet('/api/health'),
      apiGet('/api/cities'),
      apiGet('/api/catalog')
    ]);
    state.serverHealth = health;
    state.cities = citiesRes.cities || [];
    state.iaqHacks = catalog.iaqHacks || [];
    state.sustainableSwaps = catalog.sustainableSwaps || [];

    const sel = document.getElementById('citySelect');
    sel.innerHTML = state.cities
      .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} (AQI ~${c.aqi})</option>`)
      .join('');

    updateEngineStatusUI();
    updateProfileUI();
    renderIaqHacks();
    renderImpactView();
    await loadCityAirQuality(state.selectedCity || 'delhi');
    renderChatMessages();
  } catch (err) {
    showToast(`Initialization error: ${err.message}`);
  }
}

init();
