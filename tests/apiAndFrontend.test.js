import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import netlifyApiHandler from '../netlify/functions/api.mjs';
import { checkRateLimit } from '../lib/apiRouter.js';
import { escapeHtml, renderMarkdown } from '../public/markdown.js';
import { renderVisionReportHtml } from '../public/visionAudit.js';
import { renderAqiGauge, renderHourlySmogChart, renderExposureComparison } from '../public/charts.js';
import { TRANSLATIONS, t } from '../public/i18n.js';
import { stripMarkdownForSpeech } from '../public/voiceEngine.js';
import { getAirQualityReport } from '../lib/airQualityData.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('Netlify Serverless API Integration (/api/*)', () => {
  it('serves GET /api/health, /api/cities, /api/air-quality, and /api/catalog cleanly', async () => {
    const health = await netlifyApiHandler(new Request('https://example.com/api/health'));
    assert.equal(health.status, 200);
    assert.equal((await health.json()).ok, true);

    const cities = await netlifyApiHandler(new Request('https://example.com/api/cities'));
    assert.equal(cities.status, 200);
    assert.ok((await cities.json()).cities.length >= 10);

    const aq = await netlifyApiHandler(new Request('https://example.com/api/air-quality?city=mumbai&live=false'));
    assert.equal(aq.status, 200);
    assert.equal((await aq.json()).city.name, 'Mumbai');

    const catalog = await netlifyApiHandler(new Request('https://example.com/api/catalog'));
    assert.equal(catalog.status, 200);
    const catJson = await catalog.json();
    assert.ok(catJson.iaqHacks.length >= 7 && catJson.sustainableSwaps.length >= 7);
  });

  it('serves POST /api/chat, /api/routine, /api/community-brief, /api/vision-audit and validates errors', async () => {
    const emptyChat = await netlifyApiHandler(
      new Request('https://example.com/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: '   ' })
      })
    );
    assert.equal(emptyChat.status, 400);

    const chat = await netlifyApiHandler(
      new Request('https://example.com/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'Best time to ventilate?', language: 'en' })
      })
    );
    assert.equal(chat.status, 200);
    assert.ok((await chat.json()).groundingSources.length >= 4);

    const routine = await netlifyApiHandler(
      new Request('https://example.com/api/routine', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ dayType: 'emergency' })
      })
    );
    assert.equal(routine.status, 200);
    assert.equal((await routine.json()).blocks.length, 6);

    const brief = await netlifyApiHandler(
      new Request('https://example.com/api/community-brief', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ householdCount: 60, channel: 'whatsapp', language: 'hinglish' })
      })
    );
    assert.equal(brief.status, 200);
    assert.ok((await brief.json()).text.includes('60'));

    const vision = await netlifyApiHandler(
      new Request('https://example.com/api/vision-audit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ auditType: 'room', imageStats: { hazeScore: 0.7 } })
      })
    );
    assert.equal(vision.status, 200);
    assert.equal((await vision.json()).auditType, 'room');

    const notFound = await netlifyApiHandler(new Request('https://example.com/api/unknown-route'));
    assert.equal(notFound.status, 404);
  });

  it('enforces strict input validation, security headers, and rate limiting across API routes', async () => {
    const badCoords = await netlifyApiHandler(new Request('https://example.com/api/air-quality?lat=999&lon=77'));
    assert.equal(badCoords.status, 400);
    assert.equal(badCoords.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(badCoords.headers.get('x-frame-options'), 'DENY');
    assert.ok(badCoords.headers.get('referrer-policy'));

    const tooLongChat = await netlifyApiHandler(
      new Request('https://example.com/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'x'.repeat(2100) })
      })
    );
    assert.equal(tooLongChat.status, 400);

    const badMime = await netlifyApiHandler(
      new Request('https://example.com/api/vision-audit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mimeType: 'image/svg+xml', auditType: 'room' })
      })
    );
    assert.equal(badMime.status, 400);

    const hugeImg = await netlifyApiHandler(
      new Request('https://example.com/api/vision-audit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mimeType: 'image/jpeg', imageBase64: 'A'.repeat(2_900_000) })
      })
    );
    assert.equal(hugeImg.status, 413);

    // Sliding window rate limiter
    assert.equal(checkRateLimit('test-ip-1', 2, 60000), true);
    assert.equal(checkRateLimit('test-ip-1', 2, 60000), true);
    assert.equal(checkRateLimit('test-ip-1', 2, 60000), false);
  });
});

describe('Security, Frontend Integrity, SVG Charts, i18n & Accessibility', () => {
  it('escapes raw HTML / script tags in Markdown & Vision renderers to prevent XSS', () => {
    const payload = '### Heading\n#### Sub\n- item **bold** *italic* `code`\n1. step one\n> quote <script>alert(1)</script>';
    const out = renderMarkdown(payload);
    assert.ok(!out.includes('<script>'));
    assert.ok(out.includes('&lt;script&gt;'));
    assert.ok(out.includes('<h3>Heading</h3>'));
    assert.ok(out.includes('<h4>Sub</h4>'));
    assert.ok(out.includes('<ul><li>'));
    assert.ok(out.includes('<ol><li>'));
    assert.ok(out.includes('<blockquote>'));
    assert.equal(escapeHtml('"><img onerror=x>'), '&quot;&gt;&lt;img onerror=x&gt;');

    const vHtml = renderVisionReportHtml({
      headline: '<img src=x onerror=alert(1)>',
      riskLevel: 'High',
      estimatedPm25DropPct: 70,
      detectedObservations: ['Obs 1'],
      priorityFixes: [{ title: 'Fix', cost: 'Free', impact: '-50%', step: 'Seal gap' }],
      directImpactSummary: 'Clean air'
    });
    assert.ok(!vHtml.includes('<img src=x'));
    assert.ok(vHtml.includes('&lt;img'));
  });

  it('sanitizes markdown and chemical units cleanly for natural voice TTS', () => {
    const clean = stripMarkdownForSpeech('### **PM2.5** is 190 µg/m³ & CO₂e!');
    assert.ok(!clean.includes('#') && !clean.includes('*'));
    assert.ok(clean.includes('micrograms per cubic meter'));
  });

  it('renders valid SVG charts with zero NaN or undefined attributes', async () => {
    const aq = await getAirQualityReport('delhi', { preferLive: false });
    const svgs = [
      renderAqiGauge(aq.current.aqi, aq.current.color, aq.current.category, aq.current.pm25),
      renderHourlySmogChart(aq.hourly, aq.windows),
      renderExposureComparison(aq.current.pm25, 68, 65)
    ];
    for (const s of svgs) {
      assert.ok(s.length > 500);
      assert.ok(!s.includes('NaN') && !s.includes('undefined'));
    }
  });

  it('verifies every DOM ID, i18n key, PWA manifest, and WCAG accessibility landmark', () => {
    const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const appJs = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');
    const chartsJs = fs.readFileSync(path.join(ROOT, 'public/charts.js'), 'utf8');
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/manifest.json'), 'utf8'));

    // DOM IDs match
    const combined = `${html}\n${chartsJs}`;
    const ids = [...new Set([...appJs.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)].map((m) => m[1]))];
    const missingIds = ids.filter((id) => !combined.includes(`id="${id}"`));
    assert.deepEqual(missingIds, []);

    // All i18n keys exist in en, hi, hinglish and t() helper resolves cleanly
    const i18nKeys = [...new Set([...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]))];
    for (const lang of ['en', 'hi', 'hinglish']) {
      const missing = i18nKeys.filter((k) => !TRANSLATIONS[lang][k]);
      assert.deepEqual(missing, []);
    }
    assert.equal(t('en', 'tabOverview'), 'Overview');
    assert.equal(t('unknown', 'tabOverview'), 'Overview');

    // WCAG Accessibility strict assertions: 0 unlabeled inputs, 0 unlabeled decorative SVGs
    const svgs = [...html.matchAll(/<svg[^>]*>/g)].map((m) => m[0]);
    const svgsNoAria = svgs.filter((s) => !s.includes('aria-hidden') && !s.includes('aria-label') && !s.includes('role='));
    assert.deepEqual(svgsNoAria, []);

    const inputs = [...html.matchAll(/<(input|select|textarea)[^>]*>/g)].map((m) => m[0]);
    const inputsNoLabel = inputs.filter((i) => {
      const idMatch = i.match(/id="([^"]+)"/);
      const hasAria = i.includes('aria-label');
      const hasFor = idMatch && html.includes(`for="${idMatch[1]}"`);
      const isCheckbox = i.includes('type="checkbox"');
      return !hasAria && !hasFor && !isCheckbox;
    });
    assert.deepEqual(inputsNoLabel, []);

    assert.ok(html.includes('class="skip-link"'));
    assert.ok(html.includes('<main id="mainContent"'));
    assert.ok(html.includes('<footer class="app-footer">'));
    assert.ok(html.includes('role="status" aria-live="polite"'));
    assert.ok(html.includes('aria-controls="view-overview"'));

    // PWA manifest checks
    assert.equal(manifest.display, 'standalone');
    assert.ok(manifest.icons.length >= 1);
  });
});
