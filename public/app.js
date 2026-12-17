import { FilesetResolver, HandLandmarker } from './vendor/vision_bundle.mjs';
import { DrumKit, AUDIO_VERSION } from './audio.js';
import { Piano } from './piano-audio.js';
import { DrumsView } from './drums-view.js';
import { PianoView } from './piano-view.js';

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
// Pad layout in normalized screen coords; r is a fraction of min(width, height).
const PADS = [
  { id: 'crash', label: 'CRASH · Q', key: 'q', x: 0.21, y: 0.25, r: 0.12 },
  { id: 'ride', label: 'RIDE · O', key: 'o', x: 0.79, y: 0.25, r: 0.12 },
  { id: 'hihat', label: 'HI-HAT · W', key: 'w', x: 0.10, y: 0.56, r: 0.10 },
  { id: 'tom1', label: 'TOM 1 · R', key: 'r', x: 0.40, y: 0.42, r: 0.095 },
  { id: 'tom2', label: 'TOM 2 · U', key: 'u', x: 0.60, y: 0.42, r: 0.095 },
  { id: 'floor', label: 'FLOOR · I', key: 'i', x: 0.86, y: 0.62, r: 0.12 },
  { id: 'snare', label: 'SNARE · E', key: 'e', x: 0.32, y: 0.74, r: 0.105 },
  { id: 'kick', label: 'KICK · SPACE', key: ' ', x: 0.62, y: 0.76, r: 0.11 },
];

const PIANO_LOW = 48, PIANO_HIGH = 72; // C3..C5
// Computer-keyboard piano: bottom row = C3 octave, home row = C4 octave
const PIANO_KEYMAP = {
  z: 48, s: 49, x: 50, d: 51, c: 52, v: 53, g: 54, b: 55, h: 56, n: 57, j: 58, m: 59,
  q: 60, 2: 61, w: 62, 3: 63, e: 64, r: 65, 5: 66, t: 67, 6: 68, y: 69, 7: 70, u: 71, i: 72,
};
const KEY_HINTS = Object.fromEntries(Object.entries(PIANO_KEYMAP).map(([k, m]) => [m, k.toUpperCase()]));

const FINGERTIP = 8, FINGER_BASE = 5;
// Piano plays with the index finger (the one next to the thumb) of each hand only;
// other fingers are ignored so folded/curled fingers never trigger notes.
const PIANO_FINGERS = [[8, 5]]; // [tip, knuckle]
const HAND_LINKS = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],
  [9,13],[13,14],[14,15],[15,16],[13,17],[0,17],[17,18],[18,19],[19,20]];
const MIN_GAP_MS = 70;

// ---------------------------------------------------------------------------
// DOM / state
// ---------------------------------------------------------------------------
const $ = id => document.getElementById(id);
const video = $('video');
const bg = $('bg'), bgx = bg.getContext('2d');
const fx = $('fx'), fxx = fx.getContext('2d');
const svg = $('inst');
const statusEl = $('status');

let mode = 'drums';
let ctx, kit, piano, landmarker, lastVideoTime = -1, lastResult = null;
let W = 0, H = 0, DPR = 1;
const sticks = new Map();      // drums: per-hand stick state
const hands = new Map();       // piano: per-hand finger state
const noteRefs = new Map();    // piano: midi -> number of sources holding it

const drumsView = new DrumsView(svg, PADS, (pad, vel) => playDrum(pad, vel));
const pianoView = new PianoView(svg, PIANO_LOW, PIANO_HIGH, {
  onDown: (m, v) => noteDown(m, v), onUp: m => noteUp(m), keyHints: KEY_HINTS,
});

function setStatus(text, cls = '') { statusEl.textContent = text; statusEl.className = 'chip ' + cls; }
const sens = () => parseFloat($('sens').value);

function ensureAudio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    kit = new DrumKit(ctx);
    piano = new Piano(ctx);
    applyVolume();
  }
  if (ctx.state === 'suspended') ctx.resume();
}
function applyVolume() {
  const v = parseFloat($('vol').value);
  kit?.setVolume(v); piano?.setVolume(v);
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  for (const [c, x] of [[bg, bgx], [fx, fxx]]) {
    c.width = W * DPR; c.height = H * DPR;
    x.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  buildView();
}
function buildView() {
  releaseAllNotes();
  (mode === 'drums' ? drumsView : pianoView).build(W, H);
}
window.addEventListener('resize', resize);

function setMode(next) {
  if (next === mode) return;
  mode = next;
  document.body.dataset.mode = mode;
  document.querySelectorAll('[data-mode-btn]').forEach(b => b.classList.toggle('on', b.dataset.modeBtn === mode));
  sticks.clear();
  buildView();
}

// Video is drawn mirrored with "cover" fit; landmarks use the same mapping.
function coverRect() {
  const vw = video.videoWidth || 640, vh = video.videoHeight || 480;
  const s = Math.max(W / vw, H / vh);
  const dw = vw * s, dh = vh * s;
  return { ox: (W - dw) / 2, oy: (H - dh) / 2, dw, dh };
}
const toScreen = (lm, r) => ({ x: r.ox + (1 - lm.x) * r.dw, y: r.oy + lm.y * r.dh });
const padPx = p => ({ x: p.x * W, y: p.y * H, r: p.r * Math.min(W, H) });

// ---------------------------------------------------------------------------
// Drums
// ---------------------------------------------------------------------------
function playDrum(pad, vel) {
  ensureAudio();
  kit.play(pad.id, vel);
  drumsView.hit(pad.id, vel);
}

// A hit fires when a fingertip is inside a pad AND moving downward faster than
// the threshold. The pad re-arms as soon as that stroke slows down.
function updateStick(key, tip, base, now) {
  let s = sticks.get(key);
  if (!s) { s = { x: tip.x, y: tip.y, vy: 0, t: now, armed: {}, lastHit: {}, trail: [] }; sticks.set(key, s); }
  const dt = Math.max(1, now - s.t) / 1000;
  s.vy = s.vy * 0.2 + ((tip.y - s.y) / dt / H) * 0.8;   // screen-heights / second
  s.x = tip.x; s.y = tip.y; s.t = now; s.base = base; s.seen = now;
  s.trail.push({ x: tip.x, y: tip.y }); if (s.trail.length > 8) s.trail.shift();

  const threshold = 2.6 - sens();
  for (const pad of PADS) {
    const p = padPx(pad);
    const inside = Math.hypot(tip.x - p.x, tip.y - p.y) < p.r;
    if (!inside || s.vy < threshold * 0.4) { s.armed[pad.id] = true; continue; }
    if (s.armed[pad.id] !== false && s.vy > threshold && now - (s.lastHit[pad.id] || 0) > MIN_GAP_MS) {
      playDrum(pad, 0.4 + Math.min(0.6, (s.vy - threshold) / 2.5));
      s.armed[pad.id] = false;
      s.lastHit[pad.id] = now;
    }
  }
}

function drawSticks(now) {
  for (const [key, s] of sticks) {
    if (now - s.seen > 200) { sticks.delete(key); continue; }
    fxx.lineCap = 'round';
    for (let i = 1; i < s.trail.length; i++) {
      fxx.strokeStyle = `rgba(255,77,46,${i / s.trail.length * 0.7})`;
      fxx.lineWidth = 2 + i * 1.2;
      fxx.beginPath(); fxx.moveTo(s.trail[i - 1].x, s.trail[i - 1].y); fxx.lineTo(s.trail[i].x, s.trail[i].y); fxx.stroke();
    }
    // wooden drumstick from knuckle through fingertip, extended past the tip
    if (s.base) {
      const dx = s.x - s.base.x, dy = s.y - s.base.y, len = Math.hypot(dx, dy) || 1;
      const ex = s.x + dx / len * 14, ey = s.y + dy / len * 14;
      const grad = fxx.createLinearGradient(s.base.x, s.base.y, ex, ey);
      grad.addColorStop(0, '#8a5a2b'); grad.addColorStop(.7, '#d9a66b'); grad.addColorStop(1, '#f3d9b0');
      fxx.strokeStyle = '#0008'; fxx.lineWidth = 9;
      fxx.beginPath(); fxx.moveTo(s.base.x + 3, s.base.y + 4); fxx.lineTo(ex + 3, ey + 4); fxx.stroke();
      fxx.strokeStyle = grad; fxx.lineWidth = 7;
      fxx.beginPath(); fxx.moveTo(s.base.x, s.base.y); fxx.lineTo(ex, ey); fxx.stroke();
      fxx.fillStyle = '#f6e2c0';
      fxx.beginPath(); fxx.ellipse(ex, ey, 6, 5, 0, 0, Math.PI * 2); fxx.fill();
    }
  }
}

// ---------------------------------------------------------------------------
// Piano
// ---------------------------------------------------------------------------
function noteDown(m, vel) {
  ensureAudio();
  const n = noteRefs.get(m) || 0;
  noteRefs.set(m, n + 1);
  if (n === 0) { piano.noteOn(m, vel); pianoView.setDown(m, true); }
}
function noteUp(m) {
  const n = noteRefs.get(m) || 0;
  if (n <= 1) { noteRefs.delete(m); piano?.noteOff(m); pianoView.setDown(m, false); }
  else noteRefs.set(m, n - 1);
}
function releaseAllNotes() {
  for (const h of hands.values()) for (const f of h.fingers) if (f.note != null) { f.note = null; f.down = false; }
  for (const m of noteRefs.keys()) { piano?.noteOff(m); pianoView.setDown(m, false); }
  noteRefs.clear();
}

// A piano strike is a quick FOLD MOVEMENT of the index finger, not a folded pose.
// "fold" = how far the fingertip sits below its own knuckle, in hand-size units,
// which cancels whole-hand movement. A note fires only when the fold increases
// fast (speed) AND by a real amount within a short window, so slow drifting,
// a finger that is already folded, and tracking jitter never play.
// The note holds while the finger stays folded and releases when it unfolds.
const FOLD_WINDOW_MS = 220;
function updatePianoHand(key, pts, now, hovered) {
  let h = hands.get(key);
  if (!h) { h = { fingers: PIANO_FINGERS.map(() => ({ hist: [], speed: 0, down: false, note: null })) }; hands.set(key, h); }
  h.seen = now;
  const size = Math.hypot(pts[0].x - pts[9].x, pts[0].y - pts[9].y) || 1;
  const s = sens();                                  // 0.6 .. 2.3
  const minSpeed = 3.0 - 0.8 * (s - 0.6);            // fold-units/sec: 3.0 .. 1.64
  const minStroke = 0.26 - 0.06 * (s - 0.6);         // fold amount:    0.26 .. 0.16

  PIANO_FINGERS.forEach(([tip, knuckle], i) => {
    const f = h.fingers[i];
    const fold = (pts[tip].y - pts[knuckle].y) / size;
    const hover = pianoView.keyAt(pts[tip].x, pts[tip].y);
    const prev = f.hist[f.hist.length - 1];
    if (prev) f.speed = f.speed * 0.3 + ((fold - prev.fold) / (Math.max(1, now - prev.t) / 1000)) * 0.7;
    f.hist.push({ t: now, fold, hover });
    while (now - f.hist[0].t > FOLD_WINDOW_MS) f.hist.shift();
    f.tip = pts[tip];

    if (!f.down) {
      if (hover != null) hovered.add(hover);
      // the stroke starts at the least-folded point in the recent window;
      // aim at the key that was under the fingertip there
      let start = f.hist[0];
      for (const p of f.hist) if (p.fold < start.fold) start = p;
      const target = start.hover ?? hover;
      if (f.speed > minSpeed && fold - start.fold > minStroke && target != null) {
        f.down = true; f.note = target; f.startFold = start.fold; f.peak = fold;
        noteDown(target, Math.max(0.45, Math.min(1, 0.45 + (f.speed - minSpeed) / 6)));
      }
    } else {
      f.peak = Math.max(f.peak, fold);
      const unfolded = fold < f.peak - (f.peak - f.startFold) * 0.5;
      if (unfolded || f.speed < -minSpeed) {
        f.down = false;
        if (f.note != null) noteUp(f.note);
        f.note = null;
      }
    }
  });
}

function releaseLostHands(now) {
  for (const [key, h] of hands) {
    if (now - h.seen < 250) continue;
    for (const f of h.fingers) if (f.note != null) { noteUp(f.note); f.note = null; f.down = false; }
    hands.delete(key);
  }
}

function drawFingertips() {
  for (const h of hands.values()) for (const f of h.fingers) {
    if (!f.tip) continue;
    fxx.beginPath();
    fxx.arc(f.tip.x, f.tip.y, f.down ? 11 : 7, 0, Math.PI * 2);
    fxx.fillStyle = f.down ? '#ff4d2e' : '#ffffffcc';
    fxx.shadowColor = '#ff4d2e'; fxx.shadowBlur = f.down ? 18 : 0;
    fxx.fill(); fxx.shadowBlur = 0;
  }
}

// ---------------------------------------------------------------------------
// Frame loop
// ---------------------------------------------------------------------------
let frames = 0, fpsT = performance.now();
function loop() {
  const now = performance.now();
  let fresh = false;
  if (landmarker && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    lastResult = landmarker.detectForVideo(video, now);
    fresh = true; frames++;
  }
  if (window.__feed !== undefined) { lastResult = window.__feed; window.__feed = undefined; fresh = true; } // test hook
  const rect = coverRect();

  // background: mirrored camera
  bgx.fillStyle = '#0b0b0f'; bgx.fillRect(0, 0, W, H);
  if ($('showCam').checked && video.readyState >= 2) {
    bgx.save(); bgx.globalAlpha = 0.4;
    bgx.translate(W, 0); bgx.scale(-1, 1);
    bgx.drawImage(video, rect.ox, rect.oy, rect.dw, rect.dh);
    bgx.restore();
  }

  // foreground: hands
  fxx.clearRect(0, 0, W, H);
  const hovered = new Set();
  if (lastResult?.landmarks) {
    lastResult.landmarks.forEach((lms, i) => {
      const pts = lms.map(l => toScreen(l, rect));
      fxx.strokeStyle = '#ffffff40'; fxx.lineWidth = 2;
      for (const [a, b] of HAND_LINKS) { fxx.beginPath(); fxx.moveTo(pts[a].x, pts[a].y); fxx.lineTo(pts[b].x, pts[b].y); fxx.stroke(); }
      if (!fresh) return;
      const key = lastResult.handedness?.[i]?.[0]?.categoryName ?? String(i);
      if (mode === 'drums') updateStick(key, pts[FINGERTIP], pts[FINGER_BASE], now);
      else updatePianoHand(key, pts, now, hovered);
    });
  }
  if (mode === 'drums') drawSticks(now);
  else {
    if (fresh) { releaseLostHands(now); pianoView.setHover(hovered); }
    drawFingertips();
  }

  if (now - fpsT > 1000) {
    const n = lastResult?.landmarks?.length ?? 0;
    if (landmarker) setStatus(`${frames} fps · ${n} hand${n === 1 ? '' : 's'}`, n ? 'ok' : 'warn');
    frames = 0; fpsT = now;
  }
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Startup + controls
// ---------------------------------------------------------------------------
async function createLandmarker() {
  const fileset = await FilesetResolver.forVisionTasks(new URL('./vendor/wasm', location.href).href);
  const opts = delegate => ({
    baseOptions: { modelAssetPath: new URL('./models/hand_landmarker.task', location.href).href, delegate },
    runningMode: 'VIDEO', numHands: 2,
    minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
  try { return await HandLandmarker.createFromOptions(fileset, opts('GPU')); }
  catch (e) { console.warn('GPU delegate failed, using CPU', e); return HandLandmarker.createFromOptions(fileset, opts('CPU')); }
}

$('start').addEventListener('click', async () => {
  const btn = $('start'), err = $('err');
  btn.disabled = true; err.textContent = '';
  try {
    ensureAudio();
    btn.textContent = 'Opening camera…';
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 60 }, facingMode: 'user' }, audio: false,
    });
    video.srcObject = stream;
    await video.play();
    btn.textContent = 'Loading hand model…';
    setStatus('loading model…', 'warn');
    landmarker = landmarker || await createLandmarker();
    $('intro').classList.add('hidden');
  } catch (e) {
    console.error(e);
    err.textContent = e.name === 'NotAllowedError'
      ? 'Camera permission denied. Allow it in your browser and try again.'
      : `Could not start: ${e.message || e}`;
    btn.textContent = 'Start playing';
  } finally { btn.disabled = false; }
});
$('skip').addEventListener('click', () => { ensureAudio(); $('intro').classList.add('hidden'); setStatus('no camera · click or type to play'); });

$('vol').addEventListener('input', applyVolume);
$('pedal').addEventListener('change', e => { ensureAudio(); piano.setSustain(e.target.checked); });
document.querySelectorAll('[data-mode-btn]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.modeBtn)));

const heldKeys = new Set();
window.addEventListener('keydown', e => {
  if (e.repeat || e.target.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === '1' && mode !== 'drums' && !e.shiftKey) { /* '1' is free in piano map */ setMode('drums'); return; }
  if (k === 'tab') { e.preventDefault(); setMode(mode === 'drums' ? 'piano' : 'drums'); return; }
  if (mode === 'drums') {
    if (k === '2') { setMode('piano'); return; }
    const pad = PADS.find(p => p.key === k);
    if (pad) { e.preventDefault(); playDrum(pad, 0.85); }
  } else {
    if (k === 'shift') { $('pedal').checked = true; ensureAudio(); piano.setSustain(true); return; }
    const m = PIANO_KEYMAP[k];
    if (m != null && !heldKeys.has(k)) { e.preventDefault(); heldKeys.add(k); noteDown(m, 0.8); }
  }
});
window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  if (mode === 'piano' && k === 'shift') { $('pedal').checked = false; piano?.setSustain(false); return; }
  if (heldKeys.delete(k) && PIANO_KEYMAP[k] != null) noteUp(PIANO_KEYMAP[k]);
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW registration failed', e));
}

// Test hook: lets automated checks feed synthetic landmarks and read state.
window.__airband = { get notes() { return [...noteRefs.keys()].sort(); }, setMode };
$('ver').textContent = AUDIO_VERSION;
document.body.dataset.mode = mode;
resize();
requestAnimationFrame(loop);
