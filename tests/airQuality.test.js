import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  CURATED_CITIES,
  pm25ToAqi,
  getAqiMeta,
  getAirQualityReport
} from '../lib/airQualityData.js';

describe('US EPA PM2.5 to AQI Calculation & Metadata', () => {
  it('maps PM2.5 concentrations accurately across all 6 AQI severity tiers', () => {
    const cases = [
      [5, 0, 50, 'good'],
      [20, 51, 100, 'moderate'],
      [45, 101, 150, 'sensitive'],
      [90, 151, 200, 'unhealthy'],
      [180, 201, 300, 'very-unhealthy'],
      [350, 301, 500, 'hazardous']
    ];
    for (const [pm25, minAqi, maxAqi, expectedLevel] of cases) {
      const aqi = pm25ToAqi(pm25);
      assert.ok(aqi >= minAqi && aqi <= maxAqi, `PM2.5=${pm25} yielded AQI=${aqi}`);
      const meta = getAqiMeta(aqi);
      assert.equal(meta.level, expectedLevel);
      assert.ok(meta.maskGuidance.length > 10);
      assert.ok(meta.ventilationGuidance.length > 10);
    }
  });

  it('clamps negative and extreme PM2.5 values safely', () => {
    assert.equal(pm25ToAqi(-15), 0);
    assert.equal(pm25ToAqi(900), 500);
  });
});

describe('Diurnal Winter Smog Telemetry & GPS Fallback', () => {
  it('ships complete curated city metadata with valid coordinates', () => {
    assert.ok(CURATED_CITIES.length >= 10);
    for (const c of CURATED_CITIES) {
      assert.ok(c.id && c.name && c.region);
      assert.ok(Number.isFinite(c.lat) && Number.isFinite(c.lon));
      assert.ok(c.basePm25 > 0);
      assert.ok(Array.isArray(c.primarySources) && c.primarySources.length >= 2);
    }
  });

  it('produces a 24-hour winter inversion curve where midday is cleaner than peak smog', async () => {
    const report = await getAirQualityReport('delhi', { preferLive: false });
    assert.equal(report.city.name, 'New Delhi');
    assert.equal(report.hourly.length, 24);
    assert.ok(report.windows.bestWindow.avgPm25 < report.windows.worstWindow.avgPm25);
    assert.ok(report.current.cigarettesPerDay > 0);
  });

  it('generates deterministic winter profiles for arbitrary custom cities', async () => {
    const first = await getAirQualityReport('Jaipur', { preferLive: false });
    const second = await getAirQualityReport('Jaipur', { preferLive: false });
    assert.equal(first.city.name, 'Jaipur');
    assert.equal(first.current.pm25, second.current.pm25);
    assert.equal(first.hourly.length, 24);
  });

  it('supports direct GPS coordinate lookups with regional fallback offline', async () => {
    const gps = await getAirQualityReport('', {
      preferLive: false,
      lat: 28.55,
      lon: 77.25
    });
    assert.ok(gps.city.name.includes('28.55'));
    assert.equal(gps.hourly.length, 24);
    assert.equal(gps.city.lat, 28.55);
  });
});
