// What happens on screen as the voice says a word: say the common term, show the symbol.
// Keyed by camera view (each step that has cues has its own). `say` is looked for in order in the
// narration; align.mjs measures when it is spoken and writes the times to cues.json.
//   light: the tags lit from that word on ("h1" = both, "h1:open" = one)
//   lift:  the pieces that wait for their name before they lift
export const CUES = {
  apart: [
    { say: "heading", lift: ["h1"], light: ["h1"] },
    { say: "picture", lift: ["img"], light: ["img"] },
    { say: "paragraph", lift: ["p"], light: ["p"] },
    { say: "each piece", light: ["h1", "img", "p"] },
  ],
  heading: [
    { say: "tag", light: ["h1"] },
    { say: "opening tag", light: ["h1:open"] },
    { say: "closing tag", light: ["h1:close"] },
  ],
  picture: [{ say: "one tag", light: ["img"] }],
  inside: [
    { say: "lamp", lift: ["strong"], light: ["strong"] },
    { say: "paragraph", light: ["p"] },
    { say: "body", light: ["body"] },
  ],
  try: [
    { say: "from the top", light: ["h1"] },
    { say: "one after", light: ["img"] },
    { say: "another", light: ["p"] },
    { say: "now you try", light: [] },
    { say: "picture", light: ["img"] },
    { say: "paragraph", light: ["p"] },
  ],
};

/** What stays lit when nothing is playing, for a learner who steps through in silence. */
export const REST = { heading: ["h1"], picture: ["img"] };
