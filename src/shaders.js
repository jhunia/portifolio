// GLSL for the world. Kept as strings so Vite needs no plugin.
// The #include <tonemapping_fragment>/<colorspace_fragment> lines convert colour
// when drawing straight to the screen (phones); with post-processing they do nothing.

// Value noise + fractal noise (fbm), shared by several shaders.
export const NOISE = /* glsl */ `
float hash3(vec3 p){ p = fract(p * 0.3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x){
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
                 mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
                 mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm3(vec3 p){
  float v = 0.0, a = 0.5;
  #ifdef LITE
  for (int i = 0; i < 3; i++){ v += a * noise3(p); p *= 2.03; a *= 0.5; }
  #else
  for (int i = 0; i < 5; i++){ v += a * noise3(p); p *= 2.03; a *= 0.5; }
  #endif
  return v;
}
`;

// ---------- ground: topographic contour lines ----------
export const GROUND_VERT = /* glsl */ `
uniform float uTime;
uniform float uRise;
uniform vec2 uTapP;
uniform float uTapT;
uniform float uTapA;
uniform vec2 uMouse;     // pointer position on the ground (eased)
uniform float uMouseOn;  // 0..1, fades in while the pointer is over the ground
uniform float uPulse;    // the soundtrack's beat, so the ripples breathe with it
varying float vH;
varying vec3 vW;
varying float vM;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  float h = fbm3(vec3(w.xz * 0.11, uTime * 0.012));
  // a ripple ring travelling out from the last tap
  float r = length(w.xz - uTapP);
  float ring = exp(-pow((r - uTapT * 7.0) * 1.4, 2.0)) * exp(-uTapT * 0.9) * uTapA;
  // under the pointer the ground lifts into a soft hill, with slow rings
  // running outward: the contour lines bend and bunch up around it
  float dm = length(w.xz - uMouse);
  float hill = exp(-dm * dm * 0.12) * uMouseOn;
  float wave = sin(dm * 1.6 - uTime * 4.0) * exp(-dm * 0.15) * uMouseOn * (0.35 + uPulse * 0.6);
  vM = hill;
  vH = h + ring * 0.08 + hill * 0.32 + wave * 0.012;
  w.y += ((h - 0.45) * 3.2 + ring * 0.5 + hill * 1.1 + wave * 0.06) * uRise - (1.0 - uRise) * 2.0;
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const GROUND_FRAG = /* glsl */ `
uniform float uRise;
uniform vec2 uMouse;
uniform vec3 uCam;
varying float vH;
varying vec3 vW;
varying float vM;
void main(){
  // contour lines: one line every 1/k of height, kept 1-2px wide with fwidth
  float k = 30.0;
  float hk = vH * k;
  float d = abs(fract(hk - 0.5) - 0.5) / max(fwidth(hk), 1e-4);
  float line = 1.0 - smoothstep(0.0, 1.4, d);
  // as the ground rises the lines spread outward from just ahead of the viewer
  float rr = length(vW.xz - vec2(0.0, -4.0));
  float reach = uRise * 90.0;
  line *= smoothstep(reach, reach - 10.0, rr);
  line += smoothstep(3.0, 0.0, abs(rr - reach + 2.0)) * 0.6 * (1.0 - uRise) * step(0.01, uRise);
  // every 5th line a little brighter
  float major = step(0.5, 1.0 - abs(fract(hk / 5.0 + 0.1) - 0.5) * 2.0 - 0.8);
  // under the pointer every subdivision shows: three fine lines between each pair
  float hf = vH * k * 3.0;
  float df = abs(fract(hf - 0.5) - 0.5) / max(fwidth(hf), 1e-4);
  line = max(line, (1.0 - smoothstep(0.0, 1.2, df)) * smoothstep(0.05, 0.6, vM) * 0.7);
  // faint perspective grid
  vec2 g = abs(fract(vW.xz / 2.0 - 0.5) - 0.5) / max(fwidth(vW.xz / 2.0), vec2(1e-4));
  float grid = (1.0 - smoothstep(0.0, 1.0, min(g.x, g.y))) * 0.12;
  // light pool around the pointer
  float m = vM * 0.6 + exp(-pow(length(vW.xz - uMouse) / 3.0, 2.0)) * 0.4;
  float dist = length(vW - uCam);
  float fade = exp(-dist * 0.045) * smoothstep(60.0, 8.0, abs(vW.x));
  vec3 gold = vec3(0.716, 0.479, 0.262); // #dcb88c in linear space
  vec3 col = gold * (line * (0.45 + 0.35 * major + m * 0.9) + grid) * fade * uRise;
  col += vec3(0.004, 0.003, 0.002) * m * uRise;
  gl_FragColor = vec4(vec3(0.0015, 0.0012, 0.0009) + col, 1.0); // #050403 in linear space
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ---------- planets ----------
export const PLANET_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vP;
varying vec3 vV;
void main(){
  vP = position;
  vN = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

export const PLANET_FRAG = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uStyle;
uniform float uAlpha;
uniform float uHot;
uniform float uDis;  // 0 = whole planet, 1 = all turned to dust
varying vec3 vN;
varying vec3 vP;
varying vec3 vV;
void main(){
  // dissolve: patches of the surface fall away; their edges glow hot gold
  float dn = noise3(vP * 9.0 + uSeed * 3.0) * 0.62 + noise3(vP * 25.0 + uSeed) * 0.38;
  float thr = uDis * 1.15 - 0.08;
  if (uDis > 0.001 && dn < thr) discard;
  float edge = uDis > 0.001 ? smoothstep(thr + 0.07, thr, dn) : 0.0;
  vec3 p = vP * 2.6 + uSeed;
  float n = fbm3(p);
  float pattern;
  if (uStyle < 0.5)      pattern = smoothstep(0.35, 0.75, sin(vP.y * 22.0 + n * 6.0) * 0.5 + 0.5);       // banded
  else if (uStyle < 1.5) pattern = smoothstep(0.45, 0.6, fbm3(p * 3.0));                                // speckled
  else if (uStyle < 2.5) pattern = smoothstep(0.02, 0.0, abs(fract(n * 6.0) - 0.5) - 0.46);             // contour rings
  else if (uStyle < 3.5) pattern = smoothstep(0.4, 0.8, sin(atan(vP.z, vP.x) * 8.0 + n * 5.0) * 0.5 + 0.5); // swirl
  else                   pattern = smoothstep(0.55, 0.7, n) + smoothstep(0.03, 0.0, abs(n - 0.5)) ;     // continents
  vec3 dark = vec3(0.012, 0.006, 0.002);
  vec3 bronze = vec3(0.17, 0.08, 0.025);
  vec3 gold = vec3(0.89, 0.6, 0.3);
  vec3 base = mix(dark, mix(bronze, gold, n), pattern);
  vec3 L = normalize(vec3(0.6, 0.55, 0.6));
  float diff = max(dot(vN, L), 0.0);
  float rim = pow(1.0 - max(dot(vN, vV), 0.0), 3.0);
  vec3 col = base * (0.08 + diff * 0.8) + gold * rim * (0.25 + uHot * 1.0);
  col += gold * uHot * 0.12;
  col += vec3(1.0, 0.82, 0.55) * edge * 2.2;
  gl_FragColor = vec4(col, uAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ---------- final pass: flash, vignette, grain ----------
export const POST_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uTime;
uniform float uFlash;
uniform vec2 uRes;
varying vec2 vUv;
float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec4 c = texture2D(tDiffuse, vUv);
  vec2 q = vUv - 0.5;
  q.x *= uRes.x / uRes.y;
  float vig = smoothstep(1.15, 0.25, length(q));
  c.rgb *= mix(0.55, 1.0, vig);
  c.rgb += (rnd(vUv * uRes + fract(uTime) * 100.0) - 0.5) * 0.035;
  c.rgb += vec3(1.0, 0.9, 0.72) * uFlash;
  gl_FragColor = c;
}
`;

// ---------- dust: every speck has a home on a planet and a spot in the signature ----------
// Positions are mixed in screen space (NDC), so the dust can leave a 3D planet
// and land exactly on the 2D signature wherever it currently sits.
export const DUST_VERT = /* glsl */ `
attribute float aPid;
attribute float aSeed;
attribute vec2 aSign;     // spot in the signature box, -0.5..0.5
uniform float uTime;
uniform float uDisK[5];   // how far each planet has come apart (0..1)
uniform float uForm;      // dust -> signature (0..1)
uniform float uSettle;    // once the solid signature shows, most dust fades out
uniform float uAlpha;
uniform vec3 uPC[5];      // planet centres (world)
uniform float uPS[5];     // planet radius (world)
uniform vec2 uSignC;      // signature centre, CSS px
uniform float uSignW;     // signature width, CSS px
uniform vec2 uRes;        // viewport, CSS px
uniform float uSize;
uniform float uDpr;
varying float vA;
varying float vT;
float stg(float u, float o){ float d = clamp(u * 1.5 - o * 0.5, 0.0, 1.0); return d * d * (3.0 - 2.0 * d); }
void main(){
  float s = aSeed, t = uTime;
  int pid = int(aPid + 0.5);
  vec3 pc = uPC[0]; float ps = uPS[0]; float dk = uDisK[0];
  if (pid == 1) { pc = uPC[1]; ps = uPS[1]; dk = uDisK[1]; }
  else if (pid == 2) { pc = uPC[2]; ps = uPS[2]; dk = uDisK[2]; }
  else if (pid == 3) { pc = uPC[3]; ps = uPS[3]; dk = uDisK[3]; }
  else if (pid == 4) { pc = uPC[4]; ps = uPS[4]; dk = uDisK[4]; }

  // home: a point on the planet's surface
  vec4 clip = projectionMatrix * viewMatrix * vec4(pc + position * ps, 1.0);
  float behind = step(clip.w, 0.001);
  vec3 home = clip.xyz / max(clip.w, 0.001);

  // target: a point of the signature, converted from CSS px to NDC
  vec2 sp = uSignC + aSign * vec2(uSignW, uSignW * 0.42);
  vec2 sign = vec2(sp.x / uRes.x * 2.0 - 1.0, 1.0 - sp.y / uRes.y * 2.0);

  float d = stg(dk, s);   // this speck has broken off its planet
  // the signature is written, not poured: dust lands from the left rightward
  float lx = aSign.x + 0.5;
  float f = stg(uForm, clamp(lx * 0.84 + fract(s * 5.7) * 0.1, 0.0, 1.0));

  // a smooth wind of three crossing waves: dust drifts in sheets, not jitter
  vec2 wind = vec2(sin(home.y * 3.0 + t * 0.7 + s * 6.0) + sin(t * 0.4 + s * 11.0),
                   cos(home.x * 2.6 - t * 0.6 + s * 4.0) + sin(t * 0.5 + s * 7.0)) * 0.5;
  vec2 spread = (vec2(fract(s * 17.3), fract(s * 31.7)) - 0.5) * 0.22;
  float loose = d * (1.0 - f);
  float arc = sin(3.14159 * f);
  vec2 pos = mix(home.xy, sign, f) + wind * (0.06 * loose + 0.05 * arc) + spread * loose + vec2(0.0, 0.05 * loose * fract(s * 3.1));
  float z = mix(clamp(home.z, -1.0, 1.0), -0.5, f);

  vT = fract(s * 7.7);
  float twinkle = 0.75 + 0.25 * sin(t * (2.0 + vT * 3.0) + s * 40.0);
  vA = 0.5 * d * mix(1.0, 0.2, uSettle * f) * uAlpha * twinkle * (1.0 - behind * (1.0 - f));
  gl_PointSize = uSize * uDpr * (0.55 + fract(s * 13.1) * 0.9) * (1.0 + arc * 0.6);
  gl_Position = vec4(pos, z, 1.0);
}
`;

export const DUST_FRAG = /* glsl */ `
varying float vA;
varying float vT;
void main(){
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, r);
  vec3 col = mix(vec3(0.95, 0.62, 0.3), vec3(1.0, 0.9, 0.72), vT);
  gl_FragColor = vec4(col, a * vA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
