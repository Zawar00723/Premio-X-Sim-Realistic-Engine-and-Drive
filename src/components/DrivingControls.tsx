import React, { useRef } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  KeyRound,
  Lightbulb,
  Sun,
  Zap,
} from 'lucide-react';
import {
  EngineVariant,
  GearSelector,
  HeadlightMode,
  IgnitionState,
  ManualControlMode,
  RetarderStage,
  SimulatorState,
  TRUCK_CARGO_PRESETS,
  TruckCargoLoad,
  TruckDriveMode,
} from '../types/simulator';
import { getEngineSpec } from '../engine/engineCatalog';
import { isSemiTruckVariant } from '../engine/garageMods';
import { IgnitionKeyModule } from './IgnitionKeyModule';
import { PremioGatedShifter } from './PremioGatedShifter';
import { BikeControls } from './BikeControls';
import { instantPointerButton } from '../utils/pointerControls';

interface DrivingControlsProps {
  state: SimulatorState;
  engineVariant: EngineVariant;
  manualControlMode: ManualControlMode;
  truckCargoLoad?: TruckCargoLoad;
  onInsertKey: () => void;
  onRemoveKey: () => void;
  onSetIgnition: (mode: IgnitionState) => void;
  onCrankStart: () => void;
  onCrankEnd: () => void;
  onKickStroke?: (strength: number) => void;
  onKickLeverPos?: (pos: number) => void;
  onSetChoke?: (level: number) => void;
  onSelectGear: (gear: GearSelector) => void;
  onPaddleShift: (dir: -1 | 1) => void;
  onThrottleChange: (val: number) => void;
  onBrakeChange: (val: number) => void;
  onClutchChange: (val: number) => void;
  onToggleBrakeHold: () => void;
  onToggleParkingBrake: () => void;
  onToggleDoor: () => void;
  onSetHeadlightMode: (mode: HeadlightMode) => void;
  onToggleHighBeam: () => void;
  onToggleFogLights: () => void;
  onToggleTurn: (dir: 'LEFT' | 'RIGHT') => void;
  onToggleHazard: () => void;
  onJumpStart: () => void;
  onSetTruckCargo?: (load: TruckCargoLoad) => void;
  onSetTruckDriveMode?: (mode: TruckDriveMode) => void;
  onSetRetarderStage?: (stage: RetarderStage) => void;
  isPhoneLandscape?: boolean;
}

const HEADLIGHT_MODES: { id: HeadlightMode; label: string }[] = [
  { id: 'OFF', label: 'OFF' },
  { id: 'AUTO', label: 'AUTO' },
  { id: 'PARK', label: 'PARK' },
  { id: 'LOW', label: 'LOW' },
];

const CARGO_ORDER: TruckCargoLoad[] = [
  'BOBTAIL',
  'EMPTY_TRAILER',
  'CONTAINER_20FT',
  'CONTAINER_40FT',
  'HEAVY_44T',
];

export const DrivingControls: React.FC<DrivingControlsProps> = ({
  state,
  engineVariant,
  manualControlMode,
  truckCargoLoad = 'BOBTAIL',
  onInsertKey,
  onRemoveKey,
  onSetIgnition,
  onCrankStart,
  onCrankEnd,
  onKickStroke,
  onKickLeverPos,
  onSetChoke,
  onSelectGear,
  onPaddleShift,
  onThrottleChange,
  onBrakeChange,
  onClutchChange,
  onToggleBrakeHold,
  onToggleParkingBrake,
  onToggleDoor,
  onSetHeadlightMode,
  onToggleHighBeam,
  onToggleFogLights,
  onToggleTurn,
  onToggleHazard,
  onJumpStart,
  onSetTruckCargo,
  onSetTruckDriveMode,
  onSetRetarderStage,
  isPhoneLandscape = false,
}) => {
  const spec = getEngineSpec(engineVariant);
  const isBike = spec.vehicleKind === 'BIKE';
  const isSemi = isSemiTruckVariant(engineVariant);
  const isManual =
    state.transmissionType === '6MT' ||
    state.transmissionType === '5MT' ||
    state.transmissionType === '4MT' ||
    state.transmissionType === '16MT';
  const showClutchPedal = isManual && manualControlMode === 'CLUTCH';
  const isPremioTrim =
    engineVariant === '1ZZ-FE' ||
    engineVariant === '1ZZ-FE-4WD' ||
    engineVariant === '1NZ-FE' ||
    engineVariant === '1AZ-FSE';

  const throttlePadRef = useRef<HTMLDivElement | null>(null);
  const mobileThrottlePadRef = useRef<HTMLDivElement | null>(null);
  const brakePadRef = useRef<HTMLDivElement | null>(null);
  const mobileBrakePadRef = useRef<HTMLDivElement | null>(null);
  const clutchPadRef = useRef<HTMLDivElement | null>(null);
  const mobileClutchPadRef = useRef<HTMLDivElement | null>(null);
  const activeThrottlePointer = useRef<number | null>(null);
  const activeBrakePointer = useRef<number | null>(null);
  const activeClutchPointer = useRef<number | null>(null);
  const [clutchHold, setClutchHold] = React.useState(false);

  React.useEffect(() => {
    if (!showClutchPedal && clutchHold) {
      setClutchHold(false);
    }
  }, [showClutchPedal, clutchHold]);

  const updateThrottleFromPointer = (el: HTMLDivElement | null, clientY: number) => {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const rel = 1 - (clientY - rect.top) / rect.height;
    const clamped = Math.max(0.05, Math.min(1, rel));
    onThrottleChange(clamped);
  };

  const updateBrakeFromPointer = (el: HTMLDivElement | null, clientY: number) => {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const rel = 1 - (clientY - rect.top) / rect.height;
    // Clamp minimum touch to 0.15 so touching anywhere satisfies Toyota Shift Lock (> 0.1)
    const clamped = Math.max(0.15, Math.min(1, rel));
    onBrakeChange(clamped);
  };

  const makeThrottleHandlers = (ref: React.RefObject<HTMLDivElement | null>) => ({
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      activeThrottlePointer.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      updateThrottleFromPointer(ref.current, e.clientY);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (activeThrottlePointer.current !== e.pointerId) return;
      updateThrottleFromPointer(ref.current, e.clientY);
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      if (activeThrottlePointer.current !== e.pointerId) return;
      activeThrottlePointer.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      onThrottleChange(0);
    },
    onPointerCancel: () => {
      activeThrottlePointer.current = null;
      onThrottleChange(0);
    },
    onLostPointerCapture: () => {
      activeThrottlePointer.current = null;
      onThrottleChange(0);
    },
  });

  const makeBrakeHandlers = (ref: React.RefObject<HTMLDivElement | null>) => ({
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      activeBrakePointer.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      updateBrakeFromPointer(ref.current, e.clientY);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (activeBrakePointer.current !== e.pointerId) return;
      updateBrakeFromPointer(ref.current, e.clientY);
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      if (activeBrakePointer.current !== e.pointerId) return;
      activeBrakePointer.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      onBrakeChange(0);
    },
    onPointerCancel: () => {
      activeBrakePointer.current = null;
      onBrakeChange(0);
    },
    onLostPointerCapture: () => {
      activeBrakePointer.current = null;
      onBrakeChange(0);
    },
  });

  const updateClutchFromPointer = (el: HTMLDivElement | null, clientY: number) => {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const rel = 1 - (clientY - rect.top) / rect.height;
    const clamped = Math.max(0, Math.min(1, (rel - 0.04) / 0.92));
    onClutchChange(clamped);
  };

  const makeClutchHandlers = (ref: React.RefObject<HTMLDivElement | null>) => ({
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      if (clutchHold) setClutchHold(false);
      activeClutchPointer.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      updateClutchFromPointer(ref.current, e.clientY);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (activeClutchPointer.current !== e.pointerId) return;
      updateClutchFromPointer(ref.current, e.clientY);
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      if (activeClutchPointer.current !== e.pointerId) return;
      activeClutchPointer.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      onClutchChange(0);
    },
    onPointerCancel: () => {
      activeClutchPointer.current = null;
      onClutchChange(0);
    },
    onLostPointerCapture: () => {
      activeClutchPointer.current = null;
      if (!clutchHold) onClutchChange(0);
    },
  });

  const toggleClutchHold = () => {
    const next = !clutchHold;
    setClutchHold(next);
    onClutchChange(next ? 1 : 0);
  };

  // Dynamic pedal-only vibration when brake, throttle, clutch bite, or manual lug/jerk is active
  const manualLugAmp = (state.manualLugLevel || 0) * 2.15;
  const drivelineJerkAmp = Math.min(1.5, Math.abs(state.drivelineOscRpm || 0) / 280);
  const pedalNow =
    state.brake > 0.05 ||
    (state.throttle > 0.03 && state.isRunning) ||
    manualLugAmp > 0.04 ||
    drivelineJerkAmp > 0.05
      ? performance.now()
      : 0;

  // Brake pedal shake: scales with brake amount applied & current vehicle speed (+ ABS pulse + lugging shudder)
  const brakeSpeedFactor = Math.min(1.6, Math.pow(Math.max(0, state.speedKmh) / 130, 0.85));
  const brakeAbsBoost = state.absActive ? 1.6 : 1.0;
  const brakeShakeAmp =
    (state.brake > 0.05
      ? state.brake * (0.28 + brakeSpeedFactor * 2.85) * brakeAbsBoost
      : 0) +
    (state.actualGear >= 1 && state.clutch < 0.7 ? manualLugAmp * 0.65 + drivelineJerkAmp * 0.45 : 0);
  const brakeFreq = state.absActive ? 0.19 : 0.075 + Math.min(0.11, state.speedKmh * 0.00055);
  const brakeShakeStyle: React.CSSProperties | undefined =
    brakeShakeAmp > 0.02
      ? {
          transform: `translate3d(${(Math.sin(pedalNow * brakeFreq) * brakeShakeAmp * 0.85).toFixed(2)}px, ${(Math.cos(pedalNow * (brakeFreq * 1.37)) * brakeShakeAmp).toFixed(2)}px, 0) rotate(${(Math.sin(pedalNow * (brakeFreq * 0.82)) * brakeShakeAmp * 0.3).toFixed(2)}deg)`,
          willChange: 'transform',
        }
      : undefined;

  // Throttle pedal shake: scales with acceleration intensity, manual lugging shudder, and 1st-gear driveline bounce
  const rpmLoadFactor = state.isRunning ? Math.min(1.25, Math.max(0.15, state.rpm / 5400)) : 0;
  const accelIntensity =
    state.throttle > 0.03 && state.isRunning
      ? state.throttle *
        (0.42 +
          rpmLoadFactor * 0.68 +
          Math.min(0.45, Math.max(0, state.turboBoostPsi) / 20) +
          Math.min(0.65, state.wheelSlipRatio * 1.45))
      : 0;
  const speedIntensity = Math.min(1.4, Math.pow(Math.max(0, state.speedKmh) / 145, 0.88));
  const throttleShakeAmp =
    (accelIntensity > 0 ? accelIntensity * (0.55 + speedIntensity * 1.75) : 0) +
    manualLugAmp * (0.55 + state.throttle * 0.65) +
    drivelineJerkAmp * 0.72;
  const throttleFreq =
    manualLugAmp > 0.25
      ? 0.068
      : 0.085 + Math.min(0.14, (state.rpm / 8000) * 0.09 + (state.speedKmh / 300) * 0.05);
  const throttleShakeStyle: React.CSSProperties | undefined =
    throttleShakeAmp > 0.02
      ? {
          transform: `translate3d(${(Math.sin(pedalNow * throttleFreq) * throttleShakeAmp * 0.8).toFixed(2)}px, ${(Math.cos(pedalNow * (throttleFreq * 1.31)) * throttleShakeAmp).toFixed(2)}px, 0) rotate(${(Math.sin(pedalNow * (throttleFreq * 0.77)) * throttleShakeAmp * 0.28).toFixed(2)}deg)`,
          willChange: 'transform',
        }
      : undefined;

  const clutchBiteFrac =
    isManual && state.isRunning && state.actualGear !== 0 && state.clutch > 0.05 && state.clutch < 0.72
      ? 1 - Math.abs(state.clutch - 0.38) / 0.34
      : 0;
  const clutchShakeAmp =
    isManual && state.isRunning
      ? manualLugAmp * 0.85 + drivelineJerkAmp * 0.8 + Math.max(0, clutchBiteFrac) * 1.15
      : 0;
  const clutchShakeStyle: React.CSSProperties | undefined =
    clutchShakeAmp > 0.03
      ? {
          transform: `translate3d(${(Math.sin(pedalNow * 0.072) * clutchShakeAmp * 0.75).toFixed(2)}px, ${(Math.cos(pedalNow * 0.105) * clutchShakeAmp).toFixed(2)}px, 0)`,
          willChange: 'transform',
        }
      : undefined;

  const isPowered = state.ignition === 'ON' || state.ignition === 'START';
  const leftLit =
    state.flasherPhaseOn && (state.hazardOn || (isPowered && state.turnSignal === 'LEFT'));
  const rightLit =
    state.flasherPhaseOn && (state.hazardOn || (isPowered && state.turnSignal === 'RIGHT'));
  const highBeamCanLit =
    state.highBeam &&
    (state.headlightMode === 'LOW' || (state.headlightMode === 'AUTO' && isPowered));
  const fogCanLit =
    state.fogLights &&
    (state.headlightMode === 'PARK' ||
      state.headlightMode === 'LOW' ||
      (state.headlightMode === 'AUTO' && isPowered));

  const gearboxHeaderLabel = isBike
    ? `${spec.modelLabel} ${state.transmissionType} Foot Shift`
    : state.transmissionType === '16MT'
    ? 'Kenworth Eaton 16-Spd'
    : state.transmissionType === '12AT'
    ? engineVariant === 'ACTROS-OM471'
      ? 'Actros PowerShift 12'
      : engineVariant === 'VOLVO-D16'
      ? 'Volvo I-Shift 12'
      : 'Scania Opticruise 12'
    : state.transmissionType === '16AT'
    ? 'MAN TipMatic 16'
    : isManual
    ? `${spec.modelLabel} ${state.transmissionType} ${
        manualControlMode === 'PADDLES'
          ? 'Paddles'
          : manualControlMode === 'CLUTCH'
          ? 'Clutch'
          : 'H-Gate'
      }`
    : state.transmissionType === 'DSG6'
    ? engineVariant === 'VR38-V6TT'
      ? 'GT-R GR6 6-DCT'
      : engineVariant === 'F140-V12'
      ? 'Ferrari F1 6-DCT'
      : engineVariant === '1LR-V10'
      ? 'Lexus LFA 6-ASG'
      : 'VW Golf 6-DSG'
    : state.transmissionType === '6AT'
    ? `${spec.modelLabel} 6AT`
    : state.transmissionType === 'CVT'
    ? '2.0G Super CVT-i'
    : 'Premio X 4AT';

  const gearboxStatusLabel =
    state.actualGear === -1
      ? 'Reverse'
      : state.actualGear === 0
      ? isManual
        ? 'Neutral'
        : 'Park/Neutral'
      : state.transmissionType === '16MT'
      ? `Gear ${state.actualGear}/16${
          showClutchPedal
            ? state.clutch > 0.42
              ? ' · Clutch In'
              : ' · Engaged'
            : ''
        }`
      : isManual
      ? `Gear ${state.actualGear}${
          showClutchPedal
            ? state.clutch > 0.42
              ? ' · Clutch In'
              : ' · Engaged'
            : state.torqueConverterLockup
            ? ' · Engaged'
            : ' · Slip'
        }`
      : state.manualLockGear !== null
      ? `M${state.manualLockGear} · Manual`
      : state.transmissionType === 'DSG6' ||
        state.transmissionType === '12AT' ||
        state.transmissionType === '16AT'
      ? `${state.gearSelector}${state.actualGear}${state.torqueConverterLockup ? ' · Locked' : ' · Clutch'}`
      : state.transmissionType === 'CVT'
      ? `${state.gearSelector === 'S' ? 'Sport ' : state.gearSelector === 'B' ? 'Brake ' : ''}${state.cvtRatio.toFixed(2)}:1${state.torqueConverterLockup ? ' · Lockup' : ''}`
      : `Gear ${state.actualGear}${state.torqueConverterLockup ? ' · Lockup' : ''}`;

  const renderTruckFleetBar = (isCompactBar = false) => {
    if (!isSemi) return null;
    const psi = Math.round(state.airPressurePsi ?? 116);
    const cargo = TRUCK_CARGO_PRESETS[truckCargoLoad] ?? TRUCK_CARGO_PRESETS.BOBTAIL;
    const driveMode = state.truckDriveMode ?? 'STANDARD';
    const retarder = state.retarderStage ?? 0;
    const nextCargo = () => {
      const idx = CARGO_ORDER.indexOf(truckCargoLoad);
      onSetTruckCargo?.(CARGO_ORDER[(idx + 1) % CARGO_ORDER.length]);
    };

    return (
      <div
        className={`w-full max-w-[1040px] mx-auto rounded-lg sm:rounded-xl tex-console-panel border ${
          state.lowAirWarning ? 'border-red-500/65' : 'border-white/[0.08]'
        } ${isCompactBar ? 'px-1.5 py-1 gap-1' : 'px-3 py-1.5 gap-2'} flex flex-wrap items-center justify-between text-[9.5px] sm:text-xs font-mono-tabular shrink-0`}
      >
        {/* Air Pressure Status */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`px-1.5 py-0.5 rounded font-bold ${
              state.springBrakeApplied
                ? 'bg-red-600/35 text-red-200 border border-red-400/70'
                : state.lowAirWarning
                ? 'bg-red-500/25 text-red-300 border border-red-400/50'
                : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
            }`}
          >
            {state.springBrakeApplied ? `SPRING LOCK ${psi} PSI` : state.lowAirWarning ? `LOW AIR ${psi} PSI` : `AIR ${psi} PSI`}
          </span>
        </div>

        {/* Cargo Load Selector */}
        <button
          type="button"
          {...instantPointerButton(nextCargo)}
          title="Tap to cycle semi-truck trailer & container weight"
          className="min-h-[24px] sm:min-h-[28px] px-2 rounded-md border border-sky-400/40 bg-sky-500/15 text-sky-200 font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
        >
          <span>Cargo: {cargo.shortLabel}</span>
        </button>

        {/* Drive Mode (ECO / STD / PWR) */}
        <div className="flex items-center gap-0.5 bg-black/45 border border-white/[0.08] rounded-md p-0.5">
          {(['ECO', 'STANDARD', 'POWER'] as TruckDriveMode[]).map((m) => (
            <button
              key={m}
              type="button"
              {...instantPointerButton(() => onSetTruckDriveMode?.(m))}
              className={`min-h-[22px] sm:min-h-[26px] px-1.5 rounded text-[9px] sm:text-[10.5px] font-bold transition-colors cursor-pointer ${
                driveMode === m
                  ? m === 'POWER'
                    ? 'bg-orange-500/30 text-orange-200 border border-orange-400/60'
                    : m === 'ECO'
                    ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/60'
                    : 'bg-sky-500/25 text-sky-100 border border-sky-400/60'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              {m === 'STANDARD' ? 'STD' : m === 'POWER' ? 'PWR' : 'ECO'}
            </button>
          ))}
        </div>

        {/* Retarder / Jake Brake Stage */}
        <div className="flex items-center gap-0.5 bg-black/45 border border-white/[0.08] rounded-md p-0.5">
          <span className="text-[9px] sm:text-[10px] text-amber-300 font-semibold px-1">
            {spec.hasJakeBrake ? 'JAKE' : 'RET'}
          </span>
          {([0, 1, 2, 3] as RetarderStage[]).map((stg) => (
            <button
              key={stg}
              type="button"
              {...instantPointerButton(() => onSetRetarderStage?.(stg))}
              className={`min-h-[22px] sm:min-h-[26px] min-w-[22px] px-1 rounded text-[9px] sm:text-[10.5px] font-bold transition-colors cursor-pointer ${
                retarder === stg
                  ? stg === 0
                    ? 'bg-slate-600/45 text-white border border-white/25'
                    : 'bg-amber-500/30 text-amber-200 border border-amber-400/70'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              {stg === 0 ? 'OFF' : stg}
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* MOBILE / PHONE LANDSCAPE CONSOLE */}
      <div
        className={`${
          isPhoneLandscape ? 'w-full h-full flex-1' : 'md:hidden w-full shrink-0'
        } flex flex-col gap-1 min-h-0`}
      >
        {/* Top Row: Draggable Key Box + Rotary Ignition Cylinder */}
        <IgnitionKeyModule
          state={state}
          compact
          hasKickStarter={spec.hasKickStarter}
          hasCarbChoke={spec.hasCarbChoke}
          onInsertKey={onInsertKey}
          onRemoveKey={onRemoveKey}
          onSetIgnition={onSetIgnition}
          onCrankStart={onCrankStart}
          onCrankEnd={onCrankEnd}
          onKickStroke={onKickStroke}
          onKickLeverPos={onKickLeverPos}
          onSetChoke={onSetChoke}
        />

        {renderTruckFleetBar(true)}

        {(state.batteryTooLow || state.batteryVoltage < 11.4 || state.jumpStartTimer > 0) && (
          <div
            className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg border text-[10.5px] ${
              state.jumpStartTimer > 0
                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                : 'bg-red-500/15 border-red-400/55 text-red-200'
            }`}
          >
            <span className="font-mono-tabular font-semibold">
              {state.jumpStartTimer > 0
                ? `Jumper Boost: ${state.batteryVoltage.toFixed(1)}V (${Math.ceil(state.jumpStartTimer)}s)`
                : `Battery Weak: ${state.batteryVoltage.toFixed(1)}V`}
            </span>
            <button
              type="button"
              {...instantPointerButton(onJumpStart)}
              className="touch-none min-h-[24px] px-2 rounded-md bg-amber-500/25 border border-amber-400/65 text-amber-100 font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Zap className="w-3 h-3 text-amber-300" />
              <span>{state.jumpStartTimer > 0 ? 'Re-Boost' : 'Jump Start'}</span>
            </button>
          </div>
        )}

        {/* Row 2: Turn Signals + Door Open/Close (cars/trucks only) + Handbrake / Side-Stand */}
        <div className="grid grid-cols-12 gap-1 items-stretch shrink-0">
          <button
            type="button"
            {...instantPointerButton(() => onToggleTurn('LEFT'))}
            aria-label="Left turn signal"
            className={`touch-none ${isBike ? 'col-span-3' : 'col-span-2'} min-h-[28px] rounded-lg text-[10px] font-semibold border flex items-center justify-center transition-colors cursor-pointer ${
              state.turnSignal === 'LEFT'
                ? leftLit
                  ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-200'
                  : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                : 'tex-abs-switch border-white/[0.08] text-slate-400'
            }`}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            {...instantPointerButton(onToggleHazard)}
            aria-label="Hazard lights"
            className={`touch-none col-span-2 min-h-[28px] rounded-lg text-[10px] font-semibold border flex items-center justify-center transition-colors cursor-pointer ${
              state.hazardOn
                ? state.flasherPhaseOn
                  ? 'bg-red-600/35 border-red-400/80 text-red-100'
                  : 'bg-red-500/15 border-red-500/45 text-red-300'
                : 'tex-abs-switch border-red-500/20 text-slate-300'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
          </button>

          <button
            type="button"
            {...instantPointerButton(() => onToggleTurn('RIGHT'))}
            aria-label="Right turn signal"
            className={`touch-none ${isBike ? 'col-span-3' : 'col-span-2'} min-h-[28px] rounded-lg text-[10px] font-semibold border flex items-center justify-center transition-colors cursor-pointer ${
              state.turnSignal === 'RIGHT'
                ? rightLit
                  ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-200'
                  : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                : 'tex-abs-switch border-white/[0.08] text-slate-400'
            }`}
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>

          {!isBike && (
            <button
              type="button"
              {...instantPointerButton(onToggleDoor)}
              className={`touch-none col-span-3 min-h-[28px] rounded-lg text-[10px] font-semibold border flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                state.doorOpen
                  ? 'bg-red-500/20 border-red-400/60 text-red-200'
                  : 'tex-abs-switch border-white/[0.08] text-slate-300'
              }`}
            >
              <DoorOpen className="w-3 h-3 shrink-0" />
              <span>{state.doorOpen ? 'Open' : 'Door'}</span>
            </button>
          )}

          <button
            type="button"
            {...instantPointerButton(onToggleParkingBrake)}
            className={`touch-none ${isBike ? 'col-span-4' : 'col-span-3'} min-h-[28px] rounded-lg text-[10px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              state.parkingBrake
                ? 'bg-red-500/20 border-red-400/55 text-red-200'
                : 'tex-abs-switch border-white/[0.08] text-slate-400'
            }`}
          >
            {isBike ? (state.parkingBrake ? 'Stand Down' : 'Side Stand') : state.parkingBrake ? 'P-Brk On' : 'P-Brk'}
          </button>
        </div>

        {/* Row 3: Headlights Stalk Modes (OFF / AUTO / PARK / LOW + FOG + HIGH BEAM) */}
        <div className="flex items-stretch gap-1 shrink-0">
          <div className="flex-1 min-w-0 grid grid-cols-4 gap-0.5 tex-console-panel p-0.5 rounded-lg border border-white/[0.08]">
            {HEADLIGHT_MODES.map((m) => {
              const active = state.headlightMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  {...instantPointerButton(() => onSetHeadlightMode(m.id))}
                  className={`touch-none min-h-[25px] rounded-md text-[9.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? m.id === 'OFF'
                        ? 'tex-brushed-alloy text-white border border-white/20'
                        : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/60'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            {...instantPointerButton(onToggleFogLights)}
            className={`touch-none min-h-[28px] px-2 rounded-lg text-[10px] font-semibold border flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              fogCanLit
                ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-200'
                : state.fogLights
                ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-300'
                : 'tex-abs-switch border-white/[0.08] text-slate-400'
            }`}
          >
            <svg viewBox="0 0 20 18" className="w-3 h-3 shrink-0" aria-hidden="true">
              <path d="M11 3.5 C15.5 3.5 18.5 6 18.5 9 C18.5 12 15.5 14.5 11 14.5 Z" fill="currentColor" />
              <line x1="2" y1="6.8" x2="9" y2="5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              <line x1="2" y1="10.2" x2="9" y2="8.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              <line x1="2" y1="13.6" x2="9" y2="11.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              <path d="M5.5 3.8 Q3.8 6.5 5.5 9.1 Q7.2 11.7 5.5 14.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <span>Fog</span>
          </button>
          <button
            type="button"
            {...instantPointerButton(onToggleHighBeam)}
            className={`touch-none min-h-[28px] px-2 rounded-lg text-[10px] font-semibold border flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              highBeamCanLit
                ? 'bg-sky-500/25 border-sky-400/70 text-sky-200'
                : state.highBeam
                ? 'bg-sky-500/10 border-sky-400/35 text-sky-300'
                : 'tex-abs-switch border-white/[0.08] text-slate-400'
            }`}
          >
            <Sun className="w-3 h-3 shrink-0" />
            <span>High</span>
          </button>
        </div>

        {/* Main Driving Zone */}
        {isBike ? (
          <div className={`${isPhoneLandscape ? 'flex-1 min-h-0' : 'h-[154px] shrink-0'} overflow-hidden`}>
            <BikeControls
              state={state}
              engineVariant={engineVariant}
              manualControlMode={manualControlMode}
              onSelectGear={onSelectGear}
              onPaddleShift={onPaddleShift}
              onThrottleChange={onThrottleChange}
              onBrakeChange={onBrakeChange}
              onClutchChange={onClutchChange}
              onToggleBrakeHold={onToggleBrakeHold}
              variant="cockpit"
              compact
            />
          </div>
        ) : (
        <div
          className={`grid grid-rows-[minmax(0,1fr)] gap-1 overflow-hidden ${
            isPhoneLandscape ? 'flex-1 min-h-0' : 'h-[144px] shrink-0'
          } ${
            showClutchPedal
              ? 'grid-cols-[minmax(0,22fr)_minmax(0,36fr)_minmax(0,42fr)]'
              : 'grid-cols-12'
          }`}
        >
          {showClutchPedal && (
            <div className="flex flex-col gap-1 h-full min-h-0 min-w-0 overflow-hidden">
              <button
                type="button"
                {...instantPointerButton(toggleClutchHold)}
                className={`touch-none min-h-[22px] shrink-0 px-1 rounded-md text-[9px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  clutchHold
                    ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                    : 'tex-abs-switch border-white/[0.08] text-slate-400'
                }`}
                title="Lock clutch pedal down for easy 1-thumb gear shifts"
              >
                {clutchHold ? 'Cl: In' : 'Cl:Hold'}
              </button>
              <div
                ref={mobileClutchPadRef}
                {...makeClutchHandlers(mobileClutchPadRef)}
                onContextMenu={(e) => e.preventDefault()}
                role="slider"
                aria-label="Clutch pedal"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(state.clutch * 100)}
                tabIndex={0}
                style={clutchShakeStyle}
                className={`motion-shake flex-1 min-h-0 relative rounded-lg tex-rubber-pedal border-2 overflow-hidden touch-none select-none flex flex-col justify-between p-1 ${
                  state.clutch > 0.42 ? 'border-amber-400/80' : 'border-[#333945]'
                }`}
              >
                <div
                  className="absolute inset-x-0 bottom-0 transition-none pointer-events-none bg-gradient-to-t from-amber-500/40 to-amber-300/15"
                  style={{ height: `${Math.round(state.clutch * 100)}%` }}
                />
                <div className="relative z-10 flex items-center justify-between border-b border-dashed border-amber-400/40 pb-0.5">
                  <span className="text-[8px] font-medium text-amber-300/85">In</span>
                  <span className="font-mono-tabular text-[9px] font-semibold text-amber-200">
                    {Math.round(state.clutch * 100)}%
                  </span>
                </div>
                <div className="relative z-10 my-auto flex flex-col items-center pointer-events-none">
                  <span className="w-5 h-0.5 rounded-full bg-slate-400/45 mb-0.5" />
                  <span className="font-display text-[11px] font-semibold text-slate-100 leading-none">
                    Clutch
                  </span>
                </div>
                <div className="relative z-10 flex items-center justify-center border-t border-white/[0.06] pt-0.5">
                  <span className="text-[8px] text-slate-400 whitespace-nowrap leading-none">
                    {state.clutch >= 0.42 ? 'Shift OK' : 'Bite'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Gearbox: Middle in Clutch mode, Left side otherwise */}
          <div className={`${showClutchPedal ? 'min-w-0' : 'col-span-5'} h-full min-h-0 overflow-hidden`}>
            <PremioGatedShifter
              state={state}
              engineVariant={engineVariant}
              manualControlMode={manualControlMode}
              onSelectGear={onSelectGear}
              onPaddleShift={onPaddleShift}
              compact
            />
          </div>

          {/* RIGHT SIDE: Brake & Throttle Side-by-Side */}
          <div
            className={`${
              showClutchPedal ? 'min-w-0' : 'col-span-7'
            } h-full min-h-0 overflow-hidden grid grid-cols-2 grid-rows-[minmax(0,1fr)] gap-1`}
          >
            {/* Brake Hold + Brake Pedal */}
            <div className="flex flex-col gap-1 h-full min-h-0 min-w-0 overflow-hidden">
              <button
                type="button"
                {...instantPointerButton(onToggleBrakeHold)}
                className={`touch-none min-h-[22px] shrink-0 rounded-md text-[9px] font-semibold border transition-colors cursor-pointer whitespace-nowrap px-1 ${
                  state.brakeHold
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    : 'tex-abs-switch border-white/[0.08] text-slate-300'
                }`}
              >
                {showClutchPedal
                  ? state.brakeHold
                    ? 'Hold:On'
                    : 'Hold'
                  : state.brakeHold
                  ? 'Hold: On'
                  : 'Brake Hold'}
              </button>
              <div
                ref={mobileBrakePadRef}
                {...makeBrakeHandlers(mobileBrakePadRef)}
                onContextMenu={(e) => e.preventDefault()}
                role="slider"
                aria-label="Brake pedal"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(state.brake * 100)}
                tabIndex={0}
                className="flex-1 min-h-0 relative touch-none select-none"
              >
                <div
                  style={brakeShakeStyle}
                  className={`w-full h-full relative rounded-lg tex-rubber-pedal border-2 overflow-hidden flex flex-col justify-between p-1 ${
                    state.brake > 0.1 ? 'border-red-500/75' : 'border-[#333945]'
                  }`}
                >
                  <div
                    className={`absolute inset-x-0 bottom-0 transition-none pointer-events-none ${
                      state.brake > 0.8
                        ? 'bg-gradient-to-t from-red-600/45 via-red-500/30 to-rose-500/35'
                        : 'bg-gradient-to-t from-red-500/35 to-red-400/15'
                    }`}
                    style={{ height: `${Math.round(state.brake * 100)}%` }}
                  />

                  <div className="relative z-10 flex items-center justify-between border-b border-dashed border-red-400/40 pb-0.5">
                    <span className="text-[8px] font-medium text-red-300/85">Max</span>
                    <span className="font-mono-tabular text-[9px] font-semibold text-red-300">
                      {Math.round(state.brake * 100)}%
                    </span>
                  </div>

                  <div className="relative z-10 my-auto flex flex-col items-center gap-0.5 pointer-events-none">
                    <span className="w-5 h-0.5 rounded-full bg-slate-400/45" />
                    <span
                      className={`font-display font-semibold text-slate-100 leading-none ${
                        showClutchPedal ? 'text-[11px]' : 'text-xs'
                      }`}
                    >
                      Brake
                    </span>
                  </div>

                  <div className="relative z-10 flex items-center justify-between border-t border-white/[0.06] pt-0.5">
                    <span className="text-[8px] text-slate-400 leading-none">Off</span>
                    <span className="font-mono-tabular text-[8px] text-slate-400 leading-none">0%</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Throttle / Accelerator Pedal */}
            <div
              ref={mobileThrottlePadRef}
              {...makeThrottleHandlers(mobileThrottlePadRef)}
              onContextMenu={(e) => e.preventDefault()}
              role="slider"
              aria-label="Accelerator throttle pedal"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(state.throttle * 100)}
              tabIndex={0}
              className="h-full min-h-0 min-w-0 relative touch-none select-none"
            >
              <div
                style={throttleShakeStyle}
                className={`w-full h-full relative rounded-lg tex-rubber-pedal border-2 overflow-hidden flex flex-col justify-between p-1 ${
                  state.throttle > 0.05 ? 'border-sky-400/60' : 'border-[#333945]'
                }`}
              >
                <div
                  className={`absolute inset-x-0 bottom-0 transition-none pointer-events-none ${
                    state.throttle > 0.85
                      ? 'bg-gradient-to-t from-sky-500/35 via-amber-500/25 to-red-500/30'
                      : 'bg-gradient-to-t from-sky-500/30 to-sky-400/15'
                  }`}
                  style={{ height: `${Math.round(state.throttle * 100)}%` }}
                />

                <div className="relative z-10 flex items-center justify-between border-b border-dashed border-amber-400/40 pb-0.5">
                  <span className="text-[8px] font-medium text-amber-300/85">WOT</span>
                  <span className="font-mono-tabular text-[9px] font-semibold text-sky-300">
                    {Math.round(state.throttle * 100)}%
                  </span>
                </div>

                <div className="relative z-10 my-auto flex flex-col items-center gap-0.5 pointer-events-none">
                  <div className="flex flex-col gap-0.5 opacity-45">
                    <span className="w-6 h-0.5 rounded-full bg-slate-400" />
                    <span className="w-6 h-0.5 rounded-full bg-slate-400" />
                  </div>
                  <span
                    className={`font-display font-semibold text-slate-100 leading-none ${
                      showClutchPedal ? 'text-[11px]' : 'text-xs'
                    }`}
                  >
                    Gas
                  </span>
                </div>

                <div className="relative z-10 flex items-center justify-between border-t border-white/[0.06] pt-0.5">
                  <span className="text-[8px] text-slate-400 leading-none">Idle</span>
                  <span className="font-mono-tabular text-[8px] text-slate-400 leading-none">0%</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        )}
      </div>

      {/* DESKTOP / TABLET WIDE COCKPIT DECK (Visible md+ only when NOT phone landscape) */}
      {!isPhoneLandscape && (isBike ? (
        /* MOTORCYCLE DESKTOP COCKPIT: [Ignition & Bike Switches] | [Foot Shifter + Pull-Down Levers + Twist Grip] */
        <div className="hidden md:grid w-full max-w-[1040px] mx-auto grid-cols-12 gap-3 items-stretch">
          <div className="col-span-4 flex flex-col justify-between gap-2.5 rounded-2xl tex-console-panel border border-white/[0.08] p-3 relative overflow-hidden">
            <div className="h-1 -mx-3 -mt-3 mb-0.5 opacity-85 tex-brushed-alloy" />
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-medium text-slate-200 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                  Ignition &amp; Kick/Starter
                </span>
                <span className="font-mono-tabular text-xs font-semibold text-slate-300">
                  {state.batteryVoltage.toFixed(1)}V
                </span>
              </div>
              <IgnitionKeyModule
                state={state}
                hasKickStarter={spec.hasKickStarter}
                hasCarbChoke={spec.hasCarbChoke}
                onInsertKey={onInsertKey}
                onRemoveKey={onRemoveKey}
                onSetIgnition={onSetIgnition}
                onCrankStart={onCrankStart}
                onCrankEnd={onCrankEnd}
                onKickStroke={onKickStroke}
                onKickLeverPos={onKickLeverPos}
                onSetChoke={onSetChoke}
              />
            </div>

            <div className="flex flex-col gap-2.5 pt-2.5 border-t border-white/[0.08]">
              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl tex-chrome-barrel border border-white/[0.08]">
                {HEADLIGHT_MODES.map((m) => {
                  const active = state.headlightMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      {...instantPointerButton(() => onSetHeadlightMode(m.id))}
                      className={`touch-none min-h-[34px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? m.id === 'OFF'
                            ? 'tex-brushed-alloy text-white border border-white/20'
                            : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/60'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  {...instantPointerButton(() => onToggleTurn('LEFT'))}
                  className={`touch-none min-h-[38px] rounded-xl text-xs font-medium border flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    state.turnSignal === 'LEFT'
                      ? leftLit
                        ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-200'
                        : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                      : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                  }`}
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Left</span>
                </button>
                <button
                  type="button"
                  {...instantPointerButton(onToggleHighBeam)}
                  className={`touch-none min-h-[38px] rounded-xl text-xs font-semibold border flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    highBeamCanLit
                      ? 'bg-sky-500/25 border-sky-400/70 text-sky-200'
                      : state.highBeam
                      ? 'bg-sky-500/10 border-sky-400/40 text-sky-300'
                      : 'tex-abs-switch border-white/[0.08] text-slate-400 hover:text-white'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>High</span>
                </button>
                <button
                  type="button"
                  {...instantPointerButton(() => onToggleTurn('RIGHT'))}
                  className={`touch-none min-h-[38px] rounded-xl text-xs font-medium border flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    state.turnSignal === 'RIGHT'
                      ? rightLit
                        ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-200'
                        : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                      : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                  }`}
                >
                  <span>Right</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  {...instantPointerButton(onToggleHazard)}
                  className={`touch-none min-h-[38px] rounded-xl text-xs font-medium border flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    state.hazardOn
                      ? state.flasherPhaseOn
                        ? 'bg-red-600/35 border-red-400/80 text-red-100'
                        : 'bg-red-500/15 border-red-500/45 text-red-300'
                      : 'tex-abs-switch border-red-500/20 text-slate-300 hover:text-white'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                  <span>Hazard</span>
                </button>
                <button
                  type="button"
                  {...instantPointerButton(onToggleParkingBrake)}
                  className={`touch-none min-h-[38px] px-2.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    state.parkingBrake
                      ? 'bg-red-500/20 border-red-400/55 text-red-200'
                      : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                  }`}
                >
                  {state.parkingBrake ? 'Side Stand Down' : 'Side Stand Up'}
                </button>
              </div>
            </div>
          </div>

          <div className="col-span-8 rounded-2xl tex-console-panel border border-white/[0.08] p-3 flex flex-col justify-between relative overflow-hidden">
            <div className="h-1 -mx-3 -mt-3 mb-1.5 opacity-85 tex-brushed-alloy" />
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-slate-200">
                Handlebar &amp; Foot Controls · {spec.modelLabel}
              </span>
              <span className="font-mono-tabular text-[11px] text-slate-400">
                {gearboxStatusLabel}
              </span>
            </div>
            <div className="flex-1 min-h-[250px]">
              <BikeControls
                state={state}
                engineVariant={engineVariant}
                manualControlMode={manualControlMode}
                onSelectGear={onSelectGear}
                onPaddleShift={onPaddleShift}
                onThrottleChange={onThrottleChange}
                onBrakeChange={onBrakeChange}
                onClutchChange={onClutchChange}
                onToggleBrakeHold={onToggleBrakeHold}
                variant="cockpit"
              />
            </div>
          </div>
        </div>
      ) : showClutchPedal ? (
        /* CLUTCH MODE DESKTOP: Compact Ignition/Switches Header + [Clutch (Far Left)] | [Gearbox (Middle)] | [Brake + Gas (Right)] */
        <div className="hidden md:flex w-full max-w-[1040px] mx-auto flex-col gap-2.5">
          {/* Top Switch & Ignition Console Bar */}
          <div className="grid grid-cols-12 gap-3 rounded-2xl tex-console-panel border border-white/[0.08] p-2.5 relative overflow-hidden items-center">
            <div
              className={`absolute top-0 inset-x-0 h-1 opacity-85 ${
                isPremioTrim ? 'tex-walnut-trim' : 'tex-brushed-alloy'
              }`}
            />
            <div className="col-span-5 pt-0.5">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[11px] font-medium text-slate-300 flex items-center gap-1">
                  <KeyRound className="w-3 h-3 text-slate-400" />
                  Ignition
                </span>
                <div className="flex items-center gap-1.5">
                  {(state.batteryTooLow || state.batteryVoltage < 11.4) && (
                    <button
                      type="button"
                      {...instantPointerButton(onJumpStart)}
                      className="touch-none px-2 py-0.5 rounded-md bg-amber-500/25 border border-amber-400/60 text-amber-200 hover:bg-amber-500/35 text-[10px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Zap className="w-3 h-3 text-amber-300" />
                      <span>Jump Start</span>
                    </button>
                  )}
                  <span
                    className={`font-mono-tabular text-[11px] font-semibold ${
                      state.batteryTooLow || state.batteryVoltage < 10.9
                        ? 'text-red-400'
                        : state.batteryVoltage < 11.8
                        ? 'text-amber-300'
                        : state.batteryVoltage >= 13.5
                        ? 'text-emerald-300'
                        : 'text-slate-300'
                    }`}
                  >
                    {state.batteryVoltage.toFixed(1)}V
                  </span>
                </div>
              </div>
              <IgnitionKeyModule
                state={state}
                compact
                hasKickStarter={spec.hasKickStarter}
                hasCarbChoke={spec.hasCarbChoke}
                onInsertKey={onInsertKey}
                onRemoveKey={onRemoveKey}
                onSetIgnition={onSetIgnition}
                onCrankStart={onCrankStart}
                onCrankEnd={onCrankEnd}
                onKickStroke={onKickStroke}
                onKickLeverPos={onKickLeverPos}
                onSetChoke={onSetChoke}
              />
            </div>

            <div className="col-span-7 flex flex-col gap-1.5 pt-0.5">
              <div className="grid grid-cols-12 gap-1.5 items-stretch">
                <div className="col-span-6 grid grid-cols-4 gap-1 p-0.5 rounded-xl tex-chrome-barrel border border-white/[0.08]">
                  {HEADLIGHT_MODES.map((m) => {
                    const active = state.headlightMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        {...instantPointerButton(() => onSetHeadlightMode(m.id))}
                        className={`touch-none min-h-[30px] rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? m.id === 'OFF'
                              ? 'tex-brushed-alloy text-white border border-white/20'
                              : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/60'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  {...instantPointerButton(onToggleFogLights)}
                  className={`touch-none col-span-3 min-h-[32px] rounded-xl text-[11px] font-semibold border transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                    fogCanLit
                      ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-200'
                      : state.fogLights
                      ? 'bg-emerald-500/10 border-emerald-400/40 text-emerald-300'
                      : 'tex-abs-switch border-white/[0.08] text-slate-400 hover:text-white'
                  }`}
                >
                  <svg viewBox="0 0 20 18" className="w-3 h-3 shrink-0" aria-hidden="true">
                    <path d="M11 3.5 C15.5 3.5 18.5 6 18.5 9 C18.5 12 15.5 14.5 11 14.5 Z" fill="currentColor" />
                    <line x1="2" y1="6.8" x2="9" y2="5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    <line x1="2" y1="10.2" x2="9" y2="8.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    <line x1="2" y1="13.6" x2="9" y2="11.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    <path d="M5.5 3.8 Q3.8 6.5 5.5 9.1 Q7.2 11.7 5.5 14.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                  <span>Fog</span>
                </button>
                <button
                  type="button"
                  {...instantPointerButton(onToggleHighBeam)}
                  className={`touch-none col-span-3 min-h-[32px] rounded-xl text-[11px] font-semibold border transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                    highBeamCanLit
                      ? 'bg-sky-500/25 border-sky-400/70 text-sky-200'
                      : state.highBeam
                      ? 'bg-sky-500/10 border-sky-400/40 text-sky-300'
                      : 'tex-abs-switch border-white/[0.08] text-slate-400 hover:text-white'
                  }`}
                >
                  <Sun className="w-3 h-3" />
                  <span>High Beam</span>
                </button>
              </div>

              <div className="grid grid-cols-12 gap-1.5 items-stretch">
                <button
                  type="button"
                  {...instantPointerButton(() => onToggleTurn('LEFT'))}
                  className={`touch-none col-span-2 min-h-[34px] rounded-xl text-xs font-medium border flex items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                    state.turnSignal === 'LEFT'
                      ? leftLit
                        ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-200'
                        : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                      : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                  }`}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>L</span>
                </button>
                <button
                  type="button"
                  {...instantPointerButton(onToggleHazard)}
                  className={`touch-none col-span-2 min-h-[34px] rounded-xl text-xs font-medium border flex items-center justify-center transition-colors cursor-pointer ${
                    state.hazardOn
                      ? state.flasherPhaseOn
                        ? 'bg-red-600/35 border-red-400/80 text-red-100'
                        : 'bg-red-500/15 border-red-500/45 text-red-300'
                      : 'tex-abs-switch border-red-500/20 text-slate-300 hover:text-white'
                  }`}
                  aria-label="Hazard lights"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                </button>
                <button
                  type="button"
                  {...instantPointerButton(() => onToggleTurn('RIGHT'))}
                  className={`touch-none col-span-2 min-h-[34px] rounded-xl text-xs font-medium border flex items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                    state.turnSignal === 'RIGHT'
                      ? rightLit
                        ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-200'
                        : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                      : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                  }`}
                >
                  <span>R</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  {...instantPointerButton(onToggleDoor)}
                  className={`touch-none col-span-3 min-h-[34px] px-2 rounded-xl text-xs font-medium border flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                    state.doorOpen
                      ? 'bg-red-500/20 border-red-400/55 text-red-200'
                      : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                  }`}
                >
                  <DoorOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>{state.doorOpen ? 'Door Open' : 'Door'}</span>
                </button>
                <button
                  type="button"
                  {...instantPointerButton(onToggleParkingBrake)}
                  className={`touch-none col-span-3 min-h-[34px] px-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    state.parkingBrake
                      ? 'bg-red-500/20 border-red-400/55 text-red-200'
                      : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                  }`}
                >
                  {state.parkingBrake ? 'P-Brake On' : 'P-Brake Off'}
                </button>
              </div>
            </div>
          </div>

          {renderTruckFleetBar(false)}

          {/* 3-Column Driving Stage: [CLUTCH (FAR LEFT)] | [GEARBOX (MIDDLE)] | [BRAKE & THROTTLE (RIGHT)] */}
          <div className="grid grid-cols-12 gap-3 items-stretch">
            {/* FAR LEFT: CLUTCH PEDAL */}
            <div className="col-span-3 rounded-2xl tex-console-panel border border-white/[0.08] p-3 flex flex-col justify-between relative overflow-hidden">
              <div
                className={`h-1 -mx-3 -mt-3 mb-1.5 opacity-85 ${
                  isPremioTrim ? 'tex-walnut-trim' : 'tex-brushed-alloy'
                }`}
              />
              <div className="flex items-center justify-between gap-1.5 mb-2">
                <span className="text-xs font-semibold text-slate-200">Clutch Pedal</span>
                <button
                  type="button"
                  {...instantPointerButton(toggleClutchHold)}
                  className={`touch-none min-h-[28px] px-2.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                    clutchHold
                      ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                      : 'tex-abs-switch border-white/[0.1] text-slate-300 hover:text-white'
                  }`}
                >
                  {clutchHold ? 'Held [C]' : 'Hold [C]'}
                </button>
              </div>

              <div
                ref={clutchPadRef}
                {...makeClutchHandlers(clutchPadRef)}
                onContextMenu={(e) => e.preventDefault()}
                role="slider"
                aria-label="Clutch pedal"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(state.clutch * 100)}
                tabIndex={0}
                style={clutchShakeStyle}
                className={`motion-shake flex-1 min-h-[225px] relative rounded-xl tex-rubber-pedal border-2 overflow-hidden touch-none select-none cursor-ns-resize flex flex-col justify-between p-2.5 ${
                  state.clutch > 0.42
                    ? 'border-amber-400/80'
                    : 'border-[#333945] hover:border-slate-500'
                }`}
              >
                <div
                  className="absolute inset-x-0 bottom-0 transition-none pointer-events-none bg-gradient-to-t from-amber-500/40 to-amber-300/15"
                  style={{ height: `${Math.round(state.clutch * 100)}%` }}
                />
                <div className="relative z-10 flex items-center justify-between border-b border-dashed border-amber-400/40 pb-1">
                  <span className="text-[11px] font-medium text-amber-300/90">Full Clutch</span>
                  <span className="font-mono-tabular text-xs font-semibold text-amber-200">
                    {Math.round(state.clutch * 100)}%
                  </span>
                </div>
                <div className="relative z-10 my-auto flex flex-col items-center gap-1.5 pointer-events-none">
                  <div className="flex flex-col gap-1 opacity-45">
                    <span className="w-12 h-1 rounded-full bg-slate-400" />
                    <span className="w-12 h-1 rounded-full bg-slate-400" />
                    <span className="w-12 h-1 rounded-full bg-slate-400" />
                  </div>
                  <span className="font-display text-sm font-semibold text-slate-100 mt-0.5">
                    Clutch
                  </span>
                  <span className="text-[11px] text-slate-400 text-center">
                    {state.clutch >= 0.42 ? 'Shift OK' : 'Slide / hold · [C]'}
                  </span>
                </div>
                <div className="relative z-10 flex items-center justify-between border-t border-white/[0.06] pt-1">
                  <span className="text-[11px] text-slate-400">Engaged</span>
                  <span className="font-mono-tabular text-[11px] text-slate-400">0%</span>
                </div>
              </div>
            </div>

            {/* MIDDLE: GEARBOX H-PATTERN / PADDLES */}
            <div className="col-span-4 rounded-2xl tex-console-panel border border-white/[0.08] p-3 flex flex-col justify-between relative overflow-hidden">
              <div
                className={`h-1 -mx-3 -mt-3 mb-1.5 opacity-85 ${
                  isPremioTrim ? 'tex-walnut-trim' : 'tex-brushed-alloy'
                }`}
              />
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-slate-200 truncate">
                  {gearboxHeaderLabel}
                </span>
                <span className="font-mono-tabular text-[11px] text-slate-400 shrink-0">
                  {gearboxStatusLabel}
                </span>
              </div>

              <div className="flex-1 min-h-[225px] flex flex-col">
                <PremioGatedShifter
                  state={state}
                  engineVariant={engineVariant}
                  manualControlMode={manualControlMode}
                  onSelectGear={onSelectGear}
                  onPaddleShift={onPaddleShift}
                />
              </div>

              {state.brakeToShiftFlash && (
                <p className="mt-1.5 text-xs text-amber-300 text-center font-medium">
                  Hold Brake to shift from P
                </p>
              )}
            </div>

            {/* RIGHT: BRAKE & THROTTLE SIDE-BY-SIDE */}
            <div className="col-span-5 rounded-2xl tex-console-panel border border-white/[0.08] p-3 flex flex-col justify-between relative overflow-hidden">
              <div
                className={`h-1 -mx-3 -mt-3 mb-1.5 opacity-85 ${
                  isPremioTrim ? 'tex-walnut-trim' : 'tex-brushed-alloy'
                }`}
              />

              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-slate-200">
                  Brake & Gas Pedals
                </span>
                <button
                  type="button"
                  {...instantPointerButton(onToggleBrakeHold)}
                  className={`touch-none min-h-[28px] px-2.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                    state.brakeHold
                      ? 'bg-amber-500/20 border-amber-400/55 text-amber-200'
                      : 'tex-abs-switch border-white/[0.1] text-slate-300 hover:text-white'
                  }`}
                >
                  {state.brakeHold ? 'Brake Hold: ON' : 'Brake Hold'}
                </button>
              </div>

              <div className="flex-1 min-h-[225px] grid grid-cols-2 gap-2.5">
                {/* BRAKE PEDAL */}
                <div
                  ref={brakePadRef}
                  {...makeBrakeHandlers(brakePadRef)}
                  onContextMenu={(e) => e.preventDefault()}
                  role="slider"
                  aria-label="Brake pedal"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(state.brake * 100)}
                  tabIndex={0}
                  className="relative touch-none select-none cursor-ns-resize"
                >
                  <div
                    style={brakeShakeStyle}
                    className={`w-full h-full relative rounded-xl tex-rubber-pedal border-2 overflow-hidden flex flex-col justify-between p-2.5 ${
                      state.brake > 0.1
                        ? 'border-red-500/75'
                        : 'border-[#333945] hover:border-slate-500'
                    }`}
                  >
                    <div
                      className={`absolute inset-x-0 bottom-0 transition-none pointer-events-none ${
                        state.brake > 0.8
                          ? 'bg-gradient-to-t from-red-600/45 via-red-500/30 to-rose-500/35'
                          : 'bg-gradient-to-t from-red-500/35 to-red-400/15'
                      }`}
                      style={{ height: `${Math.round(state.brake * 100)}%` }}
                    />

                    <div className="relative z-10 flex items-center justify-between border-b border-dashed border-red-400/40 pb-1">
                      <span className="text-[11px] font-medium text-red-300/85">Full Brake</span>
                      <span className="font-mono-tabular text-xs font-semibold text-red-300">
                        {Math.round(state.brake * 100)}%
                      </span>
                    </div>

                    <div className="relative z-10 my-auto flex flex-col items-center gap-1.5 pointer-events-none">
                      <div className="flex flex-col gap-1 opacity-45">
                        <span className="w-12 h-1 rounded-full bg-slate-400" />
                        <span className="w-12 h-1 rounded-full bg-slate-400" />
                        <span className="w-12 h-1 rounded-full bg-slate-400" />
                      </div>
                      <span className="font-display text-sm font-semibold text-slate-100 mt-0.5">
                        Brake Pedal
                      </span>
                      <span className="text-[11px] text-slate-400 text-center">
                        {state.brake > 0.1 ? 'Braking' : 'Slide / hold · [S]'}
                      </span>
                    </div>

                    <div className="relative z-10 flex items-center justify-between border-t border-white/[0.06] pt-1">
                      <span className="text-[11px] text-slate-400">Release</span>
                      <span className="font-mono-tabular text-[11px] text-slate-400">0%</span>
                    </div>
                  </div>
                </div>

                {/* THROTTLE / ACCELERATOR PEDAL */}
                <div
                  ref={throttlePadRef}
                  {...makeThrottleHandlers(throttlePadRef)}
                  onContextMenu={(e) => e.preventDefault()}
                  role="slider"
                  aria-label="Accelerator throttle pedal"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(state.throttle * 100)}
                  tabIndex={0}
                  className="relative touch-none select-none cursor-ns-resize"
                >
                  <div
                    style={throttleShakeStyle}
                    className={`w-full h-full relative rounded-xl tex-rubber-pedal border-2 overflow-hidden flex flex-col justify-between p-2.5 ${
                      state.throttle > 0.05 ? 'border-sky-400/60' : 'border-[#333945] hover:border-slate-500'
                    }`}
                  >
                    <div
                      className={`absolute inset-x-0 bottom-0 transition-none pointer-events-none ${
                        state.throttle > 0.85
                          ? 'bg-gradient-to-t from-sky-500/35 via-amber-500/25 to-red-500/30'
                          : 'bg-gradient-to-t from-sky-500/30 to-sky-400/15'
                      }`}
                      style={{ height: `${Math.round(state.throttle * 100)}%` }}
                    />

                    <div className="relative z-10 flex items-center justify-between border-b border-dashed border-amber-400/40 pb-1">
                      <span className="text-[11px] font-medium text-amber-300/85">WOT</span>
                      <span className="font-mono-tabular text-xs font-semibold text-sky-300">
                        {Math.round(state.throttle * 100)}%
                      </span>
                    </div>

                    <div className="relative z-10 my-auto flex flex-col items-center gap-1.5 pointer-events-none">
                      <div className="flex flex-col gap-1 opacity-45">
                        <span className="w-12 h-1 rounded-full bg-slate-400" />
                        <span className="w-12 h-1 rounded-full bg-slate-400" />
                        <span className="w-12 h-1 rounded-full bg-slate-400" />
                      </div>
                      <span className="font-display text-sm font-semibold text-slate-100 mt-0.5">
                        Gas Pedal
                      </span>
                      <span className="text-[11px] text-slate-400 text-center">
                        Slide up · [W]
                      </span>
                    </div>

                    <div className="relative z-10 flex items-center justify-between border-t border-white/[0.06] pt-1">
                      <span className="text-[11px] text-slate-400">Idle</span>
                      <span className="font-mono-tabular text-[11px] text-slate-400">0%</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* STANDARD DESKTOP: [Ignition & Body Switches] | [Gearbox (One Side)] | [Brake & Throttle Side-by-Side] */
        <div className="hidden md:grid w-full max-w-[1040px] mx-auto grid-cols-12 gap-3 items-stretch">
          {/* LEFT ZONE: KEY BOX, ROTARY IGNITION, LIGHTS, SIGNALS, DOOR & HAND BRAKE */}
          <div className="col-span-4 flex flex-col justify-between gap-2.5 rounded-2xl tex-console-panel border border-white/[0.08] p-3 relative overflow-hidden">
            <div
              className={`h-1 -mx-3 -mt-3 mb-0.5 opacity-85 ${
                isPremioTrim ? 'tex-walnut-trim' : 'tex-brushed-alloy'
              }`}
            />
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-medium text-slate-200 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                  Key Box & Ignition
                </span>
                <div className="flex items-center gap-1.5">
                  {(state.batteryTooLow || state.batteryVoltage < 11.4) && (
                    <button
                      type="button"
                      {...instantPointerButton(onJumpStart)}
                      className="touch-none px-2 py-0.5 rounded-md bg-amber-500/25 border border-amber-400/60 text-amber-200 hover:bg-amber-500/35 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                      title="Connect 12V jumper cables to boost dead battery"
                    >
                      <Zap className="w-3 h-3 text-amber-300" />
                      <span>Jump Start</span>
                    </button>
                  )}
                  <span
                    className={`font-mono-tabular text-xs font-semibold ${
                      state.batteryTooLow || state.batteryVoltage < 10.9
                        ? 'text-red-400'
                        : state.batteryVoltage < 11.8
                        ? 'text-amber-300'
                        : state.batteryVoltage >= 13.5
                        ? 'text-emerald-300'
                        : 'text-slate-300'
                    }`}
                  >
                    {state.batteryVoltage.toFixed(1)}V
                  </span>
                </div>
              </div>

              <IgnitionKeyModule
                state={state}
                hasKickStarter={spec.hasKickStarter}
                hasCarbChoke={spec.hasCarbChoke}
                onInsertKey={onInsertKey}
                onRemoveKey={onRemoveKey}
                onSetIgnition={onSetIgnition}
                onCrankStart={onCrankStart}
                onCrankEnd={onCrankEnd}
                onKickStroke={onKickStroke}
                onKickLeverPos={onKickLeverPos}
                onSetChoke={onSetChoke}
              />
            </div>

            <div className="flex flex-col gap-2.5 pt-2.5 border-t border-white/[0.08]">
              {/* Headlights Stalk Modes (OFF / AUTO / PARK / LOW + Fog + High Beam) */}
              <div>
                <div className="flex items-center justify-between mb-1.5 gap-1.5">
                  <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                    <Lightbulb className="w-3.5 h-3.5 text-slate-400" />
                    Headlights
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      {...instantPointerButton(onToggleFogLights)}
                      className={`touch-none px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer flex items-center gap-1 ${
                        fogCanLit
                          ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-200'
                          : state.fogLights
                          ? 'bg-emerald-500/10 border-emerald-400/40 text-emerald-300'
                          : 'tex-abs-switch border-white/[0.08] text-slate-400 hover:text-white'
                      }`}
                    >
                      <svg viewBox="0 0 20 18" className="w-3 h-3 shrink-0" aria-hidden="true">
                        <path d="M11 3.5 C15.5 3.5 18.5 6 18.5 9 C18.5 12 15.5 14.5 11 14.5 Z" fill="currentColor" />
                        <line x1="2" y1="6.8" x2="9" y2="5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        <line x1="2" y1="10.2" x2="9" y2="8.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        <line x1="2" y1="13.6" x2="9" y2="11.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        <path d="M5.5 3.8 Q3.8 6.5 5.5 9.1 Q7.2 11.7 5.5 14.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      </svg>
                      <span>Fog</span>
                    </button>
                    <button
                      type="button"
                      {...instantPointerButton(onToggleHighBeam)}
                      className={`touch-none px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer flex items-center gap-1 ${
                        highBeamCanLit
                          ? 'bg-sky-500/25 border-sky-400/70 text-sky-200'
                          : state.highBeam
                          ? 'bg-sky-500/10 border-sky-400/40 text-sky-300'
                          : 'tex-abs-switch border-white/[0.08] text-slate-400 hover:text-white'
                      }`}
                    >
                      <Sun className="w-3 h-3" />
                      <span>High Beam</span>
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1 p-1 rounded-xl tex-chrome-barrel border border-white/[0.08]">
                  {HEADLIGHT_MODES.map((m) => {
                    const active = state.headlightMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        {...instantPointerButton(() => onSetHeadlightMode(m.id))}
                        className={`touch-none min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? m.id === 'OFF'
                              ? 'tex-brushed-alloy text-white border border-white/20'
                              : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/60'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Turn Signals & Hazard Lights */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  {...instantPointerButton(() => onToggleTurn('LEFT'))}
                  className={`touch-none min-h-[40px] rounded-xl text-xs font-medium border flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    state.turnSignal === 'LEFT'
                      ? leftLit
                        ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-200'
                        : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                      : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                  }`}
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Left</span>
                </button>

                <button
                  type="button"
                  {...instantPointerButton(onToggleHazard)}
                  className={`touch-none min-h-[40px] rounded-xl text-xs font-medium border flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    state.hazardOn
                      ? state.flasherPhaseOn
                        ? 'bg-red-600/35 border-red-400/80 text-red-100'
                        : 'bg-red-500/15 border-red-500/45 text-red-300'
                      : 'tex-abs-switch border-red-500/20 text-slate-300 hover:text-white'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                  <span>Hazard</span>
                </button>

                <button
                  type="button"
                  {...instantPointerButton(() => onToggleTurn('RIGHT'))}
                  className={`touch-none min-h-[40px] rounded-xl text-xs font-medium border flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    state.turnSignal === 'RIGHT'
                      ? rightLit
                        ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-200'
                        : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                      : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                  }`}
                >
                  <span>Right</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Door Open/Close + Handbrake */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  {...instantPointerButton(onToggleDoor)}
                  className={`touch-none min-h-[42px] px-2.5 rounded-xl text-xs font-medium border flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    state.doorOpen
                      ? 'bg-red-500/20 border-red-400/55 text-red-200'
                      : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                  }`}
                >
                  <DoorOpen className="w-4 h-4 shrink-0" />
                  <span>{state.doorOpen ? 'Door Open' : 'Door Shut'}</span>
                </button>
                <button
                  type="button"
                  {...instantPointerButton(onToggleParkingBrake)}
                  className={`touch-none min-h-[42px] px-2.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    state.parkingBrake
                      ? 'bg-red-500/20 border-red-400/55 text-red-200'
                      : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                  }`}
                >
                  {state.parkingBrake ? 'Handbrake On' : 'Handbrake Off'}
                </button>
              </div>
            </div>
          </div>

          {/* GEARBOX AT ONE SIDE: GATED / H-PATTERN / PADDLE SHIFTER */}
          <div className="col-span-3 rounded-2xl tex-console-panel border border-white/[0.08] p-3 flex flex-col justify-between relative overflow-hidden">
            <div
              className={`h-1 -mx-3 -mt-3 mb-1.5 opacity-85 ${
                isPremioTrim ? 'tex-walnut-trim' : 'tex-brushed-alloy'
              }`}
            />
            <div className="flex flex-col gap-0.5 mb-2">
              <span className="text-xs font-semibold text-slate-200 truncate">
                {gearboxHeaderLabel}
              </span>
              <span className="font-mono-tabular text-[11px] text-slate-400 truncate">
                {gearboxStatusLabel}
              </span>
            </div>

            <div className="flex-1 min-h-[250px] flex flex-col">
              <PremioGatedShifter
                state={state}
                engineVariant={engineVariant}
                manualControlMode={manualControlMode}
                onSelectGear={onSelectGear}
                onPaddleShift={onPaddleShift}
              />
            </div>

            {state.brakeToShiftFlash && (
              <p className="mt-1.5 text-xs text-amber-300 text-center font-medium">
                Hold Brake to shift from P
              </p>
            )}
          </div>

          {/* PEDALS SIDE-BY-SIDE: [BRAKE] | [THROTTLE / GAS] */}
          <div className="col-span-5 rounded-2xl tex-console-panel border border-white/[0.08] p-3 flex flex-col justify-between relative overflow-hidden">
            <div
              className={`h-1 -mx-3 -mt-3 mb-1.5 opacity-85 ${
                isPremioTrim ? 'tex-walnut-trim' : 'tex-brushed-alloy'
              }`}
            />

            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-slate-200">
                Foot Pedals (Brake · Gas)
              </span>
              <button
                type="button"
                {...instantPointerButton(onToggleBrakeHold)}
                className={`touch-none min-h-[28px] px-2.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                  state.brakeHold
                    ? 'bg-amber-500/20 border-amber-400/55 text-amber-200'
                    : 'tex-abs-switch border-white/[0.1] text-slate-300 hover:text-white'
                }`}
              >
                {state.brakeHold ? 'Brake Hold: ON' : 'Brake Hold'}
              </button>
            </div>

            <div className="flex-1 min-h-[250px] grid grid-cols-2 gap-2.5">
              {/* BRAKE PEDAL */}
              <div
                ref={brakePadRef}
                {...makeBrakeHandlers(brakePadRef)}
                onContextMenu={(e) => e.preventDefault()}
                role="slider"
                aria-label="Brake pedal"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(state.brake * 100)}
                tabIndex={0}
                className="relative touch-none select-none cursor-ns-resize"
              >
                <div
                  style={brakeShakeStyle}
                  className={`w-full h-full relative rounded-xl tex-rubber-pedal border-2 overflow-hidden flex flex-col justify-between p-2.5 ${
                    state.brake > 0.1
                      ? 'border-red-500/75'
                      : 'border-[#333945] hover:border-slate-500'
                  }`}
                >
                  <div
                    className={`absolute inset-x-0 bottom-0 transition-none pointer-events-none ${
                      state.brake > 0.8
                        ? 'bg-gradient-to-t from-red-600/45 via-red-500/30 to-rose-500/35'
                        : 'bg-gradient-to-t from-red-500/35 to-red-400/15'
                    }`}
                    style={{ height: `${Math.round(state.brake * 100)}%` }}
                  />

                  <div className="relative z-10 flex items-center justify-between border-b border-dashed border-red-400/40 pb-1">
                    <span className="text-[11px] font-medium text-red-300/85">Full Brake</span>
                    <span className="font-mono-tabular text-xs font-semibold text-red-300">
                      {Math.round(state.brake * 100)}%
                    </span>
                  </div>

                  <div className="relative z-10 my-auto flex flex-col items-center gap-1.5 pointer-events-none">
                    <div className="flex flex-col gap-1 opacity-45">
                      <span className="w-12 h-1 rounded-full bg-slate-400" />
                      <span className="w-12 h-1 rounded-full bg-slate-400" />
                      <span className="w-12 h-1 rounded-full bg-slate-400" />
                    </div>
                    <span className="font-display text-sm font-semibold text-slate-100 mt-0.5">
                      Brake Pedal
                    </span>
                    <span className="text-[11px] text-slate-400 text-center">
                      {state.brake > 0.1 ? 'Braking' : 'Slide / hold · [S]'}
                    </span>
                  </div>

                  <div className="relative z-10 flex items-center justify-between border-t border-white/[0.06] pt-1">
                    <span className="text-[11px] text-slate-400">Release</span>
                    <span className="font-mono-tabular text-[11px] text-slate-400">0%</span>
                  </div>
                </div>
              </div>

              {/* THROTTLE / ACCELERATOR PEDAL */}
              <div
                ref={throttlePadRef}
                {...makeThrottleHandlers(throttlePadRef)}
                onContextMenu={(e) => e.preventDefault()}
                role="slider"
                aria-label="Accelerator throttle pedal"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(state.throttle * 100)}
                tabIndex={0}
                className="relative touch-none select-none cursor-ns-resize"
              >
                <div
                  style={throttleShakeStyle}
                  className={`w-full h-full relative rounded-xl tex-rubber-pedal border-2 overflow-hidden flex flex-col justify-between p-2.5 ${
                    state.throttle > 0.05 ? 'border-sky-400/60' : 'border-[#333945] hover:border-slate-500'
                  }`}
                >
                  <div
                    className={`absolute inset-x-0 bottom-0 transition-none pointer-events-none ${
                      state.throttle > 0.85
                        ? 'bg-gradient-to-t from-sky-500/35 via-amber-500/25 to-red-500/30'
                        : 'bg-gradient-to-t from-sky-500/30 to-sky-400/15'
                    }`}
                    style={{ height: `${Math.round(state.throttle * 100)}%` }}
                  />

                  <div className="relative z-10 flex items-center justify-between border-b border-dashed border-amber-400/40 pb-1">
                    <span className="text-[11px] font-medium text-amber-300/85">WOT</span>
                    <span className="font-mono-tabular text-xs font-semibold text-sky-300">
                      {Math.round(state.throttle * 100)}%
                    </span>
                  </div>

                  <div className="relative z-10 my-auto flex flex-col items-center gap-1.5 pointer-events-none">
                    <div className="flex flex-col gap-1 opacity-45">
                      <span className="w-12 h-1 rounded-full bg-slate-400" />
                      <span className="w-12 h-1 rounded-full bg-slate-400" />
                      <span className="w-12 h-1 rounded-full bg-slate-400" />
                    </div>
                    <span className="font-display text-sm font-semibold text-slate-100 mt-0.5">
                      Gas Pedal
                    </span>
                    <span className="text-[11px] text-slate-400 text-center">
                      Slide up · [W]
                    </span>
                  </div>

                  <div className="relative z-10 flex items-center justify-between border-t border-white/[0.06] pt-1">
                    <span className="text-[11px] text-slate-400">Idle</span>
                    <span className="font-mono-tabular text-[11px] text-slate-400">0%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ))}
      {!isPhoneLandscape && isSemi && !showClutchPedal && (
        <div className="hidden md:block mt-2">
          {renderTruckFleetBar(false)}
        </div>
      )}
    </>
  );
};
