# Kyei Christian Junior — portfolio

A one-page, scroll-driven 3D portfolio for Kyei Christian Junior, built by
following the "How to Clone datartgod.com" guide and filled from the CV
(`D:\Kyei_Christian_Junior_CV_Professional.pdf`). The five planets are the
five pieces of work: click or tap a ball to open a card describing that
project. It recreates the *structure, motion and feel* of that site —
loader, press-and-hold gate, GSAP intro, eight scroll "acts", contour-line
ground, five planets that crumble into dust and write the "C.K jnr"
signature, hover-distorted floor, about block, email call-to-action and
generated soundtrack — with **no copied artwork**: the original artist's
images, video and 3D models are theirs, so this build makes its own in code.

## Run it

```powershell
cd portifolio
npm install
npm run dev
```

Open http://localhost:5180. Press and **hold** anywhere to enter.
While developing, http://localhost:5180/?enter skips the gate (dev only).

Build for production with `npm run build` (output in `dist/`), and check
the build with `npm run preview`.

## Where things are

| File | What it does |
| --- | --- |
| `index.html` | All the text: page title and SEO tags, the 8 acts, about block, email, and the 5 project cards (`<article class="work__item">`). |
| `src/content.js` | Planet labels (one per project), footer links, gate lines, loader words. |
| `src/style.css` | Design tokens (colours, fonts, spacing) at the top, then every component. |
| `src/main.js` | The single animation loop: loader → gate → intro → scroll maths. Camera positions per act are in `CAM`. |
| `src/scene.js` | three.js world: ground, dust, planets, rings/lenses, bloom. |
| `src/shaders.js` | GLSL for the contour ground, planet surfaces, lens glow and the final grain/vignette pass. |
| `src/text.js` | Splits text into letters and reveals them one by one. |
| `src/cursor.js` | The 5-dot trailing cursor (mouse/trackpad only). |
| `src/audio.js` | Generated sound: drone, air, bells, pads, beat, impact. No audio files. |
| `vercel.json` | Security headers and long caching for `/assets`. |
| `public/` | Icon, robots.txt, sitemap.xml. Put `og.jpg` (1200 × 630) here under `assets/`. |

## How it differs from the original (on purpose)

- **Hands** → left out. The gate is a dark screen with the hold button.
- **Planets** → generated spheres with five different surface patterns
  instead of `.glb` models. To use models, load them with `GLTFLoader` in
  `scene.js → _planets()`.
- **Portrait video** → glowing lenses inside the rings.
- **Waitlist form** → replaced by a "Say hello" email link.
- **Wordmark** → set in the display font as SVG text (`.namefinal` in
  `index.html`). Swap in your own SVG paths for a drawn logo.

## Things to finish before going live

1. Replace `yourdomain.com` in `index.html`, `public/robots.txt` and `public/sitemap.xml`.
2. Add GitHub / LinkedIn to `SOCIALS` in `src/content.js` if you want them public.
3. The CV still has placeholders (certificate titles, model names, accuracy).
   Once filled in, add them to the Research card in `index.html`.
4. Add `public/assets/og.jpg` (1200 × 630) for link previews.

## Deploy (Vercel)

In Vercel: **Add New → Project**, pick this repo, and keep the
framework preset **Vite** (the defaults work: build `npm run build`, output `dist`). 

## Accessibility and fallbacks

- The gate also works with the keyboard: Tab to the button, hold Space or Enter.
- Full sentences live in `aria-label`s, so screen readers read normal text.
- `prefers-reduced-motion`: native scrolling and an almost instant intro.
- Touch devices: no smooth-scroll library, lighter shaders, smaller bloom.
- No WebGL: the gate is skipped and the text version is shown.
- No JavaScript: a `<noscript>` line is shown.
