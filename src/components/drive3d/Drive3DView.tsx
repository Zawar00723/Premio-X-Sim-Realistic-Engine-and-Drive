import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CarFront,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CloudRain,
  DoorOpen,
  Eye,
  EyeOff,
  Fuel,
  Gauge,
  KeyRound,
  Lightbulb,
  Moon,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Snowflake,
  Sun,
  Sunset,
  ThermometerSnowflake,
  Timer,
  Wrench,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getEngineSpec } from '../../engine/engineCatalog';
import {
  Drive3DCameraMode,
  Drive3DCameraSettings,
  Drive3DState,
  Drive3DSteerStyle,
  Drive3DTimeOfDay,
  TrafficVehicleState,
} from '../../types/drive3d';
import {
  EngineVariant,
  GearSelector,
  HeadlightMode,
  IgnitionState,
  ManualControlMode,
  RoadSurface,
  SimulatorSettings,
  SimulatorState,
  SpeedUnit,
  TransferCaseMode,
} from '../../types/simulator';
import { OptitronCluster } from '../OptitronCluster';
import { IgnitionKeyModule } from '../IgnitionKeyModule';
import { PremioGatedShifter } from '../PremioGatedShifter';
import { usePhoneLandscape } from '../../hooks/usePhoneLandscape';
import { AuthenticSteeringWheel } from './AuthenticSteeringWheel';
import { BrandEmblem } from './BrandEmblem';
import { Drive3DScene } from './Drive3DScene';
import {
  instantPointerButton,
  pointerRangeProps,
  scrollSafePointerButton,
} from '../../utils/pointerControls';

export type Drive3DRenderCallback = (
  drive3d: Drive3DState,
  sim: SimulatorState,
  dt: number
) => void;

const MAX_WHEEL_ROT_RAD = Math.PI * 2.5; // True 900° lock-to-lock (±450° = 1.25 turns each side)

interface Drive3DViewProps {
  simState: SimulatorState;
  drive3dState: Drive3DState;
  engineVariant: EngineVariant;
  manualControlMode: ManualControlMode;
  roadSurface: RoadSurface;
  speedUnit: SpeedUnit;
  ambientTempC: number;
  removeSpeedLimiter: boolean;
  windowCrack: number;
  cameraMode: Drive3DCameraMode;
  timeOfDay: Drive3DTimeOfDay;
  steerStyle: Drive3DSteerStyle;
  cameraSettings: Drive3DCameraSettings;
  steerInput: number;
  trafficVehicles: TrafficVehicleState[];
  trafficEnabled: boolean;
  registerRenderCallback: (cb: Drive3DRenderCallback | null) => void;
  onSteerChange: (val: number) => void;
  onSteerActiveChange: (active: boolean) => void;
  onCameraModeChange: (mode: Drive3DCameraMode) => void;
  onTimeOfDayChange: (tod: Drive3DTimeOfDay) => void;
  onSteerStyleChange: (style: Drive3DSteerStyle) => void;
  onUpdateCameraSettings: (patch: Partial<Drive3DCameraSettings>) => void;
  onResetCameraSettings: () => void;
  onRoadSurfaceChange: (surface: RoadSurface) => void;
  onToggleTraffic: () => void;
  onResetTrack: () => void;
  onThrottleChange: (val: number) => void;
  onBrakeChange: (val: number) => void;
  onClutchChange: (val: number) => void;
  onSelectGear: (gear: GearSelector) => void;
  onPaddleShift: (dir: -1 | 1) => void;
  onToggleParkingBrake: () => void;
  onToggleBrakeHold: () => void;
  onInsertKey: () => void;
  onRemoveKey: () => void;
  onSetIgnition: (mode: IgnitionState) => void;
  onCrankStart: () => void;
  onCrankEnd: () => void;
  onToggleTurn: (dir: 'LEFT' | 'RIGHT') => void;
  onToggleHazard: () => void;
  onSetHeadlightMode: (mode: HeadlightMode) => void;
  onToggleHighBeam: () => void;
  onToggleFogLights: () => void;
  onJumpStart: () => void;
  onRebuildEngine: () => void;
  onRefuel: () => void;
  onColdSoak: () => void;
  onStepWindow: (delta: number) => void;
  onOpenTripComputer: () => void;
  onOpenAc: () => void;
  onToggleOdoMode: () => void;
  onResetTrip: () => void;
  onToggleSeatbelt: () => void;
  onToggleDoor: () => void;
  onResetFuelAvg: () => void;
  onToggleTcs: () => void;
  onToggleEsp: () => void;
  onSetTransferCaseMode: (mode: TransferCaseMode) => void;
  onToggleDiffLock: () => void;
  onToggleBrandMode: () => void;
  onToggleZeroToHundred: () => void;
  onUpdateSettings: (patch: Partial<SimulatorSettings>) => void;
}

function formatLapTime(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem.toFixed(1)}`;
}

export const Drive3DView: React.FC<Drive3DViewProps> = ({
  simState,
  drive3dState,
  engineVariant,
  manualControlMode,
  roadSurface,
  speedUnit,
  ambientTempC,
  removeSpeedLimiter,
  windowCrack,
  cameraMode,
  timeOfDay,
  steerStyle,
  cameraSettings,
  steerInput,
  trafficVehicles,
  trafficEnabled,
  registerRenderCallback,
  onSteerChange,
  onSteerActiveChange,
  onCameraModeChange,
  onTimeOfDayChange,
  onSteerStyleChange,
  onUpdateCameraSettings,
  onResetCameraSettings,
  onRoadSurfaceChange,
  onToggleTraffic,
  onResetTrack,
  onThrottleChange,
  onBrakeChange,
  onClutchChange,
  onSelectGear,
  onPaddleShift,
  onToggleParkingBrake,
  onToggleBrakeHold,
  onInsertKey,
  onRemoveKey,
  onSetIgnition,
  onCrankStart,
  onCrankEnd,
  onToggleTurn,
  onToggleHazard,
  onSetHeadlightMode,
  onToggleHighBeam,
  onToggleFogLights,
  onJumpStart,
  onRebuildEngine,
  onRefuel,
  onColdSoak,
  onStepWindow,
  onOpenTripComputer,
  onOpenAc,
  onToggleOdoMode,
  onResetTrip,
  onToggleSeatbelt,
  onToggleDoor,
  onResetFuelAvg,
  onToggleTcs,
  onToggleEsp,
  onSetTransferCaseMode,
  onToggleDiffLock,
  onToggleBrandMode,
  onToggleZeroToHundred,
  onUpdateSettings,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<Drive3DScene | null>(null);
  const isPhoneLandscape = usePhoneLandscape();
  const [contextLost, setContextLost] = useState(false);
  const [cleanHud, setCleanHud] = useState(false);
  const [camTuneOpen, setCamTuneOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [hoodOpen, setHoodOpen] = useState(() => cameraMode === 'ENGINE_BAY');
  const topCrankRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    started: boolean;
    timer: number | null;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (topCrankRef.current?.timer != null) {
        window.clearTimeout(topCrankRef.current.timer);
      }
      if (topCrankRef.current?.started) {
        onCrankEnd();
      }
      topCrankRef.current = null;
    };
  }, [onCrankEnd]);

  // Remember last non-Engine-Bay driving camera so closing/exiting Engine Bay returns cleanly
  const lastDriveCamRef = useRef<Drive3DCameraMode>(
    cameraMode === 'ENGINE_BAY' ? 'CABIN' : cameraMode
  );
  // Sync automatic hood opening when entering ENGINE_BAY and closing when leaving to any driving view
  const prevCamModeRef = useRef<Drive3DCameraMode>(cameraMode);
  useEffect(() => {
    const prev = prevCamModeRef.current;
    prevCamModeRef.current = cameraMode;
    if (cameraMode !== 'ENGINE_BAY') {
      lastDriveCamRef.current = cameraMode;
    }
    if (cameraMode === 'ENGINE_BAY' && prev !== 'ENGINE_BAY') {
      setHoodOpen(true);
    } else if (prev === 'ENGINE_BAY' && cameraMode !== 'ENGINE_BAY') {
      setHoodOpen(false);
    }
  }, [cameraMode]);

  // Latest props kept in refs so Drive3DScene render callback reads live values without recreating scene
  const cameraModeRef = useRef(cameraMode);
  const timeOfDayRef = useRef(timeOfDay);
  const roadSurfaceRef = useRef(roadSurface);
  const speedUnitRef = useRef(speedUnit);
  const trafficVehiclesRef = useRef(trafficVehicles);
  const trafficEnabledRef = useRef(trafficEnabled);
  const cameraSettingsRef = useRef(cameraSettings);
  const hoodOpenRef = useRef(hoodOpen);
  cameraModeRef.current = cameraMode;
  timeOfDayRef.current = timeOfDay;
  roadSurfaceRef.current = roadSurface;
  speedUnitRef.current = speedUnit;
  trafficVehiclesRef.current = trafficVehicles;
  trafficEnabledRef.current = trafficEnabled;
  cameraSettingsRef.current = cameraSettings;
  hoodOpenRef.current = hoodOpen;

  const updateCamSetting = useCallback(
    (patch: Partial<Drive3DCameraSettings>) => {
      onUpdateCameraSettings(patch);
    },
    [onUpdateCameraSettings]
  );

  const resetCamSettings = useCallback(() => {
    onResetCameraSettings();
  }, [onResetCameraSettings]);

  // Mount Three.js scene cleanly once for 3D Drive Mode
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new Drive3DScene(
      container,
      engineVariant,
      roadSurfaceRef.current,
      timeOfDayRef.current,
      (lost) => setContextLost(lost)
    );
    sceneRef.current = scene;

    // Initial frame draw immediately
    scene.updateAndRender(
      drive3dState,
      simState,
      cameraModeRef.current,
      timeOfDayRef.current,
      roadSurfaceRef.current,
      speedUnitRef.current,
      0.016,
      trafficVehiclesRef.current,
      trafficEnabledRef.current,
      cameraSettingsRef.current,
      hoodOpenRef.current
    );

    registerRenderCallback((next3d, nextSim, dt) => {
      scene.updateAndRender(
        next3d,
        nextSim,
        cameraModeRef.current,
        timeOfDayRef.current,
        roadSurfaceRef.current,
        speedUnitRef.current,
        dt,
        trafficVehiclesRef.current,
        trafficEnabledRef.current,
        cameraSettingsRef.current,
        hoodOpenRef.current
      );
    });

    return () => {
      registerRenderCallback(null);
      scene.dispose();
      sceneRef.current = null;
    };
    // Intentionally mount/unmount once; engineVariant updates are handled below via rebuildVehicle
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registerRenderCallback]);

  // Rebuild 3D chassis & engine bay cleanly when user swaps vehicles in Settings
  const prevVariantRef = useRef(engineVariant);
  useEffect(() => {
    if (prevVariantRef.current !== engineVariant) {
      prevVariantRef.current = engineVariant;
      sceneRef.current?.rebuildVehicle(engineVariant);
    }
  }, [engineVariant]);

  // Orbit drag state on WebGL canvas in ENGINE_BAY mode
  const orbitDragRef = useRef<{
    pointerId: number | null;
    lastX: number;
    lastY: number;
  }>({ pointerId: null, lastX: 0, lastY: 0 });

  // Pointer-capture refs for circular rotational steering + simultaneous brake + throttle + clutch
  const wheelSteerRef = useRef<HTMLDivElement | null>(null);
  const activeWheelPointer = useRef<number | null>(null);
  const wheelRotStateRef = useRef<{
    hasAnchorAngle: boolean;
    lastAngle: number;
    accumRad: number;
  }>({
    hasAnchorAngle: false,
    lastAngle: 0,
    accumRad: 0,
  });
  const leftBtnPointer = useRef<number | null>(null);
  const rightBtnPointer = useRef<number | null>(null);
  const btnSteerDirRef = useRef<-1 | 0 | 1>(0);
  const latestSteerInputRef = useRef(steerInput);
  latestSteerInputRef.current = steerInput;

  const throttlePadRef = useRef<HTMLDivElement | null>(null);
  const brakePadRef = useRef<HTMLDivElement | null>(null);
  const clutchPadRef = useRef<HTMLDivElement | null>(null);
  const activeThrottlePointer = useRef<number | null>(null);
  const activeBrakePointer = useRef<number | null>(null);
  const activeClutchPointer = useRef<number | null>(null);

  // Sync wheel rotation accumulator to live speed-adaptive caster return when user is not dragging wheel
  if (activeWheelPointer.current === null) {
    wheelRotStateRef.current.accumRad = steerInput * MAX_WHEEL_ROT_RAD;
  }

  // Smooth progressive steering when holding Left/Right arrow touch pads (stops cleanly where released when parked)
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      if (btnSteerDirRef.current !== 0) {
        const next = Math.max(
          -1,
          Math.min(1, latestSteerInputRef.current + btnSteerDirRef.current * dt * 1.75)
        );
        latestSteerInputRef.current = next;
        onSteerChange(next);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [onSteerChange]);

  useEffect(() => {
    return () => onSteerActiveChange(false);
  }, [onSteerActiveChange]);

  const updateRotationalWheelFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = wheelSteerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const r = Math.hypot(dx, dy);
      if (r < 9) {
        wheelRotStateRef.current.hasAnchorAngle = false;
        return;
      }

      const theta = Math.atan2(dy, dx);
      if (!wheelRotStateRef.current.hasAnchorAngle) {
        wheelRotStateRef.current.hasAnchorAngle = true;
        wheelRotStateRef.current.lastAngle = theta;
        return;
      }

      // Shortest signed delta across -PI/+PI seam supports multi-turn ±450° wrapping seamlessly
      let delta = theta - wheelRotStateRef.current.lastAngle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      wheelRotStateRef.current.lastAngle = theta;

      const radialGain = r >= 22 ? 1.0 : Math.max(0.28, (r - 9) / 13);
      const safeDelta = Math.max(-0.65, Math.min(0.65, delta * radialGain));

      const clamped = Math.max(
        -MAX_WHEEL_ROT_RAD,
        Math.min(MAX_WHEEL_ROT_RAD, wheelRotStateRef.current.accumRad + safeDelta)
      );
      wheelRotStateRef.current.accumRad = clamped;
      onSteerChange(clamped / MAX_WHEEL_ROT_RAD);
    },
    [onSteerChange]
  );

  const updateThrottleFromPointer = useCallback(
    (clientY: number) => {
      const el = throttlePadRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const rel = 1 - (clientY - rect.top) / rect.height;
      onThrottleChange(Math.max(0.05, Math.min(1, rel)));
    },
    [onThrottleChange]
  );

  const updateBrakeFromPointer = useCallback(
    (clientY: number) => {
      const el = brakePadRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const rel = 1 - (clientY - rect.top) / rect.height;
      onBrakeChange(Math.max(0.15, Math.min(1, rel)));
    },
    [onBrakeChange]
  );

  const updateClutchFromPointer = useCallback(
    (clientY: number) => {
      const el = clutchPadRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const rel = 1 - (clientY - rect.top) / rect.height;
      onClutchChange(Math.max(0.25, Math.min(1, rel)));
    },
    [onClutchChange]
  );

  const spec = getEngineSpec(engineVariant);
  const isManual = simState.transmissionType === '5MT' || simState.transmissionType === '6MT';
  const showClutchPedal = isManual && manualControlMode === 'CLUTCH';
  const redlineRpm = spec.redlineRpm;
  const rpmPct = Math.min(100, (simState.rpm / (redlineRpm * 1.08)) * 100);
  const displaySpeed =
    speedUnit === 'MPH'
      ? Math.round(drive3dState.worldSpeedKmh * 0.621371)
      : Math.round(drive3dState.worldSpeedKmh);

  const gearBadge =
    simState.manualLockGear !== null &&
    (simState.gearSelector === 'D' || simState.gearSelector === 'S')
      ? `M${simState.manualLockGear}`
      : (simState.gearSelector === 'D' || simState.gearSelector === 'S') &&
        simState.actualGear > 0
      ? `${simState.gearSelector}${simState.actualGear}`
      : simState.gearSelector;

  // Dynamic active-only pedal vibration (strictly on Brake & Throttle pedals only)
  const pedalNow =
    simState.brake > 0.05 || (simState.throttle > 0.03 && simState.isRunning) ? performance.now() : 0;

  const brakeSpeedFactor = Math.min(1.6, Math.pow(Math.max(0, simState.speedKmh) / 130, 0.85));
  const brakeAbsBoost = simState.absActive ? 1.6 : 1.0;
  const brakeShakeAmp =
    simState.brake > 0.05
      ? simState.brake * (0.28 + brakeSpeedFactor * 2.85) * brakeAbsBoost
      : 0;
  const brakeFreq = simState.absActive ? 0.19 : 0.075 + Math.min(0.11, simState.speedKmh * 0.00055);
  const brakeShakeStyle: React.CSSProperties | undefined =
    brakeShakeAmp > 0.02
      ? {
          transform: `translate3d(${(Math.sin(pedalNow * brakeFreq) * brakeShakeAmp * 0.85).toFixed(2)}px, ${(Math.cos(pedalNow * (brakeFreq * 1.37)) * brakeShakeAmp).toFixed(2)}px, 0) rotate(${(Math.sin(pedalNow * (brakeFreq * 0.82)) * brakeShakeAmp * 0.3).toFixed(2)}deg)`,
          willChange: 'transform',
        }
      : undefined;

  const rpmLoadFactor = simState.isRunning ? Math.min(1.25, Math.max(0.15, simState.rpm / 5400)) : 0;
  const accelIntensity =
    simState.throttle > 0.03 && simState.isRunning
      ? simState.throttle *
        (0.42 +
          rpmLoadFactor * 0.68 +
          Math.min(0.45, Math.max(0, simState.turboBoostPsi) / 20) +
          Math.min(0.65, simState.wheelSlipRatio * 1.45))
      : 0;
  const speedIntensity = Math.min(1.4, Math.pow(Math.max(0, simState.speedKmh) / 145, 0.88));
  const throttleShakeAmp =
    accelIntensity > 0 ? accelIntensity * (0.55 + speedIntensity * 1.75) : 0;
  const throttleFreq =
    0.085 + Math.min(0.14, (simState.rpm / 8000) * 0.09 + (simState.speedKmh / 300) * 0.05);
  const throttleShakeStyle: React.CSSProperties | undefined =
    throttleShakeAmp > 0.02
      ? {
          transform: `translate3d(${(Math.sin(pedalNow * throttleFreq) * throttleShakeAmp * 0.8).toFixed(2)}px, ${(Math.cos(pedalNow * (throttleFreq * 1.31)) * throttleShakeAmp).toFixed(2)}px, 0) rotate(${(Math.sin(pedalNow * (throttleFreq * 0.77)) * throttleShakeAmp * 0.28).toFixed(2)}deg)`,
          willChange: 'transform',
        }
      : undefined;

  const isPowered = simState.ignition === 'ON' || simState.ignition === 'START';
  const frontPct = Math.round(drive3dState.frontLoadFrac * 100);
  const rearPct = 100 - frontPct;

  const cycleTime = () => {
    const order: Drive3DTimeOfDay[] = ['DAY', 'DUSK', 'NIGHT'];
    onTimeOfDayChange(order[(order.indexOf(timeOfDay) + 1) % order.length]);
  };

  const cycleSurface = () => {
    const order: RoadSurface[] = ['DRY', 'WET', 'SNOW'];
    onRoadSurfaceChange(order[(order.indexOf(roadSurface) + 1) % order.length]);
  };

  const cycleHeadlights = () => {
    const order: HeadlightMode[] = ['OFF', 'AUTO', 'PARK', 'LOW'];
    onSetHeadlightMode(order[(order.indexOf(simState.headlightMode) + 1) % order.length]);
  };

  // True 900° steering readout & angle (-450° .. +450°)
  const wheelDisplayDeg = steerInput * 450;
  const roundedWheelDeg = Math.round(wheelDisplayDeg);
  const fanStatusText =
    isPowered && (simState.acCompressorEngaged || simState.coolantTempC >= 86)
      ? 'Fan On'
      : drive3dState.worldSpeedKmh > 25
      ? 'Ram Air'
      : 'Fan Idle';

  return (
    <div className="relative flex-1 w-full min-h-0 overflow-hidden bg-[#06090f] select-none flex flex-col">
      {/* CLEAN SINGLE-ROW TOP HUD BAR (In-flow shrink-0 bar so it never hides behind header in APK WebView) */}
      <div
        className={`relative z-20 shrink-0 bg-[#06090f] border-b border-white/[0.08] flex items-center justify-between gap-1.5 flex-nowrap ${
          isPhoneLandscape ? 'px-1.5 py-0.5' : 'px-2 py-1'
        }`}
      >
        {!cleanHud ? (
          <div
            className={`pointer-events-auto flex items-center gap-2 rounded-lg bg-[#090d14]/90 border border-white/12 font-mono-tabular shrink-0 ${
              isPhoneLandscape ? 'px-1.5 py-0.5' : 'px-2 py-1 sm:px-2.5 sm:py-1.5'
            }`}
          >
            <BrandEmblem variant={engineVariant} size={22} className="shrink-0" />
            <div className="flex items-baseline gap-1">
              <span className="text-base sm:text-xl font-bold text-white leading-none tracking-tight">
                {displaySpeed}
              </span>
              <span className="text-[9px] sm:text-[10px] font-semibold text-slate-400">
                {speedUnit === 'MPH' ? 'mph' : 'km/h'}
              </span>
            </div>

            <div className="h-5 w-px bg-white/12" />

            <span
              className={`text-sm sm:text-base font-bold leading-none min-w-[20px] text-center ${
                simState.gearSelector === 'R'
                  ? 'text-rose-400'
                  : simState.gearSelector === 'S' || simState.manualLockGear !== null
                  ? 'text-amber-300'
                  : 'text-emerald-300'
              }`}
            >
              {gearBadge}
            </span>

            <div className="hidden sm:flex flex-col gap-0.5 min-w-[126px]">
              <div className="h-1.5 w-full rounded-sm bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-[width] duration-75 ${
                    simState.rpm >= redlineRpm * 0.92
                      ? 'bg-red-500'
                      : simState.rpm >= redlineRpm * 0.75
                      ? 'bg-amber-400'
                      : 'bg-sky-400'
                  }`}
                  style={{ width: `${rpmPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[9px] text-slate-400">
                <span>
                  L{drive3dState.lapCount + 1} · {formatLapTime(drive3dState.currentLapTimeSec)}
                </span>
                <span className="text-sky-300">
                  {frontPct}/{rearPct} · {Math.abs(drive3dState.lateralG).toFixed(1)}G
                </span>
              </div>
            </div>

            {(simState.absActive ||
              simState.tcsActive ||
              simState.espActive ||
              Math.abs(drive3dState.driftAngleDeg) > 7) && (
              <span className="text-[9.5px] font-bold text-amber-300 tracking-wide whitespace-nowrap">
                {simState.absActive
                  ? 'ABS'
                  : simState.espActive
                  ? 'ESP'
                  : simState.tcsActive
                  ? 'TCS'
                  : `DRIFT ${Math.round(Math.abs(drive3dState.driftAngleDeg))}°`}
              </span>
            )}
          </div>
        ) : (
          <div className="pointer-events-auto flex items-center gap-1.5 rounded-lg bg-[#090d14]/80 border border-white/10 px-2 py-1 font-mono-tabular text-xs font-bold text-white">
            <BrandEmblem variant={engineVariant} size={18} />
            <span>{displaySpeed}</span>
            <span className="text-[9px] text-slate-400 font-normal">
              {speedUnit === 'MPH' ? 'mph' : 'km/h'}
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="text-emerald-300">{gearBadge}</span>
          </div>
        )}

        {/* RIGHT SINGLE-ROW COMPACT TOOLBAR + DIRECT CAMERA SEGMENTED BAR */}
        <div className="pointer-events-auto min-w-0 flex items-center gap-1 rounded-lg bg-[#090d14]/90 border border-white/12 p-1 font-mono-tabular overflow-x-auto touch-pan-x overscroll-x-contain no-scrollbar max-w-full">
          {!simState.keyInIgnition ? (
            <button
              type="button"
              {...scrollSafePointerButton(onInsertKey)}
              className="touch-pan-x min-h-[28px] px-2 rounded bg-amber-500/25 border border-amber-400/55 text-amber-200 text-[10px] font-bold flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer"
            >
              <KeyRound className="w-3 h-3" />
              <span>Insert Key</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                {...scrollSafePointerButton(() => onSetIgnition(simState.ignition === 'OFF' ? 'ON' : 'OFF'))}
                title="Toggle Ignition Power"
                className={`touch-pan-x min-h-[28px] px-2 rounded border text-[10px] font-bold shrink-0 whitespace-nowrap cursor-pointer ${
                  isPowered
                    ? 'bg-sky-500/25 border-sky-400/55 text-sky-200'
                    : 'bg-white/[0.06] border-white/12 text-slate-300'
                }`}
              >
                {isPowered ? 'IGN ON' : 'OFF'}
              </button>

              {!simState.isRunning && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    if (e.pointerType === 'mouse' && e.button !== 0) return;
                    if (topCrankRef.current?.timer != null) {
                      window.clearTimeout(topCrankRef.current.timer);
                    }
                    const pointerId = e.pointerId;
                    const timer = window.setTimeout(() => {
                      if (topCrankRef.current && topCrankRef.current.pointerId === pointerId) {
                        topCrankRef.current.started = true;
                        topCrankRef.current.timer = null;
                        onCrankStart();
                      }
                    }, 75);
                    topCrankRef.current = {
                      pointerId,
                      startX: e.clientX,
                      startY: e.clientY,
                      started: false,
                      timer,
                    };
                  }}
                  onPointerMove={(e) => {
                    const st = topCrankRef.current;
                    if (!st || st.pointerId !== e.pointerId || st.started) return;
                    if (Math.hypot(e.clientX - st.startX, e.clientY - st.startY) > 8) {
                      if (st.timer != null) window.clearTimeout(st.timer);
                      topCrankRef.current = null;
                    }
                  }}
                  onPointerUp={(e) => {
                    const st = topCrankRef.current;
                    if (!st || st.pointerId !== e.pointerId) return;
                    if (st.timer != null) window.clearTimeout(st.timer);
                    const wasStarted = st.started;
                    topCrankRef.current = null;
                    if (wasStarted) {
                      onCrankEnd();
                    }
                  }}
                  onPointerCancel={(e) => {
                    const st = topCrankRef.current;
                    if (!st || st.pointerId !== e.pointerId) return;
                    if (st.timer != null) window.clearTimeout(st.timer);
                    const wasStarted = st.started;
                    topCrankRef.current = null;
                    if (wasStarted) {
                      onCrankEnd();
                    }
                  }}
                  className={`touch-pan-x min-h-[28px] px-2 rounded border text-[10px] font-bold shrink-0 whitespace-nowrap cursor-pointer ${
                    simState.isCranking
                      ? 'bg-red-500/35 border-red-400 text-red-100'
                      : 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                  }`}
                >
                  {simState.isCranking ? 'CRANK' : 'START'}
                </button>
              )}

              {simState.batteryTooLow && simState.jumpStartTimer <= 0 && (
                <button
                  type="button"
                  {...scrollSafePointerButton(onJumpStart)}
                  title="Jump Start Battery"
                  className="touch-pan-x min-h-[28px] px-2 rounded bg-amber-500/25 border border-amber-400/55 text-amber-200 text-[10px] font-bold flex items-center gap-0.5 shrink-0 whitespace-nowrap cursor-pointer"
                >
                  <Zap className="w-3 h-3" />
                  <span>Jump</span>
                </button>
              )}
            </>
          )}

          <div className="h-4 w-px bg-white/10 shrink-0" />

          {/* Direct 4-Mode Camera Switcher (Dash · Hood · Chase · Engine Bay) */}
          <div className="flex items-center rounded bg-black/50 border border-white/10 p-0.5 gap-0.5 shrink-0 touch-pan-x">
            {(
              [
                { id: 'CABIN', label: 'Dash' },
                { id: 'HOOD', label: 'Hood' },
                { id: 'CHASE', label: 'Chase' },
                { id: 'ENGINE_BAY', label: 'Engine Bay' },
              ] as { id: Drive3DCameraMode; label: string }[]
            ).map((cam) => {
              const active = cameraMode === cam.id;
              return (
                <button
                  key={cam.id}
                  type="button"
                  {...scrollSafePointerButton(() => onCameraModeChange(cam.id))}
                  className={`touch-pan-x min-h-[24px] px-1.5 rounded text-[9.5px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? cam.id === 'ENGINE_BAY'
                        ? 'bg-amber-500/30 border border-amber-400/60 text-amber-100'
                        : 'bg-sky-500/30 border border-sky-400/60 text-sky-100'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {cam.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            {...scrollSafePointerButton(() => setHoodOpen((h) => !h))}
            title={hoodOpen ? 'Close Engine Hood' : 'Open Engine Hood'}
            className={`touch-pan-x min-h-[28px] px-2 rounded border text-[10px] font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer ${
              hoodOpen
                ? 'bg-amber-500/30 hover:bg-amber-500/40 border-amber-400/70 text-amber-100'
                : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-slate-300'
            }`}
          >
            <Wrench className="w-3 h-3" />
            <span>{hoodOpen ? 'Close Hood' : 'Open Hood'}</span>
          </button>

          <button
            type="button"
            {...scrollSafePointerButton(() => setCamTuneOpen((o) => !o))}
            title="Adjust Camera FOV, Seat Distance, Height & Tilt"
            className={`touch-pan-x min-h-[28px] px-1.5 rounded border text-[10px] font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer ${
              camTuneOpen
                ? 'bg-sky-500/30 border-sky-400/60 text-sky-100'
                : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-slate-200'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3 text-sky-400" />
            <span className="hidden md:inline">Cam Tune</span>
          </button>

          {!cleanHud && (
            <>
              <button
                type="button"
                {...scrollSafePointerButton(cycleTime)}
                title="Cycle Time of Day (T): Day / Dusk / Night"
                className="touch-pan-x min-h-[28px] px-1.5 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[10px] text-slate-200 font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer"
              >
                {timeOfDay === 'DAY' ? (
                  <Sun className="w-3 h-3 text-amber-300" />
                ) : timeOfDay === 'DUSK' ? (
                  <Sunset className="w-3 h-3 text-orange-400" />
                ) : (
                  <Moon className="w-3 h-3 text-indigo-300" />
                )}
                <span className="hidden lg:inline">
                  {timeOfDay === 'DAY' ? 'Day' : timeOfDay === 'DUSK' ? 'Dusk' : 'Night'}
                </span>
              </button>

              <button
                type="button"
                {...scrollSafePointerButton(cycleSurface)}
                title="Cycle Road Surface: Dry / Wet / Snow"
                className={`touch-pan-x min-h-[28px] px-1.5 rounded border text-[10px] font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer ${
                  roadSurface === 'SNOW'
                    ? 'bg-sky-500/25 border-sky-400/50 text-sky-100'
                    : roadSurface === 'WET'
                    ? 'bg-cyan-500/25 border-cyan-400/50 text-cyan-100'
                    : 'bg-white/[0.06] border-white/10 text-slate-200'
                }`}
              >
                {roadSurface === 'SNOW' ? (
                  <Snowflake className="w-3 h-3 text-sky-300" />
                ) : roadSurface === 'WET' ? (
                  <CloudRain className="w-3 h-3 text-cyan-300" />
                ) : null}
                <span>
                  {roadSurface === 'DRY' ? 'Dry' : roadSurface === 'WET' ? 'Wet' : 'Snow'}
                </span>
              </button>

              <button
                type="button"
                {...scrollSafePointerButton(onToggleTraffic)}
                title="Toggle AI Circuit Traffic"
                className={`touch-pan-x min-h-[28px] px-1.5 rounded border text-[10px] font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer ${
                  trafficEnabled
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                    : 'bg-white/[0.05] border-white/10 text-slate-400'
                }`}
              >
                <CarFront className="w-3 h-3" />
                <span className="hidden lg:inline">Traffic</span>
              </button>

              <button
                type="button"
                {...scrollSafePointerButton(onResetTrack)}
                title="Reset Car & Traffic to Start Grid"
                className="touch-pan-x min-h-[28px] px-1.5 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[10px] text-slate-200 font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3 text-slate-300" />
              </button>

              <button
                type="button"
                {...scrollSafePointerButton(onOpenAc)}
                className="touch-pan-x min-h-[28px] px-2 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[10px] font-semibold text-emerald-300 shrink-0 whitespace-nowrap cursor-pointer"
              >
                A/C
              </button>
            </>
          )}

          <button
            type="button"
            {...scrollSafePointerButton(() => setCleanHud((c) => !c))}
            title={cleanHud ? 'Show Full HUD Controls' : 'Clean Cockpit View'}
            className="touch-pan-x min-h-[28px] px-1.5 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-300 flex items-center shrink-0 cursor-pointer"
          >
            {cleanHud ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {/* 3D VIEWPORT & OVERLAYS (strictly below top HUD bar) */}
      <div className="relative flex-1 w-full min-h-0 overflow-hidden">
        {/* Dedicated WebGL Canvas Container (Supports touch/mouse orbit drag in ENGINE_BAY mode) */}
        <div
          ref={mountRef}
          onPointerDown={(e) => {
            if (cameraMode !== 'ENGINE_BAY') return;
            orbitDragRef.current = {
              pointerId: e.pointerId,
              lastX: e.clientX,
              lastY: e.clientY,
            };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (cameraMode !== 'ENGINE_BAY' || orbitDragRef.current.pointerId !== e.pointerId) return;
            const dx = e.clientX - orbitDragRef.current.lastX;
            const dy = e.clientY - orbitDragRef.current.lastY;
            orbitDragRef.current.lastX = e.clientX;
            orbitDragRef.current.lastY = e.clientY;
            sceneRef.current?.adjustEngineBayOrbit(-dx * 0.0085, dy * 0.0065);
          }}
          onPointerUp={(e) => {
            if (orbitDragRef.current.pointerId === e.pointerId) {
              orbitDragRef.current.pointerId = null;
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            }
          }}
          onPointerCancel={() => {
            orbitDragRef.current.pointerId = null;
          }}
          onWheel={(e) => {
            if (cameraMode !== 'ENGINE_BAY') return;
            sceneRef.current?.adjustEngineBayOrbit(0, 0, e.deltaY * 0.0014);
          }}
          className={`absolute inset-0 ${
            cameraMode === 'ENGINE_BAY' ? 'cursor-grab active:cursor-grabbing touch-none' : ''
          }`}
        />

        {contextLost && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#06090f]/95 text-slate-200 p-6 text-center gap-3">
            <p className="text-sm font-semibold">3D Graphics Context Paused</p>
            <button
              type="button"
              {...instantPointerButton(() => window.location.reload())}
              className="touch-none px-4 py-2 rounded-lg bg-sky-500/25 border border-sky-400/50 text-sky-200 text-xs font-semibold cursor-pointer"
            >
              Reload View
            </button>
          </div>
        )}

      {/* ENGINE BAY INSPECTION OVERLAY BAR (Compact Orbit / Zoom / Hood Latch / Telemetry) */}
      {cameraMode === 'ENGINE_BAY' && (
        <div
          className="pointer-events-auto absolute top-2 left-2 max-w-[calc(100vw-16px)] z-10 flex flex-wrap items-center gap-1.5 sm:gap-2 rounded-lg bg-[#090d14]/92 border border-amber-400/35 px-2.5 py-1.5 text-[10.5px] text-slate-200 font-mono-tabular shadow-lg"
        >
          <BrandEmblem variant={engineVariant} size={18} />
          <span className="font-bold text-amber-200 whitespace-nowrap">
            {spec.vehicleTitle}
          </span>
          <span aria-hidden="true" className="text-slate-600 hidden sm:inline">·</span>
          <span className="text-slate-300 whitespace-nowrap">
            {Math.round(simState.rpm)} RPM · {Math.round(simState.coolantTempC)}°C · {fanStatusText}
          </span>
          <div className="h-3.5 w-px bg-white/12" />
          <button
            type="button"
            {...instantPointerButton(() => sceneRef.current?.adjustEngineBayOrbit(0, 0, -0.22))}
            aria-label="Zoom in engine bay"
            className="touch-none p-1 rounded bg-white/[0.07] hover:bg-white/[0.14] text-slate-200 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            {...instantPointerButton(() => sceneRef.current?.adjustEngineBayOrbit(0, 0, 0.22))}
            aria-label="Zoom out engine bay"
            className="touch-none p-1 rounded bg-white/[0.07] hover:bg-white/[0.14] text-slate-200 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            {...instantPointerButton(() => sceneRef.current?.resetEngineBayOrbit())}
            className="touch-none px-1.5 py-0.5 rounded bg-white/[0.07] hover:bg-white/[0.14] text-[9.5px] text-slate-300 cursor-pointer whitespace-nowrap"
          >
            Reset Angle
          </button>
          <button
            type="button"
            {...instantPointerButton(() => setHoodOpen((h) => !h))}
            className={`touch-none px-2 py-0.5 rounded border text-[9.5px] font-semibold cursor-pointer whitespace-nowrap ${
              hoodOpen
                ? 'bg-amber-500/25 hover:bg-amber-500/35 border-amber-400/60 text-amber-100'
                : 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/55 text-emerald-100'
            }`}
          >
            {hoodOpen ? 'Shut Hood' : 'Open Hood'}
          </button>
          <button
            type="button"
            {...instantPointerButton(() => {
              setHoodOpen(false);
              onCameraModeChange(lastDriveCamRef.current);
            })}
            className="touch-none px-2 py-0.5 rounded bg-sky-500/25 hover:bg-sky-500/35 border border-sky-400/60 text-[9.5px] font-semibold text-sky-100 cursor-pointer whitespace-nowrap"
          >
            Close &amp; Drive
          </button>
        </div>
      )}

      {/* ALWAYS-VISIBLE FLOATING CLOSE HOOD PILL WHEN HOOD IS OPEN OUTSIDE ENGINE BAY */}
      {hoodOpen && cameraMode !== 'ENGINE_BAY' && (
        <button
          type="button"
          {...instantPointerButton(() => setHoodOpen(false))}
          className="touch-none pointer-events-auto absolute top-2 left-2 z-10 flex items-center gap-1.5 rounded-lg bg-amber-500/90 hover:bg-amber-400 border border-amber-200/70 px-2.5 py-1 text-[10.5px] font-bold text-slate-950 font-mono-tabular shadow-lg cursor-pointer"
        >
          <Wrench className="w-3 h-3" />
          <span>Close Hood</span>
        </button>
      )}

      {/* LIVE CAMERA TUNING POPOVER */}
      {camTuneOpen && (
        <div
          className={`pointer-events-auto absolute top-2 right-2 z-20 w-[238px] rounded-xl bg-[#090d14]/95 border border-white/15 p-3 text-[11px] text-slate-200 font-mono-tabular shadow-xl ${
            isPhoneLandscape ? 'max-h-[76vh] overflow-y-auto touch-pan-y' : ''
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="font-bold text-sky-300">Camera Settings</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                {...scrollSafePointerButton(resetCamSettings)}
                className="touch-pan-y px-1.5 py-0.5 rounded bg-white/[0.08] hover:bg-white/[0.14] text-[9.5px] text-slate-300 cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                {...scrollSafePointerButton(() => setCamTuneOpen(false))}
                aria-label="Close camera settings"
                className="touch-pan-y p-0.5 rounded text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <label className="flex flex-col gap-0.5">
              <div className="flex justify-between text-[10px] text-slate-300">
                <span>FOV Offset</span>
                <span className="text-sky-300">
                  {cameraSettings.fovOffset >= 0 ? '+' : ''}
                  {cameraSettings.fovOffset}°
                </span>
              </div>
              <input
                type="range"
                min={-16}
                max={22}
                step={1}
                value={cameraSettings.fovOffset}
                {...pointerRangeProps(-16, 22, 1, (val) => updateCamSetting({ fovOffset: val }))}
                onChange={(e) => updateCamSetting({ fovOffset: Number(e.target.value) })}
                className="touch-none w-full accent-sky-400 cursor-pointer"
              />
            </label>

            <label className="flex flex-col gap-0.5">
              <div className="flex justify-between text-[10px] text-slate-300">
                <span>Seat Back / Fwd</span>
                <span className="text-sky-300">
                  {cameraSettings.seatZOffset >= 0 ? '+' : ''}
                  {Math.round(cameraSettings.seatZOffset * 100)} cm
                </span>
              </div>
              <input
                type="range"
                min={-0.18}
                max={0.28}
                step={0.01}
                value={cameraSettings.seatZOffset}
                {...pointerRangeProps(-0.18, 0.28, 0.01, (val) =>
                  updateCamSetting({ seatZOffset: val })
                )}
                onChange={(e) => updateCamSetting({ seatZOffset: Number(e.target.value) })}
                className="touch-none w-full accent-sky-400 cursor-pointer"
              />
            </label>

            <label className="flex flex-col gap-0.5">
              <div className="flex justify-between text-[10px] text-slate-300">
                <span>Seat Height</span>
                <span className="text-sky-300">
                  {cameraSettings.seatYOffset >= 0 ? '+' : ''}
                  {Math.round(cameraSettings.seatYOffset * 100)} cm
                </span>
              </div>
              <input
                type="range"
                min={-0.08}
                max={0.12}
                step={0.005}
                value={cameraSettings.seatYOffset}
                {...pointerRangeProps(-0.08, 0.12, 0.005, (val) =>
                  updateCamSetting({ seatYOffset: val })
                )}
                onChange={(e) => updateCamSetting({ seatYOffset: Number(e.target.value) })}
                className="touch-none w-full accent-sky-400 cursor-pointer"
              />
            </label>

            <label className="flex flex-col gap-0.5">
              <div className="flex justify-between text-[10px] text-slate-300">
                <span>Look Tilt Up/Down</span>
                <span className="text-sky-300">
                  {cameraSettings.lookPitchDeg >= 0 ? '+' : ''}
                  {cameraSettings.lookPitchDeg}°
                </span>
              </div>
              <input
                type="range"
                min={-12}
                max={10}
                step={0.5}
                value={cameraSettings.lookPitchDeg}
                {...pointerRangeProps(-12, 10, 0.5, (val) =>
                  updateCamSetting({ lookPitchDeg: val })
                )}
                onChange={(e) => updateCamSetting({ lookPitchDeg: Number(e.target.value) })}
                className="touch-none w-full accent-sky-400 cursor-pointer"
              />
            </label>

            {cameraMode === 'CHASE' && (
              <label className="flex flex-col gap-0.5">
                <div className="flex justify-between text-[10px] text-slate-300">
                  <span>Chase Distance</span>
                  <span className="text-sky-300">{cameraSettings.chaseDistScale.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.45}
                  step={0.05}
                  value={cameraSettings.chaseDistScale}
                  {...pointerRangeProps(0.75, 1.45, 0.05, (val) =>
                    updateCamSetting({ chaseDistScale: val })
                  )}
                  onChange={(e) => updateCamSetting({ chaseDistScale: Number(e.target.value) })}
                  className="touch-none w-full accent-sky-400 cursor-pointer"
                />
              </label>
            )}
          </div>
        </div>
      )}

      {/* SLEEK BOTTOM COCKPIT DOCK + COLLAPSIBLE MAIN-GAME CONTROL DRAWER */}
      {(() => {
        const pedalsBlock = (
          <div className="flex items-end gap-1.5 sm:gap-2 shrink-0">
            {showClutchPedal && (
              <div
                ref={clutchPadRef}
                onPointerDown={(e) => {
                  e.preventDefault();
                  activeClutchPointer.current = e.pointerId;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  updateClutchFromPointer(e.clientY);
                }}
                onPointerMove={(e) => {
                  if (activeClutchPointer.current !== e.pointerId) return;
                  updateClutchFromPointer(e.clientY);
                }}
                onPointerUp={(e) => {
                  if (activeClutchPointer.current !== e.pointerId) return;
                  activeClutchPointer.current = null;
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                  onClutchChange(0);
                }}
                onPointerCancel={() => {
                  activeClutchPointer.current = null;
                  onClutchChange(0);
                }}
                onLostPointerCapture={() => {
                  activeClutchPointer.current = null;
                  onClutchChange(0);
                }}
                className={`touch-none relative rounded-md bg-gradient-to-b from-[#475569] via-[#1e293b] to-[#0f172a] border border-amber-400/50 overflow-hidden flex flex-col justify-between p-1 cursor-pointer shadow-inner ${
                  isPhoneLandscape ? 'w-[34px] h-[64px]' : 'w-[42px] h-[72px] sm:w-[46px] sm:h-[82px]'
                }`}
              >
                <div
                  className="absolute inset-x-0 bottom-0 bg-amber-500/35 pointer-events-none"
                  style={{ height: `${Math.round(simState.clutch * 100)}%` }}
                />
                <div className="relative z-10 flex flex-col gap-[3px] opacity-40 px-0.5 pointer-events-none">
                  <div className="h-[2px] bg-slate-200 rounded-full" />
                  <div className="h-[2px] bg-slate-200 rounded-full" />
                  <div className="h-[2px] bg-slate-200 rounded-full" />
                </div>
                <span className="relative z-10 text-[8.5px] font-mono-tabular font-bold text-amber-300 text-center">
                  CLU
                </span>
              </div>
            )}

            {/* Ribbed Metallic Brake Pedal (active-only brake shake) */}
            <div
              ref={brakePadRef}
              onPointerDown={(e) => {
                e.preventDefault();
                activeBrakePointer.current = e.pointerId;
                e.currentTarget.setPointerCapture(e.pointerId);
                updateBrakeFromPointer(e.clientY);
              }}
              onPointerMove={(e) => {
                if (activeBrakePointer.current !== e.pointerId) return;
                updateBrakeFromPointer(e.clientY);
              }}
              onPointerUp={(e) => {
                if (activeBrakePointer.current !== e.pointerId) return;
                activeBrakePointer.current = null;
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
                onBrakeChange(0);
              }}
              onPointerCancel={() => {
                activeBrakePointer.current = null;
                onBrakeChange(0);
              }}
              onLostPointerCapture={() => {
                activeBrakePointer.current = null;
                onBrakeChange(0);
              }}
              className={`touch-none relative cursor-pointer ${
                isPhoneLandscape ? 'w-[44px] h-[60px]' : 'w-[52px] h-[68px] sm:w-[62px] sm:h-[76px]'
              }`}
            >
              <div
                style={brakeShakeStyle}
                className={`w-full h-full rounded-md bg-gradient-to-b from-[#64748b] via-[#334155] to-[#0f172a] border overflow-hidden flex flex-col justify-between p-1.5 shadow-[inset_0_2px_6px_rgba(255,255,255,0.18)] ${
                  simState.brake > 0.08 ? 'border-rose-400' : 'border-slate-400/45'
                }`}
              >
                <div
                  className="absolute inset-x-0 bottom-0 bg-rose-500/40 pointer-events-none"
                  style={{ height: `${Math.round(simState.brake * 100)}%` }}
                />
                <div className="relative z-10 flex flex-col gap-[4px] opacity-55 pointer-events-none">
                  <div className="h-[2.5px] bg-slate-100 rounded-full" />
                  <div className="h-[2.5px] bg-slate-100 rounded-full" />
                  <div className="h-[2.5px] bg-slate-100 rounded-full" />
                </div>
                <span className="relative z-10 text-[8.5px] font-mono-tabular font-bold text-rose-200 text-center drop-shadow">
                  BRAKE
                </span>
              </div>
            </div>

            {/* Tall Ribbed Organ-Style Gas Pedal (active-only throttle shake) */}
            <div
              ref={throttlePadRef}
              onPointerDown={(e) => {
                e.preventDefault();
                activeThrottlePointer.current = e.pointerId;
                e.currentTarget.setPointerCapture(e.pointerId);
                updateThrottleFromPointer(e.clientY);
              }}
              onPointerMove={(e) => {
                if (activeThrottlePointer.current !== e.pointerId) return;
                updateThrottleFromPointer(e.clientY);
              }}
              onPointerUp={(e) => {
                if (activeThrottlePointer.current !== e.pointerId) return;
                activeThrottlePointer.current = null;
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
                onThrottleChange(0);
              }}
              onPointerCancel={() => {
                activeThrottlePointer.current = null;
                onThrottleChange(0);
              }}
              onLostPointerCapture={() => {
                activeThrottlePointer.current = null;
                onThrottleChange(0);
              }}
              className={`touch-none relative cursor-pointer ${
                isPhoneLandscape ? 'w-[38px] h-[76px]' : 'w-[46px] h-[88px] sm:w-[52px] sm:h-[106px]'
              }`}
            >
              <div
                style={throttleShakeStyle}
                className={`w-full h-full rounded-t-lg rounded-b-sm bg-gradient-to-b from-[#94a3b8] via-[#475569] to-[#1e293b] border overflow-hidden flex flex-col justify-between p-1.5 shadow-[inset_0_2px_6px_rgba(255,255,255,0.25)] ${
                  simState.throttle > 0.05 ? 'border-emerald-400' : 'border-slate-300/45'
                }`}
              >
                <div
                  className="absolute inset-x-0 bottom-0 bg-emerald-500/45 pointer-events-none"
                  style={{ height: `${Math.round(simState.throttle * 100)}%` }}
                />
                <div className="relative z-10 flex flex-col gap-[5px] opacity-60 pointer-events-none">
                  <div className="h-[2.5px] bg-slate-100 rounded-full" />
                  <div className="h-[2.5px] bg-slate-100 rounded-full" />
                  <div className="h-[2.5px] bg-slate-100 rounded-full" />
                  <div className="h-[2.5px] bg-slate-100 rounded-full" />
                  <div className="h-[2.5px] bg-slate-100 rounded-full" />
                </div>
                <span className="relative z-10 text-[8.5px] font-mono-tabular font-bold text-white text-center drop-shadow">
                  GAS
                </span>
              </div>
            </div>
          </div>
        );

        const quickDockControlsBlock = (
          <div
            className={`font-mono-tabular shrink-0 ${
              isPhoneLandscape
                ? 'grid grid-cols-2 gap-0.5'
                : 'flex flex-row sm:flex-col items-center sm:items-end justify-between sm:justify-end gap-1 w-full sm:w-auto'
            }`}
          >
            {/* Turn Signals & Headlights */}
            <div className={isPhoneLandscape ? 'contents' : 'flex items-center gap-0.5'}>
              <button
                type="button"
                {...instantPointerButton(() => onToggleTurn('LEFT'))}
                aria-label="Left turn signal"
                className={`touch-none ${
                  isPhoneLandscape ? 'min-h-[24px]' : 'min-h-[26px] min-w-[26px]'
                } px-1 rounded border flex items-center justify-center cursor-pointer ${
                  simState.turnSignal === 'LEFT'
                    ? 'bg-emerald-500/30 border-emerald-400/60 text-emerald-300'
                    : 'bg-[#090d14] border-white/12 text-slate-300'
                }`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                {...instantPointerButton(() => onToggleTurn('RIGHT'))}
                aria-label="Right turn signal"
                className={`touch-none ${
                  isPhoneLandscape ? 'min-h-[24px]' : 'min-h-[26px] min-w-[26px]'
                } px-1 rounded border flex items-center justify-center cursor-pointer ${
                  simState.turnSignal === 'RIGHT'
                    ? 'bg-emerald-500/30 border-emerald-400/60 text-emerald-300'
                    : 'bg-[#090d14] border-white/12 text-slate-300'
                }`}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                {...instantPointerButton(cycleHeadlights)}
                title="Cycle Headlights (F)"
                className={`touch-none ${
                  isPhoneLandscape ? 'min-h-[24px] px-1' : 'min-h-[26px] px-1.5'
                } rounded border text-[9px] font-bold flex items-center justify-center gap-0.5 cursor-pointer whitespace-nowrap ${
                  simState.headlightMode !== 'OFF'
                    ? 'bg-sky-500/25 border-sky-400/55 text-sky-200'
                    : 'bg-[#090d14] border-white/12 text-slate-300'
                }`}
              >
                <Lightbulb className="w-3 h-3" />
                <span>{simState.headlightMode}</span>
              </button>
              <button
                type="button"
                {...instantPointerButton(() => onSteerStyleChange(steerStyle === 'WHEEL' ? 'BUTTONS' : 'WHEEL'))}
                title="Switch Steering Wheel / Arrow Pads"
                className={`touch-none ${
                  isPhoneLandscape ? 'min-h-[24px] px-1' : 'min-h-[26px] px-1.5'
                } rounded bg-[#090d14] border border-white/12 text-[9px] font-semibold text-slate-300 cursor-pointer whitespace-nowrap`}
              >
                {steerStyle === 'WHEEL' ? 'Pads' : 'Wheel'}
              </button>
            </div>

            {/* Paddle + / - + Handbrake (P) + Brake Hold */}
            <div className={isPhoneLandscape ? 'contents' : 'flex items-center gap-1'}>
              {simState.transmissionType !== 'CVT' && manualControlMode !== 'PADDLES' && (
                <>
                  <button
                    type="button"
                    {...instantPointerButton(() => onPaddleShift(-1))}
                    title="Shift Down (-)"
                    className={`touch-none ${
                      isPhoneLandscape ? 'min-h-[24px] px-1.5' : 'min-h-[26px] min-w-[26px]'
                    } rounded bg-[#090d14] border border-white/15 hover:border-amber-400/50 text-amber-300 text-xs font-bold cursor-pointer active:scale-95`}
                  >
                    −
                  </button>
                  <button
                    type="button"
                    {...instantPointerButton(() => onPaddleShift(1))}
                    title="Shift Up (+)"
                    className={`touch-none ${
                      isPhoneLandscape ? 'min-h-[24px] px-1.5' : 'min-h-[26px] min-w-[26px]'
                    } rounded bg-[#090d14] border border-white/15 hover:border-sky-400/50 text-sky-300 text-xs font-bold cursor-pointer active:scale-95`}
                  >
                    +
                  </button>
                </>
              )}
              <button
                type="button"
                {...instantPointerButton(onToggleParkingBrake)}
                title="Handbrake / Parking Brake (P)"
                className={`touch-none ${
                  isPhoneLandscape ? 'min-h-[24px] px-1' : 'min-h-[26px] px-1.5'
                } rounded border text-[9px] font-bold cursor-pointer whitespace-nowrap ${
                  simState.parkingBrake
                    ? 'bg-red-500/35 border-red-400 text-red-100'
                    : 'bg-[#090d14] border-white/12 text-slate-300'
                }`}
              >
                (P)
              </button>
              <button
                type="button"
                {...instantPointerButton(onToggleBrakeHold)}
                title="Brake Hold"
                className={`touch-none ${
                  isPhoneLandscape ? 'min-h-[24px] px-1' : 'min-h-[26px] px-1.5'
                } rounded border text-[9px] font-bold cursor-pointer whitespace-nowrap ${
                  simState.brakeHold
                    ? 'bg-emerald-500/30 border-emerald-400 text-emerald-100'
                    : 'bg-[#090d14] border-white/12 text-slate-300'
                }`}
              >
                HOLD
              </button>
            </div>
          </div>
        );

        // Real Interactive Gated / H-Gate / Paddle Shifter mounted right on main dock controls
        const mainDockShifterBlock = (
          <div
            className={`shrink-0 flex ${
              isPhoneLandscape
                ? 'w-[86px] h-[98px]'
                : 'w-[98px] h-[112px] sm:w-[106px] sm:h-[120px] md:w-[116px] md:h-[130px]'
            }`}
          >
            <PremioGatedShifter
              state={simState}
              engineVariant={engineVariant}
              manualControlMode={manualControlMode}
              compact
              onSelectGear={onSelectGear}
              onPaddleShift={onPaddleShift}
            />
          </div>
        );

        // Full 900-degree Multi-Turn Vehicle-Specific Original Steering Wheel
        const steeringWheelBlock =
          steerStyle === 'WHEEL' ? (
            <div
              className={`flex flex-col items-center shrink-0 ${
                isPhoneLandscape ? '-mt-1' : '-mt-5 sm:-mt-7'
              }`}
            >
              <div
                ref={wheelSteerRef}
                onPointerDown={(e) => {
                  e.preventDefault();
                  onSteerActiveChange(true);
                  activeWheelPointer.current = e.pointerId;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  wheelRotStateRef.current.accumRad = steerInput * MAX_WHEEL_ROT_RAD;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const dx = e.clientX - (rect.left + rect.width * 0.5);
                  const dy = e.clientY - (rect.top + rect.height * 0.5);
                  if (Math.hypot(dx, dy) >= 9) {
                    wheelRotStateRef.current.hasAnchorAngle = true;
                    wheelRotStateRef.current.lastAngle = Math.atan2(dy, dx);
                  } else {
                    wheelRotStateRef.current.hasAnchorAngle = false;
                  }
                }}
                onPointerMove={(e) => {
                  if (activeWheelPointer.current !== e.pointerId) return;
                  updateRotationalWheelFromPointer(e.clientX, e.clientY);
                }}
                onPointerUp={(e) => {
                  if (activeWheelPointer.current !== e.pointerId) return;
                  activeWheelPointer.current = null;
                  wheelRotStateRef.current.hasAnchorAngle = false;
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                  onSteerActiveChange(false);
                }}
                onPointerCancel={() => {
                  activeWheelPointer.current = null;
                  wheelRotStateRef.current.hasAnchorAngle = false;
                  onSteerActiveChange(false);
                }}
                onLostPointerCapture={() => {
                  activeWheelPointer.current = null;
                  wheelRotStateRef.current.hasAnchorAngle = false;
                  onSteerActiveChange(false);
                }}
                aria-label="Rotate 900 degree steering wheel in a circle to steer"
                className={`touch-none relative flex items-center justify-center cursor-grab active:cursor-grabbing ${
                  isPhoneLandscape
                    ? 'w-[86px] h-[86px]'
                    : 'w-[108px] h-[108px] sm:w-[126px] sm:h-[126px] md:w-[138px] md:h-[138px]'
                }`}
              >
                {/* Fixed outer 900-degree lock progress ring */}
                <svg
                  viewBox="0 0 120 120"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  <circle
                    cx="60"
                    cy="60"
                    r="56"
                    fill="rgba(9,13,20,0.52)"
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="1.5"
                  />
                  {Math.abs(steerInput) > 0.015 && (
                    <path
                      d={(() => {
                        const clampedFrac = Math.max(-1, Math.min(1, steerInput));
                        const arcDeg = clampedFrac * 174;
                        const rad = (arcDeg * Math.PI) / 180;
                        const x2 = 60 + Math.sin(rad) * 56;
                        const y2 = 60 - Math.cos(rad) * 56;
                        const sweep = arcDeg >= 0 ? 1 : 0;
                        return `M 60 4 A 56 56 0 0 ${sweep} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
                      })()}
                      fill="none"
                      stroke={Math.abs(roundedWheelDeg) > 360 ? '#f59e0b' : '#38bdf8'}
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  )}
                </svg>

                {/* Authentic Car-Specific Factory Steering Wheel rotating lock-to-lock (±450°) */}
                <AuthenticSteeringWheel
                  variant={engineVariant}
                  rotationDeg={wheelDisplayDeg}
                  className="w-full h-full"
                />
              </div>
              {/* Clean tabular 900° steering readout (tap to manually straighten while parked) */}
              <button
                type="button"
                {...instantPointerButton(() => {
                  wheelRotStateRef.current.accumRad = 0;
                  onSteerChange(0);
                })}
                title="900° steering angle · Returns automatically when rolling (tap to straighten)"
                className="touch-none text-[9px] font-mono-tabular text-slate-400 hover:text-slate-200 leading-none mt-0.5 cursor-pointer"
              >
                {roundedWheelDeg === 0
                  ? '900° · 0°'
                  : roundedWheelDeg < 0
                  ? `L ${Math.abs(roundedWheelDeg)}°`
                  : `R ${roundedWheelDeg}°`}
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1 shrink-0">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    leftBtnPointer.current = e.pointerId;
                    btnSteerDirRef.current = -1;
                    onSteerActiveChange(true);
                    e.currentTarget.setPointerCapture(e.pointerId);
                  }}
                  onPointerUp={(e) => {
                    if (leftBtnPointer.current !== e.pointerId) return;
                    leftBtnPointer.current = null;
                    btnSteerDirRef.current = rightBtnPointer.current !== null ? 1 : 0;
                    onSteerActiveChange(btnSteerDirRef.current !== 0);
                  }}
                  onPointerCancel={() => {
                    leftBtnPointer.current = null;
                    btnSteerDirRef.current = rightBtnPointer.current !== null ? 1 : 0;
                    onSteerActiveChange(btnSteerDirRef.current !== 0);
                  }}
                  onLostPointerCapture={() => {
                    leftBtnPointer.current = null;
                    btnSteerDirRef.current = rightBtnPointer.current !== null ? 1 : 0;
                    onSteerActiveChange(btnSteerDirRef.current !== 0);
                  }}
                  className={`touch-none w-[48px] h-[54px] sm:w-[58px] sm:h-[64px] rounded-xl border flex items-center justify-center cursor-pointer ${
                    steerInput < -0.1
                      ? 'bg-sky-500/35 border-sky-400 text-white'
                      : 'bg-[#090d14] border-white/15 text-slate-200'
                  }`}
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    rightBtnPointer.current = e.pointerId;
                    btnSteerDirRef.current = 1;
                    onSteerActiveChange(true);
                    e.currentTarget.setPointerCapture(e.pointerId);
                  }}
                  onPointerUp={(e) => {
                    if (rightBtnPointer.current !== e.pointerId) return;
                    rightBtnPointer.current = null;
                    btnSteerDirRef.current = leftBtnPointer.current !== null ? -1 : 0;
                    onSteerActiveChange(btnSteerDirRef.current !== 0);
                  }}
                  onPointerCancel={() => {
                    rightBtnPointer.current = null;
                    btnSteerDirRef.current = leftBtnPointer.current !== null ? -1 : 0;
                    onSteerActiveChange(btnSteerDirRef.current !== 0);
                  }}
                  onLostPointerCapture={() => {
                    rightBtnPointer.current = null;
                    btnSteerDirRef.current = leftBtnPointer.current !== null ? -1 : 0;
                    onSteerActiveChange(btnSteerDirRef.current !== 0);
                  }}
                  className={`touch-none w-[48px] h-[54px] sm:w-[58px] sm:h-[64px] rounded-xl border flex items-center justify-center cursor-pointer ${
                    steerInput > 0.1
                      ? 'bg-sky-500/35 border-sky-400 text-white'
                      : 'bg-[#090d14] border-white/15 text-slate-200'
                  }`}
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </div>
              <button
                type="button"
                {...instantPointerButton(() => onSteerChange(0))}
                title="Tap to straighten wheel when parked"
                className="touch-none text-[9px] font-mono-tabular text-slate-400 hover:text-slate-200 leading-none cursor-pointer"
              >
                {roundedWheelDeg === 0
                  ? '900° · 0°'
                  : roundedWheelDeg < 0
                  ? `L ${Math.abs(roundedWheelDeg)}° · Center`
                  : `R ${roundedWheelDeg}° · Center`}
              </button>
            </div>
          );

        return (
          <div className="pointer-events-auto absolute inset-x-0 bottom-0 z-10 flex flex-col">
            {/* COLLAPSIBLE FULL MAIN-GAME COCKPIT DRAWER (True Compact Scale + 100% of Main Controls) */}
            {drawerOpen && (
              <div
                className={`mx-auto w-full max-w-[1160px] rounded-t-2xl bg-[#0a0f17]/97 border-t border-x border-white/15 shadow-[0_-14px_42px_rgba(0,0,0,0.9)] overflow-y-auto touch-pan-y ${
                  isPhoneLandscape ? 'p-2 max-h-[78vh]' : 'p-2.5 sm:p-3 max-h-[60vh]'
                }`}
              >
                {/* Telemetry & Diagnostic Header Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2.5 border-b border-white/10">
                  <div className="flex items-center gap-2 min-w-0">
                    <BrandEmblem variant={engineVariant} size={22} className="shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {spec.vehicleTitle}
                      </div>
                      <div className="text-[10px] font-mono-tabular text-slate-400 flex flex-wrap items-center gap-x-1.5">
                        <span>{spec.layoutBadge}</span>
                        <span>·</span>
                        <span className="text-slate-200">{Math.round(simState.rpm)} RPM</span>
                        {spec.hasTurbo && (
                          <>
                            <span>·</span>
                            <span className="text-sky-300">
                              {(simState.turboBoostPsi * 0.0689476).toFixed(2)}b
                            </span>
                          </>
                        )}
                        {spec.isVtec && (
                          <>
                            <span>·</span>
                            <span className={simState.vtecEngaged ? 'text-red-400 font-bold' : 'text-slate-400'}>
                              {simState.vtecEngaged ? 'VTEC' : 'LowCam'}
                            </span>
                          </>
                        )}
                        <span>·</span>
                        <span>
                          Out {ambientTempC}° · Cab {simState.cabinTempC.toFixed(0)}° · Cool{' '}
                          {Math.round(simState.coolantTempC)}°C
                        </span>
                        <span>·</span>
                        <span
                          className={
                            simState.batteryTooLow || simState.batteryVoltage < 10.9
                              ? 'text-red-400 font-bold'
                              : simState.batteryVoltage >= 13.5
                              ? 'text-emerald-400'
                              : 'text-amber-300'
                          }
                        >
                          {simState.batteryVoltage.toFixed(1)}V
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {(simState.batteryTooLow || simState.batteryVoltage < 11.4 || simState.jumpStartTimer > 0) && (
                      <button
                        type="button"
                        {...scrollSafePointerButton(onJumpStart)}
                        className="touch-pan-y min-h-[30px] px-2 rounded-lg bg-amber-500/25 border border-amber-400/60 text-amber-200 text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Zap className="w-3 h-3 text-amber-300" />
                        <span>Jump Start</span>
                      </button>
                    )}
                    {(simState.engineHealth === 'SEIZED' ||
                      simState.engineHealth === 'MONEY_SHIFTED') && (
                      <button
                        type="button"
                        {...scrollSafePointerButton(onRebuildEngine)}
                        className="touch-pan-y min-h-[30px] px-2 rounded-lg bg-red-500/25 border border-red-400/60 text-red-200 text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Wrench className="w-3 h-3" />
                        <span>Rebuild</span>
                      </button>
                    )}
                    <button
                      type="button"
                      {...scrollSafePointerButton(() => setDrawerOpen(false))}
                      className="touch-pan-y min-h-[30px] px-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/12 text-[11px] font-semibold text-slate-200 flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>Hide</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start">
                  {/* Column 1: Compact Key Ignition, Headlight Stalk, Turn Signals, Handbrake, Brake Hold & Body */}
                  <div className="lg:col-span-6 flex flex-col gap-2 font-mono-tabular">
                    <div className="rounded-xl bg-[#0d121b] border border-white/10 p-2 flex flex-col gap-2">
                      <div className="w-full max-w-[310px]">
                        <IgnitionKeyModule
                          state={simState}
                          compact
                          onInsertKey={onInsertKey}
                          onRemoveKey={onRemoveKey}
                          onSetIgnition={onSetIgnition}
                          onCrankStart={onCrankStart}
                          onCrankEnd={onCrankEnd}
                        />
                      </div>

                      {/* Full Headlight Stalk (OFF / AUTO / PARK / LOW) + Fog + High Beam */}
                      <div className="flex flex-wrap items-center gap-1">
                        <div className="flex-1 min-w-[168px] grid grid-cols-4 gap-0.5 rounded-lg bg-black/50 border border-white/10 p-0.5">
                          {(['OFF', 'AUTO', 'PARK', 'LOW'] as HeadlightMode[]).map((m) => (
                            <button
                              key={m}
                              type="button"
                              {...scrollSafePointerButton(() => onSetHeadlightMode(m))}
                              className={`touch-pan-y min-h-[28px] rounded text-[10px] font-semibold cursor-pointer ${
                                simState.headlightMode === m
                                  ? m === 'OFF'
                                    ? 'bg-slate-600/50 text-white border border-white/20'
                                    : 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/60'
                                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
                              }`}
                            >
                              {m}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          {...scrollSafePointerButton(onToggleFogLights)}
                          className={`touch-pan-y min-h-[30px] px-2 rounded-lg border text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                            simState.fogLights
                              ? 'bg-amber-500/25 border-amber-400/60 text-amber-100'
                              : 'bg-black/40 border-white/12 text-slate-300'
                          }`}
                        >
                          Fog
                        </button>
                        <button
                          type="button"
                          {...scrollSafePointerButton(onToggleHighBeam)}
                          className={`touch-pan-y min-h-[30px] px-2 rounded-lg border text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                            simState.highBeam
                              ? 'bg-sky-500/30 border-sky-400 text-sky-100'
                              : 'bg-black/40 border-white/12 text-slate-300'
                          }`}
                        >
                          High
                        </button>
                      </div>

                      {/* Turn Signals (Left / Hazard / Right) + Handbrake + Brake Hold */}
                      <div className="grid grid-cols-5 gap-1">
                        <button
                          type="button"
                          {...scrollSafePointerButton(() => onToggleTurn('LEFT'))}
                          className={`touch-pan-y min-h-[30px] rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-0.5 cursor-pointer ${
                            simState.turnSignal === 'LEFT'
                              ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                              : 'bg-black/40 border-white/12 text-slate-300'
                          }`}
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                          <span>L</span>
                        </button>
                        <button
                          type="button"
                          {...scrollSafePointerButton(onToggleHazard)}
                          className={`touch-pan-y min-h-[30px] rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-0.5 cursor-pointer ${
                            simState.hazardOn
                              ? 'bg-red-500/35 border-red-400 text-red-100'
                              : 'bg-black/40 border-white/12 text-slate-300'
                          }`}
                        >
                          <AlertTriangle className="w-3 h-3 text-red-400" />
                          <span>Haz</span>
                        </button>
                        <button
                          type="button"
                          {...scrollSafePointerButton(() => onToggleTurn('RIGHT'))}
                          className={`touch-pan-y min-h-[30px] rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-0.5 cursor-pointer ${
                            simState.turnSignal === 'RIGHT'
                              ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                              : 'bg-black/40 border-white/12 text-slate-300'
                          }`}
                        >
                          <span>R</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          {...scrollSafePointerButton(onToggleParkingBrake)}
                          className={`touch-pan-y min-h-[30px] rounded-lg border text-[10px] font-bold cursor-pointer whitespace-nowrap ${
                            simState.parkingBrake
                              ? 'bg-red-500/30 border-red-400 text-red-100'
                              : 'bg-black/40 border-white/12 text-slate-300'
                          }`}
                        >
                          {simState.parkingBrake ? 'P-Brk ON' : 'P-Brk'}
                        </button>
                        <button
                          type="button"
                          {...scrollSafePointerButton(onToggleBrakeHold)}
                          className={`touch-pan-y min-h-[30px] rounded-lg border text-[10px] font-bold cursor-pointer whitespace-nowrap ${
                            simState.brakeHold
                              ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                              : 'bg-black/40 border-white/12 text-slate-300'
                          }`}
                        >
                          {simState.brakeHold ? 'Hold ON' : 'Hold'}
                        </button>
                      </div>

                      {/* Body Hardware & Climate Shortcut Row */}
                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          {...scrollSafePointerButton(() => setHoodOpen((h) => !h))}
                          className={`touch-pan-y min-h-[30px] px-2 rounded-lg border text-[10px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                            hoodOpen
                              ? 'bg-amber-500/25 border-amber-400/60 text-amber-100'
                              : 'bg-black/40 border-white/12 text-slate-300'
                          }`}
                        >
                          <Wrench className="w-3 h-3" />
                          <span>{hoodOpen ? 'Close Hood' : 'Open Hood'}</span>
                        </button>
                        <button
                          type="button"
                          {...scrollSafePointerButton(onToggleDoor)}
                          className={`touch-pan-y min-h-[30px] px-2 rounded-lg border text-[10px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                            simState.doorOpen
                              ? 'bg-red-500/25 border-red-400/60 text-red-100'
                              : 'bg-black/40 border-white/12 text-slate-300'
                          }`}
                        >
                          <DoorOpen className="w-3 h-3" />
                          <span>{simState.doorOpen ? 'Door Open' : 'Door'}</span>
                        </button>
                        <button
                          type="button"
                          {...scrollSafePointerButton(onToggleSeatbelt)}
                          className={`touch-pan-y min-h-[30px] px-2 rounded-lg border text-[10px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                            simState.seatbeltFastened
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                              : 'bg-red-500/20 border-red-400/50 text-red-200'
                          }`}
                        >
                          <ShieldCheck className="w-3 h-3" />
                          <span>{simState.seatbeltFastened ? 'Belt On' : 'Belt Off'}</span>
                        </button>
                        <div className="flex items-center rounded-lg bg-black/40 border border-white/12 overflow-hidden">
                          <button
                            type="button"
                            {...scrollSafePointerButton(() => onStepWindow(-25))}
                            className="touch-pan-y min-h-[30px] px-1.5 text-[10px] text-slate-300 hover:bg-white/10 cursor-pointer"
                            title="Roll Window Up"
                          >
                            −
                          </button>
                          <span className="px-1.5 text-[10px] text-slate-300 whitespace-nowrap">
                            Win {windowCrack}%
                          </span>
                          <button
                            type="button"
                            {...scrollSafePointerButton(() => onStepWindow(25))}
                            className="touch-pan-y min-h-[30px] px-1.5 text-[10px] text-slate-300 hover:bg-white/10 cursor-pointer"
                            title="Roll Window Down"
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          {...scrollSafePointerButton(onOpenAc)}
                          className={`touch-pan-y min-h-[30px] px-2 rounded-lg border text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                            simState.acCompressorEngaged
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                              : 'bg-black/40 border-white/12 text-slate-200'
                          }`}
                        >
                          A/C {simState.acFanSpeed > 0 ? `${Math.round(simState.acSetTempC)}°` : 'Off'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Column 2: Surface, Drivetrain, Electronics, Trip Computer & Service */}
                  <div className="lg:col-span-6 flex flex-col gap-2 font-mono-tabular">
                    <div className="rounded-xl bg-[#0d121b] border border-white/10 p-2 flex flex-col gap-1.5">
                      <div className="text-[10.5px] font-semibold text-slate-400">
                        Terrain, Drivetrain & Electronics
                      </div>
                      <div className="flex flex-wrap gap-1 items-center">
                        {/* Road Surface */}
                        <div className="flex items-center rounded-lg bg-black/50 border border-white/10 p-0.5 gap-0.5">
                          {(['DRY', 'WET', 'SNOW'] as RoadSurface[]).map((surf) => (
                            <button
                              key={surf}
                              type="button"
                              {...scrollSafePointerButton(() => onRoadSurfaceChange(surf))}
                              className={`touch-pan-y min-h-[28px] px-2 rounded text-[10px] font-semibold cursor-pointer ${
                                roadSurface === surf
                                  ? surf === 'SNOW'
                                    ? 'bg-sky-500/30 border border-sky-400/60 text-sky-100'
                                    : surf === 'WET'
                                    ? 'bg-cyan-500/30 border border-cyan-400/60 text-cyan-100'
                                    : 'bg-white/20 border border-white/30 text-white'
                                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
                              }`}
                            >
                              {surf === 'DRY' ? 'Dry' : surf === 'WET' ? 'Wet' : 'Snow'}
                            </button>
                          ))}
                        </div>

                        {/* Shift Control Mode */}
                        {simState.transmissionType !== 'CVT' && (
                          <div className="flex items-center rounded-lg bg-black/50 border border-white/10 p-0.5 gap-0.5">
                            {(isManual
                              ? ([
                                  { id: 'H_GATE', label: 'H-Gate' },
                                  { id: 'CLUTCH', label: 'Clutch' },
                                  { id: 'PADDLES', label: '+/−' },
                                ] as { id: ManualControlMode; label: string }[])
                              : ([
                                  { id: 'H_GATE', label: 'Auto' },
                                  { id: 'PADDLES', label: '+/−' },
                                ] as { id: ManualControlMode; label: string }[])
                            ).map((mode) => {
                              const active =
                                mode.id === 'PADDLES'
                                  ? manualControlMode === 'PADDLES'
                                  : mode.id === 'CLUTCH'
                                  ? manualControlMode === 'CLUTCH'
                                  : manualControlMode !== 'PADDLES' &&
                                    manualControlMode !== 'CLUTCH';
                              return (
                                <button
                                  key={mode.id}
                                  type="button"
                                  {...scrollSafePointerButton(() => onUpdateSettings({ manualControlMode: mode.id }))}
                                  className={`touch-pan-y min-h-[28px] px-2 rounded text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                                    active
                                      ? 'bg-sky-500/30 border border-sky-400/60 text-sky-100'
                                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                                  }`}
                                >
                                  {mode.label}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {spec.hasTransferCase && (
                          <div className="flex items-center rounded-lg bg-black/50 border border-white/10 p-0.5 gap-0.5">
                            {(['2H', '4H', '4L'] as TransferCaseMode[]).map((mode) => (
                              <button
                                key={mode}
                                type="button"
                                {...scrollSafePointerButton(() => onSetTransferCaseMode(mode))}
                                className={`touch-pan-y min-h-[28px] px-2 rounded text-[10px] font-bold cursor-pointer ${
                                  simState.transferCaseMode === mode
                                    ? 'bg-amber-500/30 border border-amber-400/60 text-amber-100'
                                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                                }`}
                              >
                                {mode}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1 items-center">
                        {spec.hasDiffLock && (
                          <button
                            type="button"
                            {...scrollSafePointerButton(onToggleDiffLock)}
                            className={`touch-pan-y min-h-[30px] px-2 rounded-lg border text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                              simState.diffLocked
                                ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                                : 'bg-black/40 border-white/12 text-slate-300'
                            }`}
                          >
                            {spec.diffLockLabel || 'Diff Lock'}
                            {simState.diffLocked ? ' ON' : ''}
                          </button>
                        )}

                        <button
                          type="button"
                          {...scrollSafePointerButton(onToggleBrandMode)}
                          title={spec.brandFeatureDesc}
                          className={`touch-pan-y min-h-[30px] px-2 rounded-lg border text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                            simState.brandModeActive
                              ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                              : 'bg-black/40 border-white/12 text-slate-300'
                          }`}
                        >
                          {spec.brandFeatureName}
                          {simState.brandModeActive ? ' ON' : ''}
                        </button>

                        {spec.hasTcs && (
                          <button
                            type="button"
                            {...scrollSafePointerButton(onToggleTcs)}
                            className={`touch-pan-y min-h-[30px] px-2 rounded-lg border text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                              simState.tcsEnabled
                                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                                : 'bg-red-500/20 border-red-400/50 text-red-200'
                            }`}
                          >
                            {spec.tcsName || 'TCS'} {simState.tcsEnabled ? 'ON' : 'OFF'}
                          </button>
                        )}

                        {spec.hasEsp && (
                          <button
                            type="button"
                            {...scrollSafePointerButton(onToggleEsp)}
                            className={`touch-pan-y min-h-[30px] px-2 rounded-lg border text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                              simState.espEnabled
                                ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                                : 'bg-red-500/20 border-red-400/50 text-red-200'
                            }`}
                          >
                            {spec.espName || 'ESP'} {simState.espEnabled ? 'ON' : 'OFF'}
                          </button>
                        )}

                        <button
                          type="button"
                          {...scrollSafePointerButton(() =>
                            onUpdateSettings({ removeSpeedLimiter: !removeSpeedLimiter })
                          )}
                          className={`touch-pan-y min-h-[30px] px-2 rounded-lg border text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                            removeSpeedLimiter
                              ? 'bg-red-500/25 border-red-400/60 text-red-200'
                              : 'bg-black/40 border-white/12 text-slate-300'
                          }`}
                        >
                          {removeSpeedLimiter ? 'No Limiter' : `Lim ${spec.topSpeedKmh}`}
                        </button>

                        <button
                          type="button"
                          {...scrollSafePointerButton(onToggleZeroToHundred)}
                          className={`touch-pan-y min-h-[30px] px-2 rounded-lg border text-[10px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                            simState.zeroToHundredMode !== 'IDLE'
                              ? 'bg-sky-500/25 border-sky-400/60 text-sky-200'
                              : 'bg-black/40 border-white/12 text-slate-300'
                          }`}
                        >
                          <Timer className="w-3 h-3" />
                          <span>
                            {simState.zeroToHundredMode === 'RUNNING' ||
                            simState.zeroToHundredMode === 'FINISHED'
                              ? `${simState.zeroToHundredTime.toFixed(2)}s`
                              : simState.zeroToHundredMode === 'ARMED'
                              ? 'Ready'
                              : '0–100'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Odometer, Trip Computer & Service */}
                    <div className="rounded-xl bg-[#0d121b] border border-white/10 p-2 flex flex-wrap gap-1 items-center">
                      <button
                        type="button"
                        {...scrollSafePointerButton(onToggleOdoMode)}
                        className="touch-pan-y min-h-[30px] px-2 rounded-lg bg-black/40 border border-white/12 text-[10px] font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
                      >
                        {simState.odoMode === 'ODO'
                          ? `ODO ${Math.floor(simState.odometerKm).toLocaleString()}`
                          : simState.odoMode === 'TRIP A'
                          ? `Trip A ${simState.tripAKm.toFixed(1)}`
                          : `Trip B ${simState.tripBKm.toFixed(1)}`}
                      </button>
                      {simState.odoMode !== 'ODO' && (
                        <button
                          type="button"
                          {...scrollSafePointerButton(onResetTrip)}
                          className="touch-pan-y min-h-[30px] px-2 rounded-lg bg-amber-500/15 border border-amber-400/40 text-[10px] font-semibold text-amber-200 cursor-pointer whitespace-nowrap"
                        >
                          Reset Trip
                        </button>
                      )}
                      <button
                        type="button"
                        {...scrollSafePointerButton(onOpenTripComputer)}
                        className="touch-pan-y min-h-[30px] px-2 rounded-lg bg-black/40 border border-white/12 text-[10px] font-semibold text-sky-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Gauge className="w-3 h-3" />
                        <span>Trip Info</span>
                      </button>
                      <button
                        type="button"
                        {...scrollSafePointerButton(onResetFuelAvg)}
                        className="touch-pan-y min-h-[30px] px-2 rounded-lg bg-black/40 border border-white/12 text-[10px] font-semibold text-slate-300 cursor-pointer whitespace-nowrap"
                      >
                        Rst Avg
                      </button>
                      <button
                        type="button"
                        {...scrollSafePointerButton(onRefuel)}
                        className="touch-pan-y min-h-[30px] px-2 rounded-lg bg-black/40 border border-white/12 text-[10px] font-semibold text-emerald-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Fuel className="w-3 h-3" />
                        <span>Refuel</span>
                      </button>
                      <button
                        type="button"
                        {...scrollSafePointerButton(onColdSoak)}
                        className="touch-pan-y min-h-[30px] px-2 rounded-lg bg-black/40 border border-white/12 text-[10px] font-semibold text-cyan-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <ThermometerSnowflake className="w-3 h-3" />
                        <span>Cold Soak</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SLEEK BOTTOM COCKPIT DECK (Phone Landscape adapts into slim low-profile racing HUD) */}
            <div
              className={`relative bg-gradient-to-b from-[#1a202c] via-[#10141d] to-[#080b10] border-t-2 border-white/15 shadow-[0_-8px_28px_rgba(0,0,0,0.85)] ${
                isPhoneLandscape
                  ? 'rounded-t-[14px] px-1.5 pt-1 pb-1'
                  : 'rounded-t-[20px] sm:rounded-t-[30px] px-2 pt-1.5 pb-1.5 sm:px-4 sm:pt-2 sm:pb-2'
              }`}
            >
              {/* Centered Drawer Handle Bar sitting cleanly on top rim of bottom dock */}
              <div className={`flex justify-center ${isPhoneLandscape ? '-mt-3.5 mb-0.5' : '-mt-4 mb-1'}`}>
                <button
                  type="button"
                  {...instantPointerButton(() => setDrawerOpen((o) => !o))}
                  className={`touch-none px-3.5 rounded-t-xl border-t border-x text-[10px] font-mono-tabular font-bold flex items-center gap-1.5 cursor-pointer shadow-md whitespace-nowrap transition-colors ${
                    isPhoneLandscape ? 'min-h-[22px]' : 'min-h-[26px]'
                  } ${
                    drawerOpen
                      ? 'bg-[#0a0f17] border-sky-400/55 text-sky-200'
                      : 'bg-[#151b26] hover:bg-[#1b2331] border-white/20 text-slate-200'
                  }`}
                >
                  {drawerOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 text-sky-400" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5 text-sky-400" />
                  )}
                  <span>{drawerOpen ? 'Close Car Systems' : 'Key, Lights & Car Systems'}</span>
                </button>
              </div>

              <div
                className={
                  isPhoneLandscape
                    ? 'flex flex-nowrap items-end justify-between gap-1.5 w-full'
                    : 'flex flex-wrap sm:flex-nowrap items-end justify-between gap-x-2 gap-y-1.5 lg:gap-3 max-w-[1320px] mx-auto'
                }
              >
                {/* Real Cockpit Simulator Gauges (Single mounted instance) */}
                <div
                  className={
                    isPhoneLandscape
                      ? 'order-2 w-[210px] min-[740px]:w-[255px] min-w-0 shrink'
                      : 'order-1 w-full max-w-[420px] mx-auto sm:order-2 sm:w-auto sm:flex-1 sm:min-w-0 sm:max-w-[420px] md:max-w-[480px] lg:max-w-[530px]'
                  }
                >
                  <OptitronCluster
                    compact
                    state={simState}
                    engineVariant={engineVariant}
                    redlineRpm={redlineRpm}
                    speedUnit={speedUnit}
                    ambientTempC={ambientTempC}
                    onToggleOdoMode={onToggleOdoMode}
                    onResetTrip={onResetTrip}
                    onToggleSeatbelt={onToggleSeatbelt}
                    onToggleDoor={onToggleDoor}
                    onToggleTurn={onToggleTurn}
                    onResetFuelAvg={onResetFuelAvg}
                  />
                </div>

                {/* Left: Ribbed Metallic Pedals */}
                <div className={isPhoneLandscape ? 'order-1 shrink-0' : 'order-3 sm:order-1 shrink-0'}>
                  {pedalsBlock}
                </div>

                {/* Portrait quick bar sits cleanly between gauges and main Pedals | Shifter | Wheel row */}
                {!isPhoneLandscape && (
                  <div className="order-2 w-full sm:hidden">
                    {quickDockControlsBlock}
                  </div>
                )}

                {/* Right: Real Gated / H-Gate Shifter + Quick Controls + Authentic Steering Wheel */}
                <div
                  className={`order-3 flex items-end ${
                    isPhoneLandscape
                      ? 'gap-1.5 shrink-0'
                      : 'gap-1.5 sm:gap-2 shrink-0'
                  }`}
                >
                  {mainDockShifterBlock}
                  <div className={isPhoneLandscape ? 'flex items-end' : 'hidden sm:flex items-end'}>
                    {quickDockControlsBlock}
                  </div>
                  {steeringWheelBlock}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
      </div>
    </div>
  );
};
