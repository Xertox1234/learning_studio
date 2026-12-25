#!/usr/bin/env node
// Standalone HTML Studio builder for "html-layers" (3D Tactile Conceptual Studio).
//
//   node build.mjs [--out <page.html>] [--mode interactive|studio] [--no-voice]
//
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { studioPage } from "../../../src/studio/director.mjs";
import { CUES } from "./cues.mjs";
import { buildMode } from "../../../scripts/lib/presentation.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const manifest = new URL("../../../package.json", import.meta.url);
const REPO_ROOT = dirname(fileURLToPath(manifest));
const { buildSync } = createRequire(manifest)("esbuild");

const outArg = process.argv.indexOf("--out");
const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(REPO_ROOT, "dist", "html-layers.html");

// Automatically embed offline Kokoro narration when voice.json exists beside build.mjs
const voicePath = join(HERE, "voice.json");
const evidence = JSON.parse(readFileSync(join(HERE, "evidence.json"), "utf8"));
const VOICE = !process.argv.includes("--no-voice") && existsSync(voicePath) ? JSON.parse(readFileSync(voicePath, "utf8")) : null;

const modelSrc = readFileSync(join(HERE, "model.mjs"), "utf8");

const bundleRes = buildSync({
  entryPoints: [join(HERE, "scene.mjs")],
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
  target: ["es2022"],
  minify: true,
  nodePaths: [join(REPO_ROOT, "node_modules")],
});
const engineBundle = bundleRes.outputFiles[0].text;

const css = readFileSync(join(HERE, "look.css"), "utf8");
const face = (name, file, weight) =>
  `@font-face{font-family:"${name}";font-weight:${weight};font-display:block;src:url(data:font/woff2;base64,${readFileSync(join(HERE, file)).toString("base64")}) format("woff2")}`;

const step = (n, tab, title, lift, preset, narration, more = {}) => ({
  step: n,
  tab,
  title,
  variant: "whole",
  narration,
  focus: null,
  accents: {},
  reveal: null,
  camera: { preset, zoom: 1.0 },
  sim: { lift },
  callouts: [],
  tryOut: null,
  ...more,
});

const STEPS = [
  step(0, "Page", "A page is made of pieces", 0, "front",
    "Here is a web page. It looks like one flat sheet, but it is made of separate pieces."),
  step(1, "Pieces", "The pieces are called elements", 1, "apart",
    "Watch the page tilt and its pieces lift off: a heading, a picture and a paragraph. Each piece is called an element."),
  step(2, "Tags", "Tags mark the start and the end", 1, "heading",
    "Pages are written in a language called HTML, and a tag is a short label in it. The opening tag marks where the heading starts. The closing tag marks where it ends."),
  step(3, "One tag", "A picture has one tag", 1, "picture",
    "The picture has only one tag. Nothing can go inside a picture, and it has no closing tag."),
  step(4, "Inside", "Elements can sit inside elements", 2, "inside",
    "The word lamp is important, so it has an element of its own, called strong. It sits inside the paragraph. The paragraph sits inside another element, called body, which holds everything you see on the page."),
  step(5, "Try it", "The browser places the pieces from the top", 1, "try",
    "The browser places these pieces from the top down, one after another. Now you try: take out the picture, and watch the paragraph.", {
      narrationByVariant: {
        nopicture: "The picture is gone, so the paragraph moves up into the space. The browser places the pieces that are left.",
      },
      tryOut: {
        prompt: "Press the picture, or choose “No picture” below.",
        checkSrc: "(sim, params, variant) => variant === 'nopicture' && sim.pictureOnPage === false && sim.paragraphTop === 2.25",
        successText: "The paragraph moves up into the space.",
      },
    }),
  step(6, "Page again", "Put together, it is one page again", 0, "front",
    "Put the pieces back, and it is one flat page again. Writing HTML means choosing the pieces, and what goes inside what."),
];

// The words the screen waits for must still be in the script. After a change: record, then run align.mjs.
for (const s of STEPS) {
  let rest = s.narration.toLowerCase();
  for (const { say } of CUES[s.camera.preset] ?? []) {
    const i = rest.indexOf(say);
    if (i < 0) throw new Error(`step ${s.step}: the narration no longer says "${say}" (cues.mjs)`);
    rest = rest.slice(i + say.length);
  }
}

const page = studioPage({
  title: "What a Web Page Is Made Of",
  about: "Elements, tags and what goes inside what",
  hint: "",
  sceneId: "html-layers",
  engine: "A",
  mode: buildMode(process.argv, "studio"),
  themeDefault: "light",
  variants: [
    { name: "whole", label: "Whole page", defaults: { lift: 0 } },
    { name: "nopicture", label: "No picture", defaults: { lift: 0 } },
  ],
  controls: [{ id: "lift", label: "Lift", min: 0, max: 2, step: 1, unit: "" }],
  telemetry: [{ id: "elementCount", label: "Elements", formatSrc: "(s) => String(s.elementCount)" }],
  evidence,
  steps: STEPS,
  voice: VOICE,
  modelSrc,
  engineBundle,
});
// The lesson's own look goes last in the head, so it wins over the player's.
const html = page.replace("</head>", () => `<style>${face("Lesson Sans", "lesson-sans.woff2", "400 700")}${face("Lesson Mono", "lesson-mono.woff2", "400 700")}${css}</style></head>`);
if (html === page) throw new Error("the player's page has no </head>");

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`Built ${out} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
