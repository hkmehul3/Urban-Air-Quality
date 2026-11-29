/**
 * 1-Click Shareable Family & RWA Winter Smog Action Poster Generator (1080x1350 PNG).
 * Runs 100% client-side on HTML5 Canvas with zero external dependencies.
 */

function wrapLines(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function generateAndDownloadSmogPoster({ airQuality, impact, householdCount = 50, language = 'en' }) {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const city = airQuality?.city?.name || 'New Delhi';
  const region = airQuality?.city?.region || 'Urban Region';
  const aqi = airQuality?.current?.aqi ?? 240;
  const pm25 = airQuality?.current?.pm25 ?? 190;
  const category = airQuality?.current?.category || 'Very Unhealthy';
  const color = airQuality?.current?.color || '#9333ea';
  const cigs = airQuality?.current?.cigarettesPerDay ?? 8.5;
  const bestWin = airQuality?.windows?.bestWindow?.label || '1:00 PM – 4:00 PM';
  const worstWin = airQuality?.windows?.worstWindow?.label || '6:00 AM – 9:00 AM';

  // 1. Deep Apple-editorial dark atmospheric backdrop
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0b1222');
  bg.addColorStop(0.5, '#090d16');
  bg.addColorStop(1, '#05080f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle top radial AQI mood glow
  const glow = ctx.createRadialGradient(W * 0.78, 220, 40, W * 0.78, 220, 520);
  glow.addColorStop(0, `${color}55`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Outer subtle border frame
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(36, 36, W - 72, H - 72, 42);
  ctx.stroke();

  // 2. Top Header Brand Strip
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 22px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('BREATHEWISE  ·  WINTER SMOG ACTION CARD', 84, 114);

  const dateStr = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(245,245,247,0.6)';
  ctx.font = '600 21px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(dateStr, W - 84, 114);
  ctx.textAlign = 'left';

  // City & Hero AQI Card
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 66px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
  ctx.fillText(city, 84, 198);

  ctx.fillStyle = 'rgba(245,245,247,0.68)';
  ctx.font = '500 25px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(region, 84, 238);

  // Big AQI badge box on right
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.strokeStyle = `${color}aa`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(W - 350, 146, 266, 152, 28);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 68px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(String(aqi), W - 217, 224);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 18px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`US AQI · PM2.5 ${pm25} µg/m³`, W - 217, 258);

  ctx.fillStyle = '#fca5a5';
  ctx.font = '600 16px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`≈ ${cigs} cigarettes/day outdoors`, W - 217, 284);
  ctx.textAlign = 'left';

  // Category Pill under region
  ctx.fillStyle = `${color}38`;
  ctx.beginPath();
  ctx.roundRect(84, 260, 290, 40, 999);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 19px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(category.toUpperCase(), 106, 287);

  // 3. Two Timed Window Cards
  const drawWindowBox = (x, y, w, h, accentCol, bgCol, label, timeText, sub) => {
    ctx.fillStyle = bgCol;
    ctx.strokeStyle = `${accentCol}88`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accentCol;
    ctx.font = '700 18px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(label, x + 26, y + 40);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 34px "SF Mono", ui-monospace, monospace';
    ctx.fillText(timeText, x + 26, y + 88);

    ctx.fillStyle = 'rgba(245,245,247,0.72)';
    ctx.font = '500 18px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(sub, x + 26, y + 122);
  };

  drawWindowBox(84, 344, 444, 148, '#34d399', 'rgba(16, 185, 129, 0.14)', 'SAFEST VENTILATION WINDOW', bestWin, 'Cross-ventilate 15 min & batch errands');
  drawWindowBox(552, 344, 444, 148, '#f87171', 'rgba(239, 68, 68, 0.14)', 'PEAK THERMAL INVERSION', worstWin, 'Keep windows latched; avoid dawn walks');

  // 4. Four Daily Family Clean-Air Rules
  const sectionHead =
    language === 'hi'
      ? 'परिवार के लिए आज के 4 मुख्य स्वच्छ-हवा नियम'
      : language === 'hinglish'
        ? 'Aaj ke 4 Must-Follow Family Clean-Air Rules'
        : '4 HIGH-IMPACT FAMILY CLEAN-AIR RULES TODAY';

  ctx.fillStyle = '#5eead4';
  ctx.font = '700 20px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(sectionHead, 84, 548);

  const rules = [
    ['01', 'Fitted N95 / KF94 Outdoors', 'Pinch nose bridge snugly for 95%+ PM2.5 capture during commutes & school runs.'],
    ['02', 'Bedroom Clean-Air Sanctuary', 'Seal window drafts & run HEPA or a DIY MERV-13 Corsi-Rosenthal box overnight (-78% PM2.5).'],
    ['03', 'Zero Hidden Indoor Smoke', 'Run kitchen exhaust before cooking, wet-mop floors, and pause incense or mosquito coils.'],
    ['04', 'Low-Emission Mobility & Society Pledge', 'Carpool or use Metro, switch off idling engines at gates, and ban open leaf burning.']
  ];

  rules.forEach(([num, title, desc], i) => {
    const ry = 576 + i * 116;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(84, ry, W - 168, 98, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0a84ff';
    ctx.font = '800 26px "SF Mono", ui-monospace, monospace';
    ctx.fillText(num, 112, ry + 58);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 24px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(title, 174, ry + 42);

    ctx.fillStyle = 'rgba(245,245,247,0.74)';
    ctx.font = '500 18.5px -apple-system, BlinkMacSystemFont, sans-serif';
    const lines = wrapLines(ctx, desc, W - 290);
    ctx.fillText(lines[0] || '', 174, ry + 74);
  });

  // 5. Collective Community Impact Footer Banner
  const cy = 1060;
  const cGrad = ctx.createLinearGradient(84, cy, W - 84, cy + 162);
  cGrad.addColorStop(0, 'rgba(10, 132, 255, 0.24)');
  cGrad.addColorStop(0.5, 'rgba(191, 90, 242, 0.20)');
  cGrad.addColorStop(1, 'rgba(48, 209, 88, 0.24)');
  ctx.fillStyle = cGrad;
  ctx.strokeStyle = 'rgba(94, 234, 212, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(84, cy, W - 168, 156, 26);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 20px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`IF ${householdCount} FAMILIES IN OUR COMMUNITY JOIN THIS WINTER:`, 116, cy + 44);

  const kpis = [
    [`${(impact?.seasonCo2Community || 0).toLocaleString()} kg`, 'CO₂e Prevented'],
    [`${(impact?.seasonPm25Community || 0).toLocaleString()} g`, 'Local PM2.5 Avoided'],
    [`${impact?.equivalentCars || 0}`, 'Winter Cars Removed'],
    [`-${impact?.exposureReductionPct || 0}%`, 'Family Exposure Drop']
  ];

  kpis.forEach(([val, lbl], i) => {
    const kx = 116 + i * 218;
    ctx.fillStyle = '#5eead4';
    ctx.font = '800 32px "SF Mono", ui-monospace, monospace';
    ctx.fillText(val, kx, cy + 98);
    ctx.fillStyle = 'rgba(245,245,247,0.78)';
    ctx.font = '600 16px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(lbl, kx, cy + 128);
  });

  // Bottom attribution
  ctx.fillStyle = 'rgba(245,245,247,0.52)';
  ctx.font = '600 18px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('Generated by BreatheWise GenAI · https://breathewise-urban-air-quality.netlify.app', 84, H - 68);

  // Trigger instant PNG download
  const link = document.createElement('a');
  link.download = `breathewise-${city.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-smog-card.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
