module.exports = async ({page,assert})=>{
  await page.evaluate(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Test permission denied','NotAllowedError');};
  });
  await page.locator('#open-mic').click();
  await page.locator('#message').waitFor();
  assert.ok(await page.locator('#opening').isVisible());
  await page.locator('#open-demo').click();
  await page.locator('#controls').waitFor();
  assert.match(await page.locator('#track-name').textContent(),/silent/i);
  assert.ok(await page.locator('#audio').evaluate(audio=>audio.paused&&!audio.getAttribute('src')));
};
