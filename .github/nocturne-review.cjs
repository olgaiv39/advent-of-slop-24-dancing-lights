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
  await fs.mkdir('screenshots', { recursive: true });
  await fs.mkdir(downloads, { recursive: true });
  const { ws, call, evaluate: e, view, shot } = await browser();
  const snapshots = !process.env.NOCTURNE_URL;
  const click = selector => e(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const query = (selector, expression) => e(`(el => ${expression})(document.querySelector(${JSON.stringify(selector)}))`);
  const set = (selector, val, event = 'change') => e(`(() => {
    const field = document.querySelector(${JSON.stringify(selector)});
    field.value = ${JSON.stringify(String(val))};
    field.dispatchEvent(new Event(${JSON.stringify(event)}, { bubbles: true }));
  })()`);
  const attr = (selector, key) => query(selector, `el.getAttribute(${JSON.stringify(key)})`);
  const hidden = selector => query(selector, 'el.hidden');
  const stage = () => query('#hall', 'el.toDataURL("image/webp", .75)');
  async function nav() {
    await call('Page.navigate', { url });
    await eventually(() => query('#venue', 'el.classList.contains("ready")'));
    await call('Page.setBypassCSP', { enabled: false });
  }
  async function png(name, size, copy = '') {
    const data = await eventually(() => fs.readFile(path.join(downloads, name)), 150);
    assert.deepEqual([data.readUInt32BE(16), data.readUInt32BE(20)], size);
    assert(data.length > 100000);
    if (copy && snapshots) await fs.writeFile(copy, data);
  }
  async function mediaFile(name) {
    const { root } = await call('DOM.getDocument');
    const { nodeId } = await call('DOM.querySelector', { nodeId: root.nodeId, selector: '#audio-file' });
    await call('DOM.setFileInputFiles', { nodeId, files: [path.resolve(process.env.NOCTURNE_FIXTURES, name)] });
  }
  try {
    await view(1440, 900);
    await nav();
    assert.equal(await query('#style', 'el.value'), '1');
    assert.equal(await e('document.title'), 'Winter Nocturne');
    assert.equal(await attr('advent-badge','day'), '24');
    assert.equal(await attr('advent-badge','name'), 'Dancing Lights');
    assert(await e(`(() => {
      const badge = document.querySelector('advent-badge').shadowRoot;
      const button = badge.querySelector('.share');
      button.click();
      const ready = [...badge.querySelectorAll('.menu a')].filter(a => a.href).length === 4;
      button.click();
      return ready;
    })()`));
    const start = await stage();
    await shot('screenshots/opening.jpg');
    for (const [width,height] of [[1440,900],[1280,800],[768,1024],[390,844],[375,667],[844,390]]) {
      await view(width,height,width < 430 || width === 844);
      await wait(210);
      assert(await e('document.documentElement.scrollWidth <= innerWidth'));
      for (const id of ['#open-demo','#open-file','#open-mic']) {
        assert(await query(id, '(() => {const r=el.getBoundingClientRect();return r.left >= 0 && r.right <= innerWidth && r.top >= 24 && r.bottom <= innerHeight})()'));
      }
      if (width === 390) await shot('screenshots/mobile.jpg');
    }
    await view(1440,900);
    await wait(240);
    const origin = new URL(url).origin;
    await call('Browser.setPermission', { permission: {name:'microphone'}, setting:'denied', origin });
    await click('#open-mic');
    await eventually(() => query('#message', 'el.textContent.includes("denied")'));
    assert.equal(await hidden('#opening'), false);
    await call('Browser.grantPermissions', { permissions: ['audioCapture'], origin });
    await e(`(() => {
      const media = navigator.mediaDevices;
      const get = media.getUserMedia.bind(media);
      media.getUserMedia = async options => {
        window.testStream = await get(options);
        return testStream;
      };
    })()`);
    await click('#open-mic');
    await eventually(() => query('#track-name', 'el.textContent.includes("Microphone live")'));
    await wait(750);
    assert.equal(await e('testStream.getAudioTracks()[0].readyState'), 'live');
    assert(await query('#audio', 'el.paused && !el.src'));
    await click('#stop-mic');
    assert.equal(await e('testStream.getAudioTracks()[0].readyState'), 'ended');

    await click('#open-demo');
    assert.equal(await query('#track-name', 'el.textContent'), 'Lighting demo · silent');
    assert(await query('#audio', 'el.paused && !el.src'));
    await set('#seek', 28.1, 'input');
    await wait(1300);
    const bright = await stage();
    assert.notEqual(start, bright);
    if (snapshots) {
      await fs.mkdir('motion', {recursive:true});
      for (let i=0;i<15;i++) {
        await shot('motion/frame-' + String(i).padStart(2,'0') + '.jpg');
        await wait(100);
      }
    }
    await click('#play');
    assert.equal(await attr('#play', 'aria-label'), 'Play');
    await set('#seek', 30.1, 'input');
    await click('#play');
    for (const [id,label] of [[0,'midwinter'],[1,'gothic'],[2,'metal']]) {
      await set('#style', id);
      await set('#seek', 29.6, 'input');
      await wait(500);
      await click('#hide');
      if (snapshots) await shot('screenshots/' + label + '.jpg');
      await click('#wake');
      assert.equal(await query('#style', 'el.value'), String(id));
    }
    if (snapshots) {
      await set('#style',1);
      await set('#seek',30,'input');
      await view(1200,630);
      await wait(320);
      await click('#hide');
      await e("document.head.insertAdjacentHTML('beforeend', '<style>advent-badge,.wake,.vignette{display:none!important}.preview-title{position:absolute;bottom:15px;left:34px;color:#fff0d9;text-shadow:0 2px 10px #08080d;font:italic 51px Georgia}</style>');document.body.insertAdjacentHTML('beforeend', '<div class=preview-title>Winter Nocturne</div>')");
      await shot('public/preview.png', 'png');
      const p = await fs.readFile('public/preview.png');
      assert.deepEqual([p.readUInt32BE(16),p.readUInt32BE(20)],[1200,630]);
      await e("document.querySelector('.preview-title').remove();document.head.lastElementChild.remove()");
      await view(1440,900);
      await wait(240);
      await click('#wake');
    }
    await call('Browser.setDownloadBehavior', {behavior:'allow', downloadPath:downloads});
    await click('#save');
    await click('#postcard');
    await set('#greeting','May your winter be full of music','input');
    await click('#download');
    await png('winter-nocturne-postcard.png', [2400,1350], 'screenshots/postcard.png');
    await click('#postcard');
    await click('#download');
    await png('winter-nocturne.png', [2400,1350]);
    await e("document.querySelector('#save-dialog').close()");
    await set('#seek',35.9,'input');
    await eventually(() => attr('#play','aria-label').then(x=>x === 'Play again'));
    await wait(4800);
    if (snapshots) {
      await click('#hide');
      await shot('screenshots/candlelight.jpg');
      await click('#wake');
    }
    await click('#setup');
    await click('#low');
    await click('#motion');
    await click('#setup');
    await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await click('#source');
    await click('#open-demo');
    await set('#seek',28,'input');
    await wait(220);
    assert(await query('#low','el.checked'));
    assert(await query('#motion','el.checked'));
    await e("document.querySelector('#fullscreen').getBoundingClientRect()");
    const position = await query('#fullscreen','(()=>{const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
    await call('Input.dispatchMouseEvent',{type:'mousePressed',...position,button:'left',clickCount:1});
    await call('Input.dispatchMouseEvent',{type:'mouseReleased',...position,button:'left',clickCount:1});
    await eventually(() => e('document.fullscreenElement !== null'));
    await e('document.exitFullscreen().then(()=>true)');

    await mediaFile('low.wav');
    await eventually(() => query('#audio','!el.paused && el.currentTime > .1'));
    const lowURL = await query('#audio','el.src');
    assert.equal(await query('#track-name','el.textContent'),'low');
    await set('#seek',1.25,'input');
    assert(await query('#audio','el.currentTime >= 1.24'));
    await click('#play');
    assert(await query('#audio','el.paused'));
    await click('#play');
    await eventually(() => query('#audio','!el.paused'));
    await click('#mute');
    assert.equal(await attr('#mute','aria-pressed'),'true');
    await set('#volume',.42,'input');
    await mediaFile('high.wav');
    await eventually(() => query('#audio','!el.paused && el.currentTime > .1'));
    assert.notEqual(lowURL, await query('#audio','el.src'));
    assert.equal(await query('#track-name','el.textContent'),'high');
    await set('#seek',3.93,'input');
    await eventually(() => attr('#play','aria-label').then(x=>x === 'Play again'));
    assert.equal(await query('#replace','el.textContent'),'Choose another track');
    await click('#restart');
    await eventually(() => query('#audio','!el.paused && el.currentTime < .8'));

    assert.deepEqual(issues, []);
    console.log('Six viewport layouts, all audio modes and styles, permission denial, microphone cleanup, playback, fullscreen, end state, reduced motion, two PNG exports and Advent sharing passed.');
  } finally { ws.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
