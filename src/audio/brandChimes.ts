import { BuzzerMode, EngineVariant } from '../types/simulator';

export type BrandChimeProfile =
  | 'PREMIO'
  | 'COROLLA_E140'
  | 'SUPRA_90S'
  | 'HONDA_VTEC'
  | 'FORD'
  | 'VW'
  | 'BMW_E46'
  | 'MERCEDES_AMG'
  | 'NISSAN_GTR'
  | 'SUBARU_STI'
  | 'MAZDA_FD3S'
  | 'LEXUS_LFA'
  | 'FERRARI_812'
  | 'SILENT';

export type ChimeAlertType =
  | 'STARTER'
  | 'GLOW_READY'
  | 'NEED_REGLOW'
  | Exclude<BuzzerMode, 'NONE'>;

export function getBrandChimeProfile(variant: EngineVariant): BrandChimeProfile {
  switch (variant) {
    case '2NZ-FE':
      return 'COROLLA_E140';
    case '2JZ-GTE':
      return 'SUPRA_90S';
    case 'B16B-VTEC':
    case 'F20C-VTEC':
      return 'HONDA_VTEC';
    case 'COYOTE-V8':
    case 'POWERSTROKE-V8':
      return 'FORD';
    case '2.0-TDI':
      return 'VW';
    case 'S54-I6':
      return 'BMW_E46';
    case 'M156-V8':
      return 'MERCEDES_AMG';
    case 'VR38-V6TT':
      return 'NISSAN_GTR';
    case 'EJ257-BOXER':
      return 'SUBARU_STI';
    case '13B-ROTARY':
      return 'MAZDA_FD3S';
    case '1LR-V10':
      return 'LEXUS_LFA';
    case 'F140-V12':
      return 'FERRARI_812';
    case 'ACTROS-OM471':
      return 'MERCEDES_AMG';
    case 'VOLVO-D16':
    case 'SCANIA-V8':
    case 'MAN-TGX-D26':
      return 'VW';
    case 'CUMMINS-ISX':
    case 'HARLEY-VTWIN':
      return 'FORD';
    case 'CD70-SINGLE':
      return 'SILENT';
    case 'HAYABUSA-1340':
    case 'R1-CROSSPLANE':
    case 'NINJA-ZX10R':
      return 'HONDA_VTEC';
    case 'DUCATI-V4':
      return 'FERRARI_812';
    default:
      return 'PREMIO';
  }
}

/**
 * Physical-model one-shot primitives:
 * Each brand sounds physically distinct (not just different pitch on the same oscillator):
 * - Ford: warm soft speaker-cone module ("Doo-Doo-Doo" A5-E5-C#5 triad chime)
 * - BMW E46: under-dash gong module (OEM 65818360995) ~750 Hz @ 1.6 Hz reminder cadence
 * - VW Mk5: VDO cluster board micro-speaker ~2150 Hz crisp single "ding" chime
 * - Mercedes-AMG W204: cluster speaker ~2450 Hz rapid 3-beep seatbelt cadence
 * - Honda VTEC (EK9/AP1): late-90s/00s sharp ~2950 Hz integrated piezo buzzer
 * - Toyota Supra JZA80: '90s ~2220 Hz cluster electronic buzzer + steel "Kin-Kon" reverse chime
 * - Nissan GT-R R35: ~2093 Hz clean combination-meter digital beep
 * - Subaru STI (GD): ~2600 Hz insistent fast cluster magnetic/piezo buzzer
 * - Mazda RX-7 FD3S: ~2480 Hz CPU dash electronic buzzer + 2850 Hz rotary shift alarm
 */

function emitFordSpeakerChime(
  ctx: AudioContext,
  dest: AudioNode,
  t: number,
  hz: number,
  dur: number,
  amp: number
): void {
  const oscMain = ctx.createOscillator();
  const oscSub = ctx.createOscillator();
  const oscDetune = ctx.createOscillator();
  const subGain = ctx.createGain();
  const detuneGain = ctx.createGain();
  const boxFilter = ctx.createBiquadFilter();
  const env = ctx.createGain();

  oscMain.type = 'triangle';
  oscMain.frequency.setValueAtTime(hz, t);

  oscSub.type = 'sine';
  oscSub.frequency.setValueAtTime(hz * 0.5, t);
  subGain.gain.value = 0.24;

  oscDetune.type = 'sine';
  oscDetune.frequency.setValueAtTime(hz * 1.003, t);
  detuneGain.gain.value = 0.45;

  boxFilter.type = 'lowpass';
  boxFilter.frequency.setValueAtTime(1650, t);
  boxFilter.Q.value = 1.1;

  const fadeStart = Math.max(t + 0.03, t + dur * 0.45);
  env.gain.setValueAtTime(0.0005, t);
  env.gain.linearRampToValueAtTime(amp, t + 0.015);
  env.gain.setValueAtTime(amp * 0.92, fadeStart);
  env.gain.exponentialRampToValueAtTime(0.0005, t + dur);

  oscMain.connect(boxFilter);
  oscSub.connect(subGain);
  subGain.connect(boxFilter);
  oscDetune.connect(detuneGain);
  detuneGain.connect(boxFilter);
  boxFilter.connect(env);
  env.connect(dest);

  oscMain.start(t);
  oscSub.start(t);
  oscDetune.start(t);
  const stopAt = t + dur + 0.025;
  oscMain.stop(stopAt);
  oscSub.stop(stopAt);
  oscDetune.stop(stopAt);
}

function emitBmwBrassGong(
  ctx: AudioContext,
  dest: AudioNode,
  t: number,
  hz: number,
  dur: number,
  amp: number
): void {
  // 1. Resonant brass cup fundamental + warm octave/fifth shimmer
  const fund = ctx.createOscillator();
  fund.type = 'sine';
  fund.frequency.setValueAtTime(hz, t);

  const cupPartial1 = ctx.createOscillator();
  cupPartial1.type = 'sine';
  cupPartial1.frequency.setValueAtTime(hz * 2.41, t);

  const cupPartial2 = ctx.createOscillator();
  cupPartial2.type = 'triangle';
  cupPartial2.frequency.setValueAtTime(hz * 1.498, t);

  const clangGain = ctx.createGain();
  clangGain.gain.setValueAtTime(amp * 0.36, t);
  clangGain.gain.exponentialRampToValueAtTime(0.0005, t + Math.min(dur * 0.25, 0.14));

  const shimmerGain = ctx.createGain();
  shimmerGain.gain.setValueAtTime(amp * 0.22, t);
  shimmerGain.gain.exponentialRampToValueAtTime(0.0005, t + Math.min(dur * 0.55, 0.38));

  const bodyLp = ctx.createBiquadFilter();
  bodyLp.type = 'lowpass';
  bodyLp.frequency.setValueAtTime(1950, t);
  bodyLp.Q.value = 1.25;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0005, t);
  env.gain.linearRampToValueAtTime(amp * 1.15, t + 0.003);
  env.gain.exponentialRampToValueAtTime(0.0005, t + dur);

  fund.connect(bodyLp);
  cupPartial1.connect(clangGain);
  clangGain.connect(bodyLp);
  cupPartial2.connect(shimmerGain);
  shimmerGain.connect(bodyLp);
  bodyLp.connect(env);
  env.connect(dest);

  fund.start(t);
  cupPartial1.start(t);
  cupPartial2.start(t);
  const stopAt = t + dur + 0.03;
  fund.stop(stopAt);
  cupPartial1.stop(stopAt);
  cupPartial2.stop(stopAt);
}

function emitVwMellowGong(
  ctx: AudioContext,
  dest: AudioNode,
  t: number,
  hz: number,
  dur: number,
  amp: number
): void {
  const osc1 = ctx.createOscillator();
  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(hz, t);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(hz * 2.0, t);

  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.18, t);
  g2.gain.exponentialRampToValueAtTime(0.01, t + dur * 0.5);

  const warmFilter = ctx.createBiquadFilter();
  warmFilter.type = 'lowpass';
  warmFilter.frequency.value = 1850;
  warmFilter.Q.value = 0.7;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0005, t);
  env.gain.linearRampToValueAtTime(amp, t + 0.009);
  env.gain.exponentialRampToValueAtTime(0.0005, t + dur);

  osc1.connect(warmFilter);
  osc2.connect(g2);
  g2.connect(warmFilter);
  warmFilter.connect(env);
  env.connect(dest);

  osc1.start(t);
  osc2.start(t);
  const stopAt = t + dur + 0.025;
  osc1.stop(stopAt);
  osc2.stop(stopAt);
}

function emitMercedesLuxuryChime(
  ctx: AudioContext,
  dest: AudioNode,
  t: number,
  hz: number,
  dur: number,
  amp: number
): void {
  const fund = ctx.createOscillator();
  fund.type = 'sine';
  fund.frequency.setValueAtTime(hz, t);

  const crystal = ctx.createOscillator();
  crystal.type = 'sine';
  crystal.frequency.setValueAtTime(hz * 2.996, t);

  const oct = ctx.createOscillator();
  oct.type = 'triangle';
  oct.frequency.setValueAtTime(hz * 2.0, t);

  const cg = ctx.createGain();
  cg.gain.setValueAtTime(amp * 0.28, t);
  cg.gain.exponentialRampToValueAtTime(0.0005, t + Math.min(dur * 0.4, 0.14));

  const og = ctx.createGain();
  og.gain.setValueAtTime(amp * 0.16, t);
  og.gain.exponentialRampToValueAtTime(0.0005, t + dur * 0.65);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0005, t);
  env.gain.linearRampToValueAtTime(amp, t + 0.005);
  env.gain.exponentialRampToValueAtTime(0.0005, t + dur);

  fund.connect(env);
  crystal.connect(cg);
  cg.connect(env);
  oct.connect(og);
  og.connect(env);
  env.connect(dest);

  fund.start(t);
  crystal.start(t);
  oct.start(t);
  const stopAt = t + dur + 0.025;
  fund.stop(stopAt);
  crystal.stop(stopAt);
  oct.stop(stopAt);
}

function emitHondaAluminumBell(
  ctx: AudioContext,
  dest: AudioNode,
  t: number,
  hz: number,
  dur: number,
  amp: number
): void {
  // Real 90s Nippon Seiki metal chime bar modal frequencies: 1.0x, 2.756x, 5.40x
  const bar1 = ctx.createOscillator();
  bar1.type = 'sine';
  bar1.frequency.setValueAtTime(hz, t);

  const bar2 = ctx.createOscillator();
  bar2.type = 'sine';
  bar2.frequency.setValueAtTime(hz * 2.756, t);

  const bar3 = ctx.createOscillator();
  bar3.type = 'sine';
  bar3.frequency.setValueAtTime(hz * 5.12, t);

  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(amp * 0.42, t);
  g2.gain.exponentialRampToValueAtTime(0.0005, t + Math.min(dur * 0.35, 0.055));

  const g3 = ctx.createGain();
  g3.gain.setValueAtTime(amp * 0.2, t);
  g3.gain.exponentialRampToValueAtTime(0.0005, t + 0.022);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0005, t);
  env.gain.linearRampToValueAtTime(amp * 1.1, t + 0.0015);
  env.gain.exponentialRampToValueAtTime(0.0005, t + dur);

  bar1.connect(env);
  bar2.connect(g2);
  g2.connect(env);
  bar3.connect(g3);
  g3.connect(env);
  env.connect(dest);

  bar1.start(t);
  bar2.start(t);
  bar3.start(t);
  const stopAt = t + dur + 0.02;
  bar1.stop(stopAt);
  bar2.stop(stopAt);
  bar3.stop(stopAt);
}

function emitSupraKinKonBell(
  ctx: AudioContext,
  dest: AudioNode,
  t: number,
  hz: number,
  dur: number,
  amp: number
): void {
  const fund = ctx.createOscillator();
  fund.type = 'sine';
  fund.frequency.setValueAtTime(hz, t);

  const barRing = ctx.createOscillator();
  barRing.type = 'sine';
  barRing.frequency.setValueAtTime(hz * 2.58, t);

  const ringGain = ctx.createGain();
  ringGain.gain.setValueAtTime(amp * 0.32, t);
  ringGain.gain.exponentialRampToValueAtTime(0.0005, t + Math.min(dur * 0.38, 0.12));

  const hpWarm = ctx.createBiquadFilter();
  hpWarm.type = 'peaking';
  hpWarm.frequency.value = 950;
  hpWarm.gain.value = 2.5;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0005, t);
  env.gain.linearRampToValueAtTime(amp, t + 0.0025);
  env.gain.exponentialRampToValueAtTime(0.0005, t + dur);

  fund.connect(hpWarm);
  barRing.connect(ringGain);
  ringGain.connect(hpWarm);
  hpWarm.connect(env);
  env.connect(dest);

  fund.start(t);
  barRing.start(t);
  const stopAt = t + dur + 0.025;
  fund.stop(stopAt);
  barRing.stop(stopAt);
}

function emitGtrDigitalChirp(
  ctx: AudioContext,
  dest: AudioNode,
  t: number,
  hz: number,
  dur: number,
  amp: number
): void {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(hz, t);

  const fmMod = ctx.createOscillator();
  fmMod.type = 'sine';
  fmMod.frequency.setValueAtTime(hz * 2.0, t);
  const fmGain = ctx.createGain();
  fmGain.gain.setValueAtTime(hz * 0.38, t);
  fmGain.gain.exponentialRampToValueAtTime(1, t + Math.min(dur * 0.55, 0.06));
  fmMod.connect(fmGain);
  fmGain.connect(osc.frequency);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0005, t);
  env.gain.linearRampToValueAtTime(amp, t + 0.003);
  env.gain.exponentialRampToValueAtTime(0.0005, t + dur);

  osc.connect(env);
  env.connect(dest);
  osc.start(t);
  fmMod.start(t);
  const stopAt = t + dur + 0.02;
  osc.stop(stopAt);
  fmMod.stop(stopAt);
}

function emitSubaruQuartzPing(
  ctx: AudioContext,
  dest: AudioNode,
  t: number,
  hz: number,
  dur: number,
  amp: number
): void {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(hz, t);

  const sheen = ctx.createOscillator();
  sheen.type = 'triangle';
  sheen.frequency.setValueAtTime(hz * 1.503, t);

  const sg = ctx.createGain();
  sg.gain.setValueAtTime(amp * 0.22, t);
  sg.gain.exponentialRampToValueAtTime(0.0005, t + dur * 0.65);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0005, t);
  env.gain.linearRampToValueAtTime(amp, t + 0.0018);
  env.gain.exponentialRampToValueAtTime(0.0005, t + dur);

  osc.connect(env);
  sheen.connect(sg);
  sg.connect(env);
  env.connect(dest);

  osc.start(t);
  sheen.start(t);
  const stopAt = t + dur + 0.02;
  osc.stop(stopAt);
  sheen.stop(stopAt);
}

function emitMazdaReedOrBell(
  ctx: AudioContext,
  dest: AudioNode,
  t: number,
  hz: number,
  dur: number,
  amp: number,
  kind: 'REED_BUZZ' | 'ANALOG_BELL' | 'SHIFT_ALARM'
): void {
  if (kind === 'ANALOG_BELL') {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(hz, t);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1750;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0005, t);
    env.gain.linearRampToValueAtTime(amp, t + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    osc.connect(lp);
    lp.connect(env);
    env.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.02);
    return;
  }

  if (kind === 'SHIFT_ALARM') {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(hz, t);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = hz;
    bp.Q.value = 2.0;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0005, t);
    env.gain.linearRampToValueAtTime(amp * 0.72, t + 0.002);
    env.gain.setValueAtTime(amp * 0.68, t + Math.max(0.01, dur - 0.01));
    env.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    osc.connect(bp);
    bp.connect(env);
    env.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.02);
    return;
  }

  // '90s Mazda gritty mechanical reed buzzer (detuned saw + sub buzz through resonant dash filter)
  const saw1 = ctx.createOscillator();
  saw1.type = 'sawtooth';
  saw1.frequency.setValueAtTime(hz, t);

  const saw2 = ctx.createOscillator();
  saw2.type = 'square';
  saw2.frequency.setValueAtTime(hz * 1.018, t);

  const g2 = ctx.createGain();
  g2.gain.value = 0.4;

  const hornBp = ctx.createBiquadFilter();
  hornBp.type = 'bandpass';
  hornBp.frequency.value = Math.min(1800, hz * 2.4);
  hornBp.Q.value = 1.6;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0005, t);
  env.gain.linearRampToValueAtTime(amp * 0.85, t + 0.006);
  env.gain.setValueAtTime(amp * 0.82, t + Math.max(0.01, dur - 0.015));
  env.gain.exponentialRampToValueAtTime(0.0005, t + dur);

  saw1.connect(hornBp);
  saw2.connect(g2);
  g2.connect(hornBp);
  hornBp.connect(env);
  env.connect(dest);

  saw1.start(t);
  saw2.start(t);
  const stopAt = t + dur + 0.02;
  saw1.stop(stopAt);
  saw2.stop(stopAt);
}

/**
 * Soldered PCB instrument-cluster micro-speaker / piezo transducer emitter.
 * Accurately models the narrowband ~2–3 kHz resonant cavity of OEM cluster buzzers
 * (VW Mk5 SEI-SPEAKER03, Mercedes W204 IC piezo, Honda EK9/AP1, Supra JZA80,
 * Nissan R35 combination meter, Subaru GD STI, Mazda FD3S CPU unit).
 */
function emitClusterSpeakerPulse(
  ctx: AudioContext,
  dest: AudioNode,
  t: number,
  hz: number,
  dur: number,
  amp: number,
  opts: {
    waveform?: OscillatorType;
    decayMode?: 'CHIME' | 'BEEP';
    resonanceQ?: number;
    harmonicMix?: number;
  } = {}
): void {
  const {
    waveform = 'square',
    decayMode = 'BEEP',
    resonanceQ = 1.8,
    harmonicMix = 0.28,
  } = opts;

  const mainOsc = ctx.createOscillator();
  mainOsc.type = waveform;
  mainOsc.frequency.setValueAtTime(hz, t);

  // Subtle fundamental reinforcement so ~2.1–3.0 kHz transducers keep weight without piercing harshness
  const bodyOsc = ctx.createOscillator();
  bodyOsc.type = 'sine';
  bodyOsc.frequency.setValueAtTime(hz, t);

  const cavityBp = ctx.createBiquadFilter();
  cavityBp.type = 'bandpass';
  cavityBp.frequency.setValueAtTime(hz * 1.04, t);
  cavityBp.Q.setValueAtTime(resonanceQ, t);

  const highCut = ctx.createBiquadFilter();
  highCut.type = 'lowpass';
  highCut.frequency.setValueAtTime(Math.min(5800, hz * 2.15), t);
  highCut.Q.value = 0.7;

  const mainMix = ctx.createGain();
  mainMix.gain.value = harmonicMix;

  const bodyMix = ctx.createGain();
  bodyMix.gain.value = 1 - harmonicMix * 0.5;

  const env = ctx.createGain();
  const peak = amp * 0.76;
  env.gain.setValueAtTime(0.0005, t);
  env.gain.linearRampToValueAtTime(peak, t + 0.0025);
  if (decayMode === 'CHIME') {
    env.gain.exponentialRampToValueAtTime(peak * 0.35, t + Math.min(0.08, dur * 0.35));
    env.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  } else {
    env.gain.setValueAtTime(peak * 0.94, t + Math.max(0.015, dur - 0.012));
    env.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  }

  mainOsc.connect(mainMix);
  mainMix.connect(cavityBp);
  bodyOsc.connect(bodyMix);
  bodyMix.connect(cavityBp);
  cavityBp.connect(highCut);
  highCut.connect(env);
  env.connect(dest);

  mainOsc.start(t);
  bodyOsc.start(t);
  const stopAt = t + dur + 0.025;
  mainOsc.stop(stopAt);
  bodyOsc.stop(stopAt);
}

/**
 * Lexus LFA (Yamaha-tuned luxury crystal bell chime):
 * Pure fundamental sine + subtle octave shimmer & gentle 5th harmonic.
 */
function emitLexusCrystalChime(
  ctx: AudioContext,
  dest: AudioNode,
  t: number,
  hz: number,
  dur: number,
  amp: number
): void {
  const f1 = ctx.createOscillator();
  const f2 = ctx.createOscillator();
  const f3 = ctx.createOscillator();
  const g2 = ctx.createGain();
  const g3 = ctx.createGain();
  const lp = ctx.createBiquadFilter();
  const env = ctx.createGain();

  f1.type = 'sine';
  f1.frequency.setValueAtTime(hz, t);
  f2.type = 'sine';
  f2.frequency.setValueAtTime(hz * 2.002, t);
  g2.gain.value = 0.16;
  f3.type = 'sine';
  f3.frequency.setValueAtTime(hz * 2.998, t);
  g3.gain.value = 0.06;

  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(4200, t);
  lp.Q.value = 0.7;

  env.gain.setValueAtTime(0.0005, t);
  env.gain.linearRampToValueAtTime(amp * 0.92, t + 0.008);
  env.gain.exponentialRampToValueAtTime(amp * 0.36, t + Math.min(0.11, dur * 0.42));
  env.gain.exponentialRampToValueAtTime(0.0005, t + dur);

  f1.connect(lp);
  f2.connect(g2);
  g2.connect(lp);
  f3.connect(g3);
  g3.connect(lp);
  lp.connect(env);
  env.connect(dest);

  const stopAt = t + dur + 0.03;
  f1.start(t);
  f2.start(t);
  f3.start(t);
  f1.stop(stopAt);
  f2.stop(stopAt);
  f3.stop(stopAt);
}

/**
 * Ferrari 812 Superfast (Italian TFT precision metallic ding & F1 alert speaker):
 * Crisp triangle core + subtle inharmonic metallic ping filtered through small aluminum dash bezel.
 */
function emitFerrariTftDing(
  ctx: AudioContext,
  dest: AudioNode,
  t: number,
  hz: number,
  dur: number,
  amp: number
): void {
  const core = ctx.createOscillator();
  const ping = ctx.createOscillator();
  const pingGain = ctx.createGain();
  const bp = ctx.createBiquadFilter();
  const env = ctx.createGain();

  core.type = 'triangle';
  core.frequency.setValueAtTime(hz, t);
  ping.type = 'sine';
  ping.frequency.setValueAtTime(hz * 1.498, t);
  pingGain.gain.setValueAtTime(0.24, t);
  pingGain.gain.exponentialRampToValueAtTime(0.02, t + Math.min(0.09, dur * 0.45));

  bp.type = 'lowpass';
  bp.frequency.setValueAtTime(Math.min(5200, hz * 3.1), t);
  bp.Q.value = 1.3;

  env.gain.setValueAtTime(0.0005, t);
  env.gain.linearRampToValueAtTime(amp * 0.96, t + 0.004);
  env.gain.exponentialRampToValueAtTime(amp * 0.3, t + Math.min(0.085, dur * 0.38));
  env.gain.exponentialRampToValueAtTime(0.0005, t + dur);

  core.connect(bp);
  ping.connect(pingGain);
  pingGain.connect(bp);
  bp.connect(env);
  env.connect(dest);

  const stopAt = t + dur + 0.025;
  core.start(t);
  ping.start(t);
  core.stop(stopAt);
  ping.stop(stopAt);
}

/**
 * Schedules one complete, brand-authentic multi-note or percussive chime phrase
 * at `startTime`, returning the exact total duration (in seconds) before the
 * next cycle should begin.
 */
export function scheduleBrandChimeCycle(
  profile: BrandChimeProfile,
  alert: ChimeAlertType,
  ctx: AudioContext,
  dest: AudioNode,
  startTime: number,
  ampScale = 1.0
): number {
  const amp = 0.145 * ampScale;

  switch (profile) {
    case 'FORD': {
      if (alert === 'GLOW_READY') {
        emitFordSpeakerChime(ctx, dest, startTime, 587.33, 0.24, amp);
        emitFordSpeakerChime(ctx, dest, startTime + 0.2, 783.99, 0.36, amp);
        return 0.7;
      }
      if (alert === 'NEED_REGLOW') {
        emitFordSpeakerChime(ctx, dest, startTime, 783.99, 0.18, amp);
        emitFordSpeakerChime(ctx, dest, startTime + 0.2, 587.33, 0.3, amp);
        return 0.65;
      }
      if (alert === 'REVERSE') {
        // US Ford reverse-sensing calm twin confirmation (not JDM beep)
        emitFordSpeakerChime(ctx, dest, startTime, 523.25, 0.16, amp * 0.78);
        emitFordSpeakerChime(ctx, dest, startTime + 0.17, 392.0, 0.26, amp * 0.72);
        return 1.75;
      }
      if (alert === 'MONEY_SHIFT') {
        emitFordSpeakerChime(ctx, dest, startTime, 1046.5, 0.14, amp * 1.1);
        emitFordSpeakerChime(ctx, dest, startTime + 0.14, 880.0, 0.14, amp * 1.05);
        return 0.34;
      }
      if (alert === 'STARTER') {
        // Signature Ford 3-note "Doo-Doo-Doo" x2
        [0, 0.23, 0.46, 0.92, 1.15, 1.38].forEach((offset, idx) => {
          const noteHz = idx % 3 === 1 ? 659.25 : 783.99;
          emitFordSpeakerChime(ctx, dest, startTime + offset, noteHz, 0.21, amp);
        });
        return 1.75;
      }
      if (alert === 'SEATBELT') {
        // Ford Belt-Minder (Mustang / F-250): iconic warm A-Major triad "Doo-Doo-Doo" (A5 -> E5 -> C#5)
        const step = 0.21;
        emitFordSpeakerChime(ctx, dest, startTime, 880.0, 0.2, amp);
        emitFordSpeakerChime(ctx, dest, startTime + step, 659.25, 0.2, amp);
        emitFordSpeakerChime(ctx, dest, startTime + step * 2, 554.37, 0.28, amp);
        return 1.18;
      }
      // KEY_REMINDER, LIGHTS_ON: Signature Ford 3-note "Doo-Doo-Doo" cadence
      const step = alert === 'LIGHTS_ON' ? 0.19 : 0.24;
      const pause = alert === 'LIGHTS_ON' ? 0.38 : 0.68;
      const lowNote = alert === 'LIGHTS_ON' ? 622.25 : 659.25;
      emitFordSpeakerChime(ctx, dest, startTime, 783.99, 0.2, amp);
      emitFordSpeakerChime(ctx, dest, startTime + step, lowNote, 0.2, amp);
      emitFordSpeakerChime(ctx, dest, startTime + step * 2, 783.99, 0.26, amp);
      return step * 2 + pause;
    }

    case 'BMW_E46': {
      if (alert === 'REVERSE') {
        emitBmwBrassGong(ctx, dest, startTime, 659.25, 0.42, amp * 0.82);
        return 1.9;
      }
      if (alert === 'MONEY_SHIFT') {
        emitBmwBrassGong(ctx, dest, startTime, 783.99, 0.32, amp * 1.15);
        return 0.38;
      }
      if (alert === 'STARTER') {
        emitBmwBrassGong(ctx, dest, startTime, 523.25, 0.88, amp * 1.12);
        return 1.1;
      }
      if (alert === 'KEY_REMINDER') {
        // E46 rapid double Check-Control gong ("BONG-BONG ... BONG-BONG")
        emitBmwBrassGong(ctx, dest, startTime, 523.25, 0.44, amp * 1.05);
        emitBmwBrassGong(ctx, dest, startTime + 0.28, 523.25, 0.62, amp * 1.0);
        return 1.38;
      }
      if (alert === 'LIGHTS_ON') {
        // Deep authoritative BMW single gong repeating slowly ("BONG...... BONG......")
        emitBmwBrassGong(ctx, dest, startTime, 440.0, 0.85, amp * 1.12);
        return 1.15;
      }
      // SEATBELT: BMW E46 under-dash gong module (~750 Hz hollow tone @ 1.6 Hz reminder rate)
      emitBmwBrassGong(ctx, dest, startTime, 750.0, 0.42, amp * 1.02);
      return 0.625;
    }

    case 'VW': {
      if (alert === 'GLOW_READY') {
        emitVwMellowGong(ctx, dest, startTime, 880.0, 0.24, amp);
        emitVwMellowGong(ctx, dest, startTime + 0.16, 1174.66, 0.45, amp);
        return 0.72;
      }
      if (alert === 'NEED_REGLOW') {
        emitVwMellowGong(ctx, dest, startTime, 783.99, 0.22, amp);
        emitVwMellowGong(ctx, dest, startTime + 0.18, 587.33, 0.44, amp);
        return 0.7;
      }
      if (alert === 'REVERSE') {
        // ParkPilot gentle confirmation pip
        emitVwMellowGong(ctx, dest, startTime, 1046.5, 0.15, amp * 0.78);
        return 1.8;
      }
      if (alert === 'MONEY_SHIFT') {
        [0, 0.13, 0.26].forEach((o) =>
          emitVwMellowGong(ctx, dest, startTime + o, 1174.66, 0.12, amp * 1.08)
        );
        return 0.65;
      }
      if (alert === 'STARTER') {
        // Warm European "Ding-Dong" (G5 -> D5)
        emitVwMellowGong(ctx, dest, startTime, 783.99, 0.42, amp * 1.05);
        emitVwMellowGong(ctx, dest, startTime + 0.24, 587.33, 0.65, amp * 1.08);
        return 1.0;
      }
      if (alert === 'LIGHTS_ON') {
        emitVwMellowGong(ctx, dest, startTime, 783.99, 0.34, amp);
        emitVwMellowGong(ctx, dest, startTime + 0.25, 587.33, 0.52, amp);
        return 0.92;
      }
      if (alert === 'KEY_REMINDER') {
        // Single warm European MFD "DING... DING..."
        emitVwMellowGong(ctx, dest, startTime, 739.99, 0.46, amp);
        return 0.85;
      }
      // SEATBELT: VW Golf Mk5 VDO cluster PCB speaker (~2150 Hz crisp single VAG "ding")
      emitClusterSpeakerPulse(ctx, dest, startTime, 2150.0, 0.3, amp * 0.95, {
        waveform: 'triangle',
        decayMode: 'CHIME',
        resonanceQ: 2.1,
        harmonicMix: 0.32,
      });
      return 0.82;
    }

    case 'MERCEDES_AMG': {
      if (alert === 'REVERSE') {
        emitMercedesLuxuryChime(ctx, dest, startTime, 1318.51, 0.085, amp * 0.72);
        emitMercedesLuxuryChime(ctx, dest, startTime + 0.11, 1318.51, 0.095, amp * 0.72);
        return 1.9;
      }
      if (alert === 'MONEY_SHIFT') {
        [0, 0.12, 0.24].forEach((o) =>
          emitMercedesLuxuryChime(ctx, dest, startTime + o, 1479.98, 0.11, amp * 1.08)
        );
        return 0.52;
      }
      if (alert === 'STARTER') {
        // W204 crisp ascending 3-note chime chord
        emitMercedesLuxuryChime(ctx, dest, startTime, 659.25, 0.24, amp * 0.92);
        emitMercedesLuxuryChime(ctx, dest, startTime + 0.12, 880.0, 0.28, amp * 0.96);
        emitMercedesLuxuryChime(ctx, dest, startTime + 0.24, 1174.66, 0.52, amp * 1.02);
        return 0.9;
      }
      if (alert === 'LIGHTS_ON') {
        emitMercedesLuxuryChime(ctx, dest, startTime, 1046.5, 0.22, amp);
        emitMercedesLuxuryChime(ctx, dest, startTime + 0.2, 783.99, 0.34, amp);
        return 0.76;
      }
      if (alert === 'KEY_REMINDER') {
        emitMercedesLuxuryChime(ctx, dest, startTime, 987.77, 0.16, amp);
        emitMercedesLuxuryChime(ctx, dest, startTime + 0.18, 987.77, 0.26, amp);
        return 1.15;
      }
      // SEATBELT: Mercedes W204 IC cluster piezo rapid repeating 3-beep warning cadence (~2450 Hz)
      [0, 0.16, 0.32].forEach((offset) => {
        emitClusterSpeakerPulse(ctx, dest, startTime + offset, 2450.0, 0.095, amp * 0.88, {
          waveform: 'square',
          decayMode: 'BEEP',
          resonanceQ: 2.2,
          harmonicMix: 0.24,
        });
      });
      return 1.02;
    }

    case 'HONDA_VTEC': {
      if (alert === 'REVERSE') {
        // 90s JDM Honda warm aluminum bell single-ding cadence
        emitHondaAluminumBell(ctx, dest, startTime, 1174.66, 0.32, amp * 0.88);
        return 0.72;
      }
      if (alert === 'MONEY_SHIFT') {
        emitHondaAluminumBell(ctx, dest, startTime, 1760.0, 0.085, amp * 1.12);
        return 0.115;
      }
      if (alert === 'STARTER') {
        // Iconic '90s Honda 4-strike E6 metal bell chime
        [0, 0.21, 0.42, 0.63].forEach((o) =>
          emitHondaAluminumBell(ctx, dest, startTime + o, 1318.51, 0.19, amp * 0.95)
        );
        return 0.95;
      }
      if (alert === 'LIGHTS_ON') {
        emitHondaAluminumBell(ctx, dest, startTime, 1396.91, 0.16, amp);
        return 0.23;
      }
      if (alert === 'KEY_REMINDER') {
        emitHondaAluminumBell(ctx, dest, startTime, 1318.51, 0.24, amp * 0.98);
        return 0.39;
      }
      // SEATBELT: Late-90s/00s Honda EK9/S2000 sharp integrated piezo warning beep (~2950 Hz)
      emitClusterSpeakerPulse(ctx, dest, startTime, 2950.0, 0.18, amp * 0.85, {
        waveform: 'square',
        decayMode: 'BEEP',
        resonanceQ: 2.4,
        harmonicMix: 0.36,
      });
      return 0.52;
    }

    case 'SUPRA_90S': {
      if (alert === 'REVERSE') {
        // Classic '90s Supra two-bar "Kin-Kon" reverse chime!
        emitSupraKinKonBell(ctx, dest, startTime, 1174.66, 0.26, amp * 0.92);
        emitSupraKinKonBell(ctx, dest, startTime + 0.25, 880.0, 0.34, amp * 0.9);
        return 0.85;
      }
      if (alert === 'MONEY_SHIFT') {
        // Classic JDM speed-warning rapid Kin-Kon trill
        emitSupraKinKonBell(ctx, dest, startTime, 1479.98, 0.11, amp * 1.05);
        emitSupraKinKonBell(ctx, dest, startTime + 0.13, 1174.66, 0.11, amp * 1.02);
        return 0.26;
      }
      if (alert === 'STARTER') {
        emitSupraKinKonBell(ctx, dest, startTime, 880.0, 0.34, amp * 0.95);
        emitSupraKinKonBell(ctx, dest, startTime + 0.22, 1174.66, 0.48, amp);
        return 0.82;
      }
      if (alert === 'LIGHTS_ON') {
        emitSupraKinKonBell(ctx, dest, startTime, 1046.5, 0.2, amp);
        emitSupraKinKonBell(ctx, dest, startTime + 0.2, 783.99, 0.24, amp);
        return 0.44;
      }
      if (alert === 'KEY_REMINDER') {
        emitSupraKinKonBell(ctx, dest, startTime, 1046.5, 0.26, amp);
        emitSupraKinKonBell(ctx, dest, startTime + 0.22, 783.99, 0.38, amp);
        return 1.12;
      }
      // SEATBELT: '90s JZA80 Supra combination-meter ~2220 Hz piezo buzzer pulse
      emitClusterSpeakerPulse(ctx, dest, startTime, 2220.0, 0.27, amp * 0.86, {
        waveform: 'square',
        decayMode: 'BEEP',
        resonanceQ: 2.0,
        harmonicMix: 0.32,
      });
      return 0.68;
    }

    case 'NISSAN_GTR': {
      if (alert === 'REVERSE') {
        emitGtrDigitalChirp(ctx, dest, startTime, 1396.91, 0.075, amp * 0.85);
        emitGtrDigitalChirp(ctx, dest, startTime + 0.1, 1396.91, 0.085, amp * 0.85);
        return 1.85;
      }
      if (alert === 'MONEY_SHIFT') {
        [0, 0.09, 0.18].forEach((o) =>
          emitGtrDigitalChirp(ctx, dest, startTime + o, 2093.0, 0.075, amp * 1.05)
        );
        return 0.35;
      }
      if (alert === 'STARTER') {
        // Fast GT-R R35 MFD startup 4-note arpeggio
        [880.0, 1046.5, 1318.51, 1760.0].forEach((hz, idx) =>
          emitGtrDigitalChirp(ctx, dest, startTime + idx * 0.085, hz, 0.14, amp * 0.92)
        );
        return 0.6;
      }
      if (alert === 'LIGHTS_ON') {
        [0, 0.11, 0.22, 0.33].forEach((o) =>
          emitGtrDigitalChirp(ctx, dest, startTime + o, 1174.66, 0.09, amp * 0.95)
        );
        return 1.02;
      }
      if (alert === 'KEY_REMINDER') {
        emitGtrDigitalChirp(ctx, dest, startTime, 1567.98, 0.07, amp * 0.95);
        emitGtrDigitalChirp(ctx, dest, startTime + 0.1, 1567.98, 0.085, amp * 0.95);
        return 0.95;
      }
      // SEATBELT: Nissan GT-R R35 combination meter steady medium-high electronic beep (~2093 Hz)
      emitClusterSpeakerPulse(ctx, dest, startTime, 2093.0, 0.16, amp * 0.88, {
        waveform: 'triangle',
        decayMode: 'BEEP',
        resonanceQ: 1.7,
        harmonicMix: 0.22,
      });
      return 0.62;
    }

    case 'SUBARU_STI': {
      if (alert === 'REVERSE') {
        emitSubaruQuartzPing(ctx, dest, startTime, 1567.98, 0.11, amp * 0.85);
        emitSubaruQuartzPing(ctx, dest, startTime + 0.14, 1174.66, 0.18, amp * 0.82);
        return 1.4;
      }
      if (alert === 'MONEY_SHIFT') {
        emitSubaruQuartzPing(ctx, dest, startTime, 2217.46, 0.075, amp * 1.1);
        return 0.1;
      }
      if (alert === 'STARTER') {
        // Signature STI Gauge-Sweep rapid triple ping
        [0, 0.14, 0.28].forEach((o) =>
          emitSubaruQuartzPing(ctx, dest, startTime + o, 1396.91, 0.14, amp * 0.95)
        );
        return 0.58;
      }
      if (alert === 'LIGHTS_ON') {
        emitSubaruQuartzPing(ctx, dest, startTime, 1396.91, 0.11, amp);
        emitSubaruQuartzPing(ctx, dest, startTime + 0.13, 1046.5, 0.12, amp * 0.95);
        return 0.28;
      }
      if (alert === 'KEY_REMINDER') {
        // Classic Subaru fast staccato crisp ping
        emitSubaruQuartzPing(ctx, dest, startTime, 1396.91, 0.14, amp * 0.96);
        return 0.31;
      }
      // SEATBELT: 2006 WRX STI insistent rapid high-pitched cluster buzzer (~2600 Hz)
      emitClusterSpeakerPulse(ctx, dest, startTime, 2600.0, 0.16, amp * 0.86, {
        waveform: 'square',
        decayMode: 'BEEP',
        resonanceQ: 2.3,
        harmonicMix: 0.34,
      });
      return 0.42;
    }

    case 'MAZDA_FD3S': {
      if (alert === 'REVERSE') {
        emitMazdaReedOrBell(ctx, dest, startTime, 932.33, 0.24, amp * 0.9, 'ANALOG_BELL');
        return 0.62;
      }
      if (alert === 'MONEY_SHIFT') {
        emitMazdaReedOrBell(ctx, dest, startTime, 2850.0, 0.24, amp * 0.95, 'SHIFT_ALARM');
        return 0.22;
      }
      if (alert === 'STARTER') {
        emitMazdaReedOrBell(ctx, dest, startTime, 698.46, 0.34, amp, 'ANALOG_BELL');
        emitMazdaReedOrBell(ctx, dest, startTime + 0.4, 698.46, 0.34, amp * 0.95, 'ANALOG_BELL');
        emitMazdaReedOrBell(ctx, dest, startTime + 0.82, 2850.0, 0.11, amp * 0.65, 'SHIFT_ALARM');
        return 1.05;
      }
      if (alert === 'LIGHTS_ON') {
        // Classic '90s RX-7 steady gritty analog reed buzzer
        emitMazdaReedOrBell(ctx, dest, startTime, 340.0, 0.34, amp * 0.92, 'REED_BUZZ');
        return 0.32;
      }
      if (alert === 'KEY_REMINDER') {
        emitMazdaReedOrBell(ctx, dest, startTime, 523.25, 0.24, amp * 0.88, 'REED_BUZZ');
        return 0.62;
      }
      // SEATBELT: '90s FD3S under-dash CPU rhythmic electronic buzzer (~2480 Hz)
      emitClusterSpeakerPulse(ctx, dest, startTime, 2480.0, 0.22, amp * 0.85, {
        waveform: 'square',
        decayMode: 'BEEP',
        resonanceQ: 2.2,
        harmonicMix: 0.38,
      });
      return 0.64;
    }

    case 'COROLLA_E140': {
      // 2012 Toyota Corolla E140 cluster micro-speaker chime (warm mellow sine/triangle electronic tone, slower relaxed pulse vs Premio piezo)
      if (alert === 'REVERSE') {
        emitVwMellowGong(ctx, dest, startTime, 1046.5, 0.16, amp * 0.88);
        return 0.68;
      }
      if (alert === 'MONEY_SHIFT') {
        emitGtrDigitalChirp(ctx, dest, startTime, 2349.32, 0.08, amp * 1.05);
        return 0.16;
      }
      if (alert === 'STARTER') {
        // Gentle E140 key-on confirmation chimes (G5-C6 clean soft electronic pings)
        emitVwMellowGong(ctx, dest, startTime, 1567.98, 0.17, amp * 0.90);
        emitVwMellowGong(ctx, dest, startTime + 0.21, 2093.0, 0.21, amp * 0.92);
        return 0.65;
      }
      if (alert === 'LIGHTS_ON') {
        emitVwMellowGong(ctx, dest, startTime, 1975.53, 0.34, amp * 0.88);
        return 0.52;
      }
      if (alert === 'KEY_REMINDER') {
        // Classic slow relaxed E140 door/key electronic ding-pause-ding (~1,760 Hz mellow)
        emitVwMellowGong(ctx, dest, startTime, 1760.0, 0.20, amp * 0.92);
        return 0.62;
      }
      // SEATBELT: E140 Corolla smooth 1,975 Hz rounded electronic chime (not Premio's sharp square piezo)
      emitClusterSpeakerPulse(ctx, dest, startTime, 1975.53, 0.16, amp * 0.82, {
        waveform: 'triangle',
        decayMode: 'CHIME',
        resonanceQ: 1.4,
        harmonicMix: 0.16,
      });
      return 0.88;
    }

    case 'LEXUS_LFA': {
      if (alert === 'REVERSE') {
        emitLexusCrystalChime(ctx, dest, startTime, 1174.66, 0.24, amp * 0.82);
        emitLexusCrystalChime(ctx, dest, startTime + 0.22, 1174.66, 0.26, amp * 0.72);
        return 1.55;
      }
      if (alert === 'MONEY_SHIFT') {
        [0, 0.075, 0.15].forEach((o) =>
          emitLexusCrystalChime(ctx, dest, startTime + o, 2489.02, 0.11, amp * 0.98)
        );
        return 0.32;
      }
      if (alert === 'STARTER') {
        // Signature Lexus LFA rising crystal glass triad (E6 -> G#6 -> B6)
        emitLexusCrystalChime(ctx, dest, startTime, 1318.51, 0.28, amp * 0.86);
        emitLexusCrystalChime(ctx, dest, startTime + 0.14, 1661.22, 0.28, amp * 0.88);
        emitLexusCrystalChime(ctx, dest, startTime + 0.28, 1975.53, 0.42, amp * 0.92);
        return 0.95;
      }
      if (alert === 'LIGHTS_ON') {
        emitLexusCrystalChime(ctx, dest, startTime, 1108.73, 0.38, amp * 0.82);
        emitLexusCrystalChime(ctx, dest, startTime + 0.08, 1318.51, 0.44, amp * 0.78);
        return 1.1;
      }
      if (alert === 'KEY_REMINDER') {
        emitLexusCrystalChime(ctx, dest, startTime, 880.0, 0.26, amp * 0.84);
        emitLexusCrystalChime(ctx, dest, startTime + 0.18, 1318.51, 0.3, amp * 0.78);
        return 1.05;
      }
      // SEATBELT: Lexus crystal luxury chime (~1480 Hz pure resonant bell)
      emitLexusCrystalChime(ctx, dest, startTime, 1479.98, 0.24, amp * 0.84);
      return 0.92;
    }

    case 'FERRARI_812': {
      if (alert === 'REVERSE') {
        emitFerrariTftDing(ctx, dest, startTime, 739.99, 0.16, amp * 0.88);
        emitFerrariTftDing(ctx, dest, startTime + 0.19, 739.99, 0.18, amp * 0.82);
        return 1.35;
      }
      if (alert === 'MONEY_SHIFT') {
        [0, 0.065, 0.13].forEach((o) =>
          emitFerrariTftDing(ctx, dest, startTime + o, 2793.83, 0.09, amp * 1.06)
        );
        return 0.28;
      }
      if (alert === 'STARTER') {
        // Signature Maranello ascending TFT check-ding (C6 -> G6)
        emitFerrariTftDing(ctx, dest, startTime, 1046.5, 0.22, amp * 0.92);
        emitFerrariTftDing(ctx, dest, startTime + 0.17, 1567.98, 0.34, amp * 0.96);
        return 0.82;
      }
      if (alert === 'LIGHTS_ON') {
        emitFerrariTftDing(ctx, dest, startTime, 1318.51, 0.16, amp * 0.92);
        emitFerrariTftDing(ctx, dest, startTime + 0.14, 987.77, 0.26, amp * 0.88);
        return 0.86;
      }
      if (alert === 'KEY_REMINDER') {
        emitFerrariTftDing(ctx, dest, startTime, 783.99, 0.22, amp * 0.9);
        return 0.84;
      }
      // SEATBELT: Crisp Italian supercar descending double-ding (A5 -> F5)
      emitFerrariTftDing(ctx, dest, startTime, 880.0, 0.18, amp * 0.9);
      emitFerrariTftDing(ctx, dest, startTime + 0.16, 698.46, 0.24, amp * 0.88);
      return 1.05;
    }

    case 'SILENT':
    case 'PREMIO':
    default:
      return 0.5;
  }
}
