import React from 'react';
import {
  BrandClusterProps,
  ClusterOemTelltales,
  SevenSegDigits,
  arcPath,
  getClusterCommonFlags,
  polar,
  renderArcNumbers,
  renderArcTicks,
  renderClusterNeedle,
  ringBandPath,
} from './ClusterPrimitives';

export const JdmClusters: React.FC<BrandClusterProps> = (props) => {
  const {
    variant,
    state,
    speedUnit = 'KMH',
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
    seatbeltWarnOn,
    brakeWarnOn,
    highTempOn,
    lowFuelOn,
    highBeamOn,
    leftTurnOn,
    rightTurnOn,
    dashLightsOn: propDashLightsOn,
    onToggleOdoMode,
    stalkPressed = false,
    onStalkDown,
    onStalkUp,
    onStalkCancel,
    onToggleSeatbelt,
    onToggleTurn,
  } = props;

  const { brandModeOn, gearLabel, tempFrac } = getClusterCommonFlags(props);
  const isClassicBacklit = variant === '2JZ-GTE' || variant === '13B-ROTARY';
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
    ? Math.max(0.78, needleOpacity)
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
  // 1. HONDA S2000 (AP1) — WIDE SHALLOW AMBER RIBBON + 7-SEGMENT LCD + NIGHT GLOW
  // ===========================================================================
  if (variant === 'F20C-VTEC') {
    const segCount = 56;
    const clampedRpm = Math.min(9000, Math.max(0, displayRpm));
    const litSegs =
      isPowered || gaugePowerFrac > 0.04
        ? Math.round((clampedRpm / 9000) * segCount)
        : 0;
    // Phosphor afterglow trail segments behind rapid RPM sweeps (both rising and falling)
    const segVel = (nm.rpmPerSec / 9000) * segCount;
    const trailSegCount = Math.min(8, Math.floor(Math.abs(segVel) / 16));
    const tempSegs = gaugePowerFrac > 0.04 ? Math.max(1, Math.round(tempFrac * 8)) : 0;
    const fuelSegs = gaugePowerFrac > 0.04 ? Math.round(effectiveFuel * 10) : 0;
    const vtecActive = isPowered && (bulbCheck || state.vtecEngaged);

    const arcCx = 460;
    const arcCy = 576;
    const startDeg = -126.5;
    const endDeg = -53.5;
    const spanDeg = endDeg - startDeg;
    const mphVal = Math.round(displaySpeedKmh * 0.621371);

    return (
      <>
        <defs>
          <radialGradient id="s2kHoodGlow" cx="50%" cy="20%" r="58%">
            <stop offset="0%" stopColor="#ea580c" stopOpacity="0.26" />
            <stop offset="55%" stopColor="#431407" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#050608" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="s2kOrangeLcd" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#dc3809" />
            <stop offset="100%" stopColor="#992306" />
          </linearGradient>
          <linearGradient id="s2kAmberLcd" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#d97706" />
            <stop offset="100%" stopColor="#92400e" />
          </linearGradient>
          <pattern id="s2kAmberHatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-40)">
            <rect width="6" height="6" fill="#b45309" />
            <rect width="2.6" height="6" fill="#fbbf24" />
          </pattern>
          <pattern id="s2kRedHatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
            <rect width="6" height="6" fill="#991b1b" />
            <rect width="2.8" height="6" fill="#ef4444" />
          </pattern>
        </defs>

        <path
          d="M 10 318 C 30 108, 170 16, 460 16 C 750 16, 890 108, 910 318 Z"
          fill="#0a0c0f"
          stroke="#262b34"
          strokeWidth="2.2"
        />
        <path
          d="M 34 300 C 64 134, 198 54, 460 54 C 722 54, 856 134, 886 300 Z"
          fill="#050608"
          stroke="#181c23"
          strokeWidth="1.4"
        />
        <ellipse cx="460" cy="130" rx="350" ry="100" fill="url(#s2kHoodGlow)" opacity={effDialOpacity} />

        <g>
          <polygon
            points="324,142 336,134 336,139 346,139 346,145 336,145 336,150"
            fill="#4ade80"
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleTurn?.('LEFT');
            }}
            opacity={leftTurnOn ? 1 : isPowered ? 0.1 : 0.03}
          />
          <polygon
            points="596,142 584,134 584,139 574,139 574,145 584,145 584,150"
            fill="#4ade80"
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleTurn?.('RIGHT');
            }}
            opacity={rightTurnOn ? 1 : isPowered ? 0.1 : 0.03}
          />
          <g transform="translate(451, 128)" opacity={highBeamOn ? 1 : isPowered ? 0.08 : 0.025}>
            <path d="M10 3 C14 3 17 5 17 7.5 C17 10 14 12 10 12 Z" fill="#38bdf8" />
            <line x1="2" y1="4.5" x2="8" y2="4.5" stroke="#38bdf8" strokeWidth="1.4" />
            <line x1="2" y1="7.5" x2="8" y2="7.5" stroke="#38bdf8" strokeWidth="1.4" />
            <line x1="2" y1="10.5" x2="8" y2="10.5" stroke="#38bdf8" strokeWidth="1.4" />
          </g>
        </g>

        <g style={{ opacity: effDialOpacity }}>
          <path
            d={ringBandPath(arcCx, arcCy, 474, 502, startDeg - 0.6, endDeg + 0.6)}
            fill="#140c06"
            stroke="#2a180d"
            strokeWidth="1"
          />

          {Array.from({ length: segCount }).map((_, idx) => {
            const a1 = startDeg + (idx / segCount) * spanDeg + 0.12;
            const a2 = startDeg + ((idx + 1) / segCount) * spanDeg - 0.12;
            const isLowHatch = idx <= 5;
            const isRedZone = idx >= 49;
            const isLit = idx < litSegs;
            const isFallingGhost =
              segVel < -14 && idx >= litSegs && idx < litSegs + trailSegCount;
            const ghostDist = idx - litSegs + 1;
            const ghostFrac = isFallingGhost
              ? Math.max(0, 1 - ghostDist / (trailSegCount + 1))
              : 0;
            const isLeadingEdge =
              isLit && idx >= Math.max(0, litSegs - 2);
            const fill = isRedZone
              ? 'url(#s2kRedHatch)'
              : isLowHatch
              ? 'url(#s2kAmberHatch)'
              : isLit || isFallingGhost
              ? '#fb923c'
              : '#4a2109';
            return (
              <path
                key={`s2k-seg-${idx}`}
                d={ringBandPath(arcCx, arcCy, 476, 500, a1, a2)}
                fill={fill}
                opacity={
                  isLowHatch || isRedZone
                    ? isLit
                      ? 1
                      : isFallingGhost
                      ? 0.78 + ghostFrac * 0.2
                      : 0.78
                    : isLit
                    ? 0.98
                    : isFallingGhost
                    ? 0.42 + ghostFrac * 0.45
                    : 0.42
                }
                filter={
                  isLit && isRedZone
                    ? 'url(#redNeedleGlow)'
                    : isLeadingEdge || isFallingGhost
                    ? 'url(#dashGlowAmber)'
                    : undefined
                }
              />
            );
          })}

          <g>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
              const ang = startDeg + (n / 9) * spanDeg;
              const pOuter = polar(arcCx, arcCy, 473, ang);
              const pInner = polar(arcCx, arcCy, 464, ang);
              const pText = polar(arcCx, arcCy, 450, ang);
              return (
                <g key={`s2k-n-${n}`}>
                  <line
                    x1={pOuter.x}
                    y1={pOuter.y}
                    x2={pInner.x}
                    y2={pInner.y}
                    stroke={n >= 8 ? '#ef4444' : '#f8fafc'}
                    strokeWidth="2"
                  />
                  <text
                    x={pText.x}
                    y={pText.y + 4.5}
                    fill={n >= 8 ? '#fca5a5' : '#f1f5f9'}
                    fontSize="14.5"
                    fontWeight="700"
                    fontFamily="Outfit, sans-serif"
                    textAnchor="middle"
                  >
                    {n}
                  </text>
                </g>
              );
            })}

            {Array.from({ length: 18 }).map((_, i) => {
              const ang = startDeg + ((i + 0.5) / 18) * spanDeg;
              const pOuter = polar(arcCx, arcCy, 473, ang);
              const pInner = polar(arcCx, arcCy, 468, ang);
              return (
                <line
                  key={`s2k-ht-${i}`}
                  x1={pOuter.x}
                  y1={pOuter.y}
                  x2={pInner.x}
                  y2={pInner.y}
                  stroke={i >= 15 ? '#ef4444' : '#cbd5e1'}
                  strokeWidth="1.2"
                />
              );
            })}

            <text x="198" y="218" fill="#cbd5e1" fontSize="8.5" fontWeight="700" fontFamily="Outfit, sans-serif">
              ×1000r/min
            </text>
          </g>

          <rect
            x="362"
            y="148"
            width="196"
            height="64"
            rx="4"
            fill={isPowered ? 'url(#s2kOrangeLcd)' : '#1a0a06'}
            stroke="#2c1810"
            strokeWidth="1.5"
          />
          <g filter={isPowered ? 'url(#dashGlowAmber)' : undefined}>
            <SevenSegDigits
              value={isPowered ? String(Math.round(speedInUnit)) : ''}
              xRight={546}
              yTop={155}
              digitH={49}
              digitW={27}
              gap={9}
              slots={3}
              litColor="#fff1e6"
              ghostColor={isPowered ? '#7c2d12' : '#3a160a'}
              skewDeg={-7}
            />
          </g>
          <text x="566" y="182" fill="#f87171" fontSize="11.5" fontWeight="700" fontFamily="Outfit, sans-serif">
            {isMph ? 'mph' : 'km/h'}
          </text>
          <text x="566" y="198" fill="#64748b" fontSize="10" fontWeight="700" fontFamily="Outfit, sans-serif">
            {isMph ? `${Math.round(displaySpeedKmh)} km/h` : `${mphVal} mph`}
          </text>

          <g
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleOdoMode();
            }}
          >
            <rect
              x="362"
              y="216"
              width="196"
              height="30"
              rx="4"
              fill={isPowered ? 'url(#s2kAmberLcd)' : '#170d05'}
              stroke="#3b200a"
              strokeWidth="1.2"
            />
            <text x="372" y="238" fill="#ffedd5" fontSize="14.5" fontWeight="800" fontFamily="JetBrains Mono, monospace">
              {isPowered ? Math.floor(state.odometerKm).toString().padStart(6, '0') : ''}
            </text>
            <text x="548" y="227" fill="#fed7aa" fontSize="8" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="end">
              {state.odoMode === 'ODO' ? 'TRIP A' : state.odoMode} · {gearLabel}
            </text>
            <text x="548" y="241" fill="#ffedd5" fontSize="13.5" fontWeight="800" fontFamily="JetBrains Mono, monospace" textAnchor="end">
              {isPowered ? (state.odoMode === 'TRIP B' ? state.tripBKm.toFixed(1) : state.tripAKm.toFixed(1)) : ''}
            </text>
          </g>

          <g transform="translate(88, 214)">
            <g stroke={highTempOn ? '#ef4444' : '#cbd5e1'} fill="none" strokeWidth="1.3">
              <line x1="20" y1="-16" x2="20" y2="-7" strokeLinecap="round" />
              <circle cx="20" cy="-5" r="2" fill={highTempOn ? '#ef4444' : '#cbd5e1'} />
              <path d="M14 -2 Q17 -4 20 -2 Q23 0 26 -2" strokeWidth="1.2" />
            </g>
            <text x="0" y="13" fill="#e2e8f0" fontSize="13" fontWeight="700" fontFamily="Outfit, sans-serif">C</text>
            <line x1="16" y1="15" x2="144" y2="15" stroke="#94a3b8" strokeWidth="1.4" />
            <line x1="140" y1="4" x2="144" y2="15" stroke="#ef4444" strokeWidth="2.5" />
            <text x="148" y="14" fill="#ef4444" fontSize="13" fontWeight="700" fontFamily="Outfit, sans-serif">H</text>
            {Array.from({ length: 8 }).map((_, i) => {
              const active = (isPowered || gaugePowerFrac > 0.04) && i < tempSegs;
              return (
                <rect
                  key={`s2k-htemp-${i}`}
                  x={18 + i * 15}
                  y="3"
                  width="12"
                  height="9"
                  rx="1"
                  fill={active ? (i >= 6 ? '#ef4444' : '#fbbf24') : '#291c12'}
                />
              );
            })}
          </g>

          <g transform="translate(668, 214)">
            <g transform="translate(106, -18)" fill={lowFuelOn ? '#f59e0b' : '#e2e8f0'}>
              <rect x="0" y="0" width="9" height="12" rx="1.2" />
              <rect x="1.8" y="2" width="5.4" height="4" fill="#050608" />
              <path d="M9 2 L12 4 L12 11 C12 12 10.5 12 10.5 11 L10.5 5.5 L9 5.5" stroke={lowFuelOn ? '#f59e0b' : '#e2e8f0'} strokeWidth="1.2" fill="none" />
            </g>
            <text x="0" y="14" fill={lowFuelOn ? '#f59e0b' : '#e2e8f0'} fontSize="13" fontWeight="700" fontFamily="Outfit, sans-serif">E</text>
            <line x1="16" y1="15" x2="142" y2="15" stroke="#94a3b8" strokeWidth="1.4" />
            <line x1="142" y1="4" x2="142" y2="15" stroke="#e2e8f0" strokeWidth="2" />
            <text x="148" y="14" fill="#e2e8f0" fontSize="13" fontWeight="700" fontFamily="Outfit, sans-serif">F</text>
            {Array.from({ length: 10 }).map((_, i) => {
              const active = (isPowered || gaugePowerFrac > 0.04) && i < fuelSegs;
              return (
                <rect
                  key={`s2k-hfuel-${i}`}
                  x={18 + i * 12}
                  y="3"
                  width="9.5"
                  height="9"
                  rx="1"
                  fill={active ? (i <= 1 ? '#ef4444' : '#fbbf24') : '#291c12'}
                />
              );
            })}
          </g>

          <rect
            x="298"
            y="222"
            width="50"
            height="18"
            rx="3"
            fill={vtecActive ? '#ea580c' : '#14171d'}
            stroke={vtecActive ? '#fdba74' : '#262b34'}
          />
          <text
            x="323"
            y="234.5"
            fill={vtecActive ? '#ffffff' : '#475569'}
            fontSize="9.5"
            fontWeight="800"
            fontFamily="JetBrains Mono, monospace"
            textAnchor="middle"
          >
            VTEC
          </text>
        </g>

        <g transform="translate(24, 252)">
          <rect x="0" y="0" width="88" height="26" rx="13" fill="#21262e" stroke="#475569" strokeWidth="1.2" />
          <line x1="44" y1="4" x2="44" y2="22" stroke="#0f1217" strokeWidth="1.5" />
          <text x="22" y="17" fill="#cbd5e1" fontSize="14" fontWeight="700" textAnchor="middle">−</text>
          <text x="66" y="17" fill="#cbd5e1" fontSize="14" fontWeight="700" textAnchor="middle">+</text>
          <text x="112" y="12" fill="#ef4444" fontSize="10" fontWeight="800" fontFamily="JetBrains Mono, monospace" opacity={brakeWarnOn ? 1 : 0.14}>
            BRAKE
          </text>
          <text x="106" y="26" fill="#94a3b8" fontSize="7.5" fontWeight="600" letterSpacing="0.08em">
            PUSH CANCEL
          </text>
        </g>

        <g transform="translate(754, 252)">
          <g
            transform="translate(-44, 2)"
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleSeatbelt();
            }}
            opacity={seatbeltWarnOn ? 1 : 0.14}
          >
            <circle cx="9" cy="3.5" r="2.8" fill="#ef4444" />
            <path d="M3 16 L5.5 8.5 L12.5 8.5 L15 16 Z" fill="#ef4444" />
            <line x1="2" y1="6.5" x2="15" y2="17" stroke="#ef4444" strokeWidth="1.4" />
          </g>
          <g
            className="cursor-pointer"
            onPointerDown={onStalkDown}
            onPointerUp={onStalkUp}
            onPointerLeave={onStalkCancel}
            onPointerCancel={onStalkCancel}
          >
            <title>Tap: switch ODO / Trip A / Trip B · Hold 0.5s: reset active Trip</title>
            <rect
              x="42"
              y="0"
              width="94"
              height="26"
              rx="13"
              fill={stalkPressed ? '#151921' : '#21262e'}
              stroke={stalkPressed ? '#f59e0b' : '#475569'}
              strokeWidth="1.2"
            />
            <line x1="89" y1="4" x2="89" y2="22" stroke="#0f1217" strokeWidth="1.5" />
            <text x="65" y="16.5" fill="#cbd5e1" fontSize="9.5" fontWeight="700" textAnchor="middle">SEL</text>
            <text x="113" y="16.5" fill="#cbd5e1" fontSize="9.5" fontWeight="700" textAnchor="middle">TRIP</text>
          </g>
          <text x="-20" y="32" fill="#94a3b8" fontSize="8" fontWeight="600">mph·km/h</text>
        </g>

        <ClusterOemTelltales props={props} y={311} />
      </>
    );
  }

  // ===========================================================================
  // 2. NISSAN GT-R (R35) — 5-POD CARBON FIBER + STRICT 7,000 RPM REDLINE + COBALT LCD
  // ===========================================================================
  if (variant === 'VR38-V6TT') {
    const maxGtrSpd = isMph ? 220 : 340;
    const spdAngle = 135 + (speedInUnit / maxGtrSpd) * 270;
    const spdVelDeg = (speedUnitPerSec / maxGtrSpd) * 270;
    const rpmAngle = 135 + (Math.max(0, displayRpm) / 8000) * 270;
    const rpmVelDeg = (nm.rpmPerSec / 8000) * 270;
    const fuelAngle = 135 + effectiveFuel * 100;
    const tempAngle = 135 + tempFrac * 100;

    return (
      <>
        <defs>
          <pattern id="gtrCarbon" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="10" height="10" fill="#181b22" />
            <rect width="5" height="5" fill="#323744" />
            <rect x="5" y="5" width="5" height="5" fill="#272b36" />
          </pattern>
          <linearGradient id="gtrSilverRing" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#e5e7eb" />
            <stop offset="45%" stopColor="#6b7280" />
            <stop offset="80%" stopColor="#d1d5db" />
            <stop offset="100%" stopColor="#4b5563" />
          </linearGradient>
          <linearGradient id="gtrBlueLcd" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563eb" />
            <stop offset="100%" stopColor="#1e3a8a" />
          </linearGradient>
          <clipPath id="gtrTachWedgeClip">
            <circle cx="444" cy="166" r="118" />
          </clipPath>
        </defs>

        <path
          d="M 24 314 C 34 115, 112 22, 460 20 C 808 22, 886 115, 896 314 Z"
          fill="#0a0b0e"
          stroke="#27272a"
          strokeWidth="2"
        />

        <g>
          <polygon
            points="318,46 330,39 330,43 340,43 340,49 330,49 330,53"
            fill="#4ade80"
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleTurn?.('LEFT');
            }}
            opacity={leftTurnOn ? 1 : isPowered ? 0.1 : 0.03}
          />
          <polygon
            points="578,46 566,39 566,43 556,43 556,49 566,49 566,53"
            fill="#4ade80"
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleTurn?.('RIGHT');
            }}
            opacity={rightTurnOn ? 1 : isPowered ? 0.1 : 0.03}
          />
          <g transform="translate(350, 39)" opacity={highBeamOn ? 1 : isPowered ? 0.08 : 0.025}>
            <path d="M10 3 C14 3 17 5 17 7.5 C17 10 14 12 10 12 Z" fill="#38bdf8" />
            <line x1="2" y1="4.5" x2="8" y2="4.5" stroke="#38bdf8" strokeWidth="1.4" />
            <line x1="2" y1="7.5" x2="8" y2="7.5" stroke="#38bdf8" strokeWidth="1.4" />
            <line x1="2" y1="10.5" x2="8" y2="10.5" stroke="#38bdf8" strokeWidth="1.4" />
          </g>
        </g>

        <g style={{ opacity: effDialOpacity }}>
          {/* LEFT POD: SPEEDOMETER */}
          <circle cx="194" cy="180" r="112" fill="url(#gtrCarbon)" stroke="url(#gtrSilverRing)" strokeWidth="7.5" />
          <circle cx="194" cy="180" r="102" fill="none" stroke="#e5e7eb" strokeOpacity="0.72" strokeWidth="4.5" strokeDasharray="4.5 3.5" />
          {renderArcTicks(194, 180, 101, maxGtrSpd, isMph ? 5 : 10, isMph ? 4 : 2, maxGtrSpd + 10, 135, 270, '#ffffff', '#ef4444', 11, 5.5, 'gtrSpd')}
          {renderArcNumbers(194, 180, 75, maxGtrSpd, isMph ? 20 : 40, 1, maxGtrSpd + 10, 135, 270, '#ffffff', '#f87171', 12, 'gtrMph')}
          {(isMph ? [20, 40, 60, 80, 100, 130, 160, 190, 220, 250, 280, 310, 340] : [20, 40, 60, 80, 100, 120, 140, 160, 180, 200]).map((sec) => {
            const angle = isMph ? 135 + (sec / 354) * 270 : 135 + ((sec * 1.60934) / 340) * 270;
            const p = polar(194, 180, 53, angle);
            return (
              <text key={`gtr-sec-${sec}`} x={p.x} y={p.y + 3} fill="#ef4444" fontSize="8.5" fontWeight="700" fontFamily="Outfit, sans-serif" textAnchor="middle">
                {sec}
              </text>
            );
          })}
          <text x="194" y="116" fill="#e5e7eb" fontSize="9.5" fontWeight="700" textAnchor="middle">{isMph ? 'MPH' : 'km/h'}</text>
          <text x="232" y="134" fill="#ef4444" fontSize="8" fontWeight="700">{isMph ? 'km/h' : 'mph'}</text>

          {/* CENTER HERO POD: CARBON 8,000 RPM TACHOMETER (Redline/Limit @ 7,000) */}
          <circle cx="444" cy="166" r="132" fill="url(#gtrCarbon)" stroke="url(#gtrSilverRing)" strokeWidth="9.5" />
          <circle cx="444" cy="166" r="118" fill="none" stroke="#e5e7eb" strokeOpacity="0.75" strokeWidth="5" strokeDasharray="5 3.8" />
          <path d={arcPath(444, 166, 113, 135, 345)} fill="none" stroke="#3b82f6" strokeOpacity="0.62" strokeWidth="3.5" />
          <path d={arcPath(444, 166, 113, 135 + (7 / 8) * 270, 405)} fill="none" stroke="#ef4444" strokeWidth="4.8" />
          {renderArcTicks(444, 166, 117, 8000, 250, 4, 7000, 135, 270, '#ffffff', '#ef4444', 12, 6, 'gtrTach')}
          {renderArcNumbers(444, 166, 88, 8000, 1000, 1000, 7000, 135, 270, '#ffffff', '#f87171', 17.5, 'gtrRpm')}
          <text x="444" y="114" fill="#f1f5f9" fontSize="9" fontWeight="700" textAnchor="middle" letterSpacing="0.06em">
            RPM×1000
          </text>

          {/* Stepped GT-R Blue Pie-Cut MFD Wedge */}
          <g
            clipPath="url(#gtrTachWedgeClip)"
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleOdoMode();
            }}
            opacity={mfdRelOpacity}
          >
            <polygon
              points="444,166 575,166 575,295 386,295"
              fill={isPowered ? 'url(#gtrBlueLcd)' : '#0f172a'}
              stroke="#60a5fa"
              strokeWidth="1.2"
            />
            <polygon points="444,166 575,166 575,180 482,180 452,295 386,295" fill="#0b1019" />
            <text x="536" y="196" fill="#f8fafc" fontSize="13.5" fontWeight="800" fontFamily="JetBrains Mono, monospace" textAnchor="end">
              {isPowered ? Math.floor(state.odometerKm) : ''}
            </text>
            <text x="536" y="211" fill="#dbeafe" fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="end">
              {isPowered ? (state.odoMode === 'TRIP B' ? state.tripBKm.toFixed(1) : state.tripAKm.toFixed(1)) : ''}
            </text>
            <text x="536" y="221" fill="#93c5fd" fontSize="7.8" fontWeight="700" textAnchor="end">
              {state.odoMode === 'ODO' ? 'km' : state.odoMode} · {displayedBoostPsi >= 0 ? `+${displayedBoostPsi.toFixed(1)}` : displayedBoostPsi.toFixed(1)} PSI
            </text>
            <rect x="474" y="198" width="12" height="14" rx="2" fill="#e2e8f0" />
            <text x="480" y="208.5" fill="#1e3a8a" fontSize="9.5" fontWeight="900" textAnchor="middle">
              {state.manualLockGear !== null ? 'M' : state.gearSelector === 'S' ? 'S' : 'A'}
            </text>
            <text x="462" y="256" fill="#ffffff" fontSize="9.5" fontWeight="800" fontFamily="Outfit, sans-serif" textAnchor="middle" opacity={brakeWarnOn ? 1 : 0.72}>
              {brakeWarnOn ? 'BRAKE' : 'R-MODE'}
            </text>
            <text x="514" y="256" fill="#bfdbfe" fontSize="8.5" fontWeight="700" textAnchor="middle">
              {brandModeOn ? 'LAUNCH' : `${Math.round(state.oilTempC)}°C`}
            </text>
          </g>

          {/* 3 RIGHT STACKED SILVER PODS */}
          <g transform="translate(650, 108)">
            <circle cx="0" cy="0" r="52" fill="#111318" stroke="url(#gtrSilverRing)" strokeWidth="6.5" />
            <g opacity={mfdRelOpacity}>
              <circle cx="0" cy="0" r="35" fill={isPowered ? 'url(#gtrBlueLcd)' : '#0f172a'} stroke="#60a5fa" strokeWidth="1" />
              <SevenSegDigits
                value={isPowered ? gearLabel : ''}
                xRight={15}
                yTop={-22}
                digitH={44}
                digitW={26}
                gap={4}
                slots={1}
                litColor="#f8fafc"
                ghostColor={isPowered ? '#1e40af' : '#172554'}
                skewDeg={-5}
              />
            </g>
          </g>

          <g>
            <circle cx="650" cy="224" r="52" fill="#0d0f14" stroke="url(#gtrSilverRing)" strokeWidth="6.5" />
            {renderArcTicks(650, 224, 42, 100, 12.5, 4, 110, 135, 100, '#ffffff', '#ef4444', 8, 4.5, 'gtrFuel')}
            <text x="650" y="191" fill="#f8fafc" fontSize="11.5" fontWeight="700">F</text>
            <text x="645" y="264" fill={lowFuelOn ? '#ef4444' : '#f8fafc'} fontSize="11.5" fontWeight="700">E</text>
            <g transform="translate(622, 218)" fill="#f8fafc">
              <rect x="0" y="0" width="8" height="10" rx="1" />
              <rect x="1.5" y="1.8" width="5" height="3.2" fill="#0d0f14" />
            </g>
          </g>

          <g>
            <circle cx="772" cy="166" r="52" fill="#0d0f14" stroke="url(#gtrSilverRing)" strokeWidth="6.5" />
            {renderArcTicks(772, 166, 42, 100, 12.5, 4, 87, 135, 100, '#ffffff', '#ef4444', 8, 4.5, 'gtrTemp')}
            <text x="772" y="133" fill={highTempOn ? '#ef4444' : '#f8fafc'} fontSize="11.5" fontWeight="700">H</text>
            <text x="767" y="206" fill="#f8fafc" fontSize="11.5" fontWeight="700">C</text>
            <g transform="translate(742, 161)" stroke={highTempOn ? '#ef4444' : '#f8fafc'} fill="none" strokeWidth="1.2">
              <line x1="6" y1="0" x2="6" y2="8" />
              <circle cx="6" cy="9.5" r="1.8" fill={highTempOn ? '#ef4444' : '#f8fafc'} />
              <path d="M1 12 Q4 10.5 6 12 Q8 13.5 11 12" />
            </g>
          </g>
        </g>

        <g transform="translate(76, 286)" opacity={props.tailLampOn ? 1 : 0.14}>
          <path d="M6 4 C3.5 4 2 5.5 2 7.5 C2 9.5 3.5 11 6 11 Z" fill="#4ade80" />
          <path d="M10 4 C12.5 4 14 5.5 14 7.5 C14 9.5 12.5 11 10 11 Z" fill="#4ade80" />
        </g>

        <g style={{ opacity: effNeedleOpacity }}>
          {renderClusterNeedle(194, 180, spdAngle, 92, '#ff3b1f', '#18181b', '#71717a', 20, isPowered, 2.8, 1.0, spdVelDeg)}
          {renderClusterNeedle(444, 166, rpmAngle, 106, '#ff3b1f', '#18181b', '#71717a', 24, isPowered, 3.0, 1.0, rpmVelDeg)}
          {renderClusterNeedle(650, 224, fuelAngle, 34, '#ff3b1f', '#18181b', '#71717a', 8, isPowered, 2.0, 0.8)}
          {renderClusterNeedle(772, 166, tempAngle, 34, '#ff3b1f', '#18181b', '#71717a', 8, isPowered, 2.0, 0.8)}
        </g>

        <ClusterOemTelltales props={props} y={311} />
      </>
    );
  }

  // ===========================================================================
  // 3. 1998 TOYOTA SUPRA RZ (A80) — CHAMPAGNE PLATE + AMBER-GOLD NIGHT BACKLIGHT
  // ===========================================================================
  if (variant === '2JZ-GTE') {
    const maxSupraSpd = isMph ? 160 : 180;
    const spdStart = 128;
    const spdSweep = 256;
    const spdAngle = spdStart + (speedInUnit / maxSupraSpd) * spdSweep;
    const spdVelDeg = (speedUnitPerSec / maxSupraSpd) * spdSweep;
    const rpmStart = 162;
    const rpmSweep = 232;
    const rpmAngle = rpmStart + (Math.max(0, displayRpm) / 8000) * rpmSweep;
    const rpmVelDeg = (nm.rpmPerSec / 8000) * rpmSweep;
    const rawBoostBar = Math.max(-0.98, Math.min(2.6, displayedBoostPsi * 0.0689476));
    const boostAngle = 135 + ((rawBoostBar + 1.0) / 2.5) * 270;
    const boostVelDeg = ((nm.boostPsiPerSec * 0.0689476) / 2.5) * 270;
    const tempAngle = 135 + tempFrac * 90;
    const fuelAngle = 135 + effectiveFuel * 90;
    const shiftBeacon = isPowered && (bulbCheck || state.rpm >= 6800);

    const supInk = dashLightsOn ? '#ff9f2e' : '#fef3c7';
    const supNum = dashLightsOn ? '#ffb84d' : '#fef3c7';
    const supFilter = dashLightsOn ? 'url(#dashGlowAmber)' : undefined;

    return (
      <>
        <defs>
          <linearGradient id="supraChampagnePlate" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={dashLightsOn ? '#736f65' : '#969084'} />
            <stop offset="50%" stopColor={dashLightsOn ? '#5c5850' : '#7b766c'} />
            <stop offset="100%" stopColor={dashLightsOn ? '#434039' : '#5e5a51'} />
          </linearGradient>
          <radialGradient id="supraPodBg" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor={dashLightsOn ? '#211c16' : '#1e2127'} />
            <stop offset="80%" stopColor="#0f1115" />
            <stop offset="100%" stopColor="#07080a" />
          </radialGradient>
        </defs>

        <path
          d="M 16 205 C 24 85, 115 36, 250 38 C 325 39, 365 24, 446 24 C 527 24, 575 39, 710 42 C 835 44, 895 110, 902 225 C 906 278, 845 314, 735 312 C 635 310, 560 278, 446 278 C 332 278, 235 310, 128 312 C 42 314, 12 270, 16 205 Z"
          fill="url(#supraChampagnePlate)"
          stroke="#4b4840"
          strokeWidth="2.5"
        />

        <g>
          <polygon
            points="286,76 298,68 298,73 308,73 308,79 298,79 298,84"
            fill="#22c55e"
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleTurn?.('LEFT');
            }}
            opacity={leftTurnOn ? 1 : 0.25}
          />
          <polygon
            points="606,76 594,68 594,73 584,73 584,79 594,79 594,84"
            fill="#22c55e"
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleTurn?.('RIGHT');
            }}
            opacity={rightTurnOn ? 1 : 0.25}
          />
        </g>

        <g style={{ opacity: effDialOpacity }}>
          {/* POD 1: 0..180 km/h SPEEDO */}
          <circle cx="168" cy="180" r="109" fill="none" stroke="#181a1f" strokeWidth="6" opacity="0.55" />
          <circle cx="168" cy="180" r="104" fill="url(#supraPodBg)" stroke="#2c2f36" strokeWidth="5.5" />
          <g filter={supFilter}>
            {renderArcTicks(168, 180, 94, maxSupraSpd, 5, 4, maxSupraSpd + 10, spdStart, spdSweep, supInk, '#ef4444', 11, 5.5, 'supSpd')}
            {renderArcNumbers(168, 180, 69, maxSupraSpd, 20, 1, maxSupraSpd + 10, spdStart, spdSweep, supNum, '#f87171', 13, 'supSpdN')}
          </g>
          <g
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleOdoMode();
            }}
          >
            <rect x="132" y="140" width="72" height="15" rx="2" fill="#090a0d" stroke="#3f3f46" strokeWidth="0.9" />
            <text x="168" y="151" fill={dashLightsOn ? '#fbbf24' : '#f8fafc'} fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="middle" letterSpacing="0.08em">
              {Math.floor(state.odometerKm).toString().padStart(6, '0')}
            </text>
            <rect x="140" y="208" width="56" height="15" rx="2" fill="#090a0d" stroke="#3f3f46" strokeWidth="0.9" />
            <text x="168" y="219" fill="#fde68a" fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
              {state.odoMode === 'TRIP B' ? state.tripBKm.toFixed(1) : state.tripAKm.toFixed(1)}
            </text>
          </g>
          <text x="204" y="246" fill={supInk} fontSize="9.5" fontWeight="700">{isMph ? 'mph' : 'km/h'}</text>

          {/* POD 2: 0..8 TACHOMETER */}
          <circle cx="446" cy="162" r="121" fill="none" stroke="#181a1f" strokeWidth="6" opacity="0.55" />
          <circle cx="446" cy="162" r="116" fill="url(#supraPodBg)" stroke="#2c2f36" strokeWidth="6.5" />
          <path d={arcPath(446, 162, 102, rpmStart + (6.8 / 8) * rpmSweep, rpmStart + rpmSweep)} fill="none" stroke="#ef4444" strokeWidth="4.5" />
          <g filter={supFilter}>
            {renderArcTicks(446, 162, 104, 8000, 250, 4, 6800, rpmStart, rpmSweep, supInk, '#ef4444', 12, 6, 'supRpm')}
            {renderArcNumbers(446, 162, 76, 8000, 1000, 1000, 6800, rpmStart, rpmSweep, supNum, '#ef4444', 17.5, 'supRpmN')}
            <text x="446" y="198" fill={supInk} fontSize="8.5" fontWeight="600" textAnchor="middle">×1000r/min</text>
          </g>
          <circle
            cx="422"
            cy="232"
            r="12"
            fill={shiftBeacon ? '#facc15' : '#854d0e'}
            stroke="#ca8a04"
            strokeWidth="1.2"
            filter={shiftBeacon ? 'url(#telltaleGlow)' : undefined}
          />
          <circle cx="454" cy="235" r="6" fill={brandModeOn ? '#22c55e' : '#181a1f'} stroke="#3f3f46" strokeWidth="1" />

          {/* 3 RIGHT MINI PODS */}
          <g filter={supFilter}>
            <circle cx="718" cy="108" r="50" fill="url(#supraPodBg)" stroke="#2c2f36" strokeWidth="5" />
            {renderArcTicks(718, 108, 41, 100, 16.6, 3, 82, 135, 90, supInk, '#ef4444', 7, 4, 'supTmp')}
            <text x="718" y="82" fill={highTempOn ? '#ef4444' : supNum} fontSize="9.5" fontWeight="700" textAnchor="middle">H</text>
            <text x="690" y="138" fill={supNum} fontSize="9.5" fontWeight="700">C</text>
          </g>
          <g filter={supFilter}>
            <circle cx="640" cy="214" r="50" fill="url(#supraPodBg)" stroke="#2c2f36" strokeWidth="5" />
            {renderArcTicks(640, 214, 41, 100, 16.6, 3, 110, 135, 90, supInk, '#ef4444', 7, 4, 'supFuel')}
            <text x="640" y="188" fill={supNum} fontSize="9.5" fontWeight="700" textAnchor="middle">F</text>
            <text x="612" y="244" fill={lowFuelOn ? '#ef4444' : supNum} fontSize="9.5" fontWeight="700">E</text>
          </g>
          <g filter={supFilter}>
            <circle cx="782" cy="214" r="50" fill="url(#supraPodBg)" stroke="#2c2f36" strokeWidth="5" />
            {renderArcTicks(782, 214, 41, 2.5, 0.25, 2, 2.0, 135, 270, supInk, '#f59e0b', 7, 4, 'supBst')}
            <text x="782" y="187" fill="#f59e0b" fontSize="8" fontWeight="800" textAnchor="middle">TURBO</text>
          </g>
        </g>

        <path d="M 210 326 A 270 115 0 0 1 682 326" fill="#23252a" stroke="#3f434d" strokeWidth="2.2" />
        <g
          transform="translate(446, 272)"
          className="cursor-pointer"
          onPointerDown={onStalkDown}
          onPointerUp={onStalkUp}
          onPointerLeave={onStalkCancel}
          onPointerCancel={onStalkCancel}
        >
          <title>Tap: switch ODO / Trip A / Trip B · Hold 0.5s: reset active Trip</title>
          <rect x="-17" y="-10" width="34" height="20" rx="5" fill="#18181b" stroke={stalkPressed ? '#f59e0b' : '#4b5563'} strokeWidth="1.5" />
          <circle cx="0" cy="0" r="4" fill="#cbd5e1" />
        </g>

        <g style={{ opacity: effNeedleOpacity }}>
          {renderClusterNeedle(168, 180, spdAngle, 80, '#fb923c', '#18181b', '#52525b', 18, isPowered || dashLightsOn, 2.5, 0.9, spdVelDeg)}
          {renderClusterNeedle(446, 162, rpmAngle, 90, '#fb923c', '#18181b', '#52525b', 20, isPowered || dashLightsOn, 2.6, 0.9, rpmVelDeg)}
          {renderClusterNeedle(718, 108, tempAngle, 32, '#fb923c', '#18181b', '#52525b', 7, isPowered || dashLightsOn, 1.9, 0.7)}
          {renderClusterNeedle(640, 214, fuelAngle, 32, '#fb923c', '#18181b', '#52525b', 7, isPowered || dashLightsOn, 1.9, 0.7)}
          {renderClusterNeedle(782, 214, boostAngle, 32, '#fb923c', '#18181b', '#52525b', 7, isPowered || dashLightsOn, 1.9, 0.7, boostVelDeg)}
        </g>

        <ClusterOemTelltales props={props} y={311} />
      </>
    );
  }

  // ===========================================================================
  // 4. SUBARU IMPREZA WRX STI — SCALLOPED 3-DOME CLUSTER + NIGHT BACKLIGHT
  // ===========================================================================
  if (variant === 'EJ257-BOXER') {
    const maxStiSpd = isMph ? 120 : 240;
    const spdAngle = 135 + (speedInUnit / maxStiSpd) * 270;
    const spdVelDeg = (speedUnitPerSec / maxStiSpd) * 270;
    const rpmAngle = 135 + (Math.max(0, displayRpm) / 8000) * 270;
    const rpmVelDeg = (nm.rpmPerSec / 8000) * 270;
    const fuelAngle = 228 - effectiveFuel * 96;
    const tempAngle = -48 + (1 - tempFrac) * 96;
    const revLightOn = isPowered && (bulbCheck || state.rpm >= 6600);
    const stiInk = '#f8fafc';
    const stiLcdBg = '#7c877c';

    return (
      <>
        <path
          d="M 52 288 C 28 190, 58 84, 184 72 C 254 66, 286 58, 332 40 C 402 14, 518 14, 588 40 C 634 58, 666 66, 736 72 C 862 84, 892 190, 868 288 C 845 316, 720 318, 666 286 L 254 286 C 200 318, 75 316, 52 288 Z"
          fill="#111317"
          stroke="#64748b"
          strokeWidth="2.5"
        />

        <g>
          <polygon
            points="324,52 336,45 336,49 345,49 345,55 336,55 336,59"
            fill="#4ade80"
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleTurn?.('LEFT');
            }}
            opacity={leftTurnOn ? 1 : isPowered ? 0.1 : 0.03}
          />
          <polygon
            points="596,52 584,45 584,49 575,49 575,55 584,55 584,59"
            fill="#4ade80"
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleTurn?.('RIGHT');
            }}
            opacity={rightTurnOn ? 1 : isPowered ? 0.1 : 0.03}
          />
          <g transform="translate(451, 32)" opacity={highBeamOn ? 1 : isPowered ? 0.08 : 0.025}>
            <path d="M10 3 C14 3 17 5 17 7.5 C17 10 14 12 10 12 Z" fill="#38bdf8" />
            <line x1="2" y1="4.5" x2="8" y2="4.5" stroke="#38bdf8" strokeWidth="1.4" />
            <line x1="2" y1="7.5" x2="8" y2="7.5" stroke="#38bdf8" strokeWidth="1.4" />
            <line x1="2" y1="10.5" x2="8" y2="10.5" stroke="#38bdf8" strokeWidth="1.4" />
          </g>
        </g>

        <g style={{ opacity: effDialOpacity }}>
          {/* LEFT POD */}
          <circle cx="206" cy="184" r="100" fill="#090a0e" stroke="#272c36" strokeWidth="3.5" />
          {Array.from({ length: 7 }).map((_, i) => {
            const ang = 132 + (i / 6) * 96;
            const p1 = polar(166, 186, 46, ang);
            const p2 = polar(166, 186, i % 3 === 0 ? 36 : 40, ang);
            return <line key={`sti-fl-${i}`} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={i === 0 ? '#ef4444' : stiInk} strokeWidth={i % 3 === 0 ? 2 : 1.1} />;
          })}
          <text x="148" y="138" fill="#cbd5e1" fontSize="7" fontWeight="700">FUEL DOOR ▶</text>
          <text x="160" y="156" fill={stiInk} fontSize="13" fontWeight="700">F</text>
          <text x="154" y="232" fill={lowFuelOn ? '#ef4444' : stiInk} fontSize="13" fontWeight="700">E</text>
          <g transform="translate(144, 182)" fill="#e2e8f0">
            <rect x="0" y="0" width="8" height="10" rx="1" />
            <rect x="1.5" y="1.8" width="5" height="3.2" fill="#090a0e" />
          </g>

          <rect x="195" y="102" width="22" height="132" rx="4" fill="#181c22" stroke="#2a303b" strokeWidth="1" />
          {(() => {
            const stiGears =
              state.transmissionType === '6AT' || state.transmissionType === 'DSG6'
                ? ['P', 'R', 'N', 'D', 'S']
                : state.transmissionType === 'CVT'
                ? ['P', 'R', 'N', 'D', 'S', 'B']
                : ['P', 'R', 'N', 'D', '3', '2', '1'];
            const stepY = stiGears.length === 5 ? 24 : stiGears.length === 6 ? 20 : 17.5;
            const startY = stiGears.length === 5 ? 122 : stiGears.length === 6 ? 119 : 117;
            return stiGears.map((g, i) => {
              const active =
                g === state.gearSelector ||
                (state.actualGear > 0 && state.actualGear <= 3 && g === String(state.actualGear));
              return (
                <text
                  key={`sti-g-${g}`}
                  x="206"
                  y={startY + i * stepY}
                  fill={active && isPowered ? (g === 'R' ? '#fb923c' : '#4ade80') : '#64748b'}
                  fontSize="12"
                  fontWeight="800"
                  fontFamily="Outfit, sans-serif"
                  textAnchor="middle"
                >
                  {g}
                </text>
              );
            });
          })()}

          <rect x="180" y="242" width="52" height="18" rx="2" fill={stiLcdBg} stroke="#1e2420" strokeWidth="1" />
          <text x="206" y="254.5" fill="#111812" fontSize="9.5" fontWeight="800" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
            {isPowered ? (state.diffLocked ? 'LOCK' : gearLabel) : ''}
          </text>

          {Array.from({ length: 7 }).map((_, i) => {
            const ang = -48 + (i / 6) * 96;
            const p1 = polar(246, 186, 46, ang);
            const p2 = polar(246, 186, i % 3 === 0 ? 36 : 40, ang);
            return <line key={`sti-tp-${i}`} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={i === 0 ? '#ef4444' : stiInk} strokeWidth={i % 3 === 0 ? 2 : 1.1} />;
          })}
          <text x="256" y="156" fill={highTempOn ? '#ef4444' : stiInk} fontSize="13" fontWeight="700">H</text>
          <text x="258" y="232" fill={stiInk} fontSize="13" fontWeight="700">C</text>

          {/* CENTER HERO POD */}
          <circle cx="460" cy="158" r="116" fill="#090a0e" stroke="#2d3340" strokeWidth="4" />
          {renderArcTicks(460, 158, 106, maxStiSpd, isMph ? 5 : 10, 2, maxStiSpd + 10, 135, 270, stiInk, '#ef4444', 11, 5.5, 'stiMph')}
          {renderArcNumbers(460, 158, 82, maxStiSpd, isMph ? 10 : 20, 1, maxStiSpd + 10, 135, 270, stiInk, '#ef4444', isMph ? 14.5 : 12.5, 'stiMphN')}
          {(isMph ? [20, 40, 60, 80, 100, 120, 140, 160, 180] : [20, 40, 60, 80, 100, 120, 140]).map((sec) => {
            const ang = isMph ? 135 + (sec / 193) * 270 : 135 + ((sec * 1.60934) / 240) * 270;
            const p = polar(460, 158, 56, ang);
            return (
              <text key={`sti-sec-${sec}`} x={p.x} y={p.y + 3} fill="#cbd5e1" fontSize="8.5" fontWeight="700" textAnchor="middle">
                {sec}
              </text>
            );
          })}
          <text x="498" y="216" fill="#94a3b8" fontSize="8.5" fontWeight="700">{isMph ? 'km/h' : 'mph'}</text>
          <text x="528" y="240" fill="#e2e8f0" fontSize="9.5" fontWeight="700">{isMph ? 'MPH' : 'KM/H'}</text>

          <g
            className="cursor-pointer touch-none"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              onToggleOdoMode();
            }}
          >
            <rect x="424" y="226" width="72" height="22" rx="2.5" fill={stiLcdBg} stroke="#1e2420" strokeWidth="1.2" />
            <text x="460" y="241" fill="#111812" fontSize="11.5" fontWeight="800" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
              {isPowered ? odoValueText.trim() : ''}
            </text>
          </g>

          {/* RIGHT POD */}
          <circle cx="714" cy="184" r="100" fill="#090a0e" stroke="#272c36" strokeWidth="3.5" />
          <path d={arcPath(714, 184, 90, 135 + (7 / 8) * 270, 405)} fill="none" stroke="#ef4444" strokeWidth="3.5" />
          {renderArcTicks(714, 184, 92, 8000, 250, 4, 7000, 135, 270, stiInk, '#ef4444', 11, 5.5, 'stiRpm')}
          {renderArcNumbers(714, 184, 66, 8000, 1000, 1000, 7000, 135, 270, stiInk, '#ef4444', 15, 'stiRpmN')}
          <text x="714" y="146" fill="#cbd5e1" fontSize="8.5" fontWeight="700" textAnchor="middle">×1000r/min</text>
          <text x="714" y="244" fill="#cbd5e1" fontSize="9.5" fontWeight="800" textAnchor="middle" letterSpacing="0.18em">
            IMPREZA <tspan fill="#f43f5e">STI</tspan>
          </text>
          <circle cx="714" cy="222" r="4.5" fill={revLightOn ? '#ef4444' : '#261418'} filter={revLightOn ? 'url(#redNeedleGlow)' : undefined} />
        </g>

        <g
          transform="translate(612, 268)"
          className="cursor-pointer"
          onPointerDown={onStalkDown}
          onPointerUp={onStalkUp}
          onPointerLeave={onStalkCancel}
          onPointerCancel={onStalkCancel}
        >
          <title>Tap: switch ODO / Trip A / Trip B · Hold 0.5s: reset active Trip</title>
          <circle cx="0" cy="0" r="8" fill="#181c24" stroke={stalkPressed ? '#ef4444' : '#64748b'} strokeWidth="1.5" />
          <circle cx="0" cy="0" r="3" fill="#cbd5e1" />
        </g>

        <g style={{ opacity: effNeedleOpacity }}>
          {renderClusterNeedle(166, 186, fuelAngle, 35, '#ef4444', '#14161a', '#475569', 8, isPowered, 2.0, 0.8)}
          {renderClusterNeedle(246, 186, tempAngle, 35, '#ef4444', '#14161a', '#475569', 8, isPowered, 2.0, 0.8)}
          {renderClusterNeedle(460, 158, spdAngle, 94, '#ef4444', '#14161a', '#475569', 22, isPowered, 2.8, 0.9, spdVelDeg)}
          {renderClusterNeedle(714, 184, rpmAngle, 80, '#ef4444', '#14161a', '#475569', 20, isPowered, 2.6, 0.9, rpmVelDeg)}
        </g>

        <ClusterOemTelltales props={props} y={311} />
      </>
    );
  }

  // ===========================================================================
  // 5. MAZDA RX-7 (FD3S) — UNIFIED OEM CHARCOAL 5-POD + MAZDA AMBER NIGHT BACKLIGHT
  // ===========================================================================
  const rxRpmStart = 140;
  const rxRpmSweep = 235;
  const rxRpmAngle = rxRpmStart + (Math.max(0, displayRpm) / 9000) * rxRpmSweep;
  const rxRpmVelDeg = (nm.rpmPerSec / 9000) * rxRpmSweep;
  const maxRxSpd = isMph ? 160 : 180;
  const rxSpdAngle = 135 + (speedInUnit / maxRxSpd) * 270;
  const rxSpdVelDeg = (speedUnitPerSec / maxRxSpd) * 270;
  const rxFuelNeedle = 105 + effectiveFuel * 150;
  const rxTempNeedle = 145 + tempFrac * 70;
  const rxBoostScaled = Math.max(-75, Math.min(105, displayedBoostPsi * 4.8));
  const rxBoostNeedle = 180 + (rxBoostScaled / 70) * 58;
  const rxBoostVelDeg = ((nm.boostPsiPerSec * 4.8) / 70) * 58;
  const rxBuzzerLit = isPowered && (bulbCheck || state.rpm >= 8200);

  const rxDarkInk = dashLightsOn ? '#ff8b3d' : '#f8fafc';
  const rxDarkNum = dashLightsOn ? '#ffa054' : '#f8fafc';
  const rxAmberGlow = dashLightsOn ? 'url(#dashGlowAmber)' : undefined;

  return (
    <>
      <defs>
        <linearGradient id="rx7CharcoalDash" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#35383f" />
          <stop offset="50%" stopColor="#26282e" />
          <stop offset="100%" stopColor="#16181c" />
        </linearGradient>
        <radialGradient id="rx7GunmetalDial" cx="50%" cy="46%" r="58%">
          <stop offset="0%" stopColor={dashLightsOn ? '#272a32' : '#2c3039'} />
          <stop offset="72%" stopColor={dashLightsOn ? '#1b1d23' : '#1f222a'} />
          <stop offset="100%" stopColor="#121419" />
        </radialGradient>
      </defs>

      <path
        d="M 16 310 C 28 135, 130 22, 460 18 C 790 22, 892 135, 904 310 Z"
        fill="url(#rx7CharcoalDash)"
        stroke="#4b5563"
        strokeWidth="2"
      />
      <rect x="34" y="246" width="102" height="18" rx="7" fill="#181a1f" stroke="#2c303a" strokeWidth="1.5" />
      <circle cx="24" cy="292" r="24" fill="#181a1f" stroke="#64748b" strokeWidth="3" />
      <rect x="816" y="246" width="84" height="22" rx="9" fill="#1b1d23" stroke="#475569" strokeWidth="1.4" />
      <rect x="866" y="248" width="14" height="18" fill="#991b1b" opacity="0.65" />

      <g>
        <polygon
          points="324,84 338,74 338,80 350,80 350,88 338,88 338,94"
          fill="#4ade80"
          stroke="#14532d"
          strokeWidth="1"
          className="cursor-pointer touch-none"
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.preventDefault();
            onToggleTurn?.('LEFT');
          }}
          opacity={leftTurnOn ? 1 : 0.35}
        />
        <polygon
          points="622,84 608,74 608,80 596,80 596,88 608,88 608,94"
          fill="#4ade80"
          stroke="#14532d"
          strokeWidth="1"
          className="cursor-pointer touch-none"
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.preventDefault();
            onToggleTurn?.('RIGHT');
          }}
          opacity={rightTurnOn ? 1 : 0.35}
        />
        <g transform="translate(461, 28)" opacity={highBeamOn ? 1 : 0.14}>
          <path d="M10 3 C14 3 17 5 17 7.5 C17 10 14 12 10 12 Z" fill="#38bdf8" />
          <line x1="2" y1="4.5" x2="8" y2="4.5" stroke="#38bdf8" strokeWidth="1.4" />
          <line x1="2" y1="7.5" x2="8" y2="7.5" stroke="#38bdf8" strokeWidth="1.4" />
          <line x1="2" y1="10.5" x2="8" y2="10.5" stroke="#38bdf8" strokeWidth="1.4" />
        </g>
      </g>

      <g style={{ opacity: effDialOpacity }}>
        {/* 1. FAR-LEFT FUEL POD */}
        <circle cx="106" cy="184" r="52" fill="url(#rx7GunmetalDial)" stroke="#9ca3af" strokeWidth="4" />
        <circle cx="106" cy="184" r="47" fill="none" stroke="#111318" strokeWidth="1.8" />
        <g filter={rxAmberGlow}>
          {renderArcTicks(106, 184, 42, 100, 12.5, 4, 110, 105, 150, rxDarkInk, '#ef4444', 6.5, 3.8, 'rxFuel')}
          <text x="106" y="156" fill={rxDarkNum} fontSize="10" fontWeight="700" textAnchor="middle">F</text>
          <text x="80" y="187" fill={rxDarkNum} fontSize="9" fontWeight="700" textAnchor="middle">1/2</text>
          <text x="106" y="218" fill={rxDarkNum} fontSize="10" fontWeight="700" textAnchor="middle">E</text>
        </g>
        <circle cx="114" cy="204" r="3.6" fill={lowFuelOn ? '#fbbf24' : '#451a03'} />

        {/* 2. UPPER-INNER BOOST POD */}
        <circle cx="228" cy="134" r="54" fill="url(#rx7GunmetalDial)" stroke="#9ca3af" strokeWidth="4" />
        <circle cx="228" cy="134" r="49" fill="none" stroke="#111318" strokeWidth="1.8" />
        <g filter={rxAmberGlow}>
          {renderArcTicks(228, 134, 44, 140, 17.5, 4, 150, 122, 116, rxDarkInk, '#ef4444', 6.5, 3.8, 'rxBst')}
          <text x="218" y="106" fill={rxDarkNum} fontSize="7.2" fontWeight="700" textAnchor="middle">+70</text>
          <text x="252" y="106" fill={rxDarkNum} fontSize="6.5" fontWeight="700" textAnchor="middle">×10mmHg</text>
          <text x="198" y="137" fill={rxDarkNum} fontSize="8.5" fontWeight="700">0</text>
          <text x="218" y="164" fill={rxDarkNum} fontSize="7.5" fontWeight="700" textAnchor="middle">-70</text>
          <text x="244" y="168" fill={rxDarkNum} fontSize="6.8" fontWeight="800" textAnchor="middle">BOOST</text>
        </g>

        {/* 3. LOWER-INNER COOLANT POD */}
        <circle cx="254" cy="224" r="46" fill="url(#rx7GunmetalDial)" stroke="#9ca3af" strokeWidth="3.5" />
        <circle cx="254" cy="224" r="41.5" fill="none" stroke="#111318" strokeWidth="1.6" />
        <g filter={rxAmberGlow}>
          {renderArcTicks(254, 224, 37, 100, 16.6, 3, 82, 145, 70, rxDarkInk, '#ef4444', 6, 3.5, 'rxTmp')}
          <text x="234" y="206" fill={highTempOn ? '#ef4444' : rxDarkNum} fontSize="9.5" fontWeight="700" textAnchor="middle">H</text>
          <text x="234" y="252" fill={rxDarkNum} fontSize="9.5" fontWeight="700" textAnchor="middle">C</text>
          <text x="272" y="205" fill={highTempOn ? '#ef4444' : rxDarkInk} fontSize="5.4" fontWeight="700" textAnchor="middle">ADD</text>
          <text x="272" y="211" fill={highTempOn ? '#ef4444' : rxDarkInk} fontSize="4.8" fontWeight="700" textAnchor="middle">COOLANT</text>
        </g>

        {/* 4. CENTER-RIGHT HERO GUNMETAL TACHOMETER */}
        <circle cx="468" cy="148" r="104" fill="url(#rx7GunmetalDial)" stroke="#9ca3af" strokeWidth="4.5" />
        <circle cx="468" cy="148" r="97" fill="none" stroke="#111318" strokeWidth="2.5" />
        <path d={ringBandPath(468, 148, 82, 95, rxRpmStart + (8 / 9) * rxRpmSweep, rxRpmStart + rxRpmSweep)} fill="#dc2626" fillOpacity="0.88" />
        <g filter={rxAmberGlow}>
          {renderArcTicks(468, 148, 94, 9000, 250, 4, 8000, rxRpmStart, rxRpmSweep, rxDarkInk, '#fef2f2', 10.5, 5, 'rxRpm')}
          {renderArcNumbers(468, 148, 69, 9000, 1000, 1000, 8000, rxRpmStart, rxRpmSweep, rxDarkNum, '#fecaca', 15.5, 'rxRpmN')}
          <text x="468" y="116" fill={rxDarkNum} fontSize="9" fontWeight="700" textAnchor="middle">×1000r/min</text>
        </g>
        <circle cx="468" cy="196" r="2.6" fill="#090a0d" stroke="#52525b" strokeWidth="0.6" />
        {rxBuzzerLit && <circle cx="468" cy="214" r="4" fill="#ef4444" filter="url(#redNeedleGlow)" />}

        {/* 5. FAR-RIGHT MATCHED CHARCOAL 0..180 km/h SPEEDOMETER */}
        <circle cx="728" cy="168" r="102" fill="url(#rx7GunmetalDial)" stroke="#9ca3af" strokeWidth="4.5" />
        <circle cx="728" cy="168" r="95" fill="none" stroke="#111318" strokeWidth="2.5" />
        <g filter={rxAmberGlow}>
          {renderArcTicks(728, 168, 92, maxRxSpd, 5, 4, maxRxSpd + 10, 135, 270, rxDarkInk, '#ef4444', 10, 4.8, 'rxSpd')}
          {renderArcNumbers(728, 168, 66, maxRxSpd, 20, 1, maxRxSpd + 10, 135, 270, rxDarkNum, '#fecaca', 12.5, 'rxSpdN')}
          <text x="728" y="134" fill={rxDarkNum} fontSize="9" fontWeight="800" textAnchor="middle">{isMph ? 'mph' : 'km/h'}</text>
        </g>

        <g
          className="cursor-pointer touch-none"
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.preventDefault();
            onToggleOdoMode();
          }}
        >
          <rect x="684" y="208" width="88" height="22" rx="2.5" fill={dashLightsOn ? '#2d1910' : '#1f1410'} stroke={dashLightsOn ? '#f97316' : '#475569'} strokeWidth="1.2" />
          <text x="728" y="218" fill="#fb923c" fontSize="9" fontWeight="800" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
            {isPowered ? Math.floor(state.odometerKm).toString().padStart(6, '0') : ''}
          </text>
          <text x="728" y="227" fill="#fdba74" fontSize="8" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
            {isPowered ? `${state.odoMode} ${state.odoMode === 'TRIP B' ? state.tripBKm.toFixed(1) : state.tripAKm.toFixed(1)}` : ''}
          </text>
        </g>
      </g>

      <path d="M 140 326 A 340 120 0 0 1 780 326" fill="#1e2026" stroke="#3f434d" strokeWidth="3" />

      <g
        transform="translate(868, 224)"
        className="cursor-pointer"
        onPointerDown={onStalkDown}
        onPointerUp={onStalkUp}
        onPointerLeave={onStalkCancel}
        onPointerCancel={onStalkCancel}
      >
        <title>Tap: switch ODO / Trip A / Trip B · Hold 0.5s: reset active Trip</title>
        <circle cx="0" cy="0" r="8" fill="#18181b" stroke={stalkPressed ? '#ef4444' : '#9ca3af'} strokeWidth="1.5" />
      </g>

      <g style={{ opacity: effNeedleOpacity }}>
        {renderClusterNeedle(106, 184, rxFuelNeedle, 32, '#ef4444', '#18181b', '#52525b', 8, isPowered || dashLightsOn, 2.0, 0.8)}
        {renderClusterNeedle(228, 134, rxBoostNeedle, 34, '#ef4444', '#18181b', '#52525b', 8, isPowered || dashLightsOn, 2.0, 0.8, rxBoostVelDeg)}
        {renderClusterNeedle(254, 224, rxTempNeedle, 28, '#ef4444', '#18181b', '#52525b', 7, isPowered || dashLightsOn, 1.8, 0.7)}
        {renderClusterNeedle(468, 148, rxRpmAngle, 82, '#ef4444', '#18181b', '#52525b', 18, isPowered || dashLightsOn, 2.6, 0.9, rxRpmVelDeg)}
        {renderClusterNeedle(728, 168, rxSpdAngle, 78, '#ef4444', '#18181b', '#52525b', 18, isPowered || dashLightsOn, 2.6, 0.9, rxSpdVelDeg)}
      </g>

      <ClusterOemTelltales props={props} y={311} />
    </>
  );
};
