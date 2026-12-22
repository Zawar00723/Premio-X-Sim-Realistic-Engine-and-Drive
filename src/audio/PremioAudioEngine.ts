import {
  AudioMixerSettings,
  AudioOutputProfile,
  BuzzerMode,
  BuzzerSettings,
  DEFAULT_AUDIO_MIXER_SETTINGS,
  EngineVariant,
  SimulatorSettings,
  SimulatorState,
} from '../types/simulator';
import { getEngineSpec } from '../engine/engineCatalog';
import { getTunedEngineSpec } from '../engine/garageMods';
import {
  BrandChimeProfile,
  ChimeAlertType,
  getBrandChimeProfile,
  scheduleBrandChimeCycle,
} from './brandChimes';
import {
  createStarterBufferBank,
  getStarterClassForEngine,
  getStarterNominalGain,
  getStarterSolenoidParams,
  StarterMotorClass,
} from './starterBuffers';

export class PremioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private outputHighpass: BiquadFilterNode | null = null;
  private outputLowFilter: BiquadFilterNode | null = null;
  private outputMidFilter: BiquadFilterNode | null = null;
  private outputPresenceFilter: BiquadFilterNode | null = null;
  private outputHighFilter: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  // 1. Primary 1ZZ-FE / 1NZ-FE Inline-4 Combustion Layer (2nd-order sine + 4th-order triangle + upper harmonics)
  private combustFundOsc: OscillatorNode | null = null;
  private combustFundGain: GainNode | null = null;
  private combust4thOsc: OscillatorNode | null = null;
  private combust4thGain: GainNode | null = null;
  private combustHarmOsc: OscillatorNode | null = null;
  private combustHarmGain: GainNode | null = null;
  private combustPreSatBus: GainNode | null = null;
  private idleLfo: OscillatorNode | null = null;
  private idleLfoGain: GainNode | null = null;

  // VVT-i Engagement Stage (~4,000–4,400 RPM vocal 300–600 Hz boost + soft saturation)
  private vvtiBoostFilter: BiquadFilterNode | null = null;
  private vvtiDryGain: GainNode | null = null;
  private vvtiSaturation: WaveShaperNode | null = null;
  private vvtiWetGain: GainNode | null = null;
  private engineCombustLevelGain: GainNode | null = null;

  // 2. Intake Induction Layer (Bandpass-filtered pink noise 180–450 Hz driven by throttle load)
  private intakePinkSrc: AudioBufferSourceNode | null = null;
  private intakePinkBandpass: BiquadFilterNode | null = null;
  private intakeResPeak: BiquadFilterNode | null = null;
  private intakePinkGain: GainNode | null = null;

  // 3. Valvetrain & Injector Tick Layer (1–2 ms bandpass white noise impulses 2.5–5 kHz synced to firing freq)
  private valvetrainNoiseSrc: AudioBufferSourceNode | null = null;
  private valvetrainHpf: BiquadFilterNode | null = null;
  private valvetrainFilter: BiquadFilterNode | null = null;
  private valvetrainPulseOsc: OscillatorNode | null = null;
  private valvetrainPulseDepth: GainNode | null = null;
  private valvetrainVca: GainNode | null = null;
  private valvetrainLevelGain: GainNode | null = null;

  // Unified pre-split engine synthesizer bus + real-time AudioWorklet synth + fallback surge layer
  private engineSynthBus: GainNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private workletGain: GainNode | null = null;
  private workletReady = false;
  private workletLoading = false;
  private fallbackSurgeSrc: AudioBufferSourceNode | null = null;
  private fallbackSurgeBp: BiquadFilterNode | null = null;
  private fallbackSurgeGain: GainNode | null = null;
  private fallbackWhineOsc: OscillatorNode | null = null;
  private fallbackWhineGain: GainNode | null = null;

  // 4. Dual-Path "Cabin + Cracked Window" Acoustic Filter & Stereo Field
  // Path A: Muffled Cabin Interior (~75%–80%, centered mono, 90–120 Hz body boom + steep 24 dB/oct LPF 280–350 Hz)
  private cabinBoomFilter: BiquadFilterNode | null = null;
  private cabinLowpass1: BiquadFilterNode | null = null;
  private cabinLowpass2: BiquadFilterNode | null = null;
  private cabinMixGain: GainNode | null = null;

  // Path B: Cracked Window Bleed (~20%–25%, RHD right-side pan +30%..+50%, HPF 400 Hz, LPF 4.5 kHz, 8–15 ms slapback)
  private windowHighpass: BiquadFilterNode | null = null;
  private windowLowpass: BiquadFilterNode | null = null;
  private windowBleedGain: GainNode | null = null;
  private windowDelay: DelayNode | null = null;
  private windowDelayFeedback: GainNode | null = null;
  private windowDelayWetGain: GainNode | null = null;
  private windowPanner: StereoPannerNode | GainNode | null = null;

  // Wind buffeting (60–180 Hz) & subtle asphalt/road barrier reflection scaling with speed
  private windPinkSrc: AudioBufferSourceNode | null = null;
  private windBandpass: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windPanner: StereoPannerNode | GainNode | null = null;
  private roadNoiseSrc: AudioBufferSourceNode | null = null;
  private roadBandpass: BiquadFilterNode | null = null;
  private roadReflectGain: GainNode | null = null;

  // Pre-rendered mechanical starter motor audio buffers (DC commutator + gear mesh + cylinder compression chugs)
  private starterBuffers: Record<StarterMotorClass, AudioBuffer> | null = null;
  private starterBufferSrc: AudioBufferSourceNode | null = null;
  private starterActiveClass: StarterMotorClass | null = null;
  private lastStarterClass: StarterMotorClass = 'TOYOTA_DENSO_1ZZ';
  private starterBodyFilter: BiquadFilterNode | null = null;
  private starterCrankActive = false;
  private starterStopTimer: number | null = null;
  private starterGain: GainNode | null = null;

  // Rod knock metallic layer (money shift damage)
  private knockOsc: OscillatorNode | null = null;
  private knockGain: GainNode | null = null;

  // Transmission reverse planetary hum (muffled low frequency only)
  private gearWhineOsc: OscillatorNode | null = null;
  private gearWhineGain: GainNode | null = null;

  // Tire screech / rubber slip + ABS hydraulic pump modulator
  private tireSkidNoiseSrc: AudioBufferSourceNode | null = null;
  private tireSkidBandpass: BiquadFilterNode | null = null;
  private tireSkidNoiseGain: GainNode | null = null;
  private tireSquealOsc1: OscillatorNode | null = null;
  private tireSquealOsc2: OscillatorNode | null = null;
  private tireSquealBandpass: BiquadFilterNode | null = null;
  private tireSquealGain: GainNode | null = null;
  private absPumpOsc: OscillatorNode | null = null;
  private absPumpGain: GainNode | null = null;

  // HVAC Cabin Blower Fan & Under-Hood A/C Compressor / Condenser Fan Load
  private acBlowerNoiseSrc: AudioBufferSourceNode | null = null;
  private acBlowerBandpass: BiquadFilterNode | null = null;
  private acBlowerGain: GainNode | null = null;
  private acCompOsc: OscillatorNode | null = null;
  private acCompHarmOsc: OscillatorNode | null = null;
  private acCompHarmGain: GainNode | null = null;
  private acCompFilter: BiquadFilterNode | null = null;
  private acCompGain: GainNode | null = null;
  private acCompHissSrc: AudioBufferSourceNode | null = null;
  private acCompHissFilter: BiquadFilterNode | null = null;
  private acCompHissGain: GainNode | null = null;

  // Toyota cluster piezo buzzer routed straight past compressor for razor-sharp separation
  private seatbeltBuzzerOsc: OscillatorNode | null = null;
  private seatbeltBuzzerHarmOsc: OscillatorNode | null = null;
  private seatbeltBuzzerGain: GainNode | null = null;
  private seatbeltMasterGain: GainNode | null = null;
  private brandChimeGateGain: GainNode | null = null;

  private pinkNoiseBuffer: AudioBuffer | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private relayPullBuffer: AudioBuffer | null = null;
  private relayReleaseBuffer: AudioBuffer | null = null;
  private isInitialized = false;
  private lastBuzzerOn = false;
  private lastShiftBeepActive = false;
  private lastBuzzerMode: BuzzerMode = 'NONE';
  private nextKeyPairAudioTime = 0;
  private nextReverseBeepAudioTime = 0;
  private nextBrandChimeAt = 0;
  private lastBrandChimeAlert: BuzzerMode = 'NONE';
  private lastBrandChimeProfile: BrandChimeProfile = 'PREMIO';
  private lastFlasherActive = false;
  private lastFlasherPhaseOn = false;
  private lastContinuousUpdateAt = 0;
  private lastAudioProfile: AudioOutputProfile | null = null;
  private currentMix: AudioMixerSettings = { ...DEFAULT_AUDIO_MIXER_SETTINGS };
  private hornNodes: {
    osc1: OscillatorNode;
    osc2: OscillatorNode;
    bp: BiquadFilterNode;
    gain: GainNode;
  } | null = null;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      // Use 'playback' latency hint so mobile/loaded browser tabs never suffer buffer underrun crackles
      this.ctx = new AudioCtx({ latencyHint: 'playback' });
      this.setupGraph();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  /**
   * 1ZZ-FE crank-referenced upper & subtle 1st/odd harmonics (keyed to crankHz = rpm / 60).
   * Harmonic 1 = 1st order (11.7 Hz @ 700 RPM -> 100 Hz @ 6000 RPM)
   * Harmonic 2 & 4 (dominant 2nd & 4th order) are handled by dedicated sine + triangle oscillators
   * so we omit k=2 and k=4 here.
   * Odd half-orders (k=3 [1.5x firing], k=5 [2.5x firing]) kept <10% amplitude for stock smoothness.
   * Harmonics 6 & 8 = 6th–8th order upper inline-4 buzz (70–93 Hz @ idle -> 600–800 Hz @ 6000 RPM).
   */
  private create1ZZUpperHarmonicWave(ctx: AudioContext): PeriodicWave {
    const size = 15;
    const real = new Float32Array(size);
    const imag = new Float32Array(size);

    const amps: Record<number, number> = {
      1: 0.08, // subtle 1st order fundamental warmth (no diesel thump)
      3: 0.02, // restrained 1.5x firing warmth
      5: 0.02, // restrained 2.5x firing character
      6: 0.14, // 6th order (3x firing: smooth twin-cam body)
      7: 0.01, // minimal odd mechanical sheen
      8: 0.06, // 8th order (4x firing: soft upper warmth)
      10: 0.02, // 10th order
      12: 0.01, // 12th order upper warmth
    };

    for (const [kStr, amp] of Object.entries(amps)) {
      const k = Number(kStr);
      const phase = k * 0.41;
      real[k] = amp * Math.cos(phase);
      imag[k] = amp * Math.sin(phase);
    }

    return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  }

  /**
   * Narrow unipolar Hann-windowed impulse wave synced to firing frequency (rpm / 30)
   * for triggering subtle 1–2 ms valvetrain & fuel-injector noise bursts with zero GC churn.
   */
  private createValvetrainPulseWave(ctx: AudioContext): PeriodicWave {
    const M = 256;
    const duty = 0.14;
    const samples = new Float32Array(M);
    let mean = 0;
    for (let i = 0; i < M; i++) {
      const phase = i / M;
      const val = phase < duty ? Math.pow(Math.sin((Math.PI * phase) / duty), 2) : 0;
      samples[i] = val;
      mean += val;
    }
    mean /= M;

    const K = 10;
    const real = new Float32Array(K + 1);
    const imag = new Float32Array(K + 1);
    for (let k = 1; k <= K; k++) {
      let re = 0;
      let im = 0;
      for (let i = 0; i < M; i++) {
        const ang = (2 * Math.PI * k * i) / M;
        re += (samples[i] - mean) * Math.cos(ang);
        im += (samples[i] - mean) * Math.sin(ang);
      }
      const taper = 1 - k / (K + 1);
      real[k] = ((2 * re) / M) * taper;
      imag[k] = ((2 * im) / M) * taper;
    }

    return ctx.createPeriodicWave(real, imag, { disableNormalization: true });
  }

  private makeVvtiSaturationCurve(): Float32Array<ArrayBuffer> {
    const n = 1024;
    const curve = new Float32Array(new ArrayBuffer(n * 4));
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      // Gentle warm soft-saturation that never flat-top clips near ends of [-1, +1]
      curve[i] = Math.tanh(x * 1.45) / Math.tanh(1.45);
    }
    return curve;
  }

  private createPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Paul Kellet's refined -3 dB/octave pink noise filter
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
      data[i] = Math.max(-0.98, Math.min(0.98, pink * 0.14));
    }
    // Crossfade loop seam (last 256 samples) so 3s loop has zero click
    const fade = 256;
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      data[length - fade + i] = data[length - fade + i] * (1 - t) + data[i] * t;
    }
    return buffer;
  }

  private createWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.65;
    }
    // Crossfade loop seam so 2s loop never clicks
    const fade = 256;
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      data[length - fade + i] = data[length - fade + i] * (1 - t) + data[i] * t;
    }
    return buffer;
  }

  private createRelayClickBuffer(ctx: AudioContext, isPullIn: boolean): AudioBuffer {
    const sr = ctx.sampleRate;
    const len = Math.max(512, Math.round(sr * 0.024));
    const buffer = ctx.createBuffer(1, len, sr);
    const data = buffer.getChannelData(0);

    const fPrimary = isPullIn ? 2650 : 1720;
    const fHousing = isPullIn ? 780 : 540;
    const bounceOffset = isPullIn ? 0.0036 : 0.0042;
    let lpNoise = 0;

    for (let i = 0; i < len; i++) {
      const t = i / sr;

      const env1 = Math.exp(-t * 1150);
      const click1 =
        (Math.sin(t * 2 * Math.PI * fPrimary) * 0.52 +
          Math.sin(t * 2 * Math.PI * fHousing) * 0.48) *
        env1;

      const tb = Math.max(0, t - bounceOffset);
      const env2 = t >= bounceOffset ? Math.exp(-tb * 1450) : 0;
      const click2 =
        (Math.sin(tb * 2 * Math.PI * (fPrimary * 0.86)) * 0.45 +
          Math.sin(tb * 2 * Math.PI * (fHousing * 0.92)) * 0.55) *
        env2 *
        0.38;

      const w = Math.random() * 2 - 1;
      lpNoise = lpNoise * 0.42 + w * 0.58;
      const friction = lpNoise * Math.exp(-t * 1950) * 0.35;

      const atk = Math.min(1, t / 0.00018);
      data[i] = Math.tanh((click1 + click2 + friction) * 1.35) * atk * (isPullIn ? 0.85 : 0.68);
    }

    return buffer;
  }

  private createStereoPannerOrGain(ctx: AudioContext, initialPan: number): StereoPannerNode | GainNode {
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = initialPan;
      return p;
    }
    return ctx.createGain();
  }

  private setupGraph(): void {
    if (!this.ctx || this.isInitialized) return;
    const ctx = this.ctx;

    this.outputHighpass = ctx.createBiquadFilter();
    this.outputHighpass.type = 'highpass';
    this.outputHighpass.frequency.value = 24;
    this.outputHighpass.Q.value = 0.7;

    this.outputLowFilter = ctx.createBiquadFilter();
    this.outputLowFilter.type = 'lowshelf';
    this.outputLowFilter.frequency.value = 110;
    this.outputLowFilter.gain.value = 0;

    this.outputMidFilter = ctx.createBiquadFilter();
    this.outputMidFilter.type = 'peaking';
    this.outputMidFilter.frequency.value = 250;
    this.outputMidFilter.Q.value = 0.9;
    this.outputMidFilter.gain.value = 0;

    this.outputPresenceFilter = ctx.createBiquadFilter();
    this.outputPresenceFilter.type = 'peaking';
    this.outputPresenceFilter.frequency.value = 2400;
    this.outputPresenceFilter.Q.value = 1.0;
    this.outputPresenceFilter.gain.value = 0;

    this.outputHighFilter = ctx.createBiquadFilter();
    this.outputHighFilter.type = 'highshelf';
    this.outputHighFilter.frequency.value = 6500;
    this.outputHighFilter.gain.value = 0;

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -6;
    this.compressor.knee.value = 8;
    this.compressor.ratio.value = 2.5;
    this.compressor.attack.value = 0.014;
    this.compressor.release.value = 0.12;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0;
    this.masterGain.connect(this.outputHighpass);
    this.outputHighpass.connect(this.outputLowFilter);
    this.outputLowFilter.connect(this.outputMidFilter);
    this.outputMidFilter.connect(this.outputPresenceFilter);
    this.outputPresenceFilter.connect(this.outputHighFilter);
    this.outputHighFilter.connect(this.compressor);
    this.compressor.connect(ctx.destination);

    this.pinkNoiseBuffer = this.createPinkNoiseBuffer(ctx);
    this.whiteNoiseBuffer = this.createWhiteNoiseBuffer(ctx);
    this.relayPullBuffer = this.createRelayClickBuffer(ctx, true);
    this.relayReleaseBuffer = this.createRelayClickBuffer(ctx, false);

    // =========================================================================
    // 1. PRIMARY COMBUSTION LAYER (1ZZ-FE / 1NZ-FE Inline-4 Math)
    // =========================================================================
    this.combustFundOsc = ctx.createOscillator();
    this.combustFundOsc.type = 'sine';
    this.combustFundOsc.frequency.value = 700 / 30;
    this.combustFundGain = ctx.createGain();
    this.combustFundGain.gain.value = 0.36;

    this.combust4thOsc = ctx.createOscillator();
    this.combust4thOsc.type = 'triangle';
    this.combust4thOsc.frequency.value = (700 / 30) * 2;
    this.combust4thGain = ctx.createGain();
    this.combust4thGain.gain.value = 0.2;

    this.combustHarmOsc = ctx.createOscillator();
    this.combustHarmOsc.setPeriodicWave(this.create1ZZUpperHarmonicWave(ctx));
    this.combustHarmOsc.frequency.value = 700 / 60;
    this.combustHarmGain = ctx.createGain();
    this.combustHarmGain.gain.value = 0.18;

    this.combustPreSatBus = ctx.createGain();
    this.combustPreSatBus.gain.value = 1.0;

    // Subtle organic 4-stroke idle breathing (~3.8 Hz micro-pulse below 1500 RPM)
    this.idleLfo = ctx.createOscillator();
    this.idleLfo.type = 'sine';
    this.idleLfo.frequency.value = 3.8;
    this.idleLfoGain = ctx.createGain();
    this.idleLfoGain.gain.value = 0.022;
    this.idleLfo.connect(this.idleLfoGain);
    this.idleLfoGain.connect(this.combustPreSatBus.gain);
    this.idleLfo.start();

    this.combustFundOsc.connect(this.combustFundGain);
    this.combust4thOsc.connect(this.combust4thGain);
    this.combustHarmOsc.connect(this.combustHarmGain);
    this.combustFundGain.connect(this.combustPreSatBus);
    this.combust4thGain.connect(this.combustPreSatBus);
    this.combustHarmGain.connect(this.combustPreSatBus);

    this.combustFundOsc.start();
    this.combust4thOsc.start();
    this.combustHarmOsc.start();

    // VVT-i Engagement Stage (~4,000–4,400 RPM cam-advance resonance in 300–600 Hz + soft saturation)
    this.vvtiBoostFilter = ctx.createBiquadFilter();
    this.vvtiBoostFilter.type = 'peaking';
    this.vvtiBoostFilter.frequency.value = 440;
    this.vvtiBoostFilter.Q.value = 0.85;
    this.vvtiBoostFilter.gain.value = 0;

    this.vvtiDryGain = ctx.createGain();
    this.vvtiDryGain.gain.value = 0.92;

    // Pre-attenuate into WaveShaper so signal stays comfortably inside linear-warm region with zero crackle
    const vvtiSatPrePad = ctx.createGain();
    vvtiSatPrePad.gain.value = 0.36;

    this.vvtiSaturation = ctx.createWaveShaper();
    this.vvtiSaturation.curve = this.makeVvtiSaturationCurve();
    this.vvtiSaturation.oversample = '2x';

    this.vvtiWetGain = ctx.createGain();
    this.vvtiWetGain.gain.value = 0.08;

    this.engineCombustLevelGain = ctx.createGain();
    this.engineCombustLevelGain.gain.value = 0;

    this.engineSynthBus = ctx.createGain();
    this.engineSynthBus.gain.value = 1.0;

    this.workletGain = ctx.createGain();
    this.workletGain.gain.value = 1.65;
    this.workletGain.connect(this.engineSynthBus);

    this.combustPreSatBus.connect(this.vvtiBoostFilter);
    this.vvtiBoostFilter.connect(this.vvtiDryGain);
    this.vvtiBoostFilter.connect(vvtiSatPrePad);
    vvtiSatPrePad.connect(this.vvtiSaturation);
    this.vvtiSaturation.connect(this.vvtiWetGain);
    this.vvtiDryGain.connect(this.engineCombustLevelGain);
    this.vvtiWetGain.connect(this.engineCombustLevelGain);
    this.engineCombustLevelGain.connect(this.engineSynthBus);

    // Fallback Web Audio 2JZ turbo spool + STUTUTUTU compressor surge (muted when AudioWorklet runs)
    this.fallbackSurgeSrc = ctx.createBufferSource();
    this.fallbackSurgeSrc.buffer = this.pinkNoiseBuffer;
    this.fallbackSurgeSrc.loop = true;

    this.fallbackSurgeBp = ctx.createBiquadFilter();
    this.fallbackSurgeBp.type = 'bandpass';
    this.fallbackSurgeBp.frequency.value = 950;
    this.fallbackSurgeBp.Q.value = 2.6;

    this.fallbackSurgeGain = ctx.createGain();
    this.fallbackSurgeGain.gain.value = 0;

    this.fallbackSurgeSrc.connect(this.fallbackSurgeBp);
    this.fallbackSurgeBp.connect(this.fallbackSurgeGain);
    this.fallbackSurgeGain.connect(this.engineSynthBus);
    this.fallbackSurgeSrc.start();

    this.fallbackWhineOsc = ctx.createOscillator();
    this.fallbackWhineOsc.type = 'sine';
    this.fallbackWhineOsc.frequency.value = 2200;
    this.fallbackWhineGain = ctx.createGain();
    this.fallbackWhineGain.gain.value = 0;
    this.fallbackWhineOsc.connect(this.fallbackWhineGain);
    this.fallbackWhineGain.connect(this.engineSynthBus);
    this.fallbackWhineOsc.start();

    void this.initWorklet(ctx);

    // =========================================================================
    // 2. INTAKE INDUCTION LAYER (Bandpass-Filtered Pink Noise, 180–450 Hz, Load-Driven)
    // =========================================================================
    this.intakePinkSrc = ctx.createBufferSource();
    this.intakePinkSrc.buffer = this.pinkNoiseBuffer;
    this.intakePinkSrc.loop = true;

    this.intakePinkBandpass = ctx.createBiquadFilter();
    this.intakePinkBandpass.type = 'bandpass';
    this.intakePinkBandpass.frequency.value = 210;
    this.intakePinkBandpass.Q.value = 1.6;

    this.intakeResPeak = ctx.createBiquadFilter();
    this.intakeResPeak.type = 'peaking';
    this.intakeResPeak.frequency.value = 315;
    this.intakeResPeak.Q.value = 1.4;
    this.intakeResPeak.gain.value = 2.5;

    this.intakePinkGain = ctx.createGain();
    this.intakePinkGain.gain.value = 0;

    this.intakePinkSrc.connect(this.intakePinkBandpass);
    this.intakePinkBandpass.connect(this.intakeResPeak);
    this.intakeResPeak.connect(this.intakePinkGain);
    this.intakePinkGain.connect(this.engineSynthBus);
    this.intakePinkSrc.start();

    // =========================================================================
    // 3. VALVETRAIN & INJECTOR TICK (Subtle firing-synced mechanical sheen, zero static crackle)
    // =========================================================================
    this.valvetrainNoiseSrc = ctx.createBufferSource();
    this.valvetrainNoiseSrc.buffer = this.whiteNoiseBuffer;
    this.valvetrainNoiseSrc.loop = true;

    this.valvetrainHpf = ctx.createBiquadFilter();
    this.valvetrainHpf.type = 'highpass';
    this.valvetrainHpf.frequency.value = 2100;
    this.valvetrainHpf.Q.value = 0.7;

    this.valvetrainFilter = ctx.createBiquadFilter();
    this.valvetrainFilter.type = 'bandpass';
    this.valvetrainFilter.frequency.value = 2400;
    this.valvetrainFilter.Q.value = 0.6;

    this.valvetrainVca = ctx.createGain();
    this.valvetrainVca.gain.value = 0.48;

    this.valvetrainPulseOsc = ctx.createOscillator();
    this.valvetrainPulseOsc.setPeriodicWave(this.createValvetrainPulseWave(ctx));
    this.valvetrainPulseOsc.frequency.value = 700 / 30;

    this.valvetrainPulseDepth = ctx.createGain();
    this.valvetrainPulseDepth.gain.value = 0.16;

    this.valvetrainLevelGain = ctx.createGain();
    this.valvetrainLevelGain.gain.value = 0;

    this.valvetrainNoiseSrc.connect(this.valvetrainHpf);
    this.valvetrainHpf.connect(this.valvetrainFilter);
    this.valvetrainFilter.connect(this.valvetrainVca);
    this.valvetrainPulseOsc.connect(this.valvetrainPulseDepth);
    this.valvetrainPulseDepth.connect(this.valvetrainVca.gain);
    this.valvetrainVca.connect(this.valvetrainLevelGain);
    this.valvetrainLevelGain.connect(this.engineSynthBus);

    this.valvetrainNoiseSrc.start();
    this.valvetrainPulseOsc.start();

    // =========================================================================
    // 4. DUAL-PATH "CABIN + CRACKED WINDOW" ACOUSTICS
    // =========================================================================
    // PATH A: Muffled Cabin Interior (75%–80%, centered mono, 90–120 Hz body boom, steep 24 dB/oct LPF)
    this.cabinBoomFilter = ctx.createBiquadFilter();
    this.cabinBoomFilter.type = 'peaking';
    this.cabinBoomFilter.frequency.value = 105;
    this.cabinBoomFilter.Q.value = 1.05;
    this.cabinBoomFilter.gain.value = 2.2;

    this.cabinLowpass1 = ctx.createBiquadFilter();
    this.cabinLowpass1.type = 'lowpass';
    this.cabinLowpass1.frequency.value = 300;
    this.cabinLowpass1.Q.value = 0.68;

    this.cabinLowpass2 = ctx.createBiquadFilter();
    this.cabinLowpass2.type = 'lowpass';
    this.cabinLowpass2.frequency.value = 340;
    this.cabinLowpass2.Q.value = 0.65;

    this.cabinMixGain = ctx.createGain();
    this.cabinMixGain.gain.value = 0.78;

    this.engineSynthBus.connect(this.cabinBoomFilter);
    this.cabinBoomFilter.connect(this.cabinLowpass1);
    this.cabinLowpass1.connect(this.cabinLowpass2);
    this.cabinLowpass2.connect(this.cabinMixGain);
    this.cabinMixGain.connect(this.masterGain);

    // PATH B: Cracked Driver Window Bleed (20%–25%, JDM RHD right-side pan +42%, HPF 400 Hz, LPF 4.5 kHz)
    this.windowHighpass = ctx.createBiquadFilter();
    this.windowHighpass.type = 'highpass';
    this.windowHighpass.frequency.value = 400;
    this.windowHighpass.Q.value = 0.68;

    this.windowLowpass = ctx.createBiquadFilter();
    this.windowLowpass.type = 'lowpass';
    this.windowLowpass.frequency.value = 4200;
    this.windowLowpass.Q.value = 0.62;

    this.windowBleedGain = ctx.createGain();
    this.windowBleedGain.gain.value = 0.28;

    // 8–15 ms Road / Barrier Slapback Reflection on Path B
    this.windowDelay = ctx.createDelay(0.05);
    this.windowDelay.delayTime.value = 0.011;

    this.windowDelayFeedback = ctx.createGain();
    this.windowDelayFeedback.gain.value = 0;

    this.windowDelayWetGain = ctx.createGain();
    this.windowDelayWetGain.gain.value = 0;

    // Pan +0.42 right (30%–50% toward JDM RHD driver's window)
    this.windowPanner = this.createStereoPannerOrGain(ctx, 0.42);

    this.engineSynthBus.connect(this.windowHighpass);
    this.windowHighpass.connect(this.windowLowpass);
    this.windowLowpass.connect(this.windowBleedGain);

    this.windowBleedGain.connect(this.windowPanner);
    this.windowBleedGain.connect(this.windowDelay);
    this.windowDelay.connect(this.windowDelayFeedback);
    this.windowDelayFeedback.connect(this.windowDelay);
    this.windowDelay.connect(this.windowDelayWetGain);
    this.windowDelayWetGain.connect(this.windowPanner);
    this.windowPanner.connect(this.masterGain);

    // Subtle Wind Buffeting (60–180 Hz) & Exterior Tire/Barrier Noise scaling with speed
    this.windPinkSrc = ctx.createBufferSource();
    this.windPinkSrc.buffer = this.pinkNoiseBuffer;
    this.windPinkSrc.loop = true;

    this.windBandpass = ctx.createBiquadFilter();
    this.windBandpass.type = 'bandpass';
    this.windBandpass.frequency.value = 115; // centered in 60–180 Hz wind flutter band
    this.windBandpass.Q.value = 1.15;

    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;

    this.windPanner = this.createStereoPannerOrGain(ctx, 0.36);

    this.windPinkSrc.connect(this.windBandpass);
    this.windBandpass.connect(this.windGain);
    this.windGain.connect(this.windPanner);
    this.windPanner.connect(this.masterGain);
    this.windPinkSrc.start();

    this.roadNoiseSrc = ctx.createBufferSource();
    this.roadNoiseSrc.buffer = this.pinkNoiseBuffer;
    this.roadNoiseSrc.loop = true;

    this.roadBandpass = ctx.createBiquadFilter();
    this.roadBandpass.type = 'bandpass';
    this.roadBandpass.frequency.value = 340;
    this.roadBandpass.Q.value = 1.25;

    this.roadReflectGain = ctx.createGain();
    this.roadReflectGain.gain.value = 0;

    this.roadNoiseSrc.connect(this.roadBandpass);
    this.roadBandpass.connect(this.roadReflectGain);
    this.roadReflectGain.connect(this.windowDelay);
    this.roadReflectGain.connect(this.windowPanner);
    this.roadNoiseSrc.start();

    // =========================================================================
    // 5. PRE-RENDERED STARTER MOTOR AUDIO BANK -> Cabin & Window Bus
    // =========================================================================
    this.starterBuffers = createStarterBufferBank(ctx);

    this.starterBodyFilter = ctx.createBiquadFilter();
    this.starterBodyFilter.type = 'lowpass';
    this.starterBodyFilter.frequency.value = 2400;
    this.starterBodyFilter.Q.value = 0.78;

    this.starterGain = ctx.createGain();
    this.starterGain.gain.value = 0;

    this.starterBodyFilter.connect(this.starterGain);
    this.starterGain.connect(this.engineSynthBus);

    // =========================================================================
    // 6. MONEY-SHIFT ROD KNOCK & GEAR WHINE
    // =========================================================================
    this.knockOsc = ctx.createOscillator();
    this.knockOsc.type = 'triangle';
    this.knockGain = ctx.createGain();
    this.knockGain.gain.value = 0;
    this.knockOsc.connect(this.knockGain);
    this.knockGain.connect(this.masterGain);
    this.knockOsc.start();

    this.gearWhineOsc = ctx.createOscillator();
    this.gearWhineOsc.type = 'sine';
    this.gearWhineGain = ctx.createGain();
    this.gearWhineGain.gain.value = 0;
    this.gearWhineOsc.connect(this.gearWhineGain);
    this.gearWhineGain.connect(this.masterGain);
    this.gearWhineOsc.start();

    // Tire screech / burnout rubber squeal + wet/snow hiss + ABS modulator chatter
    this.tireSkidNoiseSrc = ctx.createBufferSource();
    this.tireSkidNoiseSrc.buffer = this.pinkNoiseBuffer;
    this.tireSkidNoiseSrc.loop = true;

    this.tireSkidBandpass = ctx.createBiquadFilter();
    this.tireSkidBandpass.type = 'bandpass';
    this.tireSkidBandpass.frequency.value = 1480;
    this.tireSkidBandpass.Q.value = 1.9;

    this.tireSkidNoiseGain = ctx.createGain();
    this.tireSkidNoiseGain.gain.value = 0;

    this.tireSkidNoiseSrc.connect(this.tireSkidBandpass);
    this.tireSkidBandpass.connect(this.tireSkidNoiseGain);
    this.tireSkidNoiseGain.connect(this.masterGain);
    this.tireSkidNoiseSrc.start();

    this.tireSquealOsc1 = ctx.createOscillator();
    this.tireSquealOsc1.type = 'sine';
    this.tireSquealOsc1.frequency.value = 920;

    this.tireSquealOsc2 = ctx.createOscillator();
    this.tireSquealOsc2.type = 'triangle';
    this.tireSquealOsc2.frequency.value = 1380;

    this.tireSquealBandpass = ctx.createBiquadFilter();
    this.tireSquealBandpass.type = 'bandpass';
    this.tireSquealBandpass.frequency.value = 1280;
    this.tireSquealBandpass.Q.value = 2.4;

    this.tireSquealGain = ctx.createGain();
    this.tireSquealGain.gain.value = 0;

    this.tireSquealOsc1.connect(this.tireSquealBandpass);
    this.tireSquealOsc2.connect(this.tireSquealBandpass);
    this.tireSquealBandpass.connect(this.tireSquealGain);
    this.tireSquealGain.connect(this.masterGain);
    this.tireSquealOsc1.start();
    this.tireSquealOsc2.start();

    this.absPumpOsc = ctx.createOscillator();
    this.absPumpOsc.type = 'sawtooth';
    this.absPumpOsc.frequency.value = 136;

    const absPumpLp = ctx.createBiquadFilter();
    absPumpLp.type = 'lowpass';
    absPumpLp.frequency.value = 460;
    absPumpLp.Q.value = 1.2;

    this.absPumpGain = ctx.createGain();
    this.absPumpGain.gain.value = 0;

    this.absPumpOsc.connect(absPumpLp);
    absPumpLp.connect(this.absPumpGain);
    this.absPumpGain.connect(this.masterGain);
    this.absPumpOsc.start();

    // HVAC Cabin Blower Airflow & A/C Compressor Mechanical Load Hum
    this.acBlowerNoiseSrc = ctx.createBufferSource();
    this.acBlowerNoiseSrc.buffer = this.pinkNoiseBuffer;
    this.acBlowerNoiseSrc.loop = true;

    this.acBlowerBandpass = ctx.createBiquadFilter();
    this.acBlowerBandpass.type = 'bandpass';
    this.acBlowerBandpass.frequency.value = 460;
    this.acBlowerBandpass.Q.value = 0.72;

    this.acBlowerGain = ctx.createGain();
    this.acBlowerGain.gain.value = 0;

    this.acBlowerNoiseSrc.connect(this.acBlowerBandpass);
    this.acBlowerBandpass.connect(this.acBlowerGain);
    this.acBlowerGain.connect(this.masterGain);
    this.acBlowerNoiseSrc.start();

    this.acCompOsc = ctx.createOscillator();
    this.acCompOsc.type = 'sawtooth';
    this.acCompOsc.frequency.value = 215;

    this.acCompHarmOsc = ctx.createOscillator();
    this.acCompHarmOsc.type = 'triangle';
    this.acCompHarmOsc.frequency.value = 430;

    this.acCompHarmGain = ctx.createGain();
    this.acCompHarmGain.gain.value = 0.45;

    this.acCompFilter = ctx.createBiquadFilter();
    this.acCompFilter.type = 'bandpass';
    this.acCompFilter.frequency.value = 480;
    this.acCompFilter.Q.value = 1.65;

    this.acCompGain = ctx.createGain();
    this.acCompGain.gain.value = 0;

    this.acCompOsc.connect(this.acCompFilter);
    this.acCompHarmOsc.connect(this.acCompHarmGain);
    this.acCompHarmGain.connect(this.acCompFilter);
    this.acCompFilter.connect(this.acCompGain);
    this.acCompGain.connect(this.masterGain);
    this.acCompOsc.start();
    this.acCompHarmOsc.start();

    // Continuous refrigerant expansion valve / evaporator flow hiss while compressor is pumping
    this.acCompHissSrc = ctx.createBufferSource();
    this.acCompHissSrc.buffer = this.pinkNoiseBuffer;
    this.acCompHissSrc.loop = true;

    this.acCompHissFilter = ctx.createBiquadFilter();
    this.acCompHissFilter.type = 'bandpass';
    this.acCompHissFilter.frequency.value = 1850;
    this.acCompHissFilter.Q.value = 2.1;

    this.acCompHissGain = ctx.createGain();
    this.acCompHissGain.gain.value = 0;

    this.acCompHissSrc.connect(this.acCompHissFilter);
    this.acCompHissFilter.connect(this.acCompHissGain);
    this.acCompHissGain.connect(this.masterGain);
    this.acCompHissSrc.start();

    // =========================================================================
    // 7. TOYOTA CLUSTER PIEZO BUZZER (Direct to destination for clean crisp gaps)
    // =========================================================================
    this.seatbeltBuzzerOsc = ctx.createOscillator();
    this.seatbeltBuzzerOsc.type = 'square';
    this.seatbeltBuzzerOsc.frequency.value = 1820;

    this.seatbeltBuzzerHarmOsc = ctx.createOscillator();
    this.seatbeltBuzzerHarmOsc.type = 'sawtooth';
    this.seatbeltBuzzerHarmOsc.frequency.value = 1820;

    const sbHarmGain = ctx.createGain();
    sbHarmGain.gain.value = 0.28;

    const sbEnclosureBody = ctx.createBiquadFilter();
    sbEnclosureBody.type = 'lowshelf';
    sbEnclosureBody.frequency.value = 650;
    sbEnclosureBody.gain.value = 4.5;

    const sbPiezoPeak = ctx.createBiquadFilter();
    sbPiezoPeak.type = 'peaking';
    sbPiezoPeak.frequency.value = 2300;
    sbPiezoPeak.Q.value = 2.2;
    sbPiezoPeak.gain.value = 4.5;

    const sbFilter = ctx.createBiquadFilter();
    sbFilter.type = 'lowpass';
    sbFilter.frequency.value = 5200;
    sbFilter.Q.value = 1.0;

    this.seatbeltBuzzerGain = ctx.createGain();
    this.seatbeltBuzzerGain.gain.value = 0;

    this.seatbeltMasterGain = ctx.createGain();
    this.seatbeltMasterGain.gain.value = 0.8;

    this.brandChimeGateGain = ctx.createGain();
    this.brandChimeGateGain.gain.value = 0;
    this.brandChimeGateGain.connect(this.seatbeltMasterGain);

    this.seatbeltBuzzerOsc.connect(sbEnclosureBody);
    this.seatbeltBuzzerHarmOsc.connect(sbHarmGain);
    sbHarmGain.connect(sbEnclosureBody);
    sbEnclosureBody.connect(sbPiezoPeak);
    sbPiezoPeak.connect(sbFilter);
    sbFilter.connect(this.seatbeltBuzzerGain);
    this.seatbeltBuzzerGain.connect(this.seatbeltMasterGain);
    this.seatbeltMasterGain.connect(ctx.destination);

    this.seatbeltBuzzerOsc.start();
    this.seatbeltBuzzerHarmOsc.start();

    this.isInitialized = true;
  }

  private async initWorklet(ctx: AudioContext): Promise<void> {
    if (this.workletLoading || this.workletReady) return;
    if (!('audioWorklet' in ctx) || typeof AudioWorkletNode === 'undefined') return;
    this.workletLoading = true;
    try {
      await ctx.audioWorklet.addModule('/audio/premio-worklet.js?v=multi_engine_v14');
      if (this.ctx !== ctx || !this.workletGain) return;
      const node = new AudioWorkletNode(ctx, 'premio-engine-processor', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [1],
      });
      node.connect(this.workletGain);
      this.workletNode = node;
      this.workletReady = true;
    } catch {
      // Fall back transparently to the Web Audio oscillator synthesis graph
    } finally {
      this.workletLoading = false;
    }
  }

  private applyOutputProfile(profile: AudioOutputProfile, now: number): void {
    if (
      !this.outputHighpass ||
      !this.outputLowFilter ||
      !this.outputMidFilter ||
      !this.outputPresenceFilter ||
      !this.outputHighFilter ||
      !this.compressor
    ) {
      return;
    }
    this.lastAudioProfile = profile;
    const tc = 0.045;

    let hpHz = 24;
    let hpQ = 0.7;
    let lowHz = 110;
    let lowDb = 0;
    let midHz = 250;
    let midQ = 0.9;
    let midDb = 0;
    let presHz = 2400;
    let presQ = 1.0;
    let presDb = 0;
    let highHz = 6500;
    let highDb = 0;
    let thresh = -14;
    let knee = 14;
    let ratio = 5.5;
    let atk = 0.003;
    let rel = 0.16;
    let winPan = 0.42;
    let windPan = 0.36;

    if (profile === 'HEADPHONES') {
      hpHz = 22;
      hpQ = 0.7;
      lowHz = 85;
      lowDb = 2.2;
      midHz = 250;
      midQ = 0.85;
      midDb = -0.8;
      presHz = 2600;
      presQ = 1.0;
      presDb = 1.0;
      highHz = 7200;
      highDb = 1.2;
      thresh = -12;
      knee = 18;
      ratio = 3.5;
      atk = 0.004;
      rel = 0.19;
      winPan = 0.56;
      windPan = 0.48;
    } else if (profile === 'PHONE_SPEAKERS') {
      hpHz = 125;
      hpQ = 0.85;
      lowHz = 180;
      lowDb = -4.5;
      midHz = 280;
      midQ = 1.1;
      midDb = 4.8;
      presHz = 2200;
      presQ = 0.95;
      presDb = 3.5;
      highHz = 5800;
      highDb = -2.0;
      thresh = -16;
      knee = 10;
      ratio = 8.5;
      atk = 0.002;
      rel = 0.12;
      winPan = 0.14;
      windPan = 0.12;
    } else if (profile === 'LAPTOP_SPEAKERS') {
      hpHz = 78;
      hpQ = 0.75;
      lowHz = 140;
      lowDb = -2.0;
      midHz = 240;
      midQ = 1.0;
      midDb = 3.2;
      presHz = 2800;
      presQ = 0.95;
      presDb = 2.4;
      highHz = 6500;
      highDb = 0.8;
      thresh = -15;
      knee = 12;
      ratio = 6.5;
      atk = 0.0025;
      rel = 0.14;
      winPan = 0.28;
      windPan = 0.24;
    }

    this.outputHighpass.frequency.setTargetAtTime(hpHz, now, tc);
    this.outputHighpass.Q.setTargetAtTime(hpQ, now, tc);
    this.outputLowFilter.frequency.setTargetAtTime(lowHz, now, tc);
    this.outputLowFilter.gain.setTargetAtTime(lowDb, now, tc);
    this.outputMidFilter.frequency.setTargetAtTime(midHz, now, tc);
    this.outputMidFilter.Q.setTargetAtTime(midQ, now, tc);
    this.outputMidFilter.gain.setTargetAtTime(midDb, now, tc);
    this.outputPresenceFilter.frequency.setTargetAtTime(presHz, now, tc);
    this.outputPresenceFilter.Q.setTargetAtTime(presQ, now, tc);
    this.outputPresenceFilter.gain.setTargetAtTime(presDb, now, tc);
    this.outputHighFilter.frequency.setTargetAtTime(highHz, now, tc);
    this.outputHighFilter.gain.setTargetAtTime(highDb, now, tc);

    this.compressor.threshold.setTargetAtTime(thresh, now, tc);
    this.compressor.knee.setTargetAtTime(knee, now, tc);
    this.compressor.ratio.setTargetAtTime(ratio, now, tc);
    this.compressor.attack.setTargetAtTime(atk, now, tc);
    this.compressor.release.setTargetAtTime(rel, now, tc);

    if (this.windowPanner && 'pan' in this.windowPanner) {
      this.windowPanner.pan.setTargetAtTime(winPan, now, tc);
    }
    if (this.windPanner && 'pan' in this.windPanner) {
      this.windPanner.pan.setTargetAtTime(windPan, now, tc);
    }
  }

  public update(state: SimulatorState, settings: SimulatorSettings): void {
    if (!this.ctx || !this.isInitialized || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const mix = settings.audioMix ?? DEFAULT_AUDIO_MIXER_SETTINGS;
    this.currentMix = mix;
    const profile = settings.audioOutputProfile ?? 'BALANCED';
    if (profile !== this.lastAudioProfile) {
      this.applyOutputProfile(profile, now);
    }

    const targetVol = settings.muted ? 0 : settings.volume * 0.50;
    this.masterGain.gain.setTargetAtTime(targetVol, now, 0.035);
    const buzzerLevel = settings.muted ? 0 : settings.volume * settings.buzzers.volume * 0.65;
    this.seatbeltMasterGain?.gain.setTargetAtTime(buzzerLevel, now, 0.025);

    // Throttle continuous oscillator & biquad filter coefficient scheduling (~40 Hz)
    // to prevent AudioParam automation floods and filter-step crackling on 60–120 Hz displays
    if (now - this.lastContinuousUpdateAt >= 0.024) {
      this.lastContinuousUpdateAt = now;
      const spec = getEngineSpec(settings.engineVariant);
      const is1AZ = settings.engineVariant === '1AZ-FSE';
      const is2JZ = settings.engineVariant === '2JZ-GTE';
      const isVw = settings.engineVariant === '2.0-TDI';
      const variantPitch = spec.workletPitchScale;

      const isEngineActive = state.isRunning && state.rpm > 60;
      const load = Math.max(state.throttle, state.torqueConverterSlip * 0.35);
      const dfcoCoast = state.throttle < 0.03 && state.actualGear !== 0 && state.rpm > 1450;
      const isPremio =
        settings.engineVariant === '1ZZ-FE' ||
        settings.engineVariant === '1ZZ-FE-4WD' ||
        settings.engineVariant === '1NZ-FE' ||
        settings.engineVariant === '1AZ-FSE';
      const isCorollaXli = settings.engineVariant === '2NZ-FE';
      const fuelCap = is2JZ ? 7150 : isVw ? 4950 : isPremio ? 6450 : isCorollaXli ? 6520 : spec.fuelCutRpm - 50;
      let limiter = 1.0;
      if (isEngineActive && state.rpm > fuelCap && (isPremio ? state.turbineRpm < fuelCap : true)) {
        limiter = Math.sin(performance.now() * 0.075) > -0.15 ? 1.0 : 0.38;
      }

      const coldKnock = spec.isDiesel
        ? Math.max(0, Math.min(1, (65 - state.coolantTempC) / 115))
        : 0;

      const tunedSpec = getTunedEngineSpec(
        settings.engineVariant,
        settings.transmissionOverride,
        settings.mods
      );
      const tuning = tunedSpec.tuning;
      const isCoyote = settings.engineVariant === 'COYOTE-V8';
      const isAmgV8 = settings.engineVariant === 'M156-V8';
      const baseTurboStyle =
        settings.engineVariant === 'VR38-V6TT'
          ? 1
          : settings.engineVariant === '13B-ROTARY'
          ? 3
          : settings.engineVariant === 'POWERSTROKE-V8'
          ? 4
          : settings.engineVariant === '2.0-TDI'
          ? 5
          : 2; // Default atmospheric blow-off valve ("PSSSH!"); stututu only when explicitly selected in Garage
      const bovOverrideStyle =
        tuning.bovStyleCode === 1
          ? 0 // Explicit Surge Stututu
          : tuning.bovStyleCode === 2
          ? 2 // TiAL Pshhh
          : tuning.bovStyleCode === 3
          ? 1 // Dual Twin Chirp
          : tuning.bovStyleCode === 4
          ? 3 // Sequential Double Purge
          : tuning.bovStyleCode === 5
          ? 1 // Recirc quiet (matched cleanly)
          : baseTurboStyle;

      const misfireCutVal = state.misfireActive
        ? Math.max(0.2, 1 - state.misfireIntensity * 0.68)
        : 1;
      const roughnessVal = Math.max(
        0,
        Math.min(1, Math.max(state.idleInstability, state.misfireIntensity * 0.7, (state.manualLugLevel || 0) * 0.92))
      );
      const effectiveItb = spec.isItb || settings.mods?.intake === 'ITB_STACKS';

      if (this.workletReady && this.workletNode) {
        const params = this.workletNode.parameters;
        params.get('rpm')?.setTargetAtTime(isEngineActive ? state.rpm : 0, now, 0.022);
        params.get('throttle')?.setTargetAtTime(state.throttle, now, 0.022);
        params.get('load')?.setTargetAtTime(load, now, 0.022);
        params.get('active')?.setTargetAtTime(isEngineActive ? 1 : 0, now, 0.022);
        params.get('pitchScale')?.setTargetAtTime(variantPitch, now, 0.015);
        params.get('balanceShafts')?.setTargetAtTime(is1AZ ? 1 : 0, now, 0.015);
        params.get('dfco')?.setTargetAtTime(dfcoCoast ? 1 : 0, now, 0.025);
        params.get('limiterCut')?.setTargetAtTime(limiter, now, 0.012);
        params.get('cylinders')?.setTargetAtTime(spec.cylinders, now, 0.015);
        params.get('turboSpool')?.setTargetAtTime(tunedSpec.hasTurbo && isEngineActive ? state.turboSpool : 0, now, 0.014);
        params.get('turboBoost')?.setTargetAtTime(tunedSpec.hasTurbo && isEngineActive ? state.turboBoostPsi : 0, now, 0.014);
        params.get('flutterAmount')?.setTargetAtTime(tunedSpec.hasTurbo && isEngineActive ? state.turboFlutterAmount : 0, now, 0.006);
        params.get('dieselMode')?.setTargetAtTime(spec.isDiesel ? 1 : 0, now, 0.015);
        params.get('coldKnock')?.setTargetAtTime(coldKnock, now, 0.03);
        params.get('engineType')?.setTargetAtTime(spec.workletEngineType, now, 0.01);
        params.get('vtecEngaged')?.setTargetAtTime(spec.isVtec && state.vtecEngaged ? 1 : 0, now, 0.018);
        params.get('itbMode')?.setTargetAtTime(effectiveItb ? 1 : 0, now, 0.01);
        params.get('heavyV8')?.setTargetAtTime(isCoyote ? 1 : 0, now, 0.015);
        params.get('turboStyle')?.setTargetAtTime(bovOverrideStyle, now, 0.01);
        params.get('engineLevel')?.setTargetAtTime(mix.engine, now, 0.02);
        params.get('turboLevel')?.setTargetAtTime(mix.turbo, now, 0.02);
        params.get('misfireCut')?.setTargetAtTime(misfireCutVal, now, 0.012);
        params.get('roughness')?.setTargetAtTime(roughnessVal, now, 0.025);
        params.get('turboEnabled')?.setTargetAtTime(tunedSpec.hasTurbo ? 1 : 0, now, 0.015);
        params.get('superchargerMode')?.setTargetAtTime(tuning.isSupercharged ? 1 : 0, now, 0.015);
        params.get('exhaustBark')?.setTargetAtTime(tuning.exhaustBark, now, 0.025);
        params.get('intakeRoar')?.setTargetAtTime(tuning.intakeRoar, now, 0.025);
        params.get('exhaustVolGain')?.setTargetAtTime(tuning.exhaustVolumeGain, now, 0.025);
        params.get('camChop')?.setTargetAtTime(tuning.camChop, now, 0.025);

        // Mute fallback oscillators cleanly once the real-time AudioWorklet is active
        this.engineCombustLevelGain!.gain.setTargetAtTime(0, now, 0.035);
        this.intakePinkGain!.gain.setTargetAtTime(0, now, 0.035);
        this.valvetrainLevelGain!.gain.setTargetAtTime(0, now, 0.035);
        this.fallbackSurgeGain?.gain.setTargetAtTime(0, now, 0.02);
        this.fallbackWhineGain?.gain.setTargetAtTime(0, now, 0.02);
      }

      if (isEngineActive) {
        const rpm = Math.max(80, Math.min(18000, state.rpm * variantPitch));
        const rpmNorm = Math.min(1.25, rpm / Math.max(4800, tunedSpec.redlineRpm));

        if (!this.workletReady) {
          const crankHz = Math.max(4.0, rpm / 60);
          const fireHz = crankHz * (spec.cylinders / 2);
          const fourthOrderHz = fireHz * 2;

          this.combustFundOsc!.frequency.setTargetAtTime(fireHz, now, 0.025);
          this.combust4thOsc!.frequency.setTargetAtTime(fourthOrderHz, now, 0.025);
          this.combustHarmOsc!.frequency.setTargetAtTime(crankHz, now, 0.025);
          this.valvetrainPulseOsc!.frequency.setTargetAtTime(fireHz, now, 0.025);

          const fundScale = is1AZ ? 0.94 : 1.0;
          const fourthScale = is1AZ ? 1.1 : 1.0;
          this.combustFundGain!.gain.setTargetAtTime((0.36 + load * 0.07 - rpmNorm * 0.03) * fundScale, now, 0.032);
          this.combust4thGain!.gain.setTargetAtTime((0.12 + rpmNorm * 0.10 + load * 0.05) * fourthScale, now, 0.032);
          this.combustHarmGain!.gain.setTargetAtTime(0.10 + rpmNorm * 0.09 + load * 0.04, now, 0.032);

          const baseLfoDepth = Math.max(0, 1 - (rpm - 700) / 900) * (is1AZ || is2JZ ? 0.008 : 0.012);
          const lfoDepth = Math.max(
            baseLfoDepth,
            state.idleInstability * 0.045 * Math.max(0.25, 1 - (rpm - 650) / 1400)
          );
          this.idleLfoGain!.gain.setTargetAtTime(lfoDepth, now, 0.06);

          const camShiftThresh = spec.isVtec ? spec.vtecCrossoverRpm : 3950;
          const vvtiBlend = spec.isVtec
            ? state.vtecEngaged
              ? Math.max(0.55, Math.min(1, (rpm - camShiftThresh) / 450))
              : 0
            : Math.max(0, Math.min(1, (rpm - camShiftThresh) / 500));
          const vvtiDb = vvtiBlend * ((spec.isVtec ? 4.2 : 2.6) + state.throttle * 1.1);
          this.vvtiBoostFilter!.gain.setTargetAtTime(vvtiDb, now, 0.05);
          this.vvtiDryGain!.gain.setTargetAtTime(0.92 - vvtiBlend * 0.30, now, 0.045);
          this.vvtiWetGain!.gain.setTargetAtTime(0.08 + vvtiBlend * 0.45, now, 0.045);

          const ectShiftDip = state.shiftBlendProgress < 0.88 ? 0.82 : 1.0;
          const combustAmp =
            (dfcoCoast ? 0.22 + rpmNorm * 0.10 : 0.40 + rpmNorm * 0.15 + load * 0.14) *
            ectShiftDip *
            limiter *
            misfireCutVal *
            tuning.exhaustVolumeGain *
            mix.engine;
          this.engineCombustLevelGain!.gain.setTargetAtTime(combustAmp, now, 0.032);

          if (tunedSpec.hasTurbo && !spec.isDiesel) {
            const chopPulse = Math.pow(Math.max(0, Math.sin(state.turboFlutterPhase)), 1.6);
            const intakeFallback = Math.pow(state.throttle, 0.8) * (0.04 + state.turboSpool * 0.14);
            const surgeFallback = state.turboFlutterAmount * (0.10 + 0.34 * chopPulse);
            this.fallbackSurgeBp?.frequency.setTargetAtTime(
              state.turboFlutterAmount > 0.02
                ? 680 + state.turboFlutterAmount * 720 + chopPulse * 280
                : 580 + state.turboSpool * 960,
              now,
              0.015
            );
            this.fallbackSurgeBp?.Q.setTargetAtTime(state.turboFlutterAmount > 0.02 ? 2.8 : 1.0, now, 0.02);
            this.fallbackSurgeGain?.gain.setTargetAtTime((surgeFallback + intakeFallback) * mix.turbo, now, 0.01);
            this.fallbackWhineOsc?.frequency.setTargetAtTime(1850 + state.turboSpool * 5200, now, 0.02);
            this.fallbackWhineGain?.gain.setTargetAtTime(
              Math.pow(state.turboSpool, 1.1) * (0.025 + state.throttle * 0.06) * (1 - state.turboFlutterAmount * 0.6) * mix.turbo,
              now,
              0.015
            );
          } else if (spec.isDiesel) {
            this.fallbackSurgeGain?.gain.setTargetAtTime(0, now, 0.02);
            this.fallbackWhineOsc?.frequency.setTargetAtTime(1750 + state.turboSpool * 4000, now, 0.02);
            this.fallbackWhineGain?.gain.setTargetAtTime(
              Math.pow(state.turboSpool, 1.0) * (0.022 + state.throttle * 0.055) * mix.turbo,
              now,
              0.015
            );
          } else {
            this.fallbackSurgeGain?.gain.setTargetAtTime(0, now, 0.02);
            this.fallbackWhineGain?.gain.setTargetAtTime(0, now, 0.02);
          }

          this.intakePinkGain!.gain.setTargetAtTime(0, now, 0.04);
          this.valvetrainLevelGain!.gain.setTargetAtTime(
            spec.isDiesel ? (0.08 + coldKnock * 0.14) * (dfcoCoast ? 0.2 : 1) * mix.engine : 0,
            now,
            0.03
          );
        }

        const hasMechanicalKnock =
          state.engineHealth === 'MONEY_SHIFTED' ||
          state.oilPressureLow ||
          state.coolantTempC >= 118;
        if (hasMechanicalKnock) {
          const knockPulse = Math.sin(performance.now() * state.rpm * 0.0005) > 0.5 ? 1 : 0.12;
          const knockLevel =
            state.engineHealth === 'MONEY_SHIFTED'
              ? 0.14
              : state.oilPressureLow && state.coolantTempC >= 118
              ? 0.12
              : state.oilPressureLow
              ? 0.085
              : 0.07;
          this.knockOsc!.frequency.setTargetAtTime(
            (state.oilPressureLow ? 165 : 140) + rpmNorm * 120,
            now,
            0.03
          );
          this.knockGain!.gain.setTargetAtTime(knockLevel * knockPulse * mix.engine, now, 0.025);
        } else {
          this.knockGain!.gain.setTargetAtTime(0, now, 0.04);
        }
      } else {
        this.engineCombustLevelGain!.gain.setTargetAtTime(0, now, 0.045);
        this.intakePinkGain!.gain.setTargetAtTime(0, now, 0.04);
        this.valvetrainLevelGain!.gain.setTargetAtTime(0, now, 0.04);
        this.knockGain!.gain.setTargetAtTime(0, now, 0.04);
        this.fallbackSurgeGain?.gain.setTargetAtTime(0, now, 0.03);
        this.fallbackWhineGain?.gain.setTargetAtTime(0, now, 0.03);
      }

      // Dual-Path Cabin vs Open Window Split
      const isLfa = settings.engineVariant === '1LR-V10';
      const isRotary = spec.isRotary;
      const isSportsVoice =
        !spec.isDiesel &&
        !isRotary &&
        (is2JZ ||
          spec.isV8 ||
          spec.isVtec ||
          effectiveItb ||
          spec.isBoxer ||
          spec.isV6 ||
          tuning.exhaustBark >= 0.3 ||
          tunedSpec.hasTurbo);
      const isBike = spec.vehicleKind === 'BIKE';
      const winPos = isBike ? 1.0 : state.windowPosition ?? settings.windowCrack;
      const effectiveCrack = isBike ? 1.0 : state.doorOpen ? Math.max(winPos, 0.55) : winPos;
      // Curve acoustic aperture so 0% = quiet sealed cabin, 22% = crack bleed, 50-100% = full outdoor voice
      const acousticOpen = effectiveCrack <= 0.45 ? effectiveCrack : 0.45 + (effectiveCrack - 0.45) * 0.55;
      const exhaustCabinBleed = tuning.exhaustBark * 0.14;
      const cabinWeight = isCoyote
        ? Math.max(0.45, 0.90 - acousticOpen * 0.58)
        : isRotary
        ? Math.max(0.40, 0.88 - acousticOpen * 0.64)
        : isLfa
        ? Math.max(0.38, 0.88 - acousticOpen * 0.65)
        : isSportsVoice
        ? Math.max(0.38, 0.88 - acousticOpen * 0.64)
        : isCorollaXli
        ? Math.max(0.42, 0.90 - acousticOpen * 0.62)
        : spec.isDiesel
        ? Math.max(0.44, 0.89 - acousticOpen * 0.62)
        : Math.max(0.4, 0.90 - acousticOpen * 0.64);
      const windowWeight = isCoyote
        ? Math.min(1.10, Math.max(0.24 + exhaustCabinBleed, acousticOpen * 1.05 + exhaustCabinBleed))
        : isRotary
        ? Math.min(1.12, Math.max(0.32 + exhaustCabinBleed, acousticOpen * 1.08 + exhaustCabinBleed) + state.turboSpool * 0.08 + state.turboFlutterAmount * 0.10)
        : isLfa
        ? Math.min(1.12, Math.max(0.30 + exhaustCabinBleed, acousticOpen * 1.10 + exhaustCabinBleed) + state.turboSpool * 0.07 + state.turboFlutterAmount * 0.10 + (state.vtecEngaged ? 0.14 : 0))
        : isSportsVoice
        ? Math.min(1.14, Math.max(0.34 + exhaustCabinBleed, acousticOpen * 1.10 + exhaustCabinBleed) + state.turboSpool * 0.07 + state.turboFlutterAmount * 0.10 + (state.vtecEngaged ? 0.14 : 0))
        : isCorollaXli
        ? Math.min(1.02, Math.max(0.14 + exhaustCabinBleed, acousticOpen * 0.98 + exhaustCabinBleed))
        : spec.isDiesel
        ? Math.min(1.08, Math.max(0.26 + exhaustCabinBleed, acousticOpen * 1.08 + exhaustCabinBleed))
        : Math.min(1.0, Math.max(0.16 + exhaustCabinBleed, acousticOpen * 1.02 + exhaustCabinBleed));
      const rpmNormSafe = Math.min(1.25, (state.rpm * variantPitch) / Math.max(5000, tunedSpec.redlineRpm));
      const loadSafe = Math.max(state.throttle, state.torqueConverterSlip * 0.35);

      const boomHz = isCoyote ? 82 : isRotary ? 82 : isAmgV8 ? 92 : isCorollaXli ? 108 : spec.isDiesel && spec.isV8 ? 88 : 102;
      const boomDb = (isCoyote ? 5.2 : isRotary ? 3.2 : isAmgV8 ? 4.4 : isCorollaXli ? 2.8 : spec.isDiesel && spec.isV8 ? 3.8 : 2.6) + tuning.exhaustBark * 2.0;
      this.cabinBoomFilter!.frequency.setTargetAtTime(boomHz, now, 0.04);
      this.cabinBoomFilter!.gain.setTargetAtTime(boomDb, now, 0.04);

      const exhaustOpenHzBoost = tuning.exhaustBark * 1250 + tuning.intakeRoar * 650;
      const cabinLpHz = isCoyote
        ? 680 + Math.min(1.15, rpmNormSafe) * 1120 + loadSafe * 340 + exhaustOpenHzBoost * 0.65
        : isRotary
        ? 580 + Math.min(1.15, rpmNormSafe) * 1650 + loadSafe * 460 + state.turboSpool * 1250 + state.turboFlutterAmount * 900 + exhaustOpenHzBoost * 0.55
        : isLfa
        ? 880 + Math.min(1.15, rpmNormSafe) * 1150 + state.turboSpool * 1250 + state.turboFlutterAmount * 850 + (state.vtecEngaged ? 520 : 0) + exhaustOpenHzBoost * 0.5
        : isSportsVoice
        ? 1040 + Math.min(1.15, rpmNormSafe) * 1680 + loadSafe * 380 + state.turboSpool * 1250 + state.turboFlutterAmount * 850 + (state.vtecEngaged ? 620 : 0) + exhaustOpenHzBoost * 0.55
        : isCorollaXli
        ? 520 + Math.min(1.15, rpmNormSafe) * 780 + loadSafe * 210 + exhaustOpenHzBoost * 0.55
        : spec.isDiesel
        ? 680 + Math.min(1.1, rpmNormSafe) * 920 + loadSafe * 380 + state.turboSpool * 720 + exhaustOpenHzBoost * 0.45
        : 540 + Math.min(1.1, rpmNormSafe) * 860 + loadSafe * 260 + exhaustOpenHzBoost;
      this.cabinLowpass1!.frequency.setTargetAtTime(cabinLpHz, now, 0.025);
      this.cabinLowpass2!.frequency.setTargetAtTime(
        cabinLpHz + (isCoyote ? 380 : isRotary ? 280 : isLfa ? 460 : isSportsVoice ? 760 : isCorollaXli ? 280 : spec.isDiesel ? 340 : 280 + tuning.exhaustBark * 320),
        now,
        0.025
      );
      this.windowLowpass!.frequency.setTargetAtTime(
        isCoyote
          ? 5200 + effectiveCrack * 2600 + tuning.exhaustBark * 1800
          : isRotary
          ? 3400 + effectiveCrack * 3600 + Math.min(1.1, rpmNormSafe) * 1400 + tuning.exhaustBark * 1200
          : isLfa
          ? 3600 + effectiveCrack * 4400 + tuning.exhaustBark * 1200
          : isSportsVoice
          ? 5200 + effectiveCrack * 5600 + tuning.exhaustBark * 1400
          : isCorollaXli
          ? 3400 + effectiveCrack * 2400 + tuning.exhaustBark * 1500
          : spec.isDiesel
          ? 4800 + effectiveCrack * 2400 + tuning.exhaustBark * 1200
          : 4200 + effectiveCrack * 2800 + tuning.exhaustBark * 1800,
        now,
        0.04
      );
      this.cabinMixGain!.gain.setTargetAtTime(cabinWeight, now, 0.035);
      this.windowBleedGain!.gain.setTargetAtTime(windowWeight, now, 0.025);

      this.windowDelayWetGain!.gain.setTargetAtTime(0, now, 0.05);
      this.roadReflectGain!.gain.setTargetAtTime(0, now, 0.055);
      if (state.speedKmh > 16 && effectiveCrack > 0.04) {
        const speedFrac = Math.min(1, (state.speedKmh - 16) / 135);
        const bikeWindMult = isBike ? 1.45 : 1.0;
        const windAmp = Math.pow(speedFrac, 1.45) * Math.min(1, effectiveCrack * 1.1) * 0.052 * bikeWindMult * mix.tiresAndWind;
        this.windBandpass!.frequency.setTargetAtTime(95 + speedFrac * 180 + effectiveCrack * 85, now, 0.06);
        this.windGain!.gain.setTargetAtTime(windAmp, now, 0.07);
      } else {
        this.windGain!.gain.setTargetAtTime(0, now, 0.06);
      }

      // 2. Pre-Rendered Mechanical Starter Motor (skipped on mechanical kick-start bikes)
      const currentStarterClass = getStarterClassForEngine(settings.engineVariant, spec);
      this.lastStarterClass = currentStarterClass;
      if (!spec.hasKickStarter && state.isCranking && this.ctx && this.starterBuffers && this.starterBodyFilter && this.starterGain) {
        const starterClass = currentStarterClass;
        const tempFactor =
          state.coolantTempC >= -20
            ? 0.56 + Math.max(0, Math.min(1, (state.coolantTempC + 20) / 48)) * 0.44
            : Math.max(0.42, 0.56 + ((state.coolantTempC + 20) / 30) * 0.14);
        const voltFactor = Math.max(0.66, Math.min(1.06, 0.66 + ((state.batteryVoltage - 9.2) / 3.6) * 0.38));
        const coldStruggle =
          state.coolantTempC < 6
            ? 1 + Math.sin(state.crankPhase * 1.5) * (0.048 * Math.min(1, (6 - state.coolantTempC) / 28))
            : 1;
        // Subtle fine tuning for closely related engine pairs so every single car sounds distinct
        const variantRateOffset =
          settings.engineVariant === '2NZ-FE'
            ? 1.05
            : settings.engineVariant === '1NZ-FE'
            ? 0.97
            : settings.engineVariant === '1ZZ-FE-4WD'
            ? 0.96
            : settings.engineVariant === '1AZ-FSE'
            ? 0.93
            : settings.engineVariant === 'B16B-VTEC'
            ? 1.04
            : settings.engineVariant === 'F20C-VTEC'
            ? 0.95
            : settings.engineVariant === 'POWERSTROKE-V8'
            ? 0.98
            : settings.engineVariant === 'M156-V8'
            ? 0.99
            : settings.engineVariant === '1LR-V10'
            ? 1.02
            : settings.engineVariant === 'F140-V12'
            ? 1.03
            : settings.engineVariant === 'SCANIA-V8'
            ? 0.94
            : settings.engineVariant === 'VOLVO-D16'
            ? 0.97
            : settings.engineVariant === 'CUMMINS-ISX'
            ? 0.91
            : settings.engineVariant === 'MAN-TGX-D26'
            ? 1.02
            : settings.engineVariant === 'HAYABUSA-1340'
            ? 0.95
            : settings.engineVariant === 'NINJA-ZX10R'
            ? 1.04
            : 1.0;

        const targetRate = Math.max(
          0.44,
          Math.min(1.16, tempFactor * voltFactor * variantRateOffset * coldStruggle)
        );
        const warmthNorm = Math.max(0, Math.min(1, tempFactor * voltFactor));
        const cutoffHz =
          spec.isRotary
            ? 920 + warmthNorm * 1350
            : spec.isDiesel
            ? 1020 + warmthNorm * 1550
            : spec.cylinders >= 10
            ? 1450 + warmthNorm * 2350
            : 1180 + warmthNorm * 1950;

        if (!this.starterCrankActive || this.starterActiveClass !== starterClass || !this.starterBufferSrc) {
          if (this.starterStopTimer !== null) {
            window.clearTimeout(this.starterStopTimer);
            this.starterStopTimer = null;
          }
          if (this.starterBufferSrc) {
            try {
              this.starterBufferSrc.stop();
              this.starterBufferSrc.disconnect();
            } catch {
              // ignore already stopped buffer source
            }
          }
          const src = this.ctx.createBufferSource();
          src.buffer = this.starterBuffers[starterClass];
          src.loop = true;
          src.playbackRate.setValueAtTime(targetRate, now);
          src.connect(this.starterBodyFilter);
          src.start(this.starterCrankActive ? now : now + 0.016);
          this.starterBufferSrc = src;
          this.starterActiveClass = starterClass;
          this.starterCrankActive = true;
        } else {
          this.starterBufferSrc.playbackRate.setTargetAtTime(targetRate, now, 0.032);
        }

        this.starterBodyFilter.frequency.setTargetAtTime(cutoffHz, now, 0.038);
        const starterAmp = getStarterNominalGain(starterClass) * mix.starter;
        this.starterGain.gain.setTargetAtTime(starterAmp, now, 0.016);
      } else if (this.starterCrankActive && this.starterGain) {
        this.starterCrankActive = false;
        const caught = state.isRunning;
        const relClass = this.starterActiveClass ?? currentStarterClass;
        if (this.starterBufferSrc && this.ctx) {
          const curRate = this.starterBufferSrc.playbackRate.value;
          this.starterBufferSrc.playbackRate.setTargetAtTime(
            caught ? Math.min(1.36, curRate * 1.18) : Math.max(0.35, curRate * 0.62),
            now,
            0.024
          );
        }
        this.starterGain.gain.setTargetAtTime(0, now, caught ? 0.026 : 0.04);
        if (caught) {
          this.playStarterRelease(relClass);
        }
        const dyingSrc = this.starterBufferSrc;
        this.starterBufferSrc = null;
        this.starterActiveClass = null;
        if (dyingSrc) {
          this.starterStopTimer = window.setTimeout(() => {
            try {
              dyingSrc.stop();
              dyingSrc.disconnect();
            } catch {
              // ignore cleanup
            }
            this.starterStopTimer = null;
          }, 140);
        }
      } else if (this.starterGain) {
        this.starterGain.gain.setTargetAtTime(0, now, 0.03);
      }

      // 3. Reverse planetary gear hum + worn/slipping whine + hydraulic retarder turbine whine
      if (state.speedKmh > 1.5 && state.actualGear === -1) {
        const whineHz = Math.min(420, 170 + state.speedKmh * 7.5);
        const whineAmp = Math.min(0.014, state.speedKmh * 0.0008) * mix.mechanical;
        this.gearWhineOsc!.frequency.setTargetAtTime(whineHz, now, 0.04);
        this.gearWhineGain!.gain.setTargetAtTime(whineAmp, now, 0.05);
      } else if (
        spec.hasRetarder &&
        (state.retarderStage || 0) > 0 &&
        state.throttle < 0.04 &&
        state.speedKmh > 12
      ) {
        const retHz = Math.min(920, 320 + state.speedKmh * 4.5 + (state.retarderStage || 0) * 65);
        const retAmp = Math.min(0.032, (0.008 + (state.retarderStage || 0) * 0.007) * Math.min(1, state.speedKmh / 55)) * mix.mechanical;
        this.gearWhineOsc!.frequency.setTargetAtTime(retHz, now, 0.04);
        this.gearWhineGain!.gain.setTargetAtTime(retAmp, now, 0.05);
      } else if (
        state.isRunning &&
        state.actualGear !== 0 &&
        (state.transSlipAmount > 0.18 || state.transOverheated)
      ) {
        const wearWhineHz = Math.min(680, 220 + (state.rpm / 6000) * 340 + state.transSlipAmount * 140);
        const wearWhineAmp =
          Math.min(0.018, (state.transSlipAmount * 0.022 + (state.transOverheated ? 0.006 : 0))) *
          mix.mechanical;
        this.gearWhineOsc!.frequency.setTargetAtTime(wearWhineHz, now, 0.04);
        this.gearWhineGain!.gain.setTargetAtTime(wearWhineAmp, now, 0.05);
      } else {
        this.gearWhineGain!.gain.setTargetAtTime(0, now, 0.05);
      }

      // 3b. Tire Screech / Slip & ABS Modulator Chatter
      const curWinPos = isBike ? 1.0 : state.windowPosition ?? settings.windowCrack;
      const cabinBleedMult = 0.42 + (state.doorOpen ? 0.55 : curWinPos * 0.65);
      const wheelSlipIntensity = Math.max(
        state.tireSmokeAmount,
        state.absActive ? 0.24 : 0,
        state.brakeLockRatio > 0.35 ? state.brakeLockRatio * 0.78 : 0
      );
      if (wheelSlipIntensity > 0.03) {
        const slipSpeedFactor = Math.min(1, Math.max(0.25, state.drivenWheelSpeedKmh / 65));
        const modWobble = Math.sin(performance.now() * 0.042) * 55;
        if (settings.roadSurface === 'DRY') {
          this.tireSkidBandpass!.frequency.setTargetAtTime(1450 + slipSpeedFactor * 420 + modWobble, now, 0.03);
          this.tireSkidBandpass!.Q.setTargetAtTime(2.1, now, 0.04);
          this.tireSkidNoiseGain!.gain.setTargetAtTime(wheelSlipIntensity * 0.055 * cabinBleedMult * mix.tiresAndWind, now, 0.03);

          const baseSquealHz = 840 + slipSpeedFactor * 260 + modWobble * 0.8;
          this.tireSquealOsc1!.frequency.setTargetAtTime(baseSquealHz, now, 0.025);
          this.tireSquealOsc2!.frequency.setTargetAtTime(baseSquealHz * 1.49, now, 0.025);
          this.tireSquealBandpass!.frequency.setTargetAtTime(baseSquealHz * 1.25, now, 0.03);
          this.tireSquealGain!.gain.setTargetAtTime(Math.max(0, wheelSlipIntensity - 0.06) * 0.038 * cabinBleedMult * mix.tiresAndWind, now, 0.025);
        } else {
          // Wet slush or snow spray: filtered spray hiss instead of dry asphalt shriek
          this.tireSkidBandpass!.frequency.setTargetAtTime(settings.roadSurface === 'WET' ? 1950 : 720, now, 0.035);
          this.tireSkidBandpass!.Q.setTargetAtTime(1.1, now, 0.04);
          this.tireSkidNoiseGain!.gain.setTargetAtTime(wheelSlipIntensity * 0.068 * cabinBleedMult * mix.tiresAndWind, now, 0.03);
          this.tireSquealGain!.gain.setTargetAtTime(0, now, 0.025);
        }
      } else {
        this.tireSkidNoiseGain!.gain.setTargetAtTime(0, now, 0.04);
        this.tireSquealGain!.gain.setTargetAtTime(0, now, 0.03);
      }

      if (state.absActive && state.speedKmh > 8) {
        const absPulseGate = Math.sin(performance.now() * 0.088) > -0.1 ? 1.0 : 0.22;
        this.absPumpOsc!.frequency.setTargetAtTime(132 + absPulseGate * 22, now, 0.012);
        this.absPumpGain!.gain.setTargetAtTime(0.038 * absPulseGate * mix.tiresAndWind, now, 0.012);
      } else {
        this.absPumpGain!.gain.setTargetAtTime(0, now, 0.025);
      }

      // 3c. HVAC Cabin Blower Airflow & A/C Compressor Belt/Condenser Load Hum (silenced on open-air bikes)
      const isHvacActive =
        !isBike &&
        (state.ignition === 'ON' || state.ignition === 'START') &&
        !state.isCranking &&
        state.acFanSpeed > 0;
      if (isHvacActive && this.acBlowerGain && this.acBlowerBandpass) {
        const maxFan = Math.max(4, spec.climate.maxFanSteps);
        const fanFrac = Math.min(1, state.acFanSpeed / maxFan);
        const defrostAirBoost = state.acVentMode === 'DEFROST' ? 1.18 : 1.0;
        const recircResonance = state.acRecirculate ? 1.14 : 1.0;
        const targetHz = (310 + fanFrac * 490) * (state.acVentMode === 'DEFROST' ? 1.15 : 1.0);
        const targetBlowerAmp = Math.pow(fanFrac, 1.35) * 0.042 * defrostAirBoost * recircResonance * mix.hvac;
        this.acBlowerBandpass.frequency.setTargetAtTime(targetHz, now, 0.05);
        this.acBlowerGain.gain.setTargetAtTime(targetBlowerAmp, now, 0.06);
      } else {
        this.acBlowerGain?.gain.setTargetAtTime(0, now, 0.06);
      }

      // Fixed compressor mechanical pitch (does not vary with RPM) and completely disappears > 1500 RPM
      const rpmVisibility =
        state.rpm <= 1250 ? 1 : state.rpm >= 1500 ? 0 : (1500 - state.rpm) / 250;

      if (
        state.isRunning &&
        state.acCompressorEngaged &&
        rpmVisibility > 0.001 &&
        this.acCompOsc &&
        this.acCompHarmOsc &&
        this.acCompFilter &&
        this.acCompGain
      ) {
        const fixedCompHz = 225;
        const windowFactor = 0.65 + (state.doorOpen ? 0.45 : curWinPos * 0.5);
        const steadyBlend = Math.min(1, Math.max(0.2, (state.acCompressorTimer - 0.12) / 0.35));
        this.acCompOsc.frequency.setTargetAtTime(fixedCompHz, now, 0.04);
        this.acCompHarmOsc.frequency.setTargetAtTime(fixedCompHz * 2.0, now, 0.04);
        this.acCompFilter.frequency.setTargetAtTime(490, now, 0.04);
        this.acCompGain.gain.setTargetAtTime(
          0.016 * windowFactor * steadyBlend * rpmVisibility * mix.hvac,
          now,
          0.05
        );
      } else {
        this.acCompGain?.gain.setTargetAtTime(0, now, 0.04);
      }
      // Radiator / coolant boil steam pressurised hiss when overheating past 103°C
      if (state.engineSteamIntensity > 0.08 && this.acCompHissFilter && this.acCompHissGain) {
        const boilBleed = 0.56 + (state.doorOpen ? 0.45 : curWinPos * 0.62);
        this.acCompHissFilter.frequency.setTargetAtTime(
          1950 + state.engineSteamIntensity * 1450,
          now,
          0.06
        );
        this.acCompHissFilter.Q.setTargetAtTime(1.5, now, 0.06);
        this.acCompHissGain.gain.setTargetAtTime(
          Math.min(0.075, state.engineSteamIntensity * 0.055 * boilBleed) * mix.mechanical,
          now,
          0.08
        );
      } else {
        this.acCompHissGain?.gain.setTargetAtTime(0, now, 0.05);
      }
    }

    // 4. Unified Brand Cluster Warning Chimes (Premio piezo buzzer kept untouched;
    //    all non-Premio engines use unique acoustic models & per-brand melodies/cadences)
    if (ctx.state === 'running') {
      const bz = settings.buzzers;
      const specBuzz = getEngineSpec(settings.engineVariant);
      const chimeProfile = getBrandChimeProfile(settings.engineVariant);
      const isRotaryShiftBeep =
        state.buzzerMode === 'NONE' &&
        state.isRunning &&
        specBuzz.shiftBuzzerRpm !== null &&
        state.rpm >= specBuzz.shiftBuzzerRpm;

      const g = this.seatbeltBuzzerGain!.gain;

      if (chimeProfile !== 'PREMIO' && !isRotaryShiftBeep) {
        // Ensure continuous Premio piezo node / shift-alert buzzer is cleanly silenced
        if (this.lastBuzzerOn || this.lastBuzzerMode !== 'NONE' || this.lastShiftBeepActive) {
          g.cancelScheduledValues(now);
          g.setTargetAtTime(0, now, 0.012);
          this.lastBuzzerOn = false;
          this.lastShiftBeepActive = false;
          this.lastBuzzerMode = 'NONE';
          this.nextKeyPairAudioTime = 0;
          this.nextReverseBeepAudioTime = 0;
        }

        // Non-Premio seatbelt alarm should stay latched for the whole alarm window
        // instead of slicing mid-phrase on Premio's square-wave pulse timer
        const effectiveAlert: BuzzerMode =
          state.buzzerMode !== 'NONE'
            ? state.buzzerMode
            : state.seatbeltAlarmActive
            ? 'SEATBELT'
            : 'NONE';

        if (effectiveAlert === 'NONE' || chimeProfile === 'SILENT') {
          if (this.lastBrandChimeAlert !== 'NONE') {
            this.brandChimeGateGain?.gain.cancelScheduledValues(now);
            this.brandChimeGateGain?.gain.setTargetAtTime(0, now, 0.018);
          }
          this.lastBrandChimeAlert = 'NONE';
          this.nextBrandChimeAt = 0;
        } else {
          if (
            effectiveAlert !== this.lastBrandChimeAlert ||
            chimeProfile !== this.lastBrandChimeProfile
          ) {
            this.lastBrandChimeAlert = effectiveAlert;
            this.lastBrandChimeProfile = chimeProfile;
            this.brandChimeGateGain?.gain.cancelScheduledValues(now);
            this.brandChimeGateGain?.gain.setValueAtTime(1.0, now);
            this.nextBrandChimeAt = now + 0.01;
          } else {
            this.brandChimeGateGain?.gain.setTargetAtTime(1.0, now, 0.012);
          }

          if (this.nextBrandChimeAt <= now + 0.06 && this.brandChimeGateGain) {
            const scheduledAt = Math.max(now + 0.005, this.nextBrandChimeAt);
            const cycleSec = scheduleBrandChimeCycle(
              chimeProfile,
              effectiveAlert as ChimeAlertType,
              ctx,
              this.brandChimeGateGain,
              scheduledAt
            );
            this.nextBrandChimeAt = scheduledAt + Math.max(0.08, cycleSec);
          }
        }
      } else {
        // Silence non-Premio brand chime gate if switching back to Premio or RX-7 8500+ shift beep
        if (this.lastBrandChimeAlert !== 'NONE') {
          this.brandChimeGateGain?.gain.cancelScheduledValues(now);
          this.brandChimeGateGain?.gain.setTargetAtTime(0, now, 0.015);
          this.lastBrandChimeAlert = 'NONE';
          this.nextBrandChimeAt = 0;
        }
        this.lastBrandChimeProfile = chimeProfile;

        const isLfaShiftChime = settings.engineVariant === '1LR-V10';
        const targetToneHz = isRotaryShiftBeep
          ? isLfaShiftChime
            ? 2489
            : 2850
          : state.buzzerMode === 'KEY_REMINDER'
          ? bz.keyReminder.toneHz
          : state.buzzerMode === 'REVERSE'
          ? bz.reverse.toneHz
          : state.buzzerMode === 'LIGHTS_ON'
          ? bz.lightsOn.toneHz
          : state.buzzerMode === 'MONEY_SHIFT'
          ? bz.moneyShift.toneHz
          : bz.seatbelt.toneHz;
        const desiredOscType = isRotaryShiftBeep && isLfaShiftChime ? 'triangle' : 'square';
        if (this.seatbeltBuzzerOsc!.type !== desiredOscType) {
          this.seatbeltBuzzerOsc!.type = desiredOscType;
        }
        this.seatbeltBuzzerOsc!.frequency.setTargetAtTime(targetToneHz, now, 0.015);
        this.seatbeltBuzzerHarmOsc!.frequency.setTargetAtTime(targetToneHz, now, 0.015);

        if (isRotaryShiftBeep) {
          this.lastShiftBeepActive = true;
          this.lastBuzzerMode = 'NONE';
          this.lastBuzzerOn = true;
          g.cancelScheduledValues(now);
          g.setTargetAtTime(0.085, now, 0.008);
        } else {
          if (this.lastShiftBeepActive) {
            this.lastShiftBeepActive = false;
            this.lastBuzzerOn = false;
            this.lastBuzzerMode = 'NONE';
            g.cancelScheduledValues(now);
            g.setTargetAtTime(0, now, 0.012);
          }
          if (state.buzzerMode === 'KEY_REMINDER') {
          this.nextReverseBeepAudioTime = 0;
          if (this.lastBuzzerMode !== 'KEY_REMINDER') {
            this.lastBuzzerMode = 'KEY_REMINDER';
            this.lastBuzzerOn = true;
            g.cancelScheduledValues(now);
            g.setValueAtTime(0, now);
            this.nextKeyPairAudioTime = now + 0.005;
          }
          const dur = Math.max(0.04, bz.keyReminder.durationSec);
          const gap = Math.max(0.03, bz.keyReminder.pairGapSec);
          const delay = Math.max(0.08, bz.keyReminder.delaySec);
          const cycle = dur * 2 + gap + delay;
          while (this.nextKeyPairAudioTime <= now + 0.06) {
            const t = Math.max(now + 0.002, this.nextKeyPairAudioTime);
            g.setValueAtTime(0, t);
            g.linearRampToValueAtTime(0.115, t + 0.004);
            g.setValueAtTime(0.115, t + dur);
            g.linearRampToValueAtTime(0, t + dur + 0.004);

            const t2 = t + dur + gap;
            g.setValueAtTime(0, t2);
            g.linearRampToValueAtTime(0.115, t2 + 0.004);
            g.setValueAtTime(0.115, t2 + dur);
            g.linearRampToValueAtTime(0, t2 + dur + 0.004);
            this.nextKeyPairAudioTime = t + cycle;
          }
        } else if (state.buzzerMode === 'REVERSE') {
          this.nextKeyPairAudioTime = 0;
          if (this.lastBuzzerMode !== 'REVERSE') {
            this.lastBuzzerMode = 'REVERSE';
            this.lastBuzzerOn = true;
            g.cancelScheduledValues(now);
            g.setValueAtTime(0, now);
            this.nextReverseBeepAudioTime = now + 0.015;
          }
          const dur = Math.max(0.05, bz.reverse.durationSec);
          const delay = Math.max(0.05, bz.reverse.delaySec);
          while (this.nextReverseBeepAudioTime <= now + 0.06) {
            const t = Math.max(now + 0.002, this.nextReverseBeepAudioTime);
            g.setValueAtTime(0, t);
            g.linearRampToValueAtTime(0.1, t + 0.004);
            g.setValueAtTime(0.1, t + dur);
            g.linearRampToValueAtTime(0, t + dur + 0.005);
            this.nextReverseBeepAudioTime = t + dur + delay;
          }
        } else {
          this.nextKeyPairAudioTime = 0;
          this.nextReverseBeepAudioTime = 0;
          if (state.buzzerOn !== this.lastBuzzerOn || state.buzzerMode !== this.lastBuzzerMode) {
            this.lastBuzzerOn = state.buzzerOn;
            this.lastBuzzerMode = state.buzzerMode;
            g.cancelScheduledValues(now);
            g.setValueAtTime(g.value, now);
            if (state.buzzerOn) {
              if (state.buzzerMode === 'LIGHTS_ON' || state.buzzerMode === 'MONEY_SHIFT') {
                g.linearRampToValueAtTime(
                  state.buzzerMode === 'MONEY_SHIFT' ? 0.11 : 0.095,
                  now + 0.004
                );
              } else {
                const sbDur = Math.max(0.1, bz.seatbelt.durationSec);
                g.linearRampToValueAtTime(0.11, now + 0.003);
                g.linearRampToValueAtTime(0.085, now + Math.min(0.28, sbDur * 0.35));
                g.linearRampToValueAtTime(0.055, now + Math.max(0.06, sbDur - 0.02));
              }
            } else {
              g.linearRampToValueAtTime(0, now + 0.003);
            }
          }
        }
        }
      }

      // 6. Toyota Denso Turn Signal / Hazard Flasher Relay Tick-Tock
      const isPowered = state.ignition === 'ON' || state.ignition === 'START';
      const flasherActive = state.hazardOn || (isPowered && state.turnSignal !== 'OFF');
      if (flasherActive) {
        if (!this.lastFlasherActive || state.flasherPhaseOn !== this.lastFlasherPhaseOn) {
          this.playFlasherRelayTick(state.flasherPhaseOn);
        }
        this.lastFlasherActive = true;
        this.lastFlasherPhaseOn = state.flasherPhaseOn;
      } else {
        this.lastFlasherActive = false;
        this.lastFlasherPhaseOn = false;
      }
    }
  }

  public playFlasherRelayTick(isPullIn: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const mech = this.currentMix.mechanical;
    if (mech <= 0.005) return;
    const buf = isPullIn ? this.relayPullBuffer : this.relayReleaseBuffer;
    if (!buf) return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'lowpass';
    bp.frequency.value = isPullIn ? 3600 : 2500;
    bp.Q.value = 0.85;

    const gain = this.ctx.createGain();
    gain.gain.value = (isPullIn ? 0.42 : 0.32) * mech;

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.026);
  }

  public playAutoShiftSoftThud(isUpshift: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const mech = this.currentMix.mechanical;
    if (mech <= 0.005) return;
    const now = this.ctx.currentTime;
    const thudOsc = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thudOsc.type = 'sine';
    thudOsc.frequency.setValueAtTime(isUpshift ? 66 : 82, now);
    thudOsc.frequency.exponentialRampToValueAtTime(32, now + 0.16);
    thudGain.gain.setValueAtTime(0.001, now);
    thudGain.gain.linearRampToValueAtTime((isUpshift ? 0.12 : 0.16) * mech, now + 0.025);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    thudOsc.connect(thudGain);
    thudGain.connect(this.masterGain);
    thudOsc.start(now);
    thudOsc.stop(now + 0.2);
  }

  public playDsgShiftPop(isUpshift: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const mech = this.currentMix.mechanical;
    if (mech <= 0.005) return;
    const now = this.ctx.currentTime;
    // Crisp DQ250 dual-clutch mechatronic actuation + diesel exhaust fart
    const popOsc = this.ctx.createOscillator();
    const popGain = this.ctx.createGain();
    popOsc.type = 'triangle';
    popOsc.frequency.setValueAtTime(isUpshift ? 112 : 145, now);
    popOsc.frequency.exponentialRampToValueAtTime(48, now + 0.085);
    popGain.gain.setValueAtTime(0.001, now);
    popGain.gain.linearRampToValueAtTime((isUpshift ? 0.16 : 0.14) * mech, now + 0.008);
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    popOsc.connect(popGain);
    popGain.connect(this.masterGain);
    popOsc.start(now);
    popOsc.stop(now + 0.11);
  }

  public playGlowRelayClick(energize: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const mech = this.currentMix.mechanical;
    if (mech <= 0.005) return;
    const now = this.ctx.currentTime;
    // Heavy Bosch 103/109 glowplug relay mechanical solenoid clack
    const oscLo = this.ctx.createOscillator();
    const oscHi = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    oscLo.type = 'triangle';
    oscHi.type = 'sine';
    oscLo.frequency.setValueAtTime(energize ? 210 : 170, now);
    oscLo.frequency.exponentialRampToValueAtTime(75, now + 0.025);
    oscHi.frequency.setValueAtTime(energize ? 2450 : 1820, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime((energize ? 0.22 : 0.17) * mech, now + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    oscLo.connect(gain);
    oscHi.connect(gain);
    gain.connect(this.masterGain);
    oscLo.start(now);
    oscHi.start(now);
    oscLo.stop(now + 0.036);
    oscHi.stop(now + 0.036);
  }

  public playGlowReadyChime(variant?: EngineVariant): void {
    if (!this.ctx || !this.masterGain) return;
    const profile: BrandChimeProfile = variant ? getBrandChimeProfile(variant) : 'VW';
    if (profile === 'SILENT') return;
    const dest = this.seatbeltMasterGain ?? this.masterGain;
    scheduleBrandChimeCycle(
      profile === 'PREMIO' ? 'VW' : profile,
      'GLOW_READY',
      this.ctx,
      dest,
      this.ctx.currentTime + 0.01,
      0.95
    );
  }

  public playStarterChime(variantOrIsVw: EngineVariant | boolean = false): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const profile: BrandChimeProfile =
      variantOrIsVw === true
        ? 'VW'
        : variantOrIsVw === false
        ? 'PREMIO'
        : getBrandChimeProfile(variantOrIsVw);

    if (profile === 'SILENT') return;
    const dest = this.seatbeltMasterGain ?? this.masterGain;
    if (profile !== 'PREMIO') {
      scheduleBrandChimeCycle(profile, 'STARTER', this.ctx, dest, now + 0.012, 0.95);
      return;
    }

    // Original Toyota Premio 3-beep cluster chime routed through buzzer/chime gain
    [0, 0.36, 0.72].forEach((offset) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(932.33, now + offset);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.14, now + offset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.32);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now + offset);
      osc.stop(now + offset + 0.34);
    });
  }

  public playKeyClick(): void {
    if (!this.ctx || !this.masterGain) return;
    const mech = this.currentMix.mechanical;
    if (mech <= 0.005) return;
    const now = this.ctx.currentTime;
    const oscHi = this.ctx.createOscillator();
    const oscLo = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    oscHi.type = 'sine';
    oscLo.type = 'triangle';
    oscHi.frequency.setValueAtTime(1950, now);
    oscLo.frequency.setValueAtTime(410, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14 * mech, now + 0.0012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.016);
    oscHi.connect(gain);
    oscLo.connect(gain);
    gain.connect(this.masterGain);
    oscHi.start(now);
    oscLo.start(now);
    oscHi.stop(now + 0.02);
    oscLo.stop(now + 0.02);
  }

  public playStalkClick(): void {
    if (!this.ctx || !this.masterGain) return;
    const mech = this.currentMix.mechanical;
    if (mech <= 0.005) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const bp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    bp.type = 'lowpass';
    bp.frequency.value = 1400;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.095 * mech, now + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.014);
    osc.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.018);
  }

  public playFuelPumpPrime(): void {
    if (!this.ctx || !this.masterGain) return;
    const mech = this.currentMix.mechanical;
    if (mech <= 0.005) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.linearRampToValueAtTime(258, now + 1.3);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.035 * mech, now + 0.08);
    gain.gain.setValueAtTime(0.03 * mech, now + 1.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.55);
  }

  public playStarterSolenoid(starterClass?: StarterMotorClass): void {
    if (!this.ctx || !this.masterGain) return;
    const st = this.currentMix.starter;
    if (st <= 0.005) return;
    const sp = getStarterSolenoidParams(starterClass ?? this.lastStarterClass);
    const now = this.ctx.currentTime;

    // 1. Copper contactor pull-in snap (broadband transient, zero arcade tone)
    if (this.pinkNoiseBuffer) {
      const snapSrc = this.ctx.createBufferSource();
      snapSrc.buffer = this.pinkNoiseBuffer;
      const snapBp = this.ctx.createBiquadFilter();
      snapBp.type = 'bandpass';
      snapBp.frequency.value = sp.contactorHz;
      snapBp.Q.value = sp.contactorQ;
      const snapGain = this.ctx.createGain();
      snapGain.gain.setValueAtTime(0.001, now);
      snapGain.gain.linearRampToValueAtTime(sp.contactorGain * st, now + 0.0015);
      snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.018);
      snapSrc.connect(snapBp);
      snapBp.connect(snapGain);
      snapGain.connect(this.masterGain);
      snapSrc.start(now, Math.random() * 0.5, 0.028);

      // 2. Dry metallic Bendix pinion tooth-to-ring-gear engagement clack
      const clackSrc = this.ctx.createBufferSource();
      clackSrc.buffer = this.pinkNoiseBuffer;
      const clackBp = this.ctx.createBiquadFilter();
      clackBp.type = 'bandpass';
      clackBp.frequency.value = sp.ringClackHz;
      clackBp.Q.value = 2.6;
      const clackGain = this.ctx.createGain();
      clackGain.gain.setValueAtTime(0.001, now + 0.007);
      clackGain.gain.linearRampToValueAtTime(sp.ringClackGain * st, now + 0.010);
      clackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.012 + sp.thudDecaySec * 0.72);
      clackSrc.connect(clackBp);
      clackBp.connect(clackGain);
      clackGain.connect(this.masterGain);
      clackSrc.start(now + 0.007, Math.random() * 0.4, 0.09);
    }

    // 3. Heavy damped bellhousing mechanical thud (no pitched triangle blip!)
    const ringThud = this.ctx.createOscillator();
    const thudLp = this.ctx.createBiquadFilter();
    const gearGain = this.ctx.createGain();
    ringThud.type = 'sine';
    ringThud.frequency.setValueAtTime(sp.thudHighHz, now + 0.006);
    ringThud.frequency.exponentialRampToValueAtTime(sp.thudLowHz, now + 0.006 + sp.thudDecaySec);
    thudLp.type = 'lowpass';
    thudLp.frequency.value = sp.thudHighHz * 1.45;
    gearGain.gain.setValueAtTime(0.001, now + 0.006);
    gearGain.gain.linearRampToValueAtTime(sp.thudGain * st, now + 0.009);
    gearGain.gain.exponentialRampToValueAtTime(0.001, now + 0.008 + sp.thudDecaySec);
    ringThud.connect(thudLp);
    thudLp.connect(gearGain);
    gearGain.connect(this.masterGain);
    ringThud.start(now + 0.006);
    ringThud.stop(now + 0.02 + sp.thudDecaySec);
  }

  private playStarterRelease(starterClass?: StarterMotorClass): void {
    if (!this.ctx || !this.masterGain) return;
    const st = this.currentMix.starter;
    if (st <= 0.005) return;
    const sp = getStarterSolenoidParams(starterClass ?? this.lastStarterClass);
    const now = this.ctx.currentTime;

    // Brief mechanical Bendix pinion disengage whirr-down + spring return click
    if (this.pinkNoiseBuffer) {
      const spinSrc = this.ctx.createBufferSource();
      spinSrc.buffer = this.pinkNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(sp.releaseBpStartHz, now);
      bp.frequency.exponentialRampToValueAtTime(sp.releaseBpEndHz, now + sp.releaseDurSec);
      bp.Q.value = 1.85;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(sp.releaseGain * st, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + sp.releaseDurSec);
      spinSrc.connect(bp);
      bp.connect(gain);
      gain.connect(this.masterGain);
      spinSrc.start(now, Math.random() * 0.4, sp.releaseDurSec + 0.02);
    }
  }

  public playDeadBatteryClick(): void {
    if (!this.ctx || !this.masterGain) return;
    const st = this.currentMix.starter;
    if (st <= 0.005) return;
    const now = this.ctx.currentTime;
    // Rapid weak solenoid chatter click (pinion tries to pull in, voltage collapses immediately)
    const clickOsc = this.ctx.createOscillator();
    const bodyOsc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    clickOsc.type = 'square';
    bodyOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(1920, now);
    clickOsc.frequency.exponentialRampToValueAtTime(680, now + 0.015);
    bodyOsc.frequency.setValueAtTime(340, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(110, now + 0.018);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1450;
    bp.Q.value = 1.4;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22 * st, now + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);

    clickOsc.connect(bp);
    bodyOsc.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    clickOsc.start(now);
    bodyOsc.start(now);
    clickOsc.stop(now + 0.025);
    bodyOsc.stop(now + 0.025);
  }

  public playJumpStartClamp(): void {
    if (!this.ctx || !this.masterGain) return;
    const st = this.currentMix.starter;
    if (st <= 0.005) return;
    const now = this.ctx.currentTime;
    // Two crisp copper alligator clamp snaps + brief 13.8V donor charger hum
    [0, 0.11].forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const ring = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      ring.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 980 : 1220, now + offset);
      osc.frequency.exponentialRampToValueAtTime(220, now + offset + 0.025);
      ring.frequency.setValueAtTime(idx === 0 ? 2900 : 3400, now + offset);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.18 * st, now + offset + 0.0015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.032);
      osc.connect(gain);
      ring.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + offset);
      ring.start(now + offset);
      osc.stop(now + offset + 0.036);
      ring.stop(now + offset + 0.036);
    });

    const humOsc = this.ctx.createOscillator();
    const humGain = this.ctx.createGain();
    humOsc.type = 'sine';
    humOsc.frequency.setValueAtTime(120, now + 0.12);
    humOsc.frequency.linearRampToValueAtTime(180, now + 0.48);
    humGain.gain.setValueAtTime(0.001, now + 0.12);
    humGain.gain.linearRampToValueAtTime(0.045 * st, now + 0.18);
    humGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    humOsc.connect(humGain);
    humGain.connect(this.masterGain);
    humOsc.start(now + 0.12);
    humOsc.stop(now + 0.58);
  }

  public playKickStarterStroke(caught: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const mech = this.currentMix.mechanical;
    const st = this.currentMix.starter;
    const gainScale = Math.max(0.25, Math.min(1.2, (mech + st) * 0.55));
    const now = this.ctx.currentTime;

    // 1. Kick-start ratchet gear teeth zipper click-clack
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.032;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(640 - i * 65, t);
      osc.frequency.exponentialRampToValueAtTime(190, t + 0.022);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14 * gainScale, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.024);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.028);
    }

    // 2. Single-cylinder / V-Twin piston compression thump + cough
    const compOsc = this.ctx.createOscillator();
    const compGain = this.ctx.createGain();
    compOsc.type = 'sine';
    compOsc.frequency.setValueAtTime(caught ? 115 : 88, now + 0.04);
    compOsc.frequency.exponentialRampToValueAtTime(38, now + 0.19);
    compGain.gain.setValueAtTime(0.001, now + 0.04);
    compGain.gain.linearRampToValueAtTime((caught ? 0.28 : 0.22) * gainScale, now + 0.06);
    compGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    compOsc.connect(compGain);
    compGain.connect(this.masterGain);
    compOsc.start(now + 0.04);
    compOsc.stop(now + 0.24);
  }

  public playAirBrakeRelease(type: 'SERVICE' | 'PARK_APPLY' | 'PARK_RELEASE' | 'GOV_SNEEZE'): void {
    if (!this.ctx || !this.masterGain || !this.pinkNoiseBuffer) return;
    const mech = this.currentMix.mechanical;
    if (mech <= 0.005) return;
    const now = this.ctx.currentTime;

    const isGov = type === 'GOV_SNEEZE';
    const isPark = type === 'PARK_APPLY' || type === 'PARK_RELEASE';
    const durSec = isGov ? 0.22 : isPark ? 0.42 : 0.26;
    const centerHz = isGov ? 3200 : isPark ? 2450 : 2100;
    const amp = (isGov ? 0.26 : isPark ? 0.24 : 0.18) * mech;

    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1150, now);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(centerHz, now);
    bp.frequency.exponentialRampToValueAtTime(centerHz * 0.55, now + durSec);
    bp.Q.value = isGov ? 1.8 : 1.1;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(amp, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durSec);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 0.4, durSec + 0.04);
  }

  public playShiftClunk(heavyEngagement: boolean, isMoneyShift: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const mech = this.currentMix.mechanical;
    if (mech <= 0.005) return;
    const now = this.ctx.currentTime;

    const clickOsc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(780, now);
    clickOsc.frequency.exponentialRampToValueAtTime(140, now + 0.045);
    clickGain.gain.setValueAtTime(0.2 * mech, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    clickOsc.connect(clickGain);
    clickGain.connect(this.masterGain);
    clickOsc.start(now);
    clickOsc.stop(now + 0.055);

    if (heavyEngagement || isMoneyShift) {
      const thudOsc = this.ctx.createOscillator();
      const thudGain = this.ctx.createGain();
      thudOsc.type = 'sine';
      thudOsc.frequency.setValueAtTime(isMoneyShift ? 120 : 85, now + 0.03);
      thudOsc.frequency.exponentialRampToValueAtTime(34, now + 0.19);
      thudGain.gain.setValueAtTime((isMoneyShift ? 0.52 : 0.28) * mech, now + 0.03);
      thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
      thudOsc.connect(thudGain);
      thudGain.connect(this.masterGain);
      thudOsc.start(now + 0.03);
      thudOsc.stop(now + 0.22);
    }

    if (isMoneyShift && this.pinkNoiseBuffer) {
      const screech = this.ctx.createBufferSource();
      screech.buffer = this.pinkNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1500, now);
      bp.frequency.exponentialRampToValueAtTime(750, now + 0.36);
      bp.Q.value = 3.5;
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.4 * mech, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      screech.connect(bp);
      bp.connect(sg);
      sg.connect(this.masterGain);
      screech.start(now);
      screech.stop(now + 0.42);
    }
  }

  public playKeyInsert(): void {
    if (!this.ctx || !this.masterGain) return;
    const mech = this.currentMix.mechanical;
    if (mech <= 0.005) return;
    const now = this.ctx.currentTime;
    [0, 0.032, 0.068].forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 2 ? 1580 : 2150 + idx * 180, now + offset);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime((idx === 2 ? 0.13 : 0.075) * mech, now + offset + 0.0012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.015);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.018);
    });
  }

  public playKeyRemove(): void {
    if (!this.ctx || !this.masterGain) return;
    const mech = this.currentMix.mechanical;
    if (mech <= 0.005) return;
    const now = this.ctx.currentTime;
    [0, 0.038].forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 1850 : 1220, now + offset);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.1 * mech, now + offset + 0.0015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.016);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.02);
    });
  }

  public playToyotaChime(variant?: EngineVariant): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const profile = variant ? getBrandChimeProfile(variant) : 'PREMIO';
    if (profile === 'SILENT') return;
    const dest = this.seatbeltMasterGain ?? this.masterGain;

    if (profile !== 'PREMIO') {
      scheduleBrandChimeCycle(profile, 'NEED_REGLOW', this.ctx, dest, now + 0.01, 0.9);
      return;
    }

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.1, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.45);
  }

  public playHondaShiftBeep(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const dest = this.seatbeltMasterGain ?? this.masterGain;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(2640, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.006);
    gain.gain.setValueAtTime(0.16, now + 0.085);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playAcCompressorClutch(engaged: boolean, rpm = 750): void {
    if (!this.ctx || !this.masterGain || rpm > 1500) return;
    const hvacVol = this.currentMix.hvac;
    if (hvacVol <= 0.005) return;
    const now = this.ctx.currentTime;
    const rpmAttn = rpm <= 1250 ? 1 : Math.max(0, (1500 - rpm) / 250);
    if (rpmAttn <= 0.01) return;

    // Pure mechanical electromagnetic clutch plate clack (armature thud + damped steel plate contact, zero synthetic sweeps/beeps)
    const plateImpact = this.ctx.createOscillator();
    const housingThud = this.ctx.createOscillator();
    const clutchGain = this.ctx.createGain();

    plateImpact.type = 'triangle';
    housingThud.type = 'sine';

    plateImpact.frequency.setValueAtTime(engaged ? 680 : 440, now);
    plateImpact.frequency.exponentialRampToValueAtTime(engaged ? 210 : 140, now + 0.018);

    housingThud.frequency.setValueAtTime(engaged ? 155 : 115, now);
    housingThud.frequency.exponentialRampToValueAtTime(58, now + 0.036);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = engaged ? 540 : 380;
    bp.Q.value = 1.1;

    clutchGain.gain.setValueAtTime(0.001, now);
    clutchGain.gain.linearRampToValueAtTime((engaged ? 0.095 : 0.05) * rpmAttn * hvacVol, now + 0.002);
    clutchGain.gain.exponentialRampToValueAtTime(0.001, now + (engaged ? 0.044 : 0.03));

    plateImpact.connect(bp);
    housingThud.connect(bp);
    bp.connect(clutchGain);
    clutchGain.connect(this.masterGain);

    plateImpact.start(now);
    housingThud.start(now);
    plateImpact.stop(now + 0.05);
    housingThud.stop(now + 0.05);
  }

  public playHvacButtonClick(isMechanical = false): void {
    if (!this.ctx || !this.masterGain) return;
    const mech = this.currentMix.mechanical;
    if (mech <= 0.005) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isMechanical ? 460 : 320, now);
    osc.frequency.exponentialRampToValueAtTime(isMechanical ? 160 : 120, now + 0.012);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime((isMechanical ? 0.065 : 0.025) * mech, now + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.014);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.018);
  }

  public playWindowSwitch(opening: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const mech = this.currentMix.mechanical;
    if (mech <= 0.005) return;
    const now = this.ctx.currentTime;
    // Rocker switch click + compact brushed DC window regulator motor whirr
    const clickOsc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(opening ? 840 : 1020, now);
    clickOsc.frequency.exponentialRampToValueAtTime(260, now + 0.014);
    clickGain.gain.setValueAtTime(0.001, now);
    clickGain.gain.linearRampToValueAtTime(0.08 * mech, now + 0.0015);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.018);
    clickOsc.connect(clickGain);
    clickGain.connect(this.masterGain);
    clickOsc.start(now);
    clickOsc.stop(now + 0.022);

    const motorOsc = this.ctx.createOscillator();
    const motorBp = this.ctx.createBiquadFilter();
    const motorGain = this.ctx.createGain();
    motorOsc.type = 'sawtooth';
    motorOsc.frequency.setValueAtTime(opening ? 255 : 210, now + 0.015);
    motorOsc.frequency.linearRampToValueAtTime(opening ? 235 : 230, now + 0.24);
    motorBp.type = 'bandpass';
    motorBp.frequency.value = 480;
    motorBp.Q.value = 1.4;
    motorGain.gain.setValueAtTime(0.001, now + 0.015);
    motorGain.gain.linearRampToValueAtTime(0.032 * mech, now + 0.04);
    motorGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    motorOsc.connect(motorBp);
    motorBp.connect(motorGain);
    motorGain.connect(this.masterGain);
    motorOsc.start(now + 0.015);
    motorOsc.stop(now + 0.28);
  }

  public playMisfirePop(): void {
    if (!this.ctx || !this.masterGain) return;
    const engVol = this.currentMix.engine;
    if (engVol <= 0.005) return;
    const now = this.ctx.currentTime;

    // Low exhaust pressure thump
    const thumpOsc = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    thumpOsc.type = 'sine';
    thumpOsc.frequency.setValueAtTime(112, now);
    thumpOsc.frequency.exponentialRampToValueAtTime(36, now + 0.075);
    thumpGain.gain.setValueAtTime(0.001, now);
    thumpGain.gain.linearRampToValueAtTime(0.15 * engVol, now + 0.004);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    thumpOsc.connect(thumpGain);
    thumpGain.connect(this.masterGain);
    thumpOsc.start(now);
    thumpOsc.stop(now + 0.095);

    // Unburned fuel exhaust crackle (warm pink burst avoids static fizz)
    if (this.pinkNoiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.pinkNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(420, now);
      bp.frequency.exponentialRampToValueAtTime(140, now + 0.06);
      bp.Q.value = 1.65;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.11 * engVol, now + 0.003);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);
      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + 0.075);
    }
  }

  public playExhaustCracklePop(aggressive = false): void {
    if (!this.ctx || !this.masterGain) return;
    const engVol = this.currentMix.engine;
    if (engVol <= 0.005) return;
    const now = this.ctx.currentTime;
    const level = aggressive ? 1.0 : 0.62;

    const punchOsc = this.ctx.createOscillator();
    const punchGain = this.ctx.createGain();
    punchOsc.type = 'triangle';
    punchOsc.frequency.setValueAtTime(aggressive ? 155 : 122, now);
    punchOsc.frequency.exponentialRampToValueAtTime(42, now + 0.065);
    punchGain.gain.setValueAtTime(0.001, now);
    punchGain.gain.linearRampToValueAtTime(0.18 * level * engVol, now + 0.002);
    punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    punchOsc.connect(punchGain);
    punchGain.connect(this.masterGain);
    punchOsc.start(now);
    punchOsc.stop(now + 0.082);

    if (this.pinkNoiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.pinkNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(aggressive ? 580 : 380, now);
      bp.frequency.exponentialRampToValueAtTime(135, now + 0.06);
      bp.Q.value = 1.65;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime((aggressive ? 0.14 : 0.085) * engVol, now + 0.002);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + (aggressive ? 0.078 : 0.052));
      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + 0.085);
    }
  }

  public playGearGrind(): void {
    if (!this.ctx || !this.masterGain) return;
    const mech = this.currentMix.mechanical;
    if (mech <= 0.005) return;
    const now = this.ctx.currentTime;

    // Harsh metallic synchro teeth clash + rapid chatter
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const bp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'square';
    osc1.frequency.setValueAtTime(340, now);
    osc1.frequency.linearRampToValueAtTime(230, now + 0.16);
    osc2.frequency.setValueAtTime(515, now);
    osc2.frequency.linearRampToValueAtTime(310, now + 0.16);

    lfo.type = 'square';
    lfo.frequency.value = 46;
    lfoGain.gain.value = 0.08 * mech;

    bp.type = 'bandpass';
    bp.frequency.value = 1150;
    bp.Q.value = 1.8;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14 * mech, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    osc1.connect(bp);
    osc2.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    lfo.start(now);
    osc1.stop(now + 0.19);
    osc2.stop(now + 0.19);
    lfo.stop(now + 0.19);

    if (this.whiteNoiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.whiteNoiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 2600;
      hp.Q.value = 1.6;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.12 * mech, now + 0.008);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + 0.16);
    }
  }

  public startHorn(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    if (this.hornNodes) return;
    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const bp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    // Classic dual-tone Japanese/European automotive horn interval (major third ~410Hz + ~515Hz)
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(410, now);
    osc2.frequency.setValueAtTime(515, now);

    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1060, now);
    bp.Q.value = 1.35;

    const targetGain = Math.max(0.06, Math.min(0.22, 0.17 * Math.max(0.5, this.currentMix.mechanical)));
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(targetGain, now + 0.014);

    osc1.connect(bp);
    osc2.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);

    this.hornNodes = { osc1, osc2, bp, gain };
  }

  public stopHorn(): void {
    const nodes = this.hornNodes;
    if (!nodes) return;
    this.hornNodes = null;
    try {
      const ctx = this.ctx;
      if (ctx && ctx.state !== 'closed') {
        const now = ctx.currentTime;
        nodes.gain.gain.cancelScheduledValues(now);
        nodes.gain.gain.setValueAtTime(Math.max(0.0005, nodes.gain.gain.value), now);
        nodes.gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.028);
        nodes.osc1.stop(now + 0.036);
        nodes.osc2.stop(now + 0.036);
        window.setTimeout(() => {
          try {
            nodes.osc1.disconnect();
            nodes.osc2.disconnect();
            nodes.bp.disconnect();
            nodes.gain.disconnect();
          } catch {
            // ignore cleanup
          }
        }, 60);
      } else {
        nodes.osc1.stop();
        nodes.osc2.stop();
        nodes.osc1.disconnect();
        nodes.osc2.disconnect();
        nodes.bp.disconnect();
        nodes.gain.disconnect();
      }
    } catch {
      // ignore cleanup
    }
  }

  public playBuzzerPreview(
    mode: Exclude<BuzzerMode, 'NONE'>,
    buzzers: BuzzerSettings,
    volume: number,
    variantOrIsVw: EngineVariant | boolean = false
  ): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime + 0.01;

    const profile: BrandChimeProfile =
      variantOrIsVw === true
        ? 'VW'
        : variantOrIsVw === false
        ? 'PREMIO'
        : getBrandChimeProfile(variantOrIsVw);

    if (profile === 'SILENT') return;

    if (profile !== 'PREMIO') {
      const previewGain = ctx.createGain();
      previewGain.gain.value =
        buzzers.volume <= 0.005 || volume <= 0.005
          ? 0
          : Math.max(0.05, volume * buzzers.volume * 0.72);
      previewGain.connect(ctx.destination);
      const cycle1 = scheduleBrandChimeCycle(profile, mode, ctx, previewGain, now, 0.95);
      if (cycle1 < 1.25) {
        scheduleBrandChimeCycle(profile, mode, ctx, previewGain, now + cycle1, 0.95);
      }
      return;
    }

    const baseHz =
      mode === 'KEY_REMINDER'
        ? buzzers.keyReminder.toneHz
        : mode === 'REVERSE'
        ? buzzers.reverse.toneHz
        : mode === 'LIGHTS_ON'
        ? buzzers.lightsOn.toneHz
        : mode === 'MONEY_SHIFT'
        ? buzzers.moneyShift.toneHz
        : buzzers.seatbelt.toneHz;

    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = baseHz;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 5000;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);

    const amp =
      buzzers.volume <= 0.005 || volume <= 0.005
        ? 0
        : Math.max(0.004, volume * buzzers.volume * 0.065);
    let stopAt = now + 1.0;

    if (mode === 'KEY_REMINDER') {
      const dur = Math.max(0.04, buzzers.keyReminder.durationSec);
      const gap = Math.max(0.03, buzzers.keyReminder.pairGapSec);
      const delay = Math.max(0.08, buzzers.keyReminder.delaySec);
      const cycle = dur * 2 + gap + delay;
      for (let p = 0; p < 2; p++) {
        const b1 = now + p * cycle;
        gain.gain.setValueAtTime(0, b1);
        gain.gain.linearRampToValueAtTime(amp, b1 + 0.004);
        gain.gain.setValueAtTime(amp, b1 + dur);
        gain.gain.linearRampToValueAtTime(0, b1 + dur + 0.004);

        const b2 = b1 + dur + gap;
        gain.gain.setValueAtTime(0, b2);
        gain.gain.linearRampToValueAtTime(amp, b2 + 0.004);
        gain.gain.setValueAtTime(amp, b2 + dur);
        gain.gain.linearRampToValueAtTime(0, b2 + dur + 0.004);
      }
      stopAt = now + cycle + dur * 2 + gap + 0.06;
    } else if (mode === 'REVERSE') {
      const dur = Math.max(0.05, buzzers.reverse.durationSec);
      const delay = Math.max(0.05, buzzers.reverse.delaySec);
      for (let i = 0; i < 2; i++) {
        const t = now + i * (dur + delay);
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(amp, t + 0.004);
        gain.gain.setValueAtTime(amp, t + dur);
        gain.gain.linearRampToValueAtTime(0, t + dur + 0.004);
      }
      stopAt = now + 2 * dur + delay + 0.06;
    } else if (mode === 'SEATBELT') {
      const dur = Math.max(0.1, buzzers.seatbelt.durationSec);
      const delay = Math.max(0.06, buzzers.seatbelt.delaySec);
      for (let i = 0; i < 2; i++) {
        const t = now + i * (dur + delay);
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(amp, t + 0.004);
        gain.gain.setValueAtTime(amp, t + dur);
        gain.gain.linearRampToValueAtTime(0, t + dur + 0.004);
      }
      stopAt = now + 2 * dur + delay + 0.06;
    } else {
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.004);
      gain.gain.setValueAtTime(amp, now + 0.8);
      gain.gain.linearRampToValueAtTime(0, now + 0.82);
      stopAt = now + 0.85;
    }

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(stopAt);
  }

  public dispose(): void {
    this.stopHorn();
    if (this.starterStopTimer !== null) {
      window.clearTimeout(this.starterStopTimer);
      this.starterStopTimer = null;
    }
    if (this.starterBufferSrc) {
      try {
        this.starterBufferSrc.stop();
        this.starterBufferSrc.disconnect();
      } catch {
        // ignore cleanup
      }
      this.starterBufferSrc = null;
    }
    this.starterBuffers = null;
    this.starterActiveClass = null;
    this.starterCrankActive = false;

    if (this.workletNode) {
      this.workletNode.disconnect();
      this.workletNode = null;
    }
    this.workletGain = null;
    this.workletReady = false;
    this.workletLoading = false;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.isInitialized = false;
      this.lastBuzzerOn = false;
      this.lastBuzzerMode = 'NONE';
      this.nextKeyPairAudioTime = 0;
      this.nextReverseBeepAudioTime = 0;
      this.nextBrandChimeAt = 0;
      this.lastBrandChimeAlert = 'NONE';
      this.lastBrandChimeProfile = 'PREMIO';
      this.brandChimeGateGain = null;
      this.lastFlasherActive = false;
      this.lastFlasherPhaseOn = false;
      this.lastContinuousUpdateAt = 0;
      this.lastAudioProfile = null;
    }
  }
}
