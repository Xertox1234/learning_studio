#!/usr/bin/env node
// Standalone HTML Studio builder for "html-history" (3D Tactile Conceptual Studio).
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
const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(REPO_ROOT, "dist", "html-history.html");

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

const step = (n, title, year, preset, narration, more = {}) => ({
  step: n,
  tab: title,
  title,
  variant: "whole",
  narration,
  focus: null,
  accents: {},
  reveal: null,
  camera: { preset, zoom: 1.0 },
  sim: { year },
  callouts: [],
  tryOut: null,
  ...more,
});

const STEPS = [
  step(0, "Today's HTML stands on older HTML", 2014, "today",
    "Here is a web page of today. It can even play a video. Now look underneath. It stands on more than thirty years of HTML."),
  step(1, "1990: headings, words and links", 1990, "y1990",
    "In 1990, at a physics lab called CERN, Tim Berners-Lee had the first web browser running. Pages had headings, words, and links to other pages. There was no tag for a picture."),
  step(2, "1993: a tag for pictures", 1993, "y1993",
    "In 1993, Marc Andreessen asked for a new tag, for pictures. Mosaic, the browser Andreessen was working on, could already show them."),
  step(3, "1997: the rules catch up with browsers", 1997, "y1997",
    "Browsers sometimes added new pieces before the official rules did. In 1997, the rules added tables, which many browsers could already show."),
  step(4, "The replacement that was given up", 2009, "turn",
    "In 1998, the group in charge of the rules stopped adding to HTML. The group worked on a replacement instead, one that did not match the HTML of older pages. In 2004, the makers of three browsers carried on with HTML. In 2009, the group gave its replacement up."),
  step(5, "2014 to now: one HTML that keeps changing", 2014, "y2014",
    "In 2014, the official rules added video. Since 2019, the group and the browser makers have shared one HTML. It has no version number, and it still changes."),
  step(6, "Does a page from 1990 still open?", 2014, "try",
    "The bottom step now holds the words of a real page from 1990. Will a browser of today still open it? Press it, and see.", {
      narrationByVariant: {
        oldest: "It opens. The page was last changed in November 1990. HTML grew mostly by adding to what was there, so even a page this old can still open.",
      },
      tryOut: {
        prompt: "Press the bottom step, or choose “Open the 1990 page” below.",
        checkSrc: "(sim, params, variant) => variant === 'oldest' && sim.openPage === 1990",
        successText: "A page from 1990 opens in a browser of today.",
      },
    }),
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
  title: "How HTML Grew",
  about: "HTML from 1990 to today",
  hint: "",
  sceneId: "html-history",
  engine: "A",
  mode: buildMode(process.argv, "studio"),
  themeDefault: "light",
  variants: [
    { name: "whole", label: "Staircase", defaults: { year: 2014 } },
    { name: "oldest", label: "Open the 1990 page", defaults: { year: 2014 } },
  ],
  controls: [{ id: "year", label: "Year", min: 1990, max: 2014, step: 1, unit: "" }],
  telemetry: [{ id: "layerCount", label: "Layers", formatSrc: "(s) => String(s.layerCount)" }],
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
