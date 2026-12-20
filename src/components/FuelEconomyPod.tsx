import React, { useMemo, useRef } from 'react';
import { SimulatorState, SpeedUnit } from '../types/simulator';
import { arcPath, polar, renderNeedleMotionTrails, ringBandPath } from './clusters/ClusterPrimitives';
import { instantPointerButton } from '../utils/pointerControls';

interface FuelEconomyPodProps {
  state: SimulatorState;
  speedUnit?: SpeedUnit;
  bloomIntensity?: number;
  motionBlurIntensity?: number;
  onResetFuelAvg?: () => void;
  compact?: boolean;
}

const KML_TO_MPG = 2.3521458;
const DIAL_START_DEG = 135;
const DIAL_SWEEP_DEG = 270;
const REST_DEG = 128;

export const FuelEconomyPod: React.FC<FuelEconomyPodProps> = ({
  state,
  speedUnit = 'KMH',
  bloomIntensity = 1.25,
  motionBlurIntensity = 1.3,
  onResetFuelAvg,
  compact = false,
}) => {
  const isMph = speedUnit === 'MPH';
  const maxDial = isMph ? 70 : 30;
  const unitLabel = isMph ? 'MPG' : 'km/L';

  const safeBloom = Math.max(0, Math.min(2.5, bloomIntensity));
  const safeMotionBlur = Math.max(0, Math.min(2.5, motionBlurIntensity));
  const blurScale = safeMotionBlur <= 0.02 ? 0 : safeMotionBlur;
  const bloomActive = safeBloom > 0.02;

  const isPowered = state.ignition === 'ON' || state.ignition === 'START';
  const isCranking = state.isCranking;
  const dashLightsOn =
    state.headlightMode === 'PARK' ||
    state.headlightMode === 'LOW' ||
    (state.headlightMode === 'AUTO' && isPowered);

  const lowVoltageRatio = Math.max(0.26, Math.min(1, (state.batteryVoltage - 7.8) / 3.8));
  const voltageSagDim =
    isCranking || state.batteryVoltage < 11.6 ? Math.max(0.3, lowVoltageRatio) : 1;

  const dialOpacity = isCranking
    ? 0.08 * Math.max(0.5, lowVoltageRatio)
    : isPowered
    ? Math.max(0.12, state.optitronBrightness * voltageSagDim)
    : dashLightsOn
    ? 0.56 * voltageSagDim
    : Math.max(0.05, state.optitronBrightness * voltageSagDim);

  const needleOpacity = isCranking
    ? Math.max(0.88, 0.94 * lowVoltageRatio)
    : isPowered
    ? Math.max(0.28, Math.min(1, state.optitronBrightness * 1.45) * voltageSagDim)
    : dashLightsOn
    ? 0.62 * voltageSagDim
    : Math.max(0.14, Math.min(1, state.optitronBrightness * 1.45) * voltageSagDim);

  // Purple Fuel Average LCD lighting: keeps light-purple glow warmly backlit when ignition or park lights are on,
  // and settles subtly dark-violet (still faintly readable) when key is OFF
  const purpleGlowLevel = isCranking
    ? 0.35 * lowVoltageRatio
    : isPowered
    ? Math.max(0.25, Math.min(1, state.optitronBrightness * 1.15) * voltageSagDim)
    : dashLightsOn
    ? 0.72 * voltageSagDim
    : 0.16;

  // Smooth 60Hz physical needle inertia & rotational velocity tracking
  const now = performance.now();
  const targetVal = isPowered
    ? Math.max(0, state.instantFuelKmL * (isMph ? KML_TO_MPG : 1))
    : 0;

  const needleRef = useRef<{
    lastTime: number;
    powerFrac: number;
    val: number;
    degPerSec: number;
  } | null>(null);

  if (!needleRef.current) {
    needleRef.current = {
      lastTime: now,
      powerFrac: isPowered ? 1 : 0,
      val: targetVal,
      degPerSec: 0,
    };
  }

  const nr = needleRef.current;
  const dt = Math.min(0.05, Math.max(0.0005, (now - nr.lastTime) / 1000));
  nr.lastTime = now;

  const prevAngle =
    REST_DEG + (DIAL_START_DEG - REST_DEG) * nr.powerFrac + (Math.min(maxDial * 1.07, nr.val) / maxDial) * DIAL_SWEEP_DEG;

  const targetPower = isPowered ? 1 : 0;
  nr.powerFrac += (targetPower - nr.powerFrac) * (1 - Math.exp(-(isPowered ? 5.2 : 6.4) * dt));
  if (Math.abs(targetPower - nr.powerFrac) < 0.001) nr.powerFrac = targetPower;

  const clampedTarget = Math.min(maxDial * 1.07, targetVal) * nr.powerFrac;
  nr.val += (clampedTarget - nr.val) * (1 - Math.exp(-(isPowered ? 13 : 9) * dt));

  const needleAngle =
    REST_DEG + (DIAL_START_DEG - REST_DEG) * nr.powerFrac + (Math.min(maxDial * 1.07, nr.val) / maxDial) * DIAL_SWEEP_DEG;

  const instVelDegPerSec = (needleAngle - prevAngle) / dt;
  nr.degPerSec += (instVelDegPerSec - nr.degPerSec) * (1 - Math.exp(-18 * dt));
  const scaledVelDeg = nr.degPerSec * blurScale;

  const displayInstantVal = isPowered ? Math.max(0, state.instantFuelKmL * (isMph ? KML_TO_MPG : 1)) : 0;
  const displayAvgVal = Math.max(0, state.fuelAvgKmL * (isMph ? KML_TO_MPG : 1));
  const dfcoActive =
    state.isRunning &&
    state.speedKmh > 5 &&
    state.throttle < 0.03 &&
    state.actualGear !== 0 &&
    state.instantFuelKmL > 26;

  // Dial ticks and labels cached cleanly per unit mode
  const dialMarkings = useMemo(() => {
    const cx = 100;
    const cy = 94;
    const rOuter = 74;
    const step = isMph ? 2.5 : 1;
    const majorEvery = isMph ? 4 : 5; // Every 10 MPG or every 5 km/L
    const count = Math.round(maxDial / step);
    const ticks: React.ReactNode[] = [];
    const labels: React.ReactNode[] = [];

    for (let i = 0; i <= count; i++) {
      const val = i * step;
      const frac = val / maxDial;
      const angle = DIAL_START_DEG + frac * DIAL_SWEEP_DEG;
      const isMajor = i % majorEvery === 0;
      const rInner = isMajor ? rOuter - 11 : rOuter - 5.5;
      const p1 = polar(cx, cy, rOuter, angle);
      const p2 = polar(cx, cy, rInner, angle);

      const strokeColor =
        frac <= 0.2
          ? '#f87171'
          : frac >= 0.6
          ? '#6ee7b7'
          : '#e2e8f0';

      ticks.push(
        <line
          key={`ek-t-${i}`}
          x1={p1.x}
          y1={p1.y}
          x2={p2.x}
          y2={p2.y}
          stroke={strokeColor}
          strokeWidth={isMajor ? 2 : 0.95}
          strokeOpacity={isMajor ? 0.95 : 0.65}
        />
      );

      if (isMajor) {
        const pn = polar(cx, cy, 48.5, angle);
        labels.push(
          <text
            key={`ek-n-${i}`}
            x={pn.x}
            y={pn.y + 4.2}
            fill={frac >= 0.6 ? '#a7f3d0' : '#f8fafc'}
            fontSize="12.5"
            fontWeight="700"
            fontFamily="Outfit, sans-serif"
            textAnchor="middle"
          >
            {Math.round(val)}
          </text>
        );
      }
    }
    return { ticks, labels };
  }, [isMph, maxDial]);

  const purpleShadowGlow =
    purpleGlowLevel > 0.2
      ? `0 0 ${Math.round(16 + safeBloom * 8)}px rgba(216, 180, 254, ${(0.34 * purpleGlowLevel).toFixed(2)}), inset 0 0 16px rgba(216, 180, 254, ${(0.26 * purpleGlowLevel).toFixed(2)})`
      : 'inset 0 2px 6px rgba(0, 0, 0, 0.75)';

  return (
    <div
      className={`w-full h-full flex flex-col justify-between select-none ${
        compact
          ? 'rounded-lg bg-[#090d14] p-0.5 border border-white/[0.12]'
          : 'rounded-t-[14px] sm:rounded-t-[18px] rounded-b-lg sm:rounded-b-xl tex-dash-vinyl p-0.5 sm:p-1 border border-white/[0.08]'
      }`}
    >
      {/* TOP: INSTANT FUEL CONSUMPTION ANALOG NEEDLE GAUGE */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center rounded-t-[12px] sm:rounded-t-[15px] rounded-b-md bg-[#040609] ring-1 ring-white/[0.09] border border-[#232934] overflow-hidden shadow-[inset_0_8px_22px_rgba(0,0,0,0.95)]">
        <svg
          viewBox="0 0 200 176"
          className={`w-full h-full block ${compact ? 'max-h-[88px]' : 'max-h-[104px] sm:max-h-[120px] md:max-h-[132px]'}`}
          role="img"
          aria-label={`Instant fuel consumption ${displayInstantVal.toFixed(1)} ${unitLabel}`}
        >
          <defs>
            <radialGradient id="econDialGlow" cx="50%" cy="50%" r="54%">
              <stop
                offset="0%"
                stopColor="#1b324e"
                stopOpacity={Math.min(0.8, 0.26 + safeBloom * 0.22).toFixed(2)}
              />
              <stop
                offset="68%"
                stopColor="#091322"
                stopOpacity={Math.min(0.5, 0.12 + safeBloom * 0.12).toFixed(2)}
              />
              <stop offset="100%" stopColor="#040609" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="econGlassReflection" x1="0" y1="0" x2="0.2" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.065" />
              <stop offset="35%" stopColor="#ffffff" stopOpacity="0.014" />
              <stop offset="40%" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
            <filter id="econNeedleMotionBlur" x="-130%" y="-130%" width="360%" height="360%">
              <feGaussianBlur
                stdDeviation={blurScale <= 0 ? 0 : (1.0 + blurScale * 1.9).toFixed(2)}
              />
            </filter>
            <filter id="econRedNeedleGlow" x="-110%" y="-110%" width="320%" height="320%">
              {bloomActive ? (
                <>
                  <feGaussianBlur
                    stdDeviation={(1.0 + safeBloom * 1.3).toFixed(2)}
                    in="SourceGraphic"
                    result="b1"
                  />
                  <feGaussianBlur
                    stdDeviation={(2.3 + safeBloom * 4.4).toFixed(2)}
                    in="SourceGraphic"
                    result="b2"
                  />
                  <feMerge>
                    {safeBloom > 1.2 && <feMergeNode in="b2" />}
                    <feMergeNode in="b2" />
                    <feMergeNode in="b1" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </>
              ) : (
                <feMerge>
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              )}
            </filter>
          </defs>

          {/* Outer dial machined bezel ring */}
          <circle
            cx="100"
            cy="94"
            r="81"
            fill="#06090f"
            stroke="#1f2937"
            strokeWidth="1.5"
          />

          <g style={{ opacity: dialOpacity }}>
            <circle
              cx="100"
              cy="94"
              r={78 + safeBloom * 4}
              fill="url(#econDialGlow)"
              style={{ opacity: Math.min(1, 0.55 + safeBloom * 0.35) }}
            />

            {/* Economy zone outer ring bands: Heavy Burn / Normal / Eco Cruise */}
            <path
              d={ringBandPath(100, 94, 71, 75.5, 135, 189)}
              fill="#ef4444"
              fillOpacity="0.45"
            />
            <path
              d={ringBandPath(100, 94, 71, 75.5, 189, 297)}
              fill="#4b89ad"
              fillOpacity="0.52"
            />
            <path
              d={ringBandPath(100, 94, 71, 75.5, 297, 405)}
              fill="#10b981"
              fillOpacity="0.55"
            />
            <path
              d={arcPath(100, 94, 75.5, 135, 405)}
              fill="none"
              stroke="#93c5fd"
              strokeWidth="0.9"
              strokeOpacity="0.45"
            />

            {dialMarkings.ticks}
            {dialMarkings.labels}

            {/* Dial caption & live numeric economy */}
            <text
              x="100"
              y="66"
              fill="#94a3b8"
              fontSize="8.2"
              fontWeight="700"
              fontFamily="Outfit, sans-serif"
              letterSpacing="1.5"
              textAnchor="middle"
            >
              INSTANT
            </text>
            <text
              x="100"
              y="134"
              fill={dfcoActive ? '#6ee7b7' : '#e2e8f0'}
              fontSize="14.5"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
              textAnchor="middle"
            >
              {isPowered ? (displayInstantVal >= 30 && !isMph ? '30+' : displayInstantVal.toFixed(1)) : '--.-'}
            </text>
            <text
              x="100"
              y="147"
              fill="#94a3b8"
              fontSize="8.4"
              fontWeight="600"
              fontFamily="Outfit, sans-serif"
              letterSpacing="0.8"
              textAnchor="middle"
            >
              {unitLabel}
              {state.isRunning ? ` · ${state.fuelFlowLPerHr.toFixed(1)} L/h` : ''}
            </text>
          </g>

          {/* Physical Needle + Motion Blur Trails */}
          <g style={{ opacity: needleOpacity }}>
            {renderNeedleMotionTrails(
              100,
              94,
              needleAngle,
              9,
              67,
              scaledVelDeg,
              '#ef4444',
              2.2,
              0.75,
              'econNeedleMotionBlur'
            )}
            <g transform={`rotate(${needleAngle} 100 94)`}>
              <polygon
                points="85,91.8 167,93.2 167,94.8 85,96.2"
                fill="#ff3b3b"
                filter={isPowered && bloomActive ? 'url(#econRedNeedleGlow)' : undefined}
              />
              {isPowered && bloomActive && (
                <line
                  x1="106"
                  y1="94"
                  x2="165"
                  y2="94"
                  stroke="#fecaca"
                  strokeWidth="0.95"
                  strokeOpacity={Math.min(0.9, safeBloom * 0.48).toFixed(2)}
                />
              )}
              <circle
                cx="100"
                cy="94"
                r="10.5"
                fill="#141820"
                stroke="#334155"
                strokeWidth="1.4"
              />
              <circle cx="100" cy="94" r="3.8" fill="#090c10" />
            </g>
          </g>

          <rect
            x="0"
            y="0"
            width="200"
            height="176"
            fill="url(#econGlassReflection)"
            pointerEvents="none"
          />
        </svg>
      </div>

      {/* BOTTOM RIGHT BELOW INSTANT GAUGE: FUEL AVERAGE METER LIT IN LIGHT PURPLE LIGHT */}
      <button
        type="button"
        {...instantPointerButton(() => onResetFuelAvg?.())}
        title="Fuel Average Meter (Tap to reset average)"
        aria-label={`Fuel average ${displayAvgVal.toFixed(1)} ${unitLabel}. Tap to reset`}
        className={`relative w-full text-left overflow-hidden transition-transform active:scale-[0.985] cursor-pointer shrink-0 ${
          compact
            ? 'mt-0.5 rounded px-1.5 py-0.5'
            : 'mt-0.5 sm:mt-1 rounded-md sm:rounded-lg px-1.5 py-1 sm:px-2 sm:py-1'
        }`}
        style={{
          backgroundColor: '#190f30',
          backgroundImage: `radial-gradient(ellipse at 50% 42%, rgba(233, 213, 255, ${(
            0.34 * purpleGlowLevel
          ).toFixed(3)}), rgba(192, 132, 252, ${(0.2 * purpleGlowLevel).toFixed(
            3
          )}) 58%, rgba(30, 17, 58, 0.95) 100%)`,
          border: `1px solid rgba(233, 213, 255, ${(0.2 + 0.48 * purpleGlowLevel).toFixed(2)})`,
          boxShadow: purpleShadowGlow,
        }}
      >
        {/* Soft upper glass sheen across purple LCD */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1/2"
          style={{
            background:
              'linear-gradient(180deg, rgba(250, 245, 255, 0.11) 0%, rgba(250, 245, 255, 0) 100%)',
          }}
        />

        <div className="relative flex items-center justify-between gap-1 leading-none">
          <span
            className="text-[7px] sm:text-[8px] font-semibold uppercase tracking-[0.12em]"
            style={{
              color: `rgba(233, 213, 255, ${(0.48 + 0.5 * purpleGlowLevel).toFixed(2)})`,
            }}
          >
            FUEL AVG
          </span>
          <span
            className="font-mono-tabular text-[7px] sm:text-[7.5px] font-medium uppercase tracking-wider"
            style={{
              color: dfcoActive
                ? `rgba(196, 244, 224, ${(0.5 + 0.45 * purpleGlowLevel).toFixed(2)})`
                : `rgba(221, 214, 254, ${(0.4 + 0.48 * purpleGlowLevel).toFixed(2)})`,
            }}
          >
            {dfcoActive ? 'DFCO' : isPowered ? 'RESET' : 'STANDBY'}
          </span>
        </div>

        <div className="relative mt-0.5 flex items-baseline justify-between gap-1 font-mono-tabular">
          <span
            className={`${
              compact ? 'text-[13px]' : 'text-[14px] sm:text-[17px]'
            } font-bold leading-none tracking-tight`}
            style={{
              color: `rgba(250, 245, 255, ${(0.45 + 0.55 * purpleGlowLevel).toFixed(2)})`,
              textShadow:
                purpleGlowLevel > 0.2
                  ? `0 0 ${Math.round(10 + safeBloom * 6)}px rgba(216, 180, 254, ${(
                      0.88 * purpleGlowLevel
                    ).toFixed(2)}), 0 0 22px rgba(192, 132, 252, ${(
                      0.52 * purpleGlowLevel
                    ).toFixed(2)})`
                  : 'none',
            }}
          >
            {displayAvgVal.toFixed(1)}
          </span>
          <span
            className="text-[8px] sm:text-[9.5px] font-semibold leading-none"
            style={{
              color: `rgba(233, 213, 255, ${(0.45 + 0.52 * purpleGlowLevel).toFixed(2)})`,
              textShadow:
                purpleGlowLevel > 0.2
                  ? `0 0 9px rgba(216, 180, 254, ${(0.62 * purpleGlowLevel).toFixed(2)})`
                  : 'none',
            }}
          >
            {unitLabel}
          </span>
        </div>
      </button>
    </div>
  );
};
