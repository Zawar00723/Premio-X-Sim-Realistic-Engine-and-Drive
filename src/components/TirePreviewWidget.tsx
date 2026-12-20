import React, { useEffect, useRef } from 'react';
import { getEngineSpec } from '../engine/engineCatalog';
import { EngineVariant, RoadSurface, SimulatorState } from '../types/simulator';

interface TirePreviewWidgetProps {
  state: SimulatorState;
  engineVariant: EngineVariant;
  roadSurface: RoadSurface;
}

interface TireParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'SMOKE' | 'SPRAY' | 'SNOW';
  seed: number;
}

export const TirePreviewWidget: React.FC<TirePreviewWidgetProps> = ({
  state,
  engineVariant,
  roadSurface,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<TireParticle[]>([]);
  const wheelAngleRef = useRef(0);
  const roadOffsetRef = useRef(0);
  const spawnAccumRef = useRef(0);
  const skidTrailRef = useRef<{ x: number; alpha: number }[]>([]);

  const latestRef = useRef({ state, engineVariant, roadSurface });
  latestRef.current = { state, engineVariant, roadSurface };

  const wakeAnimRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Pre-bake offscreen radial smoke puff sprite once
    const smokeSprite = document.createElement('canvas');
    smokeSprite.width = 64;
    smokeSprite.height = 64;
    const sctx = smokeSprite.getContext('2d');
    if (sctx) {
      const grad = sctx.createRadialGradient(32, 32, 3, 32, 32, 30);
      grad.addColorStop(0, 'rgba(226, 232, 240, 1)');
      grad.addColorStop(0.55, 'rgba(186, 196, 210, 0.5)');
      grad.addColorStop(1, 'rgba(186, 196, 210, 0)');
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, 64, 64);
    }

    let width = canvas.clientWidth || 300;
    let height = canvas.clientHeight || 58;
    let cachedGradSurface: RoadSurface | null = null;
    let cachedGradHeight = -1;
    let cachedBgGrad: CanvasGradient | null = null;
    let rafId = 0;
    let lastTime = performance.now();
    let lastDrawTime = 0;

    const applySize = (w: number, h: number) => {
      if (w <= 0 || h <= 0) return;
      width = w;
      height = h;
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    applySize(width, height);

    const getBgGrad = (surface: RoadSurface) => {
      if (cachedBgGrad && cachedGradSurface === surface && cachedGradHeight === height) {
        return cachedBgGrad;
      }
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      if (surface === 'SNOW') {
        bgGrad.addColorStop(0, '#0a0f18');
        bgGrad.addColorStop(0.76, '#131d2c');
        bgGrad.addColorStop(1, '#1e293b');
      } else if (surface === 'WET') {
        bgGrad.addColorStop(0, '#090d14');
        bgGrad.addColorStop(0.78, '#0f1624');
        bgGrad.addColorStop(1, '#151e2e');
      } else {
        bgGrad.addColorStop(0, '#090c12');
        bgGrad.addColorStop(0.8, '#10151f');
        bgGrad.addColorStop(1, '#181e29');
      }
      cachedGradSurface = surface;
      cachedGradHeight = height;
      cachedBgGrad = bgGrad;
      return bgGrad;
    };

    const drawFrame = (now: number, dt: number) => {
      const { state: s, engineVariant: variant, roadSurface: surface } = latestRef.current;
      const activeSpec = getEngineSpec(variant);

      const tireRadiusM = 0.32;
      const roadSpeedPxPerSec = Math.min(950, (s.speedKmh / 3.6) * 16);
      roadOffsetRef.current = (roadOffsetRef.current + roadSpeedPxPerSec * dt) % 120;

      const effectiveWheelKmh = s.absActive
        ? s.drivenWheelSpeedKmh * (Math.sin(now * 0.088) > -0.2 ? 0.85 : 0.25)
        : s.brakeLockRatio > 0.65
        ? s.drivenWheelSpeedKmh * Math.max(0, 1 - s.brakeLockRatio)
        : s.drivenWheelSpeedKmh;
      const omega = (effectiveWheelKmh / 3.6) / tireRadiusM;
      wheelAngleRef.current += omega * dt;

      const floorY = height < 44 ? height - 4 : height < 56 ? height - 5 : height - 7;
      const wheelRadius = Math.max(12, Math.min(26, height * 0.37));
      const rimRadius = wheelRadius * 0.63;
      const rotorRadius = wheelRadius * 0.5;
      const wheelCenterX = width < 140 ? 22 : width < 230 ? 36 : 56;
      const absJitterY = s.absActive ? Math.sin(now * 0.095) * 1.1 : 0;
      const slipHopY =
        s.wheelSlipRatio > 0.15 ? Math.sin(now * 0.11) * Math.min(1.5, s.wheelSlipRatio * 1.7) : 0;
      const effectiveDrive =
        activeSpec.hasTransferCase && s.transferCaseMode === '2H' ? 'RWD' : activeSpec.driveLayout;
      const squatOffset =
        effectiveDrive === 'FWD'
          ? -s.throttle * 0.9 + s.brake * 1.2
          : effectiveDrive === 'AWD' || effectiveDrive === '4WD'
          ? s.throttle * 0.45 - s.brake * 0.9
          : s.throttle * 1.1 - s.brake * 1.0;
      const wheelCenterY = floorY - wheelRadius + 1 + absJitterY + slipHopY + squatOffset;
      const contactX = wheelCenterX;

      ctx.clearRect(0, 0, width, height);

      // 1. Cached Backdrop
      ctx.fillStyle = getBgGrad(surface);
      ctx.fillRect(0, 0, width, height);

      // Fender arch highlight
      ctx.save();
      ctx.beginPath();
      ctx.arc(wheelCenterX, wheelCenterY + 2, wheelRadius + 8, Math.PI * 0.96, Math.PI * 2.04);
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();

      // 2. Road surface strip
      ctx.fillStyle =
        surface === 'SNOW' ? '#cbd5e1' : surface === 'WET' ? '#1e293b' : '#1b202b';
      ctx.fillRect(0, floorY, width, height - floorY);

      ctx.strokeStyle =
        surface === 'SNOW'
          ? 'rgba(226, 232, 240, 0.55)'
          : surface === 'WET'
          ? 'rgba(56, 189, 248, 0.25)'
          : 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, floorY);
      ctx.lineTo(width, floorY);
      ctx.stroke();

      const spacing = 56;
      const offset = roadOffsetRef.current % spacing;
      for (let x = -spacing + offset; x < width + spacing; x += spacing) {
        const drawX = width - ((x - offset + width * 4) % (width + spacing));
        if (surface === 'SNOW') {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.fillRect(drawX, floorY + 1.5, 16, 1.8);
        } else if (surface === 'WET') {
          ctx.fillStyle = 'rgba(125, 211, 252, 0.3)';
          ctx.fillRect(drawX, floorY + 2, 22, 1.5);
        } else {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
          ctx.fillRect(drawX, floorY + 2.2, 18, 1.6);
        }
      }

      // 3. Dry Skid Marks
      const trails = skidTrailRef.current;
      if (
        surface === 'DRY' &&
        (s.tireSmokeAmount > 0.16 || (s.brakeLockRatio > 0.28 && s.speedKmh > 4))
      ) {
        trails.push({
          x: contactX,
          alpha: Math.min(0.85, Math.max(s.tireSmokeAmount * 0.85, s.brakeLockRatio * 0.7)),
        });
      }
      for (let i = trails.length - 1; i >= 0; i--) {
        const tMark = trails[i];
        tMark.x += Math.max(25, roadSpeedPxPerSec) * dt;
        tMark.alpha -= dt * 0.45;
        if (tMark.alpha <= 0.02 || tMark.x > width + 10) {
          trails.splice(i, 1);
          continue;
        }
        ctx.fillStyle = `rgba(9, 10, 13, ${tMark.alpha.toFixed(2)})`;
        ctx.fillRect(tMark.x - 4, floorY + 0.5, 9, 2.5);
      }

      // 4. Particles
      const particles = particlesRef.current;
      let emitRate = 0;
      let emitKind: TireParticle['kind'] = 'SMOKE';

      if (surface === 'DRY') {
        emitRate = s.tireSmokeAmount > 0.05 ? 14 + s.tireSmokeAmount * 90 : 0;
        emitKind = 'SMOKE';
      } else if (surface === 'WET') {
        const rollingSpray = s.speedKmh > 14 ? Math.min(1, s.speedKmh / 140) * 30 : 0;
        const spinSpray = s.wheelSlipRatio > 0.08 ? s.wheelSlipRatio * 64 : 0;
        emitRate = rollingSpray + spinSpray;
        emitKind = 'SPRAY';
      } else {
        const snowSpin =
          s.wheelSlipRatio > 0.06 || s.speedKmh > 10
            ? Math.min(1, s.wheelSlipRatio * 1.1 + s.speedKmh / 150) * 68
            : 0;
        emitRate = snowSpin;
        emitKind = 'SNOW';
      }

      spawnAccumRef.current += emitRate * dt;
      while (spawnAccumRef.current >= 1 && particles.length < 110) {
        spawnAccumRef.current -= 1;
        const smokePower = Math.max(0.2, s.tireSmokeAmount, s.wheelSlipRatio);
        particles.push({
          x: contactX + 3 + (Math.random() - 0.5) * 6,
          y: floorY - 2 - Math.random() * 3,
          vx: 32 + Math.random() * 68 + s.drivenWheelSpeedKmh * 1.05 + smokePower * 42,
          vy:
            emitKind === 'SMOKE'
              ? -(8 + Math.random() * 20 + smokePower * 15)
              : -(15 + Math.random() * 28),
          radius: emitKind === 'SMOKE' ? 3 + smokePower * 4 : 1.6 + Math.random() * 2,
          maxRadius:
            emitKind === 'SMOKE'
              ? 14 + Math.random() * 12 + smokePower * 10
              : 3.5 + Math.random() * 4.5,
          alpha:
            emitKind === 'SMOKE'
              ? Math.min(0.62, 0.22 + smokePower * 0.42)
              : emitKind === 'SNOW'
              ? 0.72
              : 0.56,
          life: 0,
          maxLife: emitKind === 'SMOKE' ? 0.7 + Math.random() * 0.6 : 0.3 + Math.random() * 0.26,
          kind: emitKind,
          seed: Math.random() * Math.PI * 2,
        });
      }
      if (spawnAccumRef.current > 4) spawnAccumRef.current = 4;

      // 5. Render Tire + Brake Disc + Rotating Alloy Rim
      ctx.save();
      ctx.translate(wheelCenterX, wheelCenterY);

      ctx.beginPath();
      ctx.arc(0, 0, wheelRadius, 0, Math.PI * 2);
      ctx.fillStyle = surface === 'SNOW' ? '#242934' : '#161920';
      ctx.fill();
      ctx.strokeStyle = '#2d3442';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      const numTreads = 14;
      ctx.strokeStyle = surface === 'SNOW' ? '#cbd5e1' : '#334155';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < numTreads; i++) {
        const a = wheelAngleRef.current + (i / numTreads) * Math.PI * 2;
        const r1 = wheelRadius - 3;
        const r2 = wheelRadius - 0.5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(0, 0, rotorRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#334155';
      ctx.fill();
      if (s.brakeGlowTemp > 0.06) {
        const glowAlpha = Math.min(0.92, s.brakeGlowTemp * 0.95);
        ctx.strokeStyle = `rgba(251, 113, 22, ${glowAlpha.toFixed(2)})`;
        ctx.lineWidth = 2.8;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(0, 0, rimRadius, 0, Math.PI * 2);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      const isSportCaliper =
        activeSpec.isV8 ||
        activeSpec.isTwinTurbo ||
        activeSpec.isVtec ||
        activeSpec.isRotary ||
        activeSpec.isItb ||
        activeSpec.isBoxer;
      ctx.save();
      ctx.rotate(-Math.PI * 0.78);
      ctx.fillStyle = s.absActive ? '#f59e0b' : isSportCaliper ? '#dc2626' : '#64748b';
      ctx.strokeStyle = s.absActive ? '#fde68a' : '#0f172a';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.roundRect(rotorRadius - 4.5, -4, 6, 8, 1.8);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      const numSpokes = activeSpec.isTwinTurbo || activeSpec.isV8 ? 6 : 5;
      ctx.save();
      ctx.rotate(wheelAngleRef.current);
      for (let i = 0; i < numSpokes; i++) {
        const ang = (i / numSpokes) * Math.PI * 2;
        ctx.save();
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(2.5, -1.4);
        ctx.lineTo(rimRadius - 1, -0.9);
        ctx.lineTo(rimRadius - 1, 0.9);
        ctx.lineTo(2.5, 1.4);
        ctx.closePath();
        ctx.fillStyle = '#cbd5e1';
        ctx.fill();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.restore();

      ctx.restore();

      // 6. Particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife || p.x - p.radius > width + 24) {
          particles.splice(i, 1);
          continue;
        }
        const t = p.life / p.maxLife;
        if (p.kind === 'SMOKE') {
          p.vx += (36 + roadSpeedPxPerSec * 0.2 - p.vx) * Math.min(1, 2.2 * dt);
          p.vy += (-10 + Math.sin(p.life * 4 + p.seed) * 9 - p.vy) * Math.min(1, 2.5 * dt);
        } else {
          p.vy += 80 * dt;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        if (p.y > floorY) {
          p.y = floorY;
          p.vy *= -0.25;
        }

        const r = p.radius + (p.maxRadius - p.radius) * Math.pow(t, 0.72);
        const fade = Math.min(1, t / 0.12) * Math.pow(Math.max(0, 1 - t), 1.25);
        const alpha = p.alpha * fade;
        if (alpha <= 0.006) continue;

        if (p.kind === 'SMOKE') {
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.drawImage(smokeSprite, p.x - r, p.y - r, r * 2, r * 2);
          ctx.restore();
        } else if (p.kind === 'SPRAY') {
          ctx.fillStyle = `rgba(186, 230, 253, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(241, 245, 249, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const stillMoving =
        s.speedKmh >= 0.2 ||
        s.drivenWheelSpeedKmh >= 0.2 ||
        s.absActive ||
        s.wheelSlipRatio >= 0.05 ||
        s.tireSmokeAmount >= 0.05 ||
        s.brakeGlowTemp >= 0.04 ||
        particles.length > 0 ||
        trails.length > 0;
      return stillMoving;
    };

    const tick = (now: number) => {
      if (now - lastDrawTime < 26) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      lastDrawTime = now;
      const dt = Math.min(0.055, Math.max(0.008, (now - lastTime) / 1000));
      lastTime = now;

      const keepGoing = drawFrame(now, dt);
      if (!keepGoing) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      applySize(entry.contentRect.width, entry.contentRect.height);
      if (!rafId) {
        drawFrame(performance.now(), 0.016);
      }
    });
    ro.observe(canvas);

    const wake = () => {
      if (!rafId) {
        lastTime = performance.now();
        lastDrawTime = 0;
        rafId = requestAnimationFrame(tick);
      }
    };
    wakeAnimRef.current = wake;
    wake();

    return () => {
      wakeAnimRef.current = null;
      ro.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    wakeAnimRef.current?.();
  }, [
    state.speedKmh,
    state.drivenWheelSpeedKmh,
    state.throttle,
    state.brake,
    state.absActive,
    state.wheelSlipRatio,
    state.tireSmokeAmount,
    state.brakeGlowTemp,
    state.transferCaseMode,
    engineVariant,
    roadSurface,
  ]);

  const spec = getEngineSpec(engineVariant);
  const slipPct = Math.round(state.wheelSlipRatio * 100);
  const wheelKmh = Math.round(state.drivenWheelSpeedKmh);
  const tireTemp = Math.round(state.tireTempC);
  const tCaseBadge = spec.hasTransferCase ? state.transferCaseMode : null;
  const lockBadge = spec.hasDiffLock && state.diffLocked ? 'LOCK' : null;
  const driveTag = [tCaseBadge, lockBadge].filter(Boolean).join('·');

  const badgeTone = state.absActive
    ? 'text-amber-200 border-amber-400/55 bg-amber-500/20'
    : state.espActive || state.tcsActive || state.diffLocked
    ? 'text-amber-200 border-amber-400/45 bg-amber-500/15'
    : slipPct >= 14
    ? 'text-orange-200 border-orange-400/45 bg-orange-500/15'
    : 'text-slate-300 border-white/[0.08] bg-black/35';

  return (
    <div className="w-full rounded-xl sm:rounded-2xl tex-console-panel border border-white/[0.08] overflow-hidden flex flex-col justify-between shrink-0">
      <div className="relative h-[36px] sm:h-[64px] bg-[#0a0d13] overflow-hidden">
        <canvas
          ref={canvasRef}
          className="w-full h-full block pointer-events-none"
          aria-label={`Tire preview: ${wheelKmh} km/h wheel speed, ${slipPct}% slip, ${roadSurface} surface`}
        />
      </div>

      <div className="px-1.5 sm:px-2.5 py-0.5 sm:py-1.5 bg-[#0e121a] border-t border-white/[0.07] flex items-center justify-between gap-1 font-mono-tabular min-h-[24px] sm:min-h-[36px]">
        <span className="text-[8.5px] sm:text-[10px] text-slate-400 truncate">
          <span className="sm:hidden">{tireTemp}°</span>
          <span className="hidden sm:inline">
            {tireTemp}°C · {roadSurface === 'DRY' ? 'Dry' : roadSurface === 'WET' ? 'Wet' : 'Snow'}
          </span>
        </span>
        <span
          className={`px-1 sm:px-1.5 py-0.5 rounded text-[8.5px] sm:text-[10px] font-semibold border whitespace-nowrap leading-none sm:leading-tight ${badgeTone}`}
        >
          <span className="sm:hidden">
            {state.absActive ? 'ABS' : `${wheelKmh}·${slipPct}%`}
          </span>
          <span className="hidden sm:inline">
            {state.absActive
              ? 'ABS PULSING'
              : `${driveTag ? `${driveTag} · ` : ''}${wheelKmh} km/h · ${slipPct}%`}
          </span>
        </span>
      </div>
    </div>
  );
};
