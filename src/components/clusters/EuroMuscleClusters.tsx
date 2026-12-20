import React from 'react';
import {
  BrandClusterProps,
  ClusterOemTelltales,
  arcPath,
  getClusterCommonFlags,
  polar,
  renderArcNumbers,
  renderArcTicks,
  renderClusterNeedle,
  renderNeedleMotionTrails,
  ringBandPath,
} from './ClusterPrimitives';

/**
 * Closed flat-bottom chord circle path (for authentic BMW E46 M3 D-shaped metallic bezels).
 */
function chordCirclePath(cx: number, cy: number, r: number, bottomY: number): string {
  const dy = bottomY - cy;
  if (dy >= r) {
    return `M ${cx - r} ${cy} A ${r} ${r} 0 1 1 ${cx + r} ${cy} A ${r} ${r} 0 1 1 ${cx - r} ${cy} Z`;
  }
  const dx = Math.sqrt(Math.max(0, r * r - dy * dy));
  const xLeft = (cx - dx).toFixed(2);
  const xRight = (cx + dx).toFixed(2);
  const yB = bottomY.toFixed(2);
  return `M ${xLeft} ${yB} A ${r} ${r} 0 1 1 ${xRight} ${yB} Z`;
}

/**
 * Tapered Mercedes-AMG needle blade with red center spine.
 * When innerStartR > 0, renders without cap so only the outer blade shows past the circular MFD.
 */
function renderAmgNeedle(
  cx: number,
  cy: number,
  angle: number,
  outerR: number,
  innerStartR: number,
  showCap: boolean,
  glow: boolean,
  velDegPerSec = 0
) {
  return (
    <g>
      {renderNeedleMotionTrails(
        cx,
        cy,
        angle,
        Math.max(8, innerStartR),
        outerR,
        velDegPerSec,
        '#f8fafc',
        2.6,
        0.85
      )}
      <g transform={`rotate(${angle} ${cx} ${cy})`}>
        <polygon
          points={`${cx + innerStartR},${cy - 2.6} ${cx + outerR},${cy - 0.85} ${cx + outerR},${cy + 0.85} ${cx + innerStartR},${cy + 2.6}`}
          fill="#f8fafc"
          filter={glow ? 'url(#dashGlowWhite)' : undefined}
        />
        <line
          x1={cx + Math.max(innerStartR + 1, 8)}
          y1={cy}
          x2={cx + outerR - 1}
          y2={cy}
          stroke="#ef4444"
          strokeWidth="1.25"
          filter={glow ? 'url(#redNeedleGlow)' : undefined}
        />
        {showCap && (
          <>
            <circle cx={cx} cy={cy} r="10.5" fill="#181a20" stroke="#94a3b8" strokeWidth="1.2" />
            <circle cx={cx} cy={cy} r="4.5" fill="#090b0f" />
          </>
        )}
      </g>
    </g>
  );
}

export const EuroMuscleClusters: React.FC<BrandClusterProps> = (props) => {
  const {
    variant,
    state,
    speedUnit = 'KMH',
    ambientTempC = 18,
    isPowered,
    bulbCheck,
    dialOpacity,
    needleOpacity,
    gaugePowerFrac = isPowered ? 1 : 0,
    displayRpm = Math.max(0, state.rpm) * gaugePowerFrac,
    displaySpeedKmh = Math.max(0, state.speedKmh) * gaugePowerFrac,
    effectiveFuel,
    odoValueText,
    displayedBoostPsi,
    highTempOn,
    lowFuelOn,
    highBeamOn,
    leftTurnOn,
    rightTurnOn,
    seatbeltWarnOn,
    dashLightsOn: propDashLightsOn,
    onToggleOdoMode,
    stalkPressed = false,
    onStalkDown,
    onStalkUp,
    onStalkCancel,
    onToggleTurn,
  } = props;

  const { gearLabel, tempFrac, diffLockOn } = getClusterCommonFlags(props);
  const isClassicBacklit = variant === '2.0-TDI' || variant === 'S54-I6';
  const dashLightsOn =
    isClassicBacklit &&
    (propDashLightsOn ??
      (state.headlightMode === 'PARK' ||
        state.headlightMode === 'LOW' ||
        (state.headlightMode === 'AUTO' && isPowered)));
  const effDialOpacity = state.isCranking
    ? dialOpacity
    : dashLightsOn
    ? Math.max(0.74, dialOpacity)
    : dialOpacity;
  const effNeedleOpacity = state.isCranking
    ? needleOpacity
    : dashLightsOn
    ? Math.max(0.76, needleOpacity)
    : needleOpacity;
  const effMfdOpacity = state.isCranking ? (props.mfdOpacity ?? dialOpacity) : effDialOpacity;
  const mfdRelOpacity = state.isCranking
    ? Math.min(1, effMfdOpacity / Math.max(0.05, effDialOpacity))
    : 1;
  const isMph = speedUnit === 'MPH';
  const nm = props.needleMotion ?? { rpmPerSec: 0, speedKmhPerSec: 0, boostPsiPerSec: 0 };
  const speedInUnit = isMph ? Math.max(0, displaySpeedKmh) * 0.621371 : Math.max(0, displaySpeedKmh);
  const speedUnitPerSec = isMph ? nm.speedKmhPerSec * 0.621371 : nm.speedKmhPerSec;

  // ===========================================================================
  // 1. FORD MUSTANG (COYOTE 5.0 V8) — PHOTO-EXACT ALL-DIGITAL SWEEP BARS
  // ===========================================================================
  if (variant === 'COYOTE-V8') {
    const maxStangSpd = isMph ? 160 : 260;
    const mphFloat = Math.max(0, displaySpeedKmh) * 0.621371;
    const stangSpdRounded = Math.round(speedInUnit);
    const rpmFrac = Math.max(0, Math.min(1, displayRpm / 8000));
    const spdFrac = Math.max(0, Math.min(1, speedInUnit / maxStangSpd));
    const startDeg = 144;
    const sweepDeg = 252;
    const rpmAngle = startDeg + rpmFrac * sweepDeg;
    const spdAngle = startDeg + spdFrac * sweepDeg;
    const rpmVelDeg = (nm.rpmPerSec / 8000) * sweepDeg;
    const spdVelDeg = (speedUnitPerSec / maxStangSpd) * sweepDeg;

    const isWarningZone = displayRpm >= 6200;
    const isRedlineZone = displayRpm >= 7200;
    const barRgb = isRedlineZone ? '#f59e0b' : isWarningZone ? '#facc15' : '#2563eb';
    const edgeRgb = isRedlineZone ? '#fef08a' : isWarningZone ? '#fef9c3' : '#e0f2fe';
    const trailGradId = isWarningZone ? 'url(#stangYellowTrail)' : 'url(#stangBlueTrail)';

    const tempArcStart = 114 - Math.max(isPowered ? 0.04 : 0, tempFrac) * 48;
    const fuelArcStart = 114 - effectiveFuel * 48;

    const renderDigitalSweepBar = (
      cx: number,
      cy: number,
      angle: number,
      frac: number,
      color: string,
      edgeColor: string,
      trailFill: string,
      velDegPerSec = 0
    ) => {
      if (!isPowered && gaugePowerFrac <= 0.05) return null;
      const totalSpan = Math.min(44, Math.max(4, frac * sweepDeg));
      const trailStart = Math.max(startDeg, angle - totalSpan);
      const barHalfDeg = 3.6;
      const barStart = Math.max(startDeg, angle - barHalfDeg);
      const barEnd = Math.min(startDeg + sweepDeg, angle + barHalfDeg);
      const pIn = polar(cx, cy, 58, angle);
      const pOut = polar(cx, cy, 114, angle);

      return (
        <g style={{ opacity: Math.max(0.12, effMfdOpacity) }}>
          {angle > trailStart + 0.8 && (
            <path d={ringBandPath(cx, cy, 58, 114, trailStart, angle)} fill={trailFill} opacity="0.8" />
          )}
          {renderNeedleMotionTrails(cx, cy, angle, 58, 114, velDegPerSec, edgeColor, 3.2, 2.2)}
          <path
            d={ringBandPath(cx, cy, 58, 114, barStart, Math.max(barStart + 1.4, barEnd))}
            fill={color}
            fillOpacity="0.72"
            filter={isWarningZone ? 'url(#dashGlowAmber)' : 'url(#dashGlowBlue)'}
          />
          <line
            x1={pIn.x}
            y1={pIn.y}
            x2={pOut.x}
            y2={pOut.y}
            stroke={edgeColor}
            strokeWidth="3.4"
            strokeLinecap="butt"
            filter={isWarningZone ? 'url(#dashGlowAmber)' : 'url(#dashGlowBlue)'}
          />
        </g>
      );
    };

    return (
      <>
        <defs>
          <radialGradient id="stangDialFace" cx="50%" cy="50%" r="54%">
            <stop offset="0%" stopColor="#03050a" />
            <stop offset="72%" stopColor="#050914" />
            <stop offset="94%" stopColor="#0d1930" />
            <stop offset="100%" stopColor="#1e3a5f" />
          </radialGradient>
          <linearGradient id="stangBlueTrail" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1d4ed8" stopOpacity="0.18" />
            <stop offset="65%" stopColor="#2563eb" stopOpacity="0.52" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.82" />
          </linearGradient>
          <linearGradient id="stangYellowTrail" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#a16207" stopOpacity="0.18" />
            <stop offset="65%" stopColor="#eab308" stopOpacity="0.54" />
            <stop offset="100%" stopColor="#fef08a" stopOpacity="0.85" />
          </linearGradient>
          <linearGradient id="stangChromeTrim" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e2e8f0" />
            <stop offset="50%" stopColor="#64748b" />
            <stop offset="100%" stopColor="#94a3b8" />
          </linearGradient>
          <clipPath id="stangTachClip">
            <circle cx="206" cy="164" r="115" />
          </clipPath>
          <clipPath id="stangSpdClip">
            <circle cx="714" cy="164" r="115" />
          </clipPath>
        </defs>

        <rect x="0" y="0" width="920" height="330" fill="#06070b" />
        <path
          d="M 0 36 C 72 -4, 170 6, 265 26 C 350 42, 570 42, 655 26 C 750 6, 848 -4, 920 36"
          fill="none"
          stroke="url(#stangChromeTrim)"
          strokeWidth="3.5"
        />
        <path
          d="M 0 294 C 95 316, 175 304, 240 278 L 285 260 L 635 260 L 680 278 C 745 304, 825 316, 920 294"
          fill="none"
          stroke="url(#stangChromeTrim)"
          strokeWidth="2.8"
          opacity="0.8"
        />
        <path
          d="M 245 330 A 235 125 0 0 1 675 330"
          fill="#111318"
          stroke="#272b35"
          strokeWidth="10"
          opacity="0.72"
        />

        <g>
          <polygon
            points="336,54 347,47 347,51 356,51 356,57 347,57 347,61"
            fill="#4ade80"
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleTurn?.('LEFT');
            }}
            opacity={leftTurnOn ? 1 : isPowered ? 0.14 : 0.03}
          />
          <polygon
            points="584,54 573,47 573,51 564,51 564,57 573,57 573,61"
            fill="#4ade80"
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleTurn?.('RIGHT');
            }}
            opacity={rightTurnOn ? 1 : isPowered ? 0.14 : 0.03}
          />
          <g transform="translate(451, 47)" opacity={highBeamOn ? 1 : isPowered ? 0.1 : 0.03}>
            <path d="M10 3 C14 3 17 5 17 7.5 C17 10 14 12 10 12 Z" fill="#38bdf8" />
            <line x1="2" y1="4.5" x2="8" y2="4.5" stroke="#38bdf8" strokeWidth="1.4" />
            <line x1="2" y1="7.5" x2="8" y2="7.5" stroke="#38bdf8" strokeWidth="1.4" />
            <line x1="2" y1="10.5" x2="8" y2="10.5" stroke="#38bdf8" strokeWidth="1.4" />
          </g>
        </g>

        <g style={{ opacity: effDialOpacity }}>
          {/* SEAMLESS CENTER TFT DISPLAY (sheds brightness deeply during starter crank) */}
          <g opacity={mfdRelOpacity}>
            <rect x="330" y="68" width="260" height="190" fill="#05070e" />
            <text x="348" y="83" fill="#f1f5f9" fontSize="10.5" fontWeight="700" fontFamily="Outfit, sans-serif">
              {Math.round(ambientTempC)}°C
            </text>
            <text x="460" y="83" fill="#e2e8f0" fontSize="10" fontWeight="700" textAnchor="middle">
              96.3 FM
            </text>
            <text x="572" y="83" fill="#f1f5f9" fontSize="10.5" fontWeight="700" textAnchor="end">
              E
            </text>
            <line x1="336" y1="91" x2="584" y2="91" stroke="#334155" strokeWidth="0.9" />

            <text x="460" y="128" fill="#f8fafc" fontSize="12.5" fontWeight="700" textAnchor="middle">
              Trip 1
            </text>
            <line x1="392" y1="138" x2="528" y2="138" stroke="#334155" strokeWidth="0.85" />
            <text x="408" y="156" fill="#f8fafc" fontSize="12" fontWeight="700" fontFamily="JetBrains Mono, monospace">
              {state.fuelAvgKmL.toFixed(1)}
            </text>
            <text x="518" y="156" fill="#cbd5e1" fontSize="10.5" textAnchor="end">km/L</text>
            <text x="408" y="173" fill="#f8fafc" fontSize="12" fontWeight="700" fontFamily="JetBrains Mono, monospace">
              {state.tripAKm.toFixed(1)}
            </text>
            <text x="518" y="173" fill="#cbd5e1" fontSize="10.5" textAnchor="end">km</text>
            <text x="408" y="190" fill="#f8fafc" fontSize="12" fontWeight="700" fontFamily="JetBrains Mono, monospace">
              {Math.round(state.coolantTempC)}° / {Math.round(state.oilTempC)}°
            </text>
            <text x="518" y="190" fill="#cbd5e1" fontSize="10.5" textAnchor="end">C/OIL</text>
            <line x1="392" y1="199" x2="528" y2="199" stroke="#334155" strokeWidth="0.85" />
            <text x="460" y="214" fill="#cbd5e1" fontSize="9.5" textAnchor="middle">
              hold OK to reset
            </text>

            <line x1="336" y1="234" x2="584" y2="234" stroke="#334155" strokeWidth="0.9" />
            <text
              x="348"
              y="250"
              fill="#f1f5f9"
              fontSize="10.5"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
              className="cursor-pointer touch-none"
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                e.preventDefault();
                onToggleOdoMode();
              }}
            >
              {state.odometerKm.toFixed(1)} km
            </text>
            <g transform="translate(460, 251)" textAnchor="middle" fontSize="12" fontWeight="800" fontFamily="Outfit, sans-serif">
              {['P', 'R', 'N', 'D', 'S'].map((g, i) => {
                const active = state.gearSelector === g || (g === 'S' && state.manualLockGear !== null);
                return (
                  <text key={`stang-g-${g}`} x={(i - 2) * 14} y="0" fill={active ? '#ef4444' : '#94a3b8'}>
                    {g}
                  </text>
                );
              })}
            </g>
            <text x="572" y="250" fill="#f1f5f9" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="end">
              {Math.round(effectiveFuel * 520)} km to E
            </text>
          </g>

          {/* LEFT POD: TACHOMETER 0..8 */}
          <circle
            cx="206"
            cy="164"
            r="120"
            fill="url(#stangDialFace)"
            stroke="#cbd5e1"
            strokeWidth="1.8"
          />
          <circle cx="206" cy="164" r="115" fill="none" stroke="#64748b" strokeWidth="1" />

          <g clipPath="url(#stangTachClip)">
            {renderDigitalSweepBar(206, 164, rpmAngle, rpmFrac, barRgb, edgeRgb, trailGradId, rpmVelDeg)}
          </g>

          <path d={arcPath(206, 164, 110, 144 + (6.5 / 8) * 252, 396)} fill="none" stroke="#ef4444" strokeWidth="3.2" />
          {renderArcTicks(206, 164, 113, 8000, 250, 4, 6500, 144, 252, '#f8fafc', '#ef4444', 11, 5.5, 'stangRpm')}
          {renderArcNumbers(206, 164, 86, 8000, 1000, 1000, 6500, 144, 252, '#f8fafc', '#f87171', 16, 'stangRpmN')}

          <circle cx="206" cy="164" r="58" fill="#05070d" stroke="#cbd5e1" strokeWidth="1.6" />
          <text x="206" y="130" fill="#e2e8f0" fontSize="10" fontWeight="700" textAnchor="middle" letterSpacing="0.06em">
            GEAR
          </text>
          <text x="206" y="180" fill="#ffffff" fontSize={gearLabel.length > 1 ? 33 : 42} fontWeight="800" fontFamily="Outfit, sans-serif" textAnchor="middle" filter={isPowered ? 'url(#dashGlowBlue)' : undefined}>
            {isPowered ? gearLabel : ''}
          </text>
          <rect x="199" y="194" width="14" height="7" rx="2" fill="none" stroke="#cbd5e1" strokeWidth="1.1" />
          <text x="206" y="236" fill="#f1f5f9" fontSize="9.5" fontWeight="700" textAnchor="middle">
            RPM×1000
          </text>

          <path d={arcPath(206, 164, 111, 66, 114)} fill="none" stroke="#1e293b" strokeWidth="5.5" />
          <path d={arcPath(206, 164, 111, tempArcStart, 114)} fill="none" stroke={highTempOn ? '#ef4444' : '#38bdf8'} strokeWidth="5.5" />
          <text x="150" y="264" fill="#f8fafc" fontSize="10" fontWeight="700">C</text>
          <text x="258" y="264" fill={highTempOn ? '#ef4444' : '#f8fafc'} fontSize="10" fontWeight="700">H</text>

          {/* RIGHT POD: SPEEDOMETER */}
          <circle
            cx="714"
            cy="164"
            r="120"
            fill="url(#stangDialFace)"
            stroke="#cbd5e1"
            strokeWidth="1.8"
          />
          <circle cx="714" cy="164" r="115" fill="none" stroke="#64748b" strokeWidth="1" />

          <g clipPath="url(#stangSpdClip)">
            {renderDigitalSweepBar(714, 164, spdAngle, spdFrac, '#2563eb', '#e0f2fe', 'url(#stangBlueTrail)', spdVelDeg)}
          </g>

          {renderArcTicks(714, 164, 113, maxStangSpd, isMph ? 5 : 10, isMph ? 4 : 2, maxStangSpd + 10, 144, 252, '#f8fafc', '#ef4444', 11, 5.5, 'stangSpd')}
          {renderArcNumbers(714, 164, 86, maxStangSpd, 20, 1, maxStangSpd + 10, 144, 252, '#f8fafc', '#f87171', isMph ? 14.5 : 12.5, 'stangSpdN')}

          <circle cx="714" cy="164" r="58" fill="#05070d" stroke="#cbd5e1" strokeWidth="1.6" />
          <text x="714" y="130" fill="#e2e8f0" fontSize="10" fontWeight="700" textAnchor="middle" letterSpacing="0.06em">
            {isMph ? 'MPH' : 'KM/H'}
          </text>
          <text x="714" y="182" fill="#ffffff" fontSize="42" fontWeight="800" fontFamily="Outfit, sans-serif" textAnchor="middle">
            {isPowered ? stangSpdRounded : ''}
          </text>
          <text x="714" y="205" fill="#7dd3fc" fontSize="8.5" fontWeight="700" textAnchor="middle">
            {isMph ? `${Math.round(displaySpeedKmh)} km/h` : `${Math.round(mphFloat)} mph`}
          </text>

          <path d={arcPath(714, 164, 111, 66, 114)} fill="none" stroke="#1e293b" strokeWidth="5.5" />
          <path d={arcPath(714, 164, 111, fuelArcStart, 114)} fill="none" stroke={lowFuelOn ? '#ef4444' : '#38bdf8'} strokeWidth="5.5" />
          <text x="658" y="264" fill={lowFuelOn ? '#ef4444' : '#f8fafc'} fontSize="10" fontWeight="700">E</text>
          <text x="768" y="264" fill="#f8fafc" fontSize="10" fontWeight="700">F</text>
        </g>

        <ClusterOemTelltales props={props} y={310} />
      </>
    );
  }

  // ===========================================================================
  // 2. FORD F-250 SUPER DUTY LARIAT — ZERO-OVERLAP UNIFORM SILVER TRAPEZOID
  // ===========================================================================
  if (variant === 'POWERSTROKE-V8') {
    const maxF250Spd = isMph ? 100 : 180;
    const rpmAngle = 140 + (Math.max(0, displayRpm) / 4500) * 260;
    const rpmVelDeg = (nm.rpmPerSec / 4500) * 260;
    const spdAngle = 140 + (speedInUnit / maxF250Spd) * 260;
    const spdVelDeg = (speedUnitPerSec / maxF250Spd) * 260;
    const glowBlink = Math.floor(performance.now() / 260) % 2 === 0;
    const glowLit =
      isPowered &&
      (bulbCheck || state.glowPlugActive || (state.isCranking && state.glowPlugWarnFlash && glowBlink));

    const oilFrac = Math.min(1, 0.35 + (state.rpm / 4500) * 0.55) * gaugePowerFrac;
    const boostFrac = Math.max(0, Math.min(1, displayedBoostPsi / 35));

    // Uniform 76px horizontal spacing cleanly inside center 306..614 panel (no collision with dials at 194/726 r=92)
    const miniGauges = [
      { cx: 346, left: 'L', right: 'H', label: 'OIL', frac: oilFrac, warn: props.oilWarnOn },
      { cx: 422, left: 'C', right: 'H', label: 'TEMP', frac: tempFrac, warn: highTempOn },
      { cx: 498, left: 'E', right: 'F', label: 'FUEL', frac: effectiveFuel, warn: lowFuelOn },
      { cx: 574, left: 'C', right: 'H', label: 'BOOST', frac: boostFrac, warn: false },
    ];

    const f250ScaleInk = '#f8fafc';

    return (
      <>
        <defs>
          <linearGradient id="f250SilverFrame" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#e2e8f0" />
            <stop offset="45%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#cbd5e1" />
          </linearGradient>
          <radialGradient id="f250DialBg" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#090d16" />
            <stop offset="78%" stopColor="#070a11" />
            <stop offset="100%" stopColor="#0b1019" />
          </radialGradient>
        </defs>

        {/* Sculpted Satin-Silver Trapezoidal Frame + Black Top Bridge Pad */}
        <path
          d="M 48 286 L 86 286 C 98 158, 128 60, 214 26 L 706 26 C 792 60, 822 158, 834 286 L 872 286 L 872 308 L 818 308 C 804 168, 774 74, 694 42 L 226 42 C 146 74, 116 168, 102 308 L 48 308 Z"
          fill="url(#f250SilverFrame)"
          stroke="#475569"
          strokeWidth="1.5"
        />
        <path
          d="M 102 308 C 116 168, 146 74, 226 42 L 694 42 C 774 74, 804 168, 818 308 Z"
          fill="#05070c"
        />
        <path d="M 224 24 L 696 24 L 688 46 L 232 46 Z" fill="#181b21" stroke="#334155" strokeWidth="1.2" />

        {/* Turn Signals & High Beam positioned cleanly above dial-center gap */}
        <g>
          <polygon
            points="266,58 276,52 276,56 284,56 284,60 276,60 276,64"
            fill="#4ade80"
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleTurn?.('LEFT');
            }}
            opacity={leftTurnOn ? 1 : isPowered ? 0.14 : 0.03}
          />
          <polygon
            points="654,58 644,52 644,56 636,56 636,60 644,60 644,64"
            fill="#4ade80"
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleTurn?.('RIGHT');
            }}
            opacity={rightTurnOn ? 1 : isPowered ? 0.14 : 0.03}
          />
          <g transform="translate(670, 50)" opacity={highBeamOn ? 1 : isPowered ? 0.1 : 0.03}>
            <path d="M10 3 C14 3 17 5 17 7.5 C17 10 14 12 10 12 Z" fill="#38bdf8" />
            <line x1="2" y1="4.5" x2="8" y2="4.5" stroke="#38bdf8" strokeWidth="1.4" />
            <line x1="2" y1="7.5" x2="8" y2="7.5" stroke="#38bdf8" strokeWidth="1.4" />
            <line x1="2" y1="10.5" x2="8" y2="10.5" stroke="#38bdf8" strokeWidth="1.4" />
          </g>
        </g>

        <g style={{ opacity: effDialOpacity }}>
          {/* LEFT DIAL (cx=194, cy=180, r=92): Uniform 0..4.5 Diesel Tach, zero overlap */}
          <circle
            cx="194"
            cy="180"
            r="92"
            fill="url(#f250DialBg)"
            stroke="#cbd5e1"
            strokeWidth="3.2"
          />
          <circle
            cx="194"
            cy="180"
            r="88"
            fill="none"
            stroke="#1e293b"
            strokeOpacity="0.4"
            strokeWidth="1.2"
          />
          <path d={arcPath(194, 180, 84, 140 + (3.6 / 4.5) * 260, 400)} fill="none" stroke="#ef4444" strokeWidth="3.8" />
          {renderArcTicks(194, 180, 85, 4500, 125, 4, 3600, 140, 260, f250ScaleInk, '#ef4444', 9.5, 4.8, 'f250Rpm')}
          {renderArcNumbers(194, 180, 61, 4500, 500, 1000, 3600, 140, 260, f250ScaleInk, '#f87171', 12, 'f250RpmN')}
          <text x="194" y="148" fill="#cbd5e1" fontSize="7.5" fontWeight="700" textAnchor="middle">RPM × 1000</text>
          <rect x="170" y="238" width="48" height="14" rx="3" fill={glowLit ? '#d97706' : '#141923'} stroke={glowLit ? '#fbbf24' : '#1e293b'} strokeWidth="0.8" />
          <text x="194" y="248" fill={glowLit ? '#ffffff' : '#64748b'} fontSize="8" fontWeight="800" textAnchor="middle">GLOW</text>

          {/* RIGHT DIAL (cx=726, cy=180, r=92): Uniform Speedo, zero overlap */}
          <circle
            cx="726"
            cy="180"
            r="92"
            fill="url(#f250DialBg)"
            stroke="#cbd5e1"
            strokeWidth="3.2"
          />
          <circle
            cx="726"
            cy="180"
            r="88"
            fill="none"
            stroke="#1e293b"
            strokeOpacity="0.4"
            strokeWidth="1.2"
          />
          {renderArcTicks(726, 180, 85, maxF250Spd, 5, isMph ? 2 : 4, maxF250Spd + 10, 140, 260, f250ScaleInk, '#ef4444', 9.5, 4.8, 'f250Spd')}
          {renderArcNumbers(726, 180, 61, maxF250Spd, 20, 1, maxF250Spd + 10, 140, 260, f250ScaleInk, '#f87171', 11.5, 'f250SpdN')}
          {(isMph ? [20, 40, 60, 80, 100, 120, 140, 160] : [20, 40, 60, 80, 100]).map((sec) => {
            const ang = isMph
              ? 140 + ((sec * 0.621371) / 100) * 260
              : 140 + ((sec * 1.60934) / 180) * 260;
            const p = polar(726, 180, 40, ang);
            return (
              <text key={`f250-sec-${sec}`} x={p.x} y={p.y + 2.5} fill="#94a3b8" fontSize="6.8" fontWeight="700" textAnchor="middle">
                {sec}
              </text>
            );
          })}
          <text x="726" y="154" fill="#e2e8f0" fontSize="8" fontWeight="700" textAnchor="middle">{isMph ? 'MPH' : 'km/h'}</text>
          <text x="726" y="246" fill="#64748b" fontSize="7" fontWeight="700" textAnchor="middle">{isMph ? 'km/h' : 'mph'}</text>
        </g>

        <g style={{ opacity: effNeedleOpacity }}>
          {renderClusterNeedle(194, 180, rpmAngle, 78, '#38bdf8', '#1e293b', '#cbd5e1', 16, isPowered, 2.6, 0.9, rpmVelDeg)}
          {renderClusterNeedle(726, 180, spdAngle, 78, '#38bdf8', '#1e293b', '#cbd5e1', 16, isPowered, 2.6, 0.9, spdVelDeg)}
        </g>

        {/* CENTER PANEL (x=304..616) — CLEAN 18px CLEARANCE ON BOTH SIDES */}
        <g style={{ opacity: effMfdOpacity }}>
          <rect
            x="304"
            y="48"
            width="312"
            height="64"
            rx="4"
            fill="#070d18"
            stroke="#1e293b"
            strokeWidth="1"
          />
          <text x="498" y="60" fill="#e2e8f0" fontSize="7.8" fontWeight="700" textAnchor="middle">
            {Math.round(effectiveFuel * 610)} km to E
          </text>
          {miniGauges.map((g) => {
            const ang = 210 + g.frac * 120;
            const pTip = polar(g.cx, 92, 18, ang);
            return (
              <g key={`f250-mg-${g.label}`}>
                <path d={arcPath(g.cx, 92, 20, 210, 330)} fill="none" stroke="#1e3a5f" strokeWidth="3.8" />
                <path
                  d={arcPath(g.cx, 92, 20, 210, ang)}
                  fill="none"
                  stroke={g.warn ? '#ef4444' : '#38bdf8'}
                  strokeWidth="3.8"
                />
                <line x1={g.cx} y1={92} x2={pTip.x} y2={pTip.y} stroke="#7dd3fc" strokeWidth="2" strokeLinecap="round" />
                <circle cx={g.cx} cy={92} r="2.8" fill="#e2e8f0" />
                <text x={g.cx - 22} y="95" fill="#cbd5e1" fontSize="7" fontWeight="700" textAnchor="end">{g.left}</text>
                <text x={g.cx + 22} y="95" fill={g.warn ? '#ef4444' : '#cbd5e1'} fontSize="7" fontWeight="700" textAnchor="start">{g.right}</text>
                <text x={g.cx} y="106" fill="#93c5fd" fontSize="6.6" fontWeight="700" textAnchor="middle">{g.label}</text>
              </g>
            );
          })}

          <rect
            x="304"
            y="116"
            width="312"
            height="148"
            rx="5"
            fill="#060c17"
            stroke="#1e3a5f"
            strokeWidth="1.2"
          />
          <rect x="304" y="116" width="312" height="19" rx="3" fill="#0f2342" />
          <text x="314" y="129" fill="#e0f2fe" fontSize="9.5" fontWeight="700">☆ MyView</text>
          <text x="606" y="129" fill="#7dd3fc" fontSize="8.5" fontWeight="700" textAnchor="end">
            {glowLit ? 'PREHEATING GLOW PLUGS' : `TURBO ${Math.max(0, displayedBoostPsi).toFixed(0)} PSI`}
          </text>
          <text x="314" y="147" fill="#60a5fa" fontSize="9.5" fontWeight="700">Digital Speedometer</text>

          <text x="450" y="210" fill="#f8fafc" fontSize="52" fontWeight="800" fontFamily="Outfit, sans-serif" textAnchor="middle">
            {isPowered ? Math.round(speedInUnit) : ''}
          </text>
          <text x="514" y="208" fill="#94a3b8" fontSize="11" fontWeight="700">{isMph ? 'MPH' : 'km/h'}</text>

          <text
            x="314"
            y="252"
            fill="#e2e8f0"
            fontSize="9.8"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleOdoMode();
            }}
          >
            {Math.floor(state.odometerKm)} km
          </text>
          <g transform="translate(460, 252)" textAnchor="middle" fontSize="12" fontWeight="800" fontFamily="Outfit, sans-serif">
            {['P', 'R', 'N', 'D', 'S'].map((g, i) => {
              const isManualSlot = g === 'S' && state.manualLockGear !== null;
              const active = state.gearSelector === g || isManualSlot;
              const label = isManualSlot ? 'M' : g;
              return (
                <text
                  key={`f250-g-${g}`}
                  x={(i - 2) * 15}
                  y="0"
                  fill={active ? '#f97316' : '#94a3b8'}
                >
                  {label}
                </text>
              );
            })}
          </g>
          <text
            x="606"
            y="252"
            fill={state.transferCaseMode === '4L' ? '#f59e0b' : state.transferCaseMode === '4H' ? '#4ade80' : '#cbd5e1'}
            fontSize="9.2"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
            textAnchor="end"
          >
            {state.transferCaseMode}{diffLockOn ? ' LOCK' : ''} · {state.batteryVoltage.toFixed(1)}V
          </text>
        </g>

        <path d="M 225 325 A 260 110 0 0 1 695 325" fill="#13161c" stroke="#272c36" strokeWidth="2.5" />
        <ClusterOemTelltales props={props} y={311} />
      </>
    );
  }

  // ===========================================================================
  // 3. MERCEDES-AMG C63 (M156 6.3L V8) — PARTLY HIDDEN CENTER NEEDLE + WHITE DIAL GLOW
  // ===========================================================================
  if (variant === 'M156-V8') {
    const maxAmgSpd = isMph ? 200 : 320;
    const spdAngle = 135 + (speedInUnit / maxAmgSpd) * 270;
    const spdVelDeg = (speedUnitPerSec / maxAmgSpd) * 270;
    const rpmAngle = 135 + (Math.max(0, displayRpm) / 8000) * 270;
    const rpmVelDeg = (nm.rpmPerSec / 8000) * 270;
    const fuelAngle = 135 + effectiveFuel * 90;
    const amgTempFrac = Math.max(0, Math.min(1, (props.tempClamped - 40) / 80));
    const tempAngle = 45 - amgTempFrac * 90;
    const amgScaleNums = isMph
      ? [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 140, 160, 180, 200]
      : [0, 20, 40, 60, 80, 100, 120, 140, 160, 180, 200, 220, 240, 260, 280, 300, 320];

    const amgInk = '#f8fafc';

    return (
      <>
        <defs>
          <linearGradient id="amgChromeBezel" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="38%" stopColor="#64748b" />
            <stop offset="72%" stopColor="#e2e8f0" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
          <linearGradient id="amgGoldMfd" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#12110f" />
            <stop offset="44%" stopColor="#63481d" />
            <stop offset="100%" stopColor="#e3b65f" />
          </linearGradient>
          <clipPath id="amgCenterMfdClip">
            <circle cx="460" cy="166" r="88" />
          </clipPath>
        </defs>

        <path
          d="M 12 314 C 22 105, 130 22, 460 16 C 790 22, 898 105, 908 314 Z"
          fill="#07080b"
          stroke="#272a33"
          strokeWidth="2"
        />

        <g style={{ opacity: effDialOpacity }}>
          {/* LEFT POD: FUEL + COOLANT */}
          <g>
            <circle cx="142" cy="180" r="98" fill="#090b0f" stroke="url(#amgChromeBezel)" strokeWidth="7.5" />
            <path d={arcPath(142, 180, 78, 128, 232)} fill="none" stroke="#e2e8f0" strokeWidth="7" strokeOpacity="0.88" />
            <path d={arcPath(142, 180, 78, -52, 52)} fill="none" stroke="#e2e8f0" strokeWidth="7" strokeOpacity="0.88" />

            {renderArcTicks(142, 180, 82, 100, 12.5, 4, 110, 135, 90, amgInk, '#ef4444', 9, 5, 'amgFl')}
            <text x="96" y="138" fill={amgInk} fontSize="11.5" fontWeight="700">1</text>
            <text x="74" y="184" fill={amgInk} fontSize="10" fontWeight="700">1/2</text>
            <text x="96" y="232" fill={amgInk} fontSize="11.5" fontWeight="700">0</text>
            <g transform="translate(111, 210)" fill={lowFuelOn ? '#ef4444' : '#f59e0b'}>
              <rect x="0" y="0" width="8" height="10" rx="1" />
              <rect x="1.5" y="1.8" width="5" height="3.2" fill="#090b0f" />
            </g>

            {renderArcTicks(142, 180, 82, 100, 12.5, 4, 110, -45, 90, amgInk, '#ef4444', 9, 5, 'amgTp')}
            <text x="172" y="138" fill={highTempOn ? '#ef4444' : amgInk} fontSize="11" fontWeight="700">120</text>
            <text x="180" y="184" fill={amgInk} fontSize="11" fontWeight="700">80</text>
            <text x="172" y="232" fill={amgInk} fontSize="11" fontWeight="700">40</text>
            <text x="160" y="220" fill="#e2e8f0" fontSize="9.5" fontWeight="700">°C</text>
          </g>

          {/* RIGHT POD: 0..8 TACHOMETER + 6.3-V8 */}
          <g>
            <circle cx="778" cy="180" r="98" fill="#090b0f" stroke="url(#amgChromeBezel)" strokeWidth="7.5" />
            <circle cx="778" cy="180" r="78" fill="none" stroke="#e2e8f0" strokeWidth="7" strokeOpacity="0.88" />
            <path d={arcPath(778, 180, 78, 135 + (7.2 / 8) * 270, 405)} fill="none" stroke="#ef4444" strokeWidth="7" />
            {renderArcTicks(778, 180, 82, 8000, 250, 4, 7200, 135, 270, amgInk, '#ef4444', 10, 5, 'amgRpm')}
            {renderArcNumbers(778, 180, 58, 8000, 1000, 1000, 7200, 135, 270, amgInk, '#f87171', 15.5, 'amgRpmN')}
            <text x="778" y="230" fill="#f8fafc" fontSize="10.5" fontWeight="800" fontStyle="italic" textAnchor="middle">
              6.3-V8
            </text>
            <text x="818" y="216" fill="#94a3b8" fontSize="7" fontWeight="700">1/min</text>
          </g>

          {/* Needles for Side Pods */}
          <g style={{ opacity: effNeedleOpacity }}>
            {renderAmgNeedle(126, 180, fuelAngle, 56, 0, true, isPowered)}
            {renderAmgNeedle(158, 180, tempAngle, 56, 0, true, isPowered)}
            {renderAmgNeedle(778, 180, rpmAngle, 76, 0, true, isPowered, rpmVelDeg)}
          </g>

          {/* CENTER HERO POD */}
          <circle cx="460" cy="166" r="140" fill="#090b0f" stroke="url(#amgChromeBezel)" strokeWidth="10" />
          <circle
            cx="460"
            cy="166"
            r="118"
            fill="none"
            stroke="#f8fafc"
            strokeWidth="11"
            strokeDasharray="5.2 2.4"
            opacity="0.9"
          />
          <circle cx="460" cy="166" r="111" fill="#090b0f" />
          {renderArcTicks(460, 166, 124, maxAmgSpd, isMph ? 5 : 10, 2, maxAmgSpd + 10, 135, 270, amgInk, '#ef4444', 12, 6, 'amgSpd')}
          {amgScaleNums.map((v) => {
            const ang = 135 + (v / maxAmgSpd) * 270;
            const p = polar(460, 166, 98, ang);
            return (
              <text key={`amg-sn-${v}`} x={p.x} y={p.y + 4} fill={amgInk} fontSize="11.5" fontWeight="700" fontFamily="Outfit, sans-serif" textAnchor="middle">
                {v}
              </text>
            );
          })}
          <text x="364" y="232" fill="#cbd5e1" fontSize="8.5" fontWeight="700">{isMph ? 'mph' : 'km/h'}</text>
        </g>

        {/* CENTER SPEEDOMETER NEEDLE — RENDERED BEHIND CENTER MFD SO ONLY OUTER TIP SHOWS */}
        <g style={{ opacity: effNeedleOpacity }}>
          {renderAmgNeedle(460, 166, spdAngle, 124, 86, false, isPowered, spdVelDeg)}
        </g>

        {/* CENTER CIRCULAR MFD OVERLAY */}
        <g style={{ opacity: effMfdOpacity }}>
          <g clipPath="url(#amgCenterMfdClip)">
            <rect x="370" y="76" width="180" height="180" fill="#0d0f14" />
            <rect x="370" y="182" width="180" height="74" fill={isPowered ? 'url(#amgGoldMfd)' : '#141311'} />
            <g
              className="cursor-pointer touch-none"
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                e.preventDefault();
                onToggleOdoMode();
              }}
            >
              <rect x="424" y="128" width="72" height="44" rx="4" fill="#090b0f" stroke="#cbd5e1" strokeWidth="1.4" />
              <text x="460" y="143" fill="#f8fafc" fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
                {state.odoMode === 'TRIP B' ? state.tripBKm.toFixed(1) : state.tripAKm.toFixed(1)}
              </text>
              <text x="460" y="153" fill="#d4a652" fontSize="8" fontStyle="italic" textAnchor="middle">
                — km —
              </text>
              <text x="460" y="167" fill="#f8fafc" fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
                {Math.floor(state.odometerKm)}
              </text>
            </g>
            <text x="532" y="182" fill="#fde68a" fontSize="10" fontWeight="700" textAnchor="end">
              {ambientTempC.toFixed(1)}°C
            </text>

            {(() => {
              const amgGears =
                state.transmissionType === '4AT'
                  ? ['P', 'R', 'N', 'D', '3', '2', 'L']
                  : state.transmissionType === 'CVT'
                  ? ['P', 'R', 'N', 'D', 'S', 'B']
                  : state.transmissionType === '5MT' || state.transmissionType === '6MT'
                  ? ['R', 'N', '1', '2', '3', '4', '5', ...(state.transmissionType === '6MT' ? ['6'] : [])]
                  : ['P', 'R', 'N', 'D', 'S'];
              const step = amgGears.length >= 7 ? 10 : amgGears.length === 6 ? 11.5 : 13;
              const mid = (amgGears.length - 1) / 2;
              const pillW = amgGears.length >= 7 ? 9.5 : 12;
              return (
                <g transform="translate(444, 204)" textAnchor="middle" fontSize={amgGears.length >= 7 ? '10' : '11.2'} fontWeight="800" fontFamily="Outfit, sans-serif">
                  {amgGears.map((g, i) => {
                    const active = isPowered && state.gearSelector === g;
                    const gx = (i - mid) * step;
                    return (
                      <g key={`amg-g-${g}`}>
                        {active && (
                          <rect
                            x={gx - pillW / 2}
                            y="-10"
                            width={pillW}
                            height="13.5"
                            rx="2"
                            fill="#ffffff"
                          />
                        )}
                        <text x={gx} y="0" fill={active ? '#0b0d11' : '#fef3c7'}>
                          {g}
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            })()}
            <rect x="484" y="192" width="16" height="16" rx="2.5" fill="#16a34a" stroke="#dcfce7" strokeWidth="0.9" />
            <text x="492" y="204" fill="#ffffff" fontSize="11" fontWeight="900" textAnchor="middle">
              {state.manualLockGear !== null
                ? 'M'
                : state.gearSelector === 'S' || state.brandModeActive
                ? 'S'
                : 'C'}
            </text>

            <text x="460" y="228" fill="#ffffff" fontSize="13" fontWeight="800" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
              {isPowered ? `${Math.round(speedInUnit)} ${isMph ? 'mph' : 'km/h'}` : ''}
            </text>
          </g>
          <circle cx="460" cy="166" r="88" fill="none" stroke="#475569" strokeWidth="1.5" />
          <text x="460" y="268" fill="#cbd5e1" fontSize="9.5" fontWeight="900" fontStyle="italic" textAnchor="middle" letterSpacing="0.16em">
            /////AMG
          </text>
        </g>

        <g>
          <polygon
            points="278,62 290,55 290,59 299,59 299,65 290,65 290,69"
            fill="#4ade80"
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleTurn?.('LEFT');
            }}
            opacity={leftTurnOn ? 1 : isPowered ? 0.14 : 0.03}
          />
          <polygon
            points="642,62 630,55 630,59 621,59 621,65 630,65 630,69"
            fill="#4ade80"
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleTurn?.('RIGHT');
            }}
            opacity={rightTurnOn ? 1 : isPowered ? 0.14 : 0.03}
          />
          <g transform="translate(451, 102)" opacity={highBeamOn ? 1 : isPowered ? 0.12 : 0.03}>
            <path d="M10 3 C14 3 17 5 17 7.5 C17 10 14 12 10 12 Z" fill="#38bdf8" />
            <line x1="2" y1="4.5" x2="8" y2="4.5" stroke="#38bdf8" strokeWidth="1.4" />
            <line x1="2" y1="7.5" x2="8" y2="7.5" stroke="#38bdf8" strokeWidth="1.4" />
            <line x1="2" y1="10.5" x2="8" y2="10.5" stroke="#38bdf8" strokeWidth="1.4" />
          </g>
        </g>

        <ClusterOemTelltales props={props} y={310} />
      </>
    );
  }

  // ===========================================================================
  // 4. VOLKSWAGEN GOLF MK5 (2.0 TDI) — MATTE SLATE BY DAY -> COBALT BLUE NIGHT BACKLIGHT
  // ===========================================================================
  if (variant === '2.0-TDI') {
    const maxVwSpd = isMph ? 160 : 260;
    const rpmAngle = 135 + (Math.max(0, displayRpm) / 6000) * 270;
    const rpmVelDeg = (nm.rpmPerSec / 6000) * 270;
    const spdAngle = 135 + (speedInUnit / maxVwSpd) * 270;
    const spdVelDeg = (speedUnitPerSec / maxVwSpd) * 270;
    const vwTempFrac = Math.max(0, Math.min(1, (props.tempClamped - 50) / 80));
    const tempAngle = 210 + vwTempFrac * 120;
    const fuelAngle = 210 + effectiveFuel * 120;
    const glowBlink = Math.floor(performance.now() / 260) % 2 === 0;
    const glowLit =
      isPowered &&
      (bulbCheck || state.glowPlugActive || (state.isCranking && state.glowPlugWarnFlash && glowBlink));

    const vwScaleColor = dashLightsOn ? '#60a5fa' : '#f8fafc';
    const vwNumColor = dashLightsOn ? '#3b82f6' : '#f8fafc';
    const vwRedNum = dashLightsOn ? '#ef4444' : '#f87171';
    const vwSubInk = dashLightsOn ? '#93c5fd' : '#cbd5e1';
    const vwFilter = dashLightsOn ? 'url(#dashGlowBlue)' : undefined;

    return (
      <>
        <defs>
          <radialGradient id="vwSlateFace" cx="50%" cy="50%" r="58%">
            <stop offset="0%" stopColor={dashLightsOn ? '#171c29' : '#2b2e34'} />
            <stop offset="85%" stopColor={dashLightsOn ? '#111520' : '#1b1d21'} />
            <stop offset="100%" stopColor="#0e1017" />
          </radialGradient>
          <radialGradient id="vwRedMfd" cx="50%" cy="50%" r="60%">
            <stop offset="0%" stopColor={dashLightsOn ? '#dc2626' : '#991b1b'} />
            <stop offset="100%" stopColor={dashLightsOn ? '#7f1d1d' : '#450a0a'} />
          </radialGradient>
        </defs>

        <path
          d="M 24 294 L 84 148 C 148 52, 298 24, 460 24 C 622 24, 772 52, 836 148 L 896 294 Z"
          fill="#0b0c0f"
          stroke="#262a33"
          strokeWidth="2.5"
        />

        <g>
          <polygon
            points="344,76 355,69 355,73 364,73 364,79 355,79 355,83"
            fill="#4ade80"
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleTurn?.('LEFT');
            }}
            opacity={leftTurnOn ? 1 : isPowered ? 0.14 : 0.03}
          />
          <polygon
            points="576,76 565,69 565,73 556,73 556,79 565,79 565,83"
            fill="#4ade80"
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleTurn?.('RIGHT');
            }}
            opacity={rightTurnOn ? 1 : isPowered ? 0.14 : 0.03}
          />
        </g>

        <g style={{ opacity: effDialOpacity }}>
          {/* LEFT LARGE POD: 0..60 */}
          <circle cx="242" cy="176" r="108" fill="url(#vwSlateFace)" stroke={dashLightsOn ? '#60a5fa' : '#e2e8f0'} strokeWidth="2.4" />
          <path d={arcPath(242, 176, 99, 135 + (4.8 / 6) * 270, 405)} fill="none" stroke="#dc2626" strokeWidth="4.2" />
          <g filter={vwFilter}>
            {renderArcTicks(242, 176, 101, 6000, 200, 5, 4800, 135, 270, vwScaleColor, '#ef4444', 10, 5, 'vwRpm')}
            {[0, 10, 20, 30, 40, 50, 60].map((v) => {
              const ang = 135 + (v / 60) * 270;
              const p = polar(242, 176, 76, ang);
              return (
                <text key={`vw-rn-${v}`} x={p.x} y={p.y + 5} fill={v >= 50 ? vwRedNum : vwNumColor} fontSize="14" fontWeight="700" fontFamily="Outfit, sans-serif" textAnchor="middle">
                  {v}
                </text>
              );
            })}
            <text x="242" y="246" fill={vwSubInk} fontSize="9" fontWeight="700" textAnchor="middle">1/min x 100</text>
          </g>
          <g transform="translate(229, 210)" opacity={glowLit ? 1 : 0.12} filter={glowLit ? 'url(#telltaleGlow)' : undefined}>
            <path d="M2 10 L6 10 Q9 4 11 10 Q13 16 15 10 Q17 4 19 10 L24 10" fill="none" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" />
          </g>

          {/* CENTER UPPER TELLTALE PANEL + RED MFD */}
          <rect x="394" y="42" width="132" height="58" rx="3" fill="#0d0e13" stroke="#272c36" strokeWidth="1" />
          <g transform="translate(451, 56)" opacity={highBeamOn ? 1 : isPowered ? 0.12 : 0.03}>
            <path d="M10 3 C14 3 17 5 17 7.5 C17 10 14 12 10 12 Z" fill="#38bdf8" />
            <line x1="2" y1="4.5" x2="8" y2="4.5" stroke="#38bdf8" strokeWidth="1.4" />
            <line x1="2" y1="7.5" x2="8" y2="7.5" stroke="#38bdf8" strokeWidth="1.4" />
            <line x1="2" y1="10.5" x2="8" y2="10.5" stroke="#38bdf8" strokeWidth="1.4" />
          </g>
          <text x="460" y="88" fill="#f59e0b" fontSize="8.5" fontWeight="800" fontFamily="JetBrains Mono, monospace" textAnchor="middle" opacity={glowLit ? 1 : 0.1}>
            GLOW PREHEAT
          </text>

          <g
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleOdoMode();
            }}
            opacity={state.isCranking ? Math.min(2.6, effMfdOpacity / Math.max(0.08, effDialOpacity)) : 1}
          >
            <rect x="394" y="106" width="132" height="66" rx="3" fill={isPowered || dashLightsOn ? 'url(#vwRedMfd)' : '#1a0808'} stroke={dashLightsOn ? '#ef4444' : '#7f1d1d'} strokeWidth="1" />
            <text x="402" y="122" fill="#fecaca" fontSize="9" fontWeight="700" fontFamily="JetBrains Mono, monospace">
              {isPowered ? `${ambientTempC.toFixed(1)}°C` : ''}
            </text>
            <text x="518" y="122" fill="#fca5a5" fontSize="9" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="end">
              {isPowered
                ? !state.isRunning
                  ? `${state.batteryVoltage.toFixed(1)}V`
                  : `${state.fuelAvgKmL.toFixed(1)} km/L`
                : ''}
            </text>
            <text x="460" y="143" fill="#fef2f2" fontSize={!state.isRunning ? '10' : '12.5'} fontWeight="800" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
              {isPowered
                ? !state.isRunning
                  ? state.glowPlugWarnFlash
                    ? 'CYCLE KEY OFF→ON'
                    : state.glowPlugActive
                    ? `GLOW ${state.glowPlugCyclesDone + 1}/${state.glowPlugCyclesNeeded}`
                    : state.glowPlugReadyToCrank
                    ? 'GLOW OK · START'
                    : `CHAMBER ${Math.round(state.glowPlugTempC)}°C`
                  : `BOOST ${displayedBoostPsi >= 0 ? '+' : ''}${displayedBoostPsi.toFixed(1)} PSI`
                : ''}
            </text>
            <text x="402" y="164" fill="#fecaca" fontSize="10.5" fontWeight="800" fontFamily="JetBrains Mono, monospace">
              {isPowered ? gearLabel : ''}
            </text>
            <text x="518" y="164" fill="#fef2f2" fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="end">
              {isPowered ? `${state.odoMode} ${odoValueText.trim()}` : ''}
            </text>
          </g>

          {/* TWO NESTED WHITE-RIMMED MINI DIALS BELOW MFD */}
          <g filter={vwFilter}>
            <circle cx="418" cy="226" r="39" fill="url(#vwSlateFace)" stroke={dashLightsOn ? '#60a5fa' : '#e2e8f0'} strokeWidth="1.8" />
            {renderArcTicks(418, 226, 35, 80, 10, 2, 70, 210, 120, vwScaleColor, '#ef4444', 5.5, 3, 'vwTmp')}
            <text x="394" y="222" fill={vwNumColor} fontSize="7.5" fontWeight="700">50</text>
            <text x="418" y="205" fill={vwNumColor} fontSize="7.5" fontWeight="700" textAnchor="middle">90</text>
            <text x="435" y="222" fill="#ef4444" fontSize="7.5" fontWeight="700">130</text>
            <text x="434" y="246" fill={vwSubInk} fontSize="7.5" fontWeight="700">°C</text>

            <circle cx="502" cy="226" r="39" fill="url(#vwSlateFace)" stroke={dashLightsOn ? '#60a5fa' : '#e2e8f0'} strokeWidth="1.8" />
            {renderArcTicks(502, 226, 35, 100, 12.5, 4, 110, 210, 120, vwScaleColor, '#ef4444', 5.5, 3, 'vwFuel')}
            <text x="478" y="222" fill={lowFuelOn ? '#ef4444' : vwNumColor} fontSize="7.5" fontWeight="700">0</text>
            <text x="502" y="205" fill={vwNumColor} fontSize="7.5" fontWeight="700" textAnchor="middle">1/2</text>
            <text x="520" y="222" fill={vwNumColor} fontSize="7.5" fontWeight="700">1/1</text>
            <g transform="translate(483, 236)" fill={lowFuelOn ? '#ef4444' : vwSubInk}>
              <rect x="0" y="0" width="7" height="9" rx="1" />
              <rect x="1.3" y="1.5" width="4.4" height="2.8" fill="#1b1d21" />
            </g>
          </g>

          {/* RIGHT LARGE POD: 0..260 KM/H or 0..160 MPH */}
          <circle cx="678" cy="176" r="108" fill="url(#vwSlateFace)" stroke={dashLightsOn ? '#60a5fa' : '#e2e8f0'} strokeWidth="2.4" />
          <g filter={vwFilter}>
            {renderArcTicks(678, 176, 101, maxVwSpd, isMph ? 5 : 10, isMph ? 4 : 2, maxVwSpd + 10, 135, 270, vwScaleColor, '#ef4444', 10, 5, 'vwSpd')}
            {renderArcNumbers(678, 176, 75, maxVwSpd, 20, 1, maxVwSpd + 10, 135, 270, vwNumColor, '#f87171', isMph ? 13 : 11.5, 'vwSpdN')}
          </g>
          {isMph && [30, 60, 90, 120, 150, 180, 210, 240].map((kmh) => {
            const ang = 135 + ((kmh * 0.621371) / 160) * 270;
            const p = polar(678, 176, 54, ang);
            return (
              <text key={`vw-km-${kmh}`} x={p.x} y={p.y + 3} fill={vwSubInk} fontSize="7.5" fontWeight="700" textAnchor="middle">
                {kmh}
              </text>
            );
          })}
          {isMph && <text x="678" y="236" fill={vwSubInk} fontSize="7.5" fontWeight="700" textAnchor="middle">km/h</text>}
          <text x="678" y="254" fill={vwSubInk} fontSize="10" fontWeight="700" textAnchor="middle">{isMph ? 'mph' : 'km/h'}</text>
        </g>

        <g transform="translate(52, 266)">
          <rect x="0" y="0" width="66" height="20" rx="4" fill="#181b22" stroke="#475569" strokeWidth="1" />
          <text x="18" y="13" fill={dashLightsOn ? '#60a5fa' : '#cbd5e1'} fontSize="9.5" fontWeight="700" textAnchor="middle">h</text>
          <text x="46" y="13" fill={dashLightsOn ? '#60a5fa' : '#cbd5e1'} fontSize="9.5" fontWeight="700" textAnchor="middle">min</text>
        </g>
        <g
          transform="translate(802, 266)"
          className="cursor-pointer"
          onPointerDown={onStalkDown}
          onPointerUp={onStalkUp}
          onPointerLeave={onStalkCancel}
          onPointerCancel={onStalkCancel}
        >
          <title>Tap: switch ODO / Trip A / Trip B · Hold 0.5s: reset active Trip</title>
          <rect x="0" y="0" width="66" height="20" rx="4" fill={stalkPressed ? '#10141c' : '#181b22'} stroke={stalkPressed ? '#ef4444' : '#475569'} strokeWidth="1" />
          <text x="33" y="13.5" fill={dashLightsOn ? '#60a5fa' : '#cbd5e1'} fontSize="9.5" fontWeight="700" textAnchor="middle">0.0</text>
        </g>

        <g style={{ opacity: effNeedleOpacity }}>
          {renderClusterNeedle(242, 176, rpmAngle, 92, '#ef4444', '#181a20', '#52525b', 20, isPowered || dashLightsOn, 2.8, 1.0, rpmVelDeg)}
          {renderClusterNeedle(418, 226, tempAngle, 29, '#ef4444', '#181a20', '#52525b', 6, isPowered || dashLightsOn, 1.8, 0.7)}
          {renderClusterNeedle(502, 226, fuelAngle, 29, '#ef4444', '#181a20', '#52525b', 6, isPowered || dashLightsOn, 1.8, 0.7)}
          {renderClusterNeedle(678, 176, spdAngle, 92, '#ef4444', '#181a20', '#52525b', 20, isPowered || dashLightsOn, 2.8, 1.0, spdVelDeg)}
        </g>

        <ClusterOemTelltales props={props} y={310} />
      </>
    );
  }

  // ===========================================================================
  // 5. BMW E46 M3 (S54 INLINE-6) — METALLIC GREY D-DIALS -> BMW AMBER NIGHT BACKLIGHT
  // ===========================================================================
  const maxM3Spd = isMph ? 180 : 300;
  const spdAngle = 148 + (speedInUnit / maxM3Spd) * 244;
  const spdVelDeg = (speedUnitPerSec / maxM3Spd) * 244;
  const rpmStart = 152;
  const rpmSweep = 236;
  const rpmAngle = rpmStart + (Math.max(0, displayRpm) / 9000) * rpmSweep;
  const rpmVelDeg = (nm.rpmPerSec / 9000) * rpmSweep;
  const fuelAngle = 232 + effectiveFuel * 76;
  const tempAngle = 232 + tempFrac * 76;
  const rawOilClamped = Math.max(50, Math.min(150, state.oilTempC));
  const oilTempClamped = 50 + (rawOilClamped - 50) * gaugePowerFrac;
  const oilAngle = 205 + ((oilTempClamped - 50) / 100) * 130;
  const oilWarmFrac = Math.max(0, Math.min(1, (state.oilTempC - 20) / 58));
  const amberThresholdRpm = 4500 + oilWarmFrac * 3500;

  const flatBottomY = 260;
  const fuelPath = chordCirclePath(106, 208, 60, flatBottomY);
  const spdPath = chordCirclePath(314, 170, 114, flatBottomY);
  const rpmPath = chordCirclePath(598, 170, 114, flatBottomY);
  const coolPath = chordCirclePath(810, 208, 60, flatBottomY);

  const bmwInk = dashLightsOn ? '#ff8b1f' : '#ffffff';
  const bmwRedInk = dashLightsOn ? '#ff3b1f' : '#ef4444';
  const bmwAmberFilter = dashLightsOn ? 'url(#dashGlowAmber)' : undefined;

  return (
    <>
      <defs>
        <radialGradient id="m3GreyFace" cx="50%" cy="46%" r="58%">
          <stop offset="0%" stopColor={dashLightsOn ? '#5d636d' : '#858c96'} />
          <stop offset="70%" stopColor={dashLightsOn ? '#454a52' : '#6c737d'} />
          <stop offset="100%" stopColor={dashLightsOn ? '#32363c' : '#555b64'} />
        </radialGradient>
        <linearGradient id="m3SilverTrim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f1f5f9" />
          <stop offset="50%" stopColor="#cbd5e1" />
          <stop offset="100%" stopColor="#94a3b8" />
        </linearGradient>
      </defs>

      <path
        d="M 16 314 C 24 125, 165 20, 460 16 C 755 20, 896 125, 904 314 Z"
        fill="#24272d"
        stroke="#475569"
        strokeWidth="2.2"
      />
      <rect x="34" y="262" width="852" height="50" fill="#181b20" />

      <g>
        <polygon
          points="150,118 164,109 164,114 176,114 176,122 164,122 164,127"
          fill="#22c55e"
          className="cursor-pointer touch-none"
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.preventDefault();
            onToggleTurn?.('LEFT');
          }}
          opacity={leftTurnOn ? 1 : 0.2}
        />
        <polygon
          points="770,118 756,109 756,114 744,114 744,122 756,122 756,127"
          fill="#22c55e"
          className="cursor-pointer touch-none"
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.preventDefault();
            onToggleTurn?.('RIGHT');
          }}
          opacity={rightTurnOn ? 1 : 0.2}
        />
        <rect x="420" y="72" width="72" height="20" rx="4" fill="#13161b" stroke="#374151" strokeWidth="1" />
        <g transform="translate(447, 74)" opacity={highBeamOn ? 1 : 0.12}>
          <path d="M10 3 C14 3 17 5 17 7.5 C17 10 14 12 10 12 Z" fill="#38bdf8" />
          <line x1="2" y1="4.5" x2="8" y2="4.5" stroke="#38bdf8" strokeWidth="1.4" />
          <line x1="2" y1="7.5" x2="8" y2="7.5" stroke="#38bdf8" strokeWidth="1.4" />
          <line x1="2" y1="10.5" x2="8" y2="10.5" stroke="#38bdf8" strokeWidth="1.4" />
        </g>
        <rect x="424" y="224" width="64" height="22" rx="4" fill="#13161b" stroke="#374151" strokeWidth="1" />
        {seatbeltWarnOn && <text x="456" y="239" fill="#ef4444" fontSize="9" fontWeight="800" textAnchor="middle">BELT</text>}
      </g>

      <g style={{ opacity: effDialOpacity }}>
        {/* 1. FAR-LEFT FUEL POD */}
        <path d={fuelPath} fill="url(#m3GreyFace)" stroke="url(#m3SilverTrim)" strokeWidth="4.5" strokeLinejoin="round" />
        <g filter={bmwAmberFilter}>
          {renderArcTicks(106, 234, 74, 100, 12.5, 4, 110, 232, 76, bmwInk, '#ef4444', 7.5, 4, 'm3Fl')}
          {[251, 289].map((ang, i) => {
            const p = polar(106, 234, 61, ang);
            return <circle key={`m3-fd-${i}`} cx={p.x} cy={p.y} r="1.6" fill={bmwInk} />;
          })}
          <text x="72" y="191" fill={bmwInk} fontSize="10.5" fontWeight="700" textAnchor="middle">0</text>
          <text x="106" y="179" fill={bmwInk} fontSize="10.5" fontWeight="700" textAnchor="middle">1/2</text>
          <text x="140" y="191" fill={bmwInk} fontSize="10.5" fontWeight="700" textAnchor="middle">1/1</text>
          <g transform="translate(101.5, 200)" fill={bmwInk}>
            <rect x="0" y="0" width="9" height="11" rx="1" />
            <rect x="1.8" y="2" width="5.4" height="3.8" fill={dashLightsOn ? '#454a52' : '#6c737d'} />
          </g>
        </g>

        {/* 2. LEFT-CENTER HERO SPEEDO */}
        <path d={spdPath} fill="url(#m3GreyFace)" stroke="url(#m3SilverTrim)" strokeWidth="5.4" strokeLinejoin="round" />
        <g filter={bmwAmberFilter}>
          {renderArcTicks(314, 170, 103, maxM3Spd, isMph ? 5 : 10, isMph ? 4 : 2, maxM3Spd + 10, 148, 244, bmwInk, '#ef4444', 10.5, 5, 'm3Spd')}
          {(isMph ? [20, 40, 60, 80, 100, 120, 140, 160, 180] : [20, 40, 60, 80, 100, 120, 140, 160, 180, 200, 220, 240, 260, 280, 300]).map((v, idx, arr) => {
            const ang = 148 + (v / maxM3Spd) * 244;
            const p = polar(314, 170, 79, ang);
            const dotAng = idx < arr.length - 1 ? 148 + ((v + 10) / maxM3Spd) * 244 : null;
            const pDot = dotAng !== null ? polar(314, 170, 90, dotAng) : null;
            return (
              <g key={`m3-s-${v}`}>
                {pDot && <circle cx={pDot.x} cy={pDot.y} r="1.7" fill={bmwInk} />}
                <text x={p.x} y={p.y + 4} fill={bmwInk} fontSize={isMph ? '13.5' : '11.5'} fontWeight="800" fontFamily="Outfit, sans-serif" textAnchor="middle">
                  {v}
                </text>
              </g>
            );
          })}
          <text x="314" y="248" fill={bmwInk} fontSize="11" fontWeight="700" textAnchor="middle">{isMph ? 'mph' : 'km/h'}</text>
        </g>
        <g transform="translate(294, 218)">
          <polygon points="0,12 6,0 10,0 4,12" fill="#38bdf8" />
          <polygon points="6,12 12,0 16,0 10,12" fill="#1d4ed8" />
          <polygon points="12,12 18,0 22,0 16,12" fill="#ef4444" />
          <text x="23" y="11" fill="#ffffff" fontSize="14" fontWeight="900" fontStyle="italic">M</text>
        </g>

        {/* 3. RIGHT-CENTER HERO TACH */}
        <path d={rpmPath} fill="url(#m3GreyFace)" stroke="url(#m3SilverTrim)" strokeWidth="5.4" strokeLinejoin="round" />
        {[4500, 5000, 5500, 6000, 6500, 7000, 7500, 8000, 8500].map((r) => {
          const ang = rpmStart + (r / 9000) * rpmSweep;
          const isPermanentRed = r >= 8000;
          const isLit = isPowered && (bulbCheck || isPermanentRed || r >= amberThresholdRpm);
          const p = polar(598, 170, 96, ang);
          return (
            <circle
              key={`m3-wu-${r}`}
              cx={p.x}
              cy={p.y}
              r="3"
              fill={isLit ? (r >= 7500 ? '#ef4444' : '#f59e0b') : '#374151'}
            />
          );
        })}
        <g filter={bmwAmberFilter}>
          {renderArcTicks(598, 170, 103, 9000, 250, 4, 8000, rpmStart, rpmSweep, bmwInk, bmwRedInk, 10.5, 5, 'm3Rpm')}
          {renderArcNumbers(598, 170, 79, 9000, 1000, 1000, 8000, rpmStart, rpmSweep, bmwInk, '#fecaca', 15, 'm3RpmN')}
          {Array.from({ length: 8 }).map((_, idx) => {
            const dotAng = rpmStart + ((idx + 1.5) / 9) * rpmSweep;
            const pDot = polar(598, 170, 90, dotAng);
            return <circle key={`m3-rd-${idx}`} cx={pDot.x} cy={pDot.y} r="1.7" fill={bmwInk} />;
          })}
          <text x="598" y="128" fill={bmwInk} fontSize="9" fontWeight="700" textAnchor="middle">1/min</text>
          <text x="598" y="138" fill={bmwInk} fontSize="9" fontWeight="700" textAnchor="middle">x1000</text>
          {renderArcTicks(598, 240, 38, 100, 25, 2, 95, 205, 130, bmwInk, '#ef4444', 6.5, 3.5, 'm3Oil')}
          <text x="568" y="236" fill={bmwInk} fontSize="8.5" fontWeight="700">50</text>
          <text x="598" y="218" fill={bmwInk} fontSize="8.5" fontWeight="700" textAnchor="middle">100</text>
          <text x="618" y="236" fill={bmwInk} fontSize="8.5" fontWeight="700">150</text>
          <text x="634" y="250" fill={bmwInk} fontSize="9" fontWeight="700">°C</text>
        </g>

        {/* 4. FAR-RIGHT COOLANT POD */}
        <path d={coolPath} fill="url(#m3GreyFace)" stroke="url(#m3SilverTrim)" strokeWidth="4.5" strokeLinejoin="round" />
        <g filter={bmwAmberFilter}>
          {renderArcTicks(810, 234, 74, 100, 16.667, 3, 95, 232, 76, bmwInk, '#ef4444', 7.5, 4, 'm3Tmp')}
          {[251, 289].map((ang, i) => {
            const p = polar(810, 234, 61, ang);
            return <circle key={`m3-td-${i}`} cx={p.x} cy={p.y} r="1.6" fill={bmwInk} />;
          })}
          <g transform="translate(803, 198)" stroke={highTempOn ? '#ef4444' : bmwInk} fill="none" strokeWidth="1.3">
            <line x1="7" y1="0" x2="7" y2="9" strokeLinecap="round" />
            <circle cx="7" cy="10.8" r="2" fill={highTempOn ? '#ef4444' : bmwInk} />
            <path d="M1 14 Q4 12 7 14 Q10 16 13 14" strokeWidth="1.2" />
          </g>
        </g>
        <rect x="769" y="184" width="7.5" height="7.5" fill="#3b82f6" />
        <rect x="843" y="184" width="7.5" height="7.5" fill="#ef4444" />

        {/* Classic BMW Amber-Orange Bottom Center LCD */}
        <g
          transform="translate(384, 272)"
          className="cursor-pointer touch-none"
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.preventDefault();
            onToggleOdoMode();
          }}
          opacity={state.isCranking ? Math.min(2.0, effMfdOpacity / Math.max(0.08, effDialOpacity)) : 1}
        >
          <rect x="0" y="0" width="144" height="24" rx="3" fill={dashLightsOn ? '#2a1204' : '#180d04'} stroke={dashLightsOn ? '#ea580c' : '#9a3412'} strokeWidth="1" />
          <text x="10" y="16" fill="#ff8400" fontSize="12" fontWeight="800" fontFamily="JetBrains Mono, monospace">
            {isPowered ? gearLabel : ''}
          </text>
          <text x="134" y="16" fill="#ff8400" fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="end">
            {isPowered ? `${state.odoMode} ${odoValueText.trim()}` : ''}
          </text>
        </g>
      </g>

      <g
        transform="translate(198, 254)"
        className="cursor-pointer"
        onPointerDown={onStalkDown}
        onPointerUp={onStalkUp}
        onPointerLeave={onStalkCancel}
        onPointerCancel={onStalkCancel}
      >
        <title>Tap: switch ODO / Trip A / Trip B · Hold 0.5s: reset active Trip</title>
        <circle cx="0" cy="0" r="8.5" fill="#111317" stroke={stalkPressed ? '#ff7b00' : '#4b5563'} strokeWidth="1.5" />
      </g>
      <circle cx="716" cy="254" r="8.5" fill="#111317" stroke="#4b5563" strokeWidth="1.5" />

      <g style={{ opacity: effNeedleOpacity }}>
        {renderClusterNeedle(106, 234, fuelAngle, 71, '#ff4500', '#181b22', '#475569', 10, isPowered || dashLightsOn, 2.3, 0.85)}
        {renderClusterNeedle(314, 170, spdAngle, 92, '#ff4500', '#181b22', '#475569', 20, isPowered || dashLightsOn, 2.8, 1.0, spdVelDeg)}
        {renderClusterNeedle(598, 170, rpmAngle, 92, '#ff4500', '#181b22', '#475569', 20, isPowered || dashLightsOn, 2.8, 1.0, rpmVelDeg)}
        {renderClusterNeedle(598, 240, oilAngle, 34, '#ff4500', '#181b22', '#475569', 7, isPowered || dashLightsOn, 1.9, 0.7)}
        {renderClusterNeedle(810, 234, tempAngle, 71, '#ff4500', '#181b22', '#475569', 10, isPowered || dashLightsOn, 2.3, 0.85)}
      </g>

      <ClusterOemTelltales props={props} y={311} />
    </>
  );
};
