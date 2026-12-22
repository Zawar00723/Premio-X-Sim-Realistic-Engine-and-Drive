import {
  Drive3DMapId,
  TrafficDriverBehavior,
  TrafficIntensity,
  TrafficVehicleClass,
  TrafficVehicleKind,
  TrafficVehicleState,
} from '../types/drive3d';
import { getLaneOffsetsForMap, getTrackData, sampleTrackAtDistance } from './drive3dTrack';
import {
  INFINITE_SAMPLE_STEP_M,
  INFINITE_START_GLOBAL_IDX,
  isInfiniteMap,
  queryInfiniteTrackPose,
} from './drive3dInfiniteRoad';

export interface PlayerTrafficSignals {
  flashActive: boolean;
  hornActive: boolean;
  playerYaw: number;
  playerTrackIdx?: number;
  playerSpeedMs?: number;
}

export interface TrafficSimOptions {
  intensity?: TrafficIntensity;
  maniacsPct?: number; // 0..100
  anchorTrackIdx?: number; // Spawn around player's current track index (e.g. mid-drive intensity change)
}

interface TrafficTemplate {
  kind: TrafficVehicleKind;
  vehicleClass: TrafficVehicleClass;
  colorHex: number;
  lengthM: number;
  widthM: number;
  heightM: number;
}

// Balanced 16-slot archetype cycle:
// - Right-most lane (idx 0, fast): SEDAN, COUPE, SUV
// - Middle lane (idx 1, medium): COACH, COMPACT, PICKUP, VAN
// - Far-left lane (idx 2, slow): TRUCK (6-wheel heavy box truck)
const TRAFFIC_TEMPLATES: TrafficTemplate[] = [
  { kind: 'SEDAN', vehicleClass: 'LTV', colorHex: 0xd8dee9, lengthM: 4.6, widthM: 1.8, heightM: 1.44 },
  { kind: 'TRUCK', vehicleClass: 'HTV', colorHex: 0x334155, lengthM: 8.8, widthM: 2.45, heightM: 3.35 },
  { kind: 'COACH', vehicleClass: 'HTV', colorHex: 0x0284c7, lengthM: 9.4, widthM: 2.45, heightM: 3.15 },
  { kind: 'COUPE', vehicleClass: 'LTV', colorHex: 0xc81e1e, lengthM: 4.42, widthM: 1.88, heightM: 1.3 },
  { kind: 'COMPACT', vehicleClass: 'LTV', colorHex: 0x3b82f6, lengthM: 3.75, widthM: 1.66, heightM: 1.48 },
  { kind: 'TRUCK', vehicleClass: 'HTV', colorHex: 0x991b1b, lengthM: 8.8, widthM: 2.45, heightM: 3.35 },
  { kind: 'SUV', vehicleClass: 'LTV', colorHex: 0x1f2937, lengthM: 4.82, widthM: 1.94, heightM: 1.74 },
  { kind: 'COMPACT', vehicleClass: 'LTV', colorHex: 0x10b981, lengthM: 3.75, widthM: 1.66, heightM: 1.48 },
  { kind: 'SEDAN', vehicleClass: 'LTV', colorHex: 0x475569, lengthM: 4.64, widthM: 1.82, heightM: 1.45 },
  { kind: 'TRUCK', vehicleClass: 'HTV', colorHex: 0xb45309, lengthM: 8.8, widthM: 2.45, heightM: 3.35 },
  { kind: 'PICKUP', vehicleClass: 'HTV', colorHex: 0x1d4ed8, lengthM: 5.45, widthM: 2.0, heightM: 1.88 },
  { kind: 'VAN', vehicleClass: 'HTV', colorHex: 0xf1f5f9, lengthM: 5.32, widthM: 1.96, heightM: 2.16 },
  { kind: 'COUPE', vehicleClass: 'LTV', colorHex: 0xd97706, lengthM: 4.44, widthM: 1.88, heightM: 1.31 },
  { kind: 'COACH', vehicleClass: 'HTV', colorHex: 0x059669, lengthM: 9.4, widthM: 2.45, heightM: 3.15 },
  { kind: 'SEDAN', vehicleClass: 'LTV', colorHex: 0x1e3a8a, lengthM: 4.62, widthM: 1.82, heightM: 1.44 },
  { kind: 'TRUCK', vehicleClass: 'HTV', colorHex: 0x166534, lengthM: 8.8, widthM: 2.45, heightM: 3.35 },
];

const BASE_BEHAVIOR_CYCLE: TrafficDriverBehavior[] = [
  'DISCIPLINED',
  'DISCIPLINED',
  'SPEEDER',
  'DISCIPLINED',
  'SLOW_CRUISER',
  'STUBBORN',
  'DISCIPLINED',
  'SPEEDER',
  'SLOW_CRUISER',
  'DISCIPLINED',
  'AGGRESSIVE',
  'DISCIPLINED',
];

export const TRAFFIC_VEHICLE_COUNT = 44;

const INTENSITY_SCALE: Record<TrafficIntensity, number> = {
  LOW: 0.55,
  NORMAL: 1.0,
  HEAVY: 1.45,
  RUSH: 1.85,
};

// Track previous player position per map tick to estimate player speed accurately
let lastPlayerX = NaN;
let lastPlayerZ = NaN;
let estPlayerSpeedMs = 0;
let lastPlayerHintIdx = INFINITE_START_GLOBAL_IDX;

export function getTrafficCountForMap(
  mapId: Drive3DMapId,
  intensity: TrafficIntensity = 'NORMAL'
): number {
  const { meta } = getTrackData(mapId);
  if (meta.defaultTrafficCount <= 0) return 0;
  const scaled = Math.round(meta.defaultTrafficCount * (INTENSITY_SCALE[intensity] ?? 1.0));
  return Math.max(4, Math.min(TRAFFIC_VEHICLE_COUNT, scaled));
}

/**
 * Left-Hand-Traffic (LHT) 3-lane highway home lane mapping:
 *   laneIdx = 2 (far left, slowest):  TRUCK (heavy box trucks)
 *   laneIdx = 1 (middle):             COACH, COMPACT (small low-power cars), VAN, PICKUP
 *   laneIdx = 0 (right-most, fast):   SEDAN, COUPE, SUV (high-power cars)
 */
function getHomeLaneIndex(
  mapId: Drive3DMapId,
  kind: TrafficVehicleKind,
  laneCount: number
): number {
  if (laneCount <= 1) return 0;
  if (mapId === 'HIGHWAY' && laneCount >= 3) {
    if (kind === 'TRUCK') return 2; // far-left slowest lane
    if (kind === 'COACH' || kind === 'COMPACT' || kind === 'VAN' || kind === 'PICKUP') return 1; // middle lane
    return 0; // right-most fast lane near median divider (SEDAN, COUPE, SUV)
  }
  return laneCount - 1;
}

function resolveBehavior(
  kind: TrafficVehicleKind,
  vehicleClass: TrafficVehicleClass,
  seed: number,
  maniacsPct: number
): TrafficDriverBehavior {
  const clampedPct = Math.max(0, Math.min(100, maniacsPct));
  const maniacRoll = (seed * 73 + 19) % 100;
  const isManiacEligible =
    kind !== 'TRUCK' && kind !== 'COACH' ? true : clampedPct >= 90;
  if (isManiacEligible && maniacRoll < clampedPct) {
    return 'MANIAC';
  }

  let behavior: TrafficDriverBehavior = BASE_BEHAVIOR_CYCLE[seed % BASE_BEHAVIOR_CYCLE.length];
  if ((kind === 'TRUCK' || kind === 'COACH') && (behavior === 'SPEEDER' || behavior === 'AGGRESSIVE')) {
    behavior = 'DISCIPLINED';
  } else if (kind === 'COMPACT' && behavior === 'AGGRESSIVE') {
    behavior = 'DISCIPLINED';
  } else if (vehicleClass === 'HTV' && behavior === 'SPEEDER' && seed % 3 !== 0) {
    behavior = 'DISCIPLINED';
  }
  return behavior;
}

function computeNpcTargetKmh(
  mapId: Drive3DMapId,
  kind: TrafficVehicleKind,
  vehicleClass: TrafficVehicleClass,
  behavior: TrafficDriverBehavior,
  laneIdx: number,
  seed: number
): number {
  const { meta } = getTrackData(mapId);
  const limitKmh =
    vehicleClass === 'HTV' ? meta.speedLimitHtvKmh || 80 : meta.speedLimitLtvKmh || 100;
  const jitter = ((seed * 37) % 13) - 6;

  // Strict highway lane-tier cruising speeds matching user brief
  if (mapId === 'HIGHWAY') {
    if (behavior === 'MANIAC') {
      const maniacMult = kind === 'TRUCK' || kind === 'COACH' ? 1.28 : kind === 'COMPACT' ? 1.28 : 1.46;
      return Math.max(92, limitKmh * maniacMult + jitter * 1.1);
    }
    if (kind === 'TRUCK') {
      return Math.max(58, Math.min(82, 70 + jitter * 0.85)); // Slowest far-left lane: ~64–76 km/h
    }
    if (kind === 'COACH') {
      return Math.max(76, Math.min(96, 87 + jitter * 0.75)); // Middle lane: ~82–92 km/h
    }
    if (kind === 'COMPACT') {
      return Math.max(76, Math.min(98, 88 + jitter * 0.85)); // Middle lane: ~82–94 km/h
    }
    if (kind === 'VAN' || kind === 'PICKUP') {
      return Math.max(78, Math.min(100, 90 + jitter * 0.8)); // Middle lane: ~84–96 km/h
    }
    // Right-most fast lane: SEDAN, COUPE, SUV
    const fastBase = behavior === 'SPEEDER' ? 128 : behavior === 'AGGRESSIVE' ? 132 : behavior === 'SLOW_CRUISER' ? 108 : 118;
    return Math.max(100, fastBase + jitter * 0.9);
  }

  // Circuit / Mountain speeds
  if (behavior === 'MANIAC') {
    return Math.max(66, limitKmh * (vehicleClass === 'HTV' ? 1.26 : 1.42) + jitter);
  }
  if (behavior === 'DISCIPLINED') {
    const laneTrim = laneIdx === 0 ? 1.0 : laneIdx === 1 ? 0.94 : 0.86;
    return Math.max(40, limitKmh * laneTrim + jitter * 0.45);
  }
  if (behavior === 'SPEEDER') {
    const mult = vehicleClass === 'HTV' ? 1.1 : 1.18;
    return Math.max(50, limitKmh * mult + jitter);
  }
  if (behavior === 'SLOW_CRUISER') {
    return Math.max(36, limitKmh * 0.77 + jitter * 0.55);
  }
  if (behavior === 'STUBBORN') {
    return Math.max(42, limitKmh * 0.88 + jitter * 0.4);
  }
  return Math.max(48, limitKmh * (vehicleClass === 'HTV' ? 1.08 : 1.2) + jitter);
}

export function applyTrafficManiacRatio(
  vehicles: TrafficVehicleState[],
  mapId: Drive3DMapId,
  maniacsPct: number
): void {
  const lanes = getLaneOffsetsForMap(mapId);
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    const lanePool = v.direction === 1 ? lanes.forward : lanes.oncoming;
    const homeIdx = getHomeLaneIndex(mapId, v.kind, lanePool.length);
    const nextBehavior = resolveBehavior(v.kind, v.vehicleClass, v.id, maniacsPct);
    v.behavior = nextBehavior;
    const nextKmh = computeNpcTargetKmh(mapId, v.kind, v.vehicleClass, nextBehavior, homeIdx, v.id);
    v.targetSpeedMs = nextKmh / 3.6;
    if (nextBehavior === 'MANIAC') {
      v.laneChangeCooldownSec = Math.min(v.laneChangeCooldownSec ?? 1.5, 0.8 + (v.id % 3) * 0.45);
    } else if (mapId === 'HIGHWAY' && lanePool.length >= 3) {
      // Gently guide reformed maniacs back to their proper class lane
      v.baseLaneOffsetM = lanePool[homeIdx];
      v.targetLaneOffsetM = lanePool[homeIdx];
    }
  }
}

export function createInitialTrafficVehicles(
  mapId: Drive3DMapId = 'CIRCUIT',
  options?: TrafficSimOptions
): TrafficVehicleState[] {
  const hasAnchor =
    options?.anchorTrackIdx != null && Number.isFinite(options.anchorTrackIdx);
  const intensity: TrafficIntensity = options?.intensity ?? 'NORMAL';
  const maniacsPct = options?.maniacsPct ?? 25;

  const { samples, totalLengthM, startIdx } = getTrackData(mapId);
  const infinite = isInfiniteMap(mapId);
  const anchorIdx = hasAnchor
    ? Math.round(options!.anchorTrackIdx!)
    : infinite
    ? INFINITE_START_GLOBAL_IDX
    : startIdx;

  if (hasAnchor) {
    lastPlayerHintIdx = anchorIdx;
  } else {
    lastPlayerX = NaN;
    lastPlayerZ = NaN;
    estPlayerSpeedMs = 0;
    lastPlayerHintIdx = INFINITE_START_GLOBAL_IDX;
  }

  const count = getTrafficCountForMap(mapId, intensity);
  if (count <= 0) return [];

  const lanes = getLaneOffsetsForMap(mapId);
  if (lanes.forward.length === 0 && lanes.oncoming.length === 0) return [];

  const wrappedAnchorIdx =
    samples.length > 0 ? ((anchorIdx % samples.length) + samples.length) % samples.length : 0;
  const startDist = infinite
    ? anchorIdx * INFINITE_SAMPLE_STEP_M
    : samples[wrappedAnchorIdx].distFromStartM;
  const list: TrafficVehicleState[] = [];

  for (let i = 0; i < count; i++) {
    const tpl = TRAFFIC_TEMPLATES[i % TRAFFIC_TEMPLATES.length];
    const isForwardLane = i % 2 === 0;
    const direction: 1 | -1 = isForwardLane ? 1 : -1;
    const lanePool = isForwardLane ? lanes.forward : lanes.oncoming;

    const behavior = resolveBehavior(tpl.kind, tpl.vehicleClass, i, maniacsPct);
    const homeIdx = getHomeLaneIndex(mapId, tpl.kind, lanePool.length);

    let laneIdx = homeIdx;
    if (mapId === 'HIGHWAY' && lanePool.length >= 3) {
      // Maniacs start scattered across all lanes; disciplined vehicles respect strict lane tiers
      if (behavior === 'MANIAC') {
        laneIdx = i % lanePool.length;
      } else {
        laneIdx = homeIdx;
      }
    } else {
      laneIdx = Math.floor(i / 2) % lanePool.length;
    }

    const laneOffsetM = lanePool[laneIdx];
    const targetKmh = computeNpcTargetKmh(mapId, tpl.kind, tpl.vehicleClass, behavior, homeIdx, i);

    const slotFrac = (i + 0.5) / count;
    const clearMargin = mapId === 'HIGHWAY' ? 75 : 65;
    const spanDist = infinite ? Math.max(760, count * 22) : totalLengthM - clearMargin - 55;
    const rawDist = startDist + clearMargin + slotFrac * spanDist;
    const trackDistM = infinite
      ? rawDist
      : ((rawDist % totalLengthM) + totalLengthM) % totalLengthM;

    const pose = sampleTrackAtDistance(trackDistM, mapId);
    const speedMs = targetKmh / 3.6;
    const yaw = direction === 1 ? pose.yaw : pose.yaw + Math.PI;

    list.push({
      id: i,
      kind: tpl.kind,
      vehicleClass: tpl.vehicleClass,
      behavior,
      colorHex: tpl.colorHex,
      trackDistM,
      laneOffsetM,
      targetLaneOffsetM: laneOffsetM,
      baseLaneOffsetM: lanePool[homeIdx],
      direction,
      speedMs,
      targetSpeedMs: speedMs,
      x: pose.x + pose.nx * laneOffsetM,
      y: pose.y,
      z: pose.z + pose.nz * laneOffsetM,
      yaw,
      lengthM: tpl.lengthM,
      widthM: tpl.widthM,
      heightM: tpl.heightM,
      wheelSpinRad: 0,
      braking: false,
      hitCooldownSec: 0,
      yieldingTimerSec: 0,
      yieldCooldownSec: 0,
      signalSide: 0,
      roadPitchRad: Math.asin(Math.max(-0.3, Math.min(0.3, pose.ty * direction))),
      brakePitchRad: 0,
      hazardOn: false,
      laneChangeCooldownSec:
        behavior === 'MANIAC' ? 0.9 + (i % 4) * 0.45 : 1.5 + (i % 7) * 1.15,
      speedWobblePhase: i * 1.37,
    });
  }

  return list;
}

function closestLaneIndex(lanePool: number[], lat: number): number {
  let best = 0;
  let bestDiff = Math.abs(lanePool[0] - lat);
  for (let idx = 1; idx < lanePool.length; idx++) {
    const d = Math.abs(lanePool[idx] - lat);
    if (d < bestDiff) {
      bestDiff = d;
      best = idx;
    }
  }
  return best;
}

function isLaneClearAt(
  vehicles: TrafficVehicleState[],
  selfIdx: number,
  targetLat: number,
  minAheadM: number,
  minBehindM: number,
  totalLengthM: number,
  infinite: boolean,
  playerAheadInfo?: { ahead: number; side: number; halfWidth: number }
): boolean {
  const self = vehicles[selfIdx];
  for (let j = 0; j < vehicles.length; j++) {
    if (j === selfIdx) continue;
    const o = vehicles[j];
    if (o.direction !== self.direction) continue;
    const widthPad = Math.max(1.85, (self.widthM + o.widthM) * 0.5 + 0.25);
    if (
      Math.abs(o.targetLaneOffsetM - targetLat) > widthPad &&
      Math.abs(o.laneOffsetM - targetLat) > widthPad
    ) {
      continue;
    }
    let delta = (o.trackDistM - self.trackDistM) * self.direction;
    if (!infinite) {
      if (delta > totalLengthM * 0.5) delta -= totalLengthM;
      if (delta < -totalLengthM * 0.5) delta += totalLengthM;
    }
    const lenHalfSum = (self.lengthM + o.lengthM) * 0.5;
    const effAhead = Math.max(minAheadM, lenHalfSum + 5.0);
    const effBehind = Math.max(minBehindM, lenHalfSum + 4.0);
    if (delta > -effBehind && delta < effAhead) {
      return false;
    }
  }
  // Never merge directly onto the player car
  if (playerAheadInfo) {
    const laneDiffToPlayer = Math.abs(targetLat - (self.laneOffsetM + playerAheadInfo.side));
    if (
      laneDiffToPlayer < playerAheadInfo.halfWidth &&
      playerAheadInfo.ahead > -(self.lengthM * 0.5 + 8) &&
      playerAheadInfo.ahead < self.lengthM * 0.5 + 16
    ) {
      return false;
    }
  }
  return true;
}

function isOncomingClear(
  vehicles: TrafficVehicleState[],
  selfIdx: number,
  clearDistM: number,
  totalLengthM: number,
  infinite: boolean
): boolean {
  const self = vehicles[selfIdx];
  for (let j = 0; j < vehicles.length; j++) {
    if (j === selfIdx) continue;
    const o = vehicles[j];
    if (o.direction === self.direction) continue;
    let delta = (o.trackDistM - self.trackDistM) * self.direction;
    if (!infinite) {
      if (delta > totalLengthM * 0.5) delta -= totalLengthM;
      if (delta < -totalLengthM * 0.5) delta += totalLengthM;
    }
    if (delta > -14 && delta < clearDistM) {
      return false;
    }
  }
  return true;
}

export function stepTrafficVehicles(
  vehicles: TrafficVehicleState[],
  playerX: number,
  playerZ: number,
  dtSec: number,
  mapId: Drive3DMapId = 'CIRCUIT',
  signals?: PlayerTrafficSignals
): void {
  if (vehicles.length === 0) return;

  const { totalLengthM, meta } = getTrackData(mapId);
  const infinite = isInfiniteMap(mapId);
  const lanes = getLaneOffsetsForMap(mapId);
  const clampedDt = Math.min(0.05, Math.max(0.001, dtSec));
  const n = vehicles.length;
  const flashActive = Boolean(signals?.flashActive);
  const hornActive = Boolean(signals?.hornActive);

  let playerDistM = 0;
  if (infinite) {
    const hintIdx =
      signals?.playerTrackIdx != null && Number.isFinite(signals.playerTrackIdx)
        ? Math.round(signals.playerTrackIdx)
        : lastPlayerHintIdx;
    const pq = queryInfiniteTrackPose(mapId, playerX, playerZ, hintIdx);
    lastPlayerHintIdx = pq.nearestIdx;
    playerDistM = Number.isFinite(pq.distFromStartM)
      ? pq.distFromStartM
      : hintIdx * INFINITE_SAMPLE_STEP_M;
  }

  // Estimate player road speed cleanly from frame delta (or authoritative speed when provided)
  if (signals?.playerSpeedMs != null && Number.isFinite(signals.playerSpeedMs)) {
    const instSpd = Math.min(115, Math.max(0, signals.playerSpeedMs));
    estPlayerSpeedMs += (instSpd - estPlayerSpeedMs) * Math.min(1, 14 * clampedDt);
  } else if (Number.isFinite(lastPlayerX) && Number.isFinite(lastPlayerZ)) {
    const stepD = Math.hypot(playerX - lastPlayerX, playerZ - lastPlayerZ);
    if (stepD < 120) {
      const instSpd = Math.min(115, stepD / clampedDt);
      estPlayerSpeedMs += (instSpd - estPlayerSpeedMs) * Math.min(1, 10 * clampedDt);
    }
  }
  lastPlayerX = playerX;
  lastPlayerZ = playerZ;

  for (let i = 0; i < n; i++) {
    const v = vehicles[i];
    const isManiac = v.behavior === 'MANIAC';
    if (v.hitCooldownSec > 0) v.hitCooldownSec = Math.max(0, v.hitCooldownSec - clampedDt);
    if (v.yieldCooldownSec > 0) v.yieldCooldownSec = Math.max(0, v.yieldCooldownSec - clampedDt);
    const curLaneCooldown = Math.max(0, (v.laneChangeCooldownSec ?? 0) - clampedDt);
    v.laneChangeCooldownSec = curLaneCooldown;
    const wobblePhase = (v.speedWobblePhase ?? i * 1.3) + clampedDt * (0.28 + (i % 5) * 0.05);
    v.speedWobblePhase = wobblePhase;

    if (v.yieldingTimerSec > 0) {
      v.yieldingTimerSec = Math.max(0, v.yieldingTimerSec - clampedDt);
      if (v.yieldingTimerSec === 0) {
        if (Math.abs(v.targetLaneOffsetM - v.laneOffsetM) < 0.25) {
          v.signalSide = 0;
        }
        if (!meta.hasMedianDivider) {
          v.targetLaneOffsetM = v.baseLaneOffsetM;
        }
      }
    }

    const poseNow = sampleTrackAtDistance(v.trackDistM, mapId);
    const lanePool = v.direction === 1 ? lanes.forward : lanes.oncoming;
    const homeIdx = getHomeLaneIndex(mapId, v.kind, lanePool.length);

    // ── Check Lead NPC in Same Lane ──
    let minGapM = 999;
    let leadSpeed = v.targetSpeedMs;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const other = vehicles[j];
      if (other.direction !== v.direction) continue;
      const nearCurLane = Math.abs(other.laneOffsetM - v.laneOffsetM) < 2.1;
      const nearTargetLane = Math.abs(other.laneOffsetM - v.targetLaneOffsetM) < 1.95;
      if (!nearCurLane && !nearTargetLane) continue;
      let delta = (other.trackDistM - v.trackDistM) * v.direction;
      if (!infinite && delta < 0) delta += totalLengthM;
      const effGap = delta - (v.lengthM * 0.5 + other.lengthM * 0.5);
      if (delta > 0.5 && effGap < minGapM) {
        minGapM = Math.max(0.2, effGap);
        leadSpeed = other.speedMs;
      }
    }

    // ── Check Player Car Ahead (Anti-ramming braking curve) ──
    const dxP = playerX - v.x;
    const dzP = playerZ - v.z;
    const fwdX = -Math.sin(poseNow.yaw + (v.direction === -1 ? Math.PI : 0));
    const fwdZ = -Math.cos(poseNow.yaw + (v.direction === -1 ? Math.PI : 0));
    const rightX = -fwdZ;
    const rightZ = fwdX;
    const playerAhead = dxP * fwdX + dzP * fwdZ;
    const playerSide = dxP * rightX + dzP * rightZ;
    const stopDetectRangeM = Math.max(60, (v.speedMs * v.speedMs) / 8.8 + 38);
    const playerTrackDistSq = dxP * dxP + dzP * dzP;
    const playerRelLatCur = Math.abs(playerSide);
    const playerHeadingMatches =
      signals?.playerYaw != null
        ? Math.cos(signals.playerYaw - (poseNow.yaw + (v.direction === -1 ? Math.PI : 0))) > 0.25
        : true;
    const effPlayerSpeed = playerHeadingMatches ? estPlayerSpeedMs : 0;

    const playerInMyPath =
      playerTrackDistSq < stopDetectRangeM * stopDetectRangeM &&
      playerAhead > 1.2 &&
      playerAhead < stopDetectRangeM &&
      playerRelLatCur < Math.max(2.55, v.widthM * 0.5 + 1.15);

    const playerInfoForLane =
      playerTrackDistSq < 115 * 115
        ? { ahead: playerAhead, side: playerSide, halfWidth: Math.max(2.35, v.widthM * 0.5 + 1.0) }
        : undefined;

    const stopClearanceM = v.lengthM * 0.5 + 5.8;
    const playerIsSlowOrStopped =
      playerInMyPath && effPlayerSpeed < Math.max(4.5, v.targetSpeedMs * 0.78);

    // ── 1. Dodge / Pass Stopped or Slow Player ──
    if (playerIsSlowOrStopped && playerAhead < Math.max(48, v.speedMs * 2.4)) {
      if (meta.hasMedianDivider && lanePool.length >= 2) {
        const curIdx = closestLaneIndex(lanePool, v.targetLaneOffsetM);
        const dodgeCandidates: { idx: number; dir: -1 | 1 }[] = [];
        if (v.direction === 1) {
          if (curIdx > 0) dodgeCandidates.push({ idx: curIdx - 1, dir: 1 });
          if (curIdx < lanePool.length - 1) dodgeCandidates.push({ idx: curIdx + 1, dir: -1 });
        } else {
          if (curIdx > 0) dodgeCandidates.push({ idx: curIdx - 1, dir: -1 });
          if (curIdx < lanePool.length - 1) dodgeCandidates.push({ idx: curIdx + 1, dir: 1 });
        }
        for (const c of dodgeCandidates) {
          const candLat = lanePool[c.idx];
          if (
            isLaneClearAt(
              vehicles,
              i,
              candLat,
              isManiac ? 14 : 24,
              isManiac ? 9 : 15,
              totalLengthM,
              infinite,
              playerInfoForLane
            )
          ) {
            v.targetLaneOffsetM = candLat;
            v.signalSide = c.dir;
            v.yieldingTimerSec = isManiac ? 1.8 : 3.2;
            v.laneChangeCooldownSec = isManiac ? 1.6 : 3.5;
            v.hazardOn = false;
            break;
          }
        }
      } else if (
        v.direction === 1 &&
        effPlayerSpeed < 2.2 &&
        playerAhead < 34 &&
        Math.abs(v.targetLaneOffsetM - v.baseLaneOffsetM) < 0.4 &&
        isOncomingClear(vehicles, i, isManiac ? 62 : 90, totalLengthM, infinite)
      ) {
        v.targetLaneOffsetM = -v.baseLaneOffsetM * 0.85;
        v.signalSide = 1;
        v.yieldingTimerSec = Math.max(3.6, (playerAhead + 18) / Math.max(6, Math.min(v.speedMs, 11)));
        v.laneChangeCooldownSec = 4.0;
      }
    }

    // ── 2. Player Flash / Horn Yield Behavior (LHT: forward NPCs signal & move LEFT!) ──
    const playerBehindInLane =
      v.direction === 1 &&
      playerAhead < -2.2 &&
      Math.abs(playerSide) < 2.6 &&
      ((flashActive && playerAhead > -105) || (hornActive && playerAhead > -65));

    if (playerBehindInLane && v.yieldCooldownSec <= 0 && v.yieldingTimerSec <= 0) {
      const willYield = isManiac
        ? hornActive && v.id % 6 === 0
        : v.behavior === 'DISCIPLINED' || v.behavior === 'SLOW_CRUISER'
        ? true
        : v.behavior === 'SPEEDER' || v.behavior === 'AGGRESSIVE'
        ? hornActive || v.id % 2 === 0
        : hornActive && (Math.random() < clampedDt * 1.8 || v.id % 3 === 0);

      if (willYield) {
        if (meta.hasMedianDivider && lanes.forward.length >= 3) {
          const curLaneIdx = closestLaneIndex(lanes.forward, v.targetLaneOffsetM);
          if (curLaneIdx < lanes.forward.length - 1) {
            const leftLane = lanes.forward[curLaneIdx + 1];
            if (isLaneClearAt(vehicles, i, leftLane, 20, 14, totalLengthM, infinite, playerInfoForLane)) {
              v.targetLaneOffsetM = leftLane;
              v.yieldingTimerSec = 5.5;
              v.yieldCooldownSec = 6.0;
              v.laneChangeCooldownSec = 6.0;
              v.signalSide = -1;
            }
          }
        } else {
          v.targetLaneOffsetM = v.baseLaneOffsetM - 1.65;
          v.yieldingTimerSec = 4.8;
          v.yieldCooldownSec = 5.5;
          v.signalSide = -1;
        }
      }
    }

    // ── 3. Highway Lane Discipline + Maniac Weaving AI ──
    const centeredInLane = Math.abs(v.targetLaneOffsetM - v.laneOffsetM) < 0.28;
    if (
      meta.hasMedianDivider &&
      lanePool.length >= 3 &&
      centeredInLane &&
      curLaneCooldown <= 0 &&
      v.yieldingTimerSec <= 0
    ) {
      const curIdx = closestLaneIndex(lanePool, v.targetLaneOffsetM);
      const rightSign: -1 | 1 = v.direction === 1 ? 1 : -1;
      const leftSign: -1 | 1 = -rightSign as -1 | 1;

      if (isManiac) {
        // Maniacs weave aggressively across all 3 lanes & cut tight gaps!
        const stuckBehindSlower =
          minGapM < Math.max(30, v.speedMs * 1.6) && leadSpeed < v.targetSpeedMs * 0.96;
        const candidates: { idx: number; dir: -1 | 1 }[] = [];
        if (curIdx > 0) candidates.push({ idx: curIdx - 1, dir: rightSign });
        if (curIdx < lanePool.length - 1) candidates.push({ idx: curIdx + 1, dir: leftSign });

        if (stuckBehindSlower || Math.random() < clampedDt * 1.45) {
          // Prefer opposite direction randomly when weaving
          if (candidates.length === 2 && Math.random() < 0.5) {
            candidates.reverse();
          }
          for (const c of candidates) {
            const candLat = lanePool[c.idx];
            if (
              isLaneClearAt(vehicles, i, candLat, 13, 8, totalLengthM, infinite, playerInfoForLane)
            ) {
              v.targetLaneOffsetM = candLat;
              v.signalSide = Math.random() < 0.3 ? c.dir : 0; // maniacs rarely signal!
              v.laneChangeCooldownSec = 1.0 + Math.random() * 1.4;
              break;
            }
          }
        }
      } else {
        // Strict LHT class lane discipline:
        //   TRUCK -> far-left slowest (idx 2)
        //   COACH / COMPACT / VAN / PICKUP -> middle (idx 1)
        //   SEDAN / COUPE / SUV -> right-most fast (idx 0)
        const stuckBehindSlower =
          minGapM < Math.max(34, v.speedMs * 1.95) && leadSpeed < v.targetSpeedMs * 0.92;

        if (v.kind === 'TRUCK') {
          // Trucks strictly stay in the far-left slowest lane (idx 2)
          if (curIdx !== homeIdx) {
            const candLat = lanePool[homeIdx];
            if (isLaneClearAt(vehicles, i, candLat, 30, 18, totalLengthM, infinite, playerInfoForLane)) {
              v.targetLaneOffsetM = candLat;
              v.signalSide = homeIdx > curIdx ? leftSign : rightSign;
              v.laneChangeCooldownSec = 6.0;
            }
          }
        } else if (stuckBehindSlower) {
          // Only overtake 1 lane faster inside class bounds:
          // Middle-lane vehicles may briefly borrow fast lane only if aggressive/speeder; otherwise wait calmly
          const canPassRight =
            curIdx > 0 &&
            (homeIdx === 0 || (homeIdx === 1 && v.kind !== 'COACH' && (v.behavior === 'SPEEDER' || v.behavior === 'AGGRESSIVE')));
          if (canPassRight) {
            const candLat = lanePool[curIdx - 1];
            if (isLaneClearAt(vehicles, i, candLat, 24, 16, totalLengthM, infinite, playerInfoForLane)) {
              v.targetLaneOffsetM = candLat;
              v.signalSide = rightSign;
              v.laneChangeCooldownSec = 4.5 + (v.id % 4) * 0.9;
            }
          }
        } else if (curIdx !== homeIdx && Math.random() < clampedDt * 0.65) {
          // Return promptly to designated home lane when clear
          const stepIdx = curIdx < homeIdx ? curIdx + 1 : curIdx - 1;
          const candLat = lanePool[stepIdx];
          if (isLaneClearAt(vehicles, i, candLat, 26, 16, totalLengthM, infinite, playerInfoForLane)) {
            v.targetLaneOffsetM = candLat;
            v.signalSide = stepIdx > curIdx ? leftSign : rightSign;
            v.laneChangeCooldownSec = 4.5 + Math.random() * 3.0;
          }
        }
      }
    }

    // ── Smooth Lateral Lane-Change Glide ──
    const latDiff = v.targetLaneOffsetM - v.laneOffsetM;
    const latSpeedMax = playerIsSlowOrStopped ? 3.3 : isManiac ? 4.2 : v.vehicleClass === 'HTV' ? 1.85 : 2.35;
    let latVel = 0;
    if (Math.abs(latDiff) <= latSpeedMax * clampedDt) {
      latVel = latDiff / clampedDt;
      v.laneOffsetM = v.targetLaneOffsetM;
      if (v.yieldingTimerSec <= 1.0 && !playerIsSlowOrStopped) {
        v.signalSide = 0;
      }
    } else {
      latVel = Math.sign(latDiff) * latSpeedMax;
      v.laneOffsetM += latVel * clampedDt;
      if (v.signalSide === 0 && !isManiac) {
        v.signalSide = latVel * v.direction > 0 ? 1 : -1;
      }
    }

    // ── Speed Planning: Curve limit + organic wobble + NPC following + Player anti-ramming ──
    const wobbleMult = 1 + Math.sin(wobblePhase) * (v.behavior === 'DISCIPLINED' ? 0.02 : isManiac ? 0.07 : 0.045);
    const lateralLimit = mapId === 'HIGHWAY' ? (isManiac ? 11.2 : 8.8) : isManiac ? 7.2 : 5.5;
    const curveLimitMs = Math.min(
      v.targetSpeedMs * wobbleMult,
      Math.sqrt(lateralLimit / Math.max(0.002, Math.abs(poseNow.curvature)))
    );

    let desiredSpeed = curveLimitMs;
    const followBuffer = isManiac ? 11.5 : v.behavior === 'AGGRESSIVE' ? 16 : v.vehicleClass === 'HTV' ? 32 : 26;
    if (minGapM < followBuffer) {
      const safeNpcSpeed =
        minGapM < (isManiac ? 3.5 : 6.0)
          ? 0
          : Math.max(
              0,
              leadSpeed * ((minGapM - (isManiac ? 3.5 : 6.0)) / Math.max(5, followBuffer - (isManiac ? 3.5 : 6.0)))
            );
      desiredSpeed = Math.min(desiredSpeed, safeNpcSpeed);
    }

    // Rock-solid player anti-collision braking curve
    let emergencyBrake = false;
    v.hazardOn = false;
    if (playerInMyPath) {
      const safeDist = Math.max(0, playerAhead - stopClearanceM);
      const kinematicStopSpeed = Math.sqrt(2 * 6.5 * safeDist);
      const matchSpeed =
        safeDist < 10
          ? Math.min(kinematicStopSpeed, effPlayerSpeed * 0.92)
          : Math.max(effPlayerSpeed, kinematicStopSpeed);
      desiredSpeed = Math.min(
        desiredSpeed,
        Math.min(matchSpeed, safeDist <= 0.4 ? 0 : kinematicStopSpeed + effPlayerSpeed * 0.65)
      );
      if (playerAhead < stopClearanceM + 6.5 && v.speedMs > effPlayerSpeed + 1.5) {
        emergencyBrake = true;
      }
      if (safeDist <= 1.2 && v.speedMs < 2.2) {
        desiredSpeed = 0;
        v.hazardOn = true;
      }
    }

    if (!meta.hasMedianDivider && v.yieldingTimerSec > 0 && v.signalSide === -1) {
      desiredSpeed = Math.min(desiredSpeed, v.targetSpeedMs * 0.68);
    }

    const speedDiff = desiredSpeed - v.speedMs;
    const prevSpeed = v.speedMs;
    const accelRate =
      speedDiff > 0
        ? isManiac
          ? 6.2
          : v.behavior === 'AGGRESSIVE'
          ? 4.6
          : v.kind === 'TRUCK' || v.kind === 'COACH'
          ? 1.9
          : 3.3
        : emergencyBrake
        ? 15.5
        : playerInMyPath
        ? 10.5
        : isManiac
        ? 11.5
        : 8.2;
    if (Math.abs(speedDiff) <= accelRate * clampedDt) {
      v.speedMs = Math.max(0, desiredSpeed);
    } else {
      v.speedMs = Math.max(0, v.speedMs + Math.sign(speedDiff) * accelRate * clampedDt);
    }

    const actualAccel = (v.speedMs - prevSpeed) / clampedDt;
    v.braking =
      actualAccel < -1.2 ||
      (playerInMyPath && v.speedMs < 2.0) ||
      (v.speedMs < 0.5 && minGapM < 12);

    const targetBrakePitch = Math.max(-0.045, Math.min(0.032, actualAccel * 0.0042));
    v.brakePitchRad =
      (v.brakePitchRad ?? 0) + (targetBrakePitch - (v.brakePitchRad ?? 0)) * Math.min(1, 10 * clampedDt);

    const moveDist = v.speedMs * clampedDt * v.direction;
    if (infinite) {
      v.trackDistM += moveDist;
      if (!Number.isFinite(v.trackDistM)) {
        v.trackDistM = playerDistM + 280 + ((v.id * 43) % 260);
      }
      const relToPlayer = v.trackDistM - playerDistM;
      if (relToPlayer < -240) {
        const respawnOffset = 280 + ((v.id * 43) % 260) + Math.random() * 90;
        v.trackDistM = playerDistM + respawnOffset;
        v.speedMs = v.targetSpeedMs;
        v.signalSide = 0;
        v.hazardOn = false;
        v.yieldingTimerSec = 0;
        v.laneOffsetM = v.baseLaneOffsetM;
        v.targetLaneOffsetM = v.baseLaneOffsetM;
      } else if (relToPlayer > 620) {
        const respawnOffset =
          v.direction === 1 ? -(95 + ((v.id * 29) % 100)) : 240 + Math.random() * 180;
        v.trackDistM = playerDistM + respawnOffset;
        v.speedMs = v.targetSpeedMs;
        v.signalSide = 0;
        v.hazardOn = false;
        v.yieldingTimerSec = 0;
        v.laneOffsetM = v.baseLaneOffsetM;
        v.targetLaneOffsetM = v.baseLaneOffsetM;
      }
    } else {
      v.trackDistM = (((v.trackDistM + moveDist) % totalLengthM) + totalLengthM) % totalLengthM;
    }

    const wheelRadius =
      v.kind === 'TRUCK' ? 0.49 : v.kind === 'COACH' ? 0.46 : v.kind === 'COMPACT' ? 0.29 : v.vehicleClass === 'HTV' ? 0.39 : 0.34;
    v.wheelSpinRad += (v.speedMs * clampedDt) / wheelRadius;

    const nextPose = sampleTrackAtDistance(v.trackDistM, mapId);
    v.x = nextPose.x + nextPose.nx * v.laneOffsetM;
    v.y = nextPose.y;
    v.z = nextPose.z + nextPose.nz * v.laneOffsetM;

    const baseYaw = v.direction === 1 ? nextPose.yaw : nextPose.yaw + Math.PI;
    const steerYawOffset =
      Math.abs(latVel) > 0.08 && v.speedMs > 1.2
        ? Math.max(-0.24, Math.min(0.24, -Math.atan2(latVel * v.direction, Math.max(6.5, v.speedMs)) * 0.9))
        : 0;
    v.yaw = baseYaw + steerYawOffset;

    const targetRoadPitch = Math.asin(Math.max(-0.3, Math.min(0.3, nextPose.ty * v.direction)));
    v.roadPitchRad =
      (v.roadPitchRad ?? targetRoadPitch) +
      (targetRoadPitch - (v.roadPitchRad ?? targetRoadPitch)) * Math.min(1, 10 * clampedDt);
  }
}
