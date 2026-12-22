import { getTrackData, queryTrackPose, getTrackStartPose } from './drive3dTrack';
import {
  INFINITE_CHUNK_SAMPLES,
  getInfiniteRoadSeed,
  isInfiniteMap,
} from './drive3dInfiniteRoad';
import {
  computeTunedTorqueNm,
  getTruckCargoSpec,
  getTunedEngineSpec,
  isSemiTruckVariant,
  TunedEngineSpec,
} from './garageMods';
import {
  Drive3DMapId,
  Drive3DState,
  TrafficVehicleState,
  VehicleChassisProfile,
} from '../types/drive3d';
import {
  EngineVariant,
  GarageMods,
  SimulatorSettings,
  SimulatorState,
} from '../types/simulator';

export const CHASSIS_PROFILES: Record<EngineVariant, VehicleChassisProfile> = {
  '1ZZ-FE': {
    variant: '1ZZ-FE',
    isRhd: true,
    wheelbaseM: 2.7,
    trackWidthM: 1.49,
    cgHeightM: 0.56,
    frontWeightBias: 0.61,
    frontRollStiffnessFrac: 0.56,
    pitchStiffness: 0.036,
    rollStiffness: 0.062,
    maxSteerRad: 0.62,
    bodyLengthM: 4.6,
    bodyWidthM: 1.695,
    bodyHeightM: 1.47,
    wheelRadiusM: 0.315,
    wheelWidthM: 0.2,
    paintHex: 0xd8dce3, // Champagne Silver Metallic
    accentHex: 0x94a3b8,
    interiorTrimHex: 0x5c2a15, // Premio burled mahogany walnut
    cabinTrimStyle: 'PREMIO_WALNUT',
    isTruck: false,
    isCoupe: false,
    hasHoodScoop: false,
    hasHoodVents: false,
    hasRearWing: false,
  },
  '1ZZ-FE-4WD': {
    variant: '1ZZ-FE-4WD',
    isRhd: true,
    wheelbaseM: 2.7,
    trackWidthM: 1.49,
    cgHeightM: 0.58,
    frontWeightBias: 0.57,
    frontRollStiffnessFrac: 0.54,
    pitchStiffness: 0.037,
    rollStiffness: 0.064,
    maxSteerRad: 0.61,
    bodyLengthM: 4.6,
    bodyWidthM: 1.695,
    bodyHeightM: 1.485,
    wheelRadiusM: 0.315,
    wheelWidthM: 0.2,
    paintHex: 0x1e3a5f, // Toyota Dark Blue Mica
    accentHex: 0x94a3b8,
    interiorTrimHex: 0x5c2a15,
    cabinTrimStyle: 'PREMIO_WALNUT',
    isTruck: false,
    isCoupe: false,
    hasHoodScoop: false,
    hasHoodVents: false,
    hasRearWing: false,
  },
  '1AZ-FSE': {
    variant: '1AZ-FSE',
    isRhd: true,
    wheelbaseM: 2.7,
    trackWidthM: 1.49,
    cgHeightM: 0.56,
    frontWeightBias: 0.62,
    frontRollStiffnessFrac: 0.56,
    pitchStiffness: 0.035,
    rollStiffness: 0.06,
    maxSteerRad: 0.62,
    bodyLengthM: 4.6,
    bodyWidthM: 1.695,
    bodyHeightM: 1.47,
    wheelRadiusM: 0.315,
    wheelWidthM: 0.2,
    paintHex: 0xf1f5f9, // Pearl White Crystal Shine
    accentHex: 0xcbd5e1,
    interiorTrimHex: 0x5c2a15,
    cabinTrimStyle: 'PREMIO_WALNUT',
    isTruck: false,
    isCoupe: false,
    hasHoodScoop: false,
    hasHoodVents: false,
    hasRearWing: false,
  },
  '1NZ-FE': {
    variant: '1NZ-FE',
    isRhd: true,
    wheelbaseM: 2.7,
    trackWidthM: 1.48,
    cgHeightM: 0.56,
    frontWeightBias: 0.6,
    frontRollStiffnessFrac: 0.55,
    pitchStiffness: 0.038,
    rollStiffness: 0.064,
    maxSteerRad: 0.63,
    bodyLengthM: 4.6,
    bodyWidthM: 1.695,
    bodyHeightM: 1.47,
    wheelRadiusM: 0.308,
    wheelWidthM: 0.19,
    paintHex: 0x64748b, // Steel Gray Metallic
    accentHex: 0x94a3b8,
    interiorTrimHex: 0x5c2a15,
    cabinTrimStyle: 'PREMIO_WALNUT',
    isTruck: false,
    isCoupe: false,
    hasHoodScoop: false,
    hasHoodVents: false,
    hasRearWing: false,
  },
  '2NZ-FE': {
    variant: '2NZ-FE',
    isRhd: true,
    wheelbaseM: 2.60,
    trackWidthM: 1.48,
    cgHeightM: 0.55,
    frontWeightBias: 0.61,
    frontRollStiffnessFrac: 0.56,
    pitchStiffness: 0.036,
    rollStiffness: 0.062,
    maxSteerRad: 0.63,
    bodyLengthM: 4.54,
    bodyWidthM: 1.76,
    bodyHeightM: 1.47,
    wheelRadiusM: 0.312,
    wheelWidthM: 0.195,
    paintHex: 0xd8dce3, // Classic Silver Metallic (1F7)
    accentHex: 0x94a3b8,
    interiorTrimHex: 0x3f434a,
    cabinTrimStyle: 'PREMIO_WALNUT',
    isTruck: false,
    isCoupe: false,
    hasHoodScoop: false,
    hasHoodVents: false,
    hasRearWing: false,
  },
  'B16B-VTEC': {
    variant: 'B16B-VTEC',
    isRhd: true,
    wheelbaseM: 2.62,
    trackWidthM: 1.48,
    cgHeightM: 0.49,
    frontWeightBias: 0.61,
    frontRollStiffnessFrac: 0.52,
    pitchStiffness: 0.025,
    rollStiffness: 0.042,
    maxSteerRad: 0.61,
    bodyLengthM: 4.18,
    bodyWidthM: 1.695,
    bodyHeightM: 1.36,
    wheelRadiusM: 0.298,
    wheelWidthM: 0.205,
    paintHex: 0xf4f1e6, // Championship White
    accentHex: 0xdc2626,
    interiorTrimHex: 0xb91c1c,
    cabinTrimStyle: 'TYPE_R_RED',
    isTruck: false,
    isCoupe: true,
    hasHoodScoop: false,
    hasHoodVents: false,
    hasRearWing: true,
  },
  'F20C-VTEC': {
    variant: 'F20C-VTEC',
    isRhd: true,
    wheelbaseM: 2.4,
    trackWidthM: 1.51,
    cgHeightM: 0.46,
    frontWeightBias: 0.5,
    frontRollStiffnessFrac: 0.53,
    pitchStiffness: 0.024,
    rollStiffness: 0.038,
    maxSteerRad: 0.6,
    bodyLengthM: 4.13,
    bodyWidthM: 1.75,
    bodyHeightM: 1.28,
    wheelRadiusM: 0.315,
    wheelWidthM: 0.225,
    paintHex: 0xeab308, // Indy Yellow Pearl
    accentHex: 0x111827,
    interiorTrimHex: 0xef4444,
    cabinTrimStyle: 'S2000_POD',
    isTruck: false,
    isCoupe: true,
    hasHoodScoop: false,
    hasHoodVents: false,
    hasRearWing: false,
  },
  'COYOTE-V8': {
    variant: 'COYOTE-V8',
    isRhd: false,
    wheelbaseM: 2.72,
    trackWidthM: 1.62,
    cgHeightM: 0.52,
    frontWeightBias: 0.54,
    frontRollStiffnessFrac: 0.54,
    pitchStiffness: 0.029,
    rollStiffness: 0.046,
    maxSteerRad: 0.59,
    bodyLengthM: 4.78,
    bodyWidthM: 1.91,
    bodyHeightM: 1.38,
    wheelRadiusM: 0.35,
    wheelWidthM: 0.255,
    paintHex: 0x1d4ed8, // Kona / Velocity Blue
    accentHex: 0xe2e8f0,
    interiorTrimHex: 0x64748b,
    cabinTrimStyle: 'MUSTANG_SPORT',
    isTruck: false,
    isCoupe: true,
    hasHoodScoop: false,
    hasHoodVents: true,
    hasRearWing: true,
  },
  'M156-V8': {
    variant: 'M156-V8',
    isRhd: false,
    wheelbaseM: 2.76,
    trackWidthM: 1.57,
    cgHeightM: 0.51,
    frontWeightBias: 0.54,
    frontRollStiffnessFrac: 0.54,
    pitchStiffness: 0.028,
    rollStiffness: 0.044,
    maxSteerRad: 0.59,
    bodyLengthM: 4.71,
    bodyWidthM: 1.795,
    bodyHeightM: 1.43,
    wheelRadiusM: 0.32,
    wheelWidthM: 0.255,
    paintHex: 0x334155, // Tenorite / Obsidian Graphite
    accentHex: 0x94a3b8,
    interiorTrimHex: 0x1e293b,
    cabinTrimStyle: 'AMG_CARBON',
    isTruck: false,
    isCoupe: false,
    hasHoodScoop: false,
    hasHoodVents: true,
    hasRearWing: false,
  },
  'POWERSTROKE-V8': {
    variant: 'POWERSTROKE-V8',
    isRhd: false,
    wheelbaseM: 3.6,
    trackWidthM: 1.74,
    cgHeightM: 0.86,
    frontWeightBias: 0.58,
    frontRollStiffnessFrac: 0.56,
    pitchStiffness: 0.044,
    rollStiffness: 0.075,
    maxSteerRad: 0.57,
    bodyLengthM: 5.85,
    bodyWidthM: 2.03,
    bodyHeightM: 1.98,
    wheelRadiusM: 0.42,
    wheelWidthM: 0.275,
    paintHex: 0x7f1d1d, // Rapid Red / Ruby Truck Metallic
    accentHex: 0xd1d5db,
    interiorTrimHex: 0x78350f,
    cabinTrimStyle: 'TRUCK_HEAVY',
    isTruck: true,
    isCoupe: false,
    hasHoodScoop: false,
    hasHoodVents: false,
    hasRearWing: false,
  },
  '2.0-TDI': {
    variant: '2.0-TDI',
    isRhd: false,
    wheelbaseM: 2.58,
    trackWidthM: 1.53,
    cgHeightM: 0.55,
    frontWeightBias: 0.61,
    frontRollStiffnessFrac: 0.55,
    pitchStiffness: 0.032,
    rollStiffness: 0.055,
    maxSteerRad: 0.61,
    bodyLengthM: 4.21,
    bodyWidthM: 1.76,
    bodyHeightM: 1.48,
    wheelRadiusM: 0.316,
    wheelWidthM: 0.225,
    paintHex: 0x475569, // United Grey Metallic
    accentHex: 0x3b82f6,
    interiorTrimHex: 0x334155,
    cabinTrimStyle: 'VW_EURO',
    isTruck: false,
    isCoupe: false,
    hasHoodScoop: false,
    hasHoodVents: false,
    hasRearWing: false,
  },
  'VR38-V6TT': {
    variant: 'VR38-V6TT',
    isRhd: true,
    wheelbaseM: 2.78,
    trackWidthM: 1.6,
    cgHeightM: 0.47,
    frontWeightBias: 0.54,
    frontRollStiffnessFrac: 0.54,
    pitchStiffness: 0.021,
    rollStiffness: 0.034,
    maxSteerRad: 0.58,
    bodyLengthM: 4.67,
    bodyWidthM: 1.895,
    bodyHeightM: 1.37,
    wheelRadiusM: 0.353,
    wheelWidthM: 0.285,
    paintHex: 0x9ca3af, // Gun Metallic / Titanium
    accentHex: 0xef4444,
    interiorTrimHex: 0x18181b,
    cabinTrimStyle: 'GTR_ALCANTARA',
    isTruck: false,
    isCoupe: true,
    hasHoodScoop: false,
    hasHoodVents: true,
    hasRearWing: true,
  },
  '2JZ-GTE': {
    variant: '2JZ-GTE',
    isRhd: true,
    wheelbaseM: 2.55,
    trackWidthM: 1.52,
    cgHeightM: 0.48,
    frontWeightBias: 0.53,
    frontRollStiffnessFrac: 0.53,
    pitchStiffness: 0.026,
    rollStiffness: 0.043,
    maxSteerRad: 0.62,
    bodyLengthM: 4.51,
    bodyWidthM: 1.81,
    bodyHeightM: 1.27,
    wheelRadiusM: 0.318,
    wheelWidthM: 0.255,
    paintHex: 0xdc2626, // Renaissance Red
    accentHex: 0x18181b,
    interiorTrimHex: 0x27272a,
    cabinTrimStyle: 'SUPRA_COCKPIT',
    isTruck: false,
    isCoupe: true,
    hasHoodScoop: false,
    hasHoodVents: true,
    hasRearWing: true,
  },
  'S54-I6': {
    variant: 'S54-I6',
    isRhd: false,
    wheelbaseM: 2.73,
    trackWidthM: 1.52,
    cgHeightM: 0.49,
    frontWeightBias: 0.51,
    frontRollStiffnessFrac: 0.52,
    pitchStiffness: 0.025,
    rollStiffness: 0.041,
    maxSteerRad: 0.61,
    bodyLengthM: 4.49,
    bodyWidthM: 1.78,
    bodyHeightM: 1.37,
    wheelRadiusM: 0.33,
    wheelWidthM: 0.255,
    paintHex: 0x0284c7, // Laguna Seca Blue
    accentHex: 0x1e293b,
    interiorTrimHex: 0x1e293b,
    cabinTrimStyle: 'BMW_M_TECH',
    isTruck: false,
    isCoupe: true,
    hasHoodScoop: false,
    hasHoodVents: true,
    hasRearWing: false,
  },
  'EJ257-BOXER': {
    variant: 'EJ257-BOXER',
    isRhd: true,
    wheelbaseM: 2.54,
    trackWidthM: 1.5,
    cgHeightM: 0.5,
    frontWeightBias: 0.58,
    frontRollStiffnessFrac: 0.54,
    pitchStiffness: 0.029,
    rollStiffness: 0.047,
    maxSteerRad: 0.61,
    bodyLengthM: 4.46,
    bodyWidthM: 1.74,
    bodyHeightM: 1.44,
    wheelRadiusM: 0.317,
    wheelWidthM: 0.225,
    paintHex: 0x1d4ed8, // WR Blue Pearl
    accentHex: 0xfacc15, // Gold STI rims accent
    interiorTrimHex: 0x1f2937,
    cabinTrimStyle: 'STI_RALLY',
    isTruck: false,
    isCoupe: false,
    hasHoodScoop: true,
    hasHoodVents: false,
    hasRearWing: true,
  },
  '13B-ROTARY': {
    variant: '13B-ROTARY',
    isRhd: true,
    wheelbaseM: 2.43,
    trackWidthM: 1.46,
    cgHeightM: 0.45,
    frontWeightBias: 0.5,
    frontRollStiffnessFrac: 0.52,
    pitchStiffness: 0.023,
    rollStiffness: 0.039,
    maxSteerRad: 0.63,
    bodyLengthM: 4.28,
    bodyWidthM: 1.76,
    bodyHeightM: 1.23,
    wheelRadiusM: 0.318,
    wheelWidthM: 0.225,
    paintHex: 0xf59e0b, // Competition Yellow Mica
    accentHex: 0x111827,
    interiorTrimHex: 0x262626,
    cabinTrimStyle: 'RX7_JDM',
    isTruck: false,
    isCoupe: true,
    hasHoodScoop: false,
    hasHoodVents: false,
    hasRearWing: true,
  },
  '1LR-V10': {
    variant: '1LR-V10',
    isRhd: true,
    wheelbaseM: 2.605,
    trackWidthM: 1.58,
    cgHeightM: 0.43,
    frontWeightBias: 0.48,
    frontRollStiffnessFrac: 0.51,
    pitchStiffness: 0.02,
    rollStiffness: 0.032,
    maxSteerRad: 0.6,
    bodyLengthM: 4.505,
    bodyWidthM: 1.895,
    bodyHeightM: 1.22,
    wheelRadiusM: 0.345,
    wheelWidthM: 0.285,
    paintHex: 0xf1f5f9, // Whitest White (Signature LFA)
    accentHex: 0x0f172a,
    interiorTrimHex: 0x991b1b,
    cabinTrimStyle: 'GTR_ALCANTARA',
    isTruck: false,
    isCoupe: true,
    hasHoodScoop: false,
    hasHoodVents: true,
    hasRearWing: true,
  },
  'F140-V12': {
    variant: 'F140-V12',
    isRhd: false,
    wheelbaseM: 2.72,
    trackWidthM: 1.67,
    cgHeightM: 0.42,
    frontWeightBias: 0.47,
    frontRollStiffnessFrac: 0.5,
    pitchStiffness: 0.019,
    rollStiffness: 0.03,
    maxSteerRad: 0.59,
    bodyLengthM: 4.657,
    bodyWidthM: 1.971,
    bodyHeightM: 1.276,
    wheelRadiusM: 0.363,
    wheelWidthM: 0.315,
    paintHex: 0xdc2626, // Rosso Corsa
    accentHex: 0xfacc15,
    interiorTrimHex: 0x1c1917,
    cabinTrimStyle: 'AMG_CARBON',
    isTruck: false,
    isCoupe: true,
    hasHoodScoop: false,
    hasHoodVents: true,
    hasRearWing: false,
  },
  // =========================================================================
  // HEAVY COMMERCIAL TRUCKS (5)
  // =========================================================================
  'ACTROS-OM471': {
    variant: 'ACTROS-OM471',
    isRhd: false,
    wheelbaseM: 3.7,
    trackWidthM: 2.08,
    cgHeightM: 1.45,
    frontWeightBias: 0.64,
    frontRollStiffnessFrac: 0.52,
    pitchStiffness: 0.055,
    rollStiffness: 0.095,
    maxSteerRad: 0.64,
    bodyLengthM: 6.15,
    bodyWidthM: 2.5,
    bodyHeightM: 3.75,
    wheelRadiusM: 0.53,
    wheelWidthM: 0.315,
    paintHex: 0xcbd5e1, // Mercedes Arctic Silver
    accentHex: 0x1e293b,
    interiorTrimHex: 0x334155,
    cabinTrimStyle: 'TRUCK_HEAVY',
    isTruck: true,
    isCoupe: false,
    hasHoodScoop: false,
    hasHoodVents: false,
    hasRearWing: false,
  },
  'VOLVO-D16': {
    variant: 'VOLVO-D16',
    isRhd: false,
    wheelbaseM: 3.8,
    trackWidthM: 2.1,
    cgHeightM: 1.48,
    frontWeightBias: 0.63,
    frontRollStiffnessFrac: 0.52,
    pitchStiffness: 0.056,
    rollStiffness: 0.096,
    maxSteerRad: 0.64,
    bodyLengthM: 6.25,
    bodyWidthM: 2.5,
    bodyHeightM: 3.82,
    wheelRadiusM: 0.54,
    wheelWidthM: 0.315,
    paintHex: 0x1e40af, // Volvo FH16 Ocean Blue
    accentHex: 0x94a3b8,
    interiorTrimHex: 0x1e293b,
    cabinTrimStyle: 'TRUCK_HEAVY',
    isTruck: true,
    isCoupe: false,
    hasHoodScoop: false,
    hasHoodVents: false,
    hasRearWing: false,
  },
  'SCANIA-V8': {
    variant: 'SCANIA-V8',
    isRhd: false,
    wheelbaseM: 3.75,
    trackWidthM: 2.1,
    cgHeightM: 1.46,
    frontWeightBias: 0.64,
    frontRollStiffnessFrac: 0.53,
    pitchStiffness: 0.052,
    rollStiffness: 0.09,
    maxSteerRad: 0.64,
    bodyLengthM: 6.18,
    bodyWidthM: 2.5,
    bodyHeightM: 3.85,
    wheelRadiusM: 0.54,
    wheelWidthM: 0.315,
    paintHex: 0x991b1b, // Scania V8 Crimson Ruby
    accentHex: 0xf59e0b,
    interiorTrimHex: 0x18181b,
    cabinTrimStyle: 'TRUCK_HEAVY',
    isTruck: true,
    isCoupe: false,
    hasHoodScoop: false,
    hasHoodVents: false,
    hasRearWing: false,
  },
  'CUMMINS-ISX': {
    variant: 'CUMMINS-ISX',
    isRhd: false,
    wheelbaseM: 6.1,
    trackWidthM: 2.12,
    cgHeightM: 1.38,
    frontWeightBias: 0.58,
    frontRollStiffnessFrac: 0.52,
    pitchStiffness: 0.058,
    rollStiffness: 0.098,
    maxSteerRad: 0.6,
    bodyLengthM: 8.2,
    bodyWidthM: 2.54,
    bodyHeightM: 3.45,
    wheelRadiusM: 0.54,
    wheelWidthM: 0.305,
    paintHex: 0x92400e, // Kenworth Copper Metallic
    accentHex: 0xe2e8f0,
    interiorTrimHex: 0x78350f,
    cabinTrimStyle: 'TRUCK_HEAVY',
    isTruck: true,
    isCoupe: false,
    hasHoodScoop: false,
    hasHoodVents: false,
    hasRearWing: false,
  },
  'MAN-TGX-D26': {
    variant: 'MAN-TGX-D26',
    isRhd: false,
    wheelbaseM: 3.6,
    trackWidthM: 2.08,
    cgHeightM: 1.44,
    frontWeightBias: 0.64,
    frontRollStiffnessFrac: 0.52,
    pitchStiffness: 0.054,
    rollStiffness: 0.094,
    maxSteerRad: 0.65,
    bodyLengthM: 6.08,
    bodyWidthM: 2.5,
    bodyHeightM: 3.72,
    wheelRadiusM: 0.53,
    wheelWidthM: 0.315,
    paintHex: 0x0f766e, // MAN Lion Teal
    accentHex: 0xfacc15,
    interiorTrimHex: 0x334155,
    cabinTrimStyle: 'TRUCK_HEAVY',
    isTruck: true,
    isCoupe: false,
    hasHoodScoop: false,
    hasHoodVents: false,
    hasRearWing: false,
  },
  // =========================================================================
  // MOTORBIKES (6)
  // =========================================================================
  'CD70-SINGLE': {
    variant: 'CD70-SINGLE',
    isRhd: false,
    wheelbaseM: 1.21,
    trackWidthM: 0.68,
    cgHeightM: 0.58,
    frontWeightBias: 0.45,
    frontRollStiffnessFrac: 0.5,
    pitchStiffness: 0.04,
    rollStiffness: 0.03,
    maxSteerRad: 0.66,
    bodyLengthM: 1.9,
    bodyWidthM: 0.72,
    bodyHeightM: 1.02,
    wheelRadiusM: 0.285,
    wheelWidthM: 0.07,
    paintHex: 0xb91c1c, // Iconic Atlas Honda CD 70 Red
    accentHex: 0xe2e8f0,
    interiorTrimHex: 0x1e293b,
    cabinTrimStyle: 'PREMIO_WALNUT',
    isTruck: false,
    isCoupe: false,
    hasHoodScoop: false,
    hasHoodVents: false,
    hasRearWing: false,
  },
  'HARLEY-VTWIN': {
    variant: 'HARLEY-VTWIN',
    isRhd: false,
    wheelbaseM: 1.66,
    trackWidthM: 0.88,
    cgHeightM: 0.54,
    frontWeightBias: 0.46,
    frontRollStiffnessFrac: 0.5,
    pitchStiffness: 0.036,
    rollStiffness: 0.038,
    maxSteerRad: 0.6,
    bodyLengthM: 2.37,
    bodyWidthM: 0.99,
    bodyHeightM: 1.12,
    wheelRadiusM: 0.34,
    wheelWidthM: 0.24,
    paintHex: 0x18181b, // Vivid Black & Chrome
    accentHex: 0xd4d4d8,
    interiorTrimHex: 0x3f3f46,
    cabinTrimStyle: 'MUSTANG_SPORT',
    isTruck: false,
    isCoupe: false,
    hasHoodScoop: false,
    hasHoodVents: false,
    hasRearWing: false,
  },
  'HAYABUSA-1340': {
    variant: 'HAYABUSA-1340',
    isRhd: false,
    wheelbaseM: 1.48,
    trackWidthM: 0.74,
    cgHeightM: 0.52,
    frontWeightBias: 0.51,
    frontRollStiffnessFrac: 0.5,
    pitchStiffness: 0.022,
    rollStiffness: 0.028,
    maxSteerRad: 0.56,
    bodyLengthM: 2.18,
    bodyWidthM: 0.74,
    bodyHeightM: 1.16,
    wheelRadiusM: 0.315,
    wheelWidthM: 0.19,
    paintHex: 0xea580c, // Iconic Hayabusa Copper / Black
    accentHex: 0x111827,
    interiorTrimHex: 0x18181b,
    cabinTrimStyle: 'GTR_ALCANTARA',
    isTruck: false,
    isCoupe: true,
    hasHoodScoop: false,
    hasHoodVents: true,
    hasRearWing: false,
  },
  'R1-CROSSPLANE': {
    variant: 'R1-CROSSPLANE',
    isRhd: false,
    wheelbaseM: 1.41,
    trackWidthM: 0.69,
    cgHeightM: 0.54,
    frontWeightBias: 0.52,
    frontRollStiffnessFrac: 0.5,
    pitchStiffness: 0.02,
    rollStiffness: 0.025,
    maxSteerRad: 0.55,
    bodyLengthM: 2.05,
    bodyWidthM: 0.69,
    bodyHeightM: 1.15,
    wheelRadiusM: 0.312,
    wheelWidthM: 0.19,
    paintHex: 0x1d4ed8, // Yamaha Racing Blue
    accentHex: 0xf8fafc,
    interiorTrimHex: 0x0f172a,
    cabinTrimStyle: 'AMG_CARBON',
    isTruck: false,
    isCoupe: true,
    hasHoodScoop: false,
    hasHoodVents: true,
    hasRearWing: false,
  },
  'NINJA-ZX10R': {
    variant: 'NINJA-ZX10R',
    isRhd: false,
    wheelbaseM: 1.45,
    trackWidthM: 0.75,
    cgHeightM: 0.53,
    frontWeightBias: 0.52,
    frontRollStiffnessFrac: 0.5,
    pitchStiffness: 0.02,
    rollStiffness: 0.025,
    maxSteerRad: 0.55,
    bodyLengthM: 2.08,
    bodyWidthM: 0.75,
    bodyHeightM: 1.18,
    wheelRadiusM: 0.314,
    wheelWidthM: 0.19,
    paintHex: 0x65a30d, // Kawasaki Lime Green KRT
    accentHex: 0x0f172a,
    interiorTrimHex: 0x14532d,
    cabinTrimStyle: 'AMG_CARBON',
    isTruck: false,
    isCoupe: true,
    hasHoodScoop: false,
    hasHoodVents: true,
    hasRearWing: false,
  },
  'DUCATI-V4': {
    variant: 'DUCATI-V4',
    isRhd: false,
    wheelbaseM: 1.47,
    trackWidthM: 0.75,
    cgHeightM: 0.53,
    frontWeightBias: 0.53,
    frontRollStiffnessFrac: 0.5,
    pitchStiffness: 0.019,
    rollStiffness: 0.024,
    maxSteerRad: 0.55,
    bodyLengthM: 2.1,
    bodyWidthM: 0.75,
    bodyHeightM: 1.14,
    wheelRadiusM: 0.316,
    wheelWidthM: 0.2,
    paintHex: 0xdc2626, // Ducati Rosso Corsa
    accentHex: 0xf8fafc,
    interiorTrimHex: 0x18181b,
    cabinTrimStyle: 'AMG_CARBON',
    isTruck: false,
    isCoupe: true,
    hasHoodScoop: false,
    hasHoodVents: true,
    hasRearWing: true,
  },
};

export function getChassisProfile(variant: EngineVariant): VehicleChassisProfile {
  return CHASSIS_PROFILES[variant] || CHASSIS_PROFILES['1ZZ-FE'];
}

export function createInitialDrive3DState(
  variant: EngineVariant = '1ZZ-FE',
  mapId: Drive3DMapId = 'CIRCUIT'
): Drive3DState {
  const start = getTrackStartPose(mapId);
  const trackRes = queryTrackPose(start.x, start.z, start.idx, mapId);
  const profile = getChassisProfile(variant);
  const spec = getTunedEngineSpec(variant);
  const totalWeightN = spec.vehicleMassKg * 9.81;
  const wf = totalWeightN * profile.frontWeightBias;
  const wr = totalWeightN * (1 - profile.frontWeightBias);

  return {
    x: start.x,
    y: start.y,
    z: start.z,
    yaw: start.yaw,
    yawRate: 0,
    vx: 0,
    vz: 0,
    worldSpeedKmh: 0,
    longitudinalG: 0,
    lateralG: 0,
    frontLoadFrac: profile.frontWeightBias,
    leftLoadFrac: 0.5,
    wheelLoadsN: [wf * 0.5, wf * 0.5, wr * 0.5, wr * 0.5],
    wheelSlipAngles: [0, 0, 0, 0],
    wheelCompressionM: [0, 0, 0, 0],
    pitchRad: 0,
    rollRad: 0,
    heaveM: 0,
    steerInput: 0,
    steerAngleRad: 0,
    steeringWheelRad: 0,
    wheelSpinRad: 0,
    driftAngleDeg: 0,
    tireSquealLevel: 0,
    frontUndersteerRatio: 0,
    rearOversteerRatio: 0,
    nearestTrackIdx: start.idx,
    onSurface: 'ASPHALT',
    distanceDrivenM: 0,
    lapCount: 0,
    currentLapTimeSec: 0,
    lastLapTimeSec: null,
    bestLapTimeSec: null,
    wallImpactShock: 0,
    trafficImpactShock: 0,
    mapId,
    inFuelStationZone: trackRes.inFuelStationZone,
    fuelingActive: false,
    distToFuelStationM: trackRes.distToFuelStationM,
    dragStatus: 'READY',
    dragRunTimeSec: 0,
    dragRunDistM: 0,
    dragZeroToHundredSec: null,
    dragQuarterMileSec: null,
    dragQuarterTrapKmh: null,
    dragHalfMileSec: null,
    dragHalfTrapKmh: null,
    brakeTempC: 25,
    brakeFadeFactor: 0,
    roadChunkIdx: isInfiniteMap(mapId) ? Math.floor(start.idx / INFINITE_CHUNK_SAMPLES) : 0,
    roadSeed: isInfiniteMap(mapId) ? getInfiniteRoadSeed(mapId) : 0,
  };
}

function getTorqueAtRpm(
  rpm: number,
  tunedSpec: TunedEngineSpec,
  boostPsi: number,
  mods?: GarageMods
): number {
  return computeTunedTorqueNm(rpm, tunedSpec, boostPsi, mods);
}

/**
 * 120Hz substepped 4-wheel Pacejka-style vehicle dynamics with real longitudinal/lateral
 * weight transfer, body roll/pitch/heave, ABS/TCS/ESP intervention, AWD/4WD/LSD grip,
 * off-road resistance, and guardrail collision physics.
 */
export function stepDrive3DPhysics(
  prev3d: Drive3DState,
  sim: SimulatorState,
  settings: SimulatorSettings,
  steerInputRaw: number,
  dtSec: number,
  trafficVehicles?: TrafficVehicleState[],
  mapId: Drive3DMapId = prev3d.mapId ?? 'CIRCUIT'
): {
  drive3d: Drive3DState;
  speedKmhOverride: number;
  drivenWheelSpeedOverride: number;
  wheelSlipOverride: number;
  absActive: boolean;
  tcsActive: boolean;
  espActive: boolean;
  brakeLockRatio: number;
  tireSmokeAmount: number;
  wallCrashShock: number;
  trafficCrashShock: number;
} {
  const trackMeta = getTrackData(mapId);
  const trackSampleCount = trackMeta.samples.length;
  const specs = getTunedEngineSpec(settings.engineVariant, settings.transmissionOverride, settings.mods);
  const fullSpec = specs;
  const chassis = getChassisProfile(settings.engineVariant);

  const clampedDt = Math.min(0.05, Math.max(0.001, dtSec));
  const substeps = 6;
  const subDt = clampedDt / substeps;

  let x = prev3d.x;
  let y = prev3d.y;
  let z = prev3d.z;
  let yaw = prev3d.yaw;
  let yawRate = prev3d.yawRate;
  let vx = prev3d.vx;
  let vz = prev3d.vz;
  let steerAngleRad = prev3d.steerAngleRad;
  let wheelSpinRad = prev3d.wheelSpinRad;
  let pitchRad = prev3d.pitchRad;
  let rollRad = prev3d.rollRad;
  let heaveM = prev3d.heaveM;
  let nearestIdx = prev3d.nearestTrackIdx;
  let distDriven = prev3d.distanceDrivenM;
  let lapCount = prev3d.lapCount;
  let curLapSec = prev3d.currentLapTimeSec;
  let lastLapSec = prev3d.lastLapTimeSec;
  let bestLapSec = prev3d.bestLapTimeSec;
  let longG = prev3d.longitudinalG;
  let latG = prev3d.lateralG;
  const ambientTempC = Number.isFinite(settings.ambientTempC) ? settings.ambientTempC : 25;
  let brakeTempC = Math.max(ambientTempC, prev3d.brakeTempC ?? ambientTempC);
  let brakeFadeFactor = prev3d.brakeFadeFactor ?? 0;

  const isManual =
    specs.transmissionType === '4MT' ||
    specs.transmissionType === '5MT' ||
    specs.transmissionType === '6MT' ||
    specs.transmissionType === '16MT';
  const isSemiMultiAt = specs.transmissionType === '12AT' || specs.transmissionType === '16AT';
  const isCvt = specs.transmissionType === 'CVT';
  const isDsg = specs.transmissionType === 'DSG6';
  const isBike = fullSpec.vehicleKind === 'BIKE';
  const isSemi = isSemiTruckVariant(fullSpec.id);
  const cargoSpec = getTruckCargoSpec(fullSpec, settings.truckCargoLoad);
  const isClutchManual = isManual && settings.manualControlMode === 'CLUTCH';
  const isManualClutchActive = isClutchManual;
  const rawClutchBite = isManualClutchActive
    ? Math.max(0, Math.min(1, (0.82 - sim.clutch) / 0.64))
    : 1;
  const clutchCoupling = isManualClutchActive
    ? rawClutchBite * rawClutchBite * (3 - 2 * rawClutchBite)
    : 1;
  const transferRangeMult = fullSpec.hasTransferCase && sim.transferCaseMode === '4L' ? 2.72 : 1.0;

  // Compute longitudinal wheel drive force & brake force from live drivetrain state
  const activeRatio = isCvt
    ? sim.actualGear === -1
      ? 1.668
      : sim.actualGear === 0
      ? 0
      : sim.cvtRatio
    : specs.gearRatios[sim.actualGear] || 0;

  const isReverse = !isBike && sim.actualGear === -1;
  const isInGear = sim.actualGear !== 0 && sim.isRunning && sim.engineHealth !== 'SEIZED';
  const wheelRadiusM = specs.tireCircumferenceM / (Math.PI * 2);
  // Real driven mass = curb weight + trailer/cargo payload + 75 kg driver/rider
  const massKg = specs.vehicleMassKg + cargoSpec.addedMassKg + 75;
  const totalAeroCdA = specs.aeroCdA + cargoSpec.addedAeroCdA;
  const effectiveMaxBrakeN = specs.maxBrakeN * cargoSpec.brakeScale;
  const weightN = massKg * 9.81;
  const totalDriveRatio3d = Math.abs(activeRatio) * specs.finalDrive * transferRangeMult;
  const cvtFlywheelCouple3d = isCvt && sim.cvtRatio < 2.35 ? 0.25 : 1.0;
  const rotationalMassFactor3d =
    isInGear && Math.abs(activeRatio) > 0.05
      ? 1 + 0.03 + Math.min(0.22, 0.00075 * totalDriveRatio3d * totalDriveRatio3d * cvtFlywheelCouple3d)
      : 1.035;
  const effectiveLongMassKg = massKg * rotationalMassFactor3d;
  const brakeEffMass3dKg = massKg * 1.035;

  // Drive layout & 4x4 AWD detection for transfer losses and axle split
  const is4x4On = fullSpec.hasTransferCase && sim.transferCaseMode !== '2H';
  const isAwd = fullSpec.driveLayout === 'AWD' || is4x4On;
  const isFwd = fullSpec.driveLayout === 'FWD' && !isAwd;

  // Base drivetrain torque -> longitudinal force at tires
  let requestedDriveForceN = 0;
  let engineBrakeForceN = 0;

  const is4LLowRange = fullSpec.hasTransferCase && sim.transferCaseMode === '4L';
  const topSpeedKmh = is4LLowRange
    ? Math.min(specs.topSpeedKmh, 68)
    : settings.removeSpeedLimiter
    ? Number.POSITIVE_INFINITY
    : specs.topSpeedKmh;

  if (isInGear) {
    const absSpeedKmh = Math.abs(vx) * 3.6;
    const limitedThrottle =
      !is4LLowRange && settings.removeSpeedLimiter
        ? sim.throttle
        : absSpeedKmh >= topSpeedKmh + 1.2
        ? 0
        : absSpeedKmh > topSpeedKmh + 0.1
        ? sim.throttle * Math.max(0, (topSpeedKmh + 1.2 - absSpeedKmh) / 1.1)
        : sim.throttle;

    const icSprayMult = fullSpec.id === 'EJ257-BOXER' && sim.brandModeActive ? 1.06 : 1.0;
    const minTorqueNm = isBike ? 2 : 40;
    const wotNm = Math.max(
      minTorqueNm,
      getTorqueAtRpm(sim.rpm, specs, sim.turboBoostPsi, settings.mods) * icSprayMult - sim.acLoadNm
    );
    const slip3d = sim.torqueConverterSlip ?? 0;
    const lockBlend3d = sim.torqueConverterLockupBlend ?? 0;
    const statorSlip3d = Math.max(0, (slip3d - 0.15) / 0.85);
    const tcMult =
      isManual || isBike || isSemiMultiAt
        ? 1.0
        : isDsg
        ? 1.0 + 0.08 * Math.max(0, 1 - absSpeedKmh / 14) - Math.min(0.03, slip3d * 0.06)
        : (1.0 + 0.84 * Math.pow(statorSlip3d, 1.15)) *
          (1.0 - (1 - lockBlend3d) * (0.025 + Math.min(0.045, slip3d * 0.07)));
    const isOnDemandAtcStandby3d = fullSpec.diffLockLabel === '4WD LOCK' && !sim.diffLocked;
    const awdLoss3d = isAwd ? (isOnDemandAtcStandby3d ? 0.018 : 0.032) : 0;
    const isExotic3d = fullSpec.id === '1LR-V10' || fullSpec.id === 'F140-V12';
    const drivetrainEff = isBike
      ? 0.91
      : isSemi || isSemiMultiAt
      ? 0.90 - awdLoss3d
      : isManual
      ? 0.895 - awdLoss3d
      : isExotic3d
      ? 0.935 - awdLoss3d
      : isDsg
      ? 0.88 - awdLoss3d
      : isCvt
      ? 0.795 + lockBlend3d * 0.025 - awdLoss3d
      : 0.855 + lockBlend3d * 0.02 - awdLoss3d;
    const svc = settings.service;
    const airCap = svc ? 0.64 + Math.max(0, Math.min(1, svc.airFilterHealth)) * 0.36 : 1.0;
    const fuelCap = svc ? 0.58 + Math.max(0, Math.min(1, svc.fuelSystemHealth)) * 0.42 : 1.0;
    const misfireCut = sim.misfireActive ? Math.max(0.32, 1 - (sim.misfireIntensity ?? 0) * 0.62) : 1.0;
    const transSlipLoss = Math.max(0.28, 1 - (sim.transSlipAmount ?? 0) * 0.58);
    const healthPenalty =
      sim.engineHealth === 'SEIZED'
        ? 0
        : sim.engineHealth === 'MONEY_SHIFTED'
        ? 0.45
        : sim.engineHealth === 'OVERHEATED'
        ? Math.min(0.76, sim.thermalPowerDerate ?? 0.72)
        : sim.thermalPowerDerate ?? 1.0;
    const isAt6_3d = specs.transmissionType === '6AT';
    const shiftTrim =
      sim.shiftBlendProgress < 0.95
        ? isManual
          ? 0.22
          : isSemiMultiAt
          ? 0.48
          : fullSpec.id === 'F140-V12'
          ? 0.96
          : fullSpec.id === '1LR-V10'
          ? 0.92
          : isDsg
          ? 0.80
          : isAt6_3d
          ? 0.74
          : 0.68
        : 1.0;

    // Creep torque for passenger automatics (off on manual, bikes, and semi-truck AMTs)
    const creepCapMs = isReverse ? 2.0 : 2.5;
    const fwdSpeed = isReverse ? -vx : vx;
    const creepNm =
      !isManual &&
      !isBike &&
      !isSemiMultiAt &&
      sim.throttle < 0.02 &&
      fwdSpeed < creepCapMs &&
      sim.brake < 0.05 &&
      !sim.brakeHold &&
      !sim.parkingBrake
        ? (fullSpec.isV8 ? 78 : 44) * Math.max(0, 1 - fwdSpeed / (creepCapMs + 0.3))
        : 0;

    const thrFactor = Math.pow(Math.max(0, limitedThrottle), isManual || isBike ? 0.82 : 0.68);
    const revLimiterCut =
      sim.actualGear > 0 && sim.rpm >= specs.fuelCutRpm - 30
        ? Math.max(0, (specs.fuelCutRpm + 20 - sim.rpm) / 70)
        : 1;
    const launchShock3dNm = sim.launchShockNm ?? 0;
    const engNm =
      (Math.max(
        creepNm,
        thrFactor * wotNm * healthPenalty * airCap * fuelCap * misfireCut * shiftTrim * revLimiterCut
      ) *
        clutchCoupling +
        launchShock3dNm) *
      transSlipLoss;
    const wheelTq = engNm * tcMult * Math.abs(activeRatio) * specs.finalDrive * transferRangeMult * drivetrainEff;
    requestedDriveForceN = (isReverse ? -1 : 1) * (wheelTq / wheelRadiusM);

    // Engine braking when off throttle
    if (sim.throttle < 0.02 && Math.abs(vx) > 2.0) {
      const dieselEb = fullSpec.id === 'POWERSTROKE-V8' && sim.brandModeActive ? 2.6 : 1.0;
      const semiJakeMult =
        isSemi && (sim.brandModeActive || (sim.retarderStage || 0) >= 2) && Math.abs(vx) > 3.3
          ? 2.35
          : 1.0;
      const cvtEb = isCvt && sim.gearSelector === 'B' ? 3.4 : 1.0;
      const lowSelBoost =
        sim.gearSelector === 'L' || sim.gearSelector === '1'
          ? 1.55
          : sim.gearSelector === '2'
          ? 1.32
          : sim.gearSelector === '3'
          ? 1.12
          : 1.0;
      const gearRatioMag = Math.abs(activeRatio);
      const gearLeverage = Math.pow(Math.max(0.32, gearRatioMag / 1.45), 1.75);
      const ebMassScale = isBike
        ? Math.max(0.14, massKg / 1400)
        : isSemi
        ? Math.min(2.6, Math.max(1.0, fullSpec.vehicleMassKg / 3200))
        : 1.0;
      engineBrakeForceN =
        clutchCoupling *
        (145 + Math.max(0, sim.rpm - 820) * 0.28) *
        gearLeverage *
        dieselEb *
        semiJakeMult *
        cvtEb *
        lowSelBoost *
        ebMassScale;
    }
  }

  // Hydraulic retarder & Jake brake drag acts on semi-trucks whenever retarder stage > 0 and off throttle
  if (
    fullSpec.hasRetarder &&
    (sim.retarderStage || 0) > 0 &&
    sim.throttle < 0.03 &&
    Math.abs(vx) > 1.7
  ) {
    const speedKmhCur = Math.abs(vx) * 3.6;
    const retarderTapering =
      Math.min(1, (speedKmhCur - 5) / 18) *
      (0.55 + 0.45 * Math.min(1, sim.rpm / Math.max(1200, specs.redlineRpm)));
    engineBrakeForceN += (sim.retarderStage || 0) * 6800 * retarderTapering;
  }

  // Park pawl
  const parkActive = sim.gearSelector === 'P';

  // Surface base grip
  const roadMuBase =
    settings.roadSurface === 'SNOW' ? 0.36 : settings.roadSurface === 'WET' ? 0.68 : 1.04;
  const tireWarmth =
    sim.tireTempC < 12
      ? 0.92 + Math.max(0, (sim.tireTempC + 20) / 32) * 0.08
      : 1.0 + Math.min(0.06, ((sim.tireTempC - 12) / 70) * 0.06);

  // Track query at start of frame
  let trackRes = queryTrackPose(x, z, nearestIdx, mapId);
  nearestIdx = trackRes.nearestIdx;

  // Steering dynamics: calm center precision + balanced speed-sensitive steering rack
  const clampedSteerInput = Math.max(-1, Math.min(1, steerInputRaw));
  const progressiveInput =
    Math.sign(clampedSteerInput) * Math.pow(Math.abs(clampedSteerInput), 1.12);
  const speedRatio = Math.abs(vx) / 17.5;
  const effectiveMaxSteer = Math.max(
    0.12,
    chassis.maxSteerRad / (1 + Math.pow(speedRatio, 1.28))
  );
  const targetSteerAngle = progressiveInput * effectiveMaxSteer;
  const steerRate = Math.abs(clampedSteerInput) > 0.04 ? 12.5 : 14.5;
  steerAngleRad += (targetSteerAngle - steerAngleRad) * Math.min(1, steerRate * clampedDt);

  let absActive = false;
  let tcsActive = false;
  let espActive = false;
  let brakeLockRatio = 0;
  let tireSqueal = 0;
  let frontUndersteer = 0;
  let rearOversteer = 0;
  let wallImpactShock = Math.max(0, prev3d.wallImpactShock * Math.exp(-8 * clampedDt));
  let trafficImpactShock = Math.max(0, prev3d.trafficImpactShock * Math.exp(-8 * clampedDt));

  let frontLoadFrac = prev3d.frontLoadFrac;
  let leftLoadFrac = prev3d.leftLoadFrac;
  let wheelLoadsN: [number, number, number, number] = [...prev3d.wheelLoadsN];
  let wheelSlipAngles: [number, number, number, number] = [0, 0, 0, 0];
  let wheelCompressionM: [number, number, number, number] = [0, 0, 0, 0];
  let drivenSlipRatio = 0;
  let lastDrivenCapTotalN = 0;
  let lastDrivenReqTotalN = 0;

  // Wheel corner coordinates (rightOffset rx, forwardOffset fy)
  const lf = chassis.wheelbaseM * (1 - chassis.frontWeightBias);
  const lr = chassis.wheelbaseM * chassis.frontWeightBias;
  const halfT = chassis.trackWidthM * 0.5;
  const corners: [number, number][] = [
    [-halfT, lf], // 0: FL
    [halfT, lf], // 1: FR
    [-halfT, -lr], // 2: RL
    [halfT, -lr], // 3: RR
  ];

  // Drive layout axle torque distribution
  const frontDriveFrac = isAwd ? (sim.diffLocked ? 0.5 : 0.4) : isFwd ? 1.0 : 0.0;
  const rearDriveFrac = 1 - frontDriveFrac;

  const isLineLock =
    fullSpec.id === 'COYOTE-V8' &&
    sim.brandModeActive &&
    sim.actualGear > 0 &&
    Math.abs(vx) < 2.2 &&
    sim.throttle > 0.22;
  const isFwdHandbrake3d = isFwd && sim.parkingBrake && sim.actualGear > 0 && sim.throttle > 0.18;

  for (let step = 0; step < substeps; step++) {
    trackRes = queryTrackPose(x, z, nearestIdx, mapId);
    nearestIdx = trackRes.nearestIdx;

    const surfaceGripMult = trackRes.offRoad ? 0.58 : trackRes.onCurb ? 0.92 : 1.0;
    const diffGrip =
      fullSpec.hasDiffLock && sim.diffLocked ? 1.15 : fullSpec.hasLsd ? 1.06 : 1.0;
    const aeroDownforceMult =
      1 + (fullSpec.tuning.aeroDownforceGain || 0) * Math.min(1, (vx * vx) / (65 * 65));
    const mu = fullSpec.tireCompoundMu * roadMuBase * tireWarmth * surfaceGripMult * diffGrip * aeroDownforceMult;

    // 1. Dynamic 4-corner Weight Transfer from previous step's filtered acceleration
    const axMs2 = longG * 9.81;
    const azMs2 = latG * 9.81;
    // Longitudinal transfer: +ax (accel) -> weight transfers REAR (front loses load)
    const dWLong = (massKg * axMs2 * chassis.cgHeightM) / chassis.wheelbaseM;
    const maxLongShift = weightN * 0.28;
    const clampedLongShift = Math.max(-maxLongShift, Math.min(maxLongShift, dWLong));

    const wfTotal = Math.max(weightN * 0.16, weightN * chassis.frontWeightBias - clampedLongShift);
    const wrTotal = Math.max(weightN * 0.16, weightN - wfTotal);
    frontLoadFrac = wfTotal / weightN;

    // Lateral transfer: +az (rightward cornering force) throws weight onto OUTSIDE LEFT tires (FL/RL)
    // Motorcycles balance single-track via inward lean angle rather than 2-track lateral load transfer
    const dWLatTotal = isBike ? 0 : (massKg * azMs2 * chassis.cgHeightM) / chassis.trackWidthM;
    const dWLatFront = Math.max(
      -wfTotal * 0.42,
      Math.min(wfTotal * 0.42, dWLatTotal * chassis.frontRollStiffnessFrac)
    );
    const dWLatRear = Math.max(
      -wrTotal * 0.42,
      Math.min(wrTotal * 0.42, dWLatTotal * (1 - chassis.frontRollStiffnessFrac))
    );

    const minCornerN = Math.max(18, weightN * 0.035);
    const wFL = Math.max(minCornerN, wfTotal * 0.5 + dWLatFront);
    const wFR = Math.max(minCornerN, wfTotal * 0.5 - dWLatFront);
    const wRL = Math.max(minCornerN, wrTotal * 0.5 + dWLatRear);
    const wRR = Math.max(minCornerN, wrTotal * 0.5 - dWLatRear);
    wheelLoadsN = [wFL, wFR, wRL, wRR];
    leftLoadFrac = (wFL + wRL) / weightN;

    // 2. Compute tire forces at all 4 corners
    let sumFx = 0;
    let sumFz = 0;
    let sumYawTq = 0;
    let maxCornerSqueal = 0;
    let frontSlipSum = 0;
    let rearSlipSum = 0;

    // Braking request (includes service pedal, Brake Hold, Park pawl, Air Spring Brakes & thermal brake fade)
    const speedMag = Math.hypot(vx, vz);
    const springBrakeLocked = isSemi && Boolean(sim.springBrakeApplied);
    const brakeInput = isLineLock
      ? 0.95
      : springBrakeLocked
      ? 1.0
      : sim.brakeHold
      ? Math.max(0.85, sim.brake)
      : sim.brake;
    const isBrakeHeld =
      parkActive || springBrakeLocked || sim.parkingBrake || sim.brakeHold || brakeInput > 0.05;

    // Progressive brake fade above 360°C (loses up to 66% stopping power at 680°C+)
    brakeFadeFactor =
      brakeTempC <= 360
        ? 0
        : Math.min(0.66, ((brakeTempC - 360) / 320) * 0.66);
    const thermalBiteMult = 1 - brakeFadeFactor;

    const parkPawlN = parkActive && speedMag > 0.05 ? Math.max(3000, weightN * 0.85) : 0;
    const servicePedalN = speedMag > 0.03 ? brakeInput * effectiveMaxBrakeN * thermalBiteMult : 0;
    const totalServiceBrakeN = parkPawlN + servicePedalN;
    const handbrakeRearN =
      sim.parkingBrake && speedMag > 0.04
        ? (isBike
            ? Math.max(950, effectiveMaxBrakeN * 0.65)
            : isSemi
            ? Math.max(24000, effectiveMaxBrakeN * 0.42)
            : 7200) * Math.max(0.55, thermalBiteMult)
        : 0;

    const absLimitN = weightN * mu * 0.95;
    let effectiveServiceBrakeN = totalServiceBrakeN;
    if (fullSpec.hasAbs && !isLineLock && !springBrakeLocked && totalServiceBrakeN > absLimitN * 0.88 && speedMag > 2.8) {
      absActive = true;
      effectiveServiceBrakeN = absLimitN * (0.86 + 0.13 * Math.sin(performance.now() * 0.088));
      brakeLockRatio = Math.max(brakeLockRatio, 0.18);
    }

    // Brake rotor thermal balance: friction power heats discs, speed airflow cools discs
    const activeBrakeForceForHeatN = Math.max(0, effectiveServiceBrakeN - parkPawlN) + handbrakeRearN * 0.4;
    const brakeHeatPowerW = activeBrakeForceForHeatN * Math.abs(vx) * 0.82;
    const tempAboveAmbient = Math.max(0, brakeTempC - ambientTempC);
    const coolingCoeff = isBike ? 12.0 + speedMag * 1.8 : 18.0 + speedMag * 2.2;
    const brakeCoolingW =
      coolingCoeff * tempAboveAmbient +
      0.000012 * tempAboveAmbient * tempAboveAmbient * tempAboveAmbient;
    const rotorThermalMassJPerC = isBike ? 1400 : isSemi ? 24000 : chassis.isTruck ? 8400 : 5400;
    brakeTempC = Math.max(
      ambientTempC,
      Math.min(820, brakeTempC + ((brakeHeatPowerW - brakeCoolingW) / rotorThermalMassJPerC) * subDt)
    );

    // TCS check
    const maxDrivenGrip =
      (frontDriveFrac * (wFL + wFR) + rearDriveFrac * (wRL + wRR)) * mu;
    let effectiveDriveForceN = requestedDriveForceN;
    if (
      fullSpec.hasTcs &&
      sim.tcsEnabled &&
      !isLineLock &&
      Math.abs(requestedDriveForceN) > maxDrivenGrip * 1.02
    ) {
      tcsActive = true;
      effectiveDriveForceN = Math.sign(requestedDriveForceN) * maxDrivenGrip * 0.96;
    }

    // ESP Yaw-Stability Intervention (ONLY arrests oversteer & lateral skid; never forces turn-in past grip)
    let espYawTorque = 0;
    let espLatDampN = 0;
    if (fullSpec.hasEsp && sim.espEnabled && !isLineLock && !sim.parkingBrake && speedMag > 5.0) {
      const bicycleYaw = (-vx * Math.tan(steerAngleRad)) / chassis.wheelbaseM;
      const maxPhysYaw = (mu * 9.81 * 1.06) / Math.max(4.0, Math.abs(vx));
      const safeIdealYaw = Math.max(-maxPhysYaw, Math.min(maxPhysYaw, bicycleYaw));
      const slipDeg = Math.abs(Math.atan2(vz, Math.max(2, Math.abs(vx))) * (180 / Math.PI));
      const isOversteering =
        Math.abs(yawRate) > Math.abs(safeIdealYaw) * 1.08 + 0.05 ||
        yawRate * safeIdealYaw < -0.05;

      if (isOversteering || slipDeg > 7.5) {
        espActive = true;
        const overYawErr = yawRate - safeIdealYaw;
        espYawTorque = -overYawErr * massKg * 1.45;
        if (slipDeg > 7.5) {
          espLatDampN = -vz * massKg * 2.2;
        }
        if (Math.abs(effectiveDriveForceN) > 1000) {
          effectiveDriveForceN *= 0.72;
        }
      }
    }

    const fwdDirSign = vx >= 0 ? 1 : -1;
    let stepCapSumN = 0;
    let stepReqSumN = 0;

    for (let i = 0; i < 4; i++) {
      const isFront = i < 2;
      const [rx, fy] = corners[i];
      const normalLoadN = wheelLoadsN[i];

      // Corner local velocities (F, R)
      const vLong = vx + yawRate * rx;
      const vLat = vz - yawRate * fy;

      // Ackermann steer angle on front wheels
      const delta = isFront ? steerAngleRad : 0;
      const cosD = Math.cos(delta);
      const sinD = Math.sin(delta);

      // Velocity in wheel frame
      const uLong = vLong * cosD + vLat * sinD;
      const uLat = -vLong * sinD + vLat * cosD;

      // Wheel longitudinal forces
      const driveShare = isFront ? frontDriveFrac * 0.5 : rearDriveFrac * 0.5;
      let fWheelLong = effectiveDriveForceN * driveShare;

      // Engine braking acts on driven wheels
      if (engineBrakeForceN > 0 && driveShare > 0) {
        fWheelLong -= fwdDirSign * engineBrakeForceN * driveShare;
      }

      // Service brakes (65% front / 35% rear bias; line lock locks front only!)
      const brakeShare = isLineLock ? (isFront ? 0.5 : 0) : isFront ? 0.325 : 0.175;
      let wheelBrakeN = effectiveServiceBrakeN * brakeShare;
      if (!isFront && handbrakeRearN > 0) {
        wheelBrakeN += handbrakeRearN * 0.5;
      }

      if (Math.abs(uLong) > 0.08) {
        fWheelLong -= Math.sign(uLong) * wheelBrakeN;
      } else if (wheelBrakeN > Math.max(12, weightN * 0.004) || parkActive || springBrakeLocked) {
        // Static hold brake against creep/slope
        fWheelLong = -uLong * massKg * 12;
      }

      // Lateral slip angle & tire stiffness
      // Rear handbrake drastically lowers lateral grip for handbrake turns / drift initiation!
      const rearHandbrakeLocked = !isFront && sim.parkingBrake && speedMag > 2.2;
      if (rearHandbrakeLocked) {
        brakeLockRatio = Math.max(brakeLockRatio, 0.85);
      }

      const effMu = rearHandbrakeLocked ? mu * 0.24 : mu;
      // Load sensitivity exponent (heavily loaded outer tire loses slight mu efficiency)
      const loadRatio = normalLoadN / (weightN * 0.25);
      const maxTireForceN = normalLoadN * effMu * Math.pow(Math.max(0.4, loadRatio), -0.07);

      const slipAngleRad =
        Math.abs(uLong) > 0.6 || Math.abs(uLat) > 0.3
          ? Math.atan2(uLat, Math.max(1.2, Math.abs(uLong)))
          : 0;
      wheelSlipAngles[i] = slipAngleRad;

      // Cornering stiffness proportional to normal load (crisp front turn-in, stiffer rear for planted stability)
      const corneringStiffness = normalLoadN * (isFront ? 21.5 : 25.5);
      const peakLateralN = Math.max(25, maxTireForceN);
      const rawLatForce = -Math.tanh((corneringStiffness * slipAngleRad) / peakLateralN) * peakLateralN;

      // Friction Circle (combined longitudinal + lateral saturation)
      const isOpenDiffCorner = !fullSpec.hasLsd && !fullSpec.hasDiffLock && !isAwd;
      const prevSlip3d = sim.wheelSlipRatio ?? 0;
      const driveBreakawayMult =
        driveShare > 0
          ? (isOpenDiffCorner ? (speedMag < 7.0 ? 0.89 + (speedMag / 7.0) * 0.06 : 0.95) : 1.0) *
            (prevSlip3d > 0.05 ? Math.max(0.86, 1.0 - prevSlip3d * 0.18) : 1.0)
          : 1.0;
      const driveTireCapN = maxTireForceN * driveBreakawayMult;
      if (driveShare > 0) {
        stepCapSumN += driveTireCapN;
        stepReqSumN += Math.max(0, fWheelLong);
      }
      const fLongClamped = Math.max(-maxTireForceN * 1.05, Math.min(driveTireCapN * 1.04, fWheelLong));
      const excessLongRatio =
        driveShare > 0 && Math.abs(fWheelLong) > driveTireCapN
          ? Math.min(1, (Math.abs(fWheelLong) - driveTireCapN) / Math.max(180, driveTireCapN * 0.85))
          : Math.abs(fWheelLong) > maxTireForceN
          ? Math.min(1, (Math.abs(fWheelLong) - maxTireForceN) / Math.max(220, maxTireForceN))
          : 0;
      if (driveShare > 0 && excessLongRatio > 0.02) {
        drivenSlipRatio = Math.max(drivenSlipRatio, excessLongRatio);
      }

      const longCouple = rearHandbrakeLocked ? 0.92 : 0.52;
      const latCapacityN = Math.sqrt(
        Math.max(0, maxTireForceN * maxTireForceN - fLongClamped * fLongClamped * longCouple)
      );
      const fWheelLat = Math.max(-latCapacityN, Math.min(latCapacityN, rawLatForce));

      // Track tire slip / squeal
      const absSlip = Math.abs(slipAngleRad);
      const cornerSqueal = Math.max(
        excessLongRatio,
        absSlip > 0.11 && speedMag > 4 ? Math.min(1, (absSlip - 0.1) * 3.4) : 0
      );
      maxCornerSqueal = Math.max(maxCornerSqueal, cornerSqueal);
      if (isFront) frontSlipSum += absSlip;
      else rearSlipSum += absSlip;

      // Project wheel forces back to chassis frame
      const fChasLong = fWheelLong * cosD - fWheelLat * sinD; // allow raw drive spin feel on excessLong
      const fChasLongLimited = fLongClamped * cosD - fWheelLat * sinD;
      const fChasLat = fLongClamped * sinD + fWheelLat * cosD;

      // Use limited longitudinal force for vehicle acceleration
      sumFx += fChasLongLimited;
      sumFz += fChasLat;
      sumYawTq += -fChasLat * fy + fChasLongLimited * rx;
      void fChasLong;
    }

    // 3. Aero, Rolling (speed-dependent SAE J2452), Off-road Grass/Gravel & Hill Gravity forces
    const aeroDragN = 0.5 * 1.225 * totalAeroCdA * vx * Math.abs(vx);
    const speedKmhMag = Math.abs(vx) * 3.6;
    const rollingC = trackRes.offRoad
      ? 0.065
      : trackRes.onCurb
      ? 0.022
      : 0.012 + speedKmhMag * 0.000045;
    // Smooth viscous transition near zero velocity avoids sign-flip jitter when stopped
    const rollingDragN =
      Math.abs(vx) < 0.15
        ? vx * ((weightN * rollingC) / 0.15)
        : Math.sign(vx) * (weightN * rollingC);
    const headingDot = -Math.sin(yaw) * trackRes.tx + -Math.cos(yaw) * trackRes.tz;
    const slopeGravityN = -weightN * trackRes.slopeSin * headingDot;

    // Low-speed tire lateral scrub damping prevents unnatural sideways creep below 3 m/s
    const lowSpeedLatDampN =
      speedMag < 3.0 ? -vz * massKg * 4.2 * (1 - speedMag / 3.0) : 0;

    const totalFx = sumFx - aeroDragN - rollingDragN + slopeGravityN;
    const totalFz = sumFz + espLatDampN + lowSpeedLatDampN;

    // Yaw moment of inertia ~ m * (L^2 + W^2) / 11 + proportional yaw damping
    const izz = massKg * (chassis.wheelbaseM * chassis.wheelbaseM + chassis.bodyWidthM * chassis.bodyWidthM) * 0.115;
    const yawAeroDamp = -yawRate * (massKg * 0.18 + speedMag * Math.max(6, massKg * 0.022));
    const totalYawTq = sumYawTq + espYawTorque + yawAeroDamp;

    // 4. Integrate body velocities (with rotational inertia on acceleration & rotating-frame Coriolis coupling)
    const longInertiaKg = brakeInput > 0.12 || parkActive || sim.parkingBrake || springBrakeLocked ? brakeEffMass3dKg : effectiveLongMassKg;
    const axChassis = totalFx / longInertiaKg;
    const azChassis = totalFz / massKg;

    const dvx = axChassis - vz * yawRate;
    const dvz = azChassis + vx * yawRate;
    const dyawRate = totalYawTq / izz;

    vx += dvx * subDt;
    vz += dvz * subDt;
    yawRate += dyawRate * subDt;

    // Standstill static friction & brake/Park hold lock:
    const nextSpeedMag = Math.hypot(vx, vz);
    const onSteepHill = Math.abs(trackRes.slopeSin) >= 0.014;
    if (isBrakeHeld) {
      const holdCapacityN =
        parkActive || springBrakeLocked || sim.parkingBrake || sim.brakeHold
          ? weightN * 0.55
          : Math.max(weightN * 0.12, brakeInput * effectiveMaxBrakeN * 0.85);
      if (
        nextSpeedMag < 0.45 &&
        Math.abs(requestedDriveForceN + slopeGravityN) < holdCapacityN
      ) {
        vx = 0;
        vz = 0;
        yawRate = 0;
      }
    } else if (
      nextSpeedMag < 0.24 &&
      Math.abs(requestedDriveForceN) < Math.max(25, weightN * 0.008) &&
      !onSteepHill
    ) {
      vx = 0;
      vz = 0;
      yawRate = 0;
    }

    // Speed limiter cap
    if (Number.isFinite(topSpeedKmh)) {
      const maxMs = topSpeedKmh / 3.6;
      if (vx > maxMs) vx = maxMs;
    }
    if (vx < -16) vx = -16; // ~58 km/h max reverse

    // Smooth G-force readout (for next step's weight transfer & suspension)
    const rawLongG = axChassis / 9.81;
    const rawLatG = azChassis / 9.81;
    const gFilter = Math.min(1, 14 * subDt);
    longG += (rawLongG - longG) * gFilter;
    latG += (rawLatG - latG) * gFilter;

    // 5. Update world position & heading
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const worldVx = vx * -sinY + vz * cosY;
    const worldVz = vx * -cosY + vz * -sinY;

    const prevX = x;
    const prevZ = z;
    x += worldVx * subDt;
    z += worldVz * subDt;
    yaw += yawRate * subDt;

    const stepDist = Math.hypot(x - prevX, z - prevZ);
    distDriven += stepDist;
    wheelSpinRad += (vx * subDt) / Math.max(0.25, chassis.wheelRadiusM);

    // 6. Guardrail & median divider barrier collision response
    const postTrack = queryTrackPose(x, z, nearestIdx, mapId);
    trackRes = postTrack;
    nearestIdx = postTrack.nearestIdx;
    y = postTrack.groundY;

    if (postTrack.barrierPenetrationM > 0) {
      // Decompose world velocity along unit barrier normal & tangent so glancing hits scrape smoothly
      const nLen = Math.hypot(postTrack.barrierNormalX, postTrack.barrierNormalZ) || 1;
      const wnx = postTrack.barrierNormalX / nLen;
      const wnz = postTrack.barrierNormalZ / nLen;
      x += wnx * (postTrack.barrierPenetrationM + 0.015);
      z += wnz * (postTrack.barrierPenetrationM + 0.015);

      const vn = worldVx * wnx + worldVz * wnz;
      const wtx = -wnz;
      const wtz = wnx;
      let vt = worldVx * wtx + worldVz * wtz;
      const absVt = Math.abs(vt);

      let newVn = vn;
      if (vn < 0) {
        const absVn = -vn;
        const impactStrength = Math.min(1, absVn / 15);
        wallImpactShock = Math.max(wallImpactShock, absVn > 1.2 ? impactStrength : 0.18);

        // Controlled low bounce so grazing hits stay along the rail instead of pinballing into traffic
        newVn = Math.min(2.0, absVn * 0.18);

        // One-shot perpendicular impact scrub only on noticeable hits (never kills speed per substep)
        if (absVn > 1.8) {
          const impactScrub = Math.min(0.16, (absVn - 1.8) * 0.012);
          vt *= 1 - impactScrub;
        }

        // Gently guide nose parallel to the barrier on glancing contacts so the car scrapes stably without spinning
        const fwdX = -sinY;
        const fwdZ = -cosY;
        const fwdDotN = fwdX * wnx + fwdZ * wnz;
        if (fwdDotN < 0 && absVt > 3.0) {
          const fwdDotT = fwdX * wtx + fwdZ * wtz;
          const wallTanX = fwdDotT >= 0 ? wtx : -wtx;
          const wallTanZ = fwdDotT >= 0 ? wtz : -wtz;
          const targetYaw = Math.atan2(-wallTanX, -wallTanZ);
          let yawErr = targetYaw - yaw;
          while (yawErr > Math.PI) yawErr -= Math.PI * 2;
          while (yawErr < -Math.PI) yawErr += Math.PI * 2;
          if (Math.abs(yawErr) < Math.PI * 0.42) {
            const alignFrac = Math.min(0.82, 0.28 + absVt * 0.008);
            yaw += yawErr * alignFrac;
          }
          yawRate *= 0.25;
        } else {
          yawRate *= 0.5;
        }
      } else if (absVt > 1.0) {
        wallImpactShock = Math.max(wallImpactShock, 0.16);
      }

      // Time-step-independent scraping friction along barrier (~10–40 km/h lost per second of rubbing)
      if (absVt > 0.05) {
        const scrapePress = vn < 0 ? Math.min(9.0, -vn * 1.1) : 1.4;
        const scrapeDecel = (2.6 + scrapePress) * subDt;
        const nextAbsVt = Math.max(0, absVt - scrapeDecel);
        vt = Math.sign(vt) * nextAbsVt;
      }

      const nextWorldVx = wnx * newVn + wtx * vt;
      const nextWorldVz = wnz * newVn + wtz * vt;

      const postSinY = Math.sin(yaw);
      const postCosY = Math.cos(yaw);
      vx = nextWorldVx * -postSinY + nextWorldVz * -postCosY;
      vz = nextWorldVx * postCosY + nextWorldVz * -postSinY;
    }

    // 6b. Traffic Vehicle Oriented Bounding Collision Response
    if (trafficVehicles && trafficVehicles.length > 0) {
      const pHalfW = chassis.bodyWidthM * 0.48;
      const pHalfL = chassis.bodyLengthM * 0.48;
      for (let ti = 0; ti < trafficVehicles.length; ti++) {
        const tv = trafficVehicles[ti];
        const dx = x - tv.x;
        const dz = z - tv.z;
        // Broadphase sphere check scaled to cover long trucks & touring coaches (~9.4m)
        const maxBroadR = (tv.lengthM + chassis.bodyLengthM) * 0.55 + 1.5;
        if (dx * dx + dz * dz > maxBroadR * maxBroadR) continue;

        // Transform player center into traffic car local space (fwd = (-sin(tv.yaw), -cos(tv.yaw)))
        const tSin = Math.sin(tv.yaw);
        const tCos = Math.cos(tv.yaw);
        const localAlong = dx * -tSin + dz * -tCos;
        const localRight = dx * tCos + dz * -tSin;

        const minHalfL = tv.lengthM * 0.48 + pHalfL * 0.85;
        const minHalfW = tv.widthM * 0.48 + pHalfW * 0.85;
        const penL = minHalfL - Math.abs(localAlong);
        const penW = minHalfW - Math.abs(localRight);

        if (penL > 0 && penW > 0) {
          // Resolve along minimum penetration axis
          let pushNx = 0;
          let pushNz = 0;
          let pen = 0;
          if (penW < penL) {
            const sideSign = localRight >= 0 ? 1 : -1;
            pushNx = tCos * sideSign;
            pushNz = -tSin * sideSign;
            pen = penW;
          } else {
            const endSign = localAlong >= 0 ? 1 : -1;
            pushNx = -tSin * endSign;
            pushNz = -tCos * endSign;
            pen = penL;
          }

          x += pushNx * (pen + 0.04);
          z += pushNz * (pen + 0.04);

          const tvWorldVx = -tSin * tv.speedMs;
          const tvWorldVz = -tCos * tv.speedMs;
          const relVn = (worldVx - tvWorldVx) * pushNx + (worldVz - tvWorldVz) * pushNz;
          if (relVn < 0) {
            const hitPower = Math.min(1, Math.abs(relVn) / 16);
            trafficImpactShock = Math.max(trafficImpactShock, hitPower);
            const isSideSwipe = penW < penL;
            if (isSideSwipe) {
              const pTx = -pushNz;
              const pTz = pushNx;
              const vtPlayer = worldVx * pTx + worldVz * pTz;
              const newVn = Math.min(2.4, Math.abs(relVn) * 0.35);
              const nextAbsVt = Math.max(0, Math.abs(vtPlayer) - (2.8 + Math.abs(relVn) * 0.6) * subDt);
              const vtScrubbed = Math.sign(vtPlayer) * nextAbsVt * (1 - 0.05 * hitPower);
              const nwx = pTx * vtScrubbed + pushNx * (newVn + (tvWorldVx * pushNx + tvWorldVz * pushNz));
              const nwz = pTz * vtScrubbed + pushNz * (newVn + (tvWorldVx * pushNx + tvWorldVz * pushNz));
              vx = nwx * -sinY + nwz * -cosY;
              vz = nwx * cosY + nwz * -sinY;
              yawRate += (localAlong >= 0 ? 0.55 : -0.55) * hitPower;
            } else {
              const bounce = -relVn * 1.1;
              const scrub = 1 - 0.14 * hitPower;
              const nwx = (worldVx + pushNx * bounce) * scrub;
              const nwz = (worldVz + pushNz * bounce) * scrub;
              vx = nwx * -sinY + nwz * -cosY;
              vz = nwx * cosY + nwz * -sinY;
              yawRate += 0.35 * hitPower;
            }

            if (tv.hitCooldownSec <= 0) {
              tv.hitCooldownSec = 0.6;
              tv.speedMs = Math.max(0, tv.speedMs * (tv.vehicleClass === 'HTV' ? 0.78 : 0.52));
              tv.braking = true;
            }
          }
        }
      }
    }

    // 7. Lap counting (fixed closed loops only — infinite HIGHWAY/MOUNTAIN never wrap!)
    if (speedMag > 1) curLapSec += subDt;
    if (!isInfiniteMap(mapId)) {
      const prevRel = (prev3d.nearestTrackIdx - trackMeta.startIdx + trackSampleCount) % trackSampleCount;
      const currRel = (nearestIdx - trackMeta.startIdx + trackSampleCount) % trackSampleCount;
      if (prevRel > trackSampleCount - 45 && currRel < 45 && distDriven > 500) {
        lapCount += 1;
        if (curLapSec > 10) {
          lastLapSec = curLapSec;
          bestLapSec = bestLapSec === null ? curLapSec : Math.min(bestLapSec, curLapSec);
        }
        curLapSec = 0;
      }
    }

    lastDrivenCapTotalN = stepCapSumN;
    lastDrivenReqTotalN = stepReqSumN;
    tireSqueal = Math.max(tireSqueal, maxCornerSqueal);
    frontUndersteer = Math.min(1, frontSlipSum * 1.8);
    rearOversteer = Math.min(1, rearSlipSum * 1.8);
  }

  // 8. Suspended Body Pitch, Roll & Road Bump Heave
  const curbRumble =
    trackRes.onCurb && Math.abs(vx) > 2
      ? Math.sin(distDriven * 5.2) * 0.016
      : trackRes.offRoad && Math.abs(vx) > 2
      ? Math.sin(distDriven * 2.8) * 0.024 + Math.cos(distDriven * 6.1) * 0.012
      : 0;
  const suspMult = fullSpec.tuning.suspStiffnessMult || 1.0;
  const targetPitch = Math.max(
    -0.08,
    Math.min(0.08, longG * chassis.pitchStiffness * suspMult * (isBike ? 1.15 : 1.0) + sim.shiftShock * 0.024 + curbRumble * 0.35)
  );
  // Motorcycles lean INWARD into turns (-rotation.z on +latG right turn); 4-wheelers roll OUTWARD (+rollRad)
  const bikeMaxLeanRad =
    fullSpec.id === 'CD70-SINGLE' || fullSpec.id === 'HARLEY-VTWIN' ? 0.48 : 0.72;
  const targetRoll = isBike
    ? Math.max(-bikeMaxLeanRad, Math.min(bikeMaxLeanRad, -Math.atan(latG * 0.85)))
    : Math.max(
        -0.065,
        Math.min(0.065, latG * chassis.rollStiffness * suspMult * 0.65)
      );
  const targetHeave = curbRumble + Math.abs(sim.shiftShock) * 0.01;

  const suspFollow = Math.min(1, 12 * clampedDt);
  pitchRad += (targetPitch - pitchRad) * suspFollow;
  rollRad += (targetRoll - rollRad) * suspFollow;
  heaveM += (targetHeave - heaveM) * Math.min(1, 20 * clampedDt);

  // Per-corner visual suspension compression (positive = compressed up into fender)
  const baseCornerW = weightN * 0.25;
  for (let i = 0; i < 4; i++) {
    const loadDeltaFrac = (wheelLoadsN[i] - baseCornerW) / baseCornerW;
    wheelCompressionM[i] = Math.max(-0.045, Math.min(0.055, loadDeltaFrac * 0.032 + (i % 2 === 0 ? -curbRumble : curbRumble) * 0.6));
  }

  const worldSpeedMs = Math.hypot(vx, vz);
  const worldSpeedKmh = worldSpeedMs * 3.6;
  const driftAngleDeg =
    worldSpeedMs > 2.5 ? Math.atan2(vz, Math.max(0.5, Math.abs(vx))) * (180 / Math.PI) : 0;

  // Steering wheel visual rotation (±450° = 900° lock-to-lock matching touch/wheel control)
  const smoothWheelRatio = steerAngleRad / Math.max(0.14, effectiveMaxSteer);
  const steeringWheelRad = Math.max(-1, Math.min(1, smoothWheelRatio)) * (Math.PI * 2.5);

  // Feed gradual wheelspin & hook-up recovery back smoothly for speedo gauge, PremioAudioEngine & tire smoke
  const gearMaxWheelRpm3d =
    activeRatio > 0
      ? specs.fuelCutRpm / Math.max(0.25, Math.abs(activeRatio) * specs.finalDrive * transferRangeMult)
      : 0;
  const gearRedlineKmh3d = (gearMaxWheelRpm3d * 60 * specs.tireCircumferenceM) / 1000;
  const prevOverspeed3d = Math.max(0, prev3d.drivenWheelOverspeedKmh ?? 0);
  let nextOverspeed3d = prevOverspeed3d;

  if (
    sim.actualGear > 0 &&
    !tcsActive &&
    (isLineLock || isFwdHandbrake3d || (lastDrivenReqTotalN > lastDrivenCapTotalN && (!sim.parkingBrake || isFwdHandbrake3d) && sim.brake < 0.72))
  ) {
    const burnoutResist3d =
      isLineLock || isFwdHandbrake3d
        ? 420 + prevOverspeed3d * 62
        : lastDrivenCapTotalN * 0.88;
    const wheelNet3dN = Math.max(requestedDriveForceN, lastDrivenReqTotalN) - burnoutResist3d;
    const inGearScale3d =
      (sim.launchShockNm ?? 0) > 12 || isLineLock || isFwdHandbrake3d
        ? 1.0
        : 0.42 + Math.min(0.48, (sim.launchShockNm ?? 0) / 25);
    const wheelInertia3d = isLineLock || isFwdHandbrake3d ? massKg * 0.19 : massKg * 0.29;
    const deltaSpin3d =
      wheelNet3dN >= 0
        ? (wheelNet3dN / wheelInertia3d) * 3.6 * inGearScale3d * clampedDt
        : (wheelNet3dN / wheelInertia3d) * 3.6 * clampedDt;
    const maxOverspeedCeiling = Math.max(
      0,
      gearRedlineKmh3d * (0.45 + 0.55 * sim.throttle) - worldSpeedKmh
    );
    nextOverspeed3d = Math.max(0, Math.min(maxOverspeedCeiling, prevOverspeed3d + deltaSpin3d));
  } else {
    // Gradually lower wheelspin overspeed back down into true road speed
    const offThrottleOrBrake3d = sim.throttle < 0.08 || sim.brake > 0.15;
    const hookRate3d = tcsActive
      ? 10.0
      : offThrottleOrBrake3d
      ? 5.6
      : 2.9 + Math.max(0, 1 - sim.throttle) * 2.4;
    nextOverspeed3d = prevOverspeed3d * Math.max(0, 1 - Math.min(1, hookRate3d * clampedDt));
    if (nextOverspeed3d < 0.35) nextOverspeed3d = 0;
  }

  const longitudinalSlip3d =
    nextOverspeed3d > 1.2
      ? Math.max(0, Math.min(1, nextOverspeed3d / Math.max(22, (worldSpeedKmh + nextOverspeed3d) * 0.85)))
      : 0;
  const combinedSlip = Math.max(
    longitudinalSlip3d,
    Math.min(1, tireSqueal * 0.72),
    isLineLock ? 0.9 : 0
  );
  const drivenWheelSpeedOverride =
    nextOverspeed3d > 0.2
      ? worldSpeedKmh + nextOverspeed3d
      : worldSpeedKmh * (1 - brakeLockRatio * 0.55);

  const surfaceSmokeMult =
    settings.roadSurface === 'DRY' ? 1.0 : settings.roadSurface === 'WET' ? 0.55 : 0.35;
  const tireSmokeAmount =
    (combinedSlip > 0.08 ? Math.min(1, (combinedSlip - 0.06) * 1.75) : 0) * surfaceSmokeMult;

  // Drag Strip straight-line timing (0-100 km/h, 1/4 mile, 1/2 mile)
  let dragStatus = prev3d.dragStatus ?? 'READY';
  let dragRunTimeSec = prev3d.dragRunTimeSec ?? 0;
  let dragRunDistM = prev3d.dragRunDistM ?? 0;
  let dragZeroToHundredSec = prev3d.dragZeroToHundredSec ?? null;
  let dragQuarterMileSec = prev3d.dragQuarterMileSec ?? null;
  let dragQuarterTrapKmh = prev3d.dragQuarterTrapKmh ?? null;
  let dragHalfMileSec = prev3d.dragHalfMileSec ?? null;
  let dragHalfTrapKmh = prev3d.dragHalfTrapKmh ?? null;

  if (mapId === 'DRAG_STRIP') {
    const startSample = trackMeta.samples[trackMeta.startIdx];
    // Distance North (-Z) from staging line along the straightaway
    const alongFromStartM = startSample.z - z;
    if (dragStatus === 'READY') {
      if (vx > 0.6 && alongFromStartM > -6 && alongFromStartM < 25) {
        dragStatus = 'RUNNING';
        dragRunTimeSec = clampedDt;
        dragRunDistM = Math.max(0, alongFromStartM);
        dragZeroToHundredSec = null;
        dragQuarterMileSec = null;
        dragQuarterTrapKmh = null;
        dragHalfMileSec = null;
        dragHalfTrapKmh = null;
      }
    } else if (dragStatus === 'RUNNING') {
      dragRunTimeSec += clampedDt;
      dragRunDistM = Math.max(dragRunDistM, alongFromStartM);
      if (dragZeroToHundredSec === null && worldSpeedKmh >= 100) {
        dragZeroToHundredSec = dragRunTimeSec;
      }
      if (dragQuarterMileSec === null && alongFromStartM >= 402.336) {
        dragQuarterMileSec = dragRunTimeSec;
        dragQuarterTrapKmh = worldSpeedKmh;
      }
      if (dragHalfMileSec === null && alongFromStartM >= 804.672) {
        dragHalfMileSec = dragRunTimeSec;
        dragHalfTrapKmh = worldSpeedKmh;
        dragStatus = 'FINISHED';
      } else if (worldSpeedKmh < 1.2 && alongFromStartM < 25 && dragRunTimeSec > 1.0) {
        dragStatus = 'READY';
        dragRunTimeSec = 0;
      }
    } else if (dragStatus === 'FINISHED') {
      // Auto re-arm when car comes back to the start staging area
      if (worldSpeedKmh < 2 && Math.abs(alongFromStartM) < 12 && Math.abs(x) < 10) {
        dragStatus = 'READY';
        dragRunTimeSec = 0;
        dragRunDistM = 0;
      }
    }
  }

  // Road grade & visual chassis pitch (aligned to car heading along track tangent)
  const finalHeadingDot = -Math.sin(yaw) * trackRes.tx + -Math.cos(yaw) * trackRes.tz;
  const alignedSlopeSin = Math.max(-0.32, Math.min(0.32, trackRes.slopeSin * finalHeadingDot));
  const targetRoadPitchRad = Math.asin(alignedSlopeSin);
  const prevRoadPitchRad = prev3d.roadPitchRad ?? targetRoadPitchRad;
  const roadPitchRad =
    prevRoadPitchRad + (targetRoadPitchRad - prevRoadPitchRad) * Math.min(1, 10 * clampedDt);
  const roadSlopePercent = Math.round(alignedSlopeSin * 100);

  const nextDrive3D: Drive3DState = {
    x,
    y,
    z,
    yaw,
    yawRate,
    vx,
    vz,
    worldSpeedKmh,
    longitudinalG: longG,
    lateralG: latG,
    frontLoadFrac,
    leftLoadFrac,
    wheelLoadsN,
    wheelSlipAngles,
    wheelCompressionM,
    pitchRad,
    rollRad,
    heaveM,
    roadPitchRad,
    roadSlopePercent,
    steerInput: clampedSteerInput,
    steerAngleRad,
    steeringWheelRad,
    wheelSpinRad,
    driftAngleDeg,
    tireSquealLevel: tireSqueal,
    frontUndersteerRatio: frontUndersteer,
    rearOversteerRatio: rearOversteer,
    nearestTrackIdx: nearestIdx,
    onSurface: trackRes.onAsphalt ? 'ASPHALT' : trackRes.onCurb ? 'CURB' : 'OFFROAD',
    distanceDrivenM: distDriven,
    lapCount,
    currentLapTimeSec: curLapSec,
    lastLapTimeSec: lastLapSec,
    bestLapTimeSec: bestLapSec,
    wallImpactShock,
    trafficImpactShock,
    drivenWheelOverspeedKmh: nextOverspeed3d,
    mapId,
    inFuelStationZone: trackRes.inFuelStationZone,
    fuelingActive: false,
    distToFuelStationM: trackRes.distToFuelStationM,
    dragStatus,
    dragRunTimeSec,
    dragRunDistM,
    dragZeroToHundredSec,
    dragQuarterMileSec,
    dragQuarterTrapKmh,
    dragHalfMileSec,
    dragHalfTrapKmh,
    brakeTempC,
    brakeFadeFactor,
    roadChunkIdx: isInfiniteMap(mapId) ? Math.floor(nearestIdx / INFINITE_CHUNK_SAMPLES) : 0,
    roadSeed: isInfiniteMap(mapId) ? getInfiniteRoadSeed(mapId) : 0,
  };

  return {
    drive3d: nextDrive3D,
    speedKmhOverride: worldSpeedKmh,
    drivenWheelSpeedOverride: drivenWheelSpeedOverride,
    wheelSlipOverride: combinedSlip,
    absActive,
    tcsActive,
    espActive,
    brakeLockRatio,
    tireSmokeAmount,
    wallCrashShock: wallImpactShock,
    trafficCrashShock: trafficImpactShock,
  };
}
