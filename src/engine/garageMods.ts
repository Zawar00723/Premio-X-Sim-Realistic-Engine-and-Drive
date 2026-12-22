import {
  BovSoundMod,
  BrakeKitMod,
  CamshaftMod,
  CoolingMod,
  DEFAULT_GARAGE_MODS,
  DifferentialMod,
  EcuTuneMod,
  EngineVariant,
  ExhaustCrackleMod,
  ExhaustMod,
  FinalDriveMod,
  FlywheelClutchMod,
  ForcedInductionMod,
  FuelSystemMod,
  GarageMods,
  GaragePreset,
  HeadersMod,
  IgnitionMod,
  IntakeMod,
  IntercoolerMod,
  InternalsMod,
  OilCoolerMod,
  SuspensionMod,
  TireCompoundMod,
  TRUCK_CARGO_PRESETS,
  TransmissionOverride,
  TruckCargoLoad,
  TruckCargoPreset,
  WeightReductionMod,
} from '../types/simulator';
import {
  GEAR_RATIOS_4AT,
  GEAR_RATIOS_DSG_DQ250,
  getEngineSpec,
  EngineSpec,
} from './engineCatalog';

export const GARAGE_PRESETS_STORAGE_KEY = 'premio-garage-presets-v1';
export const VEHICLE_MODS_STORAGE_KEY = 'premio-vehicle-mods-v1';

export interface ModPartOption<T extends string> {
  id: T;
  label: string;
  shortLabel: string;
  specText: string;
  effectText: string;
}

export const FORCED_INDUCTION_OPTIONS: ModPartOption<ForcedInductionMod>[] = [
  {
    id: 'STOCK',
    label: 'Factory Induction',
    shortLabel: 'Stock',
    specText: 'OEM Hardware',
    effectText: 'Uses original factory NA or turbo setup',
  },
  {
    id: 'BOLT_ON_TURBO',
    label: 'Street Ball-Bearing Turbo',
    shortLabel: 'Street Turbo',
    specText: '+11.5 PSI target',
    effectText: 'Fast mid-range spool, crisp blow-off & turbo surge',
  },
  {
    id: 'BIG_SINGLE_TURBO',
    label: 'Big Single GT35/GT42',
    shortLabel: 'Big Single',
    specText: '+21.0 PSI target',
    effectText: 'Dramatic top-end pull past 4,200 RPM & heavy flutter',
  },
  {
    id: 'TWIN_TURBO',
    label: 'Sequential Twin-Turbo',
    shortLabel: 'Twin-Turbo',
    specText: '+16.5 PSI target',
    effectText: 'Broad twin-scroll midrange & relentless upper pull',
  },
  {
    id: 'SUPERCHARGER',
    label: 'Twin-Screw Supercharger',
    shortLabel: 'Supercharger',
    specText: '+12.0 PSI instant',
    effectText: 'Zero-lag off-idle torque & positive-displacement whine',
  },
];

export const BOV_SOUND_OPTIONS: ModPartOption<BovSoundMod>[] = [
  {
    id: 'AUTO',
    label: 'Matched to Build',
    shortLabel: 'Matched',
    specText: 'Auto',
    effectText: 'Follows engine & turbo kit acoustic profile',
  },
  {
    id: 'SURGE_STUTUTU',
    label: 'Compressor Surge',
    shortLabel: 'Stututu',
    specText: 'Open WG',
    effectText: 'Loud rhythmic flutter pulses on throttle lift',
  },
  {
    id: 'TIAL_PSH',
    label: 'TiAL Q External Vent',
    shortLabel: 'TiAL Pshh',
    specText: '50mm VTA',
    effectText: 'Crisp high-pressure atmospheric air release',
  },
  {
    id: 'GTR_TWIN_CHIRP',
    label: 'Dual-Port Twin Chirp',
    shortLabel: 'Twin Chirp',
    specText: 'Dual VTA',
    effectText: 'Tight metallic twin-turbo chirp between upshifts',
  },
  {
    id: 'RX7_SEQUENTIAL',
    label: 'Sequential Double Purge',
    shortLabel: 'Seq Purge',
    specText: 'Twin Stage',
    effectText: 'Staggered high-frequency sequential vent',
  },
  {
    id: 'RECIRC_QUIET',
    label: 'Stealth Recirc Valve',
    shortLabel: 'OEM Recirc',
    specText: 'Quiet',
    effectText: 'Subtle damped cabin bypass',
  },
];

export const INTAKE_OPTIONS: ModPartOption<IntakeMod>[] = [
  {
    id: 'STOCK',
    label: 'OEM Airbox & Resonator',
    shortLabel: 'Stock',
    specText: 'Baseline',
    effectText: 'Quiet factory intake path',
  },
  {
    id: 'SHORT_RAM',
    label: 'Open Cone Short Ram',
    shortLabel: 'Cone Ram',
    specText: '+2% power',
    effectText: 'Sharper induction hiss & throttle snap',
  },
  {
    id: 'CARBON_CAI',
    label: 'Carbon Cold-Air Intake',
    shortLabel: 'Carbon CAI',
    specText: '+4% power',
    effectText: 'Cooler intake charge & deeper throttle roar',
  },
  {
    id: 'ITB_STACKS',
    label: 'Individual Throttle Bodies',
    shortLabel: 'ITB Stacks',
    specText: '+6% top',
    effectText: 'Raw brassy induction bark & instant blade response',
  },
];

export const EXHAUST_OPTIONS: ModPartOption<ExhaustMod>[] = [
  {
    id: 'STOCK',
    label: 'OEM Silenced Exhaust',
    shortLabel: 'Stock',
    specText: 'Quiet',
    effectText: 'Factory muffler & catalytic flow',
  },
  {
    id: 'SPORT_AXLEBACK',
    label: 'Sport Axle-Back Muffler',
    shortLabel: 'Axle-Back',
    specText: '+2% power',
    effectText: 'Warm deeper tone without highway drone',
  },
  {
    id: 'CATBACK_DOWNPIPE',
    label: 'Catback + High-Flow Downpipe',
    shortLabel: 'Catback DP',
    specText: '+5% power',
    effectText: 'Faster turbo spool & punchy exhaust bark',
  },
  {
    id: 'TITANIUM_STRAIGHT',
    label: 'Titanium Straight-Pipe',
    shortLabel: 'Ti Straight',
    specText: '+8% power',
    effectText: 'Full race rasp, burnt Ti tip & loudest note',
  },
];

export const EXHAUST_CRACKLE_OPTIONS: ModPartOption<ExhaustCrackleMod>[] = [
  {
    id: 'OFF',
    label: 'Clean Overrun',
    shortLabel: 'Off',
    specText: 'OEM Fuel Cut',
    effectText: 'Smooth decel fuel cut with zero pops',
  },
  {
    id: 'MILD',
    label: 'Street Burble Tune',
    shortLabel: 'Mild Burble',
    specText: '> 3,200 RPM',
    effectText: 'Crisp overrun crackles on throttle lift',
  },
  {
    id: 'AGGRESSIVE',
    label: 'Antilag Pops & Flames',
    shortLabel: 'Pops + Flame',
    specText: '> 2,600 RPM',
    effectText: 'Sharp bangs & visible tailpipe flame flashes',
  },
];

export const CAMSHAFT_OPTIONS: ModPartOption<CamshaftMod>[] = [
  {
    id: 'STOCK',
    label: 'OEM Camshafts',
    shortLabel: 'Stock',
    specText: 'OEM Lift',
    effectText: 'Glass-smooth idle & factory rev ceiling',
  },
  {
    id: 'STREET_STAGE1',
    label: 'Stage 1 Street Cams',
    shortLabel: 'Stage 1',
    specText: '+5% · +300 RPM',
    effectText: 'Subtle cam lope & stronger upper-RPM pull',
  },
  {
    id: 'RACE_STAGE2',
    label: 'Stage 2 High-Lift Cams',
    shortLabel: 'Stage 2',
    specText: '+10% · +650 RPM',
    effectText: 'Choppy race idle & ferocious top-end scream',
  },
];

export const ECU_TUNE_OPTIONS: ModPartOption<EcuTuneMod>[] = [
  {
    id: 'STOCK',
    label: 'Factory ECU Map',
    shortLabel: 'Stock',
    specText: 'OEM Map',
    effectText: 'Factory ignition timing & limiter',
  },
  {
    id: 'STAGE1_REMAP',
    label: 'Stage 1 Octane Remap',
    shortLabel: 'Stage 1',
    specText: '+8% · +2 PSI',
    effectText: 'Crisper timing, +200 RPM fuel cut',
  },
  {
    id: 'STAGE2_E85',
    label: 'Stage 2 E85 Flex Fuel',
    shortLabel: 'Stage 2 E85',
    specText: '+14% · +4 PSI',
    effectText: 'High-octane timing advance & cooler combustion',
  },
  {
    id: 'RACE_STANDALONE',
    label: 'Standalone Race ECU',
    shortLabel: 'Standalone',
    specText: '+20% · +6 PSI',
    effectText: 'Maximum power map & +500 RPM fuel cut',
  },
];

export const COOLING_OPTIONS: ModPartOption<CoolingMod>[] = [
  {
    id: 'STOCK',
    label: 'OEM Radiator & Single Fan',
    shortLabel: 'Stock',
    specText: '1.0x',
    effectText: 'Factory 1-row radiator core & thermal capacity',
  },
  {
    id: 'ALUMINUM_FMIC',
    label: '2-Row Alloy Core Radiator',
    shortLabel: '2-Row Alloy',
    specText: '+35% cool',
    effectText: 'Brazed twin-row aluminum radiator delays boil-over under load',
  },
  {
    id: 'RACE_TRIPLE_PASS',
    label: '3-Row Triple-Pass Race Rad',
    shortLabel: 'Triple-Pass',
    specText: '+72% cool',
    effectText: 'High-flow triple-pass coolant routing for sustained track runs',
  },
  {
    id: 'BILLET_DUAL_FAN',
    label: '4-Row Billet + Dual Shroud Fans',
    shortLabel: 'Billet + Fans',
    specText: '+115% cool',
    effectText: 'Massive 4-row core & high-CFM dual electric fans kill heat soak',
  },
];

export const INTERCOOLER_OPTIONS: ModPartOption<IntercoolerMod>[] = [
  {
    id: 'STOCK',
    label: 'OEM Charge Pipe / Top-Mount',
    shortLabel: 'Stock',
    specText: 'Baseline',
    effectText: 'Factory charge-air cooling capacity',
  },
  {
    id: 'STREET_FMIC',
    label: 'Bar-and-Plate Front Mount IC',
    shortLabel: 'Street FMIC',
    specText: '+3% boost',
    effectText: 'Denser intake charge & cooler top-end pulls on boosted builds',
  },
  {
    id: 'RACE_GARRETT_FMIC',
    label: '3.5" Race Core FMIC + Hard Pipes',
    shortLabel: 'Race FMIC',
    specText: '+6% · +2 PSI',
    effectText: 'High-efficiency core drops boost heat & raises knock threshold',
  },
  {
    id: 'WATER_METH_IC',
    label: 'Air-to-Water + Water/Meth Kit',
    shortLabel: 'WMI Charge',
    specText: '+10% · +4 PSI',
    effectText: '50/50 methanol injection chills intake temps & maximizes boost timing',
  },
];

export const OIL_COOLER_OPTIONS: ModPartOption<OilCoolerMod>[] = [
  {
    id: 'STOCK',
    label: 'OEM Factory Oil Exchange',
    shortLabel: 'Stock',
    specText: '1.0x',
    effectText: 'Standard sump oil cooling via coolant block heat exchanger',
  },
  {
    id: 'THERMOSTATIC_13ROW',
    label: '13-Row Thermostatic Oil Cooler',
    shortLabel: '13-Row Cooler',
    specText: '+36% oil cool',
    effectText: 'Stabilizes oil temps & slows oil breakdown during hard pulls',
  },
  {
    id: 'DRY_SUMP_25ROW',
    label: 'Dry-Sump + 25-Row Core',
    shortLabel: 'Dry Sump',
    specText: '+78% oil cool',
    effectText: 'Competition oil scavenge pump prevents starvation & oil overheat',
  },
];

export const HEADERS_OPTIONS: ModPartOption<HeadersMod>[] = [
  {
    id: 'STOCK',
    label: 'OEM Cast Exhaust Manifold',
    shortLabel: 'Stock',
    specText: 'OEM Flow',
    effectText: 'Factory manifold & primary collector',
  },
  {
    id: 'EQUAL_LENGTH_SS',
    label: 'Equal-Length Stainless Headers',
    shortLabel: 'EL Headers',
    specText: '+3% · Spool+',
    effectText: 'Balanced exhaust scavenging, crisp bark & faster turbo spool',
  },
  {
    id: 'TUBULAR_TITANIUM',
    label: 'Inconel / Ti Tubular Race Manifold',
    shortLabel: 'Tubular Ti',
    specText: '+6% · High-RPM',
    effectText: 'Thin-wall race collectors scream at redline & amplify pops',
  },
];

export const INTERNALS_OPTIONS: ModPartOption<InternalsMod>[] = [
  {
    id: 'STOCK',
    label: 'OEM Pistons, Rods & Crank',
    shortLabel: 'Stock Block',
    specText: 'Factory',
    effectText: 'Stock rotating assembly & compression',
  },
  {
    id: 'FORGED_STREET',
    label: 'Forged Pistons & H-Beam Rods',
    shortLabel: 'Forged Block',
    specText: '+6% · +6 PSI',
    effectText: 'Reinforced bottom end handles higher boost pressure safely',
  },
  {
    id: 'BILLET_STROKER',
    label: 'Billet Crank Stroker Kit',
    shortLabel: 'Stroker Kit',
    specText: '+14% Tq · +10 PSI',
    effectText: 'Longer stroke builds huge midrange torque & massive boost ceiling',
  },
  {
    id: 'TITANIUM_HIGH_REV',
    label: 'Ti Rods + Ported Race Head',
    shortLabel: 'Ti High-Rev',
    specText: '+10% · +800 RPM',
    effectText: 'Featherweight titanium internals wind cleanly to extreme RPM',
  },
];

export const FUEL_SYSTEM_OPTIONS: ModPartOption<FuelSystemMod>[] = [
  {
    id: 'STOCK',
    label: 'OEM Fuel Pump & Injectors',
    shortLabel: 'Stock Fuel',
    specText: 'OEM Flow',
    effectText: 'Standard factory fuel rail capacity',
  },
  {
    id: 'WALBRO_550CC',
    label: '340LPH Pump + 550cc Injectors',
    shortLabel: '550cc Fuel',
    specText: '+3% · +3 PSI',
    effectText: 'Steady high-RPM fuel pressure for street turbo builds',
  },
  {
    id: 'DUAL_PUMP_1300CC',
    label: 'Twin-Pump Surge Tank + 1300cc',
    shortLabel: '1300cc Dual',
    specText: '+7% · +6 PSI',
    effectText: 'Unlimited E85 & 45+ PSI high-boost race fuel delivery',
  },
];

export const IGNITION_OPTIONS: ModPartOption<IgnitionMod>[] = [
  {
    id: 'STOCK',
    label: 'OEM Ignition Coils & Plugs',
    shortLabel: 'Stock Coils',
    specText: '1.0x Spark',
    effectText: 'Standard factory dwell & spark energy',
  },
  {
    id: 'IRIDIUM_HIGH_ENERGY',
    label: 'High-Energy Coils + Cold Iridium',
    shortLabel: 'Race Coils',
    specText: '+2.5% · Clean Burn',
    effectText: 'Prevents high-boost spark blowout, cuts misfires & sharpens flames',
  },
];

export const FLYWHEEL_CLUTCH_OPTIONS: ModPartOption<FlywheelClutchMod>[] = [
  {
    id: 'STOCK',
    label: 'OEM Flywheel & Clutch / Converter',
    shortLabel: 'Stock Drive',
    specText: '1.0x Rev',
    effectText: 'Smooth daily drivability & factory rotating inertia',
  },
  {
    id: 'LIGHTWEIGHT_STREET',
    label: 'Chromoly Flywheel + Stage 2 Clutch',
    shortLabel: 'Chromoly LW',
    specText: '+28% Rev',
    effectText: 'Noticeably quicker free-rev snap & stronger torque holding',
  },
  {
    id: 'CARBON_TWIN_PLATE',
    label: 'Billet Twin-Plate Carbon Clutch',
    shortLabel: 'Carbon Twin',
    specText: '+56% Rev',
    effectText: 'Razor-sharp race throttle blip, fast shifts & zero slip',
  },
];

export const SUSPENSION_OPTIONS: ModPartOption<SuspensionMod>[] = [
  {
    id: 'STOCK',
    label: 'OEM Dampers & Sway Bars',
    shortLabel: 'Stock Susp',
    specText: '1.0x Roll',
    effectText: 'Factory street ride compliance',
  },
  {
    id: 'STREET_COILOVERS',
    label: 'Monotube Coilovers + Front Lip',
    shortLabel: 'Coilovers',
    specText: '-28% Roll · Aero',
    effectText: 'Flatter cornering stance & planted front-end bite in 3D Drive',
  },
  {
    id: 'TRACK_AERO_COILOVERS',
    label: '3-Way Track Coilovers + GT Aero',
    shortLabel: 'Track Aero',
    specText: '-50% Roll · +DF',
    effectText: 'Stiff chassis balance & high-speed downforce grip on track',
  },
];

export const FINAL_DRIVE_OPTIONS: ModPartOption<FinalDriveMod>[] = [
  {
    id: 'SHORT_ACCEL',
    label: 'Short Gears (Acceleration)',
    shortLabel: 'Short 1.15x',
    specText: 'Launch +15%',
    effectText: 'Explosive acceleration through gears, lower top speed',
  },
  {
    id: 'STOCK',
    label: 'Factory Final Drive',
    shortLabel: 'Stock',
    specText: 'OEM Ratio',
    effectText: 'Balanced factory speed vs acceleration',
  },
  {
    id: 'LONG_TOP_SPEED',
    label: 'Tall Highway / Top Speed',
    shortLabel: 'Tall 0.86x',
    specText: 'Vmax +16%',
    effectText: 'Longer gear pulls & higher terminal velocity',
  },
];

export const DIFFERENTIAL_OPTIONS: ModPartOption<DifferentialMod>[] = [
  {
    id: 'STOCK',
    label: 'OEM Differential',
    shortLabel: 'Stock',
    specText: 'Factory',
    effectText: 'Retains stock Open or OEM LSD',
  },
  {
    id: 'CLUTCH_2WAY_LSD',
    label: '2-Way Mechanical Clutch LSD',
    shortLabel: '2-Way LSD',
    specText: 'Dual Lock',
    effectText: 'Locks both wheels cleanly on launch & slides',
  },
];

export const TIRE_OPTIONS: ModPartOption<TireCompoundMod>[] = [
  {
    id: 'STOCK',
    label: 'OEM Street Tires',
    shortLabel: 'Stock',
    specText: '1.0x μ',
    effectText: 'Factory tire grip & progressive slip',
  },
  {
    id: 'SPORT_SUMMER',
    label: 'Max Performance Summer',
    shortLabel: 'Summer +11%',
    specText: '+0.11 μ',
    effectText: 'Sharper cornering & dry launch bite',
  },
  {
    id: 'SEMI_SLICK',
    label: 'Track Semi-Slick R-Comp',
    shortLabel: 'Semi-Slick',
    specText: '+0.23 μ',
    effectText: 'Serious track grip & high lateral G hold',
  },
  {
    id: 'DRAG_SLICK',
    label: 'Drag Radials / Slicks',
    shortLabel: 'Drag Slick',
    specText: '+0.34 μ',
    effectText: 'Dead-hook launch grip for boosted pulls',
  },
];

export const BRAKE_OPTIONS: ModPartOption<BrakeKitMod>[] = [
  {
    id: 'STOCK',
    label: 'Factory Brake Hardware',
    shortLabel: 'Stock',
    specText: '1.0x',
    effectText: 'Original calipers & rotors',
  },
  {
    id: 'SLOTTED_SPORT',
    label: '4-Piston Slotted Sport',
    shortLabel: 'Sport 4-Pot',
    specText: '+18% stop',
    effectText: 'Firmer pedal bite & reduced high-speed fade',
  },
  {
    id: 'CARBON_CERAMIC',
    label: '6-Piston Carbon-Ceramic',
    shortLabel: 'Carbon-Ceramic',
    specText: '+34% stop',
    effectText: 'Track-grade stopping power',
  },
];

export const WEIGHT_OPTIONS: ModPartOption<WeightReductionMod>[] = [
  {
    id: 'STOCK',
    label: 'Full Factory Curb Weight',
    shortLabel: 'Stock',
    specText: '0 kg',
    effectText: 'Full interior & steel panels',
  },
  {
    id: 'STAGE1_INTERIOR',
    label: 'Lightweight Wheels & Trim',
    shortLabel: 'Stage 1 (-85 kg)',
    specText: '-85 kg',
    effectText: 'Forged wheels, bucket seats & spare delete',
  },
  {
    id: 'STAGE2_CARBON',
    label: 'Carbon Panels & Stripped',
    shortLabel: 'Stage 2 (-175 kg)',
    specText: '-175 kg',
    effectText: 'Dry-carbon hood/trunk & full weight strip',
  },
];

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
  6: 0.8,
};

const SWAP_RATIOS_DSG6: Record<number, number> = {
  [-1]: -3.4,
  0: 0,
  1: 3.56,
  2: 2.2,
  3: 1.52,
  4: 1.15,
  5: 0.9,
  6: 0.74,
};

const SWAP_RATIOS_6AT: Record<number, number> = {
  [-1]: -3.4,
  0: 0,
  1: 3.85,
  2: 2.28,
  3: 1.53,
  4: 1.15,
  5: 0.86,
  6: 0.69,
};

export interface TuningRuntimeProfile {
  isModified: boolean;
  isSupercharged: boolean;
  spoolRateMult: number;
  spoolMinRpm: number;
  boostRangeMinPsi: number;
  boostRangeMaxPsi: number;
  defaultKitBoostPsi: number;
  effectiveBoostTargetPsi: number;
  addedTurboTorqueGain: number;
  coolingMult: number;
  oilCoolingMult: number;
  intercoolerChargeCool: number;
  revSpeedMult: number;
  ignitionStabilityBonus: number;
  crackleIntensityMult: number;
  suspStiffnessMult: number;
  aeroDragMult: number;
  aeroDownforceGain: number;
  clutchGripMult: number;
  intakeRoar: number;
  exhaustBark: number;
  exhaustVolumeGain: number;
  crackleLevel: 0 | 1 | 2;
  camChop: number;
  bovStyleCode: number; // 0=auto, 1=surge, 2=tial_psh, 3=gtr_chirp, 4=rx7_seq, 5=recirc_quiet
  fuelBurnMult: number;
  decelCrackleFuelAdd: number;
}

export type TunedEngineSpec = EngineSpec & {
  tuning: TuningRuntimeProfile;
};

export function areGarageModsStock(mods?: GarageMods): boolean {
  if (!mods) return true;
  return (
    mods.forcedInduction === 'STOCK' &&
    mods.boostTargetPsi === null &&
    mods.bovStyle === 'AUTO' &&
    mods.intake === 'STOCK' &&
    (mods.headers ?? 'STOCK') === 'STOCK' &&
    mods.exhaust === 'STOCK' &&
    mods.exhaustCrackles === 'OFF' &&
    mods.camshafts === 'STOCK' &&
    (mods.internals ?? 'STOCK') === 'STOCK' &&
    (mods.fuelSystem ?? 'STOCK') === 'STOCK' &&
    (mods.ignitionCoils ?? 'STOCK') === 'STOCK' &&
    mods.ecuTune === 'STOCK' &&
    mods.cooling === 'STOCK' &&
    (mods.intercooler ?? 'STOCK') === 'STOCK' &&
    (mods.oilCooler ?? 'STOCK') === 'STOCK' &&
    (mods.flywheelClutch ?? 'STOCK') === 'STOCK' &&
    (mods.suspension ?? 'STOCK') === 'STOCK' &&
    mods.finalDrive === 'STOCK' &&
    mods.differential === 'STOCK' &&
    mods.tires === 'STOCK' &&
    mods.brakes === 'STOCK' &&
    mods.weightReduction === 'STOCK'
  );
}

export function sanitizeGarageMods(raw: unknown): GarageMods {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_GARAGE_MODS };
  }
  const obj = raw as Record<string, unknown>;
  const pick = <T extends string>(val: unknown, allowed: readonly T[], fb: T): T =>
    typeof val === 'string' && (allowed as readonly string[]).includes(val) ? (val as T) : fb;

  const forcedInduction = pick<ForcedInductionMod>(
    obj.forcedInduction,
    ['STOCK', 'BOLT_ON_TURBO', 'BIG_SINGLE_TURBO', 'TWIN_TURBO', 'SUPERCHARGER'],
    DEFAULT_GARAGE_MODS.forcedInduction
  );

  let boostTargetPsi: number | null = null;
  if (typeof obj.boostTargetPsi === 'number' && Number.isFinite(obj.boostTargetPsi)) {
    boostTargetPsi = Math.round(Math.max(4, Math.min(50, obj.boostTargetPsi)) * 2) / 2;
  }

  return {
    forcedInduction,
    boostTargetPsi,
    bovStyle: pick<BovSoundMod>(
      obj.bovStyle,
      ['AUTO', 'SURGE_STUTUTU', 'TIAL_PSH', 'GTR_TWIN_CHIRP', 'RX7_SEQUENTIAL', 'RECIRC_QUIET'],
      DEFAULT_GARAGE_MODS.bovStyle
    ),
    intake: pick<IntakeMod>(
      obj.intake,
      ['STOCK', 'SHORT_RAM', 'CARBON_CAI', 'ITB_STACKS'],
      DEFAULT_GARAGE_MODS.intake
    ),
    headers: pick<HeadersMod>(
      obj.headers,
      ['STOCK', 'EQUAL_LENGTH_SS', 'TUBULAR_TITANIUM'],
      DEFAULT_GARAGE_MODS.headers
    ),
    exhaust: pick<ExhaustMod>(
      obj.exhaust,
      ['STOCK', 'SPORT_AXLEBACK', 'CATBACK_DOWNPIPE', 'TITANIUM_STRAIGHT'],
      DEFAULT_GARAGE_MODS.exhaust
    ),
    exhaustCrackles: pick<ExhaustCrackleMod>(
      obj.exhaustCrackles,
      ['OFF', 'MILD', 'AGGRESSIVE'],
      DEFAULT_GARAGE_MODS.exhaustCrackles
    ),
    camshafts: pick<CamshaftMod>(
      obj.camshafts,
      ['STOCK', 'STREET_STAGE1', 'RACE_STAGE2'],
      DEFAULT_GARAGE_MODS.camshafts
    ),
    internals: pick<InternalsMod>(
      obj.internals,
      ['STOCK', 'FORGED_STREET', 'BILLET_STROKER', 'TITANIUM_HIGH_REV'],
      DEFAULT_GARAGE_MODS.internals
    ),
    fuelSystem: pick<FuelSystemMod>(
      obj.fuelSystem,
      ['STOCK', 'WALBRO_550CC', 'DUAL_PUMP_1300CC'],
      DEFAULT_GARAGE_MODS.fuelSystem
    ),
    ignitionCoils: pick<IgnitionMod>(
      obj.ignitionCoils,
      ['STOCK', 'IRIDIUM_HIGH_ENERGY'],
      DEFAULT_GARAGE_MODS.ignitionCoils
    ),
    ecuTune: pick<EcuTuneMod>(
      obj.ecuTune,
      ['STOCK', 'STAGE1_REMAP', 'STAGE2_E85', 'RACE_STANDALONE'],
      DEFAULT_GARAGE_MODS.ecuTune
    ),
    cooling: pick<CoolingMod>(
      obj.cooling,
      ['STOCK', 'ALUMINUM_FMIC', 'RACE_TRIPLE_PASS', 'BILLET_DUAL_FAN'],
      DEFAULT_GARAGE_MODS.cooling
    ),
    intercooler: pick<IntercoolerMod>(
      obj.intercooler,
      ['STOCK', 'STREET_FMIC', 'RACE_GARRETT_FMIC', 'WATER_METH_IC'],
      DEFAULT_GARAGE_MODS.intercooler
    ),
    oilCooler: pick<OilCoolerMod>(
      obj.oilCooler,
      ['STOCK', 'THERMOSTATIC_13ROW', 'DRY_SUMP_25ROW'],
      DEFAULT_GARAGE_MODS.oilCooler
    ),
    flywheelClutch: pick<FlywheelClutchMod>(
      obj.flywheelClutch,
      ['STOCK', 'LIGHTWEIGHT_STREET', 'CARBON_TWIN_PLATE'],
      DEFAULT_GARAGE_MODS.flywheelClutch
    ),
    suspension: pick<SuspensionMod>(
      obj.suspension,
      ['STOCK', 'STREET_COILOVERS', 'TRACK_AERO_COILOVERS'],
      DEFAULT_GARAGE_MODS.suspension
    ),
    finalDrive: pick<FinalDriveMod>(
      obj.finalDrive,
      ['SHORT_ACCEL', 'STOCK', 'LONG_TOP_SPEED'],
      DEFAULT_GARAGE_MODS.finalDrive
    ),
    differential: pick<DifferentialMod>(
      obj.differential,
      ['STOCK', 'CLUTCH_2WAY_LSD'],
      DEFAULT_GARAGE_MODS.differential
    ),
    tires: pick<TireCompoundMod>(
      obj.tires,
      ['STOCK', 'SPORT_SUMMER', 'SEMI_SLICK', 'DRAG_SLICK'],
      DEFAULT_GARAGE_MODS.tires
    ),
    brakes: pick<BrakeKitMod>(
      obj.brakes,
      ['STOCK', 'SLOTTED_SPORT', 'CARBON_CERAMIC'],
      DEFAULT_GARAGE_MODS.brakes
    ),
    weightReduction: pick<WeightReductionMod>(
      obj.weightReduction,
      ['STOCK', 'STAGE1_INTERIOR', 'STAGE2_CARBON'],
      DEFAULT_GARAGE_MODS.weightReduction
    ),
  };
}

export function isSemiTruckVariant(variant: EngineVariant): boolean {
  return (
    variant === 'ACTROS-OM471' ||
    variant === 'VOLVO-D16' ||
    variant === 'SCANIA-V8' ||
    variant === 'CUMMINS-ISX' ||
    variant === 'MAN-TGX-D26'
  );
}

export function getTruckCargoSpec(
  spec: Pick<EngineSpec, 'id' | 'vehicleKind'>,
  cargoLoad?: TruckCargoLoad
): TruckCargoPreset {
  if (spec.vehicleKind !== 'TRUCK' || !isSemiTruckVariant(spec.id)) {
    return TRUCK_CARGO_PRESETS.BOBTAIL;
  }
  return cargoLoad && cargoLoad in TRUCK_CARGO_PRESETS
    ? TRUCK_CARGO_PRESETS[cargoLoad]
    : TRUCK_CARGO_PRESETS.BOBTAIL;
}

function getBaseWithTx(variant: EngineVariant, transmissionOverride: TransmissionOverride): EngineSpec {
  const base = getEngineSpec(variant);
  if (
    !transmissionOverride ||
    transmissionOverride === 'STOCK' ||
    transmissionOverride === base.transmissionType ||
    base.vehicleKind === 'BIKE' ||
    isSemiTruckVariant(base.id)
  ) {
    return base;
  }
  if (transmissionOverride === '5MT') {
    return { ...base, transmissionType: '5MT', transmissionLabel: '5MT Swap', gearRatios: SWAP_RATIOS_5MT };
  }
  if (transmissionOverride === '6MT') {
    return { ...base, transmissionType: '6MT', transmissionLabel: '6MT Swap', gearRatios: SWAP_RATIOS_6MT };
  }
  if (transmissionOverride === 'DSG6') {
    return { ...base, transmissionType: 'DSG6', transmissionLabel: '6-DCT Swap', gearRatios: SWAP_RATIOS_DSG6 };
  }
  return { ...base, transmissionType: '6AT', transmissionLabel: '6AT Swap', gearRatios: SWAP_RATIOS_6AT };
}

export function getNaFlowAndTuneMultiplier(
  rpm: number,
  spec: EngineSpec,
  mods?: GarageMods
): number {
  const m = mods ?? DEFAULT_GARAGE_MODS;
  let mult = 1.0;

  if (m.intake === 'SHORT_RAM') mult *= 1.02;
  else if (m.intake === 'CARBON_CAI') mult *= 1.04;
  else if (m.intake === 'ITB_STACKS') {
    const midHigh = Math.max(0, Math.min(1, (rpm - 2600) / Math.max(2500, spec.redlineRpm - 2600)));
    mult *= 1.02 + midHigh * 0.05;
  }

  if (m.headers === 'EQUAL_LENGTH_SS') mult *= 1.03;
  else if (m.headers === 'TUBULAR_TITANIUM') {
    const highBand = Math.max(0, Math.min(1, (rpm - 2400) / Math.max(2400, spec.redlineRpm - 2400)));
    mult *= 1.03 + highBand * 0.04;
  }

  if (m.exhaust === 'SPORT_AXLEBACK') mult *= 1.02;
  else if (m.exhaust === 'CATBACK_DOWNPIPE') mult *= 1.05;
  else if (m.exhaust === 'TITANIUM_STRAIGHT') mult *= 1.08;

  if (m.camshafts === 'STREET_STAGE1') {
    const lowDrop = rpm < 1800 ? -0.025 : 0;
    const topGain = Math.max(0, Math.min(1, (rpm - 2500) / Math.max(2400, spec.redlineRpm - 2500))) * 0.065;
    mult *= 1 + lowDrop + topGain;
  } else if (m.camshafts === 'RACE_STAGE2') {
    const lowDrop = rpm < 2300 ? -0.055 * (1 - rpm / 2300) : 0;
    const topGain = Math.max(0, Math.min(1, (rpm - 2900) / Math.max(2200, spec.redlineRpm - 2900))) * 0.135;
    mult *= 1 + lowDrop + topGain;
  }

  if (m.internals === 'FORGED_STREET') mult *= 1.06;
  else if (m.internals === 'BILLET_STROKER') mult *= 1.14;
  else if (m.internals === 'TITANIUM_HIGH_REV') {
    const hiRevFrac = Math.max(0, Math.min(1, (rpm - 3200) / Math.max(2600, spec.redlineRpm - 3200)));
    mult *= 1.04 + hiRevFrac * 0.09;
  }

  if (m.fuelSystem === 'WALBRO_550CC') mult *= 1.03;
  else if (m.fuelSystem === 'DUAL_PUMP_1300CC') mult *= 1.07;

  if (m.ignitionCoils === 'IRIDIUM_HIGH_ENERGY') mult *= 1.025;

  if (m.ecuTune === 'STAGE1_REMAP') mult *= 1.08;
  else if (m.ecuTune === 'STAGE2_E85') mult *= 1.14;
  else if (m.ecuTune === 'RACE_STANDALONE') mult *= 1.2;

  return mult;
}

export function getTunedEngineSpec(
  variant: EngineVariant,
  transmissionOverride: TransmissionOverride = 'STOCK',
  mods?: GarageMods
): TunedEngineSpec {
  const base = getBaseWithTx(variant, transmissionOverride);
  const m = mods ? sanitizeGarageMods(mods) : DEFAULT_GARAGE_MODS;

  const ecuBoostAdd =
    m.ecuTune === 'STAGE1_REMAP'
      ? 2.0
      : m.ecuTune === 'STAGE2_E85'
      ? 4.0
      : m.ecuTune === 'RACE_STANDALONE'
      ? 6.0
      : 0;

  const ecuRpmAdd =
    m.ecuTune === 'STAGE1_REMAP'
      ? 250
      : m.ecuTune === 'STAGE2_E85'
      ? 450
      : m.ecuTune === 'RACE_STANDALONE'
      ? 700
      : 0;

  const camRpmAdd =
    m.camshafts === 'STREET_STAGE1' ? 300 : m.camshafts === 'RACE_STAGE2' ? 650 : 0;

  const internalsRpmAdd =
    m.internals === 'TITANIUM_HIGH_REV' ? 800 : m.internals === 'FORGED_STREET' ? 200 : 0;

  const redlineRpm = base.redlineRpm + camRpmAdd + internalsRpmAdd + Math.round(ecuRpmAdd * 0.65);
  const fuelCutRpm = Math.max(redlineRpm + 250, base.fuelCutRpm + camRpmAdd + internalsRpmAdd + ecuRpmAdd);

  const internalsBoostHeadroom =
    m.internals === 'BILLET_STROKER'
      ? 10
      : m.internals === 'FORGED_STREET' || m.internals === 'TITANIUM_HIGH_REV'
      ? 6
      : 0;
  const fuelBoostHeadroom =
    m.fuelSystem === 'DUAL_PUMP_1300CC' ? 6 : m.fuelSystem === 'WALBRO_550CC' ? 3 : 0;
  const icBoostHeadroom =
    m.intercooler === 'WATER_METH_IC' ? 4 : m.intercooler === 'RACE_GARRETT_FMIC' ? 2 : 0;
  const totalHeadroomPsi = internalsBoostHeadroom + fuelBoostHeadroom + icBoostHeadroom;

  // Forced induction characteristics (supporting up to 50 PSI when built)
  let hasTurbo = base.hasTurbo;
  let isTwinTurbo = base.isTwinTurbo;
  let isSupercharged = false;
  let offThrottleFlutter = base.offThrottleFlutter;
  let boostRangeMinPsi = 5;
  let boostRangeMaxPsi = 30;
  let defaultKitBoostPsi = base.hasTurbo ? base.maxBoostPsi : 0;

  if (m.forcedInduction === 'STOCK') {
    defaultKitBoostPsi = base.hasTurbo ? Math.max(0, base.maxBoostPsi + ecuBoostAdd) : 0;
    boostRangeMinPsi = base.hasTurbo ? Math.max(5, Math.round(base.maxBoostPsi * 0.5)) : 4;
    boostRangeMaxPsi = Math.min(50, (base.hasTurbo ? Math.max(26, Math.round(base.maxBoostPsi + 16)) : 22) + totalHeadroomPsi);
  } else if (m.forcedInduction === 'BOLT_ON_TURBO') {
    hasTurbo = true;
    isTwinTurbo = false;
    offThrottleFlutter = true;
    defaultKitBoostPsi = (base.hasTurbo ? Math.max(base.maxBoostPsi + 2.5, 13.5) : 11.5) + ecuBoostAdd;
    boostRangeMinPsi = 5;
    boostRangeMaxPsi = Math.min(50, 26 + totalHeadroomPsi);
  } else if (m.forcedInduction === 'BIG_SINGLE_TURBO') {
    hasTurbo = true;
    isTwinTurbo = false;
    offThrottleFlutter = true;
    defaultKitBoostPsi = (base.hasTurbo ? Math.max(base.maxBoostPsi + 7.5, 22.0) : 20.5) + ecuBoostAdd;
    boostRangeMinPsi = 8;
    boostRangeMaxPsi = Math.min(50, 38 + totalHeadroomPsi);
  } else if (m.forcedInduction === 'TWIN_TURBO') {
    hasTurbo = true;
    isTwinTurbo = true;
    offThrottleFlutter = true;
    defaultKitBoostPsi = (base.hasTurbo ? Math.max(base.maxBoostPsi + 4.5, 18.0) : 16.5) + ecuBoostAdd;
    boostRangeMinPsi = 6;
    boostRangeMaxPsi = Math.min(50, 34 + totalHeadroomPsi);
  } else if (m.forcedInduction === 'SUPERCHARGER') {
    hasTurbo = true;
    isTwinTurbo = false;
    isSupercharged = true;
    offThrottleFlutter = false;
    defaultKitBoostPsi = 12.5 + ecuBoostAdd;
    boostRangeMinPsi = 5;
    boostRangeMaxPsi = Math.min(34, 24 + Math.round(totalHeadroomPsi * 0.5));
  }

  const effectiveBoostTargetPsi = hasTurbo
    ? m.boostTargetPsi !== null
      ? Math.max(boostRangeMinPsi, Math.min(boostRangeMaxPsi, m.boostTargetPsi))
      : Math.min(boostRangeMaxPsi, defaultKitBoostPsi)
    : 0;

  // BOV style override & audio flag
  let bovStyleCode = 0;
  if (m.bovStyle === 'SURGE_STUTUTU') {
    bovStyleCode = 1;
    offThrottleFlutter = hasTurbo && !isSupercharged;
  } else if (m.bovStyle === 'TIAL_PSH') {
    bovStyleCode = 2;
    offThrottleFlutter = hasTurbo && !isSupercharged;
  } else if (m.bovStyle === 'GTR_TWIN_CHIRP') {
    bovStyleCode = 3;
    offThrottleFlutter = hasTurbo && !isSupercharged;
  } else if (m.bovStyle === 'RX7_SEQUENTIAL') {
    bovStyleCode = 4;
    offThrottleFlutter = hasTurbo && !isSupercharged;
  } else if (m.bovStyle === 'RECIRC_QUIET') {
    bovStyleCode = 5;
    offThrottleFlutter = false;
  }

  // Spool rate & threshold
  const exhaustSpoolBonus =
    (m.exhaust === 'CATBACK_DOWNPIPE' ? 1.16 : m.exhaust === 'TITANIUM_STRAIGHT' ? 1.24 : m.exhaust === 'SPORT_AXLEBACK' ? 1.05 : 1.0) *
    (m.headers === 'TUBULAR_TITANIUM' ? 1.15 : m.headers === 'EQUAL_LENGTH_SS' ? 1.08 : 1.0);
  let spoolRateMult = exhaustSpoolBonus;
  let spoolMinRpm = base.isDiesel ? 1350 : 2100;
  if (m.forcedInduction === 'BIG_SINGLE_TURBO') {
    spoolRateMult = 0.72 * exhaustSpoolBonus;
    spoolMinRpm = base.isDiesel ? 1900 : 3400;
  } else if (m.forcedInduction === 'TWIN_TURBO') {
    spoolRateMult = 1.15 * exhaustSpoolBonus;
    spoolMinRpm = base.isDiesel ? 1450 : 2300;
  } else if (m.forcedInduction === 'BOLT_ON_TURBO') {
    spoolRateMult = 1.22 * exhaustSpoolBonus;
    spoolMinRpm = base.isDiesel ? 1400 : 2250;
  } else if (m.forcedInduction === 'SUPERCHARGER') {
    spoolRateMult = 3.2;
    spoolMinRpm = 850;
  }

  // Cooling & intercooler & oil cooler capacity
  const radiatorCoolingMult =
    m.cooling === 'BILLET_DUAL_FAN'
      ? 2.15
      : m.cooling === 'RACE_TRIPLE_PASS'
      ? 1.72
      : m.cooling === 'ALUMINUM_FMIC'
      ? 1.35
      : 1.0;
  const intercoolerChargeCool =
    m.intercooler === 'WATER_METH_IC'
      ? 1.32
      : m.intercooler === 'RACE_GARRETT_FMIC'
      ? 1.18
      : m.intercooler === 'STREET_FMIC'
      ? 1.09
      : 1.0;
  const coolingMult = Number((radiatorCoolingMult * (hasTurbo ? intercoolerChargeCool * 0.94 + 0.06 : 1)).toFixed(2));
  const oilCoolingMult =
    m.oilCooler === 'DRY_SUMP_25ROW' ? 1.78 : m.oilCooler === 'THERMOSTATIC_13ROW' ? 1.36 : 1.0;

  // Rotating inertia / rev speed & clutch clamping
  const revSpeedMult =
    (m.flywheelClutch === 'CARBON_TWIN_PLATE'
      ? 1.56
      : m.flywheelClutch === 'LIGHTWEIGHT_STREET'
      ? 1.28
      : 1.0) * (m.internals === 'TITANIUM_HIGH_REV' ? 1.18 : 1.0);
  const clutchGripMult =
    m.flywheelClutch === 'CARBON_TWIN_PLATE'
      ? 1.28
      : m.flywheelClutch === 'LIGHTWEIGHT_STREET'
      ? 1.12
      : 1.0;

  // Ignition & crackle enhancement
  const ignitionStabilityBonus = m.ignitionCoils === 'IRIDIUM_HIGH_ENERGY' ? 0.38 : 0;
  const crackleIntensityMult =
    (m.headers === 'TUBULAR_TITANIUM' ? 1.25 : m.headers === 'EQUAL_LENGTH_SS' ? 1.12 : 1.0) *
    (m.ignitionCoils === 'IRIDIUM_HIGH_ENERGY' ? 1.16 : 1.0);

  // Suspension & aero
  const suspStiffnessMult =
    m.suspension === 'TRACK_AERO_COILOVERS'
      ? 0.50
      : m.suspension === 'STREET_COILOVERS'
      ? 0.72
      : 1.0;
  const aeroDragMult =
    (m.weightReduction === 'STAGE2_CARBON' ? 0.95 : 1.0) *
    (m.suspension === 'TRACK_AERO_COILOVERS' ? 1.04 : 1.0);
  const aeroDownforceGain =
    m.suspension === 'TRACK_AERO_COILOVERS'
      ? 0.26
      : m.suspension === 'STREET_COILOVERS'
      ? 0.08
      : 0;

  // Final drive multiplier
  const finalDriveMult =
    m.finalDrive === 'SHORT_ACCEL' ? 1.15 : m.finalDrive === 'LONG_TOP_SPEED' ? 0.86 : 1.0;
  const finalDrive = Number((base.finalDrive * finalDriveMult).toFixed(3));

  // Differential
  const hasLsd = base.hasLsd || m.differential === 'CLUTCH_2WAY_LSD';
  const diffTypeLabel =
    m.differential === 'CLUTCH_2WAY_LSD'
      ? '2-Way Clutch LSD'
      : base.diffTypeLabel;

  // Tires
  const tireDelta =
    m.tires === 'SPORT_SUMMER'
      ? 0.11
      : m.tires === 'SEMI_SLICK'
      ? 0.23
      : m.tires === 'DRAG_SLICK'
      ? 0.34
      : 0;
  const tireCompoundMu = Number((base.tireCompoundMu + tireDelta).toFixed(2));
  const tireSizeLabel =
    m.tires === 'DRAG_SLICK'
      ? `${base.tireSizeLabel} Drag Radial`
      : m.tires === 'SEMI_SLICK'
      ? `${base.tireSizeLabel} R-Comp`
      : m.tires === 'SPORT_SUMMER'
      ? `${base.tireSizeLabel} Sport`
      : base.tireSizeLabel;

  // Brakes
  const brakeMult =
    m.brakes === 'CARBON_CERAMIC' ? 1.34 : m.brakes === 'SLOTTED_SPORT' ? 1.18 : 1.0;
  const maxBrakeN = Math.round(base.maxBrakeN * brakeMult);

  // Mass (allow motorcycles down to 95 kg; cars/trucks keep 820 kg minimum)
  const weightDrop =
    m.weightReduction === 'STAGE2_CARBON' ? 175 : m.weightReduction === 'STAGE1_INTERIOR' ? 85 : 0;
  const minWeightKg = base.vehicleKind === 'BIKE' ? 95 : 820;
  const vehicleMassKg = Math.max(minWeightKg, base.vehicleMassKg - weightDrop);

  // Audio synthesis character metrics
  const intakeRoar =
    m.intake === 'ITB_STACKS'
      ? 1.0
      : m.intake === 'CARBON_CAI'
      ? 0.62
      : m.intake === 'SHORT_RAM'
      ? 0.4
      : 0.0;

  const headerBarkBoost =
    m.headers === 'TUBULAR_TITANIUM' ? 0.22 : m.headers === 'EQUAL_LENGTH_SS' ? 0.12 : 0;
  const exhaustBark = Math.min(
    1.15,
    (m.exhaust === 'TITANIUM_STRAIGHT'
      ? 1.0
      : m.exhaust === 'CATBACK_DOWNPIPE'
      ? 0.68
      : m.exhaust === 'SPORT_AXLEBACK'
      ? 0.35
      : 0.0) + headerBarkBoost
  );

  const exhaustVolumeGain =
    (m.exhaust === 'TITANIUM_STRAIGHT'
      ? 1.48
      : m.exhaust === 'CATBACK_DOWNPIPE'
      ? 1.3
      : m.exhaust === 'SPORT_AXLEBACK'
      ? 1.14
      : 1.0) * (m.headers === 'TUBULAR_TITANIUM' ? 1.12 : m.headers === 'EQUAL_LENGTH_SS' ? 1.06 : 1.0);

  const crackleLevel: 0 | 1 | 2 =
    m.exhaustCrackles === 'AGGRESSIVE' ? 2 : m.exhaustCrackles === 'MILD' ? 1 : 0;

  const camChop =
    m.camshafts === 'RACE_STAGE2' ? 1.0 : m.camshafts === 'STREET_STAGE1' ? 0.36 : 0.0;

  const addedTurboTorqueGain = !base.hasTurbo && hasTurbo ? 0.036 : 0;

  // Fuel consumption & economy impact from every airflow, fueling, FI, weight, aero, and tire mod
  const intakeFuel =
    m.intake === 'ITB_STACKS' ? 1.12 : m.intake === 'CARBON_CAI' ? 1.035 : m.intake === 'SHORT_RAM' ? 1.02 : 1.0;
  const headerFuel =
    m.headers === 'TUBULAR_TITANIUM' ? 1.04 : m.headers === 'EQUAL_LENGTH_SS' ? 1.02 : 1.0;
  const exhaustFuel =
    m.exhaust === 'TITANIUM_STRAIGHT'
      ? 1.08
      : m.exhaust === 'CATBACK_DOWNPIPE'
      ? 1.045
      : m.exhaust === 'SPORT_AXLEBACK'
      ? 1.015
      : 1.0;
  const camFuel =
    m.camshafts === 'RACE_STAGE2' ? 1.19 : m.camshafts === 'STREET_STAGE1' ? 1.08 : 1.0;
  const internalsFuel =
    m.internals === 'BILLET_STROKER'
      ? 1.18
      : m.internals === 'TITANIUM_HIGH_REV'
      ? 1.07
      : m.internals === 'FORGED_STREET'
      ? 1.04
      : 1.0;
  const fuelSysFuel =
    m.fuelSystem === 'DUAL_PUMP_1300CC' ? 1.14 : m.fuelSystem === 'WALBRO_550CC' ? 1.06 : 1.0;
  const ignitionFuel = m.ignitionCoils === 'IRIDIUM_HIGH_ENERGY' ? 0.96 : 1.0;
  const ecuFuel =
    m.ecuTune === 'STAGE2_E85'
      ? 1.34
      : m.ecuTune === 'RACE_STANDALONE'
      ? 1.28
      : m.ecuTune === 'STAGE1_REMAP'
      ? 1.09
      : 1.0;
  const fiKitBaseFuel =
    m.forcedInduction === 'SUPERCHARGER'
      ? 1.17
      : m.forcedInduction === 'BIG_SINGLE_TURBO'
      ? 1.14
      : m.forcedInduction === 'TWIN_TURBO'
      ? 1.11
      : m.forcedInduction === 'BOLT_ON_TURBO'
      ? 1.06
      : 1.0;
  const icFuel =
    m.intercooler === 'WATER_METH_IC'
      ? 1.06
      : m.intercooler === 'RACE_GARRETT_FMIC'
      ? 1.04
      : m.intercooler === 'STREET_FMIC'
      ? 1.02
      : 1.0;
  const suspFuel =
    m.suspension === 'TRACK_AERO_COILOVERS' ? 1.04 : m.suspension === 'STREET_COILOVERS' ? 0.99 : 1.0;
  const tireRollingFuel =
    m.tires === 'DRAG_SLICK'
      ? 1.09
      : m.tires === 'SEMI_SLICK'
      ? 1.05
      : m.tires === 'SPORT_SUMMER'
      ? 1.02
      : 1.0;
  const weightFuel =
    m.weightReduction === 'STAGE2_CARBON' ? 0.89 : m.weightReduction === 'STAGE1_INTERIOR' ? 0.94 : 1.0;
  const fuelBurnMult = Number(
    (
      intakeFuel *
      headerFuel *
      exhaustFuel *
      camFuel *
      internalsFuel *
      fuelSysFuel *
      ignitionFuel *
      ecuFuel *
      fiKitBaseFuel *
      icFuel *
      suspFuel *
      tireRollingFuel *
      weightFuel
    ).toFixed(4)
  );
  const decelCrackleFuelAdd =
    crackleLevel === 2
      ? 0.0022 * crackleIntensityMult
      : crackleLevel === 1
      ? 0.00095 * crackleIntensityMult
      : 0;

  // Compute exact peak torque & peak HP across RPM sweep for display consistency
  let peakTorqueNm = 0;
  let peakHp = 0;
  const specForPeak: EngineSpec = {
    ...base,
    redlineRpm,
    fuelCutRpm,
    finalDrive,
    hasTurbo,
    isTwinTurbo,
    maxBoostPsi: effectiveBoostTargetPsi,
    offThrottleFlutter,
    hasLsd,
    diffTypeLabel,
    tireCompoundMu,
    tireSizeLabel,
    maxBrakeN,
    vehicleMassKg,
    aeroCdA: Number((base.aeroCdA * aeroDragMult).toFixed(3)),
    isItb: base.isItb || m.intake === 'ITB_STACKS',
  };

  for (let r = Math.max(1000, base.warmIdleRpm); r <= redlineRpm; r += 200) {
    const tq = computeTunedTorqueNmWithSpec(r, specForPeak, effectiveBoostTargetPsi, m, addedTurboTorqueGain);
    const hp = (tq * r) / 7127.36;
    if (tq > peakTorqueNm) peakTorqueNm = tq;
    if (hp > peakHp) peakHp = hp;
  }

  const stockMods = areGarageModsStock(m) && transmissionOverride === 'STOCK';
  const moddedTopSpeed = Math.round(
    base.topSpeedKmh / finalDriveMult + Math.max(0, (peakHp - base.peakHp) * 0.14)
  );

  return {
    ...specForPeak,
    peakTorqueNm: Math.round(peakTorqueNm),
    peakHp: Math.round(peakHp),
    topSpeedKmh: stockMods ? base.topSpeedKmh : Math.min(460, moddedTopSpeed),
    tuning: {
      isModified: !areGarageModsStock(m),
      isSupercharged,
      spoolRateMult,
      spoolMinRpm,
      boostRangeMinPsi,
      boostRangeMaxPsi,
      defaultKitBoostPsi,
      effectiveBoostTargetPsi,
      addedTurboTorqueGain,
      coolingMult,
      oilCoolingMult,
      intercoolerChargeCool,
      revSpeedMult,
      ignitionStabilityBonus,
      crackleIntensityMult,
      suspStiffnessMult,
      aeroDragMult,
      aeroDownforceGain,
      clutchGripMult,
      intakeRoar,
      exhaustBark,
      exhaustVolumeGain,
      crackleLevel,
      camChop,
      bovStyleCode,
      fuelBurnMult,
      decelCrackleFuelAdd,
    },
  };
}

function interpolateBaseTorque(pts: [number, number][], rpm: number): number {
  let baseTorque = pts[pts.length - 1][1];
  if (rpm <= pts[0][0]) {
    baseTorque = pts[0][1];
  } else {
    for (let i = 1; i < pts.length; i++) {
      if (rpm <= pts[i][0]) {
        const [r0, t0] = pts[i - 1];
        const [r1, t1] = pts[i];
        const frac = (rpm - r0) / Math.max(1, r1 - r0);
        baseTorque = t0 + (t1 - t0) * frac;
        break;
      }
    }
  }
  return baseTorque;
}

function computeTunedTorqueNmWithSpec(
  rpm: number,
  spec: EngineSpec,
  turboBoostPsi: number,
  mods: GarageMods,
  addedTurboTorqueGain: number
): number {
  const catalogBase = getEngineSpec(spec.id);
  // Allow smoothly extending rev ceiling above original curve without steep artificial cliff
  let baseTorque = interpolateBaseTorque(catalogBase.torqueCurveBase, rpm);
  if (rpm > catalogBase.redlineRpm && spec.redlineRpm > catalogBase.redlineRpm) {
    const lastPt = catalogBase.torqueCurveBase[catalogBase.torqueCurveBase.length - 1];
    const extFrac = Math.min(1, (rpm - catalogBase.redlineRpm) / Math.max(300, spec.redlineRpm - catalogBase.redlineRpm));
    baseTorque = Math.max(baseTorque, lastPt[1] * (1 - extFrac * 0.08));
  }

  // Apply NA airflow / internals / camshaft / fuel / ECU calibration multiplier
  const flowMult = getNaFlowAndTuneMultiplier(rpm, spec, mods);
  baseTorque *= flowMult;

  const icDensityMult =
    mods.intercooler === 'WATER_METH_IC'
      ? 1.10
      : mods.intercooler === 'RACE_GARRETT_FMIC'
      ? 1.06
      : mods.intercooler === 'STREET_FMIC'
      ? 1.03
      : 1.0;

  const posBoost = Math.max(0, turboBoostPsi);
  if (catalogBase.hasTurbo && catalogBase.maxBoostPsi > 0 && catalogBase.boostTorqueGainAtMax > 0) {
    // Factory-boosted engine scales boost smoothly even above stock maxBoostPsi!
    const kitFlowMult =
      mods.forcedInduction === 'BIG_SINGLE_TURBO'
        ? 1.12
        : mods.forcedInduction === 'TWIN_TURBO'
        ? 1.06
        : 1.0;
    const boostScale = (posBoost / catalogBase.maxBoostPsi) * catalogBase.boostTorqueGainAtMax * kitFlowMult * icDensityMult;
    return baseTorque * (1 + boostScale);
  }

  if (spec.hasTurbo && posBoost > 0) {
    // Bolt-on forced induction onto a naturally aspirated engine (~3.6%-4.2% per PSI depending on kit efficiency)
    const perPsiGain =
      (mods.forcedInduction === 'BIG_SINGLE_TURBO'
        ? 0.042
        : mods.forcedInduction === 'TWIN_TURBO'
        ? 0.039
        : mods.forcedInduction === 'SUPERCHARGER'
        ? 0.034
        : addedTurboTorqueGain || 0.036) * icDensityMult;
    return baseTorque * (1 + posBoost * perPsiGain);
  }

  return baseTorque;
}

export function computeTunedTorqueNm(
  rpm: number,
  tunedSpec: TunedEngineSpec,
  turboBoostPsi = 0,
  mods?: GarageMods
): number {
  return computeTunedTorqueNmWithSpec(
    rpm,
    tunedSpec,
    turboBoostPsi,
    mods ?? DEFAULT_GARAGE_MODS,
    tunedSpec.tuning.addedTurboTorqueGain
  );
}

export interface VehicleStatsComparison {
  stockHp: number;
  tunedHp: number;
  stockTorqueNm: number;
  tunedTorqueNm: number;
  stockBoostPsi: number;
  tunedBoostPsi: number;
  stockWeightKg: number;
  tunedWeightKg: number;
  stockRedlineRpm: number;
  tunedRedlineRpm: number;
  stockGripMu: number;
  tunedGripMu: number;
  stockPowerToWeight: number; // HP per metric ton
  tunedPowerToWeight: number;
  finalDriveLabel: string;
}

export function computeVehicleStatsComparison(
  variant: EngineVariant,
  transmissionOverride: TransmissionOverride,
  mods: GarageMods
): VehicleStatsComparison {
  const stockSpec = getBaseWithTx(variant, transmissionOverride);
  const tunedSpec = getTunedEngineSpec(variant, transmissionOverride, mods);
  return {
    stockHp: stockSpec.peakHp,
    tunedHp: tunedSpec.peakHp,
    stockTorqueNm: stockSpec.peakTorqueNm,
    tunedTorqueNm: tunedSpec.peakTorqueNm,
    stockBoostPsi: stockSpec.hasTurbo ? stockSpec.maxBoostPsi : 0,
    tunedBoostPsi: tunedSpec.hasTurbo ? Number(tunedSpec.tuning.effectiveBoostTargetPsi.toFixed(1)) : 0,
    stockWeightKg: stockSpec.vehicleMassKg,
    tunedWeightKg: tunedSpec.vehicleMassKg,
    stockRedlineRpm: stockSpec.redlineRpm,
    tunedRedlineRpm: tunedSpec.redlineRpm,
    stockGripMu: stockSpec.tireCompoundMu,
    tunedGripMu: tunedSpec.tireCompoundMu,
    stockPowerToWeight: Math.round((stockSpec.peakHp / stockSpec.vehicleMassKg) * 1000),
    tunedPowerToWeight: Math.round((tunedSpec.peakHp / tunedSpec.vehicleMassKg) * 1000),
    finalDriveLabel: `${tunedSpec.finalDrive.toFixed(2)}:1`,
  };
}

export const BUILTIN_GARAGE_PRESETS: GaragePreset[] = [
  {
    id: 'builtin-stock',
    name: 'Factory Stock',
    createdAt: 0,
    mods: { ...DEFAULT_GARAGE_MODS },
  },
  {
    id: 'builtin-oem-plus',
    name: 'OEM+ Street',
    createdAt: 0,
    mods: {
      ...DEFAULT_GARAGE_MODS,
      intake: 'CARBON_CAI',
      headers: 'EQUAL_LENGTH_SS',
      exhaust: 'SPORT_AXLEBACK',
      ecuTune: 'STAGE1_REMAP',
      cooling: 'ALUMINUM_FMIC',
      suspension: 'STREET_COILOVERS',
      tires: 'SPORT_SUMMER',
      brakes: 'SLOTTED_SPORT',
    },
  },
  {
    id: 'builtin-sleeper-turbo',
    name: 'Sleeper Bolt-On Turbo',
    createdAt: 0,
    mods: {
      ...DEFAULT_GARAGE_MODS,
      forcedInduction: 'BOLT_ON_TURBO',
      boostTargetPsi: 14.0,
      bovStyle: 'TIAL_PSH',
      intake: 'CARBON_CAI',
      headers: 'EQUAL_LENGTH_SS',
      exhaust: 'CATBACK_DOWNPIPE',
      exhaustCrackles: 'MILD',
      fuelSystem: 'WALBRO_550CC',
      ignitionCoils: 'IRIDIUM_HIGH_ENERGY',
      ecuTune: 'STAGE1_REMAP',
      cooling: 'ALUMINUM_FMIC',
      intercooler: 'STREET_FMIC',
      flywheelClutch: 'LIGHTWEIGHT_STREET',
      suspension: 'STREET_COILOVERS',
      differential: 'CLUTCH_2WAY_LSD',
      tires: 'SPORT_SUMMER',
      brakes: 'SLOTTED_SPORT',
    },
  },
  {
    id: 'builtin-touge-track',
    name: 'Touge Track Spec',
    createdAt: 0,
    mods: {
      ...DEFAULT_GARAGE_MODS,
      forcedInduction: 'TWIN_TURBO',
      boostTargetPsi: 19.0,
      bovStyle: 'SURGE_STUTUTU',
      intake: 'ITB_STACKS',
      headers: 'TUBULAR_TITANIUM',
      exhaust: 'CATBACK_DOWNPIPE',
      exhaustCrackles: 'MILD',
      camshafts: 'STREET_STAGE1',
      internals: 'FORGED_STREET',
      fuelSystem: 'WALBRO_550CC',
      ignitionCoils: 'IRIDIUM_HIGH_ENERGY',
      ecuTune: 'STAGE2_E85',
      cooling: 'RACE_TRIPLE_PASS',
      intercooler: 'RACE_GARRETT_FMIC',
      oilCooler: 'THERMOSTATIC_13ROW',
      flywheelClutch: 'LIGHTWEIGHT_STREET',
      suspension: 'TRACK_AERO_COILOVERS',
      finalDrive: 'SHORT_ACCEL',
      differential: 'CLUTCH_2WAY_LSD',
      tires: 'SEMI_SLICK',
      brakes: 'CARBON_CERAMIC',
      weightReduction: 'STAGE1_INTERIOR',
    },
  },
  {
    id: 'builtin-race-big-single',
    name: 'Race Big-Single E85',
    createdAt: 0,
    mods: {
      ...DEFAULT_GARAGE_MODS,
      forcedInduction: 'BIG_SINGLE_TURBO',
      boostTargetPsi: 32.0,
      bovStyle: 'SURGE_STUTUTU',
      intake: 'ITB_STACKS',
      headers: 'TUBULAR_TITANIUM',
      exhaust: 'TITANIUM_STRAIGHT',
      exhaustCrackles: 'AGGRESSIVE',
      camshafts: 'RACE_STAGE2',
      internals: 'BILLET_STROKER',
      fuelSystem: 'DUAL_PUMP_1300CC',
      ignitionCoils: 'IRIDIUM_HIGH_ENERGY',
      ecuTune: 'RACE_STANDALONE',
      cooling: 'BILLET_DUAL_FAN',
      intercooler: 'RACE_GARRETT_FMIC',
      oilCooler: 'DRY_SUMP_25ROW',
      flywheelClutch: 'CARBON_TWIN_PLATE',
      suspension: 'TRACK_AERO_COILOVERS',
      finalDrive: 'STOCK',
      differential: 'CLUTCH_2WAY_LSD',
      tires: 'DRAG_SLICK',
      brakes: 'CARBON_CERAMIC',
      weightReduction: 'STAGE2_CARBON',
    },
  },
  {
    id: 'builtin-vmax-saltflat',
    name: 'Vmax 48 PSI Salt-Flat',
    createdAt: 0,
    mods: {
      ...DEFAULT_GARAGE_MODS,
      forcedInduction: 'BIG_SINGLE_TURBO',
      boostTargetPsi: 48.0,
      bovStyle: 'TIAL_PSH',
      intake: 'ITB_STACKS',
      headers: 'TUBULAR_TITANIUM',
      exhaust: 'TITANIUM_STRAIGHT',
      exhaustCrackles: 'AGGRESSIVE',
      camshafts: 'RACE_STAGE2',
      internals: 'TITANIUM_HIGH_REV',
      fuelSystem: 'DUAL_PUMP_1300CC',
      ignitionCoils: 'IRIDIUM_HIGH_ENERGY',
      ecuTune: 'RACE_STANDALONE',
      cooling: 'BILLET_DUAL_FAN',
      intercooler: 'WATER_METH_IC',
      oilCooler: 'DRY_SUMP_25ROW',
      flywheelClutch: 'CARBON_TWIN_PLATE',
      suspension: 'STREET_COILOVERS',
      finalDrive: 'LONG_TOP_SPEED',
      differential: 'CLUTCH_2WAY_LSD',
      tires: 'SEMI_SLICK',
      brakes: 'CARBON_CERAMIC',
      weightReduction: 'STAGE2_CARBON',
    },
  },
];

export function loadSavedGaragePresets(): GaragePreset[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(GARAGE_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        id: typeof item.id === 'string' && item.id ? item.id : `preset-${Date.now()}`,
        name: typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, 42) : 'Custom Build',
        vehicleVariant: typeof item.vehicleVariant === 'string' ? (item.vehicleVariant as EngineVariant) : undefined,
        createdAt: typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : Date.now(),
        mods: sanitizeGarageMods(item.mods),
      }));
  } catch {
    return [];
  }
}

export function persistGaragePresets(presets: GaragePreset[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(GARAGE_PRESETS_STORAGE_KEY, JSON.stringify(presets));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadModsForVehicle(variant: EngineVariant): GarageMods | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(VEHICLE_MODS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const entry = (parsed as Record<string, unknown>)[variant];
    if (!entry) return null;
    return sanitizeGarageMods(entry);
  } catch {
    return null;
  }
}

export function saveModsForVehicle(variant: EngineVariant, mods: GarageMods): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const raw = localStorage.getItem(VEHICLE_MODS_STORAGE_KEY);
    let map: Record<string, GarageMods> = {};
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          map = parsed as Record<string, GarageMods>;
        }
      } catch {
        map = {};
      }
    }
    map[variant] = sanitizeGarageMods(mods);
    localStorage.setItem(VEHICLE_MODS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export const CATALOG_TRANSMISSION_REFERENCE = {
  GEAR_RATIOS_4AT,
  GEAR_RATIOS_DSG_DQ250,
};
