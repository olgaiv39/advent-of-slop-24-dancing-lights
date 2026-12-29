import './style.css';
import { buildAnalyser, clamp, demoFeatures, demoSeconds, Meter, silent } from './audio';
import { Scene, styles } from './scene';
import type { Style } from './scene';

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const button = (id: string) => get<HTMLButtonElement>(id);
const input = (id: string) => get<HTMLInputElement>(id);
const selection = get<HTMLSelectElement>('style');
const audio = get<HTMLAudioElement>('audio');
const venue = get('venue');
const controls = get('controls');
const dialog = get<HTMLDialogElement>('save-dialog');
const mediaMotion = matchMedia('(prefers-reduced-motion: reduce)');
const scene = new Scene(get<HTMLCanvasElement>('hall'));

type Mode = 'home' | 'file' | 'mic' | 'demo';
let mode: Mode = 'home';
let running = false, ended = false, requesting = false;
let context: AudioContext | undefined;
let output: GainNode | undefined, media: MediaElementAudioSourceNode | undefined;
let fileAnalyser: AnalyserNode | undefined, fileMeter: Meter | undefined;
let microphone: {
  stream: MediaStream;
  node: MediaStreamAudioSourceNode;
  analyser: AnalyserNode;
  meter: Meter;
} | undefined;
let activeURL = '';
let generation = 0;
let name = '';
let pausedAt = 0;
let last = 0;
let uiTimer = 0;
let messageTimer = 0;
let frame = 0;
let timeUi = 0;
let muted = false;
let motionExplicit = false;

function tell(message: string, duration = 6400) {
  const box = get('message');
  clearTimeout(messageTimer);
  box.hidden = !message;
  box.textContent = message;
  if (message && duration) messageTimer = window.setTimeout(() => { box.hidden = true; }, duration);
}

function savePreferences() {
  try {
    localStorage.setItem('winter-nocturne-ui', JSON.stringify({
      style: selection.value, intensity: input('intensity').value, low: input('low').checked,
      motion: motionExplicit ? input('motion').checked : null, volume: input('volume').value,
    }));
  } catch { /* Preferences are optional. */ }
}

try {
  const stored = JSON.parse(localStorage.getItem('winter-nocturne-ui') || 'null');
  if (stored) {
    if (['0','1','2'].includes(stored.style)) selection.value = stored.style;
    if (Number.isFinite(Number(stored.intensity))) input('intensity').value = String(clamp(Number(stored.intensity), 18, 100));
    input('low').checked = stored.low === true;
    if (typeof stored.motion === 'boolean') { motionExplicit = true; input('motion').checked = stored.motion; }
    if (Number.isFinite(Number(stored.volume))) input('volume').value = String(clamp(Number(stored.volume)));
  }
} catch { /* Use the opening preferences if local storage is unavailable. */ }
if (!motionExplicit) input('motion').checked = mediaMotion.matches;
function applyPreferences() {
  const style = Number(selection.value) as Style;
  scene.styleTo(style);
  scene.intensity = Number(input('intensity').value) / 100 * (input('low').checked ? .43 : 1);
  scene.reduce = input('motion').checked || mediaMotion.matches;
  if (output) output.gain.value = muted ? 0 : Number(input('volume').value);
  scene.draw();
}

async function ensureAudio() {
  context ??= new AudioContext();
  if (context.state !== 'running') await context.resume();
  return context;
}

function releaseMic(stream: MediaStream, node?: MediaStreamAudioSourceNode, analyser?: AnalyserNode) {
  stream.getTracks().forEach(track => track.stop());
  node?.disconnect();
  analyser?.disconnect();
}

function stopMic() {
  const active = microphone;
  microphone = undefined;
  if (active) releaseMic(active.stream, active.node, active.analyser);
}

function releaseFile() {
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  if (activeURL) URL.revokeObjectURL(activeURL);
  activeURL = '';
}
function switchTo(next: Mode, ticket = ++generation) {
  requesting = false;
  button('open-mic').disabled = false;
  stopMic();
  releaseFile();
  pausedAt = 0;
  running = false;
  ended = false;
  mode = next;
  if (next !== 'home') scene.light();
  else scene.reset();
  tell('');
  refresh();
  return ticket;
}

function timeLabel(seconds: number) {
  const n = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
}

function timing() {
  const t = mode === 'file' ? audio.currentTime : pausedAt;
  const total = mode === 'file' ? audio.duration : demoSeconds;
  input('seek').disabled = !Number.isFinite(total);
  input('seek').max = String(Number.isFinite(total) ? Math.max(.05, total) : 1);
  if (document.activeElement !== input('seek') || !input('seek').matches(':active')) input('seek').value = String(t || 0);
  get('elapsed').textContent = timeLabel(t);
  get('remaining').textContent = '−' + timeLabel(total - t);
}

function refresh() {
  const active = mode !== 'home';
  document.body.classList.toggle('performing', active);
  get('opening').hidden = active;
  get('track-pane').hidden = !active;
  get('timeline').hidden = mode === 'mic';
  for (const id of ['play','restart']) button(id).hidden = mode === 'mic';
  for (const id of ['mute','volume','replace']) get(id).hidden = mode !== 'file';
  button('stop-mic').hidden = mode !== 'mic';
  button('restart').title = ended ? 'Play again' : 'Restart';
  button('restart').setAttribute('aria-label', button('restart').title);
  button('replace').textContent = ended ? 'Choose another track' : 'Replace track';
  const playName = ended ? 'Play again' : running ? 'Pause' : 'Play';
  button('play').setAttribute('aria-label', playName);
  button('play').title = playName;
  button('play').querySelector('use')!.setAttribute('href', running ? '#icon-pause' : '#icon-play');
  button('mute').setAttribute('aria-pressed', String(muted));
  button('mute').setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
  get('track-name').textContent = mode === 'file' ? name : mode === 'mic' ? (ended ? 'Microphone disconnected' : 'Microphone live · local listening') : 'Lighting demo · silent';
  timing();
  if (active) showUI();
  else {
    controls.hidden = true;
    button('wake').hidden = true;
    document.body.classList.remove('ui-visible');
  }
}

function hideUI() {
  if (mode === 'home') return;
  controls.hidden = true;
  get('preferences').hidden = true;
  button('setup').setAttribute('aria-expanded', 'false');
  button('wake').hidden = false;
  document.body.classList.remove('ui-visible');
}
function showUI() {
  if (mode === 'home') return;
  controls.hidden = false;
  button('wake').hidden = true;
  document.body.classList.add('ui-visible');
  clearTimeout(uiTimer);
  if (running) uiTimer = window.setTimeout(() => {
    if (!controls.contains(document.activeElement) && dialog.open === false && get('preferences').hidden) hideUI();
  }, 3400);
}

async function openFile(file: File) {
  if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|oga|aac|m4a|flac|opus|aif[fc]?|webm|mp4)$/i.test(file.name)) {
    tell('Choose a local audio file such as MP3, WAV, OGG, AAC or M4A.');
    return;
  }
  const ticket = switchTo('file');
  name = file.name.replace(/\.[^.]+$/, '');
  activeURL = URL.createObjectURL(file);
  audio.src = activeURL;
  muted = false;
  refresh();
  try {
    const ac = await ensureAudio();
    if (ticket !== generation) return;
    if (!media) {
      media = ac.createMediaElementSource(audio);
      fileAnalyser = buildAnalyser(ac);
      output = ac.createGain();
      media.connect(fileAnalyser).connect(output).connect(ac.destination);
    }
    fileMeter = new Meter(fileAnalyser!, ac.sampleRate, false);
    applyPreferences();
    await audio.play();
    if (ticket === generation) showUI();
  } catch {
    if (ticket === generation) {
      tell('This track could not start. Press Play again or choose another audio file.');
      refresh();
    }
  }
}

async function openMic() {
  if (requesting) return;
  if (!navigator.mediaDevices?.getUserMedia) {
    tell('Microphone access requires a secure page and a compatible browser.');
    return;
  }
  const ticket = ++generation;
  requesting = true;
  button('open-mic').disabled = true;
  tell('Waiting for microphone permission. Audio stays on this device.', 0);
  let stream: MediaStream | undefined;
  let node: MediaStreamAudioSourceNode | undefined;
  let analyser: AnalyserNode | undefined;
  try {
    const ac = await ensureAudio();
    if (ticket !== generation) return;
    const acquired = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false }, video: false });
    stream = acquired;
    if (ticket !== generation) return;
    node = ac.createMediaStreamSource(stream);
    analyser = buildAnalyser(ac);
    node.connect(analyser);
    const meter = new Meter(analyser, ac.sampleRate, true);
    for (const track of stream.getAudioTracks()) track.addEventListener('ended', () => {
      if (microphone?.stream === acquired) { stopMic(); running = false; ended = true; refresh(); tell('Microphone disconnected. Choose a source to continue.'); }
    });
    // Activate the prepared graph within the same permission request.
    switchTo('mic', ticket);
    microphone = { stream, node, analyser, meter };
    stream = undefined;
    running = true;
    refresh();
  } catch (error) {
    if (ticket === generation) {
      const setupFailed = stream !== undefined || mode === 'mic';
      if (mode === 'mic') switchTo('home', ticket);
      if (setupFailed) tell('The microphone could not start. Try again, play a file, or try the silent demo.');
      else tell((error as DOMException | null)?.name === 'NotAllowedError'
        ? 'Microphone permission was denied. You can play a file or try the silent demo.'
        : 'No microphone is available. You can play a file or try the silent demo.');
    }
  } finally {
    if (stream) releaseMic(stream, node, analyser);
    if (ticket === generation) { requesting = false; button('open-mic').disabled = false; }
  }
}

function startDemo() {
  switchTo('demo');
  running = true;
  refresh();
}

function finish() {
  running = false;
  ended = true;
  refresh();
}

async function togglePlay(restart = false) {
  if (mode === 'demo') {
    if (ended || restart) { pausedAt = 0; ended = false; running = true; }
    else running = !running;
    refresh();
  }
  if (mode === 'file') {
    if (audio.paused || ended || restart) {
      if (ended || restart) audio.currentTime = 0;
      ended = false;
      try { await ensureAudio(); await audio.play(); }
      catch { tell('Playback is unavailable. Choose another audio file.'); }
    } else audio.pause();
    refresh();
  }
}

audio.addEventListener('play', () => { if (mode === 'file') { running = true; refresh(); } });
audio.addEventListener('pause', () => { if (mode === 'file') { running = false; refresh(); } });
audio.addEventListener('ended', () => { if (mode === 'file') finish(); });
audio.addEventListener('loadedmetadata', timing);
audio.addEventListener('error', () => {
  if (mode === 'file' && activeURL) { running = false; refresh(); tell('This browser could not decode the audio. Try MP3 or WAV.'); }
});
const fileInput = input('audio-file');
for (const id of ['open-file', 'replace']) button(id).addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (file) void openFile(file);
  fileInput.value = '';
});
button('open-mic').addEventListener('click', () => void openMic());
button('open-demo').addEventListener('click', startDemo);
for (const id of ['stop-mic','source']) button(id).addEventListener('click', () => switchTo('home'));
button('play').addEventListener('click', () => void togglePlay());
button('restart').addEventListener('click', () => void togglePlay(true));
button('mute').addEventListener('click', () => { muted = !muted; applyPreferences(); refresh(); });
input('seek').addEventListener('input', () => {
  const t = Number(input('seek').value);
  if (mode === 'file' && Number.isFinite(audio.duration)) audio.currentTime = t;
  if (mode === 'demo') pausedAt = t;
  if (ended) { ended = false; refresh(); }
  timing();
});
for (const id of ['style','intensity','low','motion','volume']) get(id).addEventListener(id === 'style' ? 'change' : 'input', () => {
  if (id === 'motion') motionExplicit = true;
  applyPreferences(); savePreferences();
});
mediaMotion.addEventListener('change', () => {
  if (!motionExplicit) input('motion').checked = mediaMotion.matches;
  applyPreferences();
});
button('setup').addEventListener('click', () => {
  const panel = get('preferences');
  panel.hidden = !panel.hidden;
  button('setup').setAttribute('aria-expanded', String(!panel.hidden));
});
button('hide').addEventListener('click', hideUI);
button('wake').addEventListener('click', showUI);
button('fullscreen').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    else tell('Fullscreen is unavailable in this browser.');
  } catch { tell('Fullscreen is unavailable in this browser.'); }
});
document.addEventListener('fullscreenchange', () => {
  button('fullscreen').setAttribute('aria-label', document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen');
});

let dragCount = 0;
window.addEventListener('dragenter', event => {
  if (!event.dataTransfer?.types.includes('Files')) return;
  event.preventDefault();
  dragCount++;
  get('drop').hidden = false;
});
window.addEventListener('dragover', event => {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
});
window.addEventListener('dragleave', () => {
  dragCount = Math.max(0, dragCount - 1);
  if (!dragCount) get('drop').hidden = true;
});
window.addEventListener('drop', event => {
  event.preventDefault();
  dragCount = 0;
  get('drop').hidden = true;
  const file = event.dataTransfer?.files[0];
  if (file) void openFile(file);
});
let lastWake = 0;
window.addEventListener('pointermove', event => {
  if (event.pointerType === 'touch' || performance.now() - lastWake < 170) return;
  lastWake = performance.now();
  showUI();
});
venue.addEventListener('pointerdown', showUI);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !dialog.open && !get('preferences').hidden) {
    get('preferences').hidden = true;
    button('setup').setAttribute('aria-expanded', 'false');
  }
  if (event.key === 'Tab' && get('wake').hidden === false) showUI();
  if (event.code === 'Space' && mode !== 'home' && mode !== 'mic' && event.target === document.body && !dialog.open) {
    event.preventDefault(); void togglePlay();
  }
});

button('save').addEventListener('click', () => {
  get('save-status').textContent = '';
  dialog.showModal();
});
input('postcard').addEventListener('change', () => { get('greeting-label').hidden = !input('postcard').checked; });
button('download').addEventListener('click', async () => {
  const target = button('download');
  if (!scene.ready) { get('save-status').textContent = 'The hall is still loading.'; return; }
  target.disabled = true;
  const postcard = input('postcard').checked;
  try {
    const canvas = scene.capture(postcard, input('greeting').value.trim());
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('PNG encoding failed');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = postcard ? 'winter-nocturne-postcard.png' : 'winter-nocturne.png';
    document.body.append(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 12000);
    get('save-status').textContent = 'PNG ready.';
  } catch { get('save-status').textContent = 'The image could not be saved.'; }
  finally { target.disabled = false; }
});

let resizing = 0;
function resize() {
  clearTimeout(resizing);
  resizing = window.setTimeout(() => {
    void scene.resize(innerWidth, innerHeight).then(() => venue.classList.add('ready')).catch(() => {
      tell('The concert hall artwork could not be loaded.');
    });
  }, 70);
}
window.addEventListener('resize', resize);
function tick(timestamp: number) {
  frame = 0;
  if (document.hidden) return;
  const elapsed = last ? (timestamp - last) / 1000 : .016;
  const cadence = scene.reduce ? 1 / 28 : .028;
  if (elapsed < cadence && last) { frame = requestAnimationFrame(tick); return; }
  const dt = Math.min(.09, elapsed);
  last = timestamp;
  let features = silent;
  if (running) {
    if (mode === 'demo') {
      pausedAt += dt;
      if (pausedAt >= demoSeconds) { pausedAt = demoSeconds; finish(); }
      else features = demoFeatures(pausedAt);
    } else if (mode === 'file' && !audio.paused) features = fileMeter?.sample(dt) ?? silent;
    else if (mode === 'mic') features = microphone?.meter.sample(dt) ?? silent;
  }
  scene.update(features, dt);
  scene.draw();
  if (timestamp - timeUi > 185 && mode !== 'home') { timing(); timeUi = timestamp; }
  frame = requestAnimationFrame(tick);
}
document.addEventListener('visibilitychange', () => {
  cancelAnimationFrame(frame);
  last = 0;
  if (!document.hidden) frame = requestAnimationFrame(tick);
});
window.addEventListener('pagehide', () => { generation++; stopMic(); releaseFile(); });
window.addEventListener('pageshow', event => { if (event.persisted) switchTo('home'); });
selection.title = styles[Number(selection.value)] ?? styles[1];
applyPreferences();
resize();
frame = requestAnimationFrame(tick);
