// HTML as layers that were added over the years, and the replacement for HTML that was given up.
// Imported by model.test.mjs and scene.mjs, and embedded verbatim into the lesson by build.mjs.
//
// `year` is how far the story has got, 1990 to 2014. A layer stays once it has been added.
// The preset "oldest" is the same staircase after a browser of today has opened the 1990 page.

const LAYERS = [
  { year: 1990, tags: ["h1", "a"] },
  { year: 1993, tags: ["img"] }, // proposed on 25 February 1993, and already working in Mosaic
  { year: 1997, tags: ["table"] }, // HTML 3.2, 14 January 1997
  { year: 2014, tags: ["video"] }, // HTML5, 28 October 2014
];
const STOPPED = 1998; // the W3C stops adding to HTML and turns to XHTML
const GIVEN_UP = 2009; // it decides to end the work on XHTML 2

export function simModel(params, variant) {
  const v = variant === "oldest" ? "oldest" : "whole";
  const raw = params && params.year != null ? Number(params.year) : 1990;
  const year = Math.max(1990, Math.min(2014, Math.round(Number.isFinite(raw) ? raw : 1990)));
  const layers = LAYERS.filter((l) => l.year <= year);
  const tags = layers.flatMap((l) => l.tags);
  return {
    variant: v,
    year,
    layers,
    layerCount: layers.length,
    oldestLayer: layers[0].year,
    newestLayer: layers.at(-1).year,
    tags: tags.join(", "),
    hasPicture: tags.includes("img"),
    hasTable: tags.includes("table"),
    hasVideo: tags.includes("video"),
    replacement: year < STOPPED ? "none" : year < GIVEN_UP ? "being made" : "given up",
    openPage: v === "oldest" ? 1990 : 0, // 0 = none
  };
}
