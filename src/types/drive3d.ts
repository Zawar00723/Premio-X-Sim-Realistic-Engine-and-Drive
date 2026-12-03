import { EngineVariant } from './simulator';

export type AppMode = 'COCKPIT' | 'DRIVE_3D';

export type Drive3DCameraMode = 'CABIN' | 'HOOD' | 'CHASE' | 'ENGINE_BAY';

export type Drive3DTimeOfDay = 'DAY' | 'DUSK' | 'NIGHT';

export type Drive3DSteerStyle = 'WHEEL' | 'BUTTONS';

export interface Drive3DCameraSettings {
  fovOffset: number;
  seatZOffset: number;
  seatYOffset: number;
  lookPitchDeg: number;
  chaseDistScale: number;
}

export interface Drive3DPreferences {
  appMode: AppMode;
  cameraMode: Drive3DCameraMode;
  timeOfDay: Drive3DTimeOfDay;
  trafficEnabled: boolean;
  steerStyle: Drive3DSteerStyle;
  cameraSettings: Drive3DCameraSettings;
}

export type CabinTrimStyle =
  | 'PREMIO_WALNUT'
  | 'SUPRA_COCKPIT'
  | 'TYPE_R_RED'
  | 'S2000_POD'
  | 'MUSTANG_SPORT'
  | 'AMG_CARBON'
  | 'TRUCK_HEAVY'
  | 'VW_EURO'
  | 'GTR_ALCANTARA'
  | 'BMW_M_TECH'
  | 'STI_RALLY'
  | 'RX7_JDM';

export type TrafficVehicleKind = 'SEDAN' | 'COUPE' | 'SUV' | 'PICKUP' | 'VAN';

export interface TrafficVehicleState {
  id: number;
  kind: TrafficVehicleKind;
  colorHex: number;
  trackDistM: number; // position along track centerline (0..totalLengthM)
  laneOffsetM: number; // + right lane (same dir), - left lane (oncoming)
  direction: 1 | -1; // +1 forward around track, -1 oncoming
  speedMs: number;
  targetSpeedMs: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  lengthM: number;
  widthM: number;
  heightM: number;
  wheelSpinRad: number;
  braking: boolean;
  hitCooldownSec: number;
}

export interface VehicleChassisProfile {
  variant: EngineVariant;
  isRhd: boolean;
  wheelbaseM: number;
  trackWidthM: number;
  cgHeightM: number;
  frontWeightBias: number;
  frontRollStiffnessFrac: number;
  pitchStiffness: number;
  rollStiffness: number;
  maxSteerRad: number;
  bodyLengthM: number;
  bodyWidthM: number;
  bodyHeightM: number;
  wheelRadiusM: number;
  wheelWidthM: number;
  paintHex: number;
  accentHex: number;
  interiorTrimHex: number;
  cabinTrimStyle: CabinTrimStyle;
  isTruck: boolean;
  isCoupe: boolean;
  hasHoodScoop: boolean;
  hasHoodVents: boolean;
  hasRearWing: boolean;
}

export interface TrackSample {
  idx: number;
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  nx: number;
  nz: number;
  halfWidth: number;
  curbWidth: number;
  barrierHalfWidth: number;
  distFromStartM: number;
  curvature: number;
}

export interface TrackQueryResult {
  nearestIdx: number;
  lateralOffsetM: number;
  groundY: number;
  slopeSin: number;
  onAsphalt: boolean;
  onCurb: boolean;
  offRoad: boolean;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  distFromStartM: number;
  barrierPenetrationM: number;
  barrierNormalX: number;
  barrierNormalZ: number;
}

export interface Drive3DState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  yawRate: number;

  vx: number;
  vz: number;
  worldSpeedKmh: number;

  longitudinalG: number;
  lateralG: number;

  frontLoadFrac: number;
  leftLoadFrac: number;
  wheelLoadsN: [number, number, number, number];
  wheelSlipAngles: [number, number, number, number];
  wheelCompressionM: [number, number, number, number];

  pitchRad: number;
  rollRad: number;
  heaveM: number;

  steerInput: number;
  steerAngleRad: number;
  steeringWheelRad: number;
  wheelSpinRad: number;

  driftAngleDeg: number;
  tireSquealLevel: number;
  frontUndersteerRatio: number;
  rearOversteerRatio: number;

  nearestTrackIdx: number;
  onSurface: 'ASPHALT' | 'CURB' | 'OFFROAD';
  distanceDrivenM: number;
  lapCount: number;
  currentLapTimeSec: number;
  lastLapTimeSec: number | null;
  bestLapTimeSec: number | null;
  wallImpactShock: number;
  trafficImpactShock: number;
}
