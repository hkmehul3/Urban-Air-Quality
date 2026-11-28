/**
 * Interactive 3D Isometric Home Air-Flow & Smog Simulator for BreatheWise.
 * Visualizes real indoor PM2.5 mass-balance physics (infiltration, cooking fumes,
 * incense, dry sweeping vs. EPDM window sealing, exhaust hood, DIY Corsi-Rosenthal
 * box, and true HEPA filtration) at 60 FPS with zero external dependencies.
 */

const TAU = Math.PI * 2;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function pm25ToAqiFast(pm25) {
  const c = Math.max(0, pm25);
  if (c <= 9) return Math.round((50 / 9) * c);
  if (c <= 35.4) return Math.round(51 + ((49 / 26.3) * (c - 9.1)));
  if (c <= 55.4) return Math.round(101 + ((49 / 19.9) * (c - 35.5)));
  if (c <= 125.4) return Math.round(151 + ((49 / 69.9) * (c - 55.5)));
  if (c <= 225.4) return Math.round(201 + ((99 / 99.9) * (c - 125.5)));
  if (c <= 325.4) return Math.round(301 + ((99 / 99.9) * (c - 225.5)));
  return Math.min(500, Math.round(401 + ((99 / 175) * (c - 325.5))));
}

export class Room3DSimulator {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onMetricsUpdate = options.onMetricsUpdate || null;

    this.outdoorPm25 = 210;
    this.controls = {
      windowMode: 'leaky',     // 'open' | 'leaky' | 'sealed'
      purifierMode: 'off',     // 'off' | 'cr-box' | 'hepa'
      cookingMode: 'idle',     // 'idle' | 'gas-fry' | 'induction-hood'
      incenseOn: false,
      cleaningMode: 'none'     // 'none' | 'dry-broom' | 'wet-mop'
    };

    this.indoorPm25 = 148;
    this.targetPm25 = 148;
    this.time = 0;
    this.lastEmitTs = 0;

    // 3D room particles in normalized room space: x in [0..1], y in [0..1], z in [0..1]
    this.particles = Array.from({ length: 78 }, () => this.spawnParticle());
    this.cleanStreams = Array.from({ length: 18 }, (_, i) => ({
      phase: i / 18,
      angle: (i / 18) * TAU
    }));

    this.width = 560;
    this.height = 340;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.running = false;
    this.handleResize = this.resize.bind(this);
    window.addEventListener('resize', this.handleResize);
    this.resize();
    this.recomputeSteadyState();
    this.indoorPm25 = this.targetPm25;
    this.start();
  }

  spawnParticle(kind = 'ambient') {
    if (kind === 'window') {
      return {
        x: 0.04,
        y: 0.28 + Math.random() * 0.42,
        z: 0.35 + Math.random() * 0.45,
        vx: 0.14 + Math.random() * 0.16,
        vy: (Math.random() - 0.5) * 0.08,
        vz: (Math.random() - 0.5) * 0.05,
        size: 2.5 + Math.random() * 3.2,
        source: 'outdoor'
      };
    }
    if (kind === 'kitchen') {
      return {
        x: 0.68 + (Math.random() - 0.5) * 0.14,
        y: 0.08 + Math.random() * 0.12,
        z: 0.34,
        vx: (Math.random() - 0.5) * 0.08,
        vy: 0.06 + Math.random() * 0.08,
        vz: 0.16 + Math.random() * 0.14,
        size: 3 + Math.random() * 3.8,
        source: 'kitchen'
      };
    }
    if (kind === 'incense') {
      return {
        x: 0.24 + (Math.random() - 0.5) * 0.05,
        y: 0.78 + (Math.random() - 0.5) * 0.05,
        z: 0.28,
        vx: (Math.random() - 0.5) * 0.05,
        vy: -0.04 + (Math.random() - 0.5) * 0.04,
        vz: 0.14 + Math.random() * 0.12,
        size: 2.4 + Math.random() * 3,
        source: 'incense'
      };
    }
    if (kind === 'dust') {
      return {
        x: 0.35 + Math.random() * 0.45,
        y: 0.45 + Math.random() * 0.4,
        z: 0.04,
        vx: (Math.random() - 0.5) * 0.12,
        vy: (Math.random() - 0.5) * 0.12,
        vz: 0.10 + Math.random() * 0.12,
        size: 2.2 + Math.random() * 2.8,
        source: 'dust'
      };
    }
    return {
      x: 0.08 + Math.random() * 0.84,
      y: 0.08 + Math.random() * 0.84,
      z: 0.12 + Math.random() * 0.76,
      vx: (Math.random() - 0.5) * 0.08,
      vy: (Math.random() - 0.5) * 0.08,
      vz: (Math.random() - 0.5) * 0.04,
      size: 2.2 + Math.random() * 3.4,
      source: 'ambient'
    };
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(260, Math.round(rect.width || 560));
    const h = Math.max(240, Math.round(rect.height || 340));
    this.width = w;
    this.height = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  setOutdoorPm25(pm25) {
    this.outdoorPm25 = Math.max(8, Number(pm25) || 180);
    this.recomputeSteadyState();
  }

  setControl(key, value) {
    this.controls[key] = value;
    this.recomputeSteadyState();
  }

  applyPreset(name) {
    if (name === 'sanctuary') {
      this.controls = {
        windowMode: 'sealed',
        purifierMode: 'cr-box',
        cookingMode: 'induction-hood',
        incenseOn: false,
        cleaningMode: 'wet-mop'
      };
    } else if (name === 'worst') {
      this.controls = {
        windowMode: 'leaky',
        purifierMode: 'off',
        cookingMode: 'gas-fry',
        incenseOn: true,
        cleaningMode: 'dry-broom'
      };
    }
    this.recomputeSteadyState();
    return { ...this.controls };
  }

  /**
   * Steady-state indoor PM2.5 mass-balance equation:
   * C_in = (a * P * C_out + S_indoor) / (a + k_dep + CADR_ach)
   */
  recomputeSteadyState() {
    const c = this.controls;

    // Air exchange rate (ACH) & penetration factor P
    let ach = 0.85;
    let penetration = 0.82;
    if (c.windowMode === 'open') {
      ach = 3.6;
      penetration = 0.96;
    } else if (c.windowMode === 'sealed') {
      ach = 0.28;
      penetration = 0.58;
    }

    // Filtration Clean Air Delivery Rate in room ACH
    let cadrAch = 0;
    if (c.purifierMode === 'cr-box') cadrAch = 4.6;
    else if (c.purifierMode === 'hepa') cadrAch = 5.5;

    // Natural surface deposition rate (1/h)
    let kDep = 0.32;
    if (c.cleaningMode === 'wet-mop') kDep += 0.28;

    // Indoor source emission rate (µg/m³ per hour equivalent)
    let sourceRate = 4;
    if (c.cookingMode === 'gas-fry') sourceRate += 390;
    else if (c.cookingMode === 'induction-hood') sourceRate += 24;

    if (c.incenseOn) sourceRate += 235;
    if (c.cleaningMode === 'dry-broom') sourceRate += 155;

    const steady = (ach * penetration * this.outdoorPm25 + sourceRate) / (ach + kDep + cadrAch);
    this.targetPm25 = clamp(Math.round(steady), 5, 650);
  }

  start() {
    if (this.running) return;
    this.running = true;
    let last = performance.now();
    const frame = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      this.update(dt, now);
      this.render();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  update(dt, now) {
    this.time += dt;
    // Smooth convergence toward physics steady-state
    this.indoorPm25 = lerp(this.indoorPm25, this.targetPm25, dt * 2.2);

    const c = this.controls;
    const purifierOn = c.purifierMode !== 'off';
    const purifierPos = { x: 0.38, y: 0.38, z: 0.28 };

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];

      // Purifier suction pull toward intake when active
      if (purifierOn) {
        const dx = purifierPos.x - p.x;
        const dy = purifierPos.y - p.y;
        const dz = purifierPos.z - p.z;
        const dist = Math.hypot(dx, dy, dz) + 0.08;
        const pull = (c.purifierMode === 'hepa' ? 0.34 : 0.28) / (dist * 1.4);
        p.vx += dx * pull * dt;
        p.vy += dy * pull * dt;
        p.vz += dz * pull * dt;
      }

      // Kitchen exhaust suction upward when induction+hood is active
      if (c.cookingMode === 'induction-hood' && p.x > 0.55 && p.y < 0.28) {
        p.vz += 0.65 * dt;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= 0.985;
      p.vy *= 0.985;
      p.vz *= 0.985;

      // Respawn particles cleanly if out of room bounds or captured by purifier
      const capturedByPurifier =
        purifierOn &&
        Math.hypot(p.x - purifierPos.x, p.y - purifierPos.y, p.z - purifierPos.z) < 0.09;

      if (capturedByPurifier || p.x < 0.02 || p.x > 0.98 || p.y < 0.02 || p.y > 0.98 || p.z < 0.02 || p.z > 0.98) {
        const roll = Math.random();
        if (c.cookingMode === 'gas-fry' && roll < 0.34) {
          this.particles[i] = this.spawnParticle('kitchen');
        } else if (c.incenseOn && roll < 0.56) {
          this.particles[i] = this.spawnParticle('incense');
        } else if (c.cleaningMode === 'dry-broom' && roll < 0.72) {
          this.particles[i] = this.spawnParticle('dust');
        } else if (c.windowMode !== 'sealed' && roll < 0.86) {
          this.particles[i] = this.spawnParticle('window');
        } else {
          this.particles[i] = this.spawnParticle('ambient');
        }
      }
    }

    for (const s of this.cleanStreams) {
      s.phase = (s.phase + dt * 0.75) % 1;
    }

    if (this.onMetricsUpdate && now - this.lastEmitTs > 120) {
      this.lastEmitTs = now;
      const pm = Math.round(this.indoorPm25);
      const aqi = pm25ToAqiFast(pm);
      const cleanerPct = Math.round(((this.outdoorPm25 - pm) / Math.max(1, this.outdoorPm25)) * 100);
      this.onMetricsUpdate({
        indoorPm25: pm,
        targetPm25: this.targetPm25,
        indoorAqi: aqi,
        outdoorPm25: Math.round(this.outdoorPm25),
        cleanerPct,
        whoSafe: pm <= 15
      });
    }
  }

  render() {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    // Isometric basis sized cleanly to canvas
    const originX = w * 0.5;
    const originY = h * 0.69;
    const unit = Math.min(w * 0.37, h * 0.52);

    // iso(x, y, z): x -> right-down, y -> left-down, z -> straight up
    const iso = (x, y, z = 0) => ({
      x: originX + (x - y) * unit * 0.88,
      y: originY + (x + y) * unit * 0.44 - z * unit * 0.86
    });

    const poly = (pts, fill, stroke = null, lw = 1) => {
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
    };

    const drawBox = (x0, y0, z0, dx, dy, dz, topCol, leftCol, rightCol) => {
      const p000 = iso(x0, y0, z0);
      const p100 = iso(x0 + dx, y0, z0);
      const p110 = iso(x0 + dx, y0 + dy, z0);
      const p010 = iso(x0, y0 + dy, z0);
      const p001 = iso(x0, y0, z0 + dz);
      const p101 = iso(x0 + dx, y0, z0 + dz);
      const p111 = iso(x0 + dx, y0 + dy, z0 + dz);
      const p011 = iso(x0, y0 + dy, z0 + dz);

      poly([p010, p110, p111, p011], leftCol, 'rgba(15,23,42,0.08)', 0.9);
      poly([p100, p110, p111, p101], rightCol, 'rgba(15,23,42,0.08)', 0.9);
      poly([p001, p101, p111, p011], topCol, 'rgba(15,23,42,0.08)', 0.9);
    };

    const c = this.controls;
    const hazeAlpha = clamp((this.indoorPm25 - 12) / 360, 0, 0.48);

    // 1. Cutaway Floor Slab & Left/Right Walls
    // Floor thickness base
    poly([iso(0, 1, 0), iso(1, 1, 0), iso(1, 1, -0.06), iso(0, 1, -0.06)], '#cbd5e1');
    poly([iso(1, 0, 0), iso(1, 1, 0), iso(1, 1, -0.06), iso(1, 0, -0.06)], '#94a3b8');

    // Floor surface
    poly([iso(0, 0, 0), iso(1, 0, 0), iso(1, 1, 0), iso(0, 1, 0)], '#f8fafc', '#cbd5e1', 1.2);

    // Subtle floor tiles
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.05)';
    ctx.lineWidth = 1;
    for (let t = 0.25; t < 1; t += 0.25) {
      const a = iso(t, 0, 0); const b = iso(t, 1, 0);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      const d = iso(0, t, 0); const e = iso(1, t, 0);
      ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(e.x, e.y); ctx.stroke();
    }

    // Wet mopping shimmer sheen on floor
    if (c.cleaningMode === 'wet-mop') {
      const shimmer = 0.14 + Math.sin(this.time * 3) * 0.05;
      poly([iso(0.15, 0.2, 0.005), iso(0.92, 0.2, 0.005), iso(0.92, 0.92, 0.005), iso(0.15, 0.92, 0.005)], `rgba(56, 189, 248, ${shimmer.toFixed(2)})`);
    }

    // Left Back Wall (x = 0, y = 0..1, z = 0..0.95)
    poly([iso(0, 0, 0), iso(0, 1, 0), iso(0, 1, 0.95), iso(0, 0, 0.95)], '#eef2f6', '#cbd5e1', 1.2);
    // Right Back Wall (y = 0, x = 0..1, z = 0..0.95)
    poly([iso(0, 0, 0), iso(1, 0, 0), iso(1, 0, 0.95), iso(0, 0, 0.95)], '#e2e8f0', '#cbd5e1', 1.2);

    // 2. Sliding Window on Left Wall (x = 0, y = 0.22..0.78, z = 0.30..0.80)
    const skyColor = this.outdoorPm25 > 150 ? '#c084fc' : this.outdoorPm25 > 75 ? '#fdba74' : '#7dd3fc';
    const skyDark = this.outdoorPm25 > 150 ? '#7e22ce' : this.outdoorPm25 > 75 ? '#c2410c' : '#0284c7';
    const winPts = [iso(0, 0.22, 0.30), iso(0, 0.78, 0.30), iso(0, 0.78, 0.80), iso(0, 0.22, 0.80)];
    const wGrad = ctx.createLinearGradient(winPts[2].x, winPts[2].y, winPts[0].x, winPts[0].y);
    wGrad.addColorStop(0, skyDark);
    wGrad.addColorStop(1, skyColor);
    poly(winPts, wGrad, '#475569', 2.4);

    // Sliding glass sash
    const sashEnd = c.windowMode === 'open' ? 0.50 : 0.78;
    poly(
      [iso(0.01, 0.22, 0.30), iso(0.01, sashEnd, 0.30), iso(0.01, sashEnd, 0.80), iso(0.01, 0.22, 0.80)],
      'rgba(255, 255, 255, 0.28)',
      '#ffffff',
      1.5
    );

    // Glowing Emerald EPDM Gasket Seal around window when Sealed!
    if (c.windowMode === 'sealed') {
      poly(winPts, null, '#10b981', 3.4);
      const badgePt = iso(0, 0.50, 0.87);
      ctx.font = '700 10px -apple-system, sans-serif';
      ctx.fillStyle = '#047857';
      ctx.textAlign = 'center';
      ctx.fillText('EPDM SEALED', badgePt.x, badgePt.y);
    } else if (c.windowMode === 'open') {
      const badgePt = iso(0, 0.50, 0.87);
      ctx.font = '700 10px -apple-system, sans-serif';
      ctx.fillStyle = '#b91c1c';
      ctx.textAlign = 'center';
      ctx.fillText('WINDOW OPEN', badgePt.x, badgePt.y);
    }

    // 3. Kitchen Counter & Exhaust Hood on Right Wall (x = 0.52..0.92, y = 0.02..0.24)
    drawBox(0.52, 0.02, 0, 0.40, 0.22, 0.28, '#f1f5f9', '#cbd5e1', '#94a3b8');
    // Stove top surface
    poly([iso(0.60, 0.06, 0.285), iso(0.84, 0.06, 0.285), iso(0.84, 0.20, 0.285), iso(0.60, 0.20, 0.285)], '#1e293b');

    // Cooking burner glow
    const burnerPt = iso(0.72, 0.13, 0.295);
    if (c.cookingMode === 'gas-fry') {
      const fl = 7 + Math.sin(this.time * 18) * 2.5;
      ctx.beginPath();
      ctx.arc(burnerPt.x, burnerPt.y, fl, 0, TAU);
      ctx.fillStyle = 'rgba(249, 115, 22, 0.85)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(burnerPt.x, burnerPt.y, fl * 0.45, 0, TAU);
      ctx.fillStyle = '#fef08a';
      ctx.fill();
    } else if (c.cookingMode === 'induction-hood') {
      ctx.beginPath();
      ctx.arc(burnerPt.x, burnerPt.y, 7, 0, TAU);
      ctx.fillStyle = 'rgba(14, 165, 233, 0.78)';
      ctx.fill();
    }

    // Exhaust Chimney Hood above stove
    const hoodActive = c.cookingMode === 'induction-hood';
    drawBox(
      0.58,
      0.02,
      0.64,
      0.28,
      0.18,
      0.12,
      hoodActive ? '#ccfbf1' : '#e2e8f0',
      hoodActive ? '#5eead4' : '#cbd5e1',
      hoodActive ? '#0d9488' : '#94a3b8'
    );
    drawBox(0.68, 0.02, 0.76, 0.09, 0.09, 0.19, '#e2e8f0', '#cbd5e1', '#94a3b8');

    // 4. Cozy 3D Bedroom Bed (x = 0.06..0.38, y = 0.56..0.92)
    drawBox(0.06, 0.56, 0, 0.34, 0.36, 0.14, '#e0f2fe', '#93c5fd', '#60a5fa');
    // Pillows
    drawBox(0.08, 0.60, 0.14, 0.11, 0.12, 0.05, '#ffffff', '#e2e8f0', '#cbd5e1');
    drawBox(0.08, 0.76, 0.14, 0.11, 0.12, 0.05, '#ffffff', '#e2e8f0', '#cbd5e1');

    // Bedside table + optional burning incense stick
    drawBox(0.18, 0.40, 0, 0.12, 0.12, 0.18, '#fde68a', '#f59e0b', '#d97706');
    if (c.incenseOn) {
      const tipBase = iso(0.24, 0.46, 0.18);
      const tipTop = iso(0.26, 0.46, 0.27);
      ctx.beginPath();
      ctx.moveTo(tipBase.x, tipBase.y);
      ctx.lineTo(tipTop.x, tipTop.y);
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(tipTop.x, tipTop.y, 3 + Math.sin(this.time * 14), 0, TAU);
      ctx.fillStyle = '#ef4444';
      ctx.fill();
    }

    // 5. Air Purifier / DIY Corsi-Rosenthal Box (center-left floor: x = 0.35, y = 0.35)
    if (c.purifierMode === 'cr-box') {
      // Iconic 4-filter MERV-13 Corsi-Rosenthal Cube
      drawBox(0.32, 0.32, 0, 0.17, 0.17, 0.22, '#f8fafc', '#99f6e4', '#14b8a6');
      // Spinning top box-fan blades
      const fanCenter = iso(0.405, 0.405, 0.225);
      ctx.save();
      ctx.translate(fanCenter.x, fanCenter.y);
      ctx.scale(1, 0.5);
      ctx.rotate(this.time * 12);
      ctx.strokeStyle = '#0f766e';
      ctx.lineWidth = 2.4;
      for (let b = 0; b < 4; b++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(11, 0);
        ctx.stroke();
      }
      ctx.restore();
    } else if (c.purifierMode === 'hepa') {
      // Sleek white HEPA purifier tower with emerald status ring
      drawBox(0.34, 0.34, 0, 0.13, 0.13, 0.30, '#ffffff', '#e2e8f0', '#cbd5e1');
      const topRing = iso(0.405, 0.405, 0.305);
      ctx.beginPath();
      ctx.ellipse(topRing.x, topRing.y, 12, 6, 0, 0, TAU);
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    // 6. Clean-Air Upward Vortex Streams when Purifier / CR-Box is ON
    if (c.purifierMode !== 'off') {
      for (const s of this.cleanStreams) {
        const z = 0.26 + s.phase * 0.62;
        const spread = 0.04 + s.phase * 0.24;
        const a = s.angle + this.time * 2.4;
        const pt = iso(0.40 + Math.cos(a) * spread, 0.40 + Math.sin(a) * spread, z);
        const alpha = Math.sin(s.phase * Math.PI) * 0.72;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.4 + (1 - s.phase) * 2.2, 0, TAU);
        ctx.fillStyle = `rgba(16, 185, 129, ${alpha.toFixed(2)})`;
        ctx.fill();
      }
    }

    // 7. Render 3D Smog / Smoke / Dust Particles inside room
    const visibleParticleCount = Math.max(8, Math.min(this.particles.length, Math.round(10 + this.indoorPm25 / 3.8)));
    for (let i = 0; i < visibleParticleCount; i++) {
      const p = this.particles[i];
      const sp = iso(p.x, p.y, p.z);
      let col = 'rgba(180, 83, 9, 0.55)';
      if (this.indoorPm25 <= 25) col = 'rgba(16, 185, 129, 0.42)';
      else if (p.source === 'kitchen') col = 'rgba(234, 88, 12, 0.68)';
      else if (p.source === 'incense') col = 'rgba(100, 116, 139, 0.72)';
      else if (p.source === 'dust') col = 'rgba(161, 98, 7, 0.62)';
      else if (this.indoorPm25 > 160) col = 'rgba(126, 34, 206, 0.50)';

      ctx.beginPath();
      ctx.arc(sp.x, sp.y, p.size, 0, TAU);
      ctx.fillStyle = col;
      ctx.fill();
    }

    // 8. Volumetric Smog Tint Overlay across room interior
    if (hazeAlpha > 0.02) {
      const tintCol =
        this.indoorPm25 > 180
          ? `rgba(126, 34, 206, ${(hazeAlpha * 0.55).toFixed(3)})`
          : `rgba(217, 119, 6, ${(hazeAlpha * 0.52).toFixed(3)})`;
      poly(
        [iso(0, 0, 0.95), iso(1, 0, 0.95), iso(1, 1, 0), iso(0, 1, 0), iso(0, 1, 0.95)],
        tintCol
      );
    }

    // Corner Labels inside 3D scene (dark-mode aware)
    const isDark = document.documentElement.dataset.theme === 'dark';
    ctx.font = '700 10px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillStyle = isDark ? 'rgba(241, 245, 249, 0.78)' : 'rgba(15, 23, 42, 0.6)';
    ctx.textAlign = 'left';
    const kLbl = iso(0.76, 0.02, 0.92);
    ctx.fillText('KITCHEN', kLbl.x - 16, kLbl.y);
    const bLbl = iso(0.08, 0.92, 0.24);
    ctx.fillText('BEDROOM', bLbl.x - 24, bLbl.y + 18);
  }
}
