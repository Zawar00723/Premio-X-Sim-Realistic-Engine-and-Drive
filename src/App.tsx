import { useCallback, useEffect, useRef, useState } from 'react';
import { Car, Gauge, RotateCcw, SlidersHorizontal, Timer, Volume2, VolumeX, Wrench, Zap } from 'lucide-react';
import { PremioAudioEngine } from './audio/PremioAudioEngine';
import { ClimateSidebar } from './components/ClimateSidebar';
import { Drive3DRenderCallback, Drive3DView } from './components/drive3d/Drive3DView';
import { DrivingControls } from './components/DrivingControls';
import { ExhaustSmokeWidget } from './components/ExhaustSmokeWidget';
import { FuelEconomyPod } from './components/FuelEconomyPod';
import { OptitronCluster } from './components/OptitronCluster';
import { GarageSheet } from './components/GarageSheet';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsSheet, SettingsTab } from './components/SettingsSheet';
import { TirePreviewWidget } from './components/TirePreviewWidget';
import { PopupToast, ToastPopupStack, ToastTone } from './components/ToastPopupStack';
import { TripComputerSheet } from './components/TripComputerSheet';
import { WindowPreviewWidget } from './components/WindowPreviewWidget';
import { usePhoneLandscape } from './hooks/usePhoneLandscape';
import { createInitialDrive3DState, stepDrive3DPhysics } from './engine/drive3dPhysics';
import {
  applyTrafficManiacRatio,
  createInitialTrafficVehicles,
  stepTrafficVehicles,
} from './engine/drive3dTraffic';
import { isInfiniteMap, resetInfiniteRoad } from './engine/drive3dInfiniteRoad';
import {
  AppMode,
  Drive3DCameraMode,
  Drive3DCameraSettings,
  Drive3DMapId,
  Drive3DPreferences,
  Drive3DState,
  Drive3DSteerStyle,
  Drive3DTimeOfDay,
  TrafficIntensity,
  TrafficVehicleState,
} from './types/drive3d';
import {
  getDefaultOdoSnapshot,
  getEngineSpec,
  loadVehicleOdometer,
  saveVehicleOdometer,
} from './engine/engineCatalog';
import {
  areGarageModsStock,
  isSemiTruckVariant,
  loadModsForVehicle,
  saveModsForVehicle,
} from './engine/garageMods';
import {
  createInitialSimulatorState,
  getEngineSpecs,
  getGlowPlugCycleInfo,
  getRequiredCrankTime,
  GLOW_READY_TEMP_C,
  LOW_BATTERY_START_CHARGE,
  performKickStarterStroke,
  ServiceWearDeltas,
  stepSimulatorPhysics,
} from './engine/premioPhysics';
import {
  AT12_GEAR_ORDER,
  AT6_GEAR_ORDER,
  BuzzerMode,
  CVT_GEAR_ORDER,
  DEFAULT_GARAGE_MODS,
  DEFAULT_MECHANICAL_CONDITION,
  DSG_GEAR_ORDER,
  GarageMods,
  GEAR_ORDER,
  GearSelector,
  HeadlightMode,
  HvacVentMode,
  IgnitionState,
  ManualControlMode,
  MechanicalConditionSettings,
  MT4_GEAR_ORDER,
  MT5_GEAR_ORDER,
  MT_GEAR_ORDER,
  OdoMode,
  RetarderStage,
  RoadSurface,
  SimulatorInputs,
  SimulatorSettings,
  SimulatorState,
  SpeedUnit,
  TransferCaseMode,
  TRUCK_CARGO_PRESETS,
  TruckCargoLoad,
  TruckDriveMode,
  TurnSignalMode,
} from './types/simulator';
import {
  clearCustomDefaultProfile,
  decodeSetupPayload,
  FACTORY_CAMERA_SETTINGS,
  getFactoryProfile,
  hasCustomDefaultProfile,
  loadCustomDefaultProfile,
  loadInitialProfile,
  PersistedAppProfile,
  saveActiveProfile,
  saveCustomDefaultProfile,
} from './utils/settingsStorage';
import { instantPointerButton } from './utils/pointerControls';

export default function App() {
  const [bootResult] = useState(() => loadInitialProfile());
  const [settings, setSettings] = useState<SimulatorSettings>(() => bootResult.profile.settings);
  const [drive3dPrefs, setDrive3dPrefs] = useState<Drive3DPreferences>(
    () => bootResult.profile.drive3d
  );
  const [hasCustomDefault, setHasCustomDefault] = useState<boolean>(() =>
    hasCustomDefaultProfile()
  );

  const [simState, setSimState] = useState<SimulatorState>(() => {
    const initSettings = bootResult.profile.settings;
    const base = createInitialSimulatorState(
      initSettings.ambientTempC,
      initSettings.engineVariant
    );
    const initSpec = getEngineSpec(initSettings.engineVariant);
    const initEffSpec = getEngineSpecs(
      initSettings.engineVariant,
      initSettings.transmissionOverride,
      initSettings.mods
    );
    const isManualInit =
      initEffSpec.transmissionType === '4MT' ||
      initEffSpec.transmissionType === '5MT' ||
      initEffSpec.transmissionType === '6MT' ||
      initEffSpec.transmissionType === '16MT';
    const savedOdo = loadVehicleOdometer(initSettings.engineVariant);
    return {
      ...base,
      ...savedOdo,
      transmissionType: initEffSpec.transmissionType,
      gearSelector: isManualInit ? 'N' : 'P',
      requiredCrankTime: getRequiredCrankTime(
        initSettings.ambientTempC,
        initSettings.engineVariant
      ),
      tcsEnabled: initSpec.hasTcs,
      espEnabled: initSpec.hasEsp,
      windowPosition: initSettings.windowCrack,
    };
  });
  const [drive3dState, setDrive3dState] = useState<Drive3DState>(() =>
    createInitialDrive3DState(
      bootResult.profile.settings.engineVariant,
      bootResult.profile.drive3d.mapId
    )
  );
  const [steerInputUi, setSteerInputUi] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTab>('ENGINE');
  const [garageOpen, setGarageOpen] = useState(false);
  const [tripSheetOpen, setTripSheetOpen] = useState(false);
  const [acSidebarOpen, setAcSidebarOpen] = useState(false);
  const [exhaustFlamePulse, setExhaustFlamePulse] = useState(0);
  const exhaustFlamePulseRef = useRef(0);
  const [toasts, setToasts] = useState<PopupToast[]>([]);
  const toastTimersRef = useRef<Record<string, number>>({});
  const lastEventPopupRef = useRef<string | null>(null);
  const prevPopupFlagsRef = useRef({
    brakeToShiftFlash: false,
    driverComfort: 'COMFORTABLE' as SimulatorState['driverComfort'],
    heaterStatus: 'OFF' as SimulatorState['heaterStatus'],
    overheatWarned: false,
    oilPressureWarned: false,
    transOverheatedWarned: false,
  });
  const pendingWearRef = useRef<Required<ServiceWearDeltas>>({
    oilCondition: 0,
    oilLevel: 0,
    coolantLevel: 0,
    coolingSystemHealth: 0,
    airFilterHealth: 0,
    ignitionHealth: 0,
    idleValveHealth: 0,
    fuelSystemHealth: 0,
    transFluidCondition: 0,
    transFluidLevel: 0,
    transClutchHealth: 0,
    transSynchroHealth: 0,
  });
  const lastWearFlushRef = useRef(0);

  const openSettingsTab = useCallback((tab: SettingsTab) => {
    setSettingsInitialTab(tab);
    setSettingsOpen(true);
  }, []);

  const appMode = drive3dPrefs.appMode;
  const drive3dCameraMode = drive3dPrefs.cameraMode;
  const drive3dTimeOfDay = drive3dPrefs.timeOfDay;
  const drive3dMapId = drive3dPrefs.mapId ?? 'CIRCUIT';
  const trafficEnabled = drive3dPrefs.trafficEnabled;
  const trafficIntensity: TrafficIntensity = drive3dPrefs.trafficIntensity ?? 'NORMAL';
  const trafficManiacs = drive3dPrefs.trafficManiacs ?? 25;

  const appShellRef = useRef<HTMLDivElement | null>(null);
  const appModeRef = useRef<AppMode>(appMode);
  const drive3dPrefsRef = useRef<Drive3DPreferences>(drive3dPrefs);
  const drive3dStateRef = useRef<Drive3DState>(drive3dState);
  const drive3dMapIdRef = useRef<Drive3DMapId>(drive3dMapId);
  drive3dMapIdRef.current = drive3dMapId;
  const trafficEnabledRef = useRef(trafficEnabled);
  trafficEnabledRef.current = trafficEnabled;
  const trafficIntensityRef = useRef<TrafficIntensity>(trafficIntensity);
  trafficIntensityRef.current = trafficIntensity;
  const trafficManiacsRef = useRef<number>(trafficManiacs);
  trafficManiacsRef.current = trafficManiacs;
  const trafficInitializedRef = useRef(false);
  const trafficVehiclesRef = useRef<TrafficVehicleState[]>([]);
  if (!trafficInitializedRef.current) {
    trafficInitializedRef.current = true;
    trafficVehiclesRef.current = createInitialTrafficVehicles(bootResult.profile.drive3d.mapId, {
      intensity: bootResult.profile.drive3d.trafficIntensity,
      maniacsPct: bootResult.profile.drive3d.trafficManiacs,
    });
  }
  const steerInputRef = useRef(0);
  const steerActiveRef = useRef(false);
  const drive3dRenderCbRef = useRef<Drive3DRenderCallback | null>(null);
  const lastWallShockAudioRef = useRef(0);
  const flashHeldRef = useRef(false);
  const hornHeldRef = useRef(false);
  const [flashActiveUi, setFlashActiveUi] = useState(false);
  const [hornActiveUi, setHornActiveUi] = useState(false);

  const stateRef = useRef<SimulatorState>(simState);
  const settingsRef = useRef<SimulatorSettings>(settings);
  const inputsRef = useRef<SimulatorInputs>({
    throttle: 0,
    brake: 0,
    clutch: 0,
    cranking: false,
  });
  const keyFlagsRef = useRef({
    gas: false,
    brake: false,
    clutch: false,
    steerLeft: false,
    steerRight: false,
  });
  const audioRef = useRef<PremioAudioEngine | null>(null);
  const lastHapticTimeRef = useRef(0);
  const lastRedlineHapticRef = useRef(0);
  const lastHighSpeedHapticRef = useRef(0);
  const lastBovHapticRef = useRef(0);
  const prevTurboFlutterRef = useRef(0);
  const signalCancelRef = useRef<{ signal: TurnSignalMode; armedSameDir: boolean }>({
    signal: 'OFF',
    armedSameDir: false,
  });

  const isPhoneLandscape = usePhoneLandscape();
  appModeRef.current = appMode;
  drive3dPrefsRef.current = drive3dPrefs;
  settingsRef.current = settings;

  const applyStateUpdate = useCallback(
    (updater: (prev: SimulatorState) => SimulatorState) => {
      const next = updater(stateRef.current);
      stateRef.current = next;
      setSimState(next);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    const t = toastTimersRef.current[id];
    if (t) {
      window.clearTimeout(t);
      delete toastTimersRef.current[id];
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (
      text: string,
      tone: ToastTone = 'info',
      options?: {
        durationMs?: number;
        actionLabel?: string;
        onAction?: () => void;
      }
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const duration = options?.durationMs ?? (tone === 'danger' ? 4200 : tone === 'warn' ? 3200 : 2200);
      setToasts([{ id, text, tone, actionLabel: options?.actionLabel, onAction: options?.onAction }]);
      toastTimersRef.current[id] = window.setTimeout(() => {
        delete toastTimersRef.current[id];
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, duration);
    },
    []
  );

  useEffect(() => {
    return () => {
      Object.values(toastTimersRef.current).forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // Auto-save every simulator & 3D Drive preference so initial setup persists across reloads
  useEffect(() => {
    saveActiveProfile({
      v: 1,
      settings,
      drive3d: drive3dPrefs,
    });
  }, [settings, drive3dPrefs]);

  // Show confirmation toast once when booted via a cross-phone ?setup= link
  const linkImportToastShownRef = useRef(false);
  useEffect(() => {
    if (bootResult.importedFromLink && !linkImportToastShownRef.current) {
      linkImportToastShownRef.current = true;
      pushToast('Setup profile applied & saved as default on this device', 'success', {
        durationMs: 3600,
      });
    }
  }, [bootResult.importedFromLink, pushToast]);

  // Auto-clear internal event flag after transient duration
  useEffect(() => {
    const msg = simState.lastEventMessage;
    if (!msg) return;
    if (
      /seized|valvetrain|out of fuel|battery dead|battery depleted|jump start|cycle off|wait for glow|too cold|0–100/i.test(
        msg
      )
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      applyStateUpdate((prev) =>
        prev.lastEventMessage === msg ? { ...prev, lastEventMessage: null } : prev
      );
    }, 3400);
    return () => window.clearTimeout(timer);
  }, [simState.lastEventMessage, applyStateUpdate]);

  const ensureAudio = useCallback(() => {
    if (!audioRef.current) {
      audioRef.current = new PremioAudioEngine();
    }
    audioRef.current.unlock();
  }, []);

  const triggerHaptic = useCallback((pattern: number | number[]) => {
    if (!settingsRef.current.hapticsEnabled) return;
    if (typeof window === 'undefined') return;

    const minPulse = (ms: number) => (ms > 0 ? Math.max(12, Math.round(ms)) : 0);
    const isArray = Array.isArray(pattern);
    const normalized = isArray
      ? pattern.map((ms, idx) => (idx % 2 === 0 ? minPulse(ms) : Math.max(0, Math.round(ms))))
      : minPulse(pattern);

    const w = window as unknown as {
      PremioHaptics?: {
        vibrate?: (ms: number) => void;
        vibratePattern?: (json: string) => void;
      };
      Capacitor?: {
        Plugins?: {
          Haptics?: {
            vibrate?: (opts: { duration: number }) => Promise<void> | void;
          };
        };
      };
    };

    // 1. Native Android VibratorManager / VibrationEffect bridge (bypasses WebView gesture limits)
    if (w.PremioHaptics) {
      try {
        if (Array.isArray(normalized) && w.PremioHaptics.vibratePattern) {
          w.PremioHaptics.vibratePattern(JSON.stringify(normalized));
          return;
        }
        if (!Array.isArray(normalized) && w.PremioHaptics.vibrate) {
          if (normalized > 0) w.PremioHaptics.vibrate(normalized);
          return;
        }
      } catch {
        // Fall through to Capacitor plugin / Web Vibration API
      }
    }

    // 2. Capacitor Haptics plugin (installed by GitHub Actions standalone APK workflow)
    const capHaptics = w.Capacitor?.Plugins?.Haptics;
    if (capHaptics?.vibrate) {
      try {
        if (Array.isArray(normalized)) {
          let offsetMs = 0;
          normalized.forEach((seg, idx) => {
            if (idx % 2 === 0 && seg > 0) {
              const delay = offsetMs;
              const dur = seg;
              if (delay === 0) {
                void capHaptics.vibrate?.({ duration: dur });
              } else {
                window.setTimeout(() => {
                  if (settingsRef.current.hapticsEnabled) {
                    void capHaptics.vibrate?.({ duration: dur });
                  }
                }, delay);
              }
            }
            offsetMs += seg;
          });
        } else if (normalized > 0) {
          void capHaptics.vibrate({ duration: normalized });
        }
        return;
      } catch {
        // Fall through to Web Vibration API
      }
    }

    // 3. Web Vibration API fallback (mobile browsers / PWAs)
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(normalized);
      } catch {
        // Ignore on unsupported browsers
      }
    }
  }, []);

  // Main 60Hz simulation & audio loop (paced cleanly to ~60 FPS even on 120Hz OLED displays)
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastSimUiCommit = lastTime;
    let last3dUiCommit = lastTime;
    let lastSteerUi = steerInputRef.current;

    const loop = (now: number) => {
      const elapsedMs = now - lastTime;
      if (elapsedMs < 13.0) {
        rafId = requestAnimationFrame(loop);
        return;
      }
      const dt = Math.min(0.05, elapsedMs / 1000);
      lastTime = now;

      // Smooth keyboard gas ramp & steering ramp if held
      if (keyFlagsRef.current.gas) {
        inputsRef.current.throttle = Math.min(1, inputsRef.current.throttle + dt * 2.6);
      }
      if (keyFlagsRef.current.brake) {
        inputsRef.current.brake = 1;
      }
      if (appModeRef.current === 'DRIVE_3D') {
        if (keyFlagsRef.current.steerLeft && !keyFlagsRef.current.steerRight) {
          steerInputRef.current = Math.max(-1, steerInputRef.current - dt * 1.75);
        } else if (keyFlagsRef.current.steerRight && !keyFlagsRef.current.steerLeft) {
          steerInputRef.current = Math.min(1, steerInputRef.current + dt * 1.75);
        } else if (
          !steerActiveRef.current &&
          !keyFlagsRef.current.steerLeft &&
          !keyFlagsRef.current.steerRight &&
          Math.abs(steerInputRef.current) > 0.0005
        ) {
          // Adaptive caster self-centering ONLY when car is rolling (stays put when stationary!)
          const absSpeedKmh = drive3dStateRef.current.worldSpeedKmh;
          if (absSpeedKmh >= 0.65) {
            const rollingSpeed = absSpeedKmh - 0.65;
            const surfaceGrip =
              settingsRef.current.roadSurface === 'SNOW'
                ? 0.42
                : settingsRef.current.roadSurface === 'WET'
                ? 0.74
                : 1.0;
            const revMult = stateRef.current.actualGear === -1 ? 0.55 : 1.0;
            const casterLambda = Math.min(
              11.5,
              0.23 * Math.pow(rollingSpeed, 0.78) * surfaceGrip * revMult
            );
            steerInputRef.current *= Math.exp(-casterLambda * dt);
            if (Math.abs(steerInputRef.current) < 0.003) {
              steerInputRef.current = 0;
            }
          }
        }
      }

      const {
        next,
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
      } = stepSimulatorPhysics(
        stateRef.current,
        inputsRef.current,
        settingsRef.current,
        dt
      );

      if (appModeRef.current === 'DRIVE_3D') {
        const activeMapId = drive3dMapIdRef.current;
        if (trafficEnabledRef.current) {
          stepTrafficVehicles(
            trafficVehiclesRef.current,
            drive3dStateRef.current.x,
            drive3dStateRef.current.z,
            dt,
            activeMapId,
            {
              flashActive: flashHeldRef.current,
              hornActive: hornHeldRef.current,
              playerYaw: drive3dStateRef.current.yaw,
              playerTrackIdx: drive3dStateRef.current.nearestTrackIdx,
              playerSpeedMs: drive3dStateRef.current.worldSpeedKmh / 3.6,
            }
          );
        }
        const res3d = stepDrive3DPhysics(
          drive3dStateRef.current,
          next,
          settingsRef.current,
          steerInputRef.current,
          dt,
          trafficEnabledRef.current ? trafficVehiclesRef.current : undefined,
          activeMapId
        );
        next.speedKmh = res3d.speedKmhOverride;
        next.drivenWheelSpeedKmh = res3d.drivenWheelSpeedOverride;
        next.wheelSlipRatio = res3d.wheelSlipOverride;
        next.absActive = res3d.absActive;
        next.tcsActive = res3d.tcsActive;
        next.espActive = res3d.espActive;
        next.brakeLockRatio = res3d.brakeLockRatio;
        next.tireSmokeAmount = res3d.tireSmokeAmount;

        // Roadside fuel station slow-fill safety interlock:
        // Must be stopped (< 2 km/h), engine OFF (IGN OFF), and lights OFF.
        let fuelingNow = false;
        if (res3d.drive3d.inFuelStationZone) {
          const stopped = res3d.drive3d.worldSpeedKmh < 2.0;
          const engineOff = !next.isRunning && next.ignition === 'OFF';
          const isIgnOnFuel = next.ignition === 'ON' || next.ignition === 'START';
          const lowLitFuel =
            next.headlightMode === 'LOW' || (next.headlightMode === 'AUTO' && isIgnOnFuel);
          const parkLitFuel = next.headlightMode === 'PARK' || lowLitFuel;
          const lightsOff =
            !parkLitFuel && !lowLitFuel && !(isIgnOnFuel && next.highBeam) && !next.fogLights;
          if (stopped && engineOff && lightsOff && next.fuelLevel < 0.9995) {
            next.fuelLevel = Math.min(1.0, next.fuelLevel + 0.045 * dt); // ~22s empty-to-full
            fuelingNow = true;
            if (next.fuelLevel >= 0.9995) {
              next.fuelLevel = 1.0;
              next.lastEventMessage = 'Fuel tank filled to 100%';
            }
          }
        }
        res3d.drive3d.fuelingActive = fuelingNow;

        const impactShock = Math.max(res3d.wallCrashShock, res3d.trafficCrashShock);
        if (impactShock > 0.22 && now - lastWallShockAudioRef.current > 280) {
          lastWallShockAudioRef.current = now;
          audioRef.current?.playShiftClunk(true, true);
          triggerHaptic(Math.round(25 + impactShock * 45));
        }

        drive3dStateRef.current = res3d.drive3d;
        const drive3dCalm =
          !fuelingNow &&
          res3d.drive3d.worldSpeedKmh < 0.02 &&
          Math.abs(res3d.drive3d.yawRate) < 0.005 &&
          Math.abs(res3d.drive3d.heaveM) < 0.0005 &&
          Math.abs(res3d.drive3d.pitchRad) < 0.0005 &&
          Math.abs(res3d.drive3d.rollRad) < 0.0005;
        if (!drive3dCalm || now - last3dUiCommit >= 80) {
          last3dUiCommit = now;
          setDrive3dState(res3d.drive3d);
        }
        if (Math.abs(res3d.drive3d.steerInput - lastSteerUi) > 0.0008) {
          lastSteerUi = res3d.drive3d.steerInput;
          setSteerInputUi(res3d.drive3d.steerInput);
        }

        // Mechanical steering-column self-canceling indicator cam:
        // Turning into the signal >= ~half a steering-wheel turn (~171°, 0.38 * 450°)
        // arms the cancel pawl; unwinding back toward straight ahead (<= ~36°, 0.08) clicks it off.
        // Turning or activating while steered in the opposite direction never cancels the signal.
        if (next.turnSignal === 'OFF') {
          signalCancelRef.current = { signal: 'OFF', armedSameDir: false };
        } else {
          const sigDir = next.turnSignal === 'RIGHT' ? 1 : -1;
          const signedSteer = res3d.drive3d.steerInput * sigDir;
          if (signalCancelRef.current.signal !== next.turnSignal) {
            signalCancelRef.current = {
              signal: next.turnSignal,
              armedSameDir: signedSteer >= 0.38,
            };
          } else if (signedSteer >= 0.38) {
            signalCancelRef.current.armedSameDir = true;
          }

          if (signalCancelRef.current.armedSameDir && signedSteer <= 0.08) {
            next.turnSignal = 'OFF';
            signalCancelRef.current = { signal: 'OFF', armedSameDir: false };
            audioRef.current?.playStalkClick();
            triggerHaptic(12);
          }
        }

        drive3dRenderCbRef.current?.(res3d.drive3d, next, dt);
      }

      if (acCompressorEvent) {
        audioRef.current?.playAcCompressorClutch(acCompressorEvent === 'ENGAGE', next.rpm);
        if (acCompressorEvent === 'ENGAGE') {
          triggerHaptic(16);
        }
      }

      if (misfirePopTriggered) {
        audioRef.current?.playMisfirePop();
        triggerHaptic(18);
      }

      if (exhaustPopTriggered) {
        audioRef.current?.playExhaustCracklePop(Boolean(exhaustPopFlame));
        if (exhaustPopFlame) {
          exhaustFlamePulseRef.current = 1.0;
          triggerHaptic(12);
        }
      }
      if (exhaustFlamePulseRef.current > 0) {
        exhaustFlamePulseRef.current = Math.max(0, exhaustFlamePulseRef.current - dt * 6.5);
        setExhaustFlamePulse(exhaustFlamePulseRef.current);
      }

      if (gearGrindOccurred) {
        audioRef.current?.playGearGrind();
        triggerHaptic([35, 20, 40]);
      }

      if (airBrakeEvent) {
        audioRef.current?.playAirBrakeRelease(airBrakeEvent);
        triggerHaptic(airBrakeEvent === 'PARK_APPLY' ? [30, 20, 30] : 14);
      }

      if (serviceWearDeltas) {
        const acc = pendingWearRef.current;
        acc.oilCondition += serviceWearDeltas.oilCondition ?? 0;
        acc.oilLevel += serviceWearDeltas.oilLevel ?? 0;
        acc.coolantLevel += serviceWearDeltas.coolantLevel ?? 0;
        acc.coolingSystemHealth += serviceWearDeltas.coolingSystemHealth ?? 0;
        acc.airFilterHealth += serviceWearDeltas.airFilterHealth ?? 0;
        acc.ignitionHealth += serviceWearDeltas.ignitionHealth ?? 0;
        acc.idleValveHealth += serviceWearDeltas.idleValveHealth ?? 0;
        acc.fuelSystemHealth += serviceWearDeltas.fuelSystemHealth ?? 0;
        acc.transFluidCondition += serviceWearDeltas.transFluidCondition ?? 0;
        acc.transFluidLevel += serviceWearDeltas.transFluidLevel ?? 0;
        acc.transClutchHealth += serviceWearDeltas.transClutchHealth ?? 0;
        acc.transSynchroHealth += serviceWearDeltas.transSynchroHealth ?? 0;
        const totalLoss =
          acc.oilCondition +
          acc.oilLevel +
          acc.coolantLevel +
          acc.coolingSystemHealth +
          acc.airFilterHealth +
          acc.ignitionHealth +
          acc.idleValveHealth +
          acc.fuelSystemHealth +
          acc.transFluidCondition +
          acc.transFluidLevel +
          acc.transClutchHealth +
          acc.transSynchroHealth;
        const flushMs = acc.coolantLevel > 0.008 ? 500 : 1400;
        if (
          totalLoss > 0.0004 &&
          (now - lastWearFlushRef.current >= flushMs || next.heatSeized)
        ) {
          lastWearFlushRef.current = now;
          const drain = { ...acc };
          pendingWearRef.current = {
            oilCondition: 0,
            oilLevel: 0,
            coolantLevel: 0,
            coolingSystemHealth: 0,
            airFilterHealth: 0,
            ignitionHealth: 0,
            idleValveHealth: 0,
            fuelSystemHealth: 0,
            transFluidCondition: 0,
            transFluidLevel: 0,
            transClutchHealth: 0,
            transSynchroHealth: 0,
          };
          const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
          const curSvc = settingsRef.current.service ?? DEFAULT_MECHANICAL_CONDITION;
          const nextSvc: MechanicalConditionSettings = {
            ...curSvc,
            oilCondition: clamp01(curSvc.oilCondition - drain.oilCondition),
            oilLevel: clamp01(curSvc.oilLevel - drain.oilLevel),
            coolantLevel: clamp01(curSvc.coolantLevel - drain.coolantLevel),
            coolingSystemHealth: clamp01(curSvc.coolingSystemHealth - drain.coolingSystemHealth),
            airFilterHealth: clamp01(curSvc.airFilterHealth - drain.airFilterHealth),
            ignitionHealth: clamp01(curSvc.ignitionHealth - drain.ignitionHealth),
            idleValveHealth: clamp01(curSvc.idleValveHealth - drain.idleValveHealth),
            fuelSystemHealth: clamp01(curSvc.fuelSystemHealth - drain.fuelSystemHealth),
            transFluidCondition: clamp01(curSvc.transFluidCondition - drain.transFluidCondition),
            transFluidLevel: clamp01(curSvc.transFluidLevel - drain.transFluidLevel),
            transClutchHealth: clamp01(curSvc.transClutchHealth - drain.transClutchHealth),
            transSynchroHealth: clamp01(curSvc.transSynchroHealth - drain.transSynchroHealth),
          };
          const nextSettings = { ...settingsRef.current, service: nextSvc };
          settingsRef.current = nextSettings;
          setSettings(nextSettings);
        }
      }

      if (shiftAlertBeep) {
        audioRef.current?.playHondaShiftBeep();
        triggerHaptic(14);
      }

      if (deadBatteryClick) {
        audioRef.current?.playDeadBatteryClick();
        triggerHaptic(18);
      }

      if (glowRelayEvent === 'START') {
        audioRef.current?.playGlowRelayClick(true);
        triggerHaptic(18);
      } else if (glowRelayEvent === 'READY') {
        audioRef.current?.playGlowRelayClick(false);
        audioRef.current?.playGlowReadyChime(settingsRef.current.engineVariant);
        triggerHaptic([12, 30, 12]);
      } else if (glowRelayEvent === 'NEED_REGLOW') {
        audioRef.current?.playGlowRelayClick(false);
        audioRef.current?.playToyotaChime(settingsRef.current.engineVariant);
        triggerHaptic([24, 40, 24]);
      }

      if (shiftOccurred) {
        if (shiftOccurred.moneyShift || shiftOccurred.from === 0 || shiftOccurred.to === -1) {
          audioRef.current?.playShiftClunk(
            shiftOccurred.from === 0 || shiftOccurred.to === -1,
            shiftOccurred.moneyShift
          );
        } else if (
          next.transmissionType === 'DSG6' &&
          shiftOccurred.from > 0 &&
          shiftOccurred.to > shiftOccurred.from
        ) {
          audioRef.current?.playDsgShiftPop(true);
        } else {
          audioRef.current?.playAutoShiftSoftThud(shiftOccurred.to > shiftOccurred.from);
        }
        if (shiftOccurred.moneyShift) {
          triggerHaptic([70, 30, 110]);
        } else {
          triggerHaptic(shiftOccurred.to > shiftOccurred.from ? 10 : 16);
        }
      }

      const loopSpecs = getEngineSpecs(
        settingsRef.current.engineVariant,
        settingsRef.current.transmissionOverride,
        settingsRef.current.mods
      );
      const loopSpecFull = getEngineSpec(settingsRef.current.engineVariant);

      // Periodic subtle cranking haptic on Android
      if (next.isCranking && now - lastHapticTimeRef.current > 240) {
        lastHapticTimeRef.current = now;
        triggerHaptic(14);
      }

      // Staccato redline / fuel-cut rev-limiter haptic pulse
      const redlineTriggerRpm =
        loopSpecFull.id === '13B-ROTARY' && next.brandModeActive
          ? 5460
          : loopSpecs.redlineRpm - 85;
      if (
        next.isRunning &&
        next.rpm >= redlineTriggerRpm &&
        now - lastRedlineHapticRef.current > 95
      ) {
        lastRedlineHapticRef.current = now;
        triggerHaptic(18);
      }

      // Turbo blow-off / compressor surge rising-edge haptic flutter
      const prevFlutter = prevTurboFlutterRef.current;
      if (
        loopSpecs.hasTurbo &&
        next.turboFlutterAmount >= 0.3 &&
        prevFlutter < 0.24 &&
        now - lastBovHapticRef.current > 340
      ) {
        lastBovHapticRef.current = now;
        triggerHaptic([20, 26, 15, 22, 12]);
      }
      prevTurboFlutterRef.current = next.turboFlutterAmount;

      // Active Brake Pedal haptic feedback (scales with brake force × speed & ABS pulsing)
      if (next.brake > 0.12 && next.speedKmh > 6) {
        const speedNorm = Math.min(1.5, next.speedKmh / 140);
        const interval = next.absActive
          ? 75
          : Math.max(85, 250 - next.brake * speedNorm * 110);
        if (now - lastHighSpeedHapticRef.current > interval) {
          lastHighSpeedHapticRef.current = now;
          const pulseMs = next.absActive
            ? 20
            : Math.min(18, Math.max(6, Math.round(6 + next.brake * speedNorm * 8)));
          triggerHaptic(pulseMs);
        }
      } else if (next.throttle > 0.18 && next.isRunning) {
        // Active Throttle Pedal haptic feedback (scales with acceleration load & speed)
        const accelLoad =
          next.throttle *
          (0.45 +
            Math.min(1, next.rpm / 6000) * 0.55 +
            Math.min(0.6, next.wheelSlipRatio * 1.4));
        const speedNorm = Math.min(1.3, next.speedKmh / 150);
        const intensity = accelLoad * (0.4 + speedNorm * 0.85);
        if (intensity > 0.28) {
          const interval = Math.max(95, 270 - intensity * 95);
          if (now - lastHighSpeedHapticRef.current > interval) {
            lastHighSpeedHapticRef.current = now;
            const pulseMs = Math.min(16, Math.max(5, Math.round(5 + intensity * 6)));
            triggerHaptic(pulseMs);
          }
        }
      }

      stateRef.current = next;
      const simCompletelyCalm =
        next.ignition === 'OFF' &&
        !next.isRunning &&
        !next.isCranking &&
        next.speedKmh < 0.05 &&
        next.rpm < 1 &&
        next.bulbCheckTimer <= 0 &&
        !next.seatbeltAlarmActive &&
        !next.buzzerOn &&
        !next.glowPlugActive &&
        next.engineSteamIntensity <= 0.02 &&
        next.windshieldFogLevel <= 0.01 &&
        exhaustFlamePulseRef.current <= 0;
      if (!simCompletelyCalm || now - lastSimUiCommit >= 80) {
        lastSimUiCommit = now;
        setSimState(next);
      }
      audioRef.current?.update(next, settingsRef.current);

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      audioRef.current?.dispose();
    };
  }, [triggerHaptic]);

  const handleInsertKey = useCallback(() => {
    ensureAudio();
    if (stateRef.current.keyInIgnition) return;
    audioRef.current?.playKeyInsert();
    triggerHaptic(16);
    applyStateUpdate((prev) => ({
      ...prev,
      keyInIgnition: true,
      lastEventMessage: 'Key inserted · drag right to start',
    }));
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleRemoveKey = useCallback(() => {
    ensureAudio();
    if (!stateRef.current.keyInIgnition) return;
    if (stateRef.current.ignition !== 'OFF') {
      triggerHaptic([14, 28, 14]);
      applyStateUpdate((prev) => ({
        ...prev,
        lastEventMessage: 'Turn key to OFF first',
      }));
      return;
    }
    audioRef.current?.playKeyRemove();
    triggerHaptic(14);
    applyStateUpdate((prev) => ({
      ...prev,
      keyInIgnition: false,
      lastEventMessage: 'Key in Box',
    }));
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleSetIgnition = useCallback(
    (mode: IgnitionState) => {
      ensureAudio();
      if (!stateRef.current.keyInIgnition) {
        applyStateUpdate((prev) => ({
          ...prev,
          lastEventMessage: 'Insert key first',
        }));
        return;
      }
      audioRef.current?.playKeyClick();
      triggerHaptic(16);

      applyStateUpdate((prev) => {
        const turningOn =
          (prev.ignition === 'OFF' || prev.ignition === 'ACC') && mode === 'ON';
        const variantSpec = getEngineSpec(settingsRef.current.engineVariant);
        const hasGlowPlugs = variantSpec.hasGlowPlugs;
        if (turningOn) {
          audioRef.current?.playFuelPumpPrime();
          audioRef.current?.playStarterChime(settingsRef.current.engineVariant);
        }

        let glowPatch: Partial<SimulatorState> = {};
        if (turningOn && hasGlowPlugs && !prev.isRunning) {
          const info = getGlowPlugCycleInfo(prev.glowPlugTempC);
          audioRef.current?.playGlowRelayClick(true);
          glowPatch = {
            glowPlugActive: true,
            glowPlugProgress: 0,
            glowPlugCycleSec: info.cycleSec,
            glowPlugWarnFlash: false,
            glowPlugCyclesNeeded: Math.max(
              prev.glowPlugCyclesDone + info.cyclesNeeded,
              prev.glowPlugCyclesDone + 1
            ),
            lastEventMessage:
              prev.glowPlugTempC < GLOW_READY_TEMP_C
                ? `Glow cycle ${prev.glowPlugCyclesDone + 1}/${Math.max(
                    prev.glowPlugCyclesDone + info.cyclesNeeded,
                    prev.glowPlugCyclesDone + 1
                  )} heating (${info.cycleSec.toFixed(0)}s)...`
                : `Pre-glow check (${info.cycleSec.toFixed(1)}s)...`,
          };
        } else if (mode === 'OFF' || mode === 'ACC') {
          glowPatch = {
            glowPlugActive: false,
            glowPlugProgress: 0,
            glowPlugWarnFlash: false,
          };
        }

        return {
          ...prev,
          ignition: mode,
          isRunning: mode === 'OFF' || mode === 'ACC' ? false : prev.isRunning,
          isCranking: false,
          rearDefrost: mode === 'OFF' || mode === 'ACC' ? false : prev.rearDefrost,
          bulbCheckTimer: turningOn ? 2.1 : prev.bulbCheckTimer,
          lastEventMessage: mode === 'OFF' ? null : prev.lastEventMessage,
          ...glowPatch,
        };
      });
    },
    [applyStateUpdate, ensureAudio, triggerHaptic]
  );

  const handleCrankStart = useCallback(() => {
    ensureAudio();
    const cur = stateRef.current;
    const spec = getEngineSpec(settingsRef.current.engineVariant);
    if (spec.hasKickStarter) {
      applyStateUpdate((prev) => ({
        ...prev,
        lastEventMessage: !prev.keyInIgnition
          ? 'Insert key and turn to ON first'
          : prev.ignition !== 'ON'
          ? 'Turn ignition key to ON, then pull Kick Starter ↓'
          : 'No electric starter — pull Kick Starter lever ↓',
      }));
      return;
    }
    if (!cur.keyInIgnition) {
      applyStateUpdate((prev) => ({
        ...prev,
        lastEventMessage: 'Insert key first',
      }));
      return;
    }
    inputsRef.current.cranking = true;
    const isManualCur =
      cur.transmissionType === '4MT' ||
      cur.transmissionType === '5MT' ||
      cur.transmissionType === '6MT' ||
      cur.transmissionType === '16MT';
    const clutchCrankOk =
      isManualCur &&
      settingsRef.current.manualControlMode === 'CLUTCH' &&
      (cur.clutch >= 0.55 || inputsRef.current.clutch >= 0.55);
    const batteryDead =
      cur.batteryCharge < LOW_BATTERY_START_CHARGE && cur.jumpStartTimer <= 0;
    const canEngageStarter =
      !cur.isRunning &&
      (cur.gearSelector === 'P' || cur.gearSelector === 'N' || clutchCrankOk) &&
      cur.engineHealth !== 'SEIZED' &&
      cur.fuelLevel > 0.005;
    if (canEngageStarter && batteryDead) {
      audioRef.current?.playDeadBatteryClick();
    } else if (canEngageStarter) {
      audioRef.current?.playStarterSolenoid();
    } else {
      audioRef.current?.playKeyClick();
    }
    triggerHaptic(28);

    applyStateUpdate((prev) => {
      const turningOnFromOff = prev.ignition === 'OFF' || prev.ignition === 'ACC';
      if (turningOnFromOff) {
        audioRef.current?.playStarterChime(settingsRef.current.engineVariant);
      }
      return {
        ...prev,
        ignition: 'START',
        bulbCheckTimer: turningOnFromOff ? 2.1 : prev.bulbCheckTimer,
      };
    });
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleCrankEnd = useCallback(() => {
    inputsRef.current.cranking = false;
    applyStateUpdate((prev) => ({
      ...prev,
      ignition: prev.ignition === 'START' ? 'ON' : prev.ignition,
      isCranking: false,
    }));
  }, [applyStateUpdate]);

  const handleSelectGear = useCallback(
    (gear: GearSelector) => {
      ensureAudio();
      const prev = stateRef.current;
      const spec = getEngineSpec(settingsRef.current.engineVariant);
      if (spec.vehicleKind === 'BIKE' && (gear === 'R' || gear === 'P')) {
        return;
      }
      if (gear === prev.gearSelector) {
        if (prev.manualLockGear !== null && (gear === 'D' || gear === 'S')) {
          audioRef.current?.playStalkClick();
          triggerHaptic(14);
          applyStateUpdate((s) => ({
            ...s,
            manualLockGear: null,
            lastEventMessage: 'Automatic shifting resumed',
          }));
        }
        return;
      }

      const brakeApplied = prev.brake > 0.1 || prev.brakeHold || inputsRef.current.brake > 0.1;
      // Toyota Shift Lock: cannot leave P without brake
      if (prev.gearSelector === 'P' && gear !== 'P' && !brakeApplied) {
        triggerHaptic([18, 40, 18]);
        applyStateUpdate((s) => ({
          ...s,
          brakeToShiftFlash: true,
          lastEventMessage: 'Hold Brake to shift from Park',
        }));
        return;
      }

      const isManualTrans =
        prev.transmissionType === '4MT' ||
        prev.transmissionType === '5MT' ||
        prev.transmissionType === '6MT' ||
        prev.transmissionType === '16MT';
      const isClutchMode =
        isManualTrans &&
        (settingsRef.current.manualControlMode === 'CLUTCH' || spec.vehicleKind === 'BIKE');
      if (
        isClutchMode &&
        spec.vehicleKind !== 'BIKE' &&
        prev.isRunning &&
        gear !== 'N' &&
        prev.clutch < 0.42 &&
        inputsRef.current.clutch < 0.42
      ) {
        audioRef.current?.playShiftClunk(true, true);
        triggerHaptic([24, 30, 24]);
        applyStateUpdate((s) => ({
          ...s,
          shiftInhibitFlash: true,
          shiftShock: -0.32,
          lastEventMessage: 'Press Clutch pedal to shift!',
        }));
        return;
      }

      const engagingDriveOrRev =
        (prev.gearSelector === 'P' || prev.gearSelector === 'N') &&
        (!isManualTrans || prev.speedKmh <= 6) &&
        (gear === 'D' ||
          gear === 'R' ||
          gear === '1' ||
          gear === '3' ||
          gear === '2' ||
          gear === '4' ||
          gear === '5' ||
          gear === '6' ||
          gear === 'L' ||
          gear === 'S' ||
          gear === 'B' ||
          gear === 'M');
      const parkWhileMoving = gear === 'P' && prev.speedKmh > 2;

      audioRef.current?.playShiftClunk(engagingDriveOrRev || parkWhileMoving, false);
      triggerHaptic(parkWhileMoving ? [45, 25, 45] : engagingDriveOrRev ? 36 : 14);

      applyStateUpdate((s) => ({
        ...s,
        gearSelector: gear,
        manualLockGear:
          prev.transmissionType === '16MT' && gear === 'D'
            ? Math.max(1, s.manualLockGear ?? 1)
            : gear === 'M'
            ? Math.max(1, s.actualGear || 1)
            : null,
        brakeToShiftFlash: false,
        shiftInhibitFlash: false,
        shiftShock: parkWhileMoving ? -0.9 : engagingDriveOrRev ? 0.55 : isManualTrans ? 0.06 : 0.25,
        lastEventMessage: parkWhileMoving ? 'Parking pawl engaged — stopping' : null,
      }));
    },
    [applyStateUpdate, ensureAudio, triggerHaptic]
  );

  const handlePaddleShift = useCallback(
    (dir: -1 | 1) => {
      ensureAudio();
      const prev = stateRef.current;
      const spec = getEngineSpec(settingsRef.current.engineVariant);
      const effSpec = getEngineSpecs(
        settingsRef.current.engineVariant,
        settingsRef.current.transmissionOverride
      );
      const isBike = spec.vehicleKind === 'BIKE';

      if (prev.transmissionType === '16MT') {
        if (prev.gearSelector === 'R' || prev.gearSelector === 'N' || prev.gearSelector === 'P') {
          if (dir === 1) {
            if (prev.gearSelector === 'R') {
              handleSelectGear('N');
            } else {
              if (
                settingsRef.current.manualControlMode === 'CLUTCH' &&
                prev.isRunning &&
                prev.clutch < 0.42 &&
                inputsRef.current.clutch < 0.42
              ) {
                audioRef.current?.playShiftClunk(true, true);
                applyStateUpdate((s) => ({
                  ...s,
                  shiftInhibitFlash: true,
                  lastEventMessage: 'Press Clutch pedal to select 1st!',
                }));
                return;
              }
              audioRef.current?.playShiftClunk(true, false);
              triggerHaptic(22);
              applyStateUpdate((s) => ({
                ...s,
                gearSelector: 'D',
                manualLockGear: 1,
                shiftInhibitFlash: false,
                lastEventMessage: 'Eaton 16MT · Gear 1',
              }));
            }
          } else if (prev.gearSelector === 'N' && prev.speedKmh < 8) {
            handleSelectGear('R');
          }
          return;
        }
        if (
          settingsRef.current.manualControlMode === 'CLUTCH' &&
          prev.isRunning &&
          prev.clutch < 0.42 &&
          inputsRef.current.clutch < 0.42
        ) {
          audioRef.current?.playShiftClunk(true, true);
          triggerHaptic([20, 24, 20]);
          applyStateUpdate((s) => ({
            ...s,
            shiftInhibitFlash: true,
            lastEventMessage: 'Press Clutch to split/shift gear!',
          }));
          return;
        }
        const curG = Math.max(1, Math.min(16, prev.manualLockGear ?? (prev.actualGear > 0 ? prev.actualGear : 1)));
        if (dir === -1 && curG === 1) {
          if (prev.speedKmh < 8) {
            handleSelectGear('N');
          }
          return;
        }
        const nextG = Math.max(1, Math.min(16, curG + dir));
        if (nextG === curG) return;
        audioRef.current?.playShiftClunk(false, false);
        triggerHaptic(18);
        applyStateUpdate((s) => ({
          ...s,
          gearSelector: 'D',
          manualLockGear: nextG,
          shiftInhibitFlash: false,
          shiftShock: dir === 1 ? 0.16 : -0.14,
          lastEventMessage: `Eaton 16MT · Gear ${nextG}/16`,
        }));
        return;
      }

      const isManualTrans =
        prev.transmissionType === '4MT' ||
        prev.transmissionType === '5MT' ||
        prev.transmissionType === '6MT';

      if (isManualTrans) {
        const order: GearSelector[] =
          prev.transmissionType === '4MT'
            ? ['N', '1', '2', '3', '4']
            : prev.transmissionType === '5MT'
            ? (isBike ? ['N', '1', '2', '3', '4', '5'] : ['R', 'N', '1', '2', '3', '4', '5'])
            : (isBike ? ['N', '1', '2', '3', '4', '5', '6'] : ['R', 'N', '1', '2', '3', '4', '5', '6']);
        const idx = order.indexOf(prev.gearSelector);
        if (idx < 0) {
          handleSelectGear('N');
          return;
        }
        if (dir === 1) {
          if (idx < order.length - 1) {
            handleSelectGear(order[idx + 1]);
          }
          return;
        }
        // dir === -1 downshift
        if (prev.gearSelector === '1') {
          if (prev.speedKmh < 8) {
            handleSelectGear('N');
          }
          return;
        }
        if (prev.gearSelector === 'N') {
          if (isBike) return;
          if (prev.speedKmh < 8) {
            handleSelectGear('R');
          } else {
            triggerHaptic([16, 28, 16]);
            applyStateUpdate((s) => ({
              ...s,
              lastEventMessage: 'Slow down to engage Reverse',
            }));
          }
          return;
        }
        if (idx > 0) {
          handleSelectGear(order[idx - 1]);
        }
        return;
      }

      if (prev.transmissionType === 'CVT') return;

      // Stepped Auto / DCT / Semi-AMT paddle shifting
      if (prev.gearSelector === 'P' || prev.gearSelector === 'N' || prev.gearSelector === 'R') {
        if (dir === 1) {
          handleSelectGear(prev.gearSelector === 'R' ? 'N' : 'D');
        } else if (prev.gearSelector === 'N' && prev.speedKmh < 8) {
          handleSelectGear('R');
        }
        return;
      }

      const maxFwd =
        prev.transmissionType === '4AT'
          ? 4
          : prev.transmissionType === '12AT'
          ? 12
          : prev.transmissionType === '16AT'
          ? 16
          : 6;
      const curLock =
        prev.manualLockGear ?? Math.max(1, Math.min(maxFwd, prev.actualGear || 1));
      const nextLock = Math.max(1, Math.min(maxFwd, curLock + dir));
      if (nextLock === curLock && prev.manualLockGear !== null) return;

      if (dir === -1 && !settingsRef.current.allowMoneyShift) {
        const wheelRpm = (prev.speedKmh * 1000) / (60 * effSpec.tireCircumferenceM);
        const targetRatio = effSpec.gearRatios[nextLock] || 0;
        const transferMult =
          effSpec.hasTransferCase && prev.transferCaseMode === '4L' ? 2.72 : 1;
        const predRpm = wheelRpm * targetRatio * effSpec.finalDrive * transferMult;
        if (predRpm > effSpec.fuelCutRpm + 150) {
          audioRef.current?.playShiftClunk(true, true);
          triggerHaptic([24, 30, 24]);
          applyStateUpdate((s) => ({
            ...s,
            shiftInhibitFlash: true,
            lastEventMessage: 'Synchro lockout · speed too high',
          }));
          return;
        }
      }

      if (prev.transmissionType === 'DSG6' && dir === 1) {
        audioRef.current?.playDsgShiftPop(true);
      } else {
        audioRef.current?.playAutoShiftSoftThud(dir === 1);
      }
      triggerHaptic(dir === 1 ? 12 : 16);

      const isSemiAmt = prev.transmissionType === '12AT' || prev.transmissionType === '16AT';
      applyStateUpdate((s) => ({
        ...s,
        gearSelector: isSemiAmt ? 'M' : prev.gearSelector === 'S' ? 'S' : 'D',
        manualLockGear: nextLock,
        shiftInhibitFlash: false,
        shiftShock: dir === 1 ? 0.2 : -0.22,
        lastEventMessage:
          prev.manualLockGear === null ? `Manual Hold · M${nextLock}` : null,
      }));
    },
    [applyStateUpdate, ensureAudio, handleSelectGear, triggerHaptic]
  );

  const handleThrottleChange = useCallback(
    (val: number) => {
      ensureAudio();
      inputsRef.current.throttle = val;
    },
    [ensureAudio]
  );

  const handleBrakeChange = useCallback(
    (val: number) => {
      ensureAudio();
      inputsRef.current.brake = val;
      if (val > 0.1) {
        applyStateUpdate((s) =>
          s.brakeToShiftFlash || s.brake !== val
            ? { ...s, brake: val, brakeToShiftFlash: false }
            : s
        );
      }
    },
    [applyStateUpdate, ensureAudio]
  );

  const handleClutchChange = useCallback(
    (val: number) => {
      ensureAudio();
      const clamped = Math.max(0, Math.min(1, val));
      inputsRef.current.clutch = clamped;
      // Only snap state up visually while pressing down; release follows hydraulic bite slew in physics
      if (clamped > stateRef.current.clutch) {
        applyStateUpdate((s) =>
          Math.abs(s.clutch - clamped) > 0.005 ? { ...s, clutch: clamped } : s
        );
      }
    },
    [applyStateUpdate, ensureAudio]
  );

  const handleToggleBrakeHold = useCallback(() => {
    ensureAudio();
    triggerHaptic(18);
    applyStateUpdate((prev) => ({
      ...prev,
      brakeHold: !prev.brakeHold,
      brakeToShiftFlash: false,
    }));
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleToggleParkingBrake = useCallback(() => {
    ensureAudio();
    audioRef.current?.playShiftClunk(false, false);
    triggerHaptic(22);
    applyStateUpdate((prev) => ({
      ...prev,
      parkingBrake: !prev.parkingBrake,
    }));
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleToggleTurn = useCallback(
    (dir: 'LEFT' | 'RIGHT') => {
      ensureAudio();
      audioRef.current?.playStalkClick();
      triggerHaptic(14);
      applyStateUpdate((prev) => {
        const nextSignal: TurnSignalMode = prev.turnSignal === dir ? 'OFF' : dir;
        if (nextSignal === 'OFF') {
          signalCancelRef.current = { signal: 'OFF', armedSameDir: false };
        } else {
          const sigDir = nextSignal === 'RIGHT' ? 1 : -1;
          signalCancelRef.current = {
            signal: nextSignal,
            armedSameDir: steerInputRef.current * sigDir >= 0.38,
          };
        }
        return {
          ...prev,
          turnSignal: nextSignal,
        };
      });
    },
    [applyStateUpdate, ensureAudio, triggerHaptic]
  );

  const handleToggleHazard = useCallback(() => {
    ensureAudio();
    audioRef.current?.playStalkClick();
    triggerHaptic(18);
    applyStateUpdate((prev) => ({
      ...prev,
      hazardOn: !prev.hazardOn,
    }));
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleToggleDoor = useCallback(() => {
    const spec = getEngineSpec(settingsRef.current.engineVariant);
    if (spec.vehicleKind === 'BIKE') return;
    ensureAudio();
    const opening = !stateRef.current.doorOpen;
    if (opening) {
      audioRef.current?.playStalkClick();
    } else {
      audioRef.current?.playAutoShiftSoftThud(false);
    }
    triggerHaptic(16);
    applyStateUpdate((prev) => ({
      ...prev,
      doorOpen: !prev.doorOpen,
    }));
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleSetHeadlightMode = useCallback(
    (mode: HeadlightMode) => {
      ensureAudio();
      audioRef.current?.playStalkClick();
      triggerHaptic(12);
      applyStateUpdate((prev) => ({
        ...prev,
        headlightMode: mode,
      }));
    },
    [applyStateUpdate, ensureAudio, triggerHaptic]
  );

  const handleToggleHighBeam = useCallback(() => {
    ensureAudio();
    audioRef.current?.playStalkClick();
    triggerHaptic(12);
    applyStateUpdate((prev) => ({
      ...prev,
      highBeam: !prev.highBeam,
    }));
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleToggleFogLights = useCallback(() => {
    ensureAudio();
    audioRef.current?.playStalkClick();
    triggerHaptic(12);
    applyStateUpdate((prev) => ({
      ...prev,
      fogLights: !prev.fogLights,
    }));
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleKickLeverPos = useCallback(
    (pos: number) => {
      applyStateUpdate((prev) =>
        Math.abs((prev.kickLeverPos || 0) - pos) > 0.015 ? { ...prev, kickLeverPos: pos } : prev
      );
    },
    [applyStateUpdate]
  );

  const handleKickStroke = useCallback(
    (strength: number) => {
      ensureAudio();
      const { next, caught } = performKickStarterStroke(
        stateRef.current,
        settingsRef.current,
        strength
      );
      audioRef.current?.playKickStarterStroke(caught);
      triggerHaptic(caught ? [30, 20, 40] : 22);
      applyStateUpdate(() => next);
    },
    [applyStateUpdate, ensureAudio, triggerHaptic]
  );

  const handleSetChoke = useCallback(
    (level: number) => {
      ensureAudio();
      audioRef.current?.playStalkClick();
      triggerHaptic(12);
      const clamped = Math.max(0, Math.min(1, level));
      applyStateUpdate((prev) => ({
        ...prev,
        chokeLevel: clamped,
        lastEventMessage:
          clamped >= 0.9 ? 'Carb Choke: FULL' : clamped >= 0.3 ? 'Carb Choke: HALF' : 'Carb Choke: OFF',
      }));
    },
    [applyStateUpdate, ensureAudio, triggerHaptic]
  );

  const handleSetTruckDriveMode = useCallback(
    (mode: TruckDriveMode) => {
      ensureAudio();
      audioRef.current?.playStalkClick();
      triggerHaptic(12);
      applyStateUpdate((prev) => ({
        ...prev,
        truckDriveMode: mode,
        lastEventMessage: `Fleet Mode: ${mode}`,
      }));
    },
    [applyStateUpdate, ensureAudio, triggerHaptic]
  );

  const handleSetRetarderStage = useCallback(
    (stage: RetarderStage) => {
      ensureAudio();
      audioRef.current?.playStalkClick();
      triggerHaptic(14);
      const spec = getEngineSpec(settingsRef.current.engineVariant);
      applyStateUpdate((prev) => ({
        ...prev,
        retarderStage: stage,
        lastEventMessage:
          stage === 0
            ? `${spec.hasJakeBrake ? 'Jake Brake' : 'Retarder'}: OFF`
            : `${spec.hasJakeBrake ? 'Jake Brake' : 'Retarder'} Stage ${stage}`,
      }));
    },
    [applyStateUpdate, ensureAudio, triggerHaptic]
  );

  const handleToggleZeroToHundred = useCallback(() => {
    ensureAudio();
    audioRef.current?.playKeyClick();
    triggerHaptic(16);
    applyStateUpdate((prev) => {
      if (prev.zeroToHundredMode === 'ARMED' || prev.zeroToHundredMode === 'RUNNING') {
        return {
          ...prev,
          zeroToHundredMode: 'IDLE',
          zeroToHundredReady: false,
          zeroToHundredTime: 0,
          lastEventMessage: '0–100 timer reset',
        };
      }
      const isStopped = prev.speedKmh < 0.6;
      return {
        ...prev,
        zeroToHundredMode: 'ARMED',
        zeroToHundredReady: isStopped,
        zeroToHundredTime: 0,
        lastEventMessage: isStopped
          ? '0–100 armed — launch forward to start!'
          : '0–100 armed — stop to begin run',
      };
    });
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<SimulatorSettings>) => {
      const prevSettings = settingsRef.current;
      const isEngineSwitch =
        patch.engineVariant !== undefined && patch.engineVariant !== prevSettings.engineVariant;

      let resolvedMods = patch.mods ?? prevSettings.mods ?? { ...DEFAULT_GARAGE_MODS };
      if (isEngineSwitch) {
        saveModsForVehicle(
          prevSettings.engineVariant,
          prevSettings.mods ?? DEFAULT_GARAGE_MODS
        );
        if (patch.mods === undefined) {
          resolvedMods = loadModsForVehicle(patch.engineVariant!) ?? {
            ...DEFAULT_GARAGE_MODS,
          };
        }
      } else if (patch.mods !== undefined) {
        saveModsForVehicle(patch.engineVariant ?? prevSettings.engineVariant, patch.mods);
      }

      const next: SimulatorSettings = { ...prevSettings, ...patch, mods: resolvedMods };
      settingsRef.current = next;
      setSettings(next);

      const nextSpec = getEngineSpec(next.engineVariant);
      const nextEffSpec = getEngineSpecs(
        next.engineVariant,
        next.transmissionOverride,
        next.mods
      );

      if (isEngineSwitch) {
        // Persist outgoing vehicle's odometer & trip meters before switching
        const curState = stateRef.current;
        saveVehicleOdometer(prevSettings.engineVariant, {
          odometerKm: curState.odometerKm,
          tripAKm: curState.tripAKm,
          tripBKm: curState.tripBKm,
          tripATimeSec: curState.tripATimeSec,
          tripBTimeSec: curState.tripBTimeSec,
          tripAFuelL: curState.tripAFuelL,
          tripBFuelL: curState.tripBFuelL,
          serviceDueKm: curState.serviceDueKm,
          odoMode: curState.odoMode,
        });

        inputsRef.current = { throttle: 0, brake: 0, clutch: 0, cranking: false };
        keyFlagsRef.current = {
          gas: false,
          brake: false,
          clutch: false,
          steerLeft: false,
          steerRight: false,
        };
        steerInputRef.current = 0;
        steerActiveRef.current = false;
        setSteerInputUi(0);
        const fresh3d = createInitialDrive3DState(next.engineVariant, drive3dMapIdRef.current);
        drive3dStateRef.current = fresh3d;
        setDrive3dState(fresh3d);
        trafficVehiclesRef.current = createInitialTrafficVehicles(drive3dMapIdRef.current, {
          intensity: trafficIntensityRef.current,
          maniacsPct: trafficManiacsRef.current,
        });
        lastEventPopupRef.current = null;
        prevPopupFlagsRef.current = {
          brakeToShiftFlash: false,
          driverComfort: 'COMFORTABLE',
          heaterStatus: 'OFF',
          overheatWarned: false,
          oilPressureWarned: false,
          transOverheatedWarned: false,
        };

        const fresh = createInitialSimulatorState(next.ambientTempC, next.engineVariant);
        const savedNextOdo = loadVehicleOdometer(next.engineVariant);
        const isManualTrans =
          nextEffSpec.transmissionType === '4MT' ||
          nextEffSpec.transmissionType === '5MT' ||
          nextEffSpec.transmissionType === '6MT' ||
          nextEffSpec.transmissionType === '16MT';
        const resetState: SimulatorState = {
          ...fresh,
          ...savedNextOdo,
          transmissionType: nextEffSpec.transmissionType,
          gearSelector: isManualTrans ? 'N' : 'P',
          requiredCrankTime: getRequiredCrankTime(next.ambientTempC, next.engineVariant),
          tcsEnabled: nextSpec.hasTcs,
          espEnabled: nextSpec.hasEsp,
          windowPosition: nextSpec.vehicleKind === 'BIKE' ? 1.0 : next.windowCrack,
          lastEventMessage: `${nextSpec.vehicleTitle} (${nextSpec.id}) · Engine reset`,
        };

        applyStateUpdate(() => resetState);
        audioRef.current?.update(resetState, next);
        return;
      }

      if (patch.truckCargoLoad !== undefined) {
        const cargo = TRUCK_CARGO_PRESETS[patch.truckCargoLoad];
        applyStateUpdate((s) => ({
          ...s,
          lastEventMessage: `Trailer Cargo: ${cargo.label}`,
        }));
      }

      if (patch.transmissionOverride !== undefined) {
        inputsRef.current.clutch = 0;
        const isMan =
          nextEffSpec.transmissionType === '4MT' ||
          nextEffSpec.transmissionType === '5MT' ||
          nextEffSpec.transmissionType === '6MT' ||
          nextEffSpec.transmissionType === '16MT';
        const isSixAuto =
          nextEffSpec.transmissionType === '6AT' ||
          nextEffSpec.transmissionType === 'DSG6' ||
          nextEffSpec.transmissionType === '12AT' ||
          nextEffSpec.transmissionType === '16AT';
        const isCvtNext = nextEffSpec.transmissionType === 'CVT';
        applyStateUpdate((s) => {
          let nextGear = s.gearSelector;
          if (isMan) {
            if (
              s.gearSelector === '6' &&
              nextEffSpec.transmissionType === '5MT'
            ) {
              nextGear = '5';
            } else if (
              s.gearSelector === '1' ||
              s.gearSelector === '2' ||
              s.gearSelector === '3' ||
              s.gearSelector === '4' ||
              s.gearSelector === '5' ||
              s.gearSelector === '6' ||
              s.gearSelector === 'R' ||
              s.gearSelector === 'N'
            ) {
              nextGear = s.gearSelector;
            } else {
              nextGear = s.speedKmh < 2 ? 'N' : '3';
            }
          } else if (isSixAuto) {
            nextGear =
              s.gearSelector === 'P' ||
              s.gearSelector === 'R' ||
              s.gearSelector === 'N' ||
              s.gearSelector === 'D' ||
              s.gearSelector === 'S' ||
              s.gearSelector === 'M'
                ? s.gearSelector
                : s.speedKmh < 2
                ? 'P'
                : 'D';
          } else if (isCvtNext) {
            nextGear =
              s.gearSelector === 'P' ||
              s.gearSelector === 'R' ||
              s.gearSelector === 'N' ||
              s.gearSelector === 'D' ||
              s.gearSelector === 'S' ||
              s.gearSelector === 'B'
                ? s.gearSelector
                : s.speedKmh < 2
                ? 'P'
                : 'D';
          } else {
            nextGear =
              s.gearSelector === 'P' ||
              s.gearSelector === 'R' ||
              s.gearSelector === 'N' ||
              s.gearSelector === 'D' ||
              s.gearSelector === '3' ||
              s.gearSelector === '2' ||
              s.gearSelector === 'L'
                ? s.gearSelector
                : s.speedKmh < 2
                ? 'P'
                : 'D';
          }
          return {
            ...s,
            transmissionType: nextEffSpec.transmissionType,
            gearSelector: nextGear,
            manualLockGear: null,
            clutch: 0,
            lastEventMessage: `Gearbox: ${nextEffSpec.transmissionLabel}`,
          };
        });
      } else if (patch.manualControlMode !== undefined) {
        inputsRef.current.clutch = 0;
        const isMan =
          nextEffSpec.transmissionType === '4MT' ||
          nextEffSpec.transmissionType === '5MT' ||
          nextEffSpec.transmissionType === '6MT' ||
          nextEffSpec.transmissionType === '16MT';
        const modeLabel =
          patch.manualControlMode === 'CLUTCH'
            ? 'H-Gate + Clutch Pedal'
            : patch.manualControlMode === 'PADDLES'
            ? '+ / − Paddle Shifters'
            : isMan
            ? 'H-Gate (Simple)'
            : 'Auto Shifter';
        applyStateUpdate((s) => ({
          ...s,
          clutch: 0,
          manualLockGear: null,
          lastEventMessage: `Shift Control: ${modeLabel}`,
        }));
      }

      const shouldColdSync =
        patch.ambientTempC !== undefined &&
        !stateRef.current.isRunning &&
        !stateRef.current.isCranking;

      if (shouldColdSync) {
        const tempTarget = patch.ambientTempC ?? next.ambientTempC;
        const info = getGlowPlugCycleInfo(tempTarget);
        const alreadyOn =
          nextSpec.hasGlowPlugs &&
          stateRef.current.keyInIgnition &&
          stateRef.current.ignition === 'ON';

        applyStateUpdate((s) => ({
          ...s,
          coolantTempC: tempTarget,
          oilTempC: tempTarget,
          cabinTempC: tempTarget,
          windshieldFogLevel: tempTarget <= 8 ? 0.45 : 0,
          glowPlugTempC: tempTarget,
          glowPlugCyclesDone: 0,
          glowPlugCyclesNeeded: info.cyclesNeeded,
          glowPlugCycleSec: info.cycleSec,
          glowPlugActive: alreadyOn,
          glowPlugProgress: 0,
          glowPlugReadyToCrank: tempTarget >= GLOW_READY_TEMP_C,
          glowPlugWarnFlash: false,
        }));
      } else if (patch.ambientTempC !== undefined) {
        const nextTemp = patch.ambientTempC;
        applyStateUpdate((s) => ({
          ...s,
          cabinTempC: s.cabinTempC + (nextTemp - s.cabinTempC) * 0.65,
        }));
      }
    },
    [applyStateUpdate]
  );

  const handleResetFuelAvg = useCallback(() => {
    ensureAudio();
    audioRef.current?.playStalkClick();
    triggerHaptic(10);
    applyStateUpdate((s) => ({
      ...s,
      fuelAvgDistKm: 0,
      fuelAvgLitres: 0.003,
      fuelAvgKmL: 0,
      lastEventMessage: 'Fuel average reset',
    }));
    pushToast('Fuel average meter reset', 'info');
  }, [applyStateUpdate, ensureAudio, pushToast, triggerHaptic]);

  const handleToggleTcs = useCallback(() => {
    ensureAudio();
    const spec = getEngineSpec(settingsRef.current.engineVariant);
    if (!spec.hasTcs) return;
    audioRef.current?.playStalkClick();
    triggerHaptic(14);
    applyStateUpdate((prev) => ({
      ...prev,
      tcsEnabled: !prev.tcsEnabled,
      tcsActive: !prev.tcsEnabled ? prev.tcsActive : false,
      lastEventMessage: `${spec.tcsName || 'TCS'} ${!prev.tcsEnabled ? 'On' : 'Off'}`,
    }));
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleToggleEsp = useCallback(() => {
    ensureAudio();
    const spec = getEngineSpec(settingsRef.current.engineVariant);
    if (!spec.hasEsp) return;
    audioRef.current?.playStalkClick();
    triggerHaptic(14);
    applyStateUpdate((prev) => ({
      ...prev,
      espEnabled: !prev.espEnabled,
      espActive: !prev.espEnabled ? prev.espActive : false,
      lastEventMessage: `${spec.espName || 'ESP'} ${!prev.espEnabled ? 'On' : 'Off'}`,
    }));
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleToggleBrandMode = useCallback(() => {
    ensureAudio();
    const spec = getEngineSpec(settingsRef.current.engineVariant);
    audioRef.current?.playKeyClick();
    triggerHaptic(16);
    applyStateUpdate((prev) => {
      const nextOn = !prev.brandModeActive;
      return {
        ...prev,
        brandModeActive: nextOn,
        lastEventMessage: `${spec.brandFeatureName} ${nextOn ? 'On' : 'Off'}`,
      };
    });
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleSetTransferCaseMode = useCallback(
    (mode: TransferCaseMode) => {
      ensureAudio();
      const spec = getEngineSpec(settingsRef.current.engineVariant);
      if (!spec.hasTransferCase) return;
      const prev = stateRef.current;
      if (prev.transferCaseMode === mode) return;
      if ((mode === '4L' || prev.transferCaseMode === '4L') && prev.speedKmh > 6) {
        triggerHaptic([16, 36, 16]);
        applyStateUpdate((s) => ({
          ...s,
          lastEventMessage: 'Slow < 5 km/h for 4L',
        }));
        return;
      }
      if (prev.speedKmh > 95) {
        triggerHaptic([16, 36, 16]);
        applyStateUpdate((s) => ({
          ...s,
          lastEventMessage: 'Slow < 95 km/h for 4x4 shift',
        }));
        return;
      }
      audioRef.current?.playShiftClunk(false, false);
      triggerHaptic(mode === '4L' ? [26, 20, 26] : 20);
      applyStateUpdate((s) => ({
        ...s,
        transferCaseMode: mode,
        shiftShock: mode === '4L' ? 0.45 : 0.22,
        lastEventMessage:
          mode === '4L'
            ? '4L Low Range (2.72:1)'
            : mode === '4H'
            ? '4H High (4WD)'
            : '2H RWD',
      }));
    },
    [applyStateUpdate, ensureAudio, triggerHaptic]
  );

  const handleToggleDiffLock = useCallback(() => {
    ensureAudio();
    const spec = getEngineSpec(settingsRef.current.engineVariant);
    if (!spec.hasDiffLock) return;
    audioRef.current?.playGlowRelayClick(!stateRef.current.diffLocked);
    triggerHaptic(18);
    applyStateUpdate((prev) => {
      const nextLocked = !prev.diffLocked;
      const label = spec.diffLockLabel || 'DIFF LOCK';
      return {
        ...prev,
        diffLocked: nextLocked,
        lastEventMessage: `${label} ${nextLocked ? 'Locked' : 'Unlocked'}`,
      };
    });
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleRoadSurfaceChange = useCallback(
    (surface: RoadSurface) => {
      ensureAudio();
      audioRef.current?.playStalkClick();
      triggerHaptic(12);
      handleUpdateSettings({ roadSurface: surface });
      applyStateUpdate((prev) => ({
        ...prev,
        lastEventMessage:
          surface === 'DRY'
            ? 'Surface: Dry Asphalt'
            : surface === 'WET'
            ? 'Surface: Wet Rain'
            : 'Surface: Packed Snow',
      }));
    },
    [applyStateUpdate, ensureAudio, handleUpdateSettings, triggerHaptic]
  );

  const handlePreviewBuzzer = useCallback(
    (mode: Exclude<BuzzerMode, 'NONE'>) => {
      ensureAudio();
      const s = settingsRef.current;
      audioRef.current?.playBuzzerPreview(
        mode,
        s.buzzers,
        s.muted ? 0 : s.volume,
        s.engineVariant
      );
    },
    [ensureAudio]
  );

  const handleColdSoak = useCallback(() => {
    const tempTarget = settingsRef.current.ambientTempC;
    const info = getGlowPlugCycleInfo(tempTarget);
    const hasGlowPlugs = getEngineSpec(settingsRef.current.engineVariant).hasGlowPlugs;
    const alreadyOn =
      hasGlowPlugs &&
      stateRef.current.keyInIgnition &&
      stateRef.current.ignition === 'ON' &&
      !stateRef.current.isRunning;
    if (alreadyOn) {
      audioRef.current?.playGlowRelayClick(true);
    }
    applyStateUpdate((prev) => ({
      ...prev,
      coolantTempC: tempTarget,
      oilTempC: tempTarget,
      cabinTempC: tempTarget,
      windshieldFogLevel: tempTarget <= 8 ? 0.45 : 0,
      glowPlugTempC: tempTarget,
      glowPlugCyclesDone: 0,
      glowPlugCyclesNeeded: info.cyclesNeeded,
      glowPlugCycleSec: info.cycleSec,
      glowPlugActive: alreadyOn,
      glowPlugProgress: 0,
      glowPlugReadyToCrank: tempTarget >= GLOW_READY_TEMP_C,
      glowPlugWarnFlash: false,
      lastEventMessage: alreadyOn
        ? `Engine cooled to ${tempTarget}°C — glow cycle 1/${info.cyclesNeeded} heating (${info.cycleSec.toFixed(0)}s)...`
        : `Engine & cabin soaked to ${tempTarget}°C`,
    }));
  }, [applyStateUpdate]);

  // HVAC & Climate Control Handlers
  const handleToggleAc = useCallback(() => {
    ensureAudio();
    const spec = getEngineSpec(settingsRef.current.engineVariant);
    triggerHaptic(12);
    applyStateUpdate((prev) => {
      const nextAc = !prev.acEnabled;
      const nextFan = nextAc && prev.acFanSpeed === 0 ? 2 : prev.acFanSpeed;
      return {
        ...prev,
        acEnabled: nextAc,
        acAutoMode: false,
        acFanSpeed: nextFan,
        lastEventMessage: spec.climate.hasEcoButton
          ? nextAc
            ? 'Climatronic A/C ON'
            : 'Climatronic ECON (A/C Off)'
          : `A/C ${nextAc ? 'ON' : 'OFF'}`,
      };
    });
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleToggleAcAuto = useCallback(() => {
    ensureAudio();
    const spec = getEngineSpec(settingsRef.current.engineVariant);
    if (!spec.climate.hasAuto) return;
    audioRef.current?.playHvacButtonClick(false);
    triggerHaptic(12);
    applyStateUpdate((prev) => {
      const nextAuto = !prev.acAutoMode;
      return {
        ...prev,
        acAutoMode: nextAuto,
        acFanSpeed: nextAuto && prev.acFanSpeed === 0 ? 3 : prev.acFanSpeed,
        lastEventMessage: nextAuto
          ? `Climate AUTO (${
              prev.acSetTempC <= 16.2
                ? 'COLD'
                : prev.acSetTempC >= 31.8
                ? 'HOT'
                : `${prev.acSetTempC.toFixed(1)}°C`
            })`
          : 'Climate Manual',
      };
    });
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleStepAcTemp = useCallback(
    (deltaC: number) => {
      ensureAudio();
      const spec = getEngineSpec(settingsRef.current.engineVariant);
      audioRef.current?.playHvacButtonClick(false);
      triggerHaptic(10);
      applyStateUpdate((prev) => {
        const nextTemp = Math.max(16, Math.min(32, Math.round((prev.acSetTempC + deltaC) * 2) / 2));
        let heatHint = prev.lastEventMessage;
        if (nextTemp >= 31.8) {
          heatHint =
            prev.coolantTempC < 40
              ? 'Temp HOT · Heater cold until 40°C'
              : 'Heater ON (HOT)';
        } else if (nextTemp <= 16.2) {
          heatHint = prev.acEnabled
            ? 'Temp COLD · Max A/C Cooling'
            : 'Temp COLD · Needs A/C ON (Min 26°C)';
        } else if (!prev.acEnabled && nextTemp < 26 && nextTemp <= prev.cabinTempC) {
          heatHint = 'A/C OFF · Cannot cool below 26°C';
        } else if (nextTemp > prev.cabinTempC + 0.3) {
          heatHint =
            prev.coolantTempC < 40
              ? `Set ${nextTemp.toFixed(1)}°C · Engine cold (<40°C)`
              : `Heating to ${nextTemp.toFixed(1)}°C`;
        }
        return {
          ...prev,
          acSetTempC: nextTemp,
          acDualZoneRightC: spec.climate.isDualZone ? nextTemp : prev.acDualZoneRightC,
          acShowOutsideTemp: false,
          acFanSpeed: prev.acFanSpeed === 0 ? 2 : prev.acFanSpeed,
          lastEventMessage: heatHint,
        };
      });
    },
    [applyStateUpdate, ensureAudio, triggerHaptic]
  );

  const handleSetAcTempExact = useCallback(
    (tempC: number) => {
      ensureAudio();
      const spec = getEngineSpec(settingsRef.current.engineVariant);
      audioRef.current?.playHvacButtonClick(true);
      applyStateUpdate((prev) => {
        const clamped = Math.max(16, Math.min(32, tempC));
        let msg = prev.lastEventMessage;
        if (clamped >= 31.8) {
          msg =
            prev.coolantTempC < 40
              ? 'Temp HOT · Heater cold until 40°C'
              : 'Heater ON (HOT)';
        } else if (clamped <= 16.2) {
          msg = prev.acEnabled
            ? 'Temp COLD · Max A/C Cooling'
            : 'Temp COLD · Needs A/C ON (Min 26°C)';
        } else if (!prev.acEnabled && clamped < 26 && clamped <= prev.cabinTempC) {
          msg = 'A/C OFF · Cannot cool below 26°C';
        } else if (clamped > prev.cabinTempC + 0.3) {
          msg =
            prev.coolantTempC < 40
              ? `Set ${clamped.toFixed(1)}°C · Engine cold (<40°C)`
              : `Heating to ${clamped.toFixed(1)}°C`;
        }
        return {
          ...prev,
          acSetTempC: clamped,
          acDualZoneRightC: spec.climate.isDualZone ? clamped : prev.acDualZoneRightC,
          acAutoMode: false,
          acShowOutsideTemp: false,
          lastEventMessage: msg,
        };
      });
    },
    [applyStateUpdate, ensureAudio]
  );

  const lastWindowSoundAtRef = useRef(0);
  const handleSetWindowTarget = useCallback(
    (nextVal: number) => {
      ensureAudio();
      const clamped = Math.round(Math.max(0, Math.min(1, nextVal)) * 100) / 100;
      const prevVal = settingsRef.current.windowCrack;
      if (Math.abs(clamped - prevVal) < 0.01) return;
      const now = performance.now();
      if (now - lastWindowSoundAtRef.current > 240) {
        audioRef.current?.playWindowSwitch(clamped > prevVal);
        lastWindowSoundAtRef.current = now;
      }
      handleUpdateSettings({ windowCrack: clamped });
    },
    [ensureAudio, handleUpdateSettings]
  );

  const handleStepWindow = useCallback(
    (delta: number) => {
      ensureAudio();
      const cur = settingsRef.current.windowCrack;
      const next = Math.round(Math.max(0, Math.min(1, cur + delta)) * 100) / 100;
      if (Math.abs(next - cur) < 0.01) return;
      audioRef.current?.playWindowSwitch(delta > 0);
      lastWindowSoundAtRef.current = performance.now();
      triggerHaptic(14);
      handleUpdateSettings({ windowCrack: next });
      applyStateUpdate((prev) => ({
        ...prev,
        lastEventMessage:
          next <= 0.01 ? 'Window Closed' : `Window ${Math.round(next * 100)}% Open`,
      }));
    },
    [applyStateUpdate, ensureAudio, handleUpdateSettings, triggerHaptic]
  );

  const handleStepAcFan = useCallback(
    (delta: number) => {
      ensureAudio();
      const spec = getEngineSpec(settingsRef.current.engineVariant);
      const maxFan = spec.climate.maxFanSteps;
      audioRef.current?.playHvacButtonClick(false);
      triggerHaptic(10);
      applyStateUpdate((prev) => {
        const nextFan = Math.max(0, Math.min(maxFan, prev.acFanSpeed + delta));
        return {
          ...prev,
          acFanSpeed: nextFan,
          acAutoMode: false,
        };
      });
    },
    [applyStateUpdate, ensureAudio, triggerHaptic]
  );

  const handleSetAcFanExact = useCallback(
    (level: number) => {
      ensureAudio();
      const spec = getEngineSpec(settingsRef.current.engineVariant);
      const maxFan = spec.climate.maxFanSteps;
      audioRef.current?.playHvacButtonClick(true);
      triggerHaptic(12);
      applyStateUpdate((prev) => ({
        ...prev,
        acFanSpeed: Math.max(0, Math.min(maxFan, level)),
        acAutoMode: false,
      }));
    },
    [applyStateUpdate, ensureAudio, triggerHaptic]
  );

  const handleCycleAcVentMode = useCallback(() => {
    ensureAudio();
    audioRef.current?.playHvacButtonClick(false);
    triggerHaptic(10);
    const order: HvacVentMode[] = ['FACE', 'BI_LEVEL', 'FOOT', 'DEFROST'];
    applyStateUpdate((prev) => {
      const nextMode = order[(order.indexOf(prev.acVentMode) + 1) % order.length];
      return {
        ...prev,
        acVentMode: nextMode,
        acAutoMode: false,
        acFanSpeed: prev.acFanSpeed === 0 ? 2 : prev.acFanSpeed,
        // Real Toyota/modern defroster auto-engages A/C compressor to dehumidify windshield
        acEnabled: nextMode === 'DEFROST' ? true : prev.acEnabled,
        acRecirculate: nextMode === 'DEFROST' ? false : prev.acRecirculate,
        lastEventMessage:
          nextMode === 'DEFROST' ? 'Front Defrost + A/C ON' : `Vent: ${nextMode}`,
      };
    });
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleSetAcVentMode = useCallback(
    (nextMode: HvacVentMode) => {
      ensureAudio();
      audioRef.current?.playHvacButtonClick(false);
      triggerHaptic(10);
      applyStateUpdate((prev) => ({
        ...prev,
        acVentMode: nextMode,
        acAutoMode: false,
        acFanSpeed: prev.acFanSpeed === 0 ? 2 : prev.acFanSpeed,
        acEnabled: nextMode === 'DEFROST' ? true : prev.acEnabled,
        acRecirculate: nextMode === 'DEFROST' ? false : prev.acRecirculate,
        lastEventMessage:
          nextMode === 'DEFROST' ? 'Front Defrost + A/C ON' : `Vent: ${nextMode}`,
      }));
    },
    [applyStateUpdate, ensureAudio, triggerHaptic]
  );

  const handleToggleAcRecirc = useCallback(() => {
    ensureAudio();
    audioRef.current?.playHvacButtonClick(false);
    triggerHaptic(10);
    applyStateUpdate((prev) => ({
      ...prev,
      acRecirculate: !prev.acRecirculate,
      acAutoMode: false,
    }));
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleToggleAcOutsideTemp = useCallback(() => {
    ensureAudio();
    audioRef.current?.playHvacButtonClick(false);
    triggerHaptic(10);
    applyStateUpdate((prev) => ({
      ...prev,
      acShowOutsideTemp: !prev.acShowOutsideTemp,
      lastEventMessage: !prev.acShowOutsideTemp
        ? `Outside: ${settingsRef.current.ambientTempC}°C`
        : null,
    }));
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleTurnAcOff = useCallback(() => {
    ensureAudio();
    audioRef.current?.playHvacButtonClick(false);
    triggerHaptic(12);
    applyStateUpdate((prev) => ({
      ...prev,
      acFanSpeed: 0,
      acAutoMode: false,
      acEnabled: false,
      lastEventMessage: 'Climate OFF',
    }));
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleMaxAc = useCallback(() => {
    ensureAudio();
    const spec = getEngineSpec(settingsRef.current.engineVariant);
    audioRef.current?.playHvacButtonClick(false);
    triggerHaptic(14);
    applyStateUpdate((prev) => ({
      ...prev,
      acAutoMode: false,
      acEnabled: true,
      acSetTempC: 16,
      acDualZoneRightC: 16,
      acFanSpeed: spec.climate.maxFanSteps,
      acRecirculate: true,
      acVentMode: 'FACE',
      acShowOutsideTemp: false,
      lastEventMessage: 'MAX A/C · Full Fan + COLD + Recirc',
    }));
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleSetFrontDefrost = useCallback(() => {
    ensureAudio();
    audioRef.current?.playHvacButtonClick(false);
    triggerHaptic(12);
    applyStateUpdate((prev) => {
      const enteringDefrost = prev.acVentMode !== 'DEFROST';
      return {
        ...prev,
        acVentMode: enteringDefrost ? 'DEFROST' : 'FACE',
        acAutoMode: false,
        acFanSpeed: enteringDefrost ? Math.max(prev.acFanSpeed, 3) : prev.acFanSpeed,
        acEnabled: enteringDefrost ? true : prev.acEnabled,
        acRecirculate: enteringDefrost ? false : prev.acRecirculate,
        lastEventMessage: enteringDefrost
          ? 'Front Defrost + A/C ON'
          : 'Front Defrost OFF',
      };
    });
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleToggleRearDefrost = useCallback(() => {
    ensureAudio();
    audioRef.current?.playHvacButtonClick(false);
    triggerHaptic(12);
    applyStateUpdate((prev) => ({
      ...prev,
      rearDefrost: !prev.rearDefrost,
      lastEventMessage: !prev.rearDefrost ? 'Rear Defogger ON' : 'Rear Defogger OFF',
    }));
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleSetAcRecircExact = useCallback(
    (recirc: boolean) => {
      ensureAudio();
      audioRef.current?.playHvacButtonClick(false);
      triggerHaptic(10);
      applyStateUpdate((prev) => ({
        ...prev,
        acRecirculate: recirc,
        acAutoMode: false,
        lastEventMessage: recirc ? 'Air: Recirculate' : 'Air: Fresh Intake',
      }));
    },
    [applyStateUpdate, ensureAudio, triggerHaptic]
  );

  const handleRefuel = useCallback(() => {
    applyStateUpdate((prev) => ({
      ...prev,
      fuelLevel: 1.0,
      lastEventMessage: 'Fuel tank filled',
    }));
  }, [applyStateUpdate]);

  const handleRebuildEngine = useCallback(() => {
    pendingWearRef.current = {
      oilCondition: 0,
      oilLevel: 0,
      coolantLevel: 0,
      coolingSystemHealth: 0,
      airFilterHealth: 0,
      ignitionHealth: 0,
      idleValveHealth: 0,
      fuelSystemHealth: 0,
      transFluidCondition: 0,
      transFluidLevel: 0,
      transClutchHealth: 0,
      transSynchroHealth: 0,
    };
    const curSvc = settingsRef.current.service ?? DEFAULT_MECHANICAL_CONDITION;
    handleUpdateSettings({
      service: {
        ...DEFAULT_MECHANICAL_CONDITION,
        gradualWearEnabled: curSvc.gradualWearEnabled,
      },
    });
    applyStateUpdate((prev) => ({
      ...prev,
      engineHealth: 'HEALTHY',
      heatSeized: false,
      overheatDurationSec: 0,
      engineBoilActive: false,
      engineSteamIntensity: 0,
      thermalPowerDerate: 1.0,
      oilPressureLow: false,
      transOverheated: false,
      transSlipAmount: 0,
      misfireActive: false,
      misfireIntensity: 0,
      idleInstability: 0,
      gearGrindTriggered: false,
      coolantTempC: Math.min(86, Math.max(settingsRef.current.ambientTempC, prev.coolantTempC)),
      oilTempC: Math.min(90, Math.max(settingsRef.current.ambientTempC, prev.oilTempC)),
      transTempC: Math.min(80, Math.max(settingsRef.current.ambientTempC, prev.transTempC)),
      moneyShiftPeakRpm: 0,
      overRevDuration: 0,
      lastEventMessage: 'Engine, cooling & transmission rebuilt',
    }));
  }, [applyStateUpdate, handleUpdateSettings]);

  const handleJumpStart = useCallback(() => {
    ensureAudio();
    audioRef.current?.playJumpStartClamp();
    triggerHaptic([22, 35, 25]);
    applyStateUpdate((prev) => ({
      ...prev,
      batteryCharge: Math.max(prev.batteryCharge, 0.72),
      batteryVoltage: 13.8,
      batteryTooLow: false,
      jumpStartTimer: 15.0,
      lastEventMessage: 'Jumper cables 13.8V · Turn key to START',
    }));
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const persistCurrentOdo = useCallback((st: SimulatorState) => {
    saveVehicleOdometer(settingsRef.current.engineVariant, {
      odometerKm: st.odometerKm,
      tripAKm: st.tripAKm,
      tripBKm: st.tripBKm,
      tripATimeSec: st.tripATimeSec,
      tripBTimeSec: st.tripBTimeSec,
      tripAFuelL: st.tripAFuelL,
      tripBFuelL: st.tripBFuelL,
      serviceDueKm: st.serviceDueKm,
      odoMode: st.odoMode,
    });
  }, []);

  // Periodic odometer & trip persistence so driven distance survives reload
  useEffect(() => {
    const saveNow = () => persistCurrentOdo(stateRef.current);
    const id = window.setInterval(saveNow, 1500);
    window.addEventListener('pagehide', saveNow);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('pagehide', saveNow);
      saveNow();
    };
  }, [persistCurrentOdo]);

  const handleToggleOdoMode = useCallback(() => {
    ensureAudio();
    audioRef.current?.playStalkClick();
    triggerHaptic(10);
    applyStateUpdate((s) => {
      const nextMode: OdoMode =
        s.odoMode === 'ODO' ? 'TRIP A' : s.odoMode === 'TRIP A' ? 'TRIP B' : 'ODO';
      const nextState = { ...s, odoMode: nextMode };
      persistCurrentOdo(nextState);
      return nextState;
    });
  }, [applyStateUpdate, ensureAudio, persistCurrentOdo, triggerHaptic]);

  const handleSetOdoMode = useCallback(
    (mode: OdoMode) => {
      ensureAudio();
      audioRef.current?.playStalkClick();
      triggerHaptic(10);
      applyStateUpdate((s) => {
        const nextState = { ...s, odoMode: mode };
        persistCurrentOdo(nextState);
        return nextState;
      });
    },
    [applyStateUpdate, ensureAudio, persistCurrentOdo, triggerHaptic]
  );

  const handleResetTrip = useCallback(
    (explicitTarget?: 'TRIP A' | 'TRIP B') => {
      ensureAudio();
      audioRef.current?.playStalkClick();
      triggerHaptic(18);
      const current = stateRef.current;
      const target =
        explicitTarget ?? (current.odoMode === 'TRIP B' ? 'TRIP B' : 'TRIP A');
      applyStateUpdate((s) => {
        const nextState: SimulatorState = {
          ...s,
          tripAKm: target === 'TRIP A' ? 0 : s.tripAKm,
          tripATimeSec: target === 'TRIP A' ? 0 : s.tripATimeSec,
          tripAFuelL: target === 'TRIP A' ? 0 : s.tripAFuelL,
          tripBKm: target === 'TRIP B' ? 0 : s.tripBKm,
          tripBTimeSec: target === 'TRIP B' ? 0 : s.tripBTimeSec,
          tripBFuelL: target === 'TRIP B' ? 0 : s.tripBFuelL,
        };
        persistCurrentOdo(nextState);
        return nextState;
      });
      pushToast(`${target === 'TRIP A' ? 'Trip A' : 'Trip B'} reset to 0.0 km`, 'info');
    },
    [applyStateUpdate, ensureAudio, persistCurrentOdo, pushToast, triggerHaptic]
  );

  const handleResetService = useCallback(() => {
    ensureAudio();
    audioRef.current?.playStalkClick();
    triggerHaptic(16);
    applyStateUpdate((s) => {
      const nextState = { ...s, serviceDueKm: 5000 };
      persistCurrentOdo(nextState);
      return nextState;
    });
    pushToast('Oil & service interval reset to 5,000 km', 'success');
  }, [applyStateUpdate, ensureAudio, persistCurrentOdo, pushToast, triggerHaptic]);

  const handleResetFactoryOdo = useCallback(() => {
    ensureAudio();
    audioRef.current?.playStalkClick();
    triggerHaptic(18);
    const snap = getDefaultOdoSnapshot(settingsRef.current.engineVariant);
    applyStateUpdate((s) => {
      const nextState = { ...s, ...snap };
      persistCurrentOdo(nextState);
      return nextState;
    });
    pushToast(
      `Odometer restored to ${Math.floor(snap.odometerKm).toLocaleString()} km`,
      'info'
    );
  }, [applyStateUpdate, ensureAudio, persistCurrentOdo, pushToast, triggerHaptic]);

  // Trigger floating popup notifications for system events, brake-lock, climate & comfort transitions
  useEffect(() => {
    const msg = simState.lastEventMessage;
    if (!msg) {
      lastEventPopupRef.current = null;
      return;
    }
    if (lastEventPopupRef.current === msg) return;
    lastEventPopupRef.current = msg;

    const lower = msg.toLowerCase();
    let tone: ToastTone = 'info';
    let actionLabel: string | undefined;
    let onAction: (() => void) | undefined;

    if (
      lower.includes('seized') ||
      lower.includes('money shift') ||
      lower.includes('valvetrain') ||
      lower.includes('grind') ||
      lower.includes('out of fuel') ||
      lower.includes('battery dead') ||
      lower.includes('battery depleted')
    ) {
      tone = 'danger';
      if (lower.includes('battery')) {
        actionLabel = 'Jump Start';
        onAction = handleJumpStart;
      } else if (lower.includes('seized') || lower.includes('valvetrain')) {
        actionLabel = 'Rebuild';
        onAction = handleRebuildEngine;
      } else if (lower.includes('fuel')) {
        actionLabel = 'Refuel';
        onAction = handleRefuel;
      }
    } else if (
      lower.includes('hold brake') ||
      lower.includes('press clutch') ||
      lower.includes('stalled') ||
      lower.includes('slow ') ||
      lower.includes('lockout') ||
      lower.includes('cycle off') ||
      lower.includes('wait for glow') ||
      lower.includes('too cold') ||
      lower.includes('turn key to off') ||
      lower.includes('insert key') ||
      lower.includes('shift to p or n') ||
      lower.includes('park pawl')
    ) {
      tone = 'warn';
    } else if (
      lower.includes('cold until 40') ||
      lower.includes('a/c off') ||
      lower.includes('snow') ||
      lower.includes('window') ||
      lower.includes('cold fast')
    ) {
      tone = 'cool';
    } else if (
      lower.includes('glow ready') ||
      lower.includes('0–100 km/h in') ||
      lower.includes('jumper') ||
      lower.includes('heater on') ||
      lower.includes('max a/c') ||
      lower.includes('rebuilt') ||
      lower.includes('filled')
    ) {
      tone = 'success';
    }

    pushToast(msg, tone, { actionLabel, onAction });
  }, [
    simState.lastEventMessage,
    pushToast,
    handleJumpStart,
    handleRebuildEngine,
    handleRefuel,
  ]);

  useEffect(() => {
    const prev = prevPopupFlagsRef.current;

    if (simState.brakeToShiftFlash && !prev.brakeToShiftFlash) {
      pushToast('Hold Brake (or Hold button) to shift out of P', 'warn');
    }

    if (simState.driverComfort !== prev.driverComfort) {
      if (simState.driverComfort === 'FOGGED') {
        pushToast('Windshield fogged · Turn Defrost / A/C ON', 'warn', {
          actionLabel: 'Defrost',
          onAction: handleSetFrontDefrost,
        });
      } else if (simState.driverComfort === 'HOT_STRESS' && !simState.acEnabled) {
        pushToast(`Cabin hot (${Math.round(simState.cabinTempC)}°C) · Turn A/C ON`, 'warn', {
          actionLabel: 'A/C ON',
          onAction: handleToggleAc,
        });
      } else if (
        simState.driverComfort === 'FREEZING' &&
        simState.heaterStatus === 'OFF' &&
        simState.isRunning
      ) {
        pushToast(`Cabin freezing (${Math.round(simState.cabinTempC)}°C) · Set Temp HOT`, 'cool', {
          actionLabel: 'Set HOT',
          onAction: () => {
            handleSetAcTempExact(32);
            if (stateRef.current.acFanSpeed === 0) {
              handleStepAcFan(3);
            }
          },
        });
      }
    }

    if (simState.heaterStatus !== prev.heaterStatus) {
      if (
        prev.heaterStatus === 'COLD_AIR' &&
        (simState.heaterStatus === 'WARMING' || simState.heaterStatus === 'HEATING')
      ) {
        pushToast(
          `Car warmed (${Math.round(simState.coolantTempC)}°C) · Heater blowing warm air!`,
          'success'
        );
      } else if (simState.heaterStatus === 'COLD_AIR' && prev.heaterStatus === 'OFF') {
        pushToast('Heater ON · Blowing cold until coolant hits 40°C', 'cool');
      }
    }

    const overheated = simState.coolantTempC >= 103 || simState.engineBoilActive;
    if (overheated && !prev.overheatWarned) {
      pushToast(
        simState.engineBoilActive
          ? `Coolant boiling (${Math.round(simState.coolantTempC)}°C) · Power derated!`
          : `Engine overheating (${Math.round(simState.coolantTempC)}°C)!`,
        'danger',
        {
          actionLabel: 'Service',
          onAction: () => openSettingsTab('SERVICE'),
        }
      );
    }

    if (simState.oilPressureLow && !prev.oilPressureWarned) {
      pushToast('Low oil pressure! Inspect oil life & level', 'danger', {
        actionLabel: 'Service',
        onAction: () => openSettingsTab('SERVICE'),
      });
    }

    if (simState.transOverheated && !prev.transOverheatedWarned) {
      pushToast(`Transmission fluid overheated (${Math.round(simState.transTempC)}°C)!`, 'danger', {
        actionLabel: 'Service',
        onAction: () => openSettingsTab('SERVICE'),
      });
    }

    prevPopupFlagsRef.current = {
      brakeToShiftFlash: simState.brakeToShiftFlash,
      driverComfort: simState.driverComfort,
      heaterStatus: simState.heaterStatus,
      overheatWarned: overheated,
      oilPressureWarned: simState.oilPressureLow,
      transOverheatedWarned: simState.transOverheated,
    };
  }, [
    simState.brakeToShiftFlash,
    simState.driverComfort,
    simState.heaterStatus,
    simState.acEnabled,
    simState.cabinTempC,
    simState.coolantTempC,
    simState.engineBoilActive,
    simState.oilPressureLow,
    simState.transOverheated,
    simState.transTempC,
    simState.isRunning,
    pushToast,
    handleSetFrontDefrost,
    handleToggleAc,
    handleSetAcTempExact,
    openSettingsTab,
  ]);

  // Desktop keyboard shortcuts (Gas: W/Up, Brake: S/Down, Clutch: C, Crank: Space, Shift: [ / ])
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') {
        ensureAudio();
        keyFlagsRef.current.gas = true;
      } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
        ensureAudio();
        keyFlagsRef.current.brake = true;
      } else if (e.key === 'c' || e.key === 'C') {
        const t = stateRef.current.transmissionType;
        if ((t === '4MT' || t === '5MT' || t === '6MT' || t === '16MT') && settingsRef.current.manualControlMode === 'CLUTCH') {
          keyFlagsRef.current.clutch = true;
          handleClutchChange(1);
        }
      } else if (e.code === 'Space') {
        e.preventDefault();
        handleCrankStart();
      } else if (e.key === ']' || e.key === '[') {
        const t = stateRef.current.transmissionType;
        const curSpec = getEngineSpec(settingsRef.current.engineVariant);
        if ((settingsRef.current.manualControlMode === 'PADDLES' && t !== 'CVT') || curSpec.vehicleKind === 'BIKE' || t === '16MT') {
          handlePaddleShift(e.key === ']' ? 1 : -1);
          return;
        }
        const order =
          t === '4MT'
            ? MT4_GEAR_ORDER
            : t === '5MT'
            ? MT5_GEAR_ORDER
            : t === '6MT'
            ? MT_GEAR_ORDER
            : t === '12AT' || t === '16AT'
            ? AT12_GEAR_ORDER
            : t === 'DSG6'
            ? DSG_GEAR_ORDER
            : t === '6AT'
            ? AT6_GEAR_ORDER
            : t === 'CVT'
            ? CVT_GEAR_ORDER
            : GEAR_ORDER;
        const idx = order.indexOf(stateRef.current.gearSelector);
        if (e.key === ']' && idx >= 0 && idx < order.length - 1) {
          handleSelectGear(order[idx + 1]);
        } else if (e.key === '[' && idx > 0) {
          handleSelectGear(order[idx - 1]);
        }
      } else if (
        (stateRef.current.transmissionType === '6MT' ||
          stateRef.current.transmissionType === '5MT' ||
          stateRef.current.transmissionType === '4MT') &&
        (e.key === '1' ||
          e.key === '2' ||
          e.key === '3' ||
          e.key === '4' ||
          (e.key === '5' && stateRef.current.transmissionType !== '4MT') ||
          (e.key === '6' && stateRef.current.transmissionType === '6MT'))
      ) {
        handleSelectGear(e.key as GearSelector);
      } else if (
        (stateRef.current.transmissionType === '6MT' ||
          stateRef.current.transmissionType === '5MT' ||
          stateRef.current.transmissionType === '4MT' ||
          stateRef.current.transmissionType === '16MT') &&
        (e.key === 'n' || e.key === 'N')
      ) {
        handleSelectGear('N');
      } else if (
        (stateRef.current.transmissionType === '6MT' ||
          stateRef.current.transmissionType === '5MT' ||
          stateRef.current.transmissionType === '16MT') &&
        getEngineSpec(settingsRef.current.engineVariant).vehicleKind !== 'BIKE' &&
        (e.key === 'r' || e.key === 'R')
      ) {
        handleSelectGear('R');
      } else if (e.key === 'q' || e.key === 'Q') {
        handleToggleTurn('LEFT');
      } else if (e.key === 'e' || e.key === 'E') {
        handleToggleTurn('RIGHT');
      } else if (e.key === 'h' || e.key === 'H') {
        if (appModeRef.current === 'DRIVE_3D') {
          ensureAudio();
          hornHeldRef.current = true;
          setHornActiveUi(true);
          audioRef.current?.startHorn();
        } else {
          handleToggleHazard();
        }
      } else if (e.key === 'o' || e.key === 'O') {
        handleToggleDoor();
      } else if (e.key === 'f' || e.key === 'F') {
        if (appModeRef.current === 'DRIVE_3D') {
          ensureAudio();
          audioRef.current?.playStalkClick();
          flashHeldRef.current = true;
          setFlashActiveUi(true);
        } else {
          const order: HeadlightMode[] = ['OFF', 'AUTO', 'PARK', 'LOW'];
          const nextMode = order[(order.indexOf(stateRef.current.headlightMode) + 1) % order.length];
          handleSetHeadlightMode(nextMode);
        }
      } else if (e.key === 'k' || e.key === 'K') {
        handleToggleHighBeam();
      } else if (e.key === 'g' || e.key === 'G') {
        handleToggleFogLights();
      } else if (appModeRef.current === 'DRIVE_3D' && (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft')) {
        keyFlagsRef.current.steerLeft = true;
      } else if (appModeRef.current === 'DRIVE_3D' && (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight')) {
        keyFlagsRef.current.steerRight = true;
      } else if (appModeRef.current === 'DRIVE_3D' && (e.key === 'p' || e.key === 'P')) {
        handleToggleParkingBrake();
      } else if (appModeRef.current === 'DRIVE_3D' && (e.key === 'v' || e.key === 'V')) {
        setDrive3dPrefs((prev) => ({
          ...prev,
          cameraMode:
            prev.cameraMode === 'CABIN'
              ? 'HOOD'
              : prev.cameraMode === 'HOOD'
              ? 'CHASE'
              : prev.cameraMode === 'CHASE'
              ? 'ENGINE_BAY'
              : 'CABIN',
        }));
      } else if (appModeRef.current === 'DRIVE_3D' && (e.key === 't' || e.key === 'T')) {
        setDrive3dPrefs((prev) => ({
          ...prev,
          timeOfDay:
            prev.timeOfDay === 'DAY'
              ? 'DUSK'
              : prev.timeOfDay === 'DUSK'
              ? 'NIGHT'
              : 'DAY',
        }));
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') {
        keyFlagsRef.current.gas = false;
        inputsRef.current.throttle = 0;
      } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
        keyFlagsRef.current.brake = false;
        inputsRef.current.brake = 0;
      } else if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        keyFlagsRef.current.steerLeft = false;
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        keyFlagsRef.current.steerRight = false;
      } else if (e.key === 'c' || e.key === 'C') {
        if (keyFlagsRef.current.clutch) {
          keyFlagsRef.current.clutch = false;
          handleClutchChange(0);
        }
      } else if (e.key === 'f' || e.key === 'F') {
        if (flashHeldRef.current) {
          flashHeldRef.current = false;
          setFlashActiveUi(false);
        }
      } else if (e.key === 'h' || e.key === 'H') {
        if (hornHeldRef.current) {
          hornHeldRef.current = false;
          setHornActiveUi(false);
          audioRef.current?.stopHorn();
        }
      } else if (e.code === 'Space') {
        handleCrankEnd();
      }
    };

    const onBlur = () => {
      flashHeldRef.current = false;
      setFlashActiveUi(false);
      if (hornHeldRef.current) {
        hornHeldRef.current = false;
        setHornActiveUi(false);
        audioRef.current?.stopHorn();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      audioRef.current?.stopHorn();
    };
  }, [
    ensureAudio,
    handleClutchChange,
    handleCrankEnd,
    handleCrankStart,
    handlePaddleShift,
    handleSelectGear,
    handleSetHeadlightMode,
    handleToggleDoor,
    handleToggleFogLights,
    handleToggleHazard,
    handleToggleHighBeam,
    handleToggleParkingBrake,
    handleToggleTurn,
  ]);

  const handleSteerChange = useCallback((val: number) => {
    steerInputRef.current = Math.max(-1, Math.min(1, val));
    setSteerInputUi(steerInputRef.current);
  }, []);

  const handleSteerActiveChange = useCallback((active: boolean) => {
    steerActiveRef.current = active;
  }, []);

  const handleRegisterDrive3DRender = useCallback((cb: Drive3DRenderCallback | null) => {
    drive3dRenderCbRef.current = cb;
  }, []);

  const handleFlashStart = useCallback(() => {
    ensureAudio();
    audioRef.current?.playStalkClick();
    flashHeldRef.current = true;
    setFlashActiveUi(true);
  }, [ensureAudio]);

  const handleFlashEnd = useCallback(() => {
    flashHeldRef.current = false;
    setFlashActiveUi(false);
  }, []);

  const handleHornStart = useCallback(() => {
    ensureAudio();
    hornHeldRef.current = true;
    setHornActiveUi(true);
    audioRef.current?.startHorn();
  }, [ensureAudio]);

  const handleHornEnd = useCallback(() => {
    hornHeldRef.current = false;
    setHornActiveUi(false);
    audioRef.current?.stopHorn();
  }, []);

  const handleResetDrive3DTrack = useCallback(() => {
    ensureAudio();
    audioRef.current?.playStalkClick();
    triggerHaptic(18);
    const activeMapId = drive3dMapIdRef.current;
    if (isInfiniteMap(activeMapId)) {
      resetInfiniteRoad(activeMapId);
    }
    const fresh3d = createInitialDrive3DState(settingsRef.current.engineVariant, activeMapId);
    drive3dStateRef.current = fresh3d;
    setDrive3dState(fresh3d);
    trafficVehiclesRef.current = createInitialTrafficVehicles(activeMapId, {
      intensity: trafficIntensityRef.current,
      maniacsPct: trafficManiacsRef.current,
    });
    steerInputRef.current = 0;
    steerActiveRef.current = false;
    setSteerInputUi(0);
    applyStateUpdate((prev) => ({
      ...prev,
      speedKmh: 0,
      drivenWheelSpeedKmh: 0,
      wheelSlipRatio: 0,
      lastEventMessage: isInfiniteMap(activeMapId)
        ? 'Generated new random road & placed car at start'
        : 'Car placed on start grid',
    }));
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleChangeDrive3DMap = useCallback(
    (nextMapId: Drive3DMapId) => {
      ensureAudio();
      audioRef.current?.playStalkClick();
      triggerHaptic(16);
      drive3dMapIdRef.current = nextMapId;
      setDrive3dPrefs((prev) => ({ ...prev, mapId: nextMapId }));
      if (isInfiniteMap(nextMapId)) {
        resetInfiniteRoad(nextMapId);
      }
      const fresh3d = createInitialDrive3DState(settingsRef.current.engineVariant, nextMapId);
      drive3dStateRef.current = fresh3d;
      setDrive3dState(fresh3d);
      trafficVehiclesRef.current = createInitialTrafficVehicles(nextMapId, {
        intensity: trafficIntensityRef.current,
        maniacsPct: trafficManiacsRef.current,
      });
      steerInputRef.current = 0;
      steerActiveRef.current = false;
      setSteerInputUi(0);
      applyStateUpdate((prev) => ({
        ...prev,
        speedKmh: 0,
        drivenWheelSpeedKmh: 0,
        wheelSlipRatio: 0,
        lastEventMessage:
          nextMapId === 'MOUNTAIN'
            ? 'Generated Infinite Alpine Pass'
            : nextMapId === 'HIGHWAY'
            ? 'Generated Infinite 6-Lane Highway'
            : nextMapId === 'DRAG_STRIP'
            ? 'Loaded Drag Strip & Return'
            : 'Loaded Proving Ground Loop',
      }));
    },
    [applyStateUpdate, ensureAudio, triggerHaptic]
  );

  const handleTurnOffAllLights = useCallback(() => {
    ensureAudio();
    audioRef.current?.playStalkClick();
    triggerHaptic(12);
    applyStateUpdate((prev) => ({
      ...prev,
      headlightMode: 'OFF',
      highBeam: false,
      fogLights: false,
      lastEventMessage: 'All lights turned off',
    }));
  }, [applyStateUpdate, ensureAudio, triggerHaptic]);

  const handleSwitchAppMode = useCallback(
    (nextMode: AppMode) => {
      if (nextMode === appModeRef.current) return;
      ensureAudio();
      audioRef.current?.playStalkClick();
      triggerHaptic(14);
      if (nextMode === 'DRIVE_3D') {
        // Carry rolling 2D speed smoothly onto 3D track if starting from start grid
        if (
          drive3dStateRef.current.distanceDrivenM < 1.5 &&
          stateRef.current.speedKmh > 2
        ) {
          const v = stateRef.current.speedKmh / 3.6;
          const synced = {
            ...drive3dStateRef.current,
            vx: v,
            worldSpeedKmh: stateRef.current.speedKmh,
          };
          drive3dStateRef.current = synced;
          setDrive3dState(synced);
        }
      } else {
        steerInputRef.current = 0;
        steerActiveRef.current = false;
        setSteerInputUi(0);
      }
      setDrive3dPrefs((prev) => ({ ...prev, appMode: nextMode }));
      if (nextMode === 'DRIVE_3D') {
        window.scrollTo(0, 0);
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
        if (appShellRef.current) appShellRef.current.scrollTop = 0;
      }
    },
    [ensureAudio, triggerHaptic]
  );

  const applyWholeProfile = useCallback(
    (profile: PersistedAppProfile, saveAsDefault: boolean, toastText: string) => {
      const prevEngine = settingsRef.current.engineVariant;
      if (prevEngine !== profile.settings.engineVariant) {
        const curState = stateRef.current;
        saveVehicleOdometer(prevEngine, {
          odometerKm: curState.odometerKm,
          tripAKm: curState.tripAKm,
          tripBKm: curState.tripBKm,
          tripATimeSec: curState.tripATimeSec,
          tripBTimeSec: curState.tripBTimeSec,
          tripAFuelL: curState.tripAFuelL,
          tripBFuelL: curState.tripBFuelL,
          serviceDueKm: curState.serviceDueKm,
          odoMode: curState.odoMode,
        });
      }

      settingsRef.current = profile.settings;
      drive3dPrefsRef.current = profile.drive3d;
      setSettings(profile.settings);
      setDrive3dPrefs(profile.drive3d);

      if (saveAsDefault) {
        saveCustomDefaultProfile(profile);
        setHasCustomDefault(true);
      } else {
        saveActiveProfile(profile);
      }

      inputsRef.current = { throttle: 0, brake: 0, clutch: 0, cranking: false };
      keyFlagsRef.current = {
        gas: false,
        brake: false,
        clutch: false,
        steerLeft: false,
        steerRight: false,
      };
      steerInputRef.current = 0;
      steerActiveRef.current = false;
      setSteerInputUi(0);

      saveModsForVehicle(
        profile.settings.engineVariant,
        profile.settings.mods ?? DEFAULT_GARAGE_MODS
      );

      const nextSpec = getEngineSpec(profile.settings.engineVariant);
      const nextEffSpec = getEngineSpecs(
        profile.settings.engineVariant,
        profile.settings.transmissionOverride,
        profile.settings.mods
      );
      const isMan =
        nextEffSpec.transmissionType === '4MT' ||
        nextEffSpec.transmissionType === '5MT' ||
        nextEffSpec.transmissionType === '6MT' ||
        nextEffSpec.transmissionType === '16MT';
      const fresh = createInitialSimulatorState(
        profile.settings.ambientTempC,
        profile.settings.engineVariant
      );
      const savedOdo = loadVehicleOdometer(profile.settings.engineVariant);
      const nextSim: SimulatorState = {
        ...fresh,
        ...savedOdo,
        transmissionType: nextEffSpec.transmissionType,
        gearSelector: isMan ? 'N' : 'P',
        requiredCrankTime: getRequiredCrankTime(
          profile.settings.ambientTempC,
          profile.settings.engineVariant
        ),
        tcsEnabled: nextSpec.hasTcs,
        espEnabled: nextSpec.hasEsp,
        windowPosition: nextSpec.vehicleKind === 'BIKE' ? 1.0 : profile.settings.windowCrack,
      };
      applyStateUpdate(() => nextSim);

      const fresh3d = createInitialDrive3DState(
        profile.settings.engineVariant,
        profile.drive3d.mapId
      );
      drive3dStateRef.current = fresh3d;
      setDrive3dState(fresh3d);
      trafficVehiclesRef.current = createInitialTrafficVehicles(profile.drive3d.mapId, {
        intensity: profile.drive3d.trafficIntensity,
        maniacsPct: profile.drive3d.trafficManiacs,
      });
      audioRef.current?.update(nextSim, profile.settings);
      pushToast(toastText, 'success');
    },
    [applyStateUpdate, pushToast]
  );

  const handleSaveCurrentAsDefault = useCallback(() => {
    const profile: PersistedAppProfile = {
      v: 1,
      settings: settingsRef.current,
      drive3d: drive3dPrefsRef.current,
    };
    saveCustomDefaultProfile(profile);
    setHasCustomDefault(true);
    pushToast('Current settings saved as default for this device', 'success');
  }, [pushToast]);

  const handleRestoreCustomDefault = useCallback(() => {
    const custom = loadCustomDefaultProfile() ?? getFactoryProfile();
    applyWholeProfile(custom, false, 'Restored your saved default settings');
  }, [applyWholeProfile]);

  const handleResetFactoryDefaults = useCallback(() => {
    clearCustomDefaultProfile();
    setHasCustomDefault(false);
    applyWholeProfile(getFactoryProfile(), false, 'Restored factory default settings');
  }, [applyWholeProfile]);

  const handleImportSetup = useCallback(
    (rawInput: string): { ok: boolean; error?: string } => {
      const parsed = decodeSetupPayload(rawInput);
      if (!parsed) {
        return { ok: false, error: 'Invalid setup link or code' };
      }
      applyWholeProfile(parsed, true, 'Setup profile imported & saved as default');
      return { ok: true };
    },
    [applyWholeProfile]
  );

  const specs = getEngineSpecs(
    settings.engineVariant,
    settings.transmissionOverride,
    settings.mods
  );
  const fullSpec = getEngineSpec(settings.engineVariant);
  const isPremio =
    settings.engineVariant === '1ZZ-FE' ||
    settings.engineVariant === '1ZZ-FE-4WD' ||
    settings.engineVariant === '1NZ-FE' ||
    settings.engineVariant === '1AZ-FSE';
  const isBike = fullSpec.vehicleKind === 'BIKE';
  const isSemiTruck = isSemiTruckVariant(settings.engineVariant);
  const isManual =
    simState.transmissionType === '4MT' ||
    simState.transmissionType === '5MT' ||
    simState.transmissionType === '6MT' ||
    simState.transmissionType === '16MT';
  const isDsgOrDct = simState.transmissionType === 'DSG6';
  const hasGlowPlugs = fullSpec.hasGlowPlugs;
  const hasTurbo = specs.hasTurbo;
  const isModdedCar = !areGarageModsStock(settings.mods);

  const drivetrainStatusText =
    simState.engineHealth === 'SEIZED'
      ? simState.heatSeized
        ? 'Heat Seized'
        : 'Engine Seized'
      : simState.engineHealth === 'OVERHEATED'
      ? simState.engineBoilActive
        ? 'Coolant Boiling'
        : 'Overheating'
      : simState.engineHealth === 'MONEY_SHIFTED'
      ? 'Valvetrain Damage'
      : !simState.isRunning && simState.batteryTooLow && simState.jumpStartTimer <= 0
      ? 'Battery Too Low'
      : simState.isCranking
      ? simState.glowPlugWarnFlash
        ? 'Cycle Glowplugs'
        : 'Starter Engaged'
      : !simState.keyInIgnition
      ? 'Key in Box'
      : !simState.isRunning
      ? simState.ignition === 'OFF'
        ? 'Ignition Off'
        : hasGlowPlugs && simState.glowPlugActive
        ? `Glow Cycle ${simState.glowPlugCyclesDone + 1}/${simState.glowPlugCyclesNeeded} · ${Math.max(0, (1 - simState.glowPlugProgress) * simState.glowPlugCycleSec).toFixed(1)}s`
        : hasGlowPlugs && !simState.glowPlugReadyToCrank
        ? 'Cycle OFF→ON to Re-Glow'
        : hasGlowPlugs
        ? 'Safe to Start'
        : 'Ignition Ready'
      : isSemiTruck && simState.springBrakeApplied
      ? 'Spring Brake Lock'
      : isSemiTruck && (simState.retarderStage ?? 0) > 0 && simState.speedKmh > 6
      ? `${fullSpec.hasJakeBrake ? 'Jake Brake' : 'Retarder'} Stg ${simState.retarderStage}`
      : simState.absActive
      ? 'ABS Pulsing'
      : simState.espActive
      ? `${fullSpec.espName || 'ESP'} Stabilizing`
      : simState.tcsActive
      ? `${fullSpec.tcsName || 'TCS'} Trimming`
      : simState.wheelSlipRatio > 0.16
      ? 'Wheelspin!'
      : fullSpec.isVtec && simState.vtecEngaged
      ? 'VTEC Engaged'
      : specs.offThrottleFlutter && simState.turboFlutterAmount > 0.2
      ? 'Compressor Surge'
      : hasTurbo && simState.turboBoostPsi > 1.0
      ? specs.tuning.isSupercharged
        ? 'Supercharged'
        : fullSpec.isDiesel
        ? 'VGT Turbo Boost'
        : specs.isTwinTurbo
        ? 'Twin Turbo Boost'
        : 'Turbo Boost'
      : isManual && simState.actualGear !== 0 && !simState.torqueConverterLockup
      ? 'Clutch Slipping'
      : isManual && simState.actualGear !== 0
      ? `${simState.transmissionType} Engaged`
      : isDsgOrDct && simState.torqueConverterLockup
      ? `${settings.engineVariant === 'VR38-V6TT' ? 'DCT' : 'DSG'} ${simState.gearSelector}${simState.actualGear} Locked`
      : simState.isCreeping
      ? 'Idle Creeping'
      : simState.torqueConverterLockup
      ? simState.transmissionType === 'CVT'
        ? 'CVT Lockup'
        : 'TC Lockup'
      : simState.actualGear !== 0 && simState.torqueConverterSlip > 0.15
      ? 'TC Multiplying'
      : simState.coolantTempC < 50
      ? isBike
        ? 'Cold Rough Idle'
        : 'Cold Fast Idle'
      : 'Warm Idle';

  const isLockedViewport = appMode === 'DRIVE_3D' || isPhoneLandscape;

  useEffect(() => {
    if (!isLockedViewport) return;
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    if (appShellRef.current) {
      appShellRef.current.scrollTop = 0;
    }
  }, [isLockedViewport]);

  return (
    <div
      ref={appShellRef}
      className={`${
        isLockedViewport
          ? 'fixed inset-0 w-full overflow-hidden'
          : 'min-h-dvh pb-safe sm:pb-3 justify-between'
      } app-safe-area text-slate-100 flex flex-col`}
    >
      <ToastPopupStack toasts={toasts} onDismiss={dismissToast} />
      {/* COMPACT TOP HEADER BAR */}
      <header
        className={`${
          isLockedViewport ? 'relative' : 'sticky sticky-safe-top'
        } z-30 tex-dash-vinyl border-b border-white/[0.08] shrink-0`}
      >
        <div
          className={`h-[2px] w-full opacity-85 ${
            isPremio ? 'tex-walnut-trim' : 'tex-brushed-alloy'
          }`}
        />
        <div
          className={`max-w-[1080px] mx-auto px-2 flex items-center justify-between gap-2 ${
            isPhoneLandscape ? 'h-7' : 'sm:px-4 h-8 sm:h-12'
          }`}
        >
          <button
            type="button"
            {...instantPointerButton(() => {
              ensureAudio();
              openSettingsTab('ENGINE');
            })}
            className="flex items-baseline gap-2.5 min-w-0 text-left cursor-pointer group"
            title="Change engine & transmission trim"
          >
            <h1 className="font-display text-xs sm:text-lg font-semibold tracking-tight text-white group-hover:text-sky-200 transition-colors whitespace-nowrap truncate">
              {fullSpec.vehicleTitle}
            </h1>
            <span className="hidden sm:inline text-xs text-slate-400 group-hover:text-sky-300 transition-colors whitespace-nowrap">
              {fullSpec.id} · {fullSpec.displacementL.toFixed(1)}L {fullSpec.layoutBadge} ·{' '}
              {specs.transmissionLabel}
            </span>
          </button>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Cockpit / 3D Drive Mode Toggle */}
            <div
              className="flex items-center rounded-md sm:rounded-xl bg-black/50 border border-white/[0.12] p-0.5 gap-0.5"
              role="group"
              aria-label="Simulator Mode"
            >
              <button
                type="button"
                {...instantPointerButton(() => handleSwitchAppMode('COCKPIT'))}
                className={`min-h-[22px] sm:min-h-[32px] px-2 sm:px-2.5 rounded sm:rounded-lg text-[10px] sm:text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  appMode === 'COCKPIT'
                    ? 'bg-sky-500/25 text-sky-100 border border-sky-400/50'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Gauge className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>Cockpit</span>
              </button>
              <button
                type="button"
                {...instantPointerButton(() => handleSwitchAppMode('DRIVE_3D'))}
                className={`min-h-[22px] sm:min-h-[32px] px-2 sm:px-2.5 rounded sm:rounded-lg text-[10px] sm:text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  appMode === 'DRIVE_3D'
                    ? 'bg-emerald-500/25 text-emerald-100 border border-emerald-400/55'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Car className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>3D Drive</span>
              </button>
            </div>

            <PWAInstallButton />

            <button
              type="button"
              {...instantPointerButton(() => {
                ensureAudio();
                audioRef.current?.playStalkClick();
                triggerHaptic(12);
                const nextUnit: SpeedUnit = settings.speedUnit === 'KMH' ? 'MPH' : 'KMH';
                handleUpdateSettings({ speedUnit: nextUnit });
                pushToast(
                  `Speedometer switched to ${nextUnit === 'MPH' ? 'MPH' : 'KM/H'}`,
                  'info'
                );
              })}
              aria-label="Toggle speed unit between KM/H and MPH"
              title="Switch cluster & HUD units between KM/H and MPH"
              className="min-h-[26px] sm:min-h-[38px] px-2 sm:px-3 rounded-md sm:rounded-xl tex-abs-switch border border-white/[0.12] text-[10px] sm:text-xs font-mono-tabular font-bold text-sky-300 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              {settings.speedUnit === 'MPH' ? 'MPH' : 'KM/H'}
            </button>

            <button
              type="button"
              {...instantPointerButton(() => {
                ensureAudio();
                handleUpdateSettings({ muted: !settings.muted });
              })}
              aria-label={settings.muted ? 'Unmute audio' : 'Mute audio'}
              className="min-h-[26px] min-w-[26px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-md sm:rounded-xl tex-abs-switch border border-white/[0.1] text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              {settings.muted ? (
                <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400" />
              )}
            </button>

            <button
              type="button"
              {...instantPointerButton(() => {
                ensureAudio();
                setGarageOpen(true);
              })}
              title="Open Garage & Performance Modifications"
              className={`min-h-[26px] sm:min-h-[38px] px-2 sm:px-3 rounded-md sm:rounded-xl border text-[10.5px] sm:text-xs font-medium flex items-center gap-1 sm:gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                isModdedCar
                  ? 'bg-amber-500/20 border-amber-400/55 text-amber-100 hover:bg-amber-500/30'
                  : 'tex-abs-switch border-white/[0.1] text-slate-200 hover:text-white'
              }`}
            >
              <Wrench className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Garage</span>
            </button>

            <button
              type="button"
              {...instantPointerButton(() => {
                ensureAudio();
                openSettingsTab('ENGINE');
              })}
              className="min-h-[26px] sm:min-h-[38px] px-2 sm:px-3.5 rounded-md sm:rounded-xl tex-abs-switch border border-white/[0.1] text-slate-200 hover:text-white text-[10.5px] sm:text-xs font-medium flex items-center gap-1 sm:gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-sky-400" />
              <span className="hidden sm:inline">Settings</span>
            </button>
          </div>
        </div>
      </header>

      {appMode === 'DRIVE_3D' ? (
        <Drive3DView
          simState={simState}
          drive3dState={drive3dState}
          engineVariant={settings.engineVariant}
          manualControlMode={settings.manualControlMode}
          roadSurface={settings.roadSurface}
          speedUnit={settings.speedUnit}
          ambientTempC={settings.ambientTempC}
          removeSpeedLimiter={settings.removeSpeedLimiter}
          windowCrack={settings.windowCrack}
          mods={settings.mods}
          onOpenGarage={() => {
            ensureAudio();
            setGarageOpen(true);
          }}
          cameraMode={drive3dCameraMode}
          timeOfDay={drive3dTimeOfDay}
          mapId={drive3dMapId}
          steerStyle={drive3dPrefs.steerStyle}
          gyroSensitivity={drive3dPrefs.gyroSensitivity ?? 1.0}
          cameraSettings={drive3dPrefs.cameraSettings}
          steerInput={steerInputUi}
          trafficVehicles={trafficVehiclesRef.current}
          trafficEnabled={trafficEnabled}
          trafficIntensity={trafficIntensity}
          trafficManiacs={trafficManiacs}
          registerRenderCallback={handleRegisterDrive3DRender}
          onSteerChange={handleSteerChange}
          onSteerActiveChange={handleSteerActiveChange}
          onCameraModeChange={(mode: Drive3DCameraMode) =>
            setDrive3dPrefs((prev) => ({ ...prev, cameraMode: mode }))
          }
          onTimeOfDayChange={(tod: Drive3DTimeOfDay) =>
            setDrive3dPrefs((prev) => ({ ...prev, timeOfDay: tod }))
          }
          onMapChange={handleChangeDrive3DMap}
          onTurnOffAllLights={handleTurnOffAllLights}
          onSteerStyleChange={(style: Drive3DSteerStyle) =>
            setDrive3dPrefs((prev) => ({ ...prev, steerStyle: style }))
          }
          onGyroSensitivityChange={(val: number) =>
            setDrive3dPrefs((prev) => ({ ...prev, gyroSensitivity: val }))
          }
          onUpdateCameraSettings={(patch: Partial<Drive3DCameraSettings>) =>
            setDrive3dPrefs((prev) => ({
              ...prev,
              cameraSettings: { ...prev.cameraSettings, ...patch },
            }))
          }
          onResetCameraSettings={() =>
            setDrive3dPrefs((prev) => ({
              ...prev,
              cameraSettings: { ...FACTORY_CAMERA_SETTINGS },
            }))
          }
          onRoadSurfaceChange={handleRoadSurfaceChange}
          onToggleTraffic={() => {
            ensureAudio();
            audioRef.current?.playStalkClick();
            setDrive3dPrefs((prev) => ({ ...prev, trafficEnabled: !prev.trafficEnabled }));
          }}
          onTrafficIntensityChange={(nextIntensity: TrafficIntensity) => {
            ensureAudio();
            audioRef.current?.playStalkClick();
            trafficIntensityRef.current = nextIntensity;
            setDrive3dPrefs((prev) => ({ ...prev, trafficIntensity: nextIntensity }));
            trafficVehiclesRef.current = createInitialTrafficVehicles(drive3dMapIdRef.current, {
              intensity: nextIntensity,
              maniacsPct: trafficManiacsRef.current,
              anchorTrackIdx: drive3dStateRef.current.nearestTrackIdx,
            });
          }}
          onTrafficManiacsChange={(nextPct: number) => {
            ensureAudio();
            audioRef.current?.playStalkClick();
            const clamped = Math.max(0, Math.min(100, Math.round(nextPct)));
            trafficManiacsRef.current = clamped;
            setDrive3dPrefs((prev) => ({ ...prev, trafficManiacs: clamped }));
            applyTrafficManiacRatio(trafficVehiclesRef.current, drive3dMapIdRef.current, clamped);
          }}
          onResetTrack={handleResetDrive3DTrack}
          onThrottleChange={handleThrottleChange}
          onBrakeChange={handleBrakeChange}
          onClutchChange={handleClutchChange}
          onSelectGear={handleSelectGear}
          onPaddleShift={handlePaddleShift}
          onToggleParkingBrake={handleToggleParkingBrake}
          onToggleBrakeHold={handleToggleBrakeHold}
          onInsertKey={handleInsertKey}
          onRemoveKey={handleRemoveKey}
          onSetIgnition={handleSetIgnition}
          onCrankStart={handleCrankStart}
          onCrankEnd={handleCrankEnd}
          onToggleTurn={handleToggleTurn}
          onToggleHazard={handleToggleHazard}
          onSetHeadlightMode={handleSetHeadlightMode}
          onToggleHighBeam={handleToggleHighBeam}
          onToggleFogLights={handleToggleFogLights}
          onJumpStart={handleJumpStart}
          onKickStroke={handleKickStroke}
          onKickLeverPos={handleKickLeverPos}
          onSetChoke={handleSetChoke}
          truckCargoLoad={settings.truckCargoLoad}
          onSetTruckCargo={(load: TruckCargoLoad) => handleUpdateSettings({ truckCargoLoad: load })}
          onSetTruckDriveMode={handleSetTruckDriveMode}
          onSetRetarderStage={handleSetRetarderStage}
          onRebuildEngine={handleRebuildEngine}
          onRefuel={handleRefuel}
          onColdSoak={handleColdSoak}
          onStepWindow={handleStepWindow}
          onOpenTripComputer={() => setTripSheetOpen(true)}
          onOpenAc={() => {
            if (isBike) return;
            ensureAudio();
            setAcSidebarOpen(true);
          }}
          onToggleOdoMode={handleToggleOdoMode}
          onResetTrip={() => handleResetTrip()}
          onToggleSeatbelt={() =>
            applyStateUpdate((s) => ({ ...s, seatbeltFastened: !s.seatbeltFastened }))
          }
          onToggleDoor={handleToggleDoor}
          onResetFuelAvg={handleResetFuelAvg}
          onToggleTcs={handleToggleTcs}
          onToggleEsp={handleToggleEsp}
          onSetTransferCaseMode={handleSetTransferCaseMode}
          onToggleDiffLock={handleToggleDiffLock}
          onToggleBrandMode={handleToggleBrandMode}
          onToggleZeroToHundred={handleToggleZeroToHundred}
          bloomIntensity={settings.bloomIntensity}
          motionBlurIntensity={settings.motionBlurIntensity}
          flashActive={flashActiveUi}
          hornActive={hornActiveUi}
          onFlashStart={handleFlashStart}
          onFlashEnd={handleFlashEnd}
          onHornStart={handleHornStart}
          onHornEnd={handleHornEnd}
          onUpdateSettings={handleUpdateSettings}
        />
      ) : (
      <main
        className={
          isPhoneLandscape
            ? 'flex-1 min-h-0 w-full mx-auto px-1.5 py-1 grid grid-cols-12 grid-rows-[minmax(0,1fr)] gap-1.5 overflow-hidden'
            : 'flex-1 w-full max-w-[1080px] mx-auto px-1.5 sm:px-4 md:pr-14 xl:pr-4 pt-1 sm:pt-3 flex flex-col gap-1 sm:gap-3'
        }
      >
        <div
          className={
            isPhoneLandscape
              ? 'col-span-6 h-full min-h-0 flex flex-col gap-1 overflow-y-auto touch-pan-y no-scrollbar'
              : 'flex flex-col gap-1 sm:gap-3 shrink-0'
          }
        >
        <div
          className={
            isPhoneLandscape
              ? 'w-full grid grid-cols-[96px_minmax(0,1fr)] gap-1 items-stretch shrink-0'
              : 'w-full max-w-[1040px] mx-auto grid grid-cols-[98px_minmax(0,1fr)] sm:grid-cols-[120px_minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_164px] gap-1 sm:gap-2 items-stretch shrink-0'
          }
        >
        {/* INSTRUMENT GAUGE CLUSTER */}
        <div className={isPhoneLandscape ? 'col-span-2 min-w-0' : 'col-span-2 md:col-span-1 min-w-0'}>
          <OptitronCluster
            compact={isPhoneLandscape}
            state={simState}
            engineVariant={settings.engineVariant}
            redlineRpm={specs.redlineRpm}
            speedUnit={settings.speedUnit}
            ambientTempC={settings.ambientTempC}
            bloomIntensity={settings.bloomIntensity}
            motionBlurIntensity={settings.motionBlurIntensity}
            onToggleOdoMode={handleToggleOdoMode}
            onResetTrip={() => handleResetTrip()}
            onToggleSeatbelt={() =>
              applyStateUpdate((s) => ({ ...s, seatbeltFastened: !s.seatbeltFastened }))
            }
            onToggleDoor={handleToggleDoor}
            onToggleTurn={handleToggleTurn}
            onResetFuelAvg={handleResetFuelAvg}
            flashActive={flashActiveUi}
          />
        </div>

        {/* INSTANT CONSUMPTION NEEDLE GAUGE + LIGHT-PURPLE FUEL AVERAGE METER BELOW IT */}
        <div className="col-span-1 min-w-0 flex">
          <FuelEconomyPod
            compact={isPhoneLandscape}
            state={simState}
            speedUnit={settings.speedUnit}
            bloomIntensity={settings.bloomIntensity}
            motionBlurIntensity={settings.motionBlurIntensity}
            onResetFuelAvg={handleResetFuelAvg}
          />
        </div>

        {/* TELEMETRY & QUICK TOOLS + CHASSIS CONSOLE */}
        <div
          className={
            isPhoneLandscape
              ? 'col-span-1 flex flex-col gap-1 min-w-0'
              : 'col-span-1 md:col-span-2 flex flex-col gap-1 sm:gap-2 min-w-0'
          }
        >
        <div className="w-full flex items-stretch gap-1 sm:gap-2 shrink-0">
          <div className="flex-1 min-w-0 rounded-lg sm:rounded-xl tex-console-panel border border-white/[0.08] px-2 py-1 sm:px-2.5 sm:py-2 flex flex-col gap-1 sm:gap-2 text-[10px] sm:text-xs text-slate-400">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 sm:gap-2 font-mono-tabular min-w-0">
                <span className="text-slate-200 font-semibold whitespace-nowrap">
                  {Math.round(simState.rpm)} RPM
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-slate-200 font-semibold whitespace-nowrap">
                  {settings.speedUnit === 'MPH'
                    ? `${Math.round((simState.drivenWheelSpeedKmh ?? simState.speedKmh) * 0.621371)} mph`
                    : `${Math.round(simState.drivenWheelSpeedKmh ?? simState.speedKmh)} km/h`}
                </span>
                {hasTurbo && (
                  <>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span
                      className={`font-semibold whitespace-nowrap ${
                        simState.turboFlutterAmount > 0.2
                          ? 'text-amber-300'
                          : simState.turboBoostPsi > 0.5
                          ? 'text-orange-300'
                          : 'text-sky-300'
                      }`}
                    >
                      {simState.isRunning
                        ? `${simState.turboBoostPsi >= 0 ? '+' : ''}${(simState.turboBoostPsi * 0.0689476).toFixed(2)}b`
                        : hasGlowPlugs
                        ? `Glow ${Math.round(simState.glowPlugTempC)}°`
                        : '0.00b'}
                    </span>
                  </>
                )}
                {fullSpec.isVtec && (
                  <>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span
                      className={`font-semibold whitespace-nowrap ${
                        simState.vtecEngaged ? 'text-red-400' : 'text-slate-400'
                      }`}
                    >
                      {simState.vtecEngaged ? 'VTEC' : 'LowCam'}
                    </span>
                  </>
                )}
                <span aria-hidden="true" className="text-slate-600">·</span>
                <button
                  type="button"
                  {...instantPointerButton(() => openSettingsTab('SERVICE'))}
                  title="Outside Ambient, Cabin Interior & Engine Coolant Temperatures · Tap for Service & Health"
                  className="hover:text-sky-300 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span className="sm:hidden">
                    Out {settings.ambientTempC}° ·{' '}
                    <span
                      className={
                        simState.cabinTempC >= 27
                          ? 'text-amber-300'
                          : simState.cabinTempC <= 15
                          ? 'text-sky-300'
                          : 'text-emerald-300'
                      }
                    >
                      Cab {Math.round(simState.cabinTempC)}°
                    </span>{' '}
                    ·{' '}
                    <span
                      className={
                        simState.coolantTempC >= 107 || simState.engineBoilActive
                          ? 'text-red-400 font-bold'
                          : simState.coolantTempC >= 100
                          ? 'text-amber-300 font-semibold'
                          : ''
                      }
                    >
                      {Math.round(simState.coolantTempC)}°C{simState.engineBoilActive ? '!' : ''}
                    </span>
                  </span>
                  <span className="hidden sm:inline">
                    Out {settings.ambientTempC > 0 ? `+${settings.ambientTempC}` : settings.ambientTempC}°C ·{' '}
                    <span
                      className={
                        simState.cabinTempC >= 27
                          ? 'text-amber-300'
                          : simState.cabinTempC <= 15
                          ? 'text-sky-300'
                          : 'text-emerald-300'
                      }
                    >
                      Cab {simState.cabinTempC.toFixed(1)}°C
                    </span>{' '}
                    ·{' '}
                    <span
                      className={
                        simState.coolantTempC >= 107 || simState.engineBoilActive
                          ? 'text-red-400 font-bold'
                          : simState.coolantTempC >= 100
                          ? 'text-amber-300 font-semibold'
                          : ''
                      }
                    >
                      Cool {Math.round(simState.coolantTempC)}°C{simState.engineBoilActive ? ' BOIL' : ''}
                    </span>
                  </span>
                </button>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span
                  className={`font-semibold whitespace-nowrap ${
                    simState.batteryTooLow || simState.batteryVoltage < 10.9
                      ? 'text-red-400'
                      : simState.batteryVoltage < 11.8
                      ? 'text-amber-300'
                      : simState.batteryVoltage >= 13.5
                      ? 'text-emerald-400'
                      : 'text-slate-300'
                  }`}
                  title="12V Battery & Alternator Voltage"
                >
                  {simState.batteryVoltage.toFixed(1)}V
                </span>
              </div>

              <span
                className={`hidden sm:inline font-medium truncate max-w-[210px] text-right ${
                  simState.engineHealth === 'SEIZED' || simState.engineHealth === 'MONEY_SHIFTED'
                    ? 'text-red-400'
                    : simState.engineHealth === 'OVERHEATED'
                    ? 'text-amber-300'
                    : (!settings.removeSpeedLimiter || (specs.hasTransferCase && simState.transferCaseMode === '4L')) &&
                      simState.speedKmh >= (specs.hasTransferCase && simState.transferCaseMode === '4L' ? Math.min(specs.topSpeedKmh, 68) : specs.topSpeedKmh) - 0.5
                    ? 'text-amber-300'
                    : settings.removeSpeedLimiter && simState.speedKmh > specs.topSpeedKmh
                    ? 'text-red-300'
                    : simState.isCreeping
                    ? 'text-emerald-400'
                    : 'text-slate-300'
                }`}
              >
                {specs.hasTransferCase && simState.transferCaseMode === '4L' && simState.speedKmh >= Math.min(specs.topSpeedKmh, 68) - 0.5
                  ? settings.speedUnit === 'MPH'
                    ? '42 mph 4L Cap'
                    : '68 km/h 4L Cap'
                  : !settings.removeSpeedLimiter && simState.speedKmh >= specs.topSpeedKmh - 0.5
                  ? settings.speedUnit === 'MPH'
                    ? `${Math.round(specs.topSpeedKmh * 0.621371)} mph Limiter`
                    : `${specs.topSpeedKmh} km/h Limiter`
                  : settings.removeSpeedLimiter && simState.speedKmh > specs.topSpeedKmh
                  ? settings.speedUnit === 'MPH'
                    ? `Delimited · ${Math.round(simState.speedKmh * 0.621371)} mph`
                    : `Delimited · ${Math.round(simState.speedKmh)} km/h`
                  : drivetrainStatusText}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  {...instantPointerButton(handleToggleOdoMode)}
                  className="min-h-[24px] sm:min-h-[30px] px-1.5 sm:px-2.5 rounded-md sm:rounded-lg border border-white/[0.08] tex-abs-switch text-[10px] sm:text-xs font-mono-tabular text-slate-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  title="Tap to cycle ODO / Trip A / Trip B"
                >
                  {simState.odoMode === 'ODO'
                    ? `ODO ${Math.floor(simState.odometerKm).toLocaleString()}`
                    : simState.odoMode === 'TRIP A'
                    ? `A ${simState.tripAKm.toFixed(1)}`
                    : `B ${simState.tripBKm.toFixed(1)}`}
                </button>
                {simState.odoMode !== 'ODO' && (
                  <button
                    type="button"
                    {...instantPointerButton(() => handleResetTrip())}
                    aria-label={`Reset ${simState.odoMode}`}
                    title={`Reset ${simState.odoMode} to 0.0 km`}
                    className="min-h-[24px] min-w-[24px] sm:min-h-[30px] sm:min-w-[30px] flex items-center justify-center rounded-md sm:rounded-lg border border-amber-400/35 tex-abs-switch text-amber-300 hover:text-amber-200 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  </button>
                )}
              </div>

              {!isBike && (
              <button
                type="button"
                {...instantPointerButton(() =>
                  applyStateUpdate((s) => ({ ...s, seatbeltFastened: !s.seatbeltFastened }))
                )}
                className={`min-h-[24px] sm:min-h-[30px] px-1.5 sm:px-2.5 rounded-md sm:rounded-lg border text-[10px] sm:text-xs font-mono-tabular transition-colors cursor-pointer whitespace-nowrap ${
                  simState.seatbeltAlarmActive
                    ? 'bg-red-500/20 border-red-400/50 text-red-300 font-semibold'
                    : simState.seatbeltFastened
                    ? 'tex-abs-switch border-emerald-500/35 text-emerald-300'
                    : 'tex-abs-switch border-white/[0.08] text-slate-400 hover:text-slate-200'
                }`}
              >
                {simState.seatbeltFastened ? 'Belt On' : 'Belt Off'}
              </button>
              )}

              <button
                type="button"
                {...instantPointerButton(handleToggleZeroToHundred)}
                className={`min-h-[24px] sm:min-h-[30px] px-1.5 sm:px-2.5 rounded-md sm:rounded-lg border text-[10px] sm:text-xs font-mono-tabular font-semibold flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                  simState.zeroToHundredMode === 'RUNNING'
                    ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                    : simState.zeroToHundredMode === 'ARMED'
                    ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                    : simState.zeroToHundredMode === 'FINISHED'
                    ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                    : 'tex-abs-switch border-white/[0.1] text-slate-300 hover:text-white'
                }`}
                title="Tap to arm or reset 0–100 km/h stopwatch"
              >
                <Timer className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                {simState.zeroToHundredMode === 'IDLE' && <span>0–100</span>}
                {simState.zeroToHundredMode === 'ARMED' && (
                  <span>
                    {simState.zeroToHundredReady ? 'Ready' : 'Stop'}
                  </span>
                )}
                {simState.zeroToHundredMode === 'RUNNING' && (
                  <span>{simState.zeroToHundredTime.toFixed(2)}s</span>
                )}
                {simState.zeroToHundredMode === 'FINISHED' && (
                  <span>
                    {simState.zeroToHundredTime.toFixed(2)}s
                    {simState.zeroToHundredBest !== null &&
                    simState.zeroToHundredBest < simState.zeroToHundredTime - 0.005
                      ? ` · B:${simState.zeroToHundredBest.toFixed(2)}s`
                      : ''}
                  </span>
                )}
              </button>

              {simState.batteryTooLow && simState.jumpStartTimer <= 0 && (
                <button
                  type="button"
                  {...instantPointerButton(handleJumpStart)}
                  className="min-h-[24px] sm:min-h-[30px] px-1.5 sm:px-2.5 rounded-md sm:rounded-lg bg-amber-500/25 border border-amber-400/60 text-amber-200 text-[10px] sm:text-xs font-semibold hover:bg-amber-500/35 transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Zap className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-300" />
                  <span>Jump Start</span>
                </button>
              )}

              {(simState.engineHealth === 'SEIZED' ||
                simState.engineHealth === 'MONEY_SHIFTED') && (
                <button
                  type="button"
                  {...instantPointerButton(handleRebuildEngine)}
                  className="min-h-[24px] sm:min-h-[30px] px-1.5 sm:px-2.5 rounded-md sm:rounded-lg bg-red-500/20 border border-red-400/50 text-red-200 text-[10px] sm:text-[11px] font-medium hover:bg-red-500/30 transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Wrench className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  <span>Rebuild</span>
                </button>
              )}
            </div>
          </div>

          {/* Dedicated Right-Side A/C Sidebar Button on Mobile / Phone Landscape (Hidden on Open-Air Bikes) */}
          {!isBike && (
          <button
            type="button"
            {...instantPointerButton(() => {
              ensureAudio();
              setAcSidebarOpen(true);
            })}
            aria-label="Open A/C & Climate Sidebar"
            className={`${
              isPhoneLandscape ? '' : 'md:hidden'
            } shrink-0 min-w-[44px] px-1.5 py-1 rounded-lg border flex flex-col items-center justify-center gap-0.5 font-mono-tabular cursor-pointer active:scale-95 transition-all ${
              simState.acCompressorEngaged
                ? 'bg-[#0b1915] border-emerald-400/55 text-emerald-200'
                : simState.heaterStatus === 'HEATING' || simState.heaterStatus === 'WARMING'
                ? 'bg-[#1c120b] border-orange-400/55 text-orange-200'
                : 'tex-console-panel border-white/[0.15] text-slate-100'
            }`}
          >
            <span className="text-[9px] text-sky-300 leading-none font-bold">‹</span>
            <span className="text-[10px] font-bold leading-none">A/C</span>
            <span className="text-[8.5px] font-semibold opacity-85 leading-none">
              {simState.acFanSpeed > 0 && (simState.ignition === 'ON' || simState.ignition === 'START')
                ? simState.acSetTempC <= 16.2
                  ? 'COLD'
                  : simState.acSetTempC >= 31.8
                  ? 'HOT'
                  : `${Math.round(simState.acSetTempC)}°`
                : 'OFF'}
            </span>
          </button>
          )}
        </div>

        {/* CHASSIS, 4x4, DIFF LOCK, TERRAIN (DRY/WET/SNOW) & FEATURE CONSOLE */}
        <div className="w-full max-w-[1040px] mx-auto rounded-lg sm:rounded-xl tex-console-panel border border-white/[0.08] p-1.5 sm:p-2 flex flex-col gap-1 sm:gap-1.5 text-[9.5px] sm:text-xs font-mono-tabular shrink-0">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <span className="text-slate-300 font-semibold whitespace-nowrap truncate">
              {fullSpec.hasTransferCase
                ? simState.transferCaseMode === '2H'
                  ? '2WD (2H)'
                  : `4WD (${simState.transferCaseMode})`
                : fullSpec.driveLayout}{' '}
              · {specs.tireSizeLabel} · {specs.diffTypeLabel}
            </span>
            <span
              className={`font-semibold whitespace-nowrap shrink-0 text-[9.5px] sm:text-xs ${
                simState.absActive ? 'text-amber-300' : 'text-slate-400'
              }`}
            >
              {simState.absActive ? 'ABS PULSING' : 'ABS Ready'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
            <div
              className="flex items-center rounded-md sm:rounded-lg bg-black/45 border border-white/[0.08] p-0.5 gap-0.5 shrink-0"
              role="group"
              aria-label="Road surface traction"
            >
              {(['DRY', 'WET', 'SNOW'] as const).map((surf) => {
                const active = settings.roadSurface === surf;
                const label = surf === 'DRY' ? 'Dry' : surf === 'WET' ? 'Wet' : 'Snow';
                return (
                  <button
                    key={surf}
                    type="button"
                    {...instantPointerButton(() => handleRoadSurfaceChange(surf))}
                    className={`min-h-[22px] sm:min-h-[28px] px-1.5 sm:px-2.5 rounded text-[9.5px] sm:text-[10.5px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? surf === 'SNOW'
                          ? 'bg-sky-400/25 text-sky-100 border border-sky-300/45'
                          : surf === 'WET'
                          ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/45'
                          : 'bg-slate-200/20 text-white border border-white/25'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {simState.transmissionType !== 'CVT' && !isBike && (
              <div
                className="flex items-center rounded-md sm:rounded-lg bg-black/45 border border-white/[0.08] p-0.5 gap-0.5 shrink-0"
                role="group"
                aria-label="Shift control mode"
                title="Switch shifter style (Simple H-Gate / Clutch Pedal / + − Paddles)"
              >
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
                      ? settings.manualControlMode === 'PADDLES'
                      : mode.id === 'CLUTCH'
                      ? settings.manualControlMode === 'CLUTCH'
                      : settings.manualControlMode !== 'PADDLES' &&
                        settings.manualControlMode !== 'CLUTCH';
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      {...instantPointerButton(() =>
                        handleUpdateSettings({ manualControlMode: mode.id })
                      )}
                      className={`min-h-[22px] sm:min-h-[28px] px-1.5 sm:px-2.5 rounded text-[9.5px] sm:text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? mode.id === 'CLUTCH'
                            ? 'bg-amber-500/25 text-amber-200 border border-amber-400/55'
                            : 'bg-sky-500/25 text-sky-100 border border-sky-400/55'
                          : 'text-slate-400 hover:text-slate-200 border border-transparent'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            )}

            {fullSpec.hasTransferCase && (
              <div
                className="flex items-center rounded-md sm:rounded-lg bg-black/45 border border-white/[0.08] p-0.5 gap-0.5 shrink-0"
                role="group"
                aria-label="4x4 transfer case"
                title="4x4 Transfer Case: 2H RWD, 4H 4x4 High, 4L 2.72:1 Low Range"
              >
                {(['2H', '4H', '4L'] as const).map((mode) => {
                  const active = simState.transferCaseMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      {...instantPointerButton(() => handleSetTransferCaseMode(mode))}
                      className={`min-h-[22px] sm:min-h-[28px] px-1.5 sm:px-2 rounded text-[9.5px] sm:text-[10.5px] font-bold transition-colors cursor-pointer ${
                        active
                          ? mode === '4L'
                            ? 'bg-amber-500/30 text-amber-200 border border-amber-400/60'
                            : mode === '4H'
                            ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/60'
                            : 'bg-slate-200/20 text-white border border-white/25'
                          : 'text-slate-400 hover:text-slate-200 border border-transparent'
                      }`}
                    >
                      {mode}
                    </button>
                  );
                })}
              </div>
            )}

            {fullSpec.hasDiffLock && (
              <button
                type="button"
                {...instantPointerButton(handleToggleDiffLock)}
                title={fullSpec.diffLockDesc}
                className={`min-h-[24px] sm:min-h-[30px] px-1.5 sm:px-2.5 rounded-md sm:rounded-lg border text-[9.5px] sm:text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  simState.diffLocked
                    ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                    : 'tex-abs-switch border-white/[0.1] text-slate-300 hover:text-white'
                }`}
              >
                {fullSpec.diffLockLabel || 'DIFF LOCK'}
                {simState.diffLocked ? ' ON' : ''}
              </button>
            )}

            <button
              type="button"
              {...instantPointerButton(handleToggleBrandMode)}
              title={fullSpec.brandFeatureDesc}
              className={`min-h-[24px] sm:min-h-[30px] px-1.5 sm:px-2.5 rounded-md sm:rounded-lg border text-[9.5px] sm:text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                simState.brandModeActive
                  ? fullSpec.brandFeatureName === 'SNOW' ||
                    fullSpec.brandFeatureName === 'WINTER' ||
                    fullSpec.brandFeatureName === 'IC SPRAY'
                    ? 'bg-sky-500/25 border-sky-400/60 text-sky-200'
                    : 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                  : 'tex-abs-switch border-white/[0.1] text-slate-300 hover:text-white'
              }`}
            >
              {fullSpec.brandFeatureName}
              {simState.brandModeActive ? ' ON' : ''}
            </button>

            <button
              type="button"
              {...instantPointerButton(() => {
                const nextVal = !settings.removeSpeedLimiter;
                handleUpdateSettings({ removeSpeedLimiter: nextVal });
                pushToast(
                  nextVal
                    ? `Speed Limiter Removed (${fullSpec.id} Delimited)`
                    : `Factory ${specs.topSpeedKmh} km/h Limiter Restored`,
                  nextVal ? 'warn' : 'info'
                );
              })}
              title="Toggle ECU Speed Limiter Removal (lets car & needle surpass dial digits)"
              className={`min-h-[24px] sm:min-h-[30px] px-1.5 sm:px-2.5 rounded-md sm:rounded-lg border text-[9.5px] sm:text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                settings.removeSpeedLimiter
                  ? 'bg-red-500/25 border-red-400/60 text-red-200'
                  : 'tex-abs-switch border-white/[0.1] text-slate-300 hover:text-white'
              }`}
            >
              {settings.removeSpeedLimiter
                ? 'No Limiter'
                : settings.speedUnit === 'MPH'
                ? `Lim ${Math.round(specs.topSpeedKmh * 0.621371)}`
                : `Lim ${specs.topSpeedKmh}`}
            </button>

            <button
              type="button"
              {...instantPointerButton(() => setTripSheetOpen(true))}
              title="Open Odometer & Trip A/B Computer"
              className="min-h-[24px] sm:min-h-[30px] px-1.5 sm:px-2.5 rounded-md sm:rounded-lg border tex-abs-switch border-white/[0.1] text-slate-200 hover:text-white text-[9.5px] sm:text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
            >
              <Gauge className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-sky-400" />
              <span>Trip</span>
            </button>

            {fullSpec.hasTcs && (
              <button
                type="button"
                {...instantPointerButton(handleToggleTcs)}
                className={`min-h-[24px] sm:min-h-[30px] px-1.5 sm:px-2.5 rounded-md sm:rounded-lg border text-[9.5px] sm:text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  simState.tcsActive
                    ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                    : simState.tcsEnabled
                    ? 'tex-abs-switch border-emerald-500/35 text-emerald-300 hover:text-emerald-200'
                    : 'tex-abs-switch border-red-500/35 text-red-300/90 hover:text-red-200'
                }`}
                title="Toggle Traction Control"
              >
                {fullSpec.tcsName || 'TCS'} {simState.tcsEnabled ? 'ON' : 'OFF'}
              </button>
            )}

            {fullSpec.hasEsp && (
              <button
                type="button"
                {...instantPointerButton(handleToggleEsp)}
                className={`min-h-[24px] sm:min-h-[30px] px-1.5 sm:px-2.5 rounded-md sm:rounded-lg border text-[9.5px] sm:text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  simState.espActive
                    ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                    : simState.espEnabled
                    ? 'tex-abs-switch border-sky-500/35 text-sky-300 hover:text-sky-200'
                    : 'tex-abs-switch border-red-500/35 text-red-300/90 hover:text-red-200'
                }`}
                title="Toggle Stability Control"
              >
                {fullSpec.espName || 'ESP'} {simState.espEnabled ? 'ON' : 'OFF'}
              </button>
            )}

            {!fullSpec.hasTcs && !fullSpec.hasEsp && (
              <span className="text-slate-500 whitespace-nowrap shrink-0 px-1">· ABS-Only</span>
            )}
          </div>
        </div>
        </div>
        </div>
        </div>

        {/* ERGONOMIC ANDROID, PHONE LANDSCAPE & DESKTOP DRIVING DECK */}
        <div
          className={
            isPhoneLandscape
              ? 'col-span-6 h-full min-h-0 flex flex-col overflow-hidden'
              : 'shrink-0'
          }
        >
        <DrivingControls
          isPhoneLandscape={isPhoneLandscape}
          state={simState}
          engineVariant={settings.engineVariant}
          manualControlMode={settings.manualControlMode}
          truckCargoLoad={settings.truckCargoLoad}
          onInsertKey={handleInsertKey}
          onRemoveKey={handleRemoveKey}
          onSetIgnition={handleSetIgnition}
          onCrankStart={handleCrankStart}
          onCrankEnd={handleCrankEnd}
          onKickStroke={handleKickStroke}
          onKickLeverPos={handleKickLeverPos}
          onSetChoke={handleSetChoke}
          onSelectGear={handleSelectGear}
          onPaddleShift={handlePaddleShift}
          onThrottleChange={handleThrottleChange}
          onBrakeChange={handleBrakeChange}
          onClutchChange={handleClutchChange}
          onToggleBrakeHold={handleToggleBrakeHold}
          onToggleParkingBrake={handleToggleParkingBrake}
          onToggleDoor={handleToggleDoor}
          onSetHeadlightMode={handleSetHeadlightMode}
          onToggleHighBeam={handleToggleHighBeam}
          onToggleFogLights={handleToggleFogLights}
          onToggleTurn={handleToggleTurn}
          onToggleHazard={handleToggleHazard}
          onJumpStart={handleJumpStart}
          onSetTruckCargo={(load) => handleUpdateSettings({ truckCargoLoad: load })}
          onSetTruckDriveMode={handleSetTruckDriveMode}
          onSetRetarderStage={handleSetRetarderStage}
        />
        </div>

        {/* COMPACT TIRE + EXHAUST + WINDOW PREVIEW STRIPS (Hidden in compact phone landscape so driving deck fits cleanly without scroll) */}
        {!isPhoneLandscape && (
          <div className={`w-full max-w-[1040px] mx-auto grid ${isBike ? 'grid-cols-2' : 'grid-cols-3'} gap-1 sm:gap-2.5 shrink-0`}>
            <TirePreviewWidget
              state={simState}
              engineVariant={settings.engineVariant}
              roadSurface={settings.roadSurface}
            />
            <ExhaustSmokeWidget
              state={simState}
              engineVariant={settings.engineVariant}
              ambientTempC={settings.ambientTempC}
              mods={settings.mods}
              crackleFlamePulse={exhaustFlamePulse}
            />
            {!isBike && (
              <WindowPreviewWidget
                state={simState}
                engineVariant={settings.engineVariant}
                ambientTempC={settings.ambientTempC}
                roadSurface={settings.roadSurface}
                windowTarget={settings.windowCrack}
                onSetWindowTarget={handleSetWindowTarget}
                onStepWindow={handleStepWindow}
              />
            )}
          </div>
        )}
      </main>
      )}

      {/* SWIPEABLE RIGHT-EDGE A/C & CLIMATE CONTROL SIDEBAR (Hidden on Open-Air Bikes) */}
      {!isBike && (
      <ClimateSidebar
        isOpen={acSidebarOpen}
        onOpen={() => {
          ensureAudio();
          setAcSidebarOpen(true);
        }}
        onClose={() => setAcSidebarOpen(false)}
        state={simState}
        engineVariant={settings.engineVariant}
        ambientTempC={settings.ambientTempC}
        onToggleAc={handleToggleAc}
        onToggleAuto={handleToggleAcAuto}
        onStepTemp={handleStepAcTemp}
        onSetTempExact={handleSetAcTempExact}
        onStepFan={handleStepAcFan}
        onSetFanExact={handleSetAcFanExact}
        onCycleVentMode={handleCycleAcVentMode}
        onSetVentMode={handleSetAcVentMode}
        onSetFrontDefrost={handleSetFrontDefrost}
        onToggleRearDefrost={handleToggleRearDefrost}
        onToggleRecirc={handleToggleAcRecirc}
        onSetRecircExact={handleSetAcRecircExact}
        onToggleOutsideTemp={handleToggleAcOutsideTemp}
        onTurnOff={handleTurnAcOff}
        onMaxAc={handleMaxAc}
      />
      )}

      {/* SETTINGS DRAWER / MODAL */}
      <SettingsSheet
        isOpen={settingsOpen}
        initialTab={settingsInitialTab}
        onClose={() => setSettingsOpen(false)}
        onOpenGarage={() => {
          ensureAudio();
          setGarageOpen(true);
        }}
        settings={settings}
        state={simState}
        currentProfile={{ v: 1, settings, drive3d: drive3dPrefs }}
        hasCustomDefault={hasCustomDefault}
        onUpdateSettings={handleUpdateSettings}
        onColdSoak={handleColdSoak}
        onRefuel={handleRefuel}
        onRebuildEngine={handleRebuildEngine}
        onJumpStart={handleJumpStart}
        onToggleDoor={handleToggleDoor}
        onToggleSeatbelt={() =>
          applyStateUpdate((s) => ({ ...s, seatbeltFastened: !s.seatbeltFastened }))
        }
        onPreviewBuzzer={handlePreviewBuzzer}
        onSaveCurrentAsDefault={handleSaveCurrentAsDefault}
        onRestoreCustomDefault={handleRestoreCustomDefault}
        onResetFactoryDefaults={handleResetFactoryDefaults}
        onImportSetup={handleImportSetup}
      />

      {/* GARAGE & MODIFICATIONS WORKSHOP MODAL */}
      <GarageSheet
        isOpen={garageOpen}
        onClose={() => setGarageOpen(false)}
        engineVariant={settings.engineVariant}
        transmissionOverride={settings.transmissionOverride}
        mods={settings.mods ?? DEFAULT_GARAGE_MODS}
        onUpdateMods={(nextMods: GarageMods) => handleUpdateSettings({ mods: nextMods })}
        onResetStock={() => handleUpdateSettings({ mods: { ...DEFAULT_GARAGE_MODS } })}
        onToast={(msg, tone) => pushToast(msg, tone)}
      />

      {/* ODOMETER & TRIP COMPUTER MODAL */}
      <TripComputerSheet
        isOpen={tripSheetOpen}
        onClose={() => setTripSheetOpen(false)}
        engineVariant={settings.engineVariant}
        state={simState}
        onSetOdoMode={handleSetOdoMode}
        onResetTrip={handleResetTrip}
        onResetService={handleResetService}
        onResetFactoryOdo={handleResetFactoryOdo}
      />
    </div>
  );
}
