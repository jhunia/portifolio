// The WebGL world: contour-line ground, dust, five planets (one per
// project), and the dust that carries the planets into the signature.
// The solid signature itself is an SVG overlay in index.html.
// Everything is generated in code, so there are no model files to load.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { NOISE, GROUND_VERT, GROUND_FRAG, PLANET_VERT, PLANET_FRAG, POST_FRAG, DUST_VERT, DUST_FRAG } from './shaders.js';

const INK = 0x050403;
// 3-over-2 layout, the same shape as the 5-dot logo
const LAYOUT = [[-1, 0.48], [0, 0.48], [1, 0.48], [-0.5, -0.48], [0.5, -0.48]];

export class World {
  constructor(canvas, { mobile = false } = {}) {
    this.mobile = mobile;
    this.canvas = canvas;
    this.hover = -1;
    this.focus = -1; // planet whose project panel is open
    this.time = 0;

    // Values the intro timeline and the scroll code animate.
    this.S = {
      planetsA: 0,  // planets fade in
      rise: 0,      // ground rises out of the dark
      dolly: 6,     // extra camera distance during the intro
      flash: 0,     // white-gold flash when the gate opens
      dis: 0,       // planets come apart into dust (0..1)
      form: 0,      // dust gathers into the signature (0..1)
      settle: 0,    // solid signature shown, most dust fades
      away: 0,      // planets ride ahead of the camera between hero and end
      scatter: 0,   // planets leave the grid for the ring (0..1, "hand" act)
      gather: 0,    // the ring flattens and tightens (0..1, "up" act)
    };
    this.orbit = 0;        // how far the ring has turned
    this.orbitScroll = 0;  // scroll-driven part of the turn, last frame
    this.noDust = mobile;  // phones: planets fade instead of turning to dust

    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' }));
    r.setClearColor(INK, 1);
    // above 1.5x the extra pixels cost a lot (bloom runs on every pixel) for little visible gain
    // phones: 1x pixels (their screens are small, and every pixel runs the floor shader)
    r.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1 : 1.5));
    // phones skip post-processing entirely and render straight to the screen;
    // the vignette is done in CSS instead (body.is-direct)
    this.direct = mobile;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(INK);
    this.scene.fog = new THREE.FogExp2(INK, 0.03);

    this.camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.05, 200);
    this.camera.position.set(0, 1.1, 15);
    this.look = new THREE.Vector3(0, -0.6, -8);
    this.camTarget = { p: new THREE.Vector3(0, 1.1, 9), l: new THREE.Vector3(0, -0.6, -8) };
    this.scene.add(this.camera); // so things parented to the camera render

    const pmrem = new THREE.PMREMGenerator(r);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.mouseT = new THREE.Vector2(999, 999); // where the pointer is on the ground
    this.mouseOn = 0;                          // target for uMouseOn
    this.pulse = 0;                            // soundtrack beat, set from main.js
    this.ray = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 2.4);

    this._ground();
    this._dust();
    this._planets();
    this._particles();
    this._post();
    this.resize();
  }

  // ---------- builders ----------

  _ground() {
    this.gU = {
      uTime: { value: 0 },
      uRise: { value: 0 },
      uMouse: { value: new THREE.Vector2(999, 999) },
      uTapP: { value: new THREE.Vector2(0, 0) },
      uTapT: { value: 99 },
      uTapA: { value: 0 },
      uCam: { value: new THREE.Vector3() },
      uMouseOn: { value: 0 },
      uPulse: { value: 0 },
    };
    const seg = this.mobile ? 120 : 200;
    const geo = new THREE.PlaneGeometry(160, 160, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      vertexShader: NOISE + GROUND_VERT,
      fragmentShader: GROUND_FRAG,
      uniforms: this.gU,
      defines: this.mobile ? { LITE: '' } : {},
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, -2.4, -24);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  _dust() {
    const n = this.mobile ? 220 : 800;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 50;
      pos[i * 3 + 1] = Math.random() * 14 - 2;
      pos[i * 3 + 2] = -Math.random() * 60 + 14;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xdcb88c, size: 0.035, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.scene.add(this.dust);
  }

  _planets() {
    this.worldGroup = new THREE.Group();
    this.worldHome = new THREE.Vector3(0, 1.9, -3);
    this.worldGroup.position.copy(this.worldHome);
    this.scene.add(this.worldGroup);
    const geo = new THREE.SphereGeometry(0.3, 64, 48);
    this.planets = LAYOUT.map(([x, y], i) => {
      const u = {
        uTime: { value: 0 },
        uSeed: { value: i * 7.31 + 1.7 },
        uStyle: { value: i },
        uAlpha: { value: 0 },
        uHot: { value: 0 },
        uDis: { value: 0 },
      };
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        vertexShader: PLANET_VERT,
        fragmentShader: NOISE + PLANET_FRAG,
        defines: this.mobile ? { LITE: '' } : {},
        uniforms: u,
        transparent: true,
      }));
      m.position.set(x * 1.25, y * 1.35, 0);
      m.rotation.set(0.3 + i * 0.2, i, 0.1 * i);
      const a0 = Math.atan2(m.position.y, m.position.x);
      m.userData = { u, base: m.position.clone(), hot: 0, phase: i * 1.3, a0: a0 < 0 ? a0 + Math.PI * 2 : a0 };
      this.worldGroup.add(m);
      return m;
    });
    // ring slots: keep the planets' order around the centre, space them 72° apart,
    // and rotate the set so every planet travels as little as possible
    const TAU = Math.PI * 2;
    const a0 = this.planets.map((m) => m.userData.a0);
    const order = a0.map((_, i) => i).sort((p, q) => a0[p] - a0[q]);
    let start = Infinity;
    order.forEach((idx, rank) => { start = Math.min(start, a0[idx] - (rank * TAU) / 5); });
    this.slots = [];
    order.forEach((idx, rank) => { this.slots[idx] = start + (rank * TAU) / 5 - 0.04; });
  }

  _particles() {
    // N specks, split evenly over the 5 planets. Each gets a spot on its
    // planet now and a spot in the signature later (setSignShape).
    const n = (this.dustN = this.mobile ? 1800 : 6500);
    const pos = new Float32Array(n * 3), pid = new Float32Array(n), seed = new Float32Array(n), sign = new Float32Array(n * 2);
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.randomDirection();
      pos.set([v.x, v.y, v.z], i * 3);
      pid[i] = i % 5;
      seed[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aPid', new THREE.BufferAttribute(pid, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    geo.setAttribute('aSign', new THREE.BufferAttribute(sign, 2));
    this.dU = {
      uTime: { value: 0 },
      uDisK: { value: [0, 0, 0, 0, 0] },
      uForm: { value: 0 },
      uSettle: { value: 0 },
      uAlpha: { value: 0 },
      uPC: { value: [0, 1, 2, 3, 4].map(() => new THREE.Vector3()) },
      uPS: { value: [0, 0, 0, 0, 0] },
      uSignC: { value: new THREE.Vector2() },
      uSignW: { value: 600 },
      uRes: { value: new THREE.Vector2(innerWidth, innerHeight) },
      uSize: { value: this.mobile ? 3 : 3.2 },
      uDpr: { value: this.renderer.getPixelRatio() },
    };
    this.dustPts = new THREE.Points(geo, new THREE.ShaderMaterial({
      vertexShader: DUST_VERT,
      fragmentShader: DUST_FRAG,
      uniforms: this.dU,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    }));
    this.dustPts.frustumCulled = false;
    this.dustPts.renderOrder = 10;
    this.dustPts.visible = false;
    this.scene.add(this.dustPts);
  }

  /** Give every speck its spot in the signature (points in -0.5..0.5). */
  setSignShape(points) {
    if (!points.length) return;
    const attr = this.dustPts.geometry.getAttribute('aSign');
    for (let i = 0; i < this.dustN; i++) {
      const q = points[(Math.random() * points.length) | 0];
      attr.array[i * 2] = q[0];
      attr.array[i * 2 + 1] = q[1];
    }
    attr.needsUpdate = true;
  }

  /** Where the SVG signature currently sits (CSS px). */
  setSign(x, y, width) {
    this.dU.uSignC.value.set(x, y);
    this.dU.uSignW.value = width;
  }

  _post() {
    if (this.direct) return; // phones: no composer at all
    const c = (this.composer = new EffectComposer(this.renderer));
    c.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), this.mobile ? 0.4 : 0.5, 0.45, 0.62);
    c.addPass(this.bloom);
    this.post = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uFlash: { value: 0 }, uRes: { value: new THREE.Vector2() } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: POST_FRAG,
    });
    c.addPass(this.post);
    c.addPass(new OutputPass());
  }

  // ---------- public API ----------

  /**
   * Light mode when frames are slow: drop post-processing (bloom, grain) and
   * render straight to the screen with fewer pixels. Phones already start
   * there, so for them this just lowers the pixel count a little more.
   */
  setLowQuality() {
    if (this.low) return;
    this.low = true;
    this.direct = true;
    const pr = this.mobile ? 0.8 : 1;
    this.renderer.setPixelRatio(pr);
    this.dU.uDpr.value = pr;
    this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    if (!this.direct) this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.post?.uniforms.uRes.value.set(w, h);
    this.dU?.uRes.value.set(w, h);
  }

  setCamera(p, l) {
    this.camTarget.p.set(p.x, p.y, p.z);
    this.camTarget.l.set(l.x, l.y, l.z);
  }

  setPointer(x, y) {
    this.ray.setFromCamera(new THREE.Vector2((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1), this.camera);
    const hit = new THREE.Vector3();
    if (this.ray.ray.intersectPlane(this.groundPlane, hit) && hit.distanceTo(this.camera.position) < 70) {
      // first touch: jump there, then follow smoothly (see render)
      if (this.mouseOn === 0 && this.gU.uMouseOn.value < 0.05) this.gU.uMouse.value.set(hit.x, hit.z);
      this.mouseT.set(hit.x, hit.z);
      this.mouseOn = 1;
    } else this.mouseOn = 0;
  }

  releasePointer() { this.mouseOn = 0; }

  tapGround(x, y, amount = 1) {
    this.ray.setFromCamera(new THREE.Vector2((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1), this.camera);
    const hit = new THREE.Vector3();
    if (this.ray.ray.intersectPlane(this.groundPlane, hit)) {
      this.gU.uTapP.value.set(hit.x, hit.z);
      this.gU.uTapT.value = 0;
      this.gU.uTapA.value = amount;
      return true;
    }
    return false;
  }

  /** Which planet (0-4) is under screen point x,y, or -1. */
  pickPlanet(x, y) {
    if (!this.worldGroup.visible) return -1;
    this.ray.setFromCamera(new THREE.Vector2((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1), this.camera);
    const hit = this.ray.intersectObjects(this.planets, false)[0];
    return hit ? this.planets.indexOf(hit.object) : -1;
  }

  /** Screen position + radius of planet i, for the HTML labels. */
  planetScreen(i) {
    const m = this.planets[i];
    const v = new THREE.Vector3();
    m.getWorldPosition(v);
    const edge = v.clone().add(new THREE.Vector3(0.3 * m.scale.x, 0, 0).applyQuaternion(this.camera.quaternion));
    v.project(this.camera);
    edge.project(this.camera);
    const x = (v.x * 0.5 + 0.5) * this.w;
    const y = (-v.y * 0.5 + 0.5) * this.h;
    const r = Math.abs((edge.x - v.x) * 0.5 * this.w);
    return { x, y, r, visible: v.z < 1 && v.z > -1 };
  }

  render(dt) {
    this.time += dt;
    const t = this.time, S = this.S;

    // camera: ease toward the scroll target, plus the intro dolly
    const k = 1 - Math.pow(0.02, dt);
    const want = this.camTarget.p.clone();
    want.z += S.dolly;
    want.y += S.dolly * 0.12;
    this.camera.position.lerp(want, k);
    this.look.lerp(this.camTarget.l, k);
    // tiny drift so the world never feels frozen
    const drift = new THREE.Vector3(Math.sin(t * 0.21) * 0.06, Math.sin(t * 0.17) * 0.04, 0);
    this.camera.lookAt(this.look.clone().add(drift));

    // ground
    this.gU.uTime.value = t;
    this.gU.uRise.value = S.rise;
    this.gU.uTapT.value += dt;
    this.gU.uCam.value.copy(this.camera.position);
    // the hill follows the pointer with a little lag, and fades in/out
    this.gU.uMouse.value.lerp(this.mouseT, 1 - Math.pow(0.004, dt));
    this.gU.uMouseOn.value += (this.mouseOn - this.gU.uMouseOn.value) * Math.min(1, dt * 3);
    this.gU.uPulse.value = this.pulse;

    // dust
    this.dust.material.opacity = 0.55 * S.rise;
    this.dust.rotation.y = t * 0.005;

    // planets
    const pa = S.planetsA;
    // each planet comes apart in its turn, left to right
    const disK = this.dU.uDisK.value;
    for (let i = 0; i < 5; i++) disK[i] = Math.min(1, Math.max(0, S.dis * 1.6 - i * 0.15));
    this.worldGroup.visible = pa > 0.01 && disK[4] < 1; // planet 4 is the last to go
    // ring formation (after the hero): each planet leaves the 3-over-2 grid in
    // turn and swings to an evenly spaced slot on a circle; the circle turns
    // slowly (faster while you scroll) and tightens before the dust stage.
    const ease = (x) => x * x * (3 - 2 * x);
    const loose = ease(Math.min(1, Math.max(0, (S.scatter - 0.02) / 0.58)));
    this.orbit += dt * 0.12 * loose + Math.max(0, S.scatter * 1.3 + S.gather * 0.7 - this.orbitScroll);
    this.orbitScroll = S.scatter * 1.3 + S.gather * 0.7;
    const ringR = 1.65 * (1 - 0.25 * ease(Math.min(1, Math.max(0, (S.gather - 0.62) / 0.38))));
    const face = ease(Math.min(1, S.gather / 0.45));
    // In the middle acts the planets ride along in the upper part of the
    // view, far ahead of the camera, instead of being flown into.
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
    const away = this.camera.position.clone().addScaledVector(fwd, 16).addScaledVector(up, 3.2);
    this.worldGroup.position.lerpVectors(this.worldHome, away, S.away);
    this.worldGroup.quaternion.slerpQuaternions(new THREE.Quaternion(), this.camera.quaternion, S.away);
    this.planets.forEach((m, i) => {
      const d = m.userData;
      const want = this.hover === i || this.focus === i ? 1 : 0;
      d.hot += (want - d.hot) * Math.min(1, dt * 6);
      d.u.uTime.value = t;
      d.u.uHot.value = d.hot;
      if (this.noDust) {
        // phones: no dust; the planet simply fades and shrinks away
        d.u.uAlpha.value = pa * (1 - disK[i]);
        d.u.uDis.value = 0;
      } else {
        d.u.uAlpha.value = pa;
        d.u.uDis.value = disK[i];
      }
      m.rotation.y += dt * (0.08 + d.hot * 0.5);

      // grid spot (with a gentle bob) -> slot on the ring
      const bx = d.base.x, by = d.base.y + Math.sin(t * 0.6 + d.phase) * 0.06;
      const u = ease(Math.min(1, Math.max(0, (S.scatter - (0.02 + i * 0.07)) / 0.32)));
      let x = bx, y = by, z = 0, depth = 0;
      if (u > 0) {
        const ang = d.a0 + (this.slots[i] - d.a0) * u - this.orbit * u;
        const rad = Math.hypot(bx, by) + (ringR - Math.hypot(bx, by)) * u;
        x = Math.cos(ang) * rad;
        y = Math.sin(ang) * rad;
        // a real orbit: the ring is tilted, so planets at the bottom come forward
        depth = -Math.sin(ang) * (1 - face) * u;
        z = depth * 0.9;
      }
      m.position.set(x, y, z);

      // planets pop in one after another with a small overshoot
      const a = Math.min(1, Math.max(0, S.planetsA * 1.8 - i * 0.16));
      const pop = a === 0 ? 0 : 1 + 2.2 * Math.pow(a - 1, 3) + 1.2 * Math.pow(a - 1, 2);
      const fade = this.noDust ? 1 - 0.5 * disK[i] : 1;
      m.scale.setScalar(Math.max(0.001, pop) * (1 + d.hot * 0.12) * (1 + 0.12 * depth) * fade);
    });

    // dust follows each planet wherever it is, so it comes apart where you see it
    this.worldGroup.updateMatrixWorld();
    this.planets.forEach((m, i) => {
      m.getWorldPosition(this.dU.uPC.value[i]);
      this.dU.uPS.value[i] = 0.3 * m.scale.x;
    });
    this.dU.uTime.value = t;
    this.dU.uForm.value = S.form;
    this.dU.uSettle.value = S.settle;
    this.dU.uAlpha.value = pa;
    this.dustPts.visible = !this.noDust && S.dis > 0.001;

    // post
    if (this.direct) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.post.uniforms.uTime.value = t;
      this.post.uniforms.uFlash.value = S.flash;
      this.composer.render(dt);
    }
  }
}
