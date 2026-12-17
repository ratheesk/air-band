// Realistic SVG drum kit, laid out from the same PADS table used for hit
// detection. Each instrument is drawn at a local scale where the head radius
// is 100 units, then placed/scaled to its pad position on screen.
import { el, gradient, anim } from './svg.js';

const HEAD_RY = 58;            // perspective: heads seen from slightly above
const CYM_RY = 26;

const SHELLS = {
  red: [['0', '#2a0608'], ['.22', '#7a1519'], ['.34', '#d2454a'], ['.42', '#8e1b1f'], ['.75', '#4a0c0f'], ['1', '#1c0405']],
  chrome: [['0', '#3c4046'], ['.2', '#9ba1a8'], ['.33', '#ffffff'], ['.45', '#b8bec5'], ['.7', '#6b7078'], ['1', '#2a2d31']],
};

function defs() {
  return el('defs', {},
    gradient('g-shell-red', SHELLS.red),
    gradient('g-shell-chrome', SHELLS.chrome),
    gradient('g-chrome', [['0', '#5b5f65'], ['.3', '#f4f6f8'], ['.5', '#9aa0a6'], ['.7', '#e6e9ec'], ['1', '#50545a']]),
    gradient('g-rod', [['0', '#4a4e54'], ['.35', '#f2f4f6'], ['.6', '#9aa0a6'], ['1', '#3a3d42']]),
    gradient('g-cyl', [['0', '#000', .55], ['.18', '#000', 0], ['.3', '#fff', .28], ['.42', '#fff', 0], ['.75', '#000', 0], ['1', '#000', .6]]),
    gradient('g-head', [['0', '#fdfbf6'], ['.65', '#eee9de'], ['1', '#c9c1ae']], { cx: '.42', cy: '.38', r: '.7' }, true),
    gradient('g-flash', [['0', '#fff', .95], ['.6', '#fff7e0', .35], ['1', '#fff', 0]], {}, true),
    gradient('g-bronze', [['0', '#5a3c0e'], ['.18', '#b07b22'], ['.36', '#f6d27a'], ['.5', '#d9a441'], ['.68', '#8a5c16'], ['.85', '#e0b259'], ['1', '#4d330b']], { x1: '0', y1: '0', x2: '1', y2: '.4' }),
    gradient('g-bell', [['0', '#fff1c2'], ['.5', '#d9a441'], ['1', '#6b4a12']], { cx: '.4', cy: '.35' }, true),
    gradient('g-shine', [['0', '#fff', 0], ['.5', '#fff', .85], ['1', '#fff', 0]]),
    gradient('g-kick-head', [['0', '#2a2a30'], ['.7', '#111114'], ['1', '#050506']], { cx: '.4', cy: '.35' }, true),
    gradient('g-kick-hoop', [['0', '#1a0304'], ['.5', '#8e1b1f'], ['1', '#1a0304']], { x1: '0', y1: '0', x2: '0', y2: '1' }),
    el('filter', { id: 'f-soft', x: '-50%', y: '-50%', width: '200%', height: '200%' }, el('feGaussianBlur', { stdDeviation: 8 })),
  );
}

// Front-of-shell lug positions (angles where the shell faces the viewer)
const LUG_ANGLES = [160, 128, 90, 52, 20].map(a => a * Math.PI / 180);

function drum(id, depth, shell) {
  const body = `M-100 0 L-100 ${depth} A100 ${HEAD_RY} 0 0 0 100 ${depth} L100 0 Z`;
  const lugs = LUG_ANGLES.map(a => {
    const x = 100 * Math.cos(a), y = HEAD_RY * Math.sin(a);
    return el('g', {},
      el('rect', { x: x - 2, y: y + 2, width: 4, height: depth * 0.42, fill: 'url(#g-rod)' }),
      el('rect', { x: x - 6, y: y + depth * 0.35, width: 12, height: depth * 0.32, rx: 5, fill: 'url(#g-rod)', stroke: '#0006', 'stroke-width': 1 }),
    );
  });
  return el('g', { class: 'shake' },
    el('ellipse', { cx: 0, cy: depth + 26, rx: 112, ry: 40, fill: '#000', opacity: .45, filter: 'url(#f-soft)' }),
    el('path', { d: body, fill: `url(#g-shell-${shell})` }),
    el('path', { d: body, fill: 'url(#g-cyl)' }),
    el('path', { d: `M-100 ${depth} A100 ${HEAD_RY} 0 0 0 100 ${depth}`, fill: 'none', stroke: 'url(#g-chrome)', 'stroke-width': 7 }),
    lugs,
    el('ellipse', { rx: 102, ry: HEAD_RY + 2, fill: 'none', stroke: 'url(#g-chrome)', 'stroke-width': 9 }),
    el('g', { class: 'head' },
      el('ellipse', { rx: 96, ry: HEAD_RY - 3, fill: 'url(#g-head)' }),
      el('ellipse', { rx: 84, ry: HEAD_RY - 10, fill: 'none', stroke: '#0000000e', 'stroke-width': 3 }),
      id === 'snare' ? el('ellipse', { rx: 20, ry: 11, fill: '#00000012' }) : null,
      el('ellipse', { cx: -32, cy: -20, rx: 30, ry: 10, fill: '#fff', opacity: .55, filter: 'url(#f-soft)' }),
      el('ellipse', { class: 'flash', rx: 96, ry: HEAD_RY - 3, fill: 'url(#g-flash)', opacity: 0 }),
    ),
    el('ellipse', { class: 'ripple', rx: 22, ry: 12.5, fill: 'none', stroke: '#fff', 'stroke-width': 4, opacity: 0, 'vector-effect': 'non-scaling-stroke' }),
  );
}

function cymbalDisc(cls = '') {
  const grooves = [];
  for (let i = 2; i <= 9; i++) grooves.push(el('ellipse', { rx: 10.5 * i, ry: CYM_RY * i / 9.5, fill: 'none', stroke: '#5a3a0c', 'stroke-opacity': .25, 'stroke-width': .9 }));
  return el('g', { class: cls },
    el('ellipse', { cy: 4, rx: 100, ry: CYM_RY, fill: '#4d330b' }),
    el('ellipse', { rx: 100, ry: CYM_RY, fill: 'url(#g-bronze)' }),
    grooves,
    el('ellipse', { class: 'shine', cx: -25, cy: -6, rx: 45, ry: 5, fill: 'url(#g-shine)', opacity: .35, transform: 'rotate(-8)' }),
    el('ellipse', { cy: -3, rx: 22, ry: 8, fill: 'url(#g-bell)' }),
    el('rect', { x: -4, y: -16, width: 8, height: 12, rx: 2, fill: '#26262a' }),
  );
}

function stand(len) {
  return el('rect', { x: -3.5, y: 0, width: 7, height: len, fill: 'url(#g-rod)' });
}

function cymbal(id, standLen) {
  if (id === 'hihat') {
    return el('g', {},
      stand(standLen),
      el('g', { class: 'wobble' },
        el('g', { transform: 'translate(0 10)' }, cymbalDisc()),
        el('g', { class: 'top' }, el('g', { transform: 'translate(0 -10)' }, cymbalDisc())),
      ),
    );
  }
  return el('g', {}, stand(standLen), el('g', { class: 'wobble' }, cymbalDisc()));
}

function kick() {
  const claws = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 10;
    claws.push(el('rect', { x: -4, y: -104, width: 8, height: 14, rx: 2, fill: 'url(#g-rod)', transform: `rotate(${a * 180 / Math.PI})` }));
  }
  return el('g', { class: 'shake' },
    el('ellipse', { cy: 104, rx: 120, ry: 16, fill: '#000', opacity: .5, filter: 'url(#f-soft)' }),
    el('line', { x1: -70, y1: 60, x2: -120, y2: 110, stroke: 'url(#g-rod)', 'stroke-width': 6, 'stroke-linecap': 'round' }),
    el('line', { x1: 70, y1: 60, x2: 120, y2: 110, stroke: 'url(#g-rod)', 'stroke-width': 6, 'stroke-linecap': 'round' }),
    el('circle', { r: 100, fill: 'url(#g-kick-hoop)' }),
    el('circle', { r: 100, fill: 'none', stroke: '#000', 'stroke-opacity': .5, 'stroke-width': 2 }),
    claws,
    el('g', { class: 'head' },
      el('circle', { r: 89, fill: 'url(#g-kick-head)' }),
      el('text', { y: -8, 'text-anchor': 'middle', 'font-family': 'Bahnschrift, Arial Narrow, sans-serif', 'font-weight': 700, 'font-size': 34, 'letter-spacing': 6, fill: '#f3efe6' }, 'AIR'),
      el('text', { y: 26, 'text-anchor': 'middle', 'font-family': 'Bahnschrift, Arial Narrow, sans-serif', 'font-weight': 700, 'font-size': 34, 'letter-spacing': 4, fill: '#ff4d2e' }, 'BAND'),
      el('circle', { cx: 48, cy: 48, r: 14, fill: '#000', stroke: 'url(#g-rod)', 'stroke-width': 3 }),
      el('ellipse', { cx: -38, cy: -48, rx: 34, ry: 12, fill: '#fff', opacity: .12, transform: 'rotate(-30 -38 -48)' }),
      el('circle', { class: 'flash', r: 89, fill: 'url(#g-flash)', opacity: 0 }),
    ),
  );
}

export class DrumsView {
  constructor(svg, pads, onHit) {
    this.svg = svg;
    this.pads = pads;
    this.onHit = onHit;
    this.nodes = {};
  }

  build(W, H) {
    const { svg } = this;
    svg.replaceChildren(defs());
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const m = Math.min(W, H);
    const order = ['crash', 'ride', 'kick', 'tom1', 'tom2', 'hihat', 'floor', 'snare'];
    for (const id of order) {
      const pad = this.pads.find(p => p.id === id);
      if (!pad) continue;
      const x = pad.x * W, y = pad.y * H, s = (pad.r * m) / 100;
      const standLen = (H - y) / s + 20;
      let inner, labelY;
      if (id === 'kick') { inner = kick(); labelY = 128; }
      else if (['crash', 'ride', 'hihat'].includes(id)) { inner = cymbal(id, standLen); labelY = 52; }
      else {
        const depth = id === 'floor' ? 95 : id === 'snare' ? 42 : 62;
        inner = drum(id, depth, id === 'snare' ? 'chrome' : 'red');
        labelY = depth + HEAD_RY + 32;
      }
      const g = el('g', { class: `pad pad-${id}`, transform: `translate(${x} ${y}) scale(${s})`, 'data-id': id },
        inner,
        el('text', { y: labelY, class: 'pad-label', 'text-anchor': 'middle', 'font-size': 15 / s, 'stroke-width': 5 / s }, pad.label),
      );
      g.addEventListener('pointerdown', e => { e.preventDefault(); this.onHit?.(pad, 0.85); });
      svg.append(g);
      this.nodes[id] = g;
    }
  }

  hit(id, vel = 0.8) {
    const g = this.nodes[id];
    if (!g) return;
    const q = sel => g.querySelector(sel);
    const v = Math.max(0.3, Math.min(1, vel));
    if (id === 'crash' || id === 'ride' || id === 'hihat') {
      const amt = id === 'crash' ? 9 : id === 'ride' ? 5 : 4;
      const dur = id === 'crash' ? 1100 : id === 'ride' ? 800 : 320;
      anim(q('.wobble'), [
        { transform: 'rotate(0deg) scaleY(1)' },
        { transform: `rotate(${-amt * v}deg) scaleY(.8)`, offset: .08 },
        { transform: `rotate(${amt * .6 * v}deg) scaleY(1.12)`, offset: .25 },
        { transform: `rotate(${-amt * .3 * v}deg) scaleY(.95)`, offset: .5 },
        { transform: `rotate(${amt * .12 * v}deg) scaleY(1.02)`, offset: .75 },
        { transform: 'rotate(0deg) scaleY(1)' },
      ], { duration: dur, easing: 'ease-out' });
      g.querySelectorAll('.shine').forEach(s => anim(s, [{ opacity: .35 }, { opacity: 1 }, { opacity: .35 }], { duration: dur * .6 }));
      if (id === 'hihat') anim(q('.top'), [{ transform: 'translateY(0)' }, { transform: 'translateY(16px)', offset: .3 }, { transform: 'translateY(0)' }], { duration: 160, easing: 'ease-out' });
      return;
    }
    anim(q('.head'), [
      { transform: 'scale(1)' }, { transform: `scale(${1 - .07 * v})`, offset: .25 },
      { transform: `scale(${1 + .015 * v})`, offset: .6 }, { transform: 'scale(1)' },
    ], { duration: 220, easing: 'ease-out' });
    anim(q('.flash'), [{ opacity: .9 * v }, { opacity: 0 }], { duration: 320, easing: 'ease-out' });
    anim(q('.shake'), [
      { transform: 'translate(0,0)' }, { transform: `translate(0,${4 * v}px)`, offset: .2 }, { transform: `translate(0,${-1.5 * v}px)`, offset: .5 }, { transform: 'translate(0,0)' },
    ], { duration: 200 });
    const ripple = q('.ripple');
    if (ripple) anim(ripple, [{ transform: 'scale(1)', opacity: .9 }, { transform: 'scale(4.4)', opacity: 0 }], { duration: 380, easing: 'cubic-bezier(.2,.7,.3,1)' });
  }
}
