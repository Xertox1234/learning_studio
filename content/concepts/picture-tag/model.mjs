// The picture tag: when it was asked for, when it became official, and what one page shows with and without it.
// Imported by model.test.mjs and scene.mjs, and embedded verbatim into the lesson by build.mjs.
//
// The preset "with" is the page after the learner has put the tag in.

const ASKED = 1993; // the email of 25 February 1993
const OFFICIAL = 1995; // HTML 2.0, November 1995
const SOUND = 2014; // HTML5, 28 October 2014

export function simModel(params, variant) {
  const v = variant === "with" ? "with" : "whole";
  const raw = params && params.year != null ? Number(params.year) : ASKED;
  const year = Math.max(1992, Math.min(2026, Math.round(Number.isFinite(raw) ? raw : ASKED)));
  // The learner's page, tag by tag. `closes` is whether the tag has a closing tag.
  const page = [{ tag: "h1", closes: true }, ...(v === "with" ? [{ tag: "img", closes: false }] : []), { tag: "p", closes: true }];
  return {
    variant: v,
    year,
    pictureTag: year < ASKED ? "none" : year < OFFICIAL ? "asked for" : "official",
    soundTag: year < SOUND ? "none" : "official",
    pageTags: page.map((t) => t.tag).join(", "),
    openingTags: page.length,
    closingTags: page.filter((t) => t.closes).length,
    showsPicture: page.some((t) => t.tag === "img"),
  };
}
