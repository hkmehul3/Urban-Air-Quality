/**
 * Crisp zero-dependency SVG chart renderers for BreatheWise.
 */

export function renderAqiGauge(aqi, color, category, pm25) {
  const clamped = Math.max(0, Math.min(500, Number(aqi) || 0));
  const pct = clamped / 500;
  const radius = 84;
  const cx = 110;
  const cy = 108;
  const startAngle = -210;
  const endAngle = 30;
  const sweep = endAngle - startAngle; // 240 deg

  const polar = (deg) => {
    const rad = (deg * Math.PI) / 180;
    return {
      x: cx + radius * Math.cos(rad),
      y: cy + radius * Math.sin(rad)
    };
  };

  const arcPath = (fromDeg, toDeg) => {
    const start = polar(fromDeg);
    const end = polar(toDeg);
    const largeArc = toDeg - fromDeg > 180 ? 1 : 0;
    return `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
  };

  const activeEnd = startAngle + sweep * Math.max(0.03, pct);
  const knob = polar(activeEnd);

  return `
    <svg viewBox="0 0 220 185" class="aqi-gauge-svg" role="img" aria-label="AQI ${clamped} ${category}">
      <defs>
        <linearGradient id="aqiTrackGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#10b981"/>
          <stop offset="25%" stop-color="#f59e0b"/>
          <stop offset="50%" stop-color="#ea580c"/>
          <stop offset="72%" stop-color="#dc2626"/>
          <stop offset="88%" stop-color="#9333ea"/>
          <stop offset="100%" stop-color="#881337"/>
        </linearGradient>
      </defs>
      <path d="${arcPath(startAngle, endAngle)}" fill="none" stroke="rgba(15, 23, 42, 0.08)" stroke-width="14" stroke-linecap="round"/>
      <path d="${arcPath(startAngle, endAngle)}" fill="none" stroke="url(#aqiTrackGrad)" stroke-width="14" stroke-linecap="round" opacity="0.22"/>
      <path d="${arcPath(startAngle, activeEnd)}" fill="none" stroke="${color}" stroke-width="14" stroke-linecap="round"/>
      <circle cx="${knob.x.toFixed(1)}" cy="${knob.y.toFixed(1)}" r="7" fill="#ffffff" stroke="${color}" stroke-width="3.5"/>
      <text x="${cx}" y="96" text-anchor="middle" class="gauge-value">${clamped}</text>
      <text x="${cx}" y="118" text-anchor="middle" class="gauge-label">US AQI</text>
      <text x="${cx}" y="142" text-anchor="middle" class="gauge-sub">PM2.5: ${pm25} µg/m³</text>
      <text x="34" y="168" text-anchor="middle" class="gauge-tick">0</text>
      <text x="110" y="176" text-anchor="middle" class="gauge-tick" fill="${color}" font-weight="600">${escapeSvg(category)}</text>
      <text x="186" y="168" text-anchor="middle" class="gauge-tick">500+</text>
    </svg>
  `;
}

export function renderHourlySmogChart(hourly = [], windows = null) {
  if (!hourly.length) return '';

  const width = 680;
  const height = 228;
  const padL = 44;
  const padR = 16;
  const padT = 24;
  const padB = 34;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;

  const maxPm = Math.max(80, ...hourly.map((h) => h.pm25)) * 1.12;
  const xFor = (i) => padL + (i / (hourly.length - 1)) * chartW;
  const yFor = (val) => padT + chartH - (val / maxPm) * chartH;

  const points = hourly.map((h, i) => ({ x: xFor(i), y: yFor(h.pm25), ...h }));
  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + chartH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + chartH).toFixed(1)} Z`;

  // Highlighted bands
  let bestBand = '';
  let worstBand = '';
  if (windows?.bestWindow) {
    const x1 = xFor(windows.bestWindow.startHour);
    const x2 = xFor(Math.min(23, windows.bestWindow.endHour));
    bestBand = `
      <rect x="${x1.toFixed(1)}" y="${padT}" width="${Math.max(12, x2 - x1).toFixed(1)}" height="${chartH}" rx="6" fill="rgba(16, 185, 129, 0.14)" stroke="rgba(16, 185, 129, 0.35)" stroke-dasharray="4 3"/>
      <text x="${((x1 + x2) / 2).toFixed(1)}" y="${padT + 14}" text-anchor="middle" class="chart-band-label good">Best Ventilation</text>
    `;
  }
  if (windows?.worstWindow) {
    const x1 = xFor(windows.worstWindow.startHour);
    const x2 = xFor(Math.min(23, windows.worstWindow.endHour));
    worstBand = `
      <rect x="${x1.toFixed(1)}" y="${padT}" width="${Math.max(12, x2 - x1).toFixed(1)}" height="${chartH}" rx="6" fill="rgba(220, 38, 38, 0.10)" stroke="rgba(220, 38, 38, 0.28)" stroke-dasharray="4 3"/>
      <text x="${((x1 + x2) / 2).toFixed(1)}" y="${padT + 14}" text-anchor="middle" class="chart-band-label danger">Peak Inversion</text>
    `;
  }

  // Horizontal gridlines
  const yTicks = [0, 0.33, 0.66, 1].map((t) => Math.round(maxPm * t));
  const gridLines = yTicks
    .map((val) => {
      const y = yFor(val);
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="rgba(15, 23, 42, 0.08)" stroke-width="1"/>
        <text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" class="chart-axis-text">${val}</text>
      `;
    })
    .join('');

  // X labels every 3 hours
  const xLabels = points
    .filter((_, i) => i % 3 === 0 || i === 23)
    .map(
      (p) =>
        `<text x="${p.x.toFixed(1)}" y="${height - 10}" text-anchor="middle" class="chart-axis-text">${p.hour === 0 ? '12a' : p.hour === 12 ? '12p' : p.hour > 12 ? `${p.hour - 12}p` : `${p.hour}a`}</text>`
    )
    .join('');

  // Current hour marker + interactive hover dots
  const dots = points
    .map((p) => {
      const dotColor = p.aqi > 200 ? '#9333ea' : p.aqi > 150 ? '#dc2626' : p.aqi > 100 ? '#ea580c' : p.aqi > 50 ? '#d97706' : '#10b981';
      return `
        <g class="chart-point" data-hour="${p.hour}" data-label="${p.label}" data-pm25="${p.pm25}" data-aqi="${p.aqi}">
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.isCurrent ? 5.5 : 3}" fill="${p.isCurrent ? '#0f172a' : dotColor}" stroke="#ffffff" stroke-width="${p.isCurrent ? 2.5 : 1.5}"/>
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="12" fill="transparent" class="chart-hit"/>
          ${p.isCurrent ? `<text x="${p.x.toFixed(1)}" y="${Math.max(padT + 12, p.y - 11).toFixed(1)}" text-anchor="middle" class="chart-now-tag">Now</text>` : ''}
        </g>
      `;
    })
    .join('');

  return `
    <div class="chart-wrap">
      <svg viewBox="0 0 ${width} ${height}" class="hourly-chart-svg" role="img" aria-label="24-hour PM2.5 smog forecast">
        <defs>
          <linearGradient id="smogAreaGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#ea580c" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="#ea580c" stop-opacity="0.02"/>
          </linearGradient>
        </defs>
        ${gridLines}
        ${worstBand}
        ${bestBand}
        <path d="${areaPath}" fill="url(#smogAreaGrad)"/>
        <path d="${linePath}" fill="none" stroke="#c2410c" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
        ${xLabels}
        ${dots}
        <text x="8" y="${padT - 8}" class="chart-unit-label">PM2.5 (µg/m³)</text>
      </svg>
      <div class="chart-tooltip" id="hourlyChartTooltip" hidden></div>
    </div>
  `;
}

export function renderExposureComparison(baselinePm25, effectivePm25, reductionPct) {
  const maxVal = Math.max(50, baselinePm25);
  const basePct = 100;
  const effPct = Math.max(6, Math.round((effectivePm25 / maxVal) * 100));
  const whoPct = Math.min(95, Math.max(4, Math.round((15 / maxVal) * 100)));

  return `
    <div class="exposure-bars">
      <div class="exposure-row">
        <div class="exposure-row-head">
          <span>Unprotected Outdoor Baseline</span>
          <strong class="mono">${baselinePm25} µg/m³</strong>
        </div>
        <div class="exposure-track">
          <div class="exposure-fill baseline" style="width:${basePct}%"></div>
          <div class="who-marker" style="left:${whoPct}%" title="WHO 24h Guideline: 15 µg/m³"></div>
        </div>
      </div>
      <div class="exposure-row">
        <div class="exposure-row-head">
          <span>With Your Active Routine & Swaps</span>
          <strong class="mono text-good">${effectivePm25} µg/m³ (-${reductionPct}%)</strong>
        </div>
        <div class="exposure-track">
          <div class="exposure-fill protected" style="width:${effPct}%"></div>
          <div class="who-marker" style="left:${whoPct}%" title="WHO 24h Guideline: 15 µg/m³"></div>
        </div>
      </div>
      <div class="who-legend">
        <span class="who-dot"></span> Dashed line marks WHO 24-hour safe PM2.5 guideline (15 µg/m³)
      </div>
    </div>
  `;
}

function escapeSvg(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
