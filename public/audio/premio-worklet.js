// Real-Time Multi-Vehicle Engine AudioWorklet Synthesizer
// Supports I4 Petrol, I6 Twin-Turbo (2JZ-GTE), ITB I6 (S54), TDI & V8 Diesel, VTEC I4, Cross-Plane V8 (Coyote Heavy & AMG), V6TT (VR38), Boxer Flat-4, and 13B Twin-Rotor Wankel

const RPM_TABLE_I4 = [
  // [rpm,  o1,    o2,    o3,    o4,    o5,    o6,    o8]
  [750,   0.04,  1.00,  0.02,  0.26,  0.01,  0.10,  0.03],
  [1800,  0.05,  1.00,  0.02,  0.24,  0.015, 0.20,  0.04],
  [2500,  0.06,  1.00,  0.025, 0.36,  0.02,  0.14,  0.05],
  [3500,  0.08,  1.00,  0.03,  0.22,  0.025, 0.12,  0.04],
  [4500,  0.11,  1.00,  0.045, 0.25,  0.04,  0.16,  0.06],
  [6000,  0.14,  1.00,  0.06,  0.28,  0.055, 0.14,  0.05],
];

// Toyota Corolla 1.3 XLi 2NZ-FE DOHC 16V VVT-i: calibrated to real 2NZ-FE recording (creamy dominant 2x + warm 4x/6x, zero arcade buzz)
const RPM_TABLE_2NZ_I4 = [
  // [rpm,  o1,    o2,    o3,    o4,    o5,    o6,    o8]
  [720,   0.06,  1.00,  0.02,  0.22,  0.005, 0.06,  0.015],
  [1800,  0.08,  1.00,  0.03,  0.26,  0.008, 0.11,  0.025],
  [3000,  0.10,  1.00,  0.04,  0.30,  0.012, 0.15,  0.035],
  [4400,  0.12,  1.00,  0.05,  0.34,  0.015, 0.18,  0.045],
  [6000,  0.14,  1.00,  0.06,  0.36,  0.018, 0.20,  0.055],
];

// 2JZ-GTE / S54 3.0L-3.2L Inline-6 firing orders: 3rd (primary), 6th (octave), 1.5/4.5 (runner bark), 9th/12th (scream)
const RPM_TABLE_I6 = [
  // [rpm,  o1_5,  o3,    o4_5,  o6,    o7_5,  o9,    o12]
  [750,   0.16,  1.00,  0.08,  0.34,  0.03,  0.12,  0.04],
  [2000,  0.20,  1.00,  0.12,  0.42,  0.05,  0.18,  0.07],
  [3500,  0.22,  1.00,  0.15,  0.48,  0.07,  0.24,  0.10],
  [5000,  0.24,  1.00,  0.18,  0.54,  0.09,  0.30,  0.13],
  [7000,  0.26,  1.00,  0.20,  0.58,  0.11,  0.34,  0.16],
];

// Honda B16B / F20C DOHC VTEC I4: dramatic harmonic leap above ~6,000 RPM crossover
const RPM_TABLE_VTEC = [
  // [rpm,  o1,    o2,    o3,    o4,    o6,    o8,    o10]
  [850,   0.08,  1.00,  0.04,  0.32,  0.14,  0.05,  0.02],
  [3000,  0.10,  1.00,  0.07,  0.40,  0.20,  0.09,  0.04],
  [5800,  0.12,  1.00,  0.10,  0.46,  0.26,  0.14,  0.07],
  [6400,  0.16,  1.00,  0.18,  0.76,  0.52,  0.34,  0.20], // VTEC cam-lobe engagement
  [8800,  0.20,  1.00,  0.22,  0.88,  0.66,  0.46,  0.30],
];

// Cross-Plane V8 Petrol (weighted low-mid firing chest & deep cross-plane bank lope)
const RPM_TABLE_V8 = [
  // [rpm,  o1,    o2,    o3,    o4,    o6,    o8,    o12]
  [650,   0.48,  0.74,  0.36,  1.00,  0.20,  0.22,  0.03],
  [2000,  0.38,  0.66,  0.32,  1.00,  0.26,  0.28,  0.05],
  [4200,  0.28,  0.54,  0.26,  1.00,  0.34,  0.36,  0.09],
  [7200,  0.20,  0.42,  0.22,  1.00,  0.40,  0.42,  0.12],
];

// GT-R VR38DETT V6 Twin Turbo
const RPM_TABLE_V6 = [
  // [rpm,  o1_5,  o3,    o4_5,  o6,    o7_5,  o9,    o12]
  [750,   0.34,  1.00,  0.24,  0.40,  0.10,  0.16,  0.05],
  [2500,  0.30,  1.00,  0.34,  0.48,  0.14,  0.24,  0.09],
  [4800,  0.26,  1.00,  0.42,  0.58,  0.18,  0.34,  0.14],
  [7000,  0.22,  1.00,  0.46,  0.64,  0.22,  0.40,  0.18],
];

function sampleOrderTable(table, rpm, out) {
  if (rpm <= table[0][0]) {
    const r = table[0];
    for (let i = 0; i < 7; i++) out[i] = r[i + 1];
    return;
  }
  const last = table[table.length - 1];
  if (rpm >= last[0]) {
    for (let i = 0; i < 7; i++) out[i] = last[i + 1];
    return;
  }
  for (let k = 1; k < table.length; k++) {
    if (rpm <= table[k][0]) {
      const a = table[k - 1];
      const b = table[k];
      const t = (rpm - a[0]) / (b[0] - a[0]);
      const s = t * t * (3 - 2 * t);
      for (let i = 0; i < 7; i++) {
        out[i] = a[i + 1] + (b[i + 1] - a[i + 1]) * s;
      }
      return;
    }
  }
}

class PremioEngineProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'rpm', defaultValue: 0, minValue: 0, maxValue: 18000, automationRate: 'k-rate' },
      { name: 'throttle', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'load', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'active', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'pitchScale', defaultValue: 1, minValue: 0.5, maxValue: 1.5, automationRate: 'k-rate' },
      { name: 'balanceShafts', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'dfco', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'limiterCut', defaultValue: 1, minValue: 0.1, maxValue: 1, automationRate: 'k-rate' },
      { name: 'cylinders', defaultValue: 4, minValue: 4, maxValue: 8, automationRate: 'k-rate' },
      { name: 'turboSpool', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'turboBoost', defaultValue: 0, minValue: -15, maxValue: 45, automationRate: 'k-rate' },
      { name: 'flutterAmount', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'dieselMode', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'coldKnock', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'engineType', defaultValue: 0, minValue: 0, maxValue: 16, automationRate: 'k-rate' },
      { name: 'vtecEngaged', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'itbMode', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'heavyV8', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'turboStyle', defaultValue: 0, minValue: 0, maxValue: 5, automationRate: 'k-rate' },
      { name: 'engineLevel', defaultValue: 1, minValue: 0, maxValue: 1.5, automationRate: 'k-rate' },
      { name: 'turboLevel', defaultValue: 1, minValue: 0, maxValue: 1.5, automationRate: 'k-rate' },
      { name: 'misfireCut', defaultValue: 1, minValue: 0.15, maxValue: 1, automationRate: 'k-rate' },
      { name: 'roughness', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'turboEnabled', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'superchargerMode', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'exhaustBark', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'intakeRoar', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'exhaustVolGain', defaultValue: 1, minValue: 1, maxValue: 1.8, automationRate: 'k-rate' },
      { name: 'camChop', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.phase = 0;
    this.prevCylSlot = 0;
    this.rpmSmooth = 0;
    this.throttleSmooth = 0;
    this.loadSmooth = 0;
    this.activeSmooth = 0;
    this.dfcoSmooth = 0;
    this.limSmooth = 1;
    this.misfireSmooth = 1;
    this.roughnessSmooth = 0;
    this.spoolSmooth = 0;
    this.boostSmooth = 0;
    this.flutterSmooth = 0;
    this.vtecSmooth = 0;
    this.cylJitterTarget = 1;
    this.cylJitter = 1;
    this.rng = 0x13579bdf;
    this._orders = new Float32Array(7);

    // Turbo, Intake & Multi-Formant BOV / Compressor Surge State
    this.turboPhase1 = 0;
    this.turboPhase2 = 0;
    this.flutterModPhase = 0;
    this.prevFlutterActive = false;
    this.bovPulseAge = 0;
    this.surgeWhistlePhase = 0;
    this.surgeBodyPhase = 0;
    this.intakeSvfLow = 0;
    this.intakeSvfBand = 0;
    this.intakeLowPlenum = 0;
    this.intakeLowHp = 0;
    this.surgeSvfLow1 = 0;
    this.surgeSvfBand1 = 0;
    this.surgeSvfLow2 = 0;
    this.surgeSvfBand2 = 0;
    this.pinkAirState = 0;
    this.bovWarmState = 0;
    this.modIntakeLp = 0;

    // Diesel Clatter & Garrett VNT Smooth Whoosh State
    this.coldKnockSmooth = 0;
    this.dieselClatterLow1 = 0;
    this.dieselClatterBand1 = 0;
    this.dieselClatterLow2 = 0;
    this.dieselClatterBand2 = 0;
    this.dieselVntPhase = 0;
    this.dieselWhooshLp = 0;

    // Mustang Heavy V8 Exhaust Warmth Dual-Pole State
    this.v8Lp1 = 0;
    this.v8Lp2 = 0;

    // Mazda 13B Bridgeport "Brap-Brap-Brap" State
    this.rotaryBrapPhase = 0;
    this.rotarySubPhase = 0;
    this.rotaryBarkLow = 0;
    this.rotaryBarkBand = 0;
    this.rotaryExhLp1 = 0;
    this.rotaryExhLp2 = 0;
    this.rotaryPipeLow = 0;
    this.rotaryPipeBand = 0;

    // Aftermarket Tuning & Supercharger Synthesis State
    this.scPhase1 = 0;
    this.scPhase2 = 0;
    this.modIntakeLow = 0;
    this.modIntakeBand = 0;
    this.exhaustBarkSmooth = 0;
    this.intakeRoarSmooth = 0;
    this.camChopSmooth = 0;
    this.camChopPhase = 0;

    // Toyota Corolla 1.3 XLi (2NZ-FE) Tuned Muffler & Airbox State
    this.corollaExhLp1 = 0;
    this.corollaExhLp2 = 0;
    this.corollaExhResLow = 0;
    this.corollaExhResBand = 0;
    this.corollaInLow = 0;
    this.corollaInBand = 0;

    // Physical Cylinder Blowdown & Exhaust Collector Resonance State (non-LFA depth)
    this.fireEnv = 0;
    this.fireBankGain = 1;
    this.exhSlotCount = 0;
    this.exhFormLow = 0;
    this.exhFormBand = 0;
    this.exhBodyLp = 0;
    this.exhSubLp = 0;
    this.v12ExhLp = 0;
  }

  /**
   * Zero-allocation exhaust blowdown & pipe formant shaper for non-LFA engines.
   * Replaces flat sine-hum ("vacuum") feel with tactile cylinder pressure pulses,
   * low-end chest warmth, and resonant metallic exhaust tube depth.
   */
  applyExhaustDepth(rawSample, invSr, pipeHz, bodyCutHz, q, formantMix, chestMix) {
    const fPipe = Math.min(0.55, 2 * Math.sin(Math.PI * pipeHz * invSr));
    this.exhFormLow += fPipe * this.exhFormBand;
    this.exhFormBand += fPipe * (rawSample - this.exhFormLow - q * this.exhFormBand);

    const lpAlpha = Math.min(0.68, Math.PI * 2 * bodyCutHz * invSr);
    this.exhBodyLp += (rawSample - this.exhBodyLp) * lpAlpha;
    const subAlpha = Math.min(0.22, Math.PI * 2 * 115 * invSr);
    this.exhSubLp += (rawSample - this.exhSubLp) * subAlpha;

    return (
      rawSample * 0.56 +
      this.exhBodyLp * 0.44 +
      this.exhFormBand * formantMix +
      this.exhSubLp * chestMix
    );
  }

  nextRand() {
    let x = this.rng | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rng = x;
    return (x & 0xffff) / 32768 - 1;
  }

  /**
   * 4 distinct petrol turbo voices:
   * - turboStyle === 0 (2JZ-GTE Supra): Heavy slow-mid STUTUTUTU surge chop + sequential twin whistle
   * - turboStyle === 1 (VR38-V6TT GT-R): Matched high-pitch twin IHI whistle + tight twin pneumatic BOV "PSSSHHH!" + quick micro-chirp
   * - turboStyle === 2 (EJ257 WRX STI): Deep gravelly airbox pull + loud atmospheric BOV ("CHINK-PSHHHHHH-tsss", zero stututu chop)
   * - turboStyle === 3 (13B-ROTARY RX-7): Fast high-spinning sequential whistle + light whippy rapid "ch-ch-ch-pshh!"
   */
  synthPetrolTurboLayer(white, invSr, TWO_PI, maxBoostRef, turboStyle) {
    const posBoostNorm = Math.max(0, Math.min(1, this.boostSmooth / Math.max(10, maxBoostRef)));

    // Pink/brown smoothed air base eliminates harsh white-noise static fizz on lift-off
    this.pinkAirState += (white - this.pinkAirState) * 0.22;
    this.bovWarmState += (white - this.bovWarmState) * 0.13;
    const airNoise = this.pinkAirState * 1.45;
    const warmBovNoise = this.bovWarmState * 1.85;

    // 1. Style-tuned Induction / Airbox Pull
    let intakeBaseHz = 500;
    let intakeSpanHz = 1050;
    let plenumCutHz = 310;
    let intakeQ = 0.48;
    if (turboStyle === 1) {
      // GT-R VR38: crisp dual carbon intake roar
      intakeBaseHz = 660;
      intakeSpanHz = 1250;
      plenumCutHz = 400;
      intakeQ = 0.42;
    } else if (turboStyle === 2) {
      // STI EJ257: lower throaty conical airbox growl
      intakeBaseHz = 360;
      intakeSpanHz = 760;
      plenumCutHz = 230;
      intakeQ = 0.38;
    } else if (turboStyle === 3) {
      // RX-7 13B: higher sharper sequential intake rush
      intakeBaseHz = 720;
      intakeSpanHz = 1350;
      plenumCutHz = 440;
      intakeQ = 0.44;
    }

    const intakeFreq = Math.min(2650, intakeBaseHz + (this.rpmSmooth / 7500) * intakeSpanHz + this.spoolSmooth * 820 + this.throttleSmooth * 280);
    const fIn = Math.min(0.52, 2 * Math.sin(Math.PI * intakeFreq * invSr));
    this.intakeSvfLow += fIn * this.intakeSvfBand;
    const hpIn = airNoise - this.intakeSvfLow - intakeQ * this.intakeSvfBand;
    this.intakeSvfBand += fIn * hpIn;

    this.intakeLowPlenum += (airNoise - this.intakeLowPlenum) * Math.min(0.42, TWO_PI * (plenumCutHz + (this.rpmSmooth / 7500) * 320) * invSr);
    this.intakeLowHp += (this.intakeLowPlenum - this.intakeLowHp) * Math.min(0.25, TWO_PI * 155 * invSr);
    const intakePlenumBand = this.intakeLowPlenum - this.intakeLowHp;

    const intakeGain =
      (1 - this.dfcoSmooth * 0.92) *
      (Math.pow(this.throttleSmooth, 0.72) * (0.09 + this.spoolSmooth * 0.34 + posBoostNorm * 0.16));
    const intakeAudio = (this.intakeSvfBand * 0.82 + intakePlenumBand * (turboStyle === 2 ? 1.7 : 1.3)) * intakeGain;

    // 2. Style-tuned Compressor Whistle Build-Up (audible 1.05–4.1 kHz turbine scream sweep across all speakers)
    let whistleWave = 0;
    let spoolGain = 1.0;
    if (turboStyle === 1) {
      // GT-R R35: matched twin IHI ball-bearing turbines (+5.5% chorus)
      const h1 = 1320 + Math.pow(this.spoolSmooth, 0.90) * 2380 + posBoostNorm * 440;
      const h2 = h1 * 1.055;
      this.turboPhase1 = (this.turboPhase1 + TWO_PI * h1 * invSr) % TWO_PI;
      this.turboPhase2 = (this.turboPhase2 + TWO_PI * h2 * invSr) % TWO_PI;
      whistleWave = Math.sin(this.turboPhase1) * 0.56 + Math.sin(this.turboPhase2) * 0.48;
      spoolGain = 0.96;
    } else if (turboStyle === 2) {
      // Street Ball-Bearing / Big Single / STI / 2JZ Atmospheric BOV setup: clear single/big-wheel turbine whistle
      const h1 = 1080 + Math.pow(this.spoolSmooth, 0.88) * 2520 + posBoostNorm * 480;
      this.turboPhase1 = (this.turboPhase1 + TWO_PI * h1 * invSr) % TWO_PI;
      whistleWave = Math.sin(this.turboPhase1) * 0.82 + Math.sin(this.turboPhase1 * 2) * 0.14;
      spoolGain = 1.05;
    } else if (turboStyle === 3) {
      // RX-7 FD3S: Sequential twin Hitachi turbos — primary whistle climbs early, secondary slams past mid-spool
      const h1 = 1220 + Math.pow(this.spoolSmooth, 0.88) * 2650 + posBoostNorm * 460;
      const h2 = h1 * 0.78;
      const secondKick = Math.max(0, Math.min(1, (this.spoolSmooth - 0.34) / 0.36));
      this.turboPhase1 = (this.turboPhase1 + TWO_PI * h1 * invSr) % TWO_PI;
      this.turboPhase2 = (this.turboPhase2 + TWO_PI * h2 * invSr) % TWO_PI;
      whistleWave =
        Math.sin(this.turboPhase1) * 0.72 +
        Math.sin(this.turboPhase1 * 2) * 0.10 +
        secondKick * Math.sin(this.turboPhase2) * 0.50;
      spoolGain = 1.12;
    } else {
      // Explicit Garage "SURGE_STUTUTU" mode: deep single/twin whistle + surge chop
      const h1 = 1120 + Math.pow(this.spoolSmooth, 0.90) * 2450 + posBoostNorm * 460;
      const h2 = h1 * 0.75;
      const secondTurboBlend = Math.max(0, Math.min(1, (this.spoolSmooth - 0.32) / 0.42));
      this.turboPhase1 = (this.turboPhase1 + TWO_PI * h1 * invSr) % TWO_PI;
      this.turboPhase2 = (this.turboPhase2 + TWO_PI * h2 * invSr) % TWO_PI;
      whistleWave =
        Math.sin(this.turboPhase1) * 0.75 +
        Math.sin(this.turboPhase1 * 2) * 0.14 +
        secondTurboBlend * Math.sin(this.turboPhase2) * 0.48;
      spoolGain = 1.05;
    }

    const bladeMod = 1 + airNoise * 0.08;
    const spoolLevel =
      Math.pow(this.spoolSmooth, 0.86) * (0.068 + this.throttleSmooth * 0.145 + posBoostNorm * 0.095) * spoolGain *
      (1 - this.flutterSmooth * 0.65);
    const turboWhineAudio = whistleWave * bladeMod * spoolLevel;

    // 3. Distinct Off-Throttle Blow-Off Valve / Surge Signatures
    let releaseAudio = 0;
    if (this.flutterSmooth > 0.012) {
      if (!this.prevFlutterActive) {
        this.flutterModPhase = 0;
        this.bovPulseAge = 0;
        this.prevFlutterActive = true;
      }
      this.bovPulseAge += invSr;
      const releaseTailFade = Math.min(1, (this.flutterSmooth - 0.012) / 0.045);

      if (turboStyle === 2) {
        // Atmospheric External TiAL / HKS BOV — crisp valve snap + pressurized "PSSSHHH!" air purge (zero stututu)
        const valveClick = Math.exp(-this.bovPulseAge * 85);
        const clickHz = 2150 + valveClick * 650;
        this.surgeWhistlePhase = (this.surgeWhistlePhase + TWO_PI * clickHz * invSr) % TWO_PI;
        const metalPing = Math.sin(this.surgeWhistlePhase) * valveClick * 0.34;

        const sweepHz = Math.min(2450, 920 + this.flutterSmooth * 1350);
        const fBov1 = Math.min(0.50, 2 * Math.sin(Math.PI * sweepHz * invSr));
        this.surgeSvfLow1 += fBov1 * this.surgeSvfBand1;
        const hpB1 = warmBovNoise - this.surgeSvfLow1 - 0.40 * this.surgeSvfBand1;
        this.surgeSvfBand1 += fBov1 * hpB1;

        const tailHz = Math.min(2850, 1550 + this.flutterSmooth * 1050);
        const fBov2 = Math.min(0.50, 2 * Math.sin(Math.PI * tailHz * invSr));
        this.surgeSvfLow2 += fBov2 * this.surgeSvfBand2;
        const hpB2 = airNoise - this.surgeSvfLow2 - 0.50 * this.surgeSvfBand2;
        this.surgeSvfBand2 += fBov2 * hpB2;

        const bovEnv = Math.min(1, this.bovPulseAge / 0.009) * Math.pow(this.flutterSmooth, 0.70) * releaseTailFade;
        releaseAudio = Math.tanh((this.surgeSvfBand1 * 1.45 + this.surgeSvfBand2 * 0.92 + metalPing) * bovEnv * 0.88);
      } else if (turboStyle === 1) {
        // Nissan GT-R R35: Crisp Twin Pneumatic Recirc BOV "PSSSH!"
        const dumpHz = Math.min(2450, 1250 + this.flutterSmooth * 1100);
        const fDump = Math.min(0.50, 2 * Math.sin(Math.PI * dumpHz * invSr));
        this.surgeSvfLow1 += fDump * this.surgeSvfBand1;
        const hpD = airNoise - this.surgeSvfLow1 - 0.42 * this.surgeSvfBand1;
        this.surgeSvfBand1 += fDump * hpD;

        const valveBurst = Math.exp(-this.bovPulseAge * 18);
        const fChirp = Math.min(0.50, 2 * Math.sin(Math.PI * Math.min(2650, 1850 + valveBurst * 550) * invSr));
        this.surgeSvfLow2 += fChirp * this.surgeSvfBand2;
        const hpC = warmBovNoise - this.surgeSvfLow2 - 0.36 * this.surgeSvfBand2;
        this.surgeSvfBand2 += fChirp * hpC;

        const gtrEnv = Math.min(1, this.bovPulseAge / 0.008) * Math.pow(this.flutterSmooth, 0.72) * releaseTailFade;
        releaseAudio = Math.tanh((this.surgeSvfBand1 * 1.25 + this.surgeSvfBand2 * (0.48 + valveBurst * 0.95)) * gtrEnv * 0.78);
      } else if (turboStyle === 3) {
        // Mazda RX-7 FD3S: Crisp atmospheric blow-off valve ("tsss-PSSSHHH!", zero stututu chop)
        const sweepHz = Math.min(2650, 1080 + this.flutterSmooth * 1450);
        const f1 = Math.min(0.50, 2 * Math.sin(Math.PI * sweepHz * invSr));
        this.surgeSvfLow1 += f1 * this.surgeSvfBand1;
        this.surgeSvfBand1 += f1 * (warmBovNoise - this.surgeSvfLow1 - 0.38 * this.surgeSvfBand1);

        const tailHz = Math.min(3100, 1650 + this.flutterSmooth * 1150);
        const f2 = Math.min(0.50, 2 * Math.sin(Math.PI * tailHz * invSr));
        this.surgeSvfLow2 += f2 * this.surgeSvfBand2;
        this.surgeSvfBand2 += f2 * (airNoise - this.surgeSvfLow2 - 0.46 * this.surgeSvfBand2);

        const chirpEnv = Math.exp(-this.bovPulseAge * 48);
        this.surgeWhistlePhase = (this.surgeWhistlePhase + TWO_PI * (2050 + this.flutterSmooth * 550) * invSr) % TWO_PI;
        const chirp = Math.sin(this.surgeWhistlePhase) * 0.30 * chirpEnv;
        const bovEnv = Math.min(1, this.bovPulseAge / 0.007) * Math.pow(this.flutterSmooth, 0.68) * releaseTailFade;
        releaseAudio = Math.tanh((this.surgeSvfBand1 * 1.48 + this.surgeSvfBand2 * 0.98 + chirp) * bovEnv * 0.88);
      } else {
        // Explicit Garage "SURGE_STUTUTU": Heavy rhythmic compressor surge chop
        const flutterHz = 5.6 + this.flutterSmooth * 6.8;
        this.flutterModPhase = (this.flutterModPhase + TWO_PI * flutterHz * invSr) % TWO_PI;
        const pulsePos = this.flutterModPhase / TWO_PI;

        const atk = Math.min(1, pulsePos / 0.04);
        const chopEnv = atk * Math.exp(-pulsePos * 4.2);
        const hissEnv = atk * Math.exp(-pulsePos * 6.5);

        const f1Hz = 580 + this.flutterSmooth * 620 + chopEnv * 280;
        const f2Hz = Math.min(2350, 1320 + this.flutterSmooth * 820 + hissEnv * 380);

        const f1 = Math.min(0.50, 2 * Math.sin(Math.PI * f1Hz * invSr));
        this.surgeSvfLow1 += f1 * this.surgeSvfBand1;
        this.surgeSvfBand1 += f1 * (warmBovNoise - this.surgeSvfLow1 - 0.34 * this.surgeSvfBand1);

        const f2 = Math.min(0.50, 2 * Math.sin(Math.PI * f2Hz * invSr));
        this.surgeSvfLow2 += f2 * this.surgeSvfBand2;
        this.surgeSvfBand2 += f2 * (warmBovNoise - this.surgeSvfLow2 - 0.38 * this.surgeSvfBand2);

        const barkCore = Math.tanh(
          (this.surgeSvfBand1 * 2.15 * chopEnv + this.surgeSvfBand2 * 1.55 * hissEnv) *
            (1.15 + this.flutterSmooth * 0.78)
        );

        const bladeSweepHz = 960 + this.flutterSmooth * 1150 + chopEnv * 640;
        this.surgeWhistlePhase = (this.surgeWhistlePhase + TWO_PI * bladeSweepHz * invSr) % TWO_PI;
        const bladeChirp = Math.sin(this.surgeWhistlePhase) * 0.24 * hissEnv;

        const bodyHz = 112 + this.flutterSmooth * 52 + chopEnv * 65;
        this.surgeBodyPhase = (this.surgeBodyPhase + TWO_PI * bodyHz * invSr) % TWO_PI;
        const pipeThump = Math.sin(this.surgeBodyPhase) * 0.34 * chopEnv;

        const surgeMaster = Math.pow(this.flutterSmooth, 0.65) * releaseTailFade * 0.80;
        releaseAudio = Math.tanh((barkCore * 0.86 + bladeChirp + pipeThump) * surgeMaster);
      }
    } else {
      this.prevFlutterActive = false;
      this.flutterModPhase = 0;
      this.bovPulseAge = 0;
      this.surgeSvfBand1 *= 0.85;
      this.surgeSvfBand2 *= 0.85;
    }

    return intakeAudio + turboWhineAudio + releaseAudio;
  }

  /**
   * Positive-displacement Roots / Twin-Screw Supercharger whine (instant off-idle pitch sweep)
   */
  synthSuperchargerLayer(white, invSr, TWO_PI, rpmNorm) {
    const posBoostNorm = Math.max(0, Math.min(1, this.boostSmooth / 14));
    const loadDrive = Math.pow(this.throttleSmooth, 0.72) * (0.28 + this.spoolSmooth * 0.72);
    const scHz = 680 + rpmNorm * 3100 + posBoostNorm * 1350;
    this.scPhase1 = (this.scPhase1 + TWO_PI * scHz * invSr) % TWO_PI;
    this.scPhase2 = (this.scPhase2 + TWO_PI * (scHz * 1.995) * invSr) % TWO_PI;

    const whineCore =
      Math.sin(this.scPhase1) * 0.62 +
      Math.sin(this.scPhase2) * 0.28 +
      Math.sin(this.scPhase1 * 3.0) * 0.08;
    const whineAmp = (0.025 + loadDrive * 0.145 + posBoostNorm * 0.065) * (1 - this.dfcoSmooth * 0.65);

    this.pinkAirState += (white - this.pinkAirState) * 0.25;
    const airPull = this.pinkAirState * (0.04 + this.throttleSmooth * 0.12) * (1 - this.dfcoSmooth * 0.85);
    return whineCore * whineAmp + airPull;
  }

  process(_inputs, outputs, parameters) {
    const out = outputs[0]?.[0];
    if (!out) return true;

    const rpmTarget = parameters.rpm[0];
    const throttleTarget = parameters.throttle[0];
    const loadTarget = parameters.load[0];
    const activeTarget = parameters.active[0];
    const pitchScale = parameters.pitchScale[0];
    const balanceShafts = parameters.balanceShafts[0];
    const dfcoTarget = parameters.dfco[0];
    const limTarget = parameters.limiterCut[0];
    const cylinders = parameters.cylinders[0];
    const spoolTarget = parameters.turboSpool[0];
    const boostTarget = parameters.turboBoost[0];
    const flutterTarget = parameters.flutterAmount[0];
    const dieselMode = parameters.dieselMode[0] > 0.5;
    const coldKnockTarget = parameters.coldKnock[0];
    const engineType = Math.round(parameters.engineType[0]);
    const vtecTarget = parameters.vtecEngaged[0];
    const itbMode = parameters.itbMode[0] > 0.5;
    const heavyV8 = parameters.heavyV8[0] > 0.5;
    const turboStyle = Math.round(parameters.turboStyle[0]);
    const engineLevel = parameters.engineLevel[0];
    const turboLevel = parameters.turboLevel[0];
    const misfireCutTarget = parameters.misfireCut ? parameters.misfireCut[0] : 1;
    const roughnessTarget = parameters.roughness ? parameters.roughness[0] : 0;
    const turboEnabled = parameters.turboEnabled ? parameters.turboEnabled[0] > 0.5 : false;
    const superchargerMode = parameters.superchargerMode ? parameters.superchargerMode[0] > 0.5 : false;
    const exhaustBarkTarget = parameters.exhaustBark ? parameters.exhaustBark[0] : 0;
    const intakeRoarTarget = parameters.intakeRoar ? parameters.intakeRoar[0] : 0;
    const exhaustVolGain = parameters.exhaustVolGain ? parameters.exhaustVolGain[0] : 1;
    const camChopTarget = parameters.camChop ? parameters.camChop[0] : 0;

    const sr = sampleRate;
    const TWO_PI = Math.PI * 2;
    const FOUR_PI = Math.PI * 4;
    const invSr = 1 / sr;
    const orders = this._orders;

    const rpmAlpha = 1 - Math.exp(-32 * invSr);
    const ctrlAlpha = 1 - Math.exp(-26 * invSr);
    const activeAlpha = 1 - Math.exp(-22 * invSr);
    const turboAlpha = 1 - Math.exp(-38 * invSr);
    const flutterAlpha = 1 - Math.exp(-95 * invSr);
    const vtecAlpha = 1 - Math.exp(-18 * invSr);

    for (let i = 0; i < out.length; i++) {
      this.rpmSmooth += (rpmTarget - this.rpmSmooth) * rpmAlpha;
      this.throttleSmooth += (throttleTarget - this.throttleSmooth) * ctrlAlpha;
      this.loadSmooth += (loadTarget - this.loadSmooth) * ctrlAlpha;
      this.activeSmooth += (activeTarget - this.activeSmooth) * activeAlpha;
      this.dfcoSmooth += (dfcoTarget - this.dfcoSmooth) * ctrlAlpha;
      this.limSmooth += (limTarget - this.limSmooth) * 0.015;
      this.misfireSmooth += (misfireCutTarget - this.misfireSmooth) * 0.045;
      this.roughnessSmooth += (roughnessTarget - this.roughnessSmooth) * ctrlAlpha;
      this.spoolSmooth += (spoolTarget - this.spoolSmooth) * turboAlpha;
      this.boostSmooth += (boostTarget - this.boostSmooth) * turboAlpha;
      this.flutterSmooth += (flutterTarget - this.flutterSmooth) * flutterAlpha;
      this.coldKnockSmooth += (coldKnockTarget - this.coldKnockSmooth) * ctrlAlpha;
      this.vtecSmooth += (vtecTarget - this.vtecSmooth) * vtecAlpha;
      this.exhaustBarkSmooth += (exhaustBarkTarget - this.exhaustBarkSmooth) * ctrlAlpha;
      this.intakeRoarSmooth += (intakeRoarTarget - this.intakeRoarSmooth) * ctrlAlpha;
      this.camChopSmooth += (camChopTarget - this.camChopSmooth) * ctrlAlpha;

      if (this.activeSmooth < 0.0003 && activeTarget < 0.001) {
        out[i] = 0;
        continue;
      }

      const scaledRpm = Math.max(80, Math.min(18000, this.rpmSmooth * pitchScale));
      const rpmNorm = Math.min(
        1.25,
        scaledRpm / (engineType === 16 ? 14500 : engineType === 14 ? 8500 : engineType === 15 ? 5200 : engineType === 13 ? 2200 : engineType === 3 || engineType === 8 || engineType === 11 || engineType === 12 ? 9000 : engineType === 5 ? 3600 : dieselMode ? 5000 : cylinders >= 6 ? 7000 : 6200)
      );
      const crankHz = scaledRpm / 60;
      const dPhase = TWO_PI * crankHz * invSr;

      this.phase += dPhase;
      const maxSlots = cylinders >= 8 ? 8 : cylinders >= 6 ? 6 : 4;
      if (this.phase >= FOUR_PI) {
        this.phase -= FOUR_PI;
        this.prevCylSlot -= maxSlots;
      }

      const slotSpan = FOUR_PI / maxSlots;
      const cylSlot = Math.floor(this.phase / slotSpan);
      if (cylSlot !== this.prevCylSlot) {
        this.prevCylSlot = cylSlot;
        this.exhSlotCount = (this.exhSlotCount + 1) & 15;
        // Trigger physical cylinder exhaust blowdown transient
        this.fireEnv = 1.0;
        // Asymmetric bank weighting for authentic UEL Boxer & cross-plane V8 lope
        if (engineType === 7) {
          this.fireBankGain = (this.exhSlotCount & 1) === 0 ? 1.18 : 0.78;
        } else if (engineType === 4) {
          const pattern = this.exhSlotCount & 3;
          this.fireBankGain = pattern === 0 ? 1.22 : pattern === 2 ? 1.08 : pattern === 1 ? 0.80 : 0.90;
        } else {
          this.fireBankGain = 1 + this.nextRand() * 0.04;
        }
        const idleRough = Math.max(0.15, 1 - (scaledRpm - 700) / 1100);
        const baseJitter =
          engineType === 8
            ? 0.014 + idleRough * 0.026
            : engineType === 4 || engineType === 7
            ? 0.010 + idleRough * 0.022
            : engineType === 5 || dieselMode
            ? 0.011 + idleRough * 0.024 + this.coldKnockSmooth * 0.026
            : engineType === 11
            ? 0.0018 + idleRough * 0.0025
            : engineType === 1 || engineType === 6 || engineType === 12
            ? 0.0032 + idleRough * 0.0048
            : (0.0055 + idleRough * 0.011) * (1 - 0.30 * balanceShafts);
        const jitterDepth = baseJitter + this.roughnessSmooth * (0.045 + idleRough * 0.14);
        this.cylJitterTarget = 1 + this.nextRand() * jitterDepth;
      }
      // Decay blowdown envelope synced dynamically to crank speed so low RPM thumps and high RPM sings seamlessly
      const fireDecayRate = Math.min(260, 28 + crankHz * 2.4);
      this.fireEnv *= Math.exp(-fireDecayRate * invSr);
      this.cylJitter += (this.cylJitterTarget - this.cylJitter) * 0.06;

      const p = this.phase;
      let combustSample = 0;
      let turboLayer = 0;

      if (engineType === 1) {
        // Inline-6: 2JZ-GTE Twin-Turbo OR S54 ITB NA Inline-6
        sampleOrderTable(RPM_TABLE_I6, scaledRpm, orders);
        const itbBoost = itbMode ? 1.25 : 1.0;
        const o15 = orders[0] * (0.85 + this.loadSmooth * 0.35);
        const o3 = orders[1];
        const o45 = orders[2] * (0.75 + this.loadSmooth * 0.4) * (itbMode ? 1.35 : 1.0);
        const o6 = orders[3] * (0.9 + this.throttleSmooth * 0.25) * itbBoost;
        const o75 = orders[4] * (0.65 + this.loadSmooth * 0.5);
        const o9 = orders[5] * (0.8 + this.throttleSmooth * 0.35) * itbBoost;
        const o12 = orders[6] * (0.7 + this.throttleSmooth * 0.45) * (itbMode ? 1.45 : 1.0);

        const rawI6 =
          o15 * Math.sin(1.5 * p + 0.1) +
          o3 * Math.sin(3 * p + 0.14) +
          o45 * Math.sin(4.5 * p + 0.42) +
          o6 * Math.sin(6 * p + 0.30) +
          o75 * Math.sin(7.5 * p + 0.65) +
          o9 * Math.sin(9 * p + 0.52) +
          o12 * Math.sin(12 * p + 0.88) +
          (0.08 + this.throttleSmooth * 0.14 + rpmNorm * 0.14) * (itbMode ? 1.5 : 1.0) * Math.sin(15 * p + 0.25) +
          (0.04 + this.throttleSmooth * 0.09 + rpmNorm * 0.10) * (itbMode ? 1.7 : 0.9) * Math.sin(18 * p + 0.68);

        // Asymmetric blowdown pressure snap eliminates smooth organ/vacuum tone
        const pulseAmt = 0.22 + this.loadSmooth * 0.24 + (itbMode ? 0.14 : 0);
        const pulsedI6 = rawI6 * (0.82 + this.fireEnv * pulseAmt) + 0.18 * rawI6 * rawI6;
        const white = this.nextRand();
        if (itbMode) {
          // BMW E46 M3 S54: metallic rasp + 6 Individual Throttle Bodies intake honk
          const vanos = Math.max(0, Math.min(1, (scaledRpm - 3400) / 800));
          const satDrive = 0.96 + this.loadSmooth * 0.72 + vanos * 0.48;
          const shapedS54 = Math.tanh(pulsedI6 * satDrive) * 0.42;
          const s54Depth = this.applyExhaustDepth(
            shapedS54,
            invSr,
            340 + rpmNorm * 380,
            1350 + rpmNorm * 2200,
            0.40,
            0.28,
            0.16
          );
          const baseLevel = (0.30 + rpmNorm * 0.31 + this.loadSmooth * 0.18) * (1 - this.dfcoSmooth * 0.36);
          combustSample = s54Depth * baseLevel;

          this.pinkAirState += (white - this.pinkAirState) * 0.20;
          const itbFreq = 460 + rpmNorm * 820 + this.throttleSmooth * 340;
          const fIn = Math.min(0.52, 2 * Math.sin(Math.PI * itbFreq * invSr));
          this.intakeSvfLow += fIn * this.intakeSvfBand;
          const hpIn = this.pinkAirState * 1.55 - this.intakeSvfLow - 0.36 * this.intakeSvfBand;
          this.intakeSvfBand += fIn * hpIn;
          combustSample +=
            this.intakeSvfBand *
            (1 - this.dfcoSmooth * 0.92) *
            Math.pow(this.throttleSmooth, 0.70) *
            (0.11 + rpmNorm * 0.16);
        } else {
          // 2JZ-GTE Twin Turbo: iron-block straight-six chest + metallic boost edge
          const vvti = Math.max(0, Math.min(1, (scaledRpm - 3800) / 700));
          const posBoostNorm = Math.max(0, Math.min(1, this.boostSmooth / 14.5));
          const satDrive = 0.92 + this.loadSmooth * 0.65 + vvti * 0.42 + posBoostNorm * 0.34;
          const shapedI6 = Math.tanh(pulsedI6 * satDrive) * 0.49;
          const jzDepth = this.applyExhaustDepth(
            shapedI6,
            invSr,
            155 + rpmNorm * 240,
            1050 + rpmNorm * 1850 + posBoostNorm * 450,
            0.46,
            0.34,
            0.24
          );
          const surgeDuck = 1 - Math.min(0.28, this.flutterSmooth * 0.30);
          const baseI6Level =
            (0.32 + rpmNorm * 0.34 + this.loadSmooth * 0.19 + posBoostNorm * 0.11) *
            (1 - this.dfcoSmooth * 0.38) *
            surgeDuck;
          combustSample = jzDepth * baseI6Level;
          turboLayer = this.synthPetrolTurboLayer(white, invSr, TWO_PI, 14.5, turboStyle);
        }
      } else if (engineType === 2 || dieselMode) {
        // Diesel Combustion + High-Compression Injection Clatter + Smooth VNT / VGT Turbo Whoosh
        const isV8D = engineType === 5;
        const maxRefPsi = isV8D ? 32.0 : 18.5;
        const dieselBase = isV8D
          ? (0.56 + this.loadSmooth * 0.20) * Math.sin(2 * p + 0.08) +
            (0.28 + this.loadSmooth * 0.12) * Math.sin(p + 0.12) +
            0.24 * Math.sin(3 * p + 0.30) +
            1.0 * Math.sin(4 * p + 0.14) +
            (0.36 + this.loadSmooth * 0.20) * Math.sin(6 * p + 0.38) +
            (0.38 + rpmNorm * 0.20) * Math.sin(8 * p + 0.28) +
            (0.12 + this.throttleSmooth * 0.12) * Math.sin(12 * p + 0.62)
          : (0.36 + this.loadSmooth * 0.16) * Math.sin(p + 0.08) +
            1.0 * Math.sin(2 * p + 0.14) +
            (0.14 + this.coldKnockSmooth * 0.12) * Math.sin(3 * p + 0.32) +
            (0.42 + this.loadSmooth * 0.24) * Math.sin(4 * p + 0.26) +
            (0.10 + this.coldKnockSmooth * 0.08) * Math.sin(5 * p + 0.55) +
            (0.24 + rpmNorm * 0.14) * Math.sin(6 * p + 0.48) +
            (0.14 + this.throttleSmooth * 0.12) * Math.sin(8 * p + 0.72);

        const dieselSat = 0.96 + this.loadSmooth * 0.62 + this.coldKnockSmooth * 0.36;
        const pulsedDiesel = dieselBase * (0.78 + this.fireEnv * (0.34 + this.loadSmooth * 0.22)) + 0.16 * dieselBase * dieselBase;
        const shapedDieselBottom = Math.tanh(pulsedDiesel * dieselSat) * (isV8D ? 0.53 : 0.48);

        const pulsesPerRev = isV8D ? 4 : 2;
        const pFire = (pulsesPerRev * p) % TWO_PI;
        const duty = 0.24;
        const tPulse = pFire / (TWO_PI * duty);
        const knockSpike =
          tPulse < 1 ? Math.pow(Math.sin(Math.PI * tPulse), 2) * (1 - tPulse * 0.45) : 0;

        const pilotPos = pFire / (TWO_PI * 0.10);
        const pilotSpike =
          pilotPos > 0.02 && pilotPos < 0.9 ? Math.sin(Math.PI * pilotPos) * 0.40 : 0;

        const whiteD = this.nextRand();
        const knockExciter =
          (knockSpike * 0.85 + pilotSpike * 0.34 + whiteD * (0.20 + knockSpike * 1.05)) *
          (1 - this.dfcoSmooth * 0.80);

        const fD1 = (isV8D ? 420 : 520) + rpmNorm * 240 + this.loadSmooth * 150;
        const f1D = Math.min(0.75, 2 * Math.sin(Math.PI * fD1 * invSr));
        this.dieselClatterLow1 += f1D * this.dieselClatterBand1;
        const hpD1 = knockExciter - this.dieselClatterLow1 - 0.22 * this.dieselClatterBand1;
        this.dieselClatterBand1 += f1D * hpD1;

        const fD2 = (isV8D ? 1580 : 1840) + rpmNorm * 480 + this.coldKnockSmooth * 280;
        const f2D = Math.min(0.75, 2 * Math.sin(Math.PI * fD2 * invSr));
        this.dieselClatterLow2 += f2D * this.dieselClatterBand2;
        const hpD2 = knockExciter - this.dieselClatterLow2 - 0.28 * this.dieselClatterBand2;
        this.dieselClatterBand2 += f2D * hpD2;

        const clatterAmt =
          (0.46 + this.coldKnockSmooth * 0.65 + this.loadSmooth * 0.30) *
          (1 - this.dfcoSmooth * 0.74) *
          (0.95 - rpmNorm * 0.20);

        const clatterSample =
          Math.tanh(this.dieselClatterBand1 * 2.1 + this.dieselClatterBand2 * (1.35 + this.coldKnockSmooth * 0.8)) *
          (isV8D ? 0.27 : 0.29) *
          clatterAmt;

        const dieselDepth = this.applyExhaustDepth(
          shapedDieselBottom,
          invSr,
          isV8D ? 105 + rpmNorm * 130 : 128 + rpmNorm * 155,
          isV8D ? 680 + rpmNorm * 950 : 760 + rpmNorm * 1100,
          0.48,
          0.32,
          isV8D ? 0.36 : 0.26
        );
        const dieselBaseLevel =
          (0.35 + rpmNorm * 0.28 + this.loadSmooth * 0.18) * (1 - this.dfcoSmooth * 0.42);
        combustSample = dieselDepth * dieselBaseLevel + clatterSample;

        // Silky Diesel VGT / VNT Turbo Jet-Whistle + Smooth Pressurized Boost WHOOOOSH (Zero Stututu!)
        const posBoostDiesel = Math.max(0, Math.min(1, this.boostSmooth / maxRefPsi));
        const vntHz = (isV8D ? 1320 : 1820) + this.spoolSmooth * (isV8D ? 4200 : 4100) + posBoostDiesel * 820;
        this.dieselVntPhase = (this.dieselVntPhase + TWO_PI * vntHz * invSr) % TWO_PI;
        const vntWhistle =
          (Math.sin(this.dieselVntPhase) * 0.84 + Math.sin(this.dieselVntPhase * 2) * 0.08) *
          Math.pow(this.spoolSmooth, 0.92) *
          ((isV8D ? 0.044 : 0.030) + this.throttleSmooth * (isV8D ? 0.105 : 0.075) + posBoostDiesel * 0.06) *
          (1 - this.dfcoSmooth * 0.35);

        // Pink-weighted 2-stage smooth pressurized air whoosh on boost AND smooth VGT vane exhale on lift
        this.dieselWhooshLp += (whiteD - this.dieselWhooshLp) * 0.13;
        const smoothAirSource = this.dieselWhooshLp * 1.85;
        const airCenterHz =
          (isV8D ? 400 : 540) +
          this.spoolSmooth * (isV8D ? 600 : 780) +
          this.flutterSmooth * (isV8D ? 260 : 360);
        const fAir = Math.min(0.50, 2 * Math.sin(Math.PI * airCenterHz * invSr));
        this.intakeSvfLow += fAir * this.intakeSvfBand;
        const hpAir = smoothAirSource - this.intakeSvfLow - 0.64 * this.intakeSvfBand; // Low-Q smooth wide airflow
        this.intakeSvfBand += fAir * hpAir;

        const airWhooshBoost =
          Math.pow(this.spoolSmooth, 1.05) *
          (0.14 + this.throttleSmooth * 0.34 + posBoostDiesel * 0.22) *
          (1 - this.dfcoSmooth * 0.55);
        const airWhooshExhale =
          Math.pow(this.flutterSmooth, 0.92) * (isV8D ? 0.36 : 0.26);

        turboLayer = vntWhistle + this.intakeSvfBand * (airWhooshBoost + airWhooshExhale);
      } else if (engineType === 3) {
        // Honda B16B (EK9 Civic Type R) / F20C (S2000) DOHC VTEC High-Revving I4 (zero white-noise whoosh)
        sampleOrderTable(RPM_TABLE_VTEC, scaledRpm, orders);
        const vtecGain = 1 + this.vtecSmooth * 0.58;
        const o1 = orders[0];
        const o2 = orders[1];
        const o3 = orders[2] * (0.72 + this.loadSmooth * 0.36);
        const o4 = orders[3] * (0.85 + this.vtecSmooth * 0.52 + this.throttleSmooth * 0.22);
        const o6 = orders[4] * vtecGain * (0.85 + this.loadSmooth * 0.30);
        const o8 = orders[5] * vtecGain * (0.82 + this.throttleSmooth * 0.34);
        const o10 = orders[6] * (0.72 + this.vtecSmooth * 0.85);
        const o12 = (0.04 + this.vtecSmooth * 0.16) * (0.7 + this.throttleSmooth * 0.5);

        const rawVtec =
          o1 * Math.sin(p + 0.06) +
          o2 * Math.sin(2 * p + 0.14) +
          o3 * Math.sin(3 * p + 0.35) +
          o4 * Math.sin(4 * p + 0.28) +
          o6 * Math.sin(6 * p + 0.52) +
          o8 * Math.sin(8 * p + 0.72) +
          o10 * Math.sin(10 * p + 0.90) +
          o12 * Math.sin(12 * p + 0.45) +
          (0.06 + this.vtecSmooth * 0.22) * Math.sin(14 * p + 0.22) +
          (0.03 + this.vtecSmooth * 0.15) * Math.sin(16 * p + 0.68);

        const pulsedVtec = rawVtec * (0.80 + this.fireEnv * (0.28 + this.loadSmooth * 0.22 + this.vtecSmooth * 0.16)) + 0.20 * rawVtec * rawVtec;
        const satDrive = 0.88 + this.loadSmooth * 0.58 + this.vtecSmooth * 0.56;
        const shapedVtec = Math.tanh(pulsedVtec * satDrive) * 0.52;
        const vtecDepth = this.applyExhaustDepth(
          shapedVtec,
          invSr,
          240 + rpmNorm * 420 + this.vtecSmooth * 180,
          1150 + rpmNorm * 2200 + this.vtecSmooth * 900,
          0.38,
          0.38,
          0.18
        );
        const baseLevel =
          (0.32 + rpmNorm * 0.35 + this.loadSmooth * 0.19 + this.vtecSmooth * 0.16) *
          (1 - this.dfcoSmooth * 0.38);
        combustSample = vtecDepth * baseLevel;
        turboLayer = 0;
      } else if (engineType === 4) {
        // Cross-Plane V8 Petrol: heavyV8 = Mustang Coyote 5.0L (deep, chesty, heavy, warm) vs AMG M156 6.2L (crisper bark)
        sampleOrderTable(RPM_TABLE_V8, scaledRpm, orders);
        const v8Chug = Math.max(0.25, 1 - rpmNorm * 0.65);
        const subChest = (heavyV8 ? 0.30 : 0.16) * v8Chug;
        const o1 = orders[0] * (heavyV8 ? 1.15 : 0.85) * (0.85 + v8Chug * 0.45);
        const o2 = orders[1] * (heavyV8 ? 1.25 : 0.95) * (0.9 + this.loadSmooth * 0.35);
        const o3 = orders[2] * (0.8 + v8Chug * 0.4 + this.loadSmooth * 0.25);
        const o4 = orders[3];
        const o6 = orders[4] * (heavyV8 ? 0.62 : 0.95) * (0.85 + this.throttleSmooth * 0.32);
        const o8 = orders[5] * (heavyV8 ? 0.42 : 0.90) * (0.85 + this.loadSmooth * 0.35);
        const o12 = orders[6] * (heavyV8 ? 0.24 : 0.82) * (0.7 + this.throttleSmooth * 0.4);

        const rawV8 =
          subChest * Math.sin(0.5 * p + 0.08) +
          o1 * Math.sin(p + 0.12) +
          o2 * Math.sin(2 * p + 0.44) +
          o3 * Math.sin(3 * p + 0.86) +
          o4 * Math.sin(4 * p + 0.16) +
          o6 * Math.sin(6 * p + 0.52) +
          o8 * Math.sin(8 * p + 0.34) +
          o12 * Math.sin(12 * p + 0.72) +
          (heavyV8 ? 0.12 : 0.22 + this.throttleSmooth * 0.18) * Math.sin(16 * p + 0.38);

        // Authentic cross-plane V8 bank-firing chug + asymmetric exhaust wave
        const v8Pulse = this.fireBankGain * (0.76 + this.fireEnv * (0.36 + this.loadSmooth * 0.26));
        const pulsedV8 = rawV8 * v8Pulse + (heavyV8 ? 0.16 : 0.20) * rawV8 * rawV8;
        const satDrive = heavyV8
          ? 0.84 + this.loadSmooth * 0.55 + rpmNorm * 0.24
          : 0.96 + this.loadSmooth * 0.68 + rpmNorm * 0.32;
        const shapedV8 = Math.tanh(pulsedV8 * satDrive) * (heavyV8 ? 0.52 : 0.45);

        // Open muffler chest lowpass + dual-exhaust pipe throat so V8 roars with zero muffled vacuum feel
        const chestCutHz = heavyV8
          ? 560 + rpmNorm * 1050 + this.throttleSmooth * 420
          : 780 + rpmNorm * 1350 + this.throttleSmooth * 520;
        const v8Alpha = Math.min(0.68, TWO_PI * chestCutHz * invSr);
        this.v8Lp1 += (shapedV8 - this.v8Lp1) * v8Alpha;
        this.v8Lp2 += (this.v8Lp1 - this.v8Lp2) * v8Alpha;
        const warmBody = heavyV8 ? this.v8Lp1 * 0.55 + shapedV8 * 0.45 : this.v8Lp1 * 0.38 + shapedV8 * 0.62;
        const v8Depth = this.applyExhaustDepth(
          warmBody,
          invSr,
          heavyV8 ? 112 + rpmNorm * 145 : 158 + rpmNorm * 220,
          chestCutHz + 320,
          0.44,
          heavyV8 ? 0.36 : 0.42,
          heavyV8 ? 0.38 : 0.28
        );

        const burble =
          this.dfcoSmooth > 0.2 && scaledRpm > 1450
            ? this.dfcoSmooth * 0.085 * (0.5 + 0.5 * Math.sin(0.5 * p) * Math.cos(1.5 * p))
            : 0;
        const baseLevel =
          (0.36 + rpmNorm * 0.32 + this.loadSmooth * 0.22) * (1 - this.dfcoSmooth * 0.30) + burble;
        combustSample = v8Depth * baseLevel;
      } else if (engineType === 6) {
        // GT-R R35 VR38DETT 3.8L V6 Twin Turbo
        sampleOrderTable(RPM_TABLE_V6, scaledRpm, orders);
        const o15 = orders[0] * (0.85 + this.loadSmooth * 0.3);
        const o3 = orders[1];
        const o45 = orders[2] * (0.85 + this.loadSmooth * 0.35);
        const o6 = orders[3] * (0.9 + this.throttleSmooth * 0.28);
        const o75 = orders[4] * (0.75 + this.loadSmooth * 0.4);
        const o9 = orders[5] * (0.85 + this.throttleSmooth * 0.38);
        const o12 = orders[6] * (0.75 + this.throttleSmooth * 0.42);

        const rawV6 =
          o15 * Math.sin(1.5 * p + 0.22) +
          o3 * Math.sin(3 * p + 0.14) +
          o45 * Math.sin(4.5 * p + 0.56) +
          o6 * Math.sin(6 * p + 0.32) +
          o75 * Math.sin(7.5 * p + 0.74) +
          o9 * Math.sin(9 * p + 0.48) +
          o12 * Math.sin(12 * p + 0.84) +
          (0.10 + this.throttleSmooth * 0.16 + rpmNorm * 0.16) * Math.sin(15 * p + 0.30);

        const posBoostNorm = Math.max(0, Math.min(1, this.boostSmooth / 16.5));
        const pulsedV6 = rawV6 * (0.80 + this.fireEnv * (0.26 + this.loadSmooth * 0.24)) + 0.18 * rawV6 * rawV6;
        const satDrive = 0.96 + this.loadSmooth * 0.65 + posBoostNorm * 0.36;
        const shapedV6 = Math.tanh(pulsedV6 * satDrive) * 0.50;
        const v6Depth = this.applyExhaustDepth(
          shapedV6,
          invSr,
          175 + rpmNorm * 260,
          1100 + rpmNorm * 1950 + posBoostNorm * 450,
          0.42,
          0.36,
          0.22
        );
        const baseLevel =
          (0.32 + rpmNorm * 0.33 + this.loadSmooth * 0.20 + posBoostNorm * 0.11) *
          (1 - this.dfcoSmooth * 0.36);
        combustSample = v6Depth * baseLevel;
        turboLayer = this.synthPetrolTurboLayer(this.nextRand(), invSr, TWO_PI, 16.5, turboStyle);
      } else if (engineType === 7) {
        // Subaru WRX STI EJ257 Unequal-Length Header Boxer Flat-4 Turbo + Atmospheric BOV
        const posBoostNorm = Math.max(0, Math.min(1, this.boostSmooth / 14.7));
        const rumbleBias = Math.max(0.38, 1 - rpmNorm * 0.42);
        const rawBoxer =
          (0.42 * rumbleBias) * Math.sin(0.5 * p + 0.18) +
          (0.84 * rumbleBias + 0.20 * this.loadSmooth) * Math.sin(p + 0.05) +
          1.0 * Math.sin(2 * p + 0.62) +
          (0.44 * rumbleBias + 0.22 * this.throttleSmooth) * Math.sin(3 * p + 1.15) +
          (0.48 + this.loadSmooth * 0.28) * Math.sin(4 * p + 0.28) +
          0.20 * Math.sin(5 * p + 0.88) +
          (0.28 + rpmNorm * 0.20) * Math.sin(6 * p + 0.52) +
          (0.18 + this.throttleSmooth * 0.18) * Math.sin(8 * p + 0.78) +
          (0.10 + this.throttleSmooth * 0.12) * Math.sin(10 * p + 0.34);

        const pulsedBoxer = rawBoxer * this.fireBankGain * (0.76 + this.fireEnv * (0.34 + this.loadSmooth * 0.24)) + 0.18 * rawBoxer * rawBoxer;
        const satDrive = 0.96 + this.loadSmooth * 0.64 + posBoostNorm * 0.32;
        const shapedBoxer = Math.tanh(pulsedBoxer * satDrive) * 0.52;
        const boxerDepth = this.applyExhaustDepth(
          shapedBoxer,
          invSr,
          122 + rpmNorm * 165,
          820 + rpmNorm * 1450 + posBoostNorm * 350,
          0.42,
          0.38,
          0.34
        );
        const baseLevel =
          (0.34 + rpmNorm * 0.31 + this.loadSmooth * 0.20 + posBoostNorm * 0.10) *
          (1 - this.dfcoSmooth * 0.38);
        combustSample = boxerDepth * baseLevel;
        turboLayer = this.synthPetrolTurboLayer(this.nextRand(), invSr, TWO_PI, 14.7, turboStyle);
      } else if (engineType === 8) {
        // Mazda RX-7 FD3S 13B-REW Twin-Rotor Wankel: Authentic 5.7 Hz pulsing "BRAP-BRAP-BRAP" + hollow 145/205/415 Hz rotary reed throat -> 9,000 RPM scream
        const posBoostNorm = Math.max(0, Math.min(1, this.boostSmooth / 12.5));
        const revThrottleGate = Math.max(0, 1 - this.throttleSmooth * 2.1);
        const idleLope = Math.max(0, Math.min(1, (2200 - scaledRpm) / 1320)) * (0.28 + 0.72 * revThrottleGate);
        const decelBrap = this.dfcoSmooth * Math.max(0, Math.min(1, (3800 - scaledRpm) / 2200)) * 0.60;
        const brapAmount = Math.min(1, idleLope + decelBrap * (1 - idleLope));

        // Measured 5.71 Hz (0.175s) rotary idle pulse grouped by 1.90 Hz 3-beat breathing swell
        const brapRateHz = 5.71 + Math.max(0, (scaledRpm - 860) / 1400) * 3.4;
        this.rotaryBrapPhase = (this.rotaryBrapPhase + TWO_PI * brapRateHz * invSr) % TWO_PI;
        this.rotarySubPhase = (this.rotarySubPhase + TWO_PI * (brapRateHz / 3.0) * invSr) % TWO_PI;

        const bPos = this.rotaryBrapPhase / TWO_PI;
        // Swelling brap wave (gradual climb peaking around ~0.48 then dipping cleanly around 0.88..1.0)
        const swell = bPos < 0.48
          ? 0.5 - 0.5 * Math.cos((bPos / 0.48) * Math.PI)
          : bPos < 0.84
          ? 0.5 + 0.5 * Math.cos(((bPos - 0.48) / 0.36) * Math.PI * 0.65)
          : Math.max(0, (1.0 - bPos) / 0.16) * 0.28;
        const subGroup = 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(this.rotarySubPhase));
        const brapEnv = Math.min(1.12, swell * subGroup * 1.08);

        // Deep rhythmic valley -> bright barking crest
        const brapMod = (1 - brapAmount * 0.68) + brapAmount * 1.28 * brapEnv;
        const revBlend = 1 - brapAmount;
        const upperBurst = brapAmount * Math.pow(brapEnv, 0.85);

        // Matched to real RX-7 brap FFT: 75 Hz chest + 145 Hz octave + 205 Hz hollow throat + 280/345/415 Hz reed bark at idle,
        // morphing into howling 3p / 6p / 9p / 12p / 15p / 18p Wankel scream on throttle & RPM
        const rawRotary =
          (0.24 * brapAmount + 0.10 * revBlend) * Math.sin(2 * p + 0.22) +
          (0.18 * brapAmount + 0.88 * revBlend) * Math.sin(3 * p + 0.10) +
          0.38 * brapAmount * Math.sin(4 * p + 0.32) +
          (0.86 * brapAmount + 0.14 * revBlend) * Math.sin(5 * p + 0.18) +
          (0.60 + this.throttleSmooth * 0.24 + revBlend * 0.28) * Math.sin(6 * p + 0.30) +
          (0.16 * brapAmount + 0.52 * (revBlend + rpmNorm * 0.48)) * Math.sin(9 * p + 0.50) +
          (0.26 * brapAmount + 0.12 * revBlend) * Math.sin(10 * p + 0.44) +
          (0.18 * brapAmount + (0.34 + rpmNorm * 0.34) * revBlend) * Math.sin(12 * p + 0.70) +
          (0.36 * brapAmount + 0.16 * upperBurst + 0.14 * revBlend) * Math.sin(14 * p + 0.40) +
          (0.28 * brapAmount + (0.24 + rpmNorm * 0.30) * revBlend) * Math.sin(15 * p + 0.86) +
          (0.22 * upperBurst + (0.14 + rpmNorm * 0.24) * revBlend) * Math.sin(18 * p + 0.62) +
          0.16 * upperBurst * Math.sin(21 * p + 0.25) +
          0.14 * upperBurst * Math.sin(24 * p + 0.52) +
          (0.22 * upperBurst + 0.08 * rpmNorm * revBlend) * Math.sin(29 * p + 0.38);

        // Asymmetric chamber warmth preserves characteristic even-order Wankel pulse without harsh clipping
        const satDrive = 0.68 + this.loadSmooth * 0.46 + posBoostNorm * 0.22 + upperBurst * 0.28;
        const asym = rawRotary * satDrive + 0.14 * rawRotary * rawRotary;
        const shapedRotary = Math.tanh(asym) * 0.52 * brapMod;

        // Focused breathy rotor port puff around 175-340 Hz
        const whiteR = this.nextRand();
        this.pinkAirState += (whiteR - this.pinkAirState) * 0.20;
        const puffHz = 175 + brapEnv * 155 + rpmNorm * 210;
        const fBark = Math.min(0.45, 2 * Math.sin(Math.PI * puffHz * invSr));
        this.rotaryBarkLow += fBark * this.rotaryBarkBand;
        this.rotaryBarkBand += fBark * (this.pinkAirState * 1.45 - this.rotaryBarkLow - 0.56 * this.rotaryBarkBand);
        const brapPuff = this.rotaryBarkBand * brapAmount * brapEnv * 0.16;

        // Open rotary exhaust low-pass (640-1080 Hz articulate brap bite at idle -> 4,000+ Hz scream on rev)
        const openRatio = Math.max(revBlend, Math.min(1, rpmNorm * 1.15 + this.throttleSmooth * 0.85));
        const rotaryCutHz = Math.min(
          4200,
          640 +
            upperBurst * 440 +
            Math.pow(openRatio, 1.25) * 2850 +
            posBoostNorm * 450 +
            this.exhaustBarkSmooth * 380
        );
        const rotAlpha = Math.min(0.65, TWO_PI * rotaryCutHz * invSr);
        this.rotaryExhLp1 += (shapedRotary - this.rotaryExhLp1) * rotAlpha;
        this.rotaryExhLp2 += (this.rotaryExhLp1 - this.rotaryExhLp2) * rotAlpha;
        const rotaryBody = this.rotaryExhLp2 * (0.64 - openRatio * 0.28) + shapedRotary * (0.36 + openRatio * 0.28);

        // Signature hollow 202-320 Hz rotary tailpipe throat resonance
        const pipeHz = 202 + rpmNorm * 115;
        const fPipe = Math.min(0.38, 2 * Math.sin(Math.PI * pipeHz * invSr));
        this.rotaryPipeLow += fPipe * this.rotaryPipeBand;
        this.rotaryPipeBand += fPipe * (rotaryBody - this.rotaryPipeLow - 0.42 * this.rotaryPipeBand);

        const baseLevel =
          (0.36 + rpmNorm * 0.30 + this.loadSmooth * 0.16 + posBoostNorm * 0.08) *
          (1 - this.dfcoSmooth * 0.32);
        combustSample = (rotaryBody + this.rotaryPipeBand * (0.42 - openRatio * 0.16)) * baseLevel + brapPuff;
        turboLayer = this.synthPetrolTurboLayer(whiteR, invSr, TWO_PI, 12.5, turboStyle);
      } else if (engineType === 10) {
        // Toyota Corolla 1.3 XLi (2NZ-FE DOHC VVT-i): silky, warm, creamy 4-cyl hum matched to real 2NZ-FE audio (zero whoosh, zero harsh clipping)
        sampleOrderTable(RPM_TABLE_2NZ_I4, scaledRpm, orders);
        const o1 = orders[0] * (0.90 + this.loadSmooth * 0.20);
        const o2 = orders[1];
        const o3 = orders[2] * (0.75 + this.loadSmooth * 0.25);
        const o4 = orders[3] * (0.92 + this.throttleSmooth * 0.22 + this.loadSmooth * 0.14);
        const o5 = orders[4];
        const o6 = orders[5] * (0.85 + this.throttleSmooth * 0.26);
        const o8 = orders[6] * (0.75 + this.throttleSmooth * 0.28);

        const raw2NZ =
          o1 * Math.sin(p + 0.06) +
          o2 * Math.sin(2 * p + 0.12) +
          o3 * Math.sin(3 * p + 0.36) +
          o4 * Math.sin(4 * p + 0.28) +
          o5 * Math.sin(5 * p + 0.65) +
          o6 * Math.sin(6 * p + 0.50) +
          o8 * Math.sin(8 * p + 0.78) +
          (0.06 + this.throttleSmooth * 0.10) * Math.sin(10 * p + 0.42);

        const vvti = Math.max(0, Math.min(1, (scaledRpm - 3850) / 650));
        const pulsed2NZ = raw2NZ * (0.82 + this.fireEnv * (0.24 + this.loadSmooth * 0.18)) + 0.12 * raw2NZ * raw2NZ;
        const satDrive = 0.68 + this.loadSmooth * 0.40 + vvti * 0.24;
        const shaped2NZ = Math.tanh(pulsed2NZ * satDrive) * 0.54;

        // Open OEM Corolla acoustic muffler + low exhaust body resonance (118-240 Hz)
        const exhBodyCutHz = 520 + rpmNorm * 980 + this.throttleSmooth * 280;
        const exhAlpha = Math.min(0.62, TWO_PI * exhBodyCutHz * invSr);
        this.corollaExhLp1 += (shaped2NZ - this.corollaExhLp1) * exhAlpha;
        this.corollaExhLp2 += (this.corollaExhLp1 - this.corollaExhLp2) * exhAlpha;
        const mufflerBody = this.corollaExhLp1 * 0.54 + shaped2NZ * 0.46;

        const exhResHz = 118 + rpmNorm * 115;
        const fExhRes = Math.min(0.38, 2 * Math.sin(Math.PI * exhResHz * invSr));
        this.corollaExhResLow += fExhRes * this.corollaExhResBand;
        this.corollaExhResBand += fExhRes * (mufflerBody - this.corollaExhResLow - 0.52 * this.corollaExhResBand);

        const baseLevel =
          (0.33 + rpmNorm * 0.32 + this.loadSmooth * 0.19 + vvti * 0.08) *
          (1 - this.dfcoSmooth * 0.40);
        combustSample = (mufflerBody + this.corollaExhResBand * 0.28) * baseLevel;
      } else if (engineType === 11) {
        // Lexus LFA (1LR-GUE 4.8L 72° V10) — Yamaha acoustic titanium shriek!
        // Dominant 5th & 10th crank orders + odd 2.5/7.5 V10 howling sidebands
        const shriek = Math.max(0, Math.min(1, (scaledRpm - 3800) / 4800));
        const loadAmt = this.loadSmooth;
        const rawV10 =
          (0.18 + 0.12 * loadAmt) * Math.sin(2.5 * p + 0.15) +
          (0.95 + 0.35 * loadAmt) * Math.sin(5 * p) +
          (0.58 + 0.42 * shriek) * Math.sin(10 * p + 0.4) +
          (0.32 + 0.38 * shriek) * Math.sin(7.5 * p + 0.72) +
          (0.24 + 0.34 * shriek) * Math.sin(15 * p + 1.05) +
          (0.12 + 0.20 * shriek) * Math.sin(20 * p + 0.25) +
          0.16 * Math.sin(2 * p + 0.3);
        const satDrive = 0.72 + loadAmt * 0.55 + shriek * 0.65;
        const shapedV10 = Math.tanh(rawV10 * satDrive) * 0.56;
        // Equal-length titanium exhaust pipe harmonic shimmer
        const tiCut = 620 + rpmNorm * 1480 + shriek * 1200;
        const tiAlpha = Math.min(0.68, TWO_PI * tiCut * invSr);
        this.corollaExhLp1 += (shapedV10 - this.corollaExhLp1) * tiAlpha;
        const tiBody = shapedV10 * (0.62 + shriek * 0.32) + this.corollaExhLp1 * 0.38;
        const baseLevel =
          (0.32 + rpmNorm * 0.36 + loadAmt * 0.20 + shriek * 0.14) *
          (1 - this.dfcoSmooth * 0.30);
        combustSample = tiBody * baseLevel;
      } else if (engineType === 12) {
        // Ferrari 812 Superfast (F140GA 6.5L 65° V12) — symphonic Maranello crescendo with deep low-RPM chest & razor-sharp high-order shriek!
        const howl = Math.max(0, Math.min(1, (scaledRpm - 3200) / 5200));
        const loadAmt = this.loadSmooth;
        const rawV12 =
          (0.24 + 0.14 * (1 - howl)) * Math.sin(1.5 * p + 0.12) +
          (0.34 + 0.20 * (1 - howl)) * Math.sin(3 * p + 0.08) +
          (0.98 + 0.34 * loadAmt) * Math.sin(6 * p) +
          (0.42 + 0.36 * howl) * Math.sin(9 * p + 0.52) +
          (0.68 + 0.48 * howl) * Math.sin(12 * p + 0.32) +
          (0.26 + 0.36 * howl) * Math.sin(15 * p + 0.84) +
          (0.42 + 0.46 * howl) * Math.sin(18 * p + 0.68) +
          (0.20 + 0.30 * howl) * Math.sin(24 * p + 1.08) +
          (0.10 + 0.18 * howl) * Math.sin(30 * p + 0.26);
        const pulsedV12 = rawV12 * (0.84 + this.fireEnv * (0.18 + loadAmt * 0.16 + howl * 0.12)) + 0.16 * rawV12 * rawV12;
        const satDrive = 0.78 + loadAmt * 0.62 + howl * 0.72;
        const shapedV12 = Math.tanh(pulsedV12 * satDrive) * 0.44;
        // Equal-length Maranello 6-into-1 stainless header shimmer
        const v12Cut = 660 + rpmNorm * 1650 + howl * 1450;
        const v12Alpha = Math.min(0.72, TWO_PI * v12Cut * invSr);
        this.v12ExhLp += (shapedV12 - this.v12ExhLp) * v12Alpha;
        const v12Body = shapedV12 * (0.64 + howl * 0.30) + this.v12ExhLp * 0.36;
        const v12Depth = this.applyExhaustDepth(
          v12Body,
          invSr,
          280 + rpmNorm * 420 + howl * 240,
          v12Cut + 350,
          0.40,
          0.24,
          0.16
        );
        const baseLevel =
          (0.28 + rpmNorm * 0.27 + loadAmt * 0.15 + howl * 0.11) *
          (1 - this.dfcoSmooth * 0.28);
        combustSample = v12Depth * baseLevel;
      } else if (engineType === 13) {
        // Heavy Commercial Semi-Truck Turbo-Diesel (12.4–16.4L I6 & Scania V8!)
        const isScaniaV8 = cylinders >= 8;
        const loadAmt = this.loadSmooth;
        const tRpm = Math.max(400, Math.min(2600, scaledRpm));
        const truckNorm = Math.max(0, Math.min(1.2, (tRpm - 500) / 1700));
        // Massive deep low-order chest + characteristic open-stack pulse
        const rawTruck = isScaniaV8
          ? (0.98 + 0.36 * loadAmt) * Math.sin(4 * p) +
            (0.62 + 0.32 * loadAmt) * Math.sin(2 * p + 0.35) +
            (0.46 + 0.28 * loadAmt) * Math.sin(1.5 * p + 0.9) +
            (0.36 + 0.26 * loadAmt) * Math.sin(6 * p + 0.4) +
            (0.28 + 0.30 * loadAmt) * Math.sin(8 * p + 1.1) +
            (0.20 + 0.24 * this.throttleSmooth) * Math.sin(3 * p + 0.5)
          : (0.95 + 0.38 * loadAmt) * Math.sin(3 * p) +
            (0.66 + 0.28 * loadAmt) * Math.sin(1.5 * p + 0.22) +
            (0.44 + 0.26 * loadAmt) * Math.sin(6 * p + 0.45) +
            (0.30 + 0.24 * loadAmt) * Math.sin(4.5 * p + 0.88) +
            (0.24 + 0.24 * this.throttleSmooth) * Math.sin(9 * p + 0.6) +
            (0.16 + 0.18 * loadAmt) * Math.sin(12 * p + 1.2);
        // Heavy diesel firing knock transient synced to crank slot
        const bankBeat = isScaniaV8 ? (this.exhSlotCount & 1 ? 1.14 : 0.88) : 1.0;
        const jakeBrake = this.dfcoSmooth * Math.max(0.2, truckNorm) * 0.85;
        const dieselClack = this.fireEnv * (0.42 + this.coldKnockSmooth * 0.48 + jakeBrake * 0.55) * bankBeat;
        const rawKnock = (rawTruck * (0.72 + dieselClack * 0.65) + 0.24 * rawTruck * Math.abs(rawTruck));
        const shapedTruck = Math.tanh(rawKnock * (0.92 + loadAmt * 0.58 + jakeBrake * 0.42)) * 0.58;
        // Deep cast-iron exhaust stack depth
        const truckDepth = this.applyExhaustDepth(
          shapedTruck,
          invSr,
          82 + truckNorm * 165,
          440 + truckNorm * 820 + loadAmt * 280 + jakeBrake * 420,
          0.54,
          0.42,
          0.26
        );
        // Big-frame Holset/Garrett semi-truck turbo whistle!
        const whiteT = this.nextRand();
        const spool = Math.max(0, Math.min(1, this.spoolSmooth || 0));
        const whistleHz = 1150 + spool * 2650;
        const fWhistle = Math.min(0.65, 2 * Math.sin(Math.PI * whistleHz * invSr));
        this.modIntakeLp += (whiteT - this.modIntakeLp) * 0.16;
        this.modIntakeLow += fWhistle * this.modIntakeBand;
        this.modIntakeBand += fWhistle * (this.modIntakeLp - this.modIntakeLow - 0.12 * this.modIntakeBand);
        turboLayer = (this.modIntakeBand * 0.46 + Math.sin(p * 18) * 0.015) * spool * (0.14 + loadAmt * 0.22);
        const truckLevel = 0.44 + truckNorm * 0.28 + loadAmt * 0.20 + jakeBrake * 0.16;
        combustSample = Number.isFinite(truckDepth * truckLevel) ? truckDepth * truckLevel : 0;
      } else if (engineType === 14) {
        // Honda CD 70 (72cc Air-Cooled Single-Cylinder 4-Stroke) — iconic "putt-putt-putt-putt"!
        // 1 firing event every 2 crank revolutions = 0.5 * crankHz!
        const halfP = 0.5 * p;
        const fireWrap = ((halfP % TWO_PI) + TWO_PI) % TWO_PI;
        const singlePulse = Math.exp(-Math.pow((fireWrap - 0.18) / 0.26, 2));
        const snapPulse = Math.exp(-Math.pow((fireWrap - 0.08) / 0.09, 2));
        const loadAmt = this.loadSmooth;
        const rawSingle =
          (0.85 * Math.sin(halfP) +
            0.62 * Math.sin(p + 0.3) +
            0.44 * Math.sin(1.5 * p + 0.7) +
            0.34 * Math.sin(2 * p + 0.2) +
            0.22 * Math.sin(3 * p + 1.1) +
            0.14 * Math.sin(4 * p + 0.5)) *
            (0.32 + 1.38 * singlePulse) +
          snapPulse * (0.55 + loadAmt * 0.45);
        // Classic small-pipe hollow CD70 tin muffler rasp
        const bikeBuzz = Math.tanh(rawSingle * (0.95 + loadAmt * 0.55 + rpmNorm * 0.35)) * 0.52;
        const cdDepth = this.applyExhaustDepth(
          bikeBuzz,
          invSr,
          175 + rpmNorm * 320,
          720 + rpmNorm * 1450 + this.throttleSmooth * 420,
          0.46,
          0.32,
          0.20
        );
        const cdLevel = (0.34 + rpmNorm * 0.28 + loadAmt * 0.22) * (1 - this.dfcoSmooth * 0.36);
        combustSample = cdDepth * cdLevel;
      } else if (engineType === 15) {
        // Harley-Davidson 45° V-Twin (Milwaukee-Eight 1,868cc) — legendary uneven "potato-potato-potato"!
        // Firing angles in 720° 4-stroke cycle: 0° and 315° (short 315° gap, long 405° gap!)
        const cyc = ((p % FOUR_PI) + FOUR_PI) % FOUR_PI;
        const f1 = cyc;
        const f2 = Math.abs(cyc - (315 * Math.PI) / 180);
        const pulse1 = Math.exp(-Math.pow(Math.min(f1, FOUR_PI - f1) / 0.32, 2));
        const pulse2 = Math.exp(-Math.pow(Math.min(f2, FOUR_PI - f2) / 0.32, 2)) * 0.90;
        const twinEnv = pulse1 + pulse2;
        const loadAmt = this.loadSmooth;
        const rawTwin =
          (0.95 * Math.sin(0.5 * p) +
            0.78 * Math.sin(p + 0.4) +
            0.52 * Math.sin(1.5 * p + 0.8) +
            0.38 * Math.sin(2 * p + 0.25) +
            0.24 * Math.sin(3 * p + 1.05)) *
            (0.26 + 1.35 * twinEnv) +
          (pulse1 * 0.48 + pulse2 * 0.40) * (0.65 + loadAmt * 0.45);
        // Deep dual chrome pipes bass + subtle air-cooled pushrod thump
        const shapedTwin = Math.tanh(rawTwin * (1.05 + loadAmt * 0.58)) * 0.56;
        const twinDepth = this.applyExhaustDepth(
          shapedTwin,
          invSr,
          96 + rpmNorm * 195,
          560 + rpmNorm * 1180 + this.throttleSmooth * 380,
          0.56,
          0.38,
          0.24
        );
        const twinLevel = (0.42 + rpmNorm * 0.26 + loadAmt * 0.24) * (1 - this.dfcoSmooth * 0.32);
        combustSample = twinDepth * twinLevel;
      } else if (engineType === 16) {
        // High-Revving Superbike (Hayabusa / Yamaha R1 Crossplane / Ninja ZX-10R / Ducati V4)
        // Differentiate uneven R1 Crossplane/Ducati V4 growl vs smooth screamer I4 via cylinders/heavyV8/pitch
        const scream = Math.max(0, Math.min(1, (scaledRpm - 5500) / 8500));
        const loadAmt = this.loadSmooth;
        const isUneven = pitchScale > 1.08 || (pitchScale >= 0.99 && pitchScale <= 1.01); // V4 (1.10) & R1 Crossplane (1.00)
        const rawBike = isUneven
          ? (0.62 + 0.34 * loadAmt) * Math.sin(1.5 * p + 0.15) +
            (0.95 + 0.36 * loadAmt) * Math.sin(2 * p) +
            (0.58 + 0.38 * scream) * Math.sin(2.5 * p + 0.6) +
            (0.76 + 0.42 * scream) * Math.sin(4 * p + 0.3) +
            (0.42 + 0.34 * scream) * Math.sin(6 * p + 0.8) +
            (0.28 + 0.26 * scream) * Math.sin(8 * p + 0.5)
          : (0.98 + 0.34 * loadAmt) * Math.sin(2 * p) +
            (0.74 + 0.44 * scream) * Math.sin(4 * p + 0.25) +
            (0.50 + 0.38 * scream) * Math.sin(6 * p + 0.55) +
            (0.34 + 0.32 * scream) * Math.sin(8 * p + 0.95) +
            (0.20 + 0.24 * scream) * Math.sin(10 * p + 0.4);
        const pulsedBike = rawBike * (0.80 + this.fireEnv * (0.24 + loadAmt * 0.18));
        const shapedBike = Math.tanh(pulsedBike * (0.82 + loadAmt * 0.55 + scream * 0.68)) * 0.46;
        const bikeDepth = this.applyExhaustDepth(
          shapedBike,
          invSr,
          240 + rpmNorm * 620,
          980 + rpmNorm * 2250 + scream * 1400,
          0.38,
          0.26,
          0.16
        );
        const bikeLevel = (0.30 + rpmNorm * 0.30 + loadAmt * 0.16 + scream * 0.12) * (1 - this.dfcoSmooth * 0.28);
        combustSample = bikeDepth * bikeLevel;
      } else {
        // Inline-4 Premio Engine (1ZZ-FE / 1NZ-FE / 1AZ-FSE) — warm 4-cyl firing thump & real exhaust throat
        sampleOrderTable(RPM_TABLE_I4, scaledRpm, orders);

        const o1 = orders[0] * (1 - 0.50 * balanceShafts);
        const o2 = orders[1];
        const o3 = orders[2] * (0.78 + this.loadSmooth * 0.42);
        const o4 = orders[3] * (1 + 0.18 * balanceShafts + this.loadSmooth * 0.20);
        const o5 = orders[4] * (0.72 + this.loadSmooth * 0.50);
        const o6 = orders[5] * (0.90 + this.loadSmooth * 0.40);
        const o8 = orders[6] * (0.82 + this.throttleSmooth * 0.46);

        const rawCombust =
          o1 * Math.sin(p) +
          o2 * Math.sin(2 * p + 0.12) +
          o3 * Math.sin(3 * p + 0.4) +
          o4 * Math.sin(4 * p + 0.32) +
          o5 * Math.sin(5 * p + 0.75) +
          o6 * Math.sin(6 * p + 0.55) +
          o8 * Math.sin(8 * p + 0.85) +
          (0.06 + this.throttleSmooth * 0.12 + rpmNorm * 0.10) * Math.sin(10 * p + 0.24);

        const vvti = Math.max(0, Math.min(1, (scaledRpm - 3950) / 600));
        const pulsedI4 = rawCombust * (0.78 + this.fireEnv * (0.28 + this.loadSmooth * 0.22)) + 0.16 * rawCombust * rawCombust;
        const satDrive = 0.84 + this.loadSmooth * 0.56 + vvti * 0.38;
        const shapedCombust = Math.tanh(pulsedI4 * satDrive) * 0.52;
        const i4Depth = this.applyExhaustDepth(
          shapedCombust,
          invSr,
          140 + rpmNorm * 220,
          760 + rpmNorm * 1350 + this.throttleSmooth * 340,
          0.44,
          0.34,
          0.22
        );
        const baseLevel =
          (0.32 + rpmNorm * 0.32 + this.loadSmooth * 0.20) * (1 - this.dfcoSmooth * 0.42);
        combustSample = i4Depth * baseLevel;
      }

      // Low-RPM high-gear lugging combustion chug pulse (audible shudder under bogged load)
      if (this.roughnessSmooth > 0.12 && scaledRpm < 1850) {
        const lugZone = Math.max(0, Math.min(1, (1850 - scaledRpm) / 1050)) * this.roughnessSmooth;
        const lugPulse = 1 + lugZone * (0.28 * Math.sin(0.5 * p) + 0.18 * Math.sin(p + 0.6));
        const lugThump =
          (Math.sin(p) * 0.58 + Math.sin(2 * p + 0.3) * 0.36) *
          lugZone *
          (0.10 + this.loadSmooth * 0.13);
        combustSample = combustSample * lugPulse + lugThump;
      }

      // Apply universal aftermarket Forced Induction (Bolt-on Turbo or Supercharger on ANY vehicle)
      const modWhite = this.nextRand();
      if (superchargerMode) {
        turboLayer = this.synthSuperchargerLayer(modWhite, invSr, TWO_PI, rpmNorm);
      } else if (turboEnabled && turboLayer === 0) {
        turboLayer = this.synthPetrolTurboLayer(modWhite, invSr, TWO_PI, 16.0, turboStyle);
      }

      // Aftermarket Cone / Carbon CAI / ITB Induction Resonance (pink-filtered air prevents high-freq static)
      if (this.intakeRoarSmooth > 0.015 && !dieselMode) {
        this.modIntakeLp += (modWhite - this.modIntakeLp) * 0.18;
        const modInHz = 420 + rpmNorm * 800 + this.throttleSmooth * 340;
        const fModIn = Math.min(0.50, 2 * Math.sin(Math.PI * modInHz * invSr));
        this.modIntakeLow += fModIn * this.modIntakeBand;
        const hpModIn = this.modIntakeLp * 1.65 - this.modIntakeLow - 0.40 * this.modIntakeBand;
        this.modIntakeBand += fModIn * hpModIn;
        combustSample +=
          this.modIntakeBand *
          this.intakeRoarSmooth *
          (1 - this.dfcoSmooth * 0.92) *
          Math.pow(this.throttleSmooth, 0.72) *
          (0.11 + rpmNorm * 0.20);
      }

      // Aftermarket Camshaft Stage 1/2 Low-RPM Idle Chop
      if (this.camChopSmooth > 0.015) {
        const camWindow = Math.max(0, Math.min(1, (2250 - scaledRpm) / 1400)) * this.camChopSmooth;
        if (camWindow > 0.005) {
          const chopHz = 6.4 + Math.max(0, (scaledRpm - 700) / 900) * 3.4;
          this.camChopPhase = (this.camChopPhase + TWO_PI * chopHz * invSr) % TWO_PI;
          const cp = this.camChopPhase / TWO_PI;
          const chopPulse = Math.min(1, cp / 0.06) * Math.exp(-cp * 5.2);
          combustSample *= 1 - camWindow * 0.42 + camWindow * 0.72 * chopPulse;
        }
      }

      // Aftermarket Exhaust Bark / Raw Rasp Shaping
      if (this.exhaustBarkSmooth > 0.015) {
        combustSample =
          Math.tanh(combustSample * (1.0 + this.exhaustBarkSmooth * 0.62)) *
          (1.0 + this.exhaustBarkSmooth * 0.16);
      }

      const sample =
        (combustSample * this.cylJitter * this.misfireSmooth * engineLevel * exhaustVolGain +
          turboLayer * turboLevel) *
        this.activeSmooth *
        this.limSmooth;

      out[i] = Math.max(-0.96, Math.min(0.96, sample));
    }

    return true;
  }
}

registerProcessor('premio-engine-processor', PremioEngineProcessor);
