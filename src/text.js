// Splits text into words (.w) > letters (.ch) > <b>, then reveals the
// letters one after another. The full sentence stays in aria-label so
// screen readers read it normally.

const builds = new Map();

export function splitText(el) {
  const text = el.textContent.replace(/\s+/g, ' ').trim();
  el.setAttribute('aria-label', text);
  el.textContent = '';
  const letters = [];
  text.split(' ').forEach((word, wi, all) => {
    const w = document.createElement('span');
    w.className = 'w';
    w.setAttribute('aria-hidden', 'true');
    for (const char of word) {
      const ch = document.createElement('span');
      ch.className = 'ch';
      const b = document.createElement('b');
      b.textContent = char;
      ch.appendChild(b);
      w.appendChild(ch);
      letters.push(b);
    }
    el.appendChild(w);
    if (wi < all.length - 1) el.appendChild(document.createTextNode(' '));
  });
  const build = { el, letters, target: 0, v: 0, shown: 0 };
  builds.set(el, build);
  return build;
}

export function getBuild(el) {
  return builds.get(el);
}

/**
 * Move each build toward its target at a steady pace and switch letters on/off.
 * A line takes about n/70 seconds to type (0.25–0.6 s), so short lines pop in
 * and long paragraphs still finish before a normal scroll moves past them.
 */
export function updateBuilds(dt) {
  builds.forEach((b) => {
    if (b.v === b.target) return; // nothing to do: skip DOM work
    const n = b.letters.length;
    const appear = 1 / Math.min(0.6, Math.max(0.25, n / 70));
    const step = dt * (b.target > b.v ? appear : 5);
    b.v = b.target > b.v ? Math.min(b.target, b.v + step) : Math.max(b.target, b.v - step);
    // letters arrive left to right; leaving is quick and all together
    const shown = b.target >= b.v ? Math.ceil(b.v * n) : (b.v > 0.5 ? n : 0);
    if (shown !== b.shown) {
      b.letters.forEach((l, i) => l.classList.toggle('on', i < shown));
      b.shown = shown;
    }
  });
}

export function initTexts(root = document) {
  root.querySelectorAll('[data-build-text]').forEach(splitText);
}
