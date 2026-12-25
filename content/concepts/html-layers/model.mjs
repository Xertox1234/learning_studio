// A web page as a stack of elements: which element is inside which, how far each one is lifted
// out of its parent, and where each one sits on the page.
// Imported by model.test.mjs and scene.mjs, and embedded verbatim into the lesson by build.mjs.
//
//   <body>
//     <h1>Lantern night</h1>
//     <img>
//     <p>Bring a <strong>lamp</strong> and a friend. We start at six, by the mill.</p>
//   </body>
//
// `lift`: 0 = the flat page, 1 = the elements directly inside body are lifted off it,
// 2 = the strong element is lifted out of the paragraph as well.
// The preset "nopicture" is the same page without its img element.

const PAGE_TOP = 0.45; // empty space above the first element, in page units
const GAP = 0.3; // empty space between two elements

export function simModel(params, variant) {
  const v = variant === "nopicture" ? "nopicture" : "whole";
  const raw = params && params.lift != null ? Number(params.lift) : 0;
  const lift = Math.max(0, Math.min(2, Math.round(Number.isFinite(raw) ? raw : 0)));

  const elements = [
    { name: "body", parent: null, depth: 0, height: 10, closingTag: true },
    { name: "h1", parent: "body", depth: 1, height: 1.5, closingTag: true },
    { name: "img", parent: "body", depth: 1, height: 4.2, closingTag: false },
    { name: "p", parent: "body", depth: 1, height: 2.2, closingTag: true },
    { name: "strong", parent: "p", depth: 2, height: 0.7, closingTag: true },
  ].filter((e) => v === "whole" || e.name !== "img");

  // The browser places what is inside body one after the other, from the top.
  let next = PAGE_TOP;
  for (const e of elements) {
    e.lifted = e.depth > 0 && lift >= e.depth;
    if (e.parent !== "body") continue;
    e.top = Math.round(next * 100) / 100;
    next += e.height + GAP;
  }

  const get = (name) => elements.find((e) => e.name === name);
  return {
    variant: v,
    lift,
    elements,
    elementCount: elements.length,
    liftedCount: elements.filter((e) => e.lifted).length,
    insideBody: elements.filter((e) => e.parent === "body").map((e) => e.name).join(", "),
    strongParent: get("strong").parent,
    strongLifted: get("strong").lifted,
    h1ClosingTag: get("h1").closingTag,
    pictureOnPage: Boolean(get("img")),
    pictureClosingTag: Boolean(get("img")?.closingTag),
    paragraphTop: get("p").top,
  };
}
