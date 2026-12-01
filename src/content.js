// ============================================================
// Your links and short lines. Longer copy (acts, about, project
// details) lives directly in index.html so search engines can read it.
// ============================================================

// The 5 planets = your 5 pieces of work. Order follows the 3-over-2
// layout: top-left, top-middle, top-right, bottom-left, bottom-right.
// `work` is the id of the matching <article> in index.html.
export const WORLDS = [
  { label: 'Property',  tag: 'listings, leases & media',   work: 'work-property' },
  { label: 'Qwikii',    tag: 'home services platform',     work: 'work-qwikii' },
  { label: 'Research',  tag: 'predicting dropout with AI', work: 'work-research' },
  { label: 'Hostel',    tag: 'secure REST APIs',           work: 'work-hostel' },
  { label: 'Rubrix',    tag: 'assignment grading',         work: 'work-rubrix' },
];

// Footer links. Add GitHub / LinkedIn here when you want them public, e.g.
// { label: 'GitHub', url: 'https://github.com/your-username' },
export const SOCIALS = [
  { label: 'Email', url: 'mailto:junioaristotle@gmail.com' },
];

// Lines shown while the visitor holds the gate (swap at 42% and 80%).
export const GATE_LINES = ['It starts with a request.', 'Then a decision.', 'Then the build.'];

// Words the loader cycles through.
export const LOAD_WORDS = ['surveying', 'drawing', 'raising', 'arriving'];
