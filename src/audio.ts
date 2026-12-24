export interface Features {
  rms: number; sub: number; bass: number; lowMid: number; mid: number; upper: number; high: number;
  flux: number; transient: number; sustained: number; dynamics: number; pulse: number;
}
export const silent: Features = { rms: 0, sub: 0, bass: 0, lowMid: 0, mid: 0, upper: 0, high: 0, flux: 0, transient: 0, sustained: 0, dynamics: 0, pulse: 0 };
export const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x));
export function ease(current: number, target: number, dt: number, attack: number, release: number) {
  return target + (current - target) * Math.exp(-dt / (target > current ? attack : release));
}

const bounds = [25, 68, 180, 480, 1700, 4800, 15500];
const bands = ['sub', 'bass', 'lowMid', 'mid', 'upper', 'high'] as const;

export class Meter {
  private spectrum: Float32Array<ArrayBuffer>;
  private waveform: Float32Array<ArrayBuffer>;
  private previous: Float32Array;
  private baseline = 0;
  private peak = .009;
  private fluxFloor = .005;
  private normal = new Float32Array(6).fill(.004);
  private state = { ...silent };
  private noise = .002;
  private trough = 0;
  private clock = 0;
  private lastBeat = -2;
  private interval = 0;

  private analyser: AnalyserNode;
  private rate: number;
  private microphone: boolean;

  constructor(analyser: AnalyserNode, rate: number, microphone: boolean) {
    this.analyser = analyser;
    this.rate = rate;
    this.microphone = microphone;
    this.spectrum = new Float32Array(analyser.frequencyBinCount);
    this.previous = new Float32Array(analyser.frequencyBinCount);
    this.waveform = new Float32Array(analyser.fftSize);
  }

  sample(dt: number): Features {
    this.clock += dt;
    this.analyser.getFloatTimeDomainData(this.waveform);
    this.analyser.getFloatFrequencyData(this.spectrum);
    let sum = 0;
    for (const value of this.waveform) sum += value * value;
    const raw = Math.sqrt(sum / this.waveform.length);
    if (this.microphone) this.noise = ease(this.noise, Math.min(.022, raw * .74), dt, 14, .7);
    const gate = this.microphone ? Math.max(.0023, this.noise * 1.24) : .00055;
    const signal = Math.max(0, raw - gate);
    this.peak = Math.max(.009, ease(this.peak, signal, dt, .18, 5));
    const level = clamp(signal / (this.peak * 1.15));
    const features = { ...silent, rms: level };
    const resolution = this.rate / this.analyser.fftSize;
    let rise = 0, weight = 0;
    for (let band = 0; band < bands.length; band++) {
      const first = Math.max(1, Math.ceil(bounds[band]! / resolution));
      const last = Math.min(this.spectrum.length, Math.ceil(bounds[band + 1]! / resolution));
      let power = 0, crest = 0;
      for (let i = first; i < last; i++) {
        const a = 10 ** (this.spectrum[i]! / 20) || 0;
        power += a * a;
        crest = Math.max(crest, a);
        rise += Math.max(0, a - this.previous[i]!) * (1 / (1 + i * .025));
        weight += 1 / (1 + i * .025);
        this.previous[i] = a;
      }
      const rawBand = .67 * crest + .33 * Math.sqrt(power / Math.max(1, last - first));
      this.normal[band] = Math.max(.004, ease(this.normal[band]!, rawBand, dt, .21, 4.5));
      const bleed = Math.max(0, rawBand - (this.microphone ? gate * .7 : .001));
      features[bands[band]!] = signal > 0 ? clamp(bleed / Math.max(this.normal[band]! * 1.17, this.peak * .083)) * Math.sqrt(level) : 0;
    }
    const flux = rise / Math.max(1, weight);
    this.fluxFloor = ease(this.fluxFloor, flux, dt, 1.2, 1.8);
    this.baseline = ease(this.baseline, level, dt, .14, .87);
    this.trough = ease(this.trough, level, dt, 2.3, .32);
    features.flux = signal ? clamp((flux - this.fluxFloor * .62) / Math.max(.0008, this.fluxFloor * 3.2)) * Math.sqrt(level) : 0;
    features.transient = clamp(features.flux * .8 + Math.max(0, level - this.baseline) * 1.4);
    features.sustained = this.baseline;
    features.dynamics = clamp(this.baseline - this.trough);
    const since = this.clock - this.lastBeat;
    if (features.transient > .34 && since > .25) {
      if (since < 1.35) this.interval = this.interval ? .7 * this.interval + .3 * since : since;
      else this.interval = 0;
      this.lastBeat = this.clock;
    }
    const lag = this.clock - this.lastBeat;
    features.pulse = this.interval && lag < this.interval * 1.5 ? Math.exp(-lag / .15) * (.4 + level * .6) : 0;
    for (const key of Object.keys(features) as (keyof Features)[]) {
      const quick = key === 'transient' || key === 'pulse' || key === 'flux';
      this.state[key] = ease(this.state[key], features[key], dt, quick ? .035 : .09, quick ? .24 : .42);
    }
    return this.state;
  }
}

export const demoSeconds = 36;
const cues = [
  [0, .03, .04, .10, .02], [4, .11, .13, .25, .10], [10, .26, .29, .41, .24],
  [13, .13, .16, .44, .09], [18, .46, .52, .48, .43], [24, .69, .66, .64, .62],
  [29, .94, .94, .87, .82], [32, .91, .88, .91, .88], [34, .27, .23, .42, .25], [36, 0, 0, 0, 0],
];
export function demoFeatures(time: number): Features {
  if (time >= demoSeconds) return { ...silent };
  const i = Math.max(0, cues.findIndex(c => c[0]! > time) - 1);
  const a = cues[i]!, b = cues[i + 1]!;
  const t = clamp((time - a[0]!) / (b[0]! - a[0]!));
  const q = t * t * (3 - 2 * t);
  const [energy, bass, mid, high] = [1, 2, 3, 4].map(j => a[j]! + (b[j]! - a[j]!) * q) as [number, number, number, number];
  const pulse = Math.exp(-((time * (time < 15 ? 1.18 : 1.68)) % 1) * 6) * Math.min(.95, energy * 1.3);
  return { rms: energy, bass: clamp(bass + pulse * .22), sub: bass * .83, lowMid: (bass + mid) * .46, mid,
    upper: (mid + high) * .43, high, flux: pulse * .39, transient: pulse * .72, sustained: energy * .93, dynamics: energy * .4, pulse };
}

export function buildAnalyser(context: AudioContext) {
  const analyser = context.createAnalyser();
  analyser.fftSize = 4096;
  analyser.smoothingTimeConstant = .56;
  return analyser;
}
