import {
  EngineVariant,
  GearSelector,
  SimulatorInputs,
  SimulatorSettings,
  SimulatorState,
  TransmissionOverride,
} from '../types/simulator';
import {
  ENGINE_CATALOG,
  EngineSpec,
  GEAR_RATIOS_4AT,
  GEAR_RATIOS_DSG_DQ250,
  getEngineSpec,
  TIRE_CIRCUMFERENCE_PREMIO,
} from './engineCatalog';

const GEAR_RATIOS = GEAR_RATIOS_4AT;

const CVT_MIN_RATIO = 0.426; // K110/K111 Super CVT-i max overdrive
const CVT_SPORT_MIN_RATIO = 0.56; // S (Sport) keeps pulleys shorter for sharper response
const CVT_MAX_RATIO = 2.396; // K110/K111 OEM lowest launch ratio
const CVT_REV_RATIO = 1.668; // K110/K111 OEM reverse ratio

const SWAP_RATIOS_5MT: Record<number, number> = {
  [-1]: -3.35,
  0: 0,
  1: 3.55,
  2: 2.05,
  3: 1.38,
  4: 1.0,
  5: 0.78,
};

const SWAP_RATIOS_6MT: Record<number, number> = {
  [-1]: -3.35,
  0: 0,
  1: 3.62,
  2: 2.18,
  3: 1.54,
  4: 1.21,
  5: 1.0,
  6: 0.80,
};

const SWAP_RATIOS_DSG6: Record<number, number> = {
  [-1]: -3.40,
  0: 0,
  1: 3.56,
  2: 2.20,
  3: 1.52,
  4: 1.15,
  5: 0.90,
  6: 0.74,
};

const SWAP_RATIOS_6AT: Record<number, number> = {
  [-1]: -3.40,
  0: 0,
  1: 3.85,
  2: 2.28,
  3: 1.53,
  4: 1.15,
  5: 0.86,
  6: 0.69,
};

export function getEngineSpecs(
  variant: EngineVariant,
  transmissionOverride: TransmissionOverride = 'STOCK'
): EngineSpec {
  const base = getEngineSpec(variant);
  if (!transmissionOverride || transmissionOverride === 'STOCK' || transmissionOverride === base.transmissionType) {
    return base;
  }
  if (transmissionOverride === '5MT') {
    return {
      ...base,
      transmissionType: '5MT',
      transmissionLabel: '5MT Swap',
      gearRatios: SWAP_RATIOS_5MT,
    };
  }
  if (transmissionOverride === '6MT') {
    return {
      ...base,
      transmissionType: '6MT',
      transmissionLabel: '6MT Swap',
      gearRatios: SWAP_RATIOS_6MT,
    };
  }
  if (transmissionOverride === 'DSG6') {
    return {
      ...base,
      transmissionType: 'DSG6',
      transmissionLabel: '6-DCT Swap',
      gearRatios: SWAP_RATIOS_DSG6,
    };
  }
  return {
    ...base,
    transmissionType: '6AT',
    transmissionLabel: '6AT Swap',
    gearRatios: SWAP_RATIOS_6AT,
  };
}

/**
 * Exact factory full-load flywheel torque curves (and off-boost base curve scaled by boost).
 * Mechanical HP = (Torque_Nm * RPM) / 7127.36
 */
function getWotTorqueNm(rpm: number, variant: EngineVariant, turboBoostPsi = 0): number {
  const spec = getEngineSpec(variant);
  const pts = spec.torqueCurveBase;

  let baseTorque = pts[pts.length - 1][1];
  if (rpm <= pts[0][0]) {
    baseTorque = pts[0][1];
  } else {
    for (let i = 1; i < pts.length; i++) {
      if (rpm <= pts[i][0]) {
        const [r0, t0] = pts[i - 1];
        const [r1, t1] = pts[i];
        const frac = (rpm - r0) / (r1 - r0);
        baseTorque = t0 + (t1 - t0) * frac;
        break;
      }
    }
  }

  if (spec.hasTurbo && spec.maxBoostPsi > 0 && spec.boostTorqueGainAtMax > 0) {
    const posBoost = Math.max(0, turboBoostPsi);
    return baseTorque * (1 + (posBoost / spec.maxBoostPsi) * spec.boostTorqueGainAtMax);
  }
  return baseTorque;
}

export const GLOW_READY_TEMP_C = 25;
export const LOW_BATTERY_START_CHARGE = 0.28; // ~10.75V resting; below this starter solenoid only clicks

export function getOpenCircuitVoltage(charge: number, ambientTempC: number): number {
  const c = Math.max(0, Math.min(1, charge));
  let baseV: number;
  if (c >= 0.28) {
    // Smooth 12V lead-acid discharge curve: 0.28 -> 10.75V, 0.94 -> 12.60V, 1.0 -> 12.72V
    const norm = (c - 0.28) / 0.72;
    baseV = 10.75 + Math.pow(norm, 0.85) * 1.97;
  } else {
    // Deep discharge collapse below 10.75V down to 8.6V
    baseV = 8.6 + (c / 0.28) * 2.15;
  }
  const coldDrop = Math.max(0, (0 - ambientTempC) / 50) * 0.36;
  return baseV - coldDrop;
}

export function getGlowPlugCycleInfo(tempC: number): {
  cyclesNeeded: number;
  cycleSec: number;
  heatGainPerCycle: number;
} {
  const heatGainPerCycle = 20;
  const deficit = Math.max(0, GLOW_READY_TEMP_C - tempC);
  const cyclesNeeded = deficit <= 0 ? 1 : Math.min(4, Math.ceil(deficit / heatGainPerCycle));
  const cycleSec = tempC >= 25 ? 1.8 : 3.0;
  return { cyclesNeeded, cycleSec, heatGainPerCycle };
}

export function getRequiredCrankTime(tempC: number, variant: EngineVariant = '1ZZ-FE'): number {
  const spec = ENGINE_CATALOG[variant] || ENGINE_CATALOG['1ZZ-FE'];
  if (spec.isDiesel) {
    // High-compression diesel turns ~2-3 compression strokes (~0.85-1.2s) once glowplugs have warmed the chamber,
    // or takes longer if warm-soaked without full glow
    if (tempC >= 25) return 0.85;
    if (tempC >= 10) return 1.45 + ((25 - tempC) / 15) * 1.1;
    return 3.6;
  }
  // Smooth Arctic curve: +30C -> 0.78s, +15C -> 1.15s, 0C -> 2.4s, -20C -> 5.1s, -50C -> 8.5s
  if (tempC >= 30) return 0.78;
  if (tempC >= 15) return 0.78 + ((30 - tempC) / 15) * 0.37;
  if (tempC >= 0) return 1.15 + ((15 - tempC) / 15) * 1.25;
  if (tempC >= -20) return 2.4 + (-tempC / 20) * 2.7;
  return 5.1 + (Math.min(30, -tempC - 20) / 30) * 3.4;
}

export function createInitialSimulatorState(ambientTempC = 22): SimulatorState {
  return {
    ignition: 'OFF',
    keyInIgnition: false,
    transmissionType: '4AT',
    gearSelector: 'P',
    actualGear: 0,
    manualLockGear: null,
    clutch: 0,
    cvtRatio: CVT_MAX_RATIO,
    rpm: 0,
    speedKmh: 0,
    throttle: 0,
    brake: 0,
    brakeHold: false,
    coolantTempC: ambientTempC,
    oilTempC: ambientTempC,
    fuelLevel: 0.72, // Matches reference cluster photo (~3/4 tank)
    fuelAvgKmL: 12.8, // Realistic 2006 Premio X mixed fuel economy starting baseline
    fuelAvgDistKm: 1.92,
    fuelAvgLitres: 0.15,
    odometerKm: 92111, // Exact reference odometer 92111
    tripAKm: 142.8,
    tripBKm: 18.4,
    tripATimeSec: 4620,
    tripBTimeSec: 615,
    tripAFuelL: 11.15,
    tripBFuelL: 1.44,
    serviceDueKm: 3840,
    odoMode: 'ODO',
    isRunning: false,
    isCranking: false,
    crankProgress: 0,
    crankPhase: 0,
    requiredCrankTime: getRequiredCrankTime(ambientTempC),
    startupFlareTimer: 0,
    startupFlarePeakRpm: 0,
    coldIdleBlend: 1,
    neutralUnloadFlare: 0,
    batteryVoltage: 12.6,
    batteryCharge: 0.94,
    batteryTooLow: false,
    jumpStartTimer: 0,
    torqueConverterLockup: false,
    torqueConverterLockupBlend: 0,
    torqueConverterSlip: 0,
    turbineRpm: 0,
    isCreeping: false,
    turboBoostPsi: 0,
    turboSpool: 0,
    turboFlutterAmount: 0,
    turboFlutterPhase: 0,
    turboPeakPsi: 0,
    turboSurgeArmed: false,
    vtecEngaged: false,
    glowPlugActive: false,
    glowPlugProgress: 0,
    glowPlugCycleSec: getGlowPlugCycleInfo(ambientTempC).cycleSec,
    glowPlugTempC: ambientTempC,
    glowPlugCyclesNeeded: getGlowPlugCycleInfo(ambientTempC).cyclesNeeded,
    glowPlugCyclesDone: 0,
    glowPlugReadyToCrank: ambientTempC >= GLOW_READY_TEMP_C,
    glowPlugWarnFlash: false,
    vibrationIntensity: 0,
    shiftShock: 0,
    shiftBlendProgress: 1,
    shiftStartRatio: 0,
    shiftDuration: 0.5,
    shiftCooldown: 0,
    engineHealth: 'HEALTHY',
    moneyShiftPeakRpm: 0,
    overRevDuration: 0,
    shiftInhibitFlash: false,
    brakeToShiftFlash: false,
    doorOpen: false,
    headlightMode: 'OFF',
    highBeam: false,
    fogLights: false,
    seatbeltFastened: false,
    seatbeltAlarmActive: false,
    seatbeltBlinkOn: true,
    seatbeltBuzzerOn: false,
    seatbeltChimeElapsed: 0,
    buzzerMode: 'NONE',
    buzzerOn: false,
    warningBuzzerElapsed: 0,
    turnSignal: 'OFF',
    hazardOn: false,
    flasherPhaseOn: false,
    parkingBrake: true,
    bulbCheckTimer: 0,
    optitronBrightness: 0,
    zeroToHundredMode: 'IDLE',
    zeroToHundredReady: false,
    zeroToHundredTime: 0,
    zeroToHundredBest: null,
    drivenWheelSpeedKmh: 0,
    wheelSlipRatio: 0,
    tireTempC: ambientTempC,
    tireSmokeAmount: 0,
    brakeGlowTemp: 0,
    brakeLockRatio: 0,
    tcsEnabled: false,
    espEnabled: false,
    absActive: false,
    tcsActive: false,
    espActive: false,
    transferCaseMode: '2H',
    diffLocked: false,
    brandModeActive: false,
    acEnabled: false,
    acAutoMode: false,
    acSetTempC: 22,
    acDualZoneRightC: 22,
    acFanSpeed: 0,
    acRecirculate: false,
    acVentMode: 'FACE',
    rearDefrost: false,
    acShowOutsideTemp: false,
    acCompressorEngaged: false,
    acCompressorTimer: -1,
    acTripCount: 0,
    acLoadNm: 0,
    acClutchImpulseRpm: 0,
    cabinTempC: ambientTempC,
    ventAirTempC: ambientTempC,
    heaterStatus: 'OFF',
    windowPosition: 0.22,
    windshieldFogLevel: ambientTempC <= 8 ? 0.42 : 0,
    driverComfort:
      ambientTempC >= 29
        ? 'HOT_STRESS'
        : ambientTempC >= 26
        ? 'WARM'
        : ambientTempC <= 8
        ? 'FREEZING'
        : ambientTempC <= 14
        ? 'COOL'
        : 'COMFORTABLE',
    driverComfortScore: ambientTempC >= 18 && ambientTempC <= 24 ? 95 : 55,
    driverNeedMsg:
      ambientTempC >= 27
        ? `Cabin warm (${Math.round(ambientTempC)}°C) — Turn on A/C`
        : ambientTempC <= 13
        ? `Cabin cold (${Math.round(ambientTempC)}°C) — Set Heater`
        : `Cabin comfortable (${Math.round(ambientTempC)}°C)`,
    headingDeg: 18,
    lastEventMessage: null,
  };
}

function getMaxAllowedGear(selector: GearSelector): number {
  switch (selector) {
    case 'D':
      return 4;
    case '3':
      return 3;
    case '2':
      return 2;
    case 'L':
      return 1;
    default:
      return 0;
  }
}

export function computeTargetAutoGear(
  selector: GearSelector,
  currentGear: number,
  speedKmh: number,
  throttle: number,
  allowMoneyShift: boolean,
  finalDrive: number,
  snowMode = false
): { targetGear: number; isMoneyShift: boolean } {
  if (selector === 'P' || selector === 'N') return { targetGear: 0, isMoneyShift: false };
  if (selector === 'R') return { targetGear: -1, isMoneyShift: false };

  const maxGear = getMaxAllowedGear(selector);
  const wheelRpm = (speedKmh * 1000) / (60 * TIRE_CIRCUMFERENCE_PREMIO);
  const gearRpm = (g: number) => wheelRpm * (GEAR_RATIOS[g] || 0) * finalDrive;

  // Slightly scale high throttle so 92%+ pedal cleanly achieves full WOT shift points
  const tps = Math.min(1, throttle / 0.92);
  // Progressive Toyota Super ECT shift curve: smooth early upshifts at light 20-40% throttle, full WOT at 100%
  const tpsShift = Math.pow(tps, 1.45);
  const snowOffset = snowMode ? -220 : 0;

  // RPM-referenced Toyota Super ECT 4AT shift schedule:
  // Early overdrive upshift at light cruise (~48-55 km/h -> 1,220-1,400 RPM);
  // full WOT stays at 1->2 @ 5700 RPM, 2->3 @ 5600 RPM, 3->4 @ 5500 RPM
  const upRpm1to2 = 2050 + tpsShift * 3650;
  const upRpm2to3 = Math.max(1500, 1900 + snowOffset + tpsShift * 3700);
  const upRpm3to4 = Math.max(1350, 1740 + snowOffset + tpsShift * 3760);

  // Premio ECT SNOW mode starts 4AT in 2nd gear in D or 3 (unless selector is L/2 forcing lower)
  const minForwardGear = snowMode && (selector === 'D' || selector === '3') && maxGear >= 2 ? 2 : 1;
  let desired = currentGear <= 0 ? minForwardGear : Math.max(minForwardGear, Math.min(currentGear, maxGear));

  // If user manually downshifted selector below currentGear (e.g. D -> 2 or 3 -> L at speed)
  if (currentGear > maxGear) {
    const downshiftTurbineRpm = gearRpm(maxGear);
    if (allowMoneyShift || downshiftTurbineRpm < 6400) {
      return { targetGear: maxGear, isMoneyShift: downshiftTurbineRpm > 6550 };
    } else {
      return { targetGear: currentGear, isMoneyShift: false };
    }
  }

  const curRpm = gearRpm(desired);

  // Progressive upshifts within allowed gate
  if (desired === 1 && maxGear >= 2 && curRpm > upRpm1to2) {
    desired = 2;
  } else if (desired === 2 && maxGear >= 3 && curRpm > upRpm2to3) {
    desired = 3;
  } else if (desired === 3 && maxGear >= 4 && curRpm > upRpm3to4) {
    desired = 4;
  } else if (desired === 4) {
    const cand3 = gearRpm(3);
    const lowCoast = curRpm < 1020; // Downshift back to 3rd below ~41 km/h to prevent lugging
    const wotKickdown = throttle > 0.85 && cand3 < upRpm3to4 - 350;
    if ((lowCoast || wotKickdown) && cand3 < 6050) desired = 3;
  } else if (desired === 3) {
    const cand2 = gearRpm(2);
    const lowCoast = curRpm < 1050 + tpsShift * 200;
    const wotKickdown = tps > 0.78 && cand2 < upRpm2to3 - 450;
    if ((lowCoast || wotKickdown) && cand2 < 6050) desired = 2;
  } else if (desired === 2 && minForwardGear < 2) {
    const cand1 = gearRpm(1);
    const lowCoast = curRpm < 1000 + tpsShift * 180;
    const wotKickdown = tps > 0.82 && cand1 < upRpm1to2 - 480;
    if ((lowCoast || wotKickdown) && cand1 < 6050) desired = 1;
  }

  return { targetGear: Math.min(desired, maxGear), isMoneyShift: false };
}

function computeTarget6SpeedAutoGear(
  selector: GearSelector,
  currentGear: number,
  speedKmh: number,
  throttle: number,
  spec: EngineSpec,
  brandModeActive = false
): number {
  if (selector === 'P' || selector === 'N') return 0;
  if (selector === 'R') return -1;

  const wheelRpm = (speedKmh * 1000) / (60 * spec.tireCircumferenceM);
  const ratios = spec.gearRatios || GEAR_RATIOS_DSG_DQ250;
  const gearRpm = (g: number) => wheelRpm * (ratios[g] || 0) * spec.finalDrive;
  const isSport = selector === 'S' || (brandModeActive && (spec.id === 'M156-V8' || spec.id === 'VR38-V6TT'));
  const isTow = brandModeActive && spec.id === 'POWERSTROKE-V8';
  const isWinter2ndStart = brandModeActive && spec.id === '2.0-TDI' && selector === 'D';
  const tps = Math.min(1, throttle / 0.92);

  let minUp: number;
  let spanUp: number;
  let downRpmFloor: number;
  let kickdownCap: number;

  if (spec.id === '2.0-TDI') {
    minUp = isSport ? 2450 : isWinter2ndStart ? 1480 : 1620;
    spanUp = isSport ? 2050 : 2550;
    downRpmFloor = isSport ? 1700 : 1080;
    kickdownCap = isSport ? 3950 : 3550;
  } else if (spec.isDiesel) {
    // Big 6.7L Power Stroke V8 Diesel: Tow/Haul holds gears higher under load
    minUp = isSport || isTow ? 2050 : 1520;
    spanUp = isSport || isTow ? 1550 : 1920;
    downRpmFloor = isTow ? 1550 : isSport ? 1350 : 960;
    kickdownCap = isSport || isTow ? 3250 : 2950;
  } else {
    // Petrol 6-DCT (GT-R VR38) & 6AT (AMG M156 V8): high-revving shift schedule
    const red = spec.redlineRpm;
    minUp = isSport ? 2800 : 1850;
    spanUp = (isSport ? red - 200 : red - 450) - minUp;
    downRpmFloor = isSport ? 2100 : 1180;
    kickdownCap = red - 1100;
  }

  const baseUpRpm = minUp + Math.pow(tps, 1.35) * spanUp;
  const minForwardGear = isWinter2ndStart ? 2 : 1;
  let desired = currentGear <= 0 ? minForwardGear : Math.max(minForwardGear, Math.min(6, currentGear));
  const curRpm = gearRpm(desired);
  const gearUpRpm = isSport ? baseUpRpm : baseUpRpm - (desired >= 4 ? (spec.isDiesel ? 140 : 260) : 0);

  if (desired < 6 && curRpm > gearUpRpm) {
    desired += 1;
  } else if (desired > minForwardGear) {
    const prevRpm = gearRpm(desired - 1);
    const kickdown = throttle > (isSport ? 0.72 : 0.85) && prevRpm < kickdownCap;
    if ((curRpm < downRpmFloor || kickdown) && prevRpm < spec.redlineRpm - 250) {
      desired -= 1;
    }
  }
  return desired;
}

export function stepSimulatorPhysics(
  prev: SimulatorState,
  inputs: SimulatorInputs,
  settings: SimulatorSettings,
  dt: number
): {
  next: SimulatorState;
  shiftOccurred: { from: number; to: number; moneyShift: boolean } | null;
  glowRelayEvent: 'START' | 'READY' | 'NEED_REGLOW' | null;
  deadBatteryClick: boolean;
  shiftAlertBeep: boolean;
  acCompressorEvent: 'ENGAGE' | 'DISENGAGE' | null;
} {
  const specs = getEngineSpecs(settings.engineVariant, settings.transmissionOverride);
  const clampedDt = Math.min(0.05, Math.max(0.001, dt));
  let shiftOccurred: { from: number; to: number; moneyShift: boolean } | null = null;
  let glowRelayEvent: 'START' | 'READY' | 'NEED_REGLOW' | null = null;
  let deadBatteryClick = false;
  let shiftAlertBeep = false;
  let acCompressorEvent: 'ENGAGE' | 'DISENGAGE' | null = null;

  const s: SimulatorState = { ...prev };
  s.jumpStartTimer = Math.max(0, (prev.jumpStartTimer || 0) - clampedDt);
  const isCvt = specs.transmissionType === 'CVT';
  const is5Mt = specs.transmissionType === '5MT';
  const is6Mt = specs.transmissionType === '6MT';
  const isManual = is5Mt || is6Mt;
  const isClutchManual = isManual && settings.manualControlMode === 'CLUTCH';
  const isPaddlesMode = settings.manualControlMode === 'PADDLES';
  const isDsg = specs.transmissionType === 'DSG6';
  const isAt6 = specs.transmissionType === '6AT';
  const is6SpeedAuto = isDsg || isAt6;
  const isDiesel = specs.isDiesel;
  const hasGlowPlugs = specs.hasGlowPlugs;
  const isTwinTurbo = specs.isTwinTurbo;
  const hasTurbo = specs.hasTurbo;
  const maxForwardGear = is5Mt ? 5 : isManual || is6SpeedAuto ? 6 : 4;
  const activeRatios = specs.gearRatios;
  s.transmissionType = specs.transmissionType;
  s.clutch = isClutchManual ? Math.max(0, Math.min(1, inputs.clutch ?? 0)) : 0;
  // Clear manual paddle gear lock if not in D/S auto or if paddles disabled
  if (isManual || isCvt || !isPaddlesMode || (s.gearSelector !== 'D' && s.gearSelector !== 'S')) {
    s.manualLockGear = null;
  } else if (s.manualLockGear !== null && s.speedKmh < 5 && s.manualLockGear > 1 && s.throttle < 0.15) {
    // Auto-downshift to 1st at a stop so M-mode doesn't lug from 0 km/h
    s.manualLockGear = 1;
  }
  const clutchCoupling = isClutchManual
    ? Math.max(0, Math.min(1, 1 - (s.clutch - 0.18) / 0.58))
    : 1;

  // Enforce authentic per-vehicle safety equipment (e.g. Premio has ABS only; no fake TCS/ESP)
  if (!specs.hasTcs) s.tcsEnabled = false;
  if (!specs.hasEsp) s.espEnabled = false;
  s.absActive = false;
  s.tcsActive = false;
  s.espActive = false;
  s.brakeLockRatio = 0;

  if (!specs.hasTransferCase && s.transferCaseMode !== '2H') {
    s.transferCaseMode = '2H';
  }
  if (!specs.hasDiffLock && s.diffLocked) {
    s.diffLocked = false;
  }
  const transferRangeMult = specs.hasTransferCase && s.transferCaseMode === '4L' ? 2.72 : 1.0;

  // Road surface friction & tire thermal grip calculation
  const surfaceMu =
    settings.roadSurface === 'SNOW' ? 0.34 : settings.roadSurface === 'WET' ? 0.63 : 1.0;
  const tireTempC = prev.tireTempC ?? settings.ambientTempC;
  const tireWarmthFactor =
    tireTempC < 12
      ? 0.92 + Math.max(0, (tireTempC + 20) / 32) * 0.08
      : tireTempC <= 85
      ? 1.0 + ((tireTempC - 12) / 73) * 0.06
      : Math.max(0.91, 1.06 - (tireTempC - 85) * 0.0025);
  const diffLockGripMult =
    specs.hasDiffLock && s.diffLocked
      ? settings.roadSurface === 'DRY'
        ? 1.16
        : 1.28
      : specs.hasLsd
      ? settings.roadSurface === 'DRY'
        ? 1.05
        : 1.08
      : 1.0;
  const effectiveMu = specs.tireCompoundMu * surfaceMu * tireWarmthFactor * diffLockGripMult;

  // Normalize gearSelector safely when swapping between 4AT <-> CVT <-> 5MT <-> 6MT <-> 6AT <-> DSG6
  if (isManual) {
    if (s.gearSelector === 'P' || s.gearSelector === 'D' || s.gearSelector === 'S' || s.gearSelector === 'B' || s.gearSelector === 'L') {
      s.gearSelector = s.speedKmh < 2 ? 'N' : '3';
      s.actualGear = s.gearSelector === 'N' ? 0 : 3;
    } else if (is5Mt && s.gearSelector === '6') {
      s.gearSelector = '5';
      s.actualGear = 5;
    }
  } else if (is6SpeedAuto) {
    if (s.gearSelector === 'B' || s.gearSelector === 'L' || s.gearSelector === '1' || s.gearSelector === '2' || s.gearSelector === '3' || s.gearSelector === '4' || s.gearSelector === '5' || s.gearSelector === '6') {
      s.gearSelector = s.speedKmh < 2 ? 'P' : 'D';
      s.actualGear = s.gearSelector === 'P' ? 0 : Math.min(6, Math.max(1, prev.actualGear || 3));
    }
  } else if (isCvt) {
    if (s.gearSelector === '3' || s.gearSelector === '2' || s.gearSelector === 'L' || s.gearSelector === '1' || s.gearSelector === '4' || s.gearSelector === '5' || s.gearSelector === '6') {
      s.gearSelector =
        s.gearSelector === '3'
          ? 'S'
          : s.gearSelector === '4' || s.gearSelector === '5' || s.gearSelector === '6'
          ? 'D'
          : 'B';
    }
  } else {
    if (s.gearSelector === 'S' || s.gearSelector === 'B' || s.gearSelector === '1' || s.gearSelector === '4' || s.gearSelector === '5' || s.gearSelector === '6') {
      if (s.gearSelector === 'S') {
        s.gearSelector = '3';
        s.actualGear = 3;
      } else if (s.gearSelector === 'B' || s.gearSelector === '1') {
        s.gearSelector = '2';
        s.actualGear = 2;
      } else {
        s.gearSelector = 'D';
      }
    }
  }

  // Realistic drive-by-wire throttle body & intake plenum latency
  const rawPedal = Math.max(0, Math.min(1, inputs.throttle));
  const throttleSlewRate = rawPedal > prev.throttle ? 4.4 : 7.5;
  s.throttle = prev.throttle + (rawPedal - prev.throttle) * Math.min(1, throttleSlewRate * clampedDt);
  if (rawPedal === 0 && s.throttle < 0.004) s.throttle = 0;
  s.brake = s.brakeHold ? Math.max(0.85, inputs.brake) : Math.max(0, Math.min(1, inputs.brake));
  s.shiftShock = s.shiftShock * Math.exp(-10 * clampedDt);
  if (Math.abs(s.shiftShock) < 0.005) s.shiftShock = 0;
  s.shiftCooldown = Math.max(0, prev.shiftCooldown - clampedDt);

  // Physical key removal forces cylinder to LOCK/OFF
  if (!s.keyInIgnition) {
    s.ignition = 'OFF';
  }

  // Optitron / Cluster progressive illumination fade:
  // - Newer self-illuminated / Optitron / digital clusters ONLY light up with ignition (stay dark when IGN OFF/ACC even if headlights are ON)
  // - Classic analog clusters illuminate dials at 62% when exterior parking/headlights are turned ON with ignition OFF
  // - Authentic Toyota Optitron trait: IG2 / dial face backlighting blacks out during cranking while red LED needles stay glowing!
  const isPremioVariant =
    settings.engineVariant === '1ZZ-FE' ||
    settings.engineVariant === '1ZZ-FE-4WD' ||
    settings.engineVariant === '1AZ-FSE' ||
    settings.engineVariant === '1NZ-FE';
  const isClassicBacklitVariant =
    settings.engineVariant === 'B16B-VTEC' ||
    settings.engineVariant === '2JZ-GTE' ||
    settings.engineVariant === '13B-ROTARY' ||
    settings.engineVariant === '2.0-TDI' ||
    settings.engineVariant === 'S54-I6';
  const isIgnOn = s.ignition === 'ON' || s.ignition === 'START';
  const extLightsActive =
    s.headlightMode === 'PARK' ||
    s.headlightMode === 'LOW' ||
    (s.headlightMode === 'AUTO' && isIgnOn);
  const targetBrightness =
    isPremioVariant && s.isCranking
      ? 0.015
      : isIgnOn
      ? 1
      : isClassicBacklitVariant && extLightsActive
      ? 0.62
      : 0;
  const fadeRate =
    isPremioVariant && s.isCranking
      ? 20.0
      : targetBrightness > s.optitronBrightness
      ? 3.4
      : 5.0;
  s.optitronBrightness += (targetBrightness - s.optitronBrightness) * Math.min(1, fadeRate * clampedDt);

  if (s.bulbCheckTimer > 0) {
    s.bulbCheckTimer = Math.max(0, s.bulbCheckTimer - clampedDt);
  }

  // If ignition is OFF or ACC, engine shuts off immediately
  if (s.ignition === 'OFF' || s.ignition === 'ACC') {
    s.isRunning = false;
    s.isCranking = false;
    s.crankProgress = 0;
    s.startupFlareTimer = 0;
    s.vtecEngaged = false;
  }

  // ===========================================================================
  // DIESEL MULTI-CYCLE GLOWPLUG CHAMBER PRE-HEAT SIMULATION (2.0 TDI & POWER STROKE V8)
  // ===========================================================================
  if (!hasGlowPlugs) {
    s.glowPlugActive = false;
    s.glowPlugProgress = 0;
    s.glowPlugCycleSec = 0;
    s.glowPlugTempC = Math.max(s.coolantTempC, settings.ambientTempC);
    s.glowPlugCyclesNeeded = 1;
    s.glowPlugCyclesDone = 0;
    s.glowPlugReadyToCrank = true;
    s.glowPlugWarnFlash = false;
  } else {
    const startChamberTemp = prev.glowPlugTempC;
    if (s.isRunning) {
      s.glowPlugActive = false;
      s.glowPlugProgress = 1;
      s.glowPlugTempC = Math.max(s.coolantTempC + 25, startChamberTemp);
      s.glowPlugReadyToCrank = true;
      s.glowPlugWarnFlash = false;
    } else if (s.ignition === 'OFF' || s.ignition === 'ACC') {
      // Chamber retains glow warmth gently so OFF -> ON multi-glow cycling builds heat cumulatively
      s.glowPlugActive = false;
      s.glowPlugProgress = 0;
      s.glowPlugWarnFlash = false;
      const eqTemp = Math.max(s.coolantTempC, settings.ambientTempC);
      if (s.glowPlugTempC > eqTemp) {
        s.glowPlugTempC = Math.max(eqTemp, s.glowPlugTempC - 0.12 * clampedDt);
      } else {
        s.glowPlugTempC = eqTemp;
      }
      if (s.glowPlugTempC <= eqTemp + 1) {
        s.glowPlugCyclesDone = 0;
      }
      const offInfo = getGlowPlugCycleInfo(s.glowPlugTempC);
      s.glowPlugCyclesNeeded = offInfo.cyclesNeeded + s.glowPlugCyclesDone;
      s.glowPlugCycleSec = offInfo.cycleSec;
      s.glowPlugReadyToCrank = s.glowPlugTempC >= GLOW_READY_TEMP_C;
    } else {
      if (s.glowPlugActive) {
        const info = getGlowPlugCycleInfo(startChamberTemp);
        const lockedSec = prev.glowPlugCycleSec > 0 ? prev.glowPlugCycleSec : info.cycleSec;
        s.glowPlugCycleSec = lockedSec;
        const rate = 1 / lockedSec;
        const nextProg = Math.min(1, prev.glowPlugProgress + rate * clampedDt);
        const stepProgress = nextProg - prev.glowPlugProgress;
        s.glowPlugProgress = nextProg;
        s.glowPlugTempC = Math.min(95, prev.glowPlugTempC + stepProgress * info.heatGainPerCycle);

        if (nextProg >= 1) {
          // Glow cycle complete — turn indicator OFF cleanly and increment count
          s.glowPlugActive = false;
          s.glowPlugCyclesDone = prev.glowPlugCyclesDone + 1;
          s.glowPlugReadyToCrank = s.glowPlugTempC >= GLOW_READY_TEMP_C;
          const remainInfo = getGlowPlugCycleInfo(s.glowPlugTempC);
          s.glowPlugCyclesNeeded = s.glowPlugReadyToCrank
            ? s.glowPlugCyclesDone
            : s.glowPlugCyclesDone + remainInfo.cyclesNeeded;
          if (s.glowPlugReadyToCrank) {
            glowRelayEvent = 'READY';
            s.lastEventMessage = 'Glow ready — start';
          } else {
            glowRelayEvent = 'NEED_REGLOW';
            s.lastEventMessage = `Chamber ${Math.round(s.glowPlugTempC)}°C · Cycle OFF→ON (${s.glowPlugCyclesDone}/${s.glowPlugCyclesNeeded})`;
          }
        }
      } else {
        s.glowPlugReadyToCrank = s.glowPlugTempC >= GLOW_READY_TEMP_C;
      }
    }
  }

  s.requiredCrankTime = getRequiredCrankTime(isDiesel ? s.glowPlugTempC : s.coolantTempC, settings.engineVariant);

  // Neutral/Clutch safety switch: crank in P/N, or in gear if Clutch pedal is pressed in Clutch mode
  const clutchPressedForCrank = isClutchManual && s.clutch >= 0.55;
  const canCrankGear = s.gearSelector === 'P' || s.gearSelector === 'N' || clutchPressedForCrank;
  const batteryBlocked = prev.batteryCharge < LOW_BATTERY_START_CHARGE && s.jumpStartTimer <= 0;
  let deadCrankAttempt = false;

  // Cranking & Cold Start logic
  if (
    inputs.cranking &&
    s.keyInIgnition &&
    s.ignition === 'START' &&
    !s.isRunning &&
    s.engineHealth !== 'SEIZED' &&
    s.fuelLevel > 0.005
  ) {
    if (!canCrankGear) {
      s.isCranking = false;
      s.rpm = Math.max(0, s.rpm - 900 * clampedDt);
      s.lastEventMessage = isClutchManual
        ? 'Press Clutch (or shift to N) to crank'
        : 'Shift to P or N to crank';
    } else if (batteryBlocked) {
      // Weak battery cannot spin starter motor — solenoid chatters & voltage collapses
      deadCrankAttempt = true;
      s.isCranking = false;
      s.crankProgress = 0;
      s.rpm = Math.max(0, s.rpm - 900 * clampedDt);
      s.batteryTooLow = true;
      s.lastEventMessage = 'Battery dead — Jump Start';
      const nowMs = performance.now();
      const prevMs = nowMs - clampedDt * 1000;
      if (Math.floor(nowMs / 145) !== Math.floor(prevMs / 145)) {
        deadBatteryClick = true;
      }
    } else {
      s.isCranking = true;
      const thermalRefC = isDiesel ? s.glowPlugTempC : s.coolantTempC;
      // 1.0 at +25C, ~0.18 at -20C, 0.0 at -50C Arctic extreme cold
      const tempFactor =
        thermalRefC >= -20
          ? 0.18 + Math.max(0, Math.min(1, (thermalRefC + 20) / 45)) * 0.82
          : Math.max(0, ((thermalRefC + 50) / 30) * 0.18);
      const coldDieselSluggish = isDiesel && !s.glowPlugReadyToCrank;
      const baseCrankRpm = isDiesel
        ? (coldDieselSluggish ? 68 + tempFactor * 82 : 115 + tempFactor * 119)
        : 84 + tempFactor * 148;
      const crankFreqRad = (baseCrankRpm / 60) * Math.PI * 2;
      s.crankPhase = (s.crankPhase + crankFreqRad * clampedDt) % (Math.PI * 200);

      // 4-cyl compression strokes happen 2x per crankshaft revolution (stronger pulse on 17:1 TDI diesel)
      const compAmp = isDiesel ? 50 - tempFactor * 20 : 38 - tempFactor * 18;
      const compressionDip = Math.sin(s.crankPhase * 2) * compAmp;
      s.rpm = Math.max(45, baseCrankRpm + compressionDip);

      if (isDiesel && s.glowPlugTempC < 8) {
        // Ice-cold diesel cylinder without sufficient glowplug cycles refuses to catch!
        s.glowPlugActive = false;
        s.glowPlugWarnFlash = true;
        s.crankProgress = Math.min(0.42, prev.crankProgress + clampedDt * 0.25);
        // Cough/stumble compression sputter
        if (Math.sin(s.crankPhase * 1.5) > 0.72) {
          s.rpm += 68;
        }
        s.lastEventMessage =
          s.glowPlugActive || prev.glowPlugActive
            ? 'Wait for glow plugs'
            : `Too cold (${Math.round(s.glowPlugTempC)}°C) · Cycle OFF→ON`;
      } else {
        s.glowPlugWarnFlash = false;
        // Progress toward ignition catch
        const throttleAssist = s.throttle > 0.15 && thermalRefC < 5 ? 1.12 : 1.0;
        const speedMult = isDiesel && !s.glowPlugReadyToCrank ? 0.42 : 1.0;
        s.crankProgress += (clampedDt / s.requiredCrankTime) * throttleAssist * speedMult;

        // Cold start stumble sputters near 60% & 85% progress when cold
        if (thermalRefC < 8 && ((s.crankProgress > 0.58 && s.crankProgress < 0.68) || (s.crankProgress > 0.82 && s.crankProgress < 0.90))) {
          s.rpm += isDiesel ? 125 : 95;
        }

        if (s.crankProgress >= 1) {
          s.isRunning = true;
          s.isCranking = false;
          s.crankProgress = 0;
          s.glowPlugActive = false;
          s.glowPlugWarnFlash = false;
          // Smooth post-crank flare target (ramps gradually from cranking RPM instead of snapping in 1 frame)
          const coldFlare = isDiesel
            ? 1100 + Math.min(1.2, Math.max(0, (25 - s.coolantTempC) / 45)) * 340
            : 1280 + Math.min(1.2, Math.max(0, (30 - s.coolantTempC) / 50)) * 680;
          s.startupFlarePeakRpm = coldFlare;
          s.startupFlareTimer = isDiesel ? 0.72 : 0.82;
          s.coldIdleBlend = 1;
          s.vibrationIntensity = Math.min(1, (isDiesel ? 0.48 : 0.32) + (1 - tempFactor) * 0.35);
          s.lastEventMessage = s.coolantTempC < 5 ? 'Cold fast idle' : null;
        }
      }
    }
  } else {
    s.isCranking = false;
    if (!s.isRunning) {
      s.crankProgress = Math.max(0, s.crankProgress - clampedDt * 1.6);
      s.coldIdleBlend = 1;
    }
  }

  // Temperature-dependent fast idle RPM + gear/brake load drop + P/N unload flare:
  // - In P/N: normal Premio warm idle is ~800 RPM (plus any cold fast-idle boost).
  // - Shifting from active gear -> N or P unloads torque converter, flaring RPM ~+200 RPM briefly before settling back to base idle.
  // - In active gear (D/R/S/B/1..6): cold fast idle cancels and loaded idle drops lower than P/N, especially with brake fully applied!
  const prevWasInGear = prev.gearSelector !== 'P' && prev.gearSelector !== 'N';
  const inNeutralOrPark = s.gearSelector === 'P' || s.gearSelector === 'N';
  if (!inNeutralOrPark) {
    s.coldIdleBlend = Math.max(0, (prev.coldIdleBlend ?? 1) - clampedDt * 2.6);
    s.neutralUnloadFlare = 0;
    if (s.startupFlareTimer > 0) {
      s.startupFlareTimer = Math.max(0, s.startupFlareTimer - clampedDt * 4.5);
    }
  } else if (s.isRunning) {
    s.coldIdleBlend = Math.min(1, (prev.coldIdleBlend ?? 0) + clampedDt * 0.42);
    if (prevWasInGear) {
      // Unloading from Drive/Reverse into N/P surges ~200 RPM above base P/N idle before settling back
      s.neutralUnloadFlare = isDiesel ? 140 : 210;
    } else if (s.neutralUnloadFlare > 0) {
      // Hold flare target until RPM actually crests near the +200 peak, then smoothly decay back to base idle
      const expectedBase = specs.warmIdleRpm + Math.min(1450, Math.max(0, (75 - s.coolantTempC) / 95) * 1180) * s.coldIdleBlend;
      if (s.rpm >= expectedBase + s.neutralUnloadFlare - 40) {
        s.neutralUnloadFlare = Math.max(0, s.neutralUnloadFlare - (isDiesel ? 125 : 155) * clampedDt);
      } else {
        s.neutralUnloadFlare = Math.max(0, s.neutralUnloadFlare - 28 * clampedDt);
      }
    }
  } else {
    s.neutralUnloadFlare = 0;
  }

  // Smooth power-window regulator travel (~1.6s full travel) toward settings.windowCrack
  const targetWindow = Math.max(0, Math.min(1, settings.windowCrack));
  const prevWin = prev.windowPosition ?? targetWindow;
  const winDiff = targetWindow - prevWin;
  const winStep = 0.65 * clampedDt;
  s.windowPosition =
    Math.abs(winDiff) <= winStep ? targetWindow : prevWin + Math.sign(winDiff) * winStep;

  // HVAC Climate Control, AUTO Mode, Compressor Clutch Cycling & Mechanical Load
  const hvacPowered = isIgnOn && !s.isCranking;
  const maxFan = specs.climate.maxFanSteps;
  if (!specs.climate.hasAuto && s.acAutoMode) {
    s.acAutoMode = false;
  }
  if (!hvacPowered) {
    s.acCompressorEngaged = false;
    s.acCompressorTimer = -1;
    s.acLoadNm = 0;
    s.acClutchImpulseRpm = 0;
  } else {
    // Clamp fan steps when switching between 7-step and 4-step HVAC vehicles
    if (s.acFanSpeed > maxFan) {
      s.acFanSpeed = maxFan;
    }

    // Automatic Climate Control loop (with hysteresis deadbands to prevent A/C chatter)
    if (s.acAutoMode && specs.climate.hasAuto) {
      const targetC = s.acSetTempC;
      const errC = s.cabinTempC - targetC;
      const waitingColdHeater = errC < -0.6 && s.coolantTempC < 40 && s.windshieldFogLevel <= 0.35;
      const desiredFan = waitingColdHeater
        ? 1 // Real AUTO holds low fan while waiting on cold engine coolant, warming up automatically as coolant reaches 40C+
        : Math.min(maxFan, Math.max(1, Math.round(1 + Math.abs(errC) * 0.72)));
      s.acFanSpeed = desiredFan;
      if (s.windshieldFogLevel > 0.35 && settings.ambientTempC < 14) {
        s.acVentMode = 'DEFROST';
        s.acEnabled = true;
        s.acRecirculate = false;
      } else if (errC > 0.8 || targetC <= 18) {
        s.acVentMode = 'FACE';
        s.acEnabled = true;
        s.acRecirculate = errC > 4.5;
      } else if (errC < -0.8 || targetC >= 27) {
        s.acVentMode = 'FOOT';
        s.acEnabled = false;
        s.acRecirculate = false;
      } else {
        s.acVentMode = 'BI_LEVEL';
        // Schmitt trigger hysteresis prevents toggling around setpoint
        s.acEnabled = prev.acEnabled ? errC > -0.65 : errC >= 0.45;
        s.acRecirculate = false;
      }
    }

    // A/C Compressor Magnetic Clutch & Cycling Thermostat Logic
    const overheatCutout = s.coolantTempC > 105;
    const freezeCutout = settings.ambientTempC < (s.acVentMode === 'DEFROST' ? -4 : 1);
    const hasCoolingDemand =
      s.acVentMode === 'DEFROST' ||
      s.acSetTempC <= 17.5 ||
      (prev.acCompressorEngaged
        ? s.cabinTempC > s.acSetTempC - 1.3
        : s.cabinTempC > s.acSetTempC - 0.1);

    const compressorEligible =
      s.isRunning &&
      s.engineHealth !== 'SEIZED' &&
      s.acEnabled &&
      s.acFanSpeed > 0 &&
      !overheatCutout &&
      !freezeCutout &&
      hasCoolingDemand;

    // Realistic evaporator thermostat cycling: longer ON duty when cabin is hot or high fan speed
    const thermalLoadFrac = Math.max(
      0.15,
      Math.min(1, (s.cabinTempC - s.acSetTempC + 2.5) / 14 + (s.acFanSpeed / maxFan) * 0.28)
    );
    const onDurationSec = 6.0 + thermalLoadFrac * 8.5; // 6.0s .. 14.5s ON
    const offDurationSec = Math.max(3.8, 6.8 - thermalLoadFrac * 3.0); // 3.8s .. 6.8s OFF

    if (!compressorEligible) {
      if (prev.acCompressorEngaged) {
        acCompressorEvent = 'DISENGAGE';
      }
      s.acCompressorEngaged = false;
      if (prev.acCompressorEngaged) {
        s.acCompressorTimer = 0.001;
      } else if (prev.acCompressorTimer < 0) {
        s.acCompressorTimer = -1;
      } else {
        s.acCompressorTimer = Math.min(offDurationSec + 1, prev.acCompressorTimer + clampedDt);
      }
    } else {
      const manualJustArmed = !prev.acEnabled && s.acEnabled;
      const readyToEngage =
        !prev.acCompressorEngaged &&
        (prev.acCompressorTimer < 0 ||
          prev.acCompressorTimer >= offDurationSec ||
          (manualJustArmed && prev.acCompressorTimer >= 1.2));

      if (readyToEngage) {
        // Clutch snaps ON -> increment compressor trips & trigger crisp initial bog before holding lower idle RPM
        s.acCompressorEngaged = true;
        s.acCompressorTimer = 0.001;
        s.acTripCount = (prev.acTripCount || 0) + 1;
        s.acClutchImpulseRpm = -45;
        acCompressorEvent = 'ENGAGE';
      } else {
        const nextTimer = Math.max(0.001, (prev.acCompressorTimer || 0) + clampedDt);
        if (prev.acCompressorEngaged && nextTimer >= onDurationSec) {
          s.acCompressorEngaged = false;
          s.acCompressorTimer = 0.001;
          acCompressorEvent = 'DISENGAGE';
        } else {
          s.acCompressorEngaged = prev.acCompressorEngaged;
          s.acCompressorTimer = nextTimer;
        }
      }
    }

    s.acLoadNm = s.acCompressorEngaged ? specs.climate.compressorDragNm : 0;
    // Brief initial clutch snap extra dip (-35 RPM for ~0.4s) settling cleanly into the sustained engaged RPM
    s.acClutchImpulseRpm = (s.acClutchImpulseRpm || 0) * Math.exp(-3.2 * clampedDt);
    if (Math.abs(s.acClutchImpulseRpm) < 2) s.acClutchImpulseRpm = 0;
  }

  const rawColdIdleBoost = isDiesel
    ? Math.min(360, Math.max(0, (55 - s.coolantTempC) / 75) * 260)
    : Math.min(1450, Math.max(0, (75 - s.coolantTempC) / 95) * 1180);
  const coldIdleBoost = rawColdIdleBoost * s.coldIdleBlend;
  const brakeLoadFactor = Math.min(1, s.brake + (s.parkingBrake ? 0.55 : 0));
  const gearDragDrop = inNeutralOrPark
    ? 0
    : isDiesel
    ? 60 + brakeLoadFactor * 45
    : isManual
    ? 35 + brakeLoadFactor * 30
    : 95 + brakeLoadFactor * 80;
  // Sustained A/C compressor load drops idle RPM (e.g. 800 -> ~665 RPM) and holds steady until it trips off
  const baseAcIdleDrop = Math.min(155, Math.max(95, Math.round(specs.warmIdleRpm * 0.165)));
  const acSustainedDrop = s.acCompressorEngaged
    ? inNeutralOrPark
      ? baseAcIdleDrop
      : Math.round(baseAcIdleDrop * 0.55)
    : 0;
  const healthPenalty = s.engineHealth === 'MONEY_SHIFTED' ? 0.45 : s.engineHealth === 'OVERHEATED' ? 0.72 : 1.0;
  const idleFloorRpm = s.acCompressorEngaged ? 470 : 520;
  const targetIdleRpm = Math.max(
    idleFloorRpm,
    specs.warmIdleRpm +
      coldIdleBoost -
      acSustainedDrop +
      s.acClutchImpulseRpm +
      (inNeutralOrPark ? s.neutralUnloadFlare : 0) -
      gearDragDrop
  );

  // Wheel & Turbine RPM (uses spinning driven wheel speed when tires break traction!)
  const drivenRefSpeedKmh =
    s.actualGear !== 0 && s.isRunning
      ? Math.max(s.speedKmh, prev.drivenWheelSpeedKmh ?? s.speedKmh)
      : s.speedKmh;
  const wheelRpm = (Math.abs(drivenRefSpeedKmh) * 1000) / (60 * specs.tireCircumferenceM);
  const chassisWheelRpm = (Math.abs(s.speedKmh) * 1000) / (60 * specs.tireCircumferenceM);

  // Turbocharged Spool, Boost (PSI), Vacuum & Flutter / VGT Sigh
  let turboShiftFlutterTrigger = 0;
  if (!hasTurbo || !s.isRunning || s.engineHealth === 'SEIZED') {
    s.turboSpool = Math.max(0, prev.turboSpool - clampedDt * 3.5);
    s.turboBoostPsi = s.isRunning ? prev.turboBoostPsi * 0.9 : 0;
    s.turboFlutterAmount = Math.max(0, prev.turboFlutterAmount - clampedDt * 4);
    s.turboSurgeArmed = false;
    if (!hasTurbo) {
      s.turboBoostPsi = 0;
      s.turboSpool = 0;
      s.turboFlutterAmount = 0;
      s.turboFlutterPhase = 0;
      s.turboPeakPsi = 0;
      s.turboSurgeArmed = false;
    }
  }

  // Electronic / Aero / 4L Low-Range top speed limiter & brand-specific throttle mapping
  const is4LLowRange = specs.hasTransferCase && s.transferCaseMode === '4L';
  const topSpeed = is4LLowRange
    ? Math.min(specs.topSpeedKmh, 68)
    : settings.removeSpeedLimiter
    ? 450
    : specs.topSpeedKmh;
  const baseLimitedThrottle =
    !is4LLowRange && settings.removeSpeedLimiter
      ? s.throttle
      : s.speedKmh >= topSpeed - 0.4
      ? 0
      : s.speedKmh > topSpeed - 1.5
      ? s.throttle * Math.max(0, (topSpeed - s.speedKmh) / 1.5)
      : s.throttle;
  const isPremioSnow =
    s.brandModeActive &&
    (specs.id === '1ZZ-FE' ||
      specs.id === '1ZZ-FE-4WD' ||
      specs.id === '1NZ-FE' ||
      specs.id === '1AZ-FSE');
  const effectiveThrottle =
    isPremioSnow || (s.brandModeActive && specs.id === '2.0-TDI')
      ? baseLimitedThrottle > 0.88
        ? baseLimitedThrottle
        : Math.pow(baseLimitedThrottle, 1.38) * 0.85
      : s.brandModeActive && specs.id === 'S54-I6'
      ? Math.pow(baseLimitedThrottle, 0.72)
      : s.brandModeActive && specs.id === 'M156-V8'
      ? Math.pow(baseLimitedThrottle, 0.80)
      : baseLimitedThrottle;
  const isThrottlePressed = s.throttle >= 0.02;
  const isBraking = s.brake > 0.04 || s.parkingBrake;

  let ratio = 0;

  if (isManual) {
    // =========================================================================
    // MANUAL 5MT / 6MT H-PATTERN TRANSMISSION (Supra, EK9 Type R, S2000, Mustang GT, E46 M3, STI, RX-7)
    // =========================================================================
    const mtGearMap: Record<string, number> = {
      R: -1,
      N: 0,
      '1': 1,
      '2': 2,
      '3': 3,
      '4': 4,
      '5': 5,
      ...(is6Mt ? { '6': 6 } : {}),
    };
    const requestedGear = Math.min(maxForwardGear, mtGearMap[s.gearSelector] ?? 0);

    if (requestedGear !== prev.actualGear) {
      const predictedTurbineRpm = wheelRpm * (activeRatios[requestedGear] || 0) * specs.finalDrive * transferRangeMult;
      const reverseAtSpeed = requestedGear === -1 && s.speedKmh > 12;
      const isDownshiftOverRev = requestedGear > 0 && predictedTurbineRpm > specs.fuelCutRpm + 150;
      const missingClutch =
        isClutchManual &&
        s.isRunning &&
        requestedGear !== 0 &&
        s.clutch < 0.42;

      if (missingClutch) {
        const revMap: Record<number, GearSelector> = { [-1]: 'R', 0: 'N', 1: '1', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6' };
        s.gearSelector = revMap[Math.min(maxForwardGear, prev.actualGear)] || 'N';
        s.shiftInhibitFlash = true;
        s.shiftShock = -0.32;
        s.lastEventMessage = 'Press Clutch pedal to shift!';
      } else if (!settings.allowMoneyShift && isDownshiftOverRev) {
        const revMap: Record<number, GearSelector> = { [-1]: 'R', 0: 'N', 1: '1', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6' };
        s.gearSelector = revMap[Math.min(maxForwardGear, prev.actualGear)] || 'N';
        s.shiftInhibitFlash = true;
        s.lastEventMessage = 'Synchro lockout · speed too high';
      } else {
        s.shiftInhibitFlash = false;
        const isUpshift = requestedGear > prev.actualGear && prev.actualGear > 0;
        shiftOccurred = {
          from: prev.actualGear,
          to: requestedGear,
          moneyShift: reverseAtSpeed || isDownshiftOverRev,
        };
        if (isUpshift && specs.offThrottleFlutter && (prev.turboBoostPsi > 0.2 || prev.turboSpool > 0.14)) {
          turboShiftFlutterTrigger = Math.min(1, Math.max(0.45, (Math.max(0, prev.turboBoostPsi + 1.2) + prev.turboSpool * 6.0) / 11.0));
        }
        s.actualGear = requestedGear;
        s.shiftBlendProgress = 0;
        s.shiftStartRatio = activeRatios[prev.actualGear] || 0;
        s.shiftDuration = requestedGear === 0 ? 0.12 : isPaddlesMode ? 0.15 : 0.22;
        s.shiftShock = reverseAtSpeed || isDownshiftOverRev ? -1.0 : isUpshift ? 0.34 : -0.28;
        if (reverseAtSpeed) {
          s.lastEventMessage = 'Reverse grind · slow down!';
        } else if (isDownshiftOverRev) {
          s.lastEventMessage = 'OVER-REV MONEY SHIFT!';
        }
      }
    } else {
      s.shiftInhibitFlash = false;
    }

    if (s.shiftBlendProgress < 1 && s.shiftDuration > 0) {
      s.shiftBlendProgress = Math.min(1, s.shiftBlendProgress + clampedDt / s.shiftDuration);
    }
    const mtTargetRatio = activeRatios[s.actualGear] || 0;
    const mtBlend = s.shiftBlendProgress;
    const mtSmooth = mtBlend * mtBlend * (3 - 2 * mtBlend);
    ratio = s.actualGear === 0 ? 0 : s.shiftStartRatio + (mtTargetRatio - s.shiftStartRatio) * mtSmooth;
  } else if (is6SpeedAuto) {
    // =========================================================================
    // 6-SPEED DSG / 6-DCT (Golf 2.0 TDI, GT-R R35) OR 6AT (AMG C63, F-250 Power Stroke)
    // =========================================================================
    const prevTargetRatio = activeRatios[prev.actualGear] || 0;
    const prevBlendT = prev.shiftBlendProgress;
    const prevSmoothT = prevBlendT * prevBlendT * (3 - 2 * prevBlendT);
    const currentBlendedRatio =
      prev.actualGear === 0
        ? 0
        : prev.shiftStartRatio + (prevTargetRatio - prev.shiftStartRatio) * prevSmoothT;

    const autoTargetGear = computeTarget6SpeedAutoGear(
      s.gearSelector,
      s.actualGear,
      s.speedKmh * transferRangeMult,
      s.throttle,
      specs,
      s.brandModeActive
    );
    const targetGear =
      s.manualLockGear !== null && (s.gearSelector === 'D' || s.gearSelector === 'S')
        ? Math.max(1, Math.min(maxForwardGear, s.manualLockGear))
        : autoTargetGear;

    const selectorChanged = s.gearSelector !== prev.gearSelector || s.manualLockGear !== prev.manualLockGear;
    const allowShiftNow =
      s.gearSelector !== 'P' &&
      s.gearSelector !== 'N' &&
      targetGear !== s.actualGear &&
      (selectorChanged || prev.actualGear <= 0 || s.shiftCooldown <= 0);

    if (allowShiftNow) {
      const reverseAtSpeed = targetGear === -1 && s.speedKmh > 12;
      const isEngagementFromNeutral = prev.actualGear === 0;
      const isUpshift = targetGear > prev.actualGear && prev.actualGear > 0;
      const quietIdleDownshift =
        !isUpshift &&
        !isEngagementFromNeutral &&
        !selectorChanged &&
        s.throttle < 0.05;

      if (!quietIdleDownshift) {
        shiftOccurred = {
          from: prev.actualGear,
          to: targetGear,
          moneyShift: reverseAtSpeed,
        };
      }
      if (isUpshift && hasTurbo && (prev.turboBoostPsi > 2.5 || prev.turboSpool > 0.25)) {
        turboShiftFlutterTrigger = Math.min(0.55, prev.turboSpool * (specs.offThrottleFlutter ? 0.55 : 0.42));
      }

      s.actualGear = targetGear;
      s.shiftBlendProgress = 0;
      s.shiftStartRatio = isEngagementFromNeutral
        ? (activeRatios[targetGear] || 1) * 0.58
        : currentBlendedRatio;
      const fastRMode = specs.id === 'VR38-V6TT' && s.brandModeActive;
      const fastAmg = specs.id === 'M156-V8' && s.brandModeActive;
      s.shiftDuration = isEngagementFromNeutral ? 0.26 : fastRMode ? 0.09 : isDsg ? 0.14 : fastAmg ? 0.22 : 0.36;
      s.shiftCooldown = selectorChanged ? 0.18 : fastRMode ? 0.36 : isDsg ? 0.52 : fastAmg ? 0.48 : 0.72;
      s.shiftShock = quietIdleDownshift
        ? 0
        : reverseAtSpeed
        ? -1.0
        : isEngagementFromNeutral
        ? 0.28
        : isUpshift
        ? (isDsg ? 0.22 : 0.18)
        : -0.18;
      if (reverseAtSpeed) {
        s.lastEventMessage = 'Reverse lockout · slow down!';
      }
    } else if (s.gearSelector === 'P' || s.gearSelector === 'N') {
      s.actualGear = 0;
      s.shiftBlendProgress = 1;
      s.shiftStartRatio = 0;
    }

    if (s.shiftBlendProgress < 1 && s.shiftDuration > 0) {
      s.shiftBlendProgress = Math.min(1, s.shiftBlendProgress + clampedDt / s.shiftDuration);
    }
    const dsgBlend = s.shiftBlendProgress;
    const dsgSmooth = dsgBlend * dsgBlend * (3 - 2 * dsgBlend);
    const dsgTargetRatio = activeRatios[s.actualGear] || 0;
    ratio = s.actualGear === 0 ? 0 : s.shiftStartRatio + (dsgTargetRatio - s.shiftStartRatio) * dsgSmooth;
  } else if (isCvt) {
    // =========================================================================
    // TOYOTA K110 / K111 SUPER CVT-i (P - R - N - D - S - B Stepless Gate)
    // =========================================================================
    const enteredDriveFromNeutral =
      (prev.gearSelector === 'P' || prev.gearSelector === 'N') &&
      (s.gearSelector === 'D' || s.gearSelector === 'S' || s.gearSelector === 'B' || s.gearSelector === 'R');

    if (s.gearSelector === 'P' || s.gearSelector === 'N') {
      s.actualGear = 0;
      s.cvtRatio = CVT_MAX_RATIO;
      s.shiftBlendProgress = 1;
      s.shiftStartRatio = 0;
      ratio = 0;
    } else if (s.gearSelector === 'R') {
      if (prev.actualGear !== -1) {
        const reverseAtSpeed = s.speedKmh > 14;
        shiftOccurred = {
          from: prev.actualGear,
          to: -1,
          moneyShift: reverseAtSpeed,
        };
        s.actualGear = -1;
        s.shiftBlendProgress = 0;
        s.shiftStartRatio = prev.actualGear === 0 ? CVT_REV_RATIO * 0.55 : prev.cvtRatio;
        s.shiftDuration = 0.34;
        s.shiftShock = reverseAtSpeed ? -1.0 : 0.36;
        if (reverseAtSpeed) {
          s.lastEventMessage = 'Reverse lockout · slow down!';
        }
      }
      s.cvtRatio = CVT_REV_RATIO;
      if (s.shiftBlendProgress < 1 && s.shiftDuration > 0) {
        s.shiftBlendProgress = Math.min(1, s.shiftBlendProgress + clampedDt / s.shiftDuration);
      }
      const bT = s.shiftBlendProgress;
      const sm = bT * bT * (3 - 2 * bT);
      ratio = s.shiftStartRatio + (CVT_REV_RATIO - s.shiftStartRatio) * sm;
    } else {
      // Forward CVT ranges: D (1), S Sport (2), B Engine Brake (3)
      const cvtRangeGear = s.gearSelector === 'B' ? 3 : s.gearSelector === 'S' ? 2 : 1;
      if (enteredDriveFromNeutral || prev.gearSelector === 'R') {
        shiftOccurred = { from: prev.actualGear, to: cvtRangeGear, moneyShift: false };
        s.shiftBlendProgress = 0;
        s.shiftStartRatio = CVT_MAX_RATIO * 0.55;
        s.shiftDuration = 0.32;
        s.shiftShock = 0.32;
      } else if (prev.actualGear !== cvtRangeGear && prev.actualGear > 0) {
        const movingToShorterRange = cvtRangeGear > prev.actualGear;
        shiftOccurred = { from: prev.actualGear, to: cvtRangeGear, moneyShift: false };
        s.shiftShock = movingToShorterRange ? -0.14 : 0.08;
      }
      s.actualGear = cvtRangeGear;

      if (s.shiftBlendProgress < 1 && s.shiftDuration > 0) {
        s.shiftBlendProgress = Math.min(1, s.shiftBlendProgress + clampedDt / s.shiftDuration);
      }

      // Compute optimal stepless CVT target RPM & minimum ratio floor for D / S / B
      let desiredCvtRpm = 0;
      let rangeMinRatio = CVT_MIN_RATIO;

      const smoothWindow = (val: number, start: number, end: number) => {
        const t = Math.max(0, Math.min(1, (val - start) / (end - start)));
        return t * t * (3 - 2 * t);
      };

      // Simulated Toyota Super CVT-i stepped WOT behavior: climbs toward peak power (~5,900 RPM),
      // then lowers slightly (~380-440 RPM) at step transitions instead of freezing at redline
      const computeSteppedWotRpm = (spd: number, sportOffset: number) => {
        if (spd < 60) {
          return 5520 + sportOffset + (spd / 60) * 400;
        } else if (spd < 67) {
          const k = smoothWindow(spd, 60, 67);
          return 5920 + sportOffset - k * 440;
        } else if (spd < 104) {
          const k = (spd - 67) / 37;
          return 5480 + sportOffset + k * 410;
        } else if (spd < 111) {
          const k = smoothWindow(spd, 104, 111);
          return 5890 + sportOffset - k * 380;
        } else if (spd < 143) {
          const k = (spd - 111) / 32;
          return 5510 + sportOffset + k * 360;
        } else if (spd < 150) {
          const k = smoothWindow(spd, 143, 150);
          return 5870 + sportOffset - k * 340;
        }
        const k = Math.min(1, (spd - 150) / 30);
        return 5530 + sportOffset + k * 270;
      };

      if (s.gearSelector === 'B') {
        // B (Engine Brake): Holds shorter pulley ratios for strong downhill deceleration & snappy low-gear pull
        // Safely caps ratio floor at higher speeds so engine doesn't over-rev above ~5,200 RPM
        const safeBMaxRpm = 5200;
        const safeBFloorRatio = wheelRpm > 35 ? Math.min(1.18, safeBMaxRpm / (wheelRpm * specs.finalDrive)) : CVT_MAX_RATIO;
        rangeMinRatio = Math.max(CVT_MIN_RATIO, safeBFloorRatio);

        if (isThrottlePressed) {
          const tLoad = Math.pow(effectiveThrottle, 0.92);
          const steplessRpm = Math.max(2550 + s.speedKmh * 15, targetIdleRpm + 1450 + tLoad * 3950);
          const wotRpm = computeSteppedWotRpm(s.speedKmh, 140);
          const wotBlend = Math.max(0, Math.min(1, (effectiveThrottle - 0.72) / 0.25));
          desiredCvtRpm = Math.min(6080, steplessRpm * (1 - wotBlend) + wotRpm * wotBlend);
        } else {
          // Strong engine braking curve descending naturally with speed down to idle
          desiredCvtRpm = targetIdleRpm + Math.min(3400, s.speedKmh * 28.5);
        }
      } else if (s.gearSelector === 'S') {
        // S (Sport / Slope): Holds pulleys shorter (0.56 min), keeps 1AZ-FSE in responsive 2,200-4,600+ RPM band
        rangeMinRatio = CVT_SPORT_MIN_RATIO;
        if (isThrottlePressed) {
          const tLoad = Math.pow(effectiveThrottle, 1.02);
          const speedClimb = Math.min(540, s.speedKmh * (1.4 + effectiveThrottle * 2.2));
          const steplessRpm = targetIdleRpm + 1080 + tLoad * (5450 - targetIdleRpm - 1080) + speedClimb;
          const wotRpm = computeSteppedWotRpm(s.speedKmh, 150);
          const wotBlend = Math.max(0, Math.min(1, (effectiveThrottle - 0.72) / 0.25));
          desiredCvtRpm = Math.min(6080, steplessRpm * (1 - wotBlend) + wotRpm * wotBlend);
        } else if (isBraking) {
          desiredCvtRpm = targetIdleRpm + Math.min(1650, s.speedKmh * 13.5);
        } else {
          // Sport coasting holds a subtle ~1,900-2,700 RPM engine brake floor instead of dropping into deep overdrive
          desiredCvtRpm = targetIdleRpm + Math.min(1450, s.speedKmh * 11.5);
        }
      } else {
        // D (Drive): Tall-overdrive Super CVT-i economy curve (1,200-1,520 RPM @ 60-75 km/h cruise) + stepped WOT power curve
        rangeMinRatio = CVT_MIN_RATIO;
        if (isThrottlePressed) {
          const tLoad = Math.pow(effectiveThrottle, 1.56);
          const speedClimb = Math.min(260, s.speedKmh * (0.24 + effectiveThrottle * 1.15));
          const steplessRpm = targetIdleRpm + 130 + tLoad * (5350 - targetIdleRpm - 130) + speedClimb;
          const wotRpm = computeSteppedWotRpm(s.speedKmh, 0);
          const wotBlend = Math.max(0, Math.min(1, (effectiveThrottle - 0.72) / 0.25));
          desiredCvtRpm = Math.min(6000, steplessRpm * (1 - wotBlend) + wotRpm * wotBlend);
        } else if (isBraking) {
          // Gentle Toyota CVT downhill/braking engine-brake hold tapering down smoothly with speed
          desiredCvtRpm = targetIdleRpm + Math.min(720, s.speedKmh * 5.8);
        } else {
          // Off-throttle coast: let pulleys lengthen toward 0.426 overdrive
          desiredCvtRpm = 0;
        }
      }

      const cvtMaxBound = isPremioSnow ? 1.48 : CVT_MAX_RATIO;
      let idealRatio = cvtMaxBound;
      if (desiredCvtRpm === 0) {
        idealRatio = wheelRpm > 35 ? rangeMinRatio : cvtMaxBound;
      } else if (wheelRpm > 35) {
        idealRatio = desiredCvtRpm / (wheelRpm * specs.finalDrive);
      } else {
        idealRatio = cvtMaxBound;
      }
      const targetCvtRatio = Math.max(rangeMinRatio, Math.min(cvtMaxBound, idealRatio));

      // Hydraulic push-belt variator slew rate
      const sportBoost = s.gearSelector === 'S' ? 1.25 : s.gearSelector === 'B' ? 1.35 : 1.0;
      const variatorRate =
        targetCvtRatio > s.cvtRatio
          ? (1.7 + effectiveThrottle * 2.0) * sportBoost
          : isThrottlePressed
          ? 3.3
          : isBraking
          ? 1.9
          : s.gearSelector === 'D'
          ? 1.25
          : 1.75;

      const startRatio = prev.gearSelector === 'P' || prev.gearSelector === 'N' ? cvtMaxBound : Math.min(cvtMaxBound, prev.cvtRatio);
      s.cvtRatio = startRatio + (targetCvtRatio - startRatio) * Math.min(1, variatorRate * clampedDt);

      const bT = s.shiftBlendProgress;
      const sm = bT * bT * (3 - 2 * bT);
      ratio = enteredDriveFromNeutral
        ? s.shiftStartRatio + (s.cvtRatio - s.shiftStartRatio) * sm
        : s.cvtRatio;
    }
  } else {
    // =========================================================================
    // TOYOTA SUPER ECT 4-SPEED AUTOMATIC (1ZZ-FE / 1NZ-FE)
    // =========================================================================
    const prevTargetRatio = GEAR_RATIOS[prev.actualGear] || 0;
    const prevBlendT = prev.shiftBlendProgress;
    const prevSmoothT = prevBlendT * prevBlendT * (3 - 2 * prevBlendT);
    const currentBlendedRatio =
      prev.actualGear === 0
        ? 0
        : prev.shiftStartRatio + (prevTargetRatio - prev.shiftStartRatio) * prevSmoothT;

    const computed4At = computeTargetAutoGear(
      s.gearSelector,
      s.actualGear,
      s.speedKmh,
      s.throttle,
      settings.allowMoneyShift,
      specs.finalDrive,
      isPremioSnow
    );
    const targetGear =
      s.manualLockGear !== null && s.gearSelector === 'D'
        ? Math.max(1, Math.min(4, s.manualLockGear))
        : computed4At.targetGear;
    const isMoneyShift =
      s.manualLockGear !== null && s.gearSelector === 'D'
        ? wheelRpm * (GEAR_RATIOS[targetGear] || 0) * specs.finalDrive > specs.fuelCutRpm + 200
        : computed4At.isMoneyShift;

    const manualRangeLimit = getMaxAllowedGear(s.gearSelector);
    const selectorMovedDown =
      s.gearSelector !== prev.gearSelector ||
      s.manualLockGear !== prev.manualLockGear ||
      (s.actualGear > manualRangeLimit && manualRangeLimit > 0);
    const allowShiftNow =
      s.gearSelector !== 'P' &&
      s.gearSelector !== 'N' &&
      targetGear !== s.actualGear &&
      (selectorMovedDown || prev.actualGear <= 0 || s.shiftCooldown <= 0);

    if (allowShiftNow) {
      const reverseAtSpeed = targetGear === -1 && s.speedKmh > 14;
      const isEngagementFromNeutral = prev.actualGear === 0;
      const isUpshift = targetGear > prev.actualGear && prev.actualGear > 0;
      const quietIdleBrakeDownshift =
        !isUpshift &&
        !isEngagementFromNeutral &&
        !selectorMovedDown &&
        !isMoneyShift &&
        s.throttle < 0.05 &&
        (s.brake > 0.04 || s.gearSelector === 'D');

      if (!quietIdleBrakeDownshift) {
        shiftOccurred = {
          from: s.actualGear,
          to: targetGear,
          moneyShift: isMoneyShift || reverseAtSpeed,
        };
      }

      s.actualGear = targetGear;
      s.shiftBlendProgress = 0;
      s.shiftStartRatio = isEngagementFromNeutral
        ? (GEAR_RATIOS[targetGear] || 1) * 0.55
        : currentBlendedRatio;
      s.shiftDuration = isEngagementFromNeutral
        ? 0.34
        : isMoneyShift
        ? 0.30
        : isUpshift
        ? 0.58
        : 0.46;
      s.shiftCooldown = selectorMovedDown ? 0.25 : 0.85;
      s.shiftShock = quietIdleBrakeDownshift
        ? 0
        : isMoneyShift || reverseAtSpeed
        ? -1.0
        : isEngagementFromNeutral
        ? 0.36
        : isUpshift
        ? 0.16
        : -0.24;
      if (reverseAtSpeed) {
        s.lastEventMessage = 'Reverse lockout · slow down!';
      } else if (isMoneyShift) {
        s.lastEventMessage = 'OVER-REV MONEY SHIFT!';
      }
    } else if (s.gearSelector === 'P' || s.gearSelector === 'N') {
      s.actualGear = 0;
      s.shiftBlendProgress = 1;
      s.shiftStartRatio = 0;
    }

    // Advance hydraulic planetary clutch overlap along an S-curve
    if (s.shiftBlendProgress < 1 && s.shiftDuration > 0) {
      s.shiftBlendProgress = Math.min(1, s.shiftBlendProgress + clampedDt / s.shiftDuration);
    }
    const blendT = s.shiftBlendProgress;
    const smoothBlend = blendT * blendT * (3 - 2 * blendT);
    const targetRatio = GEAR_RATIOS[s.actualGear] || 0;
    ratio =
      s.actualGear === 0
        ? 0
        : s.shiftStartRatio + (targetRatio - s.shiftStartRatio) * smoothBlend;
  }

  const turbineRpm = wheelRpm * ratio * specs.finalDrive * transferRangeMult;
  s.turbineRpm = turbineRpm;

  // ===========================================================================
  // 12V BATTERY DISCHARGE, LOAD SAG, ALTERNATOR CHARGING & JUMP-START BUS
  // ===========================================================================
  const lowBeamLit = s.headlightMode === 'LOW' || (s.headlightMode === 'AUTO' && isIgnOn);
  const parkOrLowLit = s.headlightMode === 'PARK' || lowBeamLit;
  const highBeamLit = s.highBeam && (s.headlightMode === 'LOW' || (s.headlightMode === 'AUTO' && isIgnOn));
  const fogLit = s.fogLights && parkOrLowLit;

  const blowerLoadFrac = hvacPowered && s.acFanSpeed > 0 ? s.acFanSpeed / Math.max(4, specs.climate.maxFanSteps) : 0;
  const rearDefrostLoad = hvacPowered && s.rearDefrost ? 1 : 0;

  if (s.isRunning && s.engineHealth !== 'SEIZED') {
    const altLoadSag =
      (lowBeamLit ? 0.09 : parkOrLowLit ? 0.04 : 0) +
      (highBeamLit ? 0.07 : 0) +
      (fogLit ? 0.04 : 0) +
      blowerLoadFrac * 0.08 +
      rearDefrostLoad * 0.14 +
      (s.acCompressorEngaged ? 0.12 : 0) +
      (s.acClutchImpulseRpm < -10 ? 0.22 : 0);
    const targetAltVolts = Math.min(
      14.4,
      13.85 + Math.min(0.45, (s.rpm / 2400) * 0.4) - altLoadSag
    );
    const rechargeRate = 0.045 + Math.min(0.055, (s.rpm / 3000) * 0.05);
    s.batteryCharge = Math.min(1, prev.batteryCharge + rechargeRate * clampedDt);
    s.batteryTooLow = false;
    s.batteryVoltage =
      prev.batteryVoltage + (targetAltVolts - prev.batteryVoltage) * Math.min(1, 7.5 * clampedDt);
  } else {
    const ignDraw = isIgnOn ? 0.017 : s.ignition === 'ACC' ? 0.0085 : 0;
    const lightsDraw =
      (lowBeamLit ? 0.016 : parkOrLowLit ? 0.006 : 0) +
      (highBeamLit ? 0.011 : 0) +
      (fogLit ? 0.006 : 0) +
      (s.hazardOn ? 0.004 : 0) +
      blowerLoadFrac * 0.012;
    const glowDraw = isDiesel && s.glowPlugActive ? 0.022 : 0;
    const crankDraw = s.isCranking ? 0.038 : deadCrankAttempt ? 0.014 : 0;
    const coldDrainMult = 1 + Math.max(0, (0 - settings.ambientTempC) / 50) * 0.25;
    const totalDrain = (ignDraw + lightsDraw + glowDraw + crankDraw) * coldDrainMult;

    if (s.jumpStartTimer > 0) {
      s.batteryCharge = Math.min(1, Math.max(prev.batteryCharge, 0.72) + 0.03 * clampedDt);
      s.batteryTooLow = false;
    } else {
      s.batteryCharge = Math.max(0, prev.batteryCharge - totalDrain * clampedDt);
      s.batteryTooLow = s.batteryCharge < LOW_BATTERY_START_CHARGE;
      if (prev.batteryCharge >= LOW_BATTERY_START_CHARGE && s.batteryTooLow) {
        s.lastEventMessage = 'Battery dead — Jump Start';
      }
      // If battery collapses critically during diesel glow, abort active glow coil
      if (isDiesel && s.glowPlugActive && s.batteryCharge < 0.14) {
        s.glowPlugActive = false;
        s.lastEventMessage = 'Battery depleted — Jump Start';
      }
    }

    const ocv = getOpenCircuitVoltage(s.batteryCharge, settings.ambientTempC);
    const loadSag =
      (s.ignition === 'ACC' ? 0.14 : isIgnOn ? 0.28 : 0) +
      (lowBeamLit ? 0.34 : parkOrLowLit ? 0.12 : 0) +
      (highBeamLit ? 0.22 : 0) +
      (fogLit ? 0.12 : 0) +
      (isDiesel && s.glowPlugActive ? 0.72 : 0);

    let targetVolts: number;
    if (s.jumpStartTimer > 0) {
      targetVolts = 13.8 - (s.isCranking ? 1.5 : isDiesel && s.glowPlugActive ? 0.45 : 0);
    } else if (s.isCranking) {
      const tempFactor = Math.max(0, Math.min(1, (settings.ambientTempC + 50) / 75));
      targetVolts = Math.max(
        7.1,
        ocv -
          2.25 -
          (1 - s.batteryCharge) * 1.4 -
          (1 - tempFactor) * 1.1 -
          (isDiesel ? 0.45 : 0) +
          Math.sin(s.crankPhase * 2) * 0.28
      );
    } else if (deadCrankAttempt) {
      targetVolts = Math.max(
        6.8,
        ocv - 2.6 - Math.abs(Math.sin(performance.now() * 0.045)) * 0.45
      );
    } else {
      targetVolts = Math.max(7.2, ocv - loadSag);
    }

    const vFollowRate = s.isCranking || deadCrankAttempt ? 16 : 6.5;
    s.batteryVoltage =
      prev.batteryVoltage + (targetVolts - prev.batteryVoltage) * Math.min(1, vFollowRate * clampedDt);
  }

  if (s.isRunning && s.engineHealth !== 'SEIZED') {
    s.vtecEngaged = specs.isVtec && s.rpm >= specs.vtecCrossoverRpm;

    // Update Turbocharger Spool, Boost (PSI), Manifold Vacuum & BOV / Surge Flutter
    if (hasTurbo && isDiesel) {
      // Unthrottled VGT Diesel (2.0 TDI 18.5 PSI, 6.7L Power Stroke V8 32.0 PSI): zero throttle-plate vacuum
      const spoolStartRpm = specs.isV8 ? 950 : 1050;
      const spoolSpanRpm = specs.isV8 ? 1150 : 1450;
      const rpmFlow = Math.max(0, Math.min(1, (s.rpm - spoolStartRpm) / spoolSpanRpm));
      const inLoadMult = s.actualGear === 0 ? 0.55 : 1.0;
      const targetSpool =
        effectiveThrottle > 0.05
          ? Math.min(1, Math.pow(effectiveThrottle, 0.78) * (0.28 + 0.72 * rpmFlow) * inLoadMult)
          : Math.max(0, (s.rpm - (specs.isV8 ? 1400 : 1600)) / 3600) * 0.14;
      const spoolRate = targetSpool > s.turboSpool ? 3.8 : 1.9;
      s.turboSpool = Math.max(0, Math.min(1, prev.turboSpool + (targetSpool - prev.turboSpool) * Math.min(1, spoolRate * clampedDt)));

      const maxDieselNeutralPsi = specs.maxBoostPsi * 0.36;
      const maxDieselBoostPsi = s.actualGear === 0 ? maxDieselNeutralPsi : specs.maxBoostPsi;
      const targetBoostPsi = Math.pow(s.turboSpool, 1.05) * maxDieselBoostPsi;
      s.turboBoostPsi = prev.turboBoostPsi + (targetBoostPsi - prev.turboBoostPsi) * Math.min(1, 8.5 * clampedDt);
      s.turboPeakPsi = Math.max(prev.turboPeakPsi || 0, s.turboBoostPsi);

      // Subtle VGT vane flutter/sigh on lift-off or automatic/DSG upshift
      if (rawPedal > 0.25 && s.turboSpool > 0.3) s.turboSurgeArmed = true;
      const tdiLift = prev.turboSurgeArmed && rawPedal < 0.08 && prev.turboSpool > 0.28;
      let nextFlutter = Math.max(turboShiftFlutterTrigger, prev.turboFlutterAmount - clampedDt * 1.45);
      if (tdiLift) {
        nextFlutter = Math.max(nextFlutter, Math.min(0.55, prev.turboSpool * 0.52));
        s.turboSurgeArmed = false;
      } else if (rawPedal < 0.05 && s.turboSpool < 0.15) {
        s.turboSurgeArmed = false;
      }
      s.turboFlutterAmount = Math.max(0, Math.min(0.6, nextFlutter));
      s.turboFlutterPhase =
        s.turboFlutterAmount > 0.01
          ? (prev.turboFlutterPhase + Math.PI * 2 * (specs.isV8 ? 7.2 : 8.5) * clampedDt) % (Math.PI * 200)
          : 0;
    } else if (hasTurbo) {
      // Petrol Turbo / Sequential Twin-Turbo (2JZ-GTE, GT-R VR38 V6TT, STI EJ257, RX-7 13B-REW)
      const spoolThreshold = specs.isRotary ? 1850 : specs.isV6 ? 1350 : 1200;
      const spoolWindow = specs.isRotary ? 2600 : specs.isV6 ? 2100 : 2300;
      const rpmFlow = Math.max(0, Math.min(1, (s.rpm - spoolThreshold) / spoolWindow));
      const secondaryKickRpm = specs.isRotary ? 4400 : 3200;
      const secondaryTurboKick = isTwinTurbo
        ? Math.max(0, Math.min(1, (s.rpm - secondaryKickRpm) / 1100))
        : 1;
      const inLoadMult = s.actualGear === 0 ? 0.74 : 1.0;
      const fullCap = isTwinTurbo ? 0.64 * rpmFlow + 0.36 * secondaryTurboKick : rpmFlow;
      const targetSpool =
        effectiveThrottle > 0.05
          ? Math.min(1, Math.pow(effectiveThrottle, 0.72) * (0.25 + 0.75 * fullCap) * inLoadMult)
          : 0;

      const spoolRate = targetSpool > s.turboSpool ? 3.2 + (s.rpm / specs.redlineRpm) * 2.8 : 1.15;
      s.turboSpool = Math.max(0, Math.min(1, prev.turboSpool + (targetSpool - prev.turboSpool) * Math.min(1, spoolRate * clampedDt)));

      const hiBoostMult =
        specs.id === '2JZ-GTE' && s.brandModeActive
          ? 18.5 / specs.maxBoostPsi
          : specs.id === 'VR38-V6TT' && s.brandModeActive
          ? 19.0 / specs.maxBoostPsi
          : specs.id === 'EJ257-BOXER' && s.brandModeActive
          ? 15.9 / specs.maxBoostPsi
          : 1.0;
      const effectiveMaxPsi = specs.maxBoostPsi * hiBoostMult;
      const isRotary2Step = specs.id === '13B-ROTARY' && s.brandModeActive && s.speedKmh < 3 && rawPedal > 0.25;
      const vacuumPsi = -9.2 - Math.min(2.6, (s.rpm / specs.redlineRpm) * 2.6);
      const maxLoadBoostPsi = isRotary2Step
        ? 8.2
        : s.actualGear === 0
        ? effectiveMaxPsi * 0.635
        : effectiveMaxPsi;
      const positivePsi = Math.pow(isRotary2Step ? Math.max(s.turboSpool, 0.72) : s.turboSpool, 1.02) * maxLoadBoostPsi;
      const throttlePlateOpen = Math.min(1, effectiveThrottle * 2.3);
      const targetBoostPsi =
        effectiveThrottle > 0.05
          ? vacuumPsi * (1 - throttlePlateOpen) + positivePsi
          : vacuumPsi;

      const boostFollowRate = effectiveThrottle > 0.05 ? 9.5 : 14.0;
      s.turboBoostPsi = prev.turboBoostPsi + (targetBoostPsi - prev.turboBoostPsi) * Math.min(1, boostFollowRate * clampedDt);
      s.turboPeakPsi = Math.max(prev.turboPeakPsi || 0, s.turboBoostPsi);

      if (rawPedal > 0.14 && (s.turboSpool > 0.12 || s.turboBoostPsi > -2.0)) {
        s.turboSurgeArmed = true;
      }

      const throttleLiftedOffBoost =
        specs.offThrottleFlutter &&
        prev.turboSurgeArmed &&
        rawPedal < 0.08 &&
        (prev.turboSpool > 0.10 || prev.turboBoostPsi > -2.0);
      let nextFlutter = Math.max(turboShiftFlutterTrigger, prev.turboFlutterAmount - clampedDt * 0.78);
      if (throttleLiftedOffBoost) {
        const pressureScore = (Math.max(0, prev.turboBoostPsi + 1.5) + prev.turboSpool * 6.5) / 10.5;
        const surgeStrength = Math.max(prev.turboFlutterAmount, Math.min(1, Math.max(0.45, pressureScore)));
        nextFlutter = Math.max(nextFlutter, surgeStrength);
        s.turboSurgeArmed = false;
      } else if (rawPedal < 0.05 && s.turboSpool < 0.08) {
        s.turboSurgeArmed = false;
      }

      s.turboFlutterAmount = Math.max(0, Math.min(1, nextFlutter));
      const flutterHz = s.turboFlutterAmount > 0.01 ? 5.6 + s.turboFlutterAmount * 7.2 : 0;
      s.turboFlutterPhase =
        s.turboFlutterAmount > 0.01
          ? (prev.turboFlutterPhase + Math.PI * 2 * flutterHz * clampedDt) % (Math.PI * 200)
          : 0;
    }

    const shiftActive = s.shiftBlendProgress < 0.95;
    const isSpinningWheels = (prev.wheelSlipRatio ?? 0) > 0.04;
    if (isManual) {
      s.torqueConverterLockupBlend = s.actualGear !== 0 && !shiftActive ? 1 : 0;
      s.torqueConverterLockup = s.actualGear !== 0 && !shiftActive;
    } else if (isDsg) {
      const dsgLocked = s.actualGear > 0 && s.speedKmh > 12 && !shiftActive && !isSpinningWheels;
      s.torqueConverterLockupBlend = dsgLocked ? 1 : 0;
      s.torqueConverterLockup = dsgLocked;
    } else {
      let lockupTarget = 0;
      if (isCvt) {
        const cvtCanLock =
          s.actualGear > 0 &&
          s.speedKmh > 18 &&
          s.brake < 0.05 &&
          s.coolantTempC > 15 &&
          !shiftActive &&
          !isSpinningWheels;
        if (cvtCanLock) {
          lockupTarget = s.throttle <= 0.72 ? 1 : Math.max(0, 1 - (s.throttle - 0.72) / 0.18);
        }
      } else if (isAt6) {
        const at6EffSpd = s.speedKmh * transferRangeMult;
        const at6CanLock =
          ((s.actualGear >= 5 && at6EffSpd > 46) ||
            (s.actualGear === 4 && at6EffSpd > 44) ||
            (s.actualGear === 3 && at6EffSpd > 52)) &&
          s.brake < 0.05 &&
          s.coolantTempC > 15 &&
          !shiftActive &&
          !isSpinningWheels;
        if (at6CanLock) {
          const pedalUnlock = Math.max(0, Math.min(1, (s.throttle - 0.24) / 0.24));
          lockupTarget = 1 - pedalUnlock;
        }
      } else {
        const at4CanLock =
          ((s.actualGear === 4 && s.speedKmh > 46) ||
            (s.actualGear === 3 && s.speedKmh > 52)) &&
          s.brake < 0.05 &&
          s.coolantTempC > 15 &&
          !shiftActive &&
          !isSpinningWheels;
        if (at4CanLock) {
          // Stay locked during coast/light cruise (<=24% throttle); smoothly flex/unlock
          // between 24%-48% pedal so RPM rises realistically to ~1,800-2,150 RPM without kickdown
          const pedalUnlock = Math.max(0, Math.min(1, (s.throttle - 0.24) / 0.24));
          lockupTarget = 1 - pedalUnlock;
        }
      }

      const prevBlend = prev.torqueConverterLockupBlend ?? 0;
      const lockupSlewRate =
        lockupTarget > prevBlend
          ? isCvt
            ? 3.0
            : 2.4
          : s.brake > 0.05
          ? 3.8
          : 4.5;
      if (lockupTarget > prevBlend) {
        s.torqueConverterLockupBlend = Math.min(lockupTarget, prevBlend + lockupSlewRate * clampedDt);
      } else {
        s.torqueConverterLockupBlend = Math.max(lockupTarget, prevBlend - lockupSlewRate * clampedDt);
      }
      s.torqueConverterLockup = s.torqueConverterLockupBlend > 0.65;
    }

    if (s.startupFlareTimer > 0) {
      s.startupFlareTimer = Math.max(0, s.startupFlareTimer - clampedDt);
    }

    if (s.actualGear === 0) {
      // P or N: Free-revving engine with realistic flywheel & rotating inertia
      s.torqueConverterLockupBlend = 0;
      s.torqueConverterLockup = false;
      s.torqueConverterSlip = 0;
      s.isCreeping = false;
      const throttleRevTarget =
        targetIdleRpm + Math.pow(s.throttle, 0.96) * (specs.fuelCutRpm - targetIdleRpm);
      const isStartFlaring = s.startupFlareTimer > 0;
      const isNeutralUnloading = s.neutralUnloadFlare > 60 && s.throttle < 0.05;
      const freeRevTarget = isStartFlaring
        ? Math.max(throttleRevTarget, s.startupFlarePeakRpm)
        : throttleRevTarget;
      const revUpRate = isStartFlaring
        ? 4.2
        : isNeutralUnloading
        ? 6.4
        : specs.isRotary || specs.isVtec || specs.isItb
        ? 3.45
        : isTwinTurbo || specs.isV8
        ? specs.isDiesel
          ? 1.75
          : 2.9
        : isDiesel
        ? 1.95
        : 2.2;
      const baseRevDownRate =
        specs.isRotary || specs.isVtec || specs.isItb
          ? 2.9
          : isTwinTurbo || specs.isV8
          ? specs.isDiesel
            ? 1.65
            : 2.5
          : isDiesel
          ? 1.8
          : isNeutralUnloading
          ? 2.6
          : 1.95;
      const revDownRate = s.acClutchImpulseRpm < -10 ? Math.max(baseRevDownRate, 5.2) : baseRevDownRate;
      const maxUpSlewPerSec = isStartFlaring
        ? 2600
        : specs.isRotary
        ? 7200
        : specs.isVtec || specs.isItb
        ? 6400
        : isTwinTurbo || (specs.isV8 && !specs.isDiesel)
        ? 5400
        : isDiesel
        ? 2900
        : 4100;
      if (acCompressorEvent === 'ENGAGE' && !isStartFlaring && s.rpm > 520) {
        s.rpm = Math.max(470, s.rpm - 55);
      }
      const rawStep =
        (freeRevTarget - s.rpm) *
        Math.min(1, (freeRevTarget > s.rpm ? revUpRate : revDownRate) * clampedDt);
      const cappedStep =
        rawStep > 0 ? Math.min(rawStep, maxUpSlewPerSec * clampedDt) : rawStep;
      s.rpm += cappedStep;

      // Fuel-cut rev limiter bounce (or RX-7 5,500 RPM 2-step launch limiter) — never overshoots cap
      const activeNeutralCap =
        specs.id === '13B-ROTARY' && s.brandModeActive ? 5500 : specs.fuelCutRpm;
      if (s.rpm >= activeNeutralCap - 12) {
        s.rpm = Math.min(
          activeNeutralCap,
          activeNeutralCap - 115 + Math.sin(performance.now() * 0.085) * 90
        );
      }

      // Apply vehicle deceleration in Neutral / Park (foot brake, parking brake, ABS, drag, and Park pawl)
      if (s.gearSelector === 'P') {
        if (s.speedKmh > 0) {
          if (prev.gearSelector !== 'P' && s.speedKmh > 2) {
            s.shiftShock = -0.9;
            s.lastEventMessage = 'Parking pawl engaged — stopping';
          }
          const pawlDecelKmh = (72 + s.brake * 32 + (s.parkingBrake ? 22 : 0)) * clampedDt;
          s.speedKmh = s.speedKmh < 14 ? 0 : Math.max(0, s.speedKmh - pawlDecelKmh);
        }
        s.drivenWheelSpeedKmh = s.speedKmh;
        s.wheelSlipRatio = 0;
      } else {
        // Neutral (N): coasts under drag, foot brake with ABS, and parking brake
        const speedMs = s.speedKmh / 3.6;
        const aeroDragN = 0.5 * 1.225 * specs.aeroCdA * speedMs * speedMs;
        const rollingDragN = 115 + Math.abs(s.speedKmh) * 0.65;
        const maxBrakeTractionN = specs.vehicleMassKg * 9.81 * effectiveMu * 1.04;
        const serviceBrakeReqN = s.brake * specs.maxBrakeN * (s.speedKmh > 0.1 ? 1 : 0);
        const handbrakeReqN = (s.parkingBrake ? 5400 : 0) * (s.speedKmh > 0.1 ? 1 : 0);

        let effectiveBrakeN = serviceBrakeReqN;
        if (specs.hasAbs && serviceBrakeReqN > maxBrakeTractionN * 0.86 && s.speedKmh > 9) {
          s.absActive = true;
          const absPulse = 0.85 + 0.14 * Math.sin(performance.now() * 0.088);
          effectiveBrakeN = maxBrakeTractionN * absPulse;
          s.brakeLockRatio = Math.max(s.brakeLockRatio, 0.16);
        }
        if (handbrakeReqN > 0 && s.speedKmh > 10) {
          s.brakeLockRatio = Math.max(s.brakeLockRatio, Math.min(0.95, 0.65 + (1 - surfaceMu) * 0.3));
          effectiveBrakeN = Math.min(maxBrakeTractionN * 1.02, effectiveBrakeN + Math.min(handbrakeReqN, maxBrakeTractionN * 0.52));
          if (specs.hasEsp && s.espEnabled && s.speedKmh > 18) {
            s.espActive = true;
          }
        } else {
          effectiveBrakeN += handbrakeReqN;
        }

        const netDecelMs2 = (aeroDragN + rollingDragN + effectiveBrakeN) / specs.vehicleMassKg;
        if ((s.brake > 0.15 || s.parkingBrake) && s.speedKmh < 1.5) {
          s.speedKmh = 0;
        } else {
          s.speedKmh = Math.max(0, Math.min(topSpeed, s.speedKmh - netDecelMs2 * 3.6 * clampedDt));
        }
        s.drivenWheelSpeedKmh = s.speedKmh * (1 - s.brakeLockRatio * 0.65);
        s.wheelSlipRatio = 0;
      }
    } else {
      // In Gear (D, 3, 2, L, S, B, 1..6, or R)
      const isReverse = s.actualGear === -1;

      // Wet dual-clutch launch slip & tight locked coupling on DSG6 / 6-DCT, or TC slip on 4AT/6AT/CVT
      const launchStall = isDsg ? 1680 : specs.stallRpm;
      const launchFadeSpeed = isDsg ? 14 : isCvt ? 24 : 55;
      const launchBlend = Math.max(0, Math.min(1, 1 - s.speedKmh / launchFadeSpeed));
      const rawSlipRatio = s.rpm > 100 ? Math.max(0, Math.min(1, 1 - turbineRpm / Math.max(1, s.rpm))) : 1;
      const slipRatio = isManual ? 0 : isDsg ? rawSlipRatio * (shiftActive ? 0.55 : launchBlend * 0.45) : rawSlipRatio * (1 - s.torqueConverterLockupBlend * 0.9);
      s.torqueConverterSlip = isManual ? (s.speedKmh < 12 && isThrottlePressed ? 0.35 : 0) : Math.max(isDsg ? 0 : 0.02, slipRatio);

      // Fluid torque multiplication up to 2.05x on AT/CVT; crisp 1.00-1.15x wet clutch launch on DSG6
      const tcMultiplication = isManual ? 1.0 : isDsg ? 1.0 + 0.15 * launchBlend : 1.0 + 1.05 * slipRatio;

      // Automatic/CVT/DSG creep below ~7-8.4 km/h; manual 5MT/6MT does NOT creep on its own unless throttled
      const creepCapKmh = isManual
        ? 0
        : isReverse
        ? 6.6 + (coldIdleBoost / 1200) * 2.2
        : (isDsg ? 7.2 : 8.4) + (coldIdleBoost / 1200) * 3.2;

      const baseCreepTorque = specs.isV8 ? 78 : isDsg ? 48 : 42;
      const idleCreepTorque =
        !isManual && !isThrottlePressed && s.speedKmh < creepCapKmh && s.brake < 0.08 && !s.parkingBrake
          ? (1 + (coldIdleBoost / 1200) * 0.45) * baseCreepTorque * Math.max(0, 1 - s.speedKmh / (creepCapKmh + 0.5))
          : 0;

      // Momentary clutch cut on manual gear change (~0.25x mid-shift) vs rapid 0.72x DSG/DCT dual-clutch handoff
      const ectShiftTrim = isManual ? (shiftActive ? 0.25 : 1.0) : isDsg ? (shiftActive ? 0.72 : 1.0) : shiftActive ? 0.78 : 1.0;

      // Forward-gear ECU rev limiter (bypass cut when manual clutch is floored so free-rev behaves cleanly)
      const forwardLimitRpm =
        specs.id === 'VR38-V6TT'
          ? specs.redlineRpm
          : isManual || isDsg || isAt6
          ? specs.fuelCutRpm
          : specs.redlineRpm + 25;
      const maxDriveRpm = isClutchManual && clutchCoupling < 0.25 ? s.rpm : Math.max(s.rpm, turbineRpm);
      const gearTorqueCut =
        s.actualGear > 0
          ? Math.max(0, Math.min(1, (forwardLimitRpm - maxDriveRpm) / 90))
          : 1;

      const icSprayTorqueMult = specs.id === 'EJ257-BOXER' && s.brandModeActive ? 1.06 : 1.0;
      const wotTorqueNm = Math.max(
        40,
        getWotTorqueNm(s.rpm, settings.engineVariant, s.turboBoostPsi) * icSprayTorqueMult - s.acLoadNm
      );
      const throttleLoadFactor = Math.pow(effectiveThrottle, isManual ? 0.82 : isDsg ? 0.76 : 0.64);
      const throttleTorque = isThrottlePressed
        ? throttleLoadFactor * wotTorqueNm * healthPenalty * ectShiftTrim * gearTorqueCut
        : 0;
      // Modulate engine torque through clutch friction plate when manual clutch pedal is depressed/slipping
      const clutchSlipTorqueBoost =
        isClutchManual && clutchCoupling > 0.05 && clutchCoupling < 0.95 && s.rpm > turbineRpm + 350
          ? 1 + Math.min(0.45, ((s.rpm - turbineRpm) / 3500) * 0.45)
          : 1.0;
      const engineTorque = Math.max(idleCreepTorque, throttleTorque) * clutchCoupling * clutchSlipTorqueBoost;

      // Target engine RPM calculation
      const stallTarget = launchStall + effectiveThrottle * (isDsg ? 380 : 420);
      const isManualLowGate = isManual || isDsg || s.gearSelector === '2' || s.gearSelector === 'L';
      const isOverRevMomentum = turbineRpm > specs.redlineRpm - 300;
      let targetEngineRpm = targetIdleRpm;
      const clutchFreeRevRpm = isThrottlePressed
        ? targetIdleRpm + Math.pow(effectiveThrottle, 0.85) * (specs.fuelCutRpm - targetIdleRpm)
        : targetIdleRpm;
      let manualStallDragging = false;

      if (isManual) {
        if (isClutchManual && clutchCoupling < 0.92) {
          // Manual Clutch depressed or at bite point: smoothly blend between wheel-driven RPM and free-revving RPM
          const slipWeight = 1 - clutchCoupling;
          const engagedTarget =
            isThrottlePressed && s.speedKmh < 16 && turbineRpm < 2500
              ? Math.max(turbineRpm, targetIdleRpm + Math.max(0, 1 - s.speedKmh / 16) * Math.pow(effectiveThrottle, 0.75) * (isDiesel ? 1650 : 2450))
              : Math.max(targetIdleRpm, turbineRpm);
          targetEngineRpm = engagedTarget * clutchCoupling + clutchFreeRevRpm * slipWeight;
        } else if (shiftActive) {
          // Clutch briefly depressed during auto-clutch / paddle gear change
          targetEngineRpm = isThrottlePressed
            ? Math.max(turbineRpm, Math.min(specs.fuelCutRpm - 300, s.rpm + 350))
            : Math.max(targetIdleRpm, turbineRpm);
        } else if (
          isClutchManual &&
          clutchCoupling >= 0.72 &&
          turbineRpm < targetIdleRpm * 0.52 &&
          effectiveThrottle < 0.14 &&
          s.startupFlareTimer <= 0
        ) {
          // Real manual stall condition: stopped/lugging in gear with clutch released and no throttle!
          manualStallDragging = true;
          targetEngineRpm = Math.max(110, turbineRpm);
        } else if (isThrottlePressed && s.speedKmh < 16 && turbineRpm < 2500) {
          // Smooth manual launch modulation from a standstill
          const clutchSlipBlend = Math.max(0, Math.min(1, 1 - s.speedKmh / 16));
          const launchTarget = targetIdleRpm + Math.pow(effectiveThrottle, 0.75) * (isDiesel ? 1650 : 2450);
          targetEngineRpm = Math.max(turbineRpm, targetIdleRpm + clutchSlipBlend * (launchTarget - targetIdleRpm));
        } else {
          targetEngineRpm = Math.max(targetIdleRpm, turbineRpm);
        }
      } else if (isDsg) {
        const gtrLaunchControl =
          specs.id === 'VR38-V6TT' && s.brandModeActive && s.speedKmh < 3 && s.brake > 0.15 && isThrottlePressed;
        const dsgSlipRpm = gtrLaunchControl
          ? Math.max(0, 4050 - turbineRpm) * effectiveThrottle
          : isThrottlePressed && s.speedKmh < 14
          ? launchBlend * effectiveThrottle * Math.max(0, stallTarget - turbineRpm)
          : 0;
        targetEngineRpm = Math.max(targetIdleRpm, turbineRpm + dsgSlipRpm);
      } else if (isThrottlePressed) {
        // Low-speed launch stall fades out earlier on CVT (~24 km/h) or by 55 km/h on 4AT/6AT
        const launchFadeSpeed = isCvt ? 24 : 55;
        const launchBlend = Math.max(0, Math.min(1, 1 - s.speedKmh / launchFadeSpeed));
        const stallExtra = launchBlend * effectiveThrottle * Math.max(0, stallTarget - turbineRpm);
        const speedCoupling = s.speedKmh > 12 ? Math.min(1, s.speedKmh / 40) : 0;
        const throttleLoad = Math.pow(Math.max(0, (effectiveThrottle - 0.12) / 0.88), 0.78);
        const stallScale = (specs.stallRpm || 2200) / 2200;
        const unlockedConverterCeiling = (1650 + throttleLoad * 720) * stallScale;
        const fluidFlare = !isCvt
          ? Math.max(0, unlockedConverterCeiling - turbineRpm) * (0.48 + 0.52 * throttleLoad)
          : 0;
        const highSpeedSlip =
          Math.min(1, effectiveThrottle * 1.15) * (150 + effectiveThrottle * 85) * speedCoupling;
        const tcSlipRpm =
          (1 - s.torqueConverterLockupBlend) * Math.max(stallExtra, fluidFlare, highSpeedSlip);

        targetEngineRpm = Math.max(targetIdleRpm, turbineRpm + tcSlipRpm);
      } else if (isBraking && !isOverRevMomentum) {
        const topCoastGearRatio = activeRatios[maxForwardGear] || GEAR_RATIOS[4];
        const baseBrakeRoadRpm = isCvt
          ? turbineRpm
          : s.gearSelector === 'D' && s.manualLockGear === null
          ? wheelRpm * topCoastGearRatio * specs.finalDrive
          : turbineRpm;
        const fluidDrop = Math.min(170, baseBrakeRoadRpm * 0.14);
        targetEngineRpm = Math.max(targetIdleRpm, baseBrakeRoadRpm - fluidDrop);
      } else if (s.gearSelector === 'D' && s.manualLockGear === null && !isOverRevMomentum) {
        const topCoastGearRatio = activeRatios[maxForwardGear] || GEAR_RATIOS[4];
        const baseCoastRoadRpm = isCvt
          ? turbineRpm
          : wheelRpm * topCoastGearRatio * specs.finalDrive;
        const fluidDrop = Math.min(170, baseCoastRoadRpm * 0.14);
        const unlockedCoast = baseCoastRoadRpm - fluidDrop;
        const coastRoadRpm =
          unlockedCoast + s.torqueConverterLockupBlend * (turbineRpm - unlockedCoast);
        targetEngineRpm = Math.max(targetIdleRpm, coastRoadRpm);
      } else {
        const manualFluidDrop = isManualLowGate || isOverRevMomentum ? 0 : Math.min(170, turbineRpm * 0.14);
        targetEngineRpm = Math.max(targetIdleRpm, turbineRpm - manualFluidDrop);
      }

      // Smoothly couple engine RPM with flywheel & transmission inertia (no instant needle snaps)
      const isStartFlaringGear = s.startupFlareTimer > 0;
      const inGearAcDipRpm =
        !manualStallDragging && !isStartFlaringGear && s.acClutchImpulseRpm < -5
          ? s.acClutchImpulseRpm * 0.55
          : 0;
      const effectiveTargetRpm = isStartFlaringGear
        ? Math.max(targetEngineRpm, s.startupFlarePeakRpm)
        : Math.max(manualStallDragging ? 110 : 430, targetEngineRpm + inGearAcDipRpm);
      const baseCoupleRate = isStartFlaringGear
        ? 4.0
        : manualStallDragging
        ? 9.5
        : isManual
        ? clutchCoupling < 0.25
          ? 8.5
          : shiftActive
          ? 4.8
          : 6.8
        : isBraking && !isThrottlePressed && !isOverRevMomentum
        ? 2.6
        : shiftActive
        ? 3.8
        : isCvt && isThrottlePressed
        ? 3.4
        : turbineRpm > s.rpm + 400
        ? 4.2
        : effectiveTargetRpm > s.rpm + 120 && isThrottlePressed
        ? 3.4
        : s.torqueConverterLockupBlend > 0.7
        ? 5.2
        : 2.5;
      const coupleRate =
        !manualStallDragging && s.acClutchImpulseRpm < -10
          ? Math.max(baseCoupleRate, 5.2)
          : baseCoupleRate;
      if (acCompressorEvent === 'ENGAGE' && !manualStallDragging && !isStartFlaringGear && s.rpm > 520) {
        s.rpm = Math.max(470, s.rpm - 50);
      }
      const gearRpmStep = (effectiveTargetRpm - s.rpm) * Math.min(1, coupleRate * clampedDt);
      const maxGearSlew = isStartFlaringGear ? 2600 * clampedDt : (specs.redlineRpm > 7500 ? 6800 : 5400) * clampedDt;
      s.rpm += gearRpmStep > 0 ? Math.min(gearRpmStep, maxGearSlew) : gearRpmStep;

      if (manualStallDragging && s.rpm < 330) {
        s.isRunning = false;
        s.rpm = 0;
        s.shiftShock = -0.58;
        s.lastEventMessage = 'Engine stalled — press Clutch or shift N';
      }

      // Fuel-cut holds forward gears cleanly at redline/cut unless wheel momentum forces a Money Shift
      const wheelDrivenOverRev = clutchCoupling > 0.65 && turbineRpm > specs.fuelCutRpm;
      const forwardGearCap = s.actualGear > 0 ? forwardLimitRpm : specs.fuelCutRpm;
      if (!wheelDrivenOverRev && s.rpm >= forwardGearCap - 10) {
        s.rpm = Math.min(
          forwardGearCap,
          forwardGearCap - 80 + Math.sin(performance.now() * 0.085) * 60
        );
      }

      // Vehicle traction, 4x4 transfer case (2H/4H/4L), Diff Lock, LSD vs Open-Diff, wheelspin, ABS, TCS & ESP
      const drivetrainEff = isManual ? 0.91 : isDsg ? 0.90 : isCvt ? 0.85 : 0.88;
      const driveTorqueAtWheels = engineTorque * tcMultiplication * ratio * specs.finalDrive * transferRangeMult * drivetrainEff;
      const wheelRadiusM = specs.tireCircumferenceM / (Math.PI * 2);
      const vehicleMassKg = specs.vehicleMassKg;
      const rawDriveForceN = driveTorqueAtWheels / wheelRadiusM;

      // Aerodynamic + rolling drag (pure physical drag — no artificial delimited boosts)
      const speedMs = s.speedKmh / 3.6;
      const aeroDragN = 0.5 * 1.225 * specs.aeroCdA * speedMs * speedMs;
      const rollingDragN = (specs.vehicleMassKg > 2200 ? 185 : 112) + Math.abs(s.speedKmh) * 0.25;

      // Engine braking drag (decoupled smoothly when clutch pedal is depressed)
      const cvtBrakeMult =
        isCvt && s.gearSelector === 'B' ? 2.15 : isCvt && s.gearSelector === 'S' ? 1.35 : 1.0;
      const dieselExhBrakeMult =
        specs.id === 'POWERSTROKE-V8' && s.brandModeActive && s.speedKmh > (s.transferCaseMode === '4L' ? 8 : 20) ? 2.65 : 1.0;
      const engineBrakeN =
        !isThrottlePressed && s.speedKmh > creepCapKmh
          ? clutchCoupling * (85 + Math.max(0, chassisWheelRpm * ratio * specs.finalDrive * transferRangeMult - targetIdleRpm) * (isManual ? 0.22 : 0.16)) * (ratio / 1.5) * transferRangeMult * cvtBrakeMult * dieselExhBrakeMult
          : 0;

      // Dynamic weight transfer onto driven axle(s)
      const prevAccelGuess = Math.max(0, Math.min(1, rawDriveForceN / (vehicleMassKg * 9.81)));
      const drivenAxleFrac = specs.hasTransferCase
        ? s.transferCaseMode === '4L'
          ? 1.04
          : s.transferCaseMode === '4H'
          ? 0.98
          : Math.min(0.58, 0.45 + prevAccelGuess * 0.12)
        : specs.driveLayout === 'AWD'
        ? specs.hasDiffLock && s.diffLocked
          ? 1.0
          : specs.diffLockLabel === '4WD LOCK'
          ? 0.84
          : 0.94
        : specs.driveLayout === 'FWD'
        ? Math.max(0.47, 0.60 - prevAccelGuess * 0.11)
        : Math.min(0.60, 0.46 + prevAccelGuess * 0.13);
      const maxTractionForceN = vehicleMassKg * 9.81 * drivenAxleFrac * effectiveMu;

      // Mustang GT Factory Front Line Lock: locks front wheels stationary so rear RWD tires smoke freely!
      const isLineLockBurnout =
        specs.id === 'COYOTE-V8' &&
        s.brandModeActive &&
        s.actualGear > 0 &&
        s.speedKmh < 7 &&
        s.throttle > 0.22;

      // Brake & ABS modulation
      const maxBrakeTractionN = vehicleMassKg * 9.81 * effectiveMu * 1.04;
      const serviceBrakeReqN =
        (isLineLockBurnout ? Math.max(s.brake, 0.92) : s.brake) *
        specs.maxBrakeN *
        (s.speedKmh > 0.1 ? 1 : 0);
      const handbrakeReqN = (s.parkingBrake ? 5800 : 0) * (s.speedKmh > 0.1 ? 1 : 0);
      let brakeForceN = serviceBrakeReqN;

      if (specs.hasAbs && !isLineLockBurnout && serviceBrakeReqN > maxBrakeTractionN * 0.86 && s.speedKmh > 9) {
        s.absActive = true;
        const absPulse = 0.84 + 0.14 * Math.sin(performance.now() * 0.088);
        brakeForceN = maxBrakeTractionN * absPulse;
        s.brakeLockRatio = Math.max(s.brakeLockRatio, 0.16);
      }
      if (handbrakeReqN > 0 && s.speedKmh > 10) {
        s.brakeLockRatio = Math.max(s.brakeLockRatio, Math.min(0.95, 0.65 + (1 - surfaceMu) * 0.3));
        brakeForceN = Math.min(maxBrakeTractionN * 1.02, brakeForceN + Math.min(handbrakeReqN, maxBrakeTractionN * 0.52));
        if (specs.hasEsp && s.espEnabled && s.speedKmh > 18) {
          s.espActive = true;
        }
      } else {
        brakeForceN += handbrakeReqN;
      }

      // Traction Control (TCS) & Wheelspin Dynamics
      const tcsOn = specs.hasTcs && s.tcsEnabled && !isLineLockBurnout;
      const espOn = specs.hasEsp && s.espEnabled && !isLineLockBurnout;
      const excessTorqueN = Math.max(0, rawDriveForceN - maxTractionForceN * 1.03);
      const prevSlip = prev.wheelSlipRatio ?? 0;

      let roadDriveForceN = rawDriveForceN;
      let nextDrivenWheelKmh = Math.max(s.speedKmh, prev.drivenWheelSpeedKmh ?? s.speedKmh);

      // Compute gear redline speed ceiling for free-spinning driven tires
      const gearMaxWheelRpm = specs.fuelCutRpm / Math.max(0.25, ratio * specs.finalDrive * transferRangeMult);
      const gearRedlineKmh = (gearMaxWheelRpm * 60 * specs.tireCircumferenceM) / 1000;

      if (
        !isReverse &&
        s.actualGear > 0 &&
        (isLineLockBurnout || rawDriveForceN > maxTractionForceN * 1.03) &&
        !s.parkingBrake &&
        (isLineLockBurnout || s.brake < 0.72)
      ) {
        if (tcsOn && s.throttle > 0.05) {
          // TCS intervenes cleanly: limits excess wheel torque so tires hover near optimal ~5% slip
          s.tcsActive = true;
          roadDriveForceN = maxTractionForceN * 0.96;
          const controlledTargetKmh = Math.min(gearRedlineKmh, s.speedKmh + 3.5 + (espOn ? 0 : 2.5));
          nextDrivenWheelKmh += (controlledTargetKmh - nextDrivenWheelKmh) * Math.min(1, 14 * clampedDt);
          if (espOn && (prevSlip > 0.10 || (settings.roadSurface !== 'DRY' && s.speedKmh > 25))) {
            s.espActive = true;
          }
        } else {
          // Unchecked wheelspin! Tires break loose, drivenWheelSpeedKmh surges above chassis speed
          const brakeStandBoost = isLineLockBurnout
            ? 2.1
            : s.brake > 0.1 && s.brake < 0.65 && s.speedKmh < 8
            ? 1.45
            : 1.0;
          const slipAccelKmhPerSec =
            ((isLineLockBurnout ? Math.max(rawDriveForceN, 4800) : excessTorqueN) / (vehicleMassKg * 0.16)) *
            3.6 *
            brakeStandBoost;
          const spinCeiling = Math.min(
            settings.removeSpeedLimiter && !is4LLowRange ? topSpeed + 25 : topSpeed,
            Math.max(s.speedKmh + 18, gearRedlineKmh * (0.48 + 0.52 * effectiveThrottle))
          );
          nextDrivenWheelKmh = Math.min(spinCeiling, nextDrivenWheelKmh + slipAccelKmhPerSec * clampedDt);
          const dynamicSlip = Math.max(0, Math.min(1, (nextDrivenWheelKmh - s.speedKmh) / Math.max(18, nextDrivenWheelKmh + 8)));
          // Locked / LSD diffs hold higher kinetic bite vs open-diff single-wheel peel
          const slipHookFactor =
            specs.hasDiffLock && s.diffLocked
              ? 0.93 - dynamicSlip * 0.08
              : specs.hasLsd
              ? 0.91 - dynamicSlip * 0.11
              : 0.80 - dynamicSlip * 0.16;
          roadDriveForceN = isLineLockBurnout ? 180 : maxTractionForceN * slipHookFactor;

          // If user has ESP ON even if TCS off, ESP intervenes above 28 km/h to tame high-speed tail slip
          if (espOn && dynamicSlip > 0.18 && s.speedKmh > 28) {
            s.espActive = true;
            roadDriveForceN *= 0.78;
            nextDrivenWheelKmh -= (nextDrivenWheelKmh - s.speedKmh) * Math.min(1, 5.5 * clampedDt);
          }
        }
      } else {
        // Wheels are regaining grip or braking: driven wheel speed syncs rapidly back to road speed
        const hookRate = s.throttle < 0.08 || s.brake > 0.15 ? 16.0 : 10.5;
        const targetSyncKmh = s.brakeLockRatio > 0.35 ? s.speedKmh * (1 - s.brakeLockRatio * 0.6) : s.speedKmh;
        nextDrivenWheelKmh += (targetSyncKmh - nextDrivenWheelKmh) * Math.min(1, hookRate * clampedDt);
        roadDriveForceN = Math.min(rawDriveForceN, maxTractionForceN);
      }

      s.drivenWheelSpeedKmh = Math.max(0, nextDrivenWheelKmh);
      const rawSlipDelta = Math.max(0, s.drivenWheelSpeedKmh - s.speedKmh);
      const calcWheelSlip =
        rawSlipDelta > 1.2
          ? Math.max(0, Math.min(1, rawSlipDelta / Math.max(22, s.drivenWheelSpeedKmh * 0.85)))
          : 0;
      s.wheelSlipRatio = prevSlip + (calcWheelSlip - prevSlip) * Math.min(1, 14 * clampedDt);

      let netAccelMs2 = 0;
      if (isReverse) {
        const revMaxKmh = isThrottlePressed ? 55 : creepCapKmh;
        if (s.speedKmh < revMaxKmh && s.brake < 0.15 && !s.parkingBrake) {
          netAccelMs2 = (Math.min(rawDriveForceN * 0.65, maxTractionForceN) - aeroDragN - rollingDragN) / vehicleMassKg;
        } else {
          netAccelMs2 = -(aeroDragN + rollingDragN + engineBrakeN + brakeForceN + (s.speedKmh > revMaxKmh && isThrottlePressed ? 1400 : 0)) / vehicleMassKg;
        }
      } else {
        const creepingActive = !isManual && !isThrottlePressed && s.brake < 0.05 && !s.parkingBrake;
        if (creepingActive && s.speedKmh >= creepCapKmh - 0.3 && s.speedKmh <= creepCapKmh + 0.6) {
          netAccelMs2 = (creepCapKmh - s.speedKmh) * 0.65;
        } else {
          netAccelMs2 = (roadDriveForceN - aeroDragN - rollingDragN - engineBrakeN - brakeForceN) / vehicleMassKg;
        }
      }

      if ((s.brake > 0.15 || s.parkingBrake) && s.speedKmh < 1.5 && rawDriveForceN < 3800) {
        s.speedKmh = 0;
        s.drivenWheelSpeedKmh = s.wheelSlipRatio > 0.05 ? s.drivenWheelSpeedKmh : 0;
      } else {
        s.speedKmh = Math.max(0, Math.min(topSpeed, s.speedKmh + netAccelMs2 * 3.6 * clampedDt));
      }

      s.isCreeping =
        !isManual &&
        !isThrottlePressed &&
        s.brake < 0.1 &&
        !s.parkingBrake &&
        s.speedKmh > 0.4 &&
        s.speedKmh <= creepCapKmh + 1.0;

      // Money Shift & Over-rev damage mechanics (scaled cleanly per engine redline)
      const damageRpm = Math.max(7250, specs.fuelCutRpm + 550);
      const seizeRpm = Math.max(8150, specs.fuelCutRpm + 1350);
      if (s.rpm > specs.fuelCutRpm + 200) {
        s.moneyShiftPeakRpm = Math.max(s.moneyShiftPeakRpm, s.rpm);
        s.overRevDuration += clampedDt;
        if (s.rpm > damageRpm || s.overRevDuration > 0.22) {
          if (s.engineHealth === 'HEALTHY') {
            s.engineHealth = 'MONEY_SHIFTED';
            s.lastEventMessage = 'Valvetrain damaged (money shift)';
          }
        }
        if (s.rpm > seizeRpm || (s.rpm > damageRpm + 300 && s.overRevDuration > 0.55)) {
          s.engineHealth = 'SEIZED';
          s.isRunning = false;
          s.lastEventMessage = 'Engine seized · Rebuild in Settings';
        }
      } else {
        s.overRevDuration = Math.max(0, s.overRevDuration - clampedDt * 0.5);
      }
    }

    // Observable simulator fuel consumption
    const tankEff = isCvt
      ? s.gearSelector === 'D'
        ? 0.82
        : 0.90
      : specs.isRotary
      ? 1.78 + Math.max(0, s.turboBoostPsi / 12.5) * 0.55
      : specs.isV8 && !isDiesel
      ? 1.65
      : specs.isDiesel && specs.isV8
      ? 1.15 + Math.max(0, s.turboBoostPsi / 32.0) * 0.42
      : hasTurbo && !isDiesel
      ? 1.38 + Math.max(0, s.turboBoostPsi / Math.max(12, specs.maxBoostPsi)) * 0.48
      : isDiesel
      ? 0.56
      : specs.isVtec || specs.isItb
      ? 1.12 + (s.vtecEngaged ? 0.24 : 0)
      : 1.0;
    const acFuelMult = s.acCompressorEngaged ? 1.08 : 1.0;
    const fuelBurnRate =
      (0.00014 + (s.rpm / Math.max(3600, specs.redlineRpm)) * (0.00055 + s.throttle * 0.0018)) *
      tankEff *
      acFuelMult;
    s.fuelLevel = Math.max(0, s.fuelLevel - fuelBurnRate * clampedDt);
    if (s.fuelLevel <= 0.001) {
      s.isRunning = false;
      s.lastEventMessage = 'Out of fuel · Refuel in Settings';
    }
  } else {
    // Engine off: coast speed & decay RPM
    s.isCreeping = false;
    s.torqueConverterLockup = false;
    s.torqueConverterSlip = 0;
    s.vtecEngaged = false;

    if (!s.isCranking) {
      s.rpm = Math.max(0, s.rpm - 2200 * clampedDt);
    }

    if (s.gearSelector === 'P') {
      if (s.speedKmh > 0) {
        if (prev.gearSelector !== 'P' && s.speedKmh > 2) {
          s.shiftShock = -0.9;
          s.lastEventMessage = 'Park pawl engaged · stopping';
        }
        const pawlDecelKmh = (72 + s.brake * 32 + (s.parkingBrake ? 22 : 0)) * clampedDt;
        s.speedKmh = s.speedKmh < 14 ? 0 : Math.max(0, s.speedKmh - pawlDecelKmh);
      }
      s.drivenWheelSpeedKmh = s.speedKmh;
      s.wheelSlipRatio = 0;
    } else {
      const coastDecelKmh = (2.4 + s.brake * 32 + (s.parkingBrake ? 22 : 0)) * clampedDt;
      if ((s.brake > 0.15 || s.parkingBrake) && s.speedKmh < 1.5) {
        s.speedKmh = 0;
      } else {
        s.speedKmh = Math.max(0, s.speedKmh - coastDecelKmh);
      }
      s.drivenWheelSpeedKmh = s.speedKmh;
      s.wheelSlipRatio = 0;
    }
  }

  // Tire temperature, rotor glow & tire smoke intensity calculation
  const absChirpSmoke = s.absActive ? 0.16 : 0;
  const spinSmokeRaw = Math.max(
    absChirpSmoke,
    s.wheelSlipRatio > 0.04 ? Math.min(1, (s.wheelSlipRatio - 0.03) * 2.1) : 0,
    s.brakeLockRatio > 0.35 ? Math.min(1, s.brakeLockRatio * 0.92) : 0
  );
  const surfaceSmokeMult = settings.roadSurface === 'DRY' ? 1.0 : settings.roadSurface === 'WET' ? 0.45 : 0.25;
  const targetSmoke = spinSmokeRaw * surfaceSmokeMult;
  s.tireSmokeAmount = (prev.tireSmokeAmount ?? 0) + (targetSmoke - (prev.tireSmokeAmount ?? 0)) * Math.min(1, 10 * clampedDt);

  const heatTargetTireC = Math.min(
    118,
    settings.ambientTempC +
      Math.min(24, s.speedKmh * 0.16) +
      s.wheelSlipRatio * 68 +
      s.brakeLockRatio * 34
  );
  const tireRate = heatTargetTireC > (prev.tireTempC ?? settings.ambientTempC) ? 0.45 : 0.06;
  s.tireTempC = (prev.tireTempC ?? settings.ambientTempC) + (heatTargetTireC - (prev.tireTempC ?? settings.ambientTempC)) * Math.min(1, tireRate * clampedDt);

  const brakingPowerLoad = s.speedKmh > 6 ? s.brake * Math.min(1, s.speedKmh / 110) : 0;
  const targetGlow = Math.min(1, brakingPowerLoad * 0.92 + (s.absActive ? 0.22 : 0));
  s.brakeGlowTemp = (prev.brakeGlowTemp ?? 0) + (targetGlow - (prev.brakeGlowTemp ?? 0)) * Math.min(1, (targetGlow > (prev.brakeGlowTemp ?? 0) ? 2.8 : 0.45) * clampedDt);

  // Odometer, Trip A/B & Service Interval Mechanics
  const distKm = (s.speedKmh / 3600) * clampedDt;
  s.odometerKm = ((prev.odometerKm ?? 92111) + distKm) % 1000000;
  s.tripAKm = ((prev.tripAKm ?? 0) + distKm) % 10000;
  s.tripBKm = ((prev.tripBKm ?? 0) + distKm) % 10000;
  s.serviceDueKm = Math.max(-999.9, (prev.serviceDueKm ?? 5000) - distKm);

  const tripTimeDelta = s.isRunning || s.speedKmh > 0.2 ? clampedDt : 0;
  s.tripATimeSec = (prev.tripATimeSec ?? 0) + tripTimeDelta;
  s.tripBTimeSec = (prev.tripBTimeSec ?? 0) + tripTimeDelta;
  s.tripAFuelL = prev.tripAFuelL ?? 0;
  s.tripBFuelL = prev.tripBFuelL ?? 0;

  // Real-world Fuel Average calculation (km/L)
  if (s.isRunning) {
    const dfcoCut = s.throttle < 0.03 && s.actualGear !== 0 && s.rpm > 1350;
    let dispScale = 1.0;
    if (settings.engineVariant === '1NZ-FE') {
      dispScale = 0.88;
    } else if (settings.engineVariant === '1ZZ-FE-4WD') {
      dispScale = 1.08;
    } else if (settings.engineVariant === '1AZ-FSE') {
      const cvtRangeFactor = s.gearSelector === 'S' ? 1.07 : s.gearSelector === 'B' ? 1.12 : 1.0;
      const d4CruiseBenefit = 0.74 + Math.pow(s.throttle, 1.35) * 0.28;
      dispScale = d4CruiseBenefit * cvtRangeFactor;
    } else if (settings.engineVariant === '2JZ-GTE') {
      dispScale = 1.48 + Math.max(0, s.turboBoostPsi / 14.5) * 0.75;
    } else if (settings.engineVariant === '2.0-TDI') {
      // High thermal efficiency direct-injection TDI diesel (~19-25 km/L cruise)
      dispScale = 0.56 + Math.max(0, s.turboBoostPsi / 18.5) * 0.22;
    } else if (specs.id === 'POWERSTROKE-V8') {
      dispScale = 1.68 + Math.max(0, s.turboBoostPsi / 32.0) * 0.55;
    } else if (specs.isV8) {
      dispScale = specs.displacementL > 5.5 ? 1.95 : 1.72;
    } else if (specs.isRotary) {
      dispScale = 2.05 + Math.max(0, s.turboBoostPsi / 12.5) * 0.65;
    } else if (specs.isV6) {
      dispScale = 1.62 + Math.max(0, s.turboBoostPsi / 16.5) * 0.82;
    } else if (specs.isBoxer) {
      dispScale = 1.34 + Math.max(0, s.turboBoostPsi / 14.7) * 0.62;
    } else if (specs.isItb) {
      dispScale = 1.42;
    } else if (specs.isVtec) {
      dispScale = (specs.displacementL / 1.8) * (s.vtecEngaged ? 1.38 : 0.92);
    }

    const rpmRatio = s.rpm / (isDiesel ? (specs.isV8 ? 3800 : 5000) : Math.max(6400, specs.redlineRpm));
    const realLitresPerSec = dfcoCut
      ? (0.00022 + rpmRatio * 0.00055) * dispScale
      : (0.00010 + rpmRatio * (0.00145 + s.throttle * 0.0042) + s.throttle * 0.00145) * dispScale;

    const frameFuelL = realLitresPerSec * clampedDt;
    s.tripAFuelL += frameFuelL;
    s.tripBFuelL += frameFuelL;
    s.fuelAvgDistKm += distKm;
    s.fuelAvgLitres += frameFuelL;

    if (s.fuelAvgLitres > 0.45) {
      const decay = 0.45 / s.fuelAvgLitres;
      s.fuelAvgDistKm *= decay;
      s.fuelAvgLitres = 0.45;
    }

    const rawAvg = s.fuelAvgDistKm / Math.max(0.003, s.fuelAvgLitres);
    s.fuelAvgKmL = Math.max(0.0, Math.min(isDiesel && !specs.isV8 ? 34.0 : 26.0, rawAvg));
  }

  // Thermal simulation (realistic engine thermal mass, thermostat opening >82°C, and lagged oil temp)
  if (s.isRunning) {
    const highHeatRpm = isDiesel ? specs.redlineRpm * 0.85 : specs.redlineRpm * 0.82;
    const highHeatLoad = s.rpm > highHeatRpm && s.throttle > 0.72 ? 103 : 89;
    const thermostatTarget = s.engineHealth === 'MONEY_SHIFTED' ? 114 : highHeatLoad;

    const baseIdleHeat = isDiesel
      ? specs.isV8
        ? 0.14
        : 0.16
      : specs.isRotary
      ? 0.31
      : isTwinTurbo || specs.isV8
      ? 0.24
      : 0.27;
    const coldIdleEnrichment = s.coolantTempC < 15 ? (isDiesel ? 0.05 : 0.09) : 0;
    const rpmFactor = isDiesel
      ? (s.rpm / Math.max(3600, specs.redlineRpm)) * 0.52
      : (s.rpm / Math.max(6800, specs.redlineRpm)) * 0.85;
    const loadHeat = s.throttle * (isDiesel ? 0.56 : isTwinTurbo || specs.isV8 ? 0.74 : 0.65);
    const boostHeat = hasTurbo ? Math.max(0, s.turboBoostPsi / 18) * (isTwinTurbo ? 0.55 : 0.34) : 0;
    const heatGen = baseIdleHeat + coldIdleEnrichment + rpmFactor + loadHeat + boostHeat;

    const ambientDelta = Math.max(0, s.coolantTempC - settings.ambientTempC);
    const blockHeatLoss = ambientDelta * (0.0014 + Math.min(0.0012, (s.speedKmh / 120) * 0.0012));
    const thermostatOpen = Math.max(0, Math.min(1, (s.coolantTempC - 82) / 9));
    const radiatorPull =
      thermostatOpen * (0.55 + Math.min(0.65, (s.speedKmh / 100) * 0.65) + (s.acCompressorEngaged ? 0.25 : 0));
    const heaterCoreDraw =
      hvacPowered && s.acFanSpeed > 0 && s.acSetTempC >= 31.8 ? blowerLoadFrac * 0.08 : 0;
    const coolingPull = blockHeatLoss + radiatorPull + heaterCoreDraw;

    if (s.coolantTempC < thermostatTarget) {
      const netWarmRate = Math.max(0.04, heatGen - coolingPull);
      s.coolantTempC = Math.min(thermostatTarget, s.coolantTempC + netWarmRate * clampedDt);
    } else if (s.coolantTempC > thermostatTarget + 0.4) {
      const coolBackRate = 0.22 + Math.min(0.45, (s.coolantTempC - thermostatTarget) * 0.08);
      s.coolantTempC = Math.max(thermostatTarget, s.coolantTempC - coolBackRate * clampedDt);
    }

    const targetOil = Math.min(
      118,
      s.coolantTempC + 2 + s.throttle * 7 + (hasTurbo ? Math.max(0, s.turboBoostPsi / 15) * 6 : 0) + (specs.isRotary ? 4 : 0)
    );
    const oilRate = targetOil > s.oilTempC ? 0.045 + (s.rpm / Math.max(6500, specs.redlineRpm)) * 0.035 : 0.025;
    s.oilTempC += (targetOil - s.oilTempC) * Math.min(1, oilRate * clampedDt);

    if (s.coolantTempC > 106 && s.engineHealth === 'HEALTHY') {
      s.engineHealth = 'OVERHEATED';
    }
  } else {
    s.coolantTempC += (settings.ambientTempC - s.coolantTempC) * 0.004 * clampedDt;
    s.oilTempC += (settings.ambientTempC - s.oilTempC) * 0.0028 * clampedDt;
  }

  // ===========================================================================
  // CABIN THERMAL EQUILIBRIUM, HEATER CORE, A/C EVAPORATOR, WINDSHIELD FOG & DRIVER COMFORT
  // ===========================================================================
  const effectiveWindowOpen = s.doorOpen ? 1.0 : s.windowPosition;
  const greenhouseHeatC =
    (settings.ambientTempC >= 20 ? 3.8 : settings.ambientTempC >= 12 ? 1.5 : 0) *
    Math.max(0, 1 - effectiveWindowOpen * 1.15);
  const cabinAmbientTarget = settings.ambientTempC + greenhouseHeatC;
  const windowAirExchange =
    s.windowPosition * (0.24 + Math.min(0.65, Math.abs(s.speedKmh) / 80));
  const doorAirExchange = s.doorOpen ? 0.36 : 0;
  const closedEnvelopeLeak =
    0.012 + (!s.acRecirculate && blowerLoadFrac > 0 ? blowerLoadFrac * 0.035 : 0);
  const ventilationLeakRate =
    closedEnvelopeLeak + doorAirExchange + windowAirExchange;

  let nextCabinTemp =
    (prev.cabinTempC ?? settings.ambientTempC) +
    (cabinAmbientTarget - (prev.cabinTempC ?? settings.ambientTempC)) *
      Math.min(1, ventilationLeakRate * clampedDt);

  const intakeAirC = s.acRecirculate
    ? (prev.cabinTempC ?? settings.ambientTempC) * 0.92 + settings.ambientTempC * 0.08
    : settings.ambientTempC;

  // Engine-bay / cowl / HVAC housing heat soak makes unconditioned vent air slightly warmer than outside when coolant is warm
  const ductHeatSoakC =
    s.coolantTempC > Math.max(24, settings.ambientTempC + 6)
      ? Math.min(3.6, ((s.coolantTempC - Math.max(24, settings.ambientTempC)) / 65) * (s.speedKmh < 18 ? 3.2 : 1.5))
      : 0;

  if (hvacPowered && s.acFanSpeed > 0) {
    const airFlowFactor = 0.32 + blowerLoadFrac * 0.68;
    const isSetHot = s.acSetTempC >= 31.8;
    const isSetCold = s.acSetTempC <= 16.2;
    const coolantC = s.coolantTempC;

    // Coolant-gated heater core curve:
    // <40C = no core heat (COLD_AIR), 40..56C = WARMING, >=56C = full HEATING
    let coreWarmFrac = 0;
    if (coolantC >= 56) {
      coreWarmFrac = 0.48 + Math.min(1, (coolantC - 56) / 34) * 0.52;
    } else if (coolantC >= 40) {
      coreWarmFrac = ((coolantC - 40) / 16) * 0.48;
    }
    const maxHeaterAirC = 58;
    const heaterCoreOutletC =
      intakeAirC + (maxHeaterAirC - intakeAirC) * coreWarmFrac;

    const isAcCoolingCapable =
      s.acCompressorEngaged ||
      (s.acEnabled &&
        s.acCompressorTimer > 0 &&
        s.coolantTempC <= 105 &&
        settings.ambientTempC >= (s.acVentMode === 'DEFROST' ? -4 : 1));

    // Heating triggers on HOT OR whenever set TEMP is warmer than current cabin air (except when A/C is actively trying to chill at low setpoints)
    const wantsHeat =
      isSetHot ||
      (s.acSetTempC > nextCabinTemp + 0.15 &&
        (!s.acCompressorEngaged || s.acVentMode === 'DEFROST' || s.acSetTempC >= 25));

    if (wantsHeat) {
      s.heaterStatus =
        coolantC < 40 ? 'COLD_AIR' : coolantC < 56 ? 'WARMING' : 'HEATING';

      // Apart from max HOT (blasts ~58C), regulate vent & cabin toward the exact displayed set TEMP (e.g. 30C)
      const targetOutletC = isSetHot
        ? heaterCoreOutletC
        : Math.min(heaterCoreOutletC, Math.max(intakeAirC, s.acSetTempC));
      s.ventAirTempC = coolantC < 40 ? intakeAirC : targetOutletC;

      if (coolantC >= 40) {
        const desiredCabinC = isSetHot
          ? Math.min(44, heaterCoreOutletC)
          : s.acSetTempC;
        const heatDeficit = desiredCabinC - nextCabinTemp;
        if (heatDeficit > 0) {
          const heatGainRate = (isSetHot ? 0.24 : 0.28) * airFlowFactor * coreWarmFrac;
          // Only compensate closed-cabin leak so open windows visibly cool the heated cabin
          const passiveOffset = isSetHot
            ? 0
            : Math.max(0, (desiredCabinC - cabinAmbientTarget) * closedEnvelopeLeak * 0.85);
          nextCabinTemp += Math.min(
            heatDeficit,
            (heatDeficit * heatGainRate + passiveOffset) * clampedDt
          );
        }
      } else {
        // Cold engine (<40C) blows cold intake air until coolant warms up
        const coldDiff = intakeAirC - nextCabinTemp;
        nextCabinTemp += coldDiff * 0.1 * airFlowFactor * clampedDt;
      }
    } else if (isAcCoolingCapable && (s.acSetTempC < nextCabinTemp + 0.2 || isSetCold)) {
      s.heaterStatus = 'OFF';
      const minEvapC = Math.max(4.5, Math.min(intakeAirC, s.acSetTempC - 8.5));
      const rpmCoolingEff = Math.min(1.15, 0.72 + (s.rpm / 2200) * 0.35);
      // Set COLD blows full frigid evaporator air; numeric setpoints blend to match the displayed TEMP once cabin settles
      const targetVentC = isSetCold
        ? minEvapC
        : Math.max(minEvapC, s.acSetTempC - Math.max(0, nextCabinTemp - s.acSetTempC) * 1.25);
      s.ventAirTempC = targetVentC;

      const desiredCoolCabinC = isSetCold ? 15.5 : s.acSetTempC;
      const coolExcess = nextCabinTemp - desiredCoolCabinC;
      if (coolExcess > 0) {
        const coolingPull =
          coolExcess *
          0.18 *
          airFlowFactor *
          rpmCoolingEff *
          (specs.climate.coolingCapacityKw / 4.8) *
          (s.acRecirculate ? 1.24 : 1.0);
        nextCabinTemp -= Math.min(coolExcess, coolingPull * clampedDt);
      }
    } else {
      // A/C is OFF and not heating: vents CANNOT cool below 26°C, EXCEPT an open window/door directly exchanges with outside air
      s.heaterStatus = 'OFF';
      const unconditionedAirC = intakeAirC + ductHeatSoakC * (s.acRecirculate ? 0.55 : 1.0);
      const isWindowOrDoorOpen = effectiveWindowOpen > 0.04;
      const noAcCoolingFloorC = settings.ambientTempC >= 12 ? 26.0 : unconditionedAirC;
      const closedEffectiveFloorC = Math.max(noAcCoolingFloorC, unconditionedAirC);
      s.ventAirTempC = closedEffectiveFloorC;
      if (!isWindowOrDoorOpen) {
        if (nextCabinTemp > closedEffectiveFloorC) {
          nextCabinTemp -= Math.min(
            nextCabinTemp - closedEffectiveFloorC,
            (nextCabinTemp - closedEffectiveFloorC) * 0.1 * airFlowFactor * clampedDt
          );
        } else if (s.acSetTempC < 26 && settings.ambientTempC >= 12) {
          // Prevent closed-window passive leak from dropping cabin below 26°C while blower runs at <26 without A/C
          nextCabinTemp = Math.max(prev.cabinTempC ?? nextCabinTemp, nextCabinTemp);
        }
      }
    }
  } else {
    s.heaterStatus = 'OFF';
    s.ventAirTempC = nextCabinTemp;
  }
  s.cabinTempC = Math.max(-35, Math.min(58, nextCabinTemp));

  // Windshield fogging simulation
  const canDefogActive =
    hvacPowered &&
    s.acFanSpeed > 0 &&
    (s.acVentMode === 'DEFROST' || s.acCompressorEngaged || (blowerLoadFrac > 0.3 && s.coolantTempC > 45));
  let nextFog = prev.windshieldFogLevel ?? 0;
  if (canDefogActive) {
    const defogRate =
      (s.acVentMode === 'DEFROST' ? 0.26 : 0.11) +
      (s.acCompressorEngaged ? 0.18 : 0) +
      blowerLoadFrac * 0.12;
    nextFog = Math.max(0, nextFog - defogRate * clampedDt);
  } else if (s.doorOpen || s.windowPosition > 0.2) {
    nextFog = Math.max(0, nextFog - (s.doorOpen ? 0.12 : s.windowPosition * 0.14) * clampedDt);
  } else if (settings.ambientTempC <= 12 && (isIgnOn || s.isRunning)) {
    const coldHumidGain = Math.min(0.055, (14 - settings.ambientTempC) * 0.0032);
    nextFog = Math.min(1, nextFog + coldHumidGain * clampedDt);
  } else {
    nextFog = Math.max(0, nextFog - 0.02 * clampedDt);
  }
  s.windshieldFogLevel = nextFog;

  // Driver Comfort & Needs evaluation
  const comfortTarget = 21.5;
  const tempDiff = s.cabinTempC - comfortTarget;
  const fogPenalty = Math.round(nextFog * 42);
  s.driverComfortScore = Math.max(
    0,
    Math.min(100, Math.round(100 - Math.max(0, Math.abs(tempDiff) - 2.2) * 7.5 - fogPenalty))
  );

  if (nextFog > 0.45) {
    s.driverComfort = 'FOGGED';
    s.driverNeedMsg = specs.climate.hasAuto
      ? 'Fogged · Turn Defrost / A/C ON'
      : 'Fogged · Select DEF + A/C + Fan';
  } else if (s.cabinTempC >= 30.5) {
    s.driverComfort = 'HOT_STRESS';
    s.driverNeedMsg = `Hot (${Math.round(s.cabinTempC)}°C) · Turn A/C ON`;
  } else if (s.cabinTempC >= 26.5) {
    s.driverComfort = 'WARM';
    s.driverNeedMsg =
      s.acCompressorEngaged
        ? `Cooling (${s.cabinTempC.toFixed(1)}°C)`
        : s.windowPosition > 0.45 && settings.ambientTempC < s.cabinTempC
        ? `Airing (${s.cabinTempC.toFixed(1)}°C)`
        : `Warm (${Math.round(s.cabinTempC)}°C) · Needs A/C`;
  } else if (s.cabinTempC <= 7.5) {
    s.driverComfort = 'FREEZING';
    s.driverNeedMsg =
      !s.isRunning
        ? `Freezing (${Math.round(s.cabinTempC)}°C) · Start for Heat`
        : s.heaterStatus === 'COLD_AIR'
        ? `Cold vent (${Math.round(s.ventAirTempC)}°C) · ${Math.round(s.coolantTempC)}/40°C`
        : s.heaterStatus === 'WARMING' || s.heaterStatus === 'HEATING'
        ? `Heating (${Math.round(s.ventAirTempC)}°C)`
        : s.windowPosition > 0.3
        ? `Freezing (${Math.round(s.cabinTempC)}°C) · Shut Win & HOT`
        : `Freezing (${Math.round(s.cabinTempC)}°C) · Set Temp HOT`;
  } else if (s.cabinTempC <= 14.5) {
    s.driverComfort = 'COOL';
    s.driverNeedMsg =
      s.heaterStatus === 'COLD_AIR'
        ? `Cold vent (${Math.round(s.ventAirTempC)}°C) · ${Math.round(s.coolantTempC)}/40°C`
        : s.heaterStatus === 'WARMING' || s.heaterStatus === 'HEATING'
        ? `Heating (${Math.round(s.ventAirTempC)}°C)`
        : s.windowPosition > 0.35
        ? `Chilly (${Math.round(s.cabinTempC)}°C) · Shut Win / HOT`
        : `Chilly (${Math.round(s.cabinTempC)}°C) · Set HOT`;
  } else {
    s.driverComfort = 'COMFORTABLE';
    s.driverNeedMsg =
      s.heaterStatus === 'HEATING'
        ? `Heater ${Math.round(s.ventAirTempC)}°C · Cabin ${s.cabinTempC.toFixed(1)}°C`
        : `Comfortable (${s.cabinTempC.toFixed(1)}°C)`;
  }

  // Compass heading simulation (updates subtly as turn signals steer vehicle while moving)
  if (s.speedKmh > 1.5 && isIgnOn) {
    if (s.turnSignal === 'LEFT') {
      s.headingDeg = ((prev.headingDeg ?? 18) - 22 * clampedDt + 360) % 360;
    } else if (s.turnSignal === 'RIGHT') {
      s.headingDeg = ((prev.headingDeg ?? 18) + 22 * clampedDt) % 360;
    }
  }

  // Cluster & cabin vibration calculation (diesel high-compression shudder + rotary/boxer pulse + cranking + shift shock + redline bounce + turbo blow-off + high-speed buffet)
  const speedOverCabin = Math.max(0, s.speedKmh - 108);
  const surfaceRoughness =
    settings.roadSurface === 'SNOW' ? 1.38 : settings.roadSurface === 'WET' ? 1.15 : 1.0;
  const highSpeedCabinVib =
    speedOverCabin > 0
      ? Math.min(0.68, Math.pow(speedOverCabin / 155, 1.32) * 0.58 * surfaceRoughness)
      : 0;
  let vib = 0;
  if (s.isCranking) {
    vib = (isDiesel ? 0.62 : 0.45) + Math.abs(Math.sin(s.crankPhase * 2)) * 0.35;
  } else if (s.isRunning) {
    const coldRoughness = Math.max(0, (25 - s.coolantTempC) / 45) * (isDiesel ? 0.36 : 0.22);
    const tcLoadRumble = s.actualGear !== 0 && s.brake > 0.2 && s.speedKmh < 2 ? 0.14 + s.throttle * 0.35 : 0;
    const highRpmThresh = isDiesel ? specs.redlineRpm * 0.72 : specs.redlineRpm * 0.75;
    const highRpmVib = Math.max(0, (s.rpm - highRpmThresh) / 3000) * 0.48;
    const activeBounceCap =
      specs.id === '13B-ROTARY' && s.brandModeActive ? 5500 : specs.redlineRpm - 90;
    const atRedlineLimiter = s.rpm >= activeBounceCap;
    const limiterVib = atRedlineLimiter
      ? 0.26 + Math.abs(Math.sin(performance.now() * 0.095)) * 0.24
      : 0;
    const bovSurgeVib = specs.hasTurbo ? s.turboFlutterAmount * 0.26 : 0;
    const knockVib = s.engineHealth === 'MONEY_SHIFTED' ? 0.38 : 0;
    const baseIdleVib = isDiesel ? 0.09 : specs.isBoxer || specs.isV8 ? 0.05 : 0.03;
    vib = Math.min(
      1.25,
      baseIdleVib +
        coldRoughness +
        tcLoadRumble +
        highRpmVib +
        limiterVib +
        bovSurgeVib +
        highSpeedCabinVib +
        knockVib +
        Math.abs(s.shiftShock) * 0.7
    );
  } else {
    vib = Math.min(1, highSpeedCabinVib + Math.abs(s.shiftShock) * 0.4);
  }
  s.vibrationIntensity = vib;

  // Seatbelt & Door/Lights/Key Toyota Cluster Warning Buzzer State Machine
  const isPowered = s.ignition === 'ON' || s.ignition === 'START';
  if (!isPowered || s.seatbeltFastened) {
    s.seatbeltAlarmActive = false;
    s.seatbeltBlinkOn = true;
    s.seatbeltBuzzerOn = false;
    s.seatbeltChimeElapsed = 0;
  } else {
    const nowMs = performance.now();

    if (s.speedKmh > 30) {
      if (s.seatbeltChimeElapsed < 50) {
        s.seatbeltAlarmActive = true;
        s.seatbeltChimeElapsed += clampedDt;
      } else {
        s.seatbeltAlarmActive = false;
      }
    } else {
      s.seatbeltAlarmActive = false;
      s.seatbeltChimeElapsed = 0;
    }

    const isStage2 = s.seatbeltAlarmActive && s.seatbeltChimeElapsed >= 10;

    // Fast Toyota cluster seatbelt warning icon blink (230ms ON / 230ms OFF)
    s.seatbeltBlinkOn = Math.floor(nowMs / 230) % 2 === 0;

    const chimeElapsedMs = s.seatbeltChimeElapsed * 1000;
    const sbDurMs = Math.max(80, Math.round(settings.buzzers.seatbelt.durationSec * 1000));
    const sbDelayMs = Math.max(60, Math.round(settings.buzzers.seatbelt.delaySec * 1000));
    if (!s.seatbeltAlarmActive) {
      s.seatbeltBuzzerOn = false;
    } else if (isStage2) {
      const s2DurMs = Math.max(110, Math.round(sbDurMs * 0.325));
      const s2DelayMs = Math.max(90, Math.round(sbDelayMs * 0.72));
      s.seatbeltBuzzerOn = ((chimeElapsedMs - 10000) % (s2DurMs + s2DelayMs)) < s2DurMs;
    } else {
      s.seatbeltBuzzerOn = (chimeElapsedMs % (sbDurMs + sbDelayMs)) < sbDurMs;
    }
  }

  // Priority buzzer arbitrator:
  // 1. Lights Left On (ACC/OFF + PARK/LOW + Door Open): continuous infinite steady tone until closed/turned off
  // 2. Key Left In Ignition (ACC/OFF + keyInIgnition + Door Open): double-beep pairs
  // 3. Money Shift / Over-Rev (ON/START + RPM > fuelCut+150 or valvetrain damage): solid continuous alarm tone
  // 4. Reverse Gear (ON/START + Shifter in R): JDM continuous beep / delay
  // 5. Seatbelt Reminder (> 30 km/h when ON & unbuckled)
  const lightsLeftOn =
    (s.ignition === 'OFF' || s.ignition === 'ACC') &&
    (s.headlightMode === 'PARK' || s.headlightMode === 'LOW') &&
    s.doorOpen;
  const keyLeftInDoorOpen =
    (s.ignition === 'OFF' || s.ignition === 'ACC') &&
    s.keyInIgnition &&
    s.doorOpen;
  const moneyShiftActive =
    isPowered &&
    settings.buzzers.moneyShift.enabled &&
    (s.rpm > specs.fuelCutRpm + 150 ||
      s.engineHealth === 'MONEY_SHIFTED' ||
      s.engineHealth === 'SEIZED');
  const reverseActive = isPowered && s.gearSelector === 'R';

  if (lightsLeftOn) {
    s.buzzerMode = 'LIGHTS_ON';
    s.buzzerOn = true;
    s.warningBuzzerElapsed = 0;
  } else if (keyLeftInDoorOpen) {
    s.buzzerMode = 'KEY_REMINDER';
    s.warningBuzzerElapsed =
      prev.buzzerMode === 'KEY_REMINDER' ? prev.warningBuzzerElapsed + clampedDt : 0;
    const krDurMs = Math.max(40, Math.round(settings.buzzers.keyReminder.durationSec * 1000));
    const krGapMs = Math.max(30, Math.round(settings.buzzers.keyReminder.pairGapSec * 1000));
    const krDelayMs = Math.max(80, Math.round(settings.buzzers.keyReminder.delaySec * 1000));
    const krTotalMs = krDurMs * 2 + krGapMs + krDelayMs;
    const cycleMs = (s.warningBuzzerElapsed * 1000) % krTotalMs;
    s.buzzerOn =
      cycleMs < krDurMs || (cycleMs >= krDurMs + krGapMs && cycleMs < krDurMs * 2 + krGapMs);
  } else if (moneyShiftActive) {
    s.buzzerMode = 'MONEY_SHIFT';
    s.buzzerOn = true;
    s.warningBuzzerElapsed = 0;
  } else if (reverseActive) {
    s.buzzerMode = 'REVERSE';
    s.warningBuzzerElapsed =
      prev.buzzerMode === 'REVERSE' ? prev.warningBuzzerElapsed + clampedDt : 0;
    const revDurMs = Math.max(50, Math.round(settings.buzzers.reverse.durationSec * 1000));
    const revDelayMs = Math.max(50, Math.round(settings.buzzers.reverse.delaySec * 1000));
    const cycleMs = (s.warningBuzzerElapsed * 1000) % (revDurMs + revDelayMs);
    s.buzzerOn = cycleMs < revDurMs;
  } else if (s.seatbeltBuzzerOn) {
    s.buzzerMode = 'SEATBELT';
    s.buzzerOn = true;
    s.warningBuzzerElapsed = 0;
  } else {
    s.buzzerMode = 'NONE';
    s.buzzerOn = false;
    s.warningBuzzerElapsed = 0;
  }

  // Turn signal & Hazard flasher relay (~410ms ON / ~410ms OFF, ~73 flashes/min)
  const flasherActive = s.hazardOn || (isPowered && s.turnSignal !== 'OFF');
  s.flasherPhaseOn = flasherActive ? Math.floor(performance.now() / 410) % 2 === 0 : false;

  // 0-100 km/h Performance Acceleration Timer
  if (s.zeroToHundredMode === 'ARMED') {
    if (s.speedKmh < 0.6) {
      s.zeroToHundredReady = true;
    }
    if (s.zeroToHundredReady && s.actualGear > 0 && s.speedKmh >= 0.6) {
      s.zeroToHundredMode = 'RUNNING';
      s.zeroToHundredTime = clampedDt;
      s.lastEventMessage = '0–100 km/h timer running...';
    }
  } else if (s.zeroToHundredMode === 'RUNNING') {
    if (s.speedKmh >= 100.0) {
      const deltaSpeed = Math.max(0.001, s.speedKmh - prev.speedKmh);
      const frac = Math.max(0, Math.min(1, (100.0 - prev.speedKmh) / deltaSpeed));
      s.zeroToHundredTime += clampedDt * frac;
      s.zeroToHundredMode = 'FINISHED';
      s.zeroToHundredBest =
        s.zeroToHundredBest === null
          ? s.zeroToHundredTime
          : Math.min(s.zeroToHundredBest, s.zeroToHundredTime);
      s.lastEventMessage = `0–100 km/h in ${s.zeroToHundredTime.toFixed(2)}s`;
    } else {
      s.zeroToHundredTime += clampedDt;
    }
  }

  // Honda Type R EK9 / S2000 AP1 Shift Alert Beep at Peak VTEC Power RPM
  if (specs.isVtec && s.brandModeActive && s.isRunning) {
    const shiftThresh = specs.id === 'F20C-VTEC' ? 8350 : 8100;
    if (s.rpm >= shiftThresh && prev.rpm < shiftThresh) {
      shiftAlertBeep = true;
    }
  }

  return { next: s, shiftOccurred, glowRelayEvent, deadBatteryClick, shiftAlertBeep, acCompressorEvent };
}
