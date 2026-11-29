import test from 'node:test';
import assert from 'node:assert/strict';

import { pm25ToAqi, getAqiMeta, getAirQualityReport } from '../lib/airQualityData.js';
import { calculateImpact, IAQ_HACKS, SUSTAINABLE_SWAPS } from '../lib/knowledgeBase.js';
import {
  generateChatReply,
  generateDailyRoutine,
  generateCommunityBrief,
  generateVisionAudit
} from '../lib/aiEngine.js';
import netlifyApiHandler from '../netlify/functions/api.mjs';

test('EPA PM2.5 -> AQI breakpoints cover all 6 health categories accurately', () => {
  assert.ok(pm25ToAqi(5) <= 50);
  assert.equal(getAqiMeta(pm25ToAqi(5)).level, 'good');

  assert.ok(pm25ToAqi(20) > 50 && pm25ToAqi(20) <= 100);
  assert.equal(getAqiMeta(pm25ToAqi(20)).level, 'moderate');

  assert.ok(pm25ToAqi(45) > 100 && pm25ToAqi(45) <= 150);
  assert.equal(getAqiMeta(pm25ToAqi(45)).level, 'sensitive');

  assert.ok(pm25ToAqi(90) > 150 && pm25ToAqi(90) <= 200);
  assert.equal(getAqiMeta(pm25ToAqi(90)).level, 'unhealthy');

  assert.ok(pm25ToAqi(180) > 200 && pm25ToAqi(180) <= 300);
  assert.equal(getAqiMeta(pm25ToAqi(180)).level, 'very-unhealthy');

  assert.ok(pm25ToAqi(350) > 300);
  assert.equal(getAqiMeta(pm25ToAqi(350)).level, 'hazardous');
});

test('Air quality report models 24h diurnal curve, midday safe window, and GPS fallback', async () => {
  const delhi = await getAirQualityReport('delhi', { preferLive: false });
  assert.equal(delhi.city.name, 'New Delhi');
  assert.equal(delhi.hourly.length, 24);
  assert.ok(delhi.windows.bestWindow.avgPm25 < delhi.windows.worstWindow.avgPm25);

  const gps = await getAirQualityReport('', { preferLive: false, lat: 28.55, lon: 77.25 });
  assert.ok(gps.city.name.includes('28.55'));
  assert.equal(gps.hourly.length, 24);
});

test('Impact math scales cleanly from 1 family to 100-family community', () => {
  assert.ok(IAQ_HACKS.length >= 6);
  assert.ok(SUSTAINABLE_SWAPS.length >= 6);

  const one = calculateImpact(['transit-shift', 'zero-waste-burning'], 1, 200);
  const hundred = calculateImpact(['transit-shift', 'zero-waste-burning'], 100, 200);

  assert.ok(one.exposureReductionPct > 0 && one.exposureReductionPct <= 85);
  assert.ok(one.effectivePm25 < one.baselinePm25);
  assert.equal(Math.round(hundred.community.seasonCo2Kg), Math.round(one.community.seasonCo2Kg * 100));
  assert.ok(hundred.community.equivalentCarsRemoved > 50);
});

test('GenAI advisor handles multilingual replies, impact badges, and one-click actions', async () => {
  const aq = await getAirQualityReport('delhi', { preferLive: false });

  for (const lang of ['en', 'hi', 'hinglish']) {
    const res = await generateChatReply({
      message: 'How do I build a DIY air purifier on a budget?',
      airQuality: aq,
      language: lang
    });
    assert.ok(res.reply.length > 150);
    assert.ok(res.impactBadge?.label);
    assert.equal(res.suggestedAction?.tab, 'iaq');
  }

  const asthma = await generateChatReply({
    message: 'How do I protect my asthmatic child during winter smog?',
    airQuality: aq,
    language: 'en'
  });
  assert.ok(asthma.impactBadge.label.includes('65'));
  assert.ok(Array.isArray(asthma.groundingSources) && asthma.groundingSources.length >= 4);
});

test('Routine generator and community brief return structured valid outputs', async () => {
  const aq = await getAirQualityReport('delhi', { preferLive: false });
  const routine = await generateDailyRoutine({ airQuality: aq, dayType: 'workday' });
  assert.equal(routine.blocks.length, 6);
  assert.ok(routine.estimatedCo2SavedKg > 0);

  const brief = await generateCommunityBrief({
    airQuality: aq,
    activeSwaps: ['school-carpool', 'zero-waste-burning'],
    householdCount: 100,
    channel: 'whatsapp',
    language: 'hi'
  });
  assert.ok(brief.text.includes('100'));
});

test('Multimodal Vision Audit produces structured room, kitchen, and sky reports', async () => {
  const aq = await getAirQualityReport('delhi', { preferLive: false });
  for (const auditType of ['room', 'kitchen', 'sky']) {
    const res = await generateVisionAudit({
      auditType,
      imageStats: { brightness: 0.55, contrast: 0.22, hazeScore: 0.78 },
      airQuality: aq
    });
    assert.ok(res.headline.length > 10);
    assert.ok(res.detectedObservations.length >= 2);
    assert.ok(res.priorityFixes.length >= 3);
    assert.ok(res.directImpactSummary.length > 20);
  }
});

test('Netlify Serverless Function handles all API routes and error codes cleanly', async () => {
  const health = await netlifyApiHandler(new Request('https://example.com/api/health'));
  assert.equal(health.status, 200);
  assert.equal((await health.json()).ok, true);

  const badChat = await netlifyApiHandler(
    new Request('https://example.com/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: '' })
    })
  );
  assert.equal(badChat.status, 400);

  const vision = await netlifyApiHandler(
    new Request('https://example.com/api/vision-audit', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ auditType: 'sky', imageStats: { hazeScore: 0.82 } })
    })
  );
  assert.equal(vision.status, 200);
  const vJson = await vision.json();
  assert.equal(vJson.auditType, 'sky');

  const notFound = await netlifyApiHandler(new Request('https://example.com/api/does-not-exist'));
  assert.equal(notFound.status, 404);
});
