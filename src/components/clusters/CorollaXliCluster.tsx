import React, { useMemo } from 'react';
import { BrandClusterProps, arcPath, computeCoolantNormCH, polar, renderNeedleMotionTrails } from './ClusterPrimitives';

/**
 * 2012 Toyota Corolla 1.3 XLi (E140 / 2NZ-FE) Original Instrument Cluster:
 * - Left: 0–8 ×1000 r/min Tachometer (6,400–8,000 redline) + lower-center Clock LCD
 * - Right: 0–240 km/h (or 0–150 mph) Speedometer + lower-center ODO/Trip LCD
 * - Lower-left mini-pod: C–H Coolant Temperature gauge + clock stalk pin
 * - Lower-right mini-pod: E–F Fuel Level gauge + interactive ODO/Trip stalk pin
 * - Day/Lights-OFF: Crisp white markings & champagne-tan LCDs (matches reference photo)
 * - Lights-ON (PARK/LOW/AUTO): Full OEM Toyota Amber-Orange backlit dials, numerals & LCDs
 */
export const CorollaXliCluster: React.FC<BrandClusterProps> = ({
  state,
  speedUnit = 'KMH',
  isPowered,
  bulbCheck,
  dialOpacity,
  needleOpacity,
  mfdOpacity = dialOpacity,
  gaugePowerFrac = isPowered ? 1 : 0,
  displayRpm = Math.max(0, state.rpm) * gaugePowerFrac,
  displaySpeedKmh = Math.max(0, state.speedKmh) * gaugePowerFrac,
  needleMotion = { rpmPerSec: 0, speedKmhPerSec: 0, boostPsiPerSec: 0 },
  bloomIntensity = 1.25,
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
  dashLightsOn = false,
  fogLampOn,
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
}) => {
  const isMph = speedUnit === 'MPH';
  const bloomScale = Math.max(0, Math.min(2.5, bloomIntensity));
  const bloomOn = bloomScale > 0.04;
  const orangeLit = dashLightsOn;

  // Color palette: daytime white + champagne LCD -> OEM Toyota Amber-Orange when headlights are ON
  const inkColor = orangeLit ? '#ff8424' : '#f1f5f9';
  const tickColor = orangeLit ? '#ff7b18' : '#f8fafc';
  const ringStroke = orangeLit ? '#ff7314' : '#e2e8f0';
  const subInk = orangeLit ? '#ff9642' : '#cbd5e1';
  const redColor = orangeLit ? '#ff2c14' : '#ef4444';
  const lcdOpacity = isPowered ? Math.max(0.25, mfdOpacity) : orangeLit ? 0.68 : 0.22;
  const lcdBgFill = orangeLit ? 'url(#corollaLcdOrange)' : 'url(#corollaLcdDay)';
  const lcdBorder = orangeLit ? '#9a3412' : '#57534e';
  const lcdText = orangeLit ? '#1c0a02' : '#1b1a14';

  // Gauge Geometry & Sweep Kinematics
  // Left Tachometer (cx=290, cy=168, r=110): 0..8 spans 130° -> 410° (280° sweep, 35° per 1k RPM)
  const rpmClamped = Math.max(0, displayRpm);
  const rpmAngle = 130 + (rpmClamped / 8000) * 280;
  const rpmVelDeg = (needleMotion.rpmPerSec / 8000) * 280;

  // Right Speedometer (cx=630, cy=168, r=110): 0..240 km/h (or 0..150 mph) spans 130° -> 410° (280° sweep)
  const maxDialSpeed = isMph ? 150 : 240;
  const dispSpeed = isMph ? Math.max(0, displaySpeedKmh) * 0.621371 : Math.max(0, displaySpeedKmh);
  const speedAngle = 130 + (dispSpeed / maxDialSpeed) * 280;
  const speedVelDeg = ((needleMotion.speedKmhPerSec * (isMph ? 0.621371 : 1)) / maxDialSpeed) * 280;

  // Far-left Coolant Temp Mini-Pod (cx=144, cy=242, r=41): C at 132° -> Normal 89-90°C at ~192° -> H at 252°
  const tempAngle = 132 + computeCoolantNormCH(tempClamped) * 120;

  // Far-right Fuel Level Mini-Pod (cx=776, cy=242, r=41): E at 48° -> F at -72° (288°)
  const fuelAngle = 48 - effectiveFuel * 120;

  // Center clock string synchronized neatly (~3:55 style digital display)
  const clockLabel = useMemo(() => {
    const now = new Date();
    const h = now.getHours() % 12 || 12;
    const m = String(now.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }, []);

  // Pre-memoized scale geometry
  const tachScale = useMemo(() => {
    const items: Array<{
      key: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      isMajor: boolean;
      isRed: boolean;
      label?: string;
      lx?: number;
      ly?: number;
    }> = [];
    for (let step = 0; step <= 40; step++) {
      const val = step / 5;
      const angle = 130 + (val / 8) * 280;
      const isMajor = step % 5 === 0;
      const isRed = val >= 6.4;
      const rOut = 103;
      const rIn = isMajor ? 91 : 96;
      const p1 = polar(290, 168, rOut, angle);
      const p2 = polar(290, 168, rIn, angle);
      const pTxt = isMajor ? polar(290, 168, 77, angle) : null;
      items.push({
        key: `t-${step}`,
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        isMajor,
        isRed,
        label: isMajor ? String(Math.round(val)) : undefined,
        lx: pTxt?.x,
        ly: pTxt?.y,
      });
    }
    return items;
  }, []);

  const speedScale = useMemo(() => {
    const items: Array<{
      key: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      isMajor: boolean;
      isMed: boolean;
      label?: string;
      lx?: number;
      ly?: number;
    }> = [];
    const majorStep = isMph ? 10 : 20;
    const minorStep = 5;
    for (let spd = 0; spd <= maxDialSpeed; spd += minorStep) {
      const angle = 130 + (spd / maxDialSpeed) * 280;
      const isMajor = spd % majorStep === 0;
      const isMed = !isMajor && spd % 10 === 0;
      const rOut = 103;
      const rIn = isMajor ? 92 : isMed ? 95.5 : 98.5;
      const p1 = polar(630, 168, rOut, angle);
      const p2 = polar(630, 168, rIn, angle);
      const pTxt = isMajor ? polar(630, 168, 77, angle) : null;
      items.push({
        key: `s-${spd}`,
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        isMajor,
        isMed,
        label: isMajor ? String(spd) : undefined,
        lx: pTxt?.x,
        ly: pTxt?.y,
      });
    }
    return items;
  }, [isMph, maxDialSpeed]);

  const tempPodTicks = useMemo(() => {
    const arr = [];
    for (let i = 0; i <= 8; i++) {
      const frac = i / 8;
      const ang = 132 + frac * 120;
      const isMaj = i === 0 || i === 4 || i === 8;
      const p1 = polar(144, 242, 37, ang);
      const p2 = polar(144, 242, isMaj ? 29.5 : 32.5, ang);
      arr.push({
        key: `ct-${i}`,
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        isMaj,
        isHot: i >= 7,
      });
    }
    return arr;
  }, []);

  const fuelPodTicks = useMemo(() => {
    const arr = [];
    for (let i = 0; i <= 8; i++) {
      const frac = i / 8;
      const ang = 48 - frac * 120;
      const isMaj = i === 0 || i === 4 || i === 8;
      const p1 = polar(776, 242, 37, ang);
      const p2 = polar(776, 242, isMaj ? 29.5 : 32.5, ang);
      arr.push({
        key: `fl-${i}`,
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        isMaj,
        isLow: i <= 1,
      });
    }
    return arr;
  }, []);

  const absWarnOn = isPowered && (bulbCheck || state.absActive);
  const ecoLit = isPowered && (bulbCheck || state.brandModeActive);

  // Subtle ambient face glow strength when headlights are ON (bright amber-orange Toyota backlit wash)
  const orangeGlowOpacity = orangeLit ? Math.min(0.95, 0.42 + bloomScale * 0.28) : 0;

  return (
    <g>
      <defs>
        <radialGradient id="corollaFaceBase" cx="50%" cy="46%" r="60%">
          <stop offset="0%" stopColor="#262a33" />
          <stop offset="68%" stopColor="#1b1f27" />
          <stop offset="100%" stopColor="#12151b" />
        </radialGradient>

        <radialGradient id="corollaOrangeHalo" cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor="#ff6a00" stopOpacity="0.28" />
          <stop offset="62%" stopColor="#ff7b18" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#ff5500" stopOpacity="0" />
        </radialGradient>

        <linearGradient id="corollaLcdDay" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#cab97a" />
          <stop offset="50%" stopColor="#bfb072" />
          <stop offset="100%" stopColor="#ad9d60" />
        </linearGradient>

        <linearGradient id="corollaLcdOrange" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ff8b2b" />
          <stop offset="50%" stopColor="#ff7314" />
          <stop offset="100%" stopColor="#e55507" />
        </linearGradient>

        <filter id="corollaOrangeGlow" x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation={1.2 + bloomScale * 1.1} result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Outer Hooded Corolla Bezel */}
      <path
        d="M 22 315 C 34 155, 112 36, 290 28 C 394 24, 434 52, 460 52 C 486 52, 526 24, 630 28 C 808 36, 886 155, 898 315 Z"
        fill="#13161c"
        stroke="#272c36"
        strokeWidth="2"
      />
      <rect x="64" y="42" width="792" height="260" rx="115" fill="#171a21" stroke="#242933" strokeWidth="1.2" />

      {/* Dial Faces (wide center bridge x=401..519 clears all telltales) */}
      <circle cx="290" cy="168" r="110" fill="url(#corollaFaceBase)" stroke="#2c323d" strokeWidth="2.5" />
      <circle cx="630" cy="168" r="110" fill="url(#corollaFaceBase)" stroke="#2c323d" strokeWidth="2.5" />
      <circle cx="144" cy="242" r="41" fill="url(#corollaFaceBase)" stroke="#292e38" strokeWidth="1.5" />
      <circle cx="776" cy="242" r="41" fill="url(#corollaFaceBase)" stroke="#292e38" strokeWidth="1.5" />

      {/* Headlight-ON Amber-Orange Ambient Backlit Glow */}
      {orangeLit && (
        <g style={{ opacity: orangeGlowOpacity * Math.max(0.5, dialOpacity) }}>
          <circle cx="290" cy="168" r={112 + bloomScale * 8} fill="url(#corollaOrangeHalo)" />
          <circle cx="630" cy="168" r={112 + bloomScale * 8} fill="url(#corollaOrangeHalo)" />
          <circle cx="144" cy="242" r={42 + bloomScale * 4} fill="url(#corollaOrangeHalo)" />
          <circle cx="776" cy="242" r={42 + bloomScale * 4} fill="url(#corollaOrangeHalo)" />
        </g>
      )}

      {/* Backlit Markings Layer */}
      <g
        style={{ opacity: Math.max(0.18, dialOpacity) }}
        filter={orangeLit && bloomOn ? 'url(#corollaOrangeGlow)' : undefined}
      >
        {/* LEFT DIAL: TACHOMETER (0–8 x1000 r/min) */}
        <path
          d={arcPath(290, 168, 103, 130, 354)}
          fill="none"
          stroke={ringStroke}
          strokeWidth="2.0"
        />
        <path
          d={arcPath(290, 168, 103, 354, 410)}
          fill="none"
          stroke={redColor}
          strokeWidth="3.3"
        />

        {tachScale.map((t) => (
          <g key={t.key}>
            <line
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={t.isRed ? redColor : tickColor}
              strokeWidth={t.isMajor ? 2.3 : 1.1}
            />
            {t.label && t.lx !== undefined && t.ly !== undefined && (
              <text
                x={t.lx}
                y={t.ly + 6}
                fill={t.isRed ? redColor : inkColor}
                fontSize="19"
                fontWeight="600"
                fontFamily="Outfit, 'Plus Jakarta Sans', sans-serif"
                textAnchor="middle"
              >
                {t.label}
              </text>
            )}
          </g>
        ))}

        <text
          x="251"
          y="229"
          fill={subInk}
          fontSize="7.5"
          fontWeight="600"
          fontFamily="Plus Jakarta Sans, sans-serif"
          textAnchor="middle"
        >
          ×1000
        </text>
        <text
          x="251"
          y="237.5"
          fill={subInk}
          fontSize="7.5"
          fontWeight="600"
          fontFamily="Plus Jakarta Sans, sans-serif"
          textAnchor="middle"
        >
          r/min
        </text>

        {/* RIGHT DIAL: SPEEDOMETER (0–240 km/h or 0–150 mph) */}
        <path
          d={arcPath(630, 168, 103, 130, 410)}
          fill="none"
          stroke={ringStroke}
          strokeWidth="2.0"
        />

        {speedScale.map((s) => (
          <g key={s.key}>
            <line
              x1={s.x1}
              y1={s.y1}
              x2={s.x2}
              y2={s.y2}
              stroke={tickColor}
              strokeWidth={s.isMajor ? 2.0 : s.isMed ? 1.35 : 0.9}
            />
            {s.label && s.lx !== undefined && s.ly !== undefined && (
              <text
                x={s.lx}
                y={s.ly + 4.3}
                fill={inkColor}
                fontSize={isMph ? '12.5' : '12'}
                fontWeight="600"
                fontFamily="Outfit, 'Plus Jakarta Sans', sans-serif"
                textAnchor="middle"
              >
                {s.label}
              </text>
            )}
          </g>
        ))}

        <text
          x="585"
          y="231"
          fill={subInk}
          fontSize="8.2"
          fontWeight="600"
          fontFamily="Plus Jakarta Sans, sans-serif"
          textAnchor="middle"
        >
          {isMph ? 'MPH' : 'km/h'}
        </text>

        {/* FAR-LEFT MINI-POD: COOLANT TEMP C–H */}
        <path
          d={arcPath(144, 242, 37, 132, 237)}
          fill="none"
          stroke={ringStroke}
          strokeWidth="1.5"
        />
        <path
          d={arcPath(144, 242, 37, 237, 252)}
          fill="none"
          stroke={redColor}
          strokeWidth="2.4"
        />
        {tempPodTicks.map((t) => (
          <line
            key={t.key}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            stroke={t.isHot ? redColor : tickColor}
            strokeWidth={t.isMaj ? 1.8 : 0.95}
          />
        ))}
        <text
          x="122"
          y="275"
          fill={inkColor}
          fontSize="11"
          fontWeight="700"
          fontFamily="Outfit, sans-serif"
          textAnchor="middle"
        >
          C
        </text>
        <text
          x="129"
          y="218"
          fill={highTempOn ? '#ef4444' : inkColor}
          fontSize="11"
          fontWeight="700"
          fontFamily="Outfit, sans-serif"
          textAnchor="middle"
        >
          H
        </text>
        {/* Coolant thermometer icon */}
        <g transform="translate(146, 204)" stroke={subInk} strokeWidth="1.15" fill="none">
          <line x1="0" y1="0" x2="0" y2="8.5" strokeLinecap="round" />
          <line x1="0" y1="2.2" x2="2.8" y2="2.2" />
          <line x1="0" y1="4.6" x2="2.8" y2="4.6" />
          <path d="M -3.8 9.5 Q -1.9 7.6 0 9.5 Q 1.9 11.4 3.8 9.5" strokeLinecap="round" />
        </g>

        {/* FAR-RIGHT MINI-POD: FUEL E–F */}
        <path
          d={arcPath(776, 242, 37, -72, 33)}
          fill="none"
          stroke={ringStroke}
          strokeWidth="1.5"
        />
        <path
          d={arcPath(776, 242, 37, 33, 48)}
          fill="none"
          stroke={redColor}
          strokeWidth="2.4"
        />
        {fuelPodTicks.map((f) => (
          <line
            key={f.key}
            x1={f.x1}
            y1={f.y1}
            x2={f.x2}
            y2={f.y2}
            stroke={f.isLow ? redColor : tickColor}
            strokeWidth={f.isMaj ? 1.8 : 0.95}
          />
        ))}
        <text
          x="791"
          y="218"
          fill={inkColor}
          fontSize="11"
          fontWeight="700"
          fontFamily="Outfit, sans-serif"
          textAnchor="middle"
        >
          F
        </text>
        <text
          x="798"
          y="275"
          fill={lowFuelOn ? '#ef4444' : inkColor}
          fontSize="11"
          fontWeight="700"
          fontFamily="Outfit, sans-serif"
          textAnchor="middle"
        >
          E
        </text>
        {/* Fuel dispenser icon */}
        <g transform="translate(768, 203)" fill={lowFuelOn ? '#f97316' : subInk}>
          <rect x="0" y="1" width="6.5" height="9.5" rx="1" />
          <rect x="1.4" y="2.4" width="3.7" height="3.0" fill="#171a21" />
          <path d="M 6.5 2.8 L 8.6 4.5 L 8.6 9.0" stroke={lowFuelOn ? '#f97316' : subInk} strokeWidth="1.05" fill="none" />
        </g>
      </g>

      {/* DIGITAL CLOCK LCD (Left Dial Bottom-Center) */}
      <g>
        <rect
          x="261"
          y="210"
          width="58"
          height="21"
          rx="2.5"
          fill={lcdBgFill}
          stroke={lcdBorder}
          strokeWidth="1.2"
          filter={orangeLit && bloomOn ? 'url(#corollaOrangeGlow)' : undefined}
          style={{ opacity: Math.max(0.32, lcdOpacity) }}
        />
        {(isPowered || orangeLit) && (
          <text
            x="290"
            y="225.5"
            fill={lcdText}
            fontSize="13"
            fontWeight="700"
            fontFamily="'JetBrains Mono', monospace"
            textAnchor="middle"
            style={{ fontVariantNumeric: 'tabular-nums', opacity: Math.max(0.55, lcdOpacity) }}
          >
            {clockLabel}
          </text>
        )}
      </g>

      {/* DIGITAL ODO / TRIP LCD (Right Dial Bottom-Center — interactive tap cycles ODO/TRIP A/TRIP B) */}
      <g className="cursor-pointer" onClick={onToggleOdoMode}>
        <title>Tap to switch ODO / TRIP A / TRIP B</title>
        <rect
          x="591"
          y="210"
          width="78"
          height="23"
          rx="2.5"
          fill={lcdBgFill}
          stroke={lcdBorder}
          strokeWidth="1.2"
          filter={orangeLit && bloomOn ? 'url(#corollaOrangeGlow)' : undefined}
          style={{ opacity: Math.max(0.32, lcdOpacity) }}
        />
        {(isPowered || orangeLit) && (
          <>
            <text
              x="630"
              y="219.2"
              fill={lcdText}
              fontSize="6.4"
              fontWeight="800"
              fontFamily="Plus Jakarta Sans, sans-serif"
              textAnchor="middle"
              letterSpacing="0.5"
              style={{ opacity: Math.max(0.55, lcdOpacity) }}
            >
              {state.odoMode}
            </text>
            <text
              x="630"
              y="229.8"
              fill={lcdText}
              fontSize="12"
              fontWeight="800"
              fontFamily="'JetBrains Mono', monospace"
              textAnchor="middle"
              style={{ fontVariantNumeric: 'tabular-nums', opacity: Math.max(0.55, lcdOpacity) }}
            >
              {odoValueText}
            </text>
          </>
        )}
      </g>

      {/* TELLTALES & CENTER BRIDGE INDICATORS (Strictly inside clear bridge x=408..512 — ZERO gauge overlap) */}
      {/* Left & Right Turn Arrows — closely paired in upper center bridge with authentic light-green Toyota lenses */}
      <g
        className="cursor-pointer"
        onClick={() => onToggleTurn?.('LEFT')}
        style={{ opacity: leftTurnOn ? 1 : 0.09 }}
      >
        <polygon
          points="432,68 444,60 444,65 452,65 452,71 444,71 444,76"
          fill="#86efac"
          stroke="#bbf7d0"
          strokeWidth="0.6"
          filter={leftTurnOn && bloomOn ? 'url(#greenGearGlow)' : undefined}
        />
      </g>
      <g
        className="cursor-pointer"
        onClick={() => onToggleTurn?.('RIGHT')}
        style={{ opacity: rightTurnOn ? 1 : 0.09 }}
      >
        <polygon
          points="488,68 476,60 476,65 468,65 468,71 476,71 476,76"
          fill="#86efac"
          stroke="#bbf7d0"
          strokeWidth="0.6"
          filter={rightTurnOn && bloomOn ? 'url(#greenGearGlow)' : undefined}
        />
      </g>

      {/* Center Warning Lamps */}
      <g textAnchor="middle" fontFamily="Plus Jakarta Sans, sans-serif" fontWeight="800">
        {/* Tail/Headlights Indicator */}
        <g style={{ opacity: tailLampOn ? 1 : 0.07 }}>
          <circle cx="439" cy="92" r="3.4" fill="none" stroke="#86efac" strokeWidth="1.3" />
          <circle cx="446" cy="92" r="3.4" fill="none" stroke="#86efac" strokeWidth="1.3" />
        </g>

        {/* High Beam */}
        <g style={{ opacity: highBeamOn ? 1 : 0.06 }}>
          <rect x="470" y="87.5" width="13" height="9" rx="3" fill="#2563eb" />
          <text x="476.5" y="94.3" fill="#eff6ff" fontSize="6" textAnchor="middle">HI</text>
        </g>

        {/* ECO DRIVE badge */}
        <g style={{ opacity: ecoLit ? 1 : 0.07 }}>
          <rect
            x="440"
            y="107"
            width="40"
            height="14"
            rx="3"
            fill={ecoLit ? 'rgba(134,239,172,0.18)' : 'none'}
            stroke="#86efac"
            strokeWidth="1.2"
          />
          <text x="460" y="117" fill="#a7f3d0" fontSize="8.5" letterSpacing="0.8">
            ECO
          </text>
        </g>

        {/* Check Engine */}
        <g style={{ opacity: checkEngineOn ? 1 : 0.06 }}>
          <rect x="435" y="135" width="14" height="9" rx="1.5" fill="none" stroke="#f59e0b" strokeWidth="1.5" />
          <text x="442" y="152" fill="#f59e0b" fontSize="5.8">CHECK</text>
        </g>

        {/* Battery */}
        <g style={{ opacity: batteryWarnOn ? 1 : 0.06 }}>
          <rect x="470" y="135" width="14" height="9" rx="1" fill="none" stroke="#ef4444" strokeWidth="1.5" />
          <text x="477" y="142" fill="#ef4444" fontSize="6.5">- +</text>
        </g>

        {/* Oil Pressure */}
        <g style={{ opacity: oilWarnOn ? 1 : 0.06 }}>
          <path d="M 434 173 L 446 173 L 450 168 L 444 168 L 434 169 Z" fill="#ef4444" />
          <circle cx="451" cy="174" r="1.4" fill="#ef4444" />
        </g>

        {/* Seatbelt */}
        <g
          className="cursor-pointer"
          onClick={onToggleSeatbelt}
          style={{ opacity: seatbeltWarnOn ? 1 : 0.07 }}
        >
          <circle cx="477" cy="167" r="3" fill="#ef4444" />
          <path d="M 471 178 L 483 178 L 480 171 L 474 171 Z" fill="#ef4444" />
        </g>

        {/* Door Open */}
        <g
          className="cursor-pointer"
          onClick={onToggleDoor}
          style={{ opacity: doorWarnOn ? 1 : 0.06 }}
        >
          <rect x="437" y="194" width="10" height="12" rx="1.2" fill="none" stroke="#ef4444" strokeWidth="1.3" />
          <line x1="447" y1="198" x2="452" y2="195" stroke="#ef4444" strokeWidth="1.3" />
        </g>

        {/* ABS */}
        <g style={{ opacity: absWarnOn ? 1 : 0.06 }}>
          <circle cx="477" cy="200" r="7" fill="none" stroke="#f59e0b" strokeWidth="1.2" />
          <text x="477" y="202.2" fill="#f59e0b" fontSize="5.5">ABS</text>
        </g>

        {/* Fog Lamp */}
        <g style={{ opacity: fogLampOn ? 1 : 0.05 }}>
          <circle cx="460" cy="227" r="4" fill="#22c55e" />
        </g>
      </g>

      {/* Signature Outer-Right Glowing Red (!) Brake Lamp (clean clearance from Speedo & Fuel Pod) */}
      <g style={{ opacity: brakeWarnOn ? 1 : 0.08 }}>
        <circle
          cx="796"
          cy="162"
          r="9"
          fill="none"
          stroke="#ef4444"
          strokeWidth="2.1"
          filter={brakeWarnOn && bloomOn ? 'url(#redNeedleGlow)' : undefined}
        />
        <path d="M 785 155 A 13 13 0 0 0 785 169" fill="none" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" />
        <path d="M 807 155 A 13 13 0 0 1 807 169" fill="none" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" />
        <text
          x="796"
          y="166.5"
          fill="#ef4444"
          fontSize="12"
          fontWeight="900"
          fontFamily="Plus Jakarta Sans, sans-serif"
          textAnchor="middle"
        >
          !
        </text>
      </g>

      {/* PHYSICAL NEEDLES LAYER */}
      <g style={{ opacity: needleOpacity }}>
        {/* Left Tachometer Needle */}
        {renderNeedleMotionTrails(290, 168, rpmAngle, 13, 94, rpmVelDeg, '#ff3b1f', 2.4, 0.85)}
        <g transform={`rotate(${rpmAngle} 290 168)`}>
          <polygon
            points="271,165.8 385,167.3 385,168.7 271,170.2"
            fill="#ff3b1f"
            filter={bloomOn && (isPowered || orangeLit) ? 'url(#redNeedleGlow)' : undefined}
          />
          <circle cx="290" cy="168" r="13.5" fill="#272b34" stroke="#475569" strokeWidth="1.4" />
          <circle cx="290" cy="168" r="6.8" fill="#181b22" />
        </g>

        {/* Right Speedometer Needle */}
        {renderNeedleMotionTrails(630, 168, speedAngle, 13, 94, speedVelDeg, '#ff3b1f', 2.4, 0.85)}
        <g transform={`rotate(${speedAngle} 630 168)`}>
          <polygon
            points="611,165.8 725,167.3 725,168.7 611,170.2"
            fill="#ff3b1f"
            filter={bloomOn && (isPowered || orangeLit) ? 'url(#redNeedleGlow)' : undefined}
          />
          <circle cx="630" cy="168" r="13.5" fill="#272b34" stroke="#475569" strokeWidth="1.4" />
          <circle cx="630" cy="168" r="6.8" fill="#181b22" />
        </g>

        {/* Far-Left Coolant Temp Needle */}
        <g transform={`rotate(${tempAngle} 144 242)`}>
          <polygon
            points="138.5,240.8 179,241.4 179,242.6 138.5,243.2"
            fill="#ff3b1f"
            filter={bloomOn && (isPowered || orangeLit) ? 'url(#redNeedleGlow)' : undefined}
          />
          <circle cx="144" cy="242" r="7.6" fill="#272b34" stroke="#475569" strokeWidth="1.2" />
          <circle cx="144" cy="242" r="3.4" fill="#181b22" />
        </g>

        {/* Far-Right Fuel Level Needle */}
        <g transform={`rotate(${fuelAngle} 776 242)`}>
          <polygon
            points="770.5,240.8 811,241.4 811,242.6 770.5,243.2"
            fill="#ff3b1f"
            filter={bloomOn && (isPowered || orangeLit) ? 'url(#redNeedleGlow)' : undefined}
          />
          <circle cx="776" cy="242" r="7.6" fill="#272b34" stroke="#475569" strokeWidth="1.2" />
          <circle cx="776" cy="242" r="3.4" fill="#181b22" />
        </g>
      </g>

      {/* Physical Clock / Illum Stalk Pin (Left Pod) */}
      <g>
        <circle cx="170" cy="274" r="7.2" fill="#1c2028" stroke="#3f4654" strokeWidth="1.4" />
        <circle cx="170" cy="274" r="3.6" fill="#11141a" />
      </g>

      {/* Physical Interactive ODO / Trip Reset Stalk Pin (Right Pod) */}
      <g
        className="cursor-pointer"
        onPointerDown={onStalkDown}
        onPointerUp={onStalkUp}
        onPointerLeave={onStalkCancel}
        onPointerCancel={onStalkCancel}
      >
        <title>Tap: switch ODO / TRIP A / TRIP B · Hold 0.5s: reset active Trip</title>
        <circle cx="750" cy="274" r="10" fill="transparent" />
        <circle
          cx="750"
          cy="274"
          r={stalkPressed ? 6.4 : 7.2}
          fill={stalkPressed ? '#131822' : '#1c2028'}
          stroke={stalkPressed ? '#ff7b18' : '#3f4654'}
          strokeWidth="1.4"
        />
        <circle cx="750" cy="274" r="3.6" fill={stalkPressed ? '#ff7b18' : '#11141a'} />
      </g>
    </g>
  );
};
