export type IgnitionState = 'OFF' | 'ACC' | 'ON' | 'START';

export type GearSelector =
  | 'P'
  | 'R'
  | 'N'
  | 'D'
  | '3'
  | '2'
  | 'L'
  | 'S'
  | 'B'
  | 'M'
  | '1'
  | '4'
  | '5'
  | '6';

export type EngineHealth = 'HEALTHY' | 'OVERHEATED' | 'MONEY_SHIFTED' | 'SEIZED';

export type EngineVariant =
  | '1ZZ-FE'
  | '1ZZ-FE-4WD'
  | '1NZ-FE'
  | '2NZ-FE'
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
  | '13B-ROTARY'
  | '1LR-V10'
  | 'F140-V12'
  | 'ACTROS-OM471'
  | 'VOLVO-D16'
  | 'SCANIA-V8'
  | 'CUMMINS-ISX'
  | 'MAN-TGX-D26'
  | 'CD70-SINGLE'
  | 'HARLEY-VTWIN'
  | 'HAYABUSA-1340'
  | 'R1-CROSSPLANE'
  | 'NINJA-ZX10R'
  | 'DUCATI-V4';

export type TransmissionType =
  | '4AT'
  | 'CVT'
  | '4MT'
  | '5MT'
  | '6MT'
  | '6AT'
  | 'DSG6'
  | '12AT'
  | '16AT'
  | '16MT';

export type TransmissionOverride = 'STOCK' | '5MT' | '6MT' | 'DSG6' | '6AT';

export type TruckDriveMode = 'ECO' | 'STANDARD' | 'POWER';
export type RetarderStage = 0 | 1 | 2 | 3;

export type TruckCargoLoad =
  | 'BOBTAIL'
  | 'EMPTY_TRAILER'
  | 'CONTAINER_20FT'
  | 'CONTAINER_40FT'
  | 'HEAVY_44T';

export interface TruckCargoPreset {
  id: TruckCargoLoad;
  label: string;
  shortLabel: string;
  addedMassKg: number;
  addedAeroCdA: number;
  brakeScale: number;
  hasTrailer: boolean;
  containerLengthFt: 0 | 20 | 40;
  containerHex: number;
  badgeDesc: string;
}

export const TRUCK_CARGO_PRESETS: Record<TruckCargoLoad, TruckCargoPreset> = {
  BOBTAIL: {
    id: 'BOBTAIL',
    label: 'Bobtail (No Trailer)',
    shortLabel: 'Bobtail',
    addedMassKg: 0,
    addedAeroCdA: 0,
    brakeScale: 1.0,
    hasTrailer: false,
    containerLengthFt: 0,
    containerHex: 0x1e293b,
    badgeDesc: 'Tractor only · +0 t',
  },
  EMPTY_TRAILER: {
    id: 'EMPTY_TRAILER',
    label: 'Empty Chassis (+7.5 t)',
    shortLabel: 'Empty 7.5t',
    addedMassKg: 7500,
    addedAeroCdA: 1.4,
    brakeScale: 1.55,
    hasTrailer: true,
    containerLengthFt: 0,
    containerHex: 0x334155,
    badgeDesc: 'Skeleton trailer · +7.5 t',
  },
  CONTAINER_20FT: {
    id: 'CONTAINER_20FT',
    label: '20ft Container (+16 t)',
    shortLabel: '20ft · 16t',
    addedMassKg: 16000,
    addedAeroCdA: 2.4,
    brakeScale: 1.95,
    hasTrailer: true,
    containerLengthFt: 20,
    containerHex: 0x0284c7,
    badgeDesc: '20ft ISO box · +16 t',
  },
  CONTAINER_40FT: {
    id: 'CONTAINER_40FT',
    label: '40ft Container (+28 t)',
    shortLabel: '40ft · 28t',
    addedMassKg: 28000,
    addedAeroCdA: 2.9,
    brakeScale: 2.35,
    hasTrailer: true,
    containerLengthFt: 40,
    containerHex: 0xc2410c,
    badgeDesc: '40ft High-Cube · +28 t',
  },
  HEAVY_44T: {
    id: 'HEAVY_44T',
    label: 'Full 44t Max Haul (+36 t)',
    shortLabel: 'Max 44t',
    addedMassKg: 36000,
    addedAeroCdA: 3.1,
    brakeScale: 2.65,
    hasTrailer: true,
    containerLengthFt: 40,
    containerHex: 0x991b1b,
    badgeDesc: '44t GCW heavy haul · +36 t',
  },
};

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

export interface MechanicalConditionSettings {
  gradualWearEnabled: boolean; // True = driving accumulates realistic fluid, filter & mechanical wear
  // Engine lubrication, cooling & induction / combustion
  oilCondition: number; // 0..1 (1 = fresh oil, 0 = black sludged / overdue)
  oilLevel: number; // 0..1 (1 = full dipstick, < 0.25 = starved oil pressure)
  coolantLevel: number; // 0..1 (1 = full radiator/reservoir, boils down when overheating)
  coolingSystemHealth: number; // 0..1 (1 = clean radiator/water pump/thermostat/fans)
  airFilterHealth: number; // 0..1 (1 = clean intake filter, 0 = choked)
  ignitionHealth: number; // 0..1 (1 = crisp spark plugs/coils or injectors/glow)
  idleValveHealth: number; // 0..1 (1 = clean IACV/throttle body, 0 = carbon-fouled idle hunting)
  fuelSystemHealth: number; // 0..1 (1 = steady rail pressure & clean injectors)
  // Transmission fluids & internal hardware
  transFluidCondition: number; // 0..1 (1 = clean ATF/CVTF/MTF/MTF, 0 = burnt/sheared)
  transFluidLevel: number; // 0..1 (1 = full fill, low causes cavitation/flare/overheat)
  transClutchHealth: number; // 0..1 (1 = crisp bands/clutches/TC lockup/CVT belt)
  transSynchroHealth: number; // 0..1 (1 = smooth synchros/valvebody/mechatronics)
}

export const DEFAULT_MECHANICAL_CONDITION: MechanicalConditionSettings = {
  gradualWearEnabled: true,
  oilCondition: 1.0,
  oilLevel: 1.0,
  coolantLevel: 1.0,
  coolingSystemHealth: 1.0,
  airFilterHealth: 1.0,
  ignitionHealth: 1.0,
  idleValveHealth: 1.0,
  fuelSystemHealth: 1.0,
  transFluidCondition: 1.0,
  transFluidLevel: 1.0,
  transClutchHealth: 1.0,
  transSynchroHealth: 1.0,
};

export type ForcedInductionMod =
  | 'STOCK'
  | 'BOLT_ON_TURBO'
  | 'BIG_SINGLE_TURBO'
  | 'TWIN_TURBO'
  | 'SUPERCHARGER';

export type BovSoundMod =
  | 'AUTO'
  | 'SURGE_STUTUTU'
  | 'TIAL_PSH'
  | 'GTR_TWIN_CHIRP'
  | 'RX7_SEQUENTIAL'
  | 'RECIRC_QUIET';

export type IntakeMod = 'STOCK' | 'SHORT_RAM' | 'CARBON_CAI' | 'ITB_STACKS';

export type ExhaustMod =
  | 'STOCK'
  | 'SPORT_AXLEBACK'
  | 'CATBACK_DOWNPIPE'
  | 'TITANIUM_STRAIGHT';

export type ExhaustCrackleMod = 'OFF' | 'MILD' | 'AGGRESSIVE';

export type CamshaftMod = 'STOCK' | 'STREET_STAGE1' | 'RACE_STAGE2';

export type EcuTuneMod = 'STOCK' | 'STAGE1_REMAP' | 'STAGE2_E85' | 'RACE_STANDALONE';

export type CoolingMod =
  | 'STOCK'
  | 'ALUMINUM_FMIC'
  | 'RACE_TRIPLE_PASS'
  | 'BILLET_DUAL_FAN';

export type IntercoolerMod =
  | 'STOCK'
  | 'STREET_FMIC'
  | 'RACE_GARRETT_FMIC'
  | 'WATER_METH_IC';

export type OilCoolerMod = 'STOCK' | 'THERMOSTATIC_13ROW' | 'DRY_SUMP_25ROW';

export type HeadersMod = 'STOCK' | 'EQUAL_LENGTH_SS' | 'TUBULAR_TITANIUM';

export type InternalsMod =
  | 'STOCK'
  | 'FORGED_STREET'
  | 'BILLET_STROKER'
  | 'TITANIUM_HIGH_REV';

export type FuelSystemMod = 'STOCK' | 'WALBRO_550CC' | 'DUAL_PUMP_1300CC';

export type IgnitionMod = 'STOCK' | 'IRIDIUM_HIGH_ENERGY';

export type FlywheelClutchMod = 'STOCK' | 'LIGHTWEIGHT_STREET' | 'CARBON_TWIN_PLATE';

export type SuspensionMod = 'STOCK' | 'STREET_COILOVERS' | 'TRACK_AERO_COILOVERS';

export type FinalDriveMod = 'SHORT_ACCEL' | 'STOCK' | 'LONG_TOP_SPEED';

export type DifferentialMod = 'STOCK' | 'CLUTCH_2WAY_LSD';

export type TireCompoundMod = 'STOCK' | 'SPORT_SUMMER' | 'SEMI_SLICK' | 'DRAG_SLICK';

export type BrakeKitMod = 'STOCK' | 'SLOTTED_SPORT' | 'CARBON_CERAMIC';

export type WeightReductionMod = 'STOCK' | 'STAGE1_INTERIOR' | 'STAGE2_CARBON';

export interface GarageMods {
  forcedInduction: ForcedInductionMod;
  boostTargetPsi: number | null; // null = factory or kit default PSI
  bovStyle: BovSoundMod;
  intake: IntakeMod;
  headers: HeadersMod;
  exhaust: ExhaustMod;
  exhaustCrackles: ExhaustCrackleMod;
  camshafts: CamshaftMod;
  internals: InternalsMod;
  fuelSystem: FuelSystemMod;
  ignitionCoils: IgnitionMod;
  ecuTune: EcuTuneMod;
  cooling: CoolingMod;
  intercooler: IntercoolerMod;
  oilCooler: OilCoolerMod;
  flywheelClutch: FlywheelClutchMod;
  suspension: SuspensionMod;
  finalDrive: FinalDriveMod;
  differential: DifferentialMod;
  tires: TireCompoundMod;
  brakes: BrakeKitMod;
  weightReduction: WeightReductionMod;
}

export const DEFAULT_GARAGE_MODS: GarageMods = {
  forcedInduction: 'STOCK',
  boostTargetPsi: null,
  bovStyle: 'AUTO',
  intake: 'STOCK',
  headers: 'STOCK',
  exhaust: 'STOCK',
  exhaustCrackles: 'OFF',
  camshafts: 'STOCK',
  internals: 'STOCK',
  fuelSystem: 'STOCK',
  ignitionCoils: 'STOCK',
  ecuTune: 'STOCK',
  cooling: 'STOCK',
  intercooler: 'STOCK',
  oilCooler: 'STOCK',
  flywheelClutch: 'STOCK',
  suspension: 'STOCK',
  finalDrive: 'STOCK',
  differential: 'STOCK',
  tires: 'STOCK',
  brakes: 'STOCK',
  weightReduction: 'STOCK',
};

export interface GaragePreset {
  id: string;
  name: string;
  vehicleVariant?: EngineVariant; // Optional tag showing which car it was tuned on (applicable to any car)
  createdAt: number;
  mods: GarageMods;
}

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
  truckCargoLoad: TruckCargoLoad;
  removeSpeedLimiter: boolean;
  speedUnit: SpeedUnit;
  roadSurface: RoadSurface;
  bloomIntensity: number; // 0.0 .. 2.5 visual glow/bloom multiplier (default 1.25)
  motionBlurIntensity: number; // 0.0 .. 2.5 needle & speed motion blur multiplier (default 1.3)
  buzzers: BuzzerSettings;
  service: MechanicalConditionSettings;
  mods: GarageMods;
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
  actualGear: number; // -1 = R, 0 = P/N, 1..4/1..6/1..12/1..16 forward gears
  manualLockGear: number | null; // discrete paddle/manual lock gear, null = auto
  clutch: number; // 0..1 live clutch pedal travel
  cvtRatio: number; // Current live Super CVT-i belt-pulley ratio (2.396 low -> 0.426 overdrive)
  rpm: number;
  drivelineOscRpm: number; // Manual driveline torsional spring RPM bounce/jerk offset
  drivelineOscVel: number; // Torsional spring angular velocity (RPM/sec)
  manualLugLevel: number; // 0..1 high-gear low-speed lugging vibration & chug severity
  speedKmh: number;
  throttle: number;
  brake: number;
  brakeHold: boolean;
  coolantTempC: number;
  oilTempC: number;
  transTempC: number; // Transmission fluid sump temperature (C)
  transOverheated: boolean; // True when ATF/CVTF/MTF exceeds thermal threshold
  oilPressureLow: boolean; // True when low oil level/sheared hot oil drops oil pressure
  engineBoilActive: boolean; // True when coolant boils past ~103 C
  engineSteamIntensity: number; // 0..1 white steam billowing from hood/grille & tailpipe
  thermalPowerDerate: number; // 0..1 engine torque multiplier (1 = healthy, drops sharply on overheat)
  heatSeized: boolean; // True when sustained extreme overheating seized the engine block
  overheatDurationSec: number; // Accumulated critical overheat timer toward seizure
  idleInstability: number; // 0..1 irregular idle lope/hunting intensity
  misfireActive: boolean; // True during combustion misfire cylinder drop
  misfireIntensity: number; // 0..1 misfire roughness / exhaust pop likelihood
  combustionRichness: number; // 0..1 choked air filter rich black exhaust soot
  oilSmokeIntensity: number; // 0..1 blue oil-burning exhaust smoke
  transSlipAmount: number; // 0..1 live clutch/band/converter/CVT belt slip ratio
  gearGrindTriggered: boolean; // True on frame when synchro crunch/lockout occurs
  fuelLevel: number; // 0..1
  fuelAvgKmL: number; // Live trip average km/L displayed in right gauge LCD
  fuelAvgDistKm: number; // Rolling window distance (km)
  fuelAvgLitres: number; // Rolling window fuel consumed (L)
  instantFuelKmL: number; // Live instantaneous fuel economy (km/L; 0 when stationary/off, ~30+ on DFCO coast)
  fuelFlowLPerHr: number; // Live injector/fuel burn rate (L/h)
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
  startupCatchQuality?: number; // 0..1 quality of engine ignition catch (early/cold/worn catches rougher)
  startupRoughTimer?: number; // remaining seconds of post-catch stumbling/rough climb before stabilizing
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
  vtecEngaged: boolean; // true when VTEC high-lift cam profile is engaged (e.g. B16B >= 6100 RPM / F20C >= 6000 RPM and throttle > 85%)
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
  shiftTargetRpm?: number; // target RPM for rev-matched H-gate / paddle shifts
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
  launchShockNm?: number; // decaying flywheel/neutral-drop launch torque shock (Nm)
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
  kickLeverPos: number; // 0..1 touchscreen pull-down kick-starter travel
  kickCrankPulse: number; // remaining seconds of kick compression spin
  kickAttempts: number; // cumulative kicks since last engine start/cold cycle
  chokeLevel: number; // 0 = OFF, 0.5 = HALF, 1 = FULL carburetor cold choke
  coldStallTimer: number; // remaining cold post-start stall vulnerability window (sec)
  retarderStage: RetarderStage; // 0 = OFF, 1..3 = hydraulic retarder / engine compression stage
  truckDriveMode: TruckDriveMode; // ECO | STANDARD | POWER shift map for 12/16-speed trucks
  airPressurePsi: number; // 0..128 PSI dual-circuit semi-truck air brake reservoir pressure
  airCompressorActive: boolean; // belt-driven air compressor pumping up to 125 PSI
  lowAirWarning: boolean; // true when airPressurePsi < 65 PSI
  springBrakeApplied: boolean; // true when airPressurePsi < 35 PSI (maxi spring brakes lock)
  lastEventMessage: string | null;
}

export const GEAR_ORDER: GearSelector[] = ['P', 'R', 'N', 'D', '3', '2', 'L'];
export const CVT_GEAR_ORDER: GearSelector[] = ['P', 'R', 'N', 'D', 'S', 'B'];
export const MT4_GEAR_ORDER: GearSelector[] = ['N', '1', '2', '3', '4'];
export const MT5_GEAR_ORDER: GearSelector[] = ['R', 'N', '1', '2', '3', '4', '5'];
export const MT_GEAR_ORDER: GearSelector[] = ['R', 'N', '1', '2', '3', '4', '5', '6'];
export const MOTO6_GEAR_ORDER: GearSelector[] = ['1', 'N', '2', '3', '4', '5', '6'];
export const AT6_GEAR_ORDER: GearSelector[] = ['P', 'R', 'N', 'D', 'S'];
export const DSG_GEAR_ORDER: GearSelector[] = ['P', 'R', 'N', 'D', 'S'];
export const AT12_GEAR_ORDER: GearSelector[] = ['P', 'R', 'N', 'D', 'M'];
export const MT16_GEAR_ORDER: GearSelector[] = ['R', 'N', 'D'];
