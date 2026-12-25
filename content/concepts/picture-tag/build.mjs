#!/usr/bin/env node
// Standalone HTML Studio builder for "picture-tag" (3D Tactile Conceptual Studio).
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
const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(REPO_ROOT, "dist", "picture-tag.html");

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
  step(0, "A tag that started an argument", 2026, "hook",
    "This little tag puts pictures on web pages. The inventor of the web didn't want it."),
  step(1, "1993: a web made of words", 1993, "words",
    "Go back to 1993. Web pages are made of words, and links to other pages. HTML, the code behind every page, has no tag for a picture."),
  step(2, "One night, an email", 1993, "email",
    "One night in February, Marc Andreessen emails the people building the web. The email asks for a new tag, just for pictures. And it already works in Mosaic, the browser Andreessen is working on."),
  step(3, "The argument", 1993, "replies",
    "The replies come in. Tony Johnson has already built nearly the same thing, and called it icon. Then Tim Berners-Lee, the inventor of the web, replies. HTML already has a tag for links. A picture could be a kind of link. So why add a special tag?"),
  step(4, "The warning", 1993, "warning",
    "Then Jay Weber gives a warning. If pictures get their own tag, next week someone will want one for sound. Why not make one way to add anything?"),
  step(5, "The lights come on", 2014, "lights",
    "But the tag works, and page after page starts to use it. In 1995, it goes into the official rules. And who helped write those rules? Tim Berners-Lee. The sound tag came too. It just took years, not a week."),
  step(6, "Your turn: light the page", 2026, "try",
    "Now it's your turn. This page has a gap where its picture should be. Press the tag, and light it up.", {
      narrationByVariant: {
        with: "There it is. Inside the tag is the name of the picture file. And there is no closing tag: this one stands alone. The inventor of the web didn't want a special tag for pictures. You just used it.",
      },
      tryOut: {
        prompt: "Press the glowing tag, or choose “Add the picture tag” below.",
        checkSrc: "(sim, params, variant) => variant === 'with' && sim.showsPicture",
        successText: "One tag, and the page has its picture.",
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
  title: "The Picture Tag",
  about: "How pictures came to web pages",
  hint: "",
  sceneId: "picture-tag",
  engine: "A",
  mode: buildMode(process.argv, "studio"),
  themeDefault: "dark",
  variants: [
    { name: "whole", label: "Dark page", defaults: { year: 2026 } },
    { name: "with", label: "Add the picture tag", defaults: { year: 2026 } },
  ],
  controls: [{ id: "year", label: "Year", min: 1992, max: 2026, step: 1, unit: "" }],
  telemetry: [{ id: "openingTags", label: "Tags", formatSrc: "(s) => String(s.openingTags)" }],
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
