// Realistic SVG piano keyboard with a lacquered cabinet. Keys physically
// depress (CSS transitions on .down) and expose keyAt(x, y) for gesture input.
import { el, gradient } from './svg.js';

const BLACK = new Set([1, 3, 6, 8, 10]);
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const isBlack = m => BLACK.has(m % 12);
export const noteName = m => NAMES[m % 12] + (Math.floor(m / 12) - 1);

function defs() {
  return el('defs', {},
    gradient('p-ivory', [['0', '#e9e3d4'], ['.06', '#fffdf7'], ['.85', '#f7f2e6'], ['1', '#ddd5c3']], { x1: 0, y1: 0, x2: 0, y2: 1 }),
    gradient('p-ivory-down', [['0', '#d8d1c0'], ['.1', '#eee8da'], ['1', '#d6cdb9']], { x1: 0, y1: 0, x2: 0, y2: 1 }),
    gradient('p-ebony', [['0', '#050506'], ['.5', '#1a1a1e'], ['1', '#0b0b0d']], { x1: 0, y1: 0, x2: 1, y2: 0 }),
    gradient('p-ebony-top', [['0', '#3a3a42'], ['.75', '#1c1c21'], ['1', '#0e0e11']], { x1: 0, y1: 0, x2: 0, y2: 1 }),
    gradient('p-lacquer', [['0', '#2b2b31'], ['.12', '#0c0c0f'], ['.6', '#060607'], ['1', '#141418']], { x1: 0, y1: 0, x2: 0, y2: 1 }),
    gradient('p-reflect', [['0', '#fff', 0], ['.5', '#fff', .14], ['1', '#fff', 0]]),
    gradient('p-gold', [['0', '#8a6418'], ['.45', '#f6dc8f'], ['.55', '#e8c063'], ['1', '#8a6418']], { x1: 0, y1: 0, x2: 0, y2: 1 }),
    gradient('p-felt', [['0', '#5a0a10'], ['.5', '#9b1620'], ['1', '#4a070c']], { x1: 0, y1: 0, x2: 0, y2: 1 }),
    gradient('p-keyshadow', [['0', '#000', .45], ['1', '#000', 0]], { x1: 0, y1: 0, x2: 0, y2: 1 }),
    el('filter', { id: 'p-blur', x: '-20%', y: '-20%', width: '140%', height: '140%' }, el('feGaussianBlur', { stdDeviation: 3 })),
  );
}

export class PianoView {
  constructor(svg, low, high, { onDown, onUp, keyHints = {} } = {}) {
    Object.assign(this, { svg, low, high, onDown, onUp, keyHints });
    this.keys = new Map();   // midi -> {g, x, y, w, h, black}
    this.hovered = new Set();
  }

  build(W, H) {
    const { svg, low, high } = this;
    svg.replaceChildren(defs());
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    this.keys.clear();

    const whites = [];
    for (let m = low; m <= high; m++) if (!isBlack(m)) whites.push(m);
    const kbW = Math.min(W * 0.92, 1500);
    const ww = kbW / whites.length;
    const wh = Math.min(H * 0.36, ww * 5.4);
    const x0 = (W - kbW) / 2;
    const y0 = H - wh - Math.max(16, H * 0.035);
    const bw = ww * 0.6, bh = wh * 0.63;
    Object.assign(this, { x0, y0, kbW, ww, wh, bw, bh });

    // cabinet
    const pad = Math.max(18, ww * 0.35), top = Math.max(56, wh * 0.26);
    svg.append(
      el('rect', { x: x0 - pad, y: y0 - top + 8, width: kbW + pad * 2, height: wh + top + 30, rx: 16, fill: '#000', opacity: .55, filter: 'url(#p-blur)' }),
      el('rect', { x: x0 - pad, y: y0 - top, width: kbW + pad * 2, height: wh + top + 22, rx: 14, fill: 'url(#p-lacquer)' }),
      el('rect', { x: x0 - pad + 6, y: y0 - top + 4, width: kbW + pad * 2 - 12, height: 3, rx: 1.5, fill: '#fff', opacity: .18 }),
      el('rect', { x: x0, y: y0 - top + 12, width: kbW, height: top - 30, fill: 'url(#p-reflect)', opacity: .7 }),
      el('text', { x: W / 2, y: y0 - top / 2 + 4, 'text-anchor': 'middle', 'dominant-baseline': 'middle', fill: 'url(#p-gold)',
        'font-family': 'Georgia, "Times New Roman", serif', 'font-style': 'italic', 'font-size': Math.min(30, top * 0.42), 'letter-spacing': 3 }, 'Air Grand'),
      // cheek blocks
      el('rect', { x: x0 - pad, y: y0 - 10, width: pad, height: wh + 32, rx: 8, fill: 'url(#p-lacquer)' }),
      el('rect', { x: x0 + kbW, y: y0 - 10, width: pad, height: wh + 32, rx: 8, fill: 'url(#p-lacquer)' }),
      // key bed + felt strip
      el('rect', { x: x0, y: y0 - 2, width: kbW, height: wh + 4, fill: '#0a0a0b' }),
      el('rect', { x: x0, y: y0 - 9, width: kbW, height: 8, fill: 'url(#p-felt)' }),
    );

    const whiteLayer = el('g'), blackLayer = el('g');
    whites.forEach((m, i) => {
      const x = x0 + i * ww;
      const hint = this.keyHints[m];
      const g = el('g', { class: 'key white', 'data-m': m },
        el('g', { class: 'face' },
          el('rect', { x: x + 1, y: y0, width: ww - 2, height: wh, rx: Math.min(6, ww * .08), fill: 'url(#p-ivory)', class: 'top' }),
          el('rect', { x: x + 1, y: y0 + wh - 7, width: ww - 2, height: 7, rx: 3, fill: '#c9c0ac', class: 'lip' }),
          el('rect', { x: x + 1, y: y0, width: ww - 2, height: wh, rx: Math.min(6, ww * .08), class: 'hov' }),
          m % 12 === 0 ? el('text', { x: x + ww / 2, y: y0 + wh - 18, class: 'key-label' }, noteName(m)) : null,
          hint ? el('text', { x: x + ww / 2, y: y0 + wh - (m % 12 === 0 ? 36 : 18), class: 'key-hint' }, hint) : null,
        ),
      );
      whiteLayer.append(g);
      this.keys.set(m, { g, x, y: y0, w: ww, h: wh, black: false });
    });

    for (let m = low; m <= high; m++) {
      if (!isBlack(m)) continue;
      const left = this.keys.get(m - 1);
      if (!left) continue;
      // real pianos offset black keys slightly within each group
      const shift = { 1: -0.1, 3: 0.1, 6: -0.12, 8: 0, 10: 0.12 }[m % 12] * bw;
      const x = left.x + ww - bw / 2 + shift;
      const hint = this.keyHints[m];
      const g = el('g', { class: 'key black', 'data-m': m },
        el('rect', { x: x + 3, y: y0, width: bw, height: bh + 6, rx: 3, fill: '#000', opacity: .5, filter: 'url(#p-blur)', class: 'shadow' }),
        el('g', { class: 'face' },
          el('rect', { x, y: y0, width: bw, height: bh, rx: 3, fill: 'url(#p-ebony)' }),
          el('rect', { x: x + bw * .1, y: y0, width: bw * .8, height: bh * .9, rx: 2, fill: 'url(#p-ebony-top)', class: 'bevel' }),
          el('rect', { x: x + bw * .14, y: y0 + bh * .82, width: bw * .72, height: 2, rx: 1, fill: '#fff', opacity: .12 }),
          el('rect', { x, y: y0, width: bw, height: bh, rx: 3, class: 'hov' }),
          hint ? el('text', { x: x + bw / 2, y: y0 + bh - 14, class: 'key-hint dark' }, hint) : null,
        ),
      );
      blackLayer.append(g);
      this.keys.set(m, { g, x, y: y0, w: bw, h: bh, black: true });
    }
    // shadow cast by felt onto keys
    svg.append(whiteLayer, el('rect', { x: x0, y: y0, width: kbW, height: 10, fill: 'url(#p-keyshadow)', 'pointer-events': 'none' }), blackLayer);

    // pointer input
    const pointerKeys = new Map();
    svg.onpointerdown = e => {
      const k = e.target.closest?.('.key');
      if (!k) return;
      e.preventDefault();
      const m = +k.dataset.m;
      pointerKeys.set(e.pointerId, m);
      this.onDown?.(m, 0.8);
    };
    const up = e => {
      const m = pointerKeys.get(e.pointerId);
      if (m == null) return;
      pointerKeys.delete(e.pointerId);
      this.onUp?.(m);
    };
    svg.onpointerup = up;
    svg.onpointercancel = up;
    svg.onpointerleave = up;
  }

  // Which key is under a screen point? Fingertips a little above the
  // keyboard still count, so you don't have to reach into the key bed.
  keyAt(x, y) {
    const { y0, wh, bh } = this;
    if (y < y0 - wh * 0.35 || y > y0 + wh + 10) return null;
    if (y < y0 + bh) {
      for (const [m, k] of this.keys) if (k.black && x >= k.x - 2 && x <= k.x + k.w + 2) return m;
    }
    for (const [m, k] of this.keys) if (!k.black && x >= k.x && x < k.x + k.w) return m;
    return null;
  }

  setDown(m, down) { this.keys.get(m)?.g.classList.toggle('down', down); }

  setHover(set) {
    for (const m of this.hovered) if (!set.has(m)) this.keys.get(m)?.g.classList.remove('hover');
    for (const m of set) if (!this.hovered.has(m)) this.keys.get(m)?.g.classList.add('hover');
    this.hovered = set;
  }
}
