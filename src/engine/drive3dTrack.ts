import * as THREE from 'three';
import { TrackQueryResult, TrackSample } from '../types/drive3d';

// Closed proving-ground & mountain highway loop (~1.95 km, 14m wide asphalt)
// Starts at (0, 0, 0) heading North (-Z) along a 420m main straight for 0-100 / top-speed runs,
// sweeping right, climbing into technical S-curves, tightening into a hairpin, and descending back.
const TRACK_CONTROL_POINTS: [number, number, number][] = [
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

const SAMPLE_COUNT = 680;
const ROAD_HALF_WIDTH = 7.2; // 14.4m wide 2-lane road + shoulders
const CURB_WIDTH = 0.85;
const BARRIER_HALF_WIDTH = 10.6; // guardrails outside grass runoff

export interface TrackData {
  samples: TrackSample[];
  totalLengthM: number;
  curve: THREE.CatmullRomCurve3;
}

let cachedTrackData: TrackData | null = null;

export function getTrackData(): TrackData {
  if (cachedTrackData) return cachedTrackData;

  const ctrl = TRACK_CONTROL_POINTS.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(ctrl, true, 'catmullrom', 0.45);
  const spacedPoints = curve.getSpacedPoints(SAMPLE_COUNT);
  // spacedPoints has SAMPLE_COUNT + 1 points where last == first
  const rawSamples = spacedPoints.slice(0, SAMPLE_COUNT);

  const samples: TrackSample[] = [];
  let accumDist = 0;

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prev = rawSamples[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const curr = rawSamples[i];
    const next = rawSamples[(i + 1) % SAMPLE_COUNT];

    if (i > 0) {
      accumDist += curr.distanceTo(rawSamples[i - 1]);
    }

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

    // Signed curvature estimation from prev->curr vs curr->next tangent change
    const v1x = curr.x - prev.x;
    const v1z = curr.z - prev.z;
    const v2x = next.x - curr.x;
    const v2z = next.z - curr.z;
    const l1 = Math.hypot(v1x, v1z) || 1;
    const l2 = Math.hypot(v2x, v2z) || 1;
    const cross = (v1x * v2z - v1z * v2x) / (l1 * l2);
    const segLen = (l1 + l2) * 0.5;
    const curvature = cross / Math.max(0.5, segLen);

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
      halfWidth: ROAD_HALF_WIDTH,
      curbWidth: CURB_WIDTH,
      barrierHalfWidth: BARRIER_HALF_WIDTH,
      distFromStartM: accumDist,
      curvature,
    });
  }

  const totalLengthM = accumDist + rawSamples[0].distanceTo(rawSamples[SAMPLE_COUNT - 1]);
  cachedTrackData = { samples, totalLengthM, curve };
  return cachedTrackData;
}

export function getTrackStartPose(): { x: number; y: number; z: number; yaw: number; idx: number } {
  const { samples } = getTrackData();
  // Start cleanly on the straight near idx 0..10
  const s = samples[4];
  // Tangent (tx, tz): heading yaw where forward = (-sin(yaw), -cos(yaw))
  const yaw = Math.atan2(-s.tx, -s.tz);
  return { x: s.x, y: s.y, z: s.z, yaw, idx: s.idx };
}

export function sampleTrackAtDistance(distM: number): {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  yaw: number;
  curvature: number;
} {
  const { samples, totalLengthM } = getTrackData();
  const n = samples.length;
  const wrapped = ((distM % totalLengthM) + totalLengthM) % totalLengthM;
  const approxIdx = Math.floor((wrapped / totalLengthM) * n) % n;

  // Walk to exact segment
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
    tz: utz,
    nx: -utz,
    nz: utx,
    yaw: Math.atan2(-utx, -utz),
    curvature: s0.curvature + (s1.curvature - s0.curvature) * t,
  };
}

export function queryTrackPose(x: number, z: number, hintIdx = 0): TrackQueryResult {
  const { samples } = getTrackData();
  const n = samples.length;

  // Fast local window search around hintIdx (±36 samples); fallback to global if far away
  let bestIdx = ((hintIdx % n) + n) % n;
  let bestDistSq = Infinity;

  const windowRadius = 38;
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

  // Fallback global search if car teleported or strayed far
  if (bestDistSq > 900) {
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
  // Projection along tangent for continuous height/offset interpolation
  const along = relX * s.tx + relZ * s.tz;
  const segLen = Math.hypot(sNext.x - sPrev.x, sNext.z - sPrev.z) * 0.5 || 1;
  const frac = Math.max(-0.5, Math.min(0.5, along / segLen));

  const interpY =
    frac >= 0
      ? s.y + (sNext.y - s.y) * frac
      : s.y + (s.y - sPrev.y) * frac;

  const lateralOffsetM = relX * s.nx + relZ * s.nz;
  const absLat = Math.abs(lateralOffsetM);

  const onAsphalt = absLat <= s.halfWidth;
  const onCurb = !onAsphalt && absLat <= s.halfWidth + s.curbWidth;
  const offRoad = !onAsphalt && !onCurb;

  // Barrier collision check (guardrails on both left & right shoulders)
  const barrierLimit = s.barrierHalfWidth - 0.95; // account for half car width
  let barrierPenetrationM = 0;
  let barrierNormalX = 0;
  let barrierNormalZ = 0;
  if (absLat > barrierLimit) {
    barrierPenetrationM = absLat - barrierLimit;
    const sign = lateralOffsetM >= 0 ? -1 : 1; // push back toward centerline
    barrierNormalX = s.nx * sign;
    barrierNormalZ = s.nz * sign;
  }

  return {
    nearestIdx: bestIdx,
    lateralOffsetM,
    groundY: interpY,
    slopeSin: s.ty,
    onAsphalt,
    onCurb,
    offRoad,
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
