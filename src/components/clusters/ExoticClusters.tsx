import React, { useState } from 'react';
import {
  BrandClusterProps,
  ClusterOemTelltales,
  arcPath,
  getClusterCommonFlags,
  polar,
  renderNeedleMotionTrails,
  ringBandPath,
} from './ClusterPrimitives';

type LfaMenuKey = 'SPEED_IND' | 'REV_IND' | 'STATUS' | 'LAP_TIMER' | 'BRIGHTNESS' | 'SETTINGS';

function formatClockTime(): string {
  const d = new Date();
  const hh = d.getHours().toString().padStart(2, '0');
  const mm = d.getMinutes().toString().padStart(2, '0');
  return `${hh}:${mm}`;
}

export const ExoticClusters: React.FC<BrandClusterProps> = (props) => {
  const {
    variant,
    state,
    spec,
    speedUnit = 'KMH',
    ambientTempC = 20,
    isPowered,
    dialOpacity,
    needleOpacity,
    mfdOpacity = dialOpacity,
    gaugePowerFrac = isPowered ? 1 : 0,
    displayRpm = Math.max(0, state.rpm) * gaugePowerFrac,
    displaySpeedKmh = Math.max(0, state.speedKmh) * gaugePowerFrac,
    needleMotion,
    effectiveFuel,
    tempClamped,
    odoValueText,
    lowFuelOn,
    highTempOn,
    doorWarnOn,
    brakeWarnOn,
    seatbeltWarnOn,
    onToggleOdoMode,
    stalkPressed = false,
    onStalkDown,
    onStalkUp,
    onStalkCancel,
  } = props;

  // Lexus LFA motorized sliding ring state (persists smoothly across 60Hz ticks)
  const [lfaSlidRight, setLfaSlidRight] = useState(false);
  const [lfaSelectedMenu, setLfaSelectedMenu] = useState<LfaMenuKey>('BRIGHTNESS');
  const [lfaSpeedInd, setLfaSpeedInd] = useState<number>(250);
  const [lfaRevIndOn, setLfaRevIndOn] = useState(true);
  const [lfaLapRunning, setLfaLapRunning] = useState(false);
  const [lfaBrightnessIdx, setLfaBrightnessIdx] = useState(0); // 0=100%, 1=80%, 2=60%

  const { gearLabel, tempFrac } = getClusterCommonFlags(props);
  const isMph = speedUnit === 'MPH';
  const unitLabel = isMph ? 'mph' : 'km/h';
  const speedVal = Math.max(0, isMph ? displaySpeedKmh * 0.621371 : displaySpeedKmh);
  const speedDisplay = Math.round(speedVal);
  const rpm = Math.max(0, displayRpm);
  const nm = needleMotion ?? { rpmPerSec: 0, speedKmhPerSec: 0, boostPsiPerSec: 0 };

  const coolantDisplayC = Math.round(tempClamped);
  const coolantDisplayVal = isMph ? Math.round((tempClamped * 9) / 5 + 32) : coolantDisplayC;
  const tempUnit = isMph ? '°F' : '°C';
  const ambientDisplayVal = isMph ? Math.round((ambientTempC * 9) / 5 + 32) : Math.round(ambientTempC);

  const oilTempC = Math.round(
    Math.max(20, Math.min(160, tempClamped + (state.isRunning ? 10 + (rpm / 9000) * 20 : 0)))
  );
  const oilTempDisplay = isMph ? Math.round((oilTempC * 9) / 5 + 32) : oilTempC;
  const oilTempFrac = Math.max(0, Math.min(1, (oilTempC - 38) / 122));

  // Oil pressure in kPa x100 (0..8 scale, matching real LFA!)
  const oilPressBar = state.isRunning
    ? Math.max(1.2, Math.min(7.6, 2.0 + (rpm / 9000) * 4.8 - Math.max(0, oilTempC - 90) * 0.015))
    : 0;
  const oilPressFrac = Math.max(0, Math.min(1, oilPressBar / 8.0));

  const fuelFrac = Math.max(0, Math.min(1, effectiveFuel));
  const clockStr = formatClockTime();

  // Live estimated power readout for LFA Status panel
  const estHp = state.isRunning
    ? Math.round(spec.peakHp * Math.max(0, Math.min(1, Math.pow(rpm / 8700, 1.45))) * (0.12 + state.throttle * 0.88))
    : 0;

  // ===========================================================================
  // 2011 LEXUS LFA (1LR-GUE 4.8L V10) — Authentic Motorized White-Ring TFT
  // Matches reference photo: pure black canvas, crisp white donut tach band
  // with red 9-10 sector, inner black center screen (speed / divider / gear),
  // sleek curved outer side arcs, and motorized slide-right telemetry menu!
  // ===========================================================================
  if (variant === '1LR-V10') {
    const cx = 460;
    const cy = 158;
    const maxRpm = 10000;
    // Matches real LFA photo: 0 sits at ~92 deg (bottom, slight left of 6 o'clock), sweeping clockwise 240 deg to 10 at ~332 deg (~2 o'clock)
    const startDeg = 92;
    const sweepDeg = 240;
    const rpmFrac = Math.max(0, Math.min(1, rpm / maxRpm));
    const rpmAngle = startDeg + rpmFrac * sweepDeg;
    const rpmVelDeg = (nm.rpmPerSec / maxRpm) * sweepDeg;

    const isRedZone = isPowered && rpm >= 8500;
    const isYellowZone = isPowered && !isRedZone && rpm >= 7500;
    const isSportMode = !!state.brandModeActive;
    const ringGlowStroke = isRedZone ? '#ef4444' : isYellowZone ? '#facc15' : '#e2e8f0';

    // Motorized slide translation: +138px cleanly parks the donut beside the left Menu & curved divider arcs
    const ringTranslateX = lfaSlidRight ? 138 : 0;
    const slidCx = cx + 138;
    const lfaBrightLevels = [1.0, 0.82, 0.65];
    const lfaBrightMult = lfaBrightLevels[lfaBrightnessIdx];
    const lfaAvgSpeed = isMph ? Math.round((state.speedKmh > 1 ? state.speedKmh * 0.58 : 21) * 0.621371) : Math.round(state.speedKmh > 1 ? state.speedKmh * 0.58 : 34);
    const lfaSpeedWarnLabel =
      lfaSpeedInd === 0
        ? 'OFF'
        : `${isMph ? Math.round(lfaSpeedInd * 0.621371) : lfaSpeedInd}`;
    const lfaMenuRows: Array<{ key: LfaMenuKey; label: string; value?: string; hasDots?: boolean; hasArrow?: boolean }> = [
      { key: 'SPEED_IND', label: 'Speed Ind', value: lfaSpeedWarnLabel, hasArrow: true },
      { key: 'REV_IND', label: 'Rev Ind', hasDots: true, hasArrow: true },
      { key: 'STATUS', label: 'Status', value: `${oilTempDisplay}${tempUnit}`, hasArrow: true },
      { key: 'LAP_TIMER', label: 'Lap Timer', value: lfaLapRunning ? 'RUN' : 'OFF', hasArrow: true },
      { key: 'BRIGHTNESS', label: 'Brightness', value: `${Math.round(lfaBrightMult * 100)}%` },
      { key: 'SETTINGS', label: 'Settings', value: state.odoMode, hasArrow: true },
    ];
    const handleLfaMenuClick = (key: LfaMenuKey) => {
      setLfaSelectedMenu(key);
      if (key === 'SPEED_IND') {
        setLfaSpeedInd((v) => (v === 250 ? 200 : v === 200 ? 120 : v === 120 ? 0 : 250));
      } else if (key === 'REV_IND') {
        setLfaRevIndOn((v) => !v);
      } else if (key === 'LAP_TIMER') {
        setLfaLapRunning((v) => !v);
      } else if (key === 'BRIGHTNESS') {
        setLfaBrightnessIdx((i) => (i + 1) % 3);
      } else if (key === 'SETTINGS') {
        onToggleOdoMode();
      }
    };
    const lfaSpeedWarnLit = isPowered && lfaSpeedInd > 0 && state.speedKmh >= lfaSpeedInd;

    // Curved outer side arc helper geometry (radius 258 around center 460,158)
    const arcR = 252;
    const leftTopStart = 186;
    const leftTopEnd = 224;
    const leftBotStart = 174;
    const leftBotEnd = 136;
    const rightTopStart = 354;
    const rightTopEnd = 316;
    const rightBotStart = 6;
    const rightBotEnd = 44;

    const tempArcEnd = leftTopStart + Math.max(0.02, tempFrac) * (leftTopEnd - leftTopStart);
    const fuelArcEnd = leftBotStart + Math.max(0.02, fuelFrac) * (leftBotEnd - leftBotStart);
    const oilTempArcEnd = rightTopStart + Math.max(0.02, oilTempFrac) * (rightTopEnd - rightTopStart);
    const oilPressArcEnd = rightBotStart + Math.max(0.02, oilPressFrac) * (rightBotEnd - rightBotStart);

    // Tapered thin red needle points strictly from center outward across black disc & white band
    const needleRad = (rpmAngle * Math.PI) / 180;
    const nx = Math.cos(needleRad);
    const ny = Math.sin(needleRad);
    const px = -ny;
    const py = nx;
    const nBase = 24;
    const nTip = 128;
    const lfaNeedlePts = [
      `${(cx + nx * nTip).toFixed(1)},${(cy + ny * nTip).toFixed(1)}`,
      `${(cx + nx * nBase + px * 2.8).toFixed(1)},${(cy + ny * nBase + py * 2.8).toFixed(1)}`,
      `${(cx + nx * nBase - px * 2.8).toFixed(1)},${(cy + ny * nBase - py * 2.8).toFixed(1)}`,
    ].join(' ');

    return (
      <g>
        <defs>
          <radialGradient id="lfaRedGlow" cx="50%" cy="50%" r="54%">
            <stop offset="56%" stopColor={ringGlowStroke} stopOpacity={isRedZone ? '0.52' : isYellowZone ? '0.32' : '0.08'} />
            <stop offset="100%" stopColor={ringGlowStroke} stopOpacity="0" />
          </radialGradient>
          <linearGradient id="lfaMetalBezel" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#94a3b8" />
            <stop offset="48%" stopColor="#f8fafc" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
        </defs>

        {/* Pure Pitch-Black LFA TFT Background */}
        <rect x="0" y="0" width="920" height="330" fill="#000000" />

        {/* === LEFT MENU PANEL (authentic LFA slide-right layout, pure black/white/red colors preserved!) === */}
        <g
          style={{
            opacity: lfaSlidRight && isPowered ? lfaBrightMult : 0,
            transform: lfaSlidRight ? 'translateX(0px)' : 'translateX(-24px)',
            transition: 'opacity 300ms ease, transform 500ms cubic-bezier(0.22, 1, 0.36, 1)',
            pointerEvents: lfaSlidRight ? 'auto' : 'none',
          }}
        >
          {/* Top ambient temp & coolant icon header */}
          <text x="194" y="42" fill="#f8fafc" fontSize="16" fontWeight="700" fontFamily="ui-sans-serif, system-ui, sans-serif">
            {ambientDisplayVal}{tempUnit}
          </text>
          <text x="398" y="42" textAnchor="middle" fill={highTempOn ? '#e6331f' : '#e2e8f0'} fontSize="14" fontWeight="700">≈</text>
          <text x="456" y="36" textAnchor="end" fill="#cbd5e1" fontSize="10" fontWeight="700">
            {isMph ? '265°F' : '130°C'}
          </text>

          {/* Menu Title Bar */}
          <text x="150" y="64" fill="#cbd5e1" fontSize="12.5" fontWeight="600" letterSpacing="0.4">
            Menu
          </text>
          <line x1="142" y1="71" x2="430" y2="71" stroke="#475569" strokeWidth="1" />

          {/* Stacked LFA Menu Rows — active row uses crisp solid white inverted bar with black text */}
          {lfaMenuRows.map((row, idx) => {
            const selected = lfaSelectedMenu === row.key;
            const ry = 76 + idx * 31;
            // Curved right taper hugging the coolant/fuel divider arc while clearing 100 / 1/1 labels
            const rowW = idx === 0 ? 278 : idx === 1 ? 264 : idx === 2 ? 236 : idx === 3 ? 236 : idx === 4 ? 264 : 278;
            return (
              <g
                key={row.key}
                onClick={(e) => {
                  e.stopPropagation();
                  handleLfaMenuClick(row.key);
                }}
                style={{ cursor: 'pointer' }}
              >
                {selected ? (
                  <rect x="138" y={ry} width={rowW} height="27" rx="2" fill="#f3f5f8" />
                ) : (
                  <rect x="138" y={ry} width={rowW} height="27" rx="2" fill="#000000" />
                )}
                <text
                  x="150"
                  y={ry + 18}
                  fill={selected ? '#090b10' : '#f1f5f9'}
                  fontSize="12.5"
                  fontWeight={selected ? '800' : '600'}
                >
                  {row.label}
                </text>
                {row.hasDots ? (
                  <g transform={`translate(${138 + rowW - 60}, ${ry + 7})`}>
                    <rect x="0" y="0" width="38" height="13" rx="6.5" fill={selected ? '#cbd5e1' : '#1e293b'} />
                    <circle cx="10" cy="6.5" r="3.6" fill={lfaRevIndOn ? '#22c55e' : '#475569'} />
                    <circle cx="19" cy="6.5" r="3.6" fill={lfaRevIndOn ? '#facc15' : '#475569'} />
                    <circle cx="28" cy="6.5" r="3.6" fill={lfaRevIndOn ? '#e6331f' : '#475569'} />
                  </g>
                ) : row.value ? (
                  <text
                    x={138 + rowW - (row.hasArrow ? 18 : 10)}
                    y={ry + 18}
                    textAnchor="end"
                    fill={selected ? '#090b10' : lfaSpeedWarnLit && row.key === 'SPEED_IND' ? '#e6331f' : '#e2e8f0'}
                    fontSize={row.key === 'SPEED_IND' ? '11.5' : '11'}
                    fontWeight="700"
                    fontFamily="ui-monospace, monospace"
                  >
                    {row.value}
                  </text>
                ) : null}
                {row.hasArrow && (
                  <text
                    x={138 + rowW - 8}
                    y={ry + 18}
                    textAnchor="end"
                    fill={selected ? '#334155' : '#94a3b8'}
                    fontSize="11"
                    fontWeight="700"
                  >
                    ›
                  </text>
                )}
                <line x1="142" y1={ry + 28} x2={138 + rowW - 2} y2={ry + 28} stroke="#334155" strokeWidth="0.9" />
              </g>
            );
          })}

          {/* Compact Bottom Clock & Fuel Icon Strip */}
          <text x="192" y="286" fill="#f8fafc" fontSize="16" fontWeight="700" fontFamily="ui-monospace, monospace">
            {clockStr}
          </text>
          <text x="398" y="286" textAnchor="middle" fill={lowFuelOn ? '#facc15' : '#f1f5f9'} fontSize="13.5" fontWeight="800">
            ⛽
          </text>
          <text x="456" y="287" textAnchor="end" fill="#cbd5e1" fontSize="10" fontWeight="700">
            0
          </text>

          {/* Compact live telemetry strip along far-left when Status is selected */}
          {lfaSelectedMenu === 'STATUS' && (
            <g transform="translate(22, 86)">
              <text x="0" y="10" fill="#94a3b8" fontSize="9.5" fontWeight="700" letterSpacing="1">OIL TEMP</text>
              <text x="0" y="26" fill="#f8fafc" fontSize="14" fontWeight="800" fontFamily="ui-monospace, monospace">{oilTempDisplay}{tempUnit}</text>
              <text x="0" y="54" fill="#94a3b8" fontSize="9.5" fontWeight="700" letterSpacing="1">OIL PRESS</text>
              <text x="0" y="70" fill="#f8fafc" fontSize="14" fontWeight="800" fontFamily="ui-monospace, monospace">{oilPressBar.toFixed(1)}</text>
              <text x="0" y="98" fill="#94a3b8" fontSize="9.5" fontWeight="700" letterSpacing="1">POWER</text>
              <text x="0" y="114" fill="#f8fafc" fontSize="14" fontWeight="800" fontFamily="ui-monospace, monospace">{estHp} HP</text>
              <text x="0" y="142" fill="#94a3b8" fontSize="9.5" fontWeight="700" letterSpacing="1">BATTERY</text>
              <text x="0" y="158" fill="#f8fafc" fontSize="14" fontWeight="800" fontFamily="ui-monospace, monospace">{state.batteryVoltage.toFixed(1)}V</text>
            </g>
          )}

          {/* Sleek Curved Vertical Water Temp & Fuel Divider Arcs hugging LEFT side of slid-right ring */}
          <g>
            {/* Upper curved Water Temp arc */}
            <path d={arcPath(slidCx, cy, 182, 183, 224)} fill="none" stroke="#334155" strokeWidth="9" strokeLinecap="butt" />
            <path
              d={arcPath(slidCx, cy, 182, 183, 183 + Math.max(0.03, tempFrac) * 41)}
              fill="none"
              stroke={highTempOn ? '#e6331f' : '#f3f5f8'}
              strokeWidth="6.5"
              strokeLinecap="butt"
            />
            <path d={arcPath(slidCx, cy, 182, 217, 224)} fill="none" stroke="#e6331f" strokeWidth="6.5" />
            <text x={slidCx - 191} y={cy + 2} textAnchor="end" fill="#cbd5e1" fontSize="9.5" fontWeight="700">
              {isMph ? '100' : '40'}
            </text>

            {/* Lower curved Fuel arc */}
            <path d={arcPath(slidCx, cy, 182, 177, 136)} fill="none" stroke="#334155" strokeWidth="9" strokeLinecap="butt" />
            <path
              d={arcPath(slidCx, cy, 182, 177, 177 - Math.max(0.03, fuelFrac) * 41)}
              fill="none"
              stroke={lowFuelOn ? '#facc15' : '#f3f5f8'}
              strokeWidth="6.5"
              strokeLinecap="butt"
            />
            <text x={slidCx - 191} y={cy + 19} textAnchor="end" fill="#cbd5e1" fontSize="9.5" fontWeight="700">
              1/1
            </text>
          </g>
        </g>

        {/* === CURVED OUTER SIDE GAUGES (fade cleanly when motorized ring glides RIGHT) === */}
        <g
          opacity={lfaSlidRight ? 0 : mfdOpacity}
          style={{ transition: 'opacity 260ms ease' }}
        >
          {/* Upper-Left Curved Arc: Water Temp */}
          <path d={arcPath(cx, cy, arcR, leftTopStart, leftTopEnd)} fill="none" stroke="#334155" strokeWidth="14" strokeLinecap="butt" />
          <path d={arcPath(cx, cy, arcR, leftTopStart, tempArcEnd)} fill="none" stroke={highTempOn ? '#ef4444' : '#cbd5e1'} strokeWidth="10" strokeLinecap="butt" />
          <path d={arcPath(cx, cy, arcR + 10, leftTopStart, leftTopEnd)} fill="none" stroke="#94a3b8" strokeWidth="1.2" />
          <text x="200" y="57" fill="#e2e8f0" fontSize="10.5" fontWeight="700">{isMph ? '265°F' : '130°C'}</text>
          <text x="192" y="138" fill="#e2e8f0" fontSize="10" fontWeight="700">{isMph ? '100' : '40'}</text>
          <text x="242" y="114" textAnchor="middle" fill="#e2e8f0" fontSize="14" fontWeight="800">≈</text>
          <text x="180" y="164" fill={highTempOn ? '#ef4444' : '#f8fafc'} fontSize="18" fontWeight="800" fontFamily="ui-monospace, monospace">
            {coolantDisplayVal}{tempUnit}
          </text>

          {/* Lower-Left Curved Arc: Fuel Level */}
          <path d={arcPath(cx, cy, arcR, leftBotStart, leftBotEnd)} fill="none" stroke="#334155" strokeWidth="14" strokeLinecap="butt" />
          <path d={arcPath(cx, cy, arcR, leftBotStart, fuelArcEnd)} fill="none" stroke={lowFuelOn ? '#facc15' : '#cbd5e1'} strokeWidth="10" strokeLinecap="butt" />
          <path d={arcPath(cx, cy, arcR + 10, leftBotStart, leftBotEnd)} fill="none" stroke="#94a3b8" strokeWidth="1.2" />
          <text x="192" y="186" fill="#e2e8f0" fontSize="10.5" fontWeight="700">1/1</text>
          <text x="204" y="266" fill="#e2e8f0" fontSize="10.5" fontWeight="700">E</text>
          <text x="242" y="218" textAnchor="middle" fill={lowFuelOn ? '#facc15' : '#f8fafc'} fontSize="13" fontWeight="800">
            ◀⛽
          </text>

          {/* Upper-Right Curved Arc: Oil Temp */}
          <path d={arcPath(cx, cy, arcR, rightTopStart, rightTopEnd)} fill="none" stroke="#334155" strokeWidth="14" strokeLinecap="butt" />
          <path d={arcPath(cx, cy, arcR, rightTopStart, oilTempArcEnd)} fill="none" stroke={oilTempC >= 125 ? '#ef4444' : '#cbd5e1'} strokeWidth="10" strokeLinecap="butt" />
          <path d={arcPath(cx, cy, arcR + 10, rightTopStart, rightTopEnd)} fill="none" stroke="#94a3b8" strokeWidth="1.2" />
          <text x="676" y="57" fill="#e2e8f0" fontSize="10.5" fontWeight="700">{isMph ? '320°F' : '160°C'}</text>
          <text x="720" y="138" fill="#e2e8f0" fontSize="10" fontWeight="700">{isMph ? '100' : '40'}</text>
          <text x="678" y="114" textAnchor="middle" fill="#e2e8f0" fontSize="11" fontWeight="800">OIL°</text>
          <text x="738" y="164" textAnchor="end" fill="#f8fafc" fontSize="18" fontWeight="800" fontFamily="ui-monospace, monospace">
            {clockStr}
          </text>

          {/* Lower-Right Curved Arc: Oil Pressure */}
          <path d={arcPath(cx, cy, arcR, rightBotStart, rightBotEnd)} fill="none" stroke="#334155" strokeWidth="14" strokeLinecap="butt" />
          <path d={arcPath(cx, cy, arcR, rightBotStart, oilPressArcEnd)} fill="none" stroke="#cbd5e1" strokeWidth="10" strokeLinecap="butt" />
          <path d={arcPath(cx, cy, arcR + 10, rightBotStart, rightBotEnd)} fill="none" stroke="#94a3b8" strokeWidth="1.2" />
          <text x="726" y="190" fill="#e2e8f0" fontSize="10.5" fontWeight="700">8</text>
          <text x="716" y="266" fill="#e2e8f0" fontSize="10.5" fontWeight="700">0</text>
          <text x="652" y="274" fill="#94a3b8" fontSize="9.5" fontWeight="700">x100kPa</text>
          <text x="678" y="218" textAnchor="middle" fill="#e2e8f0" fontSize="11" fontWeight="800">BAR</text>
        </g>

        {/* === MOTORIZED GLIDING WHITE-RING TACHOMETER (smooth physical slide RIGHT!) === */}
        <g
          style={{
            transform: `translateX(${ringTranslateX}px)`,
            transition: 'transform 540ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Ambient Ring Warning Glow */}
          <circle cx={cx} cy={cy} r="154" fill="url(#lfaRedGlow)" opacity={isPowered && (isYellowZone || isRedZone) ? 1 : 0} />

          {/* Crisp Full White LFA Donut Ring (matches photo exactly!) */}
          <g opacity={isPowered ? Math.max(0.22, dialOpacity) : 0.14}>
            <circle cx={cx} cy={cy} r="136" fill="#f3f5f8" stroke="url(#lfaMetalBezel)" strokeWidth="3.5" />

            {/* Iconic Solid Vermilion-Red 9..10 Redline Sector */}
            <path
              d={ringBandPath(cx, cy, 86, 134, startDeg + 0.9 * sweepDeg, startDeg + sweepDeg)}
              fill="#e6331f"
            />
            {/* Dynamic Yellow/Red Warning Accent Rim at High RPM */}
            {(isYellowZone || isRedZone) && (
              <circle
                cx={cx}
                cy={cy}
                r="134.5"
                fill="none"
                stroke={isRedZone ? '#ef4444' : '#facc15'}
                strokeWidth={isRedZone ? '5' : '3.5'}
              />
            )}

            {/* Fine Crisp Black Ticks along Outer Edge of White Donut (0..10 every 100 RPM) */}
            {Array.from({ length: 101 }).map((_, idx) => {
              const ang = startDeg + (idx / 100) * sweepDeg;
              const isMajor = idx % 10 === 0;
              const isHalf = idx % 5 === 0;
              const p1 = polar(cx, cy, 133.5, ang);
              const p2 = polar(cx, cy, isMajor ? 120 : isHalf ? 124 : 128, ang);
              return (
                <line
                  key={`lfa-tk-${idx}`}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="#0f172a"
                  strokeWidth={isMajor ? 2.6 : isHalf ? 1.5 : 0.95}
                />
              );
            })}

            {/* Bold Black Numerals 0..10 Inside White Band */}
            {Array.from({ length: 11 }).map((_, num) => {
              const ang = startDeg + (num / 10) * sweepDeg;
              const p = polar(cx, cy, 106, ang);
              return (
                <text
                  key={`lfa-num-${num}`}
                  x={p.x}
                  y={p.y + 6.5}
                  textAnchor="middle"
                  fill={num >= 9 ? '#0b0f17' : '#090b10'}
                  fontSize={num === 10 ? '18' : '20'}
                  fontWeight="700"
                  fontFamily="ui-sans-serif, system-ui, sans-serif"
                >
                  {num}
                </text>
              );
            })}

            {/* Exact x1000 r/min placement right beside 0 in lower white band */}
            <text x={cx + 28} y={cy + 104} fill="#111827" fontSize="9.5" fontWeight="700">x1000</text>
            <text x={cx + 28} y={cy + 114} fill="#111827" fontSize="9.5" fontWeight="700">r/min</text>
          </g>

          {/* Pitch-Black Circular Inner Digital Screen */}
          <circle
            cx={cx}
            cy={cy}
            r="86"
            fill="#000000"
            stroke={isRedZone ? '#ef4444' : isYellowZone ? '#facc15' : '#1e293b'}
            strokeWidth={isRedZone ? '2.5' : '1.4'}
          />

          {/* Inner Screen: Giant White Speed / Horizontal Line / Giant Gear + Mode */}
          <g opacity={isPowered ? 1 : 0.14}>
            <text
              x={cx}
              y={cy - 22}
              textAnchor="middle"
              fill="#f8fafc"
              fontSize="44"
              fontWeight="800"
              fontFamily="ui-monospace, monospace"
              letterSpacing="-1.5"
            >
              {speedDisplay}
            </text>
            <text x={cx} y={cy - 6} textAnchor="middle" fill="#cbd5e1" fontSize="11.5" fontWeight="700">
              {unitLabel}
            </text>

            {/* Razor-Sharp Horizontal Divider Line */}
            <line x1={cx - 56} y1={cy + 4} x2={cx + 56} y2={cy + 4} stroke="#cbd5e1" strokeWidth="1.6" />

            {/* Giant Gear Readout + R/N/D strip & Avg/ODO when slid right */}
            {lfaSlidRight && (
              <>
                <text x={cx - 32} y={cy + 36} textAnchor="middle" fill="#64748b" fontSize="14" fontWeight="700">R</text>
                <text x={cx + 32} y={cy + 36} textAnchor="middle" fill="#64748b" fontSize="14" fontWeight="700">D</text>
              </>
            )}
            <text
              x={cx}
              y={lfaSlidRight ? cy + 38 : cy + 46}
              textAnchor="middle"
              fill={isRedZone ? '#ef4444' : '#f8fafc'}
              fontSize={lfaSlidRight ? '34' : '40'}
              fontWeight="900"
              fontFamily="ui-sans-serif, system-ui, sans-serif"
            >
              {gearLabel}
            </text>
            {lfaSlidRight ? (
              <g
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleOdoMode();
                }}
                onPointerDown={onStalkDown}
                onPointerUp={onStalkUp}
                onPointerCancel={onStalkCancel}
                style={{ cursor: 'pointer' }}
              >
                <text x={cx} y={cy + 52} textAnchor="middle" fill={isSportMode ? '#f97316' : '#cbd5e1'} fontSize="9.5" fontWeight="800" letterSpacing="1.2">
                  {isSportMode ? 'SPORT' : 'AUTO'}
                </text>
                <text x={cx} y={cy + 65} textAnchor="middle" fill="#94a3b8" fontSize="8.5" fontWeight="700">
                  AVG {lfaAvgSpeed} {unitLabel.toUpperCase()}
                </text>
                <text x={cx} y={cy + 77} textAnchor="middle" fill={stalkPressed ? '#facc15' : '#f8fafc'} fontSize="9.5" fontWeight="800" fontFamily="ui-monospace, monospace">
                  {odoValueText}
                </text>
              </g>
            ) : (
              <text x={cx} y={cy + 62} textAnchor="middle" fill={isSportMode ? '#f97316' : '#cbd5e1'} fontSize="10.5" fontWeight="800" letterSpacing="1.6">
                {isSportMode ? 'SPORT' : 'NORMAL'}
              </text>
            )}
          </g>

          {/* Iconic Sharp Red-Orange LFA Needle */}
          {isPowered && Math.abs(rpmVelDeg) > 45 &&
            renderNeedleMotionTrails(cx, cy, rpmAngle, 30, 128, rpmVelDeg, '#ef4444', 2.8, 0.9)}
          <polygon
            points={lfaNeedlePts}
            fill="#e6331f"
            opacity={isPowered ? Math.max(0.85, needleOpacity) : 0.25}
          />
        </g>

        {/* === CLICKABLE MOTORIZED RING SLIDE CONTROL BUTTON (easy tap on mobile & desktop!) === */}
        <g
          onClick={(e) => {
            e.stopPropagation();
            setLfaSlidRight((v) => !v);
          }}
          style={{ cursor: 'pointer' }}
        >
          <rect
            x="788"
            y="14"
            width="116"
            height="28"
            rx="6"
            fill={lfaSlidRight ? '#e2e8f0' : '#0f172a'}
            stroke={lfaSlidRight ? '#ffffff' : '#64748b'}
            strokeWidth="1.3"
          />
          <text
            x="846"
            y="32"
            textAnchor="middle"
            fill={lfaSlidRight ? '#020617' : '#f8fafc'}
            fontSize="10.5"
            fontWeight="800"
            letterSpacing="1"
          >
            {lfaSlidRight ? '◀ CENTER' : 'MENU / SLIDE ▸'}
          </text>
        </g>

        <ClusterOemTelltales props={props} y={312} />
      </g>
    );
  }

  // ===========================================================================
  // 2018 FERRARI 812 SUPERFAST (F140GA 6.5L V12)
  // Matches reference photo EXACTLY:
  // - Central brushed metallic-silver analog tachometer with bold hollow racing
  //   numerals 0..10 (red 9 & 10), iconic trapezoidal lower-right black gear
  //   window, redline arc 8.5..10, mini Stallion emblem at 9 o'clock!
  // - Left TFT: yellow angled RACE/SPORT badge, car door-open graphic + fuel bar
  //   at bottom, twin circular Water Temp & Oil Temp mini-dials + outside temp!
  // - Right TFT: diagonal brushed-silver-to-black glass, clock, giant crisp
  //   hollow-style digital speedometer numeral + bottom audio/status bar!
  // ===========================================================================
  const cx = 460;
  const cy = 162;
  const maxRpm = 10000;
  // Matches real Ferrari 812 photo: 0 sits at bottom-left (~92 deg), 5 near 9 o'clock (~195 deg), 7 near 12 o'clock (~270 deg), 10 near 3 o'clock (~355 deg)!
  const startDeg = 92;
  const sweepDeg = 266;
  const rpmFrac = Math.max(0, Math.min(1, rpm / maxRpm));
  const rpmAngle = startDeg + rpmFrac * sweepDeg;
  const rpmVelDeg = (nm.rpmPerSec / maxRpm) * sweepDeg;
  const isRaceMode = !!state.brandModeActive;

  // F1 Carbon Shift-Light Bar tucked right above tachometer brow (Red -> Red -> Red -> Blue -> Blue)
  const f1Leds = [6800, 7400, 7950, 8350, 8650];
  const f1Colors = ['#ef4444', '#ef4444', '#ef4444', '#3b82f6', '#3b82f6'];

  // Needle geometry for silver-black Ferrari needle with bright crimson tip
  const nr = (rpmAngle * Math.PI) / 180;
  const nx = Math.cos(nr);
  const ny = Math.sin(nr);
  const px = -ny;
  const py = nx;
  const ferNeedleOuter = [
    `${(cx + nx * 114).toFixed(1)},${(cy + ny * 114).toFixed(1)}`,
    `${(cx + nx * 16 + px * 5.2).toFixed(1)},${(cy + ny * 16 + py * 5.2).toFixed(1)}`,
    `${(cx - nx * 18 + px * 4.5).toFixed(1)},${(cy - ny * 18 + py * 4.5).toFixed(1)}`,
    `${(cx - nx * 18 - px * 4.5).toFixed(1)},${(cy - ny * 18 - py * 4.5).toFixed(1)}`,
    `${(cx + nx * 16 - px * 5.2).toFixed(1)},${(cy + ny * 16 - py * 5.2).toFixed(1)}`,
  ].join(' ');
  const ferNeedleTip = [
    `${(cx + nx * 116).toFixed(1)},${(cy + ny * 116).toFixed(1)}`,
    `${(cx + nx * 84 + px * 3.1).toFixed(1)},${(cy + ny * 84 + py * 3.1).toFixed(1)}`,
    `${(cx + nx * 84 - px * 3.1).toFixed(1)},${(cy + ny * 84 - py * 3.1).toFixed(1)}`,
  ].join(' ');

  return (
    <g>
      <defs>
        {/* Brushed Metallic Silver-White Ferrari Tachometer Dial */}
        <radialGradient id="fer812SilverDial" cx="50%" cy="46%" r="56%">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="68%" stopColor="#e2e6ec" />
          <stop offset="88%" stopColor="#cfd5de" />
          <stop offset="100%" stopColor="#94a3b8" />
        </radialGradient>
        <linearGradient id="fer812Ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e2e8f0" />
          <stop offset="30%" stopColor="#475569" />
          <stop offset="62%" stopColor="#f1f5f9" />
          <stop offset="100%" stopColor="#1e293b" />
        </linearGradient>
        <linearGradient id="fer812RightGlass" x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0%" stopColor="#94a3b8" stopOpacity="0.34" />
          <stop offset="45%" stopColor="#1f2937" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#090a0d" />
        </linearGradient>
        <linearGradient id="fer812Housing" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1f2024" />
          <stop offset="100%" stopColor="#07080a" />
        </linearGradient>
      </defs>

      {/* Outer Sculpted Alcantara / Carbon Housing */}
      <rect x="0" y="0" width="920" height="330" fill="#060709" />
      <path d="M 16 68 Q 460 -6 904 68 L 910 318 L 10 318 Z" fill="url(#fer812Housing)" stroke="#27272a" strokeWidth="1.5" />

      {/* Top Brow F1 Shift Light LED Bar (Red-Red-Red-Blue-Blue) */}
      <g>
        <rect x="380" y="5" width="160" height="16" rx="8" fill="#0a0a0d" stroke="#3f3f46" strokeWidth="1.1" />
        {f1Leds.map((th, i) => {
          const lit = isPowered && rpm >= th;
          return (
            <circle
              key={`f812-led-${i}`}
              cx={399 + i * 30.5}
              cy={13}
              r={lit ? 5.2 : 4.1}
              fill={lit ? f1Colors[i] : '#27272a'}
              opacity={lit ? 1 : 0.65}
            />
          );
        })}
      </g>

      {/* === LEFT TFT SCREEN (Exact 2018 812 Superfast Layout) === */}
      <g opacity={mfdOpacity}>
        <rect x="26" y="88" width="290" height="196" rx="8" fill="#06070a" stroke="#64748b" strokeWidth="2.4" />
        {/* Status Indicator Icon above left screen (Seatbelt) */}
        <text x="190" y="72" textAnchor="middle" fill={seatbeltWarnOn ? '#ef4444' : '#475569'} fontSize="13" fontWeight="900">
          {seatbeltWarnOn ? '⚠' : '●'}
        </text>

        {/* Bright Yellow Angled Manettino Mode Badge */}
        <polygon points="36,96 154,96 138,118 36,118" fill={isRaceMode ? '#facc15' : '#e2e8f0'} />
        <text x="46" y="112" fill="#09090b" fontSize="13.5" fontWeight="900" letterSpacing="1">
          {isRaceMode ? 'RACE' : 'SPORT'}
        </text>

        {/* Top Outside Ambient Temp */}
        <text x="304" y="114" textAnchor="end" fill="#f8fafc" fontSize="15.5" fontWeight="700" fontFamily="ui-monospace, monospace">
          {ambientDisplayVal}{tempUnit}
        </text>

        {/* Car Silhouette / Door Warning Box */}
        <g transform="translate(36, 126)">
          <rect x="0" y="0" width="128" height="114" rx="4" fill="#0d0f14" stroke="#334155" strokeWidth="1" />
          <text x="64" y="15" textAnchor="middle" fill="#cbd5e1" fontSize="8.5" fontWeight="700" letterSpacing="0.8">
            {doorWarnOn ? 'DOOR OPEN' : 'SYSTEMS OK'}
          </text>
          {/* Sleek top-down coupe silhouette */}
          <rect x="46" y="28" width="36" height="62" rx="11" fill="#334155" stroke="#94a3b8" strokeWidth="1.2" />
          <rect x="51" y="42" width="26" height="28" rx="4" fill="#0f172a" />
          {doorWarnOn && (
            <>
              <line x1="46" y1="45" x2="32" y2="62" stroke="#ef4444" strokeWidth="3.2" strokeLinecap="round" />
              <line x1="82" y1="45" x2="96" y2="62" stroke="#ef4444" strokeWidth="3.2" strokeLinecap="round" />
            </>
          )}
          <text x="64" y="106" textAnchor="middle" fill={doorWarnOn ? '#f87171' : '#94a3b8'} fontSize="9.5" fontWeight="700">
            {doorWarnOn ? 'Close doors' : 'Ready to drive'}
          </text>
        </g>

        {/* Twin Circular Mini-Gauges: Water Temp (top) & Oil Temp (bottom) */}
        <g transform="translate(260, 150)">
          <circle cx="0" cy="0" r="29" fill="#05070a" stroke="#475569" strokeWidth="1.4" />
          <path d={arcPath(0, 0, 25, 130, 380)} fill="none" stroke="#1e293b" strokeWidth="4" />
          <path
            d={arcPath(0, 0, 25, 130, 130 + Math.max(0.05, tempFrac) * 250)}
            fill="none"
            stroke={highTempOn ? '#ef4444' : '#cbd5e1'}
            strokeWidth="4"
          />
          <text x="0" y="2" textAnchor="middle" fill="#f8fafc" fontSize="13.5" fontWeight="800" fontFamily="ui-monospace, monospace">
            {coolantDisplayVal}
          </text>
          <text x="0" y="13" textAnchor="middle" fill="#94a3b8" fontSize="8" fontWeight="700">{tempUnit}</text>
          <text x="-46" y="5" textAnchor="middle" fill={highTempOn ? '#ef4444' : '#e2e8f0'} fontSize="13" fontWeight="800">≈</text>
        </g>

        <g transform="translate(260, 214)">
          <circle cx="0" cy="0" r="29" fill="#05070a" stroke="#475569" strokeWidth="1.4" />
          <path d={arcPath(0, 0, 25, 130, 380)} fill="none" stroke="#1e293b" strokeWidth="4" />
          <path
            d={arcPath(0, 0, 25, 130, 130 + Math.max(0.05, oilTempFrac) * 250)}
            fill="none"
            stroke={oilTempC >= 125 ? '#ef4444' : '#cbd5e1'}
            strokeWidth="4"
          />
          <text x="0" y="2" textAnchor="middle" fill="#f8fafc" fontSize="13.5" fontWeight="800" fontFamily="ui-monospace, monospace">
            {oilTempDisplay}
          </text>
          <text x="0" y="13" textAnchor="middle" fill="#94a3b8" fontSize="8" fontWeight="700">{tempUnit}</text>
          <text x="-46" y="5" textAnchor="middle" fill="#e2e8f0" fontSize="10" fontWeight="800">OIL°</text>
        </g>

        {/* Bottom Horizontal Fuel Bar + Mini Speed/ODO */}
        <g transform="translate(36, 252)">
          <text x="0" y="11" fill={lowFuelOn ? '#facc15' : '#e2e8f0'} fontSize="10.5" fontWeight="800">⛽</text>
          {Array.from({ length: 10 }).map((_, i) => {
            const lit = isPowered && (i + 0.5) / 10 <= fuelFrac;
            return (
              <rect
                key={`f8-fl-${i}`}
                x={18 + i * 9}
                y="2"
                width="7.2"
                height="11"
                rx="1"
                fill={lit ? (i <= 1 ? '#ef4444' : '#e2e8f0') : '#1f2937'}
              />
            );
          })}
          <text x="18" y="24" fill="#94a3b8" fontSize="8.5" fontWeight="700">0</text>
          <text x="61" y="24" textAnchor="middle" fill="#94a3b8" fontSize="8.5" fontWeight="700">1/2</text>
          <text x="106" y="24" textAnchor="end" fill="#94a3b8" fontSize="8.5" fontWeight="700">1</text>
        </g>

        <g
          onClick={onToggleOdoMode}
          onPointerDown={onStalkDown}
          onPointerUp={onStalkUp}
          onPointerCancel={onStalkCancel}
          style={{ cursor: 'pointer' }}
        >
          <text x="172" y="262" fill="#94a3b8" fontSize="8.5" fontWeight="700">{unitLabel}</text>
          <text x="172" y="275" fill="#f8fafc" fontSize="13.5" fontWeight="800" fontFamily="ui-monospace, monospace">{speedDisplay}</text>
          <text x="304" y="262" textAnchor="end" fill="#94a3b8" fontSize="8.5" fontWeight="700">{state.odoMode}</text>
          <text x="304" y="275" textAnchor="end" fill={stalkPressed ? '#facc15' : '#f8fafc'} fontSize="13" fontWeight="800" fontFamily="ui-monospace, monospace">
            {odoValueText}
          </text>
        </g>
      </g>

      {/* === RIGHT TFT SCREEN (Exact 2018 812 Superfast Speedo Glass) === */}
      <g opacity={mfdOpacity}>
        {/* PARK Warning Light tucked in upper hood */}
        <text x="652" y="72" fill={brakeWarnOn ? '#ef4444' : '#334155'} fontSize="10.5" fontWeight="900" letterSpacing="1.2">
          PARK
        </text>
        <rect x="604" y="88" width="290" height="196" rx="8" fill="url(#fer812RightGlass)" stroke="#64748b" strokeWidth="2.4" />
        {/* Real Clock */}
        <text x="620" y="114" fill="#f8fafc" fontSize="14.5" fontWeight="700" fontFamily="ui-monospace, monospace">
          {clockStr}
        </text>
        {/* Subtle Red Horizon Trim Line */}
        <line x1="614" y1="252" x2="884" y2="252" stroke="#dc2626" strokeWidth="1.2" opacity="0.85" />
        {/* Giant Hollow-Accent White Digital Speedometer */}
        <text
          x="874"
          y="168"
          textAnchor="end"
          fill="#e2e8f0"
          fontSize="20"
          fontWeight="600"
          letterSpacing="1"
        >
          {unitLabel}
        </text>
        <text
          x="876"
          y="236"
          textAnchor="end"
          fill="none"
          stroke="#f8fafc"
          strokeWidth="3.2"
          fontSize="74"
          fontWeight="700"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
          letterSpacing="-2"
        >
          {speedDisplay}
        </text>
        {/* Lower Telemetry Bar */}
        <text x="620" y="272" fill="#e2e8f0" fontSize="10.5" fontWeight="700" letterSpacing="0.8">
          F140GA · 6.5L V12
        </text>
        <text x="878" y="272" textAnchor="end" fill="#94a3b8" fontSize="10.5" fontWeight="700">
          {state.espEnabled ? 'E-DIFF ON' : 'CT OFF'}
        </text>
      </g>

      {/* === CENTER: Brushed Metallic Silver-White Ferrari Analog Tachometer === */}
      <g>
        {/* Heavy Machined Carbon & Chrome Bezel Ring */}
        <circle cx={cx} cy={cy} r="138" fill="#18181b" stroke="url(#fer812Ring)" strokeWidth="8.5" />
        <circle cx={cx} cy={cy} r="127" fill="url(#fer812SilverDial)" opacity={isPowered ? Math.max(0.28, dialOpacity) : 0.18} />
        {/* Fine Double Inner Bezel Ring */}
        <circle cx={cx} cy={cy} r="118" fill="none" stroke="#1f2937" strokeWidth="2.8" />
        <circle cx={cx} cy={cy} r="113" fill="none" stroke="#475569" strokeWidth="1" opacity="0.55" />

        {/* Thin Crisp Redline Arc (8.5..10 x1000) */}
        <path
          d={ringBandPath(cx, cy, 113, 121, startDeg + 0.85 * sweepDeg, startDeg + sweepDeg)}
          fill="#dc2626"
        />

        {/* Crisp Black & Red Ticks 0..10 */}
        {Array.from({ length: 41 }).map((_, idx) => {
          const val = idx * 250;
          const ang = startDeg + (val / maxRpm) * sweepDeg;
          const isMajor = idx % 4 === 0;
          const isHalf = idx % 2 === 0;
          const p1 = polar(cx, cy, 113, ang);
          const p2 = polar(cx, cy, isMajor ? 100 : isHalf ? 104 : 108, ang);
          return (
            <line
              key={`f8-tk-${idx}`}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke={val >= 8500 ? '#dc2626' : '#0f172a'}
              strokeWidth={isMajor ? 2.6 : isHalf ? 1.5 : 1.0}
            />
          );
        })}

        {/* Iconic Hollow-Outlined Italic Racing Numerals 0..10 */}
        {Array.from({ length: 11 }).map((_, num) => {
          const ang = startDeg + (num / 10) * sweepDeg;
          const p = polar(cx, cy, 86, ang);
          return (
            <text
              key={`f8-num-${num}`}
              x={p.x}
              y={p.y + 7}
              textAnchor="middle"
              fill="#f8fafc"
              stroke={num >= 9 ? '#dc2626' : '#09090b'}
              strokeWidth="1.9"
              paintOrder="stroke fill"
              fontSize={num === 10 ? '18' : '21'}
              fontWeight="900"
              fontStyle="italic"
              fontFamily="ui-sans-serif, system-ui, sans-serif"
            >
              {num}
            </text>
          );
        })}

        {/* Signature Left-Side Mini Emblem & Right-Side RPM Label */}
        <circle cx={cx - 46} cy={cy + 4} r="14" fill="none" stroke="#334155" strokeWidth="1" opacity="0.45" />
        <text x={cx - 46} y={cy + 8} textAnchor="middle" fill="#09090b" fontSize="9" fontWeight="900" fontStyle="italic">
          V12
        </text>
        <text x={cx + 42} y={cy - 4} textAnchor="middle" fill="#0f172a" fontSize="10" fontWeight="800" letterSpacing="0.8">
          RPM
        </text>
        <text x={cx + 42} y={cy + 7} textAnchor="middle" fill="#334155" fontSize="8" fontWeight="700">
          × 1000
        </text>

        {/* Iconic Sunken Trapezoidal Lower-Right Digital Gear Window */}
        <path
          d={`M ${cx + 12} ${cy + 16} L ${cx + 76} ${cy + 16} Q ${cx + 72} ${cy + 62} ${cx + 34} ${cy + 78} L ${cx + 6} ${cy + 40} Z`}
          fill="#09090b"
          stroke="#475569"
          strokeWidth="2.2"
        />
        <text
          x={cx + 42}
          y={cy + 52}
          textAnchor="middle"
          fill={rpm >= 8500 ? '#ef4444' : '#f8fafc'}
          fontSize="30"
          fontWeight="900"
          fontFamily="ui-monospace, monospace"
        >
          {gearLabel}
        </text>

        {/* Sleek Metallic Tapered Needle with Blazing Crimson Tip */}
        {isPowered && Math.abs(rpmVelDeg) > 45 &&
          renderNeedleMotionTrails(cx, cy, rpmAngle, 18, 114, rpmVelDeg, '#dc2626', 3.2, 1.0)}
        <g opacity={isPowered || needleOpacity > 0.3 ? 1 : 0.25}>
          <polygon points={ferNeedleOuter} fill="#334155" stroke="#0f172a" strokeWidth="1" />
          <polygon points={ferNeedleTip} fill="#dc2626" />
          <circle cx={cx} cy={cy} r="13" fill="#0f172a" stroke="#94a3b8" strokeWidth="2.2" />
          <circle cx={cx} cy={cy} r="5" fill="#1e293b" />
        </g>
      </g>

      <ClusterOemTelltales props={props} y={311} />
    </g>
  );
};
