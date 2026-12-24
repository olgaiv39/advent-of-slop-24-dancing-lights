import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Meter, demoFeatures, demoSeconds } from '../../src/audio.ts';

function signal(bin, amp, mic = false) {
  const meter = new Meter({
    fftSize: 4096,
    frequencyBinCount: 2048,
    getFloatTimeDomainData(a) { for (let i=0;i<a.length;i++) a[i]=Math.sin(i * 2 * Math.PI * bin / 4096) * amp; },
    getFloatFrequencyData(a) { a.fill(-Infinity); a[bin] = amp ? 20 * Math.log10(amp / 2) : -Infinity; },
  },48000,mic);
  let frame;
  for (let i=0;i<40;i++) frame=meter.sample(.035);
  return frame;
}
const low = signal(8,.32), high = signal(600,.32), quiet = signal(90,.014), loud = signal(90,.92);
assert(low.bass > .5 && low.high < .05);
assert(high.high > .5 && high.bass < .05);
assert(quiet.mid > .35 && loud.mid > .45);
assert.equal(signal(9,0).rms,0);
assert.equal(signal(9,.0002,true).rms,0);
assert(demoFeatures(30).sustained > demoFeatures(4).sustained);
assert.equal(demoFeatures(demoSeconds).rms,0);
assert.match(await readFile('src/scene.ts','utf8'), /candleCount = 24/);
console.log('Low and high spectrum, quiet and loud normalization, silence, microphone gate, demo crescendo and 24-candle invariant passed.');
