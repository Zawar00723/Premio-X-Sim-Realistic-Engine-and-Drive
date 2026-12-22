import React from 'react';
import { BrandClusterProps, arcPath, computeCoolantNormCH, polar, renderNeedleMotionTrails } from './ClusterPrimitives';
import { CorollaXliCluster } from './CorollaXliCluster';
import { EuroMuscleClusters } from './EuroMuscleClusters';
import { ExoticClusters } from './ExoticClusters';
import { JdmClusters } from './JdmClusters';
import { TruckClusters } from './TruckClusters';
import { BikeClusters } from './BikeClusters';

export type { BrandClusterProps };

export const BrandClusters: React.FC<BrandClusterProps> = (props) => {
  if (props.variant === '2NZ-FE') {
    return <CorollaXliCluster {...props} />;
  }

  if (props.variant === '1LR-V10' || props.variant === 'F140-V12') {
    return <ExoticClusters {...props} />;
  }

  if (
    props.variant === 'ACTROS-OM471' ||
    props.variant === 'VOLVO-D16' ||
    props.variant === 'SCANIA-V8' ||
    props.variant === 'CUMMINS-ISX' ||
    props.variant === 'MAN-TGX-D26'
  ) {
    return <TruckClusters {...props} />;
  }

  if (
    props.variant === 'CD70-SINGLE' ||
    props.variant === 'HARLEY-VTWIN' ||
    props.variant === 'HAYABUSA-1340' ||
    props.variant === 'R1-CROSSPLANE' ||
    props.variant === 'NINJA-ZX10R' ||
    props.variant === 'DUCATI-V4'
  ) {
    return <BikeClusters {...props} />;
  }

  if (
    props.variant === 'F20C-VTEC' ||
    props.variant === 'VR38-V6TT' ||
    props.variant === '2JZ-GTE' ||
    props.variant === 'EJ257-BOXER' ||
    props.variant === '13B-ROTARY'
  ) {
    return <JdmClusters {...props} />;
  }

  if (props.variant !== 'B16B-VTEC') {
    return <EuroMuscleClusters {...props} />;
  }

  const {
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
    tempClamped,
    odoValueText,
    checkEngineOn,
    oilWarnOn,
    batteryWarnOn,
    seatbeltWarnOn,
    brakeWarnOn,
    doorWarnOn,
    highTempOn,
    lowFuelOn,
    tailLampOn,
    highBeamOn,
    leftTurnOn,
    rightTurnOn,
    onToggleOdoMode,
    stalkPressed = false,
    onStalkDown,
    onStalkUp,
    onStalkCancel,
    onToggleSeatbelt,
    onToggleDoor,
    onToggleTurn,
  } = props;

  const absWarnOn = isPowered && (bulbCheck || state.absActive);
  const isMph = speedUnit === 'MPH';

  // ===========================================================================
  // 1. 1998 HONDA CIVIC TYPE R (EK9) — AUTHENTIC CARBON-BEZEL 3-DIAL CLUSTER
  // ===========================================================================
  {
    const nm = props.needleMotion ?? { rpmPerSec: 0, speedKmhPerSec: 0, boostPsiPerSec: 0 };
    // Left Tachometer (0..10 x1000 r/min): 136 deg -> 414 deg (278 deg sweep)
    const ekRpmClamped = Math.max(0, displayRpm);
    const ekRpmAngle = 136 + (ekRpmClamped / 10000) * 278;
    const ekRpmVelDeg = (nm.rpmPerSec / 10000) * 278;

    // Center Speedometer (0..180 km/h or 0..120 mph): 138 deg -> 381 deg (243 deg sweep)
    const ekMaxSpeed = isMph ? 120 : 180;
    const ekDispSpeed = isMph ? Math.max(0, displaySpeedKmh) * 0.621371 : Math.max(0, displaySpeedKmh);
    const ekSpeedAngle = 138 + (ekDispSpeed / ekMaxSpeed) * 243;
    const ekSpeedVelDeg = ((nm.speedKmhPerSec * (isMph ? 0.621371 : 1)) / ekMaxSpeed) * 243;

    // Right Dual Pod: Fuel (left inward arc) & Coolant Temp (right inward arc)
    const ekFuelAngle = 52 - effectiveFuel * 104; // E=52 deg (bottom-right) -> F=-52 deg (top-right)
    const ekTempAngle = 132 + computeCoolantNormCH(tempClamped) * 96;

    const vtecLit = isPowered && (bulbCheck || state.vtecEngaged);
    const shiftLit =
      isPowered && (bulbCheck || (state.brandModeActive && state.rpm >= 7900));

    // Continuous mechanical drum rolling fractions for EK9 6-digit ODO and 4-digit Trip (XXX.X)
    const odoSafe = Math.max(0, state.odometerKm) % 1000000;
    const odoDrumSpecs = [0, 1, 2, 3, 4, 5].map((i) => {
      const placePow = Math.pow(10, 5 - i);
      const scaled = odoSafe / placePow;
      const digit = Math.floor(scaled) % 10;
      const frac = scaled - Math.floor(scaled);
      // Least-significant drum turns continuously; higher drums carry smoothly on 9 -> 0
      const roll = i === 5 ? frac : frac >= 0.9 && Math.floor(scaled) % 10 === 9 ? (frac - 0.9) / 0.1 : 0;
      return { digit, nextDigit: (digit + 1) % 10, roll };
    });

    const tripVal = (state.odoMode === 'TRIP B' ? state.tripBKm : state.tripAKm) % 1000;
    const tripTenthsTotal = Math.max(0, tripVal) * 10;
    const tripDrumSpecs = [0, 1, 2, 3].map((i) => {
      const placePow = Math.pow(10, 3 - i);
      const scaled = tripTenthsTotal / placePow;
      const digit = Math.floor(scaled) % 10;
      const frac = scaled - Math.floor(scaled);
      const roll =
        i === 3
          ? frac
          : frac >= 0.9 && Math.floor(scaled) % 10 === 9
          ? (frac - 0.9) / 0.1
          : 0;
      return { digit, nextDigit: (digit + 1) % 10, roll };
    });

    const ekDashLightsOn =
      state.headlightMode === 'PARK' ||
      state.headlightMode === 'LOW' ||
      (state.headlightMode === 'AUTO' && isPowered);

    const ekNeedleColor = '#f5c528';
    const ekNeedleStroke = '#a16207';
    const ekNeedleSpine = '#fef08a';
    const ekDialFace = '#21242a';
    const ekDialBg = ekDashLightsOn ? 'url(#ek9DialNightGrad)' : 'url(#ek9DialGrad)';
    const ekDialOuterStroke = ekDashLightsOn ? '#6e1d22' : '#4c5360';
    const ekDialInnerStroke = ekDashLightsOn ? '#dc2626' : '#15181e';
    const ekInkColor = ekDashLightsOn ? '#ff4a32' : '#f1f5f9';
    const ekSubInkColor = ekDashLightsOn ? '#ff6248' : '#e2e8f0';
    const ekRedColor = ekDashLightsOn ? '#ff1f1f' : '#ef4444';
    const ekRedArcColor = ekDashLightsOn ? '#ff1a1a' : '#dc2626';
    const ekStripeColor = ekDashLightsOn ? '#ff7c60' : '#f1f5f9';
    const ekDashOpacity = state.isCranking
      ? dialOpacity
      : ekDashLightsOn
      ? 1
      : Math.max(0.58, dialOpacity);
    const ekNeedleOpacity = state.isCranking
      ? needleOpacity
      : ekDashLightsOn
      ? 1
      : Math.max(0.72, needleOpacity);

    const renderEkTelltalePod = (
      cx: number,
      cy: number,
      lit: boolean,
      glowColor: string,
      icon: React.ReactNode,
      onAction?: () => void,
      tooltip?: string
    ) => (
      <g
        transform={`translate(${cx}, ${cy})`}
        onPointerDown={
          onAction
            ? (e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                e.preventDefault();
                onAction();
              }
            : undefined
        }
        className={onAction ? 'cursor-pointer touch-none' : undefined}
      >
        {tooltip && <title>{tooltip}</title>}
        <circle
          cx="0"
          cy="0"
          r="11.5"
          fill={lit ? '#101216' : '#181b21'}
          stroke={lit ? glowColor : '#343a46'}
          strokeOpacity={lit ? 0.75 : 0.9}
          strokeWidth="1.2"
        />
        <g
          opacity={lit ? (state.isCranking ? 0.86 : 1) : 0.14}
          filter={lit ? 'url(#telltaleGlow)' : undefined}
        >
          {icon}
        </g>
      </g>
    );

    const ekRingSector = (
      cx: number,
      cy: number,
      rIn: number,
      rOut: number,
      startDeg: number,
      endDeg: number
    ) => {
      const p1 = polar(cx, cy, rOut, startDeg);
      const p2 = polar(cx, cy, rOut, endDeg);
      const p3 = polar(cx, cy, rIn, endDeg);
      const p4 = polar(cx, cy, rIn, startDeg);
      const large = endDeg - startDeg <= 180 ? '0' : '1';
      return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${rOut} ${rOut} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)} A ${rIn} ${rIn} 0 ${large} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)} Z`;
    };

    const redlineStartDeg = 136 + (8.4 / 10) * 278; // 369.52 deg
    const redlineEndDeg = 414;

    return (
      <>
        <defs>
          <pattern id="ek9CarbonWeave" width="10" height="10" patternUnits="userSpaceOnUse">
            <rect width="10" height="10" fill="#1e2228" />
            <rect x="0" y="0" width="5" height="5" fill="#2d323b" />
            <rect x="5" y="5" width="5" height="5" fill="#2d323b" />
            <rect x="1" y="1" width="3" height="3" fill="#3b414c" fillOpacity="0.65" />
            <rect x="6" y="6" width="3" height="3" fill="#3b414c" fillOpacity="0.65" />
          </pattern>
          <linearGradient id="ek9HoodGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1f232a" />
            <stop offset="45%" stopColor="#121419" />
            <stop offset="100%" stopColor="#0a0c10" />
          </linearGradient>
          <radialGradient id="ek9DialGrad" cx="50%" cy="46%" r="54%">
            <stop offset="0%" stopColor="#2b2f37" />
            <stop offset="72%" stopColor={ekDialFace} />
            <stop offset="100%" stopColor="#171a20" />
          </radialGradient>
          <radialGradient id="ek9DialNightGrad" cx="50%" cy="48%" r="56%">
            <stop offset="0%" stopColor="#350b0e" />
            <stop offset="66%" stopColor="#1f0709" />
            <stop offset="100%" stopColor="#110405" />
          </radialGradient>
          <radialGradient id="ek9NightWash" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#ef4444" stopOpacity="0.22" />
            <stop offset="65%" stopColor="#b91c1c" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#7f1d1d" stopOpacity="0" />
          </radialGradient>
          <filter id="ek9RedBacklight" x="-85%" y="-85%" width="270%" height="270%">
            {(props.bloomIntensity ?? 1.25) > 0.02 ? (
              <>
                <feGaussianBlur stdDeviation={(0.85 + (props.bloomIntensity ?? 1.25) * 1.1).toFixed(2)} in="SourceGraphic" result="b1" />
                <feGaussianBlur stdDeviation={(2.1 + (props.bloomIntensity ?? 1.25) * 3.2).toFixed(2)} in="SourceGraphic" result="b2" />
                <feMerge>
                  {(props.bloomIntensity ?? 1.25) > 1.25 && <feMergeNode in="b2" />}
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
          <clipPath id="ek9WedgeClip">
            <path d={ekRingSector(178, 180, 40, 74, redlineStartDeg + 3, redlineEndDeg - 2)} />
          </clipPath>
          <clipPath id="ek9DrumClip">
            <rect x="0" y="0" width="14" height="15" rx="1" />
          </clipPath>
        </defs>

        {/* Outer Dashboard Shroud Housing */}
        <rect
          x="14"
          y="12"
          width="892"
          height="306"
          rx="34"
          fill="url(#ek9HoodGrad)"
          stroke={ekDashLightsOn ? '#4c1d21' : '#2c323d'}
          strokeWidth="1.8"
        />

        {/* Signature EK9 Carbon-Weave Faceplate */}
        <path
          d="M 48 294 C 52 146, 114 44, 232 36 C 356 26, 564 26, 688 36 C 806 44, 868 146, 872 294 C 872 302, 864 306, 854 306 L 66 306 C 56 306, 48 302, 48 294 Z"
          fill="url(#ek9CarbonWeave)"
          stroke={ekDashLightsOn ? '#6e2329' : '#3e4450'}
          strokeWidth="1.5"
        />

        {/* Ambient Crimson Hood Wash when dash lights are ON (sags during cranking) */}
        {ekDashLightsOn && (
          <path
            d="M 48 294 C 52 146, 114 44, 232 36 C 356 26, 564 26, 688 36 C 806 44, 868 146, 872 294 C 872 302, 864 306, 854 306 L 66 306 C 56 306, 48 302, 48 294 Z"
            fill="url(#ek9NightWash)"
            opacity={ekDashOpacity}
            pointerEvents="none"
          />
        )}

        {/* Circular Telltale Pods on Carbon Faceplate */}
        <g>
          {/* Upper-Left Symmetric Grid (aligned with Center Speedo cx=456): LGT, High Beam, Turn L / VTEC, Battery */}
          {renderEkTelltalePod(
            262,
            55,
            tailLampOn,
            '#4ade80',
            <text x="0" y="3" fill="#4ade80" fontSize="6.8" fontWeight="800" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
              LGT
            </text>,
            undefined,
            'Exterior Lamps'
          )}
          {renderEkTelltalePod(
            292,
            55,
            highBeamOn,
            '#38bdf8',
            <g>
              <path d="M0 -4 C4 -4 6 -2 6 0 C6 2 4 4 0 4 Z" fill="#38bdf8" />
              <line x1="-6" y1="-2.5" x2="-2" y2="-2.5" stroke="#38bdf8" strokeWidth="1.4" />
              <line x1="-6" y1="0" x2="-2" y2="0" stroke="#38bdf8" strokeWidth="1.4" />
              <line x1="-6" y1="2.5" x2="-2" y2="2.5" stroke="#38bdf8" strokeWidth="1.4" />
            </g>,
            undefined,
            'High Beam'
          )}
          {renderEkTelltalePod(
            322,
            55,
            leftTurnOn,
            '#4ade80',
            <polygon points="-8,0 -1,-6 -1,-2 7,-2 7,2 -1,2 -1,6" fill="#4ade80" />,
            () => onToggleTurn?.('LEFT'),
            'Left Turn Signal'
          )}
          {renderEkTelltalePod(
            292,
            85,
            vtecLit,
            '#4ade80',
            <text x="0" y="2.8" fill="#4ade80" fontSize="5.8" fontWeight="800" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
              VTEC
            </text>,
            undefined,
            'DOHC VTEC High Cam'
          )}
          {renderEkTelltalePod(
            322,
            85,
            batteryWarnOn,
            '#ef4444',
            <g>
              <rect x="-6" y="-4" width="12" height="8" rx="1" fill="none" stroke="#ef4444" strokeWidth="1.3" />
              <text x="0" y="2.5" fill="#ef4444" fontSize="6.5" fontWeight="800" textAnchor="middle">- +</text>
            </g>,
            undefined,
            'Alternator / Battery'
          )}
          {/* Lower-Left Pod: Seatbelt */}
          {renderEkTelltalePod(
            298,
            262,
            seatbeltWarnOn,
            '#ef4444',
            <g>
              <circle cx="0" cy="-4.5" r="2.2" fill="#ef4444" />
              <path d="M-4.5 5 L-2.5 -1 L2.5 -1 L4.5 5 Z" fill="#ef4444" />
            </g>,
            onToggleSeatbelt,
            'Seatbelt Warning (Tap to toggle)'
          )}

          {/* Upper-Right Symmetric Grid: Turn R, CEL, ABS / Oil, Brake, Door */}
          {renderEkTelltalePod(
            590,
            55,
            rightTurnOn,
            '#4ade80',
            <polygon points="8,0 1,-6 1,-2 -7,-2 -7,2 1,2 1,6" fill="#4ade80" />,
            () => onToggleTurn?.('RIGHT'),
            'Right Turn Signal'
          )}
          {renderEkTelltalePod(
            620,
            55,
            checkEngineOn,
            '#f59e0b',
            <path d="M-5 -3 H2 L4 -1 H6 V3 H4 L2 5 H-4 L-5 2 H-7 V-1 H-5 Z" fill="none" stroke="#f59e0b" strokeWidth="1.3" />,
            undefined,
            'Check Engine'
          )}
          {renderEkTelltalePod(
            650,
            55,
            absWarnOn,
            '#f59e0b',
            <text x="0" y="2.8" fill="#f59e0b" fontSize="6.5" fontWeight="800" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
              ABS
            </text>,
            undefined,
            'ABS Status'
          )}
          {renderEkTelltalePod(
            590,
            85,
            oilWarnOn,
            '#ef4444',
            <path d="M-6 2 H3 L6 -2 H3 M-4 2 V-1 H0 V2" fill="none" stroke="#ef4444" strokeWidth="1.4" />,
            undefined,
            'Oil Pressure'
          )}
          {renderEkTelltalePod(
            620,
            85,
            brakeWarnOn,
            '#ef4444',
            <g>
              <circle cx="0" cy="0" r="5.5" fill="none" stroke="#ef4444" strokeWidth="1.3" />
              <text x="0" y="2.8" fill="#ef4444" fontSize="7" fontWeight="800" textAnchor="middle">!</text>
            </g>,
            undefined,
            'Parking Brake'
          )}
          {renderEkTelltalePod(
            650,
            85,
            doorWarnOn,
            '#ef4444',
            <text x="0" y="2.8" fill="#ef4444" fontSize="5.8" fontWeight="800" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
              DOOR
            </text>,
            onToggleDoor,
            'Door Open (Tap to toggle)'
          )}

          {/* Lower-Right Pods: Low Fuel, High Temp / Shift Lamp */}
          {renderEkTelltalePod(
            626,
            234,
            lowFuelOn,
            '#f59e0b',
            <g>
              <rect x="-4" y="-5" width="7" height="10" rx="1" fill="none" stroke="#f59e0b" strokeWidth="1.3" />
              <line x1="-2.5" y1="-1.5" x2="1.5" y2="-1.5" stroke="#f59e0b" strokeWidth="1.2" />
            </g>,
            undefined,
            'Low Fuel'
          )}
          {renderEkTelltalePod(
            626,
            264,
            highTempOn || shiftLit,
            highTempOn ? '#ef4444' : '#f59e0b',
            <text
              x="0"
              y="2.8"
              fill={highTempOn ? '#ef4444' : '#f59e0b'}
              fontSize="5.8"
              fontWeight="800"
              fontFamily="JetBrains Mono, monospace"
              textAnchor="middle"
            >
              {highTempOn ? 'TEMP' : 'SHFT'}
            </text>,
            undefined,
            'Coolant Temp / Type R Shift Lamp'
          )}
        </g>

        {/* Physical Chrome Trip Meter Reset Stalk Pin (Tap: cycle Trip A/B · Hold 0.5s: reset) */}
        <g
          transform={`translate(588, 266) scale(${stalkPressed ? 0.88 : 1})`}
          className="cursor-pointer"
          onPointerDown={onStalkDown}
          onPointerUp={onStalkUp}
          onPointerLeave={onStalkCancel}
          onPointerCancel={onStalkCancel}
        >
          <title>Tap: switch Trip A / Trip B · Hold 0.5s: reset active Trip</title>
          <circle cx="0" cy="0" r="10" fill="transparent" />
          <circle
            cx="0"
            cy="0"
            r="8"
            fill="#181c22"
            stroke={stalkPressed ? '#f59e0b' : '#475569'}
            strokeWidth="1.2"
          />
          <circle
            cx={stalkPressed ? -0.8 : -1.5}
            cy={stalkPressed ? -0.8 : -1.5}
            r="5"
            fill={ekDashLightsOn ? '#d4a3a3' : '#cbd5e1'}
            stroke="#64748b"
            strokeWidth="1"
          />
          <circle
            cx={stalkPressed ? -1.8 : -2.5}
            cy={stalkPressed ? -1.8 : -2.5}
            r="2.2"
            fill={ekDashLightsOn ? '#fecaca' : '#f8fafc'}
          />
        </g>

        {/* =============================================================== */}
        {/* MAIN THREE EK9 DIALS (TACHOMETER, SPEEDOMETER, DUAL FUEL/TEMP) */}
        {/* =============================================================== */}
        <g style={{ opacity: ekDashOpacity }}>
          {/* 1. LEFT DIAL: 0–10 x1000 r/min TACHOMETER */}
          <g>
            <circle cx="178" cy="180" r="106" fill={ekDialBg} stroke={ekDialOuterStroke} strokeWidth="2.8" />
            <circle
              cx="178"
              cy="180"
              r="101"
              fill="none"
              stroke={ekDialInnerStroke}
              strokeOpacity={ekDashLightsOn ? 0.45 : 1}
              strokeWidth="1.4"
            />

            <g filter={ekDashLightsOn ? 'url(#ek9RedBacklight)' : undefined}>
              {/* Iconic EK9 Red-and-White Diagonal Warning Wedge Sector (8.4k - 10k) */}
              <g clipPath="url(#ek9WedgeClip)">
                <rect x="178" y="160" width="90" height="90" fill={ekRedArcColor} />
                <g transform="rotate(-28 232 206)">
                  {Array.from({ length: 12 }).map((_, idx) => (
                    <rect
                      key={`ek-stripe-${idx}`}
                      x={182 + idx * 8.5}
                      y="148"
                      width="4"
                      height="120"
                      fill={ekStripeColor}
                    />
                  ))}
                </g>
              </g>

              {/* Outer Crimson Redline Arc (8.4 - 10) */}
              <path
                d={arcPath(178, 180, 97.5, redlineStartDeg, redlineEndDeg)}
                fill="none"
                stroke={ekRedArcColor}
                strokeWidth="4.8"
              />

              {/* Tachometer Ticks (0..10 every 0.2 -> 50 steps) */}
              {Array.from({ length: 51 }).map((_, idx) => {
                const rpmK = idx * 0.2;
                const ang = 136 + (rpmK / 10) * 278;
                const isMajor = idx % 5 === 0;
                const isRed = rpmK >= 8.4;
                const rOut = 97;
                const rIn = isMajor ? 83 : 90;
                const p1 = polar(178, 180, rOut, ang);
                const p2 = polar(178, 180, rIn, ang);
                return (
                  <line
                    key={`ek-tc-${idx}`}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={isRed ? ekRedColor : ekInkColor}
                    strokeWidth={isMajor ? 2.4 : 1.15}
                  />
                );
              })}

              {/* Tachometer Numerals 0..10 */}
              {Array.from({ length: 11 }).map((_, n) => {
                const ang = 136 + (n / 10) * 278;
                const pos = polar(178, 180, 69, ang);
                return (
                  <text
                    key={`ek-tcn-${n}`}
                    x={pos.x}
                    y={pos.y + 5.5}
                    fill={n >= 9 ? ekRedColor : ekInkColor}
                    fontSize="16"
                    fontWeight="800"
                    fontFamily="Outfit, sans-serif"
                    textAnchor="middle"
                  >
                    {n}
                  </text>
                );
              })}

              <text
                x="178"
                y="138"
                fill={ekInkColor}
                fontSize="9.5"
                fontWeight="700"
                fontFamily="Outfit, sans-serif"
                textAnchor="middle"
                letterSpacing="0.04em"
              >
                ×1000r/min
              </text>
            </g>
          </g>

          {/* 3. RIGHT DIAL: COMBINED FUEL (LEFT) + COOLANT TEMP (RIGHT) */}
          <g>
            <circle cx="744" cy="180" r="100" fill={ekDialBg} stroke={ekDialOuterStroke} strokeWidth="2.8" />
            <circle
              cx="744"
              cy="180"
              r="95"
              fill="none"
              stroke={ekDialInnerStroke}
              strokeOpacity={ekDashLightsOn ? 0.45 : 1}
              strokeWidth="1.4"
            />

            <g filter={ekDashLightsOn ? 'url(#ek9RedBacklight)' : undefined}>
              {/* Left Half: FUEL (F at top, E at bottom, inward right-facing arc) */}
              {Array.from({ length: 13 }).map((_, i) => {
                const frac = i / 12; // 0 = top (F), 1 = bottom (E)
                const ang = -52 + frac * 104;
                const isMajor = i === 0 || i === 3 || i === 6 || i === 9 || i === 12;
                const isReserve = i >= 11;
                const p1 = polar(686, 184, 52, ang);
                const p2 = polar(686, 184, isMajor ? 41 : 45, ang);
                return (
                  <line
                    key={`ek-fl-${i}`}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={isReserve ? ekRedColor : ekInkColor}
                    strokeWidth={isMajor ? 2.1 : 1.1}
                  />
                );
              })}
              <text x="692" y="132" fill={ekInkColor} fontSize="13.5" fontWeight="800" fontFamily="Outfit, sans-serif" textAnchor="middle">
                F
              </text>
              <text x="692" y="242" fill={ekInkColor} fontSize="13.5" fontWeight="800" fontFamily="Outfit, sans-serif" textAnchor="middle">
                E
              </text>
              {/* Mini Gas Pump Icon */}
              <g transform="translate(716, 179)">
                <rect x="-4" y="-5" width="7.5" height="10" rx="1" fill={ekSubInkColor} />
                <rect x="-2.5" y="-3.5" width="4.5" height="3.2" fill={ekDashLightsOn ? '#1f0709' : '#21242a'} />
                <path d="M3.5 -3 L5.5 -1 V4.5 H3.5" fill="none" stroke={ekSubInkColor} strokeWidth="1" />
              </g>

              {/* Right Half: COOLANT TEMP (H at top, C at bottom, inward left-facing arc) */}
              {Array.from({ length: 13 }).map((_, i) => {
                const frac = i / 12; // 0 = bottom (C), 1 = top (H)
                const ang = 132 + frac * 96;
                const isMajor = i === 0 || i === 4 || i === 6 || i === 8 || i === 12;
                const isHot = i >= 10;
                const p1 = polar(802, 184, 52, ang);
                const p2 = polar(802, 184, isMajor ? 41 : 45, ang);
                return (
                  <line
                    key={`ek-tp-${i}`}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={isHot ? ekRedColor : ekInkColor}
                    strokeWidth={isMajor ? 2.1 : 1.1}
                  />
                );
              })}
              <text x="796" y="132" fill={ekInkColor} fontSize="13.5" fontWeight="800" fontFamily="Outfit, sans-serif" textAnchor="middle">
                H
              </text>
              <text x="796" y="242" fill={ekInkColor} fontSize="13.5" fontWeight="800" fontFamily="Outfit, sans-serif" textAnchor="middle">
                C
              </text>
              {/* Mini Thermometer Icon */}
              <g transform="translate(772, 183)" stroke={ekSubInkColor} strokeWidth="1.2" fill="none">
                <line x1="0" y1="-6" x2="0" y2="2" />
                <line x1="-5" y1="4" x2="5" y2="4" />
                <path d="M-4 6.5 Q0 5 4 6.5" strokeWidth="1" />
              </g>
            </g>
          </g>

          {/* 2. CENTER HERO DIAL: 0–180 km/h SPEEDOMETER */}
          <g>
            <circle
              cx="456"
              cy="166"
              r="126"
              fill={ekDialBg}
              stroke={ekDashLightsOn ? '#7f1d1d' : '#525866'}
              strokeWidth="3.2"
            />
            <circle
              cx="456"
              cy="166"
              r="120"
              fill="none"
              stroke={ekDialInnerStroke}
              strokeOpacity={ekDashLightsOn ? 0.45 : 1}
              strokeWidth="1.6"
            />

            <g filter={ekDashLightsOn ? 'url(#ek9RedBacklight)' : undefined}>
              {/* Speedo Ticks (0..180 km/h or 0..120 mph every 5 units) */}
              {Array.from({ length: Math.round(ekMaxSpeed / 5) + 1 }).map((_, idx) => {
                const spd = idx * 5;
                const ang = 138 + (spd / ekMaxSpeed) * 243;
                const isMajor = spd % 20 === 0;
                const isMed = spd % 10 === 0 && !isMajor;
                const rOut = 115;
                const rIn = isMajor ? 100 : isMed ? 105 : 109;
                const p1 = polar(456, 166, rOut, ang);
                const p2 = polar(456, 166, rIn, ang);
                return (
                  <line
                    key={`ek-sp-${spd}`}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={ekInkColor}
                    strokeWidth={isMajor ? 2.5 : isMed ? 1.5 : 1.0}
                  />
                );
              })}

              {/* Speedo Numerals */}
              {(isMph ? [0, 20, 40, 60, 80, 100, 120] : [0, 20, 40, 60, 80, 100, 120, 140, 160, 180]).map((spd) => {
                const ang = 138 + (spd / ekMaxSpeed) * 243;
                const pos = polar(456, 166, 84, ang);
                return (
                  <text
                    key={`ek-spn-${spd}`}
                    x={pos.x}
                    y={pos.y + 5.5}
                    fill={ekInkColor}
                    fontSize="15.5"
                    fontWeight="800"
                    fontFamily="Outfit, sans-serif"
                    textAnchor="middle"
                  >
                    {spd}
                  </text>
                );
              })}

              <text
                x="456"
                y="108"
                fill={ekInkColor}
                fontSize="11"
                fontWeight="800"
                fontFamily="Outfit, sans-serif"
                textAnchor="middle"
              >
                {isMph ? 'mph' : 'km/h'}
              </text>

              {/* Upper Mechanical 6-Digit Odometer Rolling Drums */}
              <g transform="translate(410, 118)">
                <rect
                  x="0"
                  y="0"
                  width="92"
                  height="17"
                  rx="2"
                  fill={ekDashLightsOn ? '#140506' : '#0d0f14'}
                  stroke={ekDashLightsOn ? '#7f1d1d' : '#3b414e'}
                  strokeWidth="1"
                />
                {odoDrumSpecs.map((drum, i) => (
                  <g key={`ek-od-${i}`} transform={`translate(${1 + i * 15}, 1)`}>
                    <rect
                      x="0"
                      y="0"
                      width="14"
                      height="15"
                      rx="1"
                      fill={
                        ekDashLightsOn
                          ? i === 5
                            ? '#290a0d'
                            : '#1b0709'
                          : i === 5
                          ? '#1c2028'
                          : '#14171d'
                      }
                      stroke={ekDashLightsOn ? '#450a0a' : '#2a2f3a'}
                      strokeWidth="0.6"
                    />
                    <g clipPath="url(#ek9DrumClip)">
                      <g transform={`translate(0, ${(-drum.roll * 14).toFixed(2)})`}>
                        <text
                          x="7"
                          y="11.5"
                          fill={ekDashLightsOn ? '#ff6b4a' : '#e2e8f0'}
                          fontSize="11.5"
                          fontWeight="700"
                          fontFamily="JetBrains Mono, monospace"
                          textAnchor="middle"
                        >
                          {drum.digit}
                        </text>
                        <text
                          x="7"
                          y="25.5"
                          fill={ekDashLightsOn ? '#ff6b4a' : '#e2e8f0'}
                          fontSize="11.5"
                          fontWeight="700"
                          fontFamily="JetBrains Mono, monospace"
                          textAnchor="middle"
                        >
                          {drum.nextDigit}
                        </text>
                      </g>
                    </g>
                  </g>
                ))}
              </g>

              {/* Lower Mechanical 4-Digit Trip Meter Rolling Drums (Tap to switch Trip A / B) */}
              <g
                transform="translate(425, 200)"
                className="cursor-pointer touch-none"
                onPointerDown={(e) => {
                  if (e.pointerType === 'mouse' && e.button !== 0) return;
                  e.preventDefault();
                  onToggleOdoMode();
                }}
              >
                <title>Tap to switch Trip A / Trip B · Hold stalk pin to reset</title>
                <rect
                  x="0"
                  y="0"
                  width="62"
                  height="17"
                  rx="2"
                  fill={ekDashLightsOn ? '#140506' : '#0d0f14'}
                  stroke={ekDashLightsOn ? '#7f1d1d' : '#3b414e'}
                  strokeWidth="1"
                />
                {tripDrumSpecs.map((drum, i) => (
                  <g key={`ek-tr-${i}`} transform={`translate(${1 + i * 15}, 1)`}>
                    <rect
                      x="0"
                      y="0"
                      width="14"
                      height="15"
                      rx="1"
                      fill={
                        ekDashLightsOn
                          ? i === 3
                            ? '#fca5a5'
                            : '#1b0709'
                          : i === 3
                          ? '#cbd5e1'
                          : '#14171d'
                      }
                      stroke={ekDashLightsOn ? '#450a0a' : '#2a2f3a'}
                      strokeWidth="0.6"
                    />
                    <g clipPath="url(#ek9DrumClip)">
                      <g transform={`translate(0, ${(-drum.roll * 14).toFixed(2)})`}>
                        <text
                          x="7"
                          y="11.5"
                          fill={
                            ekDashLightsOn
                              ? i === 3
                                ? '#450a0a'
                                : '#ff6b4a'
                              : i === 3
                              ? '#111827'
                              : '#f1f5f9'
                          }
                          fontSize="11.5"
                          fontWeight="700"
                          fontFamily="JetBrains Mono, monospace"
                          textAnchor="middle"
                        >
                          {drum.digit}
                        </text>
                        <text
                          x="7"
                          y="25.5"
                          fill={
                            ekDashLightsOn
                              ? i === 3
                                ? '#450a0a'
                                : '#ff6b4a'
                              : i === 3
                              ? '#111827'
                              : '#f1f5f9'
                          }
                          fontSize="11.5"
                          fontWeight="700"
                          fontFamily="JetBrains Mono, monospace"
                          textAnchor="middle"
                        >
                          {drum.nextDigit}
                        </text>
                      </g>
                    </g>
                  </g>
                ))}
                {/* Trip A / Trip B miniature mechanical flag */}
                <text
                  x="-7"
                  y="12"
                  fill={ekDashLightsOn ? '#ff6b4a' : '#cbd5e1'}
                  fontSize="8.5"
                  fontWeight="800"
                  fontFamily="JetBrains Mono, monospace"
                  textAnchor="middle"
                >
                  {state.odoMode === 'TRIP B' ? 'B' : 'A'}
                </text>
              </g>

              {/* Authentic Bottom CIVIC TYPE R Emblem */}
              <g transform="translate(456, 255)">
                <text
                  x="-14"
                  y="0"
                  fill={ekDashLightsOn ? '#ff5436' : '#f8fafc'}
                  fontSize="8.5"
                  fontWeight="800"
                  fontStyle="italic"
                  fontFamily="Outfit, sans-serif"
                  textAnchor="middle"
                  letterSpacing="0.16em"
                >
                  CIVIC
                </text>
                <text
                  x="-14"
                  y="7.5"
                  fill={ekDashLightsOn ? '#ff6b4a' : '#cbd5e1'}
                  fontSize="6"
                  fontWeight="800"
                  fontFamily="Outfit, sans-serif"
                  textAnchor="middle"
                  letterSpacing="0.18em"
                >
                  TYPE
                </text>
                <text
                  x="19"
                  y="6.5"
                  fill={ekDashLightsOn ? '#ff3326' : '#f8fafc'}
                  stroke="#dc2626"
                  strokeWidth="0.6"
                  fontSize="15.5"
                  fontWeight="900"
                  fontStyle="italic"
                  fontFamily="Outfit, sans-serif"
                  textAnchor="middle"
                >
                  R
                </text>
              </g>
            </g>
          </g>
        </g>

        {/* Thick Chunky Type R Yellow Bar Needles (Stay Yellow Even When Dash Lights Are Red) */}
        <g style={{ opacity: ekNeedleOpacity }}>
          {(() => {
            const renderEkNeedle = (
              cx: number,
              cy: number,
              angle: number,
              length: number,
              halfBase: number,
              halfTip: number,
              capRadius: number,
              velDegPerSec = 0
            ) => (
              <g>
                {renderNeedleMotionTrails(cx, cy, angle, capRadius * 0.65, length, velDegPerSec, ekNeedleColor, halfBase, halfTip)}
                <g transform={`rotate(${angle} ${cx} ${cy})`}>
                  {/* Subtle shadow underneath blade */}
                  <path
                    d={`M ${cx - 2} ${cy - halfBase + 1.2} L ${cx + length - halfTip} ${cy - halfTip + 1.2} A ${halfTip} ${halfTip} 0 0 1 ${cx + length - halfTip} ${cy + halfTip + 1.2} L ${cx - 2} ${cy + halfBase + 1.2} Z`}
                    fill="rgba(0, 0, 0, 0.45)"
                  />
                  {/* Thick chunky Type R yellow bar pointer with rounded tip */}
                  <path
                    d={`M ${cx - 2} ${cy - halfBase} L ${cx + length - halfTip} ${cy - halfTip} A ${halfTip} ${halfTip} 0 0 1 ${cx + length - halfTip} ${cy + halfTip} L ${cx - 2} ${cy + halfBase} Z`}
                    fill={ekNeedleColor}
                    stroke={ekNeedleStroke}
                    strokeWidth="0.65"
                    filter={ekDashLightsOn ? 'url(#dashGlowAmber)' : undefined}
                  />
                  {/* Bright yellow-gold center spine */}
                  <line
                    x1={cx + capRadius * 0.6}
                    y1={cy}
                    x2={cx + length - halfTip - 1}
                    y2={cy}
                    stroke={ekNeedleSpine}
                    strokeOpacity={ekDashLightsOn ? 0.85 : 0.65}
                    strokeWidth={Math.max(1.1, halfTip * 0.7)}
                    strokeLinecap="round"
                  />
                  {/* Smooth solid charcoal-grey hub cap matching photo */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={capRadius}
                    fill="#373c46"
                    stroke="#5b6270"
                    strokeWidth="1.3"
                  />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={capRadius * 0.62}
                    fill="#262a31"
                  />
                </g>
              </g>
            );

            return (
              <>
                {renderEkNeedle(178, 180, ekRpmAngle, 91, 3.2, 2.4, 10.5, ekRpmVelDeg)}
                {renderEkNeedle(456, 166, ekSpeedAngle, 108, 3.4, 2.5, 11.5, ekSpeedVelDeg)}
                {renderEkNeedle(686, 184, ekFuelAngle, 44, 2.3, 1.8, 7.5)}
                {renderEkNeedle(802, 184, ekTempAngle, 44, 2.3, 1.8, 7.5)}
              </>
            );
          })()}
        </g>
      </>
    );
  }

};
