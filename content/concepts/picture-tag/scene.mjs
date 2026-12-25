import * as THREE from "three";
import { CUES, VIEWS } from "./cues.mjs";
import TIMES from "./cues.json";
import { simModel } from "./model.mjs";
import { CARD, D, EMAILS, PIC, PICTURES, TOWN, W, drawEmail, drawSheet, gapMark, heroPage, heroPicture, neon, neonWidth, townPage } from "./pages.mjs";

/**
 * The early web as a town at night: pages of words, standing in the dark. One page gets a picture,
 * and its lanterns light the others. The floor is wet: the world is drawn a second time, upside down.
 */

const NIGHT = "#0a1330", PX = 100;
const HERO_Z = -0.6;

/** What must fit in the frame at each step: a middle, a size (narrower on a tall screen) and two angles. */
const SHOTS = {
  hook: { at: [0, 4.1, 0], w: 23, h: 15, tw: 11.5, az: -0.2, el: 0.09 },
  words: { at: [0.4, 4.4, -2], w: 21, h: 11, tw: 11, az: 0.3, el: 0.07 },
  email: { at: [0, 5.0, 6], w: 11, h: 8.4, tw: 8.2, az: 0.07, el: 0.03 },
  replies: { at: [0, 5.4, 6], w: 24, h: 9.8, tw: 8.4, th: 15, ty: 7.6, az: 0, el: 0.02 },
  warning: { at: [0, 5.4, 6], w: 11, h: 9.8, tw: 8.4, az: -0.09, el: 0.03 },
  lights: { at: [0, 4.0, 0], w: 27, h: 15.6, tw: 12.5, th: 16, ty: 6.8, az: 0.05, el: 0.17 },
  try: { at: [0, 4.0, 0], w: 19, h: 14.6, tw: 10.2, az: -0.13, el: 0.08 },
};
const NEON = {
  img: ["<img>", "#ffe08a", "rgba(255,197,46,.9)"],
  full: ['<img src="lanterns.jpg">', "#ffe08a", "rgba(255,197,46,.9)"],
  icon: ["<icon>", "#a5ffdc", "rgba(60,240,180,.9)"],
  a: ["<a>", "#b8d6ff", "rgba(90,150,255,.95)"],
  aud: ["<aud>", "#ffc0d6", "rgba(255,90,150,.9)"],
  audio: ["<audio>", "#ffc0d6", "rgba(255,90,150,.9)"],
};
// Where the lanterns hang once they are out: place, size, colour, strength of the light.
const LANTERNS = [
  [-1.5, 5.2, 0.2, 0.62, "#ff8a4c", 8], [0.35, 5.0, 1.0, 0.82, "#ff6a3d", 18], [2.0, 5.9, 1.9, 0.72, "#ffc52e", 16],
  [5.6, 8.9, 0.6, 0.6, "#ff8a4c", 22], [-4.6, 7.0, 1.0, 0.66, "#ffc52e", 26], [-8.6, 9.0, -3.2, 0.55, "#ff7a4a", 24],
  [11.4, 10.0, -4, 0.6, "#ffb03e", 26], [0.6, 10.2, -5.5, 0.55, "#ff8a4c", 26],
];
const ROWS = [
  [2.2, [-15.2, 13.8], 0.62], [-4.6, [-15.6, -8, 8, 15.6], 0.3], [-11, [-20, -12, -4, 4, 12, 20], 0.2],
  [-19, [-28, -20, -12, -4, 4, 12, 20, 28], 0.12], [-28, [-32, -24, -16, -8, 0, 8, 16, 24, 32], 0.08],
];

export function mount(canvas, ctx = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.autoClear = false; renderer.setClearColor(NIGHT);
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog(NIGHT, 27, 60);
  const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 300);
  const world = new THREE.Group(); scene.add(world); // lights too, so that the reflection is lit from its own side
  const wet = new THREE.Scene(), floor = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshBasicMaterial({ color: NIGHT, transparent: true, opacity: 0.965 }));
  floor.rotation.x = -Math.PI / 2; wet.add(floor);
  const quiet = matchMedia("(prefers-reduced-motion: reduce)");
  let ready = false;

  const texture = (w, h, draw, px = PX) => {
    const c = document.createElement("canvas"); c.width = Math.round(w * px); c.height = Math.round(h * px);
    const g = c.getContext("2d"); g.scale(px, px); draw(g, w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  };
  const flat = (w, h, map, more = {}) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0, depthWrite: false, ...more }));
  const show = (m, v) => { m.material.opacity = Math.max(0, Math.min(1, v)); m.visible = v > 0.004; };

  // --- the things in the town -----------------------------------------------------------------
  const side = new THREE.MeshLambertMaterial({ color: "#8c9ac4" });
  const box = new THREE.BoxGeometry(W, D, 0.42);
  const slab = (front) => { const m = new THREE.Mesh(box, [side, side, side, side, front, side]); m.position.y = D / 2; const g = new THREE.Group(); g.add(m); return g; };
  const onPage = (mesh, r) => { mesh.position.set(-W / 2 + r.x + r.w / 2, D - r.y - r.h / 2, 0.225); return mesh; };
  const town = [], lanterns = [], signs = {}, cards = {}, hero = {};
  let halo;

  function build() {
    const faces = TOWN.map((_, n) => { const p = townPage(n), map = texture(W, D, p.draw, 90); return { map, links: texture(W, D, p.drawLinks, 90) }; });
    const pics = PICTURES.map((draw) => texture(PIC.w, PIC.h, draw, 60));
    let n = 0;
    for (const [z, xs, turn] of ROWS) for (const x of xs) {
      const f = faces[n % faces.length], front = new THREE.MeshLambertMaterial({ map: f.map, emissive: "#ffe9c4", emissiveMap: f.map, emissiveIntensity: 0 });
      const g = slab(front); g.position.set(x, 0, z + Math.abs(x) * 0.05); g.rotation.y = -Math.sign(x) * turn * Math.min(1, Math.abs(x) / 12);
      const links = flat(W, D, f.links); links.position.set(0, D / 2, 0.23); g.add(links);
      const pic = onPage(flat(PIC.w, PIC.h, pics[n % pics.length]), { ...PIC, y: 3.3 }); pic.position.z = 0.235; g.add(pic);
      world.add(g); town.push({ g, front, links, pic, far: Math.hypot(x, z) }); n++;
    }
    town.sort((a, b) => a.far - b.far);

    hero.front = new THREE.MeshBasicMaterial({ map: texture(W, D, heroPage, 130), fog: false, transparent: true });
    const g = slab(hero.front); hero.slab = g.children[0]; hero.slab.renderOrder = -1; g.position.z = HERO_Z; world.add(g);
    hero.pic = onPage(flat(PIC.w, PIC.h, texture(PIC.w, PIC.h, heroPicture)), PIC);
    hero.gap = onPage(flat(PIC.w, PIC.h, texture(PIC.w, PIC.h, gapMark)), PIC); hero.gap.position.z = 0.23;
    g.add(hero.pic, hero.gap);

    const glow = texture(2, 2, (c) => { const q = c.createRadialGradient(1, 1, 0, 1, 1, 1); q.addColorStop(0, "rgba(255,220,150,.85)"); q.addColorStop(0.3, "rgba(255,170,90,.28)"); q.addColorStop(1, "rgba(255,150,80,0)"); c.fillStyle = q; c.fillRect(0, 0, 2, 2); });
    const skin = (color) => texture(2, 1, (c) => {
      c.fillStyle = color; c.fillRect(0, 0, 2, 1);
      const q = c.createLinearGradient(0, 0, 0, 1); q.addColorStop(0, "rgba(120,20,40,.45)"); q.addColorStop(0.55, "rgba(255,240,190,.55)"); q.addColorStop(1, "rgba(160,40,40,.35)"); c.fillStyle = q; c.fillRect(0, 0, 2, 1);
      c.strokeStyle = "rgba(120,30,30,.25)"; c.lineWidth = 0.012; for (let y = 0.1; y < 1; y += 0.1) { c.beginPath(); c.moveTo(0, y); c.lineTo(2, y); c.stroke(); }
    });
    for (const [x, y, z, s, color, power] of LANTERNS) {
      const l = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.SphereGeometry(s, 36, 24), new THREE.MeshBasicMaterial({ map: skin(color), fog: false })); ball.scale.y = 1.08;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.36, s * 0.4, s * 0.2, 24), new THREE.MeshBasicMaterial({ color: "#4a2a3a" })); cap.position.y = s * 1.1;
      halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, opacity: 0.5, fog: false })); halo.scale.setScalar(s * 6.4);
      const light = new THREE.PointLight(color, 0, 15, 1.6); light.position.z = 1.2;
      l.add(ball, cap, halo); world.add(l, light);
      // Inside the picture, at the same place in the frame and small.
      lanterns.push({ l, light, power, home: new THREE.Vector3(THREE.MathUtils.clamp(x * 0.42, -1.9, 1.9), 5.0 + (y - 7) * 0.1, HERO_Z + 0.3), out: new THREE.Vector3(x, y, z) });
    }

    for (const id in NEON) {
      const [s, color, haze] = NEON[id], w = neonWidth(s);
      const m = flat(w, 2.6, texture(w, 2.6, (c, cw, ch) => neon(c, cw, ch, s, color, haze), 110), { fog: false }); m.renderOrder = 12;
      m.userData.w = w; world.add(m); signs[id] = { m, at: {} };
    }
    const paper = texture(CARD.w, CARD.h, drawSheet);
    for (const id in EMAILS) {
      let spots; const words = texture(CARD.w, CARD.h, (c) => { spots = drawEmail(c, EMAILS[id]); }, 130);
      const c = new THREE.Group(), sheet = flat(CARD.w, CARD.h, paper, { fog: false, depthWrite: true }), ink = flat(CARD.w, CARD.h, words, { fog: false }); sheet.renderOrder = 8; ink.renderOrder = 10; ink.position.z = 0.03; c.add(sheet, ink);
      const marks = {};
      for (const [act, rows] of Object.entries(EMAILS[id].marks)) for (const i of rows) {
        const [x, y, w, h] = spots[i], m = flat(w + 0.2, h, null, { color: "#ffc52e", fog: false }); m.renderOrder = 9;
        m.geometry.translate((w + 0.2) / 2, 0, 0); m.position.set(-CARD.w / 2 + x - 0.1, CARD.h / 2 - y - h / 2, 0.02); c.add(m); (marks[act] ??= []).push({ m, at: {} });
      }
      world.add(c); cards[id] = { c, sheet, ink, marks, at: {} };
    }
    world.add(new THREE.HemisphereLight("#5f7de0", "#0e1740", 0.62));
    const moon = new THREE.DirectionalLight("#7d97f0", 0.42); moon.position.set(-10, 14, 16); world.add(moon);
  }

  // --- movement -------------------------------------------------------------------------------
  const spring = (a, k, goal, dt, stiff, ratio = 1) => {
    a[k] ??= { v: goal, s: 0 };
    const p = a[k];
    if (quiet.matches || !Number.isFinite(p.v)) { p.v = goal; p.s = 0; return p.v; }
    const n = Math.max(1, Math.ceil(dt / 0.008)), damp = 2 * Math.sqrt(stiff) * ratio;
    for (let i = 0; i < n; i++) { p.s += (stiff * (goal - p.v) - damp * p.s) * (dt / n); p.v += p.s * (dt / n); }
    return p.v;
  };

  let view = "hook", zoomBy = 1, tall = false;
  const cam = {}, mood = {};
  /** Where everything belongs. `held` acts still wait for the voice to say their word. */
  function goalsFor(sim, held, still) {
    const said = (act) => !held.has(act), with_ = sim.showsPicture;
    const g = { pic: 0, town: 0, links: 0, gap: 0, hero: -1, fog: 1, signs: {}, cards: {}, marks: new Set() };
    const front = [-1.25, 0.9, 10.6], small = tall ? 0.8 : 1;
    const card = (id, x, y, mark) => { g.cards[id] = [x, y, id === "rules" ? 9 : 6]; for (const m of mark) if (said(m)) g.marks.add(m); };
    // Beside one another. A tall screen has room for two: the first email, and under it the latest reply.
    const spot = (i) => (tall ? [0, i ? 3.4 : 10.3] : [(i - 1) * 7.9, 4.6]);
    const above = (i) => [spot(i)[0], spot(i)[1] + 3.35, 6.3];
    if (view === "hook") {
      const on = still || (said("on") && !said("off"));
      g.fog = 0; g.pic = on ? 1 : 0; g.hero = on ? 1 : 0.2; g.signs.img = [...front, small, on ? 1 : said("off") ? 0.28 : 1];
    } else if (view === "words") {
      g.fog = 0; g.words = 0.3; g.links = said("links") && (held.has("gap") || still) ? 1 : 0.0; g.gap = said("gap") ? 1 : 0; g.hero = said("gap") ? 0.62 : 0.3;
    } else if (view === "email") {
      if (said("send")) card("marc", 0, 4.3, ["ask", "works"]);
      if (said("ask")) g.signs.img = [0, 7.9, 6.3, 0.82, 1];
    } else if (view === "replies") {
      card("marc", ...spot(0), []); g.signs.img = [...above(0), 0.8, 1];
      const tony = !tall || !said("tim");
      if (said("tony") && tony) card("tony", ...spot(1), ["icon"]);
      if (said("icon") && tony) g.signs.icon = [...above(1), 0.8, 1];
      if (said("tim")) card("tim", ...spot(2), ["no"]);
      if (said("a")) g.signs.a = [...above(2), 0.8, 1];
    } else if (view === "warning") {
      if (said("jay")) card("jay", 0, 4.3, ["week", "aud"]);
      if (said("aud")) g.signs.aud = [0, 7.95, 6.3, 0.9, 1];
    } else if (view === "lights") {
      g.fog = 0; g.pic = 1; g.hero = 1; g.town = said("town") ? 1 : 0;
      const rules = said("rules") && (held.has("audio"));
      if (rules) { card("rules", 0, 5.4, ["rules", "author"]); g.hero = 0.3; }
      if (said("audio")) { g.signs.img = tall ? [0, 13.0, 2, 1, 1] : [-4.6, 1.2, 7.6, 0.85, 1]; g.signs.audio = tall ? [0, 10.6, 2, 1, 1] : [3.6, 1.2, 7.6, 0.85, 1]; }
      else g.signs.img = tall ? [0, 13.0, 2, 1, 1] : [0, 1.2, 7.6, 1, 1];
    } else {
      g.fog = 0; g.pic = with_ ? 1 : 0; g.hero = with_ ? 1 : 0.5; g.gap = !with_ && said("gap") ? 1 : 0;
      if (with_) g.signs.full = tall ? [-1.2, 0.6, 12, 0.25, 1] : [-1, 0.75, 10, 0.4, 1]; else g.signs.img = [...front, small, said("press") ? 1 : 0.5];
    }
    return g;
  }

  // --- camera ---------------------------------------------------------------------------------
  /** The free part of the frame: below the player's top row and above the caption. */
  function free() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    const rect = (sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r && r.height ? r : null; };
    const top = Math.max(rect(".sd-top")?.bottom ?? 0, rect("#sd-challenge")?.bottom ?? 0) + 6;
    const bottom = Math.min(rect(".sd-subtitle-wrap")?.top ?? h - 80, rect(".sd-tune")?.top ?? h) - 6;
    return { w, h, top, bottom: Math.max(bottom, top + 80) };
  }
  function aim(f) {
    const s = SHOTS[view], half = Math.tan((camera.fov * Math.PI) / 360);
    const w = tall ? s.tw : s.w, h = tall && s.th ? s.th : s.h, y = tall && s.ty ? s.ty : s.at[1];
    const d = Math.max(h / 2 / (half * ((f.bottom - f.top) / f.h)), w / 2 / (half * (f.w / f.h))) / zoomBy;
    return { x: s.at[0], y, z: s.at[2], d, az: s.az, el: s.el, mid: (f.top + f.bottom) / 2 - f.h / 2 };
  }
  let size = "";
  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, r = Math.min(devicePixelRatio || 1, 2);
    if (size === `${w}|${h}|${r}`) return;
    size = `${w}|${h}|${r}`; renderer.setPixelRatio(r); renderer.setSize(w, h, false); camera.aspect = w / h;
  }

  // Pressing the glowing tag puts it on the page, through the same button that does it from the keyboard.
  const ray = new THREE.Raycaster();
  const presetButton = () => { const b = document.querySelectorAll(".sd-variant-btn")[1]; return b?.offsetParent ? b : null; }; // shown only in the step that uses it
  const overTag = (e) => {
    if (!ready || view !== "try" || goals?.pic || !presetButton()) return false;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
    return ray.intersectObject(signs.img.m).length > 0;
  };
  let hover = false;
  canvas.addEventListener("click", (e) => { if (overTag(e)) presetButton().click(); });
  canvas.addEventListener("pointermove", (e) => { hover = overTag(e); canvas.style.cursor = hover ? "pointer" : "default"; });

  // Playing pauses at the challenge. If the learner was listening, adding the tag goes on playing.
  let listening = false;
  const playing = () => document.getElementById("sd-play")?.dataset.playing === "true";
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.(".sd-variant-btn");
    if (b && b === presetButton() && listening && !playing()) document.getElementById("sd-play").click();
  });

  /** Where the voice is in this step: which acts still wait. `still` is a step nobody is playing. */
  const bar = document.getElementById("sd-sub-progress-fill");
  function spoken(variant) {
    const held = new Set();
    if (variant !== "whole") return { held, still: false };
    const said = (parseFloat(bar?.style.width) || 0) / 100;
    if (said >= 1) return { held, still: false };
    if (said === 0 && !playing()) return { held, still: true };
    // A movement should land on its word, not after it.
    CUES[view].forEach((c, i) => { if (said * TIMES[view].duration < TIMES[view].at[i] - 0.2) held.add(c.act); });
    return { held, still: false };
  }

  let goals = null, clock = 0;
  Promise.all(["700 40px 'Lesson Sans'", "500 40px 'Lesson Sans'", "700 40px 'Lesson Mono'"].map((f) => document.fonts.load(f))).catch(() => {}).then(() => { build(); ready = true; });
  const DIM = new THREE.Color("#141c3c"), FULL = new THREE.Color("#ffffff"), v3 = new THREE.Vector3();

  return {
    engineKind: "A",
    getRegisteredIds: () => ["hero", ...Object.keys(NEON), ...Object.keys(EMAILS)],
    getCameraPresets: () => VIEWS,
    setFocus() {},
    setReveal() {},
    setCamera(preset, zoom) { view = CUES[preset] ? preset : "hook"; zoomBy = zoom || 1; },
    resetCamera() {},
    setTheme() {}, // always night
    resize() {},
    getCalloutPos: () => ({ x: -9999, y: -9999, scale: 1, visible: false }),
    update(dt, sim) {
      if (!ready) return;
      listening ||= playing();
      const t = Number.isFinite(dt) ? Math.max(0, Math.min(0.05, dt)) : 0.016;
      if (!quiet.matches) clock += t;
      resize();
      const f = free();
      tall = f.w / (f.bottom - f.top) < 1.15;
      const s = sim?.pageTags ? sim : simModel({}, "whole");
      const { held, still } = spoken(s.variant);
      goals = goalsFor(s, held, still);

      const pic = spring(mood, "pic", goals.pic, t, goals.pic ? 9 : 40), lit = Math.max(0, Math.min(1, pic));
      const bright = spring(mood, "hero", goals.hero, t, 30), links = spring(mood, "links", goals.links, t, 40), gap = spring(mood, "gap", goals.gap, t, 40);
      const words = spring(mood, "words", goals.words ?? 0, t, 30), thick = spring(mood, "fog", goals.fog, t, 20);
      // The town lights up from the middle outwards, one page after another.
      const pace = goals.town ? t / 3.4 : -t * 2;
      mood.town = quiet.matches ? goals.town : Math.max(0, Math.min(1, (mood.town ?? 0) + pace));
      hero.front.color.lerpColors(DIM, FULL, Math.max(0, Math.min(1, bright)));
      hero.slab.visible = bright > -0.98;
      hero.front.opacity = Math.max(0, Math.min(1, 1 + bright)); // behind the emails the page goes away, so that its words are not read with theirs
      show(hero.pic, lit * 1.6); show(hero.gap, gap * (0.82 + 0.18 * Math.sin(clock * 3)));
      town.forEach((p, i) => {
        const on = Math.max(0, Math.min(1, mood.town * (town.length + 3) - i)) ;
        show(p.pic, on); p.front.emissiveIntensity = Math.max(on * 0.5, words); show(p.links, links * 0.95);
      });
      lanterns.forEach((o, i) => {
        const go = Math.max(0, Math.min(1, lit * 1.5 - (i / lanterns.length) * 0.5)), ease = go * go * (3 - 2 * go);
        o.l.visible = go > 0.01 && !(tall && view === "lights" && i === lanterns.length - 1); // there the tags hang in its place
        o.l.position.lerpVectors(o.home, o.out, ease); o.l.position.y += Math.sin(clock * 0.9 + i * 1.7) * 0.12 * ease; o.l.position.x += Math.sin(clock * 0.6 + i) * 0.08 * ease;
        o.l.scale.setScalar(0.25 + 0.75 * ease);
        o.light.position.copy(o.l.position); o.light.position.z += 1.2; o.light.intensity = o.power * ease * (1 + 0.04 * Math.sin(clock * 5 + i * 2));
      });
      const place = (o, g, stiff) => {
        // Something that was out of sight starts just below its own place.
        if (g && (o.at.o?.v ?? 0) < 0.02) { ["x", "y", "z", "k"].forEach((k, i) => { o.at[k] = { v: (g[i] ?? 1) - (k === "y" ? 1.4 : 0), s: 0 }; }); }
        const q = g ?? [o.at.x?.v ?? 0, o.at.y?.v ?? 0, o.at.z?.v ?? 0, o.at.k?.v ?? 1];
        return ["x", "y", "z", "k"].map((k, i) => spring(o.at, k, q[i] ?? 1, t, stiff, 0.85));
      };
      for (const id in signs) {
        const o = signs[id], g = goals.signs[id], [x, y, z, k] = place(o, g, 34);
        const call = view === "try" && id === "img" ? 1 + 0.035 * Math.sin(clock * 3) + (hover ? 0.08 : 0) : 1;
        o.m.position.set(x, y, z); o.m.scale.setScalar(k * call); show(o.m, spring(o.at, "o", g ? g[4] : 0, t, 60));
      }
      for (const id in cards) {
        const o = cards[id], g = goals.cards[id], [x, y, z] = place(o, g, 26), seen = spring(o.at, "o", g ? 1 : 0, t, g ? 60 : 900); // one leaves before the next has come
        o.c.position.set(x, y + Math.sin(clock * 0.8 + x) * 0.05, z); o.c.rotation.y = tall ? 0 : -x * 0.012; o.c.visible = seen > 0.01; show(o.sheet, seen); show(o.ink, seen);
        for (const act in o.marks) for (const m of o.marks[act]) { const v = spring(m.at, "v", goals.marks.has(act) ? 1 : 0, t, 30); m.m.scale.x = Math.max(0.001, v); show(m.m, Math.min(seen, v) * 0.72); }
      }

      const want = aim(f);
      for (const k in want) spring(cam, k, want[k], t, 9);
      const az = cam.az.v + Math.sin(clock * 0.16) * 0.018, el = cam.el.v;
      v3.set(cam.x.v, cam.y.v, cam.z.v); camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(cam.d.v).add(v3);
      scene.fog.near = cam.d.v - 2 - thick * 5; scene.fog.far = cam.d.v + 32 - thick * 17; // the far rows fade, and all of them behind the emails
      camera.lookAt(v3); camera.setViewOffset(f.w, f.h, 0, -cam.mid.v, f.w, f.h); camera.updateProjectionMatrix();
      renderer.clear();
      for (const id in cards) cards[id].c.visible = false; // mirror writing behind the buttons only disturbs
      world.scale.y = -1; renderer.render(scene, camera); for (const id in cards) cards[id].c.visible = cards[id].at.o.v > 0.01;
      renderer.render(wet, camera); renderer.clearDepth();
      world.scale.y = 1; renderer.render(scene, camera);
    },
  };
}

globalThis.STUDIO_SCENE = { mount };
