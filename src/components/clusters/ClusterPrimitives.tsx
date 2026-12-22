import React from 'react';
import { EngineSpec } from '../../engine/engineCatalog';
import { EngineVariant, SimulatorState, SpeedUnit } from '../../types/simulator';

export interface BrandClusterProps {
  variant: EngineVariant;
  state: SimulatorState;
  spec: EngineSpec;
  speedUnit?: SpeedUnit;
  ambientTempC?: number;
  isPowered: boolean;
  bulbCheck: boolean;
  dialOpacity: number;
  needleOpacity: number;
  mfdOpacity?: number;
  gaugePowerFrac?: number;
  isStagingSweep?: boolean;
  displayRpm?: number;
  displaySpeedKmh?: number;
  needleMotion?: {
    rpmPerSec: number;
    speedKmhPerSec: number;
    boostPsiPerSec: number;
  };
  bloomIntensity?: number;
  motionBlurIntensity?: number;
  effectiveFuel: number;
  tempClamped: number;
  odoValueText: string;
  displayedBoostPsi: number;
  checkEngineOn: boolean;
  oilWarnOn: boolean;
  batteryWarnOn: boolean;
  seatbeltWarnOn: boolean;
  brakeWarnOn: boolean;
  doorWarnOn: boolean;
  highTempOn: boolean;
  lowFuelOn: boolean;
  tailLampOn: boolean;
  dashLightsOn?: boolean;
  fogLampOn: boolean;
  highBeamOn: boolean;
  leftTurnOn: boolean;
  rightTurnOn: boolean;
  onToggleOdoMode: () => void;
  onResetTrip: () => void;
  stalkPressed?: boolean;
  onStalkDown?: (e: React.PointerEvent) => void;
  onStalkUp?: () => void;
  onStalkCancel?: () => void;
  onToggleSeatbelt: () => void;
  onToggleDoor: () => void;
  onToggleTurn?: (dir: 'LEFT' | 'RIGHT') => void;
  onResetFuelAvg?: () => void;
}

export function polar(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

export function arcPath(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
) {
  const start = polar(cx, cy, r, startAngle);
  const end = polar(cx, cy, r, endAngle);
  const largeArc = Math.abs(endAngle - startAngle) <= 180 ? '0' : '1';
  const sweep = endAngle >= startAngle ? '1' : '0';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} ${sweep} ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export function ringBandPath(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startAngle: number,
  endAngle: number
) {
  const p1 = polar(cx, cy, outerR, startAngle);
  const p2 = polar(cx, cy, outerR, endAngle);
  const p3 = polar(cx, cy, innerR, endAngle);
  const p4 = polar(cx, cy, innerR, startAngle);
  const largeArc = Math.abs(endAngle - startAngle) <= 180 ? '0' : '1';
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export function renderArcTicks(
  cx: number,
  cy: number,
  rOuter: number,
  maxVal: number,
  step: number,
  majorEvery: number,
  redStartVal: number,
  startDeg = 135,
  sweepDeg = 270,
  normalColor = '#f8fafc',
  redColor = '#ef4444',
  tickLenMajor = 13,
  tickLenMinor = 6.5,
  keyPrefix = 'tk'
) {
  const nodes: React.ReactNode[] = [];
  const count = Math.round(maxVal / step);
  for (let i = 0; i <= count; i++) {
    const val = i * step;
    const angle = startDeg + (val / maxVal) * sweepDeg;
    const isMajor = i % majorEvery === 0;
    const rInner = isMajor ? rOuter - tickLenMajor : rOuter - tickLenMinor;
    const p1 = polar(cx, cy, rOuter, angle);
    const p2 = polar(cx, cy, rInner, angle);
    const color = val >= redStartVal ? redColor : normalColor;
    nodes.push(
      <line
        key={`${keyPrefix}-${cx}-${i}`}
        x1={p1.x}
        y1={p1.y}
        x2={p2.x}
        y2={p2.y}
        stroke={color}
        strokeWidth={isMajor ? 2.2 : 1.05}
      />
    );
  }
  return nodes;
}

export function renderArcNumbers(
  cx: number,
  cy: number,
  rNum: number,
  maxVal: number,
  step: number,
  divisor: number,
  redStartVal: number,
  startDeg = 135,
  sweepDeg = 270,
  normalColor = '#f8fafc',
  redColor = '#ef4444',
  fontSize = 14,
  keyPrefix = 'nm'
) {
  const nodes: React.ReactNode[] = [];
  const count = Math.round(maxVal / step);
  for (let i = 0; i <= count; i++) {
    const val = i * step;
    const angle = startDeg + (val / maxVal) * sweepDeg;
    const p = polar(cx, cy, rNum, angle);
    const fill = val >= redStartVal ? redColor : normalColor;
    nodes.push(
      <text
        key={`${keyPrefix}-${cx}-${i}`}
        x={p.x}
        y={p.y + fontSize * 0.35}
        fill={fill}
        fontSize={fontSize}
        fontWeight="700"
        fontFamily="Outfit, sans-serif"
        textAnchor="middle"
      >
        {val / divisor}
      </text>
    );
  }
  return nodes;
}

/**
 * Renders genuine rotational shutter-style motion blur behind a fast-sweeping gauge needle
 * using layered directional swept wedges + Gaussian smear inside SVG.
 */
export function renderNeedleMotionTrails(
  cx: number,
  cy: number,
  angle: number,
  innerR: number,
  outerR: number,
  velDegPerSec: number,
  color: string,
  baseHalf = 2.6,
  tipHalf = 0.9,
  filterId = 'needleMotionBlur'
) {
  const absVel = Math.abs(velDegPerSec);
  if (absVel < 4.5) return null;

  const intensity = Math.min(1.6, (absVel - 4.5) / 260);
  const trailSpan = Math.min(54, 2.0 + (absVel - 4.5) * 0.095);
  // Trail sits behind the direction of motion
  const trailDir = velDegPerSec > 0 ? -1 : 1;
  const startA = trailDir > 0 ? angle : angle - trailSpan;
  const endA = trailDir > 0 ? angle + trailSpan : angle;
  const midStartA = trailDir > 0 ? angle : angle - trailSpan * 0.56;
  const midEndA = trailDir > 0 ? angle + trailSpan * 0.56 : angle;
  const hotStartA = trailDir > 0 ? angle : angle - trailSpan * 0.24;
  const hotEndA = trailDir > 0 ? angle + trailSpan * 0.24 : angle;

  const safeInner = Math.max(4, innerR);
  const ghostAngle1 = angle + trailDir * trailSpan * 0.22;
  const ghostAngle2 = angle + trailDir * trailSpan * 0.46;
  const ghostAngle3 = angle + trailDir * trailSpan * 0.72;

  return (
    <g filter={`url(#${filterId})`} pointerEvents="none">
      <path
        d={ringBandPath(cx, cy, safeInner, outerR, startA, endA)}
        fill={color}
        opacity={Math.min(0.42, 0.14 + intensity * 0.18).toFixed(3)}
      />
      <path
        d={ringBandPath(cx, cy, safeInner, outerR, midStartA, midEndA)}
        fill={color}
        opacity={Math.min(0.56, 0.2 + intensity * 0.24).toFixed(3)}
      />
      <path
        d={ringBandPath(cx, cy, safeInner, outerR, hotStartA, hotEndA)}
        fill={color}
        opacity={Math.min(0.7, 0.26 + intensity * 0.28).toFixed(3)}
      />
      <g transform={`rotate(${ghostAngle1.toFixed(2)} ${cx} ${cy})`} opacity={Math.min(0.65, 0.24 + intensity * 0.26).toFixed(3)}>
        <polygon
          points={`${cx + safeInner},${cy - baseHalf} ${cx + outerR},${cy - tipHalf} ${cx + outerR},${cy + tipHalf} ${cx + safeInner},${cy + baseHalf}`}
          fill={color}
        />
      </g>
      <g transform={`rotate(${ghostAngle2.toFixed(2)} ${cx} ${cy})`} opacity={Math.min(0.45, 0.15 + intensity * 0.19).toFixed(3)}>
        <polygon
          points={`${cx + safeInner},${cy - baseHalf * 0.92} ${cx + outerR},${cy - tipHalf} ${cx + outerR},${cy + tipHalf} ${cx + safeInner},${cy + baseHalf * 0.92}`}
          fill={color}
        />
      </g>
      <g transform={`rotate(${ghostAngle3.toFixed(2)} ${cx} ${cy})`} opacity={Math.min(0.28, 0.08 + intensity * 0.13).toFixed(3)}>
        <polygon
          points={`${cx + safeInner},${cy - baseHalf * 0.82} ${cx + outerR},${cy - tipHalf} ${cx + outerR},${cy + tipHalf} ${cx + safeInner},${cy + baseHalf * 0.82}`}
          fill={color}
        />
      </g>
    </g>
  );
}

export function renderClusterNeedle(
  cx: number,
  cy: number,
  angle: number,
  length: number,
  color: string,
  capColor = '#181c24',
  capRim = '#475569',
  tailLen = 18,
  glow = false,
  baseHalf = 2.6,
  tipHalf = 0.9,
  velDegPerSec = 0
) {
  const capR = Math.max(7.5, Math.round(length * 0.12));
  return (
    <g>
      {renderNeedleMotionTrails(cx, cy, angle, Math.max(6, capR * 0.6), length, velDegPerSec, color, baseHalf, tipHalf)}
      <g transform={`rotate(${angle} ${cx} ${cy})`}>
        <polygon
          points={`${cx - tailLen},${cy - baseHalf} ${cx + length},${cy - tipHalf} ${cx + length},${cy + tipHalf} ${cx - tailLen},${cy + baseHalf}`}
          fill={color}
          filter={glow ? 'url(#redNeedleGlow)' : undefined}
        />
        <circle cx={cx} cy={cy} r={capR} fill={capColor} stroke={capRim} strokeWidth="1.4" />
        <circle cx={cx} cy={cy} r={Math.max(3, capR * 0.42)} fill="#090b10" />
      </g>
    </g>
  );
}

const SEVEN_SEG_MAP: Record<string, number[]> = {
  '0': [1, 1, 1, 1, 1, 1, 0],
  '1': [0, 1, 1, 0, 0, 0, 0],
  '2': [1, 1, 0, 1, 1, 0, 1],
  '3': [1, 1, 1, 1, 0, 0, 1],
  '4': [0, 1, 1, 0, 0, 1, 1],
  '5': [1, 0, 1, 1, 0, 1, 1],
  '6': [1, 0, 1, 1, 1, 1, 1],
  '7': [1, 1, 1, 0, 0, 0, 0],
  '8': [1, 1, 1, 1, 1, 1, 1],
  '9': [1, 1, 1, 1, 0, 1, 1],
  P: [1, 1, 0, 0, 1, 1, 1],
  R: [0, 0, 0, 0, 1, 0, 1],
  N: [0, 0, 1, 0, 1, 0, 1],
  D: [0, 1, 1, 1, 1, 0, 1],
  S: [1, 0, 1, 1, 0, 1, 1],
  '-': [0, 0, 0, 0, 0, 0, 1],
};

/**
 * Authentic beveled 7-segment LCD digit group (for Honda S2000 & Nissan GT-R Gear Display).
 */
export const SevenSegDigits: React.FC<{
  value: string;
  xRight: number;
  yTop: number;
  digitH?: number;
  digitW?: number;
  gap?: number;
  slots?: number;
  litColor: string;
  ghostColor: string;
  skewDeg?: number;
}> = ({
  value,
  xRight,
  yTop,
  digitH = 44,
  digitW = 24,
  gap = 7,
  slots = 3,
  litColor,
  ghostColor,
  skewDeg = -7,
}) => {
  const padded = value.slice(-slots).padStart(slots, ' ');
  const t = Math.max(2.6, digitW * 0.2);
  const halfH = digitH / 2;

  const segPolys = [
    // A (top)
    `${t * 0.55},0 ${digitW - t * 0.55},0 ${digitW - t * 1.1},${t} ${t * 1.1},${t}`,
    // B (top-right)
    `${digitW},${t * 0.55} ${digitW},${halfH - t * 0.35} ${digitW - t},${halfH - t * 0.85} ${digitW - t},${t * 1.1}`,
    // C (bottom-right)
    `${digitW},${halfH + t * 0.35} ${digitW},${digitH - t * 0.55} ${digitW - t},${digitH - t * 1.1} ${digitW - t},${halfH + t * 0.85}`,
    // D (bottom)
    `${t * 1.1},${digitH - t} ${digitW - t * 1.1},${digitH - t} ${digitW - t * 0.55},${digitH} ${t * 0.55},${digitH}`,
    // E (bottom-left)
    `0,${halfH + t * 0.35} ${t},${halfH + t * 0.85} ${t},${digitH - t * 1.1} 0,${digitH - t * 0.55}`,
    // F (top-left)
    `0,${t * 0.55} ${t},${t * 1.1} ${t},${halfH - t * 0.85} 0,${halfH - t * 0.35}`,
    // G (middle)
    `${t * 0.65},${halfH} ${t * 1.25},${halfH - t * 0.5} ${digitW - t * 1.25},${halfH - t * 0.5} ${digitW - t * 0.65},${halfH} ${digitW - t * 1.25},${halfH + t * 0.5} ${t * 1.25},${halfH + t * 0.5}`,
  ];

  return (
    <g transform={`translate(${xRight - slots * digitW - (slots - 1) * gap}, ${yTop}) skewX(${skewDeg})`}>
      {padded.split('').map((ch, idx) => {
        const segs = SEVEN_SEG_MAP[ch] ?? [0, 0, 0, 0, 0, 0, 0];
        const xOff = idx * (digitW + gap);
        return (
          <g key={`segd-${idx}`} transform={`translate(${xOff}, 0)`}>
            {segPolys.map((pts, sIdx) => (
              <polygon
                key={`s-${idx}-${sIdx}`}
                points={pts}
                fill={segs[sIdx] ? litColor : ghostColor}
              />
            ))}
          </g>
        );
      })}
    </g>
  );
};

/**
 * Standard automotive C — Normal — H coolant temperature curve (0..1):
 * - <= 40°C   : 0.00 (Rests on C / Cold mark)
 * - 40..84°C  : 0.00 -> 0.47 (Smooth warm-up climb toward center Normal band)
 * - 84..96°C  : 0.47 -> 0.53 (Stable centered Normal operating band; 89–90°C sits ~0.50 center)
 * - 96..125°C : 0.53 -> 1.00 (Overheat climb into red H zone; >=125°C pegs at 1.00)
 */
export function computeCoolantNormCH(tempC: number): number {
  if (tempC <= 40) return 0;
  if (tempC <= 84) return ((tempC - 40) / 44) * 0.47;
  if (tempC <= 96) return 0.47 + ((tempC - 84) / 12) * 0.06;
  return Math.min(1, 0.53 + ((tempC - 96) / 29) * 0.47);
}

export function getClusterCommonFlags(props: BrandClusterProps) {
  const { state, spec, isPowered, bulbCheck } = props;
  const absWarnOn = isPowered && (bulbCheck || state.absActive);
  const tcsWarnOn =
    isPowered && spec.hasTcs && (bulbCheck || state.tcsActive || !state.tcsEnabled);
  const espWarnOn =
    isPowered && spec.hasEsp && (bulbCheck || state.espActive || !state.espEnabled);
  const diffLockOn = isPowered && spec.hasDiffLock && (bulbCheck || state.diffLocked);
  const tCaseOn = isPowered && spec.hasTransferCase && (bulbCheck || state.transferCaseMode !== '2H');
  const brandModeOn = isPowered && (bulbCheck || state.brandModeActive);

  const gearLabel =
    state.actualGear === -1
      ? 'R'
      : state.actualGear === 0
      ? state.gearSelector
      : state.manualLockGear !== null
      ? `M${state.manualLockGear}`
      : state.transmissionType === '6AT' || state.transmissionType === 'DSG6' || state.transmissionType === '12AT' || state.transmissionType === '16AT'
      ? `${state.gearSelector}${state.actualGear}`
      : `${state.actualGear}`;

  const tempFrac = computeCoolantNormCH(props.tempClamped);

  return {
    absWarnOn,
    tcsWarnOn,
    espWarnOn,
    diffLockOn,
    tCaseOn,
    brandModeOn,
    gearLabel,
    tempFrac,
  };
}

/**
 * Quiet OEM corner warning icons (only light up when active or during bulb check — zero acronym bar clutter).
 */
export const ClusterOemTelltales: React.FC<{
  props: BrandClusterProps;
  x?: number;
  y?: number;
}> = ({ props, x = 460, y = 307 }) => {
  const {
    checkEngineOn,
    oilWarnOn,
    batteryWarnOn,
    brakeWarnOn,
    seatbeltWarnOn,
    doorWarnOn,
    tailLampOn,
    variant,
    onToggleSeatbelt,
    onToggleDoor,
  } = props;
  const { absWarnOn } = getClusterCommonFlags(props);
  const showTailLamp = tailLampOn && variant !== 'VR38-V6TT';

  const anyLit =
    showTailLamp ||
    checkEngineOn ||
    oilWarnOn ||
    batteryWarnOn ||
    brakeWarnOn ||
    seatbeltWarnOn ||
    doorWarnOn ||
    absWarnOn;
  if (!anyLit) return null;

  return (
    <g transform={`translate(${x}, ${y})`} fontSize="8" fontWeight="700" fontFamily="Outfit, sans-serif" textAnchor="middle">
      {showTailLamp && (
        <g transform="translate(-186, -10)" filter="url(#telltaleGlow)">
          <title>Tail / Parking Lights On</title>
          <path d="M8 3.5 C5.5 3.5 4 5 4 7 C4 9 5.5 10.5 8 10.5 Z" fill="#4ade80" />
          <path d="M11 3.5 C13.5 3.5 15 5 15 7 C15 9 13.5 10.5 11 10.5 Z" fill="#4ade80" />
          <line x1="1" y1="5" x2="3" y2="4" stroke="#4ade80" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="1" y1="7" x2="3" y2="7" stroke="#4ade80" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="1" y1="9" x2="3" y2="10" stroke="#4ade80" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="16" y1="4" x2="18" y2="5" stroke="#4ade80" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="16" y1="7" x2="18" y2="7" stroke="#4ade80" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="16" y1="10" x2="18" y2="9" stroke="#4ade80" strokeWidth="1.2" strokeLinecap="round" />
        </g>
      )}
      {checkEngineOn && <text x="-130" y="0" fill="#f59e0b">CHECK</text>}
      {oilWarnOn && <text x="-78" y="0" fill="#ef4444">OIL</text>}
      {batteryWarnOn && <text x="-32" y="0" fill="#ef4444">CHG</text>}
      {brakeWarnOn && <text x="16" y="0" fill="#ef4444">BRAKE</text>}
      {absWarnOn && <text x="64" y="0" fill="#f59e0b">ABS</text>}
      {seatbeltWarnOn && (
        <text
          x="108"
          y="0"
          fill="#ef4444"
          className="cursor-pointer touch-none"
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.preventDefault();
            onToggleSeatbelt();
          }}
        >
          BELT
        </text>
      )}
      {doorWarnOn && (
        <text
          x="148"
          y="0"
          fill="#ef4444"
          className="cursor-pointer touch-none"
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.preventDefault();
            onToggleDoor();
          }}
        >
          DOOR
        </text>
      )}
    </g>
  );
};

export type IsoTelltaleKind =
  | 'TURN_LEFT'
  | 'TURN_RIGHT'
  | 'TAIL_LAMP'
  | 'HIGH_BEAM'
  | 'FOG_LAMP'
  | 'CHECK_ENGINE'
  | 'OIL'
  | 'BATTERY'
  | 'BRAKE'
  | 'ABS'
  | 'ESC'
  | 'SEATBELT'
  | 'DOOR'
  | 'COOLANT'
  | 'FUEL';

/**
 * Authentic vector ISO automotive telltale icon centered at (x, y).
 * Shows a subtle unlit stencil when inactive and glows with its OEM color when active.
 */
export const IsoTelltaleIcon: React.FC<{
  kind: IsoTelltaleKind;
  x: number;
  y: number;
  active: boolean;
  isPowered: boolean;
  scale?: number;
  ghostOpacity?: number;
  title?: string;
  onClick?: () => void;
}> = ({
  kind,
  x,
  y,
  active,
  isPowered,
  scale = 1,
  ghostOpacity = 0.13,
  title,
  onClick,
}) => {
  const activeColor =
    kind === 'TURN_LEFT' || kind === 'TURN_RIGHT' || kind === 'TAIL_LAMP'
      ? '#4ade80'
      : kind === 'HIGH_BEAM'
      ? '#3b82f6'
      : kind === 'CHECK_ENGINE' || kind === 'ABS' || kind === 'ESC' || kind === 'FUEL' || kind === 'FOG_LAMP'
      ? '#f59e0b'
      : '#ef4444';
  const stroke = active ? activeColor : '#94a3b8';
  const fill = active ? activeColor : '#94a3b8';
  const opacity = active ? 1 : isPowered ? ghostOpacity : 0.04;

  const renderGlyph = () => {
    switch (kind) {
      case 'TURN_LEFT':
        return (
          <path
            d="M -11 0 L -2 -8.5 L -2 -4 L 10 -4 L 10 4 L -2 4 L -2 8.5 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="0.6"
            strokeLinejoin="round"
          />
        );
      case 'TURN_RIGHT':
        return (
          <path
            d="M 11 0 L 2 -8.5 L 2 -4 L -10 -4 L -10 4 L 2 4 L 2 8.5 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="0.6"
            strokeLinejoin="round"
          />
        );
      case 'TAIL_LAMP':
        return (
          <g>
            <path d="M -2 -4.5 C -5 -4.5 -6.5 -2.6 -6.5 0 C -6.5 2.6 -5 4.5 -2 4.5 Z" fill={fill} />
            <path d="M 2 -4.5 C 5 -4.5 6.5 -2.6 6.5 0 C 6.5 2.6 5 4.5 2 4.5 Z" fill={fill} />
            <line x1="-10.5" y1="-2.5" x2="-8" y2="-1.6" stroke={stroke} strokeWidth="1.25" strokeLinecap="round" />
            <line x1="-11" y1="0" x2="-8" y2="0" stroke={stroke} strokeWidth="1.25" strokeLinecap="round" />
            <line x1="-10.5" y1="2.5" x2="-8" y2="1.6" stroke={stroke} strokeWidth="1.25" strokeLinecap="round" />
            <line x1="8" y1="-1.6" x2="10.5" y2="-2.5" stroke={stroke} strokeWidth="1.25" strokeLinecap="round" />
            <line x1="8" y1="0" x2="11" y2="0" stroke={stroke} strokeWidth="1.25" strokeLinecap="round" />
            <line x1="8" y1="1.6" x2="10.5" y2="2.5" stroke={stroke} strokeWidth="1.25" strokeLinecap="round" />
          </g>
        );
      case 'HIGH_BEAM':
        return (
          <g>
            <path
              d="M 0 -5.5 C 5.5 -5.5 8.5 -3.4 8.5 0 C 8.5 3.4 5.5 5.5 0 5.5 Z"
              fill={active ? fill : 'none'}
              stroke={stroke}
              strokeWidth="1.45"
              strokeLinejoin="round"
            />
            <line x1="-9.5" y1="-4" x2="-2.5" y2="-4" stroke={stroke} strokeWidth="1.45" strokeLinecap="round" />
            <line x1="-10.5" y1="-1.3" x2="-2.5" y2="-1.3" stroke={stroke} strokeWidth="1.45" strokeLinecap="round" />
            <line x1="-10.5" y1="1.4" x2="-2.5" y2="1.4" stroke={stroke} strokeWidth="1.45" strokeLinecap="round" />
            <line x1="-9.5" y1="4.1" x2="-2.5" y2="4.1" stroke={stroke} strokeWidth="1.45" strokeLinecap="round" />
          </g>
        );
      case 'FOG_LAMP':
        return (
          <g>
            <path
              d="M 0 -5 C 5 -5 8 -3 8 0 C 8 3 5 5 0 5 Z"
              fill={active ? fill : 'none'}
              stroke={stroke}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <line x1="-9.5" y1="-2" x2="-2.2" y2="-3.6" stroke={stroke} strokeWidth="1.35" strokeLinecap="round" />
            <line x1="-9.5" y1="1.4" x2="-2.2" y2="-0.2" stroke={stroke} strokeWidth="1.35" strokeLinecap="round" />
            <line x1="-9.5" y1="4.8" x2="-2.2" y2="3.2" stroke={stroke} strokeWidth="1.35" strokeLinecap="round" />
            <path d="M -5.8 -6 Q -4.6 -4 -5.8 -2 T -5.8 2 T -5.8 6" fill="none" stroke={stroke} strokeWidth="1.2" strokeLinecap="round" />
          </g>
        );
      case 'CHECK_ENGINE':
        return (
          <g fill="none" stroke={stroke} strokeWidth="1.35" strokeLinejoin="round" strokeLinecap="round">
            <path d="M -6 -2.5 L -4 -2.5 L -3 -4.5 L 3 -4.5 L 4 -2.5 L 6.5 -2.5 L 6.5 4.5 L -4 4.5 L -6 2.5 Z" />
            <line x1="-3.2" y1="-6.5" x2="2.2" y2="-6.5" />
            <line x1="-0.5" y1="-6.5" x2="-0.5" y2="-4.5" />
            <line x1="-8.2" y1="-1" x2="-8.2" y2="3" />
            <line x1="-8.2" y1="1" x2="-6" y2="1" />
            <line x1="6.5" y1="1" x2="8.5" y2="1" />
            <line x1="8.5" y1="-1.5" x2="8.5" y2="3.5" />
          </g>
        );
      case 'OIL':
        return (
          <g>
            <path
              d="M -8 1.5 L -8 -2 L -5 -2 L -3 0 L 2.5 0 L 4 -2 L 8.5 -4.5 L 9.5 -3 L 5.5 1.5 L 3.5 4.5 L -5.5 4.5 Z"
              fill="none"
              stroke={stroke}
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            <line x1="-2.5" y1="-3.2" x2="1.5" y2="-3.2" stroke={stroke} strokeWidth="1.35" strokeLinecap="round" />
            <line x1="-0.5" y1="-3.2" x2="-0.5" y2="0" stroke={stroke} strokeWidth="1.25" />
            <path d="M 9.8 -0.8 C 11 1.2 11 2.8 9.8 3.2 C 8.6 2.8 8.6 1.2 9.8 -0.8 Z" fill={fill} />
          </g>
        );
      case 'BATTERY':
        return (
          <g fill="none" stroke={stroke} strokeWidth="1.35" strokeLinejoin="round">
            <rect x="-8" y="-4" width="16" height="10" rx="1.2" />
            <rect x="-5.5" y="-6.2" width="3" height="2.2" />
            <rect x="2.5" y="-6.2" width="3" height="2.2" />
            <line x1="-5.2" y1="1" x2="-2.2" y2="1" strokeLinecap="round" />
            <line x1="2.2" y1="1" x2="5.2" y2="1" strokeLinecap="round" />
            <line x1="3.7" y1="-0.5" x2="3.7" y2="2.5" strokeLinecap="round" />
          </g>
        );
      case 'BRAKE':
        return (
          <g>
            <circle cx="0" cy="0" r="6" fill="none" stroke={stroke} strokeWidth="1.35" />
            <path d="M -7.4 -4.5 A 8.4 8.4 0 0 0 -7.4 4.5" fill="none" stroke={stroke} strokeWidth="1.3" strokeLinecap="round" />
            <path d="M 7.4 -4.5 A 8.4 8.4 0 0 1 7.4 4.5" fill="none" stroke={stroke} strokeWidth="1.3" strokeLinecap="round" />
            <text x="0" y="3" textAnchor="middle" fill={fill} fontSize="7.4" fontWeight="900" fontFamily="ui-sans-serif, system-ui, sans-serif">
              P
            </text>
          </g>
        );
      case 'ABS':
        return (
          <g>
            <circle cx="0" cy="0" r="6.3" fill="none" stroke={stroke} strokeWidth="1.25" />
            <path d="M -7.8 -4.4 A 8.6 8.6 0 0 0 -7.8 4.4" fill="none" stroke={stroke} strokeWidth="1.2" strokeLinecap="round" />
            <path d="M 7.8 -4.4 A 8.6 8.6 0 0 1 7.8 4.4" fill="none" stroke={stroke} strokeWidth="1.2" strokeLinecap="round" />
            <text x="0" y="2.2" textAnchor="middle" fill={fill} fontSize="5.2" fontWeight="900" fontFamily="ui-sans-serif, system-ui, sans-serif" letterSpacing="-0.2">
              ABS
            </text>
          </g>
        );
      case 'ESC':
        return (
          <g fill="none" stroke={stroke} strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
            <path d="M -5.5 -2 L -3.6 -5.4 L 3.6 -5.4 L 5.5 -2 L 6.5 -1 L 6.5 1.6 L -6.5 1.6 L -6.5 -1 Z" />
            <line x1="-4.5" y1="1.6" x2="-4.5" y2="3" />
            <line x1="4.5" y1="1.6" x2="4.5" y2="3" />
            <path d="M -5.2 4.3 Q -2.8 5.6 -5 7.4" />
            <path d="M 5.2 4.3 Q 2.8 5.6 5 7.4" />
          </g>
        );
      case 'SEATBELT':
        return (
          <g>
            <circle cx="-1" cy="-5.2" r="2.2" fill={fill} />
            <path d="M -4.2 -1.2 L 2.2 -1.2 L 3.6 3.5 L 5.5 3.5 L 5.5 5.6 L 1.6 5.6 L 0.2 1.8 L -3.5 1.8 L -4.2 5.6 L -6.4 5.6 Z" fill={fill} />
            <line x1="-5" y1="-3.5" x2="4.2" y2="6.2" stroke={active ? '#090b10' : '#0f172a'} strokeWidth="1.45" strokeLinecap="round" />
            <line x1="-5" y1="-3.5" x2="4.2" y2="6.2" stroke={stroke} strokeWidth="0.65" strokeLinecap="round" opacity={active ? 0.5 : 1} />
          </g>
        );
      case 'DOOR':
        return (
          <g fill="none" stroke={stroke} strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round">
            <rect x="-4.5" y="-6.2" width="9" height="12.4" rx="2.6" />
            <line x1="-4.5" y1="-2" x2="-8.6" y2="1.2" strokeWidth="1.5" />
            <line x1="4.5" y1="-2" x2="8.6" y2="1.2" strokeWidth="1.5" />
            <line x1="-2.5" y1="-2.2" x2="2.5" y2="-2.2" />
            <line x1="-2.5" y1="2.2" x2="2.5" y2="2.2" />
          </g>
        );
      case 'COOLANT':
        return (
          <g fill="none" stroke={stroke} strokeWidth="1.3" strokeLinecap="round">
            <line x1="0" y1="-6.2" x2="0" y2="1.6" strokeWidth="1.6" />
            <circle cx="0" cy="2.6" r="2" fill={fill} stroke="none" />
            <line x1="0" y1="-4.4" x2="2.8" y2="-4.4" />
            <line x1="0" y1="-2.2" x2="2.8" y2="-2.2" />
            <path d="M -7 5.8 Q -5.2 4.6 -3.5 5.8 T 0 5.8 T 3.5 5.8 T 7 5.8" />
          </g>
        );
      case 'FUEL':
        return (
          <g>
            <rect x="-5.5" y="-5.5" width="7.8" height="11.5" rx="1" fill="none" stroke={stroke} strokeWidth="1.3" />
            <rect x="-4" y="-3.8" width="4.8" height="3.2" fill={fill} />
            <line x1="-6.5" y1="6.2" x2="3.3" y2="6.2" stroke={stroke} strokeWidth="1.35" strokeLinecap="round" />
            <path d="M 2.5 -2.5 L 5 -2.5 L 5.8 -0.8 L 5.8 3.2 C 5.8 4.2 4.2 4.2 4.2 3.2 L 4.2 0.2 L 2.5 0.2" fill="none" stroke={stroke} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );
    }
  };

  return (
    <g
      transform={`translate(${x}, ${y}) scale(${scale})`}
      opacity={opacity}
      filter={active ? 'url(#telltaleGlow)' : undefined}
      style={onClick ? { cursor: 'pointer' } : undefined}
      onPointerDown={
        onClick
          ? (e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.stopPropagation();
              e.preventDefault();
              onClick();
            }
          : undefined
      }
    >
      {title && <title>{title}</title>}
      {onClick && <rect x="-13" y="-11" width="26" height="22" fill="transparent" />}
      {renderGlyph()}
    </g>
  );
};

