/**
 * Scientific knowledge base for BreatheWise Urban Air Quality Assistant.
 * Emission factors and exposure reduction estimates are grounded in WHO, US EPA,
 * CPCB, and peer-reviewed indoor air quality engineering studies.
 */

export const IAQ_HACKS = [
  {
    id: 'corsi-rosenthal-box',
    title: 'DIY Corsi-Rosenthal Box (MERV-13 + Box Fan)',
    category: 'Filtration',
    budgetTier: 'low-cost',
    costLabel: '$35–$55 / ₹2,500–₹4,000',
    setupMinutes: 20,
    pm25ReductionPct: 78,
    cadrNote: 'Matches or beats $300+ HEPA purifiers (~350–500 m³/h CADR)',
    summary:
      'Tape four MERV-13 (or HEPA-grade HVAC) furnace filters into a cube with a cardboard base and a standard 20-inch box fan on top blowing upward.',
    whyItWorks:
      'Large filter surface area minimizes static pressure drop so the fan moves huge volumes of room air through fine fibers that trap 85%+ of 0.3–2.5 µm winter smog particles.',
    directImpact:
      'Cuts bedroom PM2.5 from ~180 µg/m³ to under 40 µg/m³ in ~35 minutes, slashing overnight respiratory particle deposition for children and seniors.',
    bestFor: ['Budget-conscious families', 'Large living rooms', 'Classrooms'],
    steps: [
      'Arrange 4 MERV-13 pleated filters (arrows pointing inward) into a square box and seal seams tightly with duct tape.',
      'Tape the cardboard fan box bottom as the floor of the cube.',
      'Center the box fan on top facing upward, tape the perimeter, and add a cardboard shroud over the fan corners to stop backflow.',
      'Run on medium speed (quietest) during severe smog; replace filters every 4–6 months or when visibly dark gray.'
    ]
  },
  {
    id: 'midday-ventilation-window',
    title: 'Thermal-Inversion-Timed Cross-Ventilation',
    category: 'Ventilation & Sealing',
    budgetTier: 'free',
    costLabel: 'Free',
    setupMinutes: 5,
    pm25ReductionPct: 35,
    cadrNote: 'Prevents 2–3× indoor PM2.5 infiltration while flushing CO₂',
    summary:
      'Keep windows sealed during early morning (5–10 AM) and late evening (6 PM–midnight) smog traps, and briefly cross-ventilate for 15–20 minutes only during the midday inversion lift (1–4 PM).',
    whyItWorks:
      'In winter, cold ground air traps pollutants under a warm upper air lid (thermal inversion). Midday solar warming lifts the boundary layer, dropping outdoor PM2.5 by 35–55% before it collapses again at dusk.',
    directImpact:
      'Flushes stale indoor CO₂ (>1,500 ppm causes fatigue and poor sleep) while avoiding peak outdoor PM2.5 surges during morning and night.',
    bestFor: ['All urban apartments', 'Homes without ERV/HRV systems'],
    steps: [
      'Check your city’s hourly smog forecast chart on the Overview tab to find the lowest-PM2.5 midday window.',
      'Open opposite windows for 15–20 minutes only when outdoor AQI dips to its daily minimum.',
      'Close and latch windows before 4:30 PM as temperatures drop and evening traffic + inversion rebuild smog.',
      'Run filtration on high for 20 minutes right after closing windows to strip residual particles.'
    ]
  },
  {
    id: 'wet-mopping-protocol',
    title: 'Zero-Resuspension Wet Mopping & Damp Dusting',
    category: 'Dust & Cleaning',
    budgetTier: 'free',
    costLabel: 'Free',
    setupMinutes: 15,
    pm25ReductionPct: 24,
    cadrNote: 'Eliminates dry-broom PM10/PM2.5 spikes of 150+ µg/m³',
    summary:
      'Replace dry brooms and feather dusters with damp microfiber mops and cloths, and vacuum only with a HEPA-sealed vacuum.',
    whyItWorks:
      'Fine soot and road dust settle onto floors and sills overnight. Dry sweeping kicks 60–80% of settled particles straight back into the breathing zone where they linger for hours.',
    directImpact:
      'Reduces indoor particulate spikes during daily cleaning by up to 70%, protecting crawling toddlers and asthma-prone adults.',
    bestFor: ['Families with toddlers', 'Dust-allergy or asthma households'],
    steps: [
      'Place a shoe tray and washable mat at the main entry so street soot never tracks indoors.',
      'Wipe window sills, ledges, and tabletops with a damp microfiber cloth first (top-down).',
      'Mop floors with plain water or mild soap instead of dry sweeping.',
      'Avoid scented floor cleaners containing terpenes (limonene/pinene), which react with ozone to form secondary ultrafine particles.'
    ]
  },
  {
    id: 'kitchen-fume-shield',
    title: 'Low-PM Kitchen Protocol (Exhaust + Lid + Induction)',
    category: 'Kitchen & Cooking',
    budgetTier: 'free',
    costLabel: 'Free (or $45 for portable induction)',
    setupMinutes: 5,
    pm25ReductionPct: 48,
    cadrNote: 'Prevents indoor cooking PM2.5 spikes of 300–600 µg/m³',
    summary:
      'Use a ducted exhaust hood or outward-facing exhaust fan before igniting burners, cook on back burners with lids on, and shift boiling/simmering to an electric kettle or induction hob.',
    whyItWorks:
      'High-heat oil frying, tadka/tempering, and open gas flames generate massive bursts of ultrafine PM2.5 and NO₂ indoors—often exceeding hazardous outdoor winter smog levels inside a closed kitchen.',
    directImpact:
      'Cuts indoor kitchen-generated PM2.5 by ~50–70% and slashes indoor NO₂ (a major pediatric asthma trigger) by over 60%.',
    bestFor: ['Every household', 'Small/closed winter kitchens', 'Families with children'],
    steps: [
      'Turn on the kitchen chimney/exhaust fan 2 minutes BEFORE heating oil and leave it running 10 minutes after finishing.',
      'Close the kitchen door while frying/searing so aerosols do not drift into bedrooms.',
      'Cook on back burners (closer to exhaust capture) and keep lids on pans whenever possible.',
      'Swap gas-stove water boiling and slow simmering to an electric kettle, rice cooker, or induction cooktop.'
    ]
  },
  {
    id: 'draft-sealing-kit',
    title: 'Window Gasket & Under-Door Draft Sealing',
    category: 'Ventilation & Sealing',
    budgetTier: 'low-cost',
    costLabel: '$8–$15 / ₹500–₹1,100',
    setupMinutes: 30,
    pm25ReductionPct: 38,
    cadrNote: 'Cuts smog infiltration rate (ACH) by 40–60%',
    summary:
      'Apply self-adhesive EPDM foam weatherstripping around leaky sliding windows and attach silicone sweeps to exterior and bedroom doors.',
    whyItWorks:
      'Unsealed aluminum sliding windows and 1 cm door gaps continuously leak outdoor smog inside due to wind pressure and indoor-outdoor temperature differences ("stack effect").',
    directImpact:
      'Reduces how hard your purifier has to work by ~45%, extends HEPA filter life by months, and simultaneously lowers winter heating energy use by 10–15%.',
    bestFor: ['Older apartments', 'Sliding aluminum windows', 'High-wind floors'],
    steps: [
      'On a smoggy evening, move a wet hand around closed window frames to feel cold drafts.',
      'Clean frames with rubbing alcohol and press D-profile or E-profile EPDM foam tape along leaky edges.',
      'Slide a fabric draft stopper or stick-on silicone sweep under exterior and bedroom doors.',
      'As an instant zero-cost emergency seal on Severe AQI nights, place a lightly damp folded towel along leaky window sills.'
    ]
  },
  {
    id: 'clean-sleep-sanctuary',
    title: 'Single-Room "Clean Air Sleep Sanctuary"',
    category: 'Vulnerable Care',
    budgetTier: 'mid-range',
    costLabel: '$90–$160 / ₹7,500–₹13,000',
    setupMinutes: 15,
    pm25ReductionPct: 82,
    cadrNote: 'Protects 8–9 hours (35%+) of daily breathing volume',
    summary:
      'Concentrate one true-HEPA purifier (or DIY CR Box) inside the closed bedroom(s) at night instead of spreading one weak unit across an open living area.',
    whyItWorks:
      'We spend a third of our lives asleep, during the exact midnight-to-dawn hours when winter thermal inversions push outdoor PM2.5 to its worst peak.',
    directImpact:
      'Lowering overnight bedroom PM2.5 from 160 to 15 µg/m³ reduces total 24-hour cumulative particle dose by ~45%—giving lungs 8 uninterrupted hours of recovery.',
    bestFor: ['Infants & children', 'Elderly parents', 'Asthma / COPD / pregnancy'],
    steps: [
      'Pick a purifier sized for 4–5 air changes/hour (ACH) in the bedroom, avoiding ionizers or "ozone" modes.',
      'Place it at least 30 cm away from walls and curtains so intake air circulates freely.',
      'Run on high for 20 minutes before bedtime, then drop to sleep/medium mode overnight with bedroom door closed.',
      'Vacuum the washable pre-filter gently outdoors every 2 weeks during peak winter smog.'
    ]
  },
  {
    id: 'combustion-free-indoors',
    title: 'Eliminate Hidden Indoor Combustion Sources',
    category: 'Kitchen & Cooking',
    budgetTier: 'free',
    costLabel: 'Free',
    setupMinutes: 5,
    pm25ReductionPct: 30,
    cadrNote: '1 incense stick ≈ 150–350 µg/m³ indoor PM2.5 burst',
    summary:
      'Pause incense sticks (agarbatti), dhoop, scented paraffin candles, mosquito coils, and aerosol air fresheners during winter smog weeks.',
    whyItWorks:
      'A single burning incense stick or mosquito coil in a closed winter room emits more fine particulate matter and polycyclic aromatic hydrocarbons (PAHs) than heavy outdoor traffic.',
    directImpact:
      'Instantly removes avoidable indoor carcinogenic soot spikes—especially vital for children, pregnant mothers, and elders.',
    bestFor: ['All households', 'Closed winter homes'],
    steps: [
      'Switch from burning incense/dhoop to electric warmers, flower bowls, or LED prayer lamps during high-AQI months.',
      'Replace mosquito coils with physical window mesh, plug-in ultrasonic/bed nets, or sealed doors.',
      'Use baking soda bowls or activated carbon pouches for odors instead of aerosol sprays.'
    ]
  },
  {
    id: 'plant-myth-and-humidity',
    title: 'Optimal 40–50% Humidity & Honest Science on Houseplants',
    category: 'Dust & Cleaning',
    budgetTier: 'low-cost',
    costLabel: '$12–$30 / ₹900–₹2,200 (hygrometer + cool mist)',
    setupMinutes: 10,
    pm25ReductionPct: 12,
    cadrNote: 'Protects nasal mucociliary clearance; debunks plant myth',
    summary:
      'Keep indoor relative humidity at 40–50% so airways clear trapped dust naturally—and rely on mechanical filters (not potted plants) for winter PM2.5.',
    whyItWorks:
      'Dry winter indoor air (<30% RH) dries out nasal cilia that trap particles, while >60% RH grows mold. Note: peer-reviewed studies show houseplants remove negligible PM2.5 compared to HEPA/MERV-13 filtration (you would need 100+ plants per m² to match one purifier).',
    directImpact:
      'Reduces smog-induced dry cough, throat irritation, and nosebleeds while ensuring families invest limited budgets in filtration that genuinely lowers PM2.5.',
    bestFor: ['Dry winter climates', 'Families using room heaters'],
    steps: [
      'Track room humidity with an inexpensive digital hygrometer.',
      'If below 35% RH while using heaters, use a distilled-water cool-mist humidifier or place clean water bowls near warm areas (avoid ultrasonic humidifiers with hard tap water, which release white mineral PM2.5!).',
      'Enjoy houseplants for mental wellbeing and aesthetics, but never rely on them as your primary smog defense.'
    ]
  }
];

export const SUSTAINABLE_SWAPS = [
  {
    id: 'transit-shift',
    category: 'Mobility',
    title: 'Shift Daily Car Commute to Metro / Electric Bus (4 days/wk)',
    shortTitle: 'Metro / Transit Shift',
    co2KgPerWeek: 18.4,
    pm25GramsPerWeek: 1.9,
    noxGramsPerWeek: 14.2,
    exposureReductionPct: 14,
    difficulty: 'Moderate',
    costEffect: 'Saves ~$18–$35 / ₹1,200–₹2,500 per week',
    directExplanation:
      'Replaces ~80 km/week of stop-and-go urban tailpipe and brake/tire wear emissions during peak inversion hours, while letting commuters wear a well-fitted N95 in climate-controlled transit.'
  },
  {
    id: 'school-carpool',
    category: 'Mobility',
    title: '3-Family Neighborhood School Carpool / Walking Bus',
    shortTitle: 'School Carpool',
    co2KgPerWeek: 11.2,
    pm25GramsPerWeek: 1.3,
    noxGramsPerWeek: 9.6,
    exposureReductionPct: 10,
    difficulty: 'Easy',
    costEffect: 'Cuts fuel spend by 66%',
    directExplanation:
      'School drop-off zones at 7:30–8:30 AM are among the worst hyper-local smog hotspots due to idling cars right where children breathe. Cutting 2 out of 3 vehicles directly reduces gate-side NO₂ and ultrafine soot.'
  },
  {
    id: 'short-trip-active-ev',
    category: 'Mobility',
    title: 'Replace <3 km Errand Drives with E-Bike / Walk (Midday)',
    shortTitle: 'Zero-Tailpipe Errands',
    co2KgPerWeek: 6.5,
    pm25GramsPerWeek: 0.9,
    noxGramsPerWeek: 6.4,
    exposureReductionPct: 6,
    difficulty: 'Easy',
    costEffect: 'Saves ~$7 / ₹500 per week',
    directExplanation:
      'Cold-start short car trips emit 3–5× more PM2.5 and CO per kilometer because catalytic converters have not warmed up yet. Timing errands to midday also cuts personal smog intake.'
  },
  {
    id: 'electric-induction-cooking',
    category: 'Home Energy',
    title: 'Shift 60% of Boiling/Simmering from Gas to Induction/Electric',
    shortTitle: 'Clean Electric Cooking',
    co2KgPerWeek: 5.4,
    pm25GramsPerWeek: 1.6,
    noxGramsPerWeek: 11.5,
    exposureReductionPct: 22,
    difficulty: 'Easy',
    costEffect: 'Cost-neutral (85% energy efficiency vs 40% gas)',
    directExplanation:
      'Eliminates indoor NO₂ and ultrafine particulate bursts from open-flame combustion while cutting household thermal waste in sealed winter rooms.'
  },
  {
    id: 'draft-seal-smart-heating',
    category: 'Home Energy',
    title: 'Draft-Seal Home & Lower Space Heater Use by 2°C (Thermal Layering)',
    shortTitle: 'Smart Thermal Comfort',
    co2KgPerWeek: 14.8,
    pm25GramsPerWeek: 1.1,
    noxGramsPerWeek: 8.8,
    exposureReductionPct: 16,
    difficulty: 'Easy',
    costEffect: 'Saves 12–18% on winter electricity/gas bill',
    directExplanation:
      'Reduces peak winter coal/gas grid demand that drives regional sulfur and particulate haze, while draft sealing simultaneously keeps outdoor smog out of bedrooms.'
  },
  {
    id: 'zero-waste-burning',
    category: 'Community',
    title: 'Zero Leaf/Trash Burning + RWA Composting Pledge',
    shortTitle: 'Zero Open Burning',
    co2KgPerWeek: 9.2,
    pm25GramsPerWeek: 12.5,
    noxGramsPerWeek: 4.5,
    exposureReductionPct: 18,
    difficulty: 'Easy',
    costEffect: 'Free (produces free garden compost)',
    directExplanation:
      'Open burning of dry winter leaves, security-guard bonfires, and neighborhood waste has an extraordinarily high PM2.5 emission factor—one small evening pile can spike AQI by 100+ points across an entire block.'
  },
  {
    id: 'wet-sweeping-community',
    category: 'Community',
    title: 'Advocate RWA Wet-Sweeping & Covered Construction Dust Control',
    shortTitle: 'Dust-Free Streets',
    co2KgPerWeek: 2.1,
    pm25GramsPerWeek: 8.4,
    noxGramsPerWeek: 1.2,
    exposureReductionPct: 15,
    difficulty: 'Moderate',
    costEffect: 'Zero extra RWA budget (uses recycled greywater)',
    directExplanation:
      'Re-suspended road and construction dust accounts for 20–35% of winter urban PM10 and coarse PM2.5. Replacing dry morning street sweeping with damp brooms or greywater sprinkling noticeably clears ground-level haze.'
  },
  {
    id: 'anti-idling-delivery',
    category: 'Community',
    title: 'Consolidate Online Deliveries + Zero Engine Idling Pledge',
    shortTitle: 'Batch Deliveries & No Idling',
    co2KgPerWeek: 4.8,
    pm25GramsPerWeek: 0.7,
    noxGramsPerWeek: 5.1,
    exposureReductionPct: 4,
    difficulty: 'Easy',
    costEffect: 'Saves delivery fees & fuel',
    directExplanation:
      'Combining quick-commerce trips into 1–2 weekly deliveries and turning off engines at >30s red lights cuts high-emitting two-wheeler and diesel van traffic right outside residential gates.'
  }
];

/**
 * Computes transparent personal and community impact metrics for selected swaps.
 */
export function calculateImpact(activeSwapIds = [], householdCount = 1, currentPm25 = 180) {
  const active = SUSTAINABLE_SWAPS.filter((s) => activeSwapIds.includes(s.id));
  const safeHouseholds = Math.max(1, Math.min(5000, Number(householdCount) || 1));

  const weeklyCo2PerFamily = active.reduce((sum, s) => sum + s.co2KgPerWeek, 0);
  const weeklyPm25GramsPerFamily = active.reduce((sum, s) => sum + s.pm25GramsPerWeek, 0);
  const weeklyNoxGramsPerFamily = active.reduce((sum, s) => sum + s.noxGramsPerWeek, 0);

  // Diminishing returns combination for personal exposure reduction (caps at 85%)
  const remainingExposure = active.reduce(
    (rem, s) => rem * (1 - s.exposureReductionPct / 100),
    1
  );
  const exposureReductionPct = Math.min(85, Math.round((1 - remainingExposure) * 100));

  // Winter season = 14 weeks (mid-Nov through Feb)
  const WINTER_WEEKS = 14;
  const seasonCo2Kg = weeklyCo2PerFamily * WINTER_WEEKS * safeHouseholds;
  const seasonPm25Grams = weeklyPm25GramsPerFamily * WINTER_WEEKS * safeHouseholds;
  const seasonNoxGrams = weeklyNoxGramsPerFamily * WINTER_WEEKS * safeHouseholds;

  // Berkeley Earth rule of thumb: ~22 µg/m³ PM2.5 for 24h ≈ 1 cigarette/day
  const baselineCigsPerDay = currentPm25 / 22;
  const avoidedCigsPerMonthPerPerson = Number(
    (baselineCigsPerDay * (exposureReductionPct / 100) * 30).toFixed(1)
  );
  const effectivePm25 = Math.max(8, Math.round(currentPm25 * (1 - exposureReductionPct / 100)));

  // Equivalent cars off road during winter (avg urban car emits ~38 kg CO2/week -> 532 kg / 14 weeks)
  const equivalentCarsRemoved = Number((seasonCo2Kg / 532).toFixed(1));
  // Mature tree absorbs ~21 kg CO2/year -> ~5.6 kg in 14 winter weeks
  const equivalentTrees = Math.round(seasonCo2Kg / 21);

  return {
    activeCount: active.length,
    householdCount: safeHouseholds,
    exposureReductionPct,
    baselinePm25: Math.round(currentPm25),
    effectivePm25,
    avoidedCigsPerMonthPerPerson,
    perFamily: {
      weeklyCo2Kg: Number(weeklyCo2PerFamily.toFixed(1)),
      weeklyPm25Grams: Number(weeklyPm25GramsPerFamily.toFixed(1)),
      weeklyNoxGrams: Number(weeklyNoxGramsPerFamily.toFixed(1)),
      seasonCo2Kg: Number((weeklyCo2PerFamily * WINTER_WEEKS).toFixed(1))
    },
    community: {
      seasonCo2Kg: Number(seasonCo2Kg.toFixed(1)),
      seasonPm25Grams: Number(seasonPm25Grams.toFixed(1)),
      seasonNoxGrams: Number(seasonNoxGrams.toFixed(1)),
      equivalentCarsRemoved,
      equivalentTrees
    }
  };
}
