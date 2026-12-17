const NS = 'http://www.w3.org/2000/svg';

// el('rect', {x: 0, ...}, child, [children]) -> SVGElement
export function el(tag, attrs = {}, ...children) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
  for (const c of children.flat(Infinity)) if (c != null && c !== false) e.append(c);
  return e;
}

// stops: [[offset, color, opacity?], ...]
export function gradient(id, stops, attrs = {}, radial = false) {
  return el(radial ? 'radialGradient' : 'linearGradient', { id, ...attrs },
    stops.map(([o, c, a]) => el('stop', { offset: o, 'stop-color': c, 'stop-opacity': a ?? 1 })));
}

// Web Animations helper that ignores errors on detached nodes.
export function anim(node, keyframes, opts) {
  try { return node?.animate(keyframes, { fill: 'none', ...opts }); } catch { return null; }
}
