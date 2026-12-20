import React, { useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { EngineVariant, RoadSurface, SimulatorState } from '../types/simulator';
import { instantPointerButton } from '../utils/pointerControls';

interface WindowPreviewWidgetProps {
  state: SimulatorState;
  engineVariant: EngineVariant;
  ambientTempC: number;
  roadSurface: RoadSurface;
  windowTarget: number; // 0..1 from settings.windowCrack
  onSetWindowTarget: (val: number) => void;
  onStepWindow: (delta: number) => void;
}

interface ExteriorParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  alpha: number;
}

export const WindowPreviewWidget: React.FC<WindowPreviewWidgetProps> = ({
  state,
  engineVariant,
  ambientTempC,
  roadSurface,
  windowTarget,
  onSetWindowTarget,
  onStepWindow,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<ExteriorParticle[]>([]);
  const draggingRef = useRef<number | null>(null);

  const latestRef = useRef({
    state,
    engineVariant,
    ambientTempC,
    roadSurface,
    windowTarget,
  });
  latestRef.current = {
    state,
    engineVariant,
    ambientTempC,
    roadSurface,
    windowTarget,
  };

  const wakeAnimRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = canvas.clientWidth || 260;
    let height = canvas.clientHeight || 62;
    let cachedSkyKey = '';
    let cachedSkyGrad: CanvasGradient | null = null;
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

    const getSkyGrad = (surf: RoadSurface, amb: number) => {
      const bucket = surf === 'SNOW' || amb <= 2 ? 'cold' : surf === 'WET' ? 'wet' : amb >= 28 ? 'hot' : 'mild';
      const key = `${bucket}_${height}`;
      if (cachedSkyGrad && cachedSkyKey === key) return cachedSkyGrad;
      const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
      if (bucket === 'cold') {
        skyGrad.addColorStop(0, '#0f172a');
        skyGrad.addColorStop(0.65, '#1e293b');
        skyGrad.addColorStop(1, '#334155');
      } else if (bucket === 'wet') {
        skyGrad.addColorStop(0, '#0b111b');
        skyGrad.addColorStop(0.65, '#131d2d');
        skyGrad.addColorStop(1, '#1c2638');
      } else if (bucket === 'hot') {
        skyGrad.addColorStop(0, '#101827');
        skyGrad.addColorStop(0.6, '#1f2634');
        skyGrad.addColorStop(1, '#2b251c');
      } else {
        skyGrad.addColorStop(0, '#0a111e');
        skyGrad.addColorStop(0.68, '#131e30');
        skyGrad.addColorStop(1, '#192230');
      }
      cachedSkyKey = key;
      cachedSkyGrad = skyGrad;
      return skyGrad;
    };

    const drawFrame = (now: number, dt: number) => {
      const {
        state: s,
        engineVariant: variant,
        ambientTempC: amb,
        roadSurface: surf,
        windowTarget: wTarget,
      } = latestRef.current;

      const winOpen = Math.max(0, Math.min(1, s.windowPosition ?? wTarget));
      const isPremioTrim =
        variant === '1ZZ-FE' ||
        variant === '1ZZ-FE-4WD' ||
        variant === '1NZ-FE' ||
        variant === '1AZ-FSE';

      ctx.clearRect(0, 0, width, height);

      // 1. Cached Exterior Atmosphere Sky Backdrop
      ctx.fillStyle = getSkyGrad(surf, amb);
      ctx.fillRect(0, 0, width, height);

      // Window Aperture Geometry (side profile of front door window)
      const isNarrow = width < 175;
      const topY = isNarrow ? 3 : 5;
      const sillY = height - (isNarrow ? 6 : 9);
      const frameH = sillY - topY;
      const leftBottomX = isNarrow ? 6 : 20;
      const leftTopX = isNarrow ? 18 : 48; // Sloped A-pillar rake
      const rightX = width - (isNarrow ? 10 : 20); // Vertical B-pillar

      const defineAperturePath = () => {
        ctx.beginPath();
        ctx.moveTo(leftBottomX, sillY);
        ctx.lineTo(leftTopX, topY);
        ctx.lineTo(rightX, topY);
        ctx.lineTo(rightX, sillY);
        ctx.closePath();
      };

      // 2. Exterior Weather / Speed Streaks inside Aperture
      ctx.save();
      defineAperturePath();
      ctx.clip();

      if (s.speedKmh > 4) {
        const postSpacing = 68;
        const shift = (now * 0.001 * Math.max(20, s.speedKmh * 2.2)) % postSpacing;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.10)';
        ctx.lineWidth = 2;
        for (let px = width + postSpacing - shift; px > -20; px -= postSpacing) {
          ctx.beginPath();
          ctx.moveTo(px, topY + 6);
          ctx.lineTo(px, sillY);
          ctx.stroke();
        }
      }

      const parts = particlesRef.current;
      if (surf === 'WET' || surf === 'SNOW') {
        if (parts.length < (surf === 'WET' ? 20 : 16)) {
          parts.push({
            x: leftBottomX + Math.random() * (rightX - leftBottomX),
            y: topY + Math.random() * frameH,
            vx: (surf === 'WET' ? -40 : -15) - s.speedKmh * 1.1,
            vy: surf === 'WET' ? 95 : 24,
            len: surf === 'WET' ? 7 : 2,
            alpha: 0.28 + Math.random() * 0.35,
          });
        }
        for (let i = parts.length - 1; i >= 0; i--) {
          const p = parts[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.y > sillY + 4 || p.x < leftBottomX - 10) {
            p.x = leftTopX + Math.random() * (rightX - leftBottomX + 20);
            p.y = topY - 2;
          }
          if (surf === 'WET') {
            ctx.strokeStyle = `rgba(125, 211, 252, ${p.alpha.toFixed(2)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x + p.vx * 0.04, p.y + p.len);
            ctx.stroke();
          } else {
            ctx.fillStyle = `rgba(241, 245, 249, ${p.alpha.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 1.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (parts.length > 0) {
        parts.length = 0;
      }

      // Open gap airflow streaks pouring into cabin
      if (winOpen > 0.05) {
        const gapBottom = topY + winOpen * (frameH - 2);
        const speedNorm = Math.min(1, s.speedKmh / 110);
        const flowAlpha = (0.14 + speedNorm * 0.42) * Math.min(1, winOpen * 1.4);
        const lanes = Math.max(1, Math.min(3, Math.floor(winOpen * 3.2)));
        for (let l = 0; l < lanes; l++) {
          const ly = topY + 4 + ((gapBottom - topY - 6) * (l + 0.5)) / lanes;
          const dashShift = (now * (0.04 + speedNorm * 0.24) + l * 28) % 90;
          ctx.strokeStyle = `rgba(125, 211, 252, ${flowAlpha.toFixed(2)})`;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          for (let sx = rightX - dashShift; sx > leftTopX - 15; sx -= 42) {
            ctx.moveTo(sx, ly);
            ctx.lineTo(sx - (12 + speedNorm * 14), ly + (l - 0.5) * 1.4);
          }
          ctx.stroke();
        }
      }

      // 3. Sliding Tempered Window Glass Pane
      const glassTopY = topY + winOpen * (frameH - 2);
      if (glassTopY < sillY) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, glassTopY, width, sillY - glassTopY + 1);
        ctx.clip();

        const glassGrad = ctx.createLinearGradient(0, glassTopY, 0, sillY);
        glassGrad.addColorStop(0, 'rgba(94, 178, 168, 0.30)');
        glassGrad.addColorStop(0.5, 'rgba(56, 130, 148, 0.20)');
        glassGrad.addColorStop(1, 'rgba(30, 64, 82, 0.34)');
        ctx.fillStyle = glassGrad;
        ctx.fillRect(0, glassTopY, width, sillY - glassTopY + 2);

        if (s.windshieldFogLevel > 0.08) {
          ctx.fillStyle = `rgba(203, 213, 225, ${(s.windshieldFogLevel * 0.26).toFixed(2)})`;
          ctx.fillRect(0, glassTopY, width, sillY - glassTopY + 2);
        }

        // Diagonal specular reflection glint streaks on glass
        const glassSpan = Math.max(24, rightX - leftTopX);
        ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
        ctx.beginPath();
        ctx.moveTo(leftTopX + glassSpan * 0.14, topY);
        ctx.lineTo(leftTopX + glassSpan * 0.28, topY);
        ctx.lineTo(leftTopX + glassSpan * 0.1, sillY);
        ctx.lineTo(leftTopX - glassSpan * 0.04, sillY);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.beginPath();
        ctx.moveTo(leftTopX + glassSpan * 0.34, topY);
        ctx.lineTo(leftTopX + glassSpan * 0.4, topY);
        ctx.lineTo(leftTopX + glassSpan * 0.22, sillY);
        ctx.lineTo(leftTopX + glassSpan * 0.16, sillY);
        ctx.closePath();
        ctx.fill();

        // Polished beveled top edge of window glass
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(leftBottomX, glassTopY + 0.8);
        ctx.lineTo(rightX, glassTopY + 0.8);
        ctx.stroke();

        ctx.restore();
      }
      ctx.restore();

      // 4. Door Frame Shell, Weatherstrip Channel & B-Pillar Ruler Gauge
      ctx.fillStyle = '#0c0f15';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(width, 0);
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.moveTo(leftBottomX, sillY);
      ctx.lineTo(rightX, sillY);
      ctx.lineTo(rightX, topY);
      ctx.lineTo(leftTopX, topY);
      ctx.closePath();
      ctx.fill('evenodd');

      defineAperturePath();
      ctx.strokeStyle = '#272c36';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Outer sill beltline trim
      ctx.fillStyle = isPremioTrim ? '#6b3a1e' : '#334155';
      ctx.fillRect(leftBottomX - 6, sillY + 1, rightX - leftBottomX + 16, 6);
      ctx.fillStyle = isPremioTrim ? 'rgba(226, 232, 240, 0.5)' : 'rgba(148, 163, 184, 0.35)';
      ctx.fillRect(leftBottomX - 6, sillY, rightX - leftBottomX + 16, 1.4);

      // Wing Mirror silhouette
      ctx.fillStyle = '#181c24';
      ctx.beginPath();
      ctx.roundRect(isNarrow ? 2 : 10, sillY - (isNarrow ? 5 : 7), isNarrow ? 7 : 12, isNarrow ? 6 : 8.5, 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Vertical Travel Gauge Ticks along B-Pillar
      const gaugeX = rightX + (isNarrow ? 3 : 5);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
      ctx.lineWidth = 1;
      [0, 0.25, 0.5, 0.75, 1].forEach((mark) => {
        const my = topY + mark * frameH;
        ctx.beginPath();
        ctx.moveTo(gaugeX, my);
        ctx.lineTo(gaugeX + (mark === 0 || mark === 0.5 || mark === 1 ? 5 : 3), my);
        ctx.stroke();
      });

      const markerY = topY + winOpen * frameH;
      ctx.fillStyle = winOpen <= 0.02 ? '#64748b' : '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(gaugeX - 2, markerY);
      ctx.lineTo(gaugeX + 5, markerY - 2.5);
      ctx.lineTo(gaugeX + 5, markerY + 2.5);
      ctx.closePath();
      ctx.fill();

      const needsLoop =
        Math.abs((s.windowPosition ?? wTarget) - wTarget) > 0.012 ||
        s.speedKmh > 1.2 ||
        surf === 'WET' ||
        surf === 'SNOW' ||
        winOpen > 0.05;
      return needsLoop;
    };

    const tick = (now: number) => {
      if (now - lastDrawTime < 28) {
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
    state.windowPosition,
    state.windshieldFogLevel,
    state.speedKmh,
    windowTarget,
    roadSurface,
    ambientTempC,
    engineVariant,
  ]);

  const updateFromPointerY = (clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const isNarrow = rect.width < 175;
    const topY = isNarrow ? 3 : 5;
    const sillY = rect.height - (isNarrow ? 6 : 9);
    const rel = (clientY - rect.top - topY) / Math.max(16, sillY - topY);
    const clamped = Math.round(Math.max(0, Math.min(1, rel)) * 100) / 100;
    onSetWindowTarget(clamped);
  };

  const openPct = Math.round((state.windowPosition ?? windowTarget) * 100);
  const targetPct = Math.round(windowTarget * 100);
  const isMoving = Math.abs((state.windowPosition ?? windowTarget) - windowTarget) > 0.015;

  return (
    <div className="w-full rounded-xl sm:rounded-2xl tex-console-panel border border-white/[0.08] overflow-hidden flex flex-col justify-between shrink-0">
      <div className="relative h-[36px] sm:h-[64px] bg-[#0a0d13] overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            draggingRef.current = e.pointerId;
            updateFromPointerY(e.clientY);
          }}
          onPointerMove={(e) => {
            if (draggingRef.current === e.pointerId) {
              updateFromPointerY(e.clientY);
            }
          }}
          onPointerUp={(e) => {
            if (draggingRef.current === e.pointerId) {
              draggingRef.current = null;
              try {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
              } catch {
                // Ignore
              }
            }
          }}
          onPointerCancel={() => {
            draggingRef.current = null;
          }}
          onLostPointerCapture={() => {
            draggingRef.current = null;
          }}
          className="w-full h-full block touch-none select-none cursor-ns-resize"
          aria-label={`Driver door window preview, ${openPct} percent open. Drag vertically to open or close.`}
        />
      </div>

      {/* Dedicated Non-Overlapping Power Window Control Strip */}
      <div className="px-1.5 sm:px-2.5 py-0.5 sm:py-1.5 bg-[#0e121a] border-t border-white/[0.07] flex items-center justify-between gap-1 sm:gap-2 min-h-[24px] sm:min-h-[36px]">
        <button
          type="button"
          {...instantPointerButton(() => onSetWindowTarget(targetPct > 5 ? 0 : 1))}
          className="flex items-center gap-1 min-w-0 font-mono-tabular cursor-pointer sm:cursor-default text-left"
          title={targetPct > 5 ? 'Tap to close window' : 'Tap to open window'}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              openPct > 2
                ? isMoving
                  ? 'bg-amber-400 animate-pulse'
                  : 'bg-sky-400'
                : 'bg-slate-500'
            }`}
          />
          <span className="text-[8.5px] sm:text-[10.5px] font-semibold text-sky-200 whitespace-nowrap">
            <span className="sm:hidden">W {openPct}%</span>
            <span className="hidden sm:inline">Window {openPct}%</span>
          </span>
          <span className="hidden lg:inline text-[10px] text-slate-400 truncate">
            · Drag glass
          </span>
        </button>

        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          <button
            type="button"
            {...instantPointerButton(() => onStepWindow(-0.25), { disabled: targetPct <= 0 })}
            disabled={targetPct <= 0}
            className="min-h-[20px] sm:min-h-[26px] px-1 sm:px-2 rounded tex-abs-switch hover:bg-white/10 disabled:opacity-35 border border-white/15 text-slate-200 flex items-center cursor-pointer disabled:cursor-default"
            title="Roll Window Up (-25%)"
            aria-label="Roll window up"
          >
            <ChevronUp className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </button>
          <button
            type="button"
            {...instantPointerButton(() => onStepWindow(0.25), { disabled: targetPct >= 100 })}
            disabled={targetPct >= 100}
            className="min-h-[20px] sm:min-h-[26px] px-1 sm:px-2 rounded tex-abs-switch hover:bg-white/10 disabled:opacity-35 border border-white/15 text-slate-200 flex items-center cursor-pointer disabled:cursor-default"
            title="Roll Window Down (+25%)"
            aria-label="Roll window down"
          >
            <ChevronDown className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </button>
          <button
            type="button"
            {...instantPointerButton(() => onSetWindowTarget(targetPct > 5 ? 0 : 1))}
            className={`hidden sm:inline-flex min-h-[26px] px-2.5 rounded-md border text-[10px] font-mono-tabular font-semibold items-center cursor-pointer whitespace-nowrap ${
              targetPct > 5
                ? 'bg-sky-500/25 border-sky-400/55 text-sky-100 hover:bg-sky-500/35'
                : 'tex-abs-switch border-white/15 text-slate-200 hover:text-white'
            }`}
            title={targetPct > 5 ? 'Auto-Close Window (0%)' : 'Auto-Open Window (100%)'}
          >
            {targetPct > 5 ? 'Close' : 'Open'}
          </button>
        </div>
      </div>
    </div>
  );
};
