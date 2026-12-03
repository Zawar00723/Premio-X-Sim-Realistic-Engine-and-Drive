import { TrafficVehicleKind, TrafficVehicleState } from '../types/drive3d';
import { getTrackData, sampleTrackAtDistance } from './drive3dTrack';

const TRAFFIC_TEMPLATES: {
  kind: TrafficVehicleKind;
  colorHex: number;
  lengthM: number;
  widthM: number;
  heightM: number;
  speedKmh: number;
}[] = [
  { kind: 'SEDAN', colorHex: 0xe2e8f0, lengthM: 4.55, widthM: 1.76, heightM: 1.44, speedKmh: 62 },
  { kind: 'COUPE', colorHex: 0xdc2626, lengthM: 4.38, widthM: 1.82, heightM: 1.32, speedKmh: 78 },
  { kind: 'SUV', colorHex: 0x1e293b, lengthM: 4.78, widthM: 1.9, heightM: 1.72, speedKmh: 58 },
  { kind: 'PICKUP', colorHex: 0x2563eb, lengthM: 5.35, widthM: 1.96, heightM: 1.82, speedKmh: 56 },
  { kind: 'VAN', colorHex: 0xf8fafc, lengthM: 4.92, widthM: 1.88, heightM: 2.02, speedKmh: 52 },
  { kind: 'SEDAN', colorHex: 0x475569, lengthM: 4.62, widthM: 1.78, heightM: 1.46, speedKmh: 68 },
  { kind: 'COUPE', colorHex: 0xeab308, lengthM: 4.42, widthM: 1.84, heightM: 1.34, speedKmh: 82 },
  { kind: 'SUV', colorHex: 0x0f766e, lengthM: 4.72, widthM: 1.88, heightM: 1.68, speedKmh: 60 },
];

export const TRAFFIC_VEHICLE_COUNT = 16;

export function createInitialTrafficVehicles(): TrafficVehicleState[] {
  const { samples, totalLengthM } = getTrackData();
  const startDist = samples[4].distFromStartM;
  const list: TrafficVehicleState[] = [];

  for (let i = 0; i < TRAFFIC_VEHICLE_COUNT; i++) {
    const tpl = TRAFFIC_TEMPLATES[i % TRAFFIC_TEMPLATES.length];
    const isForwardLane = i % 2 === 0; // 8 same-direction cars (+3.35m right), 8 oncoming (-3.35m left)
    const direction: 1 | -1 = isForwardLane ? 1 : -1;
    const laneOffsetM = isForwardLane ? 3.35 : -3.35;

    // Distribute around track, leaving the first ~70m ahead of start grid clear so player launches cleanly
    const slotFrac = (i + 0.5) / TRAFFIC_VEHICLE_COUNT;
    const rawDist = startDist + 75 + slotFrac * (totalLengthM - 130);
    const trackDistM = ((rawDist % totalLengthM) + totalLengthM) % totalLengthM;

    const pose = sampleTrackAtDistance(trackDistM);
    const speedMs = tpl.speedKmh / 3.6;
    const yaw = direction === 1 ? pose.yaw : pose.yaw + Math.PI;

    list.push({
      id: i,
      kind: tpl.kind,
      colorHex: tpl.colorHex,
      trackDistM,
      laneOffsetM,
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
    });
  }

  return list;
}

export function stepTrafficVehicles(
  vehicles: TrafficVehicleState[],
  playerX: number,
  playerZ: number,
  dtSec: number
): void {
  const { totalLengthM } = getTrackData();
  const clampedDt = Math.min(0.05, Math.max(0.001, dtSec));
  const n = vehicles.length;

  for (let i = 0; i < n; i++) {
    const v = vehicles[i];
    if (v.hitCooldownSec > 0) {
      v.hitCooldownSec = Math.max(0, v.hitCooldownSec - clampedDt);
    }

    // Check distance to nearest vehicle ahead in same direction & lane
    let minGapM = 999;
    let leadSpeed = v.targetSpeedMs;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const other = vehicles[j];
      if (other.direction !== v.direction) continue;
      let delta = (other.trackDistM - v.trackDistM) * v.direction;
      if (delta < 0) delta += totalLengthM;
      if (delta > 0.5 && delta < minGapM) {
        minGapM = delta;
        leadSpeed = other.speedMs;
      }
    }

    // Also slow down if player car is directly stopped in front of traffic vehicle in same lane
    const poseNow = sampleTrackAtDistance(v.trackDistM);
    const dxP = playerX - v.x;
    const dzP = playerZ - v.z;
    const fwdX = -Math.sin(v.yaw);
    const fwdZ = -Math.cos(v.yaw);
    const playerAhead = dxP * fwdX + dzP * fwdZ;
    const playerSide = Math.abs(dxP * -fwdZ + dzP * fwdX);
    const playerBlocking = playerAhead > 1.5 && playerAhead < 28 && playerSide < 2.2;

    // Curve speed modulation so traffic brakes realistically into hairpins
    const curveLimitMs = Math.min(
      v.targetSpeedMs,
      Math.sqrt(5.6 / Math.max(0.0025, Math.abs(poseNow.curvature)))
    );

    let desiredSpeed = curveLimitMs;
    if (minGapM < 24) {
      desiredSpeed = Math.min(desiredSpeed, Math.max(0, leadSpeed * ((minGapM - 8) / 16)));
    }
    if (playerBlocking) {
      desiredSpeed = Math.min(desiredSpeed, Math.max(0, (playerAhead - 6.5) * 1.4));
    }

    const speedDiff = desiredSpeed - v.speedMs;
    v.braking = speedDiff < -1.1 || (playerBlocking && desiredSpeed < 6);
    const accel = speedDiff > 0 ? 3.2 : 8.5;
    if (Math.abs(speedDiff) <= accel * clampedDt) {
      v.speedMs = desiredSpeed;
    } else {
      v.speedMs += Math.sign(speedDiff) * accel * clampedDt;
    }

    // Advance along track centerline
    const moveDist = v.speedMs * clampedDt * v.direction;
    v.trackDistM = ((v.trackDistM + moveDist) % totalLengthM + totalLengthM) % totalLengthM;
    v.wheelSpinRad += (v.speedMs * clampedDt) / 0.34;

    const nextPose = sampleTrackAtDistance(v.trackDistM);
    v.x = nextPose.x + nextPose.nx * v.laneOffsetM;
    v.y = nextPose.y;
    v.z = nextPose.z + nextPose.nz * v.laneOffsetM;
    v.yaw = v.direction === 1 ? nextPose.yaw : nextPose.yaw + Math.PI;
  }
}
