import assert from 'node:assert/strict';
import test from 'node:test';
import { demoFeatures, demoSeconds, Meter, silent } from '../src/audio.ts';

// Port the historical low/high discrimination and envelope checks using
// analyser observations. The tests need neither a sound file nor an audio device.
function observations(bin=-1, level=.2, microphone=false){
  return new Meter({
    fftSize:4096,frequencyBinCount:2048,
    getFloatTimeDomainData(samples){samples.fill(level);},
    getFloatFrequencyData(spectrum){spectrum.fill(-Infinity);if(bin>=0)spectrum[bin]=-15;},
  },48000,microphone);
}

test('the meter maps low and high spectral bins to different lighting bands',()=>{
  const bass=observations(9), treble=observations(800);
  for(let i=0;i<30;i++){bass.sample(1/60);treble.sample(1/60);}
  const lo=bass.sample(1/60),hi=treble.sample(1/60);
  assert.ok(lo.bass>.2&&lo.high===0);
  assert.ok(hi.high>.2&&hi.bass===0);
  assert.ok(lo.sustained>0&&hi.sustained>0);
});

test('the microphone floor gates quiet input and the silent demo finishes at zero',()=>{
  const meter=observations(9,.0001,true);
  for(let i=0;i<30;i++)assert.equal(meter.sample(1/60).rms,0);
  assert.ok(demoFeatures(20).rms>demoFeatures(2).rms);
  assert.deepEqual(demoFeatures(demoSeconds),silent);
});
