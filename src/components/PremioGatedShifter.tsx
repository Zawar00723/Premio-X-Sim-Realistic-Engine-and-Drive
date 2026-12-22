import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  AT12_GEAR_ORDER,
  AT6_GEAR_ORDER,
  CVT_GEAR_ORDER,
  DSG_GEAR_ORDER,
  EngineVariant,
  GEAR_ORDER,
  GearSelector,
  ManualControlMode,
  MT16_GEAR_ORDER,
  MT4_GEAR_ORDER,
  MT5_GEAR_ORDER,
  MT_GEAR_ORDER,
  SimulatorState,
} from '../types/simulator';
import { getEngineSpec } from '../engine/engineCatalog';
import { instantPointerButton } from '../utils/pointerControls';

interface PremioGatedShifterProps {
  state: SimulatorState;
  engineVariant?: EngineVariant;
  manualControlMode?: ManualControlMode;
  onSelectGear: (gear: GearSelector) => void;
  onPaddleShift?: (dir: -1 | 1) => void;
  compact?: boolean;
}

interface GateStop {
  gear: GearSelector;
  x: number;
  y: number;
  label: string;
  tileX?: number;
  tileW?: number;
  tileGapAfter?: number;
}

interface ShifterGeometry {
  svgW: number;
  svgH: number;
  bezelX: number;
  bezelY: number;
  bezelW: number;
  bezelH: number;
  plateX: number;
  plateY: number;
  plateW: number;
  plateH: number;
  knobScale: number;
  // Auto / Linear / CVT
  autoTopY: number;
  autoBotY: number;
  autoStops: GateStop[];
  autoSpineStops: GateStop[];
  autoTrackD: string;
  autoTileX: number;
  autoTileW: number;
  autoTileH: number;
  // Manual H-pattern
  bootX: number;
  bootY: number;
  bootW: number;
  bootH: number;
  mtTopY: number;
  mtMidY: number;
  mtBotY: number;
  mtCols: [number, number, number, number];
  mtStops: GateStop[];
}

function buildShifterGeometry(
  boxW: number,
  boxH: number,
  compact: boolean,
  is4Mt: boolean,
  is5Mt: boolean,
  isBike: boolean,
  isCvt: boolean,
  isLinearAuto: boolean,
  isSemiAuto = false
): ShifterGeometry {
  const aspect = Math.max(0.45, Math.min(2.2, boxW / Math.max(1, boxH)));
  const baseTarget = compact ? 224 : 252;
  const svgW = Math.round(Math.max(180, Math.min(360, baseTarget * Math.sqrt(aspect))));
  const svgH = Math.max(170, Math.round(svgW / aspect));

  const padX = compact ? 4 : 6;
  const padTop = compact ? 4 : 6;
  const padBot = compact ? 4 : 16;

  const bezelX = padX;
  const bezelY = padTop;
  const bezelW = svgW - padX * 2;
  const bezelH = svgH - padTop - padBot;

  const plateX = bezelX + 4;
  const plateY = bezelY + 4;
  const plateW = bezelW - 8;
  const plateH = bezelH - 8;

  const knobScale = svgH < 200 ? 0.74 : svgH < 225 ? 0.8 : svgH < 255 ? 0.88 : 1.0;

  // Keep every stop tile & dust boot comfortably inside the inner well at all aspect ratios
  const topFloor = plateY + (isLinearAuto ? (compact ? 29 : 31) : compact ? 26 : 28);
  const autoTopY = Math.max(Math.round(46 * knobScale) + 2, topFloor);
  const bottomInset = isLinearAuto ? (compact ? 19 : 21) : compact ? 18 : 20;
  const safeMaxBotY = plateY + plateH - bottomInset;
  const autoBotY = Math.min(safeMaxBotY, Math.max(autoTopY + 48, safeMaxBotY));

  let autoStops: GateStop[];
  let autoSpineStops: GateStop[];
  let autoTrackD = '';
  let autoTileX: number;
  let autoTileW: number;
  let autoTileH: number;

  if (isLinearAuto) {
    const slotX = Math.round(plateX + plateW * 0.34);
    const gears: GearSelector[] = isSemiAuto ? ['P', 'R', 'N', 'D', 'M'] : ['P', 'R', 'N', 'D', 'S'];
    const span = autoBotY - autoTopY;
    autoStops = gears.map((g, i) => ({
      gear: g,
      x: slotX,
      y: Math.round(autoTopY + (span * i) / (gears.length - 1)),
      label: g,
    }));
    autoSpineStops = autoStops;
    autoTrackD = `M ${slotX} ${autoStops[0].y} L ${slotX} ${autoStops[autoStops.length - 1].y}`;
    autoTileX = slotX + 22;
    autoTileW = Math.max(30, plateX + plateW - 10 - autoTileX);
    autoTileH = Math.min(compact ? 21 : 22, Math.max(13, (span / (gears.length - 1)) * 0.72));
  } else if (isCvt) {
    const stepW = Math.min(18, Math.max(10, Math.round(plateW * 0.085)));
    const xP = Math.round(plateX + plateW * 0.43);
    const xCols = [xP, xP - stepW, xP - stepW, xP - stepW * 2, xP - stepW * 2, xP - stepW * 3];
    const gears: GearSelector[] = ['P', 'R', 'N', 'D', 'S', 'B'];
    const span = autoBotY - autoTopY;
    autoStops = gears.map((g, i) => ({
      gear: g,
      x: xCols[i],
      y: Math.round(autoTopY + (span * i) / (gears.length - 1)),
      label: g,
    }));
    autoSpineStops = autoStops;
    const dParts = [`M ${autoStops[0].x} ${autoStops[0].y}`];
    for (let i = 0; i < autoStops.length - 1; i++) {
      const a = autoStops[i];
      const b = autoStops[i + 1];
      if (Math.abs(a.x - b.x) < 0.5) {
        dParts.push(`L ${b.x} ${b.y}`);
      } else {
        const midY = Math.round((a.y + b.y) * 0.48);
        dParts.push(`L ${a.x} ${midY} L ${b.x} ${midY} L ${b.x} ${b.y}`);
      }
    }
    autoTrackD = dParts.join(' ');
    autoTileX = xP + 20;
    autoTileW = Math.max(32, plateX + plateW - 9 - autoTileX);
    autoTileH = Math.min(21, Math.max(13, (span / (gears.length - 1)) * 0.72));
  } else {
    // 2006 Toyota Premio (T240) 4AT Super ECT Gated Layout:
    // 6 vertical rows: P -> R -> N -> [D — 3] -> 2 -> L, with '3' horizontally RIGHT of 'D'
    const stepW = Math.min(18, Math.max(12, Math.round(plateW * 0.085)));
    const xL2 = Math.round(plateX + Math.max(22, plateW * 0.145));
    const xND = xL2 + stepW;
    const xP = xND + stepW;
    const x3 = xND + Math.max(18, Math.round(stepW * 1.35));
    const span = autoBotY - autoTopY;
    const rowY = (rowIdx: number) => Math.round(autoTopY + (span * rowIdx) / 5);

    const stopP: GateStop = { gear: 'P', x: xP, y: rowY(0), label: 'P' };
    const stopR: GateStop = { gear: 'R', x: xND, y: rowY(1), label: 'R' };
    const stopN: GateStop = { gear: 'N', x: xND, y: rowY(2), label: 'N' };
    const stopD: GateStop = { gear: 'D', x: xND, y: rowY(3), label: 'D' };
    const stop3: GateStop = { gear: '3', x: x3, y: rowY(3), label: '3' };
    const stop2: GateStop = { gear: '2', x: xL2, y: rowY(4), label: '2' };
    const stopL: GateStop = { gear: 'L', x: xL2, y: rowY(5), label: 'L' };

    autoTileX = Math.max(xP, x3) + 16;
    autoTileW = Math.max(36, plateX + plateW - 9 - autoTileX);
    autoTileH = Math.min(21, Math.max(13, (span / 5) * 0.72));

    const row3Gap = compact ? 7 : 9;
    const halfTileW = Math.max(16, Math.floor((autoTileW - row3Gap) / 2));
    stopD.tileX = autoTileX;
    stopD.tileW = halfTileW;
    stopD.tileGapAfter = row3Gap;
    stop3.tileX = autoTileX + halfTileW + row3Gap;
    stop3.tileW = autoTileW - halfTileW - row3Gap;

    autoSpineStops = [stopP, stopR, stopN, stopD, stop2, stopL];
    autoStops = [stopP, stopR, stopN, stopD, stop3, stop2, stopL];

    const dParts = [`M ${stopP.x} ${stopP.y}`];
    for (let i = 0; i < autoSpineStops.length - 1; i++) {
      const a = autoSpineStops[i];
      const b = autoSpineStops[i + 1];
      if (Math.abs(a.x - b.x) < 0.5) {
        dParts.push(`L ${b.x} ${b.y}`);
      } else {
        const midY = Math.round((a.y + b.y) * 0.48);
        dParts.push(`L ${a.x} ${midY} L ${b.x} ${midY} L ${b.x} ${b.y}`);
      }
    }
    // Horizontal branch from D to 3
    dParts.push(`M ${stopD.x} ${stopD.y} L ${stop3.x} ${stop3.y}`);
    autoTrackD = dParts.join(' ');
  }

  // Manual H-gate geometry
  const bootX = plateX + 6;
  const bootY = plateY + 23;
  const bootW = plateW - 12;
  const bootH = Math.max(100, plateH - 29);

  const edgePadX = Math.max(20, Math.min(34, Math.round(bootW * 0.14)));
  const colR = bootX + edgePadX;
  const col56 = bootX + bootW - edgePadX;
  const colStep = (col56 - colR) / 3;
  const col12 = Math.round(colR + colStep);
  const col34 = Math.round(colR + colStep * 2);

  const mtTopY = Math.round(bootY + Math.max(33, bootH * 0.22));
  const mtBotY = Math.round(bootY + bootH - Math.max(30, bootH * 0.19));
  const mtMidY = Math.round((mtTopY + mtBotY) / 2);

  const fullMtStops: GateStop[] = [
    { gear: 'R', x: colR, y: mtTopY, label: 'R' },
    { gear: '1', x: col12, y: mtTopY, label: '1' },
    { gear: '2', x: col12, y: mtBotY, label: '2' },
    { gear: '3', x: col34, y: mtTopY, label: '3' },
    { gear: 'N', x: col34, y: mtMidY, label: 'N' },
    { gear: '4', x: col34, y: mtBotY, label: '4' },
    { gear: '5', x: col56, y: mtTopY, label: '5' },
    { gear: '6', x: col56, y: mtBotY, label: '6' },
  ];
  const mtStops = fullMtStops.filter((s) => {
    if (isBike && s.gear === 'R') return false;
    if (is4Mt && (s.gear === '5' || s.gear === '6')) return false;
    if (is5Mt && s.gear === '6') return false;
    return true;
  });

  return {
    svgW,
    svgH,
    bezelX,
    bezelY,
    bezelW,
    bezelH,
    plateX,
    plateY,
    plateW,
    plateH,
    knobScale,
    autoTopY,
    autoBotY,
    autoStops,
    autoSpineStops,
    autoTrackD,
    autoTileX,
    autoTileW,
    autoTileH,
    bootX,
    bootY,
    bootW,
    bootH,
    mtTopY,
    mtMidY,
    mtBotY,
    mtCols: [colR, col12, col34, col56],
    mtStops,
  };
}

function getMtStopCoords(gear: GearSelector, geom: ShifterGeometry): { x: number; y: number } {
  const found = geom.mtStops.find((s) => s.gear === gear);
  return found ? { x: found.x, y: found.y } : { x: geom.mtCols[2], y: geom.mtMidY };
}

function predictAdaptiveMtGear(
  rawX: number,
  rawY: number,
  stickX: number,
  stickY: number,
  startPtrX: number,
  startPtrY: number,
  startStickX: number,
  startStickY: number,
  startGear: GearSelector,
  vx: number,
  vy: number,
  is5Mt: boolean,
  geom: ShifterGeometry
): { predictedGear: GearSelector; guidedX: number; guidedY: number } {
  const [colR, col12, col34, col56] = geom.mtCols;
  const { mtTopY, mtMidY, mtBotY } = geom;
  const colStep = Math.max(12, col12 - colR);

  const dx = rawX - startPtrX;
  const dy = rawY - startPtrY;
  const dragDist = Math.hypot(dx, dy);

  const px = Math.max(colR - 14, Math.min(col56 + 14, rawX + Math.max(-16, Math.min(16, vx * 0.036))));
  const py = Math.max(mtTopY - 14, Math.min(mtBotY + 14, rawY + Math.max(-16, Math.min(16, vy * 0.036))));

  let predictedGear: GearSelector = startGear;

  if (dragDist >= 6.5) {
    const seqMap: Partial<Record<GearSelector, GearSelector[]>> = {
      '1': ['2'],
      '2': ['3', '1'],
      '3': ['4', '2'],
      '4': ['5', '3'],
      '5': is5Mt ? ['4'] : ['6', '4'],
      '6': ['5'],
      N: ['1', '2', '3', '4'],
      R: ['1', 'N'],
    };

    let bestScore = Infinity;
    const nearCrossbar = Math.abs(py - mtMidY) <= 10.5 && Math.abs(vy) < 60;

    for (const stop of geom.mtStops) {
      let score = Math.hypot((px - stop.x) * 1.1, py - stop.y);

      if (stop.gear === 'N') {
        if (!nearCrossbar) {
          score += 24;
        } else {
          score -= 8;
        }
      }

      if (stop.gear === startGear && dragDist > 13) {
        score += 14;
      }

      const sx = stop.x - startStickX;
      const sy = stop.y - startStickY;
      const sLen = Math.hypot(sx, sy);
      let cosSim = 0;
      if (sLen > 4 && dragDist > 7) {
        cosSim = (dx * sx + dy * sy) / (dragDist * sLen);
        score -= cosSim * 22;
      }

      if (cosSim > 0.42 && seqMap[startGear]?.includes(stop.gear)) {
        score -= 7;
      }

      if (stop.gear === 'R' && startGear !== 'R' && px > colR + colStep * 0.58) {
        score += 22;
      }

      if (score < bestScore) {
        bestScore = score;
        predictedGear = stop.gear;
      }
    }
  }

  const targetStop = getMtStopCoords(predictedGear, geom);

  // Route guided stick target strictly inside physical H-gate rails while following the finger
  let nearestCol = col34;
  let minColDist = Infinity;
  for (const c of geom.mtCols) {
    const d = Math.abs(stickX - c);
    if (d < minColDist) {
      minColDist = d;
      nearestCol = c;
    }
  }

  const inCrossbar = Math.abs(stickY - mtMidY) <= 9;
  const needColSwitch = Math.abs(stickX - targetStop.x) > 5.5;

  let guidedX = stickX;
  let guidedY = stickY;

  if (inCrossbar) {
    if (needColSwitch) {
      const clampedFingerX = Math.max(colR, Math.min(col56, rawX));
      guidedX = clampedFingerX * 0.7 + targetStop.x * 0.3;
      guidedY = mtMidY;
    } else {
      guidedX = targetStop.x;
      const colMaxY =
        predictedGear === 'R' || (is5Mt && predictedGear === '5') ? mtMidY : mtBotY;
      const clampedY = Math.max(mtTopY, Math.min(colMaxY, rawY));
      guidedY =
        Math.abs(clampedY - targetStop.y) < 12
          ? clampedY * 0.35 + targetStop.y * 0.65
          : clampedY;
    }
  } else {
    if (Math.abs(nearestCol - targetStop.x) > 5.5) {
      // Pull cleanly out of current vertical slot toward neutral crossbar
      guidedX = nearestCol;
      const legLimitY =
        stickY < mtMidY
          ? Math.max(mtTopY, Math.min(mtMidY, rawY))
          : Math.min(mtBotY, Math.max(mtMidY, rawY));
      guidedY =
        Math.abs(rawX - nearestCol) > 10
          ? mtMidY
          : legLimitY * 0.35 + mtMidY * 0.65;
    } else {
      guidedX = targetStop.x;
      const colMaxY =
        nearestCol === colR || (is5Mt && nearestCol === col56) ? mtMidY : mtBotY;
      const clampedY = Math.max(mtTopY, Math.min(colMaxY, rawY));
      guidedY =
        Math.abs(clampedY - targetStop.y) < 12
          ? clampedY * 0.35 + targetStop.y * 0.65
          : clampedY;
    }
  }

  return { predictedGear, guidedX, guidedY };
}

// Continuous path interpolation along zig-zag (Premio/CVT) or linear (DSG/6AT) spine, plus 4AT D—3 branch
function getStickPositionAlongGate(
  floatIdx: number,
  geom: ShifterGeometry,
  branch3 = 0
): { x: number; y: number } {
  const stops = geom.autoSpineStops;
  const clamped = Math.max(0, Math.min(stops.length - 1, floatIdx));
  const i0 = Math.floor(clamped);
  const i1 = Math.min(stops.length - 1, i0 + 1);
  const t = clamped - i0;
  const p0 = stops[i0];
  const p1 = stops[i1];

  let spinePos: { x: number; y: number };
  if (i0 === i1 || Math.abs(p0.x - p1.x) < 0.5) {
    spinePos = {
      x: p0.x + (p1.x - p0.x) * t,
      y: p0.y + (p1.y - p0.y) * t,
    };
  } else if (t < 0.32) {
    const lt = t / 0.32;
    spinePos = { x: p0.x, y: p0.y + (p1.y - p0.y) * 0.42 * lt };
  } else if (t < 0.68) {
    const lt = (t - 0.32) / 0.36;
    spinePos = {
      x: p0.x + (p1.x - p0.x) * lt,
      y: p0.y + (p1.y - p0.y) * (0.42 + 0.16 * lt),
    };
  } else {
    const lt = (t - 0.68) / 0.32;
    spinePos = {
      x: p1.x,
      y: p0.y + (p1.y - p0.y) * (0.58 + 0.42 * lt),
    };
  }

  if (branch3 > 0.001) {
    const stopD = geom.autoStops.find((s) => s.gear === 'D');
    const stop3 = geom.autoStops.find((s) => s.gear === '3');
    if (stopD && stop3) {
      return {
        x: spinePos.x + (stop3.x - stopD.x) * Math.max(0, Math.min(1, branch3)),
        y: spinePos.y,
      };
    }
  }

  return spinePos;
}

const PREMIO_SPINE_GEARS: GearSelector[] = ['P', 'R', 'N', 'D', '2', 'L'];

function get4AtGateTarget(gear: GearSelector): { spineIdx: number; branch3: number } {
  if (gear === '3') return { spineIdx: 3, branch3: 1 };
  const idx = PREMIO_SPINE_GEARS.indexOf(gear);
  return { spineIdx: idx >= 0 ? idx : 0, branch3: 0 };
}

function get4AtGearFromGate(spineIdx: number, branch3: number): GearSelector {
  const sIdx = Math.max(0, Math.min(PREMIO_SPINE_GEARS.length - 1, Math.round(spineIdx)));
  if (sIdx === 3 && branch3 >= 0.5) return '3';
  return PREMIO_SPINE_GEARS[sIdx];
}

function clientToSvgPoint(
  container: HTMLDivElement,
  clientX: number,
  clientY: number,
  svgW: number,
  svgH: number
): { x: number; y: number } {
  const rect = container.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return { x: svgW / 2, y: svgH / 2 };

  const scale = Math.min(rect.width / svgW, rect.height / svgH);
  const renderedW = svgW * scale;
  const renderedH = svgH * scale;
  const leftOffset = rect.left + (rect.width - renderedW) / 2;
  const topOffset = rect.top + (rect.height - renderedH) / 2;
  return {
    x: ((clientX - leftOffset) / renderedW) * svgW,
    y: ((clientY - topOffset) / renderedH) * svgH,
  };
}

function svgYToFloatIdx(svgY: number, geom: ShifterGeometry, spineLength: number): number {
  const norm = (svgY - geom.autoTopY) / Math.max(1, geom.autoBotY - geom.autoTopY);
  return Math.max(0, Math.min(spineLength - 1, norm * (spineLength - 1)));
}

export const PremioGatedShifter: React.FC<PremioGatedShifterProps> = ({
  state,
  engineVariant = '1ZZ-FE',
  manualControlMode = 'H_GATE',
  onSelectGear,
  onPaddleShift,
  compact = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const spec = getEngineSpec(engineVariant);
  const is4Mt = state.transmissionType === '4MT';
  const is5Mt = state.transmissionType === '5MT';
  const is12At = state.transmissionType === '12AT';
  const is16At = state.transmissionType === '16AT';
  const is16Mt = state.transmissionType === '16MT';
  const isSemiAuto = is12At || is16At;
  const isBike = spec.vehicleKind === 'BIKE';
  const isManual = state.transmissionType === '6MT' || is5Mt || is4Mt || is16Mt;
  const isLinearAuto = state.transmissionType === 'DSG6' || state.transmissionType === '6AT' || isSemiAuto;
  const isCvt = state.transmissionType === 'CVT';
  const isPaddleView = (manualControlMode === 'PADDLES' && !isCvt) || isBike || is16Mt;

  const [boxSize, setBoxSize] = useState<{ w: number; h: number }>(() => ({
    w: compact ? 150 : 230,
    h: compact ? 144 : 255,
  }));

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const syncSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 20 && rect.height > 20) {
        const w = Math.round(rect.width);
        const h = Math.round(rect.height);
        setBoxSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }
    };
    syncSize();
    if (typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(syncSize);
    obs.observe(el);
    return () => obs.disconnect();
  }, [isPaddleView, compact]);

  const geom = buildShifterGeometry(
    boxSize.w,
    boxSize.h,
    compact,
    is4Mt,
    is5Mt,
    isBike,
    isCvt,
    isLinearAuto,
    isSemiAuto
  );
  const geomRef = useRef<ShifterGeometry>(geom);
  geomRef.current = geom;

  const gearOrder = is4Mt
    ? MT4_GEAR_ORDER
    : is5Mt
    ? (isBike ? (['N', '1', '2', '3', '4', '5'] as GearSelector[]) : MT5_GEAR_ORDER)
    : is16Mt
    ? MT16_GEAR_ORDER
    : isManual
    ? (isBike ? (['N', '1', '2', '3', '4', '5', '6'] as GearSelector[]) : MT_GEAR_ORDER)
    : isSemiAuto
    ? AT12_GEAR_ORDER
    : state.transmissionType === 'DSG6'
    ? DSG_GEAR_ORDER
    : state.transmissionType === '6AT'
    ? AT6_GEAR_ORDER
    : isCvt
    ? CVT_GEAR_ORDER
    : GEAR_ORDER;

  const is4At = !isManual && !isCvt && !isLinearAuto;
  const initialSpineIdx = is4At
    ? get4AtGateTarget(state.gearSelector).spineIdx
    : Math.max(0, gearOrder.indexOf(state.gearSelector));
  const initialBranch3 = is4At ? get4AtGateTarget(state.gearSelector).branch3 : 0;

  const targetIdx = Math.max(0, gearOrder.indexOf(state.gearSelector));
  const [visualPos, setVisualPos] = useState<number>(initialSpineIdx);
  const [visualBranch3, setVisualBranch3] = useState<number>(initialBranch3);
  const [mtStickPos, setMtStickPos] = useState<{ x: number; y: number }>(() =>
    getMtStopCoords(state.gearSelector, geom)
  );
  const [mtStickVel, setMtStickVel] = useState<{ vx: number; vy: number }>({ vx: 0, vy: 0 });
  const [predictedGear, setPredictedGear] = useState<GearSelector | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const isDraggingRef = useRef(false);
  const isManualRef = useRef(isManual);
  const is4AtRef = useRef(is4At);
  const is5MtRef = useRef(is5Mt);
  const gearOrderRef = useRef(gearOrder);
  const targetIdxRef = useRef(targetIdx);
  const visualPosRef = useRef(initialSpineIdx);
  const visualBranch3Ref = useRef(initialBranch3);
  const mtStickPosRef = useRef(mtStickPos);
  const mtStickVelRef = useRef({ vx: 0, vy: 0 });
  const mtDragTargetRef = useRef(mtStickPos);
  const autoDragTargetRef = useRef(initialSpineIdx);
  const autoDragBranch3Ref = useRef(initialBranch3);
  const wheelAccumRef = useRef(0);
  const onSelectGearRef = useRef(onSelectGear);
  const stateRef = useRef(state);
  const canShiftFromPark = state.brake > 0.1 || state.brakeHold;
  const canShiftFromParkRef = useRef(canShiftFromPark);

  const dragRef = useRef({
    pointerId: -1,
    startClientX: 0,
    startClientY: 0,
    startPtrSvgX: 0,
    startPtrSvgY: 0,
    startStickSvgX: 0,
    startStickSvgY: 0,
    startGear: state.gearSelector,
    directTapGear: null as GearSelector | null,
    hasDragged: false,
    grabbedKnob: false,
    grabOffsetSvgX: 0,
    grabOffsetSvgY: 0,
    lastPtrSvgX: 0,
    lastPtrSvgY: 0,
    lastPtrTime: 0,
    ptrVelX: 0,
    ptrVelY: 0,
    predictedGear: state.gearSelector,
    lastTriggeredIdx: 0,
    lastTriggeredMtGear: state.gearSelector,
    lastTriggered4AtGear: state.gearSelector,
    lockNotified: false,
  });

  isManualRef.current = isManual;
  is4AtRef.current = is4At;
  is5MtRef.current = is5Mt;
  gearOrderRef.current = gearOrder;
  targetIdxRef.current = targetIdx;
  onSelectGearRef.current = onSelectGear;
  stateRef.current = state;
  canShiftFromParkRef.current = canShiftFromPark;

  const startAnimRef = useRef<(() => void) | null>(null);

  // On-demand physical stick progression: follows finger smoothly during drag & sleeps cleanly once settled
  useEffect(() => {
    let rafId = 0;
    let lastT = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
      lastT = now;
      let needsNextFrame = isDraggingRef.current;

      if (isManualRef.current) {
        const g = geomRef.current;
        const cur = mtStickPosRef.current;
        let goalX = cur.x;
        let goalY = cur.y;
        let rate = 28;

        if (isDraggingRef.current && dragRef.current.hasDragged) {
          goalX = mtDragTargetRef.current.x;
          goalY = mtDragTargetRef.current.y;
          rate = 38;
        } else {
          // Route cleanly along H-gate slots: exit leg to neutral crossbar -> slide across -> enter pocket
          const targetCoords = getMtStopCoords(stateRef.current.gearSelector, g);
          const colDiff = Math.abs(cur.x - targetCoords.x);
          const midDiff = Math.abs(cur.y - g.mtMidY);
          if (colDiff > 1.8 && midDiff > 1.8) {
            goalX = cur.x;
            goalY = g.mtMidY;
            rate = 36;
            needsNextFrame = true;
          } else if (colDiff > 1.8) {
            goalX = targetCoords.x;
            goalY = g.mtMidY;
            rate = 30;
            needsNextFrame = true;
          } else {
            goalX = targetCoords.x;
            goalY = targetCoords.y;
            rate = 28;
          }
        }

        const dx = goalX - cur.x;
        const dy = goalY - cur.y;
        if (Math.hypot(dx, dy) > 0.12) {
          needsNextFrame = true;
          const factor = 1 - Math.exp(-rate * dt);
          const next = {
            x: cur.x + dx * factor,
            y: cur.y + dy * factor,
          };
          const vx = (next.x - cur.x) / dt;
          const vy = (next.y - cur.y) / dt;
          mtStickPosRef.current = next;
          mtStickVelRef.current = { vx, vy };
          setMtStickPos(next);
          setMtStickVel({ vx, vy });
        } else {
          if (cur.x !== goalX || cur.y !== goalY) {
            const next = { x: goalX, y: goalY };
            mtStickPosRef.current = next;
            setMtStickPos(next);
          }
          if (Math.hypot(mtStickVelRef.current.vx, mtStickVelRef.current.vy) > 0.5) {
            mtStickVelRef.current = { vx: 0, vy: 0 };
            setMtStickVel({ vx: 0, vy: 0 });
          }
        }
      } else if (is4AtRef.current) {
        let goalSpine: number;
        let goalBranch: number;
        if (isDraggingRef.current && dragRef.current.hasDragged) {
          goalSpine = autoDragTargetRef.current;
          goalBranch = autoDragBranch3Ref.current;
        } else {
          const gateTarget = get4AtGateTarget(stateRef.current.gearSelector);
          // When routing automatically between spine and '3', keep inside D—3 slot cleanly
          if (Math.abs(visualPosRef.current - gateTarget.spineIdx) > 0.04 && visualBranch3Ref.current > 0.02) {
            goalSpine = 3;
            goalBranch = 0;
            needsNextFrame = true;
          } else if (gateTarget.branch3 > 0.5 && Math.abs(visualPosRef.current - 3) > 0.04) {
            goalSpine = 3;
            goalBranch = 0;
            needsNextFrame = true;
          } else {
            goalSpine = gateTarget.spineIdx;
            goalBranch = gateTarget.branch3;
          }
        }

        const rate = isDraggingRef.current ? 38 : 24;
        const factor = 1 - Math.exp(-rate * dt);
        const diffS = goalSpine - visualPosRef.current;
        const diffB = goalBranch - visualBranch3Ref.current;

        if (Math.abs(diffS) > 0.002) {
          needsNextFrame = true;
          const nextS = visualPosRef.current + diffS * factor;
          visualPosRef.current = nextS;
          setVisualPos(nextS);
        } else if (visualPosRef.current !== goalSpine) {
          visualPosRef.current = goalSpine;
          setVisualPos(goalSpine);
        }

        if (Math.abs(diffB) > 0.002) {
          needsNextFrame = true;
          const nextB = visualBranch3Ref.current + diffB * factor;
          visualBranch3Ref.current = nextB;
          setVisualBranch3(nextB);
        } else if (visualBranch3Ref.current !== goalBranch) {
          visualBranch3Ref.current = goalBranch;
          setVisualBranch3(goalBranch);
        }
      } else {
        const goalIdx =
          isDraggingRef.current && dragRef.current.hasDragged
            ? autoDragTargetRef.current
            : targetIdxRef.current;
        const diff = goalIdx - visualPosRef.current;
        const rate = isDraggingRef.current ? 36 : 20;
        if (Math.abs(diff) > 0.002) {
          needsNextFrame = true;
          const next = visualPosRef.current + diff * (1 - Math.exp(-rate * dt));
          visualPosRef.current = next;
          setVisualPos(next);
        } else if (visualPosRef.current !== goalIdx) {
          visualPosRef.current = goalIdx;
          setVisualPos(goalIdx);
        }
        if (visualBranch3Ref.current !== 0) {
          visualBranch3Ref.current = 0;
          setVisualBranch3(0);
        }
      }

      if (needsNextFrame) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const startAnim = () => {
      if (!rafId) {
        lastT = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
    startAnimRef.current = startAnim;
    startAnim();

    return () => {
      startAnimRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    startAnimRef.current?.();
  }, [state.gearSelector, state.transmissionType, engineVariant, manualControlMode, boxSize]);

  // Prevent browser scroll hijacking on touch & handle non-passive wheel scroll
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const delta = e.deltaMode === 1 ? e.deltaY * 28 : e.deltaY;
      wheelAccumRef.current += delta;

      const threshold = 24;
      if (Math.abs(wheelAccumRef.current) >= threshold) {
        const step = wheelAccumRef.current > 0 ? 1 : -1;
        wheelAccumRef.current = 0;
        const order = gearOrderRef.current;
        const curIdx = order.indexOf(stateRef.current.gearSelector);
        const nextIdx = Math.max(0, Math.min(order.length - 1, curIdx + step));
        if (nextIdx !== curIdx) {
          onSelectGearRef.current(order[nextIdx]);
        }
      }
    };

    const preventTouchScroll = (e: TouchEvent) => {
      e.preventDefault();
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    el.addEventListener('touchmove', preventTouchScroll, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
      el.removeEventListener('touchmove', preventTouchScroll);
    };
  }, []);

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el) return;
    const g = geomRef.current;
    const pt = clientToSvgPoint(el, clientX, clientY, g.svgW, g.svgH);
    const d = dragRef.current;

    const clientDist = Math.hypot(clientX - d.startClientX, clientY - d.startClientY);
    if (clientDist > 6) {
      d.hasDragged = true;
    }
    if (!d.hasDragged) return;

    const now = performance.now();
    const dtMove = Math.max(0.004, (now - d.lastPtrTime) / 1000);
    const instVx = (pt.x - d.lastPtrSvgX) / dtMove;
    const instVy = (pt.y - d.lastPtrSvgY) / dtMove;
    d.ptrVelX = d.ptrVelX * 0.55 + Math.max(-600, Math.min(600, instVx)) * 0.45;
    d.ptrVelY = d.ptrVelY * 0.55 + Math.max(-600, Math.min(600, instVy)) * 0.45;
    d.lastPtrSvgX = pt.x;
    d.lastPtrSvgY = pt.y;
    d.lastPtrTime = now;

    if (isManualRef.current) {
      d.grabOffsetSvgX *= 0.92;
      d.grabOffsetSvgY *= 0.92;
      const svgX = pt.x - d.grabOffsetSvgX;
      const svgY = pt.y - d.grabOffsetSvgY;

      const adaptive = predictAdaptiveMtGear(
        svgX,
        svgY,
        mtStickPosRef.current.x,
        mtStickPosRef.current.y,
        d.startPtrSvgX,
        d.startPtrSvgY,
        d.startStickSvgX,
        d.startStickSvgY,
        d.startGear,
        d.ptrVelX,
        d.ptrVelY,
        is5MtRef.current,
        g
      );

      mtDragTargetRef.current = { x: adaptive.guidedX, y: adaptive.guidedY };
      d.predictedGear = adaptive.predictedGear;
      setPredictedGear(adaptive.predictedGear);

      const predCoords = getMtStopCoords(adaptive.predictedGear, g);
      const enteredPocket =
        adaptive.predictedGear === 'N'
          ? Math.abs(mtStickPosRef.current.y - g.mtMidY) < 9
          : Math.abs(mtStickPosRef.current.x - predCoords.x) < 8 &&
            Math.abs(mtStickPosRef.current.y - predCoords.y) < 12;

      if (enteredPocket && adaptive.predictedGear !== d.lastTriggeredMtGear) {
        d.lastTriggeredMtGear = adaptive.predictedGear;
        onSelectGearRef.current(adaptive.predictedGear);
      }
      return;
    }

    if (is4AtRef.current) {
      const stopD = g.autoStops.find((s) => s.gear === 'D')!;
      const stop3 = g.autoStops.find((s) => s.gear === '3')!;
      const rowH = Math.max(12, (g.autoBotY - g.autoTopY) / 5);
      const dxFromStart = pt.x - d.startPtrSvgX;
      const dyFromStart = pt.y - d.startPtrSvgY;

      const svgY = d.grabbedKnob ? pt.y - d.grabOffsetSvgY : d.startStickSvgY + dyFromStart;
      const effX = d.grabbedKnob ? pt.x - d.grabOffsetSvgX : d.startStickSvgX + dxFromStart;
      let rawSpine = svgYToFloatIdx(svgY, g, PREMIO_SPINE_GEARS.length);

      if (
        stateRef.current.gearSelector === 'P' &&
        !canShiftFromParkRef.current &&
        rawSpine > 0.08
      ) {
        rawSpine = Math.min(0.16, rawSpine * 0.22);
        autoDragTargetRef.current = rawSpine;
        autoDragBranch3Ref.current = 0;
        if (!d.lockNotified && rawSpine > 0.06) {
          d.lockNotified = true;
          onSelectGearRef.current('R');
        }
        return;
      }

      const spanX3 = Math.max(8, stop3.x - stopD.x);
      const rawBranch = Math.max(0, Math.min(1, (effX - stopD.x) / spanX3));
      const inRow3Band = Math.abs(rawSpine - 3) <= 0.62;
      const horizontalSwipeInD3 =
        (d.startGear === 'D' || d.startGear === '3' || visualBranch3Ref.current > 0.15) &&
        Math.abs(dxFromStart) > Math.abs(dyFromStart) * 0.85 &&
        Math.abs(rawSpine - 3) <= 1.15;

      let nextSpine = rawSpine;
      let nextBranch = 0;

      if (inRow3Band || horizontalSwipeInD3) {
        if (rawBranch > 0.08 || d.startGear === '3') {
          nextBranch = rawBranch;
          // Lock spine at Row 3 while sliding horizontally along D—3
          if (nextBranch > 0.12) {
            nextSpine = 3;
          }
        }
      }

      // If pulling vertically away from D—3 row out left past midpoint, exit horizontal branch onto spine
      if (Math.abs(rawSpine - 3) > 0.68 && !horizontalSwipeInD3 && rawBranch < 0.55) {
        nextBranch = 0;
      }

      autoDragTargetRef.current = nextSpine;
      autoDragBranch3Ref.current = nextBranch;

      const snappedGear = get4AtGearFromGate(nextSpine, nextBranch);
      if (snappedGear !== d.lastTriggered4AtGear) {
        d.lastTriggered4AtGear = snappedGear;
        onSelectGearRef.current(snappedGear);
      }
      return;
    }

    const order = gearOrderRef.current;
    const svgY = pt.y - d.grabOffsetSvgY;
    let rawFloatIdx = svgYToFloatIdx(svgY, g, order.length);

    if (
      stateRef.current.gearSelector === 'P' &&
      !canShiftFromParkRef.current &&
      rawFloatIdx > 0.08
    ) {
      rawFloatIdx = Math.min(0.16, rawFloatIdx * 0.22);
      if (!d.lockNotified && rawFloatIdx > 0.06) {
        d.lockNotified = true;
        onSelectGearRef.current('R');
      }
      autoDragTargetRef.current = rawFloatIdx;
      return;
    }

    autoDragTargetRef.current = rawFloatIdx;

    const snappedIdx = Math.round(rawFloatIdx);
    if (snappedIdx !== d.lastTriggeredIdx) {
      d.lastTriggeredIdx = snappedIdx;
      onSelectGearRef.current(order[snappedIdx]);
    }
  };

  const finishPointerDrag = (clientX: number, clientY: number, pointerId?: number) => {
    if (!isDraggingRef.current) return;
    if (pointerId !== undefined && dragRef.current.pointerId !== pointerId) return;
    const d = dragRef.current;

    if (isManualRef.current) {
      if (!d.hasDragged) {
        if (d.directTapGear && d.directTapGear !== stateRef.current.gearSelector) {
          onSelectGearRef.current(d.directTapGear);
        }
      } else {
        const finalGear = d.predictedGear;
        if (finalGear && finalGear !== stateRef.current.gearSelector) {
          onSelectGearRef.current(finalGear);
        }
      }
      setPredictedGear(null);
    } else if (is4AtRef.current) {
      if (!d.hasDragged) {
        const el = containerRef.current;
        if (el) {
          const g = geomRef.current;
          const pt = clientToSvgPoint(el, clientX, clientY, g.svgW, g.svgH);
          let tappedGear: GearSelector | null = null;
          const tilePad = 3;
          for (const stop of g.autoStops) {
            const tx = stop.tileX ?? g.autoTileX;
            const tw = stop.tileW ?? g.autoTileW;
            const halfH = g.autoTileH / 2;
            if (
              pt.x >= tx - tilePad &&
              pt.x <= tx + tw + tilePad &&
              pt.y >= stop.y - halfH - tilePad &&
              pt.y <= stop.y + halfH + tilePad
            ) {
              tappedGear = stop.gear;
              break;
            }
          }
          if (!tappedGear) {
            const stopD = g.autoStops.find((s) => s.gear === 'D')!;
            const stop3 = g.autoStops.find((s) => s.gear === '3')!;
            const rowH = Math.max(12, (g.autoBotY - g.autoTopY) / 5);
            if (Math.abs(pt.y - stopD.y) <= rowH * 0.55) {
              tappedGear = pt.x >= (stopD.x + stop3.x) / 2 ? '3' : 'D';
            } else {
              let minDy = Infinity;
              for (const s of g.autoSpineStops) {
                const dy = Math.abs(pt.y - s.y);
                if (dy < minDy) {
                  minDy = dy;
                  tappedGear = s.gear;
                }
              }
            }
          }
          if (tappedGear) {
            if (stateRef.current.gearSelector === 'P' && !canShiftFromParkRef.current && tappedGear !== 'P') {
              onSelectGearRef.current('R');
            } else if (tappedGear !== stateRef.current.gearSelector) {
              onSelectGearRef.current(tappedGear);
            }
          }
        }
      } else {
        const finalGear = get4AtGearFromGate(autoDragTargetRef.current, autoDragBranch3Ref.current);
        if (
          !(stateRef.current.gearSelector === 'P' && !canShiftFromParkRef.current && finalGear !== 'P') &&
          finalGear !== stateRef.current.gearSelector
        ) {
          onSelectGearRef.current(finalGear);
        }
      }
    } else {
      const order = gearOrderRef.current;
      if (!d.hasDragged) {
        const el = containerRef.current;
        if (el) {
          const g = geomRef.current;
          const pt = clientToSvgPoint(el, clientX, clientY, g.svgW, g.svgH);
          const targetFloat = svgYToFloatIdx(pt.y, g, order.length);
          if (stateRef.current.gearSelector === 'P' && !canShiftFromParkRef.current && targetFloat > 0.08) {
            onSelectGearRef.current('R');
          } else {
            const tappedIdx = Math.max(0, Math.min(order.length - 1, Math.round(targetFloat)));
            if (order[tappedIdx] !== stateRef.current.gearSelector) {
              onSelectGearRef.current(order[tappedIdx]);
            }
          }
        }
      } else {
        const finalIdx = Math.max(
          0,
          Math.min(order.length - 1, Math.round(autoDragTargetRef.current))
        );
        if (
          !(stateRef.current.gearSelector === 'P' && !canShiftFromParkRef.current && finalIdx > 0) &&
          order[finalIdx] !== stateRef.current.gearSelector
        ) {
          onSelectGearRef.current(order[finalIdx]);
        }
      }
    }
    isDraggingRef.current = false;
    setIsDragging(false);
    dragRef.current.pointerId = -1;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current.pointerId !== -1 && dragRef.current.pointerId !== e.pointerId) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const el = containerRef.current;
    if (!el) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }

    const g = geomRef.current;
    const pt = clientToSvgPoint(el, e.clientX, e.clientY, g.svgW, g.svgH);
    const now = performance.now();

    if (isManual) {
      let directGear: GearSelector | null = null;
      let bestDist = compact ? 30 : 28;
      for (const stop of g.mtStops) {
        const badgeY =
          stop.y === g.mtTopY
            ? stop.y - 21
            : stop.y === g.mtBotY
            ? stop.y + 21
            : stop.y;
        const dStop = Math.hypot(pt.x - stop.x, pt.y - stop.y);
        const dBadge = Math.hypot(pt.x - stop.x, pt.y - badgeY);
        const d = Math.min(dStop, dBadge);
        if (d < bestDist) {
          bestDist = d;
          directGear = stop.gear;
        }
      }
      const dxStick = pt.x - mtStickPosRef.current.x;
      const dyStick = pt.y - mtStickPosRef.current.y;
      const grabbedKnob =
        Math.abs(dxStick) < 26 * g.knobScale &&
        dyStick >= -52 * g.knobScale &&
        dyStick <= 18;

      isDraggingRef.current = true;
      setIsDragging(true);
      startAnimRef.current?.();
      mtDragTargetRef.current = { ...mtStickPosRef.current };
      dragRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPtrSvgX: pt.x,
        startPtrSvgY: pt.y,
        startStickSvgX: mtStickPosRef.current.x,
        startStickSvgY: mtStickPosRef.current.y,
        startGear: state.gearSelector,
        directTapGear: directGear,
        hasDragged: false,
        grabbedKnob,
        grabOffsetSvgX: grabbedKnob ? dxStick : 0,
        grabOffsetSvgY: grabbedKnob ? dyStick : 0,
        lastPtrSvgX: pt.x,
        lastPtrSvgY: pt.y,
        lastPtrTime: now,
        ptrVelX: 0,
        ptrVelY: 0,
        predictedGear: state.gearSelector,
        lastTriggeredIdx: targetIdx,
        lastTriggeredMtGear: state.gearSelector,
        lastTriggered4AtGear: state.gearSelector,
        lockNotified: false,
      };
      return;
    }

    const curIdx = Math.max(0, gearOrder.indexOf(state.gearSelector));
    const stickCoord = getStickPositionAlongGate(
      visualPosRef.current,
      g,
      is4At ? visualBranch3Ref.current : 0
    );
    const dxStick = pt.x - stickCoord.x;
    const dyStick = pt.y - stickCoord.y;
    const grabbedKnob =
      Math.abs(dxStick) < 26 * g.knobScale &&
      dyStick >= -52 * g.knobScale &&
      dyStick <= 18;

    isDraggingRef.current = true;
    setIsDragging(true);
    startAnimRef.current?.();
    autoDragTargetRef.current = visualPosRef.current;
    autoDragBranch3Ref.current = is4At ? visualBranch3Ref.current : 0;
    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPtrSvgX: pt.x,
      startPtrSvgY: pt.y,
      startStickSvgX: stickCoord.x,
      startStickSvgY: stickCoord.y,
      startGear: state.gearSelector,
      directTapGear: null,
      hasDragged: false,
      grabbedKnob,
      grabOffsetSvgX: grabbedKnob ? dxStick : 0,
      grabOffsetSvgY: grabbedKnob ? dyStick : 0,
      lastPtrSvgX: pt.x,
      lastPtrSvgY: pt.y,
      lastPtrTime: now,
      ptrVelX: 0,
      ptrVelY: 0,
      predictedGear: state.gearSelector,
      lastTriggeredIdx: curIdx,
      lastTriggeredMtGear: state.gearSelector,
      lastTriggered4AtGear: state.gearSelector,
      lockNotified: false,
    };
  };

  const stickPos = isManual
    ? mtStickPos
    : getStickPositionAlongGate(visualPos, geom, is4At ? visualBranch3 : 0);
  const currentGear = state.gearSelector;
  const isPowered =
    state.ignition === 'ON' || state.ignition === 'START' || state.ignition === 'ACC';
  const dashLightsOn =
    state.headlightMode === 'PARK' ||
    state.headlightMode === 'LOW' ||
    (state.headlightMode === 'AUTO' &&
      (state.ignition === 'ON' || state.ignition === 'START'));

  const vibLugAmp = isManual ? (state.manualLugLevel || 0) * 2.1 : 0;
  const vibOscAmp = isManual ? Math.min(1.6, Math.abs(state.drivelineOscRpm || 0) / 260) : 0;
  const vibNow = vibLugAmp > 0.04 || vibOscAmp > 0.04 ? performance.now() : 0;
  const vibX =
    vibNow > 0
      ? Math.sin(vibNow * 0.068) * (vibLugAmp * 0.95 + vibOscAmp * 0.55)
      : 0;
  const vibY =
    state.shiftShock * 1.6 +
    (vibNow > 0
      ? Math.cos(vibNow * 0.094) * (vibLugAmp * 1.25 + vibOscAmp * 0.9)
      : 0);

  const woodId = `premioWood-${uid}`;
  const carbonId = `supraCarbon-${uid}`;
  const silverId = `premioSilver-${uid}`;
  const gunmetalId = `supraGunmetal-${uid}`;
  const chromeBezelId = `premioChromeBezel-${uid}`;
  const chromeShaftId = `premioChromeShaft-${uid}`;
  const leatherId = `premioLeather-${uid}`;
  const customKnobId = `customKnob-${uid}`;
  const shadowId = `knobShadow-${uid}`;

  const mtPlateBadge =
    engineVariant === '2NZ-FE'
      ? 'COROLLA XLi 5MT'
      : engineVariant === 'B16B-VTEC'
      ? 'TYPE R 5MT'
      : engineVariant === '13B-ROTARY'
      ? 'FD3S RX-7 5MT'
      : engineVariant === 'F20C-VTEC'
      ? 'S2000 AP1 6MT'
      : engineVariant === 'COYOTE-V8'
      ? 'MUSTANG MT-82'
      : engineVariant === 'S54-I6'
      ? 'BMW ///M 6MT'
      : engineVariant === 'EJ257-BOXER'
      ? 'STI TY856 6MT'
      : engineVariant === 'CUMMINS-ISX'
      ? 'EATON FULLER 16MT'
      : engineVariant === 'CD70-SINGLE'
      ? 'HONDA CD70 4-SPD'
      : engineVariant === 'HARLEY-VTWIN'
      ? 'HARLEY 6-CRUISE'
      : engineVariant === 'HAYABUSA-1340'
      ? 'HAYABUSA 6-SPD'
      : engineVariant === 'R1-CROSSPLANE'
      ? 'YAMAHA R1 6-SPD'
      : engineVariant === 'NINJA-ZX10R'
      ? 'KAWASAKI ZX10R'
      : engineVariant === 'DUCATI-V4'
      ? 'DUCATI DQS 6-SPD'
      : 'SUPRA V160 6MT';

  const linearBadge =
    engineVariant === 'VR38-V6TT'
      ? 'GT-R GR6 · 6-DCT'
      : engineVariant === '1LR-V10'
      ? 'LFA · 6-ASG'
      : engineVariant === 'F140-V12'
      ? 'FERRARI · F1 DCT'
      : engineVariant === 'M156-V8'
      ? 'AMG E-SELECT'
      : engineVariant === 'POWERSTROKE-V8'
      ? 'TORQSHIFT · 6AT'
      : engineVariant === 'ACTROS-OM471'
      ? 'POWERSHIFT 3 · AT'
      : engineVariant === 'VOLVO-D16'
      ? 'VOLVO I-SHIFT · AT'
      : engineVariant === 'SCANIA-V8'
      ? 'OPTICRUISE · V8'
      : engineVariant === 'MAN-TGX-D26'
      ? 'MAN TIPMATIC · AT'
      : 'VW DSG · 6-SPEED';

  const linearKnobTag =
    engineVariant === 'VR38-V6TT'
      ? 'GT-R'
      : engineVariant === '1LR-V10'
      ? 'LFA'
      : engineVariant === 'F140-V12'
      ? '812'
      : engineVariant === 'M156-V8'
      ? 'AMG'
      : engineVariant === 'POWERSTROKE-V8'
      ? 'F-250'
      : engineVariant === 'ACTROS-OM471'
      ? 'ACTROS'
      : engineVariant === 'VOLVO-D16'
      ? 'FH16'
      : engineVariant === 'SCANIA-V8'
      ? 'SCANIA'
      : engineVariant === 'MAN-TGX-D26'
      ? 'TGX'
      : 'DSG';

  if (isPaddleView) {
    const maxFwd = is4Mt
      ? 4
      : is5Mt
      ? 5
      : is12At
      ? 12
      : is16At || is16Mt
      ? 16
      : isManual || isLinearAuto
      ? 6
      : 4;
    const isAutoPaddle = !isManual && !is16Mt;
    const autoPills: GearSelector[] = isSemiAuto
      ? ['P', 'R', 'N', 'D', 'M']
      : isLinearAuto
      ? ['P', 'R', 'N', 'D', 'S']
      : ['P', 'R', 'N', 'D'];
    const gearDisplay = is16Mt
      ? state.gearSelector === 'R'
        ? 'R'
        : state.gearSelector === 'N' || state.gearSelector === 'P'
        ? 'N'
        : `G${Math.max(1, state.actualGear || state.manualLockGear || 1)}`
      : isManual
      ? state.gearSelector
      : state.manualLockGear !== null &&
        (state.gearSelector === 'D' || state.gearSelector === 'S' || state.gearSelector === 'M')
      ? `M${state.manualLockGear}`
      : state.actualGear > 0
      ? `${state.gearSelector}${state.actualGear}`
      : state.gearSelector;
    const nearRedline = state.isRunning && state.rpm >= spec.redlineRpm * 0.9;
    const isRev = !isBike && state.gearSelector === 'R';
    const isNeutralOrPark = state.gearSelector === 'P' || state.gearSelector === 'N';

    return (
      <div
        className={`relative w-full h-full flex-1 min-h-0 select-none overflow-hidden rounded-xl sm:rounded-2xl border ${
          isManual || isLinearAuto ? 'border-slate-500/35 tex-console-panel' : 'border-[#7c351e]/45 tex-console-panel'
        } shadow-[inset_0_2px_10px_rgba(255,190,150,0.06),0_12px_28px_rgba(0,0,0,0.6)] flex flex-col justify-between p-1 sm:p-2 gap-1`}
        aria-label={isBike ? 'Motorcycle Sequential Gear Shifter' : is16Mt ? '16-Speed Range/Splitter Shifter' : 'Paddle & Sequential Shifter'}
      >
        {isAutoPaddle ? (
          <div className={`grid ${isLinearAuto ? 'grid-cols-5' : 'grid-cols-4'} gap-0.5 shrink-0`}>
            {autoPills.map((g) => {
              const active = state.gearSelector === g && (g !== 'D' || state.manualLockGear === null);
              const isManualD =
                (g === 'D' || g === 'M') &&
                (state.gearSelector === 'D' || state.gearSelector === 'M') &&
                state.manualLockGear !== null &&
                g === state.gearSelector;
              return (
                <button
                  key={g}
                  type="button"
                  {...instantPointerButton(() => onSelectGear(g))}
                  className={`min-h-[22px] sm:min-h-[28px] rounded text-[9.5px] sm:text-xs font-bold font-mono-tabular border transition-colors cursor-pointer touch-none ${
                    active
                      ? g === 'R'
                        ? 'bg-orange-500/25 border-orange-400/70 text-orange-200'
                        : g === 'P' || g === 'N'
                        ? 'bg-slate-200/20 border-white/35 text-white'
                        : g === 'M'
                        ? 'bg-sky-500/25 border-sky-400/70 text-sky-200'
                        : 'bg-emerald-500/25 border-emerald-400/70 text-emerald-200'
                      : isManualD
                      ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                      : 'tex-abs-switch border-white/[0.08] text-slate-400 hover:text-white'
                  }`}
                >
                  {g}
                </button>
              );
            })}
          </div>
        ) : (
          <div className={`grid ${isBike ? 'grid-cols-1' : 'grid-cols-2'} gap-1 shrink-0`}>
            {(isBike ? (['N'] as const) : (['R', 'N'] as const)).map((g) => {
              const active = state.gearSelector === g;
              return (
                <button
                  key={g}
                  type="button"
                  {...instantPointerButton(() => onSelectGear(g))}
                  className={`min-h-[22px] sm:min-h-[28px] rounded text-[10px] sm:text-xs font-bold font-mono-tabular border transition-colors cursor-pointer touch-none ${
                    active
                      ? g === 'R'
                        ? 'bg-orange-500/25 border-orange-400/70 text-orange-200'
                        : 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                      : 'tex-abs-switch border-white/[0.08] text-slate-400 hover:text-white'
                  }`}
                >
                  {g === 'R' ? 'R' : isBike ? 'N (Neutral)' : 'N'}
                </button>
              );
            })}
          </div>
        )}

        <div
          className={`flex-1 min-h-0 rounded-lg sm:rounded-xl border flex flex-col items-center justify-center px-1 transition-colors ${
            nearRedline
              ? 'bg-red-950/55 border-red-500/60'
              : isRev
              ? 'bg-orange-950/35 border-orange-400/40'
              : isNeutralOrPark
              ? 'bg-black/45 border-white/[0.08]'
              : 'bg-slate-950/80 border-sky-400/30'
          }`}
        >
          <div
            className={`font-display font-extrabold leading-none tracking-tight ${
              compact ? 'text-xl sm:text-2xl' : 'text-3xl sm:text-4xl'
            } ${
              nearRedline
                ? 'text-red-400'
                : isRev
                ? 'text-orange-300'
                : isNeutralOrPark
                ? 'text-slate-200'
                : 'text-emerald-300'
            }`}
          >
            {gearDisplay}
          </div>
          {!compact && (
            <div className="mt-1.5 flex flex-wrap justify-center items-center gap-0.5 sm:gap-1 max-w-full">
              {Array.from({ length: maxFwd }, (_, idx) => {
                const gNum = idx + 1;
                const active = state.actualGear === gNum;
                return (
                  <span
                    key={gNum}
                    className={`${
                      maxFwd > 8 ? 'w-3.5 h-3.5 text-[7.5px]' : 'w-4 h-4 text-[9px]'
                    } rounded font-mono-tabular font-bold flex items-center justify-center border ${
                      active
                        ? nearRedline
                          ? 'bg-red-500/35 border-red-400 text-red-100'
                          : 'bg-emerald-500/30 border-emerald-400 text-emerald-100'
                        : 'bg-black/40 border-white/[0.06] text-slate-500'
                    }`}
                  >
                    {gNum}
                  </span>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1 shrink-0">
          <button
            type="button"
            {...instantPointerButton(() => onPaddleShift?.(-1))}
            aria-label="Paddle downshift"
            className={`${
              compact ? 'min-h-[34px] sm:min-h-[44px]' : 'min-h-[60px]'
            } rounded-lg sm:rounded-xl tex-brushed-alloy border border-white/[0.14] hover:border-amber-400/60 active:scale-[0.97] active:bg-amber-500/20 flex flex-col items-center justify-center transition-all cursor-pointer touch-none`}
          >
            <span className="font-display text-base sm:text-2xl font-extrabold leading-none text-amber-200">
              −
            </span>
            {!compact && (
              <span className="text-[9px] font-mono-tabular uppercase tracking-wider text-slate-400 mt-0.5">
                Down
              </span>
            )}
          </button>

          <button
            type="button"
            {...instantPointerButton(() => onPaddleShift?.(1))}
            aria-label="Paddle upshift"
            className={`${
              compact ? 'min-h-[34px] sm:min-h-[44px]' : 'min-h-[60px]'
            } rounded-lg sm:rounded-xl tex-brushed-alloy border border-white/[0.14] hover:border-sky-400/60 active:scale-[0.97] active:bg-sky-500/20 flex flex-col items-center justify-center transition-all cursor-pointer touch-none`}
          >
            <span className="font-display text-base sm:text-2xl font-extrabold leading-none text-sky-200">
              +
            </span>
            {!compact && (
              <span className="text-[9px] font-mono-tabular uppercase tracking-wider text-slate-400 mt-0.5">
                Up
              </span>
            )}
          </button>
        </div>
      </div>
    );
  }

  // Distinct Manual Per-Vehicle Finish & Stitching Colors
  const mtTheme =
    engineVariant === '2NZ-FE'
      ? {
          consoleA: '#1d2026',
          consoleB: '#0d0f13',
          plateA: '#cbd5e1',
          plateB: '#64748b',
          plateInk: dashLightsOn ? '#ff8e33' : '#1e293b',
          bootRing: dashLightsOn ? '#ff7b18' : '#64748b',
          badgeAccent: '#ff7b18',
          litTileFill: '#431407',
          litTileStroke: '#ff7b18',
          litTileText: '#ffb36b',
          knobStop0: '#3f4552',
          knobStop1: '#1d2129',
          knobStop2: '#0b0d12',
          knobStroke: '#94a3b8',
          knobType: 'COROLLA_5MT',
        }
      : engineVariant === 'B16B-VTEC'
      ? {
          consoleA: '#1c181a',
          consoleB: '#0f0c0e',
          plateA: '#d4d4d8',
          plateB: '#71717a',
          plateInk: '#18181b',
          bootRing: '#dc2626',
          badgeAccent: '#ef4444',
          litTileFill: '#450a0a',
          litTileStroke: '#ef4444',
          litTileText: '#fecaca',
          knobStop0: '#f8fafc',
          knobStop1: '#94a3b8',
          knobStop2: '#475569',
          knobStroke: '#cbd5e1',
          knobType: 'TITANIUM_BALL',
        }
      : engineVariant === 'F20C-VTEC'
      ? {
          consoleA: '#191d24',
          consoleB: '#0b0d11',
          plateA: '#475569',
          plateB: '#1e293b',
          plateInk: '#f8fafc',
          bootRing: '#ea580c',
          badgeAccent: '#fb923c',
          litTileFill: '#431407',
          litTileStroke: '#fb923c',
          litTileText: '#fed7aa',
          knobStop0: '#f1f5f9',
          knobStop1: '#94a3b8',
          knobStop2: '#334155',
          knobStroke: '#e2e8f0',
          knobType: 'SPUN_ALUM',
        }
      : engineVariant === 'COYOTE-V8'
      ? {
          consoleA: '#141923',
          consoleB: '#090c12',
          plateA: '#334155',
          plateB: '#161e2e',
          plateInk: '#e0f2fe',
          bootRing: '#3b82f6',
          badgeAccent: '#38bdf8',
          litTileFill: '#0c2747',
          litTileStroke: '#38bdf8',
          litTileText: '#bae6fd',
          knobStop0: '#ffffff',
          knobStop1: '#e2e8f0',
          knobStop2: '#94a3b8',
          knobStroke: '#cbd5e1',
          knobType: 'CUE_BALL',
        }
      : engineVariant === 'S54-I6'
      ? {
          consoleA: '#1b1d22',
          consoleB: '#0e0f13',
          plateA: '#272a33',
          plateB: '#15171d',
          plateInk: '#ff8c24',
          bootRing: '#ef4444',
          badgeAccent: '#ff7b00',
          litTileFill: '#3b1504',
          litTileStroke: '#ff8400',
          litTileText: '#fdba74',
          knobStop0: '#4b5563',
          knobStop1: '#1f2937',
          knobStop2: '#0b0e14',
          knobStroke: '#38bdf8',
          knobType: 'BMW_M_ILLUM',
        }
      : engineVariant === 'EJ257-BOXER'
      ? {
          consoleA: '#14161c',
          consoleB: '#090a0e',
          plateA: '#2c303a',
          plateB: '#171920',
          plateInk: '#f43f5e',
          bootRing: '#f43f5e',
          badgeAccent: '#fb7185',
          litTileFill: '#3f0c1c',
          litTileStroke: '#f43f5e',
          litTileText: '#fecdd3',
          knobStop0: '#3f3f46',
          knobStop1: '#18181b',
          knobStop2: '#09090b',
          knobStroke: '#f43f5e',
          knobType: 'STI_BALL',
        }
      : engineVariant === '13B-ROTARY'
      ? {
          consoleA: '#1d1f24',
          consoleB: '#101216',
          plateA: '#3b3e46',
          plateB: '#22242a',
          plateInk: '#fb923c',
          bootRing: '#f97316',
          badgeAccent: '#fb923c',
          litTileFill: '#3d1906',
          litTileStroke: '#fb923c',
          litTileText: '#fed7aa',
          knobStop0: '#404040',
          knobStop1: '#1c1917',
          knobStop2: '#0c0a09',
          knobStroke: '#78716c',
          knobType: 'RX7_ROTOR',
        }
      : engineVariant === 'CUMMINS-ISX'
      ? {
          consoleA: '#1c1816',
          consoleB: '#0c0a09',
          plateA: '#64748b',
          plateB: '#334155',
          plateInk: '#fde68a',
          bootRing: '#f59e0b',
          badgeAccent: '#f59e0b',
          litTileFill: '#451a03',
          litTileStroke: '#f59e0b',
          litTileText: '#fef3c7',
          knobStop0: '#52525b',
          knobStop1: '#27272a',
          knobStop2: '#09090b',
          knobStroke: '#f59e0b',
          knobType: 'TRUCK_RANGER',
        }
      : {
          // 2JZ-GTE Supra RZ Champagne/Titanium Console
          consoleA: '#332f28',
          consoleB: '#1a1814',
          plateA: '#5a554c',
          plateB: '#33302b',
          plateInk: '#fde68a',
          bootRing: '#f59e0b',
          badgeAccent: '#fbbf24',
          litTileFill: '#3a2204',
          litTileStroke: '#f59e0b',
          litTileText: '#fef08a',
          knobStop0: '#4b5563',
          knobStop1: '#1f2937',
          knobStop2: '#090d14',
          knobStroke: '#78716c',
          knobType: 'SUPRA_TEAR',
        };

  // Distinct Linear Auto / DCT Per-Vehicle Theme
  const linearTheme =
    engineVariant === 'VR38-V6TT'
      ? {
          consoleA: '#1d2028',
          consoleB: '#0c0d11',
          plateA: '#3a3f4b',
          plateB: '#1b1e25',
          wellBg: '#0b0d13',
          bezelAccent: '#3b82f6',
          tileBg: '#111623',
          tileStroke: '#2563eb',
          tileActiveBg: '#1e3a8a',
          tileActiveStroke: '#60a5fa',
          tileText: '#dbeafe',
          knobType: 'GTR_GR6',
        }
      : engineVariant === 'M156-V8'
      ? {
          consoleA: '#17191e',
          consoleB: '#0a0b0e',
          plateA: '#cbd5e1',
          plateB: '#64748b',
          wellBg: '#0b0d11',
          bezelAccent: '#e2e8f0',
          tileBg: '#12151c',
          tileStroke: '#64748b',
          tileActiveBg: '#1e293b',
          tileActiveStroke: '#f8fafc',
          tileText: '#ffffff',
          knobType: 'AMG_ESELECT',
        }
      : engineVariant === 'POWERSTROKE-V8'
      ? {
          consoleA: '#1a1d22',
          consoleB: '#0d0f13',
          plateA: '#94a3b8',
          plateB: '#475569',
          wellBg: '#080c14',
          bezelAccent: '#38bdf8',
          tileBg: '#0c1526',
          tileStroke: '#1e40af',
          tileActiveBg: '#431407',
          tileActiveStroke: '#f97316',
          tileText: '#fed7aa',
          knobType: 'F250_TBAR',
        }
      : engineVariant === 'ACTROS-OM471' ||
        engineVariant === 'VOLVO-D16' ||
        engineVariant === 'SCANIA-V8' ||
        engineVariant === 'MAN-TGX-D26'
      ? {
          consoleA: '#161b22',
          consoleB: '#0a0d12',
          plateA: '#64748b',
          plateB: '#334155',
          wellBg: '#090d14',
          bezelAccent: engineVariant === 'VOLVO-D16' ? '#f59e0b' : engineVariant === 'SCANIA-V8' ? '#ef4444' : '#38bdf8',
          tileBg: '#111827',
          tileStroke: '#475569',
          tileActiveBg: '#0c4a6e',
          tileActiveStroke: '#38bdf8',
          tileText: '#e0f2fe',
          knobType: 'F250_TBAR',
        }
      : {
          // VW Golf Mk5 DSG
          consoleA: '#1a1b20',
          consoleB: '#0d0e12',
          plateA: '#cbd5e1',
          plateB: '#71717a',
          wellBg: '#101218',
          bezelAccent: '#3b82f6',
          tileBg: '#131624',
          tileStroke: '#2563eb',
          tileActiveBg: '#450a0a',
          tileActiveStroke: '#ef4444',
          tileText: '#fecaca',
          knobType: 'VW_DSG',
        };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={(e) => {
        if (!isDraggingRef.current || dragRef.current.pointerId !== e.pointerId) return;
        e.preventDefault();
        e.stopPropagation();
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (dragRef.current.pointerId !== e.pointerId) return;
        e.stopPropagation();
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore
        }
        finishPointerDrag(e.clientX, e.clientY, e.pointerId);
      }}
      onPointerCancel={(e) => {
        if (dragRef.current.pointerId !== e.pointerId) return;
        e.stopPropagation();
        finishPointerDrag(e.clientX, e.clientY, e.pointerId);
      }}
      onLostPointerCapture={(e) => {
        if (dragRef.current.pointerId !== e.pointerId) return;
        finishPointerDrag(e.clientX, e.clientY, e.pointerId);
      }}
      onContextMenu={(e) => e.preventDefault()}
      role="slider"
      aria-label={
        isManual
          ? `${spec.vehicleTitle} ${spec.transmissionLabel} H-Pattern Shifter`
          : isLinearAuto
          ? `${spec.vehicleTitle} ${spec.transmissionLabel} Selector`
          : isCvt
          ? 'Toyota Premio 2.0G Super CVT-i Gated Shifter'
          : 'Toyota Premio X Gated Gear Shifter'
      }
      aria-valuemin={0}
      aria-valuemax={gearOrder.length - 1}
      aria-valuenow={targetIdx}
      aria-valuetext={currentGear}
      tabIndex={0}
      style={{ touchAction: 'none' }}
      className={`relative w-full h-full flex-1 min-h-0 touch-none select-none overflow-hidden rounded-xl sm:rounded-2xl border ${
        isManual || isLinearAuto ? 'border-slate-500/35' : 'border-[#7c351e]/45'
      } shadow-[inset_0_2px_10px_rgba(255,190,150,0.08),0_12px_28px_rgba(0,0,0,0.6)] ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
    >
      <svg
        viewBox={`0 0 ${geom.svgW} ${geom.svgH}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full block pointer-events-none"
      >
        <defs>
          {/* Classic 2006 Toyota Premio Walnut / 2.0G Burlwood / 4WD Dark Walnut Console */}
          <linearGradient id={woodId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={engineVariant === '1AZ-FSE' ? '#4a1b0d' : engineVariant === '1ZZ-FE-4WD' ? '#3d2218' : '#5e2412'} />
            <stop offset="35%" stopColor={engineVariant === '1AZ-FSE' ? '#321006' : engineVariant === '1ZZ-FE-4WD' ? '#26140e' : '#43180b'} />
            <stop offset="70%" stopColor={engineVariant === '1AZ-FSE' ? '#47180a' : '#582110'} />
            <stop offset="100%" stopColor="#1e0903" />
          </linearGradient>

          <linearGradient id={carbonId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={isManual ? mtTheme.consoleA : linearTheme.consoleA} />
            <stop offset="100%" stopColor={isManual ? mtTheme.consoleB : linearTheme.consoleB} />
          </linearGradient>

          <linearGradient id={silverId} x1="0" y1="0" x2="1" y2="0.85">
            <stop offset="0%" stopColor={isLinearAuto ? linearTheme.plateA : '#cbd5e1'} />
            <stop offset="50%" stopColor={isLinearAuto ? linearTheme.plateB : '#94a3b8'} />
            <stop offset="100%" stopColor={isLinearAuto ? linearTheme.plateA : '#cbd5e1'} />
          </linearGradient>

          <linearGradient id={gunmetalId} x1="0" y1="0" x2="1" y2="0.9">
            <stop offset="0%" stopColor={mtTheme.plateA} />
            <stop offset="100%" stopColor={mtTheme.plateB} />
          </linearGradient>

          <linearGradient id={chromeBezelId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="45%" stopColor="#64748b" />
            <stop offset="100%" stopColor="#e2e8f0" />
          </linearGradient>

          <linearGradient id={chromeShaftId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#64748b" />
            <stop offset="35%" stopColor="#f8fafc" />
            <stop offset="65%" stopColor="#cbd5e1" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>

          <radialGradient id={leatherId} cx="38%" cy="32%" r="65%">
            <stop offset="0%" stopColor="#4b5563" />
            <stop offset="35%" stopColor="#1f2937" />
            <stop offset="78%" stopColor="#0f141c" />
            <stop offset="100%" stopColor="#05070a" />
          </radialGradient>

          <radialGradient id={customKnobId} cx="36%" cy="30%" r="66%">
            <stop offset="0%" stopColor={mtTheme.knobStop0} />
            <stop offset="48%" stopColor={mtTheme.knobStop1} />
            <stop offset="100%" stopColor={mtTheme.knobStop2} />
          </radialGradient>

          <filter id={shadowId} x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="4" dy="8" stdDeviation="4" floodColor="#000000" floodOpacity="0.65" />
          </filter>
        </defs>

        {isManual ? (
          <>
            <rect x="0" y="0" width={geom.svgW} height={geom.svgH} fill={`url(#${carbonId})`} />
            <g stroke="#ffffff" strokeOpacity="0.04" fill="none" strokeWidth="1">
              <line x1="0" y1={geom.svgH * 0.12} x2={geom.svgW} y2={geom.svgH * 0.04} />
              <line x1="0" y1={geom.svgH * 0.88} x2={geom.svgW} y2={geom.svgH * 0.96} />
            </g>

            {/* Chrome & Vehicle-Specific Gate Bezel */}
            <rect
              x={geom.bezelX}
              y={geom.bezelY}
              width={geom.bezelW}
              height={geom.bezelH}
              rx="16"
              fill={`url(#${chromeBezelId})`}
              stroke="#090c12"
              strokeWidth="1.5"
            />
            <rect
              x={geom.plateX}
              y={geom.plateY}
              width={geom.plateW}
              height={geom.plateH}
              rx="13"
              fill={`url(#${gunmetalId})`}
              stroke="#1e293b"
              strokeWidth="1"
            />

            {[
              [geom.plateX + 10, geom.plateY + 10],
              [geom.plateX + geom.plateW - 10, geom.plateY + 10],
              [geom.plateX + 10, geom.plateY + geom.plateH - 10],
              [geom.plateX + geom.plateW - 10, geom.plateY + geom.plateH - 10],
            ].map(([bx, by], i) => (
              <circle
                key={`bolt-${i}`}
                cx={bx}
                cy={by}
                r="3"
                fill="#1e293b"
                stroke="#94a3b8"
                strokeWidth="0.9"
              />
            ))}

            {/* Unique OEM Badge */}
            <text
              x={geom.svgW / 2}
              y={geom.plateY + 14}
              textAnchor="middle"
              fontSize="7.2"
              fontWeight="800"
              fontFamily="Outfit, sans-serif"
              letterSpacing="0.14em"
              fill={mtTheme.plateInk}
            >
              {mtPlateBadge}
            </text>

            {/* S2000 Red Start Accent or BMW M Stripe or Mustang Stripe on Plate */}
            {engineVariant === 'F20C-VTEC' && (
              <g transform={`translate(${geom.plateX + 18}, ${geom.plateY + 12})`}>
                <circle cx="0" cy="0" r="6" fill="#dc2626" stroke="#e2e8f0" strokeWidth="1" />
                <text x="0" y="2" textAnchor="middle" fontSize="3.4" fontWeight="900" fill="#ffffff">ST</text>
              </g>
            )}
            {engineVariant === 'S54-I6' && (
              <g transform={`translate(${geom.plateX + 16}, ${geom.plateY + 8})`}>
                <rect x="0" y="0" width="5" height="9" fill="#38bdf8" />
                <rect x="5" y="0" width="5" height="9" fill="#1d4ed8" />
                <rect x="10" y="0" width="5" height="9" fill="#ef4444" />
              </g>
            )}

            {/* Recessed Stitched Boot Base Plate */}
            <rect
              x={geom.bootX}
              y={geom.bootY}
              width={geom.bootW}
              height={geom.bootH}
              rx="11"
              fill="#0b0e14"
              stroke={mtTheme.bootRing}
              strokeOpacity="0.55"
              strokeWidth="1.2"
            />

            {/* H-Pattern Gate Slots */}
            {(() => {
              const [colR, col12, col34, col56] = geom.mtCols;
              const col56Bot = is5Mt ? geom.mtMidY : geom.mtBotY;
              const hPath = is4Mt
                ? `
                ${isBike ? '' : `M ${colR} ${geom.mtTopY} L ${colR} ${geom.mtMidY}`}
                M ${isBike ? col12 : colR} ${geom.mtMidY} L ${col34} ${geom.mtMidY}
                M ${col12} ${geom.mtTopY} L ${col12} ${geom.mtBotY}
                M ${col34} ${geom.mtTopY} L ${col34} ${geom.mtBotY}
              `
                : `
                ${isBike ? '' : `M ${colR} ${geom.mtTopY} L ${colR} ${geom.mtMidY}`}
                M ${isBike ? col12 : colR} ${geom.mtMidY} L ${col56} ${geom.mtMidY}
                M ${col12} ${geom.mtTopY} L ${col12} ${geom.mtBotY}
                M ${col34} ${geom.mtTopY} L ${col34} ${geom.mtBotY}
                M ${col56} ${geom.mtTopY} L ${col56} ${col56Bot}
              `;
              return (
                <>
                  <path d={hPath} fill="none" stroke="#334155" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
                  <path d={hPath} fill="none" stroke="#030508" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
                  <path d={hPath} fill="none" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                </>
              );
            })()}

            {/* H-Pattern Gear Etched Badges & Adaptive Guidance Indicators */}
            {geom.mtStops.map((stop) => {
              const isSelected = currentGear === stop.gear;
              const isPredicted =
                isDragging && predictedGear === stop.gear && predictedGear !== currentGear;
              const isRev = stop.gear === 'R';
              const isNeutral = stop.gear === 'N';
              const gNum = Number(stop.gear);
              const gearRatio = gNum >= 1 && gNum <= 6 ? spec.gearRatios[gNum] || 0 : 0;
              const gearMaxKmh =
                gearRatio > 0
                  ? (spec.redlineRpm * spec.tireCircumferenceM * 60) /
                    (1000 * spec.finalDrive * gearRatio)
                  : 999;
              const isOverRevRisk = gNum >= 1 && gNum <= 4 && state.speedKmh > gearMaxKmh;

              const badgeY =
                stop.y === geom.mtTopY
                  ? stop.y - 21
                  : stop.y === geom.mtBotY
                  ? stop.y + 21
                  : stop.y;

              return (
                <g key={`mt-${stop.gear}`}>
                  <circle
                    cx={stop.x}
                    cy={stop.y}
                    r={isSelected || isPredicted ? 4.4 : 2.6}
                    fill={
                      isSelected
                        ? mtTheme.badgeAccent
                        : isPredicted
                        ? '#38bdf8'
                        : '#1e293b'
                    }
                  />
                  {isPredicted && (
                    <circle
                      cx={stop.x}
                      cy={stop.y}
                      r={7.5}
                      fill="none"
                      stroke="#38bdf8"
                      strokeOpacity="0.65"
                      strokeWidth="1.2"
                    />
                  )}
                  <g transform={`translate(${stop.x}, ${badgeY})`}>
                    <rect
                      x="-12"
                      y="-9.5"
                      width="24"
                      height="19"
                      rx="4.5"
                      fill={
                        isSelected
                          ? isRev
                            ? '#431407'
                            : isNeutral
                            ? '#0c273b'
                            : mtTheme.litTileFill
                          : isPredicted
                          ? '#0c2747'
                          : '#131822'
                      }
                      stroke={
                        isSelected
                          ? isRev
                            ? '#fb923c'
                            : isNeutral
                            ? '#38bdf8'
                            : mtTheme.litTileStroke
                          : isPredicted
                          ? '#38bdf8'
                          : isOverRevRisk
                          ? '#ef4444'
                          : dashLightsOn
                          ? mtTheme.badgeAccent
                          : '#475569'
                      }
                      strokeOpacity={isSelected || isPredicted ? 1 : dashLightsOn ? 0.65 : 1}
                      strokeWidth={isSelected || isPredicted ? '1.6' : '0.9'}
                    />
                    <text
                      x="0"
                      y="4.2"
                      textAnchor="middle"
                      fontSize={compact ? '11.5' : '12'}
                      fontWeight="700"
                      fontFamily="Outfit, sans-serif"
                      fill={
                        isSelected
                          ? isRev
                            ? '#fb923c'
                            : isNeutral
                            ? '#7dd3fc'
                            : mtTheme.litTileText
                          : isPredicted
                          ? '#bae6fd'
                          : isOverRevRisk
                          ? '#fca5a5'
                          : dashLightsOn
                          ? mtTheme.litTileText
                          : '#e2e8f0'
                      }
                    >
                      {stop.label}
                    </text>
                    {isOverRevRisk && !isSelected && (
                      <circle cx="8" cy="-6" r="2.2" fill="#ef4444" />
                    )}
                  </g>
                </g>
              );
            })}

            {/* Dynamic Flexing Stitched Leather Gaiter Boot */}
            {(() => {
              const bootCx = (geom.mtCols[1] + geom.mtCols[2]) / 2;
              const bootCy = geom.mtMidY;
              const rx = Math.max(26, (geom.mtCols[3] - geom.mtCols[0]) * 0.36);
              const ry = Math.max(22, (geom.mtBotY - geom.mtTopY) * 0.38);
              const collarR = 9 * geom.knobScale;
              const pleatAngles = [0, 45, 90, 135, 180, 225, 270, 315];

              return (
                <g>
                  <ellipse
                    cx={bootCx}
                    cy={bootCy}
                    rx={rx}
                    ry={ry}
                    fill="#090c12"
                    fillOpacity="0.58"
                    stroke={mtTheme.bootRing}
                    strokeOpacity="0.45"
                    strokeDasharray="3.2 2.4"
                    strokeWidth="1.2"
                  />
                  {pleatAngles.map((deg) => {
                    const rad = (deg * Math.PI) / 180;
                    const x1 = bootCx + Math.cos(rad) * rx;
                    const y1 = bootCy + Math.sin(rad) * ry;
                    const x2 = stickPos.x + Math.cos(rad) * collarR;
                    const y2 = stickPos.y + Math.sin(rad) * collarR;
                    return (
                      <line
                        key={`pleat-${deg}`}
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="#1e293b"
                        strokeOpacity="0.72"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                      />
                    );
                  })}
                  <circle
                    cx={stickPos.x}
                    cy={stickPos.y}
                    r={13.5 * geom.knobScale}
                    fill="#0f141c"
                    stroke={mtTheme.bootRing}
                    strokeDasharray="3 2.5"
                    strokeWidth="1.4"
                  />
                  <circle
                    cx={stickPos.x}
                    cy={stickPos.y}
                    r={collarR}
                    fill="#080a0f"
                    stroke="#475569"
                    strokeWidth="1.1"
                  />
                </g>
              );
            })()}

            {/* Vehicle-Specific Iconic Manual Shift Knob w/ Dynamic 3D Lever Tilt */}
            {(() => {
              const gateMidX = (geom.mtCols[1] + geom.mtCols[2]) / 2;
              const dxLever = stickPos.x - gateMidX;
              const dyLever = stickPos.y - geom.mtMidY;
              const tiltDeg = Math.max(
                -15,
                Math.min(15, dxLever * 0.22 + mtStickVel.vx * 0.012)
              );
              const foreAftScaleY = Math.max(0.92, Math.min(1.08, 1 - dyLever * 0.0014));
              return (
                <g
                  transform={`translate(${stickPos.x + vibX}, ${stickPos.y + vibY}) rotate(${tiltDeg + vibX * 0.45}) scale(${geom.knobScale}, ${geom.knobScale * foreAftScaleY})`}
                  filter={`url(#${shadowId})`}
                >
                  <path d="M -2.5 0 L -1.5 -19 L 4.5 -19 L 3 0 Z" fill={`url(#${chromeShaftId})`} />
                  <rect x="-4.5" y="-19" width="12" height="5.5" rx="1.5" fill="#e2e8f0" stroke="#334155" strokeWidth="0.7" />

              {mtTheme.knobType === 'COROLLA_5MT' ? (
                <>
                  {/* 2012 Toyota Corolla XLi OEM Urethane & Silver-Ring 5MT Knob */}
                  <ellipse cx="1.5" cy="-32.5" rx="14" ry="15" fill={`url(#${customKnobId})`} stroke="#94a3b8" strokeWidth="1" />
                  <ellipse cx="1.5" cy="-35.5" rx="8.2" ry="7.4" fill="#11161f" stroke="#cbd5e1" strokeWidth="1.2" />
                  <text x="1.5" y="-33" textAnchor="middle" fontSize="6.5" fontWeight="800" fontFamily="Outfit, sans-serif" fill={dashLightsOn ? '#ff8b2b' : '#e2e8f0'}>
                    {currentGear}
                  </text>
                </>
              ) : mtTheme.knobType === 'CUE_BALL' ? (
                <>
                  {/* Mustang White Cue-Ball w/ Dual Royal-Blue Racing Stripes */}
                  <circle cx="1.5" cy="-33" r="15" fill={`url(#${customKnobId})`} stroke="#94a3b8" strokeWidth="1" />
                  <line x1="-2.5" y1="-47" x2="-2.5" y2="-19" stroke="#2563eb" strokeWidth="2.2" />
                  <line x1="5.5" y1="-47" x2="5.5" y2="-19" stroke="#2563eb" strokeWidth="2.2" />
                  <circle cx="1.5" cy="-35" r="6" fill="#ffffff" stroke="#1e40af" strokeWidth="0.8" />
                  <text x="1.5" y="-32.5" textAnchor="middle" fontSize="6.5" fontWeight="900" fill="#1e3a8a">{currentGear}</text>
                </>
              ) : mtTheme.knobType === 'TITANIUM_BALL' ? (
                <>
                  {/* Civic Type R Spun Titanium Teardrop Ball w/ Red Engraved Pattern */}
                  <ellipse cx="1.5" cy="-33" rx="13.5" ry="15" fill={`url(#${customKnobId})`} stroke="#cbd5e1" strokeWidth="1" />
                  <circle cx="1.5" cy="-36" r="6" fill="none" stroke="#dc2626" strokeWidth="1" />
                  <text x="1.5" y="-33.5" textAnchor="middle" fontSize="6.5" fontWeight="900" fill="#dc2626">{currentGear}</text>
                </>
              ) : mtTheme.knobType === 'BMW_M_ILLUM' ? (
                <>
                  {/* BMW E46 M3 Illuminated Tri-Stripe Leather Knob */}
                  <path d="M -9 -22 L -13 -42 C -11 -48, 14 -48, 16 -42 L 12 -22 Z" fill={`url(#${customKnobId})`} stroke="#334155" strokeWidth="1" />
                  <rect x="-5" y="-44" width="13" height="10" rx="2.5" fill="#180d04" stroke="#64748b" strokeWidth="0.7" />
                  <text x="1.5" y="-36.5" textAnchor="middle" fontSize="6.8" fontWeight="900" fill={dashLightsOn || isPowered ? '#ff8811' : '#e2e8f0'}>{currentGear}</text>
                </>
              ) : mtTheme.knobType === 'STI_BALL' ? (
                <>
                  {/* WRX STI Cherry-Red Collar & Textured Knob */}
                  <rect x="-5.5" y="-21" width="14" height="5" rx="2" fill="#be123c" />
                  <circle cx="1.5" cy="-34" r="14.5" fill={`url(#${customKnobId})`} stroke="#f43f5e" strokeWidth="1.1" />
                  <circle cx="1.5" cy="-35.5" r="6" fill="#09090b" stroke="#fb7185" strokeWidth="0.9" />
                  <text x="1.5" y="-33" textAnchor="middle" fontSize="6.5" fontWeight="900" fill="#fda4af">{currentGear}</text>
                </>
              ) : mtTheme.knobType === 'RX7_ROTOR' ? (
                <>
                  {/* RX-7 FD3S Rotor-Triangular Emblem Leather Knob */}
                  <circle cx="1.5" cy="-33" r="14.5" fill={`url(#${customKnobId})`} stroke="#78716c" strokeWidth="1" />
                  <polygon points="1.5,-42 8.5,-30 -5.5,-30" fill="#292524" stroke="#fb923c" strokeWidth="0.9" />
                  <text x="1.5" y="-32.5" textAnchor="middle" fontSize="6.2" fontWeight="900" fill="#fed7aa">{currentGear}</text>
                </>
              ) : (
                <>
                  {/* S2000 Aluminum Sphere / Supra V160 Teardrop */}
                  <circle cx="1.5" cy="-33" r="14.5" fill={`url(#${customKnobId})`} stroke={mtTheme.knobStroke} strokeWidth="1.1" />
                  <circle cx="1.5" cy="-35" r="6.2" fill="#1e293b" stroke={mtTheme.badgeAccent} strokeWidth="0.9" />
                  <text x="1.5" y="-32.5" textAnchor="middle" fontSize="6.5" fontWeight="800" fontFamily="Outfit, sans-serif" fill="#f8fafc">
                    {currentGear}
                  </text>
                </>
              )}
                </g>
              );
            })()}

            {!compact && (
              <text
                x={geom.svgW / 2}
                y={geom.svgH - 5}
                textAnchor="middle"
                fontSize="6.8"
                fontWeight="600"
                fontFamily="Plus Jakarta Sans, sans-serif"
                fill="#94a3b8"
                fillOpacity="0.9"
              >
                DRAG H-GATE, TAP OR SCROLL
              </text>
            )}
          </>
        ) : isLinearAuto ? (
          <>
            {/* Per-Car Authentic Linear Automatic / DCT Console */}
            <rect x="0" y="0" width={geom.svgW} height={geom.svgH} fill={`url(#${carbonId})`} />
            <rect
              x={geom.bezelX}
              y={geom.bezelY}
              width={geom.bezelW}
              height={geom.bezelH}
              rx="16"
              fill={`url(#${chromeBezelId})`}
              stroke="#090c12"
              strokeWidth="1.5"
            />
            <rect
              x={geom.plateX}
              y={geom.plateY}
              width={geom.plateW}
              height={geom.plateH}
              rx="13"
              fill={`url(#${silverId})`}
              stroke="#475569"
              strokeWidth="1"
            />
            <rect
              x={geom.plateX + 5}
              y={geom.plateY + 5}
              width={geom.plateW - 10}
              height={geom.plateH - 10}
              rx="10"
              fill={linearTheme.wellBg}
              stroke={dashLightsOn ? linearTheme.bezelAccent : '#334155'}
              strokeOpacity={dashLightsOn ? 0.65 : 1}
              strokeWidth="1.1"
            />

            <text
              x={geom.svgW / 2}
              y={geom.plateY + 15}
              textAnchor="middle"
              fontSize="7"
              fontWeight="800"
              fontFamily="Outfit, sans-serif"
              letterSpacing="0.13em"
              fill={dashLightsOn ? '#e2e8f0' : '#94a3b8'}
            >
              {linearBadge}
            </text>

            {/* Linear Gate Track */}
            <path d={geom.autoTrackD} fill="none" stroke="#334155" strokeWidth="17" strokeLinecap="round" />
            <path d={geom.autoTrackD} fill="none" stroke="#030508" strokeWidth="12" strokeLinecap="round" />

            {geom.autoStops.map((stop) => {
              const isSelected = currentGear === stop.gear;
              const showStepNum =
                (stop.gear === 'D' || stop.gear === 'S') && isSelected && state.actualGear > 0;
              const isLockedPark =
                currentGear === 'P' && stop.gear !== 'P' && !canShiftFromPark;
              const tileCenterY = geom.autoTileH / 2;
              return (
                <g
                  key={`dsg-tile-${stop.gear}`}
                  transform={`translate(${geom.autoTileX}, ${stop.y - tileCenterY})`}
                >
                  <circle
                    cx={stop.x - geom.autoTileX}
                    cy={tileCenterY}
                    r="2.6"
                    fill={isSelected ? linearTheme.tileActiveStroke : '#334155'}
                  />
                  <rect
                    x="0"
                    y="0"
                    width={geom.autoTileW}
                    height={geom.autoTileH}
                    rx="4.5"
                    fill={isSelected ? linearTheme.tileActiveBg : linearTheme.tileBg}
                    stroke={isSelected ? linearTheme.tileActiveStroke : dashLightsOn ? linearTheme.tileStroke : '#334155'}
                    strokeWidth={isSelected ? '1.5' : '0.9'}
                  />
                  <text
                    x={showStepNum ? geom.autoTileW * 0.36 : geom.autoTileW / 2}
                    y={tileCenterY + 4.8}
                    textAnchor="middle"
                    fontSize={compact ? '13' : '14'}
                    fontWeight="700"
                    fontFamily="Outfit, sans-serif"
                    fill={
                      isSelected
                        ? linearTheme.tileText
                        : isLockedPark
                        ? '#64748b'
                        : dashLightsOn
                        ? '#f8fafc'
                        : '#cbd5e1'
                    }
                  >
                    {stop.label}
                  </text>
                  {showStepNum && (
                    <text
                      x={geom.autoTileW * 0.72}
                      y={tileCenterY + 3.8}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                      fill={linearTheme.tileText}
                    >
                      {state.actualGear}
                    </text>
                  )}
                </g>
              );
            })}

            {/* GT-R Red Start Button Accent */}
            {engineVariant === 'VR38-V6TT' && (
              <g transform={`translate(${geom.plateX + 20}, ${geom.plateY + geom.plateH - 22})`}>
                <circle cx="0" cy="0" r="8" fill="#991b1b" stroke="#e5e7eb" strokeWidth="1.2" />
                <text x="0" y="2" textAnchor="middle" fontSize="3.4" fontWeight="900" fill="#ffffff">START</text>
              </g>
            )}

            {/* Vehicle-Specific Dust Boot Ring */}
            <circle
              cx={stickPos.x}
              cy={stickPos.y}
              r={10 * geom.knobScale}
              fill="#0f172a"
              stroke={engineVariant === 'VR38-V6TT' ? '#ef4444' : '#475569'}
              strokeWidth="1.3"
            />

            {/* Vehicle-Specific Linear Auto / DCT Knob */}
            <g
              transform={`translate(${stickPos.x}, ${stickPos.y + vibY}) scale(${geom.knobScale})`}
              filter={`url(#${shadowId})`}
            >
              <path d="M -3 0 L -2 -20 L 4 -20 L 3 0 Z" fill={`url(#${chromeShaftId})`} />
              <rect x="-4" y="-21" width="10" height="6" rx="1.5" fill="#94a3b8" stroke="#334155" strokeWidth="0.7" />

              {linearTheme.knobType === 'AMG_ESELECT' ? (
                <>
                  {/* Wide Stubby Brushed-Metal & Nappa AMG E-Select Knob */}
                  <rect x="-15" y="-44" width="32" height="22" rx="7" fill={`url(#${leatherId})`} stroke="#cbd5e1" strokeWidth="1.2" />
                  <rect x="-11" y="-41" width="24" height="14" rx="4" fill="#cbd5e1" stroke="#475569" strokeWidth="0.7" />
                  <text x="1" y="-32" textAnchor="middle" fontSize="5.4" fontWeight="900" fontStyle="italic" fill="#0f172a">AMG</text>
                </>
              ) : linearTheme.knobType === 'GTR_GR6' ? (
                <>
                  {/* Round Red-Stitched Leather & Titanium GT-R GR6 Sphere */}
                  <circle cx="1" cy="-34" r="14.5" fill={`url(#${leatherId})`} stroke="#dc2626" strokeDasharray="3 2" strokeWidth="1.3" />
                  <circle cx="1" cy="-35" r="7.5" fill="#1e293b" stroke="#94a3b8" strokeWidth="0.9" />
                  <text x="1" y="-33" textAnchor="middle" fontSize="5" fontWeight="900" fill="#f8fafc">GT-R</text>
                </>
              ) : linearTheme.knobType === 'F250_TBAR' ? (
                <>
                  {/* Rugged Wide Super Duty T-Bar Truck Handle */}
                  <rect x="-22" y="-43" width="46" height="17" rx="5" fill="#181b22" stroke="#64748b" strokeWidth="1.2" />
                  <rect x="-18" y="-41" width="38" height="6" rx="2.5" fill="#94a3b8" />
                  <rect x="-24" y="-39" width="5" height="9" rx="1.5" fill="#f97316" />
                  <text x="1" y="-29" textAnchor="middle" fontSize="5" fontWeight="900" fill="#e2e8f0">{linearKnobTag}</text>
                </>
              ) : (
                <>
                  {/* VW Golf Mk5 Aluminum/Leather DSG Knob */}
                  <path
                    d="M -16 -24 C -19 -28, -19 -43, -12 -46 L 14 -46 C 21 -43, 21 -28, 18 -24 Z"
                    fill={`url(#${leatherId})`}
                    stroke="#60a5fa"
                    strokeWidth="0.9"
                  />
                  <rect x="-17" y="-39" width="5" height="9" rx="2" fill="#e2e8f0" stroke="#334155" strokeWidth="0.6" />
                  <rect x="-8" y="-42" width="18" height="9" rx="2.5" fill="#1e293b" stroke="#3b82f6" strokeWidth="0.8" />
                  <text x="1" y="-35.5" textAnchor="middle" fontSize="5.2" fontWeight="800" fontFamily="Outfit, sans-serif" fill="#93c5fd">
                    {linearKnobTag}
                  </text>
                </>
              )}
            </g>

            {!compact && (
              <text
                x={geom.svgW / 2}
                y={geom.svgH - 5}
                textAnchor="middle"
                fontSize="6.8"
                fontWeight="600"
                fontFamily="Plus Jakarta Sans, sans-serif"
                fill="#94a3b8"
                fillOpacity="0.9"
              >
                SLIDE OR SCROLL SELECTOR
              </text>
            )}
          </>
        ) : (
          <>
            {/* Woodgrain Full-Bleed Center Console Background */}
            <rect x="0" y="0" width={geom.svgW} height={geom.svgH} fill={`url(#${woodId})`} />
            <g stroke="#240a03" strokeOpacity="0.38" fill="none" strokeWidth="1.2">
              <path d={`M 8 0 Q 20 ${geom.svgH * 0.28}, 6 ${geom.svgH * 0.5} T 12 ${geom.svgH}`} />
              <path
                d={`M ${geom.svgW - 8} 0 Q ${geom.svgW - 18} ${geom.svgH * 0.34}, ${geom.svgW - 5} ${geom.svgH * 0.62} T ${geom.svgW - 12} ${geom.svgH}`}
              />
            </g>

            <rect
              x={geom.bezelX}
              y={geom.bezelY}
              width={geom.bezelW}
              height={geom.bezelH}
              rx="16"
              fill={`url(#${chromeBezelId})`}
              stroke="#0f172a"
              strokeWidth="1.5"
            />
            <rect
              x={geom.plateX}
              y={geom.plateY}
              width={geom.plateW}
              height={geom.plateH}
              rx="13"
              fill={`url(#${silverId})`}
              stroke="#475569"
              strokeWidth="1"
            />
            <rect
              x={geom.plateX + 4}
              y={geom.plateY + 4}
              width={geom.plateW - 8}
              height={geom.plateH - 8}
              rx="10"
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.45"
              strokeWidth="0.9"
            />

            <g transform={`translate(${geom.plateX + geom.plateW - 36}, ${geom.plateY + 7})`}>
              <rect x="0" y="0" width="28" height="11.5" rx="2.5" fill="#1e293b" stroke="#0f172a" strokeWidth="1" />
              <text x="14" y="8" textAnchor="middle" fontSize="5.2" fontWeight="700" fontFamily="Outfit, sans-serif" fill="#94a3b8">
                LOCK
              </text>
            </g>

            <path d={geom.autoTrackD} fill="none" stroke="#334155" strokeWidth="17" strokeLinecap="round" strokeLinejoin="round" />
            <path d={geom.autoTrackD} fill="none" stroke="#090c12" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" />
            <path d={geom.autoTrackD} fill="none" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />

            {geom.autoStops.map((stop) => (
              <circle
                key={`det-${stop.gear}`}
                cx={stop.x}
                cy={stop.y}
                r="2.4"
                fill={currentGear === stop.gear ? '#64748b' : '#1e293b'}
              />
            ))}

            {geom.autoStops.map((stop) => {
              const isSelected = currentGear === stop.gear;
              const isRev = stop.gear === 'R';
              const isOverRevRisk =
                !isCvt &&
                ((stop.gear === '2' && state.speedKmh > 98) ||
                  (stop.gear === 'L' && state.speedKmh > 55));
              const isLockedPark =
                currentGear === 'P' && stop.gear !== 'P' && !canShiftFromPark;

              const activeTileFill = isRev ? '#431407' : '#052e16';
              const activeTextFill = isRev ? '#fb923c' : isPowered ? '#65e84d' : '#86efac';

              const showStepNum = !isCvt && stop.gear === 'D' && isSelected && state.actualGear > 0;
              const tileCenterY = geom.autoTileH / 2;
              const tileX = stop.tileX ?? geom.autoTileX;
              const tileW = stop.tileW ?? geom.autoTileW;
              const showHorizontalBridge = stop.tileGapAfter && stop.tileGapAfter > 0;
              const bridgeActive = currentGear === 'D' || currentGear === '3';

              return (
                <g
                  key={`tile-${stop.gear}`}
                  transform={`translate(${tileX}, ${stop.y - tileCenterY})`}
                >
                  {showHorizontalBridge && (
                    <line
                      x1={tileW}
                      y1={tileCenterY}
                      x2={tileW + (stop.tileGapAfter ?? 0)}
                      y2={tileCenterY}
                      stroke={bridgeActive ? '#4ade80' : dashLightsOn ? '#22c55e' : '#475569'}
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                  )}
                  <rect
                    x="0"
                    y="0"
                    width={tileW}
                    height={geom.autoTileH}
                    rx="4.5"
                    fill={isSelected ? activeTileFill : dashLightsOn ? '#0c271a' : '#151922'}
                    stroke={
                      isSelected
                        ? isRev
                          ? '#fb923c'
                          : '#4ade80'
                        : isOverRevRisk
                        ? '#ef4444'
                        : dashLightsOn
                        ? '#22c55e'
                        : '#475569'
                    }
                    strokeWidth={isSelected ? '1.5' : '0.9'}
                  />
                  <text
                    x={showStepNum ? tileW * 0.34 : tileW / 2}
                    y={tileCenterY + 4.4}
                    textAnchor="middle"
                    fontSize={compact ? (stop.tileW ? '11.5' : '12.5') : (stop.tileW ? '12.5' : '13.5')}
                    fontWeight="700"
                    fontFamily="Outfit, sans-serif"
                    fill={
                      isSelected
                        ? activeTextFill
                        : isOverRevRisk
                        ? '#fca5a5'
                        : isLockedPark
                        ? '#64748b'
                        : dashLightsOn
                        ? '#86efac'
                        : '#e2e8f0'
                    }
                  >
                    {stop.label}
                  </text>
                  {showStepNum && (
                    <text
                      x={tileW * 0.72}
                      y={tileCenterY + 3.5}
                      textAnchor="middle"
                      fontSize="8.5"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                      fill="#86efac"
                    >
                      {state.actualGear}
                    </text>
                  )}
                  {isOverRevRisk && !isSelected && (
                    <circle cx={tileW - 5.5} cy="5.5" r="2.2" fill="#ef4444" />
                  )}
                </g>
              );
            })}

            <circle
              cx={stickPos.x}
              cy={stickPos.y}
              r={9 * geom.knobScale}
              fill="#0f172a"
              stroke="#334155"
              strokeWidth="1.2"
            />

            <g
              transform={`translate(${stickPos.x}, ${stickPos.y + vibY}) scale(${geom.knobScale})`}
              filter={`url(#${shadowId})`}
            >
              <path d="M -2.5 0 L 1.5 -18 L 7.5 -18 L 3 0 Z" fill={`url(#${chromeShaftId})`} />
              <path
                d="M -2 -16 L 11 -16 L 13 -23 L -3 -23 Z"
                fill={`url(#${chromeShaftId})`}
                stroke="#334155"
                strokeWidth="0.6"
              />
              <path
                d="M -4 -23 C -8 -31, -8 -43, -2 -48 C 3 -52, 13 -52, 17 -46 C 20 -40, 18 -30, 14 -23 Z"
                fill={`url(#${leatherId})`}
                stroke="#374151"
                strokeWidth="0.9"
              />
              <ellipse
                cx="4"
                cy="-42"
                rx="5"
                ry="2.8"
                transform="rotate(-14 4 -42)"
                fill="#ffffff"
                fillOpacity="0.18"
              />
            </g>

            {!compact && (
              <text
                x={geom.svgW / 2}
                y={geom.svgH - 5}
                textAnchor="middle"
                fontSize="6.8"
                fontWeight="600"
                fontFamily="Plus Jakarta Sans, sans-serif"
                fill="#d6b4a1"
                fillOpacity="0.85"
              >
                SLIDE OR SCROLL TO SHIFT
              </text>
            )}
          </>
        )}
      </svg>
    </div>
  );
};

