import {
  AppMode,
  Drive3DCameraMode,
  Drive3DCameraSettings,
  Drive3DMapId,
  Drive3DPreferences,
  Drive3DSteerStyle,
  Drive3DTimeOfDay,
} from '../types/drive3d';
import {
  AudioMixerSettings,
  AudioOutputProfile,
  BuzzerSettings,
  DEFAULT_AUDIO_MIXER_SETTINGS,
  DEFAULT_BUZZER_SETTINGS,
  DEFAULT_GARAGE_MODS,
  DEFAULT_MECHANICAL_CONDITION,
  EngineVariant,
  ManualControlMode,
  MechanicalConditionSettings,
  RoadSurface,
  SimulatorSettings,
  SpeedUnit,
  TRUCK_CARGO_PRESETS,
  TransmissionOverride,
  TruckCargoLoad,
} from '../types/simulator';
import { sanitizeGarageMods } from '../engine/garageMods';

export const ACTIVE_PROFILE_STORAGE_KEY = 'premio-app-profile-v1';
export const CUSTOM_DEFAULT_STORAGE_KEY = 'premio-custom-default-v1';

// Legacy keys kept in sync for backward compatibility
export const BUZZER_STORAGE_KEY = 'premio-buzzer-settings-v1';
export const AUDIO_STORAGE_KEY = 'premio-audio-settings-v1';
export const SPEED_UNIT_STORAGE_KEY = 'premio-speed-unit-v1';
export const CAM_SETTINGS_STORAGE_KEY = 'drive3d-camera-settings-v1';

const VALID_ENGINE_VARIANTS: ReadonlySet<EngineVariant> = new Set([
  '1ZZ-FE',
  '1ZZ-FE-4WD',
  '1NZ-FE',
  '2NZ-FE',
  '1AZ-FSE',
  '2JZ-GTE',
  '2.0-TDI',
  'B16B-VTEC',
  'F20C-VTEC',
  'COYOTE-V8',
  'M156-V8',
  'POWERSTROKE-V8',
  'VR38-V6TT',
  'S54-I6',
  'EJ257-BOXER',
  '13B-ROTARY',
  '1LR-V10',
  'F140-V12',
  'ACTROS-OM471',
  'VOLVO-D16',
  'SCANIA-V8',
  'CUMMINS-ISX',
  'MAN-TGX-D26',
  'CD70-SINGLE',
  'HARLEY-VTWIN',
  'HAYABUSA-1340',
  'R1-CROSSPLANE',
  'NINJA-ZX10R',
  'DUCATI-V4',
]);

export const FACTORY_CAMERA_SETTINGS: Drive3DCameraSettings = {
  fovOffset: 0,
  seatZOffset: 0,
  seatYOffset: 0,
  lookPitchDeg: 0,
  chaseDistScale: 1,
};

export const FACTORY_SIMULATOR_SETTINGS: SimulatorSettings = {
  ambientTempC: 18,
  volume: 0.85,
  muted: false,
  audioOutputProfile: 'BALANCED',
  audioMix: { ...DEFAULT_AUDIO_MIXER_SETTINGS },
  windowCrack: 0.22,
  hapticsEnabled: true,
  allowMoneyShift: true,
  engineVariant: '1ZZ-FE',
  transmissionOverride: 'STOCK',
  manualControlMode: 'H_GATE',
  truckCargoLoad: 'BOBTAIL',
  removeSpeedLimiter: false,
  speedUnit: 'KMH',
  roadSurface: 'DRY',
  bloomIntensity: 1.25,
  motionBlurIntensity: 1.3,
  buzzers: {
    volume: DEFAULT_BUZZER_SETTINGS.volume,
    keyReminder: { ...DEFAULT_BUZZER_SETTINGS.keyReminder },
    reverse: { ...DEFAULT_BUZZER_SETTINGS.reverse },
    seatbelt: { ...DEFAULT_BUZZER_SETTINGS.seatbelt },
    lightsOn: { ...DEFAULT_BUZZER_SETTINGS.lightsOn },
    moneyShift: { ...DEFAULT_BUZZER_SETTINGS.moneyShift },
  },
  service: { ...DEFAULT_MECHANICAL_CONDITION },
  mods: { ...DEFAULT_GARAGE_MODS },
};

export const FACTORY_DRIVE3D_PREFS: Drive3DPreferences = {
  appMode: 'COCKPIT',
  cameraMode: 'CABIN',
  timeOfDay: 'DAY',
  trafficEnabled: true,
  trafficIntensity: 'NORMAL',
  trafficManiacs: 25,
  steerStyle: 'WHEEL',
  gyroSensitivity: 1.0,
  mapId: 'CIRCUIT',
  cameraSettings: { ...FACTORY_CAMERA_SETTINGS },
};

export interface PersistedAppProfile {
  v: 1;
  settings: SimulatorSettings;
  drive3d: Drive3DPreferences;
}

export function getFactoryProfile(): PersistedAppProfile {
  return sanitizeProfile({
    v: 1,
    settings: FACTORY_SIMULATOR_SETTINGS,
    drive3d: FACTORY_DRIVE3D_PREFS,
  });
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val)
    ? Math.max(min, Math.min(max, val))
    : fallback;
}

function boolVal(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

function asObj(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

export function sanitizeCameraSettings(raw: unknown): Drive3DCameraSettings {
  const obj = asObj(raw);
  return {
    fovOffset: clampNum(obj.fovOffset, -16, 22, FACTORY_CAMERA_SETTINGS.fovOffset),
    seatZOffset: clampNum(obj.seatZOffset, -0.18, 0.28, FACTORY_CAMERA_SETTINGS.seatZOffset),
    seatYOffset: clampNum(obj.seatYOffset, -0.1, 0.28, FACTORY_CAMERA_SETTINGS.seatYOffset),
    lookPitchDeg: clampNum(obj.lookPitchDeg, -18, 12, FACTORY_CAMERA_SETTINGS.lookPitchDeg),
    chaseDistScale: clampNum(
      obj.chaseDistScale,
      0.75,
      1.45,
      FACTORY_CAMERA_SETTINGS.chaseDistScale
    ),
  };
}

export function sanitizeBuzzerSettings(raw: unknown): BuzzerSettings {
  const obj = asObj(raw);
  const kr = asObj(obj.keyReminder);
  const rev = asObj(obj.reverse);
  const sb = asObj(obj.seatbelt);
  const lo = asObj(obj.lightsOn);
  const ms = asObj(obj.moneyShift);

  return {
    volume: clampNum(obj.volume, 0, 1, DEFAULT_BUZZER_SETTINGS.volume),
    keyReminder: {
      durationSec: clampNum(
        kr.durationSec,
        0.05,
        0.5,
        DEFAULT_BUZZER_SETTINGS.keyReminder.durationSec
      ),
      pairGapSec: clampNum(
        kr.pairGapSec,
        0.05,
        0.35,
        DEFAULT_BUZZER_SETTINGS.keyReminder.pairGapSec
      ),
      delaySec: clampNum(kr.delaySec, 0.2, 1.8, DEFAULT_BUZZER_SETTINGS.keyReminder.delaySec),
      toneHz: clampNum(kr.toneHz, 800, 3600, DEFAULT_BUZZER_SETTINGS.keyReminder.toneHz),
    },
    reverse: {
      durationSec: clampNum(rev.durationSec, 0.1, 0.8, DEFAULT_BUZZER_SETTINGS.reverse.durationSec),
      delaySec: clampNum(rev.delaySec, 0.08, 1.2, DEFAULT_BUZZER_SETTINGS.reverse.delaySec),
      toneHz: clampNum(rev.toneHz, 800, 3600, DEFAULT_BUZZER_SETTINGS.reverse.toneHz),
    },
    seatbelt: {
      durationSec: clampNum(sb.durationSec, 0.2, 1.2, DEFAULT_BUZZER_SETTINGS.seatbelt.durationSec),
      delaySec: clampNum(sb.delaySec, 0.1, 0.8, DEFAULT_BUZZER_SETTINGS.seatbelt.delaySec),
      toneHz: clampNum(sb.toneHz, 800, 3600, DEFAULT_BUZZER_SETTINGS.seatbelt.toneHz),
    },
    lightsOn: {
      toneHz: clampNum(lo.toneHz, 800, 3600, DEFAULT_BUZZER_SETTINGS.lightsOn.toneHz),
    },
    moneyShift: {
      enabled: boolVal(ms.enabled, DEFAULT_BUZZER_SETTINGS.moneyShift.enabled),
      toneHz: clampNum(ms.toneHz, 800, 3600, DEFAULT_BUZZER_SETTINGS.moneyShift.toneHz),
    },
  };
}

export function sanitizeAudioMixerSettings(raw: unknown): AudioMixerSettings {
  const obj = asObj(raw);
  return {
    engine: clampNum(obj.engine, 0, 1.5, DEFAULT_AUDIO_MIXER_SETTINGS.engine),
    starter: clampNum(obj.starter, 0, 1.5, DEFAULT_AUDIO_MIXER_SETTINGS.starter),
    turbo: clampNum(obj.turbo, 0, 1.5, DEFAULT_AUDIO_MIXER_SETTINGS.turbo),
    tiresAndWind: clampNum(obj.tiresAndWind, 0, 1.5, DEFAULT_AUDIO_MIXER_SETTINGS.tiresAndWind),
    hvac: clampNum(obj.hvac, 0, 1.5, DEFAULT_AUDIO_MIXER_SETTINGS.hvac),
    mechanical: clampNum(obj.mechanical, 0, 1.5, DEFAULT_AUDIO_MIXER_SETTINGS.mechanical),
  };
}

export function sanitizeMechanicalCondition(raw: unknown): MechanicalConditionSettings {
  const obj = asObj(raw);
  const roundCond = (v: unknown, fb: number) => Math.round(clampNum(v, 0, 1, fb) * 1000) / 1000;
  return {
    gradualWearEnabled: boolVal(
      obj.gradualWearEnabled,
      DEFAULT_MECHANICAL_CONDITION.gradualWearEnabled
    ),
    oilCondition: roundCond(obj.oilCondition, DEFAULT_MECHANICAL_CONDITION.oilCondition),
    oilLevel: roundCond(obj.oilLevel, DEFAULT_MECHANICAL_CONDITION.oilLevel),
    coolantLevel: roundCond(obj.coolantLevel, DEFAULT_MECHANICAL_CONDITION.coolantLevel),
    coolingSystemHealth: roundCond(
      obj.coolingSystemHealth,
      DEFAULT_MECHANICAL_CONDITION.coolingSystemHealth
    ),
    airFilterHealth: roundCond(obj.airFilterHealth, DEFAULT_MECHANICAL_CONDITION.airFilterHealth),
    ignitionHealth: roundCond(obj.ignitionHealth, DEFAULT_MECHANICAL_CONDITION.ignitionHealth),
    idleValveHealth: roundCond(obj.idleValveHealth, DEFAULT_MECHANICAL_CONDITION.idleValveHealth),
    fuelSystemHealth: roundCond(obj.fuelSystemHealth, DEFAULT_MECHANICAL_CONDITION.fuelSystemHealth),
    transFluidCondition: roundCond(
      obj.transFluidCondition,
      DEFAULT_MECHANICAL_CONDITION.transFluidCondition
    ),
    transFluidLevel: roundCond(obj.transFluidLevel, DEFAULT_MECHANICAL_CONDITION.transFluidLevel),
    transClutchHealth: roundCond(
      obj.transClutchHealth,
      DEFAULT_MECHANICAL_CONDITION.transClutchHealth
    ),
    transSynchroHealth: roundCond(
      obj.transSynchroHealth,
      DEFAULT_MECHANICAL_CONDITION.transSynchroHealth
    ),
  };
}

export function sanitizeSimulatorSettings(raw: unknown): SimulatorSettings {
  const obj = asObj(raw);
  const prof = obj.audioOutputProfile;
  const audioOutputProfile: AudioOutputProfile =
    prof === 'HEADPHONES' ||
    prof === 'PHONE_SPEAKERS' ||
    prof === 'LAPTOP_SPEAKERS' ||
    prof === 'BALANCED'
      ? prof
      : FACTORY_SIMULATOR_SETTINGS.audioOutputProfile;

  const ev = obj.engineVariant;
  const engineVariant: EngineVariant =
    typeof ev === 'string' && VALID_ENGINE_VARIANTS.has(ev as EngineVariant)
      ? (ev as EngineVariant)
      : FACTORY_SIMULATOR_SETTINGS.engineVariant;

  const tx = obj.transmissionOverride;
  const transmissionOverride: TransmissionOverride =
    tx === 'STOCK' || tx === '5MT' || tx === '6MT' || tx === 'DSG6' || tx === '6AT'
      ? tx
      : FACTORY_SIMULATOR_SETTINGS.transmissionOverride;

  const mc = obj.manualControlMode;
  const manualControlMode: ManualControlMode =
    mc === 'H_GATE' || mc === 'CLUTCH' || mc === 'PADDLES'
      ? mc
      : FACTORY_SIMULATOR_SETTINGS.manualControlMode;

  const tcl = obj.truckCargoLoad;
  const truckCargoLoad: TruckCargoLoad =
    typeof tcl === 'string' && tcl in TRUCK_CARGO_PRESETS
      ? (tcl as TruckCargoLoad)
      : FACTORY_SIMULATOR_SETTINGS.truckCargoLoad;

  const su = obj.speedUnit;
  const speedUnit: SpeedUnit = su === 'MPH' || su === 'KMH' ? su : FACTORY_SIMULATOR_SETTINGS.speedUnit;

  const rs = obj.roadSurface;
  const roadSurface: RoadSurface =
    rs === 'DRY' || rs === 'WET' || rs === 'SNOW' ? rs : FACTORY_SIMULATOR_SETTINGS.roadSurface;

  return {
    ambientTempC: Math.round(clampNum(obj.ambientTempC, -50, 45, FACTORY_SIMULATOR_SETTINGS.ambientTempC)),
    volume: clampNum(obj.volume, 0, 1, FACTORY_SIMULATOR_SETTINGS.volume),
    muted: boolVal(obj.muted, FACTORY_SIMULATOR_SETTINGS.muted),
    audioOutputProfile,
    audioMix: sanitizeAudioMixerSettings(obj.audioMix),
    windowCrack:
      Math.round(clampNum(obj.windowCrack, 0, 1, FACTORY_SIMULATOR_SETTINGS.windowCrack) * 100) / 100,
    hapticsEnabled: boolVal(obj.hapticsEnabled, FACTORY_SIMULATOR_SETTINGS.hapticsEnabled),
    allowMoneyShift: boolVal(obj.allowMoneyShift, FACTORY_SIMULATOR_SETTINGS.allowMoneyShift),
    engineVariant,
    transmissionOverride,
    manualControlMode,
    truckCargoLoad,
    removeSpeedLimiter: boolVal(obj.removeSpeedLimiter, FACTORY_SIMULATOR_SETTINGS.removeSpeedLimiter),
    speedUnit,
    roadSurface,
    bloomIntensity:
      Math.round(
        clampNum(obj.bloomIntensity, 0, 2.5, FACTORY_SIMULATOR_SETTINGS.bloomIntensity) * 100
      ) / 100,
    motionBlurIntensity:
      Math.round(
        clampNum(
          obj.motionBlurIntensity,
          0,
          2.5,
          FACTORY_SIMULATOR_SETTINGS.motionBlurIntensity
        ) * 100
      ) / 100,
    buzzers: sanitizeBuzzerSettings(obj.buzzers),
    service: sanitizeMechanicalCondition(obj.service),
    mods: sanitizeGarageMods(obj.mods),
  };
}

export function sanitizeDrive3DPrefs(raw: unknown): Drive3DPreferences {
  const obj = asObj(raw);
  const am = obj.appMode;
  const appMode: AppMode = am === 'COCKPIT' || am === 'DRIVE_3D' ? am : FACTORY_DRIVE3D_PREFS.appMode;

  const cm = obj.cameraMode;
  const cameraMode: Drive3DCameraMode =
    cm === 'CABIN' || cm === 'HOOD' || cm === 'CHASE' || cm === 'ENGINE_BAY'
      ? cm
      : FACTORY_DRIVE3D_PREFS.cameraMode;

  const tod = obj.timeOfDay;
  const timeOfDay: Drive3DTimeOfDay =
    tod === 'DAY' || tod === 'DUSK' || tod === 'NIGHT' ? tod : FACTORY_DRIVE3D_PREFS.timeOfDay;

  const ss = obj.steerStyle;
  const steerStyle: Drive3DSteerStyle =
    ss === 'WHEEL' || ss === 'BUTTONS' || ss === 'GYRO' ? ss : FACTORY_DRIVE3D_PREFS.steerStyle;
  const gyroSensitivity = clampNum(obj.gyroSensitivity, 0.5, 2.0, 1.0);

  const mp = obj.mapId;
  const mapId: Drive3DMapId =
    mp === 'CIRCUIT' || mp === 'MOUNTAIN' || mp === 'HIGHWAY' || mp === 'DRAG_STRIP'
      ? mp
      : FACTORY_DRIVE3D_PREFS.mapId;

  const ti = obj.trafficIntensity;
  const trafficIntensity =
    ti === 'LOW' || ti === 'NORMAL' || ti === 'HEAVY' || ti === 'RUSH'
      ? ti
      : FACTORY_DRIVE3D_PREFS.trafficIntensity;

  return {
    appMode,
    cameraMode,
    timeOfDay,
    trafficEnabled: boolVal(obj.trafficEnabled, FACTORY_DRIVE3D_PREFS.trafficEnabled),
    trafficIntensity,
    trafficManiacs: Math.round(clampNum(obj.trafficManiacs, 0, 100, FACTORY_DRIVE3D_PREFS.trafficManiacs)),
    steerStyle,
    gyroSensitivity,
    mapId,
    cameraSettings: sanitizeCameraSettings(obj.cameraSettings),
  };
}

export function sanitizeProfile(raw: unknown): PersistedAppProfile {
  const obj = asObj(raw);
  return {
    v: 1,
    settings: sanitizeSimulatorSettings(obj.settings),
    drive3d: sanitizeDrive3DPrefs(obj.drive3d),
  };
}

function safeGetItem(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSetItem(key: string, val: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, val);
    }
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function loadLegacyMigratedProfile(): PersistedAppProfile | null {
  const rawAudio = safeGetItem(AUDIO_STORAGE_KEY);
  const rawBuzzer = safeGetItem(BUZZER_STORAGE_KEY);
  const rawUnit = safeGetItem(SPEED_UNIT_STORAGE_KEY);
  const rawCam = safeGetItem(CAM_SETTINGS_STORAGE_KEY);

  if (!rawAudio && !rawBuzzer && !rawUnit && !rawCam) {
    return null;
  }

  let audioObj: Record<string, unknown> = {};
  let buzzerObj: Record<string, unknown> = {};
  let camObj: Record<string, unknown> = {};
  try {
    if (rawAudio) audioObj = asObj(JSON.parse(rawAudio));
  } catch {
    // Ignore malformed legacy entry
  }
  try {
    if (rawBuzzer) buzzerObj = asObj(JSON.parse(rawBuzzer));
  } catch {
    // Ignore
  }
  try {
    if (rawCam) camObj = asObj(JSON.parse(rawCam));
  } catch {
    // Ignore
  }

  return sanitizeProfile({
    v: 1,
    settings: {
      ...FACTORY_SIMULATOR_SETTINGS,
      volume: audioObj.volume,
      muted: audioObj.muted,
      audioOutputProfile: audioObj.audioOutputProfile,
      audioMix: audioObj.audioMix,
      speedUnit: rawUnit === 'MPH' ? 'MPH' : 'KMH',
      buzzers: rawBuzzer ? buzzerObj : FACTORY_SIMULATOR_SETTINGS.buzzers,
    },
    drive3d: {
      ...FACTORY_DRIVE3D_PREFS,
      cameraSettings: camObj,
    },
  });
}

function syncLegacyKeys(profile: PersistedAppProfile): void {
  safeSetItem(BUZZER_STORAGE_KEY, JSON.stringify(profile.settings.buzzers));
  safeSetItem(SPEED_UNIT_STORAGE_KEY, profile.settings.speedUnit);
  safeSetItem(
    AUDIO_STORAGE_KEY,
    JSON.stringify({
      volume: profile.settings.volume,
      muted: profile.settings.muted,
      audioOutputProfile: profile.settings.audioOutputProfile,
      audioMix: profile.settings.audioMix,
    })
  );
  safeSetItem(CAM_SETTINGS_STORAGE_KEY, JSON.stringify(profile.drive3d.cameraSettings));
}

export function saveActiveProfile(profile: PersistedAppProfile): void {
  const clean = sanitizeProfile(profile);
  safeSetItem(ACTIVE_PROFILE_STORAGE_KEY, JSON.stringify(clean));
  syncLegacyKeys(clean);
}

export function saveCustomDefaultProfile(profile: PersistedAppProfile): void {
  const clean = sanitizeProfile(profile);
  safeSetItem(CUSTOM_DEFAULT_STORAGE_KEY, JSON.stringify(clean));
  saveActiveProfile(clean);
}

export function hasCustomDefaultProfile(): boolean {
  return safeGetItem(CUSTOM_DEFAULT_STORAGE_KEY) !== null;
}

export function loadCustomDefaultProfile(): PersistedAppProfile | null {
  const raw = safeGetItem(CUSTOM_DEFAULT_STORAGE_KEY);
  if (!raw) return null;
  try {
    return sanitizeProfile(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function clearCustomDefaultProfile(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(CUSTOM_DEFAULT_STORAGE_KEY);
    }
  } catch {
    // Ignore
  }
}

// Compute minimal diff object against factory defaults so Setup Links & Setup Codes stay compact
function diffAgainstFactory(
  cur: Record<string, unknown>,
  base: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(cur)) {
    const cv = cur[key];
    const bv = base[key];
    if (
      cv &&
      typeof cv === 'object' &&
      !Array.isArray(cv) &&
      bv &&
      typeof bv === 'object' &&
      !Array.isArray(bv)
    ) {
      const sub = diffAgainstFactory(cv as Record<string, unknown>, bv as Record<string, unknown>);
      if (Object.keys(sub).length > 0) {
        out[key] = sub;
      }
    } else if (cv !== bv) {
      out[key] = cv;
    }
  }
  return out;
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(token: string): string {
  const norm = token.replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
  const binary = atob(norm + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function deepMergeWithFactory(
  factory: Record<string, unknown>,
  patch: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...factory };
  for (const key of Object.keys(patch)) {
    const pv = patch[key];
    const fv = factory[key];
    if (
      pv &&
      typeof pv === 'object' &&
      !Array.isArray(pv) &&
      fv &&
      typeof fv === 'object' &&
      !Array.isArray(fv)
    ) {
      out[key] = deepMergeWithFactory(fv as Record<string, unknown>, pv as Record<string, unknown>);
    } else if (pv !== undefined) {
      out[key] = pv;
    }
  }
  return out;
}

export function encodeSetupPayload(profile: PersistedAppProfile): string {
  const clean = sanitizeProfile(profile);
  const factory = getFactoryProfile();
  const compact = {
    v: 1,
    settings: diffAgainstFactory(
      clean.settings as unknown as Record<string, unknown>,
      factory.settings as unknown as Record<string, unknown>
    ),
    drive3d: diffAgainstFactory(
      clean.drive3d as unknown as Record<string, unknown>,
      factory.drive3d as unknown as Record<string, unknown>
    ),
  };
  return `PREMIO1_${toBase64Url(JSON.stringify(compact))}`;
}

export function decodeSetupPayload(rawInput: string): PersistedAppProfile | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  let token = trimmed;

  // Accept full URL containing ?setup=... or #setup=...
  if (trimmed.includes('://') || trimmed.includes('setup=')) {
    try {
      const url = new URL(trimmed, 'https://localhost');
      const qp = url.searchParams.get('setup');
      if (qp) {
        token = qp;
      } else if (url.hash.includes('setup=')) {
        const hp = new URLSearchParams(url.hash.replace(/^#/, ''));
        token = hp.get('setup') ?? trimmed;
      }
    } catch {
      const m = trimmed.match(/[?&#]setup=([^&#\s]+)/);
      if (m?.[1]) token = decodeURIComponent(m[1]);
    }
  }

  // Strip optional PREMIO1_ / PREMIO1: prefix
  if (token.startsWith('PREMIO1_') || token.startsWith('PREMIO1:')) {
    token = token.slice(8);
  }

  let parsed: unknown = null;
  if (token.startsWith('{')) {
    try {
      parsed = JSON.parse(token);
    } catch {
      return null;
    }
  } else {
    try {
      parsed = JSON.parse(fromBase64Url(token));
    } catch {
      return null;
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const factory = getFactoryProfile();
  const obj = parsed as Record<string, unknown>;
  const merged = deepMergeWithFactory(
    factory as unknown as Record<string, unknown>,
    obj
  );
  return sanitizeProfile(merged);
}

export function buildSetupShareUrl(profile: PersistedAppProfile): string {
  const code = encodeSetupPayload(profile);
  if (typeof window === 'undefined') {
    return `?setup=${encodeURIComponent(code)}`;
  }
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('setup', code);
    return url.toString();
  } catch {
    return `${window.location.origin}${window.location.pathname}?setup=${encodeURIComponent(code)}`;
  }
}

export function loadInitialProfile(): {
  profile: PersistedAppProfile;
  importedFromLink: boolean;
} {
  // 1. Check URL ?setup= or #setup= for cross-phone setup transfer
  if (typeof window !== 'undefined') {
    try {
      const url = new URL(window.location.href);
      let setupToken = url.searchParams.get('setup');
      let fromHash = false;
      if (!setupToken && url.hash.includes('setup=')) {
        const hp = new URLSearchParams(url.hash.replace(/^#/, ''));
        setupToken = hp.get('setup');
        fromHash = true;
      }

      if (setupToken) {
        const imported = decodeSetupPayload(setupToken);
        if (imported) {
          saveCustomDefaultProfile(imported);
          // Clean ?setup param without reloading page
          try {
            if (fromHash) {
              const hp = new URLSearchParams(url.hash.replace(/^#/, ''));
              hp.delete('setup');
              const remaining = hp.toString();
              url.hash = remaining ? `#${remaining}` : '';
            } else {
              url.searchParams.delete('setup');
            }
            window.history.replaceState(null, '', url.toString());
          } catch {
            // Ignore history restrictions inside sandboxed iframes
          }
          return { profile: imported, importedFromLink: true };
        }
      }
    } catch {
      // Ignore invalid URL access
    }
  }

  // 2. Load active persisted profile (auto-saved on every user tweak)
  const rawActive = safeGetItem(ACTIVE_PROFILE_STORAGE_KEY);
  if (rawActive) {
    try {
      const parsed = sanitizeProfile(JSON.parse(rawActive));
      return { profile: parsed, importedFromLink: false };
    } catch {
      // Fall through to custom default / migration
    }
  }

  // 3. Fall back to user's saved Custom Default if active profile wasn't written yet
  const customDefault = loadCustomDefaultProfile();
  if (customDefault) {
    saveActiveProfile(customDefault);
    return { profile: customDefault, importedFromLink: false };
  }

  // 4. Migrate any legacy v1 audio/buzzer/unit/camera keys cleanly
  const migrated = loadLegacyMigratedProfile();
  if (migrated) {
    saveActiveProfile(migrated);
    return { profile: migrated, importedFromLink: false };
  }

  // 5. Factory defaults on fresh device
  const factory = getFactoryProfile();
  saveActiveProfile(factory);
  return { profile: factory, importedFromLink: false };
}
