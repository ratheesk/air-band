# Air Band: gesture-controlled drums & piano

Play a realistic drum kit or a grand-piano keyboard **in the air**, using only your webcam and your hands.
Hand tracking, sound synthesis and graphics all run in the browser, so it works **fully offline** and your video never leaves the device.

- 🥁 **Drums**: 8 pieces (crash, ride, hi-hat, two toms, floor tom, snare, kick). Your index fingers are the sticks.
- 🎹 **Piano**: two octaves (C3–C5). Strike a key by folding your index finger quickly, like a real key press. Sustain pedal included.
- 🎨 Hand-built SVG instruments with hit animations: drum heads flex and ripple, cymbals wobble, the hi-hat closes, piano keys sink.
- 🔊 Every sound is synthesized with the Web Audio API, so there are no sample files.
- 📴 Works offline as a PWA. The model and runtime are bundled, and a service worker caches everything.
- 🖱️ You can also play without a camera, using the mouse, touch or keyboard.

## Quick start

Requires [Node.js](https://nodejs.org) 16 or newer. There are no npm dependencies to install for running the app.

```bash
git clone https://github.com/ratheesk/air-band.git
cd air-band
npm start
```

1. Open **http://localhost:5173** in Chrome, Edge or Firefox.
2. Click **Start playing** and allow camera access, or click **Play without camera**.
3. Switch instruments with the **Drums / Piano** buttons or the <kbd>Tab</kbd> key.

> Browsers only allow camera access on `localhost` or over HTTPS. To use it from another device, serve the `public/` folder over HTTPS.

## How to play

### Drums
| Action | Gesture | Keyboard |
|---|---|---|
| Hit a drum or cymbal | Strike **downward** into it with an index finger. Faster strikes play louder. | |
| Crash / Hi-hat / Snare | | `Q` / `W` / `E` |
| Tom 1 / Tom 2 / Floor tom | | `R` / `U` / `I` |
| Ride / Kick | | `O` / `Space` |

Holding a finger still inside a drum doesn't repeat the hit. Pull back, then strike again.

### Piano
- Point your **index finger** (the one next to the thumb) at a key, then **fold it down quickly**, as if striking the key.
- Notes trigger on the folding **movement**. A slow fold, a finger that is already folded, or moving your whole hand does not play.
- The note holds while the finger stays folded and releases when you straighten it.
- Only the index finger of each hand plays, so you can play two notes at once.
- **Pedal** checkbox or `Shift` sustains notes after release.
- Keyboard: `Z X C V B N M` = C3–B3 (black keys `S D G H J`), `Q W E R T Y U I` = C4–C5 (black keys `2 3 5 6 7`).

### Controls
| Control | Effect |
|---|---|
| **Sensitivity** | Lowers how fast a drum strike or finger fold needs to be |
| **Volume** | Master volume |
| **Pedal** | Piano sustain (piano mode only) |
| **Camera** | Show or hide the camera image behind the instruments |

**Tips:** use good front lighting, keep both hands fully in frame, and use landscape orientation on tablets.

## How it works

```
webcam ─▶ MediaPipe HandLandmarker (WASM/GPU, 21 points per hand, 2 hands)
              │
              ▼
        app.js gesture logic ─┬─ drums: fingertip downward velocity inside a pad ─▶ DrumKit (audio.js)
                              └─ piano: index-finger fold speed + distance     ─▶ Piano   (piano-audio.js)
              │
              ▼
        SVG views (drums-view.js / piano-view.js) animate the hit
```

**Layers:** the mirrored camera image on a canvas, then the SVG instrument, then a canvas overlay that draws the hands and drumsticks.

**Drum hits:** each fingertip's vertical velocity is smoothed. A hit fires when the tip moves down fast inside a pad's circle. The pad re-arms once the stroke slows or reverses. Velocity sets loudness. Hits on the same pad are at least 70 ms apart.

**Piano key strikes:**
- The fold is measured as *(fingertip.y − knuckle.y) / hand size*, so it doesn't depend on how close you are to the camera or where your hand is.
- A note starts only if, within 220 ms, the fold increases fast enough **and** far enough.
- The note is the key that was under the fingertip when the movement *started*.
- A note releases when the finger straightens about halfway back.

**Drum sound:** each voice (kick, snare, toms, hi-hat, cymbals) is built from oscillators and filtered noise. They go through a shared EQ, a soft-clip saturator for loudness, and a generated room reverb.

**Piano sound:** additive synthesis with slightly inharmonic partials, detuned unison, a hammer-noise transient, and a lowpass that closes over time. A compressor and limiter keep chords clean.

**Offline:**
- The MediaPipe runtime (`public/vendor/`) and the hand model (`public/models/`) are stored in the repo.
- The service worker serves app code network-first, so updates show up right away, with a cached fallback.
- The large model and WASM files are served cache-first.

## Project structure

| Path | Purpose |
|---|---|
| `server.js` | Zero-dependency static file server on `127.0.0.1:5173` |
| `public/index.html` | Page shell, HUD, start screen |
| `public/app.js` | Camera, hand tracking, drum and piano gesture detection, input, mode switching |
| `public/drums-view.js` | Realistic SVG drum kit and hit animations |
| `public/piano-view.js` | Realistic SVG piano and key-press animations |
| `public/audio.js` | Synthesized drum voices and master chain |
| `public/piano-audio.js` | Synthesized piano |
| `public/svg.js` | Small SVG and animation helpers |
| `public/style.css` | Styles |
| `public/sw.js` | Service worker (offline cache) |
| `public/manifest.webmanifest`, `public/icon.svg` | PWA metadata |
| `public/vendor/` | MediaPipe Tasks Vision bundle and WASM (Apache 2.0) |
| `public/models/hand_landmarker.task` | MediaPipe hand landmark model (Apache 2.0) |

### Updating MediaPipe
`@mediapipe/tasks-vision` is listed in `package.json` only so its files can be refreshed:

```bash
npm install
cp node_modules/@mediapipe/tasks-vision/vision_bundle.mjs public/vendor/
cp node_modules/@mediapipe/tasks-vision/wasm/* public/vendor/wasm/
```

After changing any app file, bump `CACHE` in `public/sw.js` so installed copies pick up the update.

## Troubleshooting

| Problem | Fix |
|---|---|
| No sound | Click the page once (browsers require a click before audio can play), check the Volume slider and the system volume. |
| Old version still showing | Hard-reload with <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>R</kbd>. The version is shown next to the logo. |
| Camera blocked | Open the page via `http://localhost:5173`, not by IP address, and allow the camera in the browser's site settings. |
| Hits missed or too many hits | Adjust **Sensitivity**, and improve lighting. |

## License

MIT. See [LICENSE](LICENSE). The bundled MediaPipe files are © Google, under the Apache License 2.0.
