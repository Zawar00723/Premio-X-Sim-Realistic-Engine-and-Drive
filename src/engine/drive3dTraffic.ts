import {
  Drive3DMapId,
  TrafficDriverBehavior,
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
}

const TRAFFIC_TEMPLATES: {
  kind: TrafficVehicleKind;
  vehicleClass: TrafficVehicleClass;
  colorHex: number;
  lengthM: number;
  widthM: number;
  heightM: number;
}[] = [
  { kind: 'SEDAN', vehicleClass: 'LTV', colorHex: 0xd8dee9, lengthM: 4.6, widthM: 1.8, heightM: 1.44 },
  { kind: 'COUPE', vehicleClass: 'LTV', colorHex: 0xc81e1e, lengthM: 4.42, widthM: 1.88, heightM: 1.3 },
  { kind: 'SUV', vehicleClass: 'LTV', colorHex: 0x1f2937, lengthM: 4.82, widthM: 1.94, heightM: 1.74 },
  { kind: 'PICKUP', vehicleClass: 'HTV', colorHex: 0x1d4ed8, lengthM: 5.45, widthM: 2.0, heightM: 1.88 },
  { kind: 'VAN', vehicleClass: 'HTV', colorHex: 0xf1f5f9, lengthM: 5.32, widthM: 1.96, heightM: 2.16 },
  { kind: 'SEDAN', vehicleClass: 'LTV', colorHex: 0x334155, lengthM: 4.64, widthM: 1.82, heightM: 1.45 },
  { kind: 'COUPE', vehicleClass: 'LTV', colorHex: 0xd97706, lengthM: 4.44, widthM: 1.88, heightM: 1.31 },
  { kind: 'SUV', vehicleClass: 'LTV', colorHex: 0x0f766e, lengthM: 4.78, widthM: 1.92, heightM: 1.72 },
];

const BEHAVIOR_CYCLE: TrafficDriverBehavior[] = [
  'DISCIPLINED',
  'SPEEDER',
  'DISCIPLINED',
  'SLOW_CRUISER',
  'STUBBORN',
  'AGGRESSIVE',
  'DISCIPLINED',
  'SPEEDER',
  'SLOW_CRUISER',
  'DISCIPLINED',
  'STUBBORN',
  'AGGRESSIVE',
];

export const TRAFFIC_VEHICLE_COUNT = 28;

// Track previous player position per map tick to estimate player speed accurately without altering call signatures
let lastPlayerX = NaN;
let lastPlayerZ = NaN;
let estPlayerSpeedMs = 0;
let lastPlayerHintIdx = INFINITE_START_GLOBAL_IDX;

function computeNpcTargetKmh(
  mapId: Drive3DMapId,
  vehicleClass: TrafficVehicleClass,
  behavior: TrafficDriverBehavior,
  laneIdx: number,
  seed: number
): number {
  const { meta } = getTrackData(mapId);
  const limitKmh =
    vehicleClass === 'HTV' ? meta.speedLimitHtvKmh || 80 : meta.speedLimitLtvKmh || 100;
  const jitter = ((seed * 37) % 13) - 6;

  if (behavior === 'DISCIPLINED') {
    const laneTrim = laneIdx === 0 ? 1.0 : laneIdx === 1 ? 0.94 : 0.86;
    return Math.max(40, limitKmh * laneTrim + jitter * 0.45);
  }
  if (behavior === 'SPEEDER') {
    const mult = vehicleClass === 'HTV' ? 1.1 : mapId === 'HIGHWAY' ? 1.26 : 1.18;
    return Math.max(50, limitKmh * mult + jitter);
  }
  if (behavior === 'SLOW_CRUISER') {
    return Math.max(36, limitKmh * 0.77 + jitter * 0.55);
  }
  if (behavior === 'STUBBORN') {
    return Math.max(42, limitKmh * (mapId === 'HIGHWAY' ? 0.86 : 0.88) + jitter * 0.4);
  }
  return Math.max(48, limitKmh * (vehicleClass === 'HTV' ? 1.08 : 1.2) + jitter);
}

export function createInitialTrafficVehicles(
  mapId: Drive3DMapId = 'CIRCUIT'
): TrafficVehicleState[] {
  lastPlayerX = NaN;
  lastPlayerZ = NaN;
  estPlayerSpeedMs = 0;
  lastPlayerHintIdx = INFINITE_START_GLOBAL_IDX;

  const { samples, totalLengthM, startIdx, meta } = getTrackData(mapId);
  const count = Math.min(TRAFFIC_VEHICLE_COUNT, meta.defaultTrafficCount);
  if (count <= 0) return [];

  const lanes = getLaneOffsetsForMap(mapId);
  if (lanes.forward.length === 0 && lanes.oncoming.length === 0) return [];

  const infinite = isInfiniteMap(mapId);
  const startDist = infinite
    ? INFINITE_START_GLOBAL_IDX * INFINITE_SAMPLE_STEP_M
    : samples[startIdx].distFromStartM;
  const list: TrafficVehicleState[] = [];

  for (let i = 0; i < count; i++) {
    const tpl = TRAFFIC_TEMPLATES[i % TRAFFIC_TEMPLATES.length];
    const isForwardLane = i % 2 === 0;
    const direction: 1 | -1 = isForwardLane ? 1 : -1;
    const lanePool = isForwardLane ? lanes.forward : lanes.oncoming;

    let behavior: TrafficDriverBehavior = BEHAVIOR_CYCLE[i % BEHAVIOR_CYCLE.length];
    if (tpl.vehicleClass === 'HTV' && behavior === 'SPEEDER' && i % 4 !== 0) {
      behavior = 'DISCIPLINED';
    }

    // LHT highway lanes: [0] = inner fast lane near divider (-2.95/+2.95), [1] = middle (-6.55/+6.55), [2] = outer slow (-10.15/+10.15)
    let laneIdx = Math.floor(i / 2) % lanePool.length;
    if (mapId === 'HIGHWAY') {
      if (tpl.vehicleClass === 'HTV' && behavior !== 'AGGRESSIVE') {
        laneIdx = i % 3 === 0 ? 1 : 2;
      } else if (behavior === 'SPEEDER' || behavior === 'AGGRESSIVE') {
        laneIdx = i % 3 === 0 ? 1 : 0;
      } else if (behavior === 'STUBBORN' && i % 4 === 0) {
        laneIdx = 0;
      } else if (behavior === 'SLOW_CRUISER') {
        laneIdx = lanePool.length - 1;
      }
    }

    const laneOffsetM = lanePool[laneIdx];
    const targetKmh = computeNpcTargetKmh(mapId, tpl.vehicleClass, behavior, laneIdx, i);

    const slotFrac = (i + 0.5) / count;
    const clearMargin = mapId === 'HIGHWAY' ? 85 : 65;
    const spanDist = infinite ? 680 : totalLengthM - clearMargin - 55;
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
      baseLaneOffsetM: laneOffsetM,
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
      laneChangeCooldownSec: 1.5 + (i % 7) * 1.15,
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
    if (Math.abs(o.targetLaneOffsetM - targetLat) > 1.85 && Math.abs(o.laneOffsetM - targetLat) > 1.85) {
      continue;
    }
    let delta = (o.trackDistM - self.trackDistM) * self.direction;
    if (!infinite) {
      if (delta > totalLengthM * 0.5) delta -= totalLengthM;
      if (delta < -totalLengthM * 0.5) delta += totalLengthM;
    }
    if (delta > -minBehindM && delta < minAheadM) {
      return false;
    }
  }
  // Never merge directly onto the player car either!
  if (playerAheadInfo) {
    const laneDiffToPlayer = Math.abs(targetLat - (self.laneOffsetM + playerAheadInfo.side));
    if (
      laneDiffToPlayer < playerAheadInfo.halfWidth &&
      playerAheadInfo.ahead > -13 &&
      playerAheadInfo.ahead < 20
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
    const pq = queryInfiniteTrackPose(mapId, playerX, playerZ, lastPlayerHintIdx);
    lastPlayerHintIdx = pq.nearestIdx;
    playerDistM = pq.distFromStartM;
  }

  // Estimate player road speed cleanly from frame delta
  if (Number.isFinite(lastPlayerX) && Number.isFinite(lastPlayerZ)) {
    const stepD = Math.hypot(playerX - lastPlayerX, playerZ - lastPlayerZ);
    const instSpd = Math.min(95, stepD / clampedDt);
    estPlayerSpeedMs += (instSpd - estPlayerSpeedMs) * Math.min(1, 10 * clampedDt);
  }
  lastPlayerX = playerX;
  lastPlayerZ = playerZ;

  for (let i = 0; i < n; i++) {
    const v = vehicles[i];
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
        // On 2-lane roads, return to own lane once clear
        if (!meta.hasMedianDivider) {
          v.targetLaneOffsetM = v.baseLaneOffsetM;
        }
      }
    }

    const poseNow = sampleTrackAtDistance(v.trackDistM, mapId);
    const lanePool = v.direction === 1 ? lanes.forward : lanes.oncoming;

    // ── Check Lead NPC in Same Lane (plus check lane-change target lane so merges never clip!) ──
    let minGapM = 999;
    let leadSpeed = v.targetSpeedMs;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const other = vehicles[j];
      if (other.direction !== v.direction) continue;
      const nearCurLane = Math.abs(other.laneOffsetM - v.laneOffsetM) < 2.0;
      const nearTargetLane = Math.abs(other.laneOffsetM - v.targetLaneOffsetM) < 1.85;
      if (!nearCurLane && !nearTargetLane) continue;
      let delta = (other.trackDistM - v.trackDistM) * v.direction;
      if (!infinite && delta < 0) delta += totalLengthM;
      const effGap = delta - (v.lengthM * 0.5 + other.lengthM * 0.5);
      if (delta > 0.5 && effGap < minGapM) {
        minGapM = Math.max(0.2, effGap);
        leadSpeed = other.speedMs;
      }
    }

    // ── Check Player Car Ahead (Full stopping-distance awareness so NPCs NEVER ram stopped player!) ──
    const dxP = playerX - v.x;
    const dzP = playerZ - v.z;
    const fwdX = -Math.sin(poseNow.yaw + (v.direction === -1 ? Math.PI : 0));
    const fwdZ = -Math.cos(poseNow.yaw + (v.direction === -1 ? Math.PI : 0));
    const rightX = -fwdZ;
    const rightZ = fwdX;
    const playerAhead = dxP * fwdX + dzP * fwdZ;
    const playerSide = dxP * rightX + dzP * rightZ;
    const stopDetectRangeM = Math.max(58, (v.speedMs * v.speedMs) / 9.0 + 38);
    // Track centerline lateral offset of player (stays accurate around mountain curves!)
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
      playerRelLatCur < 2.55;

    const playerInfoForLane =
      playerTrackDistSq < 110 * 110
        ? { ahead: playerAhead, side: playerSide, halfWidth: 2.35 }
        : undefined;

    const stopClearanceM = v.lengthM * 0.5 + 5.6; // ~3.2m bumper-to-bumper clear gap
    const playerIsSlowOrStopped = playerInMyPath && effPlayerSpeed < Math.max(4.5, v.targetSpeedMs * 0.78);

    // ── 1. Dodge / Pass Stopped or Slow Player (BOTH 6-Lane Highway & 2-Lane Roads!) ──
    if (playerIsSlowOrStopped && playerAhead < Math.max(48, v.speedMs * 2.4)) {
      if (meta.hasMedianDivider && lanePool.length >= 2) {
        const curIdx = closestLaneIndex(lanePool, v.targetLaneOffsetM);
        const dodgeCandidates: { idx: number; dir: -1 | 1 }[] = [];
        // Prefer passing on the right (fast side in LHT), otherwise move left
        if (v.direction === 1) {
          if (curIdx > 0) dodgeCandidates.push({ idx: curIdx - 1, dir: 1 });
          if (curIdx < lanePool.length - 1) dodgeCandidates.push({ idx: curIdx + 1, dir: -1 });
        } else {
          if (curIdx > 0) dodgeCandidates.push({ idx: curIdx - 1, dir: -1 });
          if (curIdx < lanePool.length - 1) dodgeCandidates.push({ idx: curIdx + 1, dir: 1 });
        }
        for (const c of dodgeCandidates) {
          const candLat = lanePool[c.idx];
          if (isLaneClearAt(vehicles, i, candLat, 24, 15, totalLengthM, infinite, playerInfoForLane)) {
            v.targetLaneOffsetM = candLat;
            v.signalSide = c.dir;
            v.yieldingTimerSec = 3.2;
            v.laneChangeCooldownSec = 3.5;
            v.hazardOn = false;
            break;
          }
        }
      } else if (
        v.direction === 1 &&
        effPlayerSpeed < 2.2 &&
        playerAhead < 34 &&
        Math.abs(v.targetLaneOffsetM - v.baseLaneOffsetM) < 0.4 &&
        isOncomingClear(vehicles, i, 90, totalLengthM, infinite)
      ) {
        // On 2-lane Circuit / Mountain: carefully swing right around a parked player when oncoming lane is clear!
        v.targetLaneOffsetM = -v.baseLaneOffsetM * 0.85; // opposite lane center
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
      const willYield =
        v.behavior === 'DISCIPLINED' || v.behavior === 'SLOW_CRUISER'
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

    // ── 3. Lively Ambient Highway Traffic: Overtaking, Keep-Left Returns & Spontaneous Lane Shifts ──
    const centeredInLane = Math.abs(v.targetLaneOffsetM - v.laneOffsetM) < 0.25;
    if (meta.hasMedianDivider && lanePool.length >= 3 && centeredInLane && curLaneCooldown <= 0 && v.yieldingTimerSec <= 0) {
      const curIdx = closestLaneIndex(lanePool, v.targetLaneOffsetM);
      const stuckBehindSlower = minGapM < Math.max(36, v.speedMs * 2.1) && leadSpeed < v.targetSpeedMs * 0.92;

      if (stuckBehindSlower) {
        // Overtake slower car ahead (try inner fast lane first, else outer lane)
        const overtakeOpts: { idx: number; dir: -1 | 1 }[] = [];
        const rightSign: -1 | 1 = v.direction === 1 ? 1 : -1;
        if (curIdx > 0 && v.behavior !== 'SLOW_CRUISER') {
          overtakeOpts.push({ idx: curIdx - 1, dir: rightSign });
        }
        if (curIdx < lanePool.length - 1 && (v.behavior === 'AGGRESSIVE' || v.behavior === 'SPEEDER')) {
          overtakeOpts.push({ idx: curIdx + 1, dir: -rightSign as -1 | 1 });
        }
        for (const c of overtakeOpts) {
          const candLat = lanePool[c.idx];
          if (isLaneClearAt(vehicles, i, candLat, 24, 15, totalLengthM, infinite, playerInfoForLane)) {
            v.targetLaneOffsetM = candLat;
            v.signalSide = c.dir;
            v.laneChangeCooldownSec = 4.2 + (v.id % 4) * 1.1;
            break;
          }
        }
      } else {
        // Organic cruising lane changes so the highway feels genuinely alive!
        const leftIdx = curIdx + 1; // outer left lane in LHT
        const rightIdx = curIdx - 1; // inner passing lane in LHT
        const roll = Math.random();
        const shouldReturnLeft =
          (v.behavior === 'DISCIPLINED' || v.behavior === 'SLOW_CRUISER' || v.vehicleClass === 'HTV') &&
          curIdx < lanePool.length - 1 &&
          roll < clampedDt * 0.24;
        const shouldWeave =
          (v.behavior === 'AGGRESSIVE' || v.behavior === 'SPEEDER') &&
          roll < clampedDt * 0.16;

        if (shouldReturnLeft && leftIdx < lanePool.length) {
          const candLat = lanePool[leftIdx];
          if (isLaneClearAt(vehicles, i, candLat, 28, 18, totalLengthM, infinite, playerInfoForLane)) {
            v.targetLaneOffsetM = candLat;
            v.signalSide = v.direction === 1 ? -1 : 1;
            v.laneChangeCooldownSec = 6.5 + Math.random() * 5.0;
          }
        } else if (shouldWeave) {
          const targetIdx =
            curIdx === 0 ? 1 : curIdx === lanePool.length - 1 ? 1 : Math.random() < 0.55 ? rightIdx : leftIdx;
          const candLat = lanePool[targetIdx];
          if (isLaneClearAt(vehicles, i, candLat, 26, 16, totalLengthM, infinite, playerInfoForLane)) {
            v.targetLaneOffsetM = candLat;
            v.signalSide = targetIdx < curIdx ? (v.direction === 1 ? 1 : -1) : v.direction === 1 ? -1 : 1;
            v.laneChangeCooldownSec = 5.0 + Math.random() * 4.5;
          }
        }
      }
    }

    // ── Smooth Lateral Lane-Change Glide (with natural steering angle yaw!) ──
    const latDiff = v.targetLaneOffsetM - v.laneOffsetM;
    const latSpeedMax = playerIsSlowOrStopped ? 3.25 : 2.35;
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
      if (v.signalSide === 0) {
        v.signalSide = latVel * v.direction > 0 ? 1 : -1;
      }
    }

    // ── Speed Planning: Curve limit + organic wobble + NPC following + Player anti-ramming ──
    const wobbleMult = 1 + Math.sin(wobblePhase) * (v.behavior === 'DISCIPLINED' ? 0.025 : 0.048);
    const lateralLimit = mapId === 'HIGHWAY' ? 8.8 : 5.5;
    const curveLimitMs = Math.min(
      v.targetSpeedMs * wobbleMult,
      Math.sqrt(lateralLimit / Math.max(0.002, Math.abs(poseNow.curvature)))
    );

    let desiredSpeed = curveLimitMs;
    const followBuffer = v.behavior === 'AGGRESSIVE' ? 16 : 28;
    if (minGapM < followBuffer) {
      const safeNpcSpeed =
        minGapM < 6.0
          ? 0
          : Math.max(0, leadSpeed * ((minGapM - 6.0) / Math.max(5, followBuffer - 6.0)));
      desiredSpeed = Math.min(desiredSpeed, safeNpcSpeed);
    }

    // Rock-solid player anti-collision braking curve (kinematic stop distance!)
    let emergencyBrake = false;
    v.hazardOn = false;
    if (playerInMyPath) {
      const safeDist = Math.max(0, playerAhead - stopClearanceM);
      const kinematicStopSpeed = Math.sqrt(2 * 6.5 * safeDist);
      const matchSpeed = safeDist < 10 ? Math.min(kinematicStopSpeed, effPlayerSpeed * 0.92) : Math.max(effPlayerSpeed, kinematicStopSpeed);
      desiredSpeed = Math.min(desiredSpeed, Math.min(matchSpeed, safeDist <= 0.4 ? 0 : kinematicStopSpeed + effPlayerSpeed * 0.65));
      if (playerAhead < stopClearanceM + 6.5 && v.speedMs > effPlayerSpeed + 1.5) {
        emergencyBrake = true;
      }
      if (safeDist <= 1.2 && v.speedMs < 2.2) {
        desiredSpeed = 0;
        v.hazardOn = true; // turn on hazard flashers when queued behind a stopped car!
      }
    }

    if (!meta.hasMedianDivider && v.yieldingTimerSec > 0 && v.signalSide === -1) {
      desiredSpeed = Math.min(desiredSpeed, v.targetSpeedMs * 0.68);
    }

    const speedDiff = desiredSpeed - v.speedMs;
    const prevSpeed = v.speedMs;
    const accelRate =
      speedDiff > 0
        ? v.behavior === 'AGGRESSIVE'
          ? 4.6
          : 3.3
        : emergencyBrake
        ? 15.5
        : playerInMyPath
        ? 10.5
        : 8.2;
    if (Math.abs(speedDiff) <= accelRate * clampedDt) {
      v.speedMs = Math.max(0, desiredSpeed);
    } else {
      v.speedMs = Math.max(0, v.speedMs + Math.sign(speedDiff) * accelRate * clampedDt);
    }

    const actualAccel = (v.speedMs - prevSpeed) / clampedDt;
    v.braking = actualAccel < -1.2 || (playerInMyPath && v.speedMs < 2.0) || (v.speedMs < 0.5 && minGapM < 12);

    // Subtle nose-dive pitch under braking, slight squat under acceleration
    const targetBrakePitch = Math.max(-0.045, Math.min(0.032, actualAccel * 0.0042));
    v.brakePitchRad =
      (v.brakePitchRad ?? 0) + (targetBrakePitch - (v.brakePitchRad ?? 0)) * Math.min(1, 10 * clampedDt);

    const moveDist = v.speedMs * clampedDt * v.direction;
    if (infinite) {
      v.trackDistM += moveDist;
      const relToPlayer = v.trackDistM - playerDistM;
      // Seamless endless recycling so traffic stays densely populated around the player forever!
      if (relToPlayer < -240) {
        const respawnOffset = 280 + ((v.id * 43) % 240) + Math.random() * 90;
        v.trackDistM = playerDistM + respawnOffset;
        v.speedMs = v.targetSpeedMs;
        v.signalSide = 0;
        v.hazardOn = false;
        v.yieldingTimerSec = 0;
        v.laneOffsetM = v.baseLaneOffsetM;
        v.targetLaneOffsetM = v.baseLaneOffsetM;
      } else if (relToPlayer > 560) {
        const respawnOffset = v.direction === 1 ? -(95 + ((v.id * 29) % 100)) : 240 + Math.random() * 160;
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
    const wheelRadius = v.vehicleClass === 'HTV' ? 0.39 : 0.34;
    v.wheelSpinRad += (v.speedMs * clampedDt) / wheelRadius;

    const nextPose = sampleTrackAtDistance(v.trackDistM, mapId);
    v.x = nextPose.x + nextPose.nx * v.laneOffsetM;
    v.y = nextPose.y;
    v.z = nextPose.z + nextPose.nz * v.laneOffsetM;

    const baseYaw = v.direction === 1 ? nextPose.yaw : nextPose.yaw + Math.PI;
    // Steer yaw naturally into lane-change velocity instead of crab-sliding sideways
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
