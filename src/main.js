// Boot + the one animation loop that drives everything:
// loader -> hold gate -> GSAP intro -> scroll-driven acts.

import '@fontsource-variable/darker-grotesque';
import '@fontsource-variable/hedvig-letters-serif';
import '@fontsource/mrs-saint-delafield'; // signature-style script font
import './style.css';
import { gsap } from 'gsap';
import Lenis from 'lenis';
import { Audio } from './audio.js';
import { initTexts, splitText, getBuild, updateBuilds } from './text.js';
import { initCursor, updateCursor, cursorState, setLabel, setLink } from './cursor.js';
import { WORLDS, SOCIALS, GATE_LINES, LOAD_WORDS } from './content.js';

// ---------- helpers ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp3 = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
const V = (x, y, z) => ({ x, y, z });

// Let GSAP follow real time even when frames are slow (the original site does
// this too); otherwise the intro crawls on busy or throttled machines.
gsap.ticker.lagSmoothing(0);

const touch = matchMedia('(hover: none), (pointer: coarse)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {
  get(k, d) { try { const v = localStorage.getItem('wc.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('wc.' + k, JSON.stringify(v)); } catch {} },
};
const root = document.documentElement;
// phones/tablets: lighter CSS (no per-letter blur, simpler glows)
if (touch) document.body.classList.add('is-touch');
// always start the story from the top, even after a reload
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
scrollTo(0, 0);
const body = document.body;

// Camera keyframe per act (position p, looks at l). Values from the guide;
// goggles + lens look forward so the signature sits over the horizon.
const CAM = {
  hero:    { p: V(0, 1.1, 9),    l: V(0, -0.6, -8) },
  ready:   { p: V(0, 3.4, 1),    l: V(0, -2.2, -12) },
  hand:    { p: V(0, 1.6, -14),  l: V(0, -0.2, -32) },
  up:      { p: V(0, 1.2, -18),  l: V(0, 1.4, -38) },
  goggles: { p: V(0, 1.4, -21),  l: V(0, 0.6, -40) },
  lens:    { p: V(0, 1.2, -25),  l: V(0, 0.2, -45) },
  back:    { p: V(0, 11, 18),    l: V(0, -1.8, -26) },
  end:     { p: V(0, 2.6, 11),   l: V(0, 0.3, -12) },
};

// ---------- text, links, labels ----------
initTexts();
$('[data-year]').textContent = new Date().getFullYear();

const elsewhere = $('[data-elsewhere]');
SOCIALS.forEach((s) => {
  const a = document.createElement('a');
  a.href = s.url; a.textContent = s.label;
  if (!s.url.startsWith('mailto:')) { a.target = '_blank'; a.rel = 'noopener'; }
  elsewhere.appendChild(a);
});
// ---------- work panel (opens when a planet is clicked) ----------
const workEl = $('[data-work]');
const workItems = $$('.work__item', workEl);
let workOpen = -1, workReturn = null;
function openWork(i) {
  workOpen = i;
  workReturn = document.activeElement;
  workItems.forEach((el) => el.classList.toggle('is-on', el.id === WORLDS[i].work));
  workEl.hidden = false;
  requestAnimationFrame(() => workEl.classList.add('is-open'));
  lenis?.stop();
  if (world) world.focus = i;
  audio.bell(i, 0.07);
  $('[data-work-close]').focus({ preventScroll: true });
}
function closeWork() {
  if (workOpen < 0) return;
  workOpen = -1;
  workEl.classList.remove('is-open');
  setTimeout(() => { if (workOpen < 0) workEl.hidden = true; }, 600);
  lenis?.start();
  if (world) world.focus = -1;
  workReturn?.focus?.({ preventScroll: true });
}
$('[data-work-close]').addEventListener('click', closeWork);
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeWork(); });
workEl.addEventListener('click', (e) => { if (e.target === workEl) closeWork(); });
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-open-work]');
  if (!t) return;
  e.preventDefault();
  openWork(+t.dataset.openWork);
});

const worldsNav = $('[data-worlds]');
const worldLinks = WORLDS.map((w, i) => {
  const a = document.createElement('a');
  a.className = 'world' + (i > 2 ? ' is-low' : '');
  a.href = '#' + w.work; a.dataset.openWork = i;
  a.setAttribute('aria-label', `${w.label} — ${w.tag}`);
  a.innerHTML = `<span class="world__label" aria-hidden="true"><b>${w.label}</b><em>${w.tag}</em></span>`;
  const on = () => { if (world) world.hover = i; a.classList.add('is-hot'); audio.bell(i, 0.06); setLink(true); setLabel('view'); };
  const off = () => { if (world && world.hover === i) world.hover = -1; a.classList.remove('is-hot'); setLink(false); setLabel(''); };
  a.addEventListener('pointerenter', (e) => e.pointerType !== 'touch' && on());
  a.addEventListener('pointerleave', off);
  a.addEventListener('focus', on);
  a.addEventListener('blur', off);
  worldsNav.appendChild(a);
  return a;
});

// ---------- audio + sound toggle ----------
const audio = new Audio();
const soundBtn = $('[data-sound]');
const soundLabel = $('[data-sound-label]');
const eqBars = $$('.eq i');
let soundOn = store.get('sound', true);
function paintSound() {
  soundBtn.setAttribute('aria-pressed', String(soundOn));
  soundLabel.textContent = soundOn ? 'Sound on' : 'Sound off';
}
paintSound();
soundBtn.addEventListener('click', () => {
  soundOn = !soundOn;
  store.set('sound', soundOn);
  if (soundOn) { audio.enable(); audio.bell(2, 0.05); } else audio.disable();
  paintSound();
});

// ---------- the 3D world (falls back to text-only if WebGL fails) ----------
// three.js is the heaviest part of the page, so it is downloaded as its own
// file while the loader is already showing (see boot()).
let world = null;
async function loadWorld() {
  try {
    const { World } = await import('./scene.js');
    world = new World($('#world'), { mobile: touch });
    body.classList.toggle('is-direct', world.direct); // CSS vignette when there is no post-processing
    if (import.meta.env.DEV) window.__world = world; // handy for debugging in dev only
  } catch (err) {
    console.warn('[world] WebGL unavailable, showing the text version', err);
  }
}

// Write a CSS variable / style only when its value really changed:
// fewer style recalculations per frame.
const styleCache = new WeakMap();
function setVar(el, name, value) {
  let c = styleCache.get(el);
  if (!c) styleCache.set(el, (c = {}));
  if (c[name] === value) return;
  c[name] = value;
  if (name.startsWith('--')) el.style.setProperty(name, value);
  else el.style[name] = value;
}

// ---------- loader ----------
const loader = $('[data-loader]');
const loadWord = $('[data-load-word]');
const loadDots = $$('.loader__ring b');
function setLoad(p) {
  loader.style.setProperty('--p', p.toFixed(3));
  loadDots.forEach((d, i) => d.classList.toggle('is-on', p * 5 > i + 0.5));
  loadWord.textContent = LOAD_WORDS[Math.min(LOAD_WORDS.length - 1, Math.floor(p * LOAD_WORDS.length))];
}

async function boot() {
  const started = performance.now();
  const steps = [
    document.fonts.ready,
    loadWorld().then(() => new Promise((r) => requestAnimationFrame(() => { try { world?.renderer.compile(world.scene, world.camera); } catch {} r(); }))),
  ];
  let done = 0;
  steps.forEach((s) => s.then(() => setLoad(++done / (steps.length + 1))));
  await Promise.all(steps);
  // the dust needs the signature's shape, which needs the script font
  if (world) {
    try { await document.fonts.load("300px 'Mrs Saint Delafield'"); } catch {}
    world.setSignShape(sampleSign());
  }
  // keep the loader up long enough to read (the original takes ~2-3 s)
  const minTime = reduced ? 300 : 1400;
  await new Promise((r) => setTimeout(r, Math.max(0, minTime - (performance.now() - started))));
  setLoad(1);
  await new Promise((r) => setTimeout(r, 400));
  loader.classList.add('is-gone');
  body.classList.remove('is-loading');
  if (world) body.classList.add('is-gated');
  // dev shortcut: open http://localhost:5180/?enter to skip the hold gate
  if (!world || (import.meta.env.DEV && new URLSearchParams(location.search).has('enter'))) enter(true);
}

// ---------- hold gate ----------
const gate = $('[data-gate]');
const holdBtn = $('[data-hold]');
const gateLine = $('[data-gate-line]');
let holding = false, holdP = 0, entered = false, lineIdx = -1, gateBuild = null;

function showLine(i) {
  if (i === lineIdx) return;
  lineIdx = i;
  gateLine.textContent = GATE_LINES[i];
  gateBuild = splitText(gateLine);
  gateBuild.target = 1;
}
function startHold(e) {
  if (entered || body.classList.contains('is-loading')) return;
  if (e && e.target.closest && e.target.closest('.corner, a, input')) return;
  holding = true;
  cursorState.holding = true;
  gate.classList.add('is-holding');
  audio.init();
  if (soundOn) audio.enable();
  if (lineIdx < 0) showLine(0);
}
function endHold() {
  holding = false;
  cursorState.holding = false;
  gate.classList.remove('is-holding');
}
addEventListener('pointerdown', startHold);
addEventListener('pointerup', endHold);
addEventListener('pointercancel', endHold);
addEventListener('contextmenu', (e) => { if (!e.target.closest('a, input, textarea')) e.preventDefault(); });
// keyboard: hold Space or Enter on the gate button
holdBtn.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); startHold(); } });
holdBtn.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') endHold(); });

function updateGate(dt) {
  if (entered || !body.classList.contains('is-gated')) return;
  const holdTime = reduced ? 0.6 : 1.8;
  holdP = clamp(holdP + (holding ? dt / holdTime : -dt * 0.8));
  audio.setSwell(holdP);
  setVar(gate, '--hp', holdP.toFixed(3));
  setVar(holdBtn, '--gs', (1 + holdP * 0.25).toFixed(3));
  if (holdP > 0.42) showLine(1);
  if (holdP > 0.8) showLine(2);
  if (holdP >= 1) enter();
}

// ---------- intro (GSAP) ----------
const heroCaption = getBuild($('[data-at="hero"]'));
let lenis = null;
let introDone = false;

function enter(instant = false) {
  if (entered) return;
  entered = true;
  endHold();
  body.classList.remove('is-gated');
  body.classList.add('is-in');
  if (gateBuild) gateBuild.target = 0;
  if (!reduced && !touch) {
    lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.85, autoRaf: false });
  }
  if (!world) { introDone = true; heroCaption.target = 1; return; }
  audio.impact();
  const S = world.S;
  const n = instant || reduced ? 0.01 : 1;
  const tl = gsap.timeline({ onComplete: () => { introDone = true; } });
  tl.fromTo(S, { flash: 0.4 }, { flash: 0, duration: 1.8 * n, ease: 'power3.out' }, 0)
    .to(S, { planetsA: 1, duration: 0.5 * n, ease: 'power2.out' }, 0.7 * n)
    .to(S, { rise: 1, duration: 4.5 * n, ease: 'power2.inOut' }, 0.4 * n)
    .to(S, { dolly: 0, duration: 5.5 * n, ease: 'power1.inOut' }, 0.2 * n)
    .add(() => { heroCaption.target = 1; }, 1.8 * n)
    .add(() => [0, 1, 2, 3, 4].forEach((i) => setTimeout(() => audio.bell(i, 0.05), i * 180)), 2.9 * n);
}

// ---------- scroll measurement ----------
const acts = $$('[data-act]');
let tops = {}, vh = innerHeight, maxScroll = 1;
function measure() {
  vh = innerHeight;
  const y = scrollY;
  tops = Object.fromEntries(acts.map((a) => { const r = a.getBoundingClientRect(); return [a.dataset.act, { top: r.top + y, h: r.height }]; }));
  maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight);
}
measure();
// On phones the address bar slides in and out while scrolling, which fires
// 'resize' constantly. Re-measuring and re-sizing the canvas each time is what
// made scrolling stutter, so wait until resizing stops, and on touch devices
// ignore height-only changes smaller than the address bar.
let lastW = innerWidth, lastH = innerHeight, resizeTimer = 0;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const dw = innerWidth !== lastW, dh = Math.abs(innerHeight - lastH);
    if (touch && !dw && dh < 160) return;
    lastW = innerWidth; lastH = innerHeight;
    measure();
    world?.resize();
  }, 150);
});

let sy = scrollY; // our eased copy of scrollY
const actP = (name) => { const t = tops[name]; return clamp((sy - t.top + vh) / t.h); };

function cameraFor(y) {
  const names = acts.map((a) => a.dataset.act);
  // keyframe i is reached when the act's top hits the top of the screen
  let i = 0;
  while (i < names.length - 1 && y >= tops[names[i + 1]].top) i++;
  if (i === names.length - 1) return CAM[names[i]];
  const a = tops[names[i]].top, b = tops[names[i + 1]].top;
  const t = smooth(0, 1, (y - a) / (b - a));
  const A = CAM[names[i]], B = CAM[names[i + 1]];
  return { p: lerp3(A.p, B.p, t), l: lerp3(A.l, B.l, t) };
}

// whispers: only the most visible one shows
const whispers = $$('.act .whisper').map((el) => ({ b: getBuild(el), sec: el.closest('.act') }));
const aboutEl = $('[data-about]');
const aboutBuilds = $$('[data-about] [data-build-text]').map(getBuild);
const inquireEl = $('[data-inquire]');
const inquireBuild = getBuild($('.inquire__ask'));
const builtEl = $('[data-built]');
const sign = $('.sign');
// the moving shine on the signature repaints it every frame: keep it still on phones
if (touch) sign.querySelector('svg').pauseAnimations?.();
const signLetters = $$('.sign__name tspan');

function updateScroll(dt) {
  if (lenis || reduced) sy = scrollY;
  else {
    const d = scrollY - sy, cap = vh * 3.2 * dt;
    sy = Math.abs(d) < 0.5 ? scrollY : sy + clamp(d * Math.min(1, dt * 15), -cap, cap);
  }
  const progress = entered ? clamp(sy / maxScroll) : 0;

  // whisper visibility (formula from the original)
  const vis = whispers.map(({ sec }) => {
    const t = tops[sec.dataset.act];
    const top = t.top - sy, bottom = t.top + t.h - sy;
    let v = clamp((vh * 0.95 - top) / (vh * 0.55)) * (1 - clamp((vh * 0.55 - bottom) / (vh * 0.35)));
    if (sec.dataset.act === 'goggles') v *= 1 - smooth(0, 0.1, actP('lens'));
    return v;
  });
  const best = vis.indexOf(Math.max(...vis));
  const heroGone = progress > 0.04;
  whispers.forEach(({ b }, i) => { b.target = introDone && heroGone && i === best && vis[i] > 0.2 ? 1 : 0; });
  if (introDone) heroCaption.target = progress < 0.035 ? 1 : 0;

  // about block (lens act)
  const ab = smooth(0.14, 0.24, actP('lens')) * (1 - smooth(0.88, 0.98, actP('lens')));
  setVar(aboutEl, '--ab', ab.toFixed(3));
  aboutEl.classList.toggle('is-live', ab > 0.5);
  aboutBuilds.forEach((b) => { b.target = ab > 0.2 ? 1 : 0; });

  // inquire (back act)
  const iq = smooth(0.32, 0.42, actP('back')) * (1 - smooth(0.03, 0.16, actP('end')));
  setVar(inquireEl, '--iq', iq.toFixed(3));
  inquireEl.classList.toggle('is-live', iq > 0.5);
  inquireBuild.target = iq > 0.2 ? 1 : 0;

  // marks + end
  updateSign();
  const en = smooth(0.35, 0.7, actP('end'));
  setVar(root, '--nf', smooth(0.2, 0.6, actP('end')).toFixed(3));
  setVar(root, '--en', en.toFixed(3));

  const built = `${Math.round(68 + progress * 32)}% built`;
  if (builtEl.textContent !== built) builtEl.textContent = built;


  if (!world) return;
  const S = world.S;
  if (entered) {
    const cam = cameraFor(sy);
    world.setCamera(cam.p, cam.l);
  }
  S.away = smooth(0.05, 0.6, actP('ready')) * (1 - smooth(0.0, 0.5, actP('end')));
  // after the hero the planets break formation into a slowly turning ring
  S.scatter = actP('hand') * (1 - smooth(0.0, 0.5, actP('end')));
  S.gather = actP('up') * (1 - smooth(0.0, 0.5, actP('end')));

  // floating labels over the planets
  // planet labels: on the hero, and again at the end (all labels above there)
  const atEnd = actP('end') > 0.6;
  const showWorlds = introDone && workOpen < 0 && S.planetsA * (1 - S.dis) > 0.6 && S.away < 0.1 && (progress < 0.1 || atEnd);
  worldsNav.classList.toggle('is-off', !showWorlds);
  worldsNav.classList.toggle('is-end', atEnd);
  if (showWorlds) {
    worldLinks.forEach((a, i) => {
      const s = world.planetScreen(i);
      const d = (s.r * 2).toFixed(1) + 'px';
      setVar(a, 'width', d);
      setVar(a, 'height', d);
      setVar(a, 'transform', `translate(${(s.x - s.r).toFixed(1)}px, ${(s.y - s.r).toFixed(1)}px)`);
    });
  }
}

// ---------- planets -> dust -> signature ----------
// goggles act: the planets come apart into gold dust, the dust drifts, then
// lands left to right to write "C.K jnr"; once it has landed the solid SVG
// signature fills in and most dust fades. lens act: the signature slides aside
// for the about text; back act: it settles above "Work with me".
// end act: the same thing runs backwards — the signature breaks into dust,
// the dust flies home and the planets re-form.
function updateSign() {
  const g = actP('goggles'), l = actP('lens'), b = actP('back'), e = actP('end');

  // where the signature sits (always computed: the dust needs it even while the SVG is hidden)
  const aside = smooth(0.08, 0.3, l) * (1 - smooth(0.0, 0.35, b));
  const portrait = innerWidth < innerHeight;
  const W = innerWidth, H = innerHeight;
  const x = portrait ? W * 0.5 : W * (0.5 + 0.22 * aside);
  const y = H * (0.42 - (portrait ? 0.2 * aside : 0) - 0.06 * smooth(0.2, 0.5, b));
  const sc = 1 - 0.32 * aside - 0.3 * smooth(0.2, 0.5, b);
  world?.setSign(x, y, Math.min(W * 0.78, 820) * sc);

  // the dust stages
  const form = smooth(0.1, 0.38, g) * (1 - smooth(0.04, 0.32, e));
  if (world) {
    const S = world.S;
    S.dis = smooth(0.0, 0.22, g) * (1 - smooth(0.3, 0.7, e));
    S.form = form;
    S.settle = smooth(0.36, 0.48, g) * (1 - smooth(0.0, 0.06, e));
  }

  // the solid signature: outline traced as the dust lands, then the gold fill
  const opacity = smooth(0.12, 0.2, g) * (1 - smooth(0.0, 0.08, e));
  setVar(sign, '--so', opacity.toFixed(3));
  if (opacity < 0.001) return;
  signLetters.forEach((t, i) => {
    const d = clamp(form * signLetters.length - i * 0.75);
    setVar(t, 'strokeDashoffset', (1400 * (1 - d)).toFixed(0));
  });
  setVar(sign, '--sw', smooth(0.32, 0.44, g).toFixed(3));
  setVar(sign, '--sf', smooth(0.36, 0.5, g).toFixed(3));
  setVar(sign, '--sx', x.toFixed(0) + 'px');
  setVar(sign, '--sy', y.toFixed(0) + 'px');
  setVar(sign, '--ss', sc.toFixed(3));
}

/** Points of the signature ("C.K jnr" + swash), drawn the same way as the SVG. */
function sampleSign() {
  const c = document.createElement('canvas');
  c.width = 1000; c.height = 420;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff';
  x.font = "300px 'Mrs Saint Delafield'";
  x.textAlign = 'center';
  x.fillText('C.K jnr', 500, 250);
  x.strokeStyle = '#fff'; x.lineWidth = 6; x.lineCap = 'round';
  x.stroke(new Path2D('M150,318 C330,352 560,350 760,300 C820,285 860,262 880,236'));
  const data = x.getImageData(0, 0, 1000, 420).data;
  const pts = [];
  for (let py = 0; py < 420; py += 2) {
    for (let px = 0; px < 1000; px += 2) {
      if (data[(py * 1000 + px) * 4 + 3] > 120) pts.push([px / 1000 - 0.5, py / 420 - 0.5]);
    }
  }
  return pts;
}

// ---------- pointer on the world ----------
let pickHover = -1;
addEventListener('pointermove', (e) => {
  if (!world || e.pointerType === 'touch') return;
  world.setPointer(e.clientX, e.clientY);
  // hovering a ball anywhere in the story: glow + "view" cursor
  if (!entered || workOpen >= 0 || e.target.closest('a, button, [data-work]')) return;
  const p = world.pickPlanet(e.clientX, e.clientY);
  if (p !== pickHover) {
    pickHover = p;
    world.hover = p;
    setLink(p >= 0);
    setLabel(p >= 0 ? 'view ' + WORLDS[p].label.toLowerCase() : '');
    if (p >= 0) audio.bell(p, 0.04);
  }
});
addEventListener('pointerleave', () => world?.releasePointer());
addEventListener('click', (e) => {
  if (!world || !entered || e.target.closest('a, button, input, form, [data-work]')) return;
  // a click or tap on a ball opens that project, wherever the balls are
  const p = world.pickPlanet(e.clientX, e.clientY);
  if (p >= 0 && world.S.planetsA * (1 - world.S.dis) > 0.5) { openWork(p); return; }
  if (world.tapGround(e.clientX, e.clientY, 0.85)) audio.bell(4, 0.03);
});

// ---------- automatic quality ----------
// After the intro, measure ~2 s of frames while the page is visible. If the
// average frame is slower than ~40 fps, switch the world to its light mode.
let speedFrames = 0, speedTime = 0, speedChecked = false;
function watchSpeed(dt) {
  if (speedChecked || !world || !introDone || document.hidden || dt > 0.2) return;
  speedFrames++;
  speedTime += dt;
  if (speedTime < 2) return;
  speedChecked = true;
  if (speedTime / speedFrames > 0.025) {
    world.setLowQuality();
    body.classList.add('is-direct');
  }
}

// ---------- the loop ----------
initCursor();
let last = performance.now();
function frame(now) {
  lenis?.raf(now);
  const dt = clamp((now - last) / 1000, 0, 0.25);
  last = now;
  if (!entered && lenis === null) window.scrollTo(0, 0);
  updateGate(dt);
  updateScroll(Math.min(0.1, dt));
  updateBuilds(dt);
  audio.update(dt);
  updateCursor(dt);
  if (!entered && !body.classList.contains('is-loading')) setLabel(holding ? '' : (touch ? '' : 'hold'));
  else if (entered && cursorState.label === 'hold') setLabel('');
  // equaliser bars (only animate while sound is playing)
  const playing = soundOn && audio.enabled;
  eqBars.forEach((b, i) => {
    const h = 3 + (playing ? (audio.level * 14 + audio.pulse * 3) * (0.5 + 0.5 * Math.sin(now / 160 + i * 1.7)) : 0);
    setVar(b, 'height', Math.min(14, h).toFixed(0) + 'px');
  });
  if (world) world.pulse = audio.pulse; // the floor ripples breathe with the beat
  world?.render(Math.min(0.1, dt)); // real time, so motion keeps pace even when frames drop
  watchSpeed(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
boot();
