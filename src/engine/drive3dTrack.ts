import * as THREE from 'three';
import {
  Drive3DMapId,
  Drive3DMapMeta,
  FuelStationZone,
  TrackQueryResult,
  TrackSample,
} from '../types/drive3d';
import {
  INFINITE_CHUNK_LEN_M,
  INFINITE_START_GLOBAL_IDX,
  getInfiniteStartPose,
  isInfiniteMap,
  queryInfiniteTrackPose,
  sampleInfiniteTrackAtDistance,
} from './drive3dInfiniteRoad';

// 1. Proving Ground Loop (~1.95 km, 2-lane undivided, gentle hills)
const CIRCUIT_CONTROL_POINTS: [number, number, number][] = [
  [0, 0.0, 90],
  [0, 0.0, -140],
  [0, 0.2, -330],
  [22, 1.4, -470],
  [115, 3.8, -565],
  [255, 6.2, -575],
  [370, 7.8, -485],
  [410, 6.6, -345],
  [345, 4.4, -225],
  [255, 3.2, -135],
  [280, 4.8, -20],
  [380, 6.4, 85],
  [395, 5.2, 225],
  [305, 2.8, 320],
  [170, 1.2, 335],
  [58, 0.4, 275],
  [5, 0.0, 190],
];

// 2. Alpine Mountain Pass (~3.1 km, steep slopes 0m..84m, switchbacks & S-curves)
const MOUNTAIN_CONTROL_POINTS: [number, number, number][] = [
  [0, 0.0, 170],
  [0, 0.0, 30],
  [0, 0.0, -130], // Flat straight opening with scenic base fuel station (left side)
  [12, 6.5, -260],
  [65, 19.0, -395],
  [180, 33.0, -490],
  [325, 47.0, -485],
  [435, 58.0, -395],
  [470, 68.0, -250],
  [380, 76.0, -125], // High cliffside switchback
  [260, 82.0, -45],
  [290, 84.0, 105], // Summit plateau sweeping right
  [410, 78.0, 225],
  [520, 63.0, 340], // Steep downhill plunge!
  [490, 44.0, 485],
  [355, 27.0, 540],
  [215, 14.0, 480],
  [115, 5.5, 385],
  [25, 1.2, 285],
];

// 3. 6-Lane Divided Highway (~3.95 km, 3 forward + central divider + 3 oncoming)
// Long high-speed straights and wide sweeping curves with generous turning radius
const HIGHWAY_CONTROL_POINTS: [number, number, number][] = [
  [0, 0.0, 460],
  [0, 0.0, 140],
  [0, 0.0, -200],
  [0, 0.0, -540],
  [25, 0.5, -790],
  [145, 2.0, -960],
  [340, 3.2, -985],
  [500, 2.2, -850],
  [565, 0.8, -600],
  [565, 0.2, -260],
  [565, 0.0, 120],
  [565, 0.4, 480],
  [510, 1.5, 760],
  [360, 2.4, 910],
  [175, 1.4, 880],
  [40, 0.3, 720],
];

// 4. Drag Strip (~3.4 km closed loop with dead-straight flat ~1,380m main runway)
const DRAG_CONTROL_POINTS: [number, number, number][] = [
  [0, 0.0, 520],
  [0, 0.0, 340],
  [0, 0.0, 100],
  [0, 0.0, -180],
  [0, 0.0, -460],
  [0, 0.0, -720],
  [0, 0.0, -920],
  [22, 0.0, -1080],
  [115, 0.0, -1150],
  [220, 0.0, -1070],
  [265, 0.0, -860],
  [265, 0.0, -460],
  [265, 0.0, -40],
  [265, 0.0, 380],
  [220, 0.0, 620],
  [115, 0.0, 695],
  [20, 0.0, 635],
];

interface MapBuildConfig {
  id: Drive3DMapId;
  label: string;
  shortLabel: string;
  description: string;
  controlPoints: [number, number, number][];
  sampleCount: number;
  baseHalfWidth: number;
  curbWidth: number;
  baseBarrierHalfWidth: number;
  lanesPerSide: number;
  hasMedianDivider: boolean;
  medianHalfWidth: number;
  defaultTrafficCount: number;
  speedLimitLtvKmh: number;
  speedLimitHtvKmh: number;
  startTargetZ: number;
  fuelStationTargetDistFromStartM: number;
  fuelSide: 1 | -1;
  fuelBayHalfLenM: number;
  fuelBayCenterLatM: number;
  fuelBayHalfWidthM: number;
  fuelTaperLenM: number;
  fuelBrandName: string;
  fuelPriceLabel: string;
  isDragStrip?: boolean;
  forceStraightDragRun?: boolean;
}

const MAP_CONFIGS: Record<Drive3DMapId, MapBuildConfig> = {
  CIRCUIT: {
    id: 'CIRCUIT',
    label: 'Proving Ground Loop',
    shortLabel: 'Circuit',
    description: 'LHT 2-lane loop (LTV 100 · HTV 80) with fast straight & fuel bay',
    controlPoints: CIRCUIT_CONTROL_POINTS,
    sampleCount: 680,
    baseHalfWidth: 7.2,
    curbWidth: 0.85,
    baseBarrierHalfWidth: 10.6,
    lanesPerSide: 1,
    hasMedianDivider: false,
    medianHalfWidth: 0,
    defaultTrafficCount: 16,
    speedLimitLtvKmh: 100,
    speedLimitHtvKmh: 80,
    startTargetZ: 70,
    fuelStationTargetDistFromStartM: 125,
    fuelSide: -1,
    fuelBayHalfLenM: 18,
    fuelBayCenterLatM: 12.6,
    fuelBayHalfWidthM: 4.0,
    fuelTaperLenM: 32,
    fuelBrandName: 'APEX FUEL',
    fuelPriceLabel: '$1.49 / L',
  },
  MOUNTAIN: {
    id: 'MOUNTAIN',
    label: 'Infinite Alpine Pass',
    shortLabel: 'Mountain ∞',
    description: 'Endless random steep climbs, -18% descents (LTV 80 · HTV 60) & fuel stops',
    controlPoints: MOUNTAIN_CONTROL_POINTS,
    sampleCount: 860,
    baseHalfWidth: 6.8,
    curbWidth: 0.65,
    baseBarrierHalfWidth: 9.6,
    lanesPerSide: 1,
    hasMedianDivider: false,
    medianHalfWidth: 0,
    defaultTrafficCount: 12,
    speedLimitLtvKmh: 80,
    speedLimitHtvKmh: 60,
    startTargetZ: 145,
    fuelStationTargetDistFromStartM: 120,
    fuelSide: -1,
    fuelBayHalfLenM: 17,
    fuelBayCenterLatM: 12.0,
    fuelBayHalfWidthM: 3.9,
    fuelTaperLenM: 30,
    fuelBrandName: 'RIDGE PETRO',
    fuelPriceLabel: '$1.62 / L',
  },
  HIGHWAY: {
    id: 'HIGHWAY',
    label: 'Infinite 6-Lane Highway',
    shortLabel: 'Highway ∞',
    description: 'Endless random 3+3 divided expressway (LTV 120 · HTV 110) & service bays',
    controlPoints: HIGHWAY_CONTROL_POINTS,
    sampleCount: 960,
    baseHalfWidth: 11.95, // 1.15m median half + 3 x 3.6m lanes = 11.95m per side
    curbWidth: 0.65,
    baseBarrierHalfWidth: 14.9,
    lanesPerSide: 3,
    hasMedianDivider: true,
    medianHalfWidth: 1.15,
    defaultTrafficCount: 24,
    speedLimitLtvKmh: 120,
    speedLimitHtvKmh: 110,
    startTargetZ: 410,
    fuelStationTargetDistFromStartM: 210,
    fuelSide: -1,
    fuelBayHalfLenM: 22,
    fuelBayCenterLatM: 18.2,
    fuelBayHalfWidthM: 4.5,
    fuelTaperLenM: 42,
    fuelBrandName: 'EXPRESSWAY 24H',
    fuelPriceLabel: '$1.44 / L',
  },
  DRAG_STRIP: {
    id: 'DRAG_STRIP',
    label: 'Drag Strip & Return',
    shortLabel: 'Drag Strip',
    description: 'Flat 1.3 km straightaway for 0–100, 1/4 mile & 1/2 mile speed runs',
    controlPoints: DRAG_CONTROL_POINTS,
    sampleCount: 840,
    baseHalfWidth: 8.4,
    curbWidth: 0.6,
    baseBarrierHalfWidth: 11.6,
    lanesPerSide: 1,
    hasMedianDivider: false,
    medianHalfWidth: 0,
    defaultTrafficCount: 0,
    speedLimitLtvKmh: 0,
    speedLimitHtvKmh: 0,
    startTargetZ: 430,
    fuelStationTargetDistFromStartM: 130,
    fuelSide: -1,
    fuelBayHalfLenM: 18,
    fuelBayCenterLatM: 14.0,
    fuelBayHalfWidthM: 4.0,
    fuelTaperLenM: 32,
    fuelBrandName: 'NITRO PADDOCK',
    fuelPriceLabel: '100 OCT · $2.15',
    isDragStrip: true,
    forceStraightDragRun: true,
  },
};

export const DRIVE3D_MAP_ORDER: Drive3DMapId[] = ['CIRCUIT', 'MOUNTAIN', 'HIGHWAY', 'DRAG_STRIP'];

export interface TrackData {
  mapId: Drive3DMapId;
  meta: Drive3DMapMeta;
  samples: TrackSample[];
  totalLengthM: number;
  startIdx: number;
  curve: THREE.CatmullRomCurve3;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number; maxY: number };
}

const cachedTracks: Partial<Record<Drive3DMapId, TrackData>> = {};

function smoothStep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function circularDistM(a: number, b: number, total: number): number {
  const d = Math.abs(a - b) % total;
  return d > total * 0.5 ? total - d : d;
}

export function getTrackData(mapId: Drive3DMapId = 'CIRCUIT'): TrackData {
  const safeId: Drive3DMapId = MAP_CONFIGS[mapId] ? mapId : 'CIRCUIT';
  const existing = cachedTracks[safeId];
  if (existing) return existing;

  const cfg = MAP_CONFIGS[safeId];
  const n = cfg.sampleCount;

  const ctrl = cfg.controlPoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(ctrl, true, 'catmullrom', 0.45);
  const spacedPoints = curve.getSpacedPoints(n);
  const rawSamples = spacedPoints.slice(0, n);

  // Enforce laser-straight flat runway along x = 0, y = 0 for the Drag Strip straight
  if (cfg.forceStraightDragRun) {
    for (let i = 0; i < n; i++) {
      const p = rawSamples[i];
      if (Math.abs(p.x) < 28 && p.z <= 490 && p.z >= -900) {
        p.x = 0;
        p.y = 0;
      } else {
        p.y = 0;
      }
    }
  }

  let accumDist = 0;
  const dists: number[] = [0];
  for (let i = 1; i < n; i++) {
    accumDist += rawSamples[i].distanceTo(rawSamples[i - 1]);
    dists.push(accumDist);
  }
  const totalLengthM = accumDist + rawSamples[0].distanceTo(rawSamples[n - 1]);

  // Locate start index on the main west-side straight (x near 0, heading North -Z)
  let startIdx = 4;
  let bestStartScore = Infinity;
  for (let i = 0; i < n; i++) {
    const p = rawSamples[i];
    const next = rawSamples[(i + 1) % n];
    const dz = next.z - p.z;
    if (dz >= -0.01) continue; // must be heading North (-Z)
    const score = Math.abs(p.x) * 4 + Math.abs(p.z - cfg.startTargetZ);
    if (score < bestStartScore) {
      bestStartScore = score;
      startIdx = i;
    }
  }

  // Locate fuel station sample index at target distance ahead of start line
  const targetFuelDist = (dists[startIdx] + cfg.fuelStationTargetDistFromStartM) % totalLengthM;
  let fuelIdx = startIdx;
  let bestFuelScore = Infinity;
  for (let i = 0; i < n; i++) {
    const d = circularDistM(dists[i], targetFuelDist, totalLengthM);
    if (d < bestFuelScore) {
      bestFuelScore = d;
      fuelIdx = i;
    }
  }
  const fuelDistM = dists[fuelIdx];

  const samples: TrackSample[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let maxY = -Infinity;

  const extraRoadWidth = Math.max(
    0,
    cfg.fuelBayCenterLatM + cfg.fuelBayHalfWidthM - cfg.baseHalfWidth
  );
  const extraBarrierWidth = Math.max(
    0,
    cfg.fuelBayCenterLatM + cfg.fuelBayHalfWidthM + 2.6 - cfg.baseBarrierHalfWidth
  );

  for (let i = 0; i < n; i++) {
    const prev = rawSamples[(i - 1 + n) % n];
    const curr = rawSamples[i];
    const next = rawSamples[(i + 1) % n];

    minX = Math.min(minX, curr.x);
    maxX = Math.max(maxX, curr.x);
    minZ = Math.min(minZ, curr.z);
    maxZ = Math.max(maxZ, curr.z);
    maxY = Math.max(maxY, curr.y);

    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const dz = next.z - prev.z;
    const horizLen = Math.hypot(dx, dz) || 1;
    const len3 = Math.hypot(dx, dy, dz) || 1;

    const tx = dx / horizLen;
    const tz = dz / horizLen;
    const ty = dy / len3;

    // Right-hand normal in XZ plane when looking along (tx, tz):
    // In Three.js (+X right, -Z forward): F=(0,-1) -> R=(1,0) => nx = -tz, nz = tx
    const nx = -tz;
    const nz = tx;

    // Signed curvature estimation
    const v1x = curr.x - prev.x;
    const v1z = curr.z - prev.z;
    const v2x = next.x - curr.x;
    const v2z = next.z - curr.z;
    const l1 = Math.hypot(v1x, v1z) || 1;
    const l2 = Math.hypot(v2x, v2z) || 1;
    const cross = (v1x * v2z - v1z * v2x) / (l1 * l2);
    const segLen = (l1 + l2) * 0.5;
    const curvature = cross / Math.max(0.5, segLen);

    // Smoothly flare out shoulder & guardrail behind the roadside fuel station bay
    const dFuel = circularDistM(dists[i], fuelDistM, totalLengthM);
    let bayBlend = 0;
    if (dFuel <= cfg.fuelBayHalfLenM + 5) {
      bayBlend = 1;
    } else if (dFuel <= cfg.fuelBayHalfLenM + 5 + cfg.fuelTaperLenM) {
      bayBlend = smoothStep(
        1 - (dFuel - (cfg.fuelBayHalfLenM + 5)) / Math.max(1, cfg.fuelTaperLenM)
      );
    }

    const leftHalfWidth =
      cfg.baseHalfWidth + (cfg.fuelSide < 0 ? extraRoadWidth * bayBlend : 0);
    const rightHalfWidth =
      cfg.baseHalfWidth + (cfg.fuelSide > 0 ? extraRoadWidth * bayBlend : 0);
    const leftBarrierHalfWidth =
      cfg.baseBarrierHalfWidth + (cfg.fuelSide < 0 ? extraBarrierWidth * bayBlend : 0);
    const rightBarrierHalfWidth =
      cfg.baseBarrierHalfWidth + (cfg.fuelSide > 0 ? extraBarrierWidth * bayBlend : 0);

    samples.push({
      idx: i,
      x: curr.x,
      y: curr.y,
      z: curr.z,
      tx,
      ty,
      tz,
      nx,
      nz,
      halfWidth: cfg.baseHalfWidth,
      leftHalfWidth,
      rightHalfWidth,
      curbWidth: cfg.curbWidth,
      barrierHalfWidth: cfg.baseBarrierHalfWidth,
      leftBarrierHalfWidth,
      rightBarrierHalfWidth,
      medianHalfWidth: cfg.hasMedianDivider ? cfg.medianHalfWidth : 0,
      inFuelBay: bayBlend > 0.65,
      distFromStartM: dists[i],
      curvature,
    });
  }

  const fuelStation: FuelStationZone = {
    sampleIdx: fuelIdx,
    side: cfg.fuelSide,
    bayHalfLenM: cfg.fuelBayHalfLenM,
    bayCenterLatM: cfg.fuelBayCenterLatM,
    bayHalfWidthM: cfg.fuelBayHalfWidthM,
    taperLenM: cfg.fuelTaperLenM,
    brandName: cfg.fuelBrandName,
    priceLabel: cfg.fuelPriceLabel,
  };

  const meta: Drive3DMapMeta = {
    id: cfg.id,
    label: cfg.label,
    shortLabel: cfg.shortLabel,
    description: cfg.description,
    lanesPerSide: cfg.lanesPerSide,
    hasMedianDivider: cfg.hasMedianDivider,
    medianHalfWidth: cfg.medianHalfWidth,
    defaultTrafficCount: cfg.defaultTrafficCount,
    speedLimitLtvKmh: cfg.speedLimitLtvKmh,
    speedLimitHtvKmh: cfg.speedLimitHtvKmh,
    fuelStation,
    isDragStrip: cfg.isDragStrip,
    isInfinite: isInfiniteMap(cfg.id),
  };

  const data: TrackData = {
    mapId: safeId,
    meta,
    samples,
    totalLengthM,
    startIdx,
    curve,
    bounds: { minX, maxX, minZ, maxZ, maxY },
  };
  cachedTracks[safeId] = data;
  return data;
}

export function getDrive3DMapList(): Drive3DMapMeta[] {
  return DRIVE3D_MAP_ORDER.map((id) => getTrackData(id).meta);
}

export function getMapMeta(mapId: Drive3DMapId = 'CIRCUIT'): Drive3DMapMeta {
  return getTrackData(mapId).meta;
}

export function getLaneOffsetsForMap(mapId: Drive3DMapId = 'CIRCUIT'): {
  forward: number[];
  oncoming: number[];
} {
  if (mapId === 'HIGHWAY') {
    // Left-Hand Traffic (LHT):
    // 3 forward lanes on LEFT (-): idx 0 = fast overtaking lane near divider, 1 = middle, 2 = slow outer left
    // 3 oncoming lanes on RIGHT (+): idx 0 = fast inner right, 1 = middle, 2 = slow outer right
    return {
      forward: [-2.95, -6.55, -10.15],
      oncoming: [2.95, 6.55, 10.15],
    };
  }
  if (mapId === 'MOUNTAIN') {
    return {
      forward: [-3.15],
      oncoming: [3.15],
    };
  }
  if (mapId === 'DRAG_STRIP') {
    return {
      forward: [],
      oncoming: [],
    };
  }
  return {
    forward: [-3.35],
    oncoming: [3.35],
  };
}

export function getTrackStartPose(mapId: Drive3DMapId = 'CIRCUIT'): {
  x: number;
  y: number;
  z: number;
  yaw: number;
  idx: number;
  spawnLatM: number;
} {
  if (isInfiniteMap(mapId)) {
    return getInfiniteStartPose(mapId);
  }
  const { samples, startIdx } = getTrackData(mapId);
  const s = samples[startIdx];
  const yaw = Math.atan2(-s.tx, -s.tz);
  // Start inside the LEFT forward carriageway (middle lane on 3-lane LHT Highway)
  const spawnLatM = mapId === 'DRAG_STRIP' ? -3.2 : -2.8;
  return {
    x: s.x + s.nx * spawnLatM,
    y: s.y,
    z: s.z + s.nz * spawnLatM,
    yaw,
    idx: s.idx,
    spawnLatM,
  };
}

export function sampleTrackAtDistance(
  distM: number,
  mapId: Drive3DMapId = 'CIRCUIT'
): {
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  nx: number;
  nz: number;
  yaw: number;
  curvature: number;
} {
  if (isInfiniteMap(mapId)) {
    return sampleInfiniteTrackAtDistance(mapId, distM);
  }
  const { samples, totalLengthM } = getTrackData(mapId);
  const n = samples.length;
  const wrapped = ((distM % totalLengthM) + totalLengthM) % totalLengthM;
  const approxIdx = Math.floor((wrapped / totalLengthM) * n) % n;

  let idx = approxIdx;
  while (samples[idx].distFromStartM > wrapped && idx > 0) {
    idx--;
  }
  while (idx + 1 < n && samples[idx + 1].distFromStartM <= wrapped) {
    idx++;
  }

  const s0 = samples[idx];
  const s1 = samples[(idx + 1) % n];
  const d0 = s0.distFromStartM;
  const d1 = idx + 1 < n ? s1.distFromStartM : totalLengthM;
  const span = Math.max(0.01, d1 - d0);
  const t = Math.max(0, Math.min(1, (wrapped - d0) / span));

  const tx = s0.tx + (s1.tx - s0.tx) * t;
  const tz = s0.tz + (s1.tz - s0.tz) * t;
  const len = Math.hypot(tx, tz) || 1;
  const utx = tx / len;
  const utz = tz / len;

  return {
    x: s0.x + (s1.x - s0.x) * t,
    y: s0.y + (s1.y - s0.y) * t,
    z: s0.z + (s1.z - s0.z) * t,
    tx: utx,
    ty: s0.ty + (s1.ty - s0.ty) * t,
    tz: utz,
    nx: -utz,
    nz: utx,
    yaw: Math.atan2(-utx, -utz),
    curvature: s0.curvature + (s1.curvature - s0.curvature) * t,
  };
}

export function queryTrackPose(
  x: number,
  z: number,
  hintIdx = 0,
  mapId: Drive3DMapId = 'CIRCUIT'
): TrackQueryResult {
  if (isInfiniteMap(mapId)) {
    return queryInfiniteTrackPose(mapId, x, z, hintIdx || INFINITE_START_GLOBAL_IDX);
  }
  const { samples, totalLengthM, meta } = getTrackData(mapId);
  const n = samples.length;
  void INFINITE_CHUNK_LEN_M;

  let bestIdx = ((hintIdx % n) + n) % n;
  let bestDistSq = Infinity;

  const windowRadius = 42;
  for (let offset = -windowRadius; offset <= windowRadius; offset++) {
    const idx = (hintIdx + offset + n) % n;
    const s = samples[idx];
    const dx = x - s.x;
    const dz = z - s.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestIdx = idx;
    }
  }

  if (bestDistSq > 1200) {
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      const dx = x - s.x;
      const dz = z - s.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
  }

  const s = samples[bestIdx];
  const sNext = samples[(bestIdx + 1) % n];
  const sPrev = samples[(bestIdx - 1 + n) % n];

  const relX = x - s.x;
  const relZ = z - s.z;
  const along = relX * s.tx + relZ * s.tz;
  const segLen = Math.hypot(sNext.x - sPrev.x, sNext.z - sPrev.z) * 0.5 || 1;
  const frac = Math.max(-0.5, Math.min(0.5, along / segLen));

  const interpY =
    frac >= 0
      ? s.y + (sNext.y - s.y) * frac
      : s.y + (s.y - sPrev.y) * frac;

  const lateralOffsetM = relX * s.nx + relZ * s.nz;

  // Check fuel station pull-off parking zone
  const fs = meta.fuelStation;
  const fuelS = samples[fs.sampleIdx];
  const fdx = x - fuelS.x;
  const fdz = z - fuelS.z;
  const fuelAlong = fdx * fuelS.tx + fdz * fuelS.tz;
  const fuelLat = fdx * fuelS.nx + fdz * fuelS.nz;
  const signedBayCenter = fs.side * fs.bayCenterLatM;
  const inFuelStationZone =
    Math.abs(fuelAlong) <= fs.bayHalfLenM &&
    Math.abs(fuelLat - signedBayCenter) <= fs.bayHalfWidthM;
  const distToFuelStationM = circularDistM(s.distFromStartM, fuelS.distFromStartM, totalLengthM);

  const onAsphalt =
    inFuelStationZone ||
    (lateralOffsetM >= -s.leftHalfWidth && lateralOffsetM <= s.rightHalfWidth);
  const onCurb =
    !onAsphalt &&
    lateralOffsetM >= -(s.leftHalfWidth + s.curbWidth) &&
    lateralOffsetM <= s.rightHalfWidth + s.curbWidth;
  const offRoad = !onAsphalt && !onCurb;

  // Barrier collision check: outer left/right guardrails + central median divider
  const halfCarWidth = 0.95;
  let barrierPenetrationM = 0;
  let barrierNormalX = 0;
  let barrierNormalZ = 0;
  let hitMedianDivider = false;

  const leftLimit = -(s.leftBarrierHalfWidth - halfCarWidth);
  const rightLimit = s.rightBarrierHalfWidth - halfCarWidth;

  if (lateralOffsetM > rightLimit) {
    barrierPenetrationM = lateralOffsetM - rightLimit;
    barrierNormalX = -s.nx;
    barrierNormalZ = -s.nz;
  } else if (lateralOffsetM < leftLimit) {
    barrierPenetrationM = leftLimit - lateralOffsetM;
    barrierNormalX = s.nx;
    barrierNormalZ = s.nz;
  } else if (s.medianHalfWidth > 0) {
    const medianLimit = s.medianHalfWidth + halfCarWidth;
    if (Math.abs(lateralOffsetM) < medianLimit) {
      hitMedianDivider = true;
      const sign = lateralOffsetM >= 0 ? 1 : -1;
      barrierPenetrationM = medianLimit - Math.abs(lateralOffsetM);
      barrierNormalX = s.nx * sign;
      barrierNormalZ = s.nz * sign;
    }
  }

  return {
    nearestIdx: bestIdx,
    lateralOffsetM,
    groundY: interpY,
    slopeSin: s.ty,
    onAsphalt,
    onCurb,
    offRoad,
    inFuelStationZone,
    distToFuelStationM,
    hitMedianDivider,
    medianHalfWidth: s.medianHalfWidth,
    tx: s.tx,
    tz: s.tz,
    nx: s.nx,
    nz: s.nz,
    distFromStartM: s.distFromStartM,
    barrierPenetrationM,
    barrierNormalX,
    barrierNormalZ,
  };
}
