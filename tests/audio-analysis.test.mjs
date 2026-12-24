import assert from 'node:assert/strict';
import test from 'node:test';
import { demoFeatures, demoSeconds, Meter, silent } from '../src/audio.ts';

// Port the historical low/high discrimination and envelope checks using
// analyser observations. The tests need neither a sound file nor an audio device.
function observations(bin=-1, level=.2, microphone=false, decibels=-15){
  return new Meter({
    fftSize:4096,frequencyBinCount:2048,
    getFloatTimeDomainData(samples){samples.fill(level);},
    getFloatFrequencyData(spectrum){spectrum.fill(-Infinity);if(bin>=0)spectrum[bin]=decibels;},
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
  assert.ok(demoFeatures(30).sustained>demoFeatures(4).sustained);
  assert.deepEqual(demoFeatures(demoSeconds),silent);
});

test('mid-band normalization responds to both quiet and loud input',()=>{
  const quiet=observations(90,.014/Math.SQRT2,false,20*Math.log10(.014/2));
  const loud=observations(90,.92/Math.SQRT2,false,20*Math.log10(.92/2));
  const zero=observations(-1,0);
  for(let i=0;i<40;i++){quiet.sample(.035);loud.sample(.035);}
  assert.ok(quiet.sample(.035).mid>.35);
  assert.ok(loud.sample(.035).mid>.45);
  assert.deepEqual(zero.sample(.035),silent);
});
