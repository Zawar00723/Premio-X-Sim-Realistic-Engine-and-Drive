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

export const TruckClusters: React.FC<BrandClusterProps> = (props) => {
  const {
    variant,
    state,
    spec,
    speedUnit = 'KMH',
    ambientTempC = 18,
    isPowered,
    dialOpacity,
    needleOpacity,
    mfdOpacity = dialOpacity,
    gaugePowerFrac = isPowered ? 1 : 0,
    displayRpm = Math.max(0, state.rpm) * gaugePowerFrac,
    displaySpeedKmh = Math.max(0, state.speedKmh) * gaugePowerFrac,
    effectiveFuel,
    tempClamped,
    odoValueText,
    displayedBoostPsi,
    checkEngineOn,
    oilWarnOn,
    batteryWarnOn,
    seatbeltWarnOn,
    brakeWarnOn,
    doorWarnOn,
    highTempOn,
    lowFuelOn,
    tailLampOn,
    fogLampOn,
    highBeamOn,
    leftTurnOn,
    rightTurnOn,
    onToggleOdoMode,
    onToggleSeatbelt,
    onToggleDoor,
    onToggleTurn,
  } = props;

  const { gearLabel, tempFrac, absWarnOn, espWarnOn, tcsWarnOn } = getClusterCommonFlags(props);
  const nm = props.needleMotion ?? { rpmPerSec: 0, speedKmhPerSec: 0, boostPsiPerSec: 0 };
  const isMph = speedUnit === 'MPH';
  const unitLabel = isMph ? 'mph' : 'km/h';
  const dispSpeed = Math.max(0, isMph ? displaySpeedKmh * 0.621371 : displaySpeedKmh);
  const maxSpeed = isMph ? 90 : 140;
  const maxRpm = 2500;
  const rpm = Math.max(0, Math.min(maxRpm * 1.08, displayRpm));
  const boostBar = Math.max(0, (displayedBoostPsi * 0.0689476));
  const livePsi = Math.max(0, Math.min(130, state.airPressurePsi ?? 116));
  const airBar1 = isPowered ? livePsi / 14.5038 : 0;
  const airBar2 = isPowered ? Math.max(0, (livePsi - 2.4) / 14.5038) : 0;
  const lowAir = isPowered && Boolean(state.lowAirWarning);
  const springBrakeOn = isPowered && (Boolean(state.springBrakeApplied) || state.parkingBrake);
  const driveModeLabel = state.truckDriveMode || 'STANDARD';
  const retarderStage = state.retarderStage || 0;
  const adBlueFrac = 0.78 * gaugePowerFrac;
  const fuelFrac = Math.max(0, Math.min(1, effectiveFuel));

  const renderTruckTelltaleStrip = (y = 304, bg = '#0b0e14', border = '#1f2937') => (
    <g>
      <rect x="190" y={y - 16} width="540" height="30" rx="8" fill={bg} stroke={border} strokeWidth="1.2" />
      <IsoTelltaleIcon x={228} y={y - 1} kind="TURN_LEFT" active={leftTurnOn} isPowered={isPowered} title="Left Turn" onClick={() => onToggleTurn?.('LEFT')} />
      <IsoTelltaleIcon x={274} y={y - 1} kind="TAIL_LAMP" active={tailLampOn} isPowered={isPowered} title="Marker / Low Beam" />
      <IsoTelltaleIcon x={316} y={y - 1} kind="HIGH_BEAM" active={highBeamOn} isPowered={isPowered} title="High Beam" />
      <IsoTelltaleIcon x={358} y={y - 1} kind="FOG_LAMP" active={fogLampOn} isPowered={isPowered} title="Fog Lights" />
      <IsoTelltaleIcon x={400} y={y - 1} kind="BRAKE" active={brakeWarnOn} isPowered={isPowered} title="Air Park Brake" />
      <IsoTelltaleIcon x={442} y={y - 1} kind="ABS" active={absWarnOn} isPowered={isPowered} title="ABS" />
      <IsoTelltaleIcon x={484} y={y - 1} kind="ESC" active={espWarnOn || tcsWarnOn} isPowered={isPowered} title="ASR / ESP" />
      <IsoTelltaleIcon x={526} y={y - 1} kind="CHECK_ENGINE" active={checkEngineOn} isPowered={isPowered} title="Engine Fault" />
      <IsoTelltaleIcon x={568} y={y - 1} kind="OIL" active={oilWarnOn} isPowered={isPowered} title="Oil Pressure" />
      <IsoTelltaleIcon x={610} y={y - 1} kind="BATTERY" active={batteryWarnOn} isPowered={isPowered} title="24V Charge" />
      <IsoTelltaleIcon x={652} y={y - 1} kind="SEATBELT" active={seatbeltWarnOn} isPowered={isPowered} title="Seatbelt" onClick={onToggleSeatbelt} />
      <IsoTelltaleIcon x={694} y={y - 1} kind="TURN_RIGHT" active={rightTurnOn} isPowered={isPowered} title="Right Turn" onClick={() => onToggleTurn?.('RIGHT')} />
    </g>
  );

  // ===========================================================================
  // 1. KENWORTH W900L CUMMINS ISX15 — CLASSIC AMERICAN CHROME MULTI-POD DASH
  // ===========================================================================
  if (variant === 'CUMMINS-ISX') {
    const spdAngle = 135 + Math.min(1, dispSpeed / maxSpeed) * 270;
    const rpmAngle = 135 + Math.min(1, rpm / 2500) * 270;
    const spdVel = ((nm.speedKmhPerSec * (isMph ? 0.621371 : 1)) / maxSpeed) * 270;
    const rpmVel = (nm.rpmPerSec / 2500) * 270;
    const airPsi1 = Math.round(airBar1 * 14.5);
    const airPsi2 = Math.round(airBar2 * 14.5);
    const turboPsi = Math.max(0, Math.min(45, displayedBoostPsi * gaugePowerFrac));

    const chromeRing = (cx: number, cy: number, r: number, label: string, valText: string, frac: number, accent = '#f59e0b') => {
      const ang = 140 + Math.max(0, Math.min(1, frac)) * 260;
      return (
        <g key={label}>
          <circle cx={cx} cy={cy} r={r + 5} fill="url(#kwChrome)" stroke="#374151" strokeWidth="1" />
          <circle cx={cx} cy={cy} r={r} fill="#14110f" stroke="#292524" strokeWidth="1.5" />
          <path d={arcPath(cx, cy, r - 6, 140, 400)} fill="none" stroke="#44403c" strokeWidth="3" />
          <path d={arcPath(cx, cy, r - 6, 140, 140 + Math.max(0.01, Math.min(1, frac)) * 260)} fill="none" stroke={accent} strokeWidth="3" />
          <text x={cx} y={cy - r * 0.25} fill="#fde68a" fontSize="9.5" fontWeight="700" fontFamily="Outfit, sans-serif" textAnchor="middle" letterSpacing="0.08em">{label}</text>
          <text x={cx} y={cy + r * 0.56} fill="#fef3c7" fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="middle">{valText}</text>
          {renderClusterNeedle(cx, cy, ang, r - 9, '#fb923c', '#1c1917', '#78350f', 6, false, 1.8, 0.7)}
        </g>
      );
    };

    return (
      <>
        <defs>
          <linearGradient id="kwWood" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3b2113" />
            <stop offset="45%" stopColor="#26140b" />
            <stop offset="100%" stopColor="#140a05" />
          </linearGradient>
          <linearGradient id="kwChrome" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f1f5f9" />
            <stop offset="40%" stopColor="#94a3b8" />
            <stop offset="70%" stopColor="#e2e8f0" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
        </defs>
        <rect x="14" y="12" width="892" height="306" rx="30" fill="url(#kwWood)" stroke="#78350f" strokeWidth="2.4" />
        <rect x="28" y="24" width="864" height="282" rx="22" fill="#17110c" fillOpacity="0.45" stroke="#92400e" strokeWidth="1" strokeOpacity="0.5" />

        <g style={{ opacity: dialOpacity }}>
          {/* Outer Classic Chrome 4 Mini-Pods */}
          {chromeRing(104, 96, 48, 'AIR PRI', `${airPsi1}`, airPsi1 / 150, lowAir ? '#ef4444' : '#22c55e')}
          {chromeRing(104, 212, 48, 'FUEL', `${Math.round(fuelFrac * 100)}%`, fuelFrac, lowFuelOn ? '#ef4444' : '#f59e0b')}
          {chromeRing(816, 96, 48, 'BOOST', `${Math.round(turboPsi)}`, turboPsi / 45, '#38bdf8')}
          {chromeRing(816, 212, 48, 'WATER', `${Math.round(tempClamped)}°`, tempFrac, highTempOn ? '#ef4444' : '#fbbf24')}

          {/* Left Large Speedometer */}
          <circle cx="290" cy="150" r="108" fill="url(#kwChrome)" stroke="#334155" strokeWidth="1.5" />
          <circle cx="290" cy="150" r="100" fill="#15120e" stroke="#451a03" strokeWidth="2" />
          {renderArcTicks(290, 150, 94, maxSpeed, isMph ? 5 : 10, 2, maxSpeed + 10, 135, 270, '#fef3c7', '#ef4444', 12, 6, 'kw-sp')}
          {renderArcNumbers(290, 150, 69, maxSpeed, 20, 1, maxSpeed + 10, 135, 270, '#fde68a', '#ef4444', 13, 'kw-sn')}
          <text x="290" y="198" fill="#d6d3d1" fontSize="11" fontWeight="700" fontFamily="Outfit, sans-serif" textAnchor="middle">{unitLabel.toUpperCase()}</text>
          <text x="290" y="102" fill="#f59e0b" fontSize="9.5" fontWeight="800" fontFamily="Outfit, sans-serif" textAnchor="middle" letterSpacing="0.16em">KENWORTH</text>

          {/* Center Cummins Plaque + Digital Odo & Gear */}
          <rect x="408" y="88" width="104" height="122" rx="12" fill="#100d0b" stroke="#92400e" strokeWidth="1.8" />
          <text x="460" y="112" fill="#ef4444" fontSize="13" fontWeight="900" fontFamily="Outfit, sans-serif" textAnchor="middle" letterSpacing="0.14em">CUMMINS</text>
          <text x="460" y="125" fill="#fde68a" fontSize="9" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
            {retarderStage > 0 ? `JAKE STG ${retarderStage}` : 'ISX15 · 16MT'}
          </text>
          <text x="460" y="160" fill="#fbbf24" fontSize={gearLabel.length >= 3 ? '24' : '32'} fontWeight="800" fontFamily="JetBrains Mono, monospace" textAnchor="middle">{gearLabel}</text>
          <text x="460" y="179" fill={lowAir ? '#ef4444' : '#a8a29e'} fontSize="8.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
            {lowAir ? `LOW AIR ${Math.round(livePsi)}PSI` : `AIR SEC ${airPsi2} PSI`}
          </text>
          <g className="cursor-pointer" onPointerDown={(e) => { e.preventDefault(); onToggleOdoMode(); }}>
            <text x="460" y="198" fill="#fde68a" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="middle">{odoValueText}</text>
          </g>

          {/* Right Large Tachometer (0..25 x100 RPM) */}
          <circle cx="630" cy="150" r="108" fill="url(#kwChrome)" stroke="#334155" strokeWidth="1.5" />
          <circle cx="630" cy="150" r="100" fill="#15120e" stroke="#451a03" strokeWidth="2" />
          <path d={arcPath(630, 150, 91, 135 + (1100 / 2500) * 270, 135 + (1650 / 2500) * 270)} fill="none" stroke="#22c55e" strokeWidth="6" opacity="0.7" />
          <path d={arcPath(630, 150, 91, 135 + (2100 / 2500) * 270, 405)} fill="none" stroke="#ef4444" strokeWidth="6" opacity="0.9" />
          {renderArcTicks(630, 150, 94, 2500, 100, 5, 2100, 135, 270, '#fef3c7', '#ef4444', 12, 6, 'kw-rpm')}
          {renderArcNumbers(630, 150, 69, 2500, 500, 100, 2100, 135, 270, '#fde68a', '#ef4444', 13, 'kw-rn')}
          <text x="630" y="198" fill="#d6d3d1" fontSize="10.5" fontWeight="700" fontFamily="Outfit, sans-serif" textAnchor="middle">RPM ×100</text>
          <text x="630" y="102" fill="#f59e0b" fontSize="9.5" fontWeight="800" fontFamily="Outfit, sans-serif" textAnchor="middle" letterSpacing="0.16em">W900L</text>
        </g>

        <g style={{ opacity: needleOpacity }}>
          {renderNeedleMotionTrails(290, 150, spdAngle, 16, 90, spdVel, '#fb923c', 3.2, 1.0)}
          {renderClusterNeedle(290, 150, spdAngle, 90, '#f97316', '#181412', '#92400e', 16, false, 2.8, 1.0)}
          {renderNeedleMotionTrails(630, 150, rpmAngle, 16, 90, rpmVel, '#fb923c', 3.2, 1.0)}
          {renderClusterNeedle(630, 150, rpmAngle, 90, '#f97316', '#181412', '#92400e', 16, false, 2.8, 1.0)}
        </g>

        {renderTruckTelltaleStrip(292, '#140e0a', '#78350f')}
      </>
    );
  }

  // ===========================================================================
  // 2–5. EUROPEAN HEAVY TRUCKS (ACTROS, VOLVO FH16, SCANIA V8, MAN TGX)
  // ===========================================================================
  const isActros = variant === 'ACTROS-OM471';
  const isVolvo = variant === 'VOLVO-D16';
  const isScania = variant === 'SCANIA-V8';

  const brandName = isActros
    ? 'MERCEDES-BENZ'
    : isVolvo
    ? 'VOLVO'
    : isScania
    ? 'SCANIA'
    : 'MAN';
  const modelBadge = isActros
    ? 'ACTROS 1851'
    : isVolvo
    ? 'FH16 750'
    : isScania
    ? 'S 770 V8'
    : 'TGX 18.520';
  const accent = isActros
    ? '#38bdf8'
    : isVolvo
    ? '#22d3ee'
    : isScania
    ? '#ef4444'
    : '#f43f5e';
  const needleColor = isActros
    ? '#f8fafc'
    : isVolvo
    ? '#f97316'
    : isScania
    ? '#fb923c'
    : '#ef4444';
  const dialRing = isActros
    ? '#1e3a5f'
    : isVolvo
    ? '#334155'
    : isScania
    ? '#7f1d1d'
    : '#475569';
  const ecoStart = isActros ? 950 : isVolvo ? 1000 : isScania ? 1000 : 950;
  const ecoEnd = isActros ? 1450 : isVolvo ? 1500 : isScania ? 1550 : 1450;
  const redStart = spec.redlineRpm;
  const spdAngle = 135 + Math.min(1, dispSpeed / maxSpeed) * 270;
  const rpmAngle = 135 + Math.min(1, rpm / maxRpm) * 270;
  const spdVel = ((nm.speedKmhPerSec * (isMph ? 0.621371 : 1)) / maxSpeed) * 270;
  const rpmVel = (nm.rpmPerSec / maxRpm) * 270;

  return (
    <>
      <defs>
        <linearGradient id="euTruckShell" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={isScania ? '#1a0c0e' : isActros ? '#0f172a' : '#111827'} />
          <stop offset="100%" stopColor="#05070b" />
        </linearGradient>
        <radialGradient id="euTruckDial" cx="50%" cy="48%" r="54%">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="76%" stopColor="#0b0f17" />
          <stop offset="100%" stopColor="#04060a" />
        </radialGradient>
      </defs>

      <rect x="14" y="12" width="892" height="306" rx="34" fill="url(#euTruckShell)" stroke={dialRing} strokeWidth="2.4" />

      {/* Top Brand Crest */}
      <text x="460" y="34" fill={accent} fontSize="11" fontWeight="800" fontFamily="Outfit, sans-serif" textAnchor="middle" letterSpacing="0.22em">
        {brandName} · {modelBadge}
      </text>

      <g style={{ opacity: dialOpacity }}>
        {/* Left Dial: Speedometer */}
        <circle cx="190" cy="156" r="118" fill="url(#euTruckDial)" stroke={dialRing} strokeWidth="3.5" />
        <circle cx="190" cy="156" r="111" fill="none" stroke="#334155" strokeWidth="1" strokeOpacity="0.6" />
        {isVolvo && (
          <path d={arcPath(190, 156, 105, 135, 135 + Math.min(1, dispSpeed / maxSpeed) * 270)} fill="none" stroke="#22d3ee" strokeWidth="4" opacity="0.55" />
        )}
        {renderArcTicks(190, 156, 106, maxSpeed, isMph ? 5 : 10, 2, maxSpeed + 10, 135, 270, '#e2e8f0', '#ef4444', 13, 6.5, 'tr-sp')}
        {renderArcNumbers(190, 156, 78, maxSpeed, 20, 1, maxSpeed + 10, 135, 270, '#f8fafc', '#ef4444', 14, 'tr-sn')}
        <text x="190" y="218" fill="#94a3b8" fontSize="12" fontWeight="700" fontFamily="Outfit, sans-serif" textAnchor="middle">{unitLabel}</text>

        {/* Outer Fuel Mini-Arc on Speedo Lower Left */}
        <path d={arcPath(190, 156, 94, 82, 122)} fill="none" stroke="#1e293b" strokeWidth="5" strokeLinecap="round" />
        <path d={arcPath(190, 156, 94, 82 + (1 - fuelFrac) * 40, 122)} fill="none" stroke={lowFuelOn ? '#ef4444' : '#38bdf8'} strokeWidth="5" strokeLinecap="round" />
        <text x="190" y="244" fill={lowFuelOn ? '#ef4444' : '#94a3b8'} fontSize="8.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
          FUEL {Math.round(fuelFrac * 100)}%
        </text>

        {/* Right Dial: Tachometer with Iconic Green Eco Band */}
        <circle cx="730" cy="156" r="118" fill="url(#euTruckDial)" stroke={dialRing} strokeWidth="3.5" />
        <circle cx="730" cy="156" r="111" fill="none" stroke="#334155" strokeWidth="1" strokeOpacity="0.6" />
        {/* Green Eco Torque Zone */}
        <path d={ringBandPath(730, 156, 94, 105, 135 + (ecoStart / maxRpm) * 270, 135 + (ecoEnd / maxRpm) * 270)} fill="#22c55e" opacity="0.72" />
        {/* Red Over-rev Sector */}
        <path d={ringBandPath(730, 156, 94, 105, 135 + (redStart / maxRpm) * 270, 405)} fill="#ef4444" opacity="0.88" />
        {renderArcTicks(730, 156, 106, maxRpm, 100, 5, redStart, 135, 270, '#e2e8f0', '#ef4444', 13, 6.5, 'tr-rpm')}
        {renderArcNumbers(730, 156, 78, maxRpm, 500, 100, redStart, 135, 270, '#f8fafc', '#ef4444', 14.5, 'tr-rn')}
        <text x="730" y="218" fill="#94a3b8" fontSize="11" fontWeight="700" fontFamily="Outfit, sans-serif" textAnchor="middle">RPM ×100</text>
        {isScania && (
          <text x="730" y="122" fill="#ef4444" fontSize="18" fontWeight="900" fontStyle="italic" fontFamily="Outfit, sans-serif" textAnchor="middle" letterSpacing="0.06em">V8</text>
        )}
        <text x="730" y="244" fill={highTempOn ? '#ef4444' : '#94a3b8'} fontSize="8.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
          COOLANT {Math.round(tempClamped)}°C
        </text>
      </g>

      {/* Center Digital Fleet TFT Display */}
      <g style={{ opacity: mfdOpacity }}>
        <rect x="330" y="48" width="260" height="220" rx="16" fill="#070a0f" stroke={dialRing} strokeWidth="2" />
        <rect x="330" y="48" width="260" height="30" rx="14" fill={isScania ? '#450a0a' : isActros ? '#0c2340' : '#0f172a'} />
        <text x="348" y="67" fill={accent} fontSize="10" fontWeight="800" fontFamily="JetBrains Mono, monospace">
          {Math.round(ambientTempC)}°C · {driveModeLabel === 'STANDARD' ? 'STD' : driveModeLabel === 'POWER' ? 'PWR' : 'ECO'}
        </text>
        <text x="572" y="67" fill={retarderStage > 0 ? '#fbbf24' : '#cbd5e1'} fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="end">
          {retarderStage > 0 ? `RET ${retarderStage}` : spec.transmissionLabel.toUpperCase()}
        </text>

        {/* Big Digital Speed + Gear Block */}
        <text x="424" y="138" fill="#f8fafc" fontSize="54" fontWeight="800" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
          {Math.round(dispSpeed)}
        </text>
        <text x="424" y="156" fill="#94a3b8" fontSize="10.5" fontWeight="700" fontFamily="Outfit, sans-serif" textAnchor="middle">
          {unitLabel.toUpperCase()}
        </text>

        <rect x="504" y="96" width="66" height="62" rx="10" fill="#111827" stroke={springBrakeOn ? '#ef4444' : accent} strokeWidth="1.6" />
        <text x="537" y="138" fill={accent} fontSize={gearLabel.length >= 3 ? '24' : '32'} fontWeight="900" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
          {gearLabel}
        </text>
        {springBrakeOn && (
          <text x="537" y="153" fill="#f87171" fontSize="7.5" fontWeight="800" fontFamily="JetBrains Mono, monospace" textAnchor="middle">
            SPRING
          </text>
        )}

        {/* Air Brake Dual Circuit Bars + AdBlue + Turbo Boost */}
        <g transform="translate(348, 174)">
          <text x="0" y="9" fill={lowAir ? '#ef4444' : '#94a3b8'} fontSize="8.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">AIR 1</text>
          <rect x="38" y="1" width="128" height="8" rx="3" fill="#1e293b" />
          <rect x="38" y="1" width={Math.min(1, airBar1 / 10) * 128} height="8" rx="3" fill={lowAir ? '#ef4444' : '#22c55e'} />
          <text x="220" y="9" fill={lowAir ? '#fca5a5' : '#e2e8f0'} fontSize="8.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="end">{airBar1.toFixed(1)} BAR</text>

          <text x="0" y="25" fill={lowAir ? '#ef4444' : '#94a3b8'} fontSize="8.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">AIR 2</text>
          <rect x="38" y="17" width="128" height="8" rx="3" fill="#1e293b" />
          <rect x="38" y="17" width={Math.min(1, airBar2 / 10) * 128} height="8" rx="3" fill={lowAir ? '#ef4444' : '#22c55e'} />
          <text x="220" y="25" fill={lowAir ? '#fca5a5' : '#e2e8f0'} fontSize="8.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="end">{airBar2.toFixed(1)} BAR</text>

          <text x="0" y="41" fill="#38bdf8" fontSize="8.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">DEF</text>
          <rect x="38" y="33" width="128" height="8" rx="3" fill="#1e293b" />
          <rect x="38" y="33" width={adBlueFrac * 128} height="8" rx="3" fill="#38bdf8" />
          <text x="220" y="41" fill="#7dd3fc" fontSize="8.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="end">+{boostBar.toFixed(1)} BAR</text>

          <text x="0" y="57" fill="#94a3b8" fontSize="8.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">TEMP</text>
          <rect x="38" y="49" width="128" height="8" rx="3" fill="#1e293b" />
          <rect x="38" y="49" width={tempFrac * 128} height="8" rx="3" fill={highTempOn ? '#ef4444' : '#f59e0b'} />
          <text x="220" y="57" fill="#e2e8f0" fontSize="8.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="end">{Math.round(tempClamped)}°C</text>
        </g>

        {/* Interactive Odometer Row */}
        <g
          className="cursor-pointer"
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.preventDefault();
            onToggleOdoMode();
          }}
        >
          <line x1="348" y1="242" x2="572" y2="242" stroke="#1e293b" strokeWidth="1" />
          <text x="348" y="258" fill="#64748b" fontSize="9" fontWeight="700" fontFamily="JetBrains Mono, monospace">{state.odoMode}</text>
          <text x="572" y="258" fill="#f8fafc" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="end">{odoValueText}</text>
        </g>
      </g>

      {/* Needles */}
      <g style={{ opacity: needleOpacity }}>
        {renderNeedleMotionTrails(190, 156, spdAngle, 18, 98, spdVel, needleColor, 3.2, 1.0)}
        {renderClusterNeedle(190, 156, spdAngle, 98, needleColor, '#0f172a', dialRing, 18, false, 2.8, 1.0)}
        {renderNeedleMotionTrails(730, 156, rpmAngle, 18, 98, rpmVel, needleColor, 3.2, 1.0)}
        {renderClusterNeedle(730, 156, rpmAngle, 98, needleColor, '#0f172a', dialRing, 18, false, 2.8, 1.0)}
      </g>

      {/* Bottom ISO Telltales Bar */}
      {renderTruckTelltaleStrip(294, '#080b10', dialRing)}

      {/* Keep door toggle accessible on header corner */}
      <g transform="translate(866, 28)" className="cursor-pointer" onPointerDown={(e) => { e.preventDefault(); onToggleDoor(); }}>
        <circle cx="0" cy="0" r="9" fill={doorWarnOn ? '#450a0a' : '#0f172a'} stroke={doorWarnOn ? '#ef4444' : '#334155'} strokeWidth="1.2" />
        <text x="0" y="3" fill={doorWarnOn ? '#fca5a5' : '#64748b'} fontSize="6.5" fontWeight="800" textAnchor="middle">DR</text>
      </g>
    </>
  );
};
