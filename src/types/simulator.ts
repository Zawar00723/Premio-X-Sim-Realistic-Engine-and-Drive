export type IgnitionState = 'OFF' | 'ACC' | 'ON' | 'START';

export type GearSelector = 'P' | 'R' | 'N' | 'D' | '3' | '2' | 'L' | 'S' | 'B' | '1' | '4' | '5' | '6';

export type EngineHealth = 'HEALTHY' | 'OVERHEATED' | 'MONEY_SHIFTED' | 'SEIZED';

export type EngineVariant =
  | '1ZZ-FE'
  | '1ZZ-FE-4WD'
  | '1NZ-FE'
  | '1AZ-FSE'
  | '2JZ-GTE'
  | '2.0-TDI'
  | 'B16B-VTEC'
  | 'F20C-VTEC'
  | 'COYOTE-V8'
  | 'M156-V8'
  | 'POWERSTROKE-V8'
  | 'VR38-V6TT'
  | 'S54-I6'
  | 'EJ257-BOXER'
  | '13B-ROTARY';

export type TransmissionType = '4AT' | 'CVT' | '5MT' | '6MT' | '6AT' | 'DSG6';

export type TransmissionOverride = 'STOCK' | '5MT' | '6MT' | 'DSG6' | '6AT';

export type ManualControlMode = 'H_GATE' | 'CLUTCH' | 'PADDLES';

export type OdoMode = 'ODO' | 'TRIP A' | 'TRIP B';

export type SpeedUnit = 'KMH' | 'MPH';

export type TurnSignalMode = 'OFF' | 'LEFT' | 'RIGHT';

export type HeadlightMode = 'OFF' | 'AUTO' | 'PARK' | 'LOW';

export type BuzzerMode = 'NONE' | 'SEATBELT' | 'KEY_REMINDER' | 'LIGHTS_ON' | 'REVERSE' | 'MONEY_SHIFT';

export type ZeroToHundredMode = 'IDLE' | 'ARMED' | 'RUNNING' | 'FINISHED';

export type RoadSurface = 'DRY' | 'WET' | 'SNOW';

export type DriveLayout = 'FWD' | 'RWD' | 'AWD' | '4WD';

export type TransferCaseMode = '2H' | '4H' | '4L';

export type HvacVentMode = 'FACE' | 'BI_LEVEL' | 'FOOT' | 'DEFROST';

export type DriverComfortStatus =
  | 'COMFORTABLE'
  | 'WARM'
  | 'HOT_STRESS'
  | 'COOL'
  | 'FREEZING'
  | 'FOGGED';

export interface BuzzerSettings {
  volume: number; // 0..1 warning buzzer gain scale
  keyReminder: {
    durationSec: number;
    pairGapSec: number;
    delaySec: number;
    toneHz: number;
  };
  reverse: {
    durationSec: number;
    delaySec: number;
    toneHz: number;
  };
  seatbelt: {
    durationSec: number;
    delaySec: number;
    toneHz: number;
  };
  lightsOn: {
    toneHz: number;
  };
  moneyShift: {
    enabled: boolean;
    toneHz: number;
  };
}

export const DEFAULT_BUZZER_SETTINGS: BuzzerSettings = {
  volume: 0.45,
  keyReminder: {
    durationSec: 0.24,
    pairGapSec: 0.12,
    delaySec: 0.65,
    toneHz: 1820,
  },
  reverse: {
    durationSec: 0.4,
    delaySec: 0.2,
    toneHz: 1820,
  },
  seatbelt: {
    durationSec: 0.8,
    delaySec: 0.28,
    toneHz: 1820,
  },
  lightsOn: {
    toneHz: 1820,
  },
  moneyShift: {
    enabled: true,
    toneHz: 1820,
  },
};

export type AudioOutputProfile = 'BALANCED' | 'HEADPHONES' | 'PHONE_SPEAKERS' | 'LAPTOP_SPEAKERS';

export interface AudioMixerSettings {
  engine: number; // 0..1.5 Engine combustion, exhaust & valvetrain
  starter: number; // 0..1.5 Starter solenoid & cranking motor
  turbo: number; // 0..1.5 Turbo spool, whistle, BOV / surge & intake induction
  tiresAndWind: number; // 0..1.5 Tire squeal, wet/snow spray, ABS & wind buffeting
  hvac: number; // 0..1.5 HVAC blower fan, A/C compressor & clutch
  mechanical: number; // 0..1.5 Switches, key, shifter, relays, window & reverse hum
}

export const DEFAULT_AUDIO_MIXER_SETTINGS: AudioMixerSettings = {
  engine: 1.0,
  starter: 1.0,
  turbo: 1.0,
  tiresAndWind: 1.0,
  hvac: 1.0,
  mechanical: 1.0,
};

export interface SimulatorSettings {
  ambientTempC: number;
  volume: number;
  muted: boolean;
  audioOutputProfile: AudioOutputProfile;
  audioMix: AudioMixerSettings;
  windowCrack: number; // 0 = closed cabin, 0.22 = default cracked driver window (78% cabin / 22% bleed)
  hapticsEnabled: boolean;
  allowMoneyShift: boolean;
  engineVariant: EngineVariant;
  transmissionOverride: TransmissionOverride;
  manualControlMode: ManualControlMode;
  removeSpeedLimiter: boolean;
  speedUnit: SpeedUnit;
  roadSurface: RoadSurface;
  buzzers: BuzzerSettings;
}

export interface SimulatorInputs {
  throttle: number; // 0..1
  brake: number; // 0..1
  clutch: number; // 0..1 (0 = engaged/released, 1 = floored/disengaged)
  cranking: boolean;
}

export interface SimulatorState {
  ignition: IgnitionState;
  keyInIgnition: boolean;
  transmissionType: TransmissionType;
  gearSelector: GearSelector;
  actualGear: number; // -1 = R, 0 = P/N, 1..4 = 4AT gears or 1..3 = CVT D/S/B or 1..6 = 6MT gears
  manualLockGear: number | null; // discrete paddle-shift lock gear on 4AT/6AT/DSG6, null = auto
  clutch: number; // 0..1 live clutch pedal travel
  cvtRatio: number; // Current live Super CVT-i belt-pulley ratio (2.396 low -> 0.426 overdrive)
  rpm: number;
  speedKmh: number;
  throttle: number;
  brake: number;
  brakeHold: boolean;
  coolantTempC: number;
  oilTempC: number;
  fuelLevel: number; // 0..1
  fuelAvgKmL: number; // Live trip average km/L displayed in right gauge LCD
  fuelAvgDistKm: number; // Rolling window distance (km)
  fuelAvgLitres: number; // Rolling window fuel consumed (L)
  odometerKm: number;
  tripAKm: number;
  tripBKm: number;
  tripATimeSec: number;
  tripBTimeSec: number;
  tripAFuelL: number;
  tripBFuelL: number;
  serviceDueKm: number;
  odoMode: OdoMode;
  isRunning: boolean;
  isCranking: boolean;
  crankProgress: number; // 0..1
  crankPhase: number; // radians for compression stroke timing
  requiredCrankTime: number; // seconds needed at current temp
  startupFlareTimer: number; // smooth post-ignition RPM flare ramp duration (sec)
  startupFlarePeakRpm: number; // target peak RPM for smooth startup flare
  coldIdleBlend: number; // 0..1 fast-idle air bypass blend (drops to 0 in gear, rises gradually in P/N)
  neutralUnloadFlare: number; // RPM boost (~200) on active gear -> P/N unload that settles back to base idle
  batteryVoltage: number;
  batteryCharge: number; // 0..1 open-circuit state-of-charge
  batteryTooLow: boolean; // true when battery voltage/charge cannot turn starter without jump-start
  jumpStartTimer: number; // remaining seconds of connected 12V donor booster cables
  torqueConverterLockup: boolean;
  torqueConverterLockupBlend: number; // 0..1 smooth hydraulic lockup clutch apply/release
  torqueConverterSlip: number; // 0..1
  turbineRpm: number;
  isCreeping: boolean;
  turboBoostPsi: number; // Manifold pressure in PSI (-10.5 vacuum .. +14.8 boost on 2JZ-GTE)
  turboSpool: number; // 0..1 normalized twin-turbo shaft spool
  turboFlutterAmount: number; // 0..1 compressor surge ("stutututu") envelope on throttle lift
  turboFlutterPhase: number; // radians for surge flutter pulsation
  turboPeakPsi: number; // session peak boost (PSI)
  turboSurgeArmed: boolean; // armed once spooled under throttle so lifting off always triggers crisp surge
  vtecEngaged: boolean; // true when VTEC high-lift cam profile is engaged (e.g. B16B >= 6100 RPM, F20C >= 6000 RPM)
  glowPlugActive: boolean; // true while diesel glowplug coil is actively heating combustion chambers
  glowPlugProgress: number; // 0..1 progress of current glow cycle
  glowPlugCycleSec: number; // locked duration (sec) of active glow cycle (~10s when cold)
  glowPlugTempC: number; // simulated pre-combustion chamber temperature (C)
  glowPlugCyclesNeeded: number; // total glow cycles recommended from current ambient temp (1..4)
  glowPlugCyclesDone: number; // glow cycles completed since cold soak
  glowPlugReadyToCrank: boolean; // true once chamber temp is hot enough for crisp diesel ignition
  glowPlugWarnFlash: boolean; // true when attempting to crank cold diesel before sufficient glow cycles
  vibrationIntensity: number; // 0..1
  shiftShock: number; // impulse decay
  shiftBlendProgress: number; // 0..1 smooth planetary AT / clutch overlap blend
  shiftStartRatio: number; // gear ratio at start of shift
  shiftDuration: number; // seconds to complete current shift
  shiftCooldown: number; // hysteresis timer preventing gear hunting
  engineHealth: EngineHealth;
  moneyShiftPeakRpm: number;
  overRevDuration: number;
  shiftInhibitFlash: boolean;
  brakeToShiftFlash: boolean;
  doorOpen: boolean;
  headlightMode: HeadlightMode;
  highBeam: boolean;
  fogLights: boolean;
  seatbeltFastened: boolean;
  seatbeltAlarmActive: boolean;
  seatbeltBlinkOn: boolean;
  seatbeltBuzzerOn: boolean;
  seatbeltChimeElapsed: number;
  buzzerMode: BuzzerMode;
  buzzerOn: boolean;
  warningBuzzerElapsed: number;
  turnSignal: TurnSignalMode;
  hazardOn: boolean;
  flasherPhaseOn: boolean;
  parkingBrake: boolean;
  bulbCheckTimer: number; // seconds remaining on key ON
  optitronBrightness: number; // 0..1 fade-in
  zeroToHundredMode: ZeroToHundredMode;
  zeroToHundredReady: boolean; // true once stationary (< 0.8 km/h) while armed
  zeroToHundredTime: number; // seconds elapsed
  zeroToHundredBest: number | null; // best recorded 0-100 time in seconds
  drivenWheelSpeedKmh: number; // rotational speed equivalent of driven wheels (exceeds speedKmh during wheelspin)
  wheelSlipRatio: number; // 0..1 normalized longitudinal tire slip
  tireTempC: number; // estimated tread surface temperature in C
  tireSmokeAmount: number; // 0..1 visual & audio tire smoke / screech intensity
  brakeGlowTemp: number; // 0..1 brake rotor thermal load
  brakeLockRatio: number; // 0..1 braking tire slip / handbrake lock
  tcsEnabled: boolean; // user toggle (only effective if vehicle hasTcs)
  espEnabled: boolean; // user toggle (only effective if vehicle hasEsp)
  absActive: boolean; // true while ABS modulator is actively pulsing brakes
  tcsActive: boolean; // true while Traction Control is trimming wheelspin torque
  espActive: boolean; // true while Stability Control is correcting chassis slip
  transferCaseMode: TransferCaseMode; // 2H / 4H / 4L for 4x4 transfer-case vehicles (F-250 Power Stroke)
  diffLocked: boolean; // true when selectable differential lock (E-Locker / DCCD 50:50 / ATTESA 50:50) is engaged
  brandModeActive: boolean; // vehicle-specific feature (Premio SNOW, M3 SPORT, GT-R R-MODE, Mustang LINE LOCK, etc.)
  acEnabled: boolean; // A/C compressor switch
  acAutoMode: boolean; // AUTO climate control loop active
  acSetTempC: number; // driver cabin target temp (16=COLD .. 32=HOT)
  acDualZoneRightC: number; // passenger zone target temp for dual-zone HVACs
  acFanSpeed: number; // 0 (OFF) .. maxFanSteps (blower speed)
  acRecirculate: boolean; // true=RECIRC, false=FRESH
  acVentMode: HvacVentMode; // FACE | BI_LEVEL | FOOT | DEFROST
  rearDefrost: boolean; // Rear window heated defroster grid
  acShowOutsideTemp: boolean; // Premio OUTSIDE TEMP display toggle
  acCompressorEngaged: boolean; // live cycling electromagnetic clutch engagement
  acCompressorTimer: number; // internal evaporator thermostat cycle timer
  acTripCount: number; // cumulative compressor clutch trips
  acLoadNm: number; // current pulley belt drag torque (Nm)
  acClutchImpulseRpm: number; // brief idle dip/catch pulse on clutch snap
  cabinTempC: number; // simulated interior cabin temperature (C)
  ventAirTempC: number; // live vent outlet air temperature (C)
  heaterStatus: 'OFF' | 'COLD_AIR' | 'WARMING' | 'HEATING'; // coolant-dependent heater output phase
  windowPosition: number; // 0 (closed) .. 1 (fully rolled down) animated glass travel
  windshieldFogLevel: number; // 0..1 interior condensation fogging
  driverComfort: DriverComfortStatus; // driver thermal comfort evaluation
  driverComfortScore: number; // 0..100 driver comfort score
  driverNeedMsg: string; // concise driver HVAC need feedback
  headingDeg: number; // 0..360 compass direction for Premio upper center green display
  lastEventMessage: string | null;
}

export const GEAR_ORDER: GearSelector[] = ['P', 'R', 'N', 'D', '3', '2', 'L'];
export const CVT_GEAR_ORDER: GearSelector[] = ['P', 'R', 'N', 'D', 'S', 'B'];
export const MT5_GEAR_ORDER: GearSelector[] = ['R', 'N', '1', '2', '3', '4', '5'];
export const MT_GEAR_ORDER: GearSelector[] = ['R', 'N', '1', '2', '3', '4', '5', '6'];
export const AT6_GEAR_ORDER: GearSelector[] = ['P', 'R', 'N', 'D', 'S'];
export const DSG_GEAR_ORDER: GearSelector[] = ['P', 'R', 'N', 'D', 'S'];
