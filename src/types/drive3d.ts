import { EngineVariant } from './simulator';

export type AppMode = 'COCKPIT' | 'DRIVE_3D';

export type Drive3DCameraMode = 'CABIN' | 'HOOD' | 'CHASE' | 'ENGINE_BAY';

export type Drive3DTimeOfDay = 'DAY' | 'DUSK' | 'NIGHT';

export type Drive3DSteerStyle = 'WHEEL' | 'BUTTONS' | 'GYRO';

export type Drive3DMapId = 'CIRCUIT' | 'MOUNTAIN' | 'HIGHWAY' | 'DRAG_STRIP';

export interface FuelStationZone {
  sampleIdx: number;
  side: 1 | -1; // +1 right shoulder, -1 left shoulder
  bayHalfLenM: number; // parking pad half-length along road tangent
  bayCenterLatM: number; // lateral offset from centerline to pump bay pad center
  bayHalfWidthM: number; // half width of fueling zone
  taperLenM: number; // smooth guardrail widening ramp length
  brandName: string;
  priceLabel: string;
}

export interface Drive3DMapMeta {
  id: Drive3DMapId;
  label: string;
  shortLabel: string;
  description: string;
  lanesPerSide: number;
  hasMedianDivider: boolean;
  medianHalfWidth: number;
  defaultTrafficCount: number;
  speedLimitLtvKmh: number;
  speedLimitHtvKmh: number;
  fuelStation: FuelStationZone;
  isDragStrip?: boolean;
  isInfinite?: boolean;
}

export interface Drive3DCameraSettings {
  fovOffset: number;
  seatZOffset: number;
  seatYOffset: number;
  lookPitchDeg: number;
  chaseDistScale: number;
}

export type TrafficIntensity = 'LOW' | 'NORMAL' | 'HEAVY' | 'RUSH';

export interface Drive3DPreferences {
  appMode: AppMode;
  cameraMode: Drive3DCameraMode;
  timeOfDay: Drive3DTimeOfDay;
  trafficEnabled: boolean;
  trafficIntensity: TrafficIntensity;
  trafficManiacs: number;
  steerStyle: Drive3DSteerStyle;
  gyroSensitivity?: number;
  mapId: Drive3DMapId;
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

export type TrafficVehicleKind =
  | 'SEDAN'
  | 'COUPE'
  | 'SUV'
  | 'PICKUP'
  | 'VAN'
  | 'COMPACT'
  | 'COACH'
  | 'TRUCK';

export type TrafficVehicleClass = 'LTV' | 'HTV';

export type TrafficDriverBehavior =
  | 'DISCIPLINED'
  | 'SPEEDER'
  | 'SLOW_CRUISER'
  | 'STUBBORN'
  | 'AGGRESSIVE'
  | 'MANIAC';

export interface TrafficVehicleState {
  id: number;
  kind: TrafficVehicleKind;
  vehicleClass: TrafficVehicleClass;
  behavior: TrafficDriverBehavior;
  colorHex: number;
  trackDistM: number; // position along track centerline (0..totalLengthM)
  laneOffsetM: number; // - LEFT lane (forward LHT), + RIGHT lane (oncoming LHT)
  targetLaneOffsetM: number;
  baseLaneOffsetM: number;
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
  yieldingTimerSec: number;
  yieldCooldownSec: number;
  signalSide: -1 | 0 | 1;
  roadPitchRad?: number;
  brakePitchRad?: number;
  hazardOn?: boolean;
  laneChangeCooldownSec?: number;
  speedWobblePhase?: number;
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
  leftHalfWidth: number;
  rightHalfWidth: number;
  curbWidth: number;
  barrierHalfWidth: number;
  leftBarrierHalfWidth: number;
  rightBarrierHalfWidth: number;
  medianHalfWidth: number;
  inFuelBay: boolean;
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
  inFuelStationZone: boolean;
  distToFuelStationM: number;
  hitMedianDivider: boolean;
  medianHalfWidth: number;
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
  drivenWheelOverspeedKmh?: number;
  mapId?: Drive3DMapId;
  inFuelStationZone?: boolean;
  fuelingActive?: boolean;
  distToFuelStationM?: number;
  dragStatus?: 'READY' | 'RUNNING' | 'FINISHED';
  dragRunTimeSec?: number;
  dragRunDistM?: number;
  dragZeroToHundredSec?: number | null;
  dragQuarterMileSec?: number | null;
  dragQuarterTrapKmh?: number | null;
  dragHalfMileSec?: number | null;
  dragHalfTrapKmh?: number | null;
  roadPitchRad?: number;
  roadSlopePercent?: number;
  brakeTempC?: number;
  brakeFadeFactor?: number;
  roadChunkIdx?: number;
  roadSeed?: number;
}
