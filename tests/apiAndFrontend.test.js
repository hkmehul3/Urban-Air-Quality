import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import netlifyApiHandler from '../netlify/functions/api.mjs';
import { escapeHtml, renderMarkdown } from '../public/markdown.js';
import { renderAqiGauge, renderHourlySmogChart, renderExposureComparison } from '../public/charts.js';
import { TRANSLATIONS } from '../public/i18n.js';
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
});

describe('Security, Frontend Integrity, SVG Charts, i18n & Accessibility', () => {
  it('escapes raw HTML / script tags in Markdown renderer to prevent XSS', () => {
    const payload = 'Hello <script>alert(1)</script> **bold** `code`';
    const out = renderMarkdown(payload);
    assert.ok(!out.includes('<script>'));
    assert.ok(out.includes('&lt;script&gt;'));
    assert.ok(out.includes('<strong>bold</strong>'));
    assert.equal(escapeHtml('"><img onerror=x>'), '&quot;&gt;&lt;img onerror=x&gt;');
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

    // All i18n keys exist in en, hi, hinglish
    const i18nKeys = [...new Set([...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]))];
    for (const lang of ['en', 'hi', 'hinglish']) {
      const missing = i18nKeys.filter((k) => !TRANSLATIONS[lang][k]);
      assert.deepEqual(missing, []);
    }

    // Accessibility landmarks & ARIA checks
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
