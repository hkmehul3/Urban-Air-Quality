import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  IAQ_HACKS,
  SUSTAINABLE_SWAPS,
  calculateImpact
} from '../lib/knowledgeBase.js';
import {
  computeHouseholdImpact,
  computeReadinessScore,
  computeCommuteModes
} from '../public/impactCalc.js';

describe('Indoor Air Quality Knowledge Base Integrity', () => {
  it('provides structured, science-backed IAQ hacks across multiple budget tiers', () => {
    assert.ok(IAQ_HACKS.length >= 7);
    const tiers = new Set(IAQ_HACKS.map((h) => h.budgetTier));
    assert.ok(tiers.has('free'));
    assert.ok(tiers.has('low-cost'));
    assert.ok(tiers.has('mid-range'));

    for (const h of IAQ_HACKS) {
      assert.ok(h.id && h.title && h.summary && h.whyItWorks && h.directImpact);
      assert.ok(h.pm25ReductionPct > 0 && h.pm25ReductionPct <= 95);
      assert.ok(Array.isArray(h.steps) && h.steps.length >= 3);
    }
  });

  it('provides transparent emission factors for all sustainable alternatives', () => {
    assert.ok(SUSTAINABLE_SWAPS.length >= 7);
    for (const s of SUSTAINABLE_SWAPS) {
      assert.ok(s.id && s.title && s.directExplanation);
      assert.ok(s.co2KgPerWeek > 0);
      assert.ok(s.pm25GramsPerWeek > 0);
      assert.ok(s.exposureReductionPct > 0);
    }
  });
});

describe('Personal & Community Impact Mathematics', () => {
  it('scales community CO2e and PM2.5 savings linearly with participating households', () => {
    const ids = ['transit-shift', 'school-carpool', 'zero-waste-burning'];
    const single = calculateImpact(ids, 1, 200);
    const fifty = calculateImpact(ids, 50, 200);

    assert.equal(Math.round(fifty.community.seasonCo2Kg), Math.round(single.community.seasonCo2Kg * 50));
    assert.equal(Math.round(fifty.community.seasonPm25Grams), Math.round(single.community.seasonPm25Grams * 50));
    assert.ok(single.effectivePm25 < single.baselinePm25);
    assert.ok(single.avoidedCigsPerMonthPerPerson > 0);
  });

  it('caps personal exposure reduction realistically at <= 85% even when all swaps are enabled', () => {
    const allIds = SUSTAINABLE_SWAPS.map((s) => s.id);
    const result = calculateImpact(allIds, 100, 240);
    assert.ok(result.exposureReductionPct <= 85);
    assert.ok(result.effectivePm25 >= 8);
  });

  it('computes client household impact, Smog Readiness Score (0-100), and commute comparisons', () => {
    const impact = computeHouseholdImpact({
      sustainableSwaps: SUSTAINABLE_SWAPS,
      activeSwaps: ['school-carpool', 'electric-induction-cooking'],
      currentPm25: 190,
      householdCount: 25,
      routineDoneCount: 4
    });
    assert.ok(impact.exposureReductionPct > 30);
    assert.ok(impact.seasonCo2Community > 5000);

    const low = computeReadinessScore({ profile: { hasPurifier: false, cookingFuel: 'LPG / Piped Gas', commuteMode: 'Car' }, routineDoneCount: 0, activeSwapsCount: 0 });
    const high = computeReadinessScore({ profile: { hasPurifier: true, cookingFuel: 'Induction / Electric', commuteMode: 'Metro / Public Bus' }, routineDoneCount: 6, activeSwapsCount: 5 });
    assert.ok(low.score < 40 && high.score === 100);
    assert.equal(high.tier, 'Resilient');

    const masked = computeCommuteModes({ km: 20, pm25: 200, maskOn: true });
    const unmasked = computeCommuteModes({ km: 20, pm25: 200, maskOn: false });
    assert.equal(masked.length, 4);
    assert.ok(masked[0].inhaledUgPerTrip < unmasked[0].inhaledUgPerTrip * 0.2);
    assert.ok(masked[2].co2Winter < masked[0].co2Winter);
  });
});
