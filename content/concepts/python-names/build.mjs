#!/usr/bin/env node
// Standalone HTML Studio builder for "python-names" (2D Tactile Conceptual Studio).
//
//   node build.mjs [--out <page.html>] [--mode interactive|studio] [--no-voice]
//
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { studioPage } from "../../../src/studio/director.mjs";
import { buildMode } from "../../../scripts/lib/presentation.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const manifest = new URL("../../../package.json", import.meta.url);
const REPO_ROOT = dirname(fileURLToPath(manifest));
const { buildSync } = createRequire(manifest)("esbuild");

const outArg = process.argv.indexOf("--out");
const out = outArg > 0 ? resolve(process.argv[outArg + 1]) : join(REPO_ROOT, "dist", "python-names.html");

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

const ALL = ["code", "names", "lists", "refs"];

const STEPS = [
  {
    step: 0,
    tab: "A name",
    variant: "copy",
    title: "A name refers to an object",
    narration:
      "Python builds a list holding 1 and 2, then makes the name nums refer to it. The name is a label on the list, not a box the list lives in.",
    focus: ["code", "names", "refs", "lists"],
    accents: { names: "cobalt", refs: "cobalt", lists: "cobalt" },
    reveal: ALL,
    camera: { preset: "overview", zoom: 1.0 },
    sim: { line: 1 },
    callouts: [{ target: "list_1_bottom", label: "The list object", place: "bottom" }],
    tryOut: null,
  },
  {
    step: 1,
    tab: "Same list",
    variant: "copy",
    title: "Assigning a name copies nothing",
    narration:
      "Writing other equals nums does not copy the list. It makes a second name refer to the same list, so there are two names and still only one list.",
    focus: ["code", "names", "refs", "lists"],
    accents: { names: "cobalt", refs: "cobalt" },
    reveal: ALL,
    camera: { preset: "overview", zoom: 1.0 },
    sim: { line: 2 },
    callouts: [{ target: "list_1_bottom", label: "Two names, one list", place: "bottom" }],
    tryOut: null,
  },
  {
    step: 2,
    tab: "Shared change",
    variant: "copy",
    title: "A change through one name shows in both",
    narration:
      "Appending 3 through the name other changes that one list in place. Reading nums now gives 1, 2 and 3 as well, because both names refer to the same list.",
    focus: ["code", "names", "lists", "refs"],
    accents: { lists: "orange", refs: "orange" },
    reveal: ALL,
    camera: { preset: "overview", zoom: 1.0 },
    sim: { line: 3 },
    callouts: [{ target: "list_1_2_bottom", label: "nums sees the 3 too", place: "bottom" }],
    tryOut: null,
  },
  {
    step: 3,
    tab: "A new list",
    variant: "copy",
    title: "copy() builds a second list",
    narration:
      "Calling copy on nums builds a new list holding the same items, and the name backup refers to it. Now there are two separate lists.",
    focus: ["code", "lists", "names", "refs"],
    accents: { lists: "cobalt", names: "cobalt" },
    reveal: ALL,
    camera: { preset: "overview", zoom: 1.0 },
    sim: { line: 4 },
    callouts: [{ target: "list_2_bottom", label: "A new list", place: "bottom" }],
    tryOut: null,
  },
  {
    step: 4,
    tab: "Separate change",
    variant: "copy",
    title: "Changing the copy leaves the original alone",
    narration:
      "Appending 4 through backup changes only the new list. Reading nums or other still gives 1, 2 and 3. Try it: switch the preset to no copy, and read nums again.",
    narrationByVariant: {
      alias: "Without the copy, backup refers to the one shared list, so appending 4 lands there. Reading nums now gives 1, 2, 3 and 4.",
    },
    focus: ["code", "names", "lists"],
    accents: { lists: "orange" },
    reveal: ALL,
    camera: { preset: "overview", zoom: 1.0 },
    sim: { line: 5 },
    callouts: [{ target: "list_2_bottom", label: "Only this list changes", place: "bottom" }],
    tryOut: {
      prompt: "Switch to the No copy preset and read nums after the last line.",
      checkSrc: "(sim, params, variant) => variant === 'alias' && sim.line === 5 && sim.numsText === '[1, 2, 3, 4]'",
      successText: "Without the copy there is one list, so reading nums gives the 4 as well.",
    },
  },
  {
    step: 5,
    variant: "alias",
    tab: "No copy",
    title: "Without copy(), three names share one list",
    narration:
      "Without the copy, backup is just a third name for the same list. Appending 4 lands in that one list, so reading nums, other or backup gives 1, 2, 3 and 4.",
    focus: ["code", "names", "refs", "lists"],
    accents: { refs: "orange", lists: "orange" },
    reveal: ALL,
    camera: { preset: "overview", zoom: 1.0 },
    sim: { line: 5 },
    callouts: [{ target: "list_1_bottom", label: "One list, three names", place: "bottom" }],
    tryOut: null,
  },
];

const html = studioPage({
  title: (evidence.draft === true ? "Draft · " : "") + "How Python Names Share Lists",
  about: "Names, objects and copy() · five lines of Python",
  hint: "",
  sceneId: "python-names",
  engine: "C",
  mode: buildMode(process.argv, "studio"),
  themeDefault: "light",
  variants: [
    { name: "copy", label: "With copy()", defaults: { line: 5 } },
    { name: "alias", label: "No copy", defaults: { line: 5 } },
  ],
  controls: [{ id: "line", label: "Lines run", min: 1, max: 5, step: 1, unit: "" }],
  telemetry: [
    { id: "listCount", label: "LISTS", formatSrc: "(s) => String(s.listCount)" },
    { id: "numsText", label: "NUMS", formatSrc: "(s) => s.numsText" },
    { id: "otherText", label: "OTHER", formatSrc: "(s) => s.otherText" },
    { id: "backupText", label: "BACKUP", formatSrc: "(s) => s.backupText" },
  ],
  evidence: evidence.draft === true ? null : evidence,
  steps: STEPS,
  voice: VOICE,
  modelSrc,
  engineBundle,
});

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`Built ${out} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
