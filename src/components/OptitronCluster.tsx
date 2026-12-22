import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AT6_GEAR_ORDER,
  CVT_GEAR_ORDER,
  DSG_GEAR_ORDER,
  EngineVariant,
  GEAR_ORDER,
  SimulatorState,
  SpeedUnit,
} from '../types/simulator';
import { getEngineSpec } from '../engine/engineCatalog';
import { BrandClusters } from './clusters/BrandClusters';
import { computeCoolantNormCH, renderNeedleMotionTrails } from './clusters/ClusterPrimitives';

interface OptitronClusterProps {
  state: SimulatorState;
  engineVariant: EngineVariant;
  redlineRpm: number;
  speedUnit?: SpeedUnit;
  ambientTempC?: number;
  bloomIntensity?: number;
  motionBlurIntensity?: number;
  onToggleOdoMode: () => void;
  onResetTrip: () => void;
  onToggleSeatbelt: () => void;
  onToggleDoor: () => void;
  onToggleTurn?: (dir: 'LEFT' | 'RIGHT') => void;
  onResetFuelAvg?: () => void;
  flashActive?: boolean;
  compact?: boolean;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, endAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function describeRingBand(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startAngle: number,
  endAngle: number
) {
  const p1 = polarToCartesian(cx, cy, outerR, startAngle);
  const p2 = polarToCartesian(cx, cy, outerR, endAngle);
  const p3 = polarToCartesian(cx, cy, innerR, endAngle);
  const p4 = polarToCartesian(cx, cy, innerR, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

const STAGING_SWEEP_CONFIG: Partial<
  Record<EngineVariant, { maxRpm: number; maxKmh: number; maxMph: number; durationSec: number }>
> = {
  'VR38-V6TT': { maxRpm: 8000, maxKmh: 340, maxMph: 220, durationSec: 1.25 },
  'EJ257-BOXER': { maxRpm: 8000, maxKmh: 240, maxMph: 120, durationSec: 1.22 },
  'M156-V8': { maxRpm: 8000, maxKmh: 320, maxMph: 200, durationSec: 1.25 },
  'COYOTE-V8': { maxRpm: 8000, maxKmh: 260, maxMph: 160, durationSec: 1.2 },
  'POWERSTROKE-V8': { maxRpm: 4500, maxKmh: 180, maxMph: 100, durationSec: 1.25 },
  'F20C-VTEC': { maxRpm: 9000, maxKmh: 0, maxMph: 0, durationSec: 1.18 },
  '1LR-V10': { maxRpm: 10000, maxKmh: 0, maxMph: 0, durationSec: 1.15 },
  'F140-V12': { maxRpm: 10000, maxKmh: 360, maxMph: 220, durationSec: 1.3 },
  'ACTROS-OM471': { maxRpm: 2500, maxKmh: 140, maxMph: 90, durationSec: 1.2 },
  'VOLVO-D16': { maxRpm: 2500, maxKmh: 140, maxMph: 90, durationSec: 1.2 },
  'SCANIA-V8': { maxRpm: 2500, maxKmh: 140, maxMph: 90, durationSec: 1.2 },
  'MAN-TGX-D26': { maxRpm: 2500, maxKmh: 140, maxMph: 90, durationSec: 1.2 },
  'HAYABUSA-1340': { maxRpm: 13000, maxKmh: 340, maxMph: 220, durationSec: 1.25 },
  'R1-CROSSPLANE': { maxRpm: 16000, maxKmh: 320, maxMph: 200, durationSec: 1.2 },
  'NINJA-ZX10R': { maxRpm: 16000, maxKmh: 320, maxMph: 200, durationSec: 1.2 },
  'DUCATI-V4': { maxRpm: 16500, maxKmh: 320, maxMph: 200, durationSec: 1.22 },
};

export const OptitronCluster: React.FC<OptitronClusterProps> = ({
  state,
  engineVariant,
  redlineRpm,
  speedUnit = 'KMH',
  ambientTempC = 18,
  bloomIntensity = 1.25,
  motionBlurIntensity = 1.3,
  onToggleOdoMode,
  onResetTrip,
  onToggleSeatbelt,
  onToggleDoor,
  onToggleTurn,
  onResetFuelAvg,
  flashActive = false,
  compact = false,
}) => {
  const safeBloom = Math.max(0, Math.min(2.5, bloomIntensity));
  const safeMotionBlur = Math.max(0, Math.min(2.5, motionBlurIntensity));
  const blurScale = safeMotionBlur <= 0.02 ? 0 : safeMotionBlur;
  const bloomActive = safeBloom > 0.02;
  const engineSpec = getEngineSpec(engineVariant);
  const isPremio =
    engineVariant === '1ZZ-FE' ||
    engineVariant === '1ZZ-FE-4WD' ||
    engineVariant === '1AZ-FSE' ||
    engineVariant === '1NZ-FE';
  const isBrandCluster = !isPremio;
  const isPowered = state.ignition === 'ON' || state.ignition === 'START';
  const bulbCheck = isPowered && state.bulbCheckTimer > 0;
  const dashLightsOn =
    state.headlightMode === 'PARK' ||
    state.headlightMode === 'LOW' ||
    (state.headlightMode === 'AUTO' && isPowered);
  const isClassicBacklit =
    engineVariant === '2NZ-FE' ||
    engineVariant === 'B16B-VTEC' ||
    engineVariant === '2JZ-GTE' ||
    engineVariant === '13B-ROTARY' ||
    engineVariant === '2.0-TDI' ||
    engineVariant === 'S54-I6' ||
    engineVariant === 'CUMMINS-ISX' ||
    engineVariant === 'CD70-SINGLE' ||
    engineVariant === 'HARLEY-VTWIN';
  const isCranking = state.isCranking;
  const lowVoltageRatio = Math.max(0.24, Math.min(1, (state.batteryVoltage - 7.8) / 3.8));
  const voltageSagDim =
    isCranking || state.batteryVoltage < 11.6 ? Math.max(0.28, lowVoltageRatio) : 1;
  const crankRipple = isCranking ? 0.88 + 0.12 * Math.sin(state.crankPhase * 2) : 1;

  // Toyota Premio Optitron: always self-lit when powered, blacked out when IGN OFF (even with lights on),
  // and blacked-out IG2 dial faces during cranking while red LED needles glow brightly
  const dialOpacity = isCranking && isPremio
    ? 0.018
    : isPowered
    ? Math.max(0.08, state.optitronBrightness * voltageSagDim)
    : isClassicBacklit && dashLightsOn
    ? Math.max(0.68, state.optitronBrightness * voltageSagDim)
    : Math.max(0.015, state.optitronBrightness * voltageSagDim);
  const needleOpacity = isCranking && isPremio
    ? Math.max(0.92, 0.96 * Math.max(0.88, lowVoltageRatio))
    : isPowered
    ? Math.max(0.25, Math.min(1, state.optitronBrightness * 1.45) * voltageSagDim)
    : isClassicBacklit && dashLightsOn
    ? 0.58 * voltageSagDim
    : Math.min(1, state.optitronBrightness * 1.45) * voltageSagDim;

  // OEM per-brand cranking illumination & MFD load-shedding
  let brandDialOpacity = dialOpacity;
  let brandNeedleOpacity = needleOpacity;
  let brandMfdOpacity = dialOpacity;
  if (isBrandCluster && isCranking) {
    if (engineVariant === '2.0-TDI') {
      // VW Terminal-75 X-contact load reduction cuts dial lamps during crank while needles & dim MFD stay lit
      brandDialOpacity = 0.14 * crankRipple;
      brandMfdOpacity = 0.34 * crankRipple;
      brandNeedleOpacity = 0.9;
    } else if (engineVariant === 'S54-I6') {
      // BMW Terminal-R load shed dims amber backlighting during crank
      brandDialOpacity = 0.26 * crankRipple;
      brandMfdOpacity = 0.4 * crankRipple;
      brandNeedleOpacity = 0.92;
    } else if (engineVariant === 'F20C-VTEC') {
      // Honda S2000 VFD/LCD blanks/flickers steeply under heavy starter draw
      const vfdFlicker = 0.14 + 0.12 * Math.abs(Math.sin(state.crankPhase * 2));
      brandDialOpacity = vfdFlicker * Math.max(0.55, lowVoltageRatio);
      brandMfdOpacity = 0.18 * crankRipple;
      brandNeedleOpacity = 0.24;
    } else if (engineVariant === 'COYOTE-V8' || engineVariant === 'POWERSTROKE-V8') {
      // Ford digital / MyView TFT screens shed load deeply during cranking
      brandDialOpacity = 0.36 * crankRipple;
      brandMfdOpacity = 0.14 * crankRipple;
      brandNeedleOpacity = 0.88;
    } else if (engineVariant === 'M156-V8' || engineVariant === 'VR38-V6TT' || engineVariant === '1LR-V10' || engineVariant === 'F140-V12') {
      // AMG, GT-R, LFA TFT & Ferrari dual-TFT sag during heavy starter draw while primary needle/ring stays legible
      brandDialOpacity = 0.44 * crankRipple;
      brandMfdOpacity = 0.16 * crankRipple;
      brandNeedleOpacity = 0.9;
    } else {
      // 90s JDM halogen/LED voltage sag (EK9, Supra RZ, WRX STI, RX-7)
      brandDialOpacity = 0.46 * crankRipple;
      brandMfdOpacity = 0.42 * crankRipple;
      brandNeedleOpacity = 0.86;
    }
  }
  const now = performance.now();
  const isMph = speedUnit === 'MPH';
  const fuelSlosh = isPowered
    ? Math.max(-0.025, Math.min(0.025, (state.brake - state.throttle) * 0.02))
    : 0;
  const rawFuel = Math.max(0, Math.min(1, state.fuelLevel + fuelSlosh));
  const rawTempClamped = Math.max(-20, Math.min(130, state.coolantTempC));
  const rawBoostPsi =
    state.turboBoostPsi + state.turboFlutterAmount * Math.sin(state.turboFlutterPhase) * 2.4;

  // 60Hz physical stepper / air-core needle inertia + Engine-Start OEM staging sweep + velocity tracking
  const needlePhysicsRef = useRef<{
    variant: EngineVariant;
    lastTime: number;
    prevPowered: boolean;
    prevRunning: boolean;
    powerFrac: number;
    fuel: number;
    tempC: number;
    rpm: number;
    speedKmh: number;
    boostPsi: number;
    rpmPerSec: number;
    speedKmhPerSec: number;
    boostPsiPerSec: number;
    fuelPerSec: number;
    tempPerSec: number;
    sweepTimer: number;
  } | null>(null);

  if (!needlePhysicsRef.current || needlePhysicsRef.current.variant !== engineVariant) {
    needlePhysicsRef.current = {
      variant: engineVariant,
      lastTime: now,
      prevPowered: isPowered,
      prevRunning: state.isRunning,
      powerFrac: isPowered ? 1 : 0,
      fuel: isPowered ? rawFuel : 0,
      tempC: isPowered ? rawTempClamped : -20,
      rpm: isPowered ? Math.max(0, state.rpm) : 0,
      speedKmh: isPowered ? Math.max(0, state.speedKmh) : 0,
      boostPsi: isPowered ? rawBoostPsi : 0,
      rpmPerSec: 0,
      speedKmhPerSec: 0,
      boostPsiPerSec: 0,
      fuelPerSec: 0,
      tempPerSec: 0,
      sweepTimer: -1,
    };
  }

  const np = needlePhysicsRef.current;
  const dt = Math.min(0.05, Math.max(0.0005, (now - np.lastTime) / 1000));
  np.lastTime = now;

  const prevRpmVal = np.rpm;
  const prevSpeedVal = np.speedKmh;
  const prevBoostVal = np.boostPsi;
  const prevFuelVal = np.fuel;
  const prevTempVal = np.tempC;

  np.prevPowered = isPowered;
  const justStartedRunning = state.isRunning && !np.prevRunning;
  np.prevRunning = state.isRunning;
  const sweepSpec = STAGING_SWEEP_CONFIG[engineVariant];

  // Staging needle sweep triggers strictly once the engine is fully started & running (never on Key ON)
  if (justStartedRunning && isPowered && sweepSpec) {
    np.sweepTimer = 0;
  } else if (!isPowered || !state.isRunning) {
    np.sweepTimer = -1;
  }

  const targetPower = isPowered ? 1 : 0;
  const powerRate = isPowered ? 4.4 : 6.2;
  np.powerFrac += (targetPower - np.powerFrac) * (1 - Math.exp(-powerRate * dt));
  if (Math.abs(targetPower - np.powerFrac) < 0.001) np.powerFrac = targetPower;

  const targetFuel = rawFuel * np.powerFrac;
  const fuelRate = !isPowered || Math.abs(targetFuel - np.fuel) > 0.08 ? 4.8 : 2.8;
  np.fuel += (targetFuel - np.fuel) * (1 - Math.exp(-fuelRate * dt));

  const targetTempC = -20 + (rawTempClamped + 20) * np.powerFrac;
  np.tempC += (targetTempC - np.tempC) * (1 - Math.exp(-4.6 * dt));

  const targetBoost = rawBoostPsi * np.powerFrac;
  np.boostPsi += (targetBoost - np.boostPsi) * (1 - Math.exp(-18 * dt));

  const liveTargetRpm = Math.max(0, state.rpm) * (isPowered ? 1 : np.powerFrac);
  const wheelSensorKmh = state.drivenWheelSpeedKmh ?? state.speedKmh;
  const liveTargetSpeed = Math.max(0, wheelSensorKmh) * (isPowered ? 1 : np.powerFrac);

  let isStagingSweep = false;
  if (np.sweepTimer >= 0 && sweepSpec) {
    np.sweepTimer += dt;
    if (np.sweepTimer >= sweepSpec.durationSec) {
      np.sweepTimer = -1;
    } else {
      isStagingSweep = true;
      const u = np.sweepTimer / sweepSpec.durationSec;
      const sweepFactor =
        u <= 0.45
          ? 0.5 - 0.5 * Math.cos(Math.PI * (u / 0.45))
          : 0.5 + 0.5 * Math.cos(Math.PI * ((u - 0.45) / 0.55));
      const sweepMaxKmh = isMph ? sweepSpec.maxMph / 0.621371 : sweepSpec.maxKmh;
      np.rpm = Math.max(liveTargetRpm, sweepSpec.maxRpm * sweepFactor);
      np.speedKmh =
        sweepMaxKmh > 0
          ? Math.max(liveTargetSpeed, sweepMaxKmh * sweepFactor)
          : liveTargetSpeed;
    }
  }

  if (!isStagingSweep) {
    const isManualGearbox = engineSpec.transmissionType === '5MT' || engineSpec.transmissionType === '6MT';
    const rpmRate = isPowered
      ? engineVariant === '1LR-V10'
        ? 95 // Authentic zero-inertia Lexus LFA digital TFT tach response
        : engineVariant === 'F140-V12'
        ? 62 // Ultra-responsive Ferrari F140 V12 tachometer
        : isManualGearbox
        ? 48
        : 32
      : 10;
    const spdRate = isPowered ? (engineVariant === '1LR-V10' ? 42 : 24) : 9;
    np.rpm += (liveTargetRpm - np.rpm) * (1 - Math.exp(-rpmRate * dt));
    np.speedKmh += (liveTargetSpeed - np.speedKmh) * (1 - Math.exp(-spdRate * dt));
  }

  const velSmooth = 1 - Math.exp(-18 * dt);
  np.rpmPerSec += ((np.rpm - prevRpmVal) / dt - np.rpmPerSec) * velSmooth;
  np.speedKmhPerSec += ((np.speedKmh - prevSpeedVal) / dt - np.speedKmhPerSec) * velSmooth;
  np.boostPsiPerSec += ((np.boostPsi - prevBoostVal) / dt - np.boostPsiPerSec) * velSmooth;
  np.fuelPerSec += ((np.fuel - prevFuelVal) / dt - np.fuelPerSec) * velSmooth;
  np.tempPerSec += ((np.tempC - prevTempVal) / dt - np.tempPerSec) * velSmooth;

  const gaugePowerFrac = np.powerFrac;

  // Authentic physical ODO / Trip stalk pin mechanics:
  // Tap (< 500ms) -> cycle ODO -> TRIP A -> TRIP B; Hold (>= 500ms) -> reset active Trip A/B
  const [stalkPressed, setStalkPressed] = useState(false);
  const stalkHoldTimerRef = useRef<number | null>(null);
  const stalkDidHoldResetRef = useRef(false);

  const clearStalkTimer = () => {
    if (stalkHoldTimerRef.current !== null) {
      window.clearTimeout(stalkHoldTimerRef.current);
      stalkHoldTimerRef.current = null;
    }
  };

  useEffect(() => () => clearStalkTimer(), []);

  const handleStalkDown = (e: React.PointerEvent) => {
    e.preventDefault();
    clearStalkTimer();
    stalkDidHoldResetRef.current = false;
    setStalkPressed(true);
    stalkHoldTimerRef.current = window.setTimeout(() => {
      stalkDidHoldResetRef.current = true;
      if (state.odoMode === 'ODO') {
        onToggleOdoMode();
      } else {
        onResetTrip();
      }
      stalkHoldTimerRef.current = null;
    }, 500);
  };

  const handleStalkUp = () => {
    clearStalkTimer();
    if (stalkPressed && !stalkDidHoldResetRef.current) {
      onToggleOdoMode();
    }
    setStalkPressed(false);
  };

  const handleStalkCancel = () => {
    clearStalkTimer();
    setStalkPressed(false);
  };

  // Cluster remains rock-steady; pedal vibration is handled on brake/throttle pedals when in use

  // Needle angles (return smoothly to zero/off rest stops when ignition is OFF; allow speedometer & tach to sweep past dial max & past zero)
  const clampedSpeed = Math.max(0, np.speedKmh);
  const displaySpeedInUnit = isMph ? clampedSpeed * 0.621371 : clampedSpeed;
  const premioMaxDialSpeed = isMph ? 120 : 180;
  const speedAngle = 135 + (displaySpeedInUnit / premioMaxDialSpeed) * 270;

  const clampedRpm = Math.max(0, np.rpm);
  const rpmAngle = 135 + (clampedRpm / 8000) * 270;

  const displayedBoostPsi = np.boostPsi;

  // Fuel gauge: E = 136 deg, F = 264 deg (glides smoothly to E=136 deg when ignition OFF)
  const effectiveFuel = Math.max(0, Math.min(1, np.fuel));
  const fuelAngle = 136 + effectiveFuel * 128;

  // Coolant temp gauge: C = 44 deg (<=40C), normal 89-90C = -16 deg (center tick), H = -76 deg (>=125C)
  const tempClamped = Math.max(-20, Math.min(130, np.tempC));
  const tempCH = computeCoolantNormCH(tempClamped);
  const tempAngle = 44 - tempCH * 120;

  // Rotational needle angular velocities (deg/sec) scaled by user motion blur headroom
  const premioSpeedVelDeg =
    ((np.speedKmhPerSec * (isMph ? 0.621371 : 1)) / premioMaxDialSpeed) * 270 * blurScale;
  const premioRpmVelDeg = (np.rpmPerSec / 8000) * 270 * blurScale;
  const premioFuelVelDeg = np.fuelPerSec * 128 * blurScale;
  const premioTempSlope =
    tempClamped <= 40 ? 0 : tempClamped <= 84 ? 0.47 / 44 : tempClamped <= 96 ? 0.06 / 12 : 0.47 / 29;
  const premioTempVelDeg = -np.tempPerSec * (premioTempSlope * 120) * blurScale;

  // Memoize static SVG tick arrays so 60fps needle renders skip rebuilding ~125 tick elements
  const speedTicks = useMemo(() => {
    const arr = [];
    for (let spd = 0; spd <= premioMaxDialSpeed; spd += 5) {
      const angle = 135 + (spd / premioMaxDialSpeed) * 270;
      const isMajor = spd % 20 === 0;
      const isMed = spd % 10 === 0 && !isMajor;
      const rOuter = 111;
      const rInner = isMajor ? 95 : isMed ? 100 : 104;
      const p1 = polarToCartesian(288, 178, rOuter, angle);
      const p2 = polarToCartesian(288, 178, rInner, angle);
      arr.push(
        <line
          key={`sp-${spd}`}
          x1={p1.x}
          y1={p1.y}
          x2={p2.x}
          y2={p2.y}
          stroke="#f8fafc"
          strokeWidth={isMajor ? 2.4 : isMed ? 1.5 : 1.0}
          strokeLinecap="butt"
        />
      );
    }
    return arr;
  }, [premioMaxDialSpeed]);

  const tachTicks = useMemo(() => {
    const arr = [];
    const redlineStartStep = Math.round((redlineRpm / 1000) * 5);
    for (let step = 0; step <= 40; step++) {
      const val = step / 5;
      const angle = 135 + (val / 8) * 270;
      const isMajor = step % 5 === 0;
      const isRed = step >= redlineStartStep;
      const rOuter = 111;
      const rInner = isMajor ? 95 : 103;
      const p1 = polarToCartesian(632, 178, rOuter, angle);
      const p2 = polarToCartesian(632, 178, rInner, angle);
      arr.push(
        <line
          key={`tc-${step}`}
          x1={p1.x}
          y1={p1.y}
          x2={p2.x}
          y2={p2.y}
          stroke={isRed ? '#ef4444' : '#f8fafc'}
          strokeWidth={isMajor ? 2.4 : 1.15}
        />
      );
    }
    return arr;
  }, [redlineRpm]);

  const fuelTicks = useMemo(() => {
    const arr = [];
    for (let i = 0; i <= 16; i++) {
      const frac = i / 16;
      const angle = 136 + frac * 128;
      const isMajor = i === 0 || i === 4 || i === 8 || i === 12 || i === 16;
      const p1 = polarToCartesian(120, 206, 78, angle);
      const p2 = polarToCartesian(120, 206, isMajor ? 66 : 71, angle);
      arr.push(
        <line
          key={`fl-${i}`}
          x1={p1.x}
          y1={p1.y}
          x2={p2.x}
          y2={p2.y}
          stroke={i <= 1 ? '#ef4444' : '#e2e8f0'}
          strokeWidth={isMajor ? 2.2 : 1.2}
        />
      );
    }
    return arr;
  }, []);

  const tempTicks = useMemo(() => {
    const arr = [];
    for (let i = 0; i <= 16; i++) {
      const frac = i / 16;
      const angle = 44 - frac * 120;
      const isMajor = i === 0 || i === 4 || i === 8 || i === 12 || i === 16;
      const isHot = i >= 14;
      const p1 = polarToCartesian(800, 206, 78, angle);
      const p2 = polarToCartesian(800, 206, isMajor ? 66 : 71, angle);
      arr.push(
        <line
          key={`tp-${i}`}
          x1={p1.x}
          y1={p1.y}
          x2={p2.x}
          y2={p2.y}
          stroke={isHot ? '#ef4444' : '#e2e8f0'}
          strokeWidth={isMajor ? 2.2 : 1.2}
        />
      );
    }
    return arr;
  }, []);

  // Warning lamp states
  const checkEngineOn =
    isPowered &&
    (bulbCheck ||
      !state.isRunning ||
      state.engineHealth === 'MONEY_SHIFTED' ||
      state.engineHealth === 'OVERHEATED' ||
      state.engineHealth === 'SEIZED' ||
      state.misfireActive ||
      state.idleInstability > 0.38 ||
      state.transOverheated);
  const oilWarnOn =
    isPowered &&
    (bulbCheck || !state.isRunning || state.engineHealth === 'MONEY_SHIFTED' || state.oilPressureLow);
  const batteryWarnOn =
    isPowered &&
    (bulbCheck || !state.isRunning || state.batteryTooLow || state.batteryVoltage < 11.4);
  const seatbeltWarnOn =
    isPowered &&
    (bulbCheck || (!state.seatbeltFastened && state.seatbeltBlinkOn));
  const brakeWarnOn = isPowered && (bulbCheck || state.parkingBrake);
  const absWarnOn = isPowered && (bulbCheck || state.absActive);
  const brandModeOn = isPowered && (bulbCheck || state.brandModeActive);
  const diffLockOn = isPowered && engineSpec.hasDiffLock && (bulbCheck || state.diffLocked);
  const doorWarnOn = bulbCheck || state.doorOpen;
  const highTempOn = isPowered && (bulbCheck || state.coolantTempC >= 103 || state.engineBoilActive);
  const lowFuelOn = isPowered && (bulbCheck || state.fuelLevel < 0.12);
  const tailLampOn =
    bulbCheck ||
    state.headlightMode === 'PARK' ||
    state.headlightMode === 'LOW' ||
    (state.headlightMode === 'AUTO' && isPowered);
  const fogLampOn =
    bulbCheck ||
    (state.fogLights &&
      (state.headlightMode === 'PARK' ||
        state.headlightMode === 'LOW' ||
        (state.headlightMode === 'AUTO' && isPowered)));
  const highBeamOn =
    bulbCheck ||
    flashActive ||
    (state.highBeam &&
      (state.headlightMode === 'LOW' || (state.headlightMode === 'AUTO' && isPowered)));
  const leftTurnOn =
    bulbCheck ||
    (state.flasherPhaseOn && (state.hazardOn || (isPowered && state.turnSignal === 'LEFT')));
  const rightTurnOn =
    bulbCheck ||
    (state.flasherPhaseOn && (state.hazardOn || (isPowered && state.turnSignal === 'RIGHT')));

  // Odometer readout
  const odoValueText =
    state.odoMode === 'ODO'
      ? Math.floor(state.odometerKm).toString().padStart(6, ' ')
      : state.odoMode === 'TRIP A'
      ? state.tripAKm.toFixed(1)
      : state.tripBKm.toFixed(1);

  const redlineDegStart = 135 + (redlineRpm / 8000) * 270;

  const clusterLugAmp =
    (state.manualLugLevel || 0) * 2.3 +
    Math.min(1.4, Math.abs(state.drivelineOscRpm || 0) / 190);
  const clusterShakeX =
    clusterLugAmp > 0.08
      ? Math.sin(now * 0.048) * clusterLugAmp * 0.72 + Math.cos(now * 0.092) * clusterLugAmp * 0.36
      : 0;
  const clusterShakeY =
    clusterLugAmp > 0.08
      ? Math.cos(now * 0.064) * clusterLugAmp * 0.95
      : 0;

  return (
    <div
      className={compact ? 'relative w-full select-none motion-shake' : 'relative w-full max-w-[1040px] mx-auto select-none motion-shake'}
      style={
        clusterLugAmp > 0.08
          ? { transform: `translate3d(${clusterShakeX.toFixed(2)}px, ${clusterShakeY.toFixed(2)}px, 0)` }
          : undefined
      }
    >
      {/* Outer Soft-Touch Pebble-Grained Dashboard Binnacle Hood */}
      <div
        className={
          compact
            ? 'relative rounded-t-[16px] sm:rounded-t-[24px] rounded-b-lg bg-[#090d14] p-0.5 sm:p-1 border border-white/[0.12]'
            : 'relative rounded-t-[24px] sm:rounded-t-[38px] rounded-b-xl sm:rounded-b-2xl tex-dash-vinyl p-1 sm:p-2.5 border border-white/[0.08]'
        }
      >
        {/* Recessed Brushed Metal Trim & Smoked Acrylic Optitron Glass Frame */}
        <div
          className={
            compact
              ? 'relative rounded-t-[14px] sm:rounded-t-[20px] rounded-b-md bg-[#040609] ring-1 ring-white/[0.08] border border-[#232934] overflow-hidden'
              : 'relative rounded-t-[22px] sm:rounded-t-[30px] rounded-b-lg sm:rounded-b-xl bg-[#040609] ring-1 ring-white/[0.09] border border-[#232934] overflow-hidden shadow-[inset_0_10px_30px_rgba(0,0,0,0.95)]'
          }
        >
          <svg
            viewBox="0 0 920 330"
            className="w-full h-auto block"
            role="img"
            aria-label={`${engineSpec.vehicleTitle} Instrument Cluster`}
          >
            <defs>
              <radialGradient id="optitronGlow" cx="50%" cy="48%" r="55%">
                <stop offset="0%" stopColor="#1c3552" stopOpacity={Math.min(0.85, 0.3 + safeBloom * 0.24).toFixed(2)} />
                <stop offset="65%" stopColor="#0b1524" stopOpacity={Math.min(0.55, 0.14 + safeBloom * 0.14).toFixed(2)} />
                <stop offset="100%" stopColor="#040609" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="glassReflection" x1="0" y1="0" x2="0.15" y2="1">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.06" />
                <stop offset="32%" stopColor="#ffffff" stopOpacity="0.015" />
                <stop offset="35%" stopColor="#ffffff" stopOpacity="0" />
              </linearGradient>
              <filter id="needleMotionBlur" x="-130%" y="-130%" width="360%" height="360%">
                <feGaussianBlur stdDeviation={blurScale <= 0 ? 0 : (1.1 + blurScale * 2.1).toFixed(2)} />
              </filter>
              <filter id="redNeedleGlow" x="-110%" y="-110%" width="320%" height="320%">
                {bloomActive ? (
                  <>
                    <feGaussianBlur stdDeviation={(1.1 + safeBloom * 1.45).toFixed(2)} in="SourceGraphic" result="innerBloom" />
                    <feGaussianBlur stdDeviation={(2.6 + safeBloom * 5.0).toFixed(2)} in="SourceGraphic" result="outerBloom" />
                    <feMerge>
                      {safeBloom > 1.15 && <feMergeNode in="outerBloom" />}
                      <feMergeNode in="outerBloom" />
                      <feMergeNode in="innerBloom" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </>
                ) : (
                  <feMerge>
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                )}
              </filter>
              <filter id="dashGlowBlue" x="-100%" y="-100%" width="300%" height="300%">
                {bloomActive ? (
                  <>
                    <feGaussianBlur stdDeviation={(0.9 + safeBloom * 1.25).toFixed(2)} in="SourceGraphic" result="b1" />
                    <feGaussianBlur stdDeviation={(2.1 + safeBloom * 4.2).toFixed(2)} in="SourceGraphic" result="b2" />
                    <feMerge>
                      {safeBloom > 1.25 && <feMergeNode in="b2" />}
                      <feMergeNode in="b2" />
                      <feMergeNode in="b1" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </>
                ) : (
                  <feMerge>
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                )}
              </filter>
              <filter id="dashGlowAmber" x="-100%" y="-100%" width="300%" height="300%">
                {bloomActive ? (
                  <>
                    <feGaussianBlur stdDeviation={(0.9 + safeBloom * 1.2).toFixed(2)} in="SourceGraphic" result="b1" />
                    <feGaussianBlur stdDeviation={(2.0 + safeBloom * 4.0).toFixed(2)} in="SourceGraphic" result="b2" />
                    <feMerge>
                      {safeBloom > 1.25 && <feMergeNode in="b2" />}
                      <feMergeNode in="b2" />
                      <feMergeNode in="b1" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </>
                ) : (
                  <feMerge>
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                )}
              </filter>
              <filter id="dashGlowWhite" x="-90%" y="-90%" width="280%" height="280%">
                {bloomActive ? (
                  <>
                    <feGaussianBlur stdDeviation={(0.8 + safeBloom * 1.05).toFixed(2)} in="SourceGraphic" result="b1" />
                    <feGaussianBlur stdDeviation={(1.8 + safeBloom * 3.5).toFixed(2)} in="SourceGraphic" result="b2" />
                    <feMerge>
                      {safeBloom > 1.35 && <feMergeNode in="b2" />}
                      <feMergeNode in="b2" />
                      <feMergeNode in="b1" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </>
                ) : (
                  <feMerge>
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                )}
              </filter>
              <filter id="greenGearGlow" x="-100%" y="-100%" width="300%" height="300%">
                {bloomActive ? (
                  <>
                    <feGaussianBlur stdDeviation={(1.2 + safeBloom * 1.5).toFixed(2)} in="SourceGraphic" result="b1" />
                    <feGaussianBlur stdDeviation={(2.6 + safeBloom * 4.8).toFixed(2)} in="SourceGraphic" result="b2" />
                    <feMerge>
                      {safeBloom > 1.2 && <feMergeNode in="b2" />}
                      <feMergeNode in="b2" />
                      <feMergeNode in="b1" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </>
                ) : (
                  <feMerge>
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                )}
              </filter>
              <filter id="telltaleGlow" x="-95%" y="-95%" width="290%" height="290%">
                {bloomActive ? (
                  <>
                    <feGaussianBlur stdDeviation={(0.9 + safeBloom * 1.2).toFixed(2)} in="SourceGraphic" result="b1" />
                    <feGaussianBlur stdDeviation={(2.2 + safeBloom * 3.8).toFixed(2)} in="SourceGraphic" result="b2" />
                    <feMerge>
                      <feMergeNode in="b2" />
                      <feMergeNode in="b1" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </>
                ) : (
                  <feMerge>
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                )}
              </filter>
            </defs>

            {isBrandCluster ? (
              <BrandClusters
                variant={engineVariant}
                state={state}
                spec={engineSpec}
                speedUnit={speedUnit}
                ambientTempC={ambientTempC}
                isPowered={isPowered}
                bulbCheck={bulbCheck}
                dialOpacity={brandDialOpacity}
                needleOpacity={brandNeedleOpacity}
                mfdOpacity={brandMfdOpacity}
                gaugePowerFrac={gaugePowerFrac}
                isStagingSweep={isStagingSweep}
                displayRpm={Math.max(0, np.rpm)}
                displaySpeedKmh={clampedSpeed}
                needleMotion={{
                  rpmPerSec: np.rpmPerSec * blurScale,
                  speedKmhPerSec: np.speedKmhPerSec * blurScale,
                  boostPsiPerSec: np.boostPsiPerSec * blurScale,
                }}
                bloomIntensity={safeBloom}
                motionBlurIntensity={safeMotionBlur}
                effectiveFuel={effectiveFuel}
                tempClamped={tempClamped}
                odoValueText={odoValueText}
                displayedBoostPsi={displayedBoostPsi}
                checkEngineOn={checkEngineOn}
                oilWarnOn={oilWarnOn}
                batteryWarnOn={batteryWarnOn}
                seatbeltWarnOn={seatbeltWarnOn}
                brakeWarnOn={brakeWarnOn}
                doorWarnOn={doorWarnOn}
                highTempOn={highTempOn}
                lowFuelOn={lowFuelOn}
                tailLampOn={tailLampOn}
                dashLightsOn={isClassicBacklit ? dashLightsOn : false}
                fogLampOn={fogLampOn}
                highBeamOn={highBeamOn}
                leftTurnOn={leftTurnOn}
                rightTurnOn={rightTurnOn}
                onToggleOdoMode={onToggleOdoMode}
                onResetTrip={onResetTrip}
                stalkPressed={stalkPressed}
                onStalkDown={handleStalkDown}
                onStalkUp={handleStalkUp}
                onStalkCancel={handleStalkCancel}
                onToggleSeatbelt={onToggleSeatbelt}
                onToggleDoor={onToggleDoor}
                onToggleTurn={onToggleTurn}
                onResetFuelAvg={onResetFuelAvg}
              />
            ) : (
              <>
                {/* 2006 TOYOTA PREMIO OPTITRON CLUSTER (UNCHANGED) */}
                {/* Subtle sculpted inner hood contour */}
                <path
                  d="M 28 310 C 40 165, 110 42, 288 32 C 378 27, 425 58, 460 58 C 495 58, 542 27, 632 32 C 810 42, 880 165, 892 310 Z"
                  fill="#070a0f"
                  stroke="#1a2230"
                  strokeWidth="1.5"
                />

                {/* Backlit Optitron Ambient Dial Glow */}
                <g style={{ opacity: dialOpacity }}>
                  <circle cx="288" cy="178" r={134 + safeBloom * 10} fill="url(#optitronGlow)" style={{ opacity: Math.min(1, 0.55 + safeBloom * 0.42) }} />
                  <circle cx="632" cy="178" r={134 + safeBloom * 10} fill="url(#optitronGlow)" style={{ opacity: Math.min(1, 0.55 + safeBloom * 0.42) }} />

                  {/* FAR LEFT: FUEL GAUGE */}
                  <g>
                    {fuelTicks}
                    <path
                      d={describeArc(120, 206, 77, 136, 150)}
                      fill="none"
                      stroke="#dc2626"
                      strokeWidth="3.5"
                    />
                    <text x="114" y="132" fill="#f8fafc" fontSize="16" fontWeight="600" fontFamily="Outfit, sans-serif" textAnchor="middle">
                      F
                    </text>
                    <text x="67" y="272" fill="#f8fafc" fontSize="16" fontWeight="600" fontFamily="Outfit, sans-serif" textAnchor="middle">
                      E
                    </text>
                    <g transform="translate(132, 126)" fill="#e2e8f0">
                      <polygon points="-7,6 -2,3 -2,9" />
                      <rect x="1" y="1" width="9" height="12" rx="1.2" />
                      <rect x="2.5" y="2.8" width="6" height="4" fill="#070a0f" />
                      <path d="M10 3 L12.5 5 L12.5 11.5 C12.5 12.5 11 12.5 11 11.5 L11 6.5 L10 6.5" stroke="#e2e8f0" strokeWidth="1.3" fill="none" />
                    </g>
                  </g>

                  {/* LEFT-CENTER: SPEEDOMETER (0 - 180 km/h) */}
                  <g>
                    <path d={describeRingBand(288, 178, 94, 112, 134, 406)} fill="#4b89ad" fillOpacity="0.68" />
                    <path d={describeArc(288, 178, 112, 134, 406)} fill="none" stroke="#82bddf" strokeWidth="1.2" strokeOpacity="0.6" />
                    {speedTicks}

                    {(isMph ? [0, 20, 40, 60, 80, 100, 120] : [0, 20, 40, 60, 80, 100, 120, 140, 160, 180]).map((spd) => {
                      const angle = 135 + (spd / premioMaxDialSpeed) * 270;
                      const pos = polarToCartesian(288, 178, 76, angle);
                      return (
                        <text
                          key={`sp-num-${spd}`}
                          x={pos.x}
                          y={pos.y + 6}
                          fill="#f8fafc"
                          fontSize="17"
                          fontWeight="600"
                          fontFamily="Outfit, sans-serif"
                          textAnchor="middle"
                        >
                          {spd}
                        </text>
                      );
                    })}

                    <text x="288" y="134" fill="#cbd5e1" fontSize="12" fontWeight="500" fontFamily="Outfit, sans-serif" textAnchor="middle">
                      {isMph ? 'mph' : 'km/h'}
                    </text>
                  </g>

                  {/* CENTER: VERTICAL GEAR INDICATOR (P R N D 3 2 L for 4AT, P R N D S B for CVT, P R N D S for 6AT/DSG6) */}
                  <g transform="translate(460, 0)">
                    {(state.transmissionType === 'CVT'
                      ? CVT_GEAR_ORDER
                      : state.transmissionType === '6AT'
                      ? AT6_GEAR_ORDER
                      : state.transmissionType === 'DSG6'
                      ? DSG_GEAR_ORDER
                      : GEAR_ORDER
                    ).map((gear, idx, arr) => {
                      const stepY = arr.length === 5 ? 34 : arr.length === 6 ? 28.5 : 24;
                      const startY = arr.length === 5 ? 112 : arr.length === 6 ? 108 : 104;
                      const y = startY + idx * stepY;
                      const isActive = state.gearSelector === gear;
                      const isReverse = gear === 'R';
                      const activeColor = isReverse ? '#fb923c' : '#65e84d';
                      return (
                        <text
                          key={gear}
                          x="0"
                          y={y}
                          textAnchor="middle"
                          fontSize="16"
                          fontWeight="700"
                          fontFamily="Outfit, sans-serif"
                          fill={isActive ? activeColor : '#27302c'}
                          filter={isActive ? 'url(#greenGearGlow)' : undefined}
                        >
                          {gear}
                        </text>
                      );
                    })}
                  </g>

                  {/* RIGHT-CENTER: TACHOMETER (0 - 8 x1000 r/min) */}
                  <g>
                    <path d={describeRingBand(632, 178, 94, 112, 134, redlineDegStart)} fill="#4b89ad" fillOpacity="0.68" />
                    <path d={describeRingBand(632, 178, 94, 112, redlineDegStart, 406)} fill="#dc2626" fillOpacity="0.72" />
                    <path d={describeArc(632, 178, 112, 134, redlineDegStart)} fill="none" stroke="#82bddf" strokeWidth="1.2" strokeOpacity="0.6" />
                    <path d={describeArc(632, 178, 112, redlineDegStart, 406)} fill="none" stroke="#f87171" strokeWidth="1.4" strokeOpacity="0.8" />
                    {tachTicks}

                    {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((num) => {
                      const angle = 135 + (num / 8) * 270;
                      const pos = polarToCartesian(632, 178, 76, angle);
                      const isRed = num >= 7;
                      return (
                        <text
                          key={`tc-num-${num}`}
                          x={pos.x}
                          y={pos.y + 6}
                          fill={isRed ? '#f87171' : '#f8fafc'}
                          fontSize="18"
                          fontWeight="600"
                          fontFamily="Outfit, sans-serif"
                          textAnchor="middle"
                        >
                          {num}
                        </text>
                      );
                    })}

                    <text x="632" y="134" fill="#cbd5e1" fontSize="11.5" fontWeight="500" fontFamily="Outfit, sans-serif" textAnchor="middle">
                      x 1000 r/min
                    </text>
                  </g>

                  {/* FAR RIGHT: COOLANT TEMPERATURE GAUGE (H / C) */}
                  <g>
                    {tempTicks}
                    <path d={describeArc(800, 206, 77, -76, -61)} fill="none" stroke="#dc2626" strokeWidth="3.5" />
                    <text x="808" y="132" fill="#f8fafc" fontSize="16" fontWeight="600" fontFamily="Outfit, sans-serif" textAnchor="middle">
                      H
                    </text>
                    <text x="852" y="272" fill="#f8fafc" fontSize="16" fontWeight="600" fontFamily="Outfit, sans-serif" textAnchor="middle">
                      C
                    </text>
                    <g transform="translate(766, 128)" stroke={highTempOn ? '#ef4444' : '#e2e8f0'} fill="none" strokeWidth="1.5">
                      <line x1="7" y1="1" x2="7" y2="11" strokeLinecap="round" />
                      <circle cx="7" cy="13" r="2.3" fill={highTempOn ? '#ef4444' : '#e2e8f0'} />
                      <line x1="7" y1="4" x2="11" y2="4" />
                      <line x1="7" y1="7" x2="11" y2="7" />
                      <path d="M1 16 Q4 14 7 16 Q10 18 13 16" strokeWidth="1.3" />
                    </g>
                  </g>

                  {/* BOTTOM-LEFT DIGITAL LCD ODOMETER (ODO 92111) */}
                  <g
                    transform="translate(184, 266)"
                    className="cursor-pointer touch-none"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      onToggleOdoMode?.();
                    }}
                  >
                    <rect x="0" y="0" width="124" height="25" rx="3" fill="#192136" stroke="#293552" strokeWidth="1" />
                    <text x="8" y="16.5" fill="#94a3b8" fontSize="9.5" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                      {state.odoMode}
                    </text>
                    <text x="116" y="18" fill="#e2e8f0" fontSize="14.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="end">
                      {odoValueText}
                    </text>
                  </g>

                  {/* BOTTOM-RIGHT BLUE BACKLIT MULTI-INFO LCD (CAR SILHOUETTE + FUEL AVERAGE km/L) */}
                  <g
                    transform="translate(587, 247)"
                    className={onResetFuelAvg ? 'cursor-pointer touch-none' : undefined}
                    onPointerDown={(e) => {
                      if (!onResetFuelAvg) return;
                      e.preventDefault();
                      onResetFuelAvg();
                    }}
                  >
                    <title>Fuel Average (tap to reset)</title>
                    <rect x="0" y="0" width="90" height="42" rx="3.5" fill="#294870" stroke="#4b75ab" strokeWidth="1" />
                    <g transform="translate(5, 3)" fill="none" stroke="#e0f2fe" strokeWidth="1.3">
                      <rect x="6" y="2" width="13" height="21" rx="3.8" fill="#bae6fd" fillOpacity="0.22" />
                      <rect x="8.3" y="5.5" width="8.4" height="5.5" rx="1" fill="#e0f2fe" fillOpacity="0.7" stroke="none" />
                      <rect x="8.3" y="13.5" width="8.4" height="4.5" rx="1" fill="#e0f2fe" fillOpacity="0.5" stroke="none" />
                      {state.doorOpen && (
                        <>
                          <line x1="6" y1="8.5" x2="0.5" y2="13" stroke="#fef08a" strokeWidth="1.7" strokeLinecap="round" />
                          <line x1="19" y1="8.5" x2="24.5" y2="13" stroke="#fef08a" strokeWidth="1.7" strokeLinecap="round" />
                        </>
                      )}
                    </g>
                    <text x="17.5" y="36.5" textAnchor="middle" fontSize="6.4" fontWeight="700" fontFamily="JetBrains Mono, monospace" fill="#e0f2fe">
                      {state.engineHealth === 'SEIZED'
                        ? 'SEIZED'
                        : state.engineHealth === 'OVERHEATED'
                        ? 'OVERHT'
                        : state.engineHealth === 'MONEY_SHIFTED'
                        ? 'DAMAGE'
                        : state.isCranking
                        ? 'CRANK'
                        : state.isCreeping
                        ? 'CREEP'
                        : state.actualGear === -1
                        ? 'REV'
                        : state.transmissionType === 'CVT' && state.gearSelector === 'S'
                        ? state.torqueConverterLockup
                          ? 'S LU'
                          : 'CVT S'
                        : state.transmissionType === 'CVT' && state.gearSelector === 'B'
                        ? state.torqueConverterLockup
                          ? 'B LU'
                          : 'CVT B'
                        : state.transmissionType === 'CVT' && state.actualGear > 0
                        ? state.torqueConverterLockup
                          ? 'CVT LU'
                          : 'CVT'
                        : state.manualLockGear !== null
                        ? `M${state.manualLockGear} LOCK`
                        : state.transmissionType === '5MT' || state.transmissionType === '6MT'
                        ? state.actualGear > 0
                          ? `MT ${state.actualGear}`
                          : 'NEUT'
                        : state.torqueConverterLockup
                        ? `AT${state.actualGear} LU`
                        : state.actualGear > 0
                        ? `GEAR ${state.actualGear}`
                        : state.isRunning
                        ? 'IDLE'
                        : 'READY'}
                    </text>
                    <line x1="36" y1="5" x2="36" y2="37" stroke="#93c5fd" strokeOpacity="0.32" strokeWidth="1" />
                    <text x="63" y="12" textAnchor="middle" fontSize="7.2" fontWeight="700" fontFamily="Outfit, sans-serif" fill="#bfdbfe" letterSpacing="0.06em">
                      AVG
                    </text>
                    <text x="63" y="26.5" textAnchor="middle" fontSize="13.5" fontWeight="700" fontFamily="JetBrains Mono, monospace" fill="#f8fafc">
                      {state.fuelAvgKmL.toFixed(1)}
                    </text>
                    <text x="63" y="36.5" textAnchor="middle" fontSize="7.2" fontWeight="600" fontFamily="JetBrains Mono, monospace" fill="#bae6fd">
                      km/L
                    </text>
                  </g>
                </g>

                {/* INDEPENDENT IG1 WARNING & TELLTALE LAMPS (Stay illuminated during cranking while Optitron dials go dark) */}
                <g>
                  {lowFuelOn && (
                    <circle
                      cx="79"
                      cy="249"
                      r="4"
                      fill="#f59e0b"
                      style={{ opacity: isCranking ? Math.max(0.8, lowVoltageRatio) : 1 }}
                    />
                  )}
                  <g
                    transform="translate(226, 162)"
                    className="cursor-pointer touch-none"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      onToggleSeatbelt?.();
                    }}
                    style={{
                      opacity: seatbeltWarnOn
                        ? isCranking
                          ? Math.max(0.8, lowVoltageRatio)
                          : 1
                        : 0.08 * dialOpacity,
                    }}
                  >
                    <title>Tap to buckle / unbuckle seatbelt</title>
                    <rect x="-4" y="-4" width="26" height="26" fill="transparent" />
                    <circle cx="9" cy="3.5" r="3" fill="#ef4444" />
                    <path d="M3 16 L5.5 8.5 L12.5 8.5 L15 16 Z" fill="#ef4444" />
                    <line x1="2" y1="6.5" x2="15" y2="17" stroke="#070a0f" strokeWidth="2.2" />
                    <line x1="2" y1="6.5" x2="15" y2="17" stroke="#ef4444" strokeWidth="1.2" />
                  </g>

                  <g
                    transform="translate(334, 160)"
                    style={{
                      opacity: brakeWarnOn
                        ? isCranking
                          ? Math.max(0.8, lowVoltageRatio)
                          : 1
                        : 0.08 * dialOpacity,
                    }}
                  >
                    <circle cx="11" cy="11" r="7.5" fill="none" stroke="#ef4444" strokeWidth="1.8" />
                    <path d="M 3 5.5 A 10.5 10.5 0 0 0 3 16.5" fill="none" stroke="#ef4444" strokeWidth="1.8" strokeLinecap="round" />
                    <path d="M 19 5.5 A 10.5 10.5 0 0 1 19 16.5" fill="none" stroke="#ef4444" strokeWidth="1.8" strokeLinecap="round" />
                    <rect x="10.1" y="6.8" width="1.8" height="5.5" fill="#ef4444" />
                    <circle cx="11" cy="14.5" r="1.1" fill="#ef4444" />
                  </g>

                  <g
                    transform="translate(258, 214)"
                    style={{
                      opacity: checkEngineOn
                        ? isCranking
                          ? Math.max(0.8, lowVoltageRatio)
                          : 1
                        : 0.07 * dialOpacity,
                    }}
                  >
                    <path d="M4 5 H14 L16 7 H19 V12 H16 L14 14 H6 L4 11 H2 V7 H4 Z" fill="none" stroke="#f59e0b" strokeWidth="1.6" />
                    <line x1="9" y1="2.5" x2="9" y2="5" stroke="#f59e0b" strokeWidth="1.6" />
                  </g>

                  <g
                    transform="translate(300, 215)"
                    style={{
                      opacity: absWarnOn
                        ? isCranking
                          ? Math.max(0.8, lowVoltageRatio)
                          : 1
                        : 0.08 * dialOpacity,
                    }}
                  >
                    <rect x="0" y="0" width="24" height="12.5" rx="2" fill="none" stroke="#f59e0b" strokeWidth="1.25" />
                    <text x="12" y="9.2" fill="#f59e0b" fontSize="7.8" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="middle">ABS</text>
                  </g>

                  <g
                    transform={`translate(${engineVariant === '1ZZ-FE-4WD' ? 252 : 271}, 232)`}
                    style={{
                      opacity: brandModeOn
                        ? isCranking
                          ? Math.max(0.75, lowVoltageRatio)
                          : 1
                        : 0.08 * dialOpacity,
                    }}
                    filter={brandModeOn ? 'url(#telltaleGlow)' : undefined}
                  >
                    <rect x="0" y="0" width="34" height="12" rx="2" fill="none" stroke="#38bdf8" strokeWidth="1.2" />
                    <text x="17" y="8.8" fill="#38bdf8" fontSize="7.6" fontWeight="700" fontFamily="JetBrains Mono, monospace" textAnchor="middle">SNOW</text>
                  </g>

                  {engineVariant === '1ZZ-FE-4WD' && (
                    <g
                      transform="translate(292, 232)"
                      style={{
                        opacity: diffLockOn
                          ? isCranking
                            ? Math.max(0.75, lowVoltageRatio)
                            : 1
                          : isPowered
                          ? 0.35 * dialOpacity
                          : 0.08 * dialOpacity,
                      }}
                      filter={diffLockOn ? 'url(#telltaleGlow)' : undefined}
                    >
                      <rect
                        x="0"
                        y="0"
                        width="30"
                        height="12"
                        rx="2"
                        fill="none"
                        stroke={diffLockOn ? '#f59e0b' : '#4ade80'}
                        strokeWidth="1.2"
                      />
                      <text
                        x="15"
                        y="8.8"
                        fill={diffLockOn ? '#fbbf24' : '#4ade80'}
                        fontSize="7.4"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                        textAnchor="middle"
                      >
                        4WD
                      </text>
                    </g>
                  )}

                  <g
                    transform="translate(568, 162)"
                    style={{
                      opacity: oilWarnOn
                        ? isCranking
                          ? Math.max(0.8, lowVoltageRatio)
                          : 1
                        : 0.07 * dialOpacity,
                    }}
                  >
                    <path d="M2 10 L6 10 L8 7 L14 7 L17 9 L19 7" fill="none" stroke="#ef4444" strokeWidth="1.6" />
                    <circle cx="20.5" cy="10" r="1.1" fill="#ef4444" />
                  </g>

                  <g
                    transform="translate(568, 185)"
                    style={{
                      opacity: batteryWarnOn
                        ? isCranking
                          ? Math.max(0.8, lowVoltageRatio)
                          : 1
                        : 0.07 * dialOpacity,
                    }}
                  >
                    <rect x="2" y="3" width="16" height="11" rx="1" fill="none" stroke="#ef4444" strokeWidth="1.5" />
                    <line x1="5" y1="8.5" x2="8.5" y2="8.5" stroke="#ef4444" strokeWidth="1.4" />
                    <line x1="12" y1="8.5" x2="15.5" y2="8.5" stroke="#ef4444" strokeWidth="1.4" />
                    <line x1="13.75" y1="6.8" x2="13.75" y2="10.2" stroke="#ef4444" strokeWidth="1.4" />
                  </g>

                  <g
                    transform="translate(402, 54)"
                    className="cursor-pointer touch-none"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      onToggleTurn?.('LEFT');
                    }}
                    style={{ opacity: leftTurnOn ? 1 : isPowered ? 0.08 * Math.max(0.25, dialOpacity) : 0.025 }}
                  >
                    <title>Left Turn Signal (Q)</title>
                    <rect x="-8" y="-8" width="38" height="32" fill="transparent" />
                    <polygon points="0,8 12,-2 12,4 22,4 22,12 12,12 12,18" fill="#4ade80" filter={leftTurnOn ? 'url(#greenGearGlow)' : undefined} />
                  </g>

                  <g transform="translate(449, 68)" style={{ opacity: highBeamOn ? 1 : isPowered ? 0.08 : 0.025 }} filter={highBeamOn ? 'url(#telltaleGlow)' : undefined}>
                    <title>High Beam</title>
                    <path d="M11 4 C16 4 19 6.5 19 9.5 C19 12.5 16 15 11 15 Z" fill="#38bdf8" />
                    <line x1="2" y1="5.5" x2="9" y2="5.5" stroke="#38bdf8" strokeWidth="1.5" strokeLinecap="round" />
                    <line x1="2" y1="8.2" x2="9" y2="8.2" stroke="#38bdf8" strokeWidth="1.5" strokeLinecap="round" />
                    <line x1="2" y1="10.9" x2="9" y2="10.9" stroke="#38bdf8" strokeWidth="1.5" strokeLinecap="round" />
                    <line x1="2" y1="13.6" x2="9" y2="13.6" stroke="#38bdf8" strokeWidth="1.5" strokeLinecap="round" />
                  </g>

                  <g
                    transform="translate(496, 54)"
                    className="cursor-pointer touch-none"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      onToggleTurn?.('RIGHT');
                    }}
                    style={{ opacity: rightTurnOn ? 1 : isPowered ? 0.08 : 0.025 }}
                  >
                    <title>Right Turn Signal (E)</title>
                    <rect x="-8" y="-8" width="38" height="32" fill="transparent" />
                    <polygon points="22,8 10,-2 10,4 0,4 0,12 10,12 10,18" fill="#4ade80" filter={rightTurnOn ? 'url(#greenGearGlow)' : undefined} />
                  </g>

                  <g transform="translate(148, 160)" style={{ opacity: tailLampOn ? 1 : isPowered ? 0.08 : 0.025 }} filter={tailLampOn ? 'url(#telltaleGlow)' : undefined}>
                    <title>Tail / Parking Lights On</title>
                    <path d="M8 5 C5 5 3 7 3 9.5 C3 12 5 14 8 14 Z" fill="#4ade80" />
                    <path d="M12 5 C15 5 17 7 17 9.5 C17 12 15 14 12 14 Z" fill="#4ade80" />
                    <line x1="0" y1="6.5" x2="2" y2="5.5" stroke="#4ade80" strokeWidth="1.4" strokeLinecap="round" />
                    <line x1="0" y1="9.5" x2="2" y2="9.5" stroke="#4ade80" strokeWidth="1.4" strokeLinecap="round" />
                    <line x1="0" y1="12.5" x2="2" y2="13.5" stroke="#4ade80" strokeWidth="1.4" strokeLinecap="round" />
                    <line x1="18" y1="5.5" x2="20" y2="6.5" stroke="#4ade80" strokeWidth="1.4" strokeLinecap="round" />
                    <line x1="18" y1="9.5" x2="20" y2="9.5" stroke="#4ade80" strokeWidth="1.4" strokeLinecap="round" />
                    <line x1="18" y1="13.5" x2="20" y2="12.5" stroke="#4ade80" strokeWidth="1.4" strokeLinecap="round" />
                  </g>

                  <g
                    transform="translate(684, 158)"
                    className="cursor-pointer touch-none"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      onToggleDoor?.();
                    }}
                    style={{ opacity: doorWarnOn ? 1 : isPowered ? 0.08 : 0.025 }}
                    filter={doorWarnOn ? 'url(#telltaleGlow)' : undefined}
                  >
                    <title>Tap to open / close door</title>
                    <rect x="-4" y="-4" width="28" height="28" fill="transparent" />
                    <rect x="5" y="2" width="10" height="17" rx="2.5" fill="#ef4444" />
                    <line x1="3" y1="9" x2="0" y2="13" stroke="#ef4444" strokeWidth="1.8" strokeLinecap="round" />
                    <line x1="17" y1="9" x2="20" y2="13" stroke="#ef4444" strokeWidth="1.8" strokeLinecap="round" />
                  </g>

                  <g transform="translate(762, 160)" style={{ opacity: fogLampOn ? 1 : isPowered ? 0.08 : 0.025 }} filter={fogLampOn ? 'url(#telltaleGlow)' : undefined}>
                    <title>Front Fog Lights On</title>
                    <path d="M11.5 4 C16.5 4 19.5 6.5 19.5 9.5 C19.5 12.5 16.5 15 11.5 15 Z" fill="#4ade80" />
                    <line x1="1.5" y1="7.5" x2="9.5" y2="5.5" stroke="#4ade80" strokeWidth="1.4" strokeLinecap="round" />
                    <line x1="1.5" y1="11" x2="9.5" y2="9" stroke="#4ade80" strokeWidth="1.4" strokeLinecap="round" />
                    <line x1="1.5" y1="14.5" x2="9.5" y2="12.5" stroke="#4ade80" strokeWidth="1.4" strokeLinecap="round" />
                    <path d="M5.5 4.2 Q3.6 7.0 5.5 9.6 Q7.4 12.2 5.5 15.2" fill="none" stroke="#4ade80" strokeWidth="1.5" strokeLinecap="round" />
                  </g>
                </g>

                {/* PHYSICAL NEEDLES WITH ROTATIONAL MOTION BLUR + BLOOM */}
                <g style={{ opacity: needleOpacity }}>
                  {renderNeedleMotionTrails(120, 206, fuelAngle, 8, 72, premioFuelVelDeg, '#ff3b3b', 2.4, 0.9)}
                  <g transform={`rotate(${fuelAngle} 120 206)`}>
                    <polygon points="106,203.4 192,204.9 192,207.1 106,208.6" fill="#ff3b3b" filter={isPowered && bloomActive ? 'url(#redNeedleGlow)' : undefined} />
                    {isPowered && bloomActive && (
                      <line x1="128" y1="206" x2="191" y2="206" stroke="#fecaca" strokeWidth="0.9" strokeOpacity={Math.min(0.85, safeBloom * 0.45).toFixed(2)} />
                    )}
                    <circle cx="120" cy="206" r="10" fill="#141820" stroke="#334155" strokeWidth="1.4" />
                    <circle cx="120" cy="206" r="4" fill="#090c10" />
                  </g>

                  {renderNeedleMotionTrails(800, 206, tempAngle, 8, 72, premioTempVelDeg, '#ff3b3b', 2.4, 0.9)}
                  <g transform={`rotate(${tempAngle} 800 206)`}>
                    <polygon points="786,203.4 872,204.9 872,207.1 786,208.6" fill="#ff3b3b" filter={isPowered && bloomActive ? 'url(#redNeedleGlow)' : undefined} />
                    {isPowered && bloomActive && (
                      <line x1="808" y1="206" x2="871" y2="206" stroke="#fecaca" strokeWidth="0.9" strokeOpacity={Math.min(0.85, safeBloom * 0.45).toFixed(2)} />
                    )}
                    <circle cx="800" cy="206" r="10" fill="#141820" stroke="#334155" strokeWidth="1.4" />
                    <circle cx="800" cy="206" r="4" fill="#090c10" />
                  </g>

                  {renderNeedleMotionTrails(288, 178, speedAngle, 12, 106, premioSpeedVelDeg, '#ef4444', 2.5, 0.85)}
                  <g transform={`rotate(${speedAngle} 288 178)`}>
                    <polygon points="266,175.5 394,177.2 394,178.8 266,180.5" fill="#ef4444" filter={isPowered && bloomActive ? 'url(#redNeedleGlow)' : undefined} />
                    {isPowered && bloomActive && (
                      <line x1="300" y1="178" x2="392" y2="178" stroke="#fecaca" strokeWidth="1.05" strokeOpacity={Math.min(0.9, safeBloom * 0.5).toFixed(2)} />
                    )}
                    <circle cx="288" cy="178" r="14" fill="#141820" stroke="#334155" strokeWidth="1.5" />
                    <circle cx="288" cy="178" r="5" fill="#090c10" />
                  </g>

                  {renderNeedleMotionTrails(632, 178, rpmAngle, 12, 106, premioRpmVelDeg, '#ef4444', 2.5, 0.85)}
                  <g transform={`rotate(${rpmAngle} 632 178)`}>
                    <polygon points="610,175.5 738,177.2 738,178.8 610,180.5" fill="#ef4444" filter={isPowered && bloomActive ? 'url(#redNeedleGlow)' : undefined} />
                    {isPowered && bloomActive && (
                      <line x1="644" y1="178" x2="736" y2="178" stroke="#fecaca" strokeWidth="1.05" strokeOpacity={Math.min(0.9, safeBloom * 0.5).toFixed(2)} />
                    )}
                    <circle cx="632" cy="178" r="14" fill="#141820" stroke="#334155" strokeWidth="1.5" />
                    <circle cx="632" cy="178" r="5" fill="#090c10" />
                  </g>
                </g>

                {/* Physical ODO / Trip Reset Stalk Pin (Tap: cycle ODO/Trip A/Trip B · Hold: reset Trip) */}
                <g
                  className="cursor-pointer"
                  onPointerDown={handleStalkDown}
                  onPointerUp={handleStalkUp}
                  onPointerLeave={handleStalkCancel}
                  onPointerCancel={handleStalkCancel}
                >
                  <title>Tap: switch ODO / Trip A / Trip B · Hold 0.5s: reset active Trip</title>
                  <circle cx="152" cy="285" r="8.5" fill="transparent" />
                  <circle
                    cx="152"
                    cy="285"
                    r={stalkPressed ? 6.2 : 7}
                    fill={stalkPressed ? '#10151f' : '#181c24'}
                    stroke={stalkPressed ? '#38bdf8' : '#334155'}
                    strokeWidth="1.5"
                  />
                  <circle cx="152" cy="285" r="3" fill={stalkPressed ? '#38bdf8' : '#0f1318'} />
                </g>
                <g
                  className="cursor-pointer touch-none"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    (onResetFuelAvg || onToggleOdoMode)?.();
                  }}
                >
                  <title>Tap to reset Fuel Average</title>
                  <circle cx="768" cy="285" r="7" fill="#181c24" stroke="#334155" strokeWidth="1.5" />
                  <circle cx="768" cy="285" r="3" fill="#0f1318" />
                </g>
              </>
            )}

            {/* Top Smoked Glass Glare Overlay */}
            <rect x="0" y="0" width="920" height="330" fill="url(#glassReflection)" pointerEvents="none" />
          </svg>
        </div>

        {/* Subtle Bottom Steering Column Shroud & Trim Hint */}
        {!compact && (
          <div className="hidden sm:flex mx-auto mt-1 items-center justify-center gap-3">
            <div className={`hidden sm:block flex-1 h-1 rounded-full opacity-80 ${isPremio ? 'tex-walnut-trim' : 'tex-brushed-alloy'}`} />
            <div className="w-24 h-1.5 rounded-t-full tex-brushed-alloy border-t border-white/15" />
            <div className={`hidden sm:block flex-1 h-1 rounded-full opacity-80 ${isPremio ? 'tex-walnut-trim' : 'tex-brushed-alloy'}`} />
          </div>
        )}
      </div>
    </div>
  );
};
