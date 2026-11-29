/**
 * Multimodal Vision Audit helpers: image downscaling, optical haze/contrast telemetry,
 * sample test-scene generator, and structured report renderer.
 */

import { escapeHtml } from './markdown.js';

export function extractImageStats(canvas) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  const data = ctx.getImageData(0, 0, w, h).data;
  let sumLum = 0;
  let sumLumSq = 0;
  let hazyPx = 0;
  let count = 0;

  for (let i = 0; i < data.length; i += 64) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    sumLum += lum;
    sumLumSq += lum * lum;
    const maxCh = Math.max(r, g, b);
    const sat = (maxCh - Math.min(r, g, b)) / (maxCh + 1);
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

export function downscaleImageFile(file, onReady) {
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
      onReady(c.toDataURL('image/jpeg', 0.84), extractImageStats(c));
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

export function buildSampleVisionScene(auditType = 'room') {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 400;
  const ctx = c.getContext('2d');

  if (auditType === 'sky') {
    const g = ctx.createLinearGradient(0, 0, 0, 400);
    g.addColorStop(0, '#94a3b8');
    g.addColorStop(0.55, '#d6c5b3');
    g.addColorStop(1, '#a89f91');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 640, 400);
    ctx.fillStyle = 'rgba(255, 224, 178, 0.55)';
    ctx.beginPath();
    ctx.arc(470, 130, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(71, 85, 105, 0.45)';
    for (let i = 0; i < 9; i++) {
      ctx.fillRect(20 + i * 70, 210 + (i % 3) * 35, 52, 190);
    }
  } else {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, 640, 400);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 285, 640, 115);
    const sky = ctx.createLinearGradient(0, 55, 0, 235);
    sky.addColorStop(0, '#a89f91');
    sky.addColorStop(1, '#d9b99b');
    ctx.fillStyle = sky;
    ctx.fillRect(150, 55, 340, 180);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 8;
    ctx.strokeRect(150, 55, 340, 180);
    ctx.beginPath();
    ctx.moveTo(320, 55);
    ctx.lineTo(320, 235);
    ctx.stroke();
    ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
    ctx.beginPath();
    ctx.moveTo(320, 60);
    ctx.lineTo(440, 390);
    ctx.lineTo(250, 390);
    ctx.closePath();
    ctx.fill();
  }

  return { dataUrl: c.toDataURL('image/jpeg', 0.88), stats: extractImageStats(c) };
}

export function renderVisionReportHtml(res) {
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

  return `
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
}
