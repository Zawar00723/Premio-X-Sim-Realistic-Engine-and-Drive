import React, { useEffect, useState } from 'react';
import {
  Bell,
  BookmarkCheck,
  Car,
  Check,
  Copy,
  Droplets,
  Flame,
  Headphones,
  Laptop,
  Link2,
  RotateCcw,
  Sliders,
  Smartphone,
  Snowflake,
  Sparkles,
  Thermometer,
  Upload,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  buildSetupShareUrl,
  encodeSetupPayload,
  PersistedAppProfile,
} from '../utils/settingsStorage';
import { ENGINE_LIST, EngineCategory, getEngineSpec } from '../engine/engineCatalog';
import { areGarageModsStock, computeVehicleStatsComparison, isSemiTruckVariant } from '../engine/garageMods';
import { getEngineSpecs, getGlowPlugCycleInfo, getRequiredCrankTime } from '../engine/premioPhysics';
import {
  AudioMixerSettings,
  AudioOutputProfile,
  BuzzerMode,
  BuzzerSettings,
  DEFAULT_AUDIO_MIXER_SETTINGS,
  DEFAULT_BUZZER_SETTINGS,
  DEFAULT_MECHANICAL_CONDITION,
  ManualControlMode,
  MechanicalConditionSettings,
  SimulatorSettings,
  SimulatorState,
  TRUCK_CARGO_PRESETS,
  TransmissionOverride,
  TruckCargoLoad,
} from '../types/simulator';
import {
  instantPointerButton,
  pointerRangeProps,
  scrollSafePointerButton,
} from '../utils/pointerControls';

interface SettingsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenGarage?: () => void;
  settings: SimulatorSettings;
  state: SimulatorState;
  currentProfile: PersistedAppProfile;
  hasCustomDefault: boolean;
  onUpdateSettings: (patch: Partial<SimulatorSettings>) => void;
  onColdSoak: () => void;
  onRefuel: () => void;
  onRebuildEngine: () => void;
  onJumpStart: () => void;
  onToggleDoor: () => void;
  onToggleSeatbelt: () => void;
  onPreviewBuzzer: (mode: Exclude<BuzzerMode, 'NONE'>) => void;
  onSaveCurrentAsDefault: () => void;
  onRestoreCustomDefault: () => void;
  onResetFactoryDefaults: () => void;
  onImportSetup: (rawInput: string) => { ok: boolean; error?: string };
  initialTab?: SettingsTab;
}

export type SettingsTab = 'ENGINE' | 'SERVICE' | 'VOLUME' | 'CLIMATE' | 'OTHER';

const OUTPUT_PROFILES: {
  id: AudioOutputProfile;
  title: string;
  desc: string;
  icon: 'headphones' | 'phone' | 'laptop' | 'balanced';
}[] = [
  {
    id: 'HEADPHONES',
    title: 'Headphones',
    desc: 'Deep sub-bass & wide stereo',
    icon: 'headphones',
  },
  {
    id: 'PHONE_SPEAKERS',
    title: 'Phone Speakers',
    desc: 'Punchy mids & anti-clipping',
    icon: 'phone',
  },
  {
    id: 'LAPTOP_SPEAKERS',
    title: 'Laptop Speakers',
    desc: 'Warm chest & crisp highs',
    icon: 'laptop',
  },
  {
    id: 'BALANCED',
    title: 'Balanced / Flat',
    desc: 'Neutral studio curve',
    icon: 'balanced',
  },
];

const MIX_CHANNELS: {
  key: keyof AudioMixerSettings;
  label: string;
  sub: string;
  accentClass: string;
}[] = [
  {
    key: 'engine',
    label: 'Engine & Exhaust',
    sub: 'Combustion, valvetrain, VTEC & rev limiter',
    accentClass: 'accent-sky-400',
  },
  {
    key: 'turbo',
    label: 'Turbo & Boost',
    sub: 'Spool whistle, surge flutter & blow-off',
    accentClass: 'accent-cyan-400',
  },
  {
    key: 'starter',
    label: 'Starter Motor',
    sub: 'Solenoid clack & cold-cranking whine',
    accentClass: 'accent-amber-400',
  },
  {
    key: 'tiresAndWind',
    label: 'Tires, ABS & Wind',
    sub: 'Tire screech, wet spray, ABS pulse & wind',
    accentClass: 'accent-emerald-400',
  },
  {
    key: 'hvac',
    label: 'A/C Blower & Compressor',
    sub: 'Cabin fan airflow, clutch & compressor hum',
    accentClass: 'accent-sky-300',
  },
  {
    key: 'mechanical',
    label: 'Switches, Shifter & Relays',
    sub: 'Key, stalks, flasher, gearbox & window motor',
    accentClass: 'accent-indigo-400',
  },
];

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  isOpen,
  onClose,
  onOpenGarage,
  settings,
  state,
  currentProfile,
  hasCustomDefault,
  onUpdateSettings,
  onColdSoak,
  onRefuel,
  onRebuildEngine,
  onJumpStart,
  onToggleDoor,
  onToggleSeatbelt,
  onPreviewBuzzer,
  onSaveCurrentAsDefault,
  onRestoreCustomDefault,
  onResetFactoryDefaults,
  onImportSetup,
  initialTab,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('ENGINE');
  const [selectedCategory, setSelectedCategory] = useState<'All' | EngineCategory>('All');
  const [copiedKind, setCopiedKind] = useState<'LINK' | 'CODE' | null>(null);
  const [fallbackShareText, setFallbackShareText] = useState<string | null>(null);
  const [importText, setImportText] = useState('');
  const [importFeedback, setImportFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!copiedKind) return;
    const t = window.setTimeout(() => setCopiedKind(null), 2200);
    return () => window.clearTimeout(t);
  }, [copiedKind]);

  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
    if (!isOpen) {
      setImportFeedback(null);
      setFallbackShareText(null);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const copyShareValue = async (kind: 'LINK' | 'CODE', value: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(value);
        setCopiedKind(kind);
        setFallbackShareText(null);
        return;
      }
    } catch {
      // Fallback below
    }
    setFallbackShareText(value);
  };

  const audioMix = settings.audioMix ?? DEFAULT_AUDIO_MIXER_SETTINGS;
  const audioProfile = settings.audioOutputProfile ?? 'BALANCED';
  const service = settings.service ?? DEFAULT_MECHANICAL_CONDITION;

  const updateAudioMix = (key: keyof AudioMixerSettings, val: number) => {
    onUpdateSettings({
      audioMix: {
        ...audioMix,
        [key]: val,
      },
    });
  };

  const updateService = (patch: Partial<MechanicalConditionSettings>) => {
    onUpdateSettings({
      service: {
        ...service,
        ...patch,
      },
    });
  };

  const updateBuzzer = <K extends Exclude<keyof BuzzerSettings, 'volume'>>(
    key: K,
    patch: Partial<BuzzerSettings[K]>
  ) => {
    onUpdateSettings({
      buzzers: {
        ...settings.buzzers,
        [key]: {
          ...settings.buzzers[key],
          ...patch,
        },
      },
    });
  };

  const spec = getEngineSpec(settings.engineVariant);
  const effectiveSpec = getEngineSpecs(
    settings.engineVariant,
    settings.transmissionOverride,
    settings.mods
  );
  const modStats = computeVehicleStatsComparison(
    settings.engineVariant,
    settings.transmissionOverride,
    settings.mods
  );
  const isBike = spec.vehicleKind === 'BIKE';
  const isSemi = isSemiTruckVariant(settings.engineVariant);
  const isModdedBuild = !areGarageModsStock(settings.mods);
  const isManualEffective =
    effectiveSpec.transmissionType === '4MT' ||
    effectiveSpec.transmissionType === '5MT' ||
    effectiveSpec.transmissionType === '6MT' ||
    effectiveSpec.transmissionType === '16MT';
  const isCvtEffective = effectiveSpec.transmissionType === 'CVT';
  const isPremio =
    settings.engineVariant === '1ZZ-FE' ||
    settings.engineVariant === '1ZZ-FE-4WD' ||
    settings.engineVariant === '1NZ-FE' ||
    settings.engineVariant === '1AZ-FSE';
  const warmIdle = spec.warmIdleRpm;
  const estCrankSec = getRequiredCrankTime(settings.ambientTempC, settings.engineVariant);
  const glowEst = getGlowPlugCycleInfo(settings.ambientTempC);
  const estFastIdle = Math.round(
    spec.isDiesel
      ? warmIdle + Math.min(360, Math.max(0, (55 - settings.ambientTempC) / 75) * 260)
      : warmIdle + Math.min(1450, Math.max(0, (75 - settings.ambientTempC) / 95) * 1180)
  );

  const visibleEngines =
    selectedCategory === 'All'
      ? ENGINE_LIST
      : ENGINE_LIST.filter((item) => item.category === selectedCategory);

  const tempLabel =
    settings.ambientTempC <= -30
      ? 'Arctic Extreme'
      : settings.ambientTempC <= -10
      ? 'Severe Freeze'
      : settings.ambientTempC <= 4
      ? 'Cold Start'
      : settings.ambientTempC <= 20
      ? 'Cool'
      : settings.ambientTempC <= 32
      ? 'Warm'
      : 'Hot';

  const tabs: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { id: 'ENGINE', label: 'Engine', icon: <Car className="w-3.5 h-3.5" /> },
    { id: 'SERVICE', label: 'Service', icon: <Wrench className="w-3.5 h-3.5" /> },
    { id: 'VOLUME', label: 'Volume', icon: <Volume2 className="w-3.5 h-3.5" /> },
    { id: 'CLIMATE', label: 'Climate', icon: <Thermometer className="w-3.5 h-3.5" /> },
    { id: 'OTHER', label: 'Other', icon: <Sliders className="w-3.5 h-3.5" /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm touch-none"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
          onClose();
        }
      }}
    >
      <div
        className="w-full sm:max-w-xl max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-2xl tex-console-panel border border-white/10 shadow-2xl relative overflow-hidden"
      >
        {/* Top Trim & Sticky Header + Tabs */}
        <div className="shrink-0 border-b border-white/[0.08] bg-[#10141c]/95 backdrop-blur-md">
          <div
            className={`h-1.5 opacity-85 ${
              isPremio ? 'tex-walnut-trim' : 'tex-brushed-alloy'
            }`}
          />
          <div className="px-4 sm:px-6 pt-3 pb-3">
            <div className="w-10 h-1 bg-slate-600/80 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="font-display text-base sm:text-lg font-semibold text-white">
                  Simulator Settings
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-400">
                  {spec.vehicleTitle} · {effectiveSpec.transmissionLabel}
                </p>
              </div>
              <button
                type="button"
                {...instantPointerButton(onClose)}
                aria-label="Close settings"
                className="touch-none min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl tex-abs-switch border border-white/[0.1] text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 5-Tab Bar */}
            <div className="grid grid-cols-5 gap-1" role="tablist" aria-label="Settings sections">
              {tabs.map((tab) => {
                const isSelected = activeTab === tab.id;
                const hasServiceAlert =
                  tab.id === 'SERVICE' &&
                  (state.engineHealth !== 'HEALTHY' ||
                    state.engineBoilActive ||
                    state.oilPressureLow ||
                    state.transOverheated ||
                    state.misfireActive);
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    {...instantPointerButton(() => setActiveTab(tab.id))}
                    className={`touch-none min-h-[38px] px-1 rounded-xl text-[10.5px] sm:text-xs font-semibold border transition-colors cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap relative ${
                      isSelected
                        ? 'bg-sky-500/20 border-sky-400/60 text-sky-100 shadow-sm'
                        : 'tex-abs-switch border-white/[0.08] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                    {hasServiceAlert && (
                      <span className="w-1.5 h-1.5 rounded-full bg-red-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Scrollable Tab Content */}
        <div className="flex-1 overflow-y-auto touch-pan-y no-scrollbar p-4 sm:p-6 space-y-4">
          {/* ===================== TAB 1: ENGINE & DRIVETRAIN ===================== */}
          {activeTab === 'ENGINE' && (
            <>
              {onOpenGarage && (
                <div className="rounded-xl tex-dash-vinyl border border-amber-400/25 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
                      <Wrench className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Garage &amp; Performance Mods</span>
                    </div>
                    <div className="text-[11px] font-mono-tabular text-slate-300 mt-0.5 truncate">
                      {modStats.tunedHp} HP · {modStats.tunedTorqueNm} Nm ·{' '}
                      {modStats.tunedBoostPsi > 0
                        ? `+${modStats.tunedBoostPsi.toFixed(1)} PSI`
                        : 'NA'}{' '}
                      · {modStats.tunedWeightKg} kg ·{' '}
                      <span className={isModdedBuild ? 'text-amber-300' : 'text-slate-400'}>
                        {isModdedBuild ? 'Custom Tuned' : 'Stock'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    {...scrollSafePointerButton(() => {
                      onClose();
                      onOpenGarage();
                    })}
                    className="touch-pan-y min-h-[38px] px-3.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/55 text-xs font-semibold text-amber-100 flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-300" />
                    <span>Open Garage &amp; Mods</span>
                  </button>
                </div>
              )}

              <div className="rounded-xl tex-dash-vinyl border border-white/[0.08] p-4">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="text-sm font-medium text-slate-200">
                    Vehicle, Engine &amp; Gauge Cluster ({ENGINE_LIST.length})
                  </span>
                  <span className="font-mono-tabular text-[11px] text-slate-400">
                    {spec.id}
                  </span>
                </div>

                {/* Category filter tabs */}
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {(['All', 'Toyota', 'VTEC', 'V8 & Diesel', 'Turbo & Icons', 'Trucks', 'Motorbikes'] as const).map(
                    (cat) => {
                      const isCatActive = selectedCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          {...scrollSafePointerButton(() => setSelectedCategory(cat))}
                          className={`touch-pan-y min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                            isCatActive
                              ? 'bg-sky-500/20 border-sky-400/55 text-sky-200'
                              : 'tex-abs-switch border-white/[0.08] text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    }
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {visibleEngines.map((trim) => {
                    const active = settings.engineVariant === trim.id;
                    const activeBorder =
                      trim.accentColor === 'red'
                        ? 'bg-red-500/15 border-red-400/65 text-white'
                        : trim.accentColor === 'amber'
                        ? 'bg-amber-500/15 border-amber-400/60 text-white'
                        : trim.accentColor === 'orange'
                        ? 'bg-orange-500/15 border-orange-400/60 text-white'
                        : trim.accentColor === 'blue'
                        ? 'bg-blue-500/20 border-blue-400/65 text-white'
                        : 'bg-sky-500/15 border-sky-400/55 text-white';

                    return (
                      <button
                        key={trim.id}
                        type="button"
                        {...scrollSafePointerButton(() => onUpdateSettings({ engineVariant: trim.id }))}
                        className={`touch-pan-y min-h-[54px] p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          active
                            ? activeBorder
                            : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white hover:border-white/20'
                        }`}
                      >
                        <div className="text-xs font-semibold flex items-center justify-between gap-1.5">
                          <span className="truncate">{trim.vehicleTitle}</span>
                          <span className="text-[9px] font-mono-tabular uppercase tracking-wider text-slate-400 shrink-0">
                            {trim.layoutBadge}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                          {trim.id} · {trim.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl tex-dash-vinyl border border-white/[0.08] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-200">
                    Transmission &amp; Shifting
                  </span>
                  <span className="text-xs font-mono-tabular text-sky-300">
                    {effectiveSpec.transmissionLabel}
                  </span>
                </div>

                {!isBike && !isSemi ? (
                <div>
                  <div className="text-[11px] font-medium text-slate-400 mb-1.5">
                    Gearbox Type
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {(
                      [
                        { id: 'STOCK', label: `Stock (${spec.transmissionType})` },
                        { id: '5MT', label: '5MT' },
                        { id: '6MT', label: '6MT' },
                        { id: 'DSG6', label: '6-DCT' },
                        { id: '6AT', label: '6AT' },
                      ] as { id: TransmissionOverride; label: string }[]
                    ).map((opt) => {
                      const active = settings.transmissionOverride === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          {...scrollSafePointerButton(() => onUpdateSettings({ transmissionOverride: opt.id }))}
                          className={`touch-pan-y min-h-[36px] px-1 rounded-lg text-[10.5px] font-semibold border transition-colors cursor-pointer truncate ${
                            active
                              ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                              : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                          }`}
                          title={opt.label}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                ) : (
                  <div className="rounded-lg bg-black/30 border border-white/[0.06] p-2.5 text-xs text-slate-400">
                    {isBike
                      ? `${spec.vehicleTitle} uses its dedicated ${spec.transmissionType} motorcycle dog-box with handlebar clutch & foot shift.`
                      : `${spec.vehicleTitle} uses its dedicated ${spec.transmissionType} heavy commercial transmission (${spec.transmissionLabel}).`}
                  </div>
                )}

                {!isBike && (
                <div>
                  <div className="text-[11px] font-medium text-slate-400 mb-1.5">
                    Shift Control Style
                  </div>
                  {isCvtEffective ? (
                    <div className="rounded-lg bg-black/30 border border-white/[0.06] p-2.5 text-xs text-slate-400">
                      Super CVT-i uses stepless P-R-N-D-S-B pulley ratios. Select 5MT, 6MT, 6-DCT, or 6AT above to enable Clutch or +/− Paddles.
                    </div>
                  ) : isManualEffective ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(
                        [
                          {
                            id: 'H_GATE',
                            title: effectiveSpec.transmissionType === '16MT' ? 'Sequential Range/Split' : 'H-Gate (Simple)',
                            desc: effectiveSpec.transmissionType === '16MT' ? '16-speed +/- auto-clutch shift' : 'Drag H-pattern stick · auto-clutch',
                          },
                          {
                            id: 'CLUTCH',
                            title: effectiveSpec.transmissionType === '16MT' ? '16-Spd + Clutch' : 'H-Gate + Clutch',
                            desc: 'Real clutch pedal · bite, launch & stall',
                          },
                          {
                            id: 'PADDLES',
                            title: '+ / − Paddles',
                            desc: 'Simple + and − sequential shift buttons',
                          },
                        ] as { id: ManualControlMode; title: string; desc: string }[]
                      ).map((mode) => {
                        const active = settings.manualControlMode === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            {...scrollSafePointerButton(() => onUpdateSettings({ manualControlMode: mode.id }))}
                            className={`touch-pan-y p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                              active
                                ? mode.id === 'CLUTCH'
                                  ? 'bg-amber-500/20 border-amber-400/65 text-white'
                                  : 'bg-sky-500/20 border-sky-400/65 text-white'
                                : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                            }`}
                          >
                            <div className="text-xs font-semibold">{mode.title}</div>
                            <div className="text-[10.5px] text-slate-400 mt-0.5 leading-snug">
                              {mode.desc}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          {
                            id: 'H_GATE',
                            title: 'Auto Shifter',
                            desc: isSemi ? 'P-R-N-D-M commercial selector' : 'Classic P-R-N-D gate / linear selector',
                          },
                          {
                            id: 'PADDLES',
                            title: '+ / − Paddle Shifters',
                            desc: isSemi ? 'Manual M1–M12/M16 hold with + and −' : 'Manual M1–M6 gear lock with + and −',
                          },
                        ] as { id: ManualControlMode; title: string; desc: string }[]
                      ).map((mode) => {
                        const active =
                          mode.id === 'PADDLES'
                            ? settings.manualControlMode === 'PADDLES'
                            : settings.manualControlMode !== 'PADDLES';
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            {...scrollSafePointerButton(() => onUpdateSettings({ manualControlMode: mode.id }))}
                            className={`touch-pan-y p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-sky-500/20 border-sky-400/65 text-white'
                                : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                            }`}
                          >
                            <div className="text-xs font-semibold">{mode.title}</div>
                            <div className="text-[10.5px] text-slate-400 mt-0.5 leading-snug">
                              {mode.desc}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                )}

                {isSemi && (
                  <div className="pt-2.5 border-t border-white/[0.06] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-slate-200">
                        Semi-Trailer &amp; Container Load
                      </span>
                      <span className="text-xs font-mono-tabular text-sky-300">
                        {Math.round((spec.vehicleMassKg + TRUCK_CARGO_PRESETS[settings.truckCargoLoad].addedMassKg) / 1000 * 10) / 10} t GCW
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {(Object.keys(TRUCK_CARGO_PRESETS) as TruckCargoLoad[]).map((loadKey) => {
                        const preset = TRUCK_CARGO_PRESETS[loadKey];
                        const active = settings.truckCargoLoad === loadKey;
                        return (
                          <button
                            key={loadKey}
                            type="button"
                            {...scrollSafePointerButton(() => onUpdateSettings({ truckCargoLoad: loadKey }))}
                            className={`touch-pan-y p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-sky-500/20 border-sky-400/65 text-white'
                                : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                            }`}
                          >
                            <div className="text-xs font-semibold">{preset.label}</div>
                            <div className="text-[10.5px] text-slate-400">{preset.badgeDesc}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2.5 border-t border-white/[0.06] gap-3">
                  <div>
                    <div className="text-sm font-medium text-slate-200">
                      Speed Limiter Modification
                    </div>
                    <div className="text-xs text-slate-400">
                      {settings.removeSpeedLimiter
                        ? 'ECU governor removed — pulls to true power, gearing & aero limit (needle un-clamped)'
                        : `Factory governor active (${effectiveSpec.topSpeedKmh} km/h cap)`}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.removeSpeedLimiter}
                    {...scrollSafePointerButton(() =>
                      onUpdateSettings({ removeSpeedLimiter: !settings.removeSpeedLimiter })
                    )}
                    className={`touch-pan-y min-h-[40px] px-3.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      settings.removeSpeedLimiter
                        ? 'bg-red-500/20 border-red-400/55 text-red-200'
                        : 'tex-abs-switch border-white/10 text-slate-300'
                    }`}
                  >
                    {settings.removeSpeedLimiter ? 'Removed (Unlim)' : `Stock (${effectiveSpec.topSpeedKmh})`}
                  </button>
                </div>
              </div>
            </>
          )}

          {/* ===================== TAB 2: VOLUME & SPEAKER PROFILE ===================== */}
          {activeTab === 'VOLUME' && (
            <>
              {/* Master Volume */}
              <div className="rounded-xl tex-dash-vinyl border border-white/[0.08] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="audio-vol-slider"
                    className="text-sm font-medium text-slate-200 flex items-center gap-2"
                  >
                    {settings.muted ? (
                      <VolumeX className="w-4 h-4 text-red-400" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-sky-400" />
                    )}
                    Master Output Volume
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-xs font-semibold text-slate-200">
                      {settings.muted ? 'Muted' : `${Math.round(settings.volume * 100)}%`}
                    </span>
                    <button
                      type="button"
                      {...scrollSafePointerButton(() => onUpdateSettings({ muted: !settings.muted }))}
                      className={`touch-pan-y px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                        settings.muted
                          ? 'bg-red-500/20 border-red-400/50 text-red-200'
                          : 'tex-abs-switch border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      {settings.muted ? 'Unmute' : 'Mute'}
                    </button>
                  </div>
                </div>
                <input
                  id="audio-vol-slider"
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={settings.muted ? 0 : settings.volume}
                  {...pointerRangeProps(0, 1, 0.02, (val) =>
                    onUpdateSettings({ volume: val, muted: val === 0 })
                  )}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    onUpdateSettings({ volume: val, muted: val === 0 });
                  }}
                  className="touch-none w-full h-2 rounded-lg appearance-none bg-slate-800 accent-sky-400 cursor-pointer"
                />
              </div>

              {/* Output Device Optimization */}
              <div className="rounded-xl tex-dash-vinyl border border-white/[0.08] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-200">
                    Speaker &amp; Output Optimization
                  </span>
                  <span className="text-[11px] text-sky-300 font-medium">
                    EQ · Dynamics · Stereo
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Tunes sub-bass protection, midrange harmonic clarity, limiter tightness, and window stereo width for your playback device.
                </p>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  {OUTPUT_PROFILES.map((prof) => {
                    const active = audioProfile === prof.id;
                    return (
                      <button
                        key={prof.id}
                        type="button"
                        {...scrollSafePointerButton(() => onUpdateSettings({ audioOutputProfile: prof.id }))}
                        className={`touch-pan-y p-2.5 rounded-xl border text-left transition-colors cursor-pointer flex items-start gap-2.5 ${
                          active
                            ? 'bg-sky-500/20 border-sky-400/65 text-white'
                            : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                        }`}
                      >
                        <div className="mt-0.5 shrink-0 text-sky-300">
                          {prof.icon === 'headphones' && <Headphones className="w-4 h-4" />}
                          {prof.icon === 'phone' && <Smartphone className="w-4 h-4" />}
                          {prof.icon === 'laptop' && <Laptop className="w-4 h-4" />}
                          {prof.icon === 'balanced' && <Sliders className="w-4 h-4" />}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{prof.title}</div>
                          <div className="text-[10.5px] text-slate-400 leading-snug mt-0.5">
                            {prof.desc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Individual Channel Mixer */}
              <div className="rounded-xl tex-dash-vinyl border border-white/[0.08] p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-sm font-medium text-slate-200">
                      Sound Channel Mixer
                    </span>
                    <p className="text-[11px] text-slate-400">
                      Adjust how loud or quiet every individual audio source is
                    </p>
                  </div>
                  <button
                    type="button"
                    {...scrollSafePointerButton(() =>
                      onUpdateSettings({
                        audioMix: { ...DEFAULT_AUDIO_MIXER_SETTINGS },
                        buzzers: { ...settings.buzzers, volume: DEFAULT_BUZZER_SETTINGS.volume },
                      })
                    )}
                    className="touch-pan-y px-2.5 py-1 rounded-lg text-[11px] font-medium tex-abs-switch border border-white/[0.08] text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>

                {MIX_CHANNELS.map((ch) => {
                  const val = audioMix[ch.key] ?? 1.0;
                  return (
                    <div key={ch.key} className="pt-2.5 border-t border-white/[0.06] first:border-t-0 first:pt-0">
                      <div className="flex items-center justify-between mb-1">
                        <div>
                          <div className="text-xs font-semibold text-slate-200">{ch.label}</div>
                          <div className="text-[10.5px] text-slate-400">{ch.sub}</div>
                        </div>
                        <span className="font-mono-tabular text-xs font-semibold text-slate-200 shrink-0 ml-2">
                          {val <= 0.005 ? 'Off' : `${Math.round(val * 100)}%`}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1.5}
                        step={0.05}
                        value={val}
                        {...pointerRangeProps(0, 1.5, 0.05, (next) => updateAudioMix(ch.key, next))}
                        onChange={(e) => updateAudioMix(ch.key, Number(e.target.value))}
                        className={`touch-none w-full h-1.5 rounded-lg appearance-none bg-slate-800 ${ch.accentClass} cursor-pointer mt-1`}
                      />
                    </div>
                  );
                })}

                {/* Warning Buzzers & Chimes synced with Buzzers tab */}
                <div className="pt-2.5 border-t border-white/[0.06]">
                  <div className="flex items-center justify-between mb-1">
                    <div>
                      <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                        <Bell className="w-3.5 h-3.5 text-amber-400" />
                        <span>Warning Buzzers &amp; Chimes</span>
                      </div>
                      <div className="text-[10.5px] text-slate-400">
                        Key, reverse, seatbelt, lights-on, glow &amp; start chimes
                      </div>
                    </div>
                    <span className="font-mono-tabular text-xs font-semibold text-amber-300 shrink-0 ml-2">
                      {settings.muted || settings.buzzers.volume === 0
                        ? 'Off'
                        : `${Math.round(settings.buzzers.volume * 100)}%`}
                    </span>
                  </div>
                  <input
                    id="buzzer-vol-slider"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.buzzers.volume}
                    {...pointerRangeProps(0, 1, 0.05, (next) =>
                      onUpdateSettings({
                        buzzers: {
                          ...settings.buzzers,
                          volume: next,
                        },
                      })
                    )}
                    onChange={(e) =>
                      onUpdateSettings({
                        buzzers: {
                          ...settings.buzzers,
                          volume: Number(e.target.value),
                        },
                      })
                    }
                    className="touch-none w-full h-1.5 rounded-lg appearance-none bg-slate-800 accent-amber-400 cursor-pointer mt-1"
                  />
                </div>
              </div>
            </>
          )}

          {/* ===================== TAB 3: CLIMATE, WINDOW & ROAD ===================== */}
          {activeTab === 'CLIMATE' && (
            <>
              <div className="rounded-xl tex-dash-vinyl border border-white/[0.08] p-4">
                <div className="flex items-center justify-between mb-2">
                  <label
                    htmlFor="ambient-temp-slider"
                    className="text-sm font-medium text-slate-200 flex items-center gap-2"
                  >
                    <Thermometer className="w-4 h-4 text-sky-400" />
                    Ambient Temperature
                  </label>
                  <span className="font-mono-tabular text-sm font-semibold text-sky-300">
                    {settings.ambientTempC > 0 ? `+${settings.ambientTempC}` : settings.ambientTempC}°C · {tempLabel}
                  </span>
                </div>

                <input
                  id="ambient-temp-slider"
                  type="range"
                  min={-50}
                  max={45}
                  step={1}
                  value={settings.ambientTempC}
                  {...pointerRangeProps(-50, 45, 1, (val) =>
                    onUpdateSettings({ ambientTempC: val })
                  )}
                  onChange={(e) =>
                    onUpdateSettings({ ambientTempC: Number(e.target.value) })
                  }
                  className="touch-none w-full h-2 rounded-lg appearance-none bg-slate-800 accent-sky-400 cursor-pointer my-2"
                />

                <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono-tabular mb-3">
                  <span>-50°C</span>
                  <span>
                    {spec.hasGlowPlugs
                      ? `Glow: ${glowEst.cyclesNeeded}x (${glowEst.cycleSec.toFixed(1)}s) · Idle: ${estFastIdle} RPM`
                      : `Crank: ~${estCrankSec.toFixed(1)}s · Idle: ${estFastIdle} RPM`}
                  </span>
                  <span>+45°C</span>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 mb-3">
                  {[
                    { label: '-50°C', val: -50 },
                    { label: '-35°C', val: -35 },
                    { label: '-20°C', val: -20 },
                    { label: '-5°C', val: -5 },
                    { label: '22°C', val: 22 },
                    { label: '38°C', val: 38 },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      {...scrollSafePointerButton(() => onUpdateSettings({ ambientTempC: preset.val }))}
                      className={`touch-pan-y min-h-[38px] rounded-lg text-xs font-mono-tabular font-medium border transition-colors cursor-pointer ${
                        settings.ambientTempC === preset.val
                          ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                          : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  {...scrollSafePointerButton(onColdSoak)}
                  className="touch-pan-y w-full min-h-[42px] rounded-xl tex-brushed-alloy border border-sky-500/35 text-xs font-medium text-sky-200 hover:border-sky-400/60 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Snowflake className="w-3.5 h-3.5" />
                  <span>
                    Sync Engine Coolant to {settings.ambientTempC}°C (Current:{' '}
                    {Math.round(state.coolantTempC)}°C)
                  </span>
                </button>
              </div>

              {/* Driver Power Window (Cars/Trucks only; Bikes are open-air) */}
              {!isBike ? (
              <div className="rounded-xl tex-dash-vinyl border border-white/[0.08] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="window-crack-slider"
                    className="text-sm font-medium text-slate-200"
                  >
                    Driver Power Window
                  </label>
                  <span className="font-mono-tabular text-xs text-sky-300">
                    {settings.windowCrack <= 0.01
                      ? 'Closed (0%)'
                      : `${Math.round(settings.windowCrack * 100)}% Open`}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Opening the window exchanges cabin heat directly with outside air ({settings.ambientTempC}°C) and increases exterior exhaust &amp; wind sound.
                </p>
                <div className="flex items-center justify-between rounded-lg bg-black/30 border border-white/[0.06] px-3 py-2 text-xs font-mono-tabular">
                  <span className="text-slate-400">Live Cabin Temp</span>
                  <span className="text-emerald-300 font-semibold">
                    {state.cabinTempC.toFixed(1)}°C (Out: {settings.ambientTempC}°C)
                  </span>
                </div>
                <input
                  id="window-crack-slider"
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={settings.windowCrack}
                  {...pointerRangeProps(0, 1, 0.01, (val) =>
                    onUpdateSettings({ windowCrack: val })
                  )}
                  onChange={(e) =>
                    onUpdateSettings({ windowCrack: Number(e.target.value) })
                  }
                  className="touch-none w-full h-2 rounded-lg appearance-none bg-slate-800 accent-sky-400 cursor-pointer"
                />
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { label: 'Closed', val: 0 },
                    { label: 'Crack 22%', val: 0.22 },
                    { label: 'Half 50%', val: 0.5 },
                    { label: 'Full 100%', val: 1 },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      {...scrollSafePointerButton(() => onUpdateSettings({ windowCrack: preset.val }))}
                      className={`touch-pan-y min-h-[34px] rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                        Math.abs(settings.windowCrack - preset.val) < 0.03
                          ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                          : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
              ) : (
                <div className="rounded-xl tex-dash-vinyl border border-white/[0.08] p-4 text-xs text-slate-400">
                  Open-Air Motorcycle — no windows, doors, or cab A/C system. Ambient temperature ({settings.ambientTempC}°C) and wind exposure apply directly.
                </div>
              )}

              {/* Road Surface Grip */}
              <div className="rounded-xl tex-dash-vinyl border border-white/[0.08] p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-slate-200">
                    Road Surface Grip
                  </span>
                  <span className="font-mono-tabular text-[11px] text-slate-400">
                    {settings.roadSurface === 'DRY'
                      ? 'Dry Asphalt (High Grip)'
                      : settings.roadSurface === 'WET'
                      ? 'Wet Tarmac (Reduced μ)'
                      : 'Packed Snow / Ice (Low μ)'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'DRY', label: 'Dry Asphalt' },
                      { id: 'WET', label: 'Wet Rain' },
                      { id: 'SNOW', label: 'Snow / Ice' },
                    ] as const
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      {...scrollSafePointerButton(() => onUpdateSettings({ roadSurface: s.id }))}
                      className={`touch-pan-y min-h-[40px] rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        settings.roadSurface === s.id
                          ? 'bg-sky-500/20 border-sky-400/55 text-sky-200'
                          : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* ===================== TAB 2: SERVICE & MECHANICAL CONDITION ===================== */}
          {activeTab === 'SERVICE' && (
            <>
              {/* Live Thermal & Fluid Telemetry */}
              <div className="rounded-xl tex-dash-vinyl border border-white/[0.08] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-200 flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-amber-400" />
                    Live Mechanical &amp; Thermal Telemetry
                  </span>
                  <span
                    className={`font-mono-tabular text-[11px] font-semibold ${
                      state.engineHealth === 'SEIZED' || state.engineHealth === 'MONEY_SHIFTED'
                        ? 'text-red-400'
                        : state.engineHealth === 'OVERHEATED' || state.oilPressureLow
                        ? 'text-amber-300'
                        : 'text-emerald-300'
                    }`}
                  >
                    {state.engineHealth === 'MONEY_SHIFTED'
                      ? 'ROD DAMAGE'
                      : state.engineHealth}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5 text-center">
                  <div className="rounded-lg bg-black/35 border border-white/[0.07] px-2 py-2">
                    <div className="text-[10px] text-slate-400">Coolant</div>
                    <div
                      className={`font-mono-tabular text-xs sm:text-sm font-bold ${
                        state.coolantTempC >= 107
                          ? 'text-red-400'
                          : state.coolantTempC >= 101
                          ? 'text-amber-300'
                          : 'text-slate-100'
                      }`}
                    >
                      {state.coolantTempC.toFixed(0)}°C
                    </div>
                    <div className="text-[9.5px] font-mono-tabular text-slate-400">
                      {state.engineBoilActive ? 'BOILING' : `${Math.round(service.coolantLevel * 100)}% Lvl`}
                    </div>
                  </div>

                  <div className="rounded-lg bg-black/35 border border-white/[0.07] px-2 py-2">
                    <div className="text-[10px] text-slate-400">Engine Oil</div>
                    <div
                      className={`font-mono-tabular text-xs sm:text-sm font-bold ${
                        state.oilPressureLow || state.oilTempC >= 132
                          ? 'text-red-400'
                          : state.oilTempC >= 118
                          ? 'text-amber-300'
                          : 'text-slate-100'
                      }`}
                    >
                      {state.oilTempC.toFixed(0)}°C
                    </div>
                    <div className="text-[9.5px] font-mono-tabular text-slate-400">
                      {state.oilPressureLow ? 'LOW PRESS' : `${Math.round(service.oilCondition * 100)}% Life`}
                    </div>
                  </div>

                  <div className="rounded-lg bg-black/35 border border-white/[0.07] px-2 py-2">
                    <div className="text-[10px] text-slate-400">Trans Fluid</div>
                    <div
                      className={`font-mono-tabular text-xs sm:text-sm font-bold ${
                        state.transOverheated
                          ? 'text-red-400'
                          : state.transTempC >= 105
                          ? 'text-amber-300'
                          : 'text-slate-100'
                      }`}
                    >
                      {state.transTempC.toFixed(0)}°C
                    </div>
                    <div className="text-[9.5px] font-mono-tabular text-slate-400">
                      {state.transOverheated
                        ? 'OVERHEAT'
                        : `Slip ${Math.round(state.transSlipAmount * 100)}%`}
                    </div>
                  </div>

                  <div className="rounded-lg bg-black/35 border border-white/[0.07] px-2 py-2">
                    <div className="text-[10px] text-slate-400">Combustion</div>
                    <div
                      className={`font-mono-tabular text-xs sm:text-sm font-bold ${
                        state.misfireActive
                          ? 'text-red-400'
                          : state.idleInstability > 0.25
                          ? 'text-amber-300'
                          : 'text-emerald-300'
                      }`}
                    >
                      {state.misfireActive
                        ? 'MISFIRE'
                        : state.idleInstability > 0.35
                        ? 'ROUGH'
                        : 'SMOOTH'}
                    </div>
                    <div className="text-[9.5px] font-mono-tabular text-slate-400">
                      Pwr {Math.round(state.thermalPowerDerate * 100)}%
                    </div>
                  </div>
                </div>

                {/* Live Gradual Wear Toggle */}
                <div className="flex items-center justify-between pt-2.5 border-t border-white/[0.06] gap-3">
                  <div>
                    <div className="text-xs sm:text-sm font-medium text-slate-200">
                      Live Gradual Wear While Driving
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Redline heat, hard launches &amp; dirty revs slowly degrade fluids &amp; plugs
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={service.gradualWearEnabled}
                    {...scrollSafePointerButton(() =>
                      updateService({ gradualWearEnabled: !service.gradualWearEnabled })
                    )}
                    className={`touch-pan-y min-h-[38px] px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer shrink-0 ${
                      service.gradualWearEnabled
                        ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                        : 'tex-abs-switch border-white/10 text-slate-400'
                    }`}
                  >
                    {service.gradualWearEnabled ? 'Active' : 'Manual Only'}
                  </button>
                </div>
              </div>

              {/* Quick Condition Presets & Service Bay Actions */}
              <div className="rounded-xl tex-dash-vinyl border border-white/[0.08] p-3.5 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Condition Presets &amp; Workshop Service
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    {...scrollSafePointerButton(() =>
                      onUpdateSettings({
                        service: {
                          ...DEFAULT_MECHANICAL_CONDITION,
                          gradualWearEnabled: service.gradualWearEnabled,
                        },
                      })
                    )}
                    className="touch-pan-y min-h-[38px] px-2 rounded-lg text-[11px] font-semibold tex-abs-switch border border-emerald-400/30 text-emerald-200 hover:text-white cursor-pointer"
                  >
                    Factory Mint
                  </button>
                  <button
                    type="button"
                    {...scrollSafePointerButton(() =>
                      updateService({
                        oilCondition: 0.18,
                        oilLevel: 0.62,
                        coolantLevel: 0.74,
                        coolingSystemHealth: 0.68,
                        airFilterHealth: 0.22,
                        ignitionHealth: 0.30,
                        idleValveHealth: 0.26,
                        fuelSystemHealth: 0.54,
                        transFluidCondition: 0.32,
                        transFluidLevel: 0.72,
                        transClutchHealth: 0.56,
                        transSynchroHealth: 0.52,
                      })
                    )}
                    className="touch-pan-y min-h-[38px] px-2 rounded-lg text-[11px] font-semibold tex-abs-switch border border-amber-400/30 text-amber-200 hover:text-white cursor-pointer"
                  >
                    Neglected Daily
                  </button>
                  <button
                    type="button"
                    {...scrollSafePointerButton(() =>
                      updateService({
                        oilCondition: 0.54,
                        oilLevel: 0.76,
                        coolantLevel: 0.28,
                        coolingSystemHealth: 0.22,
                        airFilterHealth: 0.80,
                        ignitionHealth: 0.84,
                        idleValveHealth: 0.82,
                        fuelSystemHealth: 0.88,
                        transFluidCondition: 0.62,
                        transFluidLevel: 0.78,
                        transClutchHealth: 0.80,
                        transSynchroHealth: 0.84,
                      })
                    )}
                    className="touch-pan-y min-h-[38px] px-2 rounded-lg text-[11px] font-semibold tex-abs-switch border border-orange-400/35 text-orange-200 hover:text-white cursor-pointer"
                  >
                    Overheat Fault
                  </button>
                  <button
                    type="button"
                    {...scrollSafePointerButton(() =>
                      updateService({
                        oilCondition: 0.08,
                        oilLevel: 0.32,
                        coolantLevel: 0.34,
                        coolingSystemHealth: 0.30,
                        airFilterHealth: 0.10,
                        ignitionHealth: 0.14,
                        idleValveHealth: 0.10,
                        fuelSystemHealth: 0.20,
                        transFluidCondition: 0.12,
                        transFluidLevel: 0.34,
                        transClutchHealth: 0.18,
                        transSynchroHealth: 0.15,
                      })
                    )}
                    className="touch-pan-y min-h-[38px] px-2 rounded-lg text-[11px] font-semibold tex-abs-switch border border-red-400/35 text-red-200 hover:text-white cursor-pointer"
                  >
                    Thrashed Beater
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button
                    type="button"
                    {...scrollSafePointerButton(() =>
                      updateService({ oilCondition: 1.0, oilLevel: 1.0 })
                    )}
                    className="touch-pan-y min-h-[36px] px-2.5 rounded-lg text-[11px] font-medium tex-abs-switch border border-white/[0.08] text-slate-200 hover:text-white cursor-pointer"
                  >
                    Change Oil &amp; Filter
                  </button>
                  <button
                    type="button"
                    {...scrollSafePointerButton(() =>
                      updateService({ coolantLevel: 1.0, coolingSystemHealth: 1.0 })
                    )}
                    className="touch-pan-y min-h-[36px] px-2.5 rounded-lg text-[11px] font-medium tex-abs-switch border border-white/[0.08] text-slate-200 hover:text-white cursor-pointer"
                  >
                    Flush &amp; Top Coolant
                  </button>
                  <button
                    type="button"
                    {...scrollSafePointerButton(() =>
                      updateService({
                        airFilterHealth: 1.0,
                        ignitionHealth: 1.0,
                        idleValveHealth: 1.0,
                        fuelSystemHealth: 1.0,
                      })
                    )}
                    className="touch-pan-y min-h-[36px] px-2.5 rounded-lg text-[11px] font-medium tex-abs-switch border border-white/[0.08] text-slate-200 hover:text-white cursor-pointer"
                  >
                    Air Filter, Plugs &amp; IACV
                  </button>
                  <button
                    type="button"
                    {...scrollSafePointerButton(() =>
                      updateService({
                        transFluidCondition: 1.0,
                        transFluidLevel: 1.0,
                        transClutchHealth: 1.0,
                        transSynchroHealth: 1.0,
                      })
                    )}
                    className="touch-pan-y min-h-[36px] px-2.5 rounded-lg text-[11px] font-medium tex-abs-switch border border-white/[0.08] text-slate-200 hover:text-white cursor-pointer"
                  >
                    Service Transmission
                  </button>
                </div>

                <button
                  type="button"
                  {...scrollSafePointerButton(() => {
                    onUpdateSettings({
                      service: {
                        ...DEFAULT_MECHANICAL_CONDITION,
                        gradualWearEnabled: service.gradualWearEnabled,
                      },
                    });
                    onRebuildEngine();
                  })}
                  className={`touch-pan-y w-full min-h-[42px] px-3 rounded-xl text-xs font-semibold border transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                    state.engineHealth !== 'HEALTHY'
                      ? 'bg-red-500/25 border-red-400/60 text-red-100 hover:bg-red-500/35'
                      : 'bg-sky-500/15 border-sky-400/40 text-sky-100 hover:bg-sky-500/25'
                  }`}
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>
                    {state.engineHealth === 'SEIZED'
                      ? 'Full Engine Rebuild & Cool Down (Unseize)'
                      : 'Full Engine, Cooling & Transmission Rebuild (100%)'}
                  </span>
                </button>
              </div>

              {/* Engine, Oil, Cooling & Induction Sliders */}
              <div className="rounded-xl tex-dash-vinyl border border-white/[0.08] p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
                  <Droplets className="w-4 h-4 text-amber-400" />
                  <span>Engine, Cooling &amp; Induction Condition</span>
                </div>

                {(
                  [
                    {
                      key: 'oilCondition',
                      label: 'Engine Oil Life (Cleanliness)',
                      hint: 'Old sludged oil runs hotter, drops pressure & triggers knock',
                      accent: 'accent-amber-400',
                    },
                    {
                      key: 'oilLevel',
                      label: 'Engine Oil Level',
                      hint: 'Low level starves bearings & drives rapid thermal spikes',
                      accent: 'accent-amber-400',
                    },
                    {
                      key: 'coolantLevel',
                      label: 'Radiant Coolant Level',
                      hint: 'Boils faster above 103°C & loses cabin heater core capacity',
                      accent: 'accent-cyan-400',
                    },
                    {
                      key: 'coolingSystemHealth',
                      label: 'Cooling System (Radiator, Water Pump & Fan)',
                      hint: 'Faulty pump/fan clogs flow & causes rapid overheating',
                      accent: 'accent-red-400',
                    },
                    {
                      key: 'airFilterHealth',
                      label: 'Air Filter Cleanliness',
                      hint: 'Dirty filter chokes high-RPM breathability, rich black soot & idle dip',
                      accent: 'accent-slate-300',
                    },
                    {
                      key: 'ignitionHealth',
                      label: 'Spark Plugs, Coils / Glow Plugs',
                      hint: 'Worn plugs cause hard cranking, misfires & exhaust backfire pops',
                      accent: 'accent-sky-400',
                    },
                    {
                      key: 'idleValveHealth',
                      label: 'Idle Air Control Valve / Throttle Body',
                      hint: 'Carbon buildup causes wild idle RPM hunting & stall drops',
                      accent: 'accent-emerald-400',
                    },
                    {
                      key: 'fuelSystemHealth',
                      label: 'Fuel Pump & Injectors',
                      hint: 'Weak fuel delivery causes stumble under load & lean cuts',
                      accent: 'accent-indigo-400',
                    },
                  ] as const
                ).map((item) => {
                  const val = service[item.key];
                  const pct = Math.round(val * 100);
                  return (
                    <div key={item.key} className="pt-2 border-t border-white/[0.05] first:pt-0 first:border-t-0">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-medium text-slate-200">{item.label}</span>
                        <span
                          className={`font-mono-tabular font-semibold ${
                            pct <= 25
                              ? 'text-red-400'
                              : pct <= 55
                              ? 'text-amber-300'
                              : 'text-emerald-300'
                          }`}
                        >
                          {pct}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={val}
                        {...pointerRangeProps(0, 1, 0.02, (nextVal) =>
                          updateService({ [item.key]: nextVal } as Partial<MechanicalConditionSettings>)
                        )}
                        onChange={(e) =>
                          updateService({
                            [item.key]: Number(e.target.value),
                          } as Partial<MechanicalConditionSettings>)
                        }
                        className={`touch-none w-full h-1.5 rounded-lg appearance-none bg-slate-800 ${item.accent} cursor-pointer mt-1.5`}
                      />
                      <div className="text-[10.5px] text-slate-400 mt-0.5">{item.hint}</div>
                    </div>
                  );
                })}
              </div>

              {/* Transmission Fluids & Mechanical Health */}
              <div className="rounded-xl tex-dash-vinyl border border-white/[0.08] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-200 flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-sky-400" />
                    Transmission Health &amp; Fluids
                  </span>
                  <span className="text-[11px] font-mono-tabular text-slate-400">
                    {effectiveSpec.transmissionType}
                  </span>
                </div>

                {(
                  [
                    {
                      key: 'transFluidCondition',
                      label: 'Transmission Fluid Life (ATF / MTF / CVTF)',
                      hint: 'Burnt fluid increases temp, shift shock slam & converter slip',
                      accent: 'accent-rose-400',
                    },
                    {
                      key: 'transFluidLevel',
                      label: 'Transmission Fluid Level',
                      hint: 'Low fluid delays gear engagement & accelerates fluid overheat',
                      accent: 'accent-rose-400',
                    },
                    {
                      key: 'transClutchHealth',
                      label: 'Clutch Packs, Bands & CVT Belt',
                      hint: 'Glazed clutches slip under throttle with sudden RPM flare',
                      accent: 'accent-sky-400',
                    },
                    {
                      key: 'transSynchroHealth',
                      label: 'Synchros & Gear Mesh (Manual / Dog Ring)',
                      hint: 'Worn synchros crunch, grind & reject fast forced shifts',
                      accent: 'accent-amber-400',
                    },
                  ] as const
                ).map((item) => {
                  const val = service[item.key];
                  const pct = Math.round(val * 100);
                  return (
                    <div key={item.key} className="pt-2 border-t border-white/[0.05] first:pt-0 first:border-t-0">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-medium text-slate-200">{item.label}</span>
                        <span
                          className={`font-mono-tabular font-semibold ${
                            pct <= 25
                              ? 'text-red-400'
                              : pct <= 55
                              ? 'text-amber-300'
                              : 'text-emerald-300'
                          }`}
                        >
                          {pct}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={val}
                        {...pointerRangeProps(0, 1, 0.02, (nextVal) =>
                          updateService({ [item.key]: nextVal } as Partial<MechanicalConditionSettings>)
                        )}
                        onChange={(e) =>
                          updateService({
                            [item.key]: Number(e.target.value),
                          } as Partial<MechanicalConditionSettings>)
                        }
                        className={`touch-none w-full h-1.5 rounded-lg appearance-none bg-slate-800 ${item.accent} cursor-pointer mt-1.5`}
                      />
                      <div className="text-[10.5px] text-slate-400 mt-0.5">{item.hint}</div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* ===================== TAB 5: OTHER (DEFAULTS, SYNC, SAFETY, MAINT & BUZZERS) ===================== */}
          {activeTab === 'OTHER' && (
            <>
              {/* Default Setup & Cross-Phone Sync */}
              <div className="rounded-xl tex-dash-vinyl border border-sky-400/25 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-white flex items-center gap-2">
                      <BookmarkCheck className="w-4 h-4 text-sky-400" />
                      <span>Default Setup &amp; Phone Transfer</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                      All car, gearbox, climate, mixer, buzzer &amp; 3D camera settings auto-save here. Copy a Setup Link to load these exact defaults on another phone.
                    </p>
                  </div>
                  <span className="text-[10px] font-mono-tabular px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 shrink-0">
                    {hasCustomDefault ? 'Custom Default' : 'Auto-Saved'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    {...scrollSafePointerButton(() => onSaveCurrentAsDefault())}
                    className="touch-pan-y min-h-[40px] px-3 rounded-xl bg-sky-500/20 border border-sky-400/55 text-sky-100 hover:bg-sky-500/30 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5 text-sky-300" />
                    <span>Save Current as My Default</span>
                  </button>

                  <button
                    type="button"
                    {...scrollSafePointerButton(() => void copyShareValue('LINK', buildSetupShareUrl(currentProfile)))}
                    className="touch-pan-y min-h-[40px] px-3 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-100 hover:bg-emerald-500/30 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedKind === 'LINK' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-300" />
                        <span>Setup Link Copied!</span>
                      </>
                    ) : (
                      <>
                        <Link2 className="w-3.5 h-3.5 text-emerald-300" />
                        <span>Copy Setup Link (Other Phone)</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    {...scrollSafePointerButton(() => void copyShareValue('CODE', encodeSetupPayload(currentProfile)))}
                    className="touch-pan-y min-h-[34px] px-2.5 rounded-lg tex-abs-switch border border-white/[0.1] text-[11px] font-medium text-slate-200 hover:text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedKind === 'CODE' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-300" />
                        <span>Setup Code Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-slate-400" />
                        <span>Copy Setup Code</span>
                      </>
                    )}
                  </button>

                  {hasCustomDefault && (
                    <button
                      type="button"
                      {...scrollSafePointerButton(onRestoreCustomDefault)}
                      className="touch-pan-y min-h-[34px] px-2.5 rounded-lg tex-abs-switch border border-sky-400/35 text-[11px] font-medium text-sky-200 hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Restore My Default</span>
                    </button>
                  )}

                  <button
                    type="button"
                    {...scrollSafePointerButton(onResetFactoryDefaults)}
                    className="touch-pan-y min-h-[34px] px-2.5 rounded-lg tex-abs-switch border border-white/[0.08] text-[11px] font-medium text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer ml-auto"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Factory Reset</span>
                  </button>
                </div>

                {fallbackShareText && (
                  <div className="rounded-lg bg-black/40 border border-white/10 p-2 space-y-1">
                    <div className="text-[10px] text-slate-400">
                      Select &amp; copy this setup string manually:
                    </div>
                    <input
                      type="text"
                      readOnly
                      value={fallbackShareText}
                      onFocus={(e) => e.currentTarget.select()}
                      className="w-full rounded bg-black/60 border border-white/15 px-2 py-1.5 text-[11px] font-mono-tabular text-sky-200"
                    />
                  </div>
                )}

                <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
                  <div className="text-[11px] font-medium text-slate-300">
                    Load Setup Link or Code from Another Phone
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={importText}
                      onChange={(e) => {
                        setImportText(e.target.value);
                        if (importFeedback) setImportFeedback(null);
                      }}
                      placeholder="Paste Setup Link or PREMIO1_... code"
                      className="flex-1 min-w-0 rounded-lg bg-black/45 border border-white/12 px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60"
                    />
                    <button
                      type="button"
                      {...scrollSafePointerButton(
                        () => {
                          const res = onImportSetup(importText);
                          if (res.ok) {
                            setImportText('');
                            setImportFeedback({
                              ok: true,
                              text: 'Settings applied & saved as default',
                            });
                          } else {
                            setImportFeedback({
                              ok: false,
                              text: res.error || 'Could not read setup code',
                            });
                          }
                        },
                        { disabled: !importText.trim() }
                      )}
                      disabled={!importText.trim()}
                      className="touch-pan-y min-h-[36px] px-3 rounded-lg bg-sky-500/25 border border-sky-400/55 text-sky-100 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Apply</span>
                    </button>
                  </div>
                  {importFeedback && (
                    <div
                      className={`text-[11px] font-medium ${
                        importFeedback.ok ? 'text-emerald-300' : 'text-red-300'
                      }`}
                    >
                      {importFeedback.text}
                    </div>
                  )}
                </div>
              </div>

              {/* Maintenance & Cabin Actions */}
              <div className="rounded-xl tex-dash-vinyl border border-white/[0.08] p-4 space-y-3">
                <div className="text-sm font-medium text-slate-200">
                  Cabin &amp; Maintenance Controls
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {!isBike && (
                    <>
                      <button
                        type="button"
                        {...scrollSafePointerButton(onToggleDoor)}
                        className={`touch-pan-y min-h-[42px] px-3 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                          state.doorOpen
                            ? 'bg-red-500/20 border-red-400/50 text-red-200'
                            : 'tex-abs-switch border-white/[0.08] text-slate-300'
                        }`}
                      >
                        {state.doorOpen ? 'Door: Open' : 'Door: Closed'}
                      </button>
                      <button
                        type="button"
                        {...scrollSafePointerButton(onToggleSeatbelt)}
                        className={`touch-pan-y min-h-[42px] px-3 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                          state.seatbeltFastened
                            ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                            : 'tex-abs-switch border-white/[0.08] text-slate-300'
                        }`}
                      >
                        {state.seatbeltFastened ? 'Seatbelt: Buckled' : 'Seatbelt: Unbuckled'}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    {...scrollSafePointerButton(onRefuel)}
                    className="touch-pan-y min-h-[42px] px-3 rounded-xl text-xs font-medium tex-abs-switch border border-white/[0.08] text-slate-200 hover:text-white transition-colors cursor-pointer"
                  >
                    Refuel Tank (100%)
                  </button>
                  <button
                    type="button"
                    {...scrollSafePointerButton(onRebuildEngine)}
                    className="touch-pan-y min-h-[42px] px-3 rounded-xl text-xs font-medium tex-abs-switch border border-white/[0.08] text-slate-200 hover:text-white transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Rebuild Engine</span>
                  </button>
                  <button
                    type="button"
                    {...scrollSafePointerButton(onJumpStart)}
                    className={`touch-pan-y col-span-2 min-h-[42px] px-3 rounded-xl text-xs font-semibold border transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                      state.batteryTooLow
                        ? 'bg-amber-500/25 border-amber-400/65 text-amber-100 hover:bg-amber-500/35'
                        : state.jumpStartTimer > 0
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                        : 'tex-abs-switch border-white/[0.08] text-slate-200 hover:text-white'
                    }`}
                  >
                    <Zap className={`w-3.5 h-3.5 ${state.batteryTooLow ? 'text-amber-300' : 'text-sky-400'}`} />
                    <span>
                      {state.jumpStartTimer > 0
                        ? `Jumper Cables Connected (${state.batteryVoltage.toFixed(1)}V)`
                        : `Jump Start Battery (${state.batteryVoltage.toFixed(1)}V · ${Math.round(state.batteryCharge * 100)}%)`}
                    </span>
                  </button>
                </div>
              </div>

              {/* Physics & Haptics Toggles */}
              <div className="rounded-xl tex-dash-vinyl border border-white/[0.08] p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-slate-200">
                      Allow Money Shifting
                    </div>
                    <div className="text-xs text-slate-400">
                      Mechanical downshifts to 2 or L at speed can over-rev engine
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.allowMoneyShift}
                    {...scrollSafePointerButton(() =>
                      onUpdateSettings({ allowMoneyShift: !settings.allowMoneyShift })
                    )}
                    className={`touch-pan-y min-h-[40px] px-3.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      settings.allowMoneyShift
                        ? 'bg-red-500/20 border-red-400/50 text-red-200'
                        : 'tex-abs-switch border-white/10 text-slate-400'
                    }`}
                  >
                    {settings.allowMoneyShift ? 'Enabled' : 'Protected'}
                  </button>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-white/[0.06] gap-3">
                  <div>
                    <div className="text-sm font-medium text-slate-200">
                      Android Vibration Haptics
                    </div>
                    <div className="text-xs text-slate-400">
                      Tactile pulses on cranking, shifts, redline, blow-off &amp; high speed
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.hapticsEnabled}
                    {...scrollSafePointerButton(() =>
                      onUpdateSettings({ hapticsEnabled: !settings.hapticsEnabled })
                    )}
                    className={`touch-pan-y min-h-[40px] px-3.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      settings.hapticsEnabled
                        ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                        : 'tex-abs-switch border-white/10 text-slate-400'
                    }`}
                  >
                    {settings.hapticsEnabled ? 'On' : 'Off'}
                  </button>
                </div>
              </div>

              {/* Visual Effects: Bloom & Motion Blur */}
              <div className="rounded-xl tex-dash-vinyl border border-white/[0.08] p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-200 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    Visual Effects · Bloom &amp; Motion Blur
                  </span>
                  <button
                    type="button"
                    {...scrollSafePointerButton(() =>
                      onUpdateSettings({ bloomIntensity: 1.25, motionBlurIntensity: 1.3 })
                    )}
                    className="touch-pan-y px-2.5 py-1 rounded-lg text-[11px] font-medium tex-abs-switch border border-white/[0.08] text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Default</span>
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { label: 'Off', bloom: 0, blur: 0 },
                      { label: 'Subtle', bloom: 0.75, blur: 0.8 },
                      { label: 'Cinematic', bloom: 1.25, blur: 1.3 },
                      { label: 'Extreme 250%', bloom: 2.5, blur: 2.5 },
                    ] as const
                  ).map((preset) => {
                    const active =
                      Math.abs(settings.bloomIntensity - preset.bloom) < 0.03 &&
                      Math.abs(settings.motionBlurIntensity - preset.blur) < 0.03;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        {...scrollSafePointerButton(() =>
                          onUpdateSettings({
                            bloomIntensity: preset.bloom,
                            motionBlurIntensity: preset.blur,
                          })
                        )}
                        className={`touch-pan-y min-h-[34px] px-1.5 py-1 rounded-lg text-[10.5px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-amber-500/25 border-amber-400/60 text-amber-100'
                            : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <label className="block space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Bloom / Glow Intensity (Cluster &amp; 3D Lights)</span>
                    <span className="font-mono-tabular font-semibold text-amber-300">
                      {Math.round(settings.bloomIntensity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={2.5}
                    step={0.05}
                    value={settings.bloomIntensity}
                    {...pointerRangeProps(0, 2.5, 0.05, (val) =>
                      onUpdateSettings({ bloomIntensity: val })
                    )}
                    onChange={(e) => onUpdateSettings({ bloomIntensity: Number(e.target.value) })}
                    className="touch-none w-full accent-amber-400 cursor-pointer"
                  />
                </label>

                <label className="block space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Motion Blur Intensity (Needles &amp; Speed Streaks)</span>
                    <span className="font-mono-tabular font-semibold text-sky-300">
                      {Math.round(settings.motionBlurIntensity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={2.5}
                    step={0.05}
                    value={settings.motionBlurIntensity}
                    {...pointerRangeProps(0, 2.5, 0.05, (val) =>
                      onUpdateSettings({ motionBlurIntensity: val })
                    )}
                    onChange={(e) =>
                      onUpdateSettings({ motionBlurIntensity: Number(e.target.value) })
                    }
                    className="touch-none w-full accent-sky-400 cursor-pointer"
                  />
                </label>
              </div>

              {/* Cluster Warning Buzzer Timing & Tone */}
              <div className="rounded-xl tex-dash-vinyl border border-white/[0.08] p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-200 flex items-center gap-2">
                    <Bell className="w-4 h-4 text-amber-400" />
                    Warning Buzzer Timing &amp; Tone
                  </span>
                  <button
                    type="button"
                    {...scrollSafePointerButton(() => onUpdateSettings({ buzzers: DEFAULT_BUZZER_SETTINGS }))}
                    className="touch-pan-y px-2.5 py-1 rounded-lg text-[11px] font-medium tex-abs-switch border border-white/[0.08] text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>

                {/* 1. Key in Ignition + Door Open */}
                <div className="rounded-lg bg-black/25 border border-white/[0.06] p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200">
                      Key in Ignition + Door Open
                    </span>
                    <button
                      type="button"
                      {...scrollSafePointerButton(() => onPreviewBuzzer('KEY_REMINDER'))}
                      className="touch-pan-y px-2.5 py-1 rounded-md text-[11px] font-medium bg-amber-500/20 border border-amber-400/40 text-amber-200 hover:bg-amber-500/30 cursor-pointer"
                    >
                      Test
                    </button>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 font-mono-tabular">
                      <span>Beep Duration</span>
                      <span className="text-slate-200">{settings.buzzers.keyReminder.durationSec.toFixed(2)}s</span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={0.5}
                      step={0.01}
                      value={settings.buzzers.keyReminder.durationSec}
                      {...pointerRangeProps(0.05, 0.5, 0.01, (val) =>
                        updateBuzzer('keyReminder', { durationSec: val })
                      )}
                      onChange={(e) => updateBuzzer('keyReminder', { durationSec: Number(e.target.value) })}
                      className="touch-none w-full h-1.5 rounded-lg appearance-none bg-slate-800 accent-amber-400 cursor-pointer mt-1"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 font-mono-tabular">
                      <span>Pair Gap (between beep 1 &amp; 2)</span>
                      <span className="text-slate-200">{settings.buzzers.keyReminder.pairGapSec.toFixed(2)}s</span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={0.35}
                      step={0.01}
                      value={settings.buzzers.keyReminder.pairGapSec}
                      {...pointerRangeProps(0.05, 0.35, 0.01, (val) =>
                        updateBuzzer('keyReminder', { pairGapSec: val })
                      )}
                      onChange={(e) => updateBuzzer('keyReminder', { pairGapSec: Number(e.target.value) })}
                      className="touch-none w-full h-1.5 rounded-lg appearance-none bg-slate-800 accent-amber-400 cursor-pointer mt-1"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 font-mono-tabular">
                      <span>Interval Delay (before next pair)</span>
                      <span className="text-slate-200">{settings.buzzers.keyReminder.delaySec.toFixed(2)}s</span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={1.8}
                      step={0.05}
                      value={settings.buzzers.keyReminder.delaySec}
                      {...pointerRangeProps(0.2, 1.8, 0.05, (val) =>
                        updateBuzzer('keyReminder', { delaySec: val })
                      )}
                      onChange={(e) => updateBuzzer('keyReminder', { delaySec: Number(e.target.value) })}
                      className="touch-none w-full h-1.5 rounded-lg appearance-none bg-slate-800 accent-amber-400 cursor-pointer mt-1"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 font-mono-tabular">
                      <span>Tone Pitch</span>
                      <span className="text-slate-200">{settings.buzzers.keyReminder.toneHz} Hz</span>
                    </div>
                    <input
                      type="range"
                      min={800}
                      max={3600}
                      step={20}
                      value={settings.buzzers.keyReminder.toneHz}
                      {...pointerRangeProps(800, 3600, 20, (val) =>
                        updateBuzzer('keyReminder', { toneHz: val })
                      )}
                      onChange={(e) => updateBuzzer('keyReminder', { toneHz: Number(e.target.value) })}
                      className="touch-none w-full h-1.5 rounded-lg appearance-none bg-slate-800 accent-amber-400 cursor-pointer mt-1"
                    />
                  </div>
                </div>

                {/* 2. Reverse Gear Beep */}
                <div className="rounded-lg bg-black/25 border border-white/[0.06] p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200">
                      Reverse (R) Buzzer
                    </span>
                    <button
                      type="button"
                      {...scrollSafePointerButton(() => onPreviewBuzzer('REVERSE'))}
                      className="touch-pan-y px-2.5 py-1 rounded-md text-[11px] font-medium bg-orange-500/20 border border-orange-400/40 text-orange-200 hover:bg-orange-500/30 cursor-pointer"
                    >
                      Test
                    </button>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 font-mono-tabular">
                      <span>Beep Duration</span>
                      <span className="text-slate-200">{settings.buzzers.reverse.durationSec.toFixed(2)}s</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={0.8}
                      step={0.02}
                      value={settings.buzzers.reverse.durationSec}
                      {...pointerRangeProps(0.1, 0.8, 0.02, (val) =>
                        updateBuzzer('reverse', { durationSec: val })
                      )}
                      onChange={(e) => updateBuzzer('reverse', { durationSec: Number(e.target.value) })}
                      className="touch-none w-full h-1.5 rounded-lg appearance-none bg-slate-800 accent-orange-400 cursor-pointer mt-1"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 font-mono-tabular">
                      <span>Interval Delay</span>
                      <span className="text-slate-200">{settings.buzzers.reverse.delaySec.toFixed(2)}s</span>
                    </div>
                    <input
                      type="range"
                      min={0.08}
                      max={1.2}
                      step={0.02}
                      value={settings.buzzers.reverse.delaySec}
                      {...pointerRangeProps(0.08, 1.2, 0.02, (val) =>
                        updateBuzzer('reverse', { delaySec: val })
                      )}
                      onChange={(e) => updateBuzzer('reverse', { delaySec: Number(e.target.value) })}
                      className="touch-none w-full h-1.5 rounded-lg appearance-none bg-slate-800 accent-orange-400 cursor-pointer mt-1"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 font-mono-tabular">
                      <span>Tone Pitch</span>
                      <span className="text-slate-200">{settings.buzzers.reverse.toneHz} Hz</span>
                    </div>
                    <input
                      type="range"
                      min={800}
                      max={3600}
                      step={20}
                      value={settings.buzzers.reverse.toneHz}
                      {...pointerRangeProps(800, 3600, 20, (val) =>
                        updateBuzzer('reverse', { toneHz: val })
                      )}
                      onChange={(e) => updateBuzzer('reverse', { toneHz: Number(e.target.value) })}
                      className="touch-none w-full h-1.5 rounded-lg appearance-none bg-slate-800 accent-orange-400 cursor-pointer mt-1"
                    />
                  </div>
                </div>

                {/* 3. Seatbelt Chime */}
                <div className="rounded-lg bg-black/25 border border-white/[0.06] p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200">
                      Seatbelt Reminder (&gt;30 km/h)
                    </span>
                    <button
                      type="button"
                      {...scrollSafePointerButton(() => onPreviewBuzzer('SEATBELT'))}
                      className="touch-pan-y px-2.5 py-1 rounded-md text-[11px] font-medium bg-red-500/20 border border-red-400/40 text-red-200 hover:bg-red-500/30 cursor-pointer"
                    >
                      Test
                    </button>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 font-mono-tabular">
                      <span>Beep Duration</span>
                      <span className="text-slate-200">{settings.buzzers.seatbelt.durationSec.toFixed(2)}s</span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={1.2}
                      step={0.02}
                      value={settings.buzzers.seatbelt.durationSec}
                      {...pointerRangeProps(0.2, 1.2, 0.02, (val) =>
                        updateBuzzer('seatbelt', { durationSec: val })
                      )}
                      onChange={(e) => updateBuzzer('seatbelt', { durationSec: Number(e.target.value) })}
                      className="touch-none w-full h-1.5 rounded-lg appearance-none bg-slate-800 accent-red-400 cursor-pointer mt-1"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 font-mono-tabular">
                      <span>Interval Delay</span>
                      <span className="text-slate-200">{settings.buzzers.seatbelt.delaySec.toFixed(2)}s</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={0.8}
                      step={0.02}
                      value={settings.buzzers.seatbelt.delaySec}
                      {...pointerRangeProps(0.1, 0.8, 0.02, (val) =>
                        updateBuzzer('seatbelt', { delaySec: val })
                      )}
                      onChange={(e) => updateBuzzer('seatbelt', { delaySec: Number(e.target.value) })}
                      className="touch-none w-full h-1.5 rounded-lg appearance-none bg-slate-800 accent-red-400 cursor-pointer mt-1"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 font-mono-tabular">
                      <span>Tone Pitch</span>
                      <span className="text-slate-200">{settings.buzzers.seatbelt.toneHz} Hz</span>
                    </div>
                    <input
                      type="range"
                      min={800}
                      max={3600}
                      step={20}
                      value={settings.buzzers.seatbelt.toneHz}
                      {...pointerRangeProps(800, 3600, 20, (val) =>
                        updateBuzzer('seatbelt', { toneHz: val })
                      )}
                      onChange={(e) => updateBuzzer('seatbelt', { toneHz: Number(e.target.value) })}
                      className="touch-none w-full h-1.5 rounded-lg appearance-none bg-slate-800 accent-red-400 cursor-pointer mt-1"
                    />
                  </div>
                </div>

                {/* 4. Lights Left On */}
                <div className="rounded-lg bg-black/25 border border-white/[0.06] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200">
                      Headlights Left On (Continuous)
                    </span>
                    <button
                      type="button"
                      {...scrollSafePointerButton(() => onPreviewBuzzer('LIGHTS_ON'))}
                      className="touch-pan-y px-2.5 py-1 rounded-md text-[11px] font-medium bg-sky-500/20 border border-sky-400/40 text-sky-200 hover:bg-sky-500/30 cursor-pointer"
                    >
                      Test
                    </button>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 font-mono-tabular">
                      <span>Tone Pitch</span>
                      <span className="text-slate-200">{settings.buzzers.lightsOn.toneHz} Hz</span>
                    </div>
                    <input
                      type="range"
                      min={800}
                      max={3600}
                      step={20}
                      value={settings.buzzers.lightsOn.toneHz}
                      {...pointerRangeProps(800, 3600, 20, (val) =>
                        updateBuzzer('lightsOn', { toneHz: val })
                      )}
                      onChange={(e) => updateBuzzer('lightsOn', { toneHz: Number(e.target.value) })}
                      className="touch-none w-full h-1.5 rounded-lg appearance-none bg-slate-800 accent-sky-400 cursor-pointer mt-1"
                    />
                  </div>
                </div>

                {/* 5. Money Shift Over-Rev Continuous Buzzer */}
                <div className="rounded-lg bg-black/25 border border-white/[0.06] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-200">
                      Money Shift Over-Rev (Continuous)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={settings.buzzers.moneyShift.enabled}
                        {...scrollSafePointerButton(() =>
                          updateBuzzer('moneyShift', {
                            enabled: !settings.buzzers.moneyShift.enabled,
                          })
                        )}
                        className={`touch-pan-y px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                          settings.buzzers.moneyShift.enabled
                            ? 'bg-red-500/20 border-red-400/50 text-red-200'
                            : 'tex-abs-switch border-white/10 text-slate-400'
                        }`}
                      >
                        {settings.buzzers.moneyShift.enabled ? 'On' : 'Off'}
                      </button>
                      <button
                        type="button"
                        {...scrollSafePointerButton(() => onPreviewBuzzer('MONEY_SHIFT'))}
                        className="touch-pan-y px-2.5 py-1 rounded-md text-[11px] font-medium bg-red-500/20 border border-red-400/40 text-red-200 hover:bg-red-500/30 cursor-pointer"
                      >
                        Test
                      </button>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 font-mono-tabular">
                      <span>Tone Pitch</span>
                      <span className="text-slate-200">{settings.buzzers.moneyShift.toneHz} Hz</span>
                    </div>
                    <input
                      type="range"
                      min={800}
                      max={3600}
                      step={20}
                      value={settings.buzzers.moneyShift.toneHz}
                      {...pointerRangeProps(800, 3600, 20, (val) =>
                        updateBuzzer('moneyShift', { toneHz: val })
                      )}
                      onChange={(e) => updateBuzzer('moneyShift', { toneHz: Number(e.target.value) })}
                      className="touch-none w-full h-1.5 rounded-lg appearance-none bg-slate-800 accent-red-400 cursor-pointer mt-1"
                    />
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
