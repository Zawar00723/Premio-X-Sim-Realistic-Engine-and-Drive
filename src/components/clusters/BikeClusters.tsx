import React from 'react';
import {
  BrandClusterProps,
  IsoTelltaleIcon,
  arcPath,
  getClusterCommonFlags,
  renderArcNumbers,
  renderArcTicks,
  renderClusterNeedle,
  renderNeedleMotionTrails,
  ringBandPath,
} from './ClusterPrimitives';

export const BikeClusters: React.FC<BrandClusterProps> = (props) => {
  const {
    variant,
    state,
    spec,
    speedUnit = 'KMH',
    isPowered,
    bulbCheck,
    dialOpacity,
    needleOpacity,
    mfdOpacity = dialOpacity,
    gaugePowerFrac = isPowered ? 1 : 0,
    displayRpm = Math.max(0, state.rpm) * gaugePowerFrac,
    displaySpeedKmh = Math.max(0, state.speedKmh) * gaugePowerFrac,
    effectiveFuel,
    tempClamped,
    odoValueText,
    checkEngineOn,
    oilWarnOn,
    batteryWarnOn,
    highTempOn,
    lowFuelOn,
    highBeamOn,
    leftTurnOn,
    rightTurnOn,
    onToggleOdoMode,
    onToggleTurn,
  } = props;

  const { gearLabel, tempFrac, absWarnOn, tcsWarnOn } = getClusterCommonFlags(props);
  const nm = props.needleMotion ?? { rpmPerSec: 0, speedKmhPerSec: 0, boostPsiPerSec: 0 };
  const isMph = speedUnit === 'MPH';
  const unitLabel = isMph ? 'mph' : 'km/h';
  const dispSpeed = Math.max(0, isMph ? displaySpeedKmh * 0.621371 : displaySpeedKmh);
  const rpm = Math.max(0, displayRpm);
  const isNeutral = state.actualGear === 0;
  const neutralLit = isPowered && (bulbCheck || isNeutral);
  const fuelFrac = Math.max(0, Math.min(1, effectiveFuel));

  // ===========================================================================
  // 1. HONDA CD 70 — ICONIC SPEEDOMETER-ONLY GAUGE (NO RPM / NO TACHOMETER!)
  // ===========================================================================
  if (variant === 'CD70-SINGLE') {
    const cdMax = isMph ? 80 : 120;
    const cdAngle = 140 + Math.min(1.02, dispSpeed / cdMax) * 260;
    const cdVel = ((nm.speedKmhPerSec * (isMph ? 0.621371 : 1)) / cdMax) * 260;
    const odoDigits = Math.floor(Math.max(0, state.odometerKm))
      .toString()
      .padStart(5, '0')
      .slice(-5);

    return (
      <>
        <defs>
          <linearGradient id="cdChromeFrame" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e2e8f0" />
            <stop offset="45%" stopColor="#64748b" />
            <stop offset="80%" stopColor="#cbd5e1" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
          <radialGradient id="cdFace" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#1b1e24" />
            <stop offset="80%" stopColor="#0f1115" />
            <stop offset="100%" stopColor="#07080a" />
          </radialGradient>
        </defs>

        {/* Subtle Handlebar Top Crown Backdrop */}
        <path
          d="M 80 280 Q 460 220 840 280"
          fill="none"
          stroke="#1f2937"
          strokeWidth="22"
          strokeLinecap="round"
        />
        <circle cx="460" cy="252" r="24" fill="#181b20" stroke="#475569" strokeWidth="3" />
        <circle cx="460" cy="252" r="10" fill="#0f172a" stroke="#94a3b8" strokeWidth="1.5" />

        {/* Classic Trapezoidal Chrome-Trimmed Honda CD 70 Speedo-Only Housing */}
        <rect
          x="294"
          y="18"
          width="332"
          height="288"
          rx="42"
          fill="url(#cdChromeFrame)"
          stroke="#1e293b"
          strokeWidth="3"
        />
        <rect
          x="306"
          y="30"
          width="308"
          height="264"
          rx="34"
          fill="url(#cdFace)"
          stroke="#334155"
          strokeWidth="2"
        />

        {/* Top Indicator Lamps Inside CD 70 Housing: Turn L, Neutral (N), High Beam, Turn R */}
        <g>
          {/* Left Turn */}
          <g
            transform="translate(362, 60)"
            className="cursor-pointer"
            onPointerDown={(e) => {
              e.preventDefault();
              onToggleTurn?.('LEFT');
            }}
          >
            <circle cx="0" cy="0" r="12" fill={leftTurnOn ? '#052e16' : '#111419'} stroke={leftTurnOn ? '#4ade80' : '#2f3542'} strokeWidth="1.4" />
            <polygon points="-6,0 1,-5 1,-2 6,-2 6,2 1,2 1,5" fill={leftTurnOn ? '#4ade80' : '#2a303c'} />
          </g>
          {/* Iconic Green Neutral Lamp */}
          <g transform="translate(425, 56)">
            <circle cx="0" cy="0" r="13" fill={neutralLit ? '#052e16' : '#111419'} stroke={neutralLit ? '#22c55e' : '#2f3542'} strokeWidth="1.5" />
            <text x="0" y="5" fill={neutralLit ? '#4ade80' : '#374151'} fontSize="14" fontWeight="900" fontFamily="Outfit, sans-serif" textAnchor="middle">N</text>
          </g>
          {/* Blue High Beam Lamp (Lights on Flasher too!) */}
          <g transform="translate(495, 56)">
            <circle cx="0" cy="0" r="13" fill={highBeamOn ? '#082f49' : '#111419'} stroke={highBeamOn ? '#38bdf8' : '#2f3542'} strokeWidth="1.5" />
            <IsoTelltaleIcon x={0} y={0} kind="HIGH_BEAM" active={highBeamOn} isPowered={isPowered} title="High Beam" />
          </g>
          {/* Right Turn */}
          <g
            transform="translate(558, 60)"
            className="cursor-pointer"
            onPointerDown={(e) => {
              e.preventDefault();
              onToggleTurn?.('RIGHT');
            }}
          >
            <circle cx="0" cy="0" r="12" fill={rightTurnOn ? '#052e16' : '#111419'} stroke={rightTurnOn ? '#4ade80' : '#2f3542'} strokeWidth="1.4" />
            <polygon points="6,0 -1,-5 -1,-2 -6,-2 -6,2 -1,2 -1,5" fill={rightTurnOn ? '#4ade80' : '#2a303c'} />
          </g>
        </g>

        {/* SINGLE Large Vintage Speedometer Scale (NO RPM GAUGE!) */}
        <g style={{ opacity: Math.max(0.65, dialOpacity) }}>
          <circle cx="460" cy="176" r="102" fill="none" stroke="#2d3340" strokeWidth="1.5" />
          {/* Classic Red High-Speed Caution Sector (80–120 km/h) */}
          <path
            d={arcPath(460, 176, 94, 140 + (isMph ? 50 / 80 : 80 / 120) * 260, 400)}
            fill="none"
            stroke="#dc2626"
            strokeWidth="4.5"
          />
          {renderArcTicks(460, 176, 96, cdMax, isMph ? 5 : 5, 2, isMph ? 50 : 80, 140, 260, '#f8fafc', '#ef4444', 12, 6, 'cd-sp')}
          {renderArcNumbers(460, 176, 70, cdMax, isMph ? 10 : 20, 1, isMph ? 50 : 80, 140, 260, '#f8fafc', '#fca5a5', 14.5, 'cd-sn')}

          <text x="460" y="138" fill="#cbd5e1" fontSize="11.5" fontWeight="800" fontFamily="Outfit, sans-serif" textAnchor="middle" letterSpacing="0.08em">
            {unitLabel}
          </text>

          {/* Vintage Mechanical 5-Digit Rolling Odometer Window */}
          <g
            transform="translate(414, 198)"
            className="cursor-pointer"
            onPointerDown={(e) => {
              e.preventDefault();
              onToggleOdoMode();
            }}
          >
            <rect x="0" y="0" width="92" height="22" rx="3" fill="#090a0d" stroke="#475569" strokeWidth="1.2" />
            {odoDigits.split('').map((d, idx) => (
              <g key={`cd-od-${idx}`} transform={`translate(${2 + idx * 17.5}, 2)`}>
                <rect x="0" y="0" width="16" height="18" rx="1.5" fill={idx === 4 ? '#f1f5f9' : '#181a1f'} />
                <text
                  x="8"
                  y="13.5"
                  fill={idx === 4 ? '#0f172a' : '#f8fafc'}
                  fontSize="12.5"
                  fontWeight="800"
                  fontFamily="JetBrains Mono, monospace"
                  textAnchor="middle"
                >
                  {d}
                </text>
              </g>
            ))}
          </g>

          {/* Iconic Honda CD 70 Wordmark & Wing */}
          <text x="460" y="252" fill="#ef4444" fontSize="12.5" fontWeight="900" fontFamily="Outfit, sans-serif" textAnchor="middle" letterSpacing="0.2em">
            HONDA
          </text>
          <text x="460" y="268" fill="#94a3b8" fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="middle" letterSpacing="0.16em">
            CD 70 · {isNeutral ? 'NEUTRAL' : `GEAR ${state.actualGear}`}
          </text>
        </g>

        {/* Orange-Red Mechanical Speed Needle */}
        <g style={{ opacity: Math.max(0.75, needleOpacity) }}>
          {renderNeedleMotionTrails(460, 176, cdAngle, 14, 88, cdVel, '#f97316', 3.4, 1.3)}
          {renderClusterNeedle(460, 176, cdAngle, 88, '#f97316', '#181b21', '#cbd5e1', 16, false, 3.0, 1.2)}
          <circle cx="460" cy="176" r="14" fill="#181b21" stroke="#cbd5e1" strokeWidth="1.8" />
        </g>

        {/* Small Discrete Winged Label Outside Pod */}
        <text x="158" y="160" fill="#475569" fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="middle" letterSpacing="0.14em">
          SPEED ONLY
        </text>
        <text x="158" y="176" fill="#334155" fontSize="9" fontWeight="600" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
          72cc · KICK START
        </text>
        {(state.chokeLevel || 0) > 0 && (
          <g transform="translate(158, 206)">
            <rect x="-46" y="-12" width="92" height="22" rx="6" fill="#451a03" stroke="#f59e0b" strokeWidth="1.2" />
            <text x="0" y="3" fill="#fbbf24" fontSize="9.5" fontWeight="800" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
              CHOKE {(state.chokeLevel || 0) >= 0.9 ? 'FULL' : '1/2'}
            </text>
          </g>
        )}
        <text x="762" y="160" fill="#475569" fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="middle" letterSpacing="0.14em">
          4-SPEED
        </text>
        <text x="762" y="176" fill="#334155" fontSize="9" fontWeight="600" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
          NO TACHOMETER
        </text>
        {!state.isRunning && state.kickAttempts > 0 && isPowered && (
          <text x="762" y="206" fill="#f59e0b" fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
            KICK #{state.kickAttempts}
          </text>
        )}
      </>
    );
  }

  // ===========================================================================
  // 2. HARLEY-DAVIDSON FAT BOY 114 — CHROME TANK-MOUNTED CRUISER SPEEDOMETER
  // ===========================================================================
  if (variant === 'HARLEY-VTWIN') {
    const hdMax = isMph ? 120 : 200;
    const hdAngle = 135 + Math.min(1.02, dispSpeed / hdMax) * 270;
    const hdVel = ((nm.speedKmhPerSec * (isMph ? 0.621371 : 1)) / hdMax) * 270;

    return (
      <>
        <defs>
          <linearGradient id="hdChrome" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="35%" stopColor="#94a3b8" />
            <stop offset="65%" stopColor="#f1f5f9" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
          <radialGradient id="hdTankBg" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#26180f" />
            <stop offset="60%" stopColor="#140d09" />
            <stop offset="100%" stopColor="#080605" />
          </radialGradient>
        </defs>

        {/* Tank Console Housing */}
        <path
          d="M 210 310 C 235 80, 310 18, 460 18 C 610 18, 685 80, 710 310 Z"
          fill="url(#hdChrome)"
          stroke="#1e293b"
          strokeWidth="2.5"
        />
        <path
          d="M 230 302 C 254 96, 322 36, 460 36 C 598 36, 666 96, 690 302 Z"
          fill="#11100f"
        />

        {/* Big Gleaming Round Chrome Tank Speedometer */}
        <circle cx="460" cy="166" r="128" fill="url(#hdChrome)" stroke="#334155" strokeWidth="2.5" />
        <circle cx="460" cy="166" r="118" fill="url(#hdTankBg)" stroke="#78350f" strokeWidth="2" />

        <g style={{ opacity: Math.max(0.6, dialOpacity) }}>
          <path d={arcPath(460, 166, 108, 135, 405)} fill="none" stroke="#f59e0b" strokeWidth="1.8" opacity="0.45" />
          {renderArcTicks(460, 166, 108, hdMax, isMph ? 5 : 10, 2, hdMax + 20, 135, 270, '#fef3c7', '#ef4444', 13, 6.5, 'hd-sp')}
          {renderArcNumbers(460, 166, 80, hdMax, 20, 1, hdMax + 20, 135, 270, '#fed7aa', '#ef4444', 14.5, 'hd-sn')}

          {/* Classic Shield Crest */}
          <text x="460" y="122" fill="#f97316" fontSize="10.5" fontWeight="900" fontFamily="Outfit, sans-serif" textAnchor="middle" letterSpacing="0.18em">
            HARLEY-DAVIDSON
          </text>
          <text x="460" y="135" fill="#d6d3d1" fontSize="7.8" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="middle" letterSpacing="0.16em">
            MILWAUKEE-EIGHT 114
          </text>

          {/* Lower Tank LCD Window (Gear · RPM · ODO) */}
          <g
            transform="translate(394, 198)"
            className="cursor-pointer"
            onPointerDown={(e) => {
              e.preventDefault();
              onToggleOdoMode();
            }}
          >
            <rect x="0" y="0" width="132" height="36" rx="6" fill="#0d0a08" stroke="#92400e" strokeWidth="1.4" />
            <text x="12" y="23" fill="#fb923c" fontSize="18" fontWeight="900" fontFamily="JetBrains Mono, monospace">{isNeutral ? 'N' : state.actualGear}</text>
            <text x="120" y="15" fill="#fde68a" fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="end">{Math.round(rpm)} RPM</text>
            <text x="120" y="29" fill="#fed7aa" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="end">{odoValueText}</text>
          </g>

          <text x="460" y="256" fill="#a8a29e" fontSize="10.5" fontWeight="700" fontFamily="Outfit, sans-serif" textAnchor="middle">{unitLabel.toUpperCase()}</text>
          {(state.chokeLevel || 0) > 0 && (
            <text x="460" y="272" fill="#fbbf24" fontSize="9" fontWeight="800" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
              CHOKE {(state.chokeLevel || 0) >= 0.9 ? 'FULL' : '1/2'}
            </text>
          )}
        </g>

        {/* Tank Console Telltale Row Below Dial */}
        <g transform="translate(0, 294)">
          <IsoTelltaleIcon x={346} y={0} kind="TURN_LEFT" active={leftTurnOn} isPowered={isPowered} title="Left Turn" onClick={() => onToggleTurn?.('LEFT')} />
          <g transform="translate(392, 0)">
            <circle cx="0" cy="0" r="10" fill={neutralLit ? '#052e16' : '#181412'} stroke={neutralLit ? '#4ade80' : '#44403c'} strokeWidth="1.2" />
            <text x="0" y="4" fill={neutralLit ? '#4ade80' : '#57534e'} fontSize="11" fontWeight="900" textAnchor="middle">N</text>
          </g>
          <IsoTelltaleIcon x={438} y={0} kind="HIGH_BEAM" active={highBeamOn} isPowered={isPowered} title="High Beam" />
          <IsoTelltaleIcon x={482} y={0} kind="OIL" active={oilWarnOn} isPowered={isPowered} title="Oil Pressure" />
          <IsoTelltaleIcon x={528} y={0} kind="CHECK_ENGINE" active={checkEngineOn} isPowered={isPowered} title="Engine" />
          <IsoTelltaleIcon x={574} y={0} kind="TURN_RIGHT" active={rightTurnOn} isPowered={isPowered} title="Right Turn" onClick={() => onToggleTurn?.('RIGHT')} />
        </g>

        {/* Vintage Warm Orange Needle */}
        <g style={{ opacity: Math.max(0.75, needleOpacity) }}>
          {renderNeedleMotionTrails(460, 166, hdAngle, 18, 102, hdVel, '#fb923c', 3.4, 1.2)}
          {renderClusterNeedle(460, 166, hdAngle, 102, '#f97316', '#1c1917', '#f59e0b', 18, false, 3.0, 1.1)}
          <circle cx="460" cy="166" r="15" fill="#1c1917" stroke="#f59e0b" strokeWidth="1.8" />
        </g>
      </>
    );
  }

  // ===========================================================================
  // 3. SUZUKI HAYABUSA GSX1300R — LEGENDARY 4-POD ANALOG COCKPIT
  // ===========================================================================
  if (variant === 'HAYABUSA-1340') {
    const busaMaxRpm = 13000;
    const busaMaxSpd = isMph ? 220 : 340;
    const rpmAng = 135 + Math.min(1.02, rpm / busaMaxRpm) * 270;
    const spdAng = 135 + Math.min(1.02, dispSpeed / busaMaxSpd) * 270;
    const rpmVel = (nm.rpmPerSec / busaMaxRpm) * 270;
    const spdVel = ((nm.speedKmhPerSec * (isMph ? 0.621371 : 1)) / busaMaxSpd) * 270;
    const shiftOn = isPowered && rpm >= 10600;

    return (
      <>
        <rect x="18" y="16" width="884" height="298" rx="44" fill="#0d1016" stroke="#334155" strokeWidth="2.4" />
        <g style={{ opacity: dialOpacity }}>
          {/* Outer Fuel Mini-Pod */}
          <circle cx="112" cy="186" r="64" fill="#11151d" stroke="#475569" strokeWidth="2.2" />
          <path d={arcPath(112, 186, 54, 130, 290)} fill="none" stroke="#334155" strokeWidth="4" />
          <path d={arcPath(112, 186, 54, 130, 130 + fuelFrac * 160)} fill="none" stroke={lowFuelOn ? '#ef4444' : '#fbbf24'} strokeWidth="4" />
          <text x="112" y="214" fill="#cbd5e1" fontSize="9.5" fontWeight="700" fontFamily="Outfit, sans-serif" textAnchor="middle">FUEL</text>
          {renderClusterNeedle(112, 186, 130 + fuelFrac * 160, 46, '#f97316', '#11151d', '#475569', 8, false, 2.0, 0.7)}

          {/* Outer Temp Mini-Pod */}
          <circle cx="808" cy="186" r="64" fill="#11151d" stroke="#475569" strokeWidth="2.2" />
          <path d={arcPath(808, 186, 54, 250, 410)} fill="none" stroke="#334155" strokeWidth="4" />
          <path d={arcPath(808, 186, 54, 250, 250 + tempFrac * 160)} fill="none" stroke={highTempOn ? '#ef4444' : '#38bdf8'} strokeWidth="4" />
          <text x="808" y="214" fill="#cbd5e1" fontSize="9.5" fontWeight="700" fontFamily="Outfit, sans-serif" textAnchor="middle">TEMP</text>
          {renderClusterNeedle(808, 186, 250 + tempFrac * 160, 46, '#f97316', '#11151d', '#475569', 8, false, 2.0, 0.7)}

          {/* Left Large Tachometer (0..13k) */}
          <circle cx="316" cy="158" r="120" fill="#101319" stroke="#64748b" strokeWidth="3" />
          <path d={ringBandPath(316, 158, 98, 110, 135 + (11000 / busaMaxRpm) * 270, 405)} fill="#ef4444" opacity="0.88" />
          {renderArcTicks(316, 158, 110, busaMaxRpm, 500, 2, 11000, 135, 270, '#f1f5f9', '#ef4444', 12, 6, 'bs-rpm')}
          {renderArcNumbers(316, 158, 82, busaMaxRpm, 2000, 1000, 11000, 135, 270, '#f8fafc', '#fca5a5', 14.5, 'bs-rn')}
          <text x="316" y="214" fill="#94a3b8" fontSize="10" fontWeight="700" fontFamily="Outfit, sans-serif" textAnchor="middle">×1000 r/min</text>

          {/* Right Large Speedometer (0..340 km/h) */}
          <circle cx="604" cy="158" r="120" fill="#101319" stroke="#64748b" strokeWidth="3" />
          {renderArcTicks(604, 158, 110, busaMaxSpd, 10, 2, busaMaxSpd + 10, 135, 270, '#f1f5f9', '#ef4444', 12, 6, 'bs-sp')}
          {renderArcNumbers(604, 158, 80, busaMaxSpd, isMph ? 40 : 40, 1, busaMaxSpd + 10, 135, 270, '#f8fafc', '#ef4444', 13, 'bs-sn')}
          <text x="604" y="214" fill="#94a3b8" fontSize="10.5" fontWeight="700" fontFamily="Outfit, sans-serif" textAnchor="middle">{unitLabel}</text>

          {/* Center Hayabusa LCD + Shift Lamp */}
          <text x="460" y="42" fill="#f59e0b" fontSize="11.5" fontWeight="900" fontFamily="Outfit, sans-serif" textAnchor="middle" letterSpacing="0.2em">HAYABUSA</text>
          <circle cx="460" cy="68" r="8" fill={shiftOn ? '#f8fafc' : '#1e293b'} stroke={shiftOn ? '#ef4444' : '#334155'} strokeWidth="2" />
          <rect x="424" y="212" width="72" height="44" rx="6" fill="#090c11" stroke="#334155" strokeWidth="1.2" />
          <text x="460" y="236" fill="#fbbf24" fontSize="22" fontWeight="900" fontFamily="JetBrains Mono, monospace" textAnchor="middle">{gearLabel}</text>
          <g className="cursor-pointer" onPointerDown={(e) => { e.preventDefault(); onToggleOdoMode(); }}>
            <text x="460" y="250" fill="#cbd5e1" fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="middle">{odoValueText}</text>
          </g>
        </g>

        <g style={{ opacity: needleOpacity }}>
          {renderNeedleMotionTrails(316, 158, rpmAng, 16, 102, rpmVel, '#f97316', 3.2, 1.0)}
          {renderClusterNeedle(316, 158, rpmAng, 102, '#f97316', '#101319', '#64748b', 16, false, 2.6, 0.9)}
          {renderNeedleMotionTrails(604, 158, spdAng, 16, 102, spdVel, '#f97316', 3.2, 1.0)}
          {renderClusterNeedle(604, 158, spdAng, 102, '#f97316', '#101319', '#64748b', 16, false, 2.6, 0.9)}
        </g>

        <g transform="translate(0, 294)">
          <IsoTelltaleIcon x={306} y={0} kind="TURN_LEFT" active={leftTurnOn} isPowered={isPowered} title="Left Turn" onClick={() => onToggleTurn?.('LEFT')} />
          <g transform="translate(358, 0)">
            <circle cx="0" cy="0" r="10" fill={neutralLit ? '#052e16' : '#111827'} stroke={neutralLit ? '#4ade80' : '#334155'} strokeWidth="1.2" />
            <text x="0" y="4" fill={neutralLit ? '#4ade80' : '#475569'} fontSize="11" fontWeight="900" textAnchor="middle">N</text>
          </g>
          <IsoTelltaleIcon x={410} y={0} kind="HIGH_BEAM" active={highBeamOn} isPowered={isPowered} title="High Beam" />
          <IsoTelltaleIcon x={460} y={0} kind="ABS" active={absWarnOn} isPowered={isPowered} title="ABS" />
          <IsoTelltaleIcon x={510} y={0} kind="OIL" active={oilWarnOn} isPowered={isPowered} title="Oil" />
          <IsoTelltaleIcon x={562} y={0} kind="CHECK_ENGINE" active={checkEngineOn} isPowered={isPowered} title="FI" />
          <IsoTelltaleIcon x={614} y={0} kind="TURN_RIGHT" active={rightTurnOn} isPowered={isPowered} title="Right Turn" onClick={() => onToggleTurn?.('RIGHT')} />
        </g>
      </>
    );
  }

  // ===========================================================================
  // 4–6. MODERN SUPERBIKE RACING TFTs (YAMAHA R1, KAWASAKI ZX-10R, DUCATI V4)
  // ===========================================================================
  const isR1 = variant === 'R1-CROSSPLANE';
  const isNinja = variant === 'NINJA-ZX10R';
  const maxRpmTft = isR1 ? 15000 : isNinja ? 15000 : 16500;
  const redStartTft = spec.redlineRpm;
  const accent = isR1 ? '#3b82f6' : isNinja ? '#84cc16' : '#ef4444';
  const barGlow = isR1 ? '#60a5fa' : isNinja ? '#a3e635' : '#f87171';
  const bikeTitle = isR1 ? 'YAMAHA YZF-R1' : isNinja ? 'KAWASAKI NINJA ZX-10R' : 'DUCATI PANIGALE V4 S';
  const shiftFlash = isPowered && rpm >= (spec.shiftBuzzerRpm ?? redStartTft - 800);

  const numSegs = 44;
  const litSegs = Math.round(Math.min(1, rpm / maxRpmTft) * numSegs);

  return (
    <>
      <rect x="44" y="16" width="832" height="298" rx="28" fill="#090b10" stroke="#273142" strokeWidth="3" />
      <rect x="64" y="34" width="792" height="262" rx="18" fill="#04060a" stroke={accent} strokeOpacity="0.45" strokeWidth="1.6" />

      {/* Top Shift Warning LED Strip */}
      {Array.from({ length: 12 }).map((_, i) => {
        const lit = isPowered && (bulbCheck || shiftFlash || rpm >= maxRpmTft * (0.72 + (i / 12) * 0.24));
        const col = i >= 8 ? '#ef4444' : i >= 5 ? '#facc15' : accent;
        return (
          <circle
            key={`sb-led-${i}`}
            cx={256 + i * 37}
            cy="24"
            r="4.6"
            fill={lit ? col : '#1e293b'}
          />
        );
      })}

      {/* Ducati Tricolore Accent Stripe */}
      {!isR1 && !isNinja && (
        <g transform="translate(80, 46)">
          <rect x="0" y="0" width="16" height="4" fill="#16a34a" />
          <rect x="16" y="0" width="16" height="4" fill="#f8fafc" />
          <rect x="32" y="0" width="16" height="4" fill="#dc2626" />
        </g>
      )}

      <g style={{ opacity: mfdOpacity }}>
        {/* Header Row */}
        <text x="460" y="54" fill={accent} fontSize="11.5" fontWeight="900" fontFamily="Outfit, sans-serif" textAnchor="middle" letterSpacing="0.24em">
          {bikeTitle}
        </text>
        <text x="836" y="54" fill="#cbd5e1" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="end">
          {spec.brandFeatureName}
        </text>

        {/* Bold Sweeping Horizontal Bar-Graph Tachometer */}
        <g transform="translate(88, 72)">
          {Array.from({ length: numSegs }).map((_, i) => {
            const segRpm = ((i + 1) / numSegs) * maxRpmTft;
            const isLit = i < litSegs;
            const isRed = segRpm >= redStartTft;
            const h = 18 + Math.min(28, (i / numSegs) * 28);
            const y = 52 - h;
            const fill = !isLit ? '#161b26' : isRed ? '#ef4444' : segRpm >= redStartTft * 0.85 ? '#f59e0b' : barGlow;
            return (
              <rect
                key={`tft-bar-${i}`}
                x={i * 17}
                y={y}
                width="13"
                height={h}
                rx="2"
                fill={fill}
              />
            );
          })}
          {/* RPM Scale Labels */}
          {[0, 3, 6, 9, 12, Math.floor(maxRpmTft / 1000)].map((k) => {
            const x = ((k * 1000) / maxRpmTft) * (numSegs * 17 - 4);
            return (
              <text
                key={`tft-rl-${k}`}
                x={x}
                y="68"
                fill={k * 1000 >= redStartTft ? '#ef4444' : '#94a3b8'}
                fontSize="11"
                fontWeight="800"
                fontFamily="JetBrains Mono, monospace"
                textAnchor="middle"
              >
                {k}
              </text>
            );
          })}
        </g>

        {/* Center Hero Digital Speedo */}
        <text x="412" y="232" fill="#f8fafc" fontSize="96" fontWeight="900" fontFamily="JetBrains Mono, monospace" textAnchor="middle" letterSpacing="-0.03em">
          {Math.round(dispSpeed)}
        </text>
        <text x="412" y="254" fill="#94a3b8" fontSize="12" fontWeight="800" fontFamily="Outfit, sans-serif" textAnchor="middle" letterSpacing="0.18em">
          {unitLabel.toUpperCase()}
        </text>

        {/* Right Huge Gear Indicator Block */}
        <rect x="614" y="156" width="116" height="98" rx="14" fill="#0d121d" stroke={isNeutral ? '#4ade80' : accent} strokeWidth="2.4" />
        <text x="672" y="176" fill="#64748b" fontSize="9" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="middle">GEAR</text>
        <text x="672" y="238" fill={isNeutral ? '#4ade80' : '#f8fafc'} fontSize="64" fontWeight="900" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
          {isNeutral ? 'N' : state.actualGear}
        </text>

        {/* Left Telemetry Mini Column */}
        <g transform="translate(88, 162)">
          <text x="0" y="12" fill="#64748b" fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">COOLANT</text>
          <text x="0" y="34" fill={highTempOn ? '#ef4444' : '#f8fafc'} fontSize="22" fontWeight="800" fontFamily="JetBrains Mono, monospace">{Math.round(tempClamped)}°C</text>
          <text x="0" y="58" fill="#64748b" fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">FUEL</text>
          <rect x="0" y="65" width="128" height="8" rx="3" fill="#1e293b" />
          <rect x="0" y="65" width={fuelFrac * 128} height="8" rx="3" fill={lowFuelOn ? '#ef4444' : accent} />
          <g className="cursor-pointer" onPointerDown={(e) => { e.preventDefault(); onToggleOdoMode(); }}>
            <text x="0" y="92" fill="#cbd5e1" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">{odoValueText}</text>
          </g>
        </g>

        {/* Right Side Battery + RPM exact readout */}
        <text x="760" y="192" fill={barGlow} fontSize="17" fontWeight="800" fontFamily="JetBrains Mono, monospace">
          {Math.round(rpm)}
        </text>
        <text x="760" y="206" fill="#64748b" fontSize="9" fontWeight="700" fontFamily="JetBrains Mono, monospace">RPM</text>
        <text x="760" y="232" fill="#cbd5e1" fontSize="13" fontWeight="700" fontFamily="JetBrains Mono, monospace">
          {state.batteryVoltage.toFixed(1)}V
        </text>
      </g>

      {/* Bottom ISO Telltales Bar */}
      <g transform="translate(0, 278)">
        <IsoTelltaleIcon x={220} y={0} kind="TURN_LEFT" active={leftTurnOn} isPowered={isPowered} title="Left Turn" onClick={() => onToggleTurn?.('LEFT')} />
        <g transform="translate(274, 0)">
          <circle cx="0" cy="0" r="10" fill={neutralLit ? '#052e16' : '#111827'} stroke={neutralLit ? '#4ade80' : '#334155'} strokeWidth="1.2" />
          <text x="0" y="4" fill={neutralLit ? '#4ade80' : '#475569'} fontSize="11" fontWeight="900" textAnchor="middle">N</text>
        </g>
        <IsoTelltaleIcon x={328} y={0} kind="HIGH_BEAM" active={highBeamOn} isPowered={isPowered} title="High Beam" />
        <IsoTelltaleIcon x={382} y={0} kind="ABS" active={absWarnOn} isPowered={isPowered} title="ABS" />
        <IsoTelltaleIcon x={436} y={0} kind="ESC" active={tcsWarnOn} isPowered={isPowered} title="TCS" />
        <IsoTelltaleIcon x={490} y={0} kind="CHECK_ENGINE" active={checkEngineOn} isPowered={isPowered} title="Engine" />
        <IsoTelltaleIcon x={544} y={0} kind="OIL" active={oilWarnOn} isPowered={isPowered} title="Oil" />
        <IsoTelltaleIcon x={598} y={0} kind="BATTERY" active={batteryWarnOn} isPowered={isPowered} title="Battery" />
        <IsoTelltaleIcon x={652} y={0} kind="TURN_RIGHT" active={rightTurnOn} isPowered={isPowered} title="Right Turn" onClick={() => onToggleTurn?.('RIGHT')} />
      </g>
    </>
  );
};
