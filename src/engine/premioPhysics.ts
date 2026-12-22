import {
  DEFAULT_MECHANICAL_CONDITION,
  EngineVariant,
  GarageMods,
  GearSelector,
  MechanicalConditionSettings,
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
import {
  computeTunedTorqueNm,
  getTruckCargoSpec,
  getTunedEngineSpec,
  TunedEngineSpec,
} from './garageMods';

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
  transmissionOverride: TransmissionOverride = 'STOCK',
  mods?: GarageMods
): TunedEngineSpec {
  return getTunedEngineSpec(variant, transmissionOverride, mods);
}

/**
 * Exact full-load flywheel torque curves (including intake, exhaust, cams, ECU & boost).
 * Mechanical HP = (Torque_Nm * RPM) / 7127.36
 */
function getWotTorqueNm(
  rpm: number,
  tunedSpec: TunedEngineSpec,
  turboBoostPsi = 0,
  mods?: GarageMods
): number {
  return computeTunedTorqueNm(rpm, tunedSpec, turboBoostPsi, mods);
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
    if (tempC >= 25) return 0.85;
    if (tempC >= 10) return 1.45 + ((25 - tempC) / 15) * 1.1;
    return 3.6;
  }
  if (spec.isRotary) {
    if (tempC >= 30) return 1.05;
    if (tempC >= 15) return 1.05 + ((30 - tempC) / 15) * 0.42;
    if (tempC >= 0) return 1.47 + ((15 - tempC) / 15) * 1.35;
    if (tempC >= -20) return 2.82 + (-tempC / 20) * 2.8;
    return 5.62 + (Math.min(30, -tempC - 20) / 30) * 3.4;
  }
  if (tempC >= 30) return 0.78;
  if (tempC >= 15) return 0.78 + ((30 - tempC) / 15) * 0.37;
  if (tempC >= 0) return 1.15 + ((15 - tempC) / 15) * 1.25;
  if (tempC >= -20) return 2.4 + (-tempC / 20) * 2.7;
  return 5.1 + (Math.min(30, -tempC - 20) / 30) * 3.4;
}

export function performKickStarterStroke(
  prev: SimulatorState,
  settings: SimulatorSettings,
  strength = 1.0
): { next: SimulatorState; caught: boolean } {
  const specs = getTunedEngineSpec(settings.engineVariant, settings.transmissionOverride, settings.mods);
  const s: SimulatorState = { ...prev };
  if (!specs.hasKickStarter || s.isRunning || s.engineHealth === 'SEIZED') {
    return { next: s, caught: false };
  }
  if (!s.keyInIgnition || (s.ignition !== 'ON' && s.ignition !== 'START')) {
    s.lastEventMessage = 'Turn ignition key ON before kicking';
    return { next: s, caught: false };
  }
  if (s.fuelLevel <= 0.005) {
    s.lastEventMessage = 'Out of fuel';
    return { next: s, caught: false };
  }
  const canKickGear =
    s.gearSelector === 'N' ||
    (settings.manualControlMode === 'CLUTCH' && s.clutch >= 0.55);
  if (!canKickGear) {
    s.lastEventMessage = 'Shift to Neutral before kick-starting';
    return { next: s, caught: false };
  }

  const svc = settings.service ?? DEFAULT_MECHANICAL_CONDITION;
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  const ignHealth = clamp01(svc.ignitionHealth);
  const fuelSys = clamp01(svc.fuelSystemHealth);
  const tempC = s.coolantTempC;
  const choke = s.chokeLevel ?? 0;

  const neededChoke = tempC <= 2 ? 1.0 : tempC <= 18 ? 0.5 : 0;
  let chokeEfficiency = 1.0;
  if (neededChoke > 0) {
    if (choke < 0.25) {
      chokeEfficiency = tempC < 4 ? 0.34 : 0.48;
    } else if (choke >= neededChoke) {
      chokeEfficiency = 1.08;
    } else {
      chokeEfficiency = 0.78;
    }
  } else if (tempC > 26 && choke > 0.75) {
    chokeEfficiency = 0.45;
  }

  const tempKickGain = tempC >= 24 ? 0.54 : tempC >= 10 ? 0.41 : tempC >= 0 ? 0.34 : 0.26;
  const throttleAssist = s.throttle > 0.1 && s.throttle < 0.55 ? 1.12 : 1.0;
  const kickGain =
    tempKickGain *
    chokeEfficiency *
    throttleAssist *
    (0.55 + Math.max(0.2, Math.min(1, strength)) * 0.55) *
    (0.55 + ignHealth * 0.25 + fuelSys * 0.20);

  const nextAttempts = (prev.kickAttempts || 0) + 1;
  let nextProg = (prev.crankProgress || 0) + kickGain;
  // Realistic kickstart rule: cold carburetors require at least 2-3 solid kicks
  const minKicksRequired = tempC < 2 ? 3 : tempC < 22 ? 2 : 1;
  if (nextAttempts < minKicksRequired && nextProg >= 0.96) {
    nextProg = 0.88;
  }

  s.kickAttempts = nextAttempts;
  s.kickCrankPulse = 0.44;
  s.kickLeverPos = 0;

  if (nextProg >= 1.0) {
    const catchQual = Math.max(0.18, Math.min(1.0, chokeEfficiency * (0.7 + ignHealth * 0.3)));
    s.isRunning = true;
    s.isCranking = false;
    s.crankProgress = 0;
    s.kickAttempts = 0;
    s.startupCatchQuality = catchQual;
    s.rpm = Math.max(460, Math.round(specs.warmIdleRpm * (0.68 + catchQual * 0.22)));
    // NO raised cold idle on kick/carb bikes: peak stays at warmIdleRpm!
    s.startupFlarePeakRpm = specs.warmIdleRpm;
    s.startupFlareTimer = 0.55;
    s.startupRoughTimer = tempC < 20 ? 1.9 + (1 - catchQual) * 1.4 : 0.45;
    s.coldStallTimer = tempC < 22 ? 7.5 + Math.max(0, 22 - tempC) * 0.42 : 0;
    s.coldIdleBlend = 0;
    s.vibrationIntensity = Math.min(1, 0.35 + (tempC < 15 ? 0.32 : 0.1));
    s.lastEventMessage =
      tempC < 16 && choke < 0.3
        ? 'Caught cold — pull Choke to prevent stall!'
        : `Started on kick #${nextAttempts}`;
    return { next: s, caught: true };
  }

  s.crankProgress = Math.max(0, Math.min(0.95, nextProg));
  s.rpm = Math.max(s.rpm, 285);
  if (neededChoke > 0 && choke < 0.25) {
    s.lastEventMessage = `Kick #${nextAttempts} · Pull Choke ON (${Math.round(tempC)}°C)`;
  } else if (tempC > 26 && choke > 0.75) {
    s.lastEventMessage = `Kick #${nextAttempts} · Turn Choke OFF (warm)`;
  } else {
    s.lastEventMessage = `Kick #${nextAttempts} · ${Math.round(s.crankProgress * 100)}%`;
  }
  return { next: s, caught: false };
}

export function createInitialSimulatorState(
  ambientTempC = 22,
  engineVariant?: EngineVariant
): SimulatorState {
  const isLfa = engineVariant === '1LR-V10';
  const isFerrari = engineVariant === 'F140-V12';
  const initSpec = engineVariant ? ENGINE_CATALOG[engineVariant] : undefined;
  const isInitBike = initSpec?.vehicleKind === 'BIKE';
  const initFuelAvgKmL = isLfa ? 5.4 : isFerrari ? 5.5 : 12.8;
  const initFuelAvgLitres = 0.15;
  const initFuelAvgDistKm = initFuelAvgKmL * initFuelAvgLitres;

  const initTx = initSpec?.transmissionType ?? '4AT';
  const initIsManual =
    initTx === '4MT' || initTx === '5MT' || initTx === '6MT' || initTx === '16MT';

  return {
    ignition: 'OFF',
    keyInIgnition: false,
    transmissionType: initTx,
    gearSelector: isInitBike || initIsManual ? 'N' : 'P',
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
    fuelAvgKmL: initFuelAvgKmL,
    fuelAvgDistKm: initFuelAvgDistKm,
    fuelAvgLitres: initFuelAvgLitres,
    instantFuelKmL: 0,
    fuelFlowLPerHr: 0,
    odometerKm: 92111, // Exact reference odometer 92111
    tripAKm: 142.8,
    tripBKm: 18.4,
    tripATimeSec: 4620,
    tripBTimeSec: 615,
    tripAFuelL: Math.round((142.8 / initFuelAvgKmL) * 100) / 100,
    tripBFuelL: Math.round((18.4 / initFuelAvgKmL) * 100) / 100,
    serviceDueKm: 3840,
    odoMode: 'ODO',
    isRunning: false,
    isCranking: false,
    crankProgress: 0,
    crankPhase: 0,
    requiredCrankTime: getRequiredCrankTime(ambientTempC, engineVariant),
    startupFlareTimer: 0,
    startupFlarePeakRpm: 0,
    startupCatchQuality: 1,
    startupRoughTimer: 0,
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
    shiftTargetRpm: 0,
    drivelineOscRpm: 0,
    drivelineOscVel: 0,
    manualLugLevel: 0,
    engineHealth: 'HEALTHY',
    moneyShiftPeakRpm: 0,
    overRevDuration: 0,
    shiftInhibitFlash: false,
    brakeToShiftFlash: false,
    transTempC: ambientTempC,
    transOverheated: false,
    oilPressureLow: false,
    engineBoilActive: false,
    engineSteamIntensity: 0,
    thermalPowerDerate: 1,
    heatSeized: false,
    overheatDurationSec: 0,
    idleInstability: 0,
    misfireActive: false,
    misfireIntensity: 0,
    combustionRichness: 0,
    oilSmokeIntensity: 0,
    transSlipAmount: 0,
    gearGrindTriggered: false,
    doorOpen: false,
    headlightMode: 'OFF',
    highBeam: false,
    fogLights: false,
    seatbeltFastened: isInitBike ? true : false,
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
    parkingBrake: isInitBike ? false : true,
    bulbCheckTimer: 0,
    optitronBrightness: 0,
    zeroToHundredMode: 'IDLE',
    zeroToHundredReady: false,
    zeroToHundredTime: 0,
    zeroToHundredBest: null,
    drivenWheelSpeedKmh: 0,
    wheelSlipRatio: 0,
    launchShockNm: 0,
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
    windowPosition: isInitBike ? 1.0 : 0.22,
    windshieldFogLevel: isInitBike ? 0 : ambientTempC <= 8 ? 0.42 : 0,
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
    driverNeedMsg: isInitBike
      ? `Open air (${Math.round(ambientTempC)}°C)`
      : ambientTempC >= 27
      ? `Cabin warm (${Math.round(ambientTempC)}°C) — Turn on A/C`
      : ambientTempC <= 13
      ? `Cabin cold (${Math.round(ambientTempC)}°C) — Set Heater`
      : `Cabin comfortable (${Math.round(ambientTempC)}°C)`,
    headingDeg: 18,
    kickLeverPos: 0,
    kickCrankPulse: 0,
    kickAttempts: 0,
    chokeLevel: 0,
    coldStallTimer: 0,
    retarderStage: 0,
    truckDriveMode: 'STANDARD',
    airPressurePsi: 116,
    airCompressorActive: false,
    lowAirWarning: false,
    springBrakeApplied: false,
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
  snowMode = false,
  rawPedal = throttle
): { targetGear: number; isMoneyShift: boolean } {
  if (selector === 'P' || selector === 'N') return { targetGear: 0, isMoneyShift: false };
  if (selector === 'R') return { targetGear: -1, isMoneyShift: false };

  const maxGear = getMaxAllowedGear(selector);
  const wheelRpm = (speedKmh * 1000) / (60 * TIRE_CIRCUMFERENCE_PREMIO);
  const gearRpm = (g: number) => wheelRpm * (GEAR_RATIOS[g] || 0) * finalDrive;

  // Use raw pedal immediately on kickdown stomp (>=72%) AND immediately on pedal lift-off (rawPedal < throttle)
  // so the TCU doesn't get trapped by intake/DBW throttle decay into shifting sequentially 2 -> 3 -> 4.
  const kickPedal = rawPedal >= 0.72 ? Math.max(throttle, rawPedal) : throttle;
  const upshiftPedal = rawPedal < throttle ? rawPedal : throttle;
  const tps = Math.min(1, throttle / 0.92);
  const tpsKick = Math.min(1, kickPedal / 0.92);
  const tpsUp = Math.min(1, upshiftPedal / 0.92);
  const tpsShiftKick = Math.pow(tpsKick, 1.45);
  const tpsShiftUp = Math.pow(tpsUp, 1.45);
  const snowOffset = snowMode ? -220 : 0;

  // RPM-referenced Toyota Super ECT 4AT shift schedule:
  // Closed-throttle lift / light cruise shifts early & can skip straight 2 -> 4;
  // full WOT holds near peak power (~5,950 RPM 1->2, ~5,850 RPM 2->3, ~5,750 RPM 3->4)
  const upRpmFor = (g: number, tpsCurve: number) => {
    if (g === 1) return 1950 + tpsCurve * 4000;
    if (g === 2) return Math.max(1450, 1780 + snowOffset + tpsCurve * 4070);
    return Math.max(1400, 1660 + snowOffset + tpsCurve * 4090);
  };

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

  // Multi-gear skip-upshift (e.g. rolling 2nd gear after WOT kickdown -> let off gas -> skips 3rd straight to 4th!)
  const upshiftLandFloor = (g: number) => (g === 4 ? 1100 : g === 3 ? 1180 : 1220);
  if (desired < maxGear && gearRpm(desired) > upRpmFor(desired, tpsShiftUp)) {
    while (desired < maxGear && gearRpm(desired) > upRpmFor(desired, tpsShiftUp)) {
      const nextUp = desired + 1;
      if (gearRpm(nextUp) < upshiftLandFloor(nextUp)) break;
      desired = nextUp;
    }
  } else if (desired > minForwardGear) {
    if (tpsKick >= 0.78) {
      // Direct multi-gear WOT / heavy kickdown: sweep straight to the lowest safe gear (e.g. 4 -> 2 at 80 km/h)
      let bestKickGear = desired;
      for (let g = desired - 1; g >= minForwardGear; g--) {
        const candRpm = gearRpm(g);
        const margin = g === 1 ? 480 : g === 2 ? 420 : 350;
        const maxSafeRpm = Math.min(upRpmFor(g, tpsShiftKick) - margin, 5850);
        if (candRpm < maxSafeRpm) {
          bestKickGear = g;
        }
      }
      desired = bestKickGear;
    } else {
      // Moderate passing kickdown (only above ~61% throttle; lighter throttle unlocks TC instead of downshifting)
      // or genuine low-speed coast deceleration downshifts
      const isPedalRampingFast = rawPedal - throttle > 0.06;
      const tpsShift = Math.pow(tps, 1.45);
      while (desired > minForwardGear) {
        const nextDown = desired - 1;
        const curLoopRpm = gearRpm(desired);
        const candRpm = gearRpm(nextDown);
        const coastFloor = desired === 4 ? 960 : desired === 3 ? 950 : 900;
        const isLowCoast = curLoopRpm < coastFloor && candRpm < 5800;
        const passCeiling = Math.min(upRpmFor(nextDown, tpsShift) - 460, 2900 + tpsShift * 2100);
        const isModeratePass = !isPedalRampingFast && tps >= 0.66 && candRpm < passCeiling;
        if (isLowCoast || isModeratePass) {
          desired = nextDown;
        } else {
          break;
        }
      }
    }
  }

  return { targetGear: Math.min(desired, maxGear), isMoneyShift: false };
}

function computeTarget6SpeedAutoGear(
  selector: GearSelector,
  currentGear: number,
  speedKmh: number,
  throttle: number,
  spec: EngineSpec,
  brandModeActive = false,
  rawPedal = throttle
): number {
  if (selector === 'P' || selector === 'N') return 0;
  if (selector === 'R') return -1;

  const wheelRpm = (speedKmh * 1000) / (60 * spec.tireCircumferenceM);
  const ratios = spec.gearRatios || GEAR_RATIOS_DSG_DQ250;
  const gearRpm = (g: number) => wheelRpm * (ratios[g] || 0) * spec.finalDrive;
  const isSport =
    selector === 'S' ||
    (brandModeActive &&
      (spec.id === 'M156-V8' ||
        spec.id === 'VR38-V6TT' ||
        spec.id === '1LR-V10' ||
        spec.id === 'F140-V12'));
  const isTow = brandModeActive && spec.id === 'POWERSTROKE-V8';
  const isWinter2ndStart = brandModeActive && spec.id === '2.0-TDI' && selector === 'D';
  const kickPedal = rawPedal >= 0.72 ? Math.max(throttle, rawPedal) : throttle;
  const upshiftPedal = rawPedal < throttle ? rawPedal : throttle;
  const tps = Math.min(1, throttle / 0.92);
  const tpsKick = Math.min(1, kickPedal / 0.92);
  const tpsUp = Math.min(1, upshiftPedal / 0.92);

  let minUp: number;
  let spanUp: number;
  let downRpmFloor: number;
  let kickdownCap: number;

  if (spec.id === '2.0-TDI') {
    minUp = isSport ? 2350 : isWinter2ndStart ? 1420 : 1540;
    spanUp = isSport ? 2150 : 2630;
    downRpmFloor = isSport ? 1450 : 960;
    kickdownCap = isSport ? 3950 : 3550;
  } else if (spec.isDiesel && spec.redlineRpm <= 2600) {
    // Heavy commercial semi-trucks (Actros, Volvo FH16, Scania V8, MAN TGX, Cummins ISX)
    minUp = isSport || isTow ? 1320 : 1080;
    spanUp = isSport || isTow ? 720 : 760;
    downRpmFloor = isSport || isTow ? 920 : 760;
    kickdownCap = Math.max(1600, spec.redlineRpm - 180);
  } else if (spec.isDiesel) {
    // Big 6.7L Power Stroke V8 Diesel: Tow/Haul holds gears higher under load
    minUp = isSport || isTow ? 2050 : 1460;
    spanUp = isSport || isTow ? 1550 : 1980;
    downRpmFloor = isTow ? 1320 : isSport ? 1220 : 920;
    kickdownCap = isSport || isTow ? 3250 : 2950;
  } else if (spec.id === '1LR-V10' || spec.id === 'F140-V12') {
    // High-revving NA V10/V12 supercars: smooth in D, screams to redline in SPORT/RACE or WOT
    const red = spec.redlineRpm;
    minUp = isSport ? 3600 : 2100;
    spanUp = (isSport ? red - 100 : red - 220) - minUp;
    downRpmFloor = isSport ? 2800 : 1350;
    kickdownCap = red - 600;
  } else {
    // Petrol 6-DCT (GT-R VR38) & 6AT (AMG M156 V8): high-revving shift schedule
    const red = spec.redlineRpm;
    minUp = isSport ? 2650 : 1720;
    spanUp = (isSport ? red - 200 : red - 450) - minUp;
    downRpmFloor = isSport ? 1580 : 1040;
    kickdownCap = red - 950;
  }

  const baseUpRpm = minUp + Math.pow(tpsUp, 1.35) * spanUp;
  const baseKickUpRpm = minUp + Math.pow(tpsKick, 1.35) * spanUp;
  const minForwardGear = isWinter2ndStart ? 2 : 1;
  let desired = currentGear <= 0 ? minForwardGear : Math.max(minForwardGear, Math.min(6, currentGear));
  const gearUpRpmFor = (g: number) =>
    isSport ? baseUpRpm : baseUpRpm - (g >= 4 ? (spec.isDiesel ? 150 : 260) : 0);
  const gearKickUpRpmFor = (g: number) =>
    isSport ? baseKickUpRpm : baseKickUpRpm - (g >= 4 ? (spec.isDiesel ? 150 : 260) : 0);
  const upshiftLandFloor6 = spec.isDiesel
    ? spec.redlineRpm <= 2600
      ? isSport || isTow
        ? 980
        : 860
      : isSport || isTow
      ? 1420
      : 1080
    : isSport
    ? 1750
    : 1140;

  if (desired < 6 && gearRpm(desired) > gearUpRpmFor(desired)) {
    // Direct multi-gear skip-upshift (e.g. rolling 2nd/3rd -> let off gas -> skips straight to 5th/6th)
    while (desired < 6 && gearRpm(desired) > gearUpRpmFor(desired)) {
      const nextUp = desired + 1;
      if (gearRpm(nextUp) < upshiftLandFloor6) break;
      desired = nextUp;
    }
  } else if (desired > minForwardGear) {
    if (tpsKick >= (isSport ? 0.74 : 0.78)) {
      // Direct multi-gear WOT / heavy kickdown across all 6 gears (e.g. 6th -> 2nd/3rd directly)
      let bestKickGear = desired;
      for (let g = desired - 1; g >= minForwardGear; g--) {
        const candRpm = gearRpm(g);
        const maxSafeKickRpm = Math.min(
          kickdownCap,
          gearKickUpRpmFor(g) - (g === 1 ? 450 : 380),
          spec.redlineRpm - 450
        );
        if (candRpm < maxSafeKickRpm) {
          bestKickGear = g;
        }
      }
      desired = bestKickGear;
    } else {
      const isPedalRampingFast = rawPedal - throttle > 0.06;
      const moderateThresh = isSport ? 0.56 : 0.66;
      while (desired > minForwardGear) {
        const nextDown = desired - 1;
        const candRpm = gearRpm(nextDown);
        const isLowCoast = gearRpm(desired) < downRpmFloor && candRpm < Math.min(kickdownCap, spec.redlineRpm - 350);
        const passCeiling = Math.min(kickdownCap * 0.80, gearKickUpRpmFor(nextDown) - 420);
        const isModeratePass = !isPedalRampingFast && tps >= moderateThresh && candRpm < passCeiling;
        if (isLowCoast || isModeratePass) {
          desired = nextDown;
        } else {
          break;
        }
      }
    }
  }
  return desired;
}

function computeTargetSemiMultiGear(
  selector: GearSelector,
  currentGear: number,
  speedKmh: number,
  throttle: number,
  spec: EngineSpec,
  maxForwardGear: number,
  driveMode: 'ECO' | 'STANDARD' | 'POWER',
  addedMassKg: number,
  retarderStage: number,
  rawPedal = throttle
): number {
  if (selector === 'P' || selector === 'N') return 0;
  if (selector === 'R') return -1;

  const wheelRpm = (speedKmh * 1000) / (60 * spec.tireCircumferenceM);
  const ratios = spec.gearRatios;
  const gearRpm = (g: number) => wheelRpm * (ratios[g] || 0) * spec.finalDrive;

  const tps = Math.min(1, Math.max(throttle, rawPedal >= 0.7 ? rawPedal : throttle) / 0.92);
  const isHeavyLoad = addedMassKg >= 15000;
  const isBobtail = addedMassKg < 4000;

  const minUp = driveMode === 'POWER' ? 1380 : driveMode === 'ECO' ? 1080 : 1180;
  const maxUp =
    driveMode === 'POWER'
      ? Math.min(spec.redlineRpm - 140, 2040)
      : driveMode === 'ECO'
      ? 1480
      : Math.min(spec.redlineRpm - 260, 1740);
  const upRpm = minUp + Math.pow(tps, 1.1) * (maxUp - minUp);

  const downFloor =
    retarderStage >= 2 && tps < 0.06
      ? 1350
      : driveMode === 'POWER'
      ? 1120
      : driveMode === 'ECO'
      ? 800
      : 920;

  // Smart starting gear: Bobtail / empty starts in higher crawler/3rd gear; 44t heavy haul starts in 1st!
  const startGear =
    maxForwardGear >= 16
      ? isBobtail && driveMode !== 'POWER'
        ? 5
        : isHeavyLoad
        ? 1
        : 3
      : isBobtail && driveMode !== 'POWER'
      ? 3
      : isHeavyLoad
      ? 1
      : 2;

  let desired =
    currentGear <= 0
      ? startGear
      : Math.max(1, Math.min(maxForwardGear, currentGear));

  const allowSkip = !isHeavyLoad && (isBobtail || (driveMode === 'ECO' && tps < 0.55));
  const stepCap = allowSkip ? 2 : 1;

  if (desired < maxForwardGear && gearRpm(desired) > upRpm) {
    let steps = 0;
    while (desired < maxForwardGear && gearRpm(desired) > upRpm && steps < stepCap) {
      const nextUp = desired + 1;
      const landFloor = driveMode === 'POWER' ? 1050 : 880;
      if (gearRpm(nextUp) < landFloor) break;
      desired = nextUp;
      steps++;
    }
  } else if (desired > 1) {
    if (tps < 0.06 && retarderStage >= 2 && speedKmh > 25 && gearRpm(desired) < 1520 && gearRpm(desired - 1) < spec.redlineRpm - 220) {
      desired = desired - 1;
    } else if (gearRpm(desired) < downFloor && gearRpm(desired - 1) < spec.redlineRpm - 250) {
      desired = desired - 1;
      if (allowSkip && desired > 2 && gearRpm(desired) < downFloor * 0.9 && gearRpm(desired - 1) < spec.redlineRpm - 320) {
        desired = desired - 1;
      }
    } else if (tps >= 0.85 && gearRpm(desired) < 1260 && gearRpm(desired - 1) < spec.redlineRpm - 260) {
      desired = desired - 1;
    }
  }

  return Math.max(1, Math.min(maxForwardGear, desired));
}

export type ServiceWearDeltas = Partial<
  Record<keyof Omit<MechanicalConditionSettings, 'gradualWearEnabled'>, number>
>;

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
  airBrakeEvent: 'SERVICE' | 'PARK_APPLY' | 'PARK_RELEASE' | 'GOV_SNEEZE' | null;
  misfirePopTriggered: boolean;
  exhaustPopTriggered: boolean;
  exhaustPopFlame: boolean;
  gearGrindOccurred: boolean;
  serviceWearDeltas?: ServiceWearDeltas;
} {
  const mods = settings.mods;
  const specs = getTunedEngineSpec(settings.engineVariant, settings.transmissionOverride, mods);
  const clampedDt = Math.min(0.05, Math.max(0.001, dt));
  let shiftOccurred: { from: number; to: number; moneyShift: boolean } | null = null;
  let glowRelayEvent: 'START' | 'READY' | 'NEED_REGLOW' | null = null;
  let deadBatteryClick = false;
  let shiftAlertBeep = false;
  let acCompressorEvent: 'ENGAGE' | 'DISENGAGE' | null = null;
  let airBrakeEvent: 'SERVICE' | 'PARK_APPLY' | 'PARK_RELEASE' | 'GOV_SNEEZE' | null = null;
  let misfirePopTriggered = false;
  let exhaustPopTriggered = false;
  let exhaustPopFlame = false;
  let gearGrindOccurred = false;

  const svc = settings.service ?? DEFAULT_MECHANICAL_CONDITION;
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  const oilCond = clamp01(svc.oilCondition);
  const oilLvl = clamp01(svc.oilLevel);
  const coolLvl = clamp01(svc.coolantLevel);
  const coolSys = clamp01(svc.coolingSystemHealth);
  const airHealth = clamp01(svc.airFilterHealth);
  const ignHealth = clamp01(svc.ignitionHealth);
  const iacvHealth = clamp01(svc.idleValveHealth);
  const fuelSys = clamp01(svc.fuelSystemHealth);
  const tfCond = clamp01(svc.transFluidCondition);
  const tfLvl = clamp01(svc.transFluidLevel);
  const clutchHealth = clamp01(svc.transClutchHealth);
  const synchroHealth = clamp01(svc.transSynchroHealth);

  const ignFault = 1 - ignHealth;
  const airFault = 1 - airHealth;
  const iacvFault = 1 - iacvHealth;
  const fuelFault = 1 - fuelSys;
  const coolingCapacity = Math.max(0.06, coolLvl * 0.62 + coolSys * 0.38);
  const transFluidQuality = tfCond * 0.56 + tfLvl * 0.44;
  const rawTransSlipBase = Math.max(
    0,
    ((1 - clutchHealth) * 0.68 +
      (1 - transFluidQuality) * 0.52 +
      (prev.transOverheated ? 0.25 : 0) -
      0.07) /
      Math.max(1, specs.tuning.clutchGripMult || 1)
  );

  const s: SimulatorState = { ...prev };
  s.gearGrindTriggered = false;
  s.jumpStartTimer = Math.max(0, (prev.jumpStartTimer || 0) - clampedDt);
  const isCvt = specs.transmissionType === 'CVT';
  const is4Mt = specs.transmissionType === '4MT';
  const is5Mt = specs.transmissionType === '5MT';
  const is6Mt = specs.transmissionType === '6MT';
  const is12At = specs.transmissionType === '12AT';
  const is16At = specs.transmissionType === '16AT';
  const is16Mt = specs.transmissionType === '16MT';
  const isSemiMultiAt = is12At || is16At;
  const isBike = specs.vehicleKind === 'BIKE';
  const isManual = is4Mt || is5Mt || is6Mt || is16Mt;
  const isClutchManual = isManual && settings.manualControlMode === 'CLUTCH';
  const isManualClutchActive = isClutchManual;
  const isPaddlesMode = settings.manualControlMode === 'PADDLES';
  const isDsg = specs.transmissionType === 'DSG6';
  const isAt6 = specs.transmissionType === '6AT';
  const is6SpeedAuto = isDsg || isAt6;
  const isDiesel = specs.isDiesel;
  const hasGlowPlugs = specs.hasGlowPlugs;
  const isTwinTurbo = specs.isTwinTurbo;
  const hasTurbo = specs.hasTurbo;
  const maxForwardGear = is4Mt
    ? 4
    : is5Mt
    ? 5
    : is6Mt || is6SpeedAuto
    ? 6
    : is12At
    ? 12
    : is16At || is16Mt
    ? 16
    : 4;
  const activeRatios = specs.gearRatios;
  s.transmissionType = specs.transmissionType;
  if (!specs.hasRetarder) s.retarderStage = 0;
  if (!specs.hasCarbChoke) s.chokeLevel = 0;
  const targetClutch = isClutchManual
    ? Math.max(0, Math.min(1, inputs.clutch ?? 0))
    : 0;
  if (isManualClutchActive) {
    if (targetClutch >= prev.clutch) {
      const depressRate = 24.0;
      s.clutch = Math.min(targetClutch, prev.clutch + depressRate * clampedDt);
    } else {
      const inBiteBand = prev.clutch > 0.10 && prev.clutch < 0.78;
      const releaseRate = inBiteBand ? 1.55 : 4.2;
      s.clutch = Math.max(targetClutch, prev.clutch - releaseRate * clampedDt);
    }
  } else {
    s.clutch = 0;
  }
  // Clear manual paddle gear lock if not in D/S/M auto or if paddles disabled (12AT/16AT M-mode locks manualLockGear directly)
  if (isManual || isCvt || (!isPaddlesMode && !isSemiMultiAt) || (s.gearSelector !== 'D' && s.gearSelector !== 'S' && s.gearSelector !== 'M')) {
    if (!isSemiMultiAt || s.gearSelector !== 'M') {
      s.manualLockGear = null;
    }
  } else if (s.manualLockGear !== null && s.speedKmh < 5 && s.manualLockGear > 1 && s.throttle < 0.15) {
    // Auto-downshift to 1st at a stop so M-mode doesn't lug from 0 km/h
    s.manualLockGear = 1;
  }
  const clutchBiteFrac = isManualClutchActive
    ? Math.max(0, Math.min(1, (0.82 - s.clutch) / 0.64))
    : 1;
  const clutchCoupling = isManualClutchActive
    ? clutchBiteFrac * clutchBiteFrac * (3 - 2 * clutchBiteFrac)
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

  // Normalize gearSelector safely when swapping between transmissions
  if (is16Mt) {
    if (s.gearSelector === 'P' || s.gearSelector === 'S' || s.gearSelector === 'B' || s.gearSelector === 'L') {
      s.gearSelector = s.speedKmh < 2 ? 'N' : 'D';
      s.actualGear = s.gearSelector === 'N' ? 0 : Math.max(1, Math.min(16, prev.actualGear || 4));
    }
  } else if (isManual) {
    if (isBike && s.gearSelector === 'R') {
      s.gearSelector = 'N';
      s.actualGear = 0;
    } else if (s.gearSelector === 'P' || s.gearSelector === 'D' || s.gearSelector === 'S' || s.gearSelector === 'B' || s.gearSelector === 'L' || s.gearSelector === 'M') {
      s.gearSelector = s.speedKmh < 2 ? 'N' : '3';
      s.actualGear = s.gearSelector === 'N' ? 0 : 3;
    } else if (is4Mt && (s.gearSelector === '5' || s.gearSelector === '6')) {
      s.gearSelector = '4';
      s.actualGear = 4;
    } else if (is5Mt && s.gearSelector === '6') {
      s.gearSelector = '5';
      s.actualGear = 5;
    }
  } else if (isSemiMultiAt) {
    if (s.gearSelector === 'S' || s.gearSelector === 'B' || s.gearSelector === 'L' || s.gearSelector === '1' || s.gearSelector === '2' || s.gearSelector === '3' || s.gearSelector === '4' || s.gearSelector === '5' || s.gearSelector === '6') {
      s.gearSelector = s.speedKmh < 2 ? 'P' : 'D';
      s.actualGear = s.gearSelector === 'P' ? 0 : Math.min(maxForwardGear, Math.max(1, prev.actualGear || 4));
    }
  } else if (is6SpeedAuto) {
    if (s.gearSelector === 'M' || s.gearSelector === 'B' || s.gearSelector === 'L' || s.gearSelector === '1' || s.gearSelector === '2' || s.gearSelector === '3' || s.gearSelector === '4' || s.gearSelector === '5' || s.gearSelector === '6') {
      s.gearSelector = s.speedKmh < 2 ? 'P' : 'D';
      s.actualGear = s.gearSelector === 'P' ? 0 : Math.min(6, Math.max(1, prev.actualGear || 3));
    }
  } else if (isCvt) {
    if (s.gearSelector === 'M' || s.gearSelector === '3' || s.gearSelector === '2' || s.gearSelector === 'L' || s.gearSelector === '1' || s.gearSelector === '4' || s.gearSelector === '5' || s.gearSelector === '6') {
      s.gearSelector =
        s.gearSelector === '3'
          ? 'S'
          : s.gearSelector === '4' || s.gearSelector === '5' || s.gearSelector === '6'
          ? 'D'
          : 'B';
    }
  } else {
    if (s.gearSelector === 'M' || s.gearSelector === 'S' || s.gearSelector === 'B' || s.gearSelector === '1' || s.gearSelector === '4' || s.gearSelector === '5' || s.gearSelector === '6') {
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

  // Realistic drive-by-wire / cable throttle body response (~0.11s pedal-to-WOT)
  const rawPedal = Math.max(0, Math.min(1, inputs.throttle));
  const throttleSlewRate = rawPedal > prev.throttle ? 10.5 : 11.5;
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
    settings.engineVariant === '2NZ-FE' ||
    settings.engineVariant === 'B16B-VTEC' ||
    settings.engineVariant === '2JZ-GTE' ||
    settings.engineVariant === '13B-ROTARY' ||
    settings.engineVariant === '2.0-TDI' ||
    settings.engineVariant === 'S54-I6' ||
    settings.engineVariant === 'CUMMINS-ISX' ||
    settings.engineVariant === 'CD70-SINGLE' ||
    settings.engineVariant === 'HARLEY-VTWIN' ||
    settings.engineVariant === 'HAYABUSA-1340';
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
    s.startupRoughTimer = 0;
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

  // Condition-dependent cranking dynamics (temperature, battery, compression/oil, ignition, fuel, air, IACV & pedal assist)
  const thermalRefC = isDiesel ? s.glowPlugTempC : s.coolantTempC;
  const thermalWarmth =
    thermalRefC >= -20
      ? Math.max(0, Math.min(1, (thermalRefC + 20) / 48))
      : 0;
  const effBatteryCharge = s.jumpStartTimer > 0 ? 0.92 : prev.batteryCharge;
  const battHealth = Math.max(
    0,
    Math.min(1, (effBatteryCharge - LOW_BATTERY_START_CHARGE) / (0.88 - LOW_BATTERY_START_CHARGE))
  );
  const coldOilPenalty = (1 - oilCond) * (0.45 + (1 - thermalWarmth) * 0.65);
  const oilStarvePenalty = oilLvl < 0.25 ? (0.25 - oilLvl) * 0.8 : 0;
  const coldDieselUnready = isDiesel && !s.glowPlugReadyToCrank ? 0.16 : 0;
  const lowFuelPrimePenalty = s.fuelLevel < 0.04 ? 0.08 : 0;
  const throttleCrankHelp =
    s.throttle >= 0.06 && s.throttle <= 0.55
      ? (0.03 + iacvFault * 0.09 + (1 - thermalWarmth) * 0.05) *
        Math.sin(((s.throttle - 0.06) / 0.49) * Math.PI)
      : 0;
  const overFuelFloodPenalty =
    !isDiesel && !specs.isRotary && s.throttle > 0.82 && thermalWarmth < 0.72
      ? (s.throttle - 0.82) * 0.42
      : 0;

  const crankWearMult =
    1 +
    ignFault * 1.15 +
    fuelFault * 1.05 +
    airFault * 0.5 +
    iacvFault * 0.35 +
    coldOilPenalty * 0.6 +
    (1 - battHealth) * 0.38;
  s.requiredCrankTime =
    getRequiredCrankTime(thermalRefC, settings.engineVariant) * crankWearMult;

  // Dynamic minimum crank fraction required for an early key release to fire up (changes with every condition!)
  const baseMinCatch = isDiesel ? 0.56 : specs.isRotary ? 0.55 : 0.48;
  const minCatchProgress = Math.max(
    isDiesel ? 0.46 : 0.42,
    Math.min(
      0.93,
      baseMinCatch +
        (1 - thermalWarmth) * 0.29 +
        (1 - battHealth) * 0.13 +
        ignFault * 0.21 +
        fuelFault * 0.19 +
        airFault * 0.10 +
        iacvFault * 0.11 +
        coldOilPenalty * 0.14 +
        oilStarvePenalty * 0.08 +
        coldDieselUnready +
        lowFuelPrimePenalty +
        overFuelFloodPenalty -
        throttleCrankHelp
    )
  );

  // Helper: transition from cranking to running with condition- & crank%-dependent catch quality and slow natural climb
  const triggerEngineCatch = (caughtProgress: number) => {
    const progressMargin = Math.max(
      0,
      Math.min(1, (caughtProgress - minCatchProgress) / Math.max(0.12, 1 - minCatchProgress))
    );
    const progressScore = Math.pow(progressMargin, 0.85);
    const conditionScore = Math.max(
      0,
      Math.min(
        1,
        1 -
          (1 - thermalWarmth) * 0.30 -
          ignFault * 0.34 -
          fuelFault * 0.28 -
          iacvFault * 0.22 -
          airFault * 0.14 -
          coldOilPenalty * 0.20 -
          (1 - battHealth) * 0.12 -
          coldDieselUnready * 0.45 -
          lowFuelPrimePenalty * 1.2 -
          overFuelFloodPenalty * 0.8 +
          throttleCrankHelp * 1.1
      )
    );
    const fullCrankBonus = caughtProgress >= 0.985 ? 0.12 * conditionScore : 0;
    const catchQuality = Math.max(
      0.06,
      Math.min(1, progressScore * (0.38 + 0.62 * conditionScore) + fullCrankBonus)
    );

    const expectedColdIdleBoost = isDiesel
      ? Math.min(360, Math.max(0, (55 - s.coolantTempC) / 75) * 260)
      : Math.min(1450, Math.max(0, (75 - s.coolantTempC) / 95) * 1180);
    const expectedIdle = specs.warmIdleRpm + expectedColdIdleBoost;
    const cleanFlareMargin = isDiesel
      ? 220 + (1 - thermalWarmth) * 140
      : specs.isRotary
      ? 640 + (1 - thermalWarmth) * 380
      : 320 + (1 - thermalWarmth) * 280;
    const scaledFlareMargin = cleanFlareMargin * (0.12 + 0.88 * Math.pow(catchQuality, 1.15));

    s.isRunning = true;
    s.isCranking = false;
    s.crankProgress = 0;
    s.glowPlugActive = false;
    s.glowPlugWarnFlash = false;
    s.startupCatchQuality = catchQuality;
    // Start smoothly from cranking RPM with only a gentle ignition torque kick — never snap upward
    const crankFloorRpm = isDiesel ? 135 : specs.isRotary ? 185 : 155;
    s.rpm = Math.max(crankFloorRpm, prev.rpm) + 25 + catchQuality * 45;
    s.startupFlarePeakRpm = expectedIdle + scaledFlareMargin;
    s.startupFlareTimer =
      (isDiesel ? 1.08 : specs.isRotary ? 1.38 : 1.18) +
      (1 - catchQuality) * 0.78 +
      (1 - thermalWarmth) * 0.35;
    s.startupRoughTimer = Math.max(
      0,
      (1 - catchQuality) * 1.18 +
        ignFault * 0.52 +
        fuelFault * 0.42 +
        iacvFault * 0.32 +
        (thermalRefC < 5 ? 0.35 : 0) -
        throttleCrankHelp * 1.8 -
        0.08
    );
    s.coldIdleBlend = 1;
    s.vibrationIntensity = Math.min(
      1,
      (isDiesel ? 0.48 : 0.32) + (1 - thermalWarmth) * 0.32 + (1 - catchQuality) * 0.38
    );
    if (s.coolantTempC < 5) {
      s.lastEventMessage = 'Cold fast idle';
    } else if (catchQuality < 0.38) {
      s.lastEventMessage = 'Rough catch — stabilizing';
    } else {
      s.lastEventMessage = null;
    }
  };

  // Neutral/Clutch safety switch: crank in P/N, or in gear if Clutch pedal is pressed in Clutch Manual mode
  const clutchPressedForCrank = isClutchManual && s.clutch >= 0.55;
  const canCrankGear = s.gearSelector === 'P' || s.gearSelector === 'N' || clutchPressedForCrank;
  const batteryBlocked = !specs.hasKickStarter && prev.batteryCharge < LOW_BATTERY_START_CHARGE && s.jumpStartTimer <= 0;
  let deadCrankAttempt = false;

  s.kickCrankPulse = Math.max(0, (prev.kickCrankPulse || 0) - clampedDt);
  s.coldStallTimer = s.isRunning ? Math.max(0, (prev.coldStallTimer || 0) - clampedDt) : 0;

  // Cranking & Cold Start logic (electric starter OR mechanical kick-starter)
  if (specs.hasKickStarter) {
    s.isCranking = s.kickCrankPulse > 0.02 && !s.isRunning;
    if (!s.isRunning) {
      if (s.kickCrankPulse > 0.02) {
        s.crankPhase = (s.crankPhase + 28 * clampedDt) % (Math.PI * 200);
        s.rpm = Math.max(115, 290 * (s.kickCrankPulse / 0.44) + Math.sin(s.crankPhase * 2) * 55);
      } else {
        s.crankProgress = Math.max(0, (prev.crankProgress || 0) - clampedDt * 0.045);
      }
      if (inputs.cranking && s.ignition === 'ON') {
        s.lastEventMessage = 'Pull Kick Starter lever down to start!';
      }
    }
  } else if (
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
      // 1.0 at +25C, ~0.18 at -20C, 0.0 at -50C Arctic extreme cold
      const tempFactor =
        thermalRefC >= -20
          ? 0.18 + Math.max(0, Math.min(1, (thermalRefC + 20) / 45)) * 0.82
          : Math.max(0, ((thermalRefC + 50) / 30) * 0.18);
      const coldDieselSluggish = isDiesel && !s.glowPlugReadyToCrank;
      const oilDragPenalty = Math.max(0.68, 1 - coldOilPenalty * 0.24 - oilStarvePenalty * 0.15);
      const battSpeedMult = 0.68 + battHealth * 0.34;
      const baseCrankRpm =
        (isDiesel
          ? coldDieselSluggish
            ? 68 + tempFactor * 82
            : 115 + tempFactor * 119
          : specs.isRotary
          ? 92 + tempFactor * 155
          : 84 + tempFactor * 148) *
        oilDragPenalty *
        battSpeedMult;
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
        // Progress toward ignition catch (modulated by temp, battery, spark/fuel/IACV health & gentle throttle)
        const throttleAssist =
          s.throttle > 0.12 && (thermalRefC < 8 || iacvFault > 0.35 || specs.isRotary)
            ? 1.16
            : overFuelFloodPenalty > 0.03
            ? 0.84
            : 1.0;
        const speedMult = (isDiesel && !s.glowPlugReadyToCrank ? 0.42 : 1.0) * (0.78 + battHealth * 0.24);
        const crankStumbleGate =
          (ignFault > 0.42 || fuelFault > 0.42) && Math.sin(s.crankPhase * 1.45) > 0.68 ? 0.35 : 1.0;
        s.crankProgress += (clampedDt / s.requiredCrankTime) * throttleAssist * speedMult * crankStumbleGate;

        // Compression fire hints once crank passes catch readiness threshold or during cold/fouled sputters
        if (
          s.crankProgress >= minCatchProgress ||
          ((thermalRefC < 8 || ignFault > 0.45) &&
            ((s.crankProgress > 0.54 && s.crankProgress < 0.68) ||
              (s.crankProgress > 0.80 && s.crankProgress < 0.90)))
        ) {
          const catchPulse = Math.max(0, Math.sin(s.crankPhase * 1.6));
          if (s.crankProgress >= minCatchProgress) {
            s.rpm += catchPulse * (isDiesel ? 95 : 75) * (0.5 + 0.5 * (1 - ignFault));
          } else {
            s.rpm += isDiesel ? 115 : 82;
          }
        }

        if (s.crankProgress >= 1) {
          triggerEngineCatch(1.0);
        }
      }
    }
  } else {
    s.isCranking = false;
    if (!prev.isRunning) {
      // Early key release while cranking: if flywheel speed & fuel/spark/compression built past dynamic minCatchProgress, fire up roughly!
      const canAttemptEarlyCatch =
        s.keyInIgnition &&
        (s.ignition === 'ON' || s.ignition === 'START') &&
        s.engineHealth !== 'SEIZED' &&
        s.fuelLevel > 0.005 &&
        canCrankGear &&
        !batteryBlocked &&
        !(isDiesel && s.glowPlugTempC < 8) &&
        prev.rpm > 45;

      if (canAttemptEarlyCatch && prev.crankProgress >= minCatchProgress) {
        triggerEngineCatch(Math.min(1, prev.crankProgress));
      } else {
        if (canAttemptEarlyCatch && prev.crankProgress > 0.08) {
          s.crankProgress = 0;
          if (isDiesel && !s.glowPlugReadyToCrank) {
            s.lastEventMessage = 'Incomplete glow · Crank longer';
          } else if (ignFault > 0.38) {
            s.lastEventMessage = 'Weak spark · Crank longer';
          } else if (fuelFault > 0.38) {
            s.lastEventMessage = 'Low fuel pressure · Crank longer';
          } else if (battHealth < 0.35) {
            s.lastEventMessage = 'Weak battery · Crank longer';
          } else if (thermalRefC < 5) {
            s.lastEventMessage = 'Cold engine · Crank longer';
          } else {
            s.lastEventMessage = 'Released too early · Crank longer';
          }
        } else {
          s.crankProgress = Math.max(0, s.crankProgress - clampedDt * 2.5);
        }
        s.coldIdleBlend = 1;
      }
    }
  }

  // Temperature-dependent fast idle RPM + gear/brake load drop + P/N unload flare:
  // NOTE: Carbureted kick-start bikes (hasCarbChoke: CD 70, Harley) do NOT raise cold idle — they run rough/low when cold!
  const rawColdIdleBoost = specs.hasCarbChoke
    ? 0
    : isDiesel
    ? Math.min(360, Math.max(0, (55 - s.coolantTempC) / 75) * 260)
    : Math.min(1450, Math.max(0, (75 - s.coolantTempC) / 95) * 1180);
  const brakeLoadFactor = Math.min(1, s.brake + (s.parkingBrake ? 0.55 : 0));
  const prevWasInGear = prev.gearSelector !== 'P' && prev.gearSelector !== 'N';
  const inNeutralOrPark = s.gearSelector === 'P' || s.gearSelector === 'N';
  const drivetrainEngaged = !inNeutralOrPark && (!isManualClutchActive || clutchCoupling > 0.2);

  if (drivetrainEngaged) {
    const retainedColdBlend = isDiesel
      ? 0.58 - brakeLoadFactor * 0.06
      : isManual
      ? 0.60 - brakeLoadFactor * 0.06
      : 0.54 - brakeLoadFactor * 0.08;
    const prevBlend = prev.coldIdleBlend ?? 1;
    const blendStep = clampedDt * (prevBlend > retainedColdBlend ? 2.4 : 1.4);
    s.coldIdleBlend =
      Math.abs(retainedColdBlend - prevBlend) <= blendStep
        ? retainedColdBlend
        : prevBlend + Math.sign(retainedColdBlend - prevBlend) * blendStep;
    s.neutralUnloadFlare = 0;
    if (s.startupFlareTimer > 0) {
      s.startupFlareTimer = Math.max(0, s.startupFlareTimer - clampedDt * 4.5);
    }
  } else if (s.isRunning) {
    s.coldIdleBlend = Math.min(1, (prev.coldIdleBlend ?? 0.5) + clampedDt * 0.95);
    if (prevWasInGear && inNeutralOrPark) {
      // Unloading from Drive/Reverse into N/P surges ~200 RPM above base P/N idle before settling back
      s.neutralUnloadFlare = isDiesel ? 140 : 210;
    } else if (s.neutralUnloadFlare > 0) {
      // Hold flare target until RPM actually crests near the +200 peak, then smoothly decay back to base idle
      const expectedBase = specs.warmIdleRpm + rawColdIdleBoost * s.coldIdleBlend;
      if (s.rpm >= expectedBase + s.neutralUnloadFlare - 40) {
        s.neutralUnloadFlare = Math.max(0, s.neutralUnloadFlare - (isDiesel ? 125 : 155) * clampedDt);
      } else {
        s.neutralUnloadFlare = Math.max(0, s.neutralUnloadFlare - 28 * clampedDt);
      }
    }
  } else {
    s.neutralUnloadFlare = 0;
  }

  // Smooth power-window regulator travel (~1.6s full travel) — open-air bikes stay permanently 100% open
  const targetWindow = isBike ? 1.0 : Math.max(0, Math.min(1, settings.windowCrack));
  const prevWin = prev.windowPosition ?? targetWindow;
  const winDiff = targetWindow - prevWin;
  const winStep = 0.65 * clampedDt;
  s.windowPosition = isBike
    ? 1.0
    : Math.abs(winDiff) <= winStep
    ? targetWindow
    : prevWin + Math.sign(winDiff) * winStep;

  // HVAC Climate Control, AUTO Mode, Compressor Clutch Cycling & Mechanical Load
  const hvacPowered = !isBike && isIgnOn && !s.isCranking;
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

  const coldIdleBoost = rawColdIdleBoost * s.coldIdleBlend;
  const gearDragDrop = inNeutralOrPark
    ? 0
    : isDiesel
    ? (60 + brakeLoadFactor * 45) * (isManualClutchActive ? clutchCoupling : 1)
    : isManual
    ? (35 + brakeLoadFactor * 30) * clutchCoupling
    : 95 + brakeLoadFactor * 80;
  // Sustained A/C compressor load drops idle RPM (e.g. 800 -> ~665 RPM) and holds steady until it trips off
  const baseAcIdleDrop = Math.min(155, Math.max(95, Math.round(specs.warmIdleRpm * 0.165)));
  const acSustainedDrop = s.acCompressorEngaged
    ? inNeutralOrPark
      ? baseAcIdleDrop
      : Math.round(baseAcIdleDrop * 0.55)
    : 0;
  // Mechanical condition evaluation: irregular idle lope, misfire probability, oil pressure, power caps + post-catch stabilization
  const nowSec = performance.now() * 0.001;
  s.startupRoughTimer = s.isRunning ? Math.max(0, (s.startupRoughTimer ?? 0) - clampedDt) : 0;
  const catchQualityLive = s.startupCatchQuality ?? 1;
  const startupRoughPhase =
    s.isRunning && (s.startupRoughTimer ?? 0) > 0
      ? Math.min(1, (s.startupRoughTimer ?? 0) / 1.15) * (1 - catchQualityLive * 0.62)
      : 0;
  const coldInstabilityMult = 1 + Math.max(0, (35 - s.coolantTempC) / 55) * 0.35;
  const rawFaultInstability = Math.min(
    1,
    iacvFault * 0.44 +
      ignFault * 0.32 +
      fuelFault * 0.28 +
      airFault * 0.16 +
      (1 - oilCond) * 0.14 +
      (s.coolantTempC > 108 ? 0.32 : 0)
  );
  const coldDeficitCarb = specs.hasCarbChoke
    ? Math.max(0, Math.min(1, (26 - s.coolantTempC) / 36))
    : 0;
  const idealCarbChoke = !specs.hasCarbChoke ? 0 : s.coolantTempC <= 4 ? 1.0 : s.coolantTempC <= 18 ? 0.5 : 0;
  const carbChokeShortfall = Math.max(0, idealCarbChoke - (s.chokeLevel ?? 0));
  const carbHotOverChoke =
    specs.hasCarbChoke && s.coolantTempC >= 52 && (s.chokeLevel ?? 0) > 0.25
      ? (s.chokeLevel ?? 0) * Math.min(1, (s.coolantTempC - 48) / 25)
      : 0;
  const carbColdRoughness = specs.hasCarbChoke
    ? coldDeficitCarb * (0.28 + carbChokeShortfall * 0.72) + carbHotOverChoke * 0.65
    : 0;

  s.idleInstability =
    s.isRunning && s.engineHealth !== 'SEIZED'
      ? Math.min(
          1,
          rawFaultInstability * coldInstabilityMult + startupRoughPhase * 0.56 + carbColdRoughness * 0.62
        )
      : 0;

  const overheatMisfireBoost =
    s.coolantTempC > 112 ? Math.min(0.45, ((s.coolantTempC - 112) / 14) * 0.45) : 0;
  const startupMisfireBoost = startupRoughPhase * (0.28 + (1 - catchQualityLive) * 0.22);
  const carbMisfireBoost = carbColdRoughness * 0.36;
  const misfireProb = Math.max(
    0,
    Math.min(
      0.9,
      ignFault * 0.56 +
        fuelFault * 0.42 +
        airFault * 0.22 +
        (1 - oilCond) * 0.14 +
        overheatMisfireBoost +
        startupMisfireBoost +
        carbMisfireBoost -
        (specs.tuning.ignitionStabilityBonus || 0) * 0.45
    )
  );
  const misfireGate =
    Math.sin(nowSec * 23.7) * 0.42 +
    Math.sin(nowSec * 37.9 + 1.4) * 0.34 +
    Math.cos(nowSec * 53.1) * 0.24;
  if (s.isRunning && s.engineHealth !== 'SEIZED' && misfireProb > 0.13) {
    const firingNow = misfireGate > 0.96 - misfireProb * 1.48;
    s.misfireActive = firingNow;
    s.misfireIntensity = firingNow
      ? Math.min(1, misfireProb * (0.65 + Math.abs(misfireGate) * 0.45))
      : Math.max(0, (prev.misfireIntensity || 0) - clampedDt * 8);
    if (
      firingNow &&
      !prev.misfireActive &&
      s.misfireIntensity > 0.42 &&
      (s.rpm > 1450 || s.throttle > 0.18 || s.coolantTempC > 113)
    ) {
      misfirePopTriggered = true;
    }
  } else {
    s.misfireActive = false;
    s.misfireIntensity = 0;
  }

  const lopeWave =
    Math.sin(nowSec * 2.9) * 0.46 +
    Math.sin(nowSec * 6.7 + 1.1) * 0.33 +
    Math.cos(nowSec * 12.9) * 0.21;
  const misfireIdleDrop = s.misfireActive ? -s.misfireIntensity * 145 : 0;
  const camChopRpm =
    specs.tuning.camChop > 0 && s.throttle < 0.14
      ? specs.tuning.camChop * (Math.sin(nowSec * 15.8) * 44 + Math.cos(nowSec * 31.6) * 22)
      : 0;
  const startupStumbleDip =
    startupRoughPhase > 0.25 && s.throttle < 0.16
      ? -startupRoughPhase * (85 + Math.max(0, Math.sin(nowSec * 11.4)) * 95) * (1 - Math.min(0.8, s.throttle * 4))
      : 0;
  const carbColdSputterDip =
    specs.hasCarbChoke && carbColdRoughness > 0.08 && s.throttle < 0.14
      ? -carbColdRoughness *
          (95 + Math.max(0, Math.sin(nowSec * 8.9 + Math.sin(nowSec * 3.1) * 2.1)) * 220) -
        coldDeficitCarb * carbChokeShortfall * 135
      : 0;
  const idleHuntRpm =
    (s.idleInstability > 0.04 && s.throttle < 0.12
      ? s.idleInstability * lopeWave * 285 - iacvFault * 95 + misfireIdleDrop + startupStumbleDip + carbColdSputterDip
      : misfireIdleDrop * 0.45 + startupStumbleDip * 0.5 + carbColdSputterDip * 0.4) + camChopRpm;

  const healthPenalty =
    s.engineHealth === 'MONEY_SHIFTED'
      ? 0.45
      : s.engineHealth === 'OVERHEATED'
      ? Math.min(0.76, s.thermalPowerDerate)
      : s.thermalPowerDerate;
  const breathingPowerMult = (0.64 + airHealth * 0.36) * (0.58 + fuelSys * 0.42);
  const misfireTorqueMult = s.misfireActive ? Math.max(0.32, 1 - s.misfireIntensity * 0.62) : 1.0;

  const idleFloorRpm =
    specs.hasCarbChoke && carbColdRoughness > 0.25
      ? 160
      : s.idleInstability > 0.36
      ? 240
      : s.acCompressorEngaged
      ? 470
      : 520;
  const camIdleLift = specs.tuning.camChop > 0 ? Math.round(specs.tuning.camChop * 95) : 0;
  const targetIdleRpm = Math.max(
    idleFloorRpm,
    specs.warmIdleRpm +
      camIdleLift +
      coldIdleBoost -
      acSustainedDrop +
      s.acClutchImpulseRpm +
      (inNeutralOrPark ? s.neutralUnloadFlare : 0) -
      gearDragDrop +
      idleHuntRpm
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
    ? Number.POSITIVE_INFINITY
    : specs.topSpeedKmh;
  const baseLimitedThrottle =
    !is4LLowRange && settings.removeSpeedLimiter
      ? s.throttle
      : s.speedKmh >= topSpeed + 1.2
      ? 0
      : s.speedKmh > topSpeed + 0.1
      ? s.throttle * Math.max(0, (topSpeed + 1.2 - s.speedKmh) / 1.1)
      : s.throttle;
  const isPremioSnow =
    s.brandModeActive &&
    (specs.id === '1ZZ-FE' ||
      specs.id === '1ZZ-FE-4WD' ||
      specs.id === '1NZ-FE' ||
      specs.id === '1AZ-FSE');
  const effectiveThrottle =
    isPremioSnow || (s.brandModeActive && (specs.id === '2.0-TDI' || specs.id === '2NZ-FE'))
      ? baseLimitedThrottle > 0.88
        ? baseLimitedThrottle
        : Math.pow(baseLimitedThrottle, 1.34) * 0.86
      : s.brandModeActive && specs.id === 'S54-I6'
      ? Math.pow(baseLimitedThrottle, 0.72)
      : s.brandModeActive && specs.id === 'M156-V8'
      ? Math.pow(baseLimitedThrottle, 0.80)
      : baseLimitedThrottle;
  const isThrottlePressed = s.throttle >= 0.02;
  const isBraking = s.brake > 0.04 || s.parkingBrake;

  let ratio = 0;

  if (is16Mt) {
    // =========================================================================
    // 16-SPEED HEAVY TRUCK MANUAL (KENWORTH EATON FULLER)
    // =========================================================================
    const prevTargetRatio = activeRatios[prev.actualGear] || 0;
    const prevBlendT = prev.shiftBlendProgress;
    const prevSmoothT = prevBlendT * prevBlendT * (3 - 2 * prevBlendT);
    const currentBlendedRatio =
      prev.actualGear === 0
        ? 0
        : prev.shiftStartRatio + (prevTargetRatio - prev.shiftStartRatio) * prevSmoothT;

    const requestedGear =
      s.gearSelector === 'N' || s.gearSelector === 'P'
        ? 0
        : s.gearSelector === 'R'
        ? -1
        : Math.max(1, Math.min(16, prev.actualGear > 0 ? prev.actualGear : 1));
    // Note: actual discrete +/- stepping for 16MT updates s.manualLockGear or s.actualGear directly
    const resolvedGear =
      s.gearSelector === 'N' || s.gearSelector === 'P'
        ? 0
        : s.gearSelector === 'R'
        ? -1
        : s.manualLockGear !== null
        ? Math.max(1, Math.min(16, s.manualLockGear))
        : requestedGear;

    if (resolvedGear !== prev.actualGear) {
      const missingClutch = isClutchManual && s.isRunning && resolvedGear !== 0 && s.clutch < 0.42;
      if (missingClutch) {
        s.manualLockGear = prev.actualGear > 0 ? prev.actualGear : 1;
        s.shiftInhibitFlash = true;
        s.lastEventMessage = 'Press Clutch to split/shift gear!';
      } else {
        s.shiftInhibitFlash = false;
        shiftOccurred = {
          from: prev.actualGear,
          to: resolvedGear,
          moneyShift: false,
        };
        s.actualGear = resolvedGear;
        s.shiftBlendProgress = 0;
        s.shiftStartRatio = currentBlendedRatio;
        s.shiftDuration = resolvedGear === 0 ? 0.1 : 0.24;
        s.shiftShock = resolvedGear > prev.actualGear ? 0.16 : -0.14;
      }
    }
    if (s.shiftBlendProgress < 1 && s.shiftDuration > 0) {
      s.shiftBlendProgress = Math.min(1, s.shiftBlendProgress + clampedDt / s.shiftDuration);
    }
    const mt16Blend = s.shiftBlendProgress;
    const mt16Smooth = mt16Blend * mt16Blend * (3 - 2 * mt16Blend);
    const mt16Target = activeRatios[s.actualGear] || 0;
    ratio = s.actualGear === 0 ? 0 : s.shiftStartRatio + (mt16Target - s.shiftStartRatio) * mt16Smooth;
  } else if (isSemiMultiAt) {
    // =========================================================================
    // 12-SPEED & 16-SPEED SEMI-TRUCK AMT (PowerShift 3 / I-Shift / Opticruise / TipMatic)
    // =========================================================================
    const prevTargetRatio = activeRatios[prev.actualGear] || 0;
    const prevBlendT = prev.shiftBlendProgress;
    const prevSmoothT = prevBlendT * prevBlendT * (3 - 2 * prevBlendT);
    const currentBlendedRatio =
      prev.actualGear === 0
        ? 0
        : prev.shiftStartRatio + (prevTargetRatio - prev.shiftStartRatio) * prevSmoothT;

    const cargoSpec = getTruckCargoSpec(specs, settings.truckCargoLoad);
    const autoTargetGear = computeTargetSemiMultiGear(
      s.gearSelector,
      s.actualGear,
      s.speedKmh,
      s.throttle,
      specs,
      maxForwardGear,
      s.truckDriveMode || 'STANDARD',
      cargoSpec.addedMassKg,
      s.retarderStage || 0,
      rawPedal
    );
    const targetGear =
      s.gearSelector === 'M' && s.manualLockGear !== null
        ? Math.max(1, Math.min(maxForwardGear, s.manualLockGear))
        : autoTargetGear;

    const selectorChanged = s.gearSelector !== prev.gearSelector || s.manualLockGear !== prev.manualLockGear;
    const allowShiftNow =
      s.gearSelector !== 'P' &&
      s.gearSelector !== 'N' &&
      targetGear !== s.actualGear &&
      (selectorChanged || prev.actualGear <= 0 || s.shiftCooldown <= 0);

    if (allowShiftNow) {
      const reverseAtSpeed = targetGear === -1 && s.speedKmh > 10;
      const isEngagementFromNeutral = prev.actualGear === 0;
      const isUpshift = targetGear > prev.actualGear && prev.actualGear > 0;
      shiftOccurred = {
        from: prev.actualGear,
        to: targetGear,
        moneyShift: reverseAtSpeed,
      };
      s.actualGear = targetGear;
      s.shiftBlendProgress = 0;
      s.shiftStartRatio = isEngagementFromNeutral
        ? (activeRatios[targetGear] || 1) * 0.65
        : currentBlendedRatio;
      s.shiftDuration = isEngagementFromNeutral ? 0.28 : 0.26;
      s.shiftCooldown = selectorChanged ? 0.16 : 0.42;
      s.shiftShock = reverseAtSpeed ? -1.0 : isUpshift ? 0.14 : -0.12;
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
    const semiBlend = s.shiftBlendProgress;
    const semiSmooth = semiBlend * semiBlend * (3 - 2 * semiBlend);
    const semiTargetRatio = activeRatios[s.actualGear] || 0;
    ratio = s.actualGear === 0 ? 0 : s.shiftStartRatio + (semiTargetRatio - s.shiftStartRatio) * semiSmooth;
  } else if (isManual) {
    // =========================================================================
    // MANUAL 4MT / 5MT / 6MT TRANSMISSION
    // =========================================================================
    const mtGearMap: Record<string, number> = {
      ...(isBike ? {} : { R: -1 }),
      N: 0,
      '1': 1,
      '2': 2,
      '3': 3,
      '4': 4,
      ...(is4Mt ? {} : { '5': 5 }),
      ...(is6Mt ? { '6': 6 } : {}),
    };
    const requestedGear = Math.min(maxForwardGear, mtGearMap[s.gearSelector] ?? 0);
    const revMap: Record<number, GearSelector> = {
      [-1]: isBike ? 'N' : 'R',
      0: 'N',
      1: '1',
      2: '2',
      3: '3',
      4: '4',
      5: '5',
      6: '6',
    };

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
        s.gearSelector = revMap[Math.min(maxForwardGear, prev.actualGear)] || 'N';
        s.shiftInhibitFlash = true;
        s.shiftShock = -0.32;
        s.lastEventMessage = 'Press Clutch to shift!';
      } else if (!settings.allowMoneyShift && isDownshiftOverRev) {
        s.gearSelector = revMap[Math.min(maxForwardGear, prev.actualGear)] || 'N';
        s.shiftInhibitFlash = true;
        s.lastEventMessage = 'Synchro lockout · speed too high';
      } else {
        s.shiftInhibitFlash = false;
        const isUpshift = requestedGear > prev.actualGear && prev.actualGear > 0;
        const synchroMismatch =
          requestedGear > 0 && prev.actualGear !== 0
            ? Math.abs(predictedTurbineRpm - s.rpm) / Math.max(1200, specs.redlineRpm * 0.32)
            : 0;
        const weakClutchShift = isClutchManual && s.clutch < 0.72;
        const poorSynchroGrind =
          s.isRunning &&
          requestedGear !== 0 &&
          ((synchroHealth < 0.58 && (synchroMismatch > 0.25 || weakClutchShift)) ||
            (synchroHealth < 0.22 && !isUpshift) ||
            synchroHealth < 0.12);
        const severeGrindLock =
          poorSynchroGrind && synchroHealth < 0.14 && synchroMismatch > 0.55 && Math.sin(nowSec * 31) > 0.25;

        if (severeGrindLock) {
          s.gearSelector = revMap[Math.min(maxForwardGear, prev.actualGear)] || 'N';
          s.shiftInhibitFlash = true;
          s.gearGrindTriggered = true;
          gearGrindOccurred = true;
          s.shiftShock = -0.68;
          s.lastEventMessage = 'Synchro grind! Rev-match or service gearbox';
        } else {
          const isRollingShift = requestedGear > 0 && s.speedKmh > 6 && !reverseAtSpeed;
          const isManualRevMatch =
            !isClutchManual &&
            isRollingShift &&
            (prev.actualGear > 0 || s.speedKmh > 8);
          const isRevMatchDownshift = isManualRevMatch && predictedTurbineRpm > s.rpm + 140;
          const isRevMatchUpshift = isManualRevMatch && predictedTurbineRpm < s.rpm - 140;

          shiftOccurred = {
            from: prev.actualGear,
            to: requestedGear,
            moneyShift: reverseAtSpeed || isDownshiftOverRev,
          };
          if (
            (isUpshift || isRevMatchUpshift) &&
            specs.offThrottleFlutter &&
            (prev.turboBoostPsi > 0.2 || prev.turboSpool > 0.14)
          ) {
            turboShiftFlutterTrigger = Math.min(
              1,
              Math.max(0.45, (Math.max(0, prev.turboBoostPsi + 1.2) + prev.turboSpool * 6.0) / 11.0)
            );
          }
          s.actualGear = requestedGear;
          s.shiftBlendProgress = 0;
          s.shiftStartRatio =
            isManualRevMatch && prev.actualGear === 0
              ? Math.max(
                  0.45,
                  Math.min(
                    4.5,
                    (activeRatios[requestedGear] || 1) * (s.rpm / Math.max(600, predictedTurbineRpm))
                  )
                )
              : activeRatios[prev.actualGear] || 0;
          s.shiftTargetRpm = isManualRevMatch
            ? Math.max(
                targetIdleRpm,
                isDownshiftOverRev ? predictedTurbineRpm : Math.min(specs.fuelCutRpm - 160, predictedTurbineRpm)
              )
            : 0;
          const isFerrariPaddle = specs.id === 'F140-V12';
          const isLfaPaddle = specs.id === '1LR-V10';
          const exoticFast = s.brandModeActive || s.gearSelector === 'S';
          s.shiftDuration =
            (requestedGear === 0
              ? 0.08
              : isPaddlesMode && isFerrariPaddle
              ? exoticFast
                ? 0.045
                : 0.065
              : isPaddlesMode && isLfaPaddle
              ? exoticFast
                ? 0.08
                : 0.11
              : isPaddlesMode
              ? 0.18
              : isManualRevMatch
              ? 0.25
              : 0.20) *
            (1 + (1 - synchroHealth) * 0.55);
          s.shiftShock =
            reverseAtSpeed || isDownshiftOverRev
              ? -1.0
              : poorSynchroGrind
              ? -0.64
              : isManualRevMatch
              ? isRevMatchUpshift
                ? 0.06
                : isRevMatchDownshift
                ? -0.04
                : 0.03
              : isUpshift
              ? 0.24
              : -0.18;
          if (poorSynchroGrind) {
            s.gearGrindTriggered = true;
            gearGrindOccurred = true;
          }
          if (reverseAtSpeed) {
            s.lastEventMessage = 'Reverse grind · slow down!';
          } else if (isDownshiftOverRev) {
            s.lastEventMessage = 'OVER-REV MONEY SHIFT!';
          } else if (poorSynchroGrind) {
            s.lastEventMessage = 'Synchro crunch!';
          }
        }
      }
    } else {
      s.shiftInhibitFlash = false;
      if (s.actualGear === 0) s.shiftTargetRpm = 0;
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
      s.brandModeActive,
      rawPedal
    );
    const targetGear =
      s.manualLockGear !== null && (s.gearSelector === 'D' || s.gearSelector === 'S')
        ? Math.max(1, Math.min(maxForwardGear, s.manualLockGear))
        : autoTargetGear;

    const selectorChanged = s.gearSelector !== prev.gearSelector || s.manualLockGear !== prev.manualLockGear;
    const urgentKickdown6 =
      s.manualLockGear === null &&
      rawPedal >= 0.74 &&
      targetGear > 0 &&
      targetGear < s.actualGear &&
      s.shiftBlendProgress >= 0.72;
    const urgentLiftUpshift6 =
      s.manualLockGear === null &&
      rawPedal <= 0.14 &&
      s.actualGear > 0 &&
      targetGear > s.actualGear &&
      s.shiftBlendProgress >= 0.94 &&
      s.shiftCooldown <= 0.42;
    const allowShiftNow =
      s.gearSelector !== 'P' &&
      s.gearSelector !== 'N' &&
      targetGear !== s.actualGear &&
      (selectorChanged ||
        prev.actualGear <= 0 ||
        s.shiftCooldown <= 0 ||
        urgentKickdown6 ||
        urgentLiftUpshift6);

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
      const isFerrariShift = specs.id === 'F140-V12';
      const isLfaShift = specs.id === '1LR-V10';
      const exoticSportShift = s.brandModeActive || s.gearSelector === 'S';
      const autoWearDelayMult = 1 + (1 - transFluidQuality) * 0.85 + (prev.transOverheated ? 0.35 : 0);
      const autoSlamMult = 1 + (1 - tfCond) * 0.95 + (1 - clutchHealth) * 0.45;
      s.shiftDuration =
        (isEngagementFromNeutral
          ? isFerrariShift || isLfaShift
            ? 0.18
            : 0.26
          : isFerrariShift
          ? exoticSportShift
            ? 0.045
            : 0.065
          : isLfaShift
          ? exoticSportShift
            ? 0.08
            : 0.11
          : fastRMode
          ? 0.09
          : isDsg
          ? 0.14
          : fastAmg
          ? 0.22
          : 0.36) * autoWearDelayMult;
      s.shiftCooldown = selectorChanged
        ? isFerrariShift || isLfaShift
          ? 0.12
          : 0.18
        : isFerrariShift
        ? exoticSportShift
          ? 0.16
          : 0.22
        : isLfaShift
        ? exoticSportShift
          ? 0.20
          : 0.26
        : fastRMode
        ? 0.36
        : isDsg
        ? 0.52
        : fastAmg
        ? 0.48
        : 0.72;
      s.shiftShock = Math.max(-1, Math.min(1, (quietIdleDownshift ? 0 : reverseAtSpeed ? -1.0 : isEngagementFromNeutral ? 0.28 : isUpshift ? (isFerrariShift ? 0.32 : isLfaShift ? 0.28 : isDsg ? 0.22 : 0.18) : -0.18) * (reverseAtSpeed ? 1 : autoSlamMult)));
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
        s.shiftDuration = 0.32 * (1 + (1 - transFluidQuality) * 0.85 + (prev.transOverheated ? 0.35 : 0));
        s.shiftShock = Math.min(1, 0.32 * (1 + (1 - tfCond) * 0.9 + (1 - clutchHealth) * 0.45));
      } else if (prev.actualGear !== cvtRangeGear && prev.actualGear > 0) {
        const movingToShorterRange = cvtRangeGear > prev.actualGear;
        shiftOccurred = { from: prev.actualGear, to: cvtRangeGear, moneyShift: false };
        s.shiftShock = Math.max(-1, Math.min(1, (movingToShorterRange ? -0.14 : 0.08) * (1 + (1 - tfCond) * 0.8)));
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

      // Simulated Toyota Super CVT-i stepped WOT behavior: scales with engine redline,
      // climbs toward peak power (~5,900 RPM on 1AZ-FSE), and drops ~320-380 RPM at virtual step points
      // without ever stalling against fuel-cut or redline.
      const cvtPeakPowerRpm = Math.min(specs.redlineRpm - 210, Math.round(specs.redlineRpm * 0.962));
      const cvtStepFloorRpm = Math.max(3600, cvtPeakPowerRpm - 450);
      const computeSteppedWotRpm = (spd: number, sportOffset: number) => {
        const capRpm = (r: number) => Math.min(specs.redlineRpm - 140, r + sportOffset);
        if (spd < 60) {
          return capRpm(cvtStepFloorRpm + (spd / 60) * 380);
        } else if (spd < 67) {
          const k = smoothWindow(spd, 60, 67);
          return capRpm(cvtStepFloorRpm + 380 - k * 360);
        } else if (spd < 104) {
          const k = (spd - 67) / 37;
          return capRpm(cvtStepFloorRpm + 20 + k * 380);
        } else if (spd < 111) {
          const k = smoothWindow(spd, 104, 111);
          return capRpm(cvtStepFloorRpm + 400 - k * 340);
        } else if (spd < 143) {
          const k = (spd - 111) / 32;
          return capRpm(cvtStepFloorRpm + 60 + k * 350);
        } else if (spd < 150) {
          const k = smoothWindow(spd, 143, 150);
          return capRpm(cvtStepFloorRpm + 410 - k * 310);
        }
        const k = Math.min(1, (spd - 150) / 30);
        return capRpm(cvtStepFloorRpm + 100 + k * 280);
      };

      if (s.gearSelector === 'B') {
        // B (Engine Brake): Holds shorter pulley ratios for strong downhill deceleration & snappy low-gear pull
        // Safely opens ratio floor under full throttle or high speed so engine never hits rev-limit choke
        const safeBMaxRpm = isThrottlePressed
          ? Math.min(specs.redlineRpm - 180, 5850)
          : 5200;
        const safeBFloorRatio = wheelRpm > 35 ? Math.min(1.18, safeBMaxRpm / (wheelRpm * specs.finalDrive)) : CVT_MAX_RATIO;
        rangeMinRatio = Math.max(CVT_MIN_RATIO, safeBFloorRatio);

        if (isThrottlePressed) {
          const tLoad = Math.pow(effectiveThrottle, 0.92);
          const steplessRpm = Math.max(2550 + s.speedKmh * 15, targetIdleRpm + 1450 + tLoad * (cvtPeakPowerRpm - targetIdleRpm - 1750));
          const wotRpm = computeSteppedWotRpm(s.speedKmh, 95);
          const wotBlend = Math.max(0, Math.min(1, (effectiveThrottle - 0.72) / 0.25));
          desiredCvtRpm = Math.min(specs.redlineRpm - 130, steplessRpm * (1 - wotBlend) + wotRpm * wotBlend);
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
          const steplessRpm = targetIdleRpm + 1080 + tLoad * (Math.min(5450, cvtPeakPowerRpm - 350) - targetIdleRpm - 1080) + speedClimb;
          const wotRpm = computeSteppedWotRpm(s.speedKmh, 110);
          const wotBlend = Math.max(0, Math.min(1, (effectiveThrottle - 0.72) / 0.25));
          desiredCvtRpm = Math.min(specs.redlineRpm - 130, steplessRpm * (1 - wotBlend) + wotRpm * wotBlend);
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
          const steplessRpm = targetIdleRpm + 130 + tLoad * (Math.min(5350, cvtPeakPowerRpm - 450) - targetIdleRpm - 130) + speedClimb;
          const wotRpm = computeSteppedWotRpm(s.speedKmh, 0);
          const wotBlend = Math.max(0, Math.min(1, (effectiveThrottle - 0.72) / 0.25));
          desiredCvtRpm = Math.min(specs.redlineRpm - 150, steplessRpm * (1 - wotBlend) + wotRpm * wotBlend);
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
        // Account for live torque-converter slip above turbine so CVT targets engine RPM instead of stacking slip onto redline
        const liveTcSlipOverhead = isThrottlePressed ? Math.max(0, (s.rpm - (prev.turbineRpm || 0)) * 0.65) : 0;
        const targetTurbineForEngine = Math.max(targetIdleRpm, desiredCvtRpm - liveTcSlipOverhead);
        idealRatio = targetTurbineForEngine / (wheelRpm * specs.finalDrive);
      } else {
        idealRatio = cvtMaxBound;
      }
      const targetCvtRatio = Math.max(rangeMinRatio, Math.min(cvtMaxBound, idealRatio));

      // Hydraulic push-belt variator slew rate (lengthens briskly near redline to prevent rev-limiter hang)
      const sportBoost = s.gearSelector === 'S' ? 1.25 : s.gearSelector === 'B' ? 1.35 : 1.0;
      const nearRedlineUpshift = isThrottlePressed && s.rpm >= specs.redlineRpm - 340 && targetCvtRatio < s.cvtRatio;
      const variatorRate =
        targetCvtRatio > s.cvtRatio
          ? (1.7 + effectiveThrottle * 2.0) * sportBoost
          : nearRedlineUpshift
          ? 6.2
          : isThrottlePressed
          ? 4.0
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
      isPremioSnow,
      rawPedal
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
    const urgentKickdown4 =
      s.manualLockGear === null &&
      rawPedal >= 0.74 &&
      targetGear > 0 &&
      targetGear < s.actualGear &&
      s.shiftBlendProgress >= 0.72;
    const urgentLiftUpshift4 =
      s.manualLockGear === null &&
      rawPedal <= 0.14 &&
      s.actualGear > 0 &&
      targetGear > s.actualGear &&
      s.shiftBlendProgress >= 0.94 &&
      s.shiftCooldown <= 0.42;
    const allowShiftNow =
      s.gearSelector !== 'P' &&
      s.gearSelector !== 'N' &&
      targetGear !== s.actualGear &&
      (selectorMovedDown ||
        prev.actualGear <= 0 ||
        s.shiftCooldown <= 0 ||
        urgentKickdown4 ||
        urgentLiftUpshift4);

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
      if (isUpshift && hasTurbo && (prev.turboBoostPsi > 1.8 || prev.turboSpool > 0.22)) {
        turboShiftFlutterTrigger = Math.min(0.55, prev.turboSpool * (specs.offThrottleFlutter ? 0.55 : 0.42));
      }

      s.actualGear = targetGear;
      s.shiftBlendProgress = 0;
      s.shiftStartRatio = isEngagementFromNeutral
        ? (GEAR_RATIOS[targetGear] || 1) * 0.55
        : currentBlendedRatio;
      const ectWearDelayMult = 1 + (1 - transFluidQuality) * 0.9 + (prev.transOverheated ? 0.35 : 0);
      const ectSlamMult = 1 + (1 - tfCond) * 0.95 + (1 - clutchHealth) * 0.45;
      s.shiftDuration =
        (isEngagementFromNeutral
          ? 0.34
          : isMoneyShift
          ? 0.30
          : isUpshift
          ? 0.58
          : 0.46) * ectWearDelayMult;
      s.shiftCooldown = selectorMovedDown ? 0.25 : 0.85;
      const baseShock4 = quietIdleBrakeDownshift
        ? 0
        : isMoneyShift || reverseAtSpeed
        ? -1.0
        : isEngagementFromNeutral
        ? 0.36
        : isUpshift
        ? 0.16
        : -0.24;
      s.shiftShock = Math.max(-1, Math.min(1, baseShock4 * (isMoneyShift || reverseAtSpeed ? 1 : ectSlamMult)));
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
    const vtecRpmMin = prev.vtecEngaged
      ? specs.vtecCrossoverRpm - 150
      : specs.vtecCrossoverRpm;
    s.vtecEngaged = specs.isVtec && s.throttle > 0.85 && s.rpm >= vtecRpmMin;

    // Update Supercharger / Turbocharger Spool, Boost (PSI), Manifold Vacuum & BOV / Surge Flutter
    if (hasTurbo && specs.tuning.isSupercharged) {
      // Positive-displacement / Twin-Screw Supercharger: instantaneous linear boost proportional to RPM & throttle
      const rpmFlow = Math.max(0.28, Math.min(1, s.rpm / Math.max(2600, specs.redlineRpm * 0.68)));
      const scLoad = Math.pow(effectiveThrottle, 0.72) * rpmFlow * (s.actualGear === 0 ? 0.68 : 1.0);
      const targetSpool = effectiveThrottle > 0.05 ? Math.min(1, scLoad) : 0;
      s.turboSpool = Math.max(
        0,
        Math.min(1, prev.turboSpool + (targetSpool - prev.turboSpool) * Math.min(1, 14.0 * clampedDt))
      );

      const effectiveMaxPsi = specs.tuning.effectiveBoostTargetPsi;
      const vacuumPsi = -8.6 - Math.min(2.4, (s.rpm / specs.redlineRpm) * 2.4);
      const plateOpen = Math.min(1, effectiveThrottle * 2.6);
      const targetBoostPsi =
        effectiveThrottle > 0.05
          ? vacuumPsi * (1 - plateOpen) + s.turboSpool * effectiveMaxPsi
          : vacuumPsi;
      s.turboBoostPsi = prev.turboBoostPsi + (targetBoostPsi - prev.turboBoostPsi) * Math.min(1, 15.0 * clampedDt);
      s.turboPeakPsi = Math.max(prev.turboPeakPsi || 0, s.turboBoostPsi);
      s.turboFlutterAmount = 0;
      s.turboFlutterPhase = 0;
      s.turboSurgeArmed = false;
    } else if (hasTurbo && isDiesel) {
      // Unthrottled VGT Diesel (2.0 TDI, 6.7L Power Stroke V8): zero throttle-plate vacuum
      const spoolStartRpm = specs.isV8 ? 950 : 1050;
      const spoolSpanRpm = specs.isV8 ? 1150 : 1450;
      const rpmFlow = Math.max(0, Math.min(1, (s.rpm - spoolStartRpm) / spoolSpanRpm));
      const inLoadMult = s.actualGear === 0 ? 0.55 : 1.0;
      const targetSpool =
        effectiveThrottle > 0.05
          ? Math.min(1, Math.pow(effectiveThrottle, 0.78) * (0.28 + 0.72 * rpmFlow) * inLoadMult)
          : Math.max(0, (s.rpm - (specs.isV8 ? 1400 : 1600)) / 3600) * 0.14;
      const spoolRate = (targetSpool > s.turboSpool ? 3.8 : 1.9) * specs.tuning.spoolRateMult;
      s.turboSpool = Math.max(0, Math.min(1, prev.turboSpool + (targetSpool - prev.turboSpool) * Math.min(1, spoolRate * clampedDt)));

      const maxDieselTarget = specs.tuning.effectiveBoostTargetPsi || specs.maxBoostPsi;
      const maxDieselNeutralPsi = maxDieselTarget * 0.36;
      const maxDieselBoostPsi = s.actualGear === 0 ? maxDieselNeutralPsi : maxDieselTarget;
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
      // Petrol Turbo / Sequential Twin-Turbo (Factory or Bolt-on Turbo Kit) with authentic exhaust-flow lag
      const spoolThreshold =
        mods?.forcedInduction === 'BIG_SINGLE_TURBO'
          ? Math.max(3050, specs.tuning.spoolMinRpm)
          : specs.isRotary
          ? 2050
          : specs.id === '2JZ-GTE'
          ? 2100
          : specs.isV6
          ? 1850
          : Math.max(1950, specs.tuning.spoolMinRpm || 2050);
      const spoolWindow =
        mods?.forcedInduction === 'BIG_SINGLE_TURBO'
          ? 2800
          : specs.isRotary
          ? 2550
          : specs.isV6
          ? 2200
          : 2450;
      const rpmFlow = Math.max(0, Math.min(1, (s.rpm - spoolThreshold) / spoolWindow));
      const secondaryKickRpm = specs.isRotary ? 4450 : specs.id === '2JZ-GTE' ? 3950 : 3500;
      const secondaryTurboKick = isTwinTurbo
        ? Math.max(0, Math.min(1, (s.rpm - secondaryKickRpm) / 1150))
        : 1;
      const inLoadMult = s.actualGear === 0 ? 0.72 : 1.0;
      const basePreSpool = Math.min(0.06, Math.max(0, s.rpm / Math.max(1, spoolThreshold)) * 0.06);
      const fullCap = isTwinTurbo
        ? 0.54 * rpmFlow + 0.46 * secondaryTurboKick
        : Math.pow(rpmFlow, 1.12);
      const targetSpool =
        effectiveThrottle > 0.05
          ? Math.min(
              1,
              Math.pow(effectiveThrottle, 0.78) * (basePreSpool + (1 - basePreSpool) * fullCap) * inLoadMult
            )
          : 0;

      // Real turbo lag: low exhaust energy spools slowly at low RPM, accelerates rapidly once turbine hits boost
      const flowBuild = 0.22 + 0.78 * Math.max(rpmFlow, s.turboSpool);
      const gearLoadSpoolMult = s.actualGear > 0 ? 1.0 : 0.72;
      const spoolRate =
        targetSpool > s.turboSpool
          ? (1.15 + flowBuild * 2.55) * gearLoadSpoolMult * specs.tuning.spoolRateMult
          : 1.65;
      s.turboSpool = Math.max(
        0,
        Math.min(1, prev.turboSpool + (targetSpool - prev.turboSpool) * Math.min(1, spoolRate * clampedDt))
      );

      const hiBoostMult =
        s.brandModeActive &&
        (specs.id === '2JZ-GTE' || specs.id === 'VR38-V6TT' || specs.id === 'EJ257-BOXER')
          ? 1.14
          : 1.0;
      const effectiveMaxPsi = (specs.tuning.effectiveBoostTargetPsi || specs.maxBoostPsi) * hiBoostMult;
      const isRotary2Step = specs.id === '13B-ROTARY' && s.brandModeActive && s.speedKmh < 3 && rawPedal > 0.25;
      const vacuumPsi = -9.2 - Math.min(2.6, (s.rpm / specs.redlineRpm) * 2.6);
      const maxLoadBoostPsi = isRotary2Step
        ? Math.max(8.2, effectiveMaxPsi * 0.6)
        : s.actualGear === 0
        ? effectiveMaxPsi * 0.635
        : effectiveMaxPsi;
      const positivePsi = Math.pow(isRotary2Step ? Math.max(s.turboSpool, 0.72) : s.turboSpool, 1.04) * maxLoadBoostPsi;
      const throttlePlateOpen = Math.min(1, effectiveThrottle * 2.1);
      const targetBoostPsi =
        effectiveThrottle > 0.05
          ? vacuumPsi * (1 - throttlePlateOpen) + positivePsi
          : vacuumPsi;

      const boostFollowRate = effectiveThrottle > 0.05 ? 6.5 : 16.0;
      s.turboBoostPsi = prev.turboBoostPsi + (targetBoostPsi - prev.turboBoostPsi) * Math.min(1, boostFollowRate * clampedDt);
      s.turboPeakPsi = Math.max(prev.turboPeakPsi || 0, s.turboBoostPsi);

      if (rawPedal > 0.14 && (s.turboSpool > 0.14 || s.turboBoostPsi > -1.2)) {
        s.turboSurgeArmed = true;
      }

      const throttleLiftedOffBoost =
        specs.offThrottleFlutter &&
        prev.turboSurgeArmed &&
        rawPedal < 0.08 &&
        (prev.turboSpool > 0.12 || prev.turboBoostPsi > -1.2);
      const isExplicitSurge = specs.tuning.bovStyleCode === 1;
      const bovDecayRate = isExplicitSurge ? 0.82 : 1.85;
      let nextFlutter = Math.max(turboShiftFlutterTrigger, prev.turboFlutterAmount - clampedDt * bovDecayRate);
      if (throttleLiftedOffBoost) {
        const pressureScore = (Math.max(0, prev.turboBoostPsi + 1.5) + prev.turboSpool * 6.5) / 10.5;
        const surgeStrength = Math.max(prev.turboFlutterAmount, Math.min(1, Math.max(0.48, pressureScore)));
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

    // Overrun exhaust burbles, crackles & backfire flames (when fitted in Garage)
    if (specs.tuning.crackleLevel > 0) {
      const isAggr = specs.tuning.crackleLevel === 2;
      const rpmThresh = isAggr ? 2600 : 3200;
      const inDecelWindow = rawPedal < 0.09 && s.rpm >= rpmThresh;
      const upshiftBang =
        isAggr &&
        shiftOccurred !== null &&
        shiftOccurred.to > shiftOccurred.from &&
        prev.rpm > 3600;
      if (upshiftBang) {
        exhaustPopTriggered = true;
        exhaustPopFlame = true;
      } else if (inDecelWindow) {
        const crMult = specs.tuning.crackleIntensityMult || 1.0;
        const cadenceHz = (isAggr ? 11.5 : 5.5) * crMult;
        const curBucket = Math.floor(nowSec * cadenceHz);
        const prevBucket = Math.floor((nowSec - clampedDt) * cadenceHz);
        if (curBucket !== prevBucket) {
          const hash = Math.abs(Math.sin(curBucket * 78.233 + s.rpm * 0.017) * 43758.5453) % 1;
          const fireChance = Math.min(0.95, (isAggr ? 0.72 : 0.44) * crMult);
          if (hash < fireChance) {
            exhaustPopTriggered = true;
            exhaustPopFlame = isAggr && (hash < Math.min(0.75, 0.42 * crMult) || s.rpm > 4500);
          }
        }
      }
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
      const lockShiftReady =
        !shiftActive ||
        (s.shiftBlendProgress >= 0.72 &&
          s.throttle <= 0.25 &&
          s.actualGear >= (isAt6 ? 4 : 3));
      if (isCvt) {
        const cvtCanLock =
          s.actualGear > 0 &&
          s.speedKmh > 18 &&
          s.brake < 0.05 &&
          s.coolantTempC > 15 &&
          !shiftActive &&
          !isSpinningWheels;
        if (cvtCanLock) {
          // Toyota Super CVT-i engages flex-lockup (~92%+) even at full throttle above 18 km/h
          // so push-belt pulleys transfer peak power cleanly without wasting RPM in converter slip
          lockupTarget = s.throttle <= 0.65 ? 1 : 0.92;
        }
      } else if (isAt6) {
        const at6EffSpd = s.speedKmh * transferRangeMult;
        const at6CanLock =
          ((s.actualGear >= 5 && at6EffSpd > 40) ||
            (s.actualGear === 4 && at6EffSpd > 40) ||
            (s.actualGear === 3 && at6EffSpd > 48)) &&
          s.brake < 0.05 &&
          s.coolantTempC > 15 &&
          lockShiftReady &&
          !isSpinningWheels;
        if (at6CanLock) {
          // Stay locked on coast/feather cruise (<=10% gas), smoothly release lockup between
          // 10%-36% pedal so RPM rises naturally from TC fluid slip without needing a downshift
          const pedalUnlock = Math.max(0, Math.min(1, (s.throttle - 0.10) / 0.26));
          lockupTarget = 1 - pedalUnlock;
        }
      } else {
        const at4CanLock =
          ((s.actualGear === 4 && s.speedKmh > 40) ||
            (s.actualGear === 3 && s.speedKmh > 48)) &&
          s.brake < 0.05 &&
          s.coolantTempC > 15 &&
          lockShiftReady &&
          !isSpinningWheels;
        if (at4CanLock) {
          // Stay locked during coast/feather cruise (<=10% gas); smoothly release lockup
          // between 10%-36% pedal so RPM rises cleanly from converter slip without downshifting
          const pedalUnlock = Math.max(0, Math.min(1, (s.throttle - 0.10) / 0.26));
          lockupTarget = 1 - pedalUnlock;
        }
      }

      const lockupImpair = Math.max(0, 1 - rawTransSlipBase * 1.45 - (prev.transOverheated ? 0.3 : 0));
      lockupTarget *= lockupImpair;
      const prevBlend = prev.torqueConverterLockupBlend ?? 0;
      const lockupSlewRate =
        lockupTarget > prevBlend
          ? isCvt
            ? 3.0
            : s.throttle <= 0.12
            ? 3.6
            : 2.6
          : s.brake > 0.05
          ? 3.8
          : 5.2;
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
      s.transSlipAmount = 0;
      s.isCreeping = false;
      const freeRevPowerCap = Math.min(1, healthPenalty * breathingPowerMult * (0.85 + 0.15 * misfireTorqueMult));
      const throttleRevTarget =
        targetIdleRpm +
        Math.pow(s.throttle, 0.96) * (specs.fuelCutRpm - targetIdleRpm) * Math.max(0.55, freeRevPowerCap);
      const isStartFlaring = s.startupFlareTimer > 0;
      const isNeutralUnloading = s.neutralUnloadFlare > 60 && s.throttle < 0.05;
      const freeRevTarget = isStartFlaring
        ? Math.max(throttleRevTarget, s.startupFlarePeakRpm + idleHuntRpm * 0.65)
        : throttleRevTarget;
      const revMult = isStartFlaring ? 1.0 : specs.tuning.revSpeedMult || 1.0;
      // Slow, progressive condition-driven climb from crank RPM up toward flare/idle (driver pedal speeds climb)
      const catchQual = s.startupCatchQuality ?? 1;
      const startupClimbBaseRate = specs.isRotary
        ? 1.45 + catchQual * 1.45
        : isDiesel
        ? 1.05 + catchQual * 1.05
        : 1.12 + catchQual * 1.18;
      const startupClimbRate =
        startupClimbBaseRate *
          (0.68 + 0.32 * thermalWarmth) *
          Math.max(0.55, 1 - coldOilPenalty * 0.25 - fuelFault * 0.22 - airFault * 0.15) +
        s.throttle * 2.1;
      const startupMaxSlew =
        (specs.isRotary
          ? 760 + catchQual * 980
          : isDiesel
          ? 480 + catchQual * 620
          : 520 + catchQual * 780) *
          (0.70 + 0.30 * thermalWarmth) +
        s.throttle * 2400;
      const revUpRate =
        (isStartFlaring
          ? startupClimbRate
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
          : 2.2) *
        revMult *
        (s.misfireActive ? (isStartFlaring ? 0.48 : 0.58) : 1.0);
      const baseRevDownRate =
        (specs.isRotary || specs.isVtec || specs.isItb
          ? 2.9
          : isTwinTurbo || specs.isV8
          ? specs.isDiesel
            ? 1.65
            : 2.5
          : isDiesel
          ? 1.8
          : isNeutralUnloading
          ? 2.6
          : 1.95) * revMult;
      const revDownRate =
        isManual && !isClutchManual && s.speedKmh > 6
          ? 1.15
          : s.acClutchImpulseRpm < -10
          ? Math.max(baseRevDownRate, 5.2)
          : baseRevDownRate;
      const maxUpSlewPerSec =
        (isStartFlaring
          ? startupMaxSlew
          : specs.isRotary
          ? 7200
          : specs.isVtec || specs.isItb
          ? 6400
          : isTwinTurbo || (specs.isV8 && !specs.isDiesel)
          ? 5400
          : isDiesel
          ? 2900
          : 4100) * revMult;
      if (acCompressorEvent === 'ENGAGE' && !isStartFlaring && s.rpm > 520) {
        s.rpm = Math.max(470, s.rpm - 55);
      }
      const rawStep =
        (freeRevTarget - s.rpm) *
        Math.min(1, (freeRevTarget > s.rpm ? revUpRate : revDownRate) * clampedDt);
      const cappedStep =
        rawStep > 0 ? Math.min(rawStep, maxUpSlewPerSec * clampedDt) : rawStep;
      s.rpm += cappedStep;

      if (
        specs.hasCarbChoke &&
        s.throttle < 0.08 &&
        ((s.coldStallTimer > 0 && carbChokeShortfall > 0.35 && Math.sin(nowSec * 5.7) > 0.88 && s.rpm < specs.warmIdleRpm * 0.78) ||
          (carbHotOverChoke > 0.82 && Math.sin(nowSec * 4.3) > 0.90) ||
          s.rpm < 340)
      ) {
        s.isRunning = false;
        s.rpm = 0;
        s.coldStallTimer = 0;
        s.startupRoughTimer = 0;
        s.shiftShock = -0.35;
        s.lastEventMessage =
          carbChokeShortfall > 0.3
            ? 'Cold stall — Engage Choke & kick!'
            : carbHotOverChoke > 0.5
            ? 'Too rich — Turn Choke OFF'
            : 'Cold idle stalled — Blip throttle slightly';
      } else if (
        !isStartFlaring &&
        s.startupFlareTimer <= 0 &&
        s.idleInstability > 0.46 &&
        s.throttle < 0.05 &&
        s.rpm < 420
      ) {
        s.isRunning = false;
        s.rpm = 0;
        s.startupRoughTimer = 0;
        s.shiftShock = -0.35;
        s.lastEventMessage =
          catchQual < 0.28 ? 'Weak catch stalled engine' : 'Rough idle stalled engine';
      }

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
        // Neutral (N): coasts under aero drag, true speed-dependent rolling resistance, foot brake with ABS, and parking brake
        const loadedNeutralMassKg = specs.vehicleMassKg + 75;
        const speedMs = s.speedKmh / 3.6;
        const aeroDragN = 0.5 * 1.225 * specs.aeroCdA * speedMs * speedMs;
        const rollingC = 0.012 + Math.abs(s.speedKmh) * 0.000045;
        const rollingDragN = loadedNeutralMassKg * 9.81 * rollingC;
        const maxBrakeTractionN = loadedNeutralMassKg * 9.81 * effectiveMu * 1.04;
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

        const brakeEffMassKg = loadedNeutralMassKg * 1.035;
        const netDecelMs2 = (aeroDragN + rollingDragN + effectiveBrakeN) / brakeEffMassKg;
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
      const isExoticDct = specs.id === '1LR-V10' || specs.id === 'F140-V12';
      const launchStall = isExoticDct ? 4400 : isDsg ? 1680 : specs.stallRpm;
      const launchFadeSpeed = isExoticDct ? 42 : isDsg ? 14 : isCvt ? 24 : 55;
      const launchBlend = Math.max(0, Math.min(1, 1 - s.speedKmh / launchFadeSpeed));
      const rawSlipRatio = s.rpm > 100 ? Math.max(0, Math.min(1, 1 - turbineRpm / Math.max(1, s.rpm))) : 1;
      const slipRatio = isManual ? 0 : isDsg ? rawSlipRatio * (shiftActive ? (isExoticDct ? 0.18 : 0.55) : launchBlend * (isExoticDct ? 0.22 : 0.45)) : rawSlipRatio * (1 - s.torqueConverterLockupBlend * 0.9);
      s.torqueConverterSlip = isManual ? (s.speedKmh < 12 && isThrottlePressed ? 0.35 : 0) : Math.max(isDsg ? 0 : 0.02, slipRatio);

      // Fluid torque converter stator multiplication (active below ~0.85 coupling speed ratio)
      // Conservation of angular momentum: T_out = T_in * TR * (1 - fluidChurnLoss);
      // the geometric speed-ratio power loss (1 - SR) is already captured by omega_turbine < omega_engine.
      const statorSlip = Math.max(0, (slipRatio - 0.15) / 0.85);
      const tcMultiplication = isManual
        ? 1.0
        : isDsg
        ? 1.0 + 0.08 * launchBlend
        : 1.0 + 0.84 * Math.pow(statorSlip, 1.15);
      const tcFluidEff = isManual
        ? 1.0
        : isDsg
        ? 1.0 - Math.min(0.03, slipRatio * 0.06)
        : 1.0 - (1 - s.torqueConverterLockupBlend) * (0.025 + Math.min(0.045, slipRatio * 0.07));
      const effectiveTcMult = tcMultiplication * tcFluidEff;

      const isAmtOrManual = isManual || isSemiMultiAt;
      // Automatic/CVT/DSG creep below ~7-8.4 km/h; manuals and 12/16-speed dry-clutch AMTs do NOT creep unless throttled
      const creepCapKmh = isAmtOrManual
        ? 0
        : isReverse
        ? 6.6 + (coldIdleBoost / 1200) * 2.2
        : (isDsg ? 7.2 : 8.4) + (coldIdleBoost / 1200) * 3.2;

      const baseCreepTorque = specs.isV8 ? 78 : isDsg ? 48 : 42;
      const idleCreepTorque =
        !isAmtOrManual && !isThrottlePressed && s.speedKmh < creepCapKmh && s.brake < 0.08 && !s.parkingBrake
          ? (1 + (coldIdleBoost / 1200) * 0.45) * baseCreepTorque * Math.max(0, 1 - s.speedKmh / (creepCapKmh + 0.5))
          : 0;

      // Momentary clutch/torque handoff cut on gear changes (preserved on high-RPM standstill N-drop launch slams)
      const isRollingRevMatchPass = !isClutchManual && s.speedKmh > 8;
      const isLaunchSlam =
        !isRollingRevMatchPass &&
        ((prev.launchShockNm ?? 0) > 12 ||
          (prev.actualGear === 0 && s.actualGear === 1 && s.speedKmh <= 8 && prev.rpm > 1950));
      const hGateRevMatchShift = isManual && !isClutchManual && shiftActive && s.actualGear > 0 && s.speedKmh > 6;
      const ectShiftTrim = isLaunchSlam
        ? 1.0
        : hGateRevMatchShift
        ? s.shiftBlendProgress < 0.65
          ? 0.14
          : 0.14 + ((s.shiftBlendProgress - 0.65) / 0.35) * 0.86
        : isManual
        ? shiftActive
          ? 0.22
          : 1.0
        : isDsg
        ? shiftActive
          ? 0.80
          : 1.0
        : isAt6
        ? shiftActive
          ? 0.74
          : 1.0
        : shiftActive
        ? 0.68
        : 1.0;

      // Forward-gear ECU rev limiter (bypass cut when manual clutch is floored so free-rev behaves cleanly)
      const forwardLimitRpm =
        specs.id === 'VR38-V6TT' && !specs.tuning.isModified && s.manualLockGear === null
          ? specs.redlineRpm
          : specs.fuelCutRpm;
      const maxDriveRpm = isManualClutchActive && clutchCoupling < 0.25 ? s.rpm : Math.max(s.rpm, turbineRpm);
      const gearTorqueCut =
        s.actualGear > 0
          ? Math.max(0, Math.min(1, (forwardLimitRpm - maxDriveRpm) / 90))
          : 1;

      const icSprayTorqueMult = specs.id === 'EJ257-BOXER' && s.brandModeActive ? 1.06 : 1.0;
      const wotTorqueNm = Math.max(
        isBike ? 2 : 40,
        getWotTorqueNm(s.rpm, specs, s.turboBoostPsi, mods) * icSprayTorqueMult - s.acLoadNm
      );
      const vtecLowCamMult =
        specs.isVtec && s.rpm >= specs.vtecCrossoverRpm && !s.vtecEngaged ? 0.84 : 1.0;
      const throttleLoadFactor = Math.pow(effectiveThrottle, isManual ? 0.82 : isDsg ? 0.76 : 0.64);
      const throttleTorque = isThrottlePressed
        ? throttleLoadFactor *
          wotTorqueNm *
          vtecLowCamMult *
          healthPenalty *
          breathingPowerMult *
          misfireTorqueMult *
          ectShiftTrim *
          gearTorqueCut
        : 0;
      // Progressive clutch friction torque transfer (no abrupt slip-spike surge on pull-away)
      const activeTransSlip = Math.min(
        1,
        rawTransSlipBase * (isThrottlePressed ? 0.35 + effectiveThrottle * 0.65 : 0.14)
      );
      s.transSlipAmount = activeTransSlip;
      const engineTorque =
        Math.max(idleCreepTorque, throttleTorque) *
        clutchCoupling *
        Math.max(0.28, 1 - activeTransSlip * 0.58);

      // Target engine RPM calculation & realistic manual driveline torsional bounce / lugging
      const prevBiteFrac = isManualClutchActive
        ? Math.max(0, Math.min(1, (0.82 - prev.clutch) / 0.64))
        : 1;
      const prevClutchCoupling = isManualClutchActive
        ? prevBiteFrac * prevBiteFrac * (3 - 2 * prevBiteFrac)
        : 1;
      const dThrottle = s.throttle - prev.throttle;
      const dClutch = clutchCoupling - prevClutchCoupling;

      let oscRpm = prev.drivelineOscRpm ?? 0;
      let oscVel = prev.drivelineOscVel ?? 0;
      let manualLugLevel = 0;

      if (isManual && s.actualGear !== 0 && clutchCoupling > 0.28) {
        const gearAbs = Math.abs(s.actualGear);
        const gearElasticity =
          gearAbs === 1
            ? 1.0
            : s.actualGear === -1
            ? 0.85
            : gearAbs === 2
            ? 0.54
            : gearAbs === 3
            ? 0.28
            : 0.14;
        const omega = gearAbs <= 1 ? 21.5 : gearAbs === 2 ? 18.5 : 16.0;
        const zeta = gearAbs <= 1 ? 0.105 : gearAbs === 2 ? 0.145 : 0.19;

        if (!shiftActive && s.speedKmh > 0.8) {
          // 1) Sudden throttle lift-off reverse driveline lash -> elastic RPM bounce (3-5 cycles)
          if (dThrottle < -0.003 && turbineRpm > 740) {
            const liftRate = Math.abs(dThrottle) / clampedDt;
            const fastLiftFactor = Math.min(1, Math.max(0, (liftRate - 0.32) / 1.5));
            const rpmScale = 12800 + Math.min(4800, turbineRpm * 0.85);
            oscVel += dThrottle * gearElasticity * fastLiftFactor * rpmScale * clutchCoupling;
          }

          // 2) Throttle tip-in wind-up surge/jerk in 1st & 2nd gear
          if (dThrottle > 0.003) {
            const tipRate = dThrottle / clampedDt;
            const fastTipFactor = Math.min(1, Math.max(0, (tipRate - 0.35) / 1.4));
            oscVel += dThrottle * gearElasticity * fastTipFactor * 9600 * clutchCoupling;
          }

          // 3) 1st-gear low-speed launch/feathering kangaroo jerk before stabilizing above ~18 km/h
          if (
            s.actualGear === 1 &&
            s.speedKmh > 1.1 &&
            s.speedKmh < 18.0 &&
            clutchCoupling > 0.45 &&
            s.throttle > 0.03 &&
            s.throttle < 0.46
          ) {
            const kangarooFade = Math.max(0, 1 - Math.max(0, s.speedKmh - 8.5) / 9.5);
            if (Math.abs(oscRpm) < 175) {
              oscVel += Math.sin(nowSec * omega) * kangarooFade * 2250 * clampedDt;
            }
          }
        }

        // 4) Clutch bite release mismatch shudder
        if (dClutch > 0.015 && Math.abs(s.rpm - turbineRpm) > 150 && s.speedKmh > 0.4) {
          const mismatch = Math.max(-2200, Math.min(2200, s.rpm - turbineRpm));
          oscVel += mismatch * dClutch * 4.4 * gearElasticity;
        }

        // Sub-stepped harmonic oscillator for crisp, rock-solid multi-cycle RPM bounce
        const subDt = clampedDt * 0.5;
        for (let stepIdx = 0; stepIdx < 2; stepIdx++) {
          const accel = -omega * omega * oscRpm - 2 * zeta * omega * oscVel;
          oscVel += accel * subDt;
          oscRpm += oscVel * subDt;
        }
        oscRpm = Math.max(-520, Math.min(520, oscRpm));

        // High-gear low-speed engine lugging detection (gears 2..6 below smooth torque threshold)
        const lugCeilRpm =
          (isDiesel ? 1050 : 940) + (Math.max(1, s.actualGear) - 1) * (isDiesel ? 165 : 210);
        if (
          s.actualGear >= 2 &&
          clutchCoupling > 0.52 &&
          turbineRpm < lugCeilRpm &&
          !shiftActive
        ) {
          const rpmDeficit = Math.max(
            0,
            Math.min(1, (lugCeilRpm - turbineRpm) / Math.max(380, lugCeilRpm * 0.48))
          );
          const gearScale = Math.min(1.22, 0.68 + (s.actualGear - 2) * 0.16);
          const loadScale = 0.34 + Math.pow(Math.max(0, effectiveThrottle), 0.65) * 0.96;
          const rawLug = Math.min(1, rpmDeficit * gearScale * loadScale * clutchCoupling);
          const prevLug = prev.manualLugLevel ?? 0;
          const lugRate = rawLug > prevLug ? 7.5 : 5.5;
          manualLugLevel = prevLug + (rawLug - prevLug) * Math.min(1, lugRate * clampedDt);
        } else {
          manualLugLevel = (prev.manualLugLevel ?? 0) * Math.exp(-9.0 * clampedDt);
        }
      } else {
        oscRpm *= Math.exp(-12.0 * clampedDt);
        oscVel *= Math.exp(-14.0 * clampedDt);
        manualLugLevel = (prev.manualLugLevel ?? 0) * Math.exp(-9.0 * clampedDt);
      }

      if (Math.abs(oscRpm) < 0.4 && Math.abs(oscVel) < 4) {
        oscRpm = 0;
        oscVel = 0;
      }
      if (manualLugLevel < 0.01) manualLugLevel = 0;
      s.drivelineOscRpm = oscRpm;
      s.drivelineOscVel = oscVel;
      s.manualLugLevel = manualLugLevel;

      const lugFreqHz = Math.max(
        3.6,
        Math.min(14.0, (Math.max(350, s.rpm) / 60) * (isDiesel || specs.isV8 ? 0.45 : 0.38))
      );
      const lugChugWave = Math.sin(nowSec * Math.PI * 2 * lugFreqHz);
      const lugSubWave = Math.sin(nowSec * Math.PI * 2 * lugFreqHz * 0.5 + 0.9);
      const lugTorqueChop =
        manualLugLevel > 0.05 ? 1 - manualLugLevel * 0.28 * (0.5 + 0.5 * lugChugWave) : 1.0;

      const stallTarget = launchStall + effectiveThrottle * (isDsg ? 380 : 420);
      const isManualLowGate = isManual || isDsg || s.gearSelector === '2' || s.gearSelector === 'L';
      const isOverRevMomentum = turbineRpm > specs.redlineRpm - 300;
      let targetEngineRpm = targetIdleRpm;
      const clutchFreeRevRpm = isThrottlePressed
        ? targetIdleRpm + Math.pow(effectiveThrottle, 0.85) * (specs.fuelCutRpm - targetIdleRpm)
        : targetIdleRpm;
      let manualStallDragging = false;

      if (isManual) {
        const highGearStallThrottleMax = s.actualGear >= 3 ? 0.34 : 0.12;
        const stallThreshRatio = s.actualGear >= 3 ? 0.44 : 0.36;
        if (isManualClutchActive && clutchCoupling < 0.96) {
          // Manual Clutch depressed or at bite point: preserve flywheel momentum smoothly across the bite zone
          const effectiveSlipLock = Math.pow(clutchCoupling, 1.35);
          const slipWeight = 1 - effectiveSlipLock;
          const engagedTarget =
            isThrottlePressed && s.speedKmh < 24 && turbineRpm < 2800
              ? Math.max(
                  turbineRpm,
                  targetIdleRpm +
                    Math.max(0, 1 - s.speedKmh / 24) *
                      Math.pow(effectiveThrottle, 0.72) *
                      (isDiesel ? 1650 : 2400)
                )
              : Math.max(targetIdleRpm, turbineRpm);
          targetEngineRpm =
            engagedTarget * effectiveSlipLock +
            clutchFreeRevRpm * slipWeight +
            oscRpm * effectiveSlipLock;
        } else if (shiftActive) {
          if (!isClutchManual && s.actualGear > 0 && s.speedKmh > 6) {
            // Simple H-Gate & Paddle auto-rev-match: smoothly blips UP on downshifts and glides DOWN on upshifts
            const liveGearTargetRpm =
              wheelRpm * (activeRatios[s.actualGear] || 0) * specs.finalDrive * transferRangeMult;
            const matchedShiftRpm = Math.max(
              targetIdleRpm,
              liveGearTargetRpm > specs.fuelCutRpm + 150
                ? liveGearTargetRpm
                : Math.min(specs.fuelCutRpm - 160, liveGearTargetRpm)
            );
            targetEngineRpm = matchedShiftRpm;
          } else {
            targetEngineRpm = isThrottlePressed
              ? Math.max(turbineRpm, Math.min(specs.fuelCutRpm - 300, s.rpm + 220))
              : Math.max(targetIdleRpm, turbineRpm);
          }
        } else if (
          isClutchManual &&
          clutchCoupling >= 0.92 &&
          turbineRpm < targetIdleRpm * stallThreshRatio &&
          effectiveThrottle < highGearStallThrottleMax &&
          s.startupFlareTimer <= 0
        ) {
          // Manual stall condition in full Clutch Pedal mode when speed/gear cannot sustain idle
          manualStallDragging = true;
          targetEngineRpm = Math.max(120, turbineRpm + manualLugLevel * lugChugWave * 32);
        } else if (
          isThrottlePressed &&
          s.speedKmh < 24 &&
          turbineRpm < 2700 &&
          (s.actualGear === 1 || (!isClutchManual && s.actualGear === 2))
        ) {
          // Smooth low-speed launch modulation scaled naturally by engine rev ceiling without abrupt RPM snap
          const clutchSlipBlend = Math.max(0, Math.min(1, 1 - s.speedKmh / 24));
          const revSpanScale = Math.max(0, Math.min(1, (specs.redlineRpm - 5500) / 3500));
          const gasLaunchSlip = isDiesel ? 1600 : 2150 + revSpanScale * 1550;
          const launchTarget =
            targetIdleRpm + Math.pow(effectiveThrottle, 0.72) * gasLaunchSlip;
          targetEngineRpm =
            Math.max(turbineRpm, targetIdleRpm + clutchSlipBlend * (launchTarget - targetIdleRpm)) +
            oscRpm * clutchCoupling;
        } else {
          const lugChugRpm = manualLugLevel * (lugChugWave * 68 + lugSubWave * 36);
          targetEngineRpm = Math.max(
            targetIdleRpm * (1 - manualLugLevel * 0.22),
            turbineRpm + oscRpm * clutchCoupling + lugChugRpm
          );
        }
      } else if (isDsg) {
        const isLfaLaunch = specs.id === '1LR-V10';
        const isFerrariLaunch = specs.id === 'F140-V12';
        const isExoticLaunch = isLfaLaunch || isFerrariLaunch;
        const gtrLaunchControl =
          specs.id === 'VR38-V6TT' && s.brandModeActive && s.speedKmh < 3 && s.brake > 0.15 && isThrottlePressed;
        const exoticLaunchHold =
          isExoticLaunch && s.speedKmh < 3 && s.brake > 0.15 && isThrottlePressed;
        const exoticLaunchTarget = isLfaLaunch
          ? s.brandModeActive || s.gearSelector === 'S'
            ? 5600
            : 4600
          : s.brandModeActive || s.gearSelector === 'S'
          ? 5200
          : 4400;
        const dsgSlipRpm = gtrLaunchControl
          ? Math.max(0, 4050 - turbineRpm) * effectiveThrottle
          : exoticLaunchHold
          ? Math.max(0, exoticLaunchTarget - turbineRpm) * effectiveThrottle
          : isExoticLaunch && isThrottlePressed && s.speedKmh < launchFadeSpeed && s.actualGear === 1
          ? launchBlend * Math.pow(effectiveThrottle, 0.72) * Math.max(0, exoticLaunchTarget - turbineRpm)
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
        const throttleLoad = Math.pow(Math.max(0, (effectiveThrottle - 0.06) / 0.94), 0.78);
        const stallScale = (specs.stallRpm || 2200) / 2200;
        const unlockedConverterCeiling = (1760 + throttleLoad * 960) * stallScale;
        const fluidFlare = !isCvt
          ? Math.max(0, unlockedConverterCeiling - turbineRpm) * (0.55 + 0.45 * throttleLoad)
          : 0;
        const highSpeedSlip =
          Math.min(1, Math.max(0, effectiveThrottle - 0.05) * 1.45) *
          (220 + effectiveThrottle * 240) *
          speedCoupling;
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
        // Follow active shift ratio sweep during gear changes & lock cleanly onto 1:1 turbine RPM when converter locks
        const lockBlendCoast = Math.max(
          s.torqueConverterLockupBlend,
          shiftActive ? 0.65 : 0
        );
        const coastRoadRpm =
          unlockedCoast + lockBlendCoast * (turbineRpm - unlockedCoast);
        targetEngineRpm = Math.max(targetIdleRpm, coastRoadRpm);
      } else {
        const manualFluidDrop = isManualLowGate || isOverRevMomentum ? 0 : Math.min(170, turbineRpm * 0.14);
        targetEngineRpm = Math.max(targetIdleRpm, turbineRpm - manualFluidDrop);
      }

      // Worn clutch / low trans fluid / overheated ATF causes strong RPM flare above turbine speed under torque
      if (s.transSlipAmount > 0.04 && isThrottlePressed) {
        const flareBonusRpm = s.transSlipAmount * (680 + effectiveThrottle * 2450) * (isCvt ? 0.65 : 1.0);
        targetEngineRpm = Math.max(targetEngineRpm, turbineRpm + flareBonusRpm);
      }

      // Smoothly couple engine RPM with flywheel & transmission inertia (no instant needle snaps)
      const isStartFlaringGear = s.startupFlareTimer > 0;
      const catchQualGear = s.startupCatchQuality ?? 1;
      const inGearAcDipRpm =
        !manualStallDragging && !isStartFlaringGear && s.acClutchImpulseRpm < -5
          ? s.acClutchImpulseRpm * 0.55
          : 0;
      const effectiveTargetRpm = isStartFlaringGear
        ? Math.max(targetEngineRpm, s.startupFlarePeakRpm + idleHuntRpm * 0.65)
        : Math.max(
            manualStallDragging ? 110 : s.idleInstability > 0.36 ? 240 : 430,
            targetEngineRpm + inGearAcDipRpm
          );
      const gearStartClimbRate =
        (1.08 + catchQualGear * 1.15) * (0.7 + 0.3 * thermalWarmth) + s.throttle * 1.9;
      const gearStartMaxSlew =
        (520 + catchQualGear * 780) * (0.7 + 0.3 * thermalWarmth) + s.throttle * 2200;
      const baseCoupleRate = isStartFlaringGear
        ? gearStartClimbRate
        : manualStallDragging
        ? 3.8
        : isManual
        ? !isClutchManual && shiftActive && s.actualGear > 0 && s.speedKmh > 6
          ? specs.isRotary || specs.isVtec || specs.isItb
            ? 14.0
            : 11.5
          : isClutchManual && clutchCoupling < 0.25
          ? 3.8
          : shiftActive
          ? 4.6
          : isClutchManual && (clutchCoupling < 0.94 || s.speedKmh < 24)
          ? 1.9 + clutchCoupling * 2.7
          : !isClutchManual && s.speedKmh < 22
          ? 4.2
          : 10.2
        : isBraking && !isThrottlePressed && !isOverRevMomentum
        ? 2.6
        : shiftActive
        ? specs.id === 'F140-V12'
          ? 24.0
          : specs.id === '1LR-V10'
          ? 18.0
          : 3.8
        : isCvt && isThrottlePressed
        ? 3.4
        : turbineRpm > s.rpm + 400
        ? 4.6
        : effectiveTargetRpm > s.rpm + 120 && isThrottlePressed
        ? specs.id === '1LR-V10' || specs.id === 'F140-V12'
          ? 11.5
          : !isCvt && !isDsg && s.rpm < launchStall + 450
          ? 7.2
          : 4.0
        : s.torqueConverterLockupBlend > 0.7
        ? 5.2
        : 2.5;
      const flywheelBreakawaySoften =
        (prev.launchShockNm ?? 0) > 20 ||
        (isManualClutchActive && prevClutchCoupling < 0.48 && clutchCoupling >= 0.42 && prev.rpm > 2050);
      const rawCoupleRate =
        !manualStallDragging && s.acClutchImpulseRpm < -10
          ? Math.max(baseCoupleRate, 5.2)
          : baseCoupleRate;
      const coupleRate = flywheelBreakawaySoften ? Math.min(rawCoupleRate, 3.6) : rawCoupleRate;
      if (acCompressorEvent === 'ENGAGE' && !manualStallDragging && !isStartFlaringGear && s.rpm > 520) {
        s.rpm = Math.max(470, s.rpm - 50);
      }
      const gearRpmStep = (effectiveTargetRpm - s.rpm) * Math.min(1, coupleRate * clampedDt);
      const maxGearSlew = isStartFlaringGear
        ? gearStartMaxSlew * clampedDt
        : (specs.id === '1LR-V10' || specs.id === 'F140-V12'
            ? 12500
            : specs.redlineRpm > 7500
            ? 6800
            : 5400) *
          (specs.tuning.revSpeedMult || 1.0) *
          clampedDt;
      s.rpm += gearRpmStep > 0 ? Math.min(gearRpmStep, maxGearSlew) : gearRpmStep;

      if (manualStallDragging && s.rpm < 280) {
        s.isRunning = false;
        s.rpm = 0;
        s.startupRoughTimer = 0;
        s.shiftShock = -0.58;
        s.lastEventMessage = 'Engine stalled — press Clutch or shift N';
      } else if (
        !isStartFlaringGear &&
        s.startupFlareTimer <= 0 &&
        s.idleInstability > 0.48 &&
        s.throttle < 0.05 &&
        s.rpm < 420
      ) {
        s.isRunning = false;
        s.rpm = 0;
        s.startupRoughTimer = 0;
        s.shiftShock = -0.35;
        s.lastEventMessage =
          catchQualGear < 0.28 ? 'Weak catch stalled engine' : 'Rough idle stalled engine';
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
      const isAwdTraction =
        (specs.hasTransferCase && s.transferCaseMode !== '2H') || specs.driveLayout === 'AWD';
      const isFwdOnly = specs.driveLayout === 'FWD' && !isAwdTraction;

      // Real SAE crank-to-wheel drivetrain mechanical efficiency (gear mesh, diff, half-shafts, oil pump & CVT belt friction)
      const isOnDemandAtcStandby = specs.diffLockLabel === '4WD LOCK' && !s.diffLocked;
      const awdParasiticLoss = isAwdTraction ? (isOnDemandAtcStandby ? 0.018 : 0.032) : 0;
      const isExoticTransaxle = specs.id === '1LR-V10' || specs.id === 'F140-V12';
      const drivetrainEff = isManual
        ? 0.895 - awdParasiticLoss
        : isExoticTransaxle
        ? 0.935 - awdParasiticLoss
        : isDsg
        ? 0.88 - awdParasiticLoss
        : isCvt
        ? 0.795 + s.torqueConverterLockupBlend * 0.025 - awdParasiticLoss
        : 0.855 + s.torqueConverterLockupBlend * 0.02 - awdParasiticLoss;

      const oscWheelForceN =
        isManual && s.actualGear !== 0 && !shiftActive && s.speedKmh > 0.8
          ? Math.max(-2400, Math.min(2400, (oscRpm / 220) * (Math.abs(s.actualGear) === 1 ? 1.0 : 0.5) * clutchCoupling * 740))
          : 0;

      // Flywheel / Neutral-Drop / Brake-Torque Launch Shock (transient kinetic impulse on high-RPM release, NOT continuous)
      const targetGearRatio = Math.max(0.5, activeRatios[Math.max(1, s.actualGear)] || 1);
      const gearEngagedFrac = s.actualGear > 0 ? Math.min(1, ratio / targetGearRatio) : 0;
      const shockDecayRate = s.brake > 0.25 ? 8.5 : s.throttle < 0.18 && rawPedal < 0.18 ? 6.5 : 2.95;
      let launchShockNm =
        gearEngagedFrac < 0.65 && (prev.launchShockNm ?? 0) > 10
          ? (prev.launchShockNm ?? 0)
          : (prev.launchShockNm ?? 0) * Math.exp(-shockDecayRate * clampedDt);
      if (launchShockNm < 0.5) launchShockNm = 0;

      if (s.isRunning && s.actualGear > 0 && s.actualGear <= 2 && s.speedKmh < 30 && !s.parkingBrake) {
        const roadSyncRpm = chassisWheelRpm * targetGearRatio * specs.finalDrive * transferRangeMult;
        const clutchDumped =
          isManualClutchActive && prevClutchCoupling < 0.48 && clutchCoupling >= 0.42 && prev.rpm > 2050;
        const neutralDropped =
          prev.actualGear === 0 &&
          s.actualGear === 1 &&
          s.speedKmh < 10 &&
          prev.rpm > 2050 &&
          Math.max(rawPedal, prev.throttle) > 0.25;
        const brakeLaunched =
          prev.brake > 0.14 && s.brake <= 0.10 && s.speedKmh < 8 && prev.rpm > 1850 && Math.max(s.throttle, rawPedal) > 0.40;

        if (clutchDumped || neutralDropped || brakeLaunched) {
          const launchRpmRef = Math.max(prev.rpm, s.rpm);
          const rpmExcess = Math.max(0, launchRpmRef - Math.max(1550, roadSyncRpm));
          if (rpmExcess > 250) {
            const gearMult = s.actualGear === 1 ? 1.0 : 0.55;
            const methodMult = neutralDropped ? 1.12 : clutchDumped ? 1.06 : 0.88;
            const launchPedal = Math.max(effectiveThrottle, rawPedal);
            const rawShock = Math.min(
              195,
              (rpmExcess / 3400) * 168 * gearMult * methodMult * (0.50 + 0.50 * launchPedal)
            );
            launchShockNm = Math.max(launchShockNm, rawShock);
          }
        }
      }
      s.launchShockNm = launchShockNm;

      const effectiveLaunchRatio =
        launchShockNm > 10 && gearEngagedFrac > 0.15 ? Math.max(ratio, targetGearRatio * 0.85) : ratio;
      const driveTorqueAtWheels =
        (engineTorque * lugTorqueChop * effectiveTcMult +
          launchShockNm * Math.min(1.2, effectiveTcMult)) *
        effectiveLaunchRatio *
        specs.finalDrive *
        transferRangeMult *
        drivetrainEff;
      const wheelRadiusM = specs.tireCircumferenceM / (Math.PI * 2);
      const cargoSpec = getTruckCargoSpec(specs, settings.truckCargoLoad);
      // Real vehicle mass = curb weight + trailer/cargo payload + 75 kg driver
      const vehicleMassKg = specs.vehicleMassKg + cargoSpec.addedMassKg + 75;
      // Rotational inertia equivalent mass (Gillespie): wheels/rotors (~3.0%) + engine/flywheel/gearset scaled by G^2
      // During CVT ratio sweep (variator lengthening at near-constant engine RPM), engine flywheel angular acceleration is minimal
      const totalDriveRatio = Math.abs(effectiveLaunchRatio) * specs.finalDrive * transferRangeMult;
      const cvtFlywheelCouple = isCvt && s.cvtRatio < CVT_MAX_RATIO - 0.04 ? 0.25 : 1.0;
      const rotationalMassFactor = isExoticTransaxle
        ? 1 + 0.022 + Math.min(0.11, 0.00042 * totalDriveRatio * totalDriveRatio)
        : 1 + 0.03 + Math.min(0.22, 0.00075 * totalDriveRatio * totalDriveRatio * cvtFlywheelCouple);
      const effectiveMassKg = vehicleMassKg * rotationalMassFactor;
      const brakeEffMassKg = vehicleMassKg * 1.035;
      const rawDriveForceN = driveTorqueAtWheels / wheelRadiusM + oscWheelForceN;

      // Aerodynamic + true speed-dependent tire rolling resistance (SAE J2452)
      const speedMs = s.speedKmh / 3.6;
      const aeroDragN = 0.5 * 1.225 * (specs.aeroCdA + cargoSpec.addedAeroCdA) * speedMs * speedMs;
      const rollingC = 0.012 + Math.abs(s.speedKmh) * 0.000045;
      const rollingDragN = vehicleMassKg * 9.81 * rollingC;

      // Engine braking & semi-truck Retarder drag (decoupled smoothly when clutch pedal is depressed)
      const cvtBrakeMult =
        isCvt && s.gearSelector === 'B' ? 2.15 : isCvt && s.gearSelector === 'S' ? 1.35 : 1.0;
      const dieselExhBrakeMult =
        specs.id === 'POWERSTROKE-V8' && s.brandModeActive && s.speedKmh > (s.transferCaseMode === '4L' ? 8 : 20) ? 2.65 : 1.0;
      const semiJakeActive =
        specs.vehicleKind === 'TRUCK' &&
        specs.id !== 'POWERSTROKE-V8' &&
        (s.brandModeActive || (s.retarderStage || 0) >= 2) &&
        s.speedKmh > 12;
      const semiJakeBrakeMult = semiJakeActive ? 2.35 : 1.0;
      const engineBrakeMassScale = isBike
        ? Math.max(0.14, vehicleMassKg / 1400)
        : specs.vehicleKind === 'TRUCK'
        ? Math.min(2.6, Math.max(1.0, specs.vehicleMassKg / 3200))
        : 1.0;
      const retarderTapering =
        specs.hasRetarder && (s.retarderStage || 0) > 0 && !isThrottlePressed && s.speedKmh > 6
          ? Math.min(1, (s.speedKmh - 5) / 18) * (0.55 + 0.45 * Math.min(1, s.rpm / Math.max(1200, specs.redlineRpm)))
          : 0;
      const retarderForceN = (s.retarderStage || 0) * 6800 * retarderTapering;
      const engineBrakeN =
        (!isThrottlePressed && s.speedKmh > creepCapKmh
          ? clutchCoupling *
            (85 + Math.max(0, chassisWheelRpm * ratio * specs.finalDrive * transferRangeMult - targetIdleRpm) * (isManual || isSemiMultiAt ? 0.22 : 0.16)) *
            (ratio / 1.5) *
            transferRangeMult *
            cvtBrakeMult *
            dieselExhBrakeMult *
            semiJakeBrakeMult *
            engineBrakeMassScale
          : 0) + retarderForceN;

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
        ? Math.max(0.47, 0.59 - prevAccelGuess * 0.12)
        : isExoticTransaxle
        ? Math.min(0.71, 0.52 + prevAccelGuess * 0.17)
        : Math.min(0.61, 0.47 + prevAccelGuess * 0.13);
      const maxTractionForceN = vehicleMassKg * 9.81 * drivenAxleFrac * effectiveMu;

      // Mustang GT Factory Front Line Lock: locks front wheels stationary so rear RWD tires smoke freely!
      const isLineLockBurnout =
        specs.id === 'COYOTE-V8' &&
        s.brandModeActive &&
        s.actualGear > 0 &&
        s.speedKmh < 7 &&
        s.throttle > 0.22;
      // On FWD 2WD vehicles, pulling the handbrake locks the REAR axle only, letting front driven tires spin freely!
      const isFwdHandbrakeBurnout = isFwdOnly && s.parkingBrake && s.actualGear > 0 && s.throttle > 0.18;

      // Brake & ABS modulation
      const maxBrakeTractionN = vehicleMassKg * 9.81 * effectiveMu * 1.04;
      const effectiveMaxBrakeN = specs.maxBrakeN * cargoSpec.brakeScale;
      const serviceBrakeReqN =
        (isLineLockBurnout ? Math.max(s.brake, 0.92) : s.brake) *
        effectiveMaxBrakeN *
        (s.speedKmh > 0.1 ? 1 : 0);
      const handbrakeReqN =
        (s.parkingBrake
          ? isBike
            ? Math.max(950, effectiveMaxBrakeN * 0.65)
            : specs.vehicleKind === 'TRUCK'
            ? Math.max(18000, effectiveMaxBrakeN * 0.35)
            : 5800
          : 0) * (s.speedKmh > 0.1 ? 1 : 0);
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
      const tcsOn = specs.hasTcs && s.tcsEnabled && !isLineLockBurnout && !isFwdHandbrakeBurnout;
      const espOn = specs.hasEsp && s.espEnabled && !isLineLockBurnout && !isFwdHandbrakeBurnout;
      const prevSlip = prev.wheelSlipRatio ?? 0;

      // Realistic static breakaway vs mild kinetic drop-off: starting gently in-gear barely breaks low-power FWD tires
      // compared to high-RPM clutch/neutral drops with stored flywheel shock.
      const isOpenDiff2Wd = !specs.hasLsd && !specs.hasDiffLock && !isAwdTraction;
      const inGearAtSoftMult = !isManual && launchShockNm < 8 ? 0.95 : 0.87;
      const openDiffLaunchMult = isOpenDiff2Wd
        ? s.speedKmh < 24
          ? inGearAtSoftMult + (s.speedKmh / 24) * (0.98 - inGearAtSoftMult)
          : 0.97
        : 1.0;
      const kineticHysteresisMult = prevSlip > 0.05 ? Math.max(0.87, 1.0 - prevSlip * 0.16) : 1.0;
      const breakawayThresholdN = isFwdHandbrakeBurnout
        ? maxTractionForceN * 0.58
        : maxTractionForceN * openDiffLaunchMult * kineticHysteresisMult;

      let roadDriveForceN = rawDriveForceN;
      let nextDrivenWheelKmh = Math.max(s.speedKmh, prev.drivenWheelSpeedKmh ?? s.speedKmh);

      // Compute gear redline speed ceiling for free-spinning driven tires
      const gearMaxWheelRpm = specs.fuelCutRpm / Math.max(0.25, ratio * specs.finalDrive * transferRangeMult);
      const gearRedlineKmh = (gearMaxWheelRpm * 60 * specs.tireCircumferenceM) / 1000;

      if (
        !isReverse &&
        s.actualGear > 0 &&
        (isLineLockBurnout || isFwdHandbrakeBurnout || rawDriveForceN > breakawayThresholdN) &&
        (!s.parkingBrake || isFwdHandbrakeBurnout) &&
        (isLineLockBurnout || isFwdHandbrakeBurnout || s.brake < 0.72)
      ) {
        if (tcsOn && s.throttle > 0.05) {
          // TCS intervenes cleanly: limits excess wheel torque so tires hover near optimal ~5% slip
          s.tcsActive = true;
          roadDriveForceN = breakawayThresholdN * 0.95;
          const controlledTargetKmh = Math.min(gearRedlineKmh, s.speedKmh + 3.2 + (espOn ? 0 : 2.0));
          nextDrivenWheelKmh += (controlledTargetKmh - nextDrivenWheelKmh) * Math.min(1, 10 * clampedDt);
          if (espOn && (prevSlip > 0.10 || (settings.roadSurface !== 'DRY' && s.speedKmh > 25))) {
            s.espActive = true;
          }
        } else {
          // Pacejka tire grip: peaks near mild ~8-12% slip, drops progressively during heavy burnout slip
          const dynamicSlip = Math.max(0, Math.min(1, (nextDrivenWheelKmh - s.speedKmh) / Math.max(18, nextDrivenWheelKmh + 8)));
          const slipHookFactor =
            specs.hasDiffLock && s.diffLocked
              ? 0.99 - dynamicSlip * 0.11
              : specs.hasLsd
              ? 0.97 - dynamicSlip * 0.13
              : 0.93 - dynamicSlip * 0.16;
          roadDriveForceN = isLineLockBurnout
            ? 180
            : isFwdHandbrakeBurnout
            ? Math.min(480, maxTractionForceN * 0.12)
            : maxTractionForceN * slipHookFactor;

          const burnoutResistN =
            isLineLockBurnout || isFwdHandbrakeBurnout
              ? 420 + Math.max(0, nextDrivenWheelKmh - s.speedKmh) * 62
              : roadDriveForceN;
          const wheelNetForceN = rawDriveForceN - burnoutResistN;
          // In-gear roll-on without clutch/N launch shock builds wheelspin at a noticeably lower rate
          const inGearSpinScale =
            launchShockNm > 12 || isLineLockBurnout || isFwdHandbrakeBurnout
              ? 1.0
              : 0.34 + Math.min(0.56, launchShockNm / 22);
          const wheelInertiaEqKg =
            isLineLockBurnout || isFwdHandbrakeBurnout
              ? vehicleMassKg * 0.18
              : launchShockNm > 20
              ? vehicleMassKg * 0.165
              : vehicleMassKg * 0.28;
          const wheelAccelKmhPerSec =
            wheelNetForceN >= 0
              ? (wheelNetForceN / wheelInertiaEqKg) * 3.6 * inGearSpinScale
              : (wheelNetForceN / (vehicleMassKg * 0.28)) * 3.6;

          const spinCeiling =
            settings.removeSpeedLimiter && !is4LLowRange
              ? Math.max(s.speedKmh + 8, gearRedlineKmh * (0.48 + 0.52 * Math.max(effectiveThrottle, launchShockNm > 20 ? 0.72 : 0)))
              : Math.min(
                  topSpeed,
                  Math.max(s.speedKmh + 8, gearRedlineKmh * (0.48 + 0.52 * Math.max(effectiveThrottle, launchShockNm > 20 ? 0.72 : 0)))
                );
          nextDrivenWheelKmh = Math.max(
            s.speedKmh,
            Math.min(spinCeiling, nextDrivenWheelKmh + wheelAccelKmhPerSec * clampedDt)
          );

          // If user has ESP ON even if TCS off, ESP intervenes above 28 km/h to tame high-speed tail slip
          if (espOn && dynamicSlip > 0.18 && s.speedKmh > 28) {
            s.espActive = true;
            roadDriveForceN *= 0.82;
            nextDrivenWheelKmh -= (nextDrivenWheelKmh - s.speedKmh) * Math.min(1, 5.5 * clampedDt);
          }
        }
      } else {
        // Gradual tire hook-up recovery: driven wheel speed eases back smoothly toward road speed instead of snapping
        const offThrottleOrBrake = s.throttle < 0.08 || s.brake > 0.15;
        const hookRate = offThrottleOrBrake ? 5.6 : 2.9 + Math.max(0, 1 - s.throttle) * 2.4;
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
          netAccelMs2 = (Math.min(rawDriveForceN * 0.65, maxTractionForceN) - aeroDragN - rollingDragN) / effectiveMassKg;
        } else {
          netAccelMs2 = -(aeroDragN + rollingDragN + engineBrakeN + brakeForceN + (s.speedKmh > revMaxKmh && isThrottlePressed ? 1400 : 0)) / brakeEffMassKg;
        }
      } else {
        const creepingActive = !isManual && !isThrottlePressed && s.brake < 0.05 && !s.parkingBrake;
        if (creepingActive && s.speedKmh >= creepCapKmh - 0.3 && s.speedKmh <= creepCapKmh + 0.6) {
          netAccelMs2 = (creepCapKmh - s.speedKmh) * 0.65;
        } else {
          const netForceN = roadDriveForceN - aeroDragN - rollingDragN - engineBrakeN - brakeForceN;
          netAccelMs2 = netForceN / (brakeForceN > 50 ? brakeEffMassKg : effectiveMassKg);
        }
      }

      if ((s.brake > 0.15 || s.parkingBrake) && s.speedKmh < 1.5 && (isFwdHandbrakeBurnout || rawDriveForceN < 3800)) {
        s.speedKmh = 0;
        s.drivenWheelSpeedKmh = s.wheelSlipRatio > 0.05 || isFwdHandbrakeBurnout ? s.drivenWheelSpeedKmh : 0;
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
    const modFuelMult = specs.tuning.fuelBurnMult || 1.0;
    const faultFuelWaste =
      1 +
      airFault * 0.24 +
      ignFault * 0.16 +
      fuelFault * 0.12 +
      (1 - oilCond) * 0.08 +
      (s.misfireActive ? s.misfireIntensity * 0.28 : 0) +
      Math.min(0.25, s.transSlipAmount * 0.35);
    const boostTankAdd = hasTurbo
      ? Math.max(0, s.turboBoostPsi / (isDiesel ? 28.0 : 14.0)) *
        (specs.tuning.isSupercharged ? 0.56 : 0.68)
      : 0;
    const tankEff =
      (settings.engineVariant === '1LR-V10'
        ? 2.18
        : settings.engineVariant === 'F140-V12'
        ? 2.12
        : isCvt
        ? (s.gearSelector === 'D' ? 0.82 : 0.90) + boostTankAdd
        : specs.isRotary
        ? 1.78 + boostTankAdd * 1.15
        : specs.isV8 && !isDiesel
        ? 1.65 + boostTankAdd
        : specs.isDiesel && specs.isV8
        ? 1.15 + boostTankAdd * 0.85
        : hasTurbo && !isDiesel
        ? 1.38 + boostTankAdd
        : isDiesel
        ? 0.56 + boostTankAdd * 0.55
        : specs.isVtec || specs.isItb
        ? 1.12 + (s.vtecEngaged ? 0.24 : 0)
        : 1.0) *
      modFuelMult *
      faultFuelWaste;
    const acFuelMult = s.acCompressorEngaged ? 1.08 : 1.0;
    const crackleRpmMin = specs.tuning.crackleLevel === 2 ? 2600 : 3200;
    const crackleOverrunActive =
      specs.tuning.crackleLevel > 0 && s.throttle < 0.09 && s.rpm >= crackleRpmMin;
    const fuelBurnRate =
      ((0.00014 + (s.rpm / Math.max(3600, specs.redlineRpm)) * (0.00055 + s.throttle * 0.0018)) *
        tankEff *
        acFuelMult) +
      (crackleOverrunActive ? specs.tuning.decelCrackleFuelAdd * 0.18 : 0);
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
    s.transSlipAmount = 0;
    s.vtecEngaged = false;
    s.drivelineOscRpm = (prev.drivelineOscRpm ?? 0) * Math.exp(-12.0 * clampedDt);
    s.drivelineOscVel = (prev.drivelineOscVel ?? 0) * Math.exp(-14.0 * clampedDt);
    s.manualLugLevel = (prev.manualLugLevel ?? 0) * Math.exp(-9.0 * clampedDt);

    if (!s.isCranking) {
      const rundownRate = s.rpm > 450 ? 2200 : 140 + s.rpm * 3.6;
      s.rpm = Math.max(0, s.rpm - rundownRate * clampedDt);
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
    const modFuelMult = specs.tuning.fuelBurnMult || 1.0;
    const faultFuelWaste =
      1 +
      airFault * 0.24 +
      ignFault * 0.16 +
      fuelFault * 0.12 +
      (1 - oilCond) * 0.08 +
      (s.misfireActive ? s.misfireIntensity * 0.28 : 0) +
      Math.min(0.25, s.transSlipAmount * 0.35);
    const crackleRpmMin = specs.tuning.crackleLevel === 2 ? 2600 : 3200;
    const crackleOverrunActive =
      specs.tuning.crackleLevel > 0 && s.throttle < 0.09 && s.rpm >= crackleRpmMin;
    const dfcoCut = s.throttle < 0.03 && s.actualGear !== 0 && s.rpm > 1350 && !crackleOverrunActive;

    let dispScale = 1.0;
    if (settings.engineVariant === '2NZ-FE') {
      dispScale = 0.78 * (s.brandModeActive ? 0.91 : 1.0);
    } else if (settings.engineVariant === '1NZ-FE') {
      dispScale = 0.88;
    } else if (settings.engineVariant === '1ZZ-FE-4WD') {
      dispScale = 1.08;
    } else if (settings.engineVariant === '1AZ-FSE') {
      const cvtRangeFactor = s.gearSelector === 'S' ? 1.07 : s.gearSelector === 'B' ? 1.12 : 1.0;
      const d4CruiseBenefit = 0.74 + Math.pow(s.throttle, 1.35) * 0.28;
      dispScale = d4CruiseBenefit * cvtRangeFactor;
    } else if (settings.engineVariant === '2JZ-GTE') {
      dispScale = 1.48;
    } else if (settings.engineVariant === '2.0-TDI') {
      // High thermal efficiency direct-injection TDI diesel (~19-25 km/L cruise)
      dispScale = 0.56;
    } else if (specs.id === 'CD70-SINGLE') {
      dispScale = 0.16;
    } else if (isBike) {
      dispScale = Math.max(0.32, Math.min(0.68, specs.displacementL * 0.52));
    } else if (specs.vehicleKind === 'TRUCK' && specs.id !== 'POWERSTROKE-V8') {
      dispScale = 2.45 + Math.min(0.95, getTruckCargoSpec(specs, settings.truckCargoLoad).addedMassKg / 36000);
    } else if (specs.id === 'POWERSTROKE-V8') {
      dispScale = 1.68;
    } else if (specs.isV8) {
      dispScale = specs.displacementL > 5.5 ? 1.95 : 1.72;
    } else if (specs.isRotary) {
      dispScale = 2.05;
    } else if (specs.isV6) {
      dispScale = 1.62;
    } else if (specs.isBoxer) {
      dispScale = 1.34;
    } else if (settings.engineVariant === '1LR-V10') {
      // 4.8L Yamaha V10 — tuned so light cruise caps near 6.1 km/L
      dispScale = 5.45;
    } else if (settings.engineVariant === 'F140-V12') {
      // 6.5L F140GA V12 — tuned so light cruise caps near 6.2 km/L
      dispScale = 5.15;
    } else if (specs.isItb) {
      dispScale = 1.42;
    } else if (specs.isVtec) {
      dispScale = (specs.displacementL / 1.8) * (s.vtecEngaged ? 1.38 : 0.92);
    }

    // Add forced-induction boost enrichment for both factory-FI cars (up to 48+ PSI) and bolt-on turbo/SC builds
    const liveBoostEnrichment = hasTurbo
      ? Math.max(0, s.turboBoostPsi / (isDiesel ? 28.0 : 14.2)) *
        (specs.tuning.isSupercharged ? 0.58 : specs.isRotary ? 0.72 : 0.68)
      : 0;
    dispScale = (dispScale + liveBoostEnrichment) * modFuelMult * faultFuelWaste;

    const acFuelMult = s.acCompressorEngaged ? 1.08 : 1.0;
    const rpmRatio = s.rpm / (isDiesel ? (specs.isV8 ? 3800 : 5000) : Math.max(6400, specs.redlineRpm));
    const crackleFuelAdd = crackleOverrunActive ? specs.tuning.decelCrackleFuelAdd : 0;
    const realLitresPerSec = dfcoCut
      ? (0.00022 + rpmRatio * 0.00055) * dispScale
      : ((0.00010 + rpmRatio * (0.00145 + s.throttle * 0.0042) + s.throttle * 0.00145) * dispScale * acFuelMult) +
        crackleFuelAdd * dispScale;

    const frameFuelL = realLitresPerSec * clampedDt;
    s.tripAFuelL += frameFuelL;
    s.tripBFuelL += frameFuelL;
    s.fuelAvgDistKm += distKm;
    s.fuelAvgLitres += frameFuelL;

    if (s.fuelAvgLitres > 0.24) {
      const decay = 0.24 / s.fuelAvgLitres;
      s.fuelAvgDistKm *= decay;
      s.fuelAvgLitres = 0.24;
    }

    const maxFuelAvgKmL =
      specs.id === 'CD70-SINGLE'
        ? 65.0
        : isBike
        ? 36.0
        : specs.vehicleKind === 'TRUCK' && specs.id !== 'POWERSTROKE-V8'
        ? 7.5
        : settings.engineVariant === '1LR-V10'
        ? 6.1
        : settings.engineVariant === 'F140-V12'
        ? 6.2
        : isDiesel && !specs.isV8
        ? 34.0
        : 26.0;
    const rawAvg = s.fuelAvgDistKm / Math.max(0.0025, s.fuelAvgLitres);
    if (
      (settings.engineVariant === '1LR-V10' || settings.engineVariant === 'F140-V12') &&
      rawAvg > maxFuelAvgKmL
    ) {
      s.fuelAvgDistKm = maxFuelAvgKmL * Math.max(0.0025, s.fuelAvgLitres);
    }
    s.fuelAvgKmL = Math.max(0.0, Math.min(maxFuelAvgKmL, rawAvg));

    const targetFlowLPerHr = Math.max(0, realLitresPerSec * 3600);
    const targetInstantKmL =
      s.speedKmh > 0.4
        ? Math.max(0, Math.min(32.0, (s.speedKmh / 3600) / Math.max(0.00001, realLitresPerSec)))
        : 0;
    const instSmooth = 1 - Math.exp(-9.0 * clampedDt);
    const flowSmooth = 1 - Math.exp(-11.0 * clampedDt);
    s.fuelFlowLPerHr = (prev.fuelFlowLPerHr ?? 0) + (targetFlowLPerHr - (prev.fuelFlowLPerHr ?? 0)) * flowSmooth;
    s.instantFuelKmL = (prev.instantFuelKmL ?? 0) + (targetInstantKmL - (prev.instantFuelKmL ?? 0)) * instSmooth;
  } else {
    s.fuelFlowLPerHr = 0;
    s.instantFuelKmL = 0;
  }

  // Thermal simulation: Coolant Overheating Runaway, Oil Temp/Pressure & Transmission Fluid Temp
  if (s.isRunning && s.engineHealth !== 'SEIZED') {
    const highHeatRpm = isDiesel ? specs.redlineRpm * 0.85 : specs.redlineRpm * 0.82;
    const sustainedExtremeLoad = s.rpm > highHeatRpm && s.throttle > 0.72;
    const oilFrictionHeat = (1 - oilCond) * 0.42 + (1 - oilLvl) * 0.82;

    const faultHeatPenaltyC =
      coolingCapacity < 0.88
        ? (0.88 - coolingCapacity) * 44
        : 0;
    const baseTargetTemp = s.engineHealth === 'MONEY_SHIFTED' ? 116 : sustainedExtremeLoad ? 105 : 89;
    const thermostatTarget = Math.min(
      132,
      baseTargetTemp + faultHeatPenaltyC + oilFrictionHeat * 11
    );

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
      ? (s.rpm / Math.max(3600, specs.redlineRpm)) * 0.56
      : (s.rpm / Math.max(6800, specs.redlineRpm)) * 0.92;
    const loadHeat = s.throttle * (isDiesel ? 0.58 : isTwinTurbo || specs.isV8 ? 0.78 : 0.68);
    const boostHeat = hasTurbo
      ? (Math.max(0, s.turboBoostPsi / 18) * (isTwinTurbo ? 0.58 : 0.36)) /
        Math.max(1, specs.tuning.coolingMult * (specs.tuning.intercoolerChargeCool || 1) * 0.85)
      : 0;
    const heatGen = baseIdleHeat + coldIdleEnrichment + rpmFactor + loadHeat + boostHeat + oilFrictionHeat * 0.95;

    const ambientDelta = Math.max(0, s.coolantTempC - settings.ambientTempC);
    const blockHeatLoss = ambientDelta * (0.0014 + Math.min(0.0014, (s.speedKmh / 120) * 0.0014));
    const thermostatOpen = Math.max(0, Math.min(1, (s.coolantTempC - 82) / 9));
    const radiatorPull =
      thermostatOpen *
      (0.55 + Math.min(0.65, (s.speedKmh / 100) * 0.65) + (s.acCompressorEngaged ? 0.25 : 0)) *
      coolingCapacity *
      specs.tuning.coolingMult;
    // Emergency heater core dump: blasting cabin heater MAX HOT helps shed coolant heat if coolant still circulates
    const heaterCoreDraw =
      hvacPowered && s.acFanSpeed > 0 && s.acSetTempC >= 31.8 && coolLvl > 0.22
        ? blowerLoadFrac * 0.36 * coolLvl
        : 0;
    const coolingPull = blockHeatLoss + radiatorPull + heaterCoreDraw;

    if (s.coolantTempC < thermostatTarget) {
      const climbBoost = coolingCapacity < 0.7 ? (1 - coolingCapacity) * 1.15 : 0;
      const netWarmRate = Math.max(0.06, heatGen - coolingPull + climbBoost);
      s.coolantTempC = Math.min(thermostatTarget, s.coolantTempC + netWarmRate * clampedDt);
    } else if (s.coolantTempC > thermostatTarget + 0.4) {
      const coolBackRate =
        (0.22 + Math.min(0.48, (s.coolantTempC - thermostatTarget) * 0.08)) *
          Math.max(0.25, coolingCapacity) *
          specs.tuning.coolingMult +
        heaterCoreDraw * 0.85;
      s.coolantTempC = Math.max(thermostatTarget, s.coolantTempC - coolBackRate * clampedDt);
    }

    const oilCoolMult = specs.tuning.oilCoolingMult || 1.0;
    const oilCoolDropC = (oilCoolMult - 1) * 14;
    const targetOil = Math.min(
      140,
      Math.max(
        settings.ambientTempC + 20,
        s.coolantTempC +
          2 +
          s.throttle * 7 +
          (hasTurbo ? Math.max(0, s.turboBoostPsi / 15) * 6 : 0) +
          (specs.isRotary ? 4 : 0) +
          oilFrictionHeat * 14 -
          oilCoolDropC
      )
    );
    const oilRate =
      targetOil > s.oilTempC
        ? (0.052 + (s.rpm / Math.max(6500, specs.redlineRpm)) * 0.04) / oilCoolMult
        : 0.025 * oilCoolMult;
    s.oilTempC += (targetOil - s.oilTempC) * Math.min(1, oilRate * clampedDt);

    // Transmission fluid thermal curve (warms on slip, load, high speed & degraded ATF/CVTF/MTF)
    const transHeatGen =
      0.08 +
      (s.actualGear !== 0 ? 0.14 + s.throttle * 0.34 : 0) +
      (s.torqueConverterSlip || 0) * 0.48 +
      (s.transSlipAmount || 0) * 1.25 +
      (1 - transFluidQuality) * 0.45;
    const targetTransC = Math.min(
      142,
      Math.max(settings.ambientTempC + 18, s.coolantTempC * 0.86) +
        (s.torqueConverterSlip || 0) * 18 +
        (s.transSlipAmount || 0) * 32 +
        (1 - transFluidQuality) * 28
    );
    const transCoolPull = (0.015 + Math.min(0.05, (s.speedKmh / 110) * 0.05)) * Math.max(0.25, tfLvl);
    if (targetTransC > s.transTempC) {
      s.transTempC += Math.min(targetTransC - s.transTempC, transHeatGen * 0.45 * clampedDt);
    } else {
      s.transTempC += (targetTransC - s.transTempC) * Math.min(1, (0.04 + transCoolPull) * clampedDt);
    }
    s.transOverheated = s.transTempC >= 118;
    if (s.transOverheated && !prev.transOverheated) {
      s.lastEventMessage = 'Transmission overheated! Ease throttle';
    }

    // Engine oil pressure, boiling steam, power derate, and heat seizure progression
    s.oilPressureLow =
      oilLvl < 0.24 ||
      (oilCond < 0.18 && s.oilTempC > 92) ||
      s.coolantTempC > 120;
    s.engineBoilActive = s.coolantTempC >= 103 && coolLvl > 0.04;
    s.engineSteamIntensity = s.engineBoilActive
      ? Math.max(0.08, Math.min(1, ((s.coolantTempC - 101) / 18) * (0.3 + coolLvl * 0.7)))
      : 0;
    s.thermalPowerDerate =
      s.coolantTempC <= 106
        ? 1.0
        : Math.max(0.28, 1.0 - ((s.coolantTempC - 106) / 19) * 0.72);
    s.combustionRichness = Math.min(
      1,
      airFault * (0.32 + s.throttle * 0.68) + (s.misfireActive ? 0.22 * s.misfireIntensity : 0)
    );
    s.oilSmokeIntensity = Math.min(
      1,
      (1 - oilCond) * 0.62 +
        (1 - oilLvl) * 0.14 +
        (s.oilTempC > 112 ? Math.min(0.45, ((s.oilTempC - 112) / 22) * 0.45) : 0)
    );

    if (s.coolantTempC >= 107) {
      if (s.engineHealth === 'HEALTHY') {
        s.engineHealth = 'OVERHEATED';
      }
      if (prev.coolantTempC < 107) {
        s.lastEventMessage = 'Engine overheating! Pull over or Heater HOT';
      }
    } else if (s.coolantTempC < 96 && s.engineHealth === 'OVERHEATED' && !s.heatSeized && prev.overheatDurationSec < 0.2) {
      s.engineHealth = 'HEALTHY';
    }

    if (s.coolantTempC >= 119 || (s.oilPressureLow && s.rpm > 3400 && s.oilTempC > 116)) {
      const rateMult = s.coolantTempC >= 124 ? 1.85 : 1.0;
      s.overheatDurationSec = (prev.overheatDurationSec || 0) + clampedDt * rateMult;
    } else {
      s.overheatDurationSec = Math.max(0, (prev.overheatDurationSec || 0) - clampedDt * 0.28);
    }

    if (
      !s.heatSeized &&
      (s.coolantTempC >= 126 ||
        s.overheatDurationSec >= 4.5 ||
        (s.oilPressureLow && s.oilTempC >= 122 && s.rpm > 3800 && s.overheatDurationSec >= 2.2))
    ) {
      s.heatSeized = true;
      s.engineHealth = 'SEIZED';
      s.isRunning = false;
      s.rpm = 0;
      s.shiftShock = -0.78;
      s.lastEventMessage = 'Engine heat-seized! Rebuild in Service menu';
    }
  } else {
    s.coolantTempC += (settings.ambientTempC - s.coolantTempC) * 0.004 * clampedDt;
    s.oilTempC += (settings.ambientTempC - s.oilTempC) * 0.0028 * clampedDt;
    s.transTempC += (settings.ambientTempC - s.transTempC) * 0.003 * clampedDt;
    s.transOverheated = s.transTempC >= 118;
    s.oilPressureLow = false;
    s.engineBoilActive = s.coolantTempC >= 103 && coolLvl > 0.05;
    s.engineSteamIntensity = s.engineBoilActive
      ? Math.max(0.05, Math.min(0.75, ((s.coolantTempC - 101) / 18) * (0.25 + coolLvl * 0.65)))
      : 0;
    s.thermalPowerDerate = s.coolantTempC <= 106 ? 1.0 : Math.max(0.28, 1.0 - ((s.coolantTempC - 106) / 19) * 0.72);
    s.combustionRichness = 0;
    s.oilSmokeIntensity = 0;
    s.overheatDurationSec = Math.max(0, (prev.overheatDurationSec || 0) - clampedDt * 0.35);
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
    const knockVib =
      s.engineHealth === 'MONEY_SHIFTED' || s.oilPressureLow || s.coolantTempC > 118
        ? 0.36
        : 0;
    const idleMisfireVib =
      s.idleInstability * 0.24 + (s.misfireActive ? 0.32 * s.misfireIntensity : 0);
    const transChatterVib = s.transSlipAmount * 0.24 + (s.gearGrindTriggered ? 0.42 : 0);
    const manualLugPulse = Math.abs(Math.sin(nowSec * Math.PI * 2 * Math.max(3.6, Math.min(14, (Math.max(350, s.rpm) / 60) * 0.4))));
    const manualLugVib =
      (s.manualLugLevel || 0) * 0.94 +
      ((s.manualLugLevel || 0) > 0.08 ? manualLugPulse * (s.manualLugLevel || 0) * 0.32 : 0);
    const drivelineJerkVib = Math.min(0.65, Math.abs(s.drivelineOscRpm || 0) / 180);
    const baseIdleVib = isDiesel ? 0.09 : specs.isBoxer || specs.isV8 ? 0.05 : 0.03;
    vib = Math.min(
      1.45,
      baseIdleVib +
        coldRoughness +
        tcLoadRumble +
        highRpmVib +
        limiterVib +
        bovSurgeVib +
        highSpeedCabinVib +
        knockVib +
        idleMisfireVib +
        transChatterVib +
        manualLugVib +
        drivelineJerkVib +
        Math.abs(s.shiftShock) * 0.7
    );
  } else {
    vib = Math.min(1, highSpeedCabinVib + Math.abs(s.shiftShock) * 0.4);
  }
  s.vibrationIntensity = vib;

  // ===========================================================================
  // SEMI-TRUCK DUAL-CIRCUIT AIR BRAKE SIMULATION (Compressor, Exhaust & Spring Lock)
  // ===========================================================================
  if (specs.hasAirBrakes) {
    let nextPsi = prev.airPressurePsi ?? 116;
    let compOn = prev.airCompressorActive ?? false;
    if (s.isRunning) {
      if (!compOn && nextPsi < 104) compOn = true;
      if (compOn) {
        const pumpRate = 1.05 + (s.rpm / Math.max(1400, specs.redlineRpm)) * 2.45;
        nextPsi += pumpRate * clampedDt;
        if (nextPsi >= 125) {
          nextPsi = 123.5;
          compOn = false;
          airBrakeEvent = 'GOV_SNEEZE';
          s.lastEventMessage = 'Air governor purge · 125 PSI';
        }
      }
    } else {
      compOn = false;
    }

    if (s.brake > 0.12 && prev.brake <= 0.12) {
      nextPsi -= 0.9;
    }
    if (s.brake > 0.08) {
      nextPsi -= s.brake * 0.75 * clampedDt;
    }
    if (prev.brake > 0.15 && s.brake <= 0.08) {
      nextPsi -= 1.1;
      if (!airBrakeEvent) airBrakeEvent = 'SERVICE';
    }
    if (s.parkingBrake !== prev.parkingBrake) {
      nextPsi -= 1.6;
      airBrakeEvent = s.parkingBrake ? 'PARK_APPLY' : 'PARK_RELEASE';
      if (!s.parkingBrake && nextPsi < 42) {
        s.parkingBrake = true;
        s.lastEventMessage = 'LOW AIR (<42 PSI) · Spring brakes locked!';
      }
    }

    s.airPressurePsi = Math.max(0, Math.min(128, nextPsi));
    s.airCompressorActive = compOn;
    s.lowAirWarning = s.airPressurePsi < 65;
    s.springBrakeApplied = s.airPressurePsi < 35;
    if (s.springBrakeApplied) {
      s.parkingBrake = true;
      if (!prev.springBrakeApplied) {
        s.lastEventMessage = 'CRITICAL LOW AIR (<35 PSI) · Maxi brakes engaged!';
      }
    }
  } else {
    s.airPressurePsi = 116;
    s.airCompressorActive = false;
    s.lowAirWarning = false;
    s.springBrakeApplied = false;
  }

  // Motorcycles have no doors, seatbelt chimes, windows, fog, or cabin A/C
  if (isBike) {
    s.doorOpen = false;
    s.seatbeltFastened = true;
    s.seatbeltAlarmActive = false;
    s.seatbeltBlinkOn = true;
    s.seatbeltBuzzerOn = false;
    s.seatbeltChimeElapsed = 0;
    s.acEnabled = false;
    s.acAutoMode = false;
    s.acFanSpeed = 0;
    s.acCompressorEngaged = false;
    s.acLoadNm = 0;
    s.windowPosition = 1.0;
    s.windshieldFogLevel = 0;
    s.cabinTempC = settings.ambientTempC;
    s.ventAirTempC = settings.ambientTempC;
    s.heaterStatus = 'OFF';
    s.driverComfort = 'COMFORTABLE';
    s.driverComfortScore = 95;
    s.driverNeedMsg = `Open air (${Math.round(settings.ambientTempC)}°C)`;
  }

  // Seatbelt & Door/Lights/Key Toyota Cluster Warning Buzzer State Machine
  const isPowered = s.ignition === 'ON' || s.ignition === 'START';
  if (!isPowered || s.seatbeltFastened || isBike) {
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
  // Honda CD 70 has NO warning chime or buzzer hardware at all.
  const isSilentBike = specs.id === 'CD70-SINGLE';
  const lightsLeftOn =
    !isBike &&
    (s.ignition === 'OFF' || s.ignition === 'ACC') &&
    (s.headlightMode === 'PARK' || s.headlightMode === 'LOW') &&
    s.doorOpen;
  const keyLeftInDoorOpen =
    !isBike &&
    (s.ignition === 'OFF' || s.ignition === 'ACC') &&
    s.keyInIgnition &&
    s.doorOpen;
  const moneyShiftActive =
    !isSilentBike &&
    isPowered &&
    settings.buzzers.moneyShift.enabled &&
    (s.rpm > specs.fuelCutRpm + 150 ||
      s.engineHealth === 'MONEY_SHIFTED' ||
      s.engineHealth === 'SEIZED');
  const reverseActive = !isBike && isPowered && s.gearSelector === 'R';

  if (isSilentBike) {
    s.buzzerMode = 'NONE';
    s.buzzerOn = false;
    s.warningBuzzerElapsed = 0;
  } else if (lightsLeftOn) {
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

  // Gradual wear & coolant boil-off deltas
  let serviceWearDeltas: ServiceWearDeltas | undefined;
  const boilCoolantLoss = s.engineBoilActive ? 0.0026 * s.engineSteamIntensity * clampedDt : 0;
  if (svc.gradualWearEnabled && s.isRunning && s.engineHealth !== 'SEIZED') {
    const stressMult =
      (s.rpm > specs.redlineRpm * 0.78 ? 2.4 : 0.65) +
      s.throttle * 1.4 +
      (s.coolantTempC > 105 ? 2.8 : 0) +
      (s.oilPressureLow ? 3.2 : 0);
    const transStressMult =
      (s.actualGear !== 0 ? 0.8 + s.throttle * 1.6 : 0.1) +
      (s.transSlipAmount || 0) * 3.2 +
      (s.transOverheated ? 3.5 : 0);

    serviceWearDeltas = {
      oilCondition: (0.00018 * stressMult * clampedDt) / (specs.tuning.oilCoolingMult || 1.0),
      oilLevel: (specs.isRotary ? 0.00028 : 0.000075) * stressMult * clampedDt,
      coolantLevel: boilCoolantLoss + 0.000045 * stressMult * clampedDt,
      coolingSystemHealth: (s.coolantTempC > 110 ? 0.00035 : 0.00004) * clampedDt,
      airFilterHealth: (0.00012 + s.throttle * 0.00018) * clampedDt,
      ignitionHealth: (0.00009 + (s.misfireActive ? 0.00025 : 0)) * stressMult * clampedDt,
      idleValveHealth: (0.00008 + (s.rpm < 1100 ? 0.00008 : 0)) * clampedDt,
      fuelSystemHealth: 0.00007 * (0.6 + s.throttle) * clampedDt,
      transFluidCondition: 0.00015 * transStressMult * clampedDt,
      transFluidLevel: (s.transOverheated ? 0.00042 : 0.000035) * transStressMult * clampedDt,
      transClutchHealth:
        (0.00014 * transStressMult + (isManualClutchActive && clutchCoupling > 0.1 && clutchCoupling < 0.9 ? 0.0006 : 0)) *
        clampedDt,
      transSynchroHealth:
        (gearGrindOccurred ? 0.022 : 0) + (isManual && shiftOccurred ? 0.0018 : 0.00003 * clampedDt),
    };
  } else if (boilCoolantLoss > 0 || gearGrindOccurred) {
    serviceWearDeltas = {
      ...(boilCoolantLoss > 0 ? { coolantLevel: boilCoolantLoss } : {}),
      ...(gearGrindOccurred ? { transSynchroHealth: 0.018 } : {}),
    };
  }

  return {
    next: s,
    shiftOccurred,
    glowRelayEvent,
    deadBatteryClick,
    shiftAlertBeep,
    acCompressorEvent,
    airBrakeEvent,
    misfirePopTriggered,
    exhaustPopTriggered,
    exhaustPopFlame,
    gearGrindOccurred,
    serviceWearDeltas,
  };
}
