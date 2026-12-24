const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const url = process.env.NOCTURNE_URL || 'http://127.0.0.1:4173/advent-of-slop-24-dancing-lights/';
const downloads = path.resolve('nocturne-downloads');
const issues = [];

async function eventually(fn, attempts = 50) {
  for (let i = 0; i < attempts; i++) {
    try { const result = await fn(); if (result) return result; } catch {}
    await wait(120);
  }
  throw new Error('Timed out waiting for ' + fn);
}

async function browser() {
  const port = await eventually(async () => {
    const file = await fs.readFile(path.join(process.env.NOCTURNE_CHROME_PROFILE, 'DevToolsActivePort'), 'utf8');
    return file.split('\n')[0];
  }, 250);
  const tabs = await eventually(async () => (await fetch(`http://127.0.0.1:${port}/json/list`)).json(), 150);
  const ws = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
  const pending = new Map();
  let next = 0;
  ws.addEventListener('message', event => {
    const data = JSON.parse(event.data);
    if (data.id && pending.has(data.id)) {
      const { resolve, reject } = pending.get(data.id);
      if (data.error) reject(new Error(JSON.stringify(data.error)));
      else resolve(data.result);
      pending.delete(data.id);
    }
    if (data.method === 'Runtime.exceptionThrown') issues.push(data.params.exceptionDetails.text + ' ' + data.params.exceptionDetails.exception?.description);
    if (data.method === 'Network.responseReceived' && data.params.response.url.startsWith(url) && data.params.response.status >= 400) issues.push(data.params.response.url + ' ' + data.params.response.status);
  });
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++next;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  async function evaluate(expression) {
    const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  }
  async function view(width, height, mobile = false) {
    await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await call('Emulation.setTouchEmulationEnabled', { enabled: mobile });
  }
  async function shot(file, format = 'jpeg') {
    await evaluate('document.fonts.ready.then(() => true)');
    const photo = await call('Page.captureScreenshot', format === 'jpeg' ? { format, quality: 81 } : { format });
    await fs.writeFile(file, Buffer.from(photo.data, 'base64'));
  }
  await call('Runtime.enable');
  await call('Network.enable');
  await call('Page.enable');
  return { ws, call, evaluate, view, shot };
}

(async () => {
  const { ws, call, evaluate, view, shot } = await browser();
  const ready = () => eventually(() => evaluate('document.querySelector("#venue")?.classList.contains("ready")'));
  await fs.mkdir('release-captures', { recursive: true });
  try {
    await view(1440, 900);
    await call('Page.navigate', { url });
    await ready();
    assert.equal(await evaluate('document.querySelector("#open-demo").textContent.trim()'), 'Watch silent demo');
    assert.equal(await evaluate('document.querySelector("#style").value'), '1');
    assert.equal(await evaluate('document.querySelector("advent-badge").outerHTML'), '<advent-badge day="24" name="Dancing Lights"></advent-badge>');
    if (!process.env.NOCTURNE_URL) await shot('release-captures/opening.jpg');
    await view(390, 844, true);
    await wait(300);
    assert(await evaluate('document.documentElement.scrollWidth <= innerWidth && document.querySelector("#open-demo").getBoundingClientRect().bottom <= innerHeight'));
    if (!process.env.NOCTURNE_URL) await shot('release-captures/mobile.jpg');
    await evaluate('document.querySelector("#open-demo").click()');
    assert.equal(await evaluate('document.querySelector("#track-name").textContent'), 'Lighting demo · silent');
    assert(await evaluate('document.querySelector("#audio").paused && !document.querySelector("#audio").src'));
    await eventually(() => evaluate('Number(document.querySelector("#seek").value) > .3'));
    await evaluate('document.querySelector("#play").click()');
    assert.equal(await evaluate('document.querySelector("#play").getAttribute("aria-label")'), 'Play');
    await evaluate('document.querySelector("#source").click()');
    assert(await evaluate('!document.querySelector("#opening").hidden'));
    assert.deepEqual(issues, []);
    console.log('Desktop and mobile labels, badge, artwork, silent demo start and pause, source return and browser errors checked.');
  } finally { ws.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
