import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { getAirQualityReport } from '../lib/airQualityData.js';
import {
  generateChatReply,
  generateDailyRoutine,
  generateCommunityBrief,
  generateVisionAudit,
  getEngineStatus
} from '../lib/aiEngine.js';

describe('GenAI Engine — Multilingual Chat, Grounding & Domain Safety', () => {
  it('returns grounded replies, impact pills, suggested actions, and 5 sources across en, hi, hinglish', async () => {
    const aq = await getAirQualityReport('delhi', { preferLive: false });

    for (const language of ['en', 'hi', 'hinglish']) {
      const res = await generateChatReply({
        message: 'How do I build a DIY air purifier on a budget?',
        airQuality: aq,
        language,
        activeSwaps: ['school-carpool']
      });
      assert.ok(res.reply.length > 150);
      assert.ok(res.impactBadge?.label);
      assert.equal(res.suggestedAction?.tab, 'iaq');
      assert.ok(Array.isArray(res.groundingSources) && res.groundingSources.length === 5);
      assert.ok(Array.isArray(res.followUps) && res.followUps.length >= 2);
    }
  });

  it('provides accurate domain protocols for masks, asthma/kids, CADR buying, and exercise', async () => {
    const aq = await getAirQualityReport('delhi', { preferLive: false });

    const mask = await generateChatReply({ message: 'Compare N95 vs KF94 vs surgical mask', airQuality: aq });
    assert.ok(mask.reply.includes('N95'));
    assert.ok(mask.impactBadge.label.includes('95%'));

    const asthma = await generateChatReply({ message: 'How to protect my asthmatic child?', airQuality: aq });
    assert.ok(asthma.reply.toLowerCase().includes('asthma'));
    assert.ok(asthma.impactBadge.label.includes('65'));

    const cadr = await generateChatReply({ message: 'Which HEPA purifier CADR should I buy?', airQuality: aq });
    assert.ok(cadr.reply.includes('CADR'));

    const jog = await generateChatReply({ message: 'Is morning jogging safe today?', airQuality: aq });
    assert.equal(jog.suggestedAction?.tab, 'routine');
  });

  it('generates structured 6-block low-emission routines across all day types', async () => {
    const aq = await getAirQualityReport('lahore', { preferLive: false });
    for (const dayType of ['workday', 'weekend', 'emergency']) {
      const routine = await generateDailyRoutine({ airQuality: aq, dayType });
      assert.equal(routine.blocks.length, 6);
      assert.ok(routine.estimatedExposureDropPct >= 50);
      assert.ok(routine.estimatedCo2SavedKg > 0);
    }
  });

  it('drafts community briefs across WhatsApp, Email, Noticeboard, and Hindi/Hinglish', async () => {
    const aq = await getAirQualityReport('delhi', { preferLive: false });
    for (const channel of ['whatsapp', 'email', 'noticeboard']) {
      const res = await generateCommunityBrief({
        airQuality: aq,
        activeSwaps: ['school-carpool', 'zero-waste-burning'],
        householdCount: 120,
        channel,
        language: 'en'
      });
      assert.ok(res.text.includes('120'));
      assert.ok(res.impact.community.seasonCo2Kg > 10000);
    }

    const hi = await generateCommunityBrief({ airQuality: aq, householdCount: 80, language: 'hi' });
    assert.ok(hi.text.includes('80'));
  });

  it('produces structured multimodal Vision Audit reports for room, kitchen, and sky photos', async () => {
    const aq = await getAirQualityReport('delhi', { preferLive: false });
    for (const auditType of ['room', 'kitchen', 'sky']) {
      const res = await generateVisionAudit({
        auditType,
        imageStats: { brightness: 0.54, contrast: 0.24, hazeScore: 0.76 },
        airQuality: aq
      });
      assert.equal(res.auditType, auditType);
      assert.ok(res.detectedObservations.length >= 3);
      assert.ok(res.priorityFixes.length >= 3);
      assert.ok(res.directImpactSummary.length > 25);
    }

    const status = getEngineStatus();
    assert.ok(status.defaultGeminiModel.includes('gemini'));
  });
});
