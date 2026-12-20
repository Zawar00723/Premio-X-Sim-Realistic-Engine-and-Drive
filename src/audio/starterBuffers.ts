import { EngineSpec } from '../engine/engineCatalog';
import { EngineVariant } from '../types/simulator';

export type StarterMotorClass =
  | 'DENSO_I4'
  | 'BOSCH_I6'
  | 'MUSCLE_V8'
  | 'DIESEL_HEAVY'
  | 'ROTARY_13B';

interface StarterSynthParams {
  pulsesPerCycle: number; // number of cylinder compression strokes per loop
  nominalPulseHz: number; // compression strokes per second at warm 12.6V crank
  gearHz: number; // planetary gear / commutator fundamental Hz
  gearHarmMix: number; // gear tooth harmonic bite
  thumpHz: number; // crankcase cylinder compression thump frequency
  compressionDrag: number; // 0..0.42 instantaneous slowdown at TDC
  airGulpGain: number; // broadband piston-TDC intake/exhaust air puff
  brushNoiseGain: number; // DC commutator brush & ring-gear friction rasp
  rotaryFlutter: boolean; // slightly asymmetric 3-face Wankel lobe cadence
}

const STARTER_PROFILES: Record<StarterMotorClass, StarterSynthParams> = {
  // Crisp Toyota / Honda / Subaru Denso planetary gear-reduction starter
  DENSO_I4: {
    pulsesPerCycle: 10,
    nominalPulseHz: 8.3,
    gearHz: 335,
    gearHarmMix: 0.24,
    thumpHz: 78,
    compressionDrag: 0.24,
    airGulpGain: 0.30,
    brushNoiseGain: 0.22,
    rotaryFlutter: false,
  },
  // Smooth, tight European & Japanese 6-cylinder gear-reduction starter
  BOSCH_I6: {
    pulsesPerCycle: 12,
    nominalPulseHz: 11.4,
    gearHz: 295,
    gearHarmMix: 0.20,
    thumpHz: 72,
    compressionDrag: 0.18,
    airGulpGain: 0.25,
    brushNoiseGain: 0.21,
    rotaryFlutter: false,
  },
  // Deep, muscular American / AMG crossplane V8 starter
  MUSCLE_V8: {
    pulsesPerCycle: 12,
    nominalPulseHz: 12.4,
    gearHz: 238,
    gearHarmMix: 0.22,
    thumpHz: 62,
    compressionDrag: 0.21,
    airGulpGain: 0.34,
    brushNoiseGain: 0.24,
    rotaryFlutter: false,
  },
  // Heavy 17:1 / 19:1 high-compression diesel starter (TDI & Powerstroke V8)
  DIESEL_HEAVY: {
    pulsesPerCycle: 8,
    nominalPulseHz: 6.4,
    gearHz: 205,
    gearHarmMix: 0.26,
    thumpHz: 54,
    compressionDrag: 0.38,
    airGulpGain: 0.40,
    brushNoiseGain: 0.26,
    rotaryFlutter: false,
  },
  // Distinctive Mazda 13B twin-rotor cranking cadence (classic smooth ~6 Hz FD3S chug-chug-chug)
  ROTARY_13B: {
    pulsesPerCycle: 9,
    nominalPulseHz: 6.2,
    gearHz: 312,
    gearHarmMix: 0.16,
    thumpHz: 108,
    compressionDrag: 0.27,
    airGulpGain: 0.25,
    brushNoiseGain: 0.13,
    rotaryFlutter: true,
  },
};

export function getStarterClassForEngine(
  variant: EngineVariant,
  spec: EngineSpec
): StarterMotorClass {
  if (spec.isDiesel) return 'DIESEL_HEAVY';
  if (spec.isRotary || variant === '13B-ROTARY') return 'ROTARY_13B';
  if (spec.isV8) return 'MUSCLE_V8';
  if (spec.cylinders >= 6) return 'BOSCH_I6';
  return 'DENSO_I4';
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

/**
 * Deterministic circular one-pole / biquad-style bandpass smoothing across wrap boundary
 * so looped starter buffers never click at index 0.
 */
function filterCircularNoise(
  raw: Float32Array,
  sampleRate: number,
  lowCutHz: number,
  highCutHz: number
): Float32Array {
  const len = raw.length;
  const out = new Float32Array(len);
  const lpAlpha = Math.exp((-2 * Math.PI * highCutHz) / sampleRate);
  const hpAlpha = Math.exp((-2 * Math.PI * lowCutHz) / sampleRate);

  let lp = 0;
  let hp = 0;
  let prevLp = 0;

  // Run 2 circular passes so initial transient settles identically at end and start
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < len; i++) {
      lp = lpAlpha * lp + (1 - lpAlpha) * raw[i];
      hp = hpAlpha * (hp + lp - prevLp);
      prevLp = lp;
      if (pass === 1) {
        out[i] = hp;
      }
    }
  }
  return out;
}

/**
 * Synthesizes a realistic, seamlessly looping multi-cycle mechanical starter AudioBuffer
 * combining DC commutator brush friction, planetary gear-tooth whine, TDC speed drag,
 * crankcase compression thumps, and intake air-compression gulps.
 */
function buildStarterAudioBuffer(
  ctx: AudioContext,
  starterClass: StarterMotorClass,
  seedOffset: number
): AudioBuffer {
  const params = STARTER_PROFILES[starterClass];
  const sr = ctx.sampleRate;
  const durationSec = params.pulsesPerCycle / params.nominalPulseHz;
  const length = Math.max(4096, Math.round(sr * durationSec));

  // Pre-compute instantaneous rotational speed multiplier per sample & normalize its mean to 1.0
  // so total phase over [0, length) is an exact integer number of gear revolutions.
  const speedCurve = new Float32Array(length);
  let speedSum = 0;
  for (let i = 0; i < length; i++) {
    const cyclePos = (i / length) * params.pulsesPerCycle; // 0 .. pulsesPerCycle
    const phaseRad = cyclePos * 2 * Math.PI;
    // Compression load peaks right before TDC (phase ~ 0.85 * 2pi -> cosine peak)
    const compLoad = Math.pow(0.5 + 0.5 * Math.cos(phaseRad - 0.35), 2.1);
    const subtleUnbalance = params.rotaryFlutter
      ? 0.08 * Math.sin(phaseRad / 3 + 0.4)
      : 0.03 * Math.sin((i / length) * 2 * Math.PI * 2);
    const spd = Math.max(0.45, 1.0 - params.compressionDrag * compLoad + subtleUnbalance);
    speedCurve[i] = spd;
    speedSum += spd;
  }
  const speedNorm = length / speedSum;
  for (let i = 0; i < length; i++) {
    speedCurve[i] *= speedNorm;
  }

  // Exact integer number of planetary gear cycles across buffer duration
  const totalGearCycles = Math.max(12, Math.round(params.gearHz * durationSec));
  const baseGearStep = (totalGearCycles * 2 * Math.PI) / length;

  // Pre-filtered circular brush noise (700–2400 Hz) & air-gulp noise (240–950 Hz)
  const rawNoise1 = createSeededNoise(length, 19381 + seedOffset * 97);
  const rawNoise2 = createSeededNoise(length, 54121 + seedOffset * 131);
  const brushNoise = filterCircularNoise(rawNoise1, sr, 650, 2350);
  const airNoise = filterCircularNoise(rawNoise2, sr, 210, 920);
  const rumbleNoise = filterCircularNoise(rawNoise1, sr, 45, 190);

  const buffer = ctx.createBuffer(1, length, sr);
  const data = buffer.getChannelData(0);

  let gearPhase = 0;
  let thumpState = 0;
  let thumpVel = 0;
  let housingState = 0;
  let housingVel = 0;
  const thumpOmega = (2 * Math.PI * params.thumpHz) / sr;
  const thumpDamp = 1 - Math.min(0.06, (28 / sr) * (params.thumpHz / 65));
  const housingOmega = (2 * Math.PI * 198) / sr;
  const housingDamp = 1 - Math.min(0.06, 44 / sr);

  for (let i = 0; i < length; i++) {
    const spd = speedCurve[i];
    const cyclePos = (i / length) * params.pulsesPerCycle;
    const strokeFrac = cyclePos - Math.floor(cyclePos); // 0..1 within one compression stroke

    // 1. Planetary gear-reduction motor & commutator whine (soft harmonic blend, non-metallic)
    gearPhase += baseGearStep * spd;
    const gearFund = Math.sin(gearPhase);
    const gear2 = Math.sin(gearPhase * 2.0 + 0.35);
    const gear3 = Math.sin(gearPhase * 3.0 + 0.8);
    // Subtle sub-harmonic commutator pole rumble (0.5x gearHz)
    const commHalf = Math.sin(gearPhase * 0.5 + 0.15);
    const gearSignal =
      (gearFund * 0.56 +
        gear2 * (0.28 * params.gearHarmMix * 3.2) +
        gear3 * (0.11 * params.gearHarmMix * 3.2) +
        commHalf * 0.24) *
      (0.55 + 0.45 * spd);

    // 2. Compression stroke TDC envelope (smooth bell on rotary, crisp TDC punch on piston)
    const tdcDist = Math.min(strokeFrac, 1 - strokeFrac);
    const tdcEnvelope = Math.exp(-Math.pow((strokeFrac - 0.14) / (params.rotaryFlutter ? 0.22 : 0.17), 2));
    const impactImpulse = params.rotaryFlutter
      ? strokeFrac < 0.18
        ? Math.pow(Math.sin((strokeFrac / 0.18) * Math.PI), 1.35) * 0.34
        : 0
      : strokeFrac < 0.04
      ? Math.sin((strokeFrac / 0.04) * Math.PI) * 0.65
      : 0;

    // Excite damped crankcase/housing thump resonator every compression stroke
    const excitation = impactImpulse + tdcEnvelope * 0.045;
    thumpVel = thumpVel * thumpDamp - thumpOmega * thumpOmega * thumpState + excitation * 0.09;
    thumpState += thumpVel;

    if (params.rotaryFlutter) {
      const hExcite = tdcEnvelope * 0.032 + impactImpulse * 0.14;
      housingVel = housingVel * housingDamp - housingOmega * housingOmega * housingState + hExcite * 0.075;
      housingState += housingVel;
    }

    // 3. Air compression "chuff / gulp" + DC brush rasp synced to stroke effort
    const strokeTorqueLoad = 0.48 + 0.85 * tdcEnvelope + 0.25 * Math.exp(-tdcDist * 14);
    const airSignal = airNoise[i] * params.airGulpGain * (0.32 + 1.45 * tdcEnvelope) * 3.2;
    const brushSignal = brushNoise[i] * params.brushNoiseGain * strokeTorqueLoad * 2.8;
    const lowRumble = rumbleNoise[i] * 0.72 * (0.65 + 0.8 * tdcEnvelope);

    const sample =
      gearSignal * (params.rotaryFlutter ? 0.26 : 0.24) +
      thumpState * (params.rotaryFlutter ? 0.58 : 0.62) +
      (params.rotaryFlutter ? housingState * 0.72 : 0) +
      airSignal +
      brushSignal +
      lowRumble;

    // Soft analog saturation limiter for warm cohesive mechanical density
    data[i] = Math.tanh(sample * 0.92) * 0.82;
  }

  // Normalize peak cleanly to ~0.78 while preserving zero-crossing smoothness
  let peak = 0;
  for (let i = 0; i < length; i++) {
    const a = Math.abs(data[i]);
    if (a > peak) peak = a;
  }
  if (peak > 0.01) {
    const norm = 0.78 / peak;
    for (let i = 0; i < length; i++) {
      data[i] *= norm;
    }
  }

  return buffer;
}

export function createStarterBufferBank(
  ctx: AudioContext
): Record<StarterMotorClass, AudioBuffer> {
  return {
    DENSO_I4: buildStarterAudioBuffer(ctx, 'DENSO_I4', 1),
    BOSCH_I6: buildStarterAudioBuffer(ctx, 'BOSCH_I6', 2),
    MUSCLE_V8: buildStarterAudioBuffer(ctx, 'MUSCLE_V8', 3),
    DIESEL_HEAVY: buildStarterAudioBuffer(ctx, 'DIESEL_HEAVY', 4),
    ROTARY_13B: buildStarterAudioBuffer(ctx, 'ROTARY_13B', 5),
  };
}
