import * as THREE from "three";
import { CUES, REST } from "./cues.mjs";
import TIMES from "./cues.json";
import { simModel } from "./model.mjs";

/**
 * A web page that comes apart into its elements. Each element is a slab: its top is what you see
 * on the page, its coloured edge carries its tags. Flat, only the tops show, so it looks like an
 * ordinary page. Height means nesting: a slab floats above the one it is inside.
 */

const W = 8, H = 10, T = 0.72, PX = 130;
const INNER = W - 0.9;
const INK = "#14213d";
const COLOR = { body: "#7a68ff", h1: "#ff6a4d", img: "#18b57d", p: "#2f8dff", strong: "#ffc52e" };
const SANS = '"Lesson Sans", sans-serif', MONO = '"Lesson Mono", monospace';
const RISE = 2.5, STRONG_RISE = 1.25, SPREAD = 1.15;
const MARK_Y = { h1: 0.012, img: 0.018, p: 0.024 }; // each on its own level: two that slide over each other must not flicker
const SKY = { dark: "#0f2350", light: "#bcd8ff" };

/** Where the camera stands for each step: angles, the slabs that must fit in the frame, and the only ones shown. */
const VIEWS = {
  front: { el: Math.PI / 2, az: 0, fit: ["body"] },
  apart: { el: 0.74, az: -0.42, fit: ["body", "h1", "img", "p"] },
  try: { el: 0.74, az: -0.42, fit: ["body", "h1", "img", "p"] },
  heading: { el: 0.5, az: -0.2, fit: ["h1"], only: ["h1"] },
  picture: { el: 0.56, az: 0.2, fit: ["img"], only: ["img"] },
  inside: { el: 0.6, az: -0.34, fit: ["body", "p", "strong"], only: ["body", "p", "strong"] },
};

function rounded(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
function texture(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = Math.round(w * PX); c.height = Math.round(h * PX);
  const g = c.getContext("2d");
  g.scale(PX, PX);
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function lanterns(g, w, h) {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#2c4088"); sky.addColorStop(1, "#5b4b9a");
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = "#101c40"; g.beginPath(); g.moveTo(0, h * 0.72);
  g.quadraticCurveTo(w * 0.3, h * 0.5, w * 0.6, h * 0.74); g.quadraticCurveTo(w * 0.85, h * 0.86, w, h * 0.66);
  g.lineTo(w, h); g.lineTo(0, h); g.fill();
  g.strokeStyle = "#0b1433"; g.lineWidth = 0.035; g.beginPath(); g.moveTo(0, 0.35); g.quadraticCurveTo(w / 2, 1.25, w, 0.35); g.stroke();
  for (const [u, s, col] of [[0.14, 0.8, "#ff8a5c"], [0.32, 1, "#ffc52e"], [0.5, 1.2, "#ff6a4d"], [0.68, 1, "#ffd976"], [0.86, 0.8, "#ff9d6b"]]) {
    const x = u * w, y = 0.6 + 1.8 * u * (1 - u), cy = y + 0.45 * s;
    const glow = g.createRadialGradient(x, cy, 0.1, x, cy, 1.1 * s);
    glow.addColorStop(0, "rgba(255,205,110,.5)"); glow.addColorStop(1, "rgba(255,205,110,0)");
    g.fillStyle = glow; g.fillRect(0, 0, w, h);
    g.fillStyle = "#0b1433"; g.fillRect(x - 0.02, y - 0.28, 0.04, 0.3); g.fillRect(x - 0.16 * s, y - 0.02, 0.32 * s, 0.09);
    g.fillStyle = col; g.beginPath(); g.ellipse(x, cy, 0.4 * s, 0.42 * s, 0, 0, 7); g.fill();
    g.strokeStyle = "rgba(90,30,10,.35)"; g.lineWidth = 0.025;
    for (const k of [0.13, 0.28]) { g.beginPath(); g.ellipse(x, cy, k * s, 0.42 * s, 0, 0, 7); g.stroke(); }
  }
}

export function mount(canvas, ctx = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY[ctx.theme === "dark" ? "dark" : "light"]);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.2 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -T - 0.4; ground.receiveShadow = true;
  scene.add(ground, new THREE.HemisphereLight("#ffffff", "#cfd8ff", 2.5));
  const sun = new THREE.DirectionalLight("#fff3df", 2.3);
  sun.position.set(-4, 17, 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, far: 50 });
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(26, 1, 1, 300);
  const quiet = matchMedia("(prefers-reduced-motion: reduce)");

  const slabs = {}; // name -> { group, w, h, mats, mark, at: springs }
  let ready = false;

  function makeSlab(name, parent, w, h, draw) {
    const group = new THREE.Group();
    const geo = new THREE.ExtrudeGeometry(rounded(w, h, Math.min(0.16, h / 4)), { depth: T, bevelEnabled: false, curveSegments: 10 });
    geo.rotateX(-Math.PI / 2); geo.translate(0, -T, 0); // the top face is at y = 0
    const top = texture(w, h, (g) => { g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); draw?.(g, w, h); });
    top.repeat.set(1 / w, 1 / h); top.offset.set(0.5, 0.5);
    const box = new THREE.Mesh(geo, [new THREE.MeshStandardMaterial({ map: top, roughness: 0.85 }), new THREE.MeshStandardMaterial({ color: COLOR[name], roughness: 0.55 })]);
    box.castShadow = box.receiveShadow = true;
    box.name = name;
    const edge = texture(w, T, (g) => {
      const small = w < 2.6;
      g.font = `700 ${small ? (w - 0.24) / (9 * 0.6) : 0.5}px ${MONO}`; // </strong> is 9 characters
      g.textBaseline = "middle";
      g.fillStyle = name === "body" ? "#fff" : INK;
      const y = T / 2 + 0.01;
      // Everything but the picture has two tags: one at each end of what it wraps.
      if (small) { g.textAlign = "center"; g.fillText(`<${name}>`, w / 2, y - 0.15); g.fillText(`</${name}>`, w / 2, y + 0.15); return; }
      g.fillText(`<${name}>`, 0.2, y);
      if (name !== "img") { g.textAlign = "right"; g.fillText(`</${name}>`, w - 0.2, y); }
    });
    const label = new THREE.Mesh(new THREE.PlaneGeometry(w, T), new THREE.MeshBasicMaterial({ map: edge, transparent: true }));
    label.position.set(0, -T / 2, h / 2 + 0.008);
    group.add(box, label);
    const tags = {};
    const small = w < 2.6, size = small ? (w - 0.24) / (9 * 0.6) : 0.5;
    for (const end of name === "img" ? ["open"] : ["open", "close"]) {
      const text = `<${end === "close" ? "/" : ""}${name}>`;
      const pad = small ? 0.06 : 0.12, tw = text.length * 0.6 * size, pw = tw + 2 * pad, ph = size * 1.24;
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, map: texture(pw, ph, (g) => {
        g.fillStyle = "#fff"; g.beginPath(); g.roundRect(0, 0, pw, ph, ph * 0.28); g.fill();
        g.font = `700 ${size}px ${MONO}`; g.textBaseline = "middle"; g.fillStyle = INK; g.fillText(text, pad, ph / 2 + 0.01);
        // The slash is never read out, so it is shown: red, over the dark one.
        if (end === "close") { g.fillStyle = "#fff"; g.fillRect(pad + 0.6 * size, 0.02, 0.6 * size, ph - 0.04); g.fillStyle = "#d5301a"; g.fillText("/", pad + 0.6 * size, ph / 2 + 0.01); }
      }) }));
      const x = small ? 0 : end === "open" ? -w / 2 + 0.2 + tw / 2 : w / 2 - 0.2 - tw / 2;
      const y = -T / 2 + (small ? (end === "open" ? 0.15 : -0.15) : 0);
      plate.position.set(x, y, h / 2 + 0.03);
      plate.renderOrder = 5; // over the printed tag, which must show through while the light fades
      plate.visible = false;
      group.add(plate);
      tags[end] = plate;
    }
    let mark = null;
    if (parent) {
      // The place this element came from, tinted in its colour.
      mark = new THREE.Mesh(new THREE.ShapeGeometry(rounded(w, h, Math.min(0.16, h / 4)), 10), new THREE.MeshStandardMaterial({ color: COLOR[name], transparent: true, opacity: 0, roughness: 0.9 }));
      mark.rotation.x = -Math.PI / 2; mark.receiveShadow = true;
      slabs[parent].group.add(group, mark);
    } else scene.add(group);
    slabs[name] = { group, w, h, box, label, tags, mark, home: { x: 0, z: 0 }, at: {}, wait: 0 };
    return slabs[name];
  }

  function buildSlabs() {
    makeSlab("body", null, W, H);
    makeSlab("h1", "body", INNER, 1.5, (g, w, h) => { g.fillStyle = INK; g.font = `700 0.98px ${SANS}`; g.textBaseline = "middle"; g.fillText("Lantern night", 0.3, h / 2 + 0.03); });
    makeSlab("img", "body", INNER, 4.2, lanterns);
    const m = document.createElement("canvas").getContext("2d");
    const wide = (text, bold) => { m.font = `${bold ? 700 : 450} 52px ${SANS}`; return m.measureText(text).width / 100; };
    const before = wide("Bring a "), word = wide("lamp", true) + 0.24;
    makeSlab("p", "body", INNER, 2.2, (g) => {
      g.fillStyle = INK; g.font = `450 0.52px ${SANS}`; g.textBaseline = "middle";
      g.fillText("Bring a", 0.3, 0.72); g.fillText("and a friend.", 0.3 + before + word - 0.1, 0.72); g.fillText("We start at six, by the mill.", 0.3, 1.48);
    });
    const s = makeSlab("strong", "p", word, 0.7, (g) => { g.fillStyle = INK; g.font = `700 0.52px ${SANS}`; g.textBaseline = "middle"; g.fillText("lamp", 0.12, 0.35); });
    s.home = { x: -INNER / 2 + 0.3 + before - 0.12 + word / 2, z: -1.1 + 0.72 };
    s.mark.position.set(s.home.x, 0.012, s.home.z);
  }

  // --- movement -------------------------------------------------------------------------------
  const spring = (a, k, goal, dt, stiff, ratio) => {
    a[k] ??= { v: goal, s: 0 };
    const p = a[k];
    if (quiet.matches || !Number.isFinite(p.v)) { p.v = goal; p.s = 0; return false; }
    const n = Math.max(1, Math.ceil(dt / 0.008)), damp = 2 * Math.sqrt(stiff) * ratio;
    for (let i = 0; i < n; i++) { p.s += (stiff * (goal - p.v) - damp * p.s) * (dt / n); p.v += p.s * (dt / n); }
    if (Math.abs(goal - p.v) < 0.0005 && Math.abs(p.s) < 0.0005) { p.v = goal; p.s = 0; return false; }
    return true;
  };

  const tone = new THREE.Color();
  let goals = {}, settled = {}, flat = true;
  /** Where every slab belongs. `held` pieces still wait for the voice to name them. */
  function goalsFor(sim, held) {
    const goals = { body: { o: 1 } };
    const inBody = sim.elements.filter((e) => e.parent === "body");
    for (const name of ["h1", "img", "p", "strong"]) {
      const e = sim.elements.find((x) => x.name === name);
      const s = slabs[name];
      if (!e) { // taken out: up and away to the side, fading
        goals[name] = { x: 7, y: RISE + 2.6, z: s.at.z?.v ?? 0, o: 0, m: 0, slot: s.slot ?? 0 };
        continue;
      }
      const up = e.lifted && !held.has(name);
      if (name === "strong") { goals[name] = { x: s.home.x, y: up ? STRONG_RISE : 0.003, z: s.home.z, o: 1, m: up ? 0.45 : 0 }; continue; }
      const slot = -H / 2 + e.top + e.height / 2;
      s.slot = slot;
      // Neighbours also stand a little apart, so that each front edge can be read. The heading keeps
      // its place when the picture goes, as it does in a browser.
      const place = [-1, 0, 1][inBody.indexOf(e)] + (name === "p" && inBody.length < 3 ? 0.8 : 0);
      goals[name] = { x: 0, y: up ? RISE : 0.003, z: slot + (up ? place * SPREAD : 0), o: 1, m: up ? 0.3 : 0, slot };
    }
    return goals;
  }

  // --- camera ---------------------------------------------------------------------------------
  let view = "front";
  let zoomBy = 1;
  const cam = {};
  let camGoal = null;
  const dirs = (el, az) => {
    const back = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const up = new THREE.Vector3(-Math.sin(el) * Math.sin(az), Math.cos(el), -Math.sin(el) * Math.cos(az));
    return { back, up, right: new THREE.Vector3().crossVectors(up, back) };
  };
  function corners(name) {
    const s = slabs[name], g = { x: 0, y: 0, z: 0, ...settled[name] };
    const o = new THREE.Vector3(g.x, g.y, g.z);
    if (name === "strong") o.add(new THREE.Vector3(settled.p.x, settled.p.y, settled.p.z));
    const list = [];
    for (const x of [-1, 1]) for (const y of [-T, 0]) for (const z of [-1, 1]) list.push(new THREE.Vector3(o.x + (x * s.w) / 2, o.y + y, o.z + (z * s.h) / 2));
    return list;
  }
  /** The free part of the frame: below the player's top row and above the caption. */
  function free() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    const box = (sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r && r.height ? r : null; };
    const top = Math.max(box(".sd-top")?.bottom ?? 0, box("#sd-challenge")?.bottom ?? 0) + 12;
    const bottom = Math.min(box(".sd-subtitle-wrap")?.top ?? h - 80, box(".sd-tune")?.top ?? h) - 32;
    return { w, h, top, bottom: Math.max(bottom, top + 80) };
  }
  let frameKey = "";
  function aimCamera(f) {
    const v = VIEWS[flat ? "front" : view] ?? VIEWS.apart;
    const { back, up, right } = dirs(v.el, v.az);
    const pts = v.fit.filter((n) => settled[n].o).flatMap(corners);
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    // One frame height is 2·tan at distance 1; the free part is a fraction of that.
    const halfH = tan * ((f.bottom - f.top) / f.h), halfW = tan * ((f.w - 36) / f.h);
    const t = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
    let d = 25;
    for (let i = 0; i < 12; i++) {
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const p of pts) {
        const q = p.clone().sub(t), depth = d - q.dot(back);
        const x = q.dot(right) / depth, y = q.dot(up) / depth;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      t.addScaledVector(right, ((x0 + x1) / 2) * d).addScaledVector(up, ((y0 + y1) / 2) * d);
      d *= Math.max((x1 - x0) / 2 / halfW, (y1 - y0) / 2 / halfH);
      d = Math.max(4, Math.min(120, d));
    }
    camGoal = { el: v.el, az: v.az, d: d / zoomBy, x: t.x, y: t.y, z: t.z, mid: (f.top + f.bottom) / 2 - f.h / 2 };
  }

  let size = "";
  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, r = Math.min(devicePixelRatio || 1, 2);
    if (size === `${w}|${h}|${r}`) return false;
    size = `${w}|${h}|${r}`;
    renderer.setPixelRatio(r); renderer.setSize(w, h, false);
    camera.aspect = w / h;
    return true;
  }

  // Pressing the picture takes it out, through the same button that does it from the keyboard.
  const ray = new THREE.Raycaster();
  const overPicture = (e) => {
    if (!ready || goals.img?.o !== 1 || goals.img.y < 1) return false;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
    return ray.intersectObjects(Object.values(slabs).map((s) => s.box))[0]?.object.name === "img";
  };
  const presetButton = () => { const b = document.querySelectorAll(".sd-variant-btn")[1]; return b?.offsetParent ? b : null; }; // shown only in the step that uses it
  canvas.addEventListener("click", (e) => { if (overPicture(e)) presetButton()?.click(); });
  canvas.addEventListener("pointermove", (e) => { canvas.style.cursor = presetButton() && overPicture(e) ? "pointer" : "default"; });

  // Playing pauses at the challenge. If the learner was listening, taking the picture out goes on playing.
  let listening = false;
  const playing = () => document.getElementById("sd-play")?.dataset.playing === "true";
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.(".sd-variant-btn");
    if (b && b === presetButton() && listening && !playing()) document.getElementById("sd-play").click();
  });

  /** Where the voice is in this step: which pieces still wait, and which tags are lit. */
  const bar = document.getElementById("sd-sub-progress-fill");
  function spoken(variant) {
    const cues = CUES[view], times = TIMES[view];
    const said = (parseFloat(bar?.style.width) || 0) / 100;
    const held = new Set();
    if (!cues || variant !== "whole") return { held, lit: [] };
    if (said >= 1 || (said === 0 && !playing())) return { held, lit: REST[view] ?? [] }; // not playing
    let lit = [];
    cues.forEach((c, i) => {
      const early = c.lift ? 0.15 : 0.06; // the movement should land on the word, not after it
      if (said * times.duration >= times.at[i] - early) lit = c.light;
      else c.lift?.forEach((n) => held.add(n));
    });
    return { held, lit };
  }

  let dirty = true, stepKey = "", simKey = "", shade = 0.2;
  Promise.all([`700 40px ${SANS}`, `450 40px ${SANS}`, `700 40px ${MONO}`].map((f) => document.fonts.load(f))).catch(() => {}).then(() => { buildSlabs(); ready = true; });

  return {
    engineKind: "A",
    getRegisteredIds: () => ["body", "h1", "img", "p", "strong"],
    getCameraPresets: () => Object.keys(VIEWS),
    setFocus() {},
    setReveal() {},
    setCamera(preset, zoom) { view = VIEWS[preset] ? preset : "apart"; zoomBy = zoom || 1; frameKey = ""; },
    resetCamera() {},
    setTheme(theme) { const d = theme === "dark"; scene.background.set(SKY[d ? "dark" : "light"]); shade = d ? 0.42 : 0.2; dirty = true; },
    resize() { frameKey = ""; },
    getCalloutPos: () => ({ x: -9999, y: -9999, scale: 1, visible: false }),
    update(dt, sim) {
      if (!ready) return;
      listening ||= playing();
      const t = Number.isFinite(dt) ? Math.max(0, Math.min(0.05, dt)) : 0.016;
      const s = sim?.elements ? sim : simModel({ lift: 0 }, "whole");
      const { held, lit } = spoken(s.variant);
      const step = `${s.lift}|${s.variant}`;
      const key = `${step}|${[...held]}`;
      if (key !== simKey) {
        const first = simKey === "";
        const wasOut = goals.img?.o === 0;
        const newStep = step !== stepKey;
        simKey = key; stepKey = step; flat = s.lift === 0;
        goals = goalsFor(s, held); settled = goalsFor(s, new Set());
        if (!newStep) for (const n of ["h1", "img", "p", "strong"]) slabs[n].wait = 0;
        if (newStep && !first && !quiet.matches) {
          const out = goals.img.o === 0 && !wasOut;
          // One after another, never all at once; the paragraph waits until the picture has gone.
          const opening = camGoal?.el === VIEWS.front.el && s.lift > 0 ? 0.3 : 0; // the page tilts first, then the pieces lift
          slabs.h1.wait = opening; slabs.img.wait = out ? 0 : opening + 0.1; slabs.p.wait = out ? 0.45 : wasOut ? 0 : opening + 0.2; slabs.strong.wait = opening + 0.1;
        }
        frameKey = "";
        dirty = true;
      }
      let moving = resize() || dirty;
      const f = free();
      const fk = `${f.w}|${f.h}|${Math.round(f.top)}|${Math.round(f.bottom)}|${view}|${step}`;
      if (fk !== frameKey) { frameKey = fk; aimCamera(f); moving = true; }
      for (const k in camGoal) moving = spring(cam, k, camGoal[k], t, 34, 1) || moving;
      const only = VIEWS[flat ? "front" : view]?.only;
      const solid = (name) => Math.max(0, Math.min(1, slabs[name].at.o?.v ?? 1));
      for (const name in goals) {
        const o = slabs[name], g = { ...goals[name] };
        if (only && !only.includes(name)) g.o = 0;
        if (o.wait > 0) { o.wait -= t; moving = true; if (o.at.o) continue; }
        for (const k in g) {
          if (k === "slot") continue;
          moving = spring(o.at, k, g[k], t, k === "o" ? 60 : 36, k === "o" || k === "m" || !(g.y >= 1) ? 1 : 0.82) || moving;
        }
        if (g.slot != null) moving = spring(o.at, "slot", g.slot, t, 46, 1) || moving;
        if (name !== "body") o.group.position.set(o.at.x.v, o.at.y.v, o.at.z.v);
        const shown = solid(name);
        o.box.visible = o.label.visible = shown > 0.01;
        for (const m of [...o.box.material, o.label.material]) { const see = shown < 0.995; if (m !== o.label.material && m.transparent !== see) { m.transparent = see; m.needsUpdate = true; } m.opacity = shown; }
        o.box.castShadow = shown > 0.6 && (name === "body" || o.at.y.v > 0.05);
        if (!o.mark) continue;
        // Flat, a slab shows no colour at all; its sides take their colour as it lifts.
        o.box.material[1].color.set("#fff").lerp(tone.set(COLOR[name]), Math.max(0, Math.min(1, o.at.y.v / 0.12)));
        if (o.at.slot) o.mark.position.set(0, MARK_Y[name], o.at.slot.v);
        const tint = o.at.m.v * solid(name === "strong" ? "p" : "body") * (name === "strong" || !only || name === "p" ? 1 : 0.5);
        o.mark.material.opacity = Math.max(0, tint); o.mark.visible = tint > 0.004;
      }
      for (const name in slabs) {
        const o = slabs[name];
        for (const end in o.tags) {
          const on = lit.includes(name) || lit.includes(`${name}:${end}`) ? 1 : 0;
          moving = spring(o.at, end, on, t, 190, on ? 0.7 : 1) || moving;
          const v = o.at[end].v, plate = o.tags[end];
          plate.material.opacity = Math.max(0, Math.min(1, v * 1.4)) * solid(name);
          plate.visible = plate.material.opacity > 0.01;
          plate.scale.setScalar(0.94 + 0.2 * v);
        }
      }
      if (!moving) return;
      dirty = false;
      ground.material.opacity = shade * solid("body"); // no page, no shadow of a page
      const { back, up } = dirs(cam.el.v, cam.az.v);
      const target = new THREE.Vector3(cam.x.v, cam.y.v, cam.z.v);
      camera.up.copy(up); camera.position.copy(target).addScaledVector(back, cam.d.v); camera.lookAt(target);
      camera.setViewOffset(f.w, f.h, 0, -cam.mid.v, f.w, f.h);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
