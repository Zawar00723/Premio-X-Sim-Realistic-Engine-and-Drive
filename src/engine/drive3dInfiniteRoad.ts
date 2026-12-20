import {
  Drive3DMapId,
  FuelStationZone,
  TrackQueryResult,
  TrackSample,
} from '../types/drive3d';

export const INFINITE_CHUNK_LEN_M = 240;
export const INFINITE_SAMPLE_STEP_M = 6;
export const INFINITE_CHUNK_SAMPLES = INFINITE_CHUNK_LEN_M / INFINITE_SAMPLE_STEP_M; // 40 samples per 240m chunk
export const INFINITE_START_GLOBAL_IDX = 12; // 72m inside chunk 0 heading North (-Z)

export type InfiniteMapId = 'HIGHWAY' | 'MOUNTAIN';

export function isInfiniteMap(mapId: Drive3DMapId): mapId is InfiniteMapId {
  return mapId === 'HIGHWAY' || mapId === 'MOUNTAIN';
}

type MountainPhase = 'INTRO' | 'CLIMB' | 'SUMMIT' | 'DESCENT' | 'FUEL_FLAT';

interface ChunkEndState {
  x: number;
  y: number;
  z: number;
  headingRad: number; // 0 = North (-Z), +PI/2 = East (+X)
  slope: number; // dy / ds_horiz
  curvature: number;
  mtnPhase: MountainPhase;
  mtnPhaseChunksLeft: number;
  chunksSinceFuel: number;
}

export interface InfiniteChunkData {
  mapId: InfiniteMapId;
  chunkIdx: number;
  samples: TrackSample[]; // length INFINITE_CHUNK_SAMPLES (40), covering [chunkStartDist, chunkEndDist)
  endSample: TrackSample; // exact boundary sample at start of chunkIdx + 1 for gapless 3D ribbon stitching!
  fuelStation: FuelStationZone | null;
  hasSteepDescent: boolean;
  hasSteepClimb: boolean;
  seed: number;
}

interface InfiniteRoadSpec {
  baseHalfWidth: number;
  curbWidth: number;
  baseBarrierHalfWidth: number;
  lanesPerSide: number;
  hasMedianDivider: boolean;
  medianHalfWidth: number;
  fuelSide: 1 | -1;
  fuelBayHalfLenM: number;
  fuelBayCenterLatM: number;
  fuelBayHalfWidthM: number;
  fuelTaperLenM: number;
  fuelBrandName: string;
  fuelPriceLabel: string;
}

export const INFINITE_SPECS: Record<InfiniteMapId, InfiniteRoadSpec> = {
  HIGHWAY: {
    baseHalfWidth: 11.95, // 1.15m median + 3 x 3.6m lanes per side
    curbWidth: 0.65,
    baseBarrierHalfWidth: 14.9,
    lanesPerSide: 3,
    hasMedianDivider: true,
    medianHalfWidth: 1.15,
    fuelSide: -1,
    fuelBayHalfLenM: 22,
    fuelBayCenterLatM: 18.2,
    fuelBayHalfWidthM: 4.5,
    fuelTaperLenM: 42,
    fuelBrandName: 'EXPRESSWAY 24H',
    fuelPriceLabel: '$1.44 / L',
  },
  MOUNTAIN: {
    baseHalfWidth: 6.8,
    curbWidth: 0.65,
    baseBarrierHalfWidth: 9.6,
    lanesPerSide: 1,
    hasMedianDivider: false,
    medianHalfWidth: 0,
    fuelSide: -1,
    fuelBayHalfLenM: 17,
    fuelBayCenterLatM: 12.0,
    fuelBayHalfWidthM: 3.9,
    fuelTaperLenM: 30,
    fuelBrandName: 'RIDGE PETRO',
    fuelPriceLabel: '$1.62 / L',
  },
};

interface InfiniteWorldState {
  seed: number;
  version: number;
  chunks: Map<number, InfiniteChunkData>;
  forwardEndStates: Map<number, ChunkEndState>; // end state AFTER chunk c (c >= -1)
  highestForwardChunk: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashChunkSeed(worldSeed: number, chunkIdx: number, salt: number): number {
  let h = (worldSeed ^ Math.imul(chunkIdx + 0x9e37, 0x85ebca6b) ^ Math.imul(salt, 0xc2b2ae35)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

function smoothStep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function makeDefaultOriginState(): ChunkEndState {
  return {
    x: 0,
    y: 0,
    z: 0,
    headingRad: 0, // Straight North (-Z)
    slope: 0,
    curvature: 0,
    mtnPhase: 'INTRO',
    mtnPhaseChunksLeft: 1,
    chunksSinceFuel: 0,
  };
}

function randomSeed32(): number {
  return ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0) || 13379;
}

const worlds: Record<InfiniteMapId, InfiniteWorldState> = {
  HIGHWAY: {
    seed: 240719,
    version: 1,
    chunks: new Map(),
    forwardEndStates: new Map([[-1, makeDefaultOriginState()]]),
    highestForwardChunk: -1,
  },
  MOUNTAIN: {
    seed: 883411,
    version: 1,
    chunks: new Map(),
    forwardEndStates: new Map([[-1, makeDefaultOriginState()]]),
    highestForwardChunk: -1,
  },
};

export function resetInfiniteRoad(mapId: InfiniteMapId, customSeed?: number): number {
  const nextSeed = customSeed != null ? (customSeed >>> 0) || 1 : randomSeed32();
  const prev = worlds[mapId];
  worlds[mapId] = {
    seed: nextSeed,
    version: prev.version + 1,
    chunks: new Map(),
    forwardEndStates: new Map([[-1, makeDefaultOriginState()]]),
    highestForwardChunk: -1,
  };
  return nextSeed;
}

export function getInfiniteRoadSeed(mapId: InfiniteMapId): number {
  return worlds[mapId].seed;
}

export function getInfiniteRoadVersion(mapId: InfiniteMapId): number {
  return worlds[mapId].version;
}

function makeSampleFromFrame(
  globalIdx: number,
  x: number,
  y: number,
  z: number,
  headingRad: number,
  slope: number,
  curvature: number,
  distFromStartM: number,
  spec: InfiniteRoadSpec,
  bayBlend: number
): TrackSample {
  const tx = Math.sin(headingRad);
  const tz = -Math.cos(headingRad);
  const ty = slope / Math.hypot(1, slope);
  const nx = -tz; // Right normal in XZ (+X when heading North -Z)
  const nz = tx;

  const extraRoadWidth = Math.max(
    0,
    spec.fuelBayCenterLatM + spec.fuelBayHalfWidthM - spec.baseHalfWidth
  );
  const extraBarrierWidth = Math.max(
    0,
    spec.fuelBayCenterLatM + spec.fuelBayHalfWidthM + 2.6 - spec.baseBarrierHalfWidth
  );

  const leftHalfWidth = spec.baseHalfWidth + (spec.fuelSide < 0 ? extraRoadWidth * bayBlend : 0);
  const rightHalfWidth = spec.baseHalfWidth + (spec.fuelSide > 0 ? extraRoadWidth * bayBlend : 0);
  const leftBarrierHalfWidth =
    spec.baseBarrierHalfWidth + (spec.fuelSide < 0 ? extraBarrierWidth * bayBlend : 0);
  const rightBarrierHalfWidth =
    spec.baseBarrierHalfWidth + (spec.fuelSide > 0 ? extraBarrierWidth * bayBlend : 0);

  return {
    idx: globalIdx,
    x,
    y,
    z,
    tx,
    ty,
    tz,
    nx,
    nz,
    halfWidth: spec.baseHalfWidth,
    leftHalfWidth,
    rightHalfWidth,
    curbWidth: spec.curbWidth,
    barrierHalfWidth: spec.baseBarrierHalfWidth,
    leftBarrierHalfWidth,
    rightBarrierHalfWidth,
    medianHalfWidth: spec.hasMedianDivider ? spec.medianHalfWidth : 0,
    inFuelBay: bayBlend > 0.65,
    distFromStartM,
    curvature,
  };
}

function buildNegativeStraightChunk(mapId: InfiniteMapId, chunkIdx: number): InfiniteChunkData {
  const world = worlds[mapId];
  const spec = INFINITE_SPECS[mapId];
  const samples: TrackSample[] = [];
  const baseGlobalIdx = chunkIdx * INFINITE_CHUNK_SAMPLES;
  const baseDist = chunkIdx * INFINITE_CHUNK_LEN_M;

  for (let i = 0; i < INFINITE_CHUNK_SAMPLES; i++) {
    const dist = baseDist + i * INFINITE_SAMPLE_STEP_M;
    samples.push(
      makeSampleFromFrame(baseGlobalIdx + i, 0, 0, -dist, 0, 0, 0, dist, spec, 0)
    );
  }
  const endDist = baseDist + INFINITE_CHUNK_LEN_M;
  const endSample = makeSampleFromFrame(
    baseGlobalIdx + INFINITE_CHUNK_SAMPLES,
    0,
    0,
    -endDist,
    0,
    0,
    0,
    endDist,
    spec,
    0
  );

  return {
    mapId,
    chunkIdx,
    samples,
    endSample,
    fuelStation: null,
    hasSteepDescent: false,
    hasSteepClimb: false,
    seed: world.seed,
  };
}

function computeBayBlendForLocalDist(localDistM: number, spec: InfiniteRoadSpec): number {
  const centerDistM = INFINITE_CHUNK_LEN_M * 0.5;
  const dFuel = Math.abs(localDistM - centerDistM);
  if (dFuel <= spec.fuelBayHalfLenM + 5) {
    return 1;
  }
  if (dFuel <= spec.fuelBayHalfLenM + 5 + spec.fuelTaperLenM) {
    return smoothStep(
      1 - (dFuel - (spec.fuelBayHalfLenM + 5)) / Math.max(1, spec.fuelTaperLenM)
    );
  }
  return 0;
}

function generateForwardChunk(mapId: InfiniteMapId, chunkIdx: number): InfiniteChunkData {
  const world = worlds[mapId];
  const spec = INFINITE_SPECS[mapId];
  const prev = world.forwardEndStates.get(chunkIdx - 1) ?? makeDefaultOriginState();
  const rng = mulberry32(hashChunkSeed(world.seed, chunkIdx, mapId === 'HIGHWAY' ? 11 : 37));

  let hasFuel = false;
  let targetSlope = 0;
  let targetCurv = 0;
  let nextPhase: MountainPhase = prev.mtnPhase;
  let nextPhaseLeft = prev.mtnPhaseChunksLeft;
  let nextSinceFuel = prev.chunksSinceFuel + 1;
  let sCurveSign = 0;
  let hasSteepDescent = false;
  let hasSteepClimb = false;

  if (mapId === 'HIGHWAY') {
    // Straight opening with a welcoming fuel stop in chunk 1 (~360m ahead), then every 8-10 chunks (~2.0km)
    if (chunkIdx === 0) {
      hasFuel = false;
      targetSlope = 0;
      targetCurv = 0;
      nextSinceFuel = 1;
    } else if (chunkIdx === 1) {
      hasFuel = true;
      targetSlope = 0;
      targetCurv = 0;
      nextSinceFuel = 0;
    } else if (prev.chunksSinceFuel >= 8 && (prev.chunksSinceFuel >= 10 || rng() < 0.45)) {
      hasFuel = true;
      targetSlope = 0;
      targetCurv = 0;
      nextSinceFuel = 0;
    } else {
      // Gently bounded heading so the expressway sweeps left & right forever without looping back on itself
      const headingBias = -prev.headingRad * 0.0022;
      const straightRoll = rng();
      if (straightRoll < 0.36) {
        targetCurv = headingBias * 0.5;
      } else {
        const amp = 0.0008 + rng() * 0.0018; // ~380m..1250m radius curves (fast highway feel!)
        const dir = rng() < 0.5 ? -1 : 1;
        targetCurv = Math.max(-0.0026, Math.min(0.0026, dir * amp + headingBias));
      }

      // Gentle rolling expressway grades (-4.5%..+4.5%), keep road above sea level
      if (prev.y < 1.5) {
        targetSlope = rng() < 0.5 ? 0 : 0.02 + rng() * 0.025;
      } else if (prev.y > 42) {
        targetSlope = -(0.022 + rng() * 0.022);
      } else {
        targetSlope = (rng() - 0.5) * 0.088;
      }
    }
  } else {
    // MOUNTAIN: Dramatic random alpine S-curves, hairpins, and SUSTAINED 480-720m climbs/plunges!
    if (chunkIdx === 0) {
      nextPhase = 'INTRO';
      nextPhaseLeft = 0;
      hasFuel = false;
      targetSlope = 0;
      targetCurv = 0;
      nextSinceFuel = 1;
    } else if (chunkIdx === 1) {
      // Scenic base fuel station right ahead after start!
      nextPhase = 'FUEL_FLAT';
      nextPhaseLeft = 0;
      hasFuel = true;
      targetSlope = 0;
      targetCurv = 0;
      nextSinceFuel = 0;
    } else {
      // Pick next mountain phase when current phase finishes
      if (prev.mtnPhaseChunksLeft <= 0) {
        if (prev.chunksSinceFuel >= 8 && prev.y < 135 && Math.abs(prev.slope) < 0.09) {
          nextPhase = 'FUEL_FLAT';
          nextPhaseLeft = 0;
          hasFuel = true;
          nextSinceFuel = 0;
        } else if (prev.mtnPhase === 'INTRO' || prev.mtnPhase === 'FUEL_FLAT') {
          nextPhase = 'CLIMB';
          nextPhaseLeft = 2 + (rng() < 0.55 ? 1 : 0); // 480-720m climb
        } else if (prev.mtnPhase === 'CLIMB') {
          if (prev.y >= 115 || rng() < 0.72) {
            nextPhase = 'SUMMIT';
            nextPhaseLeft = 0;
          } else {
            nextPhase = 'CLIMB';
            nextPhaseLeft = 1;
          }
        } else if (prev.mtnPhase === 'SUMMIT') {
          // Always follow summit ridge with an unmistakable sustained steep descent!
          nextPhase = 'DESCENT';
          nextPhaseLeft = 2 + (rng() < 0.7 ? 1 : 0); // 480-720m plunging downhill!
        } else {
          // Coming off a descent: flat fuel stop or valley rebound climb
          if (prev.chunksSinceFuel >= 6 && prev.y <= 60) {
            nextPhase = 'FUEL_FLAT';
            nextPhaseLeft = 0;
            hasFuel = true;
            nextSinceFuel = 0;
          } else {
            nextPhase = 'CLIMB';
            nextPhaseLeft = 2 + (rng() < 0.5 ? 1 : 0);
          }
        }
      } else {
        nextPhase = prev.mtnPhase;
        nextPhaseLeft = prev.mtnPhaseChunksLeft - 1;
      }

      // Compute slope target from mountain phase
      if (nextPhase === 'FUEL_FLAT') {
        targetSlope = 0;
        targetCurv = 0;
      } else if (nextPhase === 'CLIMB') {
        // Steep sustained +11% to +17% climb
        targetSlope = prev.y > 165 ? 0.06 : 0.115 + rng() * 0.055;
        hasSteepClimb = true;
      } else if (nextPhase === 'SUMMIT') {
        targetSlope = prev.y > 155 ? -0.02 : (rng() - 0.5) * 0.035;
      } else if (nextPhase === 'DESCENT') {
        // Sustained plunging -14% to -20% downhill where top gear builds runaway speed!
        if (prev.y < 14) {
          targetSlope = -0.05;
          nextPhaseLeft = 0;
        } else {
          targetSlope = -(0.145 + rng() * 0.055);
          hasSteepDescent = true;
        }
      } else {
        targetSlope = 0;
      }

      // Dramatic alpine S-curves & hairpins (stay loosely headed North so road never overlaps!)
      if (!hasFuel) {
        const headingBias = -prev.headingRad * 0.0055;
        const turnRoll = rng();
        if (turnRoll < 0.42) {
          // S-curve pair inside this single 240m chunk!
          sCurveSign = rng() < 0.5 ? -1 : 1;
          targetCurv = (0.0052 + rng() * 0.0046) * sCurveSign + headingBias * 0.3;
        } else {
          const amp = 0.0042 + rng() * 0.0064; // ~95m..240m radius corners & hairpins
          const dir = prev.headingRad > 0.65 ? -1 : prev.headingRad < -0.65 ? 1 : rng() < 0.5 ? -1 : 1;
          targetCurv = Math.max(-0.0112, Math.min(0.0112, dir * amp + headingBias));
        }
      }
    }
  }

  // Integrate samples smoothly across the 240m chunk
  const samples: TrackSample[] = [];
  let x = prev.x;
  let y = prev.y;
  let z = prev.z;
  let headingRad = prev.headingRad;
  let slope = prev.slope;
  let curvature = prev.curvature;

  const baseGlobalIdx = chunkIdx * INFINITE_CHUNK_SAMPLES;
  const baseDist = chunkIdx * INFINITE_CHUNK_LEN_M;

  for (let i = 0; i <= INFINITE_CHUNK_SAMPLES; i++) {
    const u = i / INFINITE_CHUNK_SAMPLES;
    const localDistM = i * INFINITE_SAMPLE_STEP_M;
    const bayBlend = hasFuel ? computeBayBlendForLocalDist(localDistM, spec) : 0;

    // Smooth slope transition over first 40% of chunk (stays steady for sustained steep run!)
    const sBlend = smoothStep(Math.min(1, u / 0.38));
    slope = prev.slope + (targetSlope - prev.slope) * sBlend;

    // Smooth horizontal curvature profile (zero kink across chunk boundaries!)
    if (sCurveSign !== 0) {
      // Classic sinusoidal S-bend (returns cleanly to 0 curvature at both ends)
      curvature = Math.sin(u * Math.PI * 2) * targetCurv;
    } else {
      const cBell = smoothStep(u / 0.3) * smoothStep((1 - u) / 0.3);
      const blendIn = smoothStep(Math.min(1, u / 0.35));
      curvature = prev.curvature * (1 - blendIn) + targetCurv * cBell;
    }
    if (hasFuel) {
      curvature *= smoothStep(1 - u / 0.15) * (i < 6 ? 1 : 0);
    }

    const s = makeSampleFromFrame(
      baseGlobalIdx + i,
      x,
      y,
      z,
      headingRad,
      slope,
      curvature,
      baseDist + localDistM,
      spec,
      bayBlend
    );

    if (i < INFINITE_CHUNK_SAMPLES) {
      samples.push(s);
      // Midpoint step forward by INFINITE_SAMPLE_STEP_M along road horizontal tangent
      headingRad += curvature * INFINITE_SAMPLE_STEP_M;
      // Soft clamp heading envelope to prevent self-intersection over very long drives
      const maxHeading = mapId === 'HIGHWAY' ? 1.08 : 1.25;
      if (headingRad > maxHeading) headingRad = maxHeading - 0.002;
      if (headingRad < -maxHeading) headingRad = -maxHeading + 0.002;
      const stepTx = Math.sin(headingRad);
      const stepTz = -Math.cos(headingRad);
      x += stepTx * INFINITE_SAMPLE_STEP_M;
      z += stepTz * INFINITE_SAMPLE_STEP_M;
      y = Math.max(0, y + slope * INFINITE_SAMPLE_STEP_M);
    } else {
      const endSample = s;
      const fuelStation: FuelStationZone | null = hasFuel
        ? {
            sampleIdx: baseGlobalIdx + Math.floor(INFINITE_CHUNK_SAMPLES * 0.5),
            side: spec.fuelSide,
            bayHalfLenM: spec.fuelBayHalfLenM,
            bayCenterLatM: spec.fuelBayCenterLatM,
            bayHalfWidthM: spec.fuelBayHalfWidthM,
            taperLenM: spec.fuelTaperLenM,
            brandName: spec.fuelBrandName,
            priceLabel: spec.fuelPriceLabel,
          }
        : null;

      world.forwardEndStates.set(chunkIdx, {
        x,
        y,
        z,
        headingRad,
        slope,
        curvature: hasFuel ? 0 : curvature * 0.25,
        mtnPhase: nextPhase,
        mtnPhaseChunksLeft: nextPhaseLeft,
        chunksSinceFuel: nextSinceFuel,
      });
      if (chunkIdx > world.highestForwardChunk) {
        world.highestForwardChunk = chunkIdx;
      }

      return {
        mapId,
        chunkIdx,
        samples,
        endSample,
        fuelStation,
        hasSteepDescent,
        hasSteepClimb,
        seed: world.seed,
      };
    }
  }

  // Unreachable fallback
  throw new Error('Failed to generate infinite chunk');
}

export function getInfiniteChunk(mapId: InfiniteMapId, chunkIdx: number): InfiniteChunkData {
  const world = worlds[mapId];
  const cached = world.chunks.get(chunkIdx);
  if (cached) return cached;

  if (chunkIdx < 0) {
    const neg = buildNegativeStraightChunk(mapId, chunkIdx);
    world.chunks.set(chunkIdx, neg);
    return neg;
  }

  // Generate sequentially from highest generated chunk so C1 state flows continuously forever
  for (let c = world.highestForwardChunk + 1; c <= chunkIdx; c++) {
    const built = generateForwardChunk(mapId, c);
    world.chunks.set(c, built);
  }
  return world.chunks.get(chunkIdx)!;
}

export function getInfiniteSampleByGlobalIdx(mapId: InfiniteMapId, globalIdx: number): TrackSample {
  const chunkIdx = Math.floor(globalIdx / INFINITE_CHUNK_SAMPLES);
  const localIdx = globalIdx - chunkIdx * INFINITE_CHUNK_SAMPLES;
  const chunk = getInfiniteChunk(mapId, chunkIdx);
  return chunk.samples[localIdx];
}

export function getInfiniteStartPose(mapId: InfiniteMapId): {
  x: number;
  y: number;
  z: number;
  yaw: number;
  idx: number;
  spawnLatM: number;
} {
  // Warm up chunks 0..5 right away so physics, traffic & mini-map have instant horizon
  getInfiniteChunk(mapId, 5);
  const s = getInfiniteSampleByGlobalIdx(mapId, INFINITE_START_GLOBAL_IDX);
  const yaw = Math.atan2(-s.tx, -s.tz);
  const spawnLatM = mapId === 'HIGHWAY' ? -6.55 : -2.8;
  return {
    x: s.x + s.nx * spawnLatM,
    y: s.y,
    z: s.z + s.nz * spawnLatM,
    yaw,
    idx: s.idx,
    spawnLatM,
  };
}

export function sampleInfiniteTrackAtDistance(
  mapId: InfiniteMapId,
  distM: number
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
  const fIdx = distM / INFINITE_SAMPLE_STEP_M;
  const idx0 = Math.floor(fIdx);
  const t = Math.max(0, Math.min(1, fIdx - idx0));
  const s0 = getInfiniteSampleByGlobalIdx(mapId, idx0);
  const s1 = getInfiniteSampleByGlobalIdx(mapId, idx0 + 1);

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

export function getNearestFuelStationAhead(
  mapId: InfiniteMapId,
  centerChunkIdx: number
): { chunk: InfiniteChunkData; fuelSample: TrackSample } | null {
  for (let offset = 0; offset <= 14; offset++) {
    const c = centerChunkIdx + offset;
    const ch = getInfiniteChunk(mapId, c);
    if (ch.fuelStation) {
      return {
        chunk: ch,
        fuelSample: getInfiniteSampleByGlobalIdx(mapId, ch.fuelStation.sampleIdx),
      };
    }
  }
  return null;
}

export function queryInfiniteTrackPose(
  mapId: InfiniteMapId,
  x: number,
  z: number,
  hintIdx = INFINITE_START_GLOBAL_IDX
): TrackQueryResult {
  const hintChunk = Math.floor(hintIdx / INFINITE_CHUNK_SAMPLES);
  // Ensure nearby chunks are loaded
  getInfiniteChunk(mapId, hintChunk + 3);
  getInfiniteChunk(mapId, hintChunk - 2);

  let bestIdx = hintIdx;
  let bestDistSq = Infinity;
  const windowRadius = 38;

  for (let offset = -windowRadius; offset <= windowRadius; offset++) {
    const idx = hintIdx + offset;
    const s = getInfiniteSampleByGlobalIdx(mapId, idx);
    const dx = x - s.x;
    const dz = z - s.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestIdx = idx;
    }
  }

  // Wide recovery scan across surrounding 8 chunks if player jumped far
  if (bestDistSq > 1400) {
    const minIdx = (hintChunk - 4) * INFINITE_CHUNK_SAMPLES;
    const maxIdx = (hintChunk + 5) * INFINITE_CHUNK_SAMPLES;
    for (let idx = minIdx; idx <= maxIdx; idx++) {
      const s = getInfiniteSampleByGlobalIdx(mapId, idx);
      const dx = x - s.x;
      const dz = z - s.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = idx;
      }
    }
  }

  const s = getInfiniteSampleByGlobalIdx(mapId, bestIdx);
  const sNext = getInfiniteSampleByGlobalIdx(mapId, bestIdx + 1);
  const sPrev = getInfiniteSampleByGlobalIdx(mapId, bestIdx - 1);

  const relX = x - s.x;
  const relZ = z - s.z;
  const along = relX * s.tx + relZ * s.tz;
  const segLen = Math.hypot(sNext.x - sPrev.x, sNext.z - sPrev.z) * 0.5 || 1;
  const frac = Math.max(-0.5, Math.min(0.5, along / segLen));

  const interpY =
    frac >= 0 ? s.y + (sNext.y - s.y) * frac : s.y + (s.y - sPrev.y) * frac;

  const lateralOffsetM = relX * s.nx + relZ * s.nz;

  // Check fuel station bay on current chunk (and report distance to nearest fuel station ahead or behind)
  const currChunkIdx = Math.floor(bestIdx / INFINITE_CHUNK_SAMPLES);
  let inFuelStationZone = false;
  let distToFuelStationM = 9999;

  for (let offset = -1; offset <= 12; offset++) {
    const ch = getInfiniteChunk(mapId, currChunkIdx + offset);
    if (!ch.fuelStation) continue;
    const fs = ch.fuelStation;
    const fuelS = getInfiniteSampleByGlobalIdx(mapId, fs.sampleIdx);
    const dM = Math.abs(fuelS.distFromStartM - s.distFromStartM);
    if (dM < distToFuelStationM) distToFuelStationM = dM;

    if (Math.abs(offset) <= 1) {
      const fdx = x - fuelS.x;
      const fdz = z - fuelS.z;
      const fuelAlong = fdx * fuelS.tx + fdz * fuelS.tz;
      const fuelLat = fdx * fuelS.nx + fdz * fuelS.nz;
      const signedBayCenter = fs.side * fs.bayCenterLatM;
      if (
        Math.abs(fuelAlong) <= fs.bayHalfLenM &&
        Math.abs(fuelLat - signedBayCenter) <= fs.bayHalfWidthM
      ) {
        inFuelStationZone = true;
      }
    }
  }

  const onAsphalt =
    inFuelStationZone ||
    (lateralOffsetM >= -s.leftHalfWidth && lateralOffsetM <= s.rightHalfWidth);
  const onCurb =
    !onAsphalt &&
    lateralOffsetM >= -(s.leftHalfWidth + s.curbWidth) &&
    lateralOffsetM <= s.rightHalfWidth + s.curbWidth;
  const offRoad = !onAsphalt && !onCurb;

  // Guardrail & central median barrier check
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
