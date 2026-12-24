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

  await page.locator('#open-demo').click();
  await page.locator('#controls').waitFor();
  assert.match(await page.locator('#track-name').textContent(),/silent/i);
  assert.ok(await page.locator('#audio').evaluate(audio=>audio.paused&&!audio.getAttribute('src')));
};
