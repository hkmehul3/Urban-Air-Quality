/**
 * Pure impact, Smog Readiness Score, and Commute Comparator calculations for BreatheWise.
 */

const WINTER_WEEKS = 14;
const WINTER_COMMUTE_DAYS = 70;

export function computeHouseholdImpact({
  sustainableSwaps = [],
  activeSwaps = [],
  currentPm25 = 180,
  householdCount = 1,
  routineDoneCount = 0
}) {
  const active = sustainableSwaps.filter((s) => activeSwaps.includes(s.id));
  const households = Math.max(1, Number(householdCount) || 1);

  const weeklyCo2 = active.reduce((sum, s) => sum + s.co2KgPerWeek, 0);
  const weeklyPm25g = active.reduce((sum, s) => sum + s.pm25GramsPerWeek, 0);
  const weeklyNoxg = active.reduce((sum, s) => sum + s.noxGramsPerWeek, 0);

  const routineBonusPct = Math.min(18, Math.max(0, routineDoneCount) * 3);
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

export function computeReadinessScore({
  profile = {},
  sanctuaryTested = false,
  routineDoneCount = 0,
  activeSwapsCount = 0
}) {
  const filtrationPts = profile.hasPurifier || sanctuaryTested ? 25 : 8;
  const routinePts = Math.min(25, Math.round((Math.max(0, routineDoneCount) / 6) * 25));
  const swapPts = Math.min(30, Math.max(0, activeSwapsCount) * 6);
  const lifestylePts =
    10 +
    (profile.cookingFuel !== 'LPG / Piped Gas' && profile.cookingFuel !== 'Solid Fuel / Biomass' ? 5 : 0) +
    (profile.commuteMode !== 'Car' ? 5 : 0);

  const score = Math.min(100, filtrationPts + routinePts + swapPts + lifestylePts);
  const tier =
    score >= 85 ? 'Resilient' : score >= 70 ? 'Protected' : score >= 48 ? 'Adapting' : 'Vulnerable';
  const color = score >= 85 ? '#30d158' : score >= 70 ? '#0a84ff' : score >= 48 ? '#ff9f0a' : '#ff453a';
  return { score, tier, color, filtrationPts, routinePts, swapPts, lifestylePts };
}

export function computeCommuteModes({ km = 16, pm25 = 180, maskOn = true }) {
  const safeKm = Math.max(2, Number(km) || 16);
  const safePm25 = Math.max(5, Number(pm25) || 180);
  const maskFactor = maskOn ? 0.12 : 1.0;

  const modes = [
    {
      name: 'Solo Petrol Car',
      tag: 'Baseline',
      co2PerKm: 0.175,
      fuelInrPerKm: 9.2,
      inhaledUgPerTrip: safePm25 * 0.78 * (safeKm / 24) * 0.55 * maskFactor,
      barColor: '#ff453a',
      best: false
    },
    {
      name: '3-Family Carpool',
      tag: 'Easy Swap',
      co2PerKm: 0.058,
      fuelInrPerKm: 3.1,
      inhaledUgPerTrip: safePm25 * 0.78 * (safeKm / 24) * 0.55 * maskFactor,
      barColor: '#ff9f0a',
      best: false
    },
    {
      name: 'Metro / Electric Bus',
      tag: 'Best Overall',
      co2PerKm: 0.028,
      fuelInrPerKm: 2.5,
      inhaledUgPerTrip: safePm25 * 0.48 * (safeKm / 28) * 0.55 * maskFactor,
      barColor: '#30d158',
      best: true
    },
    {
      name: 'E-Bike (Midday Window)',
      tag: 'Zero Tailpipe',
      co2PerKm: 0.008,
      fuelInrPerKm: 0.6,
      inhaledUgPerTrip: safePm25 * 0.65 * (safeKm / 20) * 0.9 * maskFactor,
      barColor: '#0a84ff',
      best: false
    }
  ];

  const baseCo2Winter = modes[0].co2PerKm * safeKm * WINTER_COMMUTE_DAYS;
  const baseFuelWinter = modes[0].fuelInrPerKm * safeKm * WINTER_COMMUTE_DAYS;

  return modes.map((m) => {
    const co2Winter = Math.round(m.co2PerKm * safeKm * WINTER_COMMUTE_DAYS);
    const savedInr = Math.max(0, Math.round(baseFuelWinter - m.fuelInrPerKm * safeKm * WINTER_COMMUTE_DAYS));
    const co2Pct = Math.max(5, Math.round((co2Winter / Math.max(1, baseCo2Winter)) * 100));
    return {
      ...m,
      co2Winter,
      savedInr,
      co2Pct,
      inhaledUgFormatted: m.inhaledUgPerTrip.toFixed(1)
    };
  });
}
