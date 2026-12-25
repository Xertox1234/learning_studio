import * as THREE from "three";
import { CUES, REST } from "./cues.mjs";
import TIMES from "./cues.json";
import { simModel } from "./model.mjs";
import { D, INK, MONO, PAGES, SANS, W, drawReal } from "./pages.mjs";

/**
 * The history of HTML as a staircase. Each slab is something that was added; it runs on underneath
 * everything that came later. The top of each step is the same page as it could have looked then.
 */

const T = 1.3, PX = 130, GAP = 0.03;
const YEARS = [
  { year: "1990", tags: ["h1", "a"], color: "#7a68ff", ink: "#fff" },
  { year: "1993", tags: ["img"], color: "#18b57d", ink: INK },
  { year: "1997", tags: ["table"], color: "#ffc52e", ink: INK, ring: "#d5301a" }, // yellow on a yellow table would not show
  { year: "2014", tags: ["video"], color: "#ff6a4d", ink: INK },
  { year: "next", tags: [], color: "#5f8dff", ink: INK, solid: 0.42 }, // what HTML does not have yet
];
const TOP = 3; // the slab of the page of today
const OTHER_X = 4 * W + 1.5; // the replacement stands beside the staircase, not on it
const SKY = { dark: "#0f2350", light: "#bcd8ff" };

/** Where the camera stands for each step: its angles and the columns that must fit in the frame. */
const VIEWS = {
  flat: { el: Math.PI / 2, az: 0, cols: [3, 4] },
  today: { el: 0.62, az: -0.3, cols: [0, 4] },
  y1990: { el: 0.66, az: -0.24, cols: [0, 1] },
  y1993: { el: 0.64, az: -0.28, cols: [0, 2] },
  y1997: { el: 0.62, az: -0.3, cols: [0, 3] },
  turn: { el: 0.62, az: -0.28, cols: [0, 4], other: true },
  y2014: { el: 0.62, az: -0.3, cols: [0, 5] },
  try: { el: 0.62, az: -0.3, cols: [0, 4] },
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
const decal = (w, h, draw, lit) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE[lit ? "MeshStandardMaterial" : "MeshBasicMaterial"]({ map: texture(w, h, draw), transparent: true, ...(lit ? { roughness: 0.85 } : {}) }));

export function mount(canvas, ctx = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.localClippingEnabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY[ctx.theme === "dark" ? "dark" : "light"]);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.ShadowMaterial({ opacity: 0.2, depthWrite: false }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  scene.add(ground, new THREE.HemisphereLight("#ffffff", "#cfd8ff", 2.5));
  const sun = new THREE.DirectionalLight("#fff3df", 2.3);
  sun.position.set(2.5 * W - 13, 28, 9); sun.target.position.set(2.5 * W, 0, 0);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 2048); sun.shadow.radius = 5; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -25, right: 25, top: 15, bottom: -15, far: 80 });
  scene.add(sun, sun.target);
  const camera = new THREE.PerspectiveCamera(26, 1, 1, 400);
  const quiet = matchMedia("(prefers-reduced-motion: reduce)");

  const slabs = [];
  const lamps = {}; // a year or a tag -> the plate on the edge, and the ring round its place on the page
  let other = null, sheet = null, ready = false;

  /** A slab whose left and right ends can be moved apart: its rounded corners keep their shape. */
  function makeSlab(o, i) {
    const group = new THREE.Group();
    const geo = new THREE.ExtrudeGeometry(rounded(W, D, 0.16), { depth: T - GAP, bevelEnabled: false, curveSegments: 10 });
    geo.rotateX(-Math.PI / 2);
    const mats = [new THREE.MeshStandardMaterial({ color: "#fff", roughness: 0.85 }), new THREE.MeshStandardMaterial({ color: o.color, roughness: 0.55 })];
    const box = new THREE.Mesh(geo, mats);
    box.castShadow = box.receiveShadow = true; box.frustumCulled = false; box.userData.slab = i;
    const left = new THREE.Group(); // everything that travels with the slab's left end
    const parts = [];
    const add = (mesh) => { left.add(mesh); parts.push(mesh); return mesh; };
    const page = PAGES[i];
    if (page) {
      const top = add(decal(W, D, page.draw, true));
      top.rotation.x = -Math.PI / 2; top.position.set(W / 2, T - 0.015, 0); top.receiveShadow = true;
      group.userData.page = top;
    }
    const size = 0.56, tagText = o.tags.map((t) => `<${t}>`), wide = (s) => s.length * 0.6 * size;
    const m = document.createElement("canvas").getContext("2d");
    m.font = `700 82px ${SANS}`;
    const yearW = m.measureText(o.year).width / 100;
    let x = W - 0.3 - tagText.reduce((n, s) => n + wide(s), 0) - 0.42 * Math.max(0, tagText.length - 1);
    const places = tagText.map((s) => { const at = x; x += wide(s) + 0.42; return at; });
    const edge = add(decal(W, T, (g) => {
      g.textBaseline = "middle"; g.fillStyle = o.ink;
      g.font = `700 0.82px ${SANS}`; g.fillText(o.year, 0.28, T / 2 + 0.03);
      g.font = `700 ${size}px ${MONO}`; tagText.forEach((s, k) => g.fillText(s, places[k], T / 2 + 0.03));
    }));
    edge.position.set(W / 2, T / 2 - GAP / 2, D / 2 + 0.01);
    group.add(box, left); scene.add(group);

    const plate = (name, text, font, at, tw, h) => {
      const w = tw + 0.26;
      const p = decal(w, h, (g) => { g.fillStyle = "#fff"; g.beginPath(); g.roundRect(0, 0, w, h, h * 0.24); g.fill(); g.font = font; g.textBaseline = "middle"; g.fillStyle = INK; g.fillText(text, 0.13, h / 2 + 0.03); });
      p.material.depthWrite = false; p.renderOrder = 5;
      p.position.set(at + tw / 2, T / 2 - GAP / 2, D / 2 + 0.05);
      left.add(p);
      lamps[name] = { slab: i, plate: p, at: {} };
    };
    if (page) plate(o.year, o.year, `700 0.82px ${SANS}`, 0.28, yearW, 1.08);
    o.tags.forEach((t, k) => {
      plate(t, tagText[k], `700 ${size}px ${MONO}`, places[k], wide(tagText[k]), 0.84);
      // The same thing on the page, ringed.
      const [sx, sy, sw, sh] = page.spots[t], b = 0.16;
      const ring = decal(sw + 2 * b, sh + 2 * b, (g, w, h) => { g.strokeStyle = o.ring ?? o.color; g.lineWidth = 0.13; g.beginPath(); g.roundRect(b / 2, b / 2, w - b, h - b, 0.14); g.stroke(); });
      ring.material.depthWrite = false; ring.renderOrder = 4; ring.rotation.x = -Math.PI / 2;
      ring.position.set(sx + sw / 2, T + 0.03, sy + sh / 2 - D / 2);
      left.add(ring);
      lamps[t].ring = ring;
    });
    return { group, box, left, parts, mats, base: geo.attributes.position.array.slice(), at: {}, span: "", solid: o.solid ?? 1 };
  }
  function stretch(s, l, r) {
    const key = `${l.toFixed(4)}|${r.toFixed(4)}`;
    if (key === s.span) return;
    s.span = key;
    const pos = s.box.geometry.attributes.position;
    for (let k = 0; k < pos.count; k++) { const x = s.base[3 * k]; pos.setX(k, x < 0 ? l + x + W / 2 : r + x - W / 2); }
    pos.needsUpdate = true;
    s.box.geometry.boundingSphere = s.box.geometry.boundingBox = null; // measured again for the next press
    s.left.position.x = l;
  }

  function makeOther() {
    const group = new THREE.Group(), clip = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)];
    const geo = new THREE.ExtrudeGeometry(rounded(W, D, 0.16), { depth: T - GAP, bevelEnabled: false, curveSegments: 10 });
    geo.rotateX(-Math.PI / 2);
    const box = new THREE.Mesh(geo, [new THREE.MeshStandardMaterial({ color: "#eef1f8", roughness: 0.85 }), new THREE.MeshStandardMaterial({ color: "#8d9bbb", roughness: 0.55 })]);
    box.castShadow = box.receiveShadow = true;
    // A page that was never finished: only the places where things would go, and its name, large enough for a phone.
    const top = decal(W, D, (g) => { g.strokeStyle = "#8d9bbb"; g.lineWidth = 0.05; g.setLineDash([0.2, 0.16]); for (const [y, w, h] of [[0.55, 4.4, 0.8], [1.8, W - 0.8, 3.1]]) g.strokeRect(0.4, y, w, h);
      g.font = `700 1.14px ${SANS}`; g.textBaseline = "middle"; g.fillStyle = INK; g.fillText("XHTML 2", 0.4, 6.15, W - 0.8); }, true);
    top.rotation.x = -Math.PI / 2; top.position.y = T - 0.015;
    const edge = decal(W, T, (g) => { g.font = `700 0.82px ${SANS}`; g.textBaseline = "middle"; g.fillStyle = INK; g.fillText("XHTML 2", 0.28, T / 2 + 0.03); });
    edge.position.set(0, T / 2 - GAP / 2, D / 2 + 0.01);
    const plate = decal(4.3, 1.08, (g, w, h) => { g.fillStyle = "#fff"; g.beginPath(); g.roundRect(0, 0, w, h, h * 0.24); g.fill(); g.font = `700 0.82px ${SANS}`; g.textBaseline = "middle"; g.fillStyle = INK; g.fillText("XHTML 2", 0.15, h / 2 + 0.03); });
    plate.position.set(-W / 2 + 0.13 + 2.15, T / 2 - GAP / 2, D / 2 + 0.05); plate.material.depthWrite = false; plate.renderOrder = 5;
    group.add(box, top, edge, plate); scene.add(group);
    const mats = [...box.material, top.material, edge.material];
    for (const m of [...mats, plate.material]) m.clippingPlanes = clip;
    lamps.xhtml = { plate, at: {} };
    group.position.x = OTHER_X + W / 2;
    return { group, box, mats, at: {} };
  }

  /** The real page of 1990. In the last step it lies on the bottom slab, and opening it brings it up to the reader. */
  function makeSheet() {
    const group = new THREE.Group();
    const cut = (draw) => (g) => { g.beginPath(); g.roundRect(0, 0, W, D, 0.16); g.clip(); g.fillStyle = "#fff"; g.fillRect(0, 0, W, D); draw(g); };
    const page = decal(W, D, cut(drawReal));
    page.renderOrder = 11; page.material.depthTest = false; // it must not cut into the steps on its way up
    const shade = decal(W + 3, D + 3, (g, w, h) => { g.shadowColor = "rgba(8,18,48,.75)"; g.shadowBlur = 0.8 * PX; g.fillStyle = "rgba(8,18,48,.5)"; g.beginPath(); g.roundRect(1.5, 1.5, W, D, 0.16); g.fill(); });
    shade.position.z = -0.25; shade.renderOrder = 10; shade.material.depthTest = false;
    group.add(shade, page);
    group.visible = false;
    scene.add(group);
    return { group, page, shade, at: {} };
  }

  // --- movement -------------------------------------------------------------------------------
  const spring = (a, k, goal, dt, stiff, ratio) => {
    a[k] ??= { v: goal, s: 0 };
    const p = a[k];
    if (quiet.matches || !Number.isFinite(p.v)) { const moved = p.v !== goal; p.v = goal; p.s = 0; return moved; }
    const n = Math.max(1, Math.ceil(dt / 0.008)), damp = 2 * Math.sqrt(stiff) * ratio;
    for (let i = 0; i < n; i++) { p.s += (stiff * (goal - p.v) - damp * p.s) * (dt / n); p.v += p.s * (dt / n); }
    if (Math.abs(goal - p.v) < 0.0005 && Math.abs(p.s) < 0.0005) { p.v = goal; p.s = 0; return false; }
    return true;
  };

  let view = "today", zoomBy = 1, goals = null, camGoal = null;
  const cam = {};
  /** Where everything belongs. `held` acts still wait for the voice to say their word. */
  function goalsFor(sim, held) {
    const closed = view === "today" && held.has("open");
    const next = view === "y2014" && !held.has("next");
    const there = YEARS.map((o, i) => (i === 4 ? next : i < sim.layerCount && !held.has(o.year)));
    const count = there.filter(Boolean).length;
    const right = Math.max(count, view === "turn" && !held.has("carry") ? 4 : 0) * W;
    return {
      closed,
      slabs: YEARS.map((o, i) => ({
        l: closed ? TOP * W : i * W,
        r: there[i] ? right : (i + 1) * W,
        y: there[i] ? i * T : i * T + 5,
        o: there[i] ? 1 : 0,
      })),
      other: view !== "turn" || held.has("replace") ? { y: 5, o: 0, tilt: 0 } : held.has("giveup") ? { y: 0, o: 1, tilt: 0 } : { y: -0.12, o: 0.9, tilt: -0.1 },
      sheet: sim.openPage === 1990 ? 1 : 0,
    };
  }

  // --- camera ---------------------------------------------------------------------------------
  const dirs = (el, az) => {
    const back = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const up = new THREE.Vector3(-Math.sin(el) * Math.sin(az), Math.cos(el), -Math.sin(el) * Math.cos(az));
    return { back, up, right: new THREE.Vector3().crossVectors(up, back) };
  };
  /** The free part of the frame: below the player's top row and above the caption. */
  function free() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    const box = (sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r && r.height ? r : null; };
    const top = Math.max(box(".sd-top")?.bottom ?? 0, box("#sd-challenge")?.bottom ?? 0) + 12;
    const bottom = Math.min(box(".sd-subtitle-wrap")?.top ?? h - 80, box(".sd-tune")?.top ?? h) - 28;
    return { w, h, top, bottom: Math.max(bottom, top + 80) };
  }
  function aimCamera(f) {
    const v = VIEWS[goals.closed ? "flat" : view], [from, to] = v.cols, wide = to - from + (v.other ? 1 : 0);
    // On a tall screen the camera walks round to the low end, so that the steps go away from it and up.
    const tall = Math.max(0, Math.min(1, (1.5 - f.w / (f.bottom - f.top)) / 0.6)) * (wide > 1 ? 1 : 0);
    const el = v.el + 0.12 * tall, az = v.az - 0.62 * tall;
    const { back, up, right } = dirs(el, az);
    const pts = [];
    const add = (x0, x1, y0, y1) => { for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [-D / 2, D / 2]) pts.push(new THREE.Vector3(x, y, z)); };
    if (goals.closed) add(TOP * W, 4 * W, 4 * T, 4 * T);
    else for (let i = from; i < to; i++) add(i * W, (i + 1) * W, 0, (view === "turn" ? Math.min(i + 1, 3) : i + 1) * T);
    if (v.other) add(OTHER_X, OTHER_X + W, 0, T);
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const halfH = tan * ((f.bottom - f.top) / f.h), halfW = tan * ((f.w - 44) / f.h);
    const t = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
    let d = 40;
    for (let i = 0; i < 16; i++) {
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const p of pts) {
        const q = p.clone().sub(t), depth = d - q.dot(back), x = q.dot(right) / depth, y = q.dot(up) / depth;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      t.addScaledVector(right, ((x0 + x1) / 2) * d).addScaledVector(up, ((y0 + y1) / 2) * d);
      d = Math.max(4, Math.min(160, d * Math.max((x1 - x0) / 2 / halfW, (y1 - y0) / 2 / halfH)));
    }
    // How far off the opened sheet stands, to fill most of the free part.
    const near = Math.max(D / 2 / halfH, W / 2 / halfW) / 0.94;
    camGoal = { el, az, d: d / zoomBy, x: t.x, y: t.y, z: t.z, mid: (f.top + f.bottom) / 2 - f.h / 2, near, shadow: goals.closed ? 0 : 1 };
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

  // Pressing the bottom step opens its page, through the same button that does it from the keyboard.
  const ray = new THREE.Raycaster();
  const overOldest = (e) => {
    if (!ready || view !== "try" || goals?.sheet) return false;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
    return ray.intersectObjects(slabs.filter((s) => s.at.o?.v > 0.5).map((s) => s.box))[0]?.object.userData.slab === 0;
  };
  const presetButton = () => { const b = document.querySelectorAll(".sd-variant-btn")[1]; return b?.offsetParent ? b : null; }; // shown only in the step that uses it
  canvas.addEventListener("click", (e) => { if (overOldest(e)) presetButton()?.click(); });
  canvas.addEventListener("pointermove", (e) => { canvas.style.cursor = presetButton() && overOldest(e) ? "pointer" : "default"; });

  // Playing pauses at the challenge. If the learner was listening, opening the page goes on playing.
  let listening = false;
  const playing = () => document.getElementById("sd-play")?.dataset.playing === "true";
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.(".sd-variant-btn");
    if (b && b === presetButton() && listening && !playing()) document.getElementById("sd-play").click();
  });

  /** Where the voice is in this step: which acts still wait, and what is lit. */
  const bar = document.getElementById("sd-sub-progress-fill");
  function spoken(variant) {
    const cues = CUES[view], times = TIMES[view], held = new Set();
    if (variant !== "whole") return { held, lit: [] };
    const said = (parseFloat(bar?.style.width) || 0) / 100;
    if (said >= 1 || (said === 0 && !playing())) {
      if (view === "today" && said === 0) held.add("open"); // the lesson opens on the flat page
      return { held, lit: REST[view] ?? [] };
    }
    let lit = [];
    cues.forEach((c, i) => {
      const early = c.act ? 0.2 : 0.06; // the movement should land on the word, not after it
      if (said * times.duration >= times.at[i] - early) lit = c.light;
      else if (c.act) held.add(c.act);
    });
    return { held, lit };
  }

  let dirty = true, simKey = "", frameKey = "", shade = 0.2;
  const setOpacity = (m, v) => { const see = v < 0.995 || m.userData.see; if (m.transparent !== see) { m.transparent = see; m.needsUpdate = true; } m.opacity = v; };
  Promise.all([`700 40px ${SANS}`, `500 40px ${SANS}`, `700 40px ${MONO}`].map((f) => document.fonts.load(f))).catch(() => {}).then(() => {
    YEARS.forEach((o, i) => slabs.push(makeSlab(o, i)));
    other = makeOther(); sheet = makeSheet();
    for (const s of slabs) for (const p of s.parts) p.material.userData.see = true;
    other.mats.slice(2).forEach((m) => { m.userData.see = true; });
    ready = true;
  });

  const flatDown = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

  return {
    engineKind: "A",
    getRegisteredIds: () => [...YEARS.map((o) => o.year), "xhtml"],
    getCameraPresets: () => Object.keys(VIEWS),
    setFocus() {},
    setReveal() {},
    setCamera(preset, zoom) { view = CUES[preset] ? preset : "today"; zoomBy = zoom || 1; simKey = ""; },
    resetCamera() {},
    setTheme(theme) { const d = theme === "dark"; scene.background.set(SKY[d ? "dark" : "light"]); shade = d ? 0.42 : 0.2; dirty = true; },
    resize() { frameKey = ""; },
    getCalloutPos: () => ({ x: -9999, y: -9999, scale: 1, visible: false }),
    update(dt, sim) {
      if (!ready) return;
      listening ||= playing();
      const t = Number.isFinite(dt) ? Math.max(0, Math.min(0.05, dt)) : 0.016;
      const s = sim?.layers ? sim : simModel({ year: 2014 }, "whole");
      const { held, lit } = spoken(s.variant);
      const key = `${view}|${s.year}|${s.variant}|${[...held]}`;
      if (key !== simKey) { simKey = key; goals = goalsFor(s, held); frameKey = ""; dirty = true; }
      let moving = resize() || dirty;
      const f = free();
      const fk = `${f.w}|${f.h}|${Math.round(f.top)}|${Math.round(f.bottom)}`;
      if (fk !== frameKey) { frameKey = fk; aimCamera(f); moving = true; }
      for (const k in camGoal) moving = spring(cam, k, camGoal[k], t, 22, 1) || moving;

      slabs.forEach((o, i) => {
        const g = goals.slabs[i];
        // A slab that is out of sight waits above its own place.
        if (g.o === 1 && (o.at.o?.v ?? 0) < 0.01 && o.at.l) for (const k of ["l"]) { o.at[k].v = g[k]; o.at[k].s = 0; }
        moving = spring(o.at, "l", g.l, t, 20, 1) || moving;
        moving = spring(o.at, "r", g.r, t, 34, 1) || moving;
        moving = spring(o.at, "y", g.y, t, g.o ? 30 : 16, 1) || moving;
        moving = spring(o.at, "o", g.o, t, g.o ? 60 : 90, 1) || moving;
        const shown = Math.max(0, Math.min(1, o.at.o.v));
        o.group.visible = shown > 0.01;
        o.group.position.y = o.at.y.v;
        stretch(o, o.at.l.v, Math.max(o.at.r.v, o.at.l.v + W));
        for (const m of o.mats) setOpacity(m, shown * o.solid);
        for (const p of o.parts) setOpacity(p.material, shown);
        o.box.castShadow = shown * o.solid > 0.6;
      });

      for (const [k, stiff] of [["y", 26], ["o", 60], ["tilt", 14]]) moving = spring(other.at, k, goals.other[k], t, stiff, 1) || moving;
      const seen = Math.max(0, Math.min(1, other.at.o.v));
      other.group.visible = seen > 0.01;
      other.group.position.y = other.at.y.v; other.group.rotation.z = other.at.tilt.v;
      for (const m of other.mats) setOpacity(m, seen);
      other.box.castShadow = seen > 0.45;

      for (const name in lamps) {
        const o = lamps[name], on = lit.includes(name) ? 1 : 0;
        moving = spring(o.at, "v", on, t, 190, on ? 0.7 : 1) || moving;
        const v = o.at.v.v, a = Math.max(0, Math.min(1, v * 1.4));
        for (const m of [o.plate, o.ring]) if (m) { m.material.opacity = a; m.visible = a > 0.01; }
        o.plate.scale.setScalar(0.94 + 0.12 * v);
        // Seen from straight above, an edge cannot be read; the ring on the page does the work.
      }

      moving = spring(sheet.at, "v", goals.sheet, t, 15, 1) || moving;
      moving = spring(sheet.at, "real", view === "try" ? 1 : 0, t, 30, 1) || moving;
      if (!moving) return;
      dirty = false;
      ground.material.opacity = shade * cam.shadow.v;
      const { back, up } = dirs(cam.el.v, cam.az.v);
      const target = new THREE.Vector3(cam.x.v, cam.y.v, cam.z.v);
      camera.up.copy(up); camera.position.copy(target).addScaledVector(back, cam.d.v); camera.lookAt(target);
      camera.setViewOffset(f.w, f.h, 0, -cam.mid.v, f.w, f.h);
      camera.updateProjectionMatrix();

      const u = Math.max(0, Math.min(1, sheet.at.v.v));
      const real = Math.max(0, Math.min(1, sheet.at.real.v));
      sheet.group.visible = real > 0.01; sheet.page.material.opacity = real;
      slabs[0].group.userData.page.visible = real < 0.99;
      if (sheet.group.visible) {
        sheet.group.position.set(W / 2, T + 0.02, 0).lerp(camera.position.clone().addScaledVector(back, -cam.near.v), u);
        sheet.group.quaternion.copy(flatDown).slerp(camera.quaternion, u);
        sheet.shade.material.opacity = u * u; sheet.shade.visible = u > 0.5;
      }
      renderer.render(scene, camera);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
