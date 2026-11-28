/**
 * BreatheWise 3D Guardian Avatar ("Aero") & Ambient Atmospheric Particle Engine.
 * Zero-dependency real-time 3D perspective-projected character renderer with
 * specular lighting, depth-sorted 3D limbs & particles, pointer tracking,
 * drag-to-orbit, and interactive action sequences.
 */

const TAU = Math.PI * 2;

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - clamp(t, 0, 1), 3);
}

function easeInOutSine(t) {
  return -(Math.cos(Math.PI * clamp(t, 0, 1)) - 1) / 2;
}

/**
 * Rotate a 3D point around Y (yaw) then X (pitch).
 */
function rotate3D(p, yaw, pitch) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cx = Math.cos(pitch);
  const sx = Math.sin(pitch);

  const x1 = p.x * cy - p.z * sy;
  const z1 = p.x * sy + p.z * cy;

  const y2 = p.y * cx - z1 * sx;
  const z2 = p.y * sx + z1 * cx;

  return { x: x1, y: y2, z: z2 };
}

/**
 * Draws a glossy 3D-shaded sphere at projected (sx, sy) with radius r.
 */
function drawShadedSphere(ctx, sx, sy, r, baseLight, baseMid, baseDark, rimColor = null) {
  if (r <= 0.5) return;
  const gx = sx - r * 0.34;
  const gy = sy - r * 0.36;
  const grad = ctx.createRadialGradient(gx, gy, r * 0.08, sx, sy, r);
  grad.addColorStop(0, baseLight);
  grad.addColorStop(0.55, baseMid);
  grad.addColorStop(1, baseDark);

  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, TAU);
  ctx.fillStyle = grad;
  ctx.fill();

  if (rimColor) {
    ctx.lineWidth = Math.max(1, r * 0.06);
    ctx.strokeStyle = rimColor;
    ctx.stroke();
  }

  // Subtle specular glint
  ctx.beginPath();
  ctx.ellipse(sx - r * 0.32, sy - r * 0.34, r * 0.22, r * 0.13, -0.6, 0, TAU);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.fill();
}

export class Avatar3DStage {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.compact = Boolean(options.compact);
    this.onInteract = options.onInteract || null;

    this.aqi = 240;
    this.aqiColor = '#9333ea';
    this.exposureReduction = 32;
    this.maskEquipped = true;

    // 3D Camera / Orbit state
    this.yaw = 0;
    this.pitch = 0.06;
    this.targetYaw = 0;
    this.targetPitch = 0.06;
    this.pointerX = 0;
    this.pointerY = 0;
    this.dragging = false;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.dragMoved = false;

    // Action animation state
    this.action = 'idle'; // idle | wave | mask | purify | ventilate | celebrate | thinking
    this.actionTime = 0;
    this.actionDuration = 0;
    this.isListening = false;
    this.isSpeaking = false;
    this.shieldPulse = 0;
    this.purifyCleanliness = 0; // 0..1 temporary clean air boost visual
    this.blinkTimer = 2.4;
    this.blinkAmount = 0;

    // 3D Orbiting smog / clean-air particles
    this.particles = [];
    this.burstParticles = [];
    this.rings = [];
    this.initParticles();

    this.width = 320;
    this.height = this.compact ? 190 : 280;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.running = false;
    this.lastTs = 0;
    this.time = 0;

    this.handleResize = this.resize.bind(this);
    this.bindEvents();
    this.resize();
    this.start();
  }

  initParticles() {
    const count = this.compact ? 26 : 48;
    this.particles = Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * TAU + Math.random() * 0.5;
      const radius = 92 + Math.random() * 88;
      return {
        angle,
        radius,
        baseRadius: radius,
        y: (Math.random() - 0.5) * 165,
        speed: (0.22 + Math.random() * 0.45) * (Math.random() < 0.5 ? 1 : -1),
        size: 2.2 + Math.random() * 4.2,
        wobbleOffset: Math.random() * TAU,
        clean: false
      };
    });
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(180, Math.round(rect.width || (this.compact ? 250 : 320)));
    const h = Math.max(160, Math.round(rect.height || (this.compact ? 190 : 280)));
    this.width = w;
    this.height = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  bindEvents() {
    window.addEventListener('resize', this.handleResize);

    const updatePointer = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      const nx = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      this.pointerX = clamp(nx, -1, 1);
      this.pointerY = clamp(ny, -1, 1);
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.dragMoved = false;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.canvas.setPointerCapture?.(e.pointerId);
    });

    this.canvas.addEventListener('pointermove', (e) => {
      updatePointer(e.clientX, e.clientY);
      if (this.dragging) {
        const dx = e.clientX - this.dragStartX;
        const dy = e.clientY - this.dragStartY;
        if (Math.hypot(dx, dy) > 5) this.dragMoved = true;
        this.targetYaw += dx * 0.011;
        this.targetPitch = clamp(this.targetPitch + dy * 0.008, -0.45, 0.45);
        this.dragStartX = e.clientX;
        this.dragStartY = e.clientY;
      }
    });

    const endDrag = () => {
      if (this.dragging && !this.dragMoved) {
        // Clicked directly on avatar -> wave & trigger callback
        this.triggerAction('wave');
        if (this.onInteract) this.onInteract('click');
      }
      this.dragging = false;
    };

    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
    this.canvas.addEventListener('pointerleave', () => {
      this.dragging = false;
      this.pointerX = 0;
      this.pointerY = 0;
    });
  }

  setTelemetry({ aqi, color, exposureReduction }) {
    if (typeof aqi === 'number') this.aqi = aqi;
    if (color) this.aqiColor = color;
    if (typeof exposureReduction === 'number') this.exposureReduction = exposureReduction;
    // Automatically equip 3D respirator mask when outdoor AQI > 150
    this.maskEquipped = this.aqi > 150;
  }

  triggerAction(actionName, options = {}) {
    this.action = actionName;
    this.actionTime = 0;

    const durations = {
      wave: 2.1,
      mask: 2.4,
      purify: 2.9,
      ventilate: 2.7,
      celebrate: 2.6,
      thinking: options.duration || 12,
      idle: 0
    };
    this.actionDuration = durations[actionName] ?? 2.2;

    if (actionName === 'mask') {
      this.maskEquipped = options.forceMask !== undefined ? options.forceMask : !this.maskEquipped || this.aqi > 150;
      this.shieldPulse = 1;
      this.spawnRing('#0ea5e9', 0.9);
      this.spawnBurst(18, '#38bdf8');
    } else if (actionName === 'purify') {
      this.purifyCleanliness = 1;
      this.shieldPulse = 1;
      this.spawnRing('#10b981', 1.2);
      this.spawnRing('#14b8a6', 0.85);
      this.spawnBurst(36, '#10b981');
      this.particles.forEach((p) => { p.clean = true; });
    } else if (actionName === 'ventilate') {
      this.purifyCleanliness = Math.max(this.purifyCleanliness, 0.7);
      this.spawnRing('#22c55e', 1.0);
      this.spawnBurst(26, '#34d399');
    } else if (actionName === 'celebrate') {
      this.purifyCleanliness = 1;
      this.shieldPulse = 0.9;
      this.spawnRing('#10b981', 1.1);
      this.spawnBurst(44, '#10b981', true);
    } else if (actionName === 'wave') {
      this.spawnBurst(12, '#14b8a6');
    }
  }

  stopThinking() {
    if (this.action === 'thinking') {
      this.triggerAction('wave');
    }
  }

  setListening(active) {
    this.isListening = Boolean(active);
    if (this.isListening) {
      this.isSpeaking = false;
      this.spawnRing('#f43f5e', 0.85);
    }
  }

  setSpeaking(active) {
    this.isSpeaking = Boolean(active);
    if (this.isSpeaking) {
      this.isListening = false;
      this.spawnRing('#14b8a6', 0.9);
    }
  }

  spawnRing(color, speed = 1) {
    this.rings.push({
      radius: 26,
      maxRadius: this.compact ? 115 : 175,
      alpha: 0.9,
      color,
      speed
    });
  }

  spawnBurst(count, color, multicolor = false) {
    const palette = ['#10b981', '#14b8a6', '#38bdf8', '#fbbf24', '#34d399'];
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * TAU;
      const phi = (Math.random() - 0.5) * Math.PI;
      const speed = 75 + Math.random() * 145;
      this.burstParticles.push({
        x: 0,
        y: -8,
        z: 0,
        vx: Math.cos(theta) * Math.cos(phi) * speed,
        vy: Math.sin(phi) * speed - 30,
        vz: Math.sin(theta) * Math.cos(phi) * speed,
        life: 1,
        decay: 0.55 + Math.random() * 0.55,
        size: 2.5 + Math.random() * 3.8,
        color: multicolor ? palette[i % palette.length] : color
      });
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTs = performance.now();
    const tick = (ts) => {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;
      this.update(dt);
      this.render();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  update(dt) {
    this.time += dt;

    // Blinking
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkAmount = 1;
      if (this.blinkTimer < -0.14) {
        this.blinkAmount = 0;
        this.blinkTimer = 2.2 + Math.random() * 2.8;
      }
    }

    // Action progress
    if (this.action !== 'idle') {
      this.actionTime += dt;
      if (this.actionTime >= this.actionDuration) {
        this.action = 'idle';
        this.actionTime = 0;
      }
    }

    // Decay temporary effects smoothly
    this.shieldPulse = Math.max(0, this.shieldPulse - dt * 0.45);
    this.purifyCleanliness = Math.max(0, this.purifyCleanliness - dt * 0.14);

    // Smooth camera spring back toward pointer-guided yaw/pitch when not dragging
    if (!this.dragging) {
      const idleSway = Math.sin(this.time * 0.75) * 0.14;
      const desiredYaw = this.pointerX * 0.42 + idleSway;
      const desiredPitch = this.pointerY * 0.22 + 0.06;
      this.targetYaw = lerp(this.targetYaw, desiredYaw, dt * 2.6);
      this.targetPitch = lerp(this.targetPitch, desiredPitch, dt * 2.6);
    }

    this.yaw = lerp(this.yaw, this.targetYaw, dt * 8);
    this.pitch = lerp(this.pitch, this.targetPitch, dt * 8);

    // Update orbiting 3D particles
    const speedBoost = this.action === 'purify' ? 4.2 : this.action === 'ventilate' ? 2.6 : 1;
    for (const p of this.particles) {
      p.angle += p.speed * speedBoost * dt;
      const targetR = this.action === 'purify' ? p.baseRadius * 1.32 : p.baseRadius;
      p.radius = lerp(p.radius, targetR, dt * 2.8);
      if (this.purifyCleanliness < 0.15 && this.aqi > 120) {
        p.clean = false;
      }
    }

    // Update rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.radius += dt * 135 * r.speed;
      r.alpha = Math.max(0, 1 - r.radius / r.maxRadius);
      if (r.alpha <= 0.01) this.rings.splice(i, 1);
    }

    // Update burst particles
    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const b = this.burstParticles[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.vy += 45 * dt; // soft buoyancy/gravity
      b.vx *= 0.97;
      b.vz *= 0.97;
      b.life -= b.decay * dt;
      if (b.life <= 0) this.burstParticles.splice(i, 1);
    }
  }

  render() {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.53;
    const scaleUnit = Math.min(w, h) / (this.compact ? 215 : 275);
    const fov = 420;

    // Action-driven pose offsets
    const p = this.actionDuration > 0 ? clamp(this.actionTime / this.actionDuration, 0, 1) : 0;
    let actionYaw = 0;
    let bounceY = Math.sin(this.time * 2.4) * 6.5;
    let headTilt = Math.sin(this.time * 1.4) * 0.05;
    let leftArm = { x: -46, y: 24 + Math.sin(this.time * 2.4 + 1) * 5, z: -6 };
    let rightArm = { x: 46, y: 24 + Math.sin(this.time * 2.4) * 5, z: -6 };
    let eyeMood = 'normal'; // normal | happy | focus | think

    if (this.action === 'wave') {
      const waveSwing = Math.sin(this.actionTime * 13) * 14;
      rightArm = { x: 58 + waveSwing * 0.45, y: -34 + Math.abs(waveSwing) * 0.25, z: -24 };
      leftArm = { x: -46, y: 26, z: -6 };
      headTilt = -0.14;
      eyeMood = 'happy';
      bounceY -= Math.sin(p * Math.PI) * 10;
    } else if (this.action === 'mask') {
      const lift = Math.sin(p * Math.PI);
      leftArm = { x: lerp(-46, -24, lift), y: lerp(24, -14, lift), z: lerp(-6, -38, lift) };
      rightArm = { x: lerp(46, 24, lift), y: lerp(24, -14, lift), z: lerp(-6, -38, lift) };
      eyeMood = 'focus';
      bounceY -= lift * 8;
    } else if (this.action === 'purify') {
      actionYaw = easeInOutSine(p) * TAU;
      const spread = Math.sin(p * Math.PI);
      leftArm = { x: -46 - spread * 24, y: 20 - spread * 34, z: -12 };
      rightArm = { x: 46 + spread * 24, y: 20 - spread * 34, z: -12 };
      bounceY -= spread * 20;
      eyeMood = 'focus';
    } else if (this.action === 'ventilate') {
      const breeze = Math.sin(this.actionTime * 5.2);
      leftArm = { x: -56 + breeze * 10, y: -6 + Math.cos(this.actionTime * 5.2) * 12, z: -22 };
      rightArm = { x: 56 + breeze * 10, y: -6 - Math.cos(this.actionTime * 5.2) * 12, z: -22 };
      headTilt = breeze * 0.1;
      eyeMood = 'happy';
    } else if (this.action === 'celebrate') {
      actionYaw = easeOutCubic(p) * TAU * 1.0;
      const jump = Math.abs(Math.sin(p * Math.PI * 2));
      bounceY = -jump * 28;
      leftArm = { x: -54, y: -38 - jump * 10, z: -18 };
      rightArm = { x: 54, y: -38 - jump * 10, z: -18 };
      eyeMood = 'happy';
    } else if (this.action === 'thinking') {
      rightArm = { x: 24, y: -2, z: -36 };
      leftArm = { x: -45, y: 26, z: -8 };
      headTilt = 0.14;
      eyeMood = 'think';
    } else if (this.isListening) {
      // Attentive leaning-in listening pose
      headTilt = -0.1;
      bounceY = Math.sin(this.time * 4.5) * 3.5 - 4;
      rightArm = { x: 48, y: -12, z: -26 };
      leftArm = { x: -46, y: 18, z: -14 };
      eyeMood = 'focus';
    } else if (this.isSpeaking) {
      // Expressive conversational gestures while speaking aloud
      const talkBeat = Math.sin(this.time * 11);
      headTilt = Math.sin(this.time * 4.2) * 0.08;
      bounceY = Math.sin(this.time * 3.8) * 5;
      leftArm = { x: -48, y: 8 + talkBeat * 7, z: -22 };
      rightArm = { x: 50, y: 6 - talkBeat * 8, z: -24 };
      eyeMood = 'happy';
    }

    const totalYaw = this.yaw + actionYaw;
    const totalPitch = this.pitch;

    const project = (pt) => {
      const r = rotate3D(pt, totalYaw, totalPitch);
      const persp = fov / (fov + r.z + 180);
      return {
        x: cx + r.x * persp * scaleUnit,
        y: cy + r.y * persp * scaleUnit,
        z: r.z,
        s: persp * scaleUnit
      };
    };

    // 1. Ambient radial backdrop glow
    const cleanFactor = clamp(this.purifyCleanliness + (this.aqi <= 60 ? 0.85 : this.exposureReduction / 120), 0, 1);
    const glowColor = cleanFactor > 0.55 ? 'rgba(16, 185, 129, 0.24)' : this.aqi > 200 ? 'rgba(147, 51, 234, 0.20)' : 'rgba(234, 88, 12, 0.19)';
    const bgGlow = ctx.createRadialGradient(cx, cy - 8, 10, cx, cy, Math.max(w, h) * 0.56);
    bgGlow.addColorStop(0, glowColor);
    bgGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = bgGlow;
    ctx.fillRect(0, 0, w, h);

    // 2. Floor 3D holographic pedestal ring + dynamic shadow
    const isDark = document.documentElement.dataset.theme === 'dark';
    const floorY = cy + 78 * scaleUnit;
    const shadowScale = clamp(1 - (-bounceY + 12) / 95, 0.62, 1.1);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, floorY, 46 * scaleUnit * shadowScale, 12 * scaleUnit * shadowScale, 0, 0, TAU);
    ctx.fillStyle = isDark ? 'rgba(0, 0, 0, 0.45)' : 'rgba(15, 23, 42, 0.14)';
    ctx.fill();

    // Rotating perspective pedestal ring
    ctx.beginPath();
    ctx.ellipse(cx, floorY, 64 * scaleUnit, 17 * scaleUnit, 0, 0, TAU);
    ctx.strokeStyle = cleanFactor > 0.55 ? 'rgba(16, 185, 129, 0.45)' : `${this.aqiColor}66`;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -this.time * 24;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 3. Ventilate breeze ribbons (when active)
    if (this.action === 'ventilate') {
      const alpha = Math.sin(p * Math.PI) * 0.72;
      ctx.save();
      ctx.strokeStyle = `rgba(16, 185, 129, ${alpha.toFixed(2)})`;
      ctx.lineCap = 'round';
      for (let line = 0; line < 3; line++) {
        ctx.lineWidth = 2.4 - line * 0.4;
        ctx.beginPath();
        for (let x = -120; x <= 120; x += 12) {
          const sx = cx + x * scaleUnit;
          const sy = cy + (-32 + line * 30 + Math.sin(x * 0.045 - this.time * 9 + line) * 14) * scaleUnit;
          if (x === -120) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Expanding action rings
    for (const r of this.rings) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy + bounceY * 0.3 * scaleUnit, r.radius * scaleUnit, r.radius * 0.38 * scaleUnit, 0, 0, TAU);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = r.alpha * 0.75;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }

    // 5. Build depth-sorted 3D drawables (avatar parts + orbiting particles + burst particles)
    const drawList = [];

    // Orbiting particles
    for (const pt of this.particles) {
      const px = Math.cos(pt.angle) * pt.radius;
      const pz = Math.sin(pt.angle) * pt.radius;
      const py = pt.y + Math.sin(this.time * 1.8 + pt.wobbleOffset) * 10;
      const pr = project({ x: px, y: py, z: pz });
      const isClean = pt.clean || this.aqi <= 60 || cleanFactor > 0.75;
      drawList.push({
        z: pr.z,
        draw: () => {
          const rad = Math.max(1.2, pt.size * pr.s);
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, rad, 0, TAU);
          ctx.fillStyle = isClean
            ? 'rgba(16, 185, 129, 0.72)'
            : this.aqi > 200
              ? 'rgba(126, 34, 206, 0.44)'
              : 'rgba(180, 83, 9, 0.42)';
          ctx.fill();
          if (isClean) {
            ctx.beginPath();
            ctx.arc(pr.x, pr.y, rad * 1.9, 0, TAU);
            ctx.fillStyle = 'rgba(52, 211, 153, 0.16)';
            ctx.fill();
          }
        }
      });
    }

    // Burst particles
    for (const b of this.burstParticles) {
      const pr = project(b);
      drawList.push({
        z: pr.z,
        draw: () => {
          ctx.save();
          ctx.globalAlpha = clamp(b.life, 0, 1);
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, Math.max(1.5, b.size * pr.s), 0, TAU);
          ctx.fillStyle = b.color;
          ctx.fill();
          ctx.restore();
        }
      });
    }

    // Breathing scale
    const breath = 1 + Math.sin(this.time * 2.4) * 0.025;

    // 3D Torso (lower + upper overlapping spheres for smooth capsule silhouette)
    const torsoLower = project({ x: 0, y: 42 + bounceY, z: 0 });
    const torsoUpper = project({ x: 0, y: 20 + bounceY, z: 0 });
    const corePos = project({ x: 0, y: 24 + bounceY, z: -27 });

    drawList.push({
      z: torsoLower.z + 2,
      draw: () => {
        drawShadedSphere(
          ctx,
          torsoLower.x,
          torsoLower.y,
          29 * torsoLower.s * breath,
          '#ffffff',
          '#e2e8f0',
          '#94a3b8',
          'rgba(15, 23, 42, 0.08)'
        );
      }
    });

    drawList.push({
      z: torsoUpper.z + 1,
      draw: () => {
        drawShadedSphere(
          ctx,
          torsoUpper.x,
          torsoUpper.y,
          31 * torsoUpper.s * breath,
          '#ffffff',
          '#eef2f7',
          '#cbd5e1',
          'rgba(15, 23, 42, 0.08)'
        );
        // Chest Air-Core badge (only visible when facing front-ish)
        if (corePos.z < torsoUpper.z) {
          const coreColor = cleanFactor > 0.55 ? '#10b981' : this.aqiColor;
          const pulse = 1 + Math.sin(this.time * 4.2) * 0.14;
          ctx.beginPath();
          ctx.arc(corePos.x, corePos.y, 11 * corePos.s * pulse, 0, TAU);
          ctx.fillStyle = `${coreColor}30`;
          ctx.fill();
          drawShadedSphere(ctx, corePos.x, corePos.y, 7.5 * corePos.s, '#ffffff', coreColor, '#0f172a');
        }
      }
    });

    // 3D Left & Right Floating Hands / Arms
    const lArmPt = project({ x: leftArm.x, y: leftArm.y + bounceY, z: leftArm.z });
    const rArmPt = project({ x: rightArm.x, y: rightArm.y + bounceY, z: rightArm.z });

    for (const hand of [lArmPt, rArmPt]) {
      drawList.push({
        z: hand.z,
        draw: () => {
          drawShadedSphere(
            ctx,
            hand.x,
            hand.y,
            12.5 * hand.s,
            '#e0f2fe',
            '#14b8a6',
            '#0f766e',
            'rgba(255,255,255,0.45)'
          );
        }
      });
    }

    // 3D Ear Pods (left & right of head) — glow coral/cyan when listening!
    const lEar = project({ x: -38, y: -26 + bounceY, z: 0 });
    const rEar = project({ x: 38, y: -26 + bounceY, z: 0 });
    for (const ear of [lEar, rEar]) {
      drawList.push({
        z: ear.z,
        draw: () => {
          if (this.isListening) {
            const pulseR = (13 + Math.sin(this.time * 9) * 4) * ear.s;
            ctx.beginPath();
            ctx.arc(ear.x, ear.y, pulseR, 0, TAU);
            ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
            ctx.fill();
            drawShadedSphere(ctx, ear.x, ear.y, 10.5 * ear.s, '#fda4af', '#f43f5e', '#be123c');
          } else {
            drawShadedSphere(ctx, ear.x, ear.y, 10.5 * ear.s, '#5eead4', '#0d9488', '#115e59');
          }
        }
      });
    }

    // 3D Leaf Sprout Antenna on top of head
    const stemBase = project({ x: 0, y: -62 + bounceY, z: 0 });
    const swayX = Math.sin(this.time * 3.1) * 7;
    const stemTip = project({ x: swayX, y: -82 + bounceY, z: 2 });
    drawList.push({
      z: stemTip.z,
      draw: () => {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(stemBase.x, stemBase.y);
        ctx.quadraticCurveTo(stemBase.x + swayX * 0.4 * stemBase.s, stemBase.y - 12 * stemBase.s, stemTip.x, stemTip.y);
        ctx.strokeStyle = '#0f766e';
        ctx.lineWidth = Math.max(2, 3.2 * stemBase.s);
        ctx.lineCap = 'round';
        ctx.stroke();

        // Two cute 3D eco leaves
        ctx.translate(stemTip.x, stemTip.y);
        ctx.rotate(-0.45 + Math.sin(this.time * 3.1) * 0.12);
        ctx.beginPath();
        ctx.ellipse(-7 * stemTip.s, -2 * stemTip.s, 9 * stemTip.s, 4.8 * stemTip.s, -0.35, 0, TAU);
        ctx.fillStyle = '#10b981';
        ctx.fill();

        ctx.beginPath();
        ctx.ellipse(8 * stemTip.s, -3 * stemTip.s, 8.5 * stemTip.s, 4.5 * stemTip.s, 0.45, 0, TAU);
        ctx.fillStyle = '#34d399';
        ctx.fill();
        ctx.restore();
      }
    });

    // 3D Head + Curved Visor + Expressive Eyes + Optional 3D N95 Mask
    const headCenter = project({ x: 0, y: -26 + bounceY, z: 0 });
    const frontProbe = project({ x: 0, y: -26 + bounceY, z: -34 });
    const isFrontVisible = frontProbe.z < headCenter.z;

    drawList.push({
      z: headCenter.z,
      draw: () => {
        const hr = 37 * headCenter.s;
        drawShadedSphere(
          ctx,
          headCenter.x,
          headCenter.y,
          hr,
          '#ffffff',
          '#f1f5f9',
          '#cbd5e1',
          'rgba(15, 23, 42, 0.10)'
        );

        if (isFrontVisible) {
          ctx.save();
          ctx.translate(frontProbe.x, frontProbe.y);
          ctx.rotate(headTilt);

          const vs = frontProbe.s;
          // Dark curved glass visor
          const visorW = 28 * vs;
          const visorH = 19 * vs;
          const vGrad = ctx.createLinearGradient(0, -visorH, 0, visorH);
          vGrad.addColorStop(0, '#1e293b');
          vGrad.addColorStop(1, '#0f172a');

          ctx.beginPath();
          ctx.roundRect(-visorW, -visorH, visorW * 2, visorH * 2, 14 * vs);
          ctx.fillStyle = vGrad;
          ctx.fill();
          ctx.lineWidth = 1.6 * vs;
          ctx.strokeStyle = 'rgba(20, 184, 166, 0.55)';
          ctx.stroke();

          // Subtle glass reflection
          ctx.beginPath();
          ctx.ellipse(-9 * vs, -11 * vs, 11 * vs, 3.6 * vs, -0.2, 0, TAU);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
          ctx.fill();

          // Eyes tracking pointer
          const lookX = this.pointerX * 4.2 * vs;
          const lookY = this.pointerY * 2.8 * vs;
          const eyeY = (this.maskEquipped ? -4 : -2) * vs + lookY;
          const eyeColor = eyeMood === 'happy' ? '#34d399' : '#38bdf8';

          ctx.strokeStyle = eyeColor;
          ctx.fillStyle = eyeColor;
          ctx.lineWidth = 2.8 * vs;
          ctx.lineCap = 'round';

          for (const side of [-1, 1]) {
            const ex = side * 11 * vs + lookX;
            if (this.blinkAmount > 0.5) {
              ctx.beginPath();
              ctx.moveTo(ex - 4.5 * vs, eyeY);
              ctx.lineTo(ex + 4.5 * vs, eyeY);
              ctx.stroke();
            } else if (eyeMood === 'happy') {
              ctx.beginPath();
              ctx.arc(ex, eyeY + 2 * vs, 5 * vs, Math.PI * 1.12, Math.PI * 1.88);
              ctx.stroke();
            } else if (eyeMood === 'think') {
              ctx.beginPath();
              ctx.ellipse(ex, eyeY - 1.5 * vs, 4.2 * vs, (side === 1 ? 5.2 : 3.4) * vs, 0, 0, TAU);
              ctx.fill();
            } else {
              // Glowing expressive eyes
              ctx.beginPath();
              ctx.ellipse(ex, eyeY, 4.3 * vs, 5.4 * vs, 0, 0, TAU);
              ctx.fill();
              ctx.beginPath();
              ctx.arc(ex - 1.4 * vs, eyeY - 1.8 * vs, 1.5 * vs, 0, TAU);
              ctx.fillStyle = '#ffffff';
              ctx.fill();
              ctx.fillStyle = eyeColor;
            }
          }

          // Smile OR 3D Contoured N95 Respirator Mask
          if (this.maskEquipped) {
            // Sleek 3D N95 Air Mask over lower visor
            const mGrad = ctx.createLinearGradient(0, 1 * vs, 0, 21 * vs);
            mGrad.addColorStop(0, '#f8fafc');
            mGrad.addColorStop(1, '#cbd5e1');

            // Mask straps
            ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
            ctx.lineWidth = 1.6 * vs;
            ctx.beginPath();
            ctx.moveTo(-27 * vs, 4 * vs);
            ctx.lineTo(-17 * vs, 7 * vs);
            ctx.moveTo(27 * vs, 4 * vs);
            ctx.lineTo(17 * vs, 7 * vs);
            ctx.stroke();

            // Contoured shell
            ctx.beginPath();
            ctx.moveTo(-19 * vs, 4 * vs);
            ctx.quadraticCurveTo(0, -1 * vs, 19 * vs, 4 * vs);
            ctx.quadraticCurveTo(17 * vs, 20 * vs, 0, 22 * vs);
            ctx.quadraticCurveTo(-17 * vs, 20 * vs, -19 * vs, 4 * vs);
            ctx.closePath();
            ctx.fillStyle = mGrad;
            ctx.fill();
            ctx.strokeStyle = '#0d9488';
            ctx.lineWidth = 1.4 * vs;
            ctx.stroke();

            // Glowing HEPA filter valve (or live voice equalizer when speaking!)
            if (this.isSpeaking) {
              for (let b = -2; b <= 2; b++) {
                const bh = (3.5 + Math.abs(Math.sin(this.time * 15 + b * 1.15)) * 7) * vs;
                ctx.fillStyle = '#0d9488';
                ctx.fillRect(b * 3.8 * vs - 1.2 * vs, 12 * vs - bh * 0.5, 2.4 * vs, bh);
              }
            } else {
              const valveGlow = 0.65 + Math.sin(this.time * 4) * 0.35;
              ctx.beginPath();
              ctx.arc(0, 11.5 * vs, 4.5 * vs, 0, TAU);
              ctx.fillStyle = `rgba(20, 184, 166, ${valveGlow.toFixed(2)})`;
              ctx.fill();
              ctx.beginPath();
              ctx.arc(0, 11.5 * vs, 2 * vs, 0, TAU);
              ctx.fillStyle = '#ffffff';
              ctx.fill();
            }
          } else if (this.isSpeaking) {
            // Animated glowing voice equalizer bars right inside visor mouth!
            for (let b = -2; b <= 2; b++) {
              const bh = (3 + Math.abs(Math.sin(this.time * 16 + b * 1.2)) * 8.5) * vs;
              ctx.fillStyle = '#34d399';
              ctx.beginPath();
              ctx.roundRect(b * 4.4 * vs - 1.3 * vs, 8.5 * vs - bh * 0.5, 2.6 * vs, bh, 1.5 * vs);
              ctx.fill();
            }
          } else {
            // Warm friendly smile
            ctx.beginPath();
            ctx.arc(0 + lookX * 0.5, 7 * vs, 6 * vs, 0.18 * Math.PI, 0.82 * Math.PI);
            ctx.strokeStyle = '#34d399';
            ctx.lineWidth = 2.2 * vs;
            ctx.stroke();
          }

          ctx.restore();
        }
      }
    });

    // Listening sound-wave radar rings around head
    if (this.isListening) {
      const listenPt = project({ x: 0, y: -26 + bounceY, z: 0 });
      const wavePhase = (this.time * 1.6) % 1;
      drawList.push({
        z: listenPt.z - 12,
        draw: () => {
          ctx.save();
          ctx.beginPath();
          ctx.arc(listenPt.x, listenPt.y, (40 + wavePhase * 34) * listenPt.s, 0, TAU);
          ctx.strokeStyle = `rgba(244, 63, 94, ${(1 - wavePhase) * 0.65})`;
          ctx.lineWidth = 2.4;
          ctx.stroke();
          ctx.restore();
        }
      });
    }

    // Thinking orbital halo when AI is processing
    if (this.action === 'thinking') {
      const haloPt = project({ x: 0, y: -56 + bounceY, z: 0 });
      drawList.push({
        z: haloPt.z - 10,
        draw: () => {
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(haloPt.x, haloPt.y, 44 * haloPt.s, 11 * haloPt.s, 0, 0, TAU);
          ctx.strokeStyle = '#0ea5e9';
          ctx.lineWidth = 2.4;
          ctx.setLineDash([10, 7]);
          ctx.lineDashOffset = -this.time * 45;
          ctx.stroke();
          ctx.restore();
        }
      });
    }

    // Painter's sort: largest z (farthest from camera) drawn first!
    drawList.sort((a, b) => b.z - a.z);
    for (const item of drawList) {
      item.draw();
    }

    // 6. Protective Clean-Air Force Field Dome (visible during shield pulse or high protection)
    if (this.shieldPulse > 0.04 || this.purifyCleanliness > 0.35) {
      const domeAlpha = Math.max(this.shieldPulse * 0.42, this.purifyCleanliness * 0.2);
      ctx.save();
      const shieldGrad = ctx.createRadialGradient(cx, cy - 4, 24 * scaleUnit, cx, cy - 4, 96 * scaleUnit);
      shieldGrad.addColorStop(0, 'rgba(20, 184, 166, 0)');
      shieldGrad.addColorStop(0.75, `rgba(20, 184, 166, ${(domeAlpha * 0.45).toFixed(3)})`);
      shieldGrad.addColorStop(1, `rgba(56, 189, 248, ${domeAlpha.toFixed(3)})`);
      ctx.beginPath();
      ctx.arc(cx, cy - 4 + bounceY * 0.3 * scaleUnit, 96 * scaleUnit, 0, TAU);
      ctx.fillStyle = shieldGrad;
      ctx.fill();
      ctx.strokeStyle = `rgba(45, 212, 191, ${(domeAlpha * 1.1).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }
  }
}

/**
 * Full-screen subtle ambient atmospheric canvas behind the app shell.
 * Drifting smog motes visually thin out and turn crisp teal as AQI improves or swaps are enabled.
 */
export class AmbientAtmosphere {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.aqi = 220;
    this.reductionPct = 30;
    this.motes = [];
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    this.resize();
    this.initMotes();
    window.addEventListener('resize', () => this.resize());
    if (!this.reducedMotion) this.loop();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  initMotes() {
    this.motes = Array.from({ length: 42 }, () => ({
      x: Math.random() * this.w,
      y: Math.random() * this.h,
      r: 2 + Math.random() * 5,
      vx: 6 + Math.random() * 14,
      vy: (Math.random() - 0.5) * 6,
      phase: Math.random() * TAU
    }));
  }

  setState(aqi, reductionPct = 0) {
    this.aqi = aqi;
    this.reductionPct = reductionPct;
  }

  loop() {
    let last = performance.now();
    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.ctx.clearRect(0, 0, this.w, this.h);

      const effectiveAqi = this.aqi * (1 - this.reductionPct / 130);
      const isClean = effectiveAqi <= 75;
      const visibleCount = Math.max(12, Math.min(this.motes.length, Math.round(14 + effectiveAqi / 10)));

      for (let i = 0; i < visibleCount; i++) {
        const m = this.motes[i];
        m.x += m.vx * dt;
        m.y += (m.vy + Math.sin(now * 0.001 + m.phase) * 5) * dt;
        if (m.x > this.w + 20) m.x = -20;
        if (m.y > this.h + 20) m.y = -20;
        if (m.y < -20) m.y = this.h + 20;

        this.ctx.beginPath();
        this.ctx.arc(m.x, m.y, m.r, 0, TAU);
        this.ctx.fillStyle = isClean
          ? 'rgba(16, 185, 129, 0.14)'
          : effectiveAqi > 180
            ? 'rgba(147, 51, 234, 0.11)'
            : 'rgba(217, 119, 6, 0.12)';
        this.ctx.fill();
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
}
