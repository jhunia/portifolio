// Five trailing dots in the logo shape. Over a link they turn gold and
// orbit; while the gate is held they collapse into one point.

const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

const SHAPE = [[-6.5, -3.6], [0, -3.6], [6.5, -3.6], [-3.25, 3.6], [3.25, 3.6]];
const LAG = [0.42, 0.33, 0.26, 0.37, 0.29];

const el = document.querySelector('.cursor');
const labelEl = el.querySelector('.cursor__label');
const pos = { x: innerWidth / 2, y: innerHeight / 2, tx: innerWidth / 2, ty: innerHeight / 2 };
const dots = [...el.querySelectorAll('.cursor__dots i')].map((d, i) => ({ el: d, x: pos.x, y: pos.y, lag: LAG[i] }));

let spin = 0, link = 0, hold = 0;
export const cursorState = { holding: false, label: '' };

export function initCursor() {
  if (!fine) return;
  document.body.classList.add('has-cursor');
  addEventListener('pointermove', (e) => { pos.tx = e.clientX; pos.ty = e.clientY; });
  document.addEventListener('pointerover', (e) => {
    const t = e.target.closest?.('a, button, [data-note]');
    if (!t) return;
    el.classList.add('is-link');
    if (t.dataset.note) setLabel(t.dataset.note + ' ↗');
  });
  document.addEventListener('pointerout', (e) => {
    const t = e.target.closest?.('a, button, [data-note]');
    if (t && !t.contains(e.relatedTarget)) { el.classList.remove('is-link'); setLabel(''); }
  });
}

export function setLabel(text) {
  if (cursorState.label !== text) { cursorState.label = text; labelEl.textContent = text; }
}
export function setLink(on) { el.classList.toggle('is-link', on); }

export function updateCursor(dt) {
  if (!fine) return;
  const isLink = el.classList.contains('is-link');
  link += (+isLink - link) * Math.min(1, dt * 9);
  hold += (+cursorState.holding - hold) * Math.min(1, dt * 7);
  spin += dt * (0.9 + link * 0.6);
  dots.forEach((d, i) => {
    const a = spin + (i / 5) * Math.PI * 2;
    const r = 22 * link;
    const ox = (SHAPE[i][0] * (1 - link) + Math.cos(a) * r) * (1 - hold);
    const oy = (SHAPE[i][1] * (1 - link) + Math.sin(a) * r) * (1 - hold);
    const k = 1 - Math.pow(1 - d.lag, dt * 60);
    d.x += (pos.tx + ox - d.x) * k;
    d.y += (pos.ty + oy - d.y) * k;
    d.el.style.transform = `translate3d(${d.x}px, ${d.y}px, 0)`;
  });
  pos.x += (pos.tx - pos.x) * Math.min(1, dt * 18);
  pos.y += (pos.ty - pos.y) * Math.min(1, dt * 18);
  labelEl.style.transform = `translate3d(${pos.x + 18}px, ${pos.y + 10}px, 0)`;
}
