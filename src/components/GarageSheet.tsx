import React, { useEffect, useState } from 'react';
import {
  BookmarkCheck,
  Check,
  Flame,
  Gauge,
  RotateCcw,
  Save,
  Trash2,
  Volume2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { getEngineSpec } from '../engine/engineCatalog';
import {
  areGarageModsStock,
  BOV_SOUND_OPTIONS,
  BRAKE_OPTIONS,
  BUILTIN_GARAGE_PRESETS,
  CAMSHAFT_OPTIONS,
  computeVehicleStatsComparison,
  COOLING_OPTIONS,
  DIFFERENTIAL_OPTIONS,
  ECU_TUNE_OPTIONS,
  EXHAUST_CRACKLE_OPTIONS,
  EXHAUST_OPTIONS,
  FINAL_DRIVE_OPTIONS,
  FLYWHEEL_CLUTCH_OPTIONS,
  FORCED_INDUCTION_OPTIONS,
  FUEL_SYSTEM_OPTIONS,
  getTunedEngineSpec,
  HEADERS_OPTIONS,
  IGNITION_OPTIONS,
  INTAKE_OPTIONS,
  INTERCOOLER_OPTIONS,
  INTERNALS_OPTIONS,
  loadSavedGaragePresets,
  ModPartOption,
  OIL_COOLER_OPTIONS,
  persistGaragePresets,
  SUSPENSION_OPTIONS,
  TIRE_OPTIONS,
  WEIGHT_OPTIONS,
} from '../engine/garageMods';
import {
  DEFAULT_GARAGE_MODS,
  EngineVariant,
  GarageMods,
  GaragePreset,
  TransmissionOverride,
} from '../types/simulator';
import {
  instantPointerButton,
  pointerRangeProps,
  scrollSafePointerButton,
} from '../utils/pointerControls';

export type GarageTab = 'POWER' | 'SOUND' | 'CHASSIS' | 'PRESETS';

interface GarageSheetProps {
  isOpen: boolean;
  onClose: () => void;
  engineVariant: EngineVariant;
  transmissionOverride: TransmissionOverride;
  mods: GarageMods;
  onUpdateMods: (next: GarageMods) => void;
  onResetStock: () => void;
  onToast?: (msg: string, tone?: 'info' | 'success' | 'warn') => void;
}

function summarizeMods(mods: GarageMods): string {
  const parts: string[] = [];
  const fi = FORCED_INDUCTION_OPTIONS.find((o) => o.id === mods.forcedInduction);
  if (fi && fi.id !== 'STOCK') parts.push(fi.shortLabel);
  if (mods.boostTargetPsi !== null) parts.push(`+${mods.boostTargetPsi.toFixed(1)} PSI`);
  const intl = INTERNALS_OPTIONS.find((o) => o.id === (mods.internals ?? 'STOCK'));
  if (intl && intl.id !== 'STOCK') parts.push(intl.shortLabel);
  const ecu = ECU_TUNE_OPTIONS.find((o) => o.id === mods.ecuTune);
  if (ecu && ecu.id !== 'STOCK') parts.push(ecu.shortLabel);
  const rad = COOLING_OPTIONS.find((o) => o.id === mods.cooling);
  if (rad && rad.id !== 'STOCK') parts.push(rad.shortLabel);
  const ic = INTERCOOLER_OPTIONS.find((o) => o.id === (mods.intercooler ?? 'STOCK'));
  if (ic && ic.id !== 'STOCK') parts.push(ic.shortLabel);
  const cams = CAMSHAFT_OPTIONS.find((o) => o.id === mods.camshafts);
  if (cams && cams.id !== 'STOCK') parts.push(`${cams.shortLabel} Cams`);
  const ex = EXHAUST_OPTIONS.find((o) => o.id === mods.exhaust);
  if (ex && ex.id !== 'STOCK') parts.push(ex.shortLabel);
  if (mods.exhaustCrackles !== 'OFF') {
    parts.push(mods.exhaustCrackles === 'AGGRESSIVE' ? 'Flames' : 'Burble');
  }
  const intake = INTAKE_OPTIONS.find((o) => o.id === mods.intake);
  if (intake && intake.id !== 'STOCK') parts.push(intake.shortLabel);
  const fw = FLYWHEEL_CLUTCH_OPTIONS.find((o) => o.id === (mods.flywheelClutch ?? 'STOCK'));
  if (fw && fw.id !== 'STOCK') parts.push(fw.shortLabel);
  const susp = SUSPENSION_OPTIONS.find((o) => o.id === (mods.suspension ?? 'STOCK'));
  if (susp && susp.id !== 'STOCK') parts.push(susp.shortLabel);
  if (mods.differential === 'CLUTCH_2WAY_LSD') parts.push('2-Way LSD');
  const tires = TIRE_OPTIONS.find((o) => o.id === mods.tires);
  if (tires && tires.id !== 'STOCK') parts.push(tires.shortLabel);
  const wt = WEIGHT_OPTIONS.find((o) => o.id === mods.weightReduction);
  if (wt && wt.id !== 'STOCK') parts.push(wt.specText);
  return parts.length > 0 ? parts.slice(0, 6).join(' · ') : 'Factory Stock Calibration';
}

interface PartGroupProps<T extends string> {
  title: string;
  subtitle?: string;
  value: T;
  options: ModPartOption<T>[];
  columns?: 2 | 3 | 4;
  disabled?: boolean;
  onSelect: (id: T) => void;
}

function PartOptionGroup<T extends string>({
  title,
  subtitle,
  value,
  options,
  columns = 2,
  disabled = false,
  onSelect,
}: PartGroupProps<T>) {
  const gridCols =
    columns === 4
      ? 'grid-cols-2 sm:grid-cols-4'
      : columns === 3
      ? 'grid-cols-1 sm:grid-cols-3'
      : 'grid-cols-1 sm:grid-cols-2';

  return (
    <div className="rounded-xl tex-dash-vinyl border border-white/[0.08] p-3.5 sm:p-4 space-y-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-slate-200">{title}</span>
        {subtitle && (
          <span className="font-mono-tabular text-[11px] text-slate-400 truncate">
            {subtitle}
          </span>
        )}
      </div>

      <div className={`grid ${gridCols} gap-2`}>
        {options.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={disabled}
              {...scrollSafePointerButton(() => onSelect(opt.id), { disabled })}
              className={`touch-pan-y min-h-[58px] p-2.5 rounded-xl border text-left transition-colors ${
                disabled
                  ? 'opacity-45 cursor-not-allowed bg-black/25 border-white/[0.05] text-slate-500'
                  : active
                  ? 'bg-amber-500/15 border-amber-400/65 text-white cursor-pointer'
                  : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white hover:border-white/20 cursor-pointer'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-semibold truncate">{opt.label}</span>
                <span
                  className={`font-mono-tabular text-[10px] font-semibold shrink-0 ${
                    active ? 'text-amber-300' : 'text-sky-300/85'
                  }`}
                >
                  {opt.specText}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                {opt.effectText}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const GarageSheet: React.FC<GarageSheetProps> = ({
  isOpen,
  onClose,
  engineVariant,
  transmissionOverride,
  mods,
  onUpdateMods,
  onResetStock,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<GarageTab>('POWER');
  const [savedPresets, setSavedPresets] = useState<GaragePreset[]>(() =>
    loadSavedGaragePresets()
  );
  const [presetNameInput, setPresetNameInput] = useState('');

  useEffect(() => {
    if (isOpen) {
      setSavedPresets(loadSavedGaragePresets());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const baseSpec = getEngineSpec(engineVariant);
  const tunedSpec = getTunedEngineSpec(engineVariant, transmissionOverride, mods);
  const comp = computeVehicleStatsComparison(engineVariant, transmissionOverride, mods);
  const isStockBuild = areGarageModsStock(mods);

  const isPremio =
    engineVariant === '1ZZ-FE' ||
    engineVariant === '1ZZ-FE-4WD' ||
    engineVariant === '1NZ-FE' ||
    engineVariant === '1AZ-FSE';

  const patchMods = (patch: Partial<GarageMods>) => {
    onUpdateMods({ ...mods, ...patch });
  };

  const handleSaveCustomPreset = () => {
    const cleanName =
      presetNameInput.trim().slice(0, 42) || `${baseSpec.id} Custom`;
    const newPreset: GaragePreset = {
      id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      vehicleVariant: engineVariant,
      createdAt: Date.now(),
      mods: { ...mods },
    };
    const nextList = [newPreset, ...savedPresets];
    setSavedPresets(nextList);
    persistGaragePresets(nextList);
    setPresetNameInput('');
    onToast?.(`Saved preset "${cleanName}"`, 'success');
  };

  const handleLoadPreset = (preset: GaragePreset) => {
    onUpdateMods({ ...preset.mods });
    onToast?.(`Loaded "${preset.name}" onto ${baseSpec.vehicleTitle}`, 'success');
  };

  const handleOverwritePreset = (id: string) => {
    const target = savedPresets.find((p) => p.id === id);
    const nextList = savedPresets.map((p) =>
      p.id === id
        ? { ...p, vehicleVariant: engineVariant, createdAt: Date.now(), mods: { ...mods } }
        : p
    );
    setSavedPresets(nextList);
    persistGaragePresets(nextList);
    onToast?.(`Updated preset "${target?.name ?? 'Build'}"`, 'success');
  };

  const handleDeletePreset = (id: string) => {
    const target = savedPresets.find((p) => p.id === id);
    const nextList = savedPresets.filter((p) => p.id !== id);
    setSavedPresets(nextList);
    persistGaragePresets(nextList);
    onToast?.(`Deleted preset "${target?.name ?? 'Build'}"`, 'info');
  };

  const tabs: { id: GarageTab; label: string; icon: React.ReactNode }[] = [
    { id: 'POWER', label: 'Power', icon: <Zap className="w-3.5 h-3.5" /> },
    { id: 'SOUND', label: 'Sound', icon: <Volume2 className="w-3.5 h-3.5" /> },
    { id: 'CHASSIS', label: 'Chassis', icon: <Gauge className="w-3.5 h-3.5" /> },
    { id: 'PRESETS', label: 'Presets', icon: <BookmarkCheck className="w-3.5 h-3.5" /> },
  ];

  const hpDelta = comp.tunedHp - comp.stockHp;
  const tqDelta = comp.tunedTorqueNm - comp.stockTorqueNm;
  const wtDelta = comp.tunedWeightKg - comp.stockWeightKg;
  const redlineDelta = comp.tunedRedlineRpm - comp.stockRedlineRpm;
  const ptwDelta = comp.tunedPowerToWeight - comp.stockPowerToWeight;
  const gripDelta = Number((comp.tunedGripMu - comp.stockGripMu).toFixed(2));
  const boostActive = tunedSpec.hasTurbo;
  const boostControlled = mods.boostTargetPsi !== null;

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
      <div className="w-full sm:max-w-2xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl tex-console-panel border border-white/10 shadow-2xl relative overflow-hidden">
        {/* Top Trim & Sticky Header + Live Comparison Bar */}
        <div className="shrink-0 border-b border-white/[0.08] bg-[#10141c]/95 backdrop-blur-md">
          <div
            className={`h-1.5 opacity-85 ${
              isPremio ? 'tex-walnut-trim' : 'tex-brushed-alloy'
            }`}
          />
          <div className="px-4 sm:px-6 pt-3 pb-3 space-y-2.5">
            <div className="w-10 h-1 bg-slate-600/80 rounded-full mx-auto sm:hidden" />

            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-amber-400 shrink-0" />
                  <h2 className="font-display text-base sm:text-lg font-semibold text-white truncate">
                    Garage &amp; Tuning Workshop
                  </h2>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-400 truncate mt-0.5">
                  {baseSpec.vehicleTitle} · {tunedSpec.transmissionLabel} ·{' '}
                  <span className={isStockBuild ? 'text-slate-400' : 'text-amber-300 font-semibold'}>
                    {isStockBuild ? 'Factory Stock' : 'Modified Build'}
                  </span>
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {!isStockBuild && (
                  <button
                    type="button"
                    {...instantPointerButton(() => {
                      onResetStock();
                      onToast?.(`Reset ${baseSpec.vehicleTitle} to factory stock`, 'info');
                    })}
                    title="Reset current vehicle back to Factory Stock parts"
                    className="touch-none min-h-[38px] px-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-medium text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
                    <span className="hidden sm:inline">Reset Stock</span>
                  </button>
                )}
                <button
                  type="button"
                  {...instantPointerButton(onClose)}
                  aria-label="Close garage"
                  className="touch-none min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl tex-abs-switch border border-white/[0.1] text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Live Stock vs Modified Spec Comparison Bar */}
            <div className="rounded-xl bg-black/45 border border-white/[0.08] px-3 py-2 grid grid-cols-4 gap-x-2 gap-y-1.5 font-mono-tabular text-[10.5px] sm:text-xs">
              <div>
                <div className="text-[9.5px] uppercase tracking-wider text-slate-500">Power</div>
                <div className="font-bold text-white whitespace-nowrap">
                  {comp.tunedHp} HP
                  {hpDelta !== 0 && (
                    <span className={`ml-1 text-[10px] ${hpDelta > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {hpDelta > 0 ? `+${hpDelta}` : hpDelta}
                    </span>
                  )}
                </div>
              </div>

              <div>
                <div className="text-[9.5px] uppercase tracking-wider text-slate-500">Torque</div>
                <div className="font-bold text-white whitespace-nowrap">
                  {comp.tunedTorqueNm} Nm
                  {tqDelta !== 0 && (
                    <span className={`ml-1 text-[10px] ${tqDelta > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {tqDelta > 0 ? `+${tqDelta}` : tqDelta}
                    </span>
                  )}
                </div>
              </div>

              <div>
                <div className="text-[9.5px] uppercase tracking-wider text-slate-500">Boost</div>
                <div className="font-bold whitespace-nowrap">
                  {comp.tunedBoostPsi > 0 ? (
                    <span className="text-amber-300">+{comp.tunedBoostPsi.toFixed(1)} PSI</span>
                  ) : (
                    <span className="text-slate-400">NA</span>
                  )}
                </div>
              </div>

              <div>
                <div className="text-[9.5px] uppercase tracking-wider text-slate-500">Weight</div>
                <div className="font-bold text-white whitespace-nowrap">
                  {comp.tunedWeightKg} kg
                  {wtDelta !== 0 && (
                    <span className="ml-1 text-[10px] text-sky-300">{wtDelta}</span>
                  )}
                </div>
              </div>

              <div>
                <div className="text-[9.5px] uppercase tracking-wider text-slate-500">Redline</div>
                <div className="text-slate-200 font-semibold whitespace-nowrap">
                  {comp.tunedRedlineRpm}
                  {redlineDelta !== 0 && (
                    <span className="ml-1 text-[10px] text-amber-300">+{redlineDelta}</span>
                  )}
                </div>
              </div>

              <div>
                <div className="text-[9.5px] uppercase tracking-wider text-slate-500">HP / Ton</div>
                <div className="text-slate-200 font-semibold whitespace-nowrap">
                  {comp.tunedPowerToWeight}
                  {ptwDelta !== 0 && (
                    <span className="ml-1 text-[10px] text-emerald-400">+{ptwDelta}</span>
                  )}
                </div>
              </div>

              <div>
                <div className="text-[9.5px] uppercase tracking-wider text-slate-500">Tire μ</div>
                <div className="text-slate-200 font-semibold whitespace-nowrap">
                  {comp.tunedGripMu.toFixed(2)}
                  {gripDelta > 0 && (
                    <span className="ml-1 text-[10px] text-emerald-400">+{gripDelta.toFixed(2)}</span>
                  )}
                </div>
              </div>

              <div>
                <div className="text-[9.5px] uppercase tracking-wider text-slate-500">Final</div>
                <div className="text-slate-200 font-semibold whitespace-nowrap">
                  {comp.finalDriveLabel}
                </div>
              </div>
            </div>

            {/* 4-Tab Bar */}
            <div className="grid grid-cols-4 gap-1.5" role="tablist" aria-label="Garage sections">
              {tabs.map((tab) => {
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    {...instantPointerButton(() => setActiveTab(tab.id))}
                    className={`touch-none min-h-[38px] px-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      isSelected
                        ? 'bg-amber-500/20 border-amber-400/60 text-amber-100 shadow-sm'
                        : 'tex-abs-switch border-white/[0.08] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Scrollable Tab Body */}
        <div className="flex-1 overflow-y-auto touch-pan-y no-scrollbar p-4 sm:p-6 space-y-4">
          {activeTab === 'POWER' && (
            <>
              <PartOptionGroup
                title="Forced Induction"
                subtitle={
                  tunedSpec.tuning.isSupercharged
                    ? 'Instant Twin-Screw Boost'
                    : tunedSpec.hasTurbo
                    ? tunedSpec.isTwinTurbo
                      ? 'Twin-Turbo Spool Active'
                      : 'Turbocharged'
                    : 'Naturally Aspirated'
                }
                value={mods.forcedInduction}
                options={FORCED_INDUCTION_OPTIONS}
                onSelect={(forcedInduction) =>
                  patchMods({ forcedInduction, boostTargetPsi: null })
                }
              />

              {/* Boost Pressure Controller */}
              {boostActive && (
                <div className="rounded-xl tex-dash-vinyl border border-amber-400/25 p-3.5 sm:p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium text-amber-100">
                        {tunedSpec.tuning.isSupercharged
                          ? 'Supercharger Pulley Boost Target'
                          : 'Electronic Boost Controller (Target PSI)'}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Kit default +{tunedSpec.tuning.defaultKitBoostPsi.toFixed(1)} PSI · Allowed{' '}
                        {tunedSpec.tuning.boostRangeMinPsi}–{tunedSpec.tuning.boostRangeMaxPsi} PSI
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-tabular text-sm font-bold text-amber-300">
                        +{tunedSpec.tuning.effectiveBoostTargetPsi.toFixed(1)} PSI
                      </span>
                      {boostControlled && (
                        <button
                          type="button"
                          {...scrollSafePointerButton(() =>
                            patchMods({ boostTargetPsi: null })
                          )}
                          className="touch-pan-y min-h-[28px] px-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-[10.5px] font-medium text-slate-200 cursor-pointer whitespace-nowrap"
                        >
                          Reset Kit PSI
                        </button>
                      )}
                    </div>
                  </div>

                  <input
                    type="range"
                    min={tunedSpec.tuning.boostRangeMinPsi}
                    max={tunedSpec.tuning.boostRangeMaxPsi}
                    step={0.5}
                    value={tunedSpec.tuning.effectiveBoostTargetPsi}
                    {...pointerRangeProps(
                      tunedSpec.tuning.boostRangeMinPsi,
                      tunedSpec.tuning.boostRangeMaxPsi,
                      0.5,
                      (val) => patchMods({ boostTargetPsi: val })
                    )}
                    onChange={(e) =>
                      patchMods({ boostTargetPsi: Number(e.target.value) })
                    }
                    className="touch-none w-full accent-amber-400 cursor-pointer"
                  />
                </div>
              )}

              <PartOptionGroup
                title="Engine Internals (Pistons, Rods &amp; Crank)"
                subtitle={`Redline ${tunedSpec.redlineRpm} · Max Boost ${tunedSpec.tuning.boostRangeMaxPsi} PSI`}
                value={mods.internals ?? 'STOCK'}
                options={INTERNALS_OPTIONS}
                onSelect={(internals) => patchMods({ internals })}
              />

              <PartOptionGroup
                title="Camshafts &amp; Valvetrain"
                subtitle={`Redline ${tunedSpec.redlineRpm} · Cut ${tunedSpec.fuelCutRpm} RPM`}
                value={mods.camshafts}
                options={CAMSHAFT_OPTIONS}
                columns={3}
                onSelect={(camshafts) => patchMods({ camshafts })}
              />

              <PartOptionGroup
                title="ECU Calibration &amp; Fuel Map"
                subtitle="Timing advance, boost headroom &amp; rev limit"
                value={mods.ecuTune}
                options={ECU_TUNE_OPTIONS}
                onSelect={(ecuTune) => patchMods({ ecuTune })}
              />

              <PartOptionGroup
                title="Fuel Pump &amp; High-Flow Injectors"
                subtitle="High-boost fuel pressure &amp; E85 volume headroom"
                value={mods.fuelSystem ?? 'STOCK'}
                options={FUEL_SYSTEM_OPTIONS}
                columns={3}
                onSelect={(fuelSystem) => patchMods({ fuelSystem })}
              />

              <PartOptionGroup
                title="Ignition Coils &amp; Iridium Spark Plugs"
                subtitle="Cuts high-boost misfire &amp; boosts burn clean"
                value={mods.ignitionCoils ?? 'STOCK'}
                options={IGNITION_OPTIONS}
                onSelect={(ignitionCoils) => patchMods({ ignitionCoils })}
              />

              <PartOptionGroup
                title="Radiator &amp; Electric Cooling Fans"
                subtitle={`${tunedSpec.tuning.coolingMult.toFixed(2)}x coolant thermal capacity`}
                value={mods.cooling}
                options={COOLING_OPTIONS}
                onSelect={(cooling) => patchMods({ cooling })}
              />

              <PartOptionGroup
                title="Intercooler &amp; Water-Meth Injection"
                subtitle={
                  tunedSpec.hasTurbo
                    ? `${Math.round((tunedSpec.tuning.intercoolerChargeCool - 1) * 100)}% cooler intake charge`
                    : 'Best paired with Turbo or Supercharger kit'
                }
                value={mods.intercooler ?? 'STOCK'}
                options={INTERCOOLER_OPTIONS}
                onSelect={(intercooler) => patchMods({ intercooler })}
              />

              <PartOptionGroup
                title="Oil Cooler &amp; Dry-Sump System"
                subtitle={`${tunedSpec.tuning.oilCoolingMult.toFixed(2)}x oil heat rejection`}
                value={mods.oilCooler ?? 'STOCK'}
                options={OIL_COOLER_OPTIONS}
                columns={3}
                onSelect={(oilCooler) => patchMods({ oilCooler })}
              />
            </>
          )}

          {activeTab === 'SOUND' && (
            <>
              <PartOptionGroup
                title="Exhaust Headers &amp; Manifold"
                subtitle="Primary scavenging, spool speed &amp; collector bark"
                value={mods.headers ?? 'STOCK'}
                options={HEADERS_OPTIONS}
                columns={3}
                onSelect={(headers) => patchMods({ headers })}
              />

              <PartOptionGroup
                title="Exhaust System"
                subtitle="Updates engine note, cabin bleed &amp; burnt Ti tailpipe"
                value={mods.exhaust}
                options={EXHAUST_OPTIONS}
                onSelect={(exhaust) => patchMods({ exhaust })}
              />

              <PartOptionGroup
                title="Overrun Crackles &amp; Flames"
                subtitle={
                  mods.exhaustCrackles === 'AGGRESSIVE'
                    ? 'Antilag pops &amp; visible tailpipe flame bursts'
                    : mods.exhaustCrackles === 'MILD'
                    ? 'Clean decel exhaust burbles'
                    : 'Factory overrun fuel cut'
                }
                value={mods.exhaustCrackles}
                options={EXHAUST_CRACKLE_OPTIONS}
                columns={3}
                onSelect={(exhaustCrackles) => patchMods({ exhaustCrackles })}
              />

              <PartOptionGroup
                title="Intake &amp; Throttle Bodies"
                subtitle="Changes induction bark &amp; top-end airflow"
                value={mods.intake}
                options={INTAKE_OPTIONS}
                onSelect={(intake) => patchMods({ intake })}
              />

              <PartOptionGroup
                title="Blow-Off Valve / Compressor Surge"
                subtitle={
                  !tunedSpec.hasTurbo
                    ? 'Install a Turbo kit in Power tab to activate BOV acoustics'
                    : tunedSpec.tuning.isSupercharged
                    ? 'Twin-screw supercharger uses bypass whine instead of turbo BOV'
                    : 'Controls lift-off sound when releasing throttle under boost'
                }
                value={mods.bovStyle}
                options={BOV_SOUND_OPTIONS}
                disabled={!tunedSpec.hasTurbo || tunedSpec.tuning.isSupercharged}
                onSelect={(bovStyle) => patchMods({ bovStyle })}
              />
            </>
          )}

          {activeTab === 'CHASSIS' && (
            <>
              <PartOptionGroup
                title="Flywheel &amp; Multi-Plate Clutch"
                subtitle={`${tunedSpec.tuning.revSpeedMult.toFixed(2)}x rev snap · ${Math.round((tunedSpec.tuning.clutchGripMult - 1) * 100)}% slip clamp`}
                value={mods.flywheelClutch ?? 'STOCK'}
                options={FLYWHEEL_CLUTCH_OPTIONS}
                columns={3}
                onSelect={(flywheelClutch) => patchMods({ flywheelClutch })}
              />

              <PartOptionGroup
                title="Coilovers, Sway Bars &amp; Aero Wing"
                subtitle={`${Math.round((1 - tunedSpec.tuning.suspStiffnessMult) * 100)}% flatter roll · +${Math.round(tunedSpec.tuning.aeroDownforceGain * 100)}% high-speed downforce`}
                value={mods.suspension ?? 'STOCK'}
                options={SUSPENSION_OPTIONS}
                columns={3}
                onSelect={(suspension) => patchMods({ suspension })}
              />

              <PartOptionGroup
                title="Final Drive Gear Ratio"
                subtitle={`Active Final ${tunedSpec.finalDrive.toFixed(3)}:1 · Est Vmax ${tunedSpec.topSpeedKmh} km/h`}
                value={mods.finalDrive}
                options={FINAL_DRIVE_OPTIONS}
                columns={3}
                onSelect={(finalDrive) => patchMods({ finalDrive })}
              />

              <PartOptionGroup
                title="Differential Hardware"
                subtitle={tunedSpec.diffTypeLabel}
                value={mods.differential}
                options={DIFFERENTIAL_OPTIONS}
                onSelect={(differential) => patchMods({ differential })}
              />

              <PartOptionGroup
                title="Tire Compound"
                subtitle={tunedSpec.tireSizeLabel}
                value={mods.tires}
                options={TIRE_OPTIONS}
                onSelect={(tires) => patchMods({ tires })}
              />

              <PartOptionGroup
                title="Brake System"
                subtitle={`${Math.round(tunedSpec.maxBrakeN).toLocaleString()} N clamping capacity`}
                value={mods.brakes}
                options={BRAKE_OPTIONS}
                columns={3}
                onSelect={(brakes) => patchMods({ brakes })}
              />

              <PartOptionGroup
                title="Weight Reduction"
                subtitle={`Curb weight ${tunedSpec.vehicleMassKg} kg · CdA ${tunedSpec.aeroCdA.toFixed(2)}`}
                value={mods.weightReduction}
                options={WEIGHT_OPTIONS}
                columns={3}
                onSelect={(weightReduction) => patchMods({ weightReduction })}
              />
            </>
          )}

          {activeTab === 'PRESETS' && (
            <>
              {/* Save Current Build Form */}
              <div className="rounded-xl tex-dash-vinyl border border-amber-400/25 p-3.5 sm:p-4 space-y-3">
                <div>
                  <div className="text-sm font-medium text-white">
                    Save Current Build as Preset
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {summarizeMods(mods)}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={presetNameInput}
                    maxLength={42}
                    onChange={(e) => setPresetNameInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSaveCustomPreset();
                      }
                    }}
                    placeholder={`e.g. ${baseSpec.id} Street Build`}
                    className="flex-1 min-h-[40px] px-3 rounded-xl bg-black/55 border border-white/[0.14] text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400/70"
                  />
                  <button
                    type="button"
                    {...scrollSafePointerButton(handleSaveCustomPreset)}
                    className="touch-pan-y min-h-[40px] px-4 rounded-xl bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/60 text-xs font-semibold text-amber-100 flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Preset</span>
                  </button>
                </div>
              </div>

              {/* Saved User Presets */}
              <div className="rounded-xl tex-dash-vinyl border border-white/[0.08] p-3.5 sm:p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-200">
                    Saved Presets ({savedPresets.length})
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Works across all 15 cars
                  </span>
                </div>

                {savedPresets.length === 0 ? (
                  <div className="rounded-lg bg-black/30 border border-white/[0.06] p-3 text-xs text-slate-400">
                    No custom presets saved yet. Tune your parts in Power, Sound, or Chassis and save your favorite setup above.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {savedPresets.map((preset) => (
                      <div
                        key={preset.id}
                        className="rounded-xl bg-black/35 border border-white/[0.08] p-2.5 sm:p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs sm:text-sm font-semibold text-white truncate">
                              {preset.name}
                            </span>
                            {preset.vehicleVariant && (
                              <span className="font-mono-tabular text-[10px] text-slate-400 shrink-0">
                                {preset.vehicleVariant}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {summarizeMods(preset.mods)}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            {...scrollSafePointerButton(() => handleLoadPreset(preset))}
                            className="touch-pan-y min-h-[34px] px-3 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-xs font-semibold text-sky-100 flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Load</span>
                          </button>
                          <button
                            type="button"
                            {...scrollSafePointerButton(() => handleOverwritePreset(preset.id))}
                            title="Overwrite this preset with current build"
                            className="touch-pan-y min-h-[34px] px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-[11px] font-medium text-slate-200 cursor-pointer"
                          >
                            Overwrite
                          </button>
                          <button
                            type="button"
                            {...scrollSafePointerButton(() => handleDeletePreset(preset.id))}
                            aria-label={`Delete preset ${preset.name}`}
                            title="Delete preset"
                            className="touch-pan-y min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-400/40 text-red-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Built-in Curated Presets */}
              <div className="rounded-xl tex-dash-vinyl border border-white/[0.08] p-3.5 sm:p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-200">
                    Curated Stage Presets
                  </span>
                  <span className="text-[11px] text-amber-300/90 flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5" />
                    <span>One-tap packages</span>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {BUILTIN_GARAGE_PRESETS.map((preset) => {
                    const isCurrent =
                      JSON.stringify(preset.mods) === JSON.stringify(mods);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        {...scrollSafePointerButton(() => handleLoadPreset(preset))}
                        className={`touch-pan-y min-h-[60px] p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          isCurrent
                            ? 'bg-emerald-500/15 border-emerald-400/60 text-white'
                            : 'tex-abs-switch border-white/[0.08] text-slate-300 hover:text-white hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold">{preset.name}</span>
                          {isCurrent && (
                            <span className="font-mono-tabular text-[10px] font-semibold text-emerald-300">
                              Active
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                          {summarizeMods(preset.mods)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Factory Reset Footer */}
              <div className="flex justify-end">
                <button
                  type="button"
                  {...scrollSafePointerButton(() => {
                    onUpdateMods({ ...DEFAULT_GARAGE_MODS });
                    onToast?.(`Reset ${baseSpec.vehicleTitle} to factory stock`, 'info');
                  })}
                  className="touch-pan-y min-h-[38px] px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
                  <span>Reset Current Car to Stock</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
