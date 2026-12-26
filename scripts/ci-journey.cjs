const {readFile} = require('node:fs/promises');

function silentWav(seconds) {
  const sampleRate = 8000;
  const bytes = seconds * sampleRate * 2;
  const wav = Buffer.alloc(44 + bytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // Mono
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(bytes, 40);
  return wav;
}

async function chooseTrack(page, button, name, seconds) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.locator(button).click(),
  ]);
  await chooser.setFiles({name: `${name}.wav`, mimeType: 'audio/wav', buffer: silentWav(seconds)});
  await page.waitForFunction(({name, seconds}) => {
    const audio = document.querySelector('#audio');
    return document.querySelector('#track-name').textContent === name &&
      audio.getAttribute('src')?.startsWith('blob:') && Math.abs(audio.duration - seconds) < 0.02;
  }, {name, seconds});
  return page.locator('#audio').getAttribute('src');
}

module.exports = async ({page,assert})=>{
  await page.evaluate(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Test permission denied','NotAllowedError');};
  });
  await page.locator('#open-mic').click();
  await page.getByText('Microphone permission was denied.',{exact:false}).waitFor();
  assert.ok(await page.locator('#opening').isVisible());

  await page.evaluate(()=>{
    // A disconnected MediaStreamDestination supplies a track without using a device.
    const context=new AudioContext();
    const stream=context.createMediaStreamDestination().stream;
    window.testMicrophone={context,track:stream.getAudioTracks()[0]};
    navigator.mediaDevices.getUserMedia=async()=>stream;
  });
  await page.locator('#open-mic').click();
  await page.locator('#stop-mic').waitFor();
  assert.equal(await page.evaluate(()=>window.testMicrophone.track.readyState),'live');
  await page.locator('#source').click();
  await page.locator('#opening').waitFor();
  assert.equal(await page.evaluate(()=>window.testMicrophone.track.readyState),'ended');
  await page.evaluate(()=>window.testMicrophone.context.close());

  const firstSource = await chooseTrack(page,'#open-file','First track',2);
  const replacementSource = await chooseTrack(page,'#replace','Replacement track',3);
  assert.notEqual(replacementSource,firstSource,'Replacing a track must load a different audio source.');
  await page.locator('#source').click();
  await page.locator('#opening').waitFor();

  await page.locator('#open-demo').click();
  await page.locator('#controls').waitFor();
  assert.match(await page.locator('#track-name').textContent(),/silent/i);
  assert.ok(await page.locator('#audio').evaluate(audio=>audio.paused&&!audio.getAttribute('src')));

  await page.locator('#venue.ready').waitFor();
  await page.locator('#save').click();
  await page.locator('#postcard').check();
  const [postcard] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#download').click(),
  ]);
  assert.equal(postcard.suggestedFilename(),'winter-nocturne-postcard.png');
  const png = await readFile(await postcard.path());
  assert.deepEqual(png.subarray(0,8),Buffer.from('89504e470d0a1a0a','hex'));
  assert.equal(png.toString('ascii',12,16),'IHDR');
  const {width,height} = page.viewportSize();
  const dimensions = width < height ? [1600,2400] : [2400,1350];
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],dimensions);
  await page.locator('#save-dialog').getByRole('button',{name:'Close',exact:true}).click();
};
