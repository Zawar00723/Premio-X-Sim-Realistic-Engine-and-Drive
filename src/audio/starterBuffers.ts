import { EngineSpec } from '../engine/engineCatalog';
import { EngineVariant } from '../types/simulator';

export type StarterMotorClass =
  | 'TOYOTA_DENSO_1ZZ'
  | 'TOYOTA_SMALL_NZ'
  | 'HONDA_VTEC_I4'
  | 'SUBARU_BOXER'
  | 'VW_TDI_DIESEL'
  | 'FORD_POWERSTROKE'
  | 'TOYOTA_2JZ'
  | 'BMW_M_S54'
  | 'NISSAN_VR38'
  | 'FORD_COYOTE_V8'
  | 'AMG_M156_V8'
  | 'MAZDA_ROTARY_13B'
  | 'LEXUS_LFA_V10'
  | 'FERRARI_F140_V12'
  | 'SEMI_TRUCK_24V'
  | 'MOTO_CD70'
  | 'HARLEY_VTWIN'
  | 'SUPERBIKE_I4'
  | 'DUCATI_V4';

export interface StarterSolenoidParams {
  contactorHz: number;
  contactorQ: number;
  contactorGain: number;
  thudLowHz: number;
  thudHighHz: number;
  thudDecaySec: number;
  thudGain: number;
  ringClackHz: number;
  ringClackGain: number;
  releaseBpStartHz: number;
  releaseBpEndHz: number;
  releaseDurSec: number;
  releaseGain: number;
}

interface StarterSynthParams {
  /** Number of cylinder compression strokes inside one seamless loop cycle */
  pulsesPerCycle: number;
  /** Warm 12.6V compression strokes per second */
  nominalPulseHz: number;
  /** Instantaneous pitch/RPM slowdown approaching TDC (0.14 = smooth V12, 0.44 = heavy diesel) */
  compressionDrag: number;
  /** Exponent of TDC resistance curve (higher = sharper bite, lower = smoother rotary) */
  dragSharpness: number;
  /** Subtle bank-to-bank unevenness (higher on boxer & V-engines) */
  bankAsymmetry: number;
  /** Base brushed-DC armature/slot fundamental frequency in Hz (true electric motor pitch) */
  motorFundHz: number;
  /** Harmonic profile weights [h1, h2, h3, h4, h5, h6] for brand-specific motor timbre */
  harmonics: [number, number, number, number, number, number];
  /** Planetary/helical gear-mesh ratio relative to motorFundHz (produces metallic gear whir) */
  gearHarmRatio: number;
  /** Mix of gear-mesh whine (0..1) */
  gearMix: number;
  /** Waveshaper saturation drive for DC commutator rasp (higher = grittier, lower = smoother) */
  motorDrive: number;
  /** Commutator brush-noise AM/FM roughness depth (breaks sterile synth/arcade feel!) */
  brushRoughness: number;
  /** Brush bandpass range in Hz */
  brushLowHz: number;
  brushHighHz: number;
  /** Subtle continuous brush grit floor mixed underneath motor (never train-chuffed!) */
  brushFloorGain: number;
  /** Gentle low crankcase compression weight thump (strictly low-passed, zero steam-train chuff) */
  thumpFreqHz: number;
  thumpGain: number;
  /** Final soft-knee EQ tilt (lowpass cutoff baked into loop so each car sits naturally) */
  toneLpHz: number;
  /** Slight rotary rounding */
  rotarySmooth: boolean;
  /** Nominal mix gain passed into PremioAudioEngine */
  outputGain: number;
  solenoid: StarterSolenoidParams;
}

const STARTER_PROFILES: Record<StarterMotorClass, StarterSynthParams> = {
  // 1. Toyota Premio / Allion / Corolla 1.8–2.0L Denso 1.4kW planetary gear-reduction starter
  // Classic reedy Japanese Denso "drr-drr-drr-drr" whir under steady 4-cyl load
  TOYOTA_DENSO_1ZZ: {
    pulsesPerCycle: 12,
    nominalPulseHz: 7.7,
    compressionDrag: 0.30,
    dragSharpness: 2.3,
    bankAsymmetry: 0.04,
    motorFundHz: 185,
    harmonics: [0.42, 0.34, 0.28, 0.16, 0.12, 0.06],
    gearHarmRatio: 3.12,
    gearMix: 0.34,
    motorDrive: 2.15,
    brushRoughness: 0.38,
    brushLowHz: 520,
    brushHighHz: 2450,
    brushFloorGain: 0.17,
    thumpFreqHz: 68,
    thumpGain: 0.17,
    toneLpHz: 2450,
    rotarySmooth: false,
    outputGain: 0.34,
    solenoid: {
      contactorHz: 1820,
      contactorQ: 1.6,
      contactorGain: 0.28,
      thudLowHz: 68,
      thudHighHz: 142,
      thudDecaySec: 0.044,
      thudGain: 0.26,
      ringClackHz: 1320,
      ringClackGain: 0.16,
      releaseBpStartHz: 1180,
      releaseBpEndHz: 420,
      releaseDurSec: 0.095,
      releaseGain: 0.16,
    },
  },

  // 2. Toyota 1NZ / 2NZ 1.3–1.5L compact Denso 1.0kW starter (higher, lighter, zippier)
  TOYOTA_SMALL_NZ: {
    pulsesPerCycle: 12,
    nominalPulseHz: 9.0,
    compressionDrag: 0.25,
    dragSharpness: 2.1,
    bankAsymmetry: 0.035,
    motorFundHz: 232,
    harmonics: [0.38, 0.34, 0.30, 0.18, 0.12, 0.07],
    gearHarmRatio: 3.35,
    gearMix: 0.38,
    motorDrive: 2.05,
    brushRoughness: 0.34,
    brushLowHz: 680,
    brushHighHz: 2850,
    brushFloorGain: 0.16,
    thumpFreqHz: 84,
    thumpGain: 0.13,
    toneLpHz: 2850,
    rotarySmooth: false,
    outputGain: 0.31,
    solenoid: {
      contactorHz: 2150,
      contactorQ: 1.7,
      contactorGain: 0.26,
      thudLowHz: 82,
      thudHighHz: 168,
      thudDecaySec: 0.036,
      thudGain: 0.22,
      ringClackHz: 1580,
      ringClackGain: 0.15,
      releaseBpStartHz: 1420,
      releaseBpEndHz: 510,
      releaseDurSec: 0.085,
      releaseGain: 0.15,
    },
  },

  // 3. Honda Civic Type R B16B / S2000 F20C Mitsuba starter (iconic brisk, bright, raspy zip)
  HONDA_VTEC_I4: {
    pulsesPerCycle: 12,
    nominalPulseHz: 8.8,
    compressionDrag: 0.26,
    dragSharpness: 2.5,
    bankAsymmetry: 0.03,
    motorFundHz: 248,
    harmonics: [0.32, 0.34, 0.36, 0.24, 0.16, 0.10],
    gearHarmRatio: 2.86,
    gearMix: 0.42,
    motorDrive: 2.45,
    brushRoughness: 0.40,
    brushLowHz: 780,
    brushHighHz: 3250,
    brushFloorGain: 0.18,
    thumpFreqHz: 88,
    thumpGain: 0.12,
    toneLpHz: 3150,
    rotarySmooth: false,
    outputGain: 0.33,
    solenoid: {
      contactorHz: 2340,
      contactorQ: 1.85,
      contactorGain: 0.27,
      thudLowHz: 90,
      thudHighHz: 178,
      thudDecaySec: 0.034,
      thudGain: 0.23,
      ringClackHz: 1900,
      ringClackGain: 0.18,
      releaseBpStartHz: 1620,
      releaseBpEndHz: 560,
      releaseDurSec: 0.088,
      releaseGain: 0.17,
    },
  },

  // 4. Subaru WRX STI EJ257 Boxer Flat-4 (unmistakable hollow, slightly uneven "whur-whur-whur")
  SUBARU_BOXER: {
    pulsesPerCycle: 12,
    nominalPulseHz: 7.0,
    compressionDrag: 0.32,
    dragSharpness: 2.25,
    bankAsymmetry: 0.14,
    motorFundHz: 162,
    harmonics: [0.48, 0.34, 0.22, 0.12, 0.08, 0.04],
    gearHarmRatio: 2.95,
    gearMix: 0.28,
    motorDrive: 2.1,
    brushRoughness: 0.36,
    brushLowHz: 460,
    brushHighHz: 2150,
    brushFloorGain: 0.16,
    thumpFreqHz: 60,
    thumpGain: 0.21,
    toneLpHz: 2150,
    rotarySmooth: false,
    outputGain: 0.37,
    solenoid: {
      contactorHz: 1580,
      contactorQ: 1.45,
      contactorGain: 0.28,
      thudLowHz: 60,
      thudHighHz: 124,
      thudDecaySec: 0.05,
      thudGain: 0.30,
      ringClackHz: 1160,
      ringClackGain: 0.16,
      releaseBpStartHz: 1020,
      releaseBpEndHz: 350,
      releaseDurSec: 0.095,
      releaseGain: 0.16,
    },
  },

  // 5. VW 2.0 TDI 17:1 Diesel Bosch Starter (heavy straining pitch-sagging torque groan)
  VW_TDI_DIESEL: {
    pulsesPerCycle: 10,
    nominalPulseHz: 6.3,
    compressionDrag: 0.42,
    dragSharpness: 2.8,
    bankAsymmetry: 0.06,
    motorFundHz: 152,
    harmonics: [0.46, 0.38, 0.28, 0.18, 0.12, 0.06],
    gearHarmRatio: 2.68,
    gearMix: 0.30,
    motorDrive: 2.75,
    brushRoughness: 0.46,
    brushLowHz: 380,
    brushHighHz: 1950,
    brushFloorGain: 0.19,
    thumpFreqHz: 54,
    thumpGain: 0.24,
    toneLpHz: 1950,
    rotarySmooth: false,
    outputGain: 0.40,
    solenoid: {
      contactorHz: 1450,
      contactorQ: 1.3,
      contactorGain: 0.34,
      thudLowHz: 52,
      thudHighHz: 110,
      thudDecaySec: 0.06,
      thudGain: 0.36,
      ringClackHz: 1020,
      ringClackGain: 0.21,
      releaseBpStartHz: 940,
      releaseBpEndHz: 310,
      releaseDurSec: 0.11,
      releaseGain: 0.18,
    },
  },

  // 6. Ford Powerstroke 6.7L V8 Heavy Diesel (twin-battery 3.6kW deep straining electric roar)
  FORD_POWERSTROKE: {
    pulsesPerCycle: 12,
    nominalPulseHz: 6.4,
    compressionDrag: 0.41,
    dragSharpness: 2.9,
    bankAsymmetry: 0.09,
    motorFundHz: 126,
    harmonics: [0.50, 0.40, 0.30, 0.22, 0.14, 0.08],
    gearHarmRatio: 2.52,
    gearMix: 0.32,
    motorDrive: 2.95,
    brushRoughness: 0.48,
    brushLowHz: 310,
    brushHighHz: 1680,
    brushFloorGain: 0.20,
    thumpFreqHz: 46,
    thumpGain: 0.26,
    toneLpHz: 1750,
    rotarySmooth: false,
    outputGain: 0.42,
    solenoid: {
      contactorHz: 1180,
      contactorQ: 1.2,
      contactorGain: 0.40,
      thudLowHz: 42,
      thudHighHz: 92,
      thudDecaySec: 0.078,
      thudGain: 0.44,
      ringClackHz: 780,
      ringClackGain: 0.26,
      releaseBpStartHz: 760,
      releaseBpEndHz: 240,
      releaseDurSec: 0.135,
      releaseGain: 0.22,
    },
  },

  // 7. Toyota Supra 2JZ-GTE 3.0L iron-block inline-6 (smooth brisk Denso straight-6 whir)
  TOYOTA_2JZ: {
    pulsesPerCycle: 18,
    nominalPulseHz: 10.8,
    compressionDrag: 0.22,
    dragSharpness: 2.0,
    bankAsymmetry: 0.025,
    motorFundHz: 196,
    harmonics: [0.44, 0.34, 0.26, 0.14, 0.10, 0.05],
    gearHarmRatio: 3.18,
    gearMix: 0.36,
    motorDrive: 2.05,
    brushRoughness: 0.34,
    brushLowHz: 540,
    brushHighHz: 2400,
    brushFloorGain: 0.15,
    thumpFreqHz: 66,
    thumpGain: 0.14,
    toneLpHz: 2450,
    rotarySmooth: false,
    outputGain: 0.35,
    solenoid: {
      contactorHz: 1720,
      contactorQ: 1.5,
      contactorGain: 0.28,
      thudLowHz: 64,
      thudHighHz: 132,
      thudDecaySec: 0.046,
      thudGain: 0.27,
      ringClackHz: 1260,
      ringClackGain: 0.15,
      releaseBpStartHz: 1220,
      releaseBpEndHz: 390,
      releaseDurSec: 0.095,
      releaseGain: 0.16,
    },
  },

  // 8. BMW E46 M3 S54 3.2L inline-6 (crisp German Bosch gear-reduction hum)
  BMW_M_S54: {
    pulsesPerCycle: 18,
    nominalPulseHz: 11.8,
    compressionDrag: 0.21,
    dragSharpness: 2.15,
    bankAsymmetry: 0.025,
    motorFundHz: 224,
    harmonics: [0.38, 0.36, 0.30, 0.18, 0.12, 0.06],
    gearHarmRatio: 3.04,
    gearMix: 0.40,
    motorDrive: 2.25,
    brushRoughness: 0.36,
    brushLowHz: 620,
    brushHighHz: 2780,
    brushFloorGain: 0.16,
    thumpFreqHz: 74,
    thumpGain: 0.12,
    toneLpHz: 2750,
    rotarySmooth: false,
    outputGain: 0.34,
    solenoid: {
      contactorHz: 1960,
      contactorQ: 1.6,
      contactorGain: 0.27,
      thudLowHz: 74,
      thudHighHz: 148,
      thudDecaySec: 0.038,
      thudGain: 0.25,
      ringClackHz: 1640,
      ringClackGain: 0.17,
      releaseBpStartHz: 1360,
      releaseBpEndHz: 470,
      releaseDurSec: 0.09,
      releaseGain: 0.16,
    },
  },

  // 9. Nissan GT-R R35 VR38DETT 3.8L twin-turbo V6 (fast punchy Hitachi starter)
  NISSAN_VR38: {
    pulsesPerCycle: 18,
    nominalPulseHz: 11.2,
    compressionDrag: 0.23,
    dragSharpness: 2.25,
    bankAsymmetry: 0.055,
    motorFundHz: 218,
    harmonics: [0.40, 0.34, 0.30, 0.20, 0.14, 0.08],
    gearHarmRatio: 3.24,
    gearMix: 0.39,
    motorDrive: 2.35,
    brushRoughness: 0.38,
    brushLowHz: 650,
    brushHighHz: 2850,
    brushFloorGain: 0.17,
    thumpFreqHz: 70,
    thumpGain: 0.14,
    toneLpHz: 2800,
    rotarySmooth: false,
    outputGain: 0.36,
    solenoid: {
      contactorHz: 2020,
      contactorQ: 1.55,
      contactorGain: 0.29,
      thudLowHz: 70,
      thudHighHz: 144,
      thudDecaySec: 0.04,
      thudGain: 0.27,
      ringClackHz: 1520,
      ringClackGain: 0.17,
      releaseBpStartHz: 1440,
      releaseBpEndHz: 480,
      releaseDurSec: 0.092,
      releaseGain: 0.17,
    },
  },

  // 10. Ford Mustang GT Coyote 5.0L V8 (muscular American PMGR V8 whir-growl)
  FORD_COYOTE_V8: {
    pulsesPerCycle: 16,
    nominalPulseHz: 12.6,
    compressionDrag: 0.25,
    dragSharpness: 2.35,
    bankAsymmetry: 0.075,
    motorFundHz: 172,
    harmonics: [0.46, 0.36, 0.28, 0.18, 0.12, 0.06],
    gearHarmRatio: 2.88,
    gearMix: 0.32,
    motorDrive: 2.45,
    brushRoughness: 0.40,
    brushLowHz: 470,
    brushHighHz: 2250,
    brushFloorGain: 0.17,
    thumpFreqHz: 58,
    thumpGain: 0.18,
    toneLpHz: 2300,
    rotarySmooth: false,
    outputGain: 0.38,
    solenoid: {
      contactorHz: 1540,
      contactorQ: 1.4,
      contactorGain: 0.33,
      thudLowHz: 56,
      thudHighHz: 118,
      thudDecaySec: 0.054,
      thudGain: 0.33,
      ringClackHz: 1120,
      ringClackGain: 0.19,
      releaseBpStartHz: 1080,
      releaseBpEndHz: 340,
      releaseDurSec: 0.105,
      releaseGain: 0.18,
    },
  },

  // 11. Mercedes-AMG C63 M156 6.2L V8 (weighty big-bore Bosch V8 starter)
  AMG_M156_V8: {
    pulsesPerCycle: 16,
    nominalPulseHz: 11.4,
    compressionDrag: 0.29,
    dragSharpness: 2.55,
    bankAsymmetry: 0.07,
    motorFundHz: 158,
    harmonics: [0.48, 0.38, 0.28, 0.18, 0.10, 0.05],
    gearHarmRatio: 2.74,
    gearMix: 0.31,
    motorDrive: 2.55,
    brushRoughness: 0.42,
    brushLowHz: 420,
    brushHighHz: 2100,
    brushFloorGain: 0.17,
    thumpFreqHz: 52,
    thumpGain: 0.20,
    toneLpHz: 2150,
    rotarySmooth: false,
    outputGain: 0.39,
    solenoid: {
      contactorHz: 1480,
      contactorQ: 1.35,
      contactorGain: 0.35,
      thudLowHz: 50,
      thudHighHz: 108,
      thudDecaySec: 0.06,
      thudGain: 0.36,
      ringClackHz: 1060,
      ringClackGain: 0.20,
      releaseBpStartHz: 1020,
      releaseBpEndHz: 320,
      releaseDurSec: 0.11,
      releaseGain: 0.19,
    },
  },

  // 12. Mazda RX-7 FD3S 13B Twin-Rotor (classic smooth round "wuh-wuh-wuh-wuh" electric hum)
  MAZDA_ROTARY_13B: {
    pulsesPerCycle: 9,
    nominalPulseHz: 6.4,
    compressionDrag: 0.29,
    dragSharpness: 1.65,
    bankAsymmetry: 0.07,
    motorFundHz: 192,
    harmonics: [0.52, 0.30, 0.20, 0.10, 0.06, 0.03],
    gearHarmRatio: 2.62,
    gearMix: 0.26,
    motorDrive: 1.68,
    brushRoughness: 0.26,
    brushLowHz: 520,
    brushHighHz: 2150,
    brushFloorGain: 0.12,
    thumpFreqHz: 74,
    thumpGain: 0.15,
    toneLpHz: 2250,
    rotarySmooth: true,
    outputGain: 0.35,
    solenoid: {
      contactorHz: 1840,
      contactorQ: 1.55,
      contactorGain: 0.24,
      thudLowHz: 78,
      thudHighHz: 152,
      thudDecaySec: 0.04,
      thudGain: 0.22,
      ringClackHz: 1340,
      ringClackGain: 0.10,
      releaseBpStartHz: 1200,
      releaseBpEndHz: 430,
      releaseDurSec: 0.088,
      releaseGain: 0.14,
    },
  },

  // 13. Lexus LFA 1LR-GUE 4.8L V10 (ultra-fast low-inertia motorsport Denso whir)
  LEXUS_LFA_V10: {
    pulsesPerCycle: 20,
    nominalPulseHz: 15.5,
    compressionDrag: 0.16,
    dragSharpness: 2.0,
    bankAsymmetry: 0.035,
    motorFundHz: 298,
    harmonics: [0.34, 0.34, 0.32, 0.22, 0.16, 0.10],
    gearHarmRatio: 3.16,
    gearMix: 0.46,
    motorDrive: 2.15,
    brushRoughness: 0.32,
    brushLowHz: 860,
    brushHighHz: 3500,
    brushFloorGain: 0.16,
    thumpFreqHz: 88,
    thumpGain: 0.10,
    toneLpHz: 3450,
    rotarySmooth: false,
    outputGain: 0.35,
    solenoid: {
      contactorHz: 2480,
      contactorQ: 1.9,
      contactorGain: 0.27,
      thudLowHz: 94,
      thudHighHz: 194,
      thudDecaySec: 0.03,
      thudGain: 0.23,
      ringClackHz: 2120,
      ringClackGain: 0.20,
      releaseBpStartHz: 1840,
      releaseBpEndHz: 660,
      releaseDurSec: 0.075,
      releaseGain: 0.18,
    },
  },

  // 14. Ferrari 812 Superfast F140 GA 6.5L V12 (silky rapid Italian V12 electric whir)
  FERRARI_F140_V12: {
    pulsesPerCycle: 24,
    nominalPulseHz: 18.2,
    compressionDrag: 0.13,
    dragSharpness: 1.75,
    bankAsymmetry: 0.025,
    motorFundHz: 332,
    harmonics: [0.32, 0.34, 0.32, 0.24, 0.16, 0.10],
    gearHarmRatio: 3.08,
    gearMix: 0.48,
    motorDrive: 2.05,
    brushRoughness: 0.30,
    brushLowHz: 940,
    brushHighHz: 3800,
    brushFloorGain: 0.16,
    thumpFreqHz: 98,
    thumpGain: 0.08,
    toneLpHz: 3750,
    rotarySmooth: false,
    outputGain: 0.36,
    solenoid: {
      contactorHz: 2640,
      contactorQ: 2.0,
      contactorGain: 0.26,
      thudLowHz: 100,
      thudHighHz: 212,
      thudDecaySec: 0.028,
      thudGain: 0.21,
      ringClackHz: 2280,
      ringClackGain: 0.21,
      releaseBpStartHz: 2020,
      releaseBpEndHz: 720,
      releaseDurSec: 0.072,
      releaseGain: 0.19,
    },
  },

  // 15. Heavy Commercial Semi-Truck 24V High-Torque Starter (Actros / Volvo FH16 / Scania V8 / Cummins / MAN)
  SEMI_TRUCK_24V: {
    pulsesPerCycle: 12,
    nominalPulseHz: 5.2,
    compressionDrag: 0.44,
    dragSharpness: 3.1,
    bankAsymmetry: 0.08,
    motorFundHz: 112,
    harmonics: [0.52, 0.42, 0.30, 0.22, 0.14, 0.08],
    gearHarmRatio: 2.42,
    gearMix: 0.34,
    motorDrive: 3.10,
    brushRoughness: 0.50,
    brushLowHz: 260,
    brushHighHz: 1550,
    brushFloorGain: 0.21,
    thumpFreqHz: 42,
    thumpGain: 0.28,
    toneLpHz: 1620,
    rotarySmooth: false,
    outputGain: 0.44,
    solenoid: {
      contactorHz: 1020,
      contactorQ: 1.1,
      contactorGain: 0.42,
      thudLowHz: 38,
      thudHighHz: 84,
      thudDecaySec: 0.088,
      thudGain: 0.46,
      ringClackHz: 680,
      ringClackGain: 0.28,
      releaseBpStartHz: 680,
      releaseBpEndHz: 210,
      releaseDurSec: 0.15,
      releaseGain: 0.22,
    },
  },

  // 16. Honda CD 70 (tiny quick 12V starter zip / kick-assist buzz)
  MOTO_CD70: {
    pulsesPerCycle: 6,
    nominalPulseHz: 7.4,
    compressionDrag: 0.32,
    dragSharpness: 2.1,
    bankAsymmetry: 0.04,
    motorFundHz: 315,
    harmonics: [0.36, 0.34, 0.30, 0.18, 0.12, 0.06],
    gearHarmRatio: 3.45,
    gearMix: 0.36,
    motorDrive: 1.95,
    brushRoughness: 0.30,
    brushLowHz: 860,
    brushHighHz: 3200,
    brushFloorGain: 0.14,
    thumpFreqHz: 112,
    thumpGain: 0.12,
    toneLpHz: 3200,
    rotarySmooth: false,
    outputGain: 0.28,
    solenoid: {
      contactorHz: 2450,
      contactorQ: 1.8,
      contactorGain: 0.22,
      thudLowHz: 105,
      thudHighHz: 210,
      thudDecaySec: 0.025,
      thudGain: 0.18,
      ringClackHz: 1950,
      ringClackGain: 0.14,
      releaseBpStartHz: 1700,
      releaseBpEndHz: 640,
      releaseDurSec: 0.065,
      releaseGain: 0.13,
    },
  },

  // 17. Harley-Davidson 45° V-Twin (slow, chunky, uneven heavy-lug cruiser starter!)
  HARLEY_VTWIN: {
    pulsesPerCycle: 8,
    nominalPulseHz: 5.5,
    compressionDrag: 0.42,
    dragSharpness: 2.9,
    bankAsymmetry: 0.24, // signature 45-deg uneven V-twin cranking cadence!
    motorFundHz: 168,
    harmonics: [0.48, 0.38, 0.28, 0.18, 0.10, 0.05],
    gearHarmRatio: 2.75,
    gearMix: 0.32,
    motorDrive: 2.65,
    brushRoughness: 0.44,
    brushLowHz: 440,
    brushHighHz: 2150,
    brushFloorGain: 0.18,
    thumpFreqHz: 64,
    thumpGain: 0.22,
    toneLpHz: 2200,
    rotarySmooth: false,
    outputGain: 0.38,
    solenoid: {
      contactorHz: 1480,
      contactorQ: 1.35,
      contactorGain: 0.34,
      thudLowHz: 58,
      thudHighHz: 122,
      thudDecaySec: 0.056,
      thudGain: 0.34,
      ringClackHz: 1120,
      ringClackGain: 0.20,
      releaseBpStartHz: 1020,
      releaseBpEndHz: 340,
      releaseDurSec: 0.095,
      releaseGain: 0.17,
    },
  },

  // 18. Japanese Inline-4 Superbike (Hayabusa / Yamaha R1 / Ninja ZX-10R)
  SUPERBIKE_I4: {
    pulsesPerCycle: 12,
    nominalPulseHz: 11.2,
    compressionDrag: 0.18,
    dragSharpness: 2.0,
    bankAsymmetry: 0.03,
    motorFundHz: 348,
    harmonics: [0.34, 0.34, 0.32, 0.22, 0.16, 0.10],
    gearHarmRatio: 3.30,
    gearMix: 0.44,
    motorDrive: 2.15,
    brushRoughness: 0.32,
    brushLowHz: 940,
    brushHighHz: 3650,
    brushFloorGain: 0.16,
    thumpFreqHz: 104,
    thumpGain: 0.09,
    toneLpHz: 3650,
    rotarySmooth: false,
    outputGain: 0.33,
    solenoid: {
      contactorHz: 2560,
      contactorQ: 1.9,
      contactorGain: 0.25,
      thudLowHz: 102,
      thudHighHz: 215,
      thudDecaySec: 0.026,
      thudGain: 0.20,
      ringClackHz: 2140,
      ringClackGain: 0.18,
      releaseBpStartHz: 1880,
      releaseBpEndHz: 680,
      releaseDurSec: 0.068,
      releaseGain: 0.15,
    },
  },

  // 19. Ducati Panigale V4 S (fast high-compression Italian V4 zip)
  DUCATI_V4: {
    pulsesPerCycle: 12,
    nominalPulseHz: 12.2,
    compressionDrag: 0.21,
    dragSharpness: 2.2,
    bankAsymmetry: 0.08,
    motorFundHz: 372,
    harmonics: [0.32, 0.36, 0.32, 0.24, 0.16, 0.10],
    gearHarmRatio: 3.12,
    gearMix: 0.46,
    motorDrive: 2.25,
    brushRoughness: 0.34,
    brushLowHz: 980,
    brushHighHz: 3850,
    brushFloorGain: 0.16,
    thumpFreqHz: 108,
    thumpGain: 0.10,
    toneLpHz: 3850,
    rotarySmooth: false,
    outputGain: 0.34,
    solenoid: {
      contactorHz: 2680,
      contactorQ: 2.0,
      contactorGain: 0.26,
      thudLowHz: 108,
      thudHighHz: 224,
      thudDecaySec: 0.025,
      thudGain: 0.20,
      ringClackHz: 2300,
      ringClackGain: 0.20,
      releaseBpStartHz: 1980,
      releaseBpEndHz: 720,
      releaseDurSec: 0.066,
      releaseGain: 0.16,
    },
  },
};

export function getStarterClassForEngine(
  variant: EngineVariant,
  spec: EngineSpec
): StarterMotorClass {
  switch (variant) {
    case '1ZZ-FE':
    case '1ZZ-FE-4WD':
    case '1AZ-FSE':
      return 'TOYOTA_DENSO_1ZZ';
    case '1NZ-FE':
    case '2NZ-FE':
      return 'TOYOTA_SMALL_NZ';
    case 'B16B-VTEC':
    case 'F20C-VTEC':
      return 'HONDA_VTEC_I4';
    case 'EJ257-BOXER':
      return 'SUBARU_BOXER';
    case '2.0-TDI':
      return 'VW_TDI_DIESEL';
    case 'POWERSTROKE-V8':
      return 'FORD_POWERSTROKE';
    case '2JZ-GTE':
      return 'TOYOTA_2JZ';
    case 'S54-I6':
      return 'BMW_M_S54';
    case 'VR38-V6TT':
      return 'NISSAN_VR38';
    case 'COYOTE-V8':
      return 'FORD_COYOTE_V8';
    case 'M156-V8':
      return 'AMG_M156_V8';
    case '13B-ROTARY':
      return 'MAZDA_ROTARY_13B';
    case '1LR-V10':
      return 'LEXUS_LFA_V10';
    case 'F140-V12':
      return 'FERRARI_F140_V12';
    case 'ACTROS-OM471':
    case 'VOLVO-D16':
    case 'SCANIA-V8':
    case 'CUMMINS-ISX':
    case 'MAN-TGX-D26':
      return 'SEMI_TRUCK_24V';
    case 'CD70-SINGLE':
      return 'MOTO_CD70';
    case 'HARLEY-VTWIN':
      return 'HARLEY_VTWIN';
    case 'HAYABUSA-1340':
    case 'R1-CROSSPLANE':
    case 'NINJA-ZX10R':
      return 'SUPERBIKE_I4';
    case 'DUCATI-V4':
      return 'DUCATI_V4';
    default:
      if (spec.isDiesel) return spec.isV8 ? 'FORD_POWERSTROKE' : 'VW_TDI_DIESEL';
      if (spec.isRotary) return 'MAZDA_ROTARY_13B';
      if (spec.cylinders >= 12) return 'FERRARI_F140_V12';
      if (spec.cylinders >= 10) return 'LEXUS_LFA_V10';
      if (spec.isV8) return 'FORD_COYOTE_V8';
      if (spec.cylinders >= 6) return 'TOYOTA_2JZ';
      return 'TOYOTA_DENSO_1ZZ';
  }
}

export function getStarterSolenoidParams(starterClass: StarterMotorClass): StarterSolenoidParams {
  return STARTER_PROFILES[starterClass].solenoid;
}

export function getStarterNominalGain(starterClass: StarterMotorClass): number {
  return STARTER_PROFILES[starterClass].outputGain;
}

function createSeededNoise(length: number, seed: number): Float32Array {
  const arr = new Float32Array(length);
  let state = seed >>> 0;
  for (let i = 0; i < length; i++) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    arr[i] = (state / 4294967296) * 2 - 1;
  }
  return arr;
}

function seededRand(stateRef: { s: number }): number {
  stateRef.s = (Math.imul(1664525, stateRef.s) + 1013904223) >>> 0;
  return stateRef.s / 4294967296;
}

function filterCircularBandpass(
  raw: Float32Array,
  sampleRate: number,
  lowCutHz: number,
  highCutHz: number
): Float32Array {
  const len = raw.length;
  const out = new Float32Array(len);
  const lpAlpha = Math.exp((-2 * Math.PI * Math.min(sampleRate * 0.44, highCutHz)) / sampleRate);
  const hpAlpha = Math.exp((-2 * Math.PI * Math.max(12, lowCutHz)) / sampleRate);

  let lp = 0;
  let hp = 0;
  let prevLp = 0;

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < len; i++) {
      lp = lpAlpha * lp + (1 - lpAlpha) * raw[i];
      hp = hpAlpha * (hp + lp - prevLp);
      prevLp = lp;
      if (pass === 1) out[i] = hp;
    }
  }
  return out;
}

function filterCircularLowpass(
  raw: Float32Array,
  sampleRate: number,
  cutoffHz: number
): Float32Array {
  const len = raw.length;
  const out = new Float32Array(len);
  const lpAlpha = Math.exp((-2 * Math.PI * Math.min(sampleRate * 0.44, cutoffHz)) / sampleRate);
  let y1 = 0;
  let y2 = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < len; i++) {
      y1 = lpAlpha * y1 + (1 - lpAlpha) * raw[i];
      y2 = lpAlpha * y2 + (1 - lpAlpha) * y1;
      if (pass === 1) out[i] = y2;
    }
  }
  return out;
}

function normStreamRms(arr: Float32Array, targetRms = 0.25): void {
  let rmsSq = 0;
  for (let i = 0; i < arr.length; i++) rmsSq += arr[i] * arr[i];
  const rms = Math.sqrt(rmsSq / arr.length) || 1;
  const scale = targetRms / rms;
  for (let i = 0; i < arr.length; i++) arr[i] *= scale;
}

/**
 * Synthesizes an authentic real-world car starter motor loop:
 * - Continuous, harmonically rich brushed-DC electric motor core whose pitch AND torque
 *   load dip naturally on every cylinder compression stroke ("rruuh-rruuh-rruuh", NOT
 *   steam-train noise puffs and NOT clean pure-sine arcade tones!).
 * - Multiplicative commutator brush grit + slight mechanical phase jitter so it sounds
 *   like a real spinning steel motor under heavy battery load.
 * - Helical planetary reduction gear-mesh rasp tuned per brand (Denso, Mitsuba, Bosch, Hitachi).
 * - Gentle low-frequency crankcase compression weight underneath.
 */
function buildStarterAudioBuffer(
  ctx: AudioContext,
  starterClass: StarterMotorClass,
  seedOffset: number
): AudioBuffer {
  const params = STARTER_PROFILES[starterClass];
  const sr = ctx.sampleRate;
  const durationSec = params.pulsesPerCycle / params.nominalPulseHz;
  const length = Math.max(8192, Math.round(sr * durationSec));

  // Per-stroke micro-variation so no two compressions sound robotically identical
  const rng = { s: (91243 + seedOffset * 2719) >>> 0 };
  const strokeLoadJit = new Float32Array(params.pulsesPerCycle);
  const strokeLagJit = new Float32Array(params.pulsesPerCycle);
  for (let p = 0; p < params.pulsesPerCycle; p++) {
    const bankSign = p % 2 === 0 ? 1 : -1;
    strokeLoadJit[p] = 1 + bankSign * params.bankAsymmetry + (seededRand(rng) - 0.5) * 0.14;
    strokeLagJit[p] = (seededRand(rng) - 0.5) * 0.025;
  }

  // Instantaneous crank angular speed curve (motor slows sharply approaching TDC, rebounds past TDC)
  const speedCurve = new Float32Array(length);
  const loadCurve = new Float32Array(length);
  let speedSum = 0;
  for (let i = 0; i < length; i++) {
    const cyclePos = (i / length) * params.pulsesPerCycle;
    const strokeIdx = Math.floor(cyclePos) % params.pulsesPerCycle;
    const phaseRad = cyclePos * 2 * Math.PI;
    const rawComp = Math.pow(0.5 + 0.5 * Math.cos(phaseRad - 0.35), params.dragSharpness);
    const load = rawComp * strokeLoadJit[strokeIdx];
    loadCurve[i] = load;
    const slowDrift =
      0.022 * Math.sin((i / length) * 2 * Math.PI) +
      0.013 * Math.sin((i / length) * 2 * Math.PI * 3 + 0.8);
    const spd = Math.max(
      0.42,
      (1.0 - params.compressionDrag * load + slowDrift) * (1 + strokeLagJit[strokeIdx] * 1.4)
    );
    speedCurve[i] = spd;
    speedSum += spd;
  }
  const speedNorm = length / speedSum;
  for (let i = 0; i < length; i++) speedCurve[i] *= speedNorm;

  // Deterministic noise textures for DC commutator grit & subtle planetary gear roughness
  const nBrush = createSeededNoise(length, 21491 + seedOffset * 179);
  const nJitter = createSeededNoise(length, 61909 + seedOffset * 257);
  const nGearRough = createSeededNoise(length, 44381 + seedOffset * 349);

  const brushBand = filterCircularBandpass(nBrush, sr, params.brushLowHz, params.brushHighHz);
  const jitterBand = filterCircularLowpass(nJitter, sr, 180);
  const gearRough = filterCircularBandpass(
    nGearRough,
    sr,
    params.motorFundHz * params.gearHarmRatio * 0.65,
    Math.min(sr * 0.43, params.motorFundHz * params.gearHarmRatio * 1.55)
  );
  normStreamRms(brushBand, 0.32);
  normStreamRms(jitterBand, 0.25);
  normStreamRms(gearRough, 0.26);

  // Integer cycle counts so the electric motor & gear mesh loop seamlessly
  const motorCycles = Math.max(32, Math.round(params.motorFundHz * durationSec));
  const gearCycles = Math.max(48, Math.round(params.motorFundHz * params.gearHarmRatio * durationSec));
  const motorStepBase = (motorCycles * 2 * Math.PI) / length;
  const gearStepBase = (gearCycles * 2 * Math.PI) / length;

  // Overlap-margin circular crossfade for mathematically click-free wrap
  const fadeLen = Math.min(Math.floor(sr * 0.025), Math.floor(length * 0.045));
  const rawLen = length + fadeLen;
  const rawL = new Float32Array(rawLen);
  const rawR = new Float32Array(rawLen);

  // Gentle 2-pole crankcase thump resonator (zero DC, quiet, NO steam-train boom)
  const thumpOmega = (2 * Math.PI * params.thumpFreqHz) / sr;
  const thumpDamp = Math.exp(-34 / sr);
  const thumpA1 = 2 * thumpDamp * Math.cos(thumpOmega);
  const thumpA2 = -(thumpDamp * thumpDamp);
  const thumpScale = (1 - thumpDamp) * 26;
  let thumpY1 = 0, thumpY2 = 0, prevLoad = 0;

  let mPhase = 0;
  let gPhase = 0;
  const [h1, h2, h3, h4, h5, h6] = params.harmonics;

  for (let i = 0; i < rawLen; i++) {
    const idx = i % length;
    const spd = speedCurve[idx];
    const load = loadCurve[idx];

    // Tiny mechanical pitch flutter from worn brushes/tooth backlash (kills digital synth feel!)
    const fmFlutter = 1 + jitterBand[idx] * 0.055;
    mPhase += motorStepBase * spd * fmFlutter;
    gPhase += gearStepBase * spd * (1 + jitterBand[idx] * 0.032);

    // 1. Brushed DC Electric Motor Core (rich asymmetric harmonic stack + soft saturation)
    const harmSum =
      Math.sin(mPhase) * h1 +
      Math.sin(mPhase * 2 + 0.45) * h2 +
      Math.sin(mPhase * 3 + 1.15) * h3 +
      Math.sin(mPhase * 4 + 0.30) * h4 +
      Math.sin(mPhase * 5 + 1.85) * h5 +
      Math.sin(mPhase * 6 + 0.75) * h6;

    // Slight half-wave commutator brush rectification gives unmistakable DC starter buzz
    const commBias = 0.16 * Math.abs(Math.sin(mPhase * 0.5)) - 0.08;
    const rawMotor = Math.tanh((harmSum + commBias) * params.motorDrive);

    // Multiplicative brush-arc texture riding *on* the motor waveform (sounds gritty & real)
    const loadAmp = 0.66 + 0.52 * load;
    const brushMod = 1 + brushBand[idx] * params.brushRoughness * (0.7 + 0.7 * load);
    const motorCore = rawMotor * loadAmp * brushMod * 0.58;

    // 2. Planetary / Helical Gear-Mesh Whir (blends metallic tooth harmonics with gritty steel noise)
    const gearWave =
      Math.sin(gPhase) * 0.55 +
      Math.sin(gPhase * 2 + 0.9) * 0.25 +
      gearRough[idx] * 0.85;
    // Slight modulation by motor cycle gives real meshing tooth envelope
    const gearEnv = (0.58 + 0.42 * spd) * (0.72 + 0.28 * Math.sin(mPhase + 0.6));
    const gearSig = gearWave * params.gearMix * gearEnv * 0.42;

    // 3. Steady low-level DC carbon brush floor (continuous — NOT pulsed into train chuffs!)
    const brushFloor = brushBand[idx] * params.brushFloorGain * (0.78 + 0.36 * load) * 0.55;

    // 4. Subtle cylinder compression weight underneath (zero-DC, soft, felt more than heard)
    const shapedLoad = params.rotarySmooth ? Math.pow(load, 1.1) : Math.pow(load, 1.8);
    const dLoad = shapedLoad - prevLoad;
    prevLoad = shapedLoad;
    const thump = thumpA1 * thumpY1 + thumpA2 * thumpY2 + dLoad * thumpScale;
    thumpY2 = thumpY1;
    thumpY1 = thump;
    const thumpSig = thump * params.thumpGain * 0.55;

    // Stereo width from slight phase/timbre balance across the engine bay
    const mono = motorCore + thumpSig;
    rawL[i] = mono + gearSig * 1.06 + brushFloor * 0.92;
    rawR[i] = mono + gearSig * 0.94 + brushFloor * 1.08;
  }

  // Apply circular overlap crossfade for click-free loop wrap
  const preL = new Float32Array(length);
  const preR = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    if (i < fadeLen) {
      const t = i / fadeLen;
      const wIn = Math.sin(t * Math.PI * 0.5);
      const wOut = Math.cos(t * Math.PI * 0.5);
      preL[i] = rawL[i] * wIn + rawL[length + i] * wOut;
      preR[i] = rawR[i] * wIn + rawR[length + i] * wOut;
    } else {
      preL[i] = rawL[i];
      preR[i] = rawR[i];
    }
  }

  // Warm per-car hood/bellhousing lowpass & DC removal
  const filtL = filterCircularLowpass(preL, sr, params.toneLpHz);
  const filtR = filterCircularLowpass(preR, sr, params.toneLpHz);

  let meanL = 0, meanR = 0;
  for (let i = 0; i < length; i++) {
    meanL += filtL[i];
    meanR += filtR[i];
  }
  meanL /= length;
  meanR /= length;

  // Soft-limit & normalize peak cleanly to 0.80
  let peak = 0;
  for (let i = 0; i < length; i++) {
    filtL[i] = Math.tanh((filtL[i] - meanL) * 1.05);
    filtR[i] = Math.tanh((filtR[i] - meanR) * 1.05);
    const aL = Math.abs(filtL[i]);
    const aR = Math.abs(filtR[i]);
    if (aL > peak) peak = aL;
    if (aR > peak) peak = aR;
  }

  const buffer = ctx.createBuffer(2, length, sr);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  const norm = peak > 0.01 ? 0.80 / peak : 1;
  for (let i = 0; i < length; i++) {
    left[i] = filtL[i] * norm;
    right[i] = filtR[i] * norm;
  }

  return buffer;
}

export function createStarterBufferBank(
  ctx: AudioContext
): Record<StarterMotorClass, AudioBuffer> {
  return {
    TOYOTA_DENSO_1ZZ: buildStarterAudioBuffer(ctx, 'TOYOTA_DENSO_1ZZ', 1),
    TOYOTA_SMALL_NZ: buildStarterAudioBuffer(ctx, 'TOYOTA_SMALL_NZ', 2),
    HONDA_VTEC_I4: buildStarterAudioBuffer(ctx, 'HONDA_VTEC_I4', 3),
    SUBARU_BOXER: buildStarterAudioBuffer(ctx, 'SUBARU_BOXER', 4),
    VW_TDI_DIESEL: buildStarterAudioBuffer(ctx, 'VW_TDI_DIESEL', 5),
    FORD_POWERSTROKE: buildStarterAudioBuffer(ctx, 'FORD_POWERSTROKE', 6),
    TOYOTA_2JZ: buildStarterAudioBuffer(ctx, 'TOYOTA_2JZ', 7),
    BMW_M_S54: buildStarterAudioBuffer(ctx, 'BMW_M_S54', 8),
    NISSAN_VR38: buildStarterAudioBuffer(ctx, 'NISSAN_VR38', 9),
    FORD_COYOTE_V8: buildStarterAudioBuffer(ctx, 'FORD_COYOTE_V8', 10),
    AMG_M156_V8: buildStarterAudioBuffer(ctx, 'AMG_M156_V8', 11),
    MAZDA_ROTARY_13B: buildStarterAudioBuffer(ctx, 'MAZDA_ROTARY_13B', 12),
    LEXUS_LFA_V10: buildStarterAudioBuffer(ctx, 'LEXUS_LFA_V10', 13),
    FERRARI_F140_V12: buildStarterAudioBuffer(ctx, 'FERRARI_F140_V12', 14),
    SEMI_TRUCK_24V: buildStarterAudioBuffer(ctx, 'SEMI_TRUCK_24V', 15),
    MOTO_CD70: buildStarterAudioBuffer(ctx, 'MOTO_CD70', 16),
    HARLEY_VTWIN: buildStarterAudioBuffer(ctx, 'HARLEY_VTWIN', 17),
    SUPERBIKE_I4: buildStarterAudioBuffer(ctx, 'SUPERBIKE_I4', 18),
    DUCATI_V4: buildStarterAudioBuffer(ctx, 'DUCATI_V4', 19),
  };
}
