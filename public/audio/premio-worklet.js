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
      { name: 'rpm', defaultValue: 0, minValue: 0, maxValue: 9600, automationRate: 'k-rate' },
      { name: 'throttle', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'load', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'active', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'pitchScale', defaultValue: 1, minValue: 0.5, maxValue: 1.5, automationRate: 'k-rate' },
      { name: 'balanceShafts', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'dfco', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'limiterCut', defaultValue: 1, minValue: 0.1, maxValue: 1, automationRate: 'k-rate' },
      { name: 'cylinders', defaultValue: 4, minValue: 4, maxValue: 8, automationRate: 'k-rate' },
      { name: 'turboSpool', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'turboBoost', defaultValue: 0, minValue: -15, maxValue: 40, automationRate: 'k-rate' },
      { name: 'flutterAmount', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'dieselMode', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'coldKnock', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'engineType', defaultValue: 0, minValue: 0, maxValue: 8, automationRate: 'k-rate' },
      { name: 'vtecEngaged', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'itbMode', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'heavyV8', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'turboStyle', defaultValue: 0, minValue: 0, maxValue: 5, automationRate: 'k-rate' },
      { name: 'engineLevel', defaultValue: 1, minValue: 0, maxValue: 1.5, automationRate: 'k-rate' },
      { name: 'turboLevel', defaultValue: 1, minValue: 0, maxValue: 1.5, automationRate: 'k-rate' },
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

    // Pink-smoothed air base for cleaner intake/BOV tone (less static fizz)
    this.pinkAirState += (white - this.pinkAirState) * 0.28;
    const airNoise = this.pinkAirState * 1.45 + white * 0.35;

    // 1. Style-tuned Induction / Airbox Pull
    let intakeBaseHz = 500;
    let intakeSpanHz = 1050;
    let plenumCutHz = 310;
    let intakeQ = 0.46;
    if (turboStyle === 1) {
      // GT-R VR38: crisp dual carbon intake roar
      intakeBaseHz = 680;
      intakeSpanHz = 1350;
      plenumCutHz = 420;
      intakeQ = 0.38;
    } else if (turboStyle === 2) {
      // STI EJ257: lower throaty conical airbox growl
      intakeBaseHz = 360;
      intakeSpanHz = 780;
      plenumCutHz = 230;
      intakeQ = 0.35;
    } else if (turboStyle === 3) {
      // RX-7 13B: higher sharper sequential intake rush
      intakeBaseHz = 760;
      intakeSpanHz = 1500;
      plenumCutHz = 460;
      intakeQ = 0.42;
    }

    const intakeFreq = Math.min(3200, intakeBaseHz + (this.rpmSmooth / 7500) * intakeSpanHz + this.spoolSmooth * 900 + this.throttleSmooth * 320);
    const fIn = Math.min(0.75, 2 * Math.sin(Math.PI * intakeFreq * invSr));
    this.intakeSvfLow += fIn * this.intakeSvfBand;
    const hpIn = airNoise - this.intakeSvfLow - intakeQ * this.intakeSvfBand;
    this.intakeSvfBand += fIn * hpIn;

    this.intakeLowPlenum += (airNoise - this.intakeLowPlenum) * Math.min(0.45, TWO_PI * (plenumCutHz + (this.rpmSmooth / 7500) * 320) * invSr);
    this.intakeLowHp += (this.intakeLowPlenum - this.intakeLowHp) * Math.min(0.25, TWO_PI * 155 * invSr);
    const intakePlenumBand = this.intakeLowPlenum - this.intakeLowHp;

    const intakeGain =
      (1 - this.dfcoSmooth * 0.9) *
      (Math.pow(this.throttleSmooth, 0.72) * (0.09 + this.spoolSmooth * 0.36 + posBoostNorm * 0.16));
    const intakeAudio = (this.intakeSvfBand * 0.85 + intakePlenumBand * (turboStyle === 2 ? 1.7 : 1.3)) * intakeGain;

    // 2. Style-tuned Compressor Whistle (single vs matched twin vs high-rpm sequential)
    let whistleWave = 0;
    let spoolGain = 1.0;
    if (turboStyle === 1) {
      // GT-R R35: twin parallel high-tech IHI turbos closely matched in pitch (+6.5% chorus)
      const h1 = 2250 + this.spoolSmooth * 5400 + posBoostNorm * 1050;
      const h2 = h1 * 1.065;
      this.turboPhase1 = (this.turboPhase1 + TWO_PI * h1 * invSr) % TWO_PI;
      this.turboPhase2 = (this.turboPhase2 + TWO_PI * h2 * invSr) % TWO_PI;
      whistleWave = Math.sin(this.turboPhase1) * 0.56 + Math.sin(this.turboPhase2) * 0.48;
      spoolGain = 0.88;
    } else if (turboStyle === 2) {
      // WRX STI: classic lower ball-bearing VF39 single scroll whistle
      const h1 = 1620 + this.spoolSmooth * 4250 + posBoostNorm * 820;
      this.turboPhase1 = (this.turboPhase1 + TWO_PI * h1 * invSr) % TWO_PI;
      whistleWave = Math.sin(this.turboPhase1) * 0.82 + Math.sin(this.turboPhase1 * 2) * 0.12;
      spoolGain = 0.82;
    } else if (turboStyle === 3) {
      // RX-7 FD3S: high-spinning sequential twin Hitachi turbos
      const h1 = 2400 + this.spoolSmooth * 5800 + posBoostNorm * 950;
      const h2 = h1 * 0.79;
      const secondKick = Math.max(0, Math.min(1, (this.spoolSmooth - 0.38) / 0.38));
      this.turboPhase1 = (this.turboPhase1 + TWO_PI * h1 * invSr) % TWO_PI;
      this.turboPhase2 = (this.turboPhase2 + TWO_PI * h2 * invSr) % TWO_PI;
      whistleWave = Math.sin(this.turboPhase1) * 0.72 + secondKick * Math.sin(this.turboPhase2) * 0.48;
      spoolGain = 0.92;
    } else {
      // 2JZ-GTE Supra: big deep sequential twin spool
      const h1 = 1750 + this.spoolSmooth * 5100 + posBoostNorm * 950;
      const h2 = h1 * 0.74;
      const secondTurboBlend = Math.max(0, Math.min(1, (this.spoolSmooth - 0.32) / 0.42));
      this.turboPhase1 = (this.turboPhase1 + TWO_PI * h1 * invSr) % TWO_PI;
      this.turboPhase2 = (this.turboPhase2 + TWO_PI * h2 * invSr) % TWO_PI;
      whistleWave =
        Math.sin(this.turboPhase1) * 0.75 +
        Math.sin(this.turboPhase1 * 2) * 0.16 +
        secondTurboBlend * Math.sin(this.turboPhase2) * 0.50;
      spoolGain = 1.05;
    }

    const spoolLevel =
      Math.pow(this.spoolSmooth, 1.05) * (0.040 + this.throttleSmooth * 0.115 + posBoostNorm * 0.055) * spoolGain *
      (1 - this.flutterSmooth * 0.65);
    const turboWhineAudio = whistleWave * spoolLevel;

    // 3. Distinct Off-Throttle Blow-Off Valve / Wastegate / Surge Signatures
    let releaseAudio = 0;
    if (this.flutterSmooth > 0.012) {
      if (!this.prevFlutterActive) {
        this.flutterModPhase = 0;
        this.bovPulseAge = 0;
        this.prevFlutterActive = true;
      }
      this.bovPulseAge += invSr;

      if (turboStyle === 2) {
        // Subaru WRX STI: Atmospheric External HKS/Tial BOV — "CHINK-PSHHHHHH-tsss" (NO stututu chop!)
        const valveClick = Math.exp(-this.bovPulseAge * 95);
        const clickHz = 2950 + valveClick * 650;
        this.surgeWhistlePhase = (this.surgeWhistlePhase + TWO_PI * clickHz * invSr) % TWO_PI;
        const metalPing = Math.sin(this.surgeWhistlePhase) * valveClick * 0.38;

        const sweepHz = 1150 + this.flutterSmooth * 2550;
        const fBov1 = Math.min(0.75, 2 * Math.sin(Math.PI * sweepHz * invSr));
        this.surgeSvfLow1 += fBov1 * this.surgeSvfBand1;
        const hpB1 = white - this.surgeSvfLow1 - 0.32 * this.surgeSvfBand1;
        this.surgeSvfBand1 += fBov1 * hpB1;

        const tailHz = 3200 + this.flutterSmooth * 1800;
        const fBov2 = Math.min(0.75, 2 * Math.sin(Math.PI * tailHz * invSr));
        this.surgeSvfLow2 += fBov2 * this.surgeSvfBand2;
        const hpB2 = airNoise - this.surgeSvfLow2 - 0.45 * this.surgeSvfBand2;
        this.surgeSvfBand2 += fBov2 * hpB2;

        const bovEnv = Math.min(1, this.bovPulseAge / 0.012) * Math.pow(this.flutterSmooth, 0.62);
        releaseAudio = Math.tanh((this.surgeSvfBand1 * 1.45 + this.surgeSvfBand2 * 0.95 + metalPing) * bovEnv * 0.85);
      } else if (turboStyle === 1) {
        // Nissan GT-R R35: Crisp Twin Pneumatic Recirc BOV "PSSSH!" + fast initial micro-chirp
        const dumpHz = 1850 + this.flutterSmooth * 2200;
        const fDump = Math.min(0.75, 2 * Math.sin(Math.PI * dumpHz * invSr));
        this.surgeSvfLow1 += fDump * this.surgeSvfBand1;
        const hpD = airNoise - this.surgeSvfLow1 - 0.36 * this.surgeSvfBand1;
        this.surgeSvfBand1 += fDump * hpD;

        // Fast tight twin micro-flutter at initial lift (~16 Hz rapid pulse fading quickly)
        this.flutterModPhase = (this.flutterModPhase + TWO_PI * 16.5 * invSr) % TWO_PI;
        const mPos = this.flutterModPhase / TWO_PI;
        const microBurst = Math.exp(-this.bovPulseAge * 4.5) * Math.exp(-mPos * 5.0);
        const fChirp = Math.min(0.75, 2 * Math.sin(Math.PI * (2600 + microBurst * 900) * invSr));
        this.surgeSvfLow2 += fChirp * this.surgeSvfBand2;
        const hpC = white - this.surgeSvfLow2 - 0.24 * this.surgeSvfBand2;
        this.surgeSvfBand2 += fChirp * hpC;

        const gtrEnv = Math.min(1, this.bovPulseAge / 0.008) * Math.pow(this.flutterSmooth, 0.68);
        releaseAudio = Math.tanh((this.surgeSvfBand1 * 1.15 + this.surgeSvfBand2 * (0.45 + microBurst * 1.5)) * gtrEnv * 0.78);
      } else if (turboStyle === 3) {
        // Mazda RX-7 FD3S: Fast, light, whippy sequential twin "ch-ch-ch-pshh!" (twice as fast as 2JZ)
        const flutterHz = 13.5 + this.flutterSmooth * 5.5;
        this.flutterModPhase = (this.flutterModPhase + TWO_PI * flutterHz * invSr) % TWO_PI;
        const pulsePos = this.flutterModPhase / TWO_PI;
        const chopEnv = Math.min(1, pulsePos / 0.035) * Math.exp(-pulsePos * 5.4);

        const f1 = Math.min(0.75, 2 * Math.sin(Math.PI * (1250 + this.flutterSmooth * 950 + chopEnv * 450) * invSr));
        this.surgeSvfLow1 += f1 * this.surgeSvfBand1;
        this.surgeSvfBand1 += f1 * (white - this.surgeSvfLow1 - 0.22 * this.surgeSvfBand1);

        const f2 = Math.min(0.75, 2 * Math.sin(Math.PI * (2400 + this.flutterSmooth * 1400) * invSr));
        this.surgeSvfLow2 += f2 * this.surgeSvfBand2;
        this.surgeSvfBand2 += f2 * (airNoise - this.surgeSvfLow2 - 0.34 * this.surgeSvfBand2);

        this.surgeWhistlePhase = (this.surgeWhistlePhase + TWO_PI * (1850 + chopEnv * 1100) * invSr) % TWO_PI;
        const chirp = Math.sin(this.surgeWhistlePhase) * 0.24 * chopEnv;
        const env = Math.pow(this.flutterSmooth, 0.64) * 0.72;
        releaseAudio = Math.tanh((this.surgeSvfBand1 * 1.9 * chopEnv + this.surgeSvfBand2 * 0.78 + chirp) * env);
      } else {
        // Supra 2JZ-GTE: Heavy deep classic "STUTUTUTU" compressor surge chop
        const flutterHz = 5.6 + this.flutterSmooth * 6.8;
        this.flutterModPhase = (this.flutterModPhase + TWO_PI * flutterHz * invSr) % TWO_PI;
        const pulsePos = this.flutterModPhase / TWO_PI;

        const atk = Math.min(1, pulsePos / 0.04);
        const chopEnv = atk * Math.exp(-pulsePos * 4.2);
        const hissEnv = atk * Math.exp(-pulsePos * 6.5);

        const f1Hz = 640 + this.flutterSmooth * 720 + chopEnv * 320;
        const f2Hz = 1580 + this.flutterSmooth * 1200 + hissEnv * 540;

        const f1 = Math.min(0.75, 2 * Math.sin(Math.PI * f1Hz * invSr));
        this.surgeSvfLow1 += f1 * this.surgeSvfBand1;
        this.surgeSvfBand1 += f1 * (white - this.surgeSvfLow1 - 0.18 * this.surgeSvfBand1);

        const f2 = Math.min(0.75, 2 * Math.sin(Math.PI * f2Hz * invSr));
        this.surgeSvfLow2 += f2 * this.surgeSvfBand2;
        this.surgeSvfBand2 += f2 * (white - this.surgeSvfLow2 - 0.22 * this.surgeSvfBand2);

        const barkCore = Math.tanh(
          (this.surgeSvfBand1 * 2.4 * chopEnv + this.surgeSvfBand2 * 1.9 * hissEnv) *
            (1.25 + this.flutterSmooth * 0.9)
        );

        const bladeSweepHz = 1020 + this.flutterSmooth * 1300 + chopEnv * 720;
        this.surgeWhistlePhase = (this.surgeWhistlePhase + TWO_PI * bladeSweepHz * invSr) % TWO_PI;
        const bladeChirp = Math.sin(this.surgeWhistlePhase) * 0.28 * hissEnv;

        const bodyHz = 112 + this.flutterSmooth * 52 + chopEnv * 65;
        this.surgeBodyPhase = (this.surgeBodyPhase + TWO_PI * bodyHz * invSr) % TWO_PI;
        const pipeThump = Math.sin(this.surgeBodyPhase) * 0.36 * chopEnv;

        const surgeMaster = Math.pow(this.flutterSmooth, 0.58) * 0.85;
        releaseAudio = Math.tanh((barkCore * 0.88 + bladeChirp + pipeThump) * surgeMaster);
      }
    } else {
      this.prevFlutterActive = false;
      this.flutterModPhase = 0;
      this.bovPulseAge = 0;
    }

    return intakeAudio + turboWhineAudio + releaseAudio;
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
      this.spoolSmooth += (spoolTarget - this.spoolSmooth) * turboAlpha;
      this.boostSmooth += (boostTarget - this.boostSmooth) * turboAlpha;
      this.flutterSmooth += (flutterTarget - this.flutterSmooth) * flutterAlpha;
      this.coldKnockSmooth += (coldKnockTarget - this.coldKnockSmooth) * ctrlAlpha;
      this.vtecSmooth += (vtecTarget - this.vtecSmooth) * vtecAlpha;

      if (this.activeSmooth < 0.0003 && activeTarget < 0.001) {
        out[i] = 0;
        continue;
      }

      const scaledRpm = Math.max(80, Math.min(9600, this.rpmSmooth * pitchScale));
      const rpmNorm = Math.min(
        1.25,
        scaledRpm / (engineType === 3 || engineType === 8 ? 8800 : engineType === 5 ? 3600 : dieselMode ? 5000 : cylinders >= 6 ? 7000 : 6200)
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
        const idleRough = Math.max(0.15, 1 - (scaledRpm - 700) / 1100);
        const jitterDepth =
          engineType === 8
            ? 0.014 + idleRough * 0.026
            : engineType === 4 || engineType === 7
            ? 0.007 + idleRough * 0.018
            : engineType === 5 || dieselMode
            ? 0.009 + idleRough * 0.022 + this.coldKnockSmooth * 0.025
            : engineType === 1 || engineType === 6
            ? 0.002 + idleRough * 0.003
            : (0.003 + idleRough * 0.007) * (1 - 0.35 * balanceShafts);
        this.cylJitterTarget = 1 + this.nextRand() * jitterDepth;
      }
      this.cylJitter += (this.cylJitterTarget - this.cylJitter) * 0.05;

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
          o12 * Math.sin(12 * p + 0.88);

        const white = this.nextRand();
        if (itbMode) {
          // BMW E46 M3 S54: metallic rasp + 6 Individual Throttle Bodies intake honk
          const vanos = Math.max(0, Math.min(1, (scaledRpm - 3400) / 800));
          const satDrive = 0.82 + this.loadSmooth * 0.62 + vanos * 0.36;
          const shapedS54 = Math.tanh(rawI6 * satDrive) * 0.47;
          const baseLevel = (0.31 + rpmNorm * 0.34 + this.loadSmooth * 0.18) * (1 - this.dfcoSmooth * 0.40);
          combustSample = shapedS54 * baseLevel;

          const itbFreq = 480 + rpmNorm * 820 + this.throttleSmooth * 360;
          const fIn = Math.min(0.75, 2 * Math.sin(Math.PI * itbFreq * invSr));
          this.intakeSvfLow += fIn * this.intakeSvfBand;
          const hpIn = white - this.intakeSvfLow - 0.32 * this.intakeSvfBand;
          this.intakeSvfBand += fIn * hpIn;
          combustSample +=
            this.intakeSvfBand *
            (1 - this.dfcoSmooth * 0.9) *
            Math.pow(this.throttleSmooth, 0.72) *
            (0.14 + rpmNorm * 0.24);
        } else {
          // 2JZ-GTE Twin Turbo
          const vvti = Math.max(0, Math.min(1, (scaledRpm - 3800) / 700));
          const posBoostNorm = Math.max(0, Math.min(1, this.boostSmooth / 14.5));
          const satDrive = 0.78 + this.loadSmooth * 0.55 + vvti * 0.34 + posBoostNorm * 0.28;
          const shapedI6 = Math.tanh(rawI6 * satDrive) * 0.46;
          const surgeDuck = 1 - Math.min(0.28, this.flutterSmooth * 0.30);
          const baseI6Level =
            (0.30 + rpmNorm * 0.32 + this.loadSmooth * 0.16 + posBoostNorm * 0.10) *
            (1 - this.dfcoSmooth * 0.42) *
            surgeDuck;
          combustSample = shapedI6 * baseI6Level;
          turboLayer = this.synthPetrolTurboLayer(white, invSr, TWO_PI, 14.5, 0);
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

        const dieselSat = 0.85 + this.loadSmooth * 0.52 + this.coldKnockSmooth * 0.30;
        const shapedDieselBottom = Math.tanh(dieselBase * dieselSat) * (isV8D ? 0.50 : 0.45);

        const pulsesPerRev = isV8D ? 4 : 2;
        const pFire = (pulsesPerRev * p) % TWO_PI;
        const duty = 0.26;
        const tPulse = pFire / (TWO_PI * duty);
        const knockSpike =
          tPulse < 1 ? Math.pow(Math.sin(Math.PI * tPulse), 2) * (1 - tPulse * 0.45) : 0;

        const pilotPos = pFire / (TWO_PI * 0.10);
        const pilotSpike =
          pilotPos > 0.02 && pilotPos < 0.9 ? Math.sin(Math.PI * pilotPos) * 0.35 : 0;

        const whiteD = this.nextRand();
        const knockExciter =
          (knockSpike * 0.75 + pilotSpike * 0.28 + whiteD * (0.18 + knockSpike * 0.92)) *
          (1 - this.dfcoSmooth * 0.82);

        const fD1 = (isV8D ? 440 : 540) + rpmNorm * 220 + this.loadSmooth * 130;
        const f1D = Math.min(0.75, 2 * Math.sin(Math.PI * fD1 * invSr));
        this.dieselClatterLow1 += f1D * this.dieselClatterBand1;
        const hpD1 = knockExciter - this.dieselClatterLow1 - 0.22 * this.dieselClatterBand1;
        this.dieselClatterBand1 += f1D * hpD1;

        const fD2 = (isV8D ? 1620 : 1880) + rpmNorm * 450 + this.coldKnockSmooth * 260;
        const f2D = Math.min(0.75, 2 * Math.sin(Math.PI * fD2 * invSr));
        this.dieselClatterLow2 += f2D * this.dieselClatterBand2;
        const hpD2 = knockExciter - this.dieselClatterLow2 - 0.28 * this.dieselClatterBand2;
        this.dieselClatterBand2 += f2D * hpD2;

        const clatterAmt =
          (0.38 + this.coldKnockSmooth * 0.62 + this.loadSmooth * 0.26) *
          (1 - this.dfcoSmooth * 0.78) *
          (0.95 - rpmNorm * 0.22);

        const clatterSample =
          Math.tanh(this.dieselClatterBand1 * 1.9 + this.dieselClatterBand2 * (1.2 + this.coldKnockSmooth * 0.8)) *
          (isV8D ? 0.23 : 0.25) *
          clatterAmt;

        const dieselBaseLevel =
          (0.33 + rpmNorm * 0.26 + this.loadSmooth * 0.16) * (1 - this.dfcoSmooth * 0.44);
        combustSample = shapedDieselBottom * dieselBaseLevel + clatterSample;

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
        this.dieselWhooshLp += (whiteD - this.dieselWhooshLp) * 0.16;
        const smoothAirSource = this.dieselWhooshLp * 1.9;
        const airCenterHz =
          (isV8D ? 420 : 580) +
          this.spoolSmooth * (isV8D ? 680 : 880) +
          this.flutterSmooth * (isV8D ? 320 : 460);
        const fAir = Math.min(0.68, 2 * Math.sin(Math.PI * airCenterHz * invSr));
        this.intakeSvfLow += fAir * this.intakeSvfBand;
        const hpAir = smoothAirSource - this.intakeSvfLow - 0.62 * this.intakeSvfBand; // Low-Q smooth wide airflow
        this.intakeSvfBand += fAir * hpAir;

        const airWhooshBoost =
          Math.pow(this.spoolSmooth, 1.05) *
          (0.14 + this.throttleSmooth * 0.34 + posBoostDiesel * 0.22) *
          (1 - this.dfcoSmooth * 0.55);
        const airWhooshExhale =
          Math.pow(this.flutterSmooth, 0.85) * (isV8D ? 0.52 : 0.36);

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
          o12 * Math.sin(12 * p + 0.45);

        const satDrive = 0.72 + this.loadSmooth * 0.48 + this.vtecSmooth * 0.44;
        const shapedVtec = Math.tanh(rawVtec * satDrive) * 0.50;
        const baseLevel =
          (0.29 + rpmNorm * 0.34 + this.loadSmooth * 0.16 + this.vtecSmooth * 0.14) *
          (1 - this.dfcoSmooth * 0.42);
        combustSample = shapedVtec * baseLevel;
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
          o12 * Math.sin(12 * p + 0.72);

        const satDrive = heavyV8
          ? 0.66 + this.loadSmooth * 0.42 + rpmNorm * 0.16
          : 0.82 + this.loadSmooth * 0.54 + rpmNorm * 0.22;
        const shapedV8 = Math.tanh(rawV8 * satDrive) * 0.50;

        // Warm 2-pole muffler chest lowpass: eliminates harsh fizz while preserving massive low-end rumble
        const chestCutHz = heavyV8
          ? 320 + rpmNorm * 520 + this.throttleSmooth * 240
          : 540 + rpmNorm * 860 + this.throttleSmooth * 340;
        const v8Alpha = Math.min(0.65, TWO_PI * chestCutHz * invSr);
        this.v8Lp1 += (shapedV8 - this.v8Lp1) * v8Alpha;
        this.v8Lp2 += (this.v8Lp1 - this.v8Lp2) * v8Alpha;
        const warmBody = heavyV8 ? this.v8Lp2 * 0.82 + shapedV8 * 0.18 : this.v8Lp1 * 0.58 + shapedV8 * 0.42;

        const burble = this.dfcoSmooth > 0.2 && scaledRpm > 1550 && (this.nextRand() > 0.986) ? 0.22 : 0;
        const baseLevel =
          (0.34 + rpmNorm * 0.30 + this.loadSmooth * 0.19) * (1 - this.dfcoSmooth * 0.34) + burble * 0.25;
        combustSample = warmBody * baseLevel;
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
          o12 * Math.sin(12 * p + 0.84);

        const posBoostNorm = Math.max(0, Math.min(1, this.boostSmooth / 16.5));
        const satDrive = 0.84 + this.loadSmooth * 0.55 + posBoostNorm * 0.30;
        const shapedV6 = Math.tanh(rawV6 * satDrive) * 0.47;
        const baseLevel =
          (0.30 + rpmNorm * 0.31 + this.loadSmooth * 0.17 + posBoostNorm * 0.10) *
          (1 - this.dfcoSmooth * 0.40);
        combustSample = shapedV6 * baseLevel;
        turboLayer = this.synthPetrolTurboLayer(this.nextRand(), invSr, TWO_PI, 16.5, 1);
      } else if (engineType === 7) {
        // Subaru WRX STI EJ257 Unequal-Length Header Boxer Flat-4 Turbo + Atmospheric BOV
        const posBoostNorm = Math.max(0, Math.min(1, this.boostSmooth / 14.7));
        const rumbleBias = Math.max(0.35, 1 - rpmNorm * 0.45);
        const rawBoxer =
          (0.76 * rumbleBias + 0.18 * this.loadSmooth) * Math.sin(p + 0.05) +
          1.0 * Math.sin(2 * p + 0.62) +
          (0.38 * rumbleBias + 0.20 * this.throttleSmooth) * Math.sin(3 * p + 1.15) +
          (0.42 + this.loadSmooth * 0.25) * Math.sin(4 * p + 0.28) +
          0.16 * Math.sin(5 * p + 0.88) +
          (0.24 + rpmNorm * 0.18) * Math.sin(6 * p + 0.52) +
          (0.14 + this.throttleSmooth * 0.16) * Math.sin(8 * p + 0.78);

        const satDrive = 0.88 + this.loadSmooth * 0.54 + posBoostNorm * 0.26;
        const shapedBoxer = Math.tanh(rawBoxer * satDrive) * 0.48;
        const baseLevel =
          (0.31 + rpmNorm * 0.29 + this.loadSmooth * 0.17 + posBoostNorm * 0.09) *
          (1 - this.dfcoSmooth * 0.42);
        combustSample = shapedBoxer * baseLevel;
        turboLayer = this.synthPetrolTurboLayer(this.nextRand(), invSr, TWO_PI, 14.7, 2);
      } else if (engineType === 8) {
        // Mazda RX-7 FD3S 13B-REW Twin-Rotor Wankel: Authentic Bridgeport "BRAP-BRAP-BRAP" Idle -> 9,000 RPM Scream
        const posBoostNorm = Math.max(0, Math.min(1, this.boostSmooth / 12.5));
        const idleLope = Math.max(0, Math.min(1, (2450 - scaledRpm) / 1550));
        const decelBrap = this.dfcoSmooth * Math.max(0, Math.min(1, (3800 - scaledRpm) / 2200)) * 0.65;
        const brapAmount = Math.min(1, idleLope + decelBrap * (1 - idleLope));

        // Signature ~5.8-9.5 Hz cyclic peripheral/bridgeport brap cadence with subtle organic stagger
        const brapRateHz = 5.9 + Math.max(0, (scaledRpm - 750) / 1600) * 3.8 + 0.45 * Math.sin(this.rotarySubPhase);
        this.rotaryBrapPhase = (this.rotaryBrapPhase + TWO_PI * brapRateHz * invSr) % TWO_PI;
        this.rotarySubPhase = (this.rotarySubPhase + TWO_PI * 1.45 * invSr) % TWO_PI;

        const bPos = this.rotaryBrapPhase / TWO_PI;
        const brapHit = Math.min(1, bPos / 0.042) * Math.exp(-bPos * 6.0);
        const brapEcho = 0.28 * Math.exp(-Math.pow((bPos - 0.17) / 0.065, 2));
        const brapEnv = Math.min(1.15, brapHit + brapEcho);

        // Deep valley between braps, explosive bark punch on each BRAP!
        const brapMod = (1 - brapAmount * 0.56) + brapAmount * 1.05 * brapEnv;

        const rawRotary =
          (0.34 * brapAmount + 0.10) * Math.sin(1.5 * p + 0.18) +
          (0.55 * brapAmount + 0.22) * Math.sin(2 * p + 0.36) +
          1.0 * Math.sin(3 * p + 0.10) +
          (0.58 + this.throttleSmooth * 0.30 + brapAmount * 0.22) * Math.sin(6 * p + 0.32) +
          (0.36 + rpmNorm * 0.34) * Math.sin(9 * p + 0.58) +
          (0.24 + rpmNorm * 0.30) * Math.sin(12 * p + 0.80);

        const satDrive = 0.78 + this.loadSmooth * 0.52 + posBoostNorm * 0.24 + brapAmount * brapEnv * 0.82;
        const shapedRotary = Math.tanh(rawRotary * satDrive) * 0.46 * brapMod;

        // Focused ported exhaust puff burst synced to each BRAP transient (240 Hz resonance)
        const whiteR = this.nextRand();
        const fBark = Math.min(0.75, 2 * Math.sin(Math.PI * (225 + brapEnv * 190) * invSr));
        this.rotaryBarkLow += fBark * this.rotaryBarkBand;
        this.rotaryBarkBand += fBark * (whiteR - this.rotaryBarkLow - 0.32 * this.rotaryBarkBand);
        const brapBark = this.rotaryBarkBand * brapAmount * brapEnv * 0.28;

        const baseLevel =
          (0.30 + rpmNorm * 0.33 + this.loadSmooth * 0.16 + posBoostNorm * 0.08) *
          (1 - this.dfcoSmooth * 0.34);
        combustSample = shapedRotary * baseLevel + brapBark;
        turboLayer = this.synthPetrolTurboLayer(whiteR, invSr, TWO_PI, 12.5, 3);
      } else {
        // Inline-4 Premio Engine (1ZZ-FE / 1NZ-FE / 1AZ-FSE) — preserved exact
        sampleOrderTable(RPM_TABLE_I4, scaledRpm, orders);

        const o1 = orders[0] * (1 - 0.55 * balanceShafts);
        const o2 = orders[1];
        const o3 = orders[2] * (0.65 + this.loadSmooth * 0.35);
        const o4 = orders[3] * (1 + 0.18 * balanceShafts + this.loadSmooth * 0.14);
        const o5 = orders[4] * (0.55 + this.loadSmooth * 0.45);
        const o6 = orders[5] * (0.8 + this.loadSmooth * 0.35);
        const o8 = orders[6] * (0.7 + this.throttleSmooth * 0.4);

        const rawCombust =
          o1 * Math.sin(p) +
          o2 * Math.sin(2 * p + 0.12) +
          o3 * Math.sin(3 * p + 0.4) +
          o4 * Math.sin(4 * p + 0.32) +
          o5 * Math.sin(5 * p + 0.75) +
          o6 * Math.sin(6 * p + 0.55) +
          o8 * Math.sin(8 * p + 0.85);

        const vvti = Math.max(0, Math.min(1, (scaledRpm - 3950) / 600));
        const satDrive = 0.65 + this.loadSmooth * 0.48 + vvti * 0.28;
        const shapedCombust = Math.tanh(rawCombust * satDrive) * 0.50;
        const baseLevel =
          (0.28 + rpmNorm * 0.30 + this.loadSmooth * 0.18) * (1 - this.dfcoSmooth * 0.46);
        combustSample = shapedCombust * baseLevel;
      }

      const sample =
        (combustSample * this.cylJitter * engineLevel + turboLayer * turboLevel) *
        this.activeSmooth *
        this.limSmooth;

      out[i] = Math.max(-0.96, Math.min(0.96, sample));
    }

    return true;
  }
}

registerProcessor('premio-engine-processor', PremioEngineProcessor);
