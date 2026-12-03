import React, { useEffect, useRef } from 'react';
import { getEngineSpec } from '../engine/engineCatalog';
import { EngineVariant, SimulatorState } from '../types/simulator';

interface ExhaustSmokeWidgetProps {
  state: SimulatorState;
  engineVariant: EngineVariant;
  ambientTempC: number;
}

interface SmokeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  life: number;
  maxLife: number;
  r: number;
  g: number;
  b: number;
  turbulenceSeed: number;
  turbulenceFreq: number;
}

interface ExhaustCondition {
  density: number; // 0..1
  blackWeight: number;
  blueWeight: number;
  whiteWeight: number;
  label: string;
  shortLabel: string;
  tone: 'clean' | 'steam' | 'rich' | 'oil' | 'critical';
  backfireFlash: number;
}

function computeExhaustCondition(
  state: SimulatorState,
  engineVariant: EngineVariant,
  ambientTempC: number
): ExhaustCondition {
  const spec = getEngineSpec(engineVariant);
  const isDiesel = spec.isDiesel;
  const isTurboPetrol = spec.hasTurbo && !spec.isDiesel;
  const isVtec = spec.isVtec;
  const isRotary = spec.isRotary;
  const isV8Petrol = spec.isV8 && !spec.isDiesel;

  if (state.engineHealth === 'SEIZED') {
    return {
      density: state.coolantTempC > 45 ? 0.22 : 0.06,
      blackWeight: 0.45,
      blueWeight: 0.45,
      whiteWeight: 0.1,
      label: 'Seized · Residual Haze',
      shortLabel: 'Seized',
      tone: 'critical',
      backfireFlash: 0,
    };
  }

  // Cranking pulses (cold unburnt fuel / condensation puffs)
  if (state.isCranking && !state.isRunning) {
    const tempCold = Math.max(0, Math.min(1, (14 - Math.min(state.coolantTempC, ambientTempC)) / 42));
    const dieselColdMiss = isDiesel && state.glowPlugTempC < 12 ? 0.44 : 0;
    const density = Math.min(0.88, 0.08 + tempCold * 0.42 + dieselColdMiss);
    return {
      density,
      blackWeight: isDiesel ? 0.28 : 0.05,
      blueWeight: isRotary ? 0.14 : 0.04,
      whiteWeight: 0.86,
      label: dieselColdMiss > 0 ? 'Unburnt Diesel Vapor' : tempCold > 0.25 ? 'Cold Crank Vapor' : 'Cranking',
      shortLabel: tempCold > 0.25 ? 'Cold Crank' : 'Crank',
      tone: 'steam',
      backfireFlash: 0,
    };
  }

  if (!state.isRunning) {
    // Faint heat shimmer wisp briefly after shutoff if engine was hot
    const residual = state.coolantTempC > 65 ? 0.03 : 0;
    return {
      density: residual,
      blackWeight: 0.1,
      blueWeight: state.engineHealth === 'MONEY_SHIFTED' ? 0.45 : 0.05,
      whiteWeight: 0.85,
      label: 'Engine Off',
      shortLabel: 'Off',
      tone: 'clean',
      backfireFlash: 0,
    };
  }

  // 1. Cold-Start Condensation Steam (strong below 25C, heavy below 0C down to -50C)
  const coldBlock = Math.max(0, Math.min(1, (48 - state.coolantTempC) / 72));
  const coldAir = Math.max(0, Math.min(1, (18 - ambientTempC) / 55));
  const steamFactor = Math.min(1, coldBlock * 0.72 + coldAir * 0.42);

  // 2. Rich Mixture / Soot (Black Smoke)
  const isStartupFlare = state.startupFlareTimer > 0;
  let richFactor = 0;
  if (isDiesel) {
    // TDI / 6.7 Power Stroke roll black soot under heavy throttle, pre-boost lugging, and cold flare
    const preBoostLug = Math.max(0, state.throttle - state.turboSpool * 0.72);
    const heavyTruckMult = engineVariant === 'POWERSTROKE-V8' ? 1.15 : 1.0;
    richFactor =
      (Math.max(0, (state.throttle - 0.35) / 0.65) * 0.62 +
        preBoostLug * 0.68 +
        (isStartupFlare ? 0.55 : 0) +
        (state.coolantTempC < 15 && state.throttle > 0.2 ? 0.22 : 0)) *
      heavyTruckMult;
  } else if (isTurboPetrol) {
    // Turbocharged petrol icons run rich under upper boost + startup puff + surge/shift pop
    const maxPsi = Math.max(12, spec.maxBoostPsi);
    const boostNorm = Math.max(0, state.turboBoostPsi / maxPsi);
    richFactor =
      Math.max(0, (state.throttle - 0.56) / 0.44) * (0.28 + boostNorm * 0.44) +
      (isStartupFlare ? 0.18 : 0) +
      (state.turboFlutterAmount > 0.25 ? 0.28 : 0);
  } else if (isVtec && state.vtecEngaged) {
    // High-cam VTEC upper-RPM enrichment haze
    richFactor =
      Math.max(0, (state.throttle - 0.65) / 0.35) * 0.26 +
      0.12 +
      (isStartupFlare && state.coolantTempC < 10 ? 0.14 : 0);
  } else if (isV8Petrol || spec.isItb) {
    richFactor =
      Math.max(0, (state.throttle - 0.68) / 0.32) * 0.32 +
      (isStartupFlare && state.coolantTempC < 12 ? 0.18 : 0);
  } else {
    // NA petrol (1ZZ/1NZ/1AZ): very clean unless WOT / cold enrichment
    richFactor =
      Math.max(0, (state.throttle - 0.75) / 0.25) * 0.28 +
      (isStartupFlare && state.coolantTempC < 10 ? 0.14 : 0);
  }
  richFactor = Math.min(1, richFactor);

  // 3. Engine Health: Oil Burning (Blue) & Overheating (Steam + Oil) + Rotary metering oil injection
  let blueFactor = isRotary ? 0.12 + state.throttle * 0.1 : 0;
  let overheatSteam = 0;
  if (state.engineHealth === 'MONEY_SHIFTED') {
    const revFactor = Math.min(1, state.rpm / 4500);
    const decelVac = state.throttle < 0.08 && state.rpm > 1800 ? 0.32 : 0;
    blueFactor = Math.min(1, 0.48 + state.throttle * 0.35 + revFactor * 0.25 + decelVac);
  } else if (state.engineHealth === 'OVERHEATED') {
    overheatSteam = 0.75;
    blueFactor = Math.max(blueFactor, 0.32);
  }

  // Total visual density
  const baseWarmIdle = isDiesel ? 0.08 : isRotary ? 0.06 : 0.03;
  const loadFlow =
    state.throttle * (isDiesel ? 0.38 : isTurboPetrol ? 0.22 : 0.16) +
    Math.min(0.24, state.rpm / Math.max(16000, spec.redlineRpm * 2.6));
  const density = Math.min(
    1,
    Math.max(baseWarmIdle, steamFactor * 0.78 + richFactor * 0.88 + blueFactor * 0.92 + overheatSteam * 0.8 + loadFlow)
  );

  // Blend color weights
  const wWhite = steamFactor * 0.95 + overheatSteam * 0.85 + 0.04;
  const wBlack = richFactor * (isDiesel ? 1.55 : 1.15);
  const wBlue = blueFactor * 1.45;
  const sum = Math.max(0.001, wWhite + wBlack + wBlue);

  const blackWeight = wBlack / sum;
  const blueWeight = wBlue / sum;
  const whiteWeight = wWhite / sum;

  // Backfire ember flash on turbo high-boost shift / lift surge, rotary overrun, or V8 high-RPM upshift
  const backfireFlash =
    (isTurboPetrol && state.turboFlutterAmount > 0.46 && state.rpm > 3400) ||
    ((isTurboPetrol || isRotary || isV8Petrol || spec.isItb) && state.shiftShock > 0.24 && state.rpm > spec.redlineRpm * 0.66)
      ? Math.min(1, Math.max(state.turboFlutterAmount * 0.92, state.shiftShock * 0.85))
      : 0;

  let label = 'Clean Warm Exhaust';
  let shortLabel = 'Clean';
  let tone: ExhaustCondition['tone'] = 'clean';
  if (state.engineHealth === 'MONEY_SHIFTED') {
    label = 'Blue Oil Smoke · Valve/Ring Wear';
    shortLabel = 'Oil Smoke';
    tone = 'oil';
  } else if (state.engineHealth === 'OVERHEATED') {
    label = 'Overheated · Coolant & Oil Haze';
    shortLabel = 'Overheat!';
    tone = 'critical';
  } else if (backfireFlash > 0.25) {
    label = isRotary ? '13B Rotor Overrun Flame' : 'Exhaust Pop / Rich Cut';
    shortLabel = 'Flame/Pop';
    tone = 'rich';
  } else if (blackWeight > 0.46 && density > 0.28) {
    label = isDiesel ? 'Dense Diesel Soot (Rich Load)' : 'Rich Fuel Mixture';
    shortLabel = isDiesel ? 'Diesel Soot' : 'Rich';
    tone = 'rich';
  } else if (isVtec && state.vtecEngaged) {
    label = 'VTEC High-Cam Scavenging';
    shortLabel = 'VTEC';
    tone = 'rich';
  } else if (isRotary && blueFactor > 0.16 && density > 0.18) {
    label = 'Rotary Premix Oil Haze';
    shortLabel = 'Premix';
    tone = 'oil';
  } else if (steamFactor > 0.34) {
    label = ambientTempC <= -10 ? 'Heavy Sub-Zero Steam' : 'Cold-Start Condensation';
    shortLabel = 'Cold Steam';
    tone = 'steam';
  } else if (state.throttle > 0.65) {
    label = isDiesel ? 'Turbo Diesel Boost Soot' : 'High Load Exhaust';
    shortLabel = isDiesel ? 'Soot' : 'High Load';
    tone = 'rich';
  }

  return {
    density,
    blackWeight,
    blueWeight,
    whiteWeight,
    label,
    shortLabel,
    tone,
    backfireFlash,
  };
}

export const ExhaustSmokeWidget: React.FC<ExhaustSmokeWidgetProps> = ({
  state,
  engineVariant,
  ambientTempC,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<SmokeParticle[]>([]);
  const spawnAccumRef = useRef(0);
  const latestRef = useRef({ state, engineVariant, ambientTempC });
  latestRef.current = { state, engineVariant, ambientTempC };

  const condNow = computeExhaustCondition(state, engineVariant, ambientTempC);
  const isTurnDownTdi = engineVariant === '2.0-TDI';
  const isHeavyDieselTip = engineVariant === 'POWERSTROKE-V8';
  const isQuadSport =
    engineVariant === 'COYOTE-V8' ||
    engineVariant === 'M156-V8' ||
    engineVariant === 'VR38-V6TT' ||
    engineVariant === 'S54-I6' ||
    engineVariant === 'F20C-VTEC';
  const isCannon =
    engineVariant === '2JZ-GTE' ||
    engineVariant === 'B16B-VTEC' ||
    engineVariant === 'EJ257-BOXER' ||
    engineVariant === '13B-ROTARY';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      syncSize();
      const width = canvas.clientWidth || 600;
      const height = canvas.clientHeight || 72;

      const { state: s, engineVariant: variant, ambientTempC: ambC } = latestRef.current;
      const cond = computeExhaustCondition(s, variant, ambC);

      // Tailpipe exit origin dynamically matched to SVG viewBox (0 0 78 86) with preserveAspectRatio="xMinYMid meet"
      const svgScale = height / 86;
      const heightScale = Math.min(1, height / 70);
      const rawTipX = variant === '2.0-TDI' ? 60 : variant === 'POWERSTROKE-V8' ? 66 : 64;
      const rawTipY = variant === '2.0-TDI' ? 54 : 46;
      const nozzleX = Math.min(width * 0.42, rawTipX * svgScale);
      const nozzleY = rawTipY * svgScale;

      // Exhaust pulse modulation during cranking compression strokes
      const crankPulse = s.isCranking
        ? Math.max(0.15, 0.5 + 0.5 * Math.sin(s.crankPhase * 2))
        : 1.0;

      // Emission rate (particles/sec): scales with RPM + smoke density
      const activeEngine = s.isRunning || s.isCranking;
      const baseRate = activeEngine
        ? (10 + (s.rpm / 6500) * 34 + s.throttle * 26) * (0.25 + cond.density * 1.15) * crankPulse
        : cond.density > 0.02
        ? 4.5
        : 0;

      spawnAccumRef.current += baseRate * dt;

      const particles = particlesRef.current;
      const maxParticles = 180;

      while (spawnAccumRef.current >= 1 && particles.length < maxParticles) {
        spawnAccumRef.current -= 1;

        // Compute particle RGB from mixed chemistry weights
        // White steam: ~(228, 236, 245)
        // Black soot:  ~(22, 24, 29)
        // Blue oil:    ~(112, 152, 214)
        const jitter = (Math.random() - 0.5) * 16;
        const r = Math.max(
          10,
          Math.min(245, cond.whiteWeight * 226 + cond.blackWeight * 22 + cond.blueWeight * 108 + jitter)
        );
        const g = Math.max(
          12,
          Math.min(248, cond.whiteWeight * 234 + cond.blackWeight * 24 + cond.blueWeight * 148 + jitter)
        );
        const b = Math.max(
          14,
          Math.min(252, cond.whiteWeight * 244 + cond.blackWeight * 29 + cond.blueWeight * 212 + jitter)
        );

        const exhaustJetSpeed = activeEngine
          ? 65 + (s.rpm / 6500) * 210 + s.throttle * 140 + s.speedKmh * 1.65
          : 22;

        const isTurnDownTdi = variant === '2.0-TDI';
        const initialVy = isTurnDownTdi
          ? 24 + Math.random() * 20
          : (Math.random() - 0.56) * 22;

        const puffScale = (0.75 + cond.density * 0.7) * Math.max(0.68, heightScale);
        particles.push({
          x: nozzleX + (Math.random() - 0.5) * 4,
          y: nozzleY + (Math.random() - 0.5) * 4,
          vx: exhaustJetSpeed * (0.85 + Math.random() * 0.35),
          vy: initialVy,
          radius: (5 + Math.random() * 4.5) * puffScale,
          maxRadius: (20 + Math.random() * 18 + cond.density * 14) * puffScale,
          alpha: Math.min(0.68, (0.14 + cond.density * 0.52) * (0.8 + Math.random() * 0.4)),
          life: 0,
          maxLife: 0.95 + Math.random() * 0.85 + cond.blueWeight * 0.65 - Math.min(0.4, s.speedKmh / 240),
          r,
          g,
          b,
          turbulenceSeed: Math.random() * Math.PI * 2,
          turbulenceFreq: 2.2 + Math.random() * 2.5,
        });
      }
      if (spawnAccumRef.current > 3) spawnAccumRef.current = 3;

      ctx.clearRect(0, 0, width, height);

      // Update and render particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife || p.x - p.radius > width + 40) {
          particles.splice(i, 1);
          continue;
        }

        const t = p.life / p.maxLife;
        // Decelerate horizontal jet into ambient air drift + vehicle slipstream
        const ambientWindVx = 18 + s.speedKmh * 1.35;
        p.vx += (ambientWindVx - p.vx) * Math.min(1, 2.4 * dt);

        // Thermal buoyancy lifts plume gently upward (after TDI initial downward bounce)
        const buoyancy = t < 0.18 && variant === '2.0-TDI' ? 18 : -16 - (1 - cond.blackWeight) * 10;
        const curl = Math.sin(p.life * p.turbulenceFreq + p.turbulenceSeed) * 14;
        p.vy += (buoyancy + curl - p.vy * 1.6) * Math.min(1, 2.8 * dt);

        p.x += p.vx * dt;
        p.y += p.vy * dt;

        // Soft bounce off ground bottom edge so TDI downward exhaust curls along road surface!
        const floorY = height < 52 ? height - 4 : height - 6;
        if (p.y + p.radius * 0.35 > floorY) {
          p.y = floorY - p.radius * 0.35;
          p.vy = -Math.abs(p.vy) * 0.35 - 6;
          p.vx += 18 * dt;
        }

        const currentRadius = p.radius + (p.maxRadius - p.radius) * Math.pow(t, 0.72);
        const fadeIn = Math.min(1, t / 0.12);
        const fadeOut = Math.pow(Math.max(0, 1 - t), 1.35);
        const a = p.alpha * fadeIn * fadeOut;

        if (a <= 0.004) continue;

        const grad = ctx.createRadialGradient(p.x, p.y, currentRadius * 0.1, p.x, p.y, currentRadius);
        grad.addColorStop(0, `rgba(${p.r | 0}, ${p.g | 0}, ${p.b | 0}, ${a.toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(${p.r | 0}, ${p.g | 0}, ${p.b | 0}, ${(a * 0.52).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${p.r | 0}, ${p.g | 0}, ${p.b | 0}, 0)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, currentRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);


  const badgeColorClass =
    condNow.tone === 'critical'
      ? 'text-red-300 border-red-500/40 bg-red-500/15'
      : condNow.tone === 'oil'
      ? 'text-sky-200 border-sky-400/45 bg-sky-500/20'
      : condNow.tone === 'rich'
      ? 'text-amber-200 border-amber-500/40 bg-amber-500/15'
      : condNow.tone === 'steam'
      ? 'text-slate-100 border-slate-400/35 bg-slate-500/20'
      : 'text-slate-400 border-white/[0.08] bg-black/30';

  return (
    <div className="w-full rounded-xl sm:rounded-2xl tex-console-panel border border-white/[0.08] overflow-hidden flex flex-col justify-between shrink-0">
      {/* Subtle asphalt ground reflection */}
      <div className="relative h-[36px] sm:h-[64px] bg-gradient-to-b from-[#0a0d13] via-[#0d1119] to-[#12161f] overflow-hidden">
        <div
          className="absolute inset-x-0 bottom-0 h-2 bg-gradient-to-t from-black/60 to-transparent pointer-events-none"
          aria-hidden="true"
        />

        {/* Real-time Smoke Plume Canvas */}
        <canvas
          ref={canvasRef}
          className="w-full h-full block pointer-events-none"
          aria-label={`Exhaust smoke visualization: ${condNow.label}`}
        />

        {/* Left Rear Bumper Valance + Vehicle-Specific Exhaust Tip SVG */}
        <div className="absolute left-0 inset-y-0 w-[34px] sm:w-[70px] pointer-events-none flex items-center">
          <svg viewBox="0 0 78 86" preserveAspectRatio="xMinYMid meet" className="w-full h-full overflow-visible">
            <defs>
              <linearGradient id="chromeTip" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#e2e8f0" />
                <stop offset="35%" stopColor="#94a3b8" />
                <stop offset="70%" stopColor="#475569" />
                <stop offset="100%" stopColor="#cbd5e1" />
              </linearGradient>
              <linearGradient id="tiTip" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#94a3b8" />
                <stop offset="65%" stopColor="#64748b" />
                <stop offset="88%" stopColor="#6366f1" />
                <stop offset="100%" stopColor="#f59e0b" />
              </linearGradient>
            </defs>

            {/* Dark lower bumper diffuser apron */}
            <path d="M 0 0 L 42 0 C 46 28, 48 54, 34 86 L 0 86 Z" fill="#141820" stroke="#283142" strokeWidth="1.2" />

            {isTurnDownTdi ? (
              /* VW 2.0 TDI downward-angled twin diesel tip */
              <g transform="translate(28, 34)">
                <path
                  d="M 0 4 L 22 4 C 29 4, 34 9, 36 18 L 28 21 C 26 14, 23 12, 18 12 L 0 12 Z"
                  fill="url(#chromeTip)"
                  stroke="#334155"
                  strokeWidth="1"
                />
                <ellipse cx="32" cy="19.5" rx="4.2" ry="2.2" transform="rotate(-18 32 19.5)" fill="#07090c" stroke="#475569" strokeWidth="0.9" />
              </g>
            ) : isHeavyDieselTip ? (
              /* Ford F-250 6.7L Power Stroke large rolled-edge chrome diesel exhaust */
              <g transform="translate(24, 27)">
                <rect x="0" y="6" width="42" height="25" rx="4" fill="url(#chromeTip)" stroke="#334155" strokeWidth="1.2" />
                <ellipse cx="41" cy="18.5" rx="4" ry="11.5" fill="#06070a" stroke="#cbd5e1" strokeWidth="1.2" />
              </g>
            ) : isQuadSport ? (
              /* Twin / Stacked Sport Chrome Tips (Mustang GT, AMG C63, GT-R R35, BMW M3, S2000) */
              <g transform="translate(26, 28)">
                <rect x="0" y="3" width="38" height="13" rx="2.5" fill="url(#chromeTip)" stroke="#334155" strokeWidth="0.9" />
                <ellipse cx="37.5" cy="9.5" rx="2.6" ry="6" fill="#06070a" stroke="#cbd5e1" strokeWidth="0.9" />
                <rect x="0" y="19" width="38" height="13" rx="2.5" fill="url(#chromeTip)" stroke="#334155" strokeWidth="0.9" />
                <ellipse cx="37.5" cy="25.5" rx="2.6" ry="6" fill="#06070a" stroke="#cbd5e1" strokeWidth="0.9" />
                {condNow.backfireFlash > 0.08 && (
                  <>
                    <ellipse
                      cx="39"
                      cy="9.5"
                      rx={5 + condNow.backfireFlash * 8}
                      ry={4.5 + condNow.backfireFlash * 3.5}
                      fill="#fb923c"
                      fillOpacity={condNow.backfireFlash * 0.85}
                    />
                    <ellipse
                      cx="39"
                      cy="25.5"
                      rx={5 + condNow.backfireFlash * 8}
                      ry={4.5 + condNow.backfireFlash * 3.5}
                      fill="#fb923c"
                      fillOpacity={condNow.backfireFlash * 0.85}
                    />
                  </>
                )}
              </g>
            ) : isCannon ? (
              /* Heat-blued JDM cannon exhaust tip (Supra RZ, Civic Type R EK9, WRX STI, RX-7 FD3S) */
              <g transform="translate(26, 30)">
                <rect x="0" y="6" width="38" height="20" rx="3" fill="url(#tiTip)" stroke="#334155" strokeWidth="1" />
                <ellipse cx="37.5" cy="16" rx="3.2" ry="9.5" fill="#06070a" stroke="#93c5fd" strokeWidth="1" />
                {condNow.backfireFlash > 0.08 && (
                  <ellipse
                    cx="39"
                    cy="16"
                    rx={6 + condNow.backfireFlash * 8}
                    ry={6 + condNow.backfireFlash * 4}
                    fill="#fb923c"
                    fillOpacity={condNow.backfireFlash * 0.85}
                  />
                )}
              </g>
            ) : (
              /* Toyota Premio OEM polished stainless tailpipe */
              <g transform="translate(28, 33)">
                <rect x="0" y="6" width="35" height="15" rx="2.5" fill="url(#chromeTip)" stroke="#475569" strokeWidth="0.9" />
                <ellipse cx="34.5" cy="13.5" rx="2.8" ry="7.2" fill="#07090d" stroke="#94a3b8" strokeWidth="0.9" />
              </g>
            )}
          </svg>
        </div>
      </div>

      <div className="px-1.5 sm:px-2.5 py-0.5 sm:py-1.5 bg-[#0e121a] border-t border-white/[0.07] flex items-center justify-between gap-1 font-mono-tabular min-h-[24px] sm:min-h-[36px]">
        <span className="text-[8.5px] sm:text-[10px] text-slate-400 truncate">
          <span className="sm:hidden">Exh</span>
          <span className="hidden sm:inline">Exhaust</span>
        </span>
        <span
          className={`px-1 sm:px-1.5 py-0.5 rounded text-[8.5px] sm:text-[10px] font-semibold border leading-none sm:leading-tight whitespace-nowrap truncate max-w-[82px] sm:max-w-[200px] ${badgeColorClass}`}
        >
          <span className="sm:hidden">{condNow.shortLabel}</span>
          <span className="hidden sm:inline">{condNow.label}</span>
        </span>
      </div>
    </div>
  );
};
